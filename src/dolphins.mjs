import * as T from 'three';
import { swimmer, crossing, frameAt } from './breach-motion.mjs';
import { makeAnimal } from './breach-skin.mjs';
import { makeBreachWater } from './breach-water.mjs';

export { dolphinPose } from './breach-motion.mjs';

// The rig, splash emitters and sound cues all use the same physical time.
export function makeDolphins(root, { seaHeight, times }) {
  const group = new T.Group();
  group.name = 'Bottlenose pair';
  root.add(group);
  const paths = [0, 1].map(i => swimmer(i, seaHeight, times));
  const rigs = paths.map(({ index }) => makeAnimal(group, index, seaHeight));
  const contacts = paths.map(path => [false, true].map(enter => crossing(path, seaHeight, enter, p => p.nose)));
  const events = {
    breach: contacts.map(v => frameAt(times, v[0])),
    apex: paths.map(a => a.frame),
    entry: contacts.map(v => frameAt(times, v[1])),
  };
  const water = makeBreachWater(group, paths, contacts, seaHeight);
  const poses = [];
  function update(state) {
    for (let i = 0; i < paths.length; ++i) {
      poses[i] = paths[i].pose(state.t);
      rigs[i](poses[i], state);
    }
    water.update(state);
  }
  update({ t: times[0] });
  return { update, events, poses };
}
