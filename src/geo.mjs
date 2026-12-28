import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const PI=Math.PI, TAU=2*PI, sin=Math.sin, cos=Math.cos, abs=Math.abs, V=(...s)=>new T.Vector3(...s), mix=(a,b,t)=>a+(b-a)*t, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export function ease(a,b,x){const f=clamp((x-a)/(b-a));return f*f*(3-2*f)}
export function cat(a,b,c,d,k,t=0.5){let v0=(c-a)*t,v1=(d-b)*t; return (2*b-2*c+v0+v1)*k*k*k+(-3*b+3*c-2*v0-v1)*k*k+v0*k+b}
export function interp(points,u,t=.5){
 const n=points.length-1,k=clamp(u)*n,i=Math.min(n-1,Math.floor(k)), a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(n,i+2)];
 return b.map((p,j)=>cat(a[j],p,c[j],d[j],k-i,t))
}
export function curve(rows,x,ch=1,linear=false){
 let i=0;while(i<rows.length-2&&x>rows[i+1][0]) i++;
 let b=rows[i],c=rows[i+1],p=rows[Math.max(0,i-1)],q=rows[Math.min(rows.length-1,i+2)];
 let h=c[0]-b[0],u=clamp((x-b[0])/h);
 if(linear)return mix(b[ch],c[ch],u);
 let g0=(c[ch]-p[ch])/(c[0]-p[0]),g1=(q[ch]-b[ch])/(q[0]-b[0]);
 return mix(b[ch],c[ch],u*u*(3-2*u))+h*u*(1-u)*(g0*(1-u)-g1*u)
}
export const metal=(color,metalness=.78,roughness=.29,config={})=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide,...config});
export const lacquer=(color,metalness=.8,roughness=.26,coat=.6,config={})=>new T.MeshPhysicalMaterial({color,metalness,roughness,clearcoat:coat,clearcoatRoughness:.11,side:T.DoubleSide,...config});
export const lit=(color,power=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power),side:T.DoubleSide});
export function group(parent,name=''){const p=new T.Group();p.name=name;parent?.add(p);return p}
export function mesh(parent,g,m,at,rot){
 const o=new T.Mesh(g,m);if(at)o.position.set(...at);if(rot)o.rotation.set(...rot);if(parent)parent.add(o);return o;
}
export function round(parent,m,pos,size,r=.01,rot=null,n=2){return mesh(parent,new RoundedBoxGeometry(...size,n,Math.min(r,...size.map(x=>x*.495))),m,pos,rot)}
export function oval(parent,m,pos,size,rot=null,n=32){return mesh(parent,new T.SphereGeometry(1,n,Math.ceil(n*.58)).scale(...size),m,pos,rot)}
export function cylinder(parent,m,pos,r,h,axis='y',n=36,r2=r){
 let g=new T.CylinderGeometry(r2,r,h,n);if(axis==='z')g.rotateX(PI/2);if(axis==='x')g.rotateZ(-PI/2);return mesh(parent,g,m,pos)
}
export function torus(parent,m,pos,r,t,axis='z',s=64,n=8){
 let g=new T.TorusGeometry(r,t,n,s);if(axis==='y')g.rotateX(-PI/2);if(axis==='x')g.rotateY(PI/2);return mesh(parent,g,m,pos)
}
export function line(parent,m,pts,r=.003,segments=0,sides=8,closed=false,t=.5) {
 const path=pts.map(p=>p.isVector3?p:V(...p));
 const c=new T.CatmullRomCurve3(path,closed,'catmullrom',t);
 return mesh(parent,new T.TubeGeometry(c,segments||Math.max(6,path.length*3),r,sides,closed),m)
}
export function surface(n,m,sample,flip=false,joinU=false,joinV=false) {
 const count=(n+1)*(m+1),p=new Float32Array(count*3),uv=new Float32Array(count*2),idx=new (count>=65535?Uint32Array:Uint16Array)(n*m*6);
 let k=0,h=0;for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/m,a=sample(u,v,i,j);p.set(a,k*3);uv[k*2]=u;uv[k*2+1]=v;
  if(i<n&&j<m){let b=k+1,c=k+n+1,d=c+1;idx.set(flip?[k,c,b,b,c,d]:[k,b,c,b,d,c],h);h+=6}k++
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(idx,1));g.computeVertexNormals();
 const no=g.getAttribute('normal');
 function stitch(i,j){const w=V().fromBufferAttribute(no,i).add(V().fromBufferAttribute(no,j)).normalize();no.setXYZ(i,w.x,w.y,w.z);no.setXYZ(j,w.x,w.y,w.z)}
 if(joinU)for(let k=0;k<=m;k++)stitch(k*(n+1),k*(n+1)+n);
 if(joinV)for(let k=0;k<=n;k++)stitch(k,k+(n+1)*m);
 return g;
}
export const patch=(p,m,...a)=>mesh(p,surface(...a),m);
export function loft(p,m,sec,ns=60,nr=16,t=.5){return patch(p,m,ns,nr,(u,v)=>interp(sec.map(row=>interp(row,v,t)),u,t))}
// Combine only static meshes. Baking a transform with negative determinant reverses winding.
export function batch(root,{shadows=true,keep=false}={}){
 const groups=new Map(),inv=new T.Matrix4();
 root.updateWorldMatrix(true,true);inv.copy(root.matrixWorld).invert();
 root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.userData.dynamic)return;
   let arr=groups.get(o.material);if(!arr){arr=[];groups.set(o.material,arr)}arr.push(o)
 });
 const out=[];
 for(let [mat,arr] of groups){
  let nv=0,ni=0;for(let {geometry:g} of arr){nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count}
  const p=new Float32Array(nv*3),n=new Float32Array(nv*3),uv=new Float32Array(nv*2),idx=new (nv>65534?Uint32Array:Uint16Array)(ni);
  let i=0,j=0;for(let o of arr){
   const m=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld),nm=new T.Matrix3().getNormalMatrix(m),g=o.geometry,
    {position:P,normal:N,uv:U}=g.attributes,t=V();let invNorm=m.determinant()<0;
   for(let a=0;a<P.count;a++){
    t.fromBufferAttribute(P,a).applyMatrix4(m).toArray(p,(i+a)*3);
    if(N)t.fromBufferAttribute(N,a).applyNormalMatrix(nm).toArray(n,(i+a)*3);
    if(U){uv[(i+a)*2]=U.getX(a);uv[(i+a)*2+1]=U.getY(a)}
   }
   if(g.index){const ix=g.index.array;for(let a=0;a<ix.length;a+=3){idx[j++]=i+ix[a];idx[j++]=i+ix[a+(invNorm?2:1)];idx[j++]=i+ix[a+(invNorm?1:2)]}}
   else for(let a=0;a<P.count;a+=3){idx[j++]=i+a;idx[j++]=i+a+(invNorm?2:1);idx[j++]=i+a+(invNorm?1:2)}
   i+=P.count;o.removeFromParent();if(!keep)g.dispose()
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(idx,1));
  const o=mesh(root,g,mat);o.castShadow=!!(shadows&&!mat.transparent&&!mat.isMeshBasicMaterial);o.receiveShadow=shadows;o.name=mat?.name||'assembly';out.push(o)
 }
 return out
}
export function rng(seed=1){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
export function canvasTex(w,h,draw,repeat=false,linear=false){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);if(!linear)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;return t
}