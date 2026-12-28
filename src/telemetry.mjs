import {SPEC} from './sim.mjs';
const $=id=>document.getElementById(id);
const n=(x,p=0)=>(Math.abs(x)<.5*10**-p?0:x).toFixed(p);
const pair=(v,p=0,k=1)=>v.map(x=>n(x*k,p)).join(' / ');
export function telemetry(world,i){
 const {sim,dolphins}=world,{cars,t}=sim.frames[i],ev=sim.events;
 $('readout').textContent='Frame '+String(i).padStart(4,'0')+'   ·   Film '+n(i/60,3)+' s   ·   Action '+n(t,3)+' s';
 let table='<thead><tr><th>Vehicle</th><th>Jesko</th><th>Utopia</th></tr></thead><tbody>';
 const row=(name,formatter)=>{table+='<tr><td>'+name+'</td>'+SPEC.map((s,j)=>'<td>'+formatter(cars[j],s)+'</td>').join('')+'</tr>'};
 row('Speed, km/h',c=>n(c.speed*3.6,1));
 row('Engine RPM · gear',c=>n(c.rpm)+' · '+c.gear);
 row('Throttle / brake, %',c=>pair([c.throttle,c.brake],0,100));
 row('Front steering angle, °',c=>pair(c.wheels.slice(0,2).map(w=>w.steer),1,180/Math.PI));
 for(let a=0;a<2;a++){
  row((a?'Rear':'Front')+' wheel loads, kN',c=>pair(c.wheels.slice(a*2,a*2+2).map(w=>w.load),2,.001));
  row((a?'Rear':'Front')+' suspension travel, mm',c=>pair(c.wheels.slice(a*2,a*2+2).map(w=>w.compression),1,1000));
 }
 row('Mass, kg',(c,s)=>s.mass);
 row('Centre of mass Y / Z, m',(c,s)=>pair([s.cgY,s.cgZ],3));
 row('Inertia X / Y / Z, kg·m²',(c,s)=>pair(s.inertia));
 row('Wheel inertia, kg·m²',(c,s)=>pair(s.wheelInertia,2));
 row('Spring rate, kN/m',(c,s)=>pair(s.spring,1,.001));
 row('Damping, N·s/m',(c,s)=>pair(s.damper));
 row('Front bump / droop, mm',(c,s)=>pair([s.bump[0],s.droop[0]],0,1000));
 row('Rear bump / droop, mm',(c,s)=>pair([s.bump[1],s.droop[1]],0,1000));
 row('Dry deck friction coefficient μ',(c,s)=>n(s.mu,3));
 row('Drag CdA / downforce ClA, m²',(c,s)=>pair([s.cdA,s.clA],3));
 $('metrics').innerHTML=table+'</tbody>';
 $('cues').textContent=`The cars touch at frame ${n(ev.contact,2)}. The Utopia’s right rear tyre loses support at frame ${n(ev.edgeOut,2)} and regains it at ${n(ev.edgeIn,2)}. The Jesko takes off at ${n(ev.release[0],2)} and lands at ${n(ev.land[0],2)}. The Utopia takes off at ${n(ev.release[1],2)} and lands at ${n(ev.land[1],2)}. The dolphins reach their highest points at frames ${dolphins.events.apex[0]} and ${dolphins.events.apex[1]}.`
}