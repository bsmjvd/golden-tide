import {simulate,ramp,HATCH} from '../src/sim.mjs';import {times} from '../src/clock.mjs'; import fs from 'node:fs';
let r=simulate(times,{drivers:process.argv[2]==='final'?undefined:JSON.parse(fs.readFileSync(process.argv[2]||'work/jump.json'))});
console.log(JSON.stringify(r.events),r.audit.impacts.length,r.audit.minimumGap,'margin',r.audit.hatchMargin);
for(let k=0;k<2;k++){
 let m=r.audit.metrics[k];console.log('min',m.minClearance,'slip',m.bodySlip,'peak',m.maxLoad,'Y2',Math.max(...r.frames.slice(990,1020).map(f=>f.cars[k].y)),'landing last contact',r.frames.map((f,i)=>f.cars[k].wheels.some(w=>w.load<1)?i:-1).filter(i=>i>=900).at(-1))
}
for(let i of (process.argv[3]?.split(',').map(Number)??[792,879,980,1013,1270,1499]))console.log(i,...r.frames[i].cars.map(q=>[q.x,q.z,q.speed,q.yaw,q.ayaw,q.y,q.wheels.map(w=>w.load>1?1:0).join('')].map(v=>typeof v==='number'?+v.toFixed(3):v).join(' ')));
