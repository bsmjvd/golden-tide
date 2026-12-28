import fs from 'node:fs';
import {V,PI,sin,cos,curve,interp,mix,ease,surface} from '../src/geo.mjs';
import {SPEC} from '../src/sim.mjs';
const src=fs.readFileSync('src/coach.mjs','utf8'),optic=fs.readFileSync('src/facets.mjs','utf8');
const cover=new Function('curve','mix','interp','ease','sin','cos','PI','SPEC',src.slice(src.indexOf('const profiles='),src.indexOf(' const sizes='))+' const s=-1,A=add;'+optic.slice(optic.indexOf('const table=[[.49'),optic.indexOf('  patch(p,m.gap,52,10'))+'return cover}return shell(null,null,0)')(curve,mix,interp,ease,sin,cos,PI,SPEC);
const eye=V(-2.132,.8171,4.5412),sun=V(.1175,.1143,-.9865).normalize();
let trials=[];let m=V(),v=V(),a=V();
for(let k=0;k<=18;k++)for(let j=-4;j<=7;j++){
 let g=surface(96,28,(u,t)=>{let p=cover(u,t,.008+.038*sin(PI*t)*sin(PI*u));p[1]-=ease(.863,1,u)*(k*.001+j*.002*(t-.5));return p});
 let best=-2,px=0,p;
 for(let y=1;y<28;y++)for(let x=78;x<96;x++){
  let i=y*97+x;const N=m.fromBufferAttribute(g.attributes.normal,i),P=a.fromBufferAttribute(g.attributes.position,i),ray=v.subVectors(P,eye).normalize();
  let incidence=Math.abs(ray.dot(N)),r=ray.reflect(N).dot(sun);
  if(r>best){best=r;p=[x,y,incidence]}
  if(r>.99862)px+=incidence
 }
 trials.push({k,j,best,px,p})
}
console.log(trials.sort((x,y)=>y.px-x.px).slice(0,3))