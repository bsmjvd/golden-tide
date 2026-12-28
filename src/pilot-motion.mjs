import {times} from './clock.mjs';
import {clamp,mix} from './pilot-kit.mjs';

// Inertia is expressed in the seat's frame. Looking ahead follows the velocity
// vector during oversteer even when the front tyres are countersteering.
function load(car, ahead=car) {
  const a=car.yaw||0, s=Math.sin(a), c=Math.cos(a);
  const lat=(car.ax||0)*c-(car.az||0)*s;
  const longitudinal=(car.ax||0)*s+(car.az||0)*c;
  const vx=ahead.vx||0,vz=ahead.vz||0;
  const beta=Math.atan2(vx*c-vz*s,Math.max(3,vx*s+vz*c));
  const look=.88*beta+.162*(ahead.ayaw||0)+.48*(ahead.steer||0)+.21*(car.steer||0);
  return [-lat/1000,0,-longitudinal/818,.34*Math.tanh(look/.34)];
}

// Build once from the passive simulation cache. Sub-stepping the neck springs
// in action time keeps scrubbed frames identical to sequential playback.
function trajectory(frames,id) {
  const values=[], velocity=[0,0,0,0], omega=[26,35,24,19], drag=[.62,.51,.63,.90];
  const lead = id?.174:.145;
  let at=0, position;
  for(let i=0;i<frames.length;++i) {
    const frame=frames[i], car=frame.cars[id], targetTime=frame.t+lead;
    while(at+1<frames.length && frames[at+1].t<targetTime) ++at;
    const a=frames[at],b=frames[Math.min(frames.length-1,at+1)];
    const k=clamp((targetTime-a.t)/((b.t-a.t)||1),0,1);
    const target=load(car,a.cars[id]);
    target[3]=mix(target[3],load(car,b.cars[id])[3],k);
    if(!i) position=target.slice();
    else {
      const dt=frame.t-frames[i-1].t;
      const vertical=((car.vy||0)-(frames[i-1].cars[id].vy||0))/Math.max(.0001,dt);
      target[1]=-clamp(vertical,-11,66)/1730;
      const steps=Math.max(1,Math.ceil(dt*240)),h=dt/steps;
      for(let n=0;n<steps;n++) for(let axis=0;axis<4;axis++) {
        const w=omega[axis];
        velocity[axis]+=h*(w*w*(target[axis]-position[axis])-2*drag[axis]*w*velocity[axis]);
        position[axis]+=velocity[axis]*h;
      }
    }
    values.push(position.slice());
  }
  return values;
}

function response(frame, t, decay, frequency) {
  if (!Number.isFinite(frame) || frame<0 || frame>times.length-1) return 0;
  const j=Math.floor(frame);
  const dt=t-mix(times[j], times[j+1]??times[j],frame-j);
  if(dt<0||dt>.85) return 0;
  return Math.exp(-dt*decay)*Math.sin(dt*frequency);
}

export function neck(id) {
  let previous, solved;
  return (car,state)=>{
    const frames=state.frames||state.sim?.frames;
    const t=state.t||0,events=state.events||{};
    const cached=frames?.length>1 && Number.isFinite(state.f);
    let x,y,z,look;
    if (cached) {
      if(previous!==frames) { solved=trajectory(frames,id); previous=frames; }
      const f=clamp(state.f,0,solved.length-1),j=Math.floor(f);
      const a=solved[j],b=solved[j+1]||a;
      x=mix(a[0],b[0],f-j); y=mix(a[1],b[1],f-j);
      z=mix(a[2],b[2],f-j); look=mix(a[3],b[3],f-j);
    } else {
      // A stand-alone caller can supply a single sample. Chassis roll and pitch
      // carry suspension lag. Collision and touchdown are damped impulse tails.
      [x,y,z,look]=load(car);
      x=.41*x-.15*(car.roll||0);
      z=.44*z-.277*(car.pitch||0)+.0028*(car.brake||0);
      if(car.wheels?.length===4) {
        const avg=car.wheels.reduce((a,w)=>a+(w.compression||0),0)*.25;
        y=-.087*avg;
      }
    }
    const impact=response(events.contact,t,11.4,25)*(id?-1:1);
    const landing=response(events.land?.[id],t,12.5,30);
    const loss=response(events.release?.[id],t,10.6,23);
    const rebound=id?response(events.edgeIn,t,12,25):0;
    x+=(cached?.0085:.020)*impact+.0028*rebound;
    y-=(cached?.009:.029)*landing+.004*rebound-.003*loss;
    z+=.0048*landing+.0035*Math.abs(impact);
    return {
      x:.011*Math.tanh(x/.011), y:.019*Math.tanh(y/.019),
      z:.018*Math.tanh(z/.018), look,
      roll:clamp(-2.56*x-.38*(car.roll||0)+.022*look,-.089,.089),
      nod:clamp(.028+2.62*z-1.5*y+.35*(car.pitch||0),-.059,.134)
    };
  };
}
