import fs from 'node:fs';
const engine=fs.readFileSync('src/sim.mjs','utf8')+'\nexport {drive,kinematics,forces,vesselFrame,advance,newAudit,inspect,sampleCar};'
const lib=await import('data:text/javascript;base64,'+Buffer.from(engine).toString('base64'));
export const {DRIVERS,SPEC,HATCH,simulate}=lib;
const {drive,kinematics,forces,vesselFrame,advance,newAudit,inspect,sampleCar}=lib;
let cars0;
simulate([0,9.375],{step(cars,t){if(t>=9.375&&!cars0)cars0=structuredClone(cars)}});
const dt=h=>h<13752||h>=17022&&h<=19512?1:3;
const seq=[];
for(let h=13500;h<=27100;h+=dt(h)){seq.push([lib.vesselFrame(h/1440),dt(h)/1440])}
export function run(id,dr,end=14.10,watch=[],start=null){
 const snap=start?.car||cars0[id],c={...snap,p:SPEC[id],wheels:snap.wheels.map(a=>({...a})),driver:dr},tracks=[],audit=newAudit(),seen=[],warnings=[];
 let i=start?.i||0,airMax=0,afterY=-5,at=0;
 for(;i<seq.length;i++){
  const [d,h]=seq[i],t=d.t; if(t>=end)break;
  kinematics(c,d);
  forces(c,d,tracks,t,h);
  inspect(c,d,h,audit);
  if(t>=watch[at]){seen.push(sampleCar(c,d));at++}
  if(audit.land[id]&&t>audit.land[id].t+.11)afterY=Math.max(afterY,c.cy-c.p.cgY);
  advance(c,h);
 }
 return {release:audit.release[id],land:audit.land[id],metrics:audit.metrics[id],margin:audit.hatchMargin[id],seen,afterY,car:c,i}
}
export function minimize(factory,x0,{n=12,step=0.003,eps=.0003,lim=2,reg=.01,log=false}={}){
 let x=x0.slice(),z=factory(x),E=a=>a.reduce((s,v)=>s+v*v,0),e=E(z),lambda=reg;
 for(let k=0;k<n;k++){
  let J=x.map((v,j)=>{const y=x.slice();y[j]+=eps;const b=factory(y);return b.map((v,i)=>(v-z[i])/eps)});
  const dot=(a,b)=>a.reduce((s,v,i)=>s+b[i]*v,0);
  let N=x.length,G=J.map((a,i)=>[...J.map(b=>dot(a,b)),-dot(a,z)]);
  let prev=e;
  for(let attempt=0;attempt<8;attempt++){
   let A=G.map((a,i)=>{let b=a.slice();b[i]+=lambda*(b[i]+.01);return b});
   for(let j=0;j<N;j++){
    const r=A[j],q=r[j];for(let i=j;i<=N;i++)r[i]/=q;
    for(let i=0;i<N;i++)if(i!==j){const a=A[i],h=a[j];for(let l=j;l<=N;l++)a[l]-=r[l]*h}
   }
   let d=A.map(a=>a[N]),scale=Math.min(1,lim/Math.max(...d.map(Math.abs)));
   let xx=x.map((v,i)=>v+d[i]*scale),b=factory(xx),ee=E(b);
   if(ee<e){x=xx;z=b;e=ee;lambda=Math.max(1e-6,lambda*.35);break}
   lambda*=5;
  }
  if(log)console.log(k,e.toFixed(4),lambda.toFixed(6),x.map(q=>+q.toFixed(3)).join(' '));
  if(prev-e<1e-7||lambda>1e7)break;
 }
 return {x,e,z}
}
export const short=(...a)=>console.log(...a.map(v=>typeof v==='number'?+v.toFixed(4):v));
export function show(a){const {release:q,land:y,metrics:m}=a;short('release',...['t','x','z','speed','vy','yaw','wy','pitch','pitchRate','roll','rollRate'].map(k=>q?.[k]),'land',y?.t,y?.x,y?.z,y?.pitch,y?.roll,'clear',m.minClearance,'margin',a.margin,'load',m.maxLoad,'slip',m.bodySlip,'rebound',a.afterY)}
