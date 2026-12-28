// Golden Tide. Deck coordinates are right handed, +Z towards the stern.
// All distances, forces, inertias and times are in SI. The dynamics run
// in the sea frame; only presentation and driving aids use deck coordinates.
const {sin, cos, sqrt, atan2, abs, min, max, exp, tanh, PI, hypot} = Math;
const G = 9.81, RAD = PI/180, BOAT_SPEED = 11, PIVOT = 520;
const clamp = (v,lo,hi) => min(hi,max(lo,v));
const sat = x => clamp(x,0,1);
function smooth(a,b,x) { const u = sat((x-a)/(b-a)); return u*u*(3-2*u) }
const sq = v => v*v;

// Fair cubic Hermite sections: station / half beam / tangent. The final cap
// is a wide transom. The tight radius at the stem is a parabolic waterline.
const STATIONS = [
  [2,6.3,1.575],[8,12.8,.76],[21,20.5,.455],[49,29.95,.283],
  [98,40.5,.203],[145,49.38,.165],[186,55.5,.119],
  [230,60,.088],[252,61.8,.080],[273,63.45,.074],[310,65.95,.062],
  [354,68.5,.047],[415,70.98,.033],[515,73,0],[665,72.75,-.005],
  [790,70.9,-.027],[915,65.2,-.078],[990,57.3,-.15],[1040,43,-.67]
];
function sheer(z,slope){
  if (z<2) return z<=0 ? 0 : slope ? 1.575*sqrt(2/z) : 6.3*sqrt(z/2);
  const n=STATIONS.length;
  if (z>=1040) return slope?0:STATIONS[n-1][1];
  let i=z<186 ? 0 : z<354? 6 : 11;
  while(z>STATIONS[i+1][0]) i++;
  const a=STATIONS[i], b=STATIONS[i+1], d=b[0]-a[0], u=(z-a[0])/d;
  const c=3*(b[1]-a[1])-d*(2*a[2]+b[2]), e=2*(a[1]-b[1])+d*(a[2]+b[2]);
  return slope ? a[2]+u*(2*c+3*u*e)/d : a[1]+u*(d*a[2]+u*(c+u*e));
}
// The side has a shallow fairing around a flush scupper. Its curved lip
// is cut into the deck itself. No invisible support extends across it.
export const SCUPPER={z:273,depth:.263,reach:1.03};
function scupper(z,slope){
  const l=SCUPPER.reach,u=(z-SCUPPER.z)/l;
  return abs(u)>5?0:SCUPPER.depth*exp(-u*u)*(slope?-2*u/l:1);
}
export function edge(z){return sheer(z,false)-scupper(z,false)}
export function lipRadius(z){return .22*smooth(247,258,z)*smooth(310,291,z)}
// y of the rounded, flush gunwale. edge(z) is the vertical side, not
// the start of the shoulder. For the deck mesh sample x=edge-r+r*sin(a).
export function edgeHeight(x,z){
  const r=lipRadius(z), u=abs(x)-edge(z)+r;
  return u<=0?0:sqrt(max(0,r*r-u*u))-r;
}

// Orthogonal ramp coordinates u across, s from the start of the approach.
// Lip is centered at (33.28,354.2). An increasing gradient transitions to
// a nearly constant tangent at the top. The wheel solver uses its derivative.
export const HATCH={x:33.28,z:354.2,length:16,width:11.24,rise:.67,yaw:-8*RAD,power:1.71,curve:0,knee:0,shape:[-.345,-.281,.024,.039,.033],camber:[0.027719241869417453,-0.003679505470225995,0.005868744475587929,-0.00783932442677764,0.0016121009353826862]};
const RS=sin(HATCH.yaw), RC=cos(HATCH.yaw), RL=HATCH.length;
// A slight asymmetry in the hinged plate lets water run off the crown.
function profile(s,derivative=false,u=0){
  const q=s/RL;
  const p=HATCH.power, b=HATCH.curve, k=HATCH.knee;
  let y=0;
  for(let i=0;i<HATCH.shape.length;i++){
    const a=(i+1)*PI, w=HATCH.shape[i]+smooth(-.76,.76,u)*HATCH.camber[i];
    y+=w*(derivative?(2*q*sin(a*q)+q*q*a*cos(a*q))/RL:q*q*sin(a*q));
  }
  return y+(derivative ? .67/RL*(p*q**(p-1)+b*(4*q**3-5*q**4)+k*(8*q**7-9*q**8)) : .67*(q**p+(b*q**4+k*q**8)*(1-q)));
}
export function ramp(x,z){
  const a=x-HATCH.x,b=z-HATCH.z,s=RL+a*RS+b*RC;
  return s>=-1e-9 && s<=RL+1e-9 && abs(a*RC-b*RS)<=HATCH.width*.5+1e-9 ?
    profile(clamp(s,0,RL),false,a*RC-b*RS) : 0;
}

// Transform deck -> sea: translate by -(0,0,520), rotate Z(roll), then
// X(-pitch), translate by (0,y,520-11*t). Slow swell plus damped modes
// excited by the starboard impact. Rates are analytic for patch velocities.
function vesselFrame(t){
  const a=.72*t+.4,b=.43*t+2.0,c=.59*t-.85,d=.32*t+1.7,e=.54*t-.28;
  let y=.176*sin(a)+.071*sin(b), roll=.0036*sin(c)+.0016*sin(d),
      pitch=.00062*sin(e)-.0002*cos(b),
      dy=.12672*cos(a)+.03053*cos(b), dr=.002124*cos(c)+.000512*cos(d),
      dp=.0003348*cos(e)+.000086*sin(b);
  const w=t-3.73;
  if(w>0){
    const k=exp(-.76*w), j=1-exp(-3.6*w), val=k*j, dv=k*(3.6-4.36*j);
    const h=sin(3.72*w),r=sin(2.78*w),p=sin(3.17*w);
    y+=.047*val*h; roll-=.00152*val*r; pitch-=.000165*val*p;
    dy+=.047*(dv*h+3.72*val*cos(3.72*w));
    dr-=.00152*(dv*r+2.78*val*cos(2.78*w));
    dp-=.000165*(dv*p+3.17*val*cos(3.17*w));
  }
  return {t,y,roll,pitch,dy,dr,dp,sr:sin(roll),cr:cos(roll),sp:sin(pitch),cp:cos(pitch)};
}
export function vessel(t){
  const d=vesselFrame(t);
  return {y:d.y,roll:d.roll,pitch:d.pitch};
}
function fromDeck(d,x,y,z){
  const u=d.sr*x+d.cr*y;
  return {x:d.cr*x-d.sr*y,y:d.y+d.cp*u+d.sp*(z-PIVOT),
          z:PIVOT-BOAT_SPEED*d.t+d.cp*(z-PIVOT)-d.sp*u};
}
function toDeck(d,x,y,z){
  y-=d.y;z+=BOAT_SPEED*d.t-PIVOT;
  const u=d.cp*y-d.sp*z;
  return {x:d.cr*x+d.sr*u,y:-d.sr*x+d.cr*u,z:PIVOT+d.sp*y+d.cp*z};
}
// Velocity in the rotating deck basis, including the local velocity of the ship.
function relative(d,x,y,z,vx,vy,vz){
  vy-=d.dy;vz+=BOAT_SPEED;
  const u=d.cp*vy-d.sp*vz-d.dp*(z-PIVOT);
  return {x:d.cr*vx+d.sr*u+d.dr*y, y:-d.sr*vx+d.cr*u-d.dr*x,
          z:d.sp*vy+d.cp*vz+d.dp*(d.sr*x+d.cr*y)};
}

// Undisturbed water. A front runs from the hull to the racing line and
// disperses into two smaller lobes. Seam storage and shallow puddles are
// stationary in the wood; the crest velocity is not the bulk fluid velocity.
export function water(x,z,t){
  const seam=max(0,1-abs(x*4.32-Math.round(x*4.32))*14);
  const pool=sat(.43*sin(.52*x+.19*z)+.46*sin(.94*x-.38*z)+.27*cos(.21*x+1.1*z));
  let depth=.000115+.00016*(1+sin(.73*x-.22*z))+.00091*pool*pool+.00019*seam;
  let vx=-.035*sin(.59*t-.85)-.018*cos(.42*z), vz=.021*cos(.54*t-.28);
  if(z>126&&z<247&&t>3.60&&t<10.0){
    const dz=z-178-3.6*(t-5.32), range=exp(-sq(dz/26));
    const a=t-3.73-(edge(z)-x)/17.8-.041*sin(z*.61)-.056*sin(z*.17);
    if(a>-.05){
      const front=smooth(-.05,.095,a);
      const pulse=front*(exp(-max(0,a)*2.72)+.42*exp(-sq((a-.49)/.123))+.24*exp(-sq((a-.72)/.096)));
      const turbulent=1+.102*sin(4.45*x-2.8*z+t*15)+.111*cos(1.65*x+1.39*z+6*t);
      const wash=pulse*range*turbulent;
      depth+=.0096*wash;
      vx-=9.6*wash; vz+=3.1*wash;
    }
  }
  return {depth,vx,vz};
}

// Estimates for these two builds with driver, fluids and fuel. Axle arrays
// are [front,rear]. mass is the entire car. inertia is pitch, yaw, roll at
// the sprung COM (yaw includes carriers). cgZ is aft of mid-wheelbase when
// negative. K/C are per corner. Aero areas include their coefficients.
export const SPEC=[
  {name:'Jesko',mass:1435,inertia:[2075,2450,574],cgZ:-.167,cgY:.454,
   unsprung:[38,43],wheelInertia:[1.42,1.84],radius:[.335,.355],
   track:[1.68,1.65],tread:[.28,.345],wheelbase:2.7,length:4.66,width:2.04,
   clearance:.124,roof:1.21,spring:[81500,95400],damper:[4770,5270],
   tyreK:[310000,345000],tyreC:[1210,1380],droop:[.052,.055],bump:[.061,.064],
   antiRoll:[22600,23800],mu:1.241,cornering:18.2,cdA:.74,clA:2.08,copZ:-.27,aeroBalance:.47,
   engineTorque:1225,gears:[11.9,9.24,7.08,5.82,4.82,4.08,3.47,2.95,2.54],
   upshift:7970,downshift:4850,shiftTime:.069,brakeBias:.586},
  {name:'Utopia',mass:1502,inertia:[2240,2680,615],cgZ:-.196,cgY:.471,
   unsprung:[39,45],wheelInertia:[1.55,1.96],radius:[.34,.36],
   track:[1.68,1.66],tread:[.275,.345],wheelbase:2.8,length:4.61,width:2.046,
   clearance:.124,roof:1.20,spring:[73300,86200],damper:[4080,4700],
   tyreK:[296000,328000],tyreC:[1150,1320],droop:[.055,.058],bump:[.063,.066],
   antiRoll:[20500,19000],mu:1.232,cornering:17.9,cdA:.704,clA:1.63,copZ:-.18,aeroBalance:1.32,
   engineTorque:1100,gears:[11.14,8.21,6.36,5.12,4.23,3.52,2.94],
   upshift:6780,downshift:4070,shiftTime:.094,brakeBias:.574}
];

// The drivers issue speed and course commands in physical seconds. Course
// is a direction of travel, not chassis yaw. Neither position nor velocity
// is set by these tables. Rack, driveline, tyres and brakes have finite rates.
// Columns: command time / requested m/s or angle (rad).
export const DRIVERS=[{"pace":[[0,25.4],[1.6,35.25],[2.25,35.3],[3.56,26],[4.72,26.3],[5.55,29.4],[6.94,29.3],[7.8,28],[9.1,22.9],[9.55,22.9],[9.9,20.689268341883107],[10.72,24.87302248115552],[11.84,33.57916943210316],[12.32,37.075424064217785],[13.15,34.2],[13.74,31.876397337219995],[14.8,21.476494826909626],[15.48,21.24122551673255],[16.34,23.31801021594022],[17.42,24.23899654350231],[18.8,26.4]],"course":[[0,0.028],[1.05,0.203],[2.28,0.124],[3.35,0.247],[4.2,0.126],[5.25,0.27],[5.62,0.314],[6.86,0.403],[7.56,0.442],[8.94,0.064],[9.54,-0.16896296296296268],[10,-0.5071734179623569],[10.56,-0.5296100221204563],[10.79,-0.4966121265603443],[11.45,-0.3227414337372775],[11.95,-0.2438171933102103],[12.09,-0.22533240255373296],[12.31,-0.14889981723314186],[13.15,-0.145],[13.48,-1.6054375226393685],[14.1,-0.45071842040916077],[14.76,-0.64321544193552],[15.27,-0.4810595062146634],[15.86,-0.148269305031415],[16.305,-0.04363193646586762],[16.54,-0.011366268165194447],[17.21,0.0008905510473817256],[18.8,0]],"flick":[[5.495,0.11,5.8,0.25,-0.196]],"rearBrake":[],"lane":-1.325},{"pace":[[0,24.9],[1.12,28.2],[2.63,33.15],[3.56,32.35],[4.58,31.45],[5.68,27.6],[7.23,29.65],[7.8,27.95],[9.17,23.2],[9.55,23.006779661016946],[9.76,21.5282605478398],[10.67,23.891474934371733],[11.95,31.23986744079923],[12.32,34.15913546084353],[13.16,34.3],[13.74,32.521343966980645],[14.8,22.713018918081776],[15.48,20.327344209415564],[16.34,23.886894367817412],[17.42,23.87574954324728],[18.8,26.4]],"course":[[0,0.064],[0.85,0.175],[1.33,0.109],[2.32,0.09635],[3.17,0.274],[4.45,0.173],[5.3,0.239],[5.65,0.233],[6.83,0.478],[7.51,0.471],[8.9,0.102],[9.54,-0.16796363636363582],[10,-0.39095666773555876],[10.55,-0.5256557711427178],[10.76,-0.5448073196755622],[11.45,-0.42361613995742414],[11.9,-0.3279736257454806],[12.09,-0.3011203978310793],[12.31,-0.2023929690476985],[13.16,-0.147],[13.48,-0.6483012324938832],[14.1,-0.45368396466008737],[14.76,-0.6377168538524348],[15.27,-0.508213697787264],[15.86,-0.13659504525418653],[16.305,-0.052477342028551754],[16.54,-0.016032206008956478],[17.21,0.0007051687383470341],[18.8,0]],"flick":[[5.53,0.09,5.81,0.23,0.105],[8.51,0.09,8.81,0.12,-0.152]],"rearBrake":[[8.54,0.08,8.79,0.075,0.97]],"lane":1.325}];

// Continuous derivative tent blend at command changes. The value & rate
// feed the driver's anticipatory and feedback terms respectively.
function demand(knots,t,pad=.12){
  let i=1;
  while(i<knots.length-1 && t>knots[i][0]) i++;
  const a=knots[i-1],b=knots[i], slope=(b[1]-a[1])/(b[0]-a[0]);
  const k=t-a[0]<b[0]-t ? i-1 : i, q=knots[k], delta=t-q[0];
  if(k>0&&k<knots.length-1&&abs(delta)<pad){
    const l=knots[k-1],r=knots[k+1], w=min(pad,(q[0]-l[0])*.47,(r[0]-q[0])*.47);
    if(abs(delta)<w){
      const m=(q[1]-l[1])/(q[0]-l[0]), n=(r[1]-q[1])/(r[0]-q[0]);
      const u=(delta+w)/(2*w);
      return {value:q[1]+delta*m+w*u*u*(n-m),rate:m+u*(n-m)};
    }
  }
  return {value:a[1]+(t-a[0])*slope,rate:slope};
}
function pulse(list,t){
  let y=0;
  for(const [start,rise,end,fall,level] of list)
    y+=level*smooth(start,start+rise,t)*smooth(end+fall,end,t);
  return y;
}

function makeCar(id,driver){
  const p=SPEC[id], d=vesselFrame(0), v=driver.pace[0][1], heading=driver.course[0][1];
  const x=id?1.32:-1.44,z=id?20.83:21.33;
  const pos=fromDeck(d,x+p.cgZ*sin(heading),p.cgY,z+p.cgZ*cos(heading));
  const vX=v*sin(heading),vZ=v*cos(heading),ySlope=d.roll*vX+d.pitch*vZ;
  const vy=d.dy+x*d.dr+(z-PIVOT)*d.dp+ySlope;
  const c={id,p,driver,ms:p.mass-2*(p.unsprung[0]+p.unsprung[1]),
    X:pos.x,Y:pos.y,Z:pos.z,VX:vX,VY:vy,VZ:vZ-BOAT_SPEED,
    yaw:heading,pitch:d.roll*sin(heading)+d.pitch*cos(heading),
    roll:d.roll*cos(heading)-d.pitch*sin(heading),
    hx:0,hy:0,hz:0,wx:0,wy:0,wz:0,
    steer:0,gear:2,rpm:v/p.radius[1]*p.gears[1]*30/PI,shift:0,shiftUntil:-1,
    throttle:0,brake:0,hand:0,traction:[1,1],feedback:0,ax:0,az:0,
    wheels:[],cx:0,cy:0,cz:0,speed:v,course:heading,beta:0,
    lastContact:-100,lastGround:0,preload:1};
  for(let i=0;i<4;i++){
    const axle=i>>1,side=(i&1)?1:-1;
    const m=p.unsprung[axle],X=side*p.track[axle]*.5,Z=p.wheelbase*(.5-axle)-p.cgZ;
    const staticSpring=c.ms*G*(.5+(axle?-1:1)*p.cgZ/p.wheelbase)*.5;
    const staticLoad=staticSpring+m*G,R=p.radius[axle],h=fromDeck(d,x+X*cos(heading)+(Z+p.cgZ)*sin(heading),R,z-X*sin(heading)+(Z+p.cgZ)*cos(heading));
    c.wheels.push({i,axle,side,X,Z,m,Y:h.y,VY:vy,A:0,staticSpring,staticLoad,
      R0:R+staticLoad/p.tyreK[axle],R,omega:v/R,spin:0,steer:0,slip:0,angle:0,load:staticLoad,
      filteredA:0,filteredK:0,water:0,support:1,compression:0,qv:0,deflection:0,temperature:72,
      tc:1,abs:1,hydro:0,fx:0,fy:0,fz:0,hubX:h.x,hubZ:h.z,contact:1});
  }
  return c;
}

// R = Ry(yaw) Rx(-pitch) Rz(roll), with right/up/forward as its columns.
// Keep sea-frame angular momentum and transform inverse inertia through R.
function kinematics(c,d){
  const s=sin(c.yaw),k=cos(c.yaw),p=sin(c.pitch),a=cos(c.pitch),r=sin(c.roll),b=cos(c.roll);
  c.rrx=k*b-s*p*r; c.rry=a*r; c.rrz=-s*b-k*p*r;
  c.ux=-k*r-s*p*b; c.uy=a*b; c.uz=s*r-k*p*b;
  c.fx=s*a; c.fy=p; c.fz=k*a;
  const inv=c.p.inertia;
  const ox=(c.rrx*c.hx+c.rry*c.hy+c.rrz*c.hz)/inv[0];
  const oy=(c.ux*c.hx+c.uy*c.hy+c.uz*c.hz)/inv[1];
  const oz=(c.fx*c.hx+c.fy*c.hy+c.fz*c.hz)/inv[2];
  c.wx=c.rrx*ox+c.ux*oy+c.fx*oz;
  c.wy=c.rry*ox+c.uy*oy+c.fy*oz;
  c.wz=c.rrz*ox+c.uz*oy+c.fz*oz;
  const m=toDeck(d,c.X,c.Y,c.Z), vel=relative(d,m.x,m.y,m.z,c.VX,c.VY,c.VZ);
  c.cx=m.x;c.cy=m.y;c.cz=m.z;
  c.vx=vel.x;c.vy=vel.y;c.vz=vel.z;
  c.speed=sqrt(c.vx*c.vx+c.vz*c.vz);
  c.course=atan2(c.vx,c.vz);c.beta=c.course-c.yaw;
  c.yawRate=c.wy-p/a*(s*c.wx+k*c.wz);
  c.pitchRate=s*c.wz-k*c.wx;
  c.rollRate=(s*c.wx+k*c.wz)/a;
  for(const w of c.wheels){
    const rise=w.Y-c.Y, v=(rise-c.rry*w.X-c.fy*w.Z)/max(.35,c.uy);
    w.compression=v+c.p.cgY-w.R;
    w.rx=c.rrx*w.X+c.ux*v+c.fx*w.Z;
    w.rz=c.rrz*w.X+c.uz*v+c.fz*w.Z;
    w.qv=(w.VY-c.VY-c.wz*w.rx+c.wx*w.rz)/max(.35,c.uy);
    w.hubX=c.X+w.rx; w.hubZ=c.Z+w.rz;
    const h=toDeck(d,w.hubX,w.Y,w.hubZ);
    w.x=h.x;w.y=h.y;w.z=h.z;
    const vel=relative(d,h.x,h.y,h.z,
      c.VX+c.wy*w.rz-c.wz*rise+c.ux*w.qv,w.VY,c.VZ+c.wx*rise-c.wy*w.rx+c.uz*w.qv);
    w.vx=vel.x; w.vy=vel.y; w.vz=vel.z;
  }
}

function drive(c,t,dt){
  const {p,driver,speed}=c;
  const sp=demand(driver.pace,t), hd=demand(driver.course,t);
  const targetA=hd.rate*speed, v=max(9,speed);
  const rearSlip=clamp(targetA/(G*p.cornering)-(.5*p.wheelbase+p.cgZ)*hd.rate/v,-.081,.081);
  const heading=hd.value+rearSlip;
  let delta=p.wheelbase*hd.rate/v+.97*(heading-c.yaw)+.10*(hd.rate-c.yawRate)
       +.50*(hd.value-c.course)+pulse(driver.flick,t);
  // Countersteer into developing oversteer. The differential controller
  // progressively requests an engine torque cut when the rears break away.
  delta+=Math.sign(c.beta)*.88*max(0,abs(c.beta)-.064);
  // Aim for the center of each finishing lane as the steering unwinds.
  delta-=smooth(15.92,16.84,t)*clamp((c.cx-driver.lane)*.095,-.085,.085);
  c.steer+=clamp((clamp(delta,-.41,.41)-c.steer)*dt/.056,-1.54*dt,1.54*dt);
  for(const w of c.wheels){
    const tangent=Math.tan(c.steer);
    w.steer=w.axle?0:Math.atan(tangent/(1-w.X*tangent/p.wheelbase));
  }
  const error=sp.value-speed, lift=smooth(12.12,12.32,t)*smooth(13.27,13.08,t);
  c.feedback=clamp(c.feedback+error*dt,-1.3,1.3)*(1-dt*lift*4);
  const acceleration=sp.rate+3.05*error+1.62*c.feedback;
  const wheels=c.wheels, rev=.5*(wheels[2].omega+wheels[3].omega)*30/PI;
  let ratio=p.gears[c.gear-1];
  const lockRPM=rev*ratio;
  if(t-c.shiftUntil>.35 && lift<.1 && t>0.19){
    const up=lockRPM>p.upshift&&c.gear<p.gears.length&&acceleration>0;
    const down=lockRPM<p.downshift&&c.gear>1&&rev*p.gears[c.gear-2]<p.upshift*.95;
    if(up||down){ c.gear+=up?1:-1; c.shiftUntil=t+p.shiftTime; }
  }
  ratio=p.gears[c.gear-1];
  const remaining=(c.shiftUntil-t)/p.shiftTime;
  c.shift=smooth(0,.31,remaining)*smooth(1,.87,remaining);
  c.rpm+=clamp((max(900,rev*ratio)-c.rpm)*dt/.043,-22000*dt,22300*dt);
  const cap=p.engineTorque*ratio*.874*clamp(1-.44*sq(c.rpm/p.upshift-.65),.65,1);
  const demanded=acceleration*(p.mass+2*(p.wheelInertia[0]/sq(p.radius[0])+p.wheelInertia[1]/sq(p.radius[1])))
       +.61*p.cdA*sq(speed-BOAT_SPEED)+.013*p.mass*G;
  const throttle=sat(demanded*p.radius[1]/cap)*(1-lift),brake=sat(-demanded/(1.27*p.mass*G))*(1-lift);
  c.throttle+=(throttle-c.throttle)*min(1,dt/.052);
  c.brake+=(brake-c.brake)*min(1,dt/.047);
  c.hand=pulse(driver.rearBrake,t);
  const overrun=28*(1-c.throttle)*(.55+.45*c.brake)*(1-.87*lift);
  const stability=1-.92*smooth(.063,.125,abs(c.beta));
  c.driveTorque=(c.throttle*cap*stability-overrun)*(1-c.shift);
  c.brakeForce=c.brake*p.mass*G*1.27;
}

// The carrier has a flat central tread with a radiused shoulder. At the
// gunwale, solve the two arcs in section, including the outboard normal
// and the loss of usable footprint. A drooped tyre must climb the return.
// A separate closest-point test resolves the tangent and hard end of the
// hatch. 'dist' is measured along the normal in all three cases.
function surface(w,c,heading){
  const x=w.x,z=w.z,y=w.y;
  let nx=0,ny=1,nz=0,dist=y,coverage=1,metal=false,rim=0;
  if(z>332&&z<358){
    const a=x-HATCH.x,b=z-HATCH.z,s=RL+a*RS+b*RC,u=a*RC-b*RS;
    if(s>0&&s<RL+.32&&abs(u)<.5*HATCH.width){
      metal=true;
      const g=profile(min(s,RL),true,u),h=profile(min(s,RL),false,u),gx=abs(u)<.80?(profile(min(s,RL),false,u+.001)-profile(min(s,RL),false,u-.001))*500:0;
      if(s+(y-h)*g/(1+g*g)<=RL){
        ny=1/sqrt(1+g*g+gx*gx);nx=-(RS*g+RC*gx)*ny;nz=-(RC*g-RS*gx)*ny;dist=(y-h)*ny;
      }else{
        const r=sqrt(sq(y-HATCH.rise)+sq(s-RL));
        dist=r; nx=(s-RL)*RS/r;ny=(y-HATCH.rise)/r;nz=(s-RL)*RC/r;
      }
    }
  }
  if(x>53&&z>220&&z<322){
    const ca=cos(heading),sa=sin(heading);
    const r=lipRadius(z),rt=.052,b=.5*c.p.tread[w.axle],half=b-rt;
    const ux=x-half*ca,uz=z+half*sa,ri=w.R0-rt;
    let j=ux-edge(uz)+r;
    if(j>0){
      // Minimize separation along the tyre circumference. The closest
      // shoulder point moves fore/aft as the wheel crosses the cutout.
      let offset=0,k=0,slope=0;
      for(let i=0;i<4;i++){
        const station=uz+offset*ca,rad=sqrt(ri*ri-offset*offset);
        slope=sheer(station,true)-scupper(station,true);
        j=max(0,ux+offset*sa-edge(station)+r);
        k=y-rad+r;
        if(i===3)break;
        const slopeX=sa-ca*slope,m=offset/rad;
        const den=max(.12,sq(slopeX)+sq(m)+k*(1+m*m)/rad);
        offset=clamp(offset-(j*slopeX+k*m)/den,-ri*.80,ri*.80);
      }
      const l=max(.00001,sqrt(j*j+k*k)),norm=1/sqrt(l*l+sq(j*slope));
      dist=w.R0+(l-r)*l*norm-rt;
      nx=j*norm; ny=k*norm; nz=-j*slope*norm;
      rim=half;
      coverage=.19*max(0,ny);
      if(k<=0||j>r+rt) coverage=0;
    }else{
      coverage=clamp(.19-j/(2*b),.19,1);
      rim=b*(1-coverage);
    }
  }
  w.nx=nx; w.ny=ny; w.nz=nz; w.metal=metal;
  w.deflection=max(0,w.R0-dist);
  w.nv=w.vx*nx+w.vy*ny+w.vz*nz;
  const softness=.48+.52*sqrt(coverage);
  const a=w.axle,p=c.p,q=w.deflection;
  const elastic=p.tyreK[a]*q+14e6*sq(max(0,q-.017))+425e6*sq(max(0,q-.036));
  const damp=p.tyreC[a]*w.nv*(1+min(1,q*25)+8.4*smooth(.018,.035,q))*smooth(0,.003,q);
  // During rebound a viscoelastic tread unloads monotonically to zero.
  // Limiting its dissipative stress avoids tension and spurious re-hits.
  const normal=damp>elastic*.66 ? .34*elastic*exp(-min(12,(damp/max(.0001,elastic)-.66)/.34)) : elastic-damp;
  w.load=q>0&&coverage>0 ? max(0,normal*softness) : 0;
  w.support=w.load>0?coverage*smooth(0,.003,q):0;
  w.contact=w.load>0?1:0;
  w.rimOffset=rim;
}

// Sparse strips swept by the two front treads; segment position, direction
// and time of entry are stored in longitudinal bins. The rear can hit a
// drier swath or miss it completely when sliding.
function wetPatch(w,c,tracks,t){
  const a=water(w.x,w.z,t);
  const row=(w.z*4)|0,ix=4*row;
  let depleted=0;
  for(let j=ix;j<ix+4;j++){
    const strip=tracks[j];
    if(!strip)continue;
    const age=t-strip.t;
    if(age<.014||age>1.0)continue;
    const across=(w.x-strip.x)*strip.c-(w.z-strip.z)*strip.s;
    depleted=max(depleted,.72*exp(-age*4)*smooth(.242,.033,abs(across)));
  }
  if(!w.axle&&w.contact){
    const j=ix+2*c.id+w.i;
    if(!tracks[j])tracks[j]={x:w.x,z:w.z,t,c:cos(c.course),s:sin(c.course)};
  }
  w.depthBefore=a.depth;
  w.water=a.depth*(1-depleted);w.wvx=a.vx*(1-depleted);w.wvz=a.vz*(1-depleted);
}

function tyre(w,c,tracks,t,dt){
  const p=c.p,a=w.axle,h=c.yaw+w.steer;
  surface(w,c,h);
  wetPatch(w,c,tracks,t);
  const {nx,ny,nz,load}=w;
  const sh=sin(h),ch=cos(h);
  // Steered rolling axis projected on the local tangent plane.
  const dot=nx*sh+nz*ch, inv=1/sqrt(max(.0001,1-dot*dot));
  const fx=(sh-nx*dot)*inv, fy=-ny*dot*inv, fz=(ch-nz*dot)*inv;
  const rx=ny*fz-nz*fy,ry=nz*fx-nx*fz,rz=nx*fy-ny*fx;
  const u=w.vx*fx+w.vy*fy+w.vz*fz;
  const side=w.vx*rx+w.vy*ry+w.vz*rz;
  const speed=max(4,abs(u)), R=max(.22,w.R0-w.deflection);
  w.slip=(w.omega*R-u)/speed;
  w.angle=atan2(side,speed);
  const hydro=w.contact*smooth(.00145,.009,w.water)*smooth(12,30,speed);
  const wet=smooth(.00010,.0016,w.water);
  w.hydro+=(hydro-w.hydro)*min(1,dt/(hydro>w.hydro?.017:.071));
  const relaxation=1-exp(-dt*speed/(.185+1.14*w.hydro));
  w.filteredA+=relaxation*(w.angle-w.filteredA);
  w.filteredK+=min(1,2.4*relaxation)*(w.slip-w.filteredK);
  const condition=(1-.10*wet)*(w.metal?.943:1)*(1-.82*w.hydro);
  const temperature=clamp(1-.000060*sq(w.temperature-77),.78,1);
  const mu=p.mu*condition*temperature*clamp(1-.086*(load/w.staticLoad-1),.61,1.07);
  const x=23.8*w.filteredK, y=-p.cornering*w.filteredA;
  const q=sqrt(x*x+y*y)+.0000001;
  const stiffness=mu*tanh(q/mu)/q*(1-.11*smooth(2.2,7.4,q));
  const traction=load*stiffness*x,corner=load*stiffness*y;
  // Momentum lost parting the film, capped by the supported tread.
  const waterDrag=230*c.p.tread[a]*w.water*speed*w.support;
  const waterX=waterDrag*(w.wvx-w.vx),waterZ=waterDrag*(w.wvz-w.vz);
  w.fx=nx*load+traction*fx+corner*rx+waterX;
  w.fy=ny*load+traction*fy+corner*ry;
  w.fz=nz*load+traction*fz+corner*rz+waterZ;
  w.grip=mu; w.lon=traction; w.lat=corner; w.u=u;
  const heat=abs(traction*w.slip*u)+abs(corner*side);
  w.temperature+=dt*(heat*.000061-(w.temperature-32)*(.0033+.043*wet*w.contact));
  // The driveline never sets wheel speed. A clutch LSD, slip-responsive
  // torque cut and independent ABS modulate torques on the spinning masses.
  const targetTC=1-smooth(.065,.185,w.slip),targetABS=smooth(-.18,-.063,w.slip);
  w.tc+=(targetTC-w.tc)*min(1,dt/(targetTC<w.tc?.009:.085));
  w.abs+=(targetABS-w.abs)*min(1,dt/(targetABS<w.abs?.008:.052));
  const other=c.wheels[w.i^1], diff=clamp(18*(other.omega-w.omega),-234,234);
  const drive=a?c.driveTorque*.5*w.tc+diff:0;
  const brake=c.brakeForce*.5*(a?1-p.brakeBias:p.brakeBias)*w.abs*w.R
    + (a?c.hand*1390:0);
  const resistance=load*.0127*R+.034*w.omega;
  const wheelTorque=drive-traction*R-resistance-min(brake,max(0,w.omega*p.wheelInertia[a]/dt+drive-traction*R-resistance));
  w.angularAcceleration=wheelTorque/p.wheelInertia[a];
  w.wheelTorque=wheelTorque;
  // Progressive springs, lever-rate bump rubbers, droop strap, damping
  // and an antiroll bar. Springs act between sprung and unsprung masses.
  const displacement=w.compression,velocity=w.qv;
  const jounce=max(0,displacement-p.bump[a]*.49),strap=max(0,-displacement-p.droop[a]*.86);
  const spring=w.staticSpring+p.spring[a]*displacement+
    p.antiRoll[a]*(displacement-other.compression);
  // Large-stroke hydraulic cushion and a velocity-sensitive rebound valve.
  const damp=p.damper[a]*velocity*((velocity>0?.89:1.15)+(velocity>0?2.05:9.6)*smooth(.018,.052,displacement));
  const stop=28e6*jounce*jounce + 160e6*sq(max(0,displacement-p.bump[a]*.85))
    -80e6*strap*strap + (jounce>0?12300*smooth(0,.018,jounce)*max(0,velocity):0);
  w.spring=spring+damp+stop;
}

function forces(c,d,tracks,t,dt){
  const p=c.p;
  drive(c,t,dt);
  const windX=-1.45,windZ=-2.1;
  const u=c.VX-windX,v=c.VZ-windZ,air=sqrt(u*u+v*v);
  const lateral=u*c.rrx+v*c.rrz,down=.6125*p.clA*air*air;
  const drag=.6125*p.cdA*air,slipDrag=.57*air*lateral;
  let Fx=-drag*u-c.ux*down-slipDrag*c.rrx, Fy=-c.ms*G-c.uy*down,
      Fz=-drag*v-c.uz*down-slipDrag*c.rrz;
  let Mx=c.fz*(p.copZ-p.aeroBalance*smooth(.022,.055, -c.wheels[0].compression-c.wheels[1].compression))*down-c.wx*83,My=-c.wy*49,Mz=-c.fx*p.copZ*down-c.wz*51;
  c.downforce=down;c.grounded=0;
  for(const w of c.wheels){
    tyre(w,c,tracks,t,dt);
    c.grounded+=w.contact;
    const fy=d.sr*w.fx+d.cr*w.fy;
    const x=d.cr*w.fx-d.sr*w.fy,y=d.cp*fy+d.sp*w.fz,z=d.cp*w.fz-d.sp*fy;
    const sy=w.spring;
    w.A=(y-sy)/w.m-G;
    Fx+=x; Fy+=sy; Fz+=z;
    const h=w.Y-c.Y-w.R0+w.deflection;
    const rx=w.rx-w.rimOffset*c.rrx,rz=w.rz-w.rimOffset*c.rrz;
    Mx+=h*z-w.rz*sy-c.rrx*w.wheelTorque;
    My+=rz*x-rx*z;
    Mz+=w.rx*sy-h*x-c.rrz*w.wheelTorque;
  }
  c.AX=Fx/p.mass;c.AY=Fy/c.ms;c.AZ=Fz/p.mass;
  c.MX=Mx;c.MY=My;c.MZ=Mz;
  c.ax=d.cr*c.AX+d.sr*(d.cp*c.AY-d.sp*c.AZ);
  c.az=d.sp*c.AY+d.cp*c.AZ;
  if(c.grounded)c.lastGround=t;
}
function advance(c,dt){
  const half=.5*dt*dt;
  c.X+=dt*c.VX+half*c.AX; c.Y+=dt*c.VY+half*c.AY; c.Z+=dt*c.VZ+half*c.AZ;
  c.VX+=dt*c.AX;c.VY+=dt*c.AY;c.VZ+=dt*c.AZ;
  c.hx+=dt*c.MX;c.hy+=dt*c.MY;c.hz+=dt*c.MZ;
  c.pitch+=dt*c.pitchRate;c.yaw+=dt*c.yawRate;c.roll+=dt*c.rollRate;
  for(const w of c.wheels){
    w.Y+=dt*w.VY+half*w.A;
    w.VY+=dt*w.A;
    w.spin+=dt*w.omega+half*w.angularAcceleration;
    w.omega+=dt*w.angularAcceleration;
  }
}

// Convex bumper, fender & haunch outlines at rubbing-strip height. The
// mirrors have their own swept boxes and are checked separately. Convex
// separating axes locate the actual closest face/vertex pair, not CGs.
function outline(p){
  const a=p.width*.5,b=p.length*.5;
  const starboard=[[a-.32,-b],[a-.096,.098-b],[a,-b+.52],[a,b-.58],[a-.09,b-.205],[a-.34,b]];
  return starboard.concat(starboard.slice().reverse().map(([x,z])=>[-x,z]));
}
const OUTLINES=SPEC.map(outline);
function hull(c,level=.455){
  const x=c.X+c.ux*(level-c.p.cgY)-c.fx*c.p.cgZ;
  const z=c.Z+c.uz*(level-c.p.cgY)-c.fz*c.p.cgZ;
  return OUTLINES[c.id].map(v=>({x:x+c.rrx*v[0]+c.fx*v[1],z:z+c.rrz*v[0]+c.fz*v[1]}));
}
function faces(a,b,hit,flip){
  let v=a[a.length-1];
  for(const q of a){
    const x=q.x-v.x,z=q.z-v.z,inv=1/sqrt(x*x+z*z),nx=z*inv,nz=-x*inv;
    let gap=Infinity,point=b[0];
    for(const r of b){
      const sep=(r.x-v.x)*nx+(r.z-v.z)*nz;
      if(sep<gap){gap=sep;point=r}
    }
    if(gap>hit.gap){
      const f=sat(((point.x-v.x)*x+(point.z-v.z)*z)*inv*inv);
      hit.gap=gap;hit.nx=nx*flip;hit.nz=nz*flip;
      hit.x=.5*(point.x+v.x+f*x);hit.z=.5*(point.z+v.z+f*z);
    }
    v=q;
  }
}
function clearance(a,b){
  const h={gap:-Infinity,nx:0,nz:0,x:0,z:0};
  faces(a,b,h,1);faces(b,a,h,-1);
  return h;
}
function pointVelocity(c,x,y,z){
  return {x:c.VX+c.wy*(z-c.Z)-c.wz*(y-c.Y),z:c.VZ+c.wx*(y-c.Y)-c.wy*(x-c.X)};
}
function impulseArm(c,x,y,z,nx,nz){
  return {x:(y-c.Y)*nz,y:(z-c.Z)*nx-(x-c.X)*nz,z:-(y-c.Y)*nx};
}
function inertiaProduct(c,l,m){
  return ((c.rrx*l.x+c.rry*l.y+c.rrz*l.z)*(c.rrx*m.x+c.rry*m.y+c.rrz*m.z)/c.p.inertia[0]
    +(c.ux*l.x+c.uy*l.y+c.uz*l.z)*(c.ux*m.x+c.uy*m.y+c.uz*m.z)/c.p.inertia[1]
    +(c.fx*l.x+c.fy*l.y+c.fz*l.z)*(c.fx*m.x+c.fy*m.y+c.fz*m.z)/c.p.inertia[2]);
}
function momentum(c){
  return {p:[c.VX*c.p.mass,c.VY*c.ms+c.wheels.reduce((u,w)=>u+w.VY*w.m,0),c.VZ*c.p.mass],
    h:[c.hx,c.hy,c.hz],x:[c.X,c.Y,c.Z]};
}
function collide(cars,d,dt,audit){
  const [a,b]=cars;
  if(abs(a.X-b.X)>6.8||abs(a.Z-b.Z)>6.8)return;
  const h=clearance(hull(a),hull(b));
  audit.minimumGap=min(audit.minimumGap,h.gap);
  if(h.gap>.05)return;
  const x=h.x,z=h.z,y=.5*(a.Y+b.Y)-.035;
  const va=pointVelocity(a,x,y,z),vb=pointVelocity(b,x,y,z);
  const nx=h.nx,nz=h.nz,tx=-nz,tz=nx;
  const dvx=vb.x-va.x,dvz=vb.z-va.z;
  const vn=dvx*nx+dvz*nz,vt=dvx*tx+dvz*tz;
  if(vn>=-.000001||h.gap>.00012-dt*vn)return;
  const na=impulseArm(a,x,y,z,nx,nz),nb=impulseArm(b,x,y,z,nx,nz);
  const ta=impulseArm(a,x,y,z,tx,tz),tb=impulseArm(b,x,y,z,tx,tz);
  const invM=1/a.p.mass+1/b.p.mass;
  const Knn=invM+inertiaProduct(a,na,na)+inertiaProduct(b,nb,nb);
  const Ktt=invM+inertiaProduct(a,ta,ta)+inertiaProduct(b,tb,tb);
  const Knt=inertiaProduct(a,na,ta)+inertiaProduct(b,nb,tb);
  const e=abs(vn)<.18?0:.34,mu=.23;
  let jn=0,jt=0;
  for(let k=0;k<5;k++){
    jn=max(0,(-(1+e)*vn-Knt*jt)/Knn);
    jt=clamp(-(vt+Knt*jn)/Ktt,-mu*jn,mu*jn);
  }
  const before=cars.map(momentum);
  const ix=jn*nx+jt*tx,iz=jn*nz+jt*tz;
  for(const c of cars){
    const sign=c===a?-1:1;
    c.VX+=sign*ix/c.p.mass;c.VZ+=sign*iz/c.p.mass;
    c.hx+=sign*(y-c.Y)*iz;
    c.hy+=sign*((z-c.Z)*ix-(x-c.X)*iz);
    c.hz-=sign*(y-c.Y)*ix;
    c.lastContact=d.t;
    kinematics(c,d);
  }
  const point=toDeck(d,x,y,z);
  const features=cars.map(c=>({x:(x-c.X)*c.rrx+(z-c.Z)*c.rrz,z:(x-c.X)*c.fx+(z-c.Z)*c.fz+c.p.cgZ}));
  const deltaK=vn*jn+vt*jt+.5*(Knn*jn*jn+2*Knt*jn*jt+Ktt*jt*jt);
  audit.impacts.push({t:d.t,...point,features,gap:h.gap,nx,nz,vn,vt,jn,jt,deltaK,before,after:cars.map(momentum)});
}

function sampleCar(c,d){
  const p=c.p;
  const r=toDeck(d,c.X-p.cgY*c.ux-p.cgZ*c.fx,c.Y-p.cgY*c.uy-p.cgZ*c.fy,c.Z-p.cgY*c.uz-p.cgZ*c.fz);
  // Exact sea -> deck basis for rendered YXZ angles.
  const F=d.cp*c.fy-d.sp*c.fz,U=d.cp*c.uy-d.sp*c.uz,R=d.cp*c.rry-d.sp*c.rrz;
  const yaw=atan2(d.cr*c.fx+d.sr*F,d.sp*c.fy+d.cp*c.fz);
  const pitch=Math.asin(clamp(-d.sr*c.fx+d.cr*F,-1,1));
  const roll=atan2(-d.sr*c.rrx+d.cr*R,-d.sr*c.ux+d.cr*U);
  return {x:r.x,y:r.y,z:r.z,yaw,pitch,roll,vx:c.vx,vy:c.vy,vz:c.vz,ayaw:c.yawRate,
    ax:c.ax,az:c.az,speed:c.speed,steer:c.steer,throttle:c.throttle,brake:c.brake,rpm:c.rpm,
    gear:c.gear,shift:c.shift,wheels:c.wheels.map(w=>({
      x:w.x,y:w.y,z:w.z,spin:w.spin,omega:w.omega,steer:w.steer,load:w.load,slip:w.slip,
      angle:w.angle,water:w.water,support:w.support,compression:w.compression,
      deflection:w.deflection,hydro:w.hydro,grip:w.grip
    }))};
}
function blendState(a,b,f){
  const out={};
  for(const k in a){
    if(k==='wheels')out.wheels=a.wheels.map((w,i)=>blendState(w,b.wheels[i],f));
    else if(k==='gear')out.gear=f<.5?a.gear:b.gear;
    else out[k]=a[k]+(b[k]-a[k])*f;
  }
  return out;
}

function newAudit(){
  return {steps:0,impacts:[],minimumGap:Infinity,edge:[],release:[null,null],land:[null,null],
    minimumGlass:[Infinity,Infinity],hatchMargin:[Infinity,Infinity],maxOutside:-Infinity,
    metrics:SPEC.map(()=>({minClearance:Infinity,minLoad:Infinity,maxLoad:0,
      minCompression:Infinity,maxCompression:-Infinity,maxDeflection:0,
      minOmega:Infinity,maxOmega:0,peakSlip:0,peakSide:0,peakHydro:0,peakWater:0,
      maxAirForce:0,peakRecovery:0,maxSideAcceleration:0,bodySlip:0,
      missing:[0,0,0,0],launch:[null,null,null,null],touch:[null,null,null,null]}))};
}
function eventState(c,t){
  return {t,x:c.cx,z:c.cz,y:c.cy,vx:c.vx,vy:c.vy,vz:c.vz,speed:c.speed,
    yaw:c.yaw,pitch:c.pitch,roll:c.roll,wy:c.wy,pitchRate:c.pitchRate,
    rollRate:c.rollRate,grounded:c.grounded,loads:c.wheels.map(w=>w.load),momentum:momentum(c)};
}
function inspect(c,d,dt,a){
  const j=c.id,m=a.metrics[j],z=c.cz,t=d.t,p=c.p;
  m.bodySlip=max(m.bodySlip,abs(c.beta));
  m.maxSideAcceleration=max(m.maxSideAcceleration,abs(c.ax*cos(c.yaw)-c.az*sin(c.yaw)));
  // Fixed lower sill, floor and splitter checks at the actual rigid corners.
  const f=d.cp*c.fy-d.sp*c.fz,r=d.cp*c.rry-d.sp*c.rrz,u=d.cp*c.uy-d.sp*c.uz;
  const pitch=d.cr*f-d.sr*c.fx,roll=d.cr*r-d.sr*c.rrx,up=d.cr*u-d.sr*c.ux;
  const h=c.cy+(p.clearance-p.cgY)*up-p.cgZ*pitch;
  if(z<331||z>359){
    const low=h-abs(roll)*.935-abs(pitch)*2.21;
    m.minClearance=min(m.minClearance,low);
  }else{
    for(const sx of [-.935,.935]){
      for(const sz of [-2.21,-1.35,0,1.35,2.21]){
        const x=c.cx+c.rrx*sx+c.fx*(sz-p.cgZ)+c.ux*(p.clearance-p.cgY);
        const zz=z+c.rrz*sx+c.fz*(sz-p.cgZ)+c.uz*(p.clearance-p.cgY);
        m.minClearance=min(m.minClearance,h+roll*sx+pitch*sz-ramp(x,zz));
      }
    }
  }
  if(abs(z-252)<3.5){
    const xInner=c.cx-abs(c.rrx)*1.14-abs(c.fx)*2.6;
    const dz=max(0,abs(z-252.22)-2.92);
    a.minimumGlass[j]=min(a.minimumGlass[j],sqrt(sq(max(0,xInner-47.94))+dz*dz));
  }
  for(const w of c.wheels){
    m.minLoad=min(m.minLoad,w.load);m.maxLoad=max(m.maxLoad,w.load);
    m.minCompression=min(m.minCompression,w.compression);m.maxCompression=max(m.maxCompression,w.compression);
    m.maxDeflection=max(m.maxDeflection,w.deflection);
    m.minOmega=min(m.minOmega,w.omega);m.maxOmega=max(m.maxOmega,w.omega);
    m.peakSlip=max(m.peakSlip,abs(w.slip)); m.peakSide=max(m.peakSide,abs(w.angle));
    m.peakHydro=max(m.peakHydro,w.hydro);m.peakWater=max(m.peakWater,w.water);
    if(!w.support)m.maxAirForce=max(m.maxAirForce,abs(w.fx)+abs(w.fy)+abs(w.fz));
    if(!w.contact&&z<344)m.missing[w.i]+=dt;
    if(z>333&&z<359){
      const s=RL+(w.x-HATCH.x)*RS+(w.z-HATCH.z)*RC;
      if(s>=0&&s<RL){
        const transverse=abs((w.x-HATCH.x)*RC-(w.z-HATCH.z)*RS);
        a.hatchMargin[j]=min(a.hatchMargin[j],HATCH.width*.5-transverse-p.tread[w.axle]*.5);
      }
      if(!w.contact&&z>351&&!m.launch[w.i])m.launch[w.i]=t;
    }
    if(z>360&&a.release[j]&&w.contact&&!m.touch[w.i])m.touch[w.i]=t;
    if(c.id===1&&w.i===3&&z>254&&z<307){
      const gap=w.x-edge(w.z);
      a.maxOutside=max(a.maxOutside,gap);
      const unsupported=!!(a.edge.length%2);
      if(!w.contact!==unsupported)a.edge.push({t,x:w.x,y:w.y,z:w.z,gap,load:w.load,compression:w.compression,vy:w.vy,contact:w.contact});
      if(a.edge.length>=2)m.peakRecovery=max(m.peakRecovery,w.load);
    }
  }
  if(z>351&&z<359&&!c.grounded&&!a.release[j])a.release[j]=eventState(c,t);
  if(z>360&&a.release[j]&&c.grounded&&!a.land[j])a.land[j]=eventState(c,t);
}
function frameOf(times,t){
  if(t==null)return null;
  let l=0,r=times.length-1;
  while(r-l>1){const m=(l+r)>>1;if(times[m]<=t)l=m;else r=m}
  return l+(t-times[l])/(times[r]-times[l]);
}

/** Fixed-step sea-frame solve with denser steps near transient contacts.
 *  Frames are passive observations. No step length depends on frame timing.
 *  Optional second argument is for headless QA/driver tuning only.
 */
export function simulate(times,options={}){
  if(times.length<2)throw new Error('Expected a strictly increasing action clock');
  const drivers=options.drivers||DRIVERS;
  const cars=drivers.map((cmd,i)=>makeCar(i,cmd));
  const tracks=[],audit=newAudit(),frames=[];
  const frequency=options.rate||480,scale=frequency*3;
  const last=times[times.length-1];
  let tick=0,i=0,prior=null,previousT=0;
  while(i<times.length){
    const t=tick/scale,d=vesselFrame(t);
    const dense=(t>5.24&&t<6.03)||(t>8.46&&t<9.55)||(t>11.82&&t<13.55);
    const n=dense?1:3,dt=n/scale;
    for(const c of cars)kinematics(c,d);
    collide(cars,d,dt,audit);
    for(const c of cars){
      forces(c,d,tracks,t,dt);
      if(options.audit!==false)inspect(c,d,dt,audit);
    }
    if(options.step)options.step(cars,t,d,audit,dt);
    audit.steps++;
    if(times[i]<=t+dt+1e-12){
      let now=null;
      if(!options.skipFrames)now=cars.map(c=>sampleCar(c,d));
      while(i<times.length&&times[i]<=t+1e-12){
        const f=prior?sat((times[i]-previousT)/(t-previousT)):1;
        if(now)frames.push({t:times[i],cars:f>=1?now:now.map((b,j)=>blendState(prior[j],b,f))});
        i++;
      }
      prior=now;previousT=t;
    }
    if(t>last+.05)throw new Error('Invalid action clock');
    for(const c of cars)advance(c,dt);
    tick+=n;
  }
  const events={contact:frameOf(times,audit.impacts[0]?.t),edgeOut:frameOf(times,audit.edge[0]?.t),
    edgeIn:frameOf(times,audit.edge[1]?.t),release:audit.release.map(v=>frameOf(times,v?.t)),
    land:audit.land.map(v=>frameOf(times,v?.t))};
  return {frames,events,audit};
}
