import {DRIVERS,HATCH,run,minimize,show,short} from './runner.mjs';
import fs from 'node:fs';
const ds=JSON.parse(fs.readFileSync('work/jump.json','utf8'));
const sub=ds.map((d,i)=>run(i,d,11.685));
function evals(p,b=0,k=0,print=false){
 Object.assign(HATCH,{power:p,curve:b,knee:k});
 return ds.map((d,i)=>{
  const a=run(i,d,13.55,[],sub[i]);let q=a.release,l=a.land;
  if(print)short(i,p,b,k,q?.vy,q?.pitch,q?.pitchRate,l?.t-q?.t,l?.pitch,l?.roll,a.metrics.minClearance,a.metrics.maxLoad,a.afterY)
  return a
 })
}
for(let p=1.75;p<=4;p+=.25)evals(p,0,0,true)
for(let k of [-1,-.5,.25,.5,1,2])evals(2.5,0,k,true)
function optimize(x){
 const p=2.54+x[0],b=x[1],k=x[2];let out=evals(p,b,k);
 let obj=[x[0]*.22,b*.15,k*.25];
 for(let {release:q,land:l,metrics:m,afterY} of out){
  if(!l||!q)return Array(3+10+11).fill(80);
  obj.push((l.pitch-.001)/.013,(l.t-q.t-.729)/.027,Math.min(0,m.minClearance-.01)/.01,(m.maxLoad-64000)/12000,Math.max(0,afterY-.05)/.03)
 }
 for(let i=0;i<=10;i++){let u=i/10,dh=.67/16*(p*u**(p-1)+b*(4*u**3-5*u**4)+k*(8*u**7-9*u**8));obj.push((Math.min(0,dh)+Math.max(0,dh-.14))*222)}
 return obj
}
let f=minimize(optimize,[0,0,0],{eps:.004,lim:.72,n:25});console.log(f.x,f.e);evals(2.54+f.x[0],f.x[1],f.x[2],true)