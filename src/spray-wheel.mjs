import {flight,mix,randomStream,sat,smooth} from './spray-motion.mjs';

const {sin,cos,exp,sqrt,hypot,min,max,abs}=Math;
const film=d=>1-exp(-max(0,d)/.00053);
const deep=d=>smooth(.0012,.008,d);

// A time sample is a *source* state. In particular the rear wheels have
// already seen the strips cleared by the front tyres in the dynamics solve.
function wheelPath(frames,flow,id) {
  const car=id>>2,wheel=id&3,rear=wheel>=2,hand=wheel&1?1:-1;
  const radius=.335+.005*car+(rear?.020:0);
  const halfWidth=rear?.1725:car?.1375:.14;
  const points=frames.map((frame,i)=>{
    const c=frame.cars[car],w=c.wheels[wheel],t=frame.t;
    const a=frames[max(0,i-1)],b=frames[min(frames.length-1,i+1)];
    const u=a.cars[car].wheels[wheel],v=b.cars[car].wheels[wheel];
    const inv=1/(b.t-a.t),water=flow.water(w.x,w.z,t);
    const depth=w.water,ratio=water.depth>0?sat(depth/water.depth):0;
    // Move the remaining footprint inboard as the shoulder rolls off the lip.
    const x=min(w.x-(1-w.support)*halfWidth*w.x/Math.max(1,abs(w.x)),flow.edge(w.z)-.004);
    const z=w.z,y=flow.ground(x,z);
    return {t,x,y,z,angle:c.yaw+w.steer,hub:w.y,
      vx:(v.x-u.x)*inv,vy:(v.y-u.y)*inv,vz:(v.z-u.z)*inv,
      wx:water.vx*ratio,wz:water.vz*ratio,depth,spin:w.spin,roll:radius*w.omega,
      support:w.support,load:w.load,slip:w.slip,side:w.angle};
  });
  let index=0;
  function sample(t,p) {
    while(index>0&&points[index].t>t) index--;
    while(index<points.length-2&&points[index+1].t<t) index++;
    const a=points[index],b=points[index+1],u=sat((t-a.t)/(b.t-a.t));
    const pre=min(0,t-a.t);
    p.vx=mix(a.vx,b.vx,u); p.vz=mix(a.vz,b.vz,u);
    // Short pre-roll from the measured initial hub velocity. At frame zero
    // the running cars already have a wake behind them.
    p.x=mix(a.x,b.x,u)+p.vx*pre; p.z=mix(a.z,b.z,u)+p.vz*pre;
    p.y=mix(a.y,b.y,u);
    const angle=mix(a.angle,b.angle,u);
    p.s=sin(angle); p.c=cos(angle);
    p.wx=mix(a.wx,b.wx,u); p.wz=mix(a.wz,b.wz,u);
    p.roll=mix(a.roll,b.roll,u);
    const speed=hypot(p.vx-p.wx,p.vz-p.wz);
    p.speed=min(48,.65*speed+.35*abs(p.roll));
    p.depth=mix(a.depth,b.depth,u);
    p.wet=film(p.depth); p.deep=deep(p.depth);
    const support=mix(a.support,b.support,u),load=mix(a.load,b.load,u);
    p.strength=sqrt(max(0,support))*smooth(0,1150,load)*smooth(.8,13,p.speed)*
      (.7+.43*sat(load/5900))*p.wet;
    p.width=halfWidth*(.35+.65*support);
    p.S=sat(abs(mix(a.slip,b.slip,u))*2.8+abs(mix(a.side,b.side,u))*5.6);
    p.phase=mix(a.spin,b.spin,u)*.69+pre*p.roll/radius+id*12.31;
    p.hand=hand; p.rear=rear;
  }
  return {sample,points,hand,car,wheel};
}

// Zero flank is the tread leaving the patch. The other two jets split the
// film at the leading shoulder. The same launch function feeds all scales.
function launch(p,flank,u,q) {
  const side=!!flank;
  const drive=sin(p.phase+u*3.7)+.53*cos(1.74*p.phase-u*6.6);
  const lateral=side?flank*(.15+.11*u+.064*p.deep):.095*u+.034*p.hand;
  const spread=(1+.22*p.S)*p.speed*lateral;
  const peel=side?.36+.175*u:.743+.092*u*p.hand+.064*drive;
  const back=peel*(.73*p.roll+.27*p.speed);
  const across=p.width*(side?flank*(.91+.07*u):.91*u);
  const along=side?.035+.08*u:-.126-.034*u*u;
  const up=side?.032+.017*u:.039+.018*(1-u*u)+(p.rear?.006:0);
  const lift=up*(.74+.38*p.wet+.83*p.deep+.52*p.S);
  q.x=p.x+p.c*across+p.s*along;
  q.z=p.z-p.s*across+p.c*along;
  q.y=p.y+p.depth+.011+(side?0:.019*(1-u*u));
  q.vx=.86*(p.vx-p.s*back+p.c*spread)+.27*p.wx;
  q.vz=.86*(p.vz-p.c*back-p.s*spread)+.27*p.wz;
  q.vy=p.speed*lift*(.91+.136*drive)+.105;
  q.trailX=.68*p.vx; q.trailZ=.68*p.vz;
}

function seedWheel(flow,path,id) {
  const rnd=randomStream(4711+id*387),p={},q={};
  const step=1/165;
  for(let i=-146;i*step<=flow.end;i++) {
    const t=i*step;
    path.sample(t,p);
    if(!(p.strength>.0005)) continue;
    const flux=p.strength*(.23+p.speed/36)*(1+.72*p.S+.98*p.deep);
    const count=Math.floor(5.35*flux+rnd());
    const puff=rnd()<.56*flux;
    for(let j=puff?-1:0;j<count;j++) {
      const at=t+step*rnd();
      path.sample(at,p);
      if(!(p.strength>.001)) continue;
      const flank=rnd()<.52?0:rnd()<.65?p.hand:-p.hand;
      const seed=rnd(),mist=j<0;
      launch(p,flank,2*rnd()-1,q);
      const variation=.46+1.13*rnd();
      q.vx+=(rnd()-.5)*(mist?5.3:3.5);
      q.vz+=(rnd()-.5)*(mist?6.4:4.9);
      q.vy*=variation;
      if(!flank&&rnd()<.19) {
        // Water carried up the back of the rolling tread peels tangentially.
        const theta=.18+.34*rnd(),arc=.34*sin(theta);
        q.x-=p.s*arc; q.z-=p.c*arc;
        q.y+=.34*(1-cos(theta));
        q.vy+=min(2.8,.15*abs(p.roll)*sin(theta));
      }
      if(mist) {
        const size=(.095+.225*rnd())*(.89+.70*p.deep+.37*p.S);
        flow.release(at,q,5.1+4.5*rnd(),size,.084+.071*p.wet+.076*p.deep,
          .44+.49*rnd(),1,seed);
      } else {
        const size=(.00155+.0058*seed*seed)*(.86+.36*p.wet+.55*p.deep);
        flow.release(at,q,3.3-2.6*seed,size,.25+.27*rnd()+.11*p.deep,
          .31+.41*rnd(),0,seed);
      }
    }
  }
}

function wheelFilm(flow,path,flank,t) {
  const {sheets,drops}=flow.draw;
  const p={},q={},v={},left={},right={};
  const side=!!flank,steps=side?21:45,cols=side?5:9,span=side?.135:.242;
  for(let i=0;i<=steps;i++) {
    const f=i/steps,age=span*f,birth=t-age;
    path.sample(birth,p);
    const stretch=sat(f*(1.25-.36*p.deep-.1*p.S));
    const opacity=p.strength*(side?.71:.57)*smooth(1,.55,stretch);
    for(let j=0;j<cols;j++) {
      const u=2*j/(cols-1)-1;
      launch(p,flank,u,q);
      flight(q,age,.69,v);
      const onDeck=flow.ground(v.x,v.z),height=v.y-onDeck;
      const a=opacity*smooth(0,.022,height);
      const tear=.106+.43*stretch+.25*stretch*stretch+.16*abs(u);
      const edge=abs(u)>.98;
      sheets.put(v.x,max(v.y,onDeck+.001),v.z,
        birth*(side?3.8:3.05)+.14*u,u*(.18+.095*f)+.58*flank,
        a,tear,.26+.25*p.deep+.16*stretch+(edge?.13:0),.03);
      if(edge) {
        const last=j?right:left;
        const alpha=a*(.48+.42*sin(p.phase*.26+u))*smooth(1,.55,stretch);
        if(i>0&&alpha>.007&&last.a>.007) {
          drops.put(last.x,last.y,last.z,.0023+.0058*p.strength,
            v.x,v.y,v.z,min(alpha,last.a),.39+.18*u,2,f);
        }
        last.x=v.x;last.y=v.y;last.z=v.z;last.a=alpha;
      }
    }
  }
  sheets.finish(cols);
}

function impactTime(events,frames) {
  const f=events?.contact;
  if(!Number.isFinite(f)||f<0||f>frames.length-1) return;
  const i=Math.floor(f);
  return mix(frames[i].t,frames[Math.ceil(f)].t,f-i);
}

function impulses({frames,events,audit},flow,paths) {
  const bursts=[];
  for(const path of paths) {
    let last=0;
    const pts=path.points;
    for(let i=0;i<pts.length;i++) {
      const w=pts[i];
      if(w.support<=0||w.load<=0) continue;
      if(i>1&&w.t-pts[last].t>.036&&last!==0) {
        const before=pts[i-1],a=pts[i-2],id=path.car;
        const vy=(before.hub-a.hub)/(before.t-a.t);
        const hit=audit?.metrics?.[id]?.touch?.[path.wheel];
        const t=Number.isFinite(hit)&&hit>=before.t&&hit<=w.t?hit:w.t;
        const dt=t-w.t;
        const comp=pts[min(pts.length-1,i+3)].load;
        const force=sat(-vy/4.8+.15*sat(comp/9000));
        const wet=film(w.depth);
        const power=force*(.23+.77*wet);
        if(power>.025&&wet>.005) {
          bursts.push({t,x:w.x+dt*w.vx,y:w.y+w.depth+.017,z:w.z+dt*w.vz,
            vx:w.vx,vz:w.vz,s:sin(w.angle),c:cos(w.angle),hand:path.hand,
            power,force,brush:false});
        }
      }
      last=i;
    }
  }
  const time=impactTime(events,frames);
  if(time!=null) {
    const h=audit?.impacts?.[0],t=h?.t??time;
    const [a,b]=frames[Math.round(events.contact)].cars;
    const gold=a.wheels[1],violet=b.wheels[2];
    const x=h?.x??.5*(gold.x+violet.x),z=h?.z??.5*(gold.z+violet.z);
    const w=flow.water(x,z,t);
    const force=sat(.3+.32*abs(h?.vn??hypot(b.vx-a.vx,b.vz-a.vz)));
    const power=force*(.28+.42*film(w.depth)+.30*deep(w.depth));
    bursts.push({t,x,y:h?.y??.435,z,vx:.5*(a.vx+b.vx),vz:.5*(a.vz+b.vz),
      s:h?-h.nz:sin(a.yaw),c:h?h.nx:cos(a.yaw),power,force,hand:1,brush:true});
  }
  return bursts;
}

function ejection(b,u,v,q) {
  const a=sin(7.54*u+b.z)+.55*sin(20.9*u+b.x);
  const speed=1.75+4.8*b.force;
  const l=b.brush?u*.048:b.hand*.14;
  const side=b.brush?u*speed*.55:b.hand*speed*(1.28-.9*u*u);
  const trench=b.brush?.62:.31;
  const along=b.brush?-3*u*u:1.06*speed*u;
  q.x=b.x+l*b.c; q.y=b.y; q.z=b.z-l*b.s;
  q.vx=b.vx*trench+(side*b.c+along*b.s)*v;
  q.vz=b.vz*trench+(along*b.c-side*b.s)*v;
  q.vy=(b.brush?1.85+2.24*b.force:1.18+1.68*b.force)*v*(.89+.16*a);
  q.trailX=.65*b.vx; q.trailZ=.65*b.vz;
}

function seedBurst(flow,b,id) {
  const rnd=randomStream(id*199711+262),q={};
  const count=(b.brush?620:440)*b.power;
  for(let j=0;j<count;j++) {
    const u=rnd()*2-1,v=.3+1.04*rnd(),mist=rnd()<.067,seed=rnd();
    const delay=(b.brush?.035:.043)*rnd();
    ejection(b,u,v,q);
    q.x+=b.vx*delay; q.z+=b.vz*delay;
    q.y+=b.brush?(rnd()-.34)*.18:.006*rnd();
    q.vx+=(rnd()-.5)*3; q.vy*=.53+.95*rnd(); q.vz+=(rnd()-.5)*5;
    flow.release(b.t+delay,q,mist?6.1:2.15-1.54*seed,mist?.19+.18*seed:.0026+.0071*seed,
      mist?.151:.36+.27*seed,.27+.33*rnd(),mist?1:0,seed);
  }
}

function burstFilm(flow,b,t) {
  const age=t-b.t;
  if(age<=0||age>=.29) return;
  const {sheets,drops}=flow.draw;
  const q={},v={},last={};
  const fade=smooth(0,.028,age)*smooth(.29,.107,age);
  const columns=45;
  for(let j=0;j<columns;j++) {
    const u=2*j/(columns-1)-1;
    for(let i=0;i<=9;i++) {
      const f=i/9;
      ejection(b,u,.27+.74*f,q);
      flight(q,age,1.03,v);
      const a=fade*(.37+.55*b.power)*smooth(1,.83,abs(u))*
        smooth(0,.046,v.y-flow.ground(v.x,v.z));
      sheets.put(v.x,v.y,v.z,u*.49+.4*f,.87*f,
        a,.14+1.6*age+.18*f,.48+.2*f,.01);
      if(i&&a>.03&&j%3===1) drops.put(last.x,last.y,last.z,.0038+.005*b.power,
        v.x,v.y,v.z,.63*a,.5+.34*u,2,f);
      last.x=v.x;last.y=v.y;last.z=v.z;
    }
  }
  sheets.finish(10);
}

export function makeWheelSpray(source,flow) {
  const paths=Array.from({length:8},(_,id)=>wheelPath(source.frames,flow,id));
  const bursts=impulses(source,flow,paths);
  paths.forEach((p,i)=>seedWheel(flow,p,i));
  bursts.forEach((b,i)=>seedBurst(flow,b,i));
  return t=>{
    for(const path of paths) {
      wheelFilm(flow,path,0,t);
      wheelFilm(flow,path,-1,t);
      wheelFilm(flow,path,1,t);
    }
    for(const b of bursts) burstFilm(flow,b,t);
  };
}
