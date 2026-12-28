import {makeCar} from '../src/coach.mjs';
import {simulate} from '../src/sim.mjs';
const cars=[makeCar(root,0),makeCar(root,1)],sim=simulate(times);
update=(s,opt)=>{
 const {cars:bc}=sim.frames[s.f];s.events=sim.events;
 s.cars=bc.map((q,i)=>({...q,x:0,y:0,z:0,yaw:0,pitch:0,roll:0,wheels:q.wheels.map(w=>({...w}))}));
 for(let i=0;i<2;i++){let here=i===(opt.index||0);cars[i].body.visible=here;cars[i].gear.assembly.visible=here;
  if(here){cars[i].update(s);cars[i].gear.update(s,true)}
 }
};