import {simulate} from '../src/sim.mjs';
import {times} from '../src/clock.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Triangle,Vector3} from 'three';
const V=(...p)=>new Vector3(...p);
const from=(c,x,y,z)=>V(c.X,c.Y,c.Z).addScaledVector(V(c.rrx,c.rry,c.rrz),x).addScaledVector(V(c.ux,c.uy,c.uz),y-c.p.cgY).addScaledVector(V(c.fx,c.fy,c.fz),z-c.p.cgZ);
const into=(c,p)=>{let v=p.sub(V(c.X,c.Y,c.Z));return V(v.dot(V(c.rrx,c.rry,c.rrz)),v.dot(V(c.ux,c.uy,c.uz))+c.p.cgY,v.dot(V(c.fx,c.fy,c.fz))+c.p.cgZ)};
const path=[[],[]];
simulate(times,{step(cars,t){
 if(Math.abs(cars[0].cz-cars[1].cz)>3.6||Math.abs(cars[0].cx-cars[1].cx)>4.7)return;
 for(let k=0;k<2;k++){
  const s=k?-1:1,c=cars[k],b=cars[1-k];
  const center=into(b,from(c,1.067*s,k?.939:.902,.414));
  path[k].push([t,center.x,center.y,center.z]);
 }
}});
for(let k=0;k<2;k++){
 let p=path[k].filter(([,x,y,z])=>Math.abs(z)<2.495&&Math.abs(x)<1.39);
 console.log(k,p.length,p.sort((a,b)=>Math.abs(a[1])-Math.abs(b[1]))[0],p.sort((a,b)=>a[2]-b[2])[0])
 const bytes=fs.readFileSync('work/bounds'+(1-k)+'.f32');
 const t=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4),tri=new Triangle(),hit=V(),a=V(),scale=V(1/.16,1/.09,1/.16);
 const tris=[];
 for(let i=0;i<t.length;i+=9){
  const v=[V().fromArray(t,i),V().fromArray(t,i+3),V().fromArray(t,i+6)];
  if(!v.some(q=>Math.abs(q.x)>.74)||!v.some(q=>q.y>.701))continue;
  const scaled=v.map(q=>q.multiply(scale));
  tris.push(new Triangle(...scaled))
 }
 let min=Infinity,loc=[];
 for(let [time,x,y,z] of p){
  a.set(x,y,z).multiply(scale);
  for(let b of tris){
   if(Math.abs(b.a.z-a.z)>4&&Math.abs(b.b.z-a.z)>4&&Math.abs(b.c.z-a.z)>4)continue;
   b.closestPointToPoint(a,hit);let d=hit.distanceToSquared(a);
   if(d<min){min=d;loc=[time,x,y,z,hit.clone().divide(scale).toArray()]}
  }
 }
 console.log('scaled distance',Math.sqrt(min),'closest',loc);assert.ok(min>1);
}