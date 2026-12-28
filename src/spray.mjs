import {sprayRenderer} from './spray-render.mjs';
import {makeFlow} from './spray-motion.mjs';
import {makeWheelSpray} from './spray-wheel.mjs';
import {makeBreaker} from './spray-breaker.mjs';

// All trajectories are a function of action time. No temporal texture,
// camera transform, mutable simulation or playback history is required.
export function makeSpray(root,source) {
  const draw=sprayRenderer(root),flow=makeFlow(source,draw);
  const wheels=makeWheelSpray(source,flow),breaker=makeBreaker(flow);
  flow.bake();
  return {
    update(state) {
      const {t,f}=state;
      const i=Math.max(0,Math.min(source.frames.length-2,Math.floor(f)));
      const shutterRate=60*(source.frames[i+1].t-source.frames[i].t);
      breaker(t,state.seaLevel);
      wheels(t);
      flow.particles(t,shutterRate);
      draw.flush(state);
    }
  };
}
