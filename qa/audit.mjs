import fs from 'node:fs';
import assert from 'node:assert/strict';
import {times} from '../src/clock.mjs';
import {SPEC,simulate} from '../src/sim.mjs';
import {courseFittings,coverBox} from '../src/marineGear.mjs';
const rows=fs.readFileSync('src/Director-25s-60fps.csv','utf8').trim().split(/\r?\n/).slice(1).map(r=>r.split(',').map(Number));
const marks=JSON.parse(fs.readFileSync('qa/marks.json'));
const cuts=[0,142,288,422,597,729,869,1013,1270];
assert.equal(rows.length,1500);assert.equal(new Set(rows.map(r=>r.slice(4).join(','))).size,1500);
const dot=(a,b)=>a.reduce((s,v,i)=>s+b[i]*v,0);
rows.forEach(([f,shot,film,t,...r],i)=>{
 assert.equal(f,i);assert.equal(shot,cuts.filter(n=>n<=i).length);assert.ok(Math.abs(film-i/60)<1e-9&&Math.abs(t-times[i])<1e-9&&(!i||times[i]>times[i-1]));
 assert.ok(r.every(Number.isFinite));let a=r.slice(3,6),b=r.slice(6,9);
 assert.ok(Math.abs(dot(a,b))<1e-8&&Math.abs(dot(a,a)-1)<1e-8&&Math.abs(dot(b,b)-1)<1e-8)
});
const projection=marks.map(([i,x,y,z,X,Y])=>{
 let r=rows[i],v=[x-r[4],y-r[5],z-r[6]],d=r.slice(7,10),u=r.slice(10,13),right=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];
 let k=1080/(Math.tan(r[13]*Math.PI/360)*dot(v,d)),px=1920+dot(v,right)*k,py=1080-dot(v,u)*k;
 return {i,px,py,err:Math.hypot(px-X,py-Y)}
});
let error=Math.max(...projection.map(p=>p.err));console.log('Projection max px',error);assert.ok(error<.5);
const bounds={bitts:[1.77,.64],chock:[1.57,.48],hatch:[2.09,1.55],drain:[1.305,.457]};
const obstacles=courseFittings.map(([kind,x,z,yaw,k])=>{
 let discs=[];if(kind==='winch')discs.push({x,z,r:.615*k});else{const [w,d]=bounds[kind];coverBox(discs,x,z,w*k,d*k,yaw)}
 return {kind,x,z,discs,car:[Infinity,Infinity],eye:Infinity}
});
const post=[];coverBox(post,35.86,252.266,23.72+.386,.532);
for(let x of [24.027,47.693])coverBox(post,x,252.822,1.164,.472,Math.PI/2);
obstacles.push({kind:'glass',x:36,z:252,discs:post,car:[Infinity,Infinity],eye:Infinity});
const nearest=c=>({gap:Infinity,frame:0,car:c});let minCam=[nearest(0),nearest(1)];
let mirrorGap=Infinity, mirrorCarGap=Infinity, mirrors=[];
let offset=0,inputs=SPEC.map(()=>({steer:0,throttle:0,brake:0,maxBodyG:0}));
const result=simulate(times,{step(cars,t,d,audit,dt){
 while(offset<1499&&t>=times[offset+1])offset++;
 const f=offset,j=f<1499&&rows[f][1]===rows[f+1][1]?f+1:f,u=j===f?0:(t-times[f])/(times[j]-times[f]);
 const [ex,ey,ez]=rows[f].slice(4,7).map((v,k)=>v+(rows[j][4+k]-v)*u);
 for(let ob of obstacles)if(Math.abs(ez-ob.z)<8&&ey<(ob.kind==='glass'?3.8:1.12)){
  for(let p of ob.discs){let dist=Math.hypot(p.x-ex,p.z-ez)-p.r;if(dist<ob.eye){ob.eye=dist;ob.at=f+u}}
 }
 for(let c of cars){
  let {p,id}=c;const R=d.cp*c.fy-d.sp*c.fz;
  let yaw=Math.atan2(d.cr*c.fx+d.sr*R,d.sp*c.fy+d.cp*c.fz),ca=Math.cos(yaw),sa=Math.sin(yaw);
  const X=c.cx-p.cgZ*(d.cr*c.fx+d.sr*R)-p.cgY*(d.cr*c.ux+d.sr*(d.cp*c.uy-d.sp*c.uz));
  const Z=c.cz-p.cgZ*(d.sp*c.fy+d.cp*c.fz)-p.cgY*(d.sp*c.uy+d.cp*c.uz);
  const gap=(x,z)=>{let dx=x-X,dz=z-Z,a=Math.abs(ca*dx-sa*dz)-p.width*.5-.035,b=Math.abs(sa*dx+ca*dz)-p.length*.5-.035;return Math.hypot(Math.max(0,a),Math.max(0,b))+Math.min(Math.max(a,b),0)};
  for(let ob of obstacles)if(Math.abs(ob.z-Z)<10){
   for(let q of ob.discs)ob.car[id]=Math.min(ob.car[id],gap(q.x,q.z)-q.r)
  }
  if(Math.abs(c.cz-186)<18){
   mirrors[id]={gap,points:[-1,1].map(k=>[X+ca*k*1.067+sa*.423,Z-sa*k*1.067+ca*.423])};
   if(id===1&&mirrors[0]){
    for(const m of mirrors)for(const [x,z] of m.points){
     const other=mirrors[1-mirrors.indexOf(m)];
     mirrorCarGap=Math.min(mirrorCarGap,other.gap(x,z)-.113);
     for(const [x2,z2] of other.points)mirrorGap=Math.min(mirrorGap,Math.hypot(x2-x,z2-z)-.226)
    }
   }
  }
  let dist=Math.max(gap(ex,ez),ey-(c.cy-p.cgY+p.roof+.12),c.cy-p.cgY-ey);
  if(dist<minCam[id].gap)minCam[id]={gap:dist,frame:f+u,car:id};
  let m=inputs[id];m.steer=Math.max(m.steer,Math.abs(c.steer));m.throttle=Math.max(m.throttle,c.throttle);m.brake=Math.max(m.brake,c.brake);m.maxBodyG=Math.max(m.maxBodyG,Math.hypot(c.ax,c.az)/9.81)
 }
}});
const {frames,audit,events}=result;
assert.equal(frames.length,1500);assert.equal(audit.impacts.length,1);assert.ok(audit.impacts.every(p=>p.deltaK<=0));
for(let m of audit.metrics)assert.ok(m.minLoad>=0&&m.maxAirForce===0&&m.minClearance>0);
const contact=audit.impacts[0],add=(a,b)=>a.map((n,i)=>n+b[i]),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],sum=(k,read)=>contact[k].map(read).reduce(add);
const diff=read=>Math.hypot(...sum('before',read).map((v,i)=>v-sum('after',read)[i]));
const residuals={linear:diff(m=>m.p),angular:diff(m=>add(m.h,cross(m.x,m.p)))};
console.log('momentum residuals',residuals,'mirrors',mirrorGap,mirrorCarGap);
assert.ok(residuals.linear<1e-7&&residuals.angular<1e-6);
assert.ok(mirrorGap>0);
 // If the mirror passes over another car's plan outline, resolve the closest
 // triangle in 3D at the real height of the housing, including body roll.
 if(mirrorCarGap<=0)await import('./clearance.mjs');
assert.ok(audit.minimumGap>=0&&audit.maxOutside>.5*SPEC[1].tread[1]);
const repeat=simulate(times);
assert.deepEqual(repeat.events,events);assert.deepEqual(repeat.frames,frames);
assert.ok(frames.every((f,i)=>!i||f.cars.every((c,id)=>c.z>frames[i-1].cars[id].z)));
const clearance=obstacles.map(({discs,...rest})=>rest);
console.log('steps',audit.steps,events,'inputs',inputs,'minCam',minCam);
for(let {kind,x,z,car,eye,at} of clearance)if(Math.min(...car,eye)<1||kind==='glass')console.log(kind,x,z,...car.map(v=>v.toFixed(3)),eye.toFixed(3),at?.toFixed(2));
fs.writeFileSync('work/audit.json',JSON.stringify({projection,clearance,inputs,minCam,mirrorGap,mirrorCarGap,residuals,audit,events,spec:SPEC},null,2));
assert.ok(clearance.every(q=>Math.min(...q.car,q.eye)>.045));
