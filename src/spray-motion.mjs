// In the frame translating with the yacht the 11 m/s vessel velocity cancels.
// The relative air, angular motion and heave do not. Coefficients k below are
// effective linear drag (s^-1), small for heavy drops and large for the fog.
const WIND_X=-3.5, WIND_Z=9.8, G=9.81;
const {exp,max,min,abs,floor}=Math;
export const sat=x=>max(0,min(x,1));
export const mix=(a,b,u)=>a+(b-a)*u;
export function smooth(a,b,x) {
  const u=sat((x-a)/(b-a));
  return u*u*(3-2*u);
}
export function randomStream(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Analytic integral of dv/dt = -k(v-wind) - gY. Used for the unbroken
// lamella as well as the individual parcels released from its edge.
export function flight(p,age,k,q) {
  const tau=(1-exp(-age*k))/k;
  q.x=p.x+WIND_X*age+(p.vx-WIND_X)*tau;
  q.y=p.y+p.vy*tau-G*(age-tau)/k;
  q.z=p.z+WIND_Z*age+(p.vz-WIND_Z)*tau;
  return q;
}

// Linearising only the two small vessel angles gives sub-mm height errors
// near the wheels. Include the rates at release. Cache this smooth motion
// separately from render frames so an arbitrary seek has no prior state.
function deckMotion(vessel,tEnd) {
  const n=120,dt=1/n, offset=3*n;
  if(!vessel) vessel=()=>({y:0,roll:0,pitch:0});
  const table=Array.from({length:Math.ceil((tEnd+7)*n)},(_,i)=>{
    const t=(i-offset)*dt,a=vessel(t-dt),b=vessel(t),c=vessel(t+dt);
    return {t,y:b.y,r:b.roll,p:b.pitch,
      dy:(c.y-a.y)*.5*n,dr:(c.roll-a.roll)*.5*n,dp:(c.pitch-a.pitch)*.5*n};
  });
  return t=>table[Math.round(t*n)+offset];
}
function level(m,x,z,t) {
  return m.y+x*m.r+(z-520)*m.p+(t-m.t)*(m.dy+x*m.dr+(z-520)*m.dp);
}

export function makeFlow({edge,edgeHeight,ramp,water,vessel,frames},draw) {
  const end=frames.at(-1).t,motion=deckMotion(vessel,end);
  const binRate=12,bins=new Map();
  let oldest=0;
  function ground(x,z) {
    if(abs(x)>edge(z)) return -22.65;
    return ramp(x,z)+(edgeHeight?edgeHeight(x,z):0);
  }
  function wetTop(x,z,t) {
    const floor=ground(x,z);
    if(floor<-.25) return floor;
    return floor+((t>3.6&&t<10&&z>126&&z<247)?water(x,z,t).depth:.00045);
  }
  const crossing={}, bouncer={};
  function clearance(p,k,t,a) {
    const q=flight(p,a,k,crossing);
    return q.y-level(motion(t+a),q.x,q.z,t+a)-wetTop(q.x,q.z,t+a);
  }
  function timeToHit(p,k,t,life) {
    // Away from the hatch and the sheer the descending branch has a single
    // crossing. Near either edge we need the FIRST occupied surface.
    let lo=0,hi=life;
    if((p.z>330&&p.z<358)||abs(p.x)>edge(p.z)-6) {
      const steps=Math.ceil(life/.033);
      for(let i=1;i<=steps;i++) {
        hi=life*i/steps;
        if(clearance(p,k,t,hi)<=0) break;
        lo=hi;
      }
      if(lo===hi) return life;
    } else if(clearance(p,k,t,hi)>0) return life;
    for(let i=0;i<10;i++) {
      const m=.5*(lo+hi);
      if(clearance(p,k,t,m)>0) lo=m; else hi=m;
    }
    return hi;
  }
  const parcel={};
  function release(t,q,k,size,alpha,ttl,kind,seed,bounce=true) {
    if(t>end||t+ttl<-.24||size<=0||alpha<.004) return;
    const m=motion(t);
    const p=parcel;
    p.x=q.x; p.z=q.z; p.y=q.y+level(m,q.x,q.z,t);
    p.vx=q.vx; p.vz=q.vz;
    p.vy=q.vy+m.dy+m.dr*q.x+m.dp*(q.z-520)+q.vx*m.r+q.vz*m.p;
    const life=timeToHit(p,k,t,ttl);
    if(life<.006) return;
    const b=floor(t*binRate);
    let records=bins.get(b);
    if(!records) { records=[]; bins.set(b,records); }
    records.push(t,p.x,p.y,p.z,p.vx,p.vy,p.vz,k,size,alpha,life,kind,seed,q.trailX||0,q.trailZ||0);
    oldest=max(oldest,life);
    if(!bounce||kind!==0||life>=ttl||size<.0045||seed<.706) return;
    const decay=exp(-k*life), impact=G*(1-decay)/k-p.vy*decay;
    if(impact<1.22) return;
    const at=t+life;
    const {x,z}=flight(p,life,k,crossing), y=wetTop(x,z,at);
    if(y<-.25) return;
    const vx=WIND_X+(p.vx-WIND_X)*decay,vz=WIND_Z+(p.vz-WIND_Z)*decay;
    const w=water(x,z,at);
    // A low rebound draws from the actual moving film at the splashdown.
    bouncer.x=x; bouncer.y=y+.004; bouncer.z=z;
    bouncer.vx=mix(w.vx,vx,.37)+1.35*Math.sin(seed*427.);
    bouncer.vy=min(2.,impact*(.14+.24*seed));
    bouncer.vz=mix(w.vz,vz,.37)+1.35*Math.cos(seed*427.);
    release(at,bouncer,k+1.4,size*.54,alpha*.81,.31,0,1-seed,false);
  }
  function bake() {
    for(const [i,records] of bins) bins.set(i,new Float32Array(records));
  }
  function particles(t,rate) {
    const m=motion(t), shutter=.0022*rate;
    const last=floor(t*binRate);
    for(let b=floor((t-oldest)*binRate);b<=last;b++) {
      const r=bins.get(b);
      if(!r) continue;
      for(let i=0;i<r.length;i+=15) {
        const age=t-r[i],life=r[i+10];
        if(age<0||age>=life) continue;
        const k=r[i+7],size=r[i+8],seed=r[i+12];
        const decay=exp(-k*age),tau=(1-decay)/k;
        const vx=r[i+4]-WIND_X,vy=r[i+5],vz=r[i+6]-WIND_Z;
        const x=r[i+1]+WIND_X*age+vx*tau;
        const z=r[i+3]+WIND_Z*age+vz*tau;
        const y=r[i+2]+vy*tau-G*(age-tau)/k-level(m,x,z,t);
        const u=age/life;
        if(r[i+11]===1) {
          const a=r[i+9]*smooth(0,.16,u)*smooth(1,.41,u);
          const rad=size*(.44+1.14*u);
          const stretch=rad*(.27+.54*seed);
          draw.mist.put(x,y,z,rad,x+stretch*-.35,y+.04*rad,z+stretch,a,seed,1,u);
        } else {
          const a=r[i+9]*smooth(0,min(.009,.17*life),age)*smooth(1,.81,u);
          const step=shutter*(.53+.91*seed);
          const dx=step*(WIND_X+vx*decay-r[i+13]);
          const dz=step*(WIND_Z+vz*decay-r[i+14]);
          const dy=step*(vy*decay-G*tau);
          draw.drops.put(x,y,z,size,x-dx,y-dy,z-dz,a,seed,0,u);
        }
      }
    }
  }
  return {end,edge,ramp,water,ground,wetTop,release,bake,particles,draw};
}
