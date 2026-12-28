import {makeDeck} from '../src/deck.mjs';
import {simulate} from '../src/sim.mjs';
import {makeCar} from '../src/coach.mjs';
const sim=simulate(times),cars=[makeCar(root,0),makeCar(root,1)];
const deck=await makeDeck(root,sky.uniforms,sim.frames);
update=(s,opt)=>{
 plane.visible=false;Object.assign(s,sim.frames[s.f],{frames:sim.frames,events:sim.events});
 for(let car of cars)car.update(s);
 deck.update(s);
 let o=new T.Vector3(...opt.eye),a=new T.Vector3(...opt.to);
 cam.position.copy(o).add(new T.Vector3(...opt.orig));cam.lookAt(a.add(new T.Vector3(...opt.orig)));cam.updateMatrixWorld();
 deck.deck.visible=false;deck.lid.visible=false;let mir=deck.mirror;mir.size(opt.w,opt.h,.75);mir.aim(cam);r.setRenderTarget(mir.rt);r.render(scene,mir.cam);
 deck.deck.visible=true;deck.lid.visible=true;deck.u.uReflect.value=1;
};