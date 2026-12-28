// Yacht construction in deck metres. Each batch becomes one indexed mesh per
// finish. Shared prototypes (winches etc.) can instead be emitted as instances.
import * as T from 'three';

export const tau = 2 * Math.PI;
export const mix = (x, y, a) => x + a * (y - x);
export const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
export const ease = (a,b,x) => { const u=clamp((x-a)/(b-a)); return u*u*(3-2*u); };
export const add = (p,q) => [p[0]+q[0],p[1]+q[1],p[2]+q[2]];
export const sub = (p,q) => [p[0]-q[0],p[1]-q[1],p[2]-q[2]];
const mul = (p,k) => [p[0]*k,p[1]*k,p[2]*k];
const dot = (p,q) => p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
const cross = (p,q) => [p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
const unit = p => mul(p, 1/(Math.hypot(...p)||1));
export const between = (p,q,a) => [mix(p[0],q[0],a),mix(p[1],q[1],a),mix(p[2],q[2],a)];
export function bezier(p,q,r,s,u){
  const v=1-u,a=v*v*v,b=3*u*v*v,c=3*u*u*v,d=u*u*u;
  return [a*p[0]+b*q[0]+c*r[0]+d*s[0],a*p[1]+b*q[1]+c*r[1]+d*s[1],a*p[2]+b*q[2]+c*r[2]+d*s[2]];
}
export const steps=(n,fn)=>Array.from({length:n},(_,i)=>fn(i,n));
export const path=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i));
export const pointOnCircle=(x,y,z,r,a)=>[x+r*Math.cos(a),y,z+r*Math.sin(a)];

// Linear vertex colours let the same shader handle pearl, shadowed fascias,
// contrasting coamings, and the many alloys without per-part materials.
export const P={
  pearl:['paint',0xf1f1e9], white:['paint',0xfffcf3], frost:['paint',0xb6c6cf],
  shade:['paint',0x788d99], ink:['paint',0x122534], navy:['paint',0x20394b],
  bottom:['paint',0x0b1b25], cerulean:['paint',0x1f525f],
  glass:['pane',0x173547], obsidian:['pane',0x08131d], ice:['pane',0x386377],
  salon:['window',0x233e4f], screen:['window',0x59919b],
  inox:['metal',0xd3dadd], pewter:['metal',0x819099], gun:['metal',0x3a4a53],
  cham:['metal',0xe7c08a], bronze:['metal',0xad8052], bright:['mirror',0xe9eef1],
  tire:['matte',0x141b1f], black:['matte',0x070c11], carbon:['matte',0x29353c],
  canvas:['matte',0xe9e4cf], blue:['matte',0x164457], rope:['matte',0xb2956d],
  teak:['wood',0xb88958], honey:['wood',0xd5aa77], mahog:['wood',0x674430],
  lamp:['lamp',0xffc47b], candle:['lamp',0xffab4a], linen:['lamp',0xffe8bf],
  red:['lamp',0xff2513], green:['lamp',0x50ffb6], aqua:['lamp',0x56fffc],
  water:['pool',0x1a8f9a], contact:['ao',0x02060c],
};

const colorCache=new Map();
function rgb(hex){
  if (Array.isArray(hex)) return hex;
  if (!colorCache.has(hex)) colorCache.set(hex,new T.Color(hex).toArray());
  return colorCache.get(hex);
}
export const value=(paint,v)=>[paint[0],mul(rgb(paint[1]),v)];
export function finishes(){
  const surface=(metalness,roughness,params={})=>new T.MeshStandardMaterial({
    metalness,roughness,vertexColors:true,side:T.DoubleSide,...params
  });
  const m={
    paint:surface(.16,.237), pane:surface(.6,.115,{envMapIntensity:1.37}),
    window:surface(.32,.113,{envMapIntensity:1.25,transparent:true,opacity:.55,depthWrite:false,forceSinglePass:true}),
    metal:surface(.85,.248), mirror:surface(.92,.116,{envMapIntensity:1.24}),
    matte:surface(.025,.65), wood:surface(.08,.325),
    pool:surface(.32,.155,{emissive:0x064354,emissiveIntensity:.66}),
    lamp:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
    ao:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-1,forceSinglePass:true}),
  };
  for (const [key,mat] of Object.entries(m)) mat.name='Eclipse V / '+key;
  return m;
}

class Part {
  constructor(key){
    this.n=0; this.faces=0; this.size=key==='ao'?4:3;
    this.p=new Float32Array(3*512); this.c=new Float32Array(this.size*512); this.idx=new Uint32Array(3*1024);
  }
  vertex(p,c,a){
    if (this.n*3===this.p.length){
      const p1=new Float32Array(this.p.length*2), c1=new Float32Array(this.c.length*2);
      p1.set(this.p); c1.set(this.c); this.p=p1; this.c=c1;
    }
    const i=this.n++, o=i*3, j=i*this.size;
    this.p[o]=p[0]; this.p[o+1]=p[1]; this.p[o+2]=p[2];
    this.c[j]=c[0]; this.c[j+1]=c[1]; this.c[j+2]=c[2];
    if (this.size===4) this.c[j+3]=a;
    return i;
  }
  tri(a,b,c){
    if (this.faces*3===this.idx.length){
      const i=new Uint32Array(this.idx.length*2); i.set(this.idx); this.idx=i;
    }
    const i=this.faces++*3;
    this.idx[i]=a; this.idx[i+1]=b; this.idx[i+2]=c;
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(this.p.slice(0,this.n*3),3));
    g.setAttribute('color',new T.BufferAttribute(this.c.slice(0,this.n*this.size),this.size));
    const idx=this.idx.subarray(0,this.faces*3);
    g.setIndex(new T.BufferAttribute(this.n>65534?idx.slice():new Uint16Array(idx),1));
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

// Four continuous corner arcs separated by tangent flats. Counterclockwise
// in the x,z plane (clockwise seen from above).
export function cornerLoop(x,y,z,w,d,r,segs=5){
  const a=w/2-r,b=d/2-r;
  return steps(4*(segs+1),i=>{
    const j=Math.floor(i/(segs+1)),t=(j+i%(segs+1)/segs)*tau/4;
    return [x+(j===0||j===3?a:-a)+r*Math.cos(t),y,z+(j<2?b:-b)+r*Math.sin(t)];
  });
}
export function pose(x=0,y=0,z=0,ry=0,scale=1){
  return new T.Matrix4().makeRotationY(ry).scale(new T.Vector3(scale,scale,scale)).setPosition(x,y,z);
}
export class Batch {
  constructor(name,materials){this.name=name; this.parts={}; this.mat=materials; this.local=null;}
  part(paint){
    const key=paint[0];
    return this.parts[key]??(this.parts[key]=new Part(key));
  }
  // Optional nested placements let profile and fastener details be authored in
  // the local coordinates of the casting, then folded into one static batch.
  at(matrix,fn){
    const prev=this.local;
    this.local=prev?prev.clone().multiply(matrix):matrix;
    fn(); this.local=prev;
  }
  point(p){
    if(!this.local) return p;
    const e=this.local.elements, [x,y,z]=p;
    return [x*e[0]+y*e[4]+z*e[8]+e[12],x*e[1]+y*e[5]+z*e[9]+e[13],x*e[2]+y*e[6]+z*e[10]+e[14]];
  }
  // A patch can share either seam. Break at hard creases by starting a new patch.
  grid(paint,n,m,fn,{wrap=false,loop=false,flip=false,tint=null,alpha=null}={}){
    const buf=this.part(paint), c=rgb(paint[1]), start=buf.n, cols=n+(wrap?0:1), rows=m+(loop?0:1);
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
      let col=c;
      if(tint){const v=tint(i,j); col=typeof v==='number'?mul(c,v):v;}
      buf.vertex(this.point(fn(i,j)),col,alpha?alpha(i,j):1);
    }
    for(let j=0;j<m;j++) for(let i=0;i<n;i++){
      const l=start+j*cols,h=start+(j+1)%rows*cols,k=(i+1)%cols;
      if(!flip){buf.tri(l+i,l+k,h+k);buf.tri(l+i,h+k,h+i);}
      else {buf.tri(l+i,h+k,l+k);buf.tri(l+i,h+i,h+k);}
    }
  }
  quad(paint,p,q,r,s,tint=null){this.grid(paint,1,1,(i,j)=>j?(i?r:s):(i?q:p),{tint});}
  strip(paint,a,b,closed=false,opts={}){
    this.grid(paint,a.length-(closed?0:1),1,(i,j)=>(j?b:a)[i],{wrap:closed,...opts});
  }
  cap(paint,ring,flip=false,center=null){
    const b=this.part(paint),c=rgb(paint[1]),n=ring.length;
    const k=b.vertex(this.point(center||mul(ring.reduce(add,[0,0,0]),1/n)),c,1);
    for(const p of ring)b.vertex(this.point(p),c,1);
    for(let i=0;i<n;i++){
      const l=k+i+1,h=k+(i+1)%n+1;
      if(flip)b.tri(k,h,l);else b.tri(k,l,h);
    }
  }
  // An arbitrary ruled extrusion, with polygon ends. Rings must be convex or star-shaped.
  solid(paint,a,b,hard=false){
    if(!hard)this.strip(paint,a,b,true);
    else for(let i=0;i<a.length;i++){const j=(i+1)%a.length;this.quad(paint,a[i],a[j],b[j],b[i]);}
    this.cap(paint,a,true);this.cap(paint,b);
  }
  box(paint,x,y,z,w,h,d){
    const corners=yy=>[[x-w/2,yy,z-d/2],[x+w/2,yy,z-d/2],[x+w/2,yy,z+d/2],[x-w/2,yy,z+d/2]];
    this.solid(paint,corners(y-h/2),corners(y+h/2),true);
  }
  // Height and position refer to bottom face. Bevel is the rim's land width.
  plate(paint,x,y,z,w,d,h,r,b=0,segments=5){
    const rim=(yy,k)=>cornerLoop(x,yy,z,w-2*k,d-2*k,Math.max(.0005,r-k),segments);
    const bevel=Math.min(h*.46,b,r*.87),bot=rim(y,bevel),top=rim(y+h,bevel);
    this.cap(paint,bot);this.cap(paint,top,true);
    if(!bevel){this.strip(paint,top,bot,true);return;}
    const shoulder=rim(y+bevel,0),head=rim(y+h-bevel,0);
    this.strip(paint,head,shoulder,true);this.strip(paint,shoulder,bot,true);this.strip(paint,top,head,true);
  }
  turn(paint,x,z,profile,n=40,cap=false,angle=0){
    const ring=(i,j)=>pointOnCircle(x,profile[j][1],z,profile[j][0],angle+i*tau/n);
    this.grid(paint,n,profile.length-1,ring,{wrap:true,flip:true});
    if(cap){
      this.cap(paint,steps(n,i=>ring(i,0)));this.cap(paint,steps(n,i=>ring(i,profile.length-1)),true);
    }
  }
  cyl(paint,x,y,z,r,h,n=24){this.turn(paint,x,z,[[r,y],[r,y+h]],n,true);}
  // Transport a local frame instead of relying on a Frenet frame, which flips
  // along nearly straight sections of a handrail or hose.
  tube(paint,pts,r,sides=6,closed=false,caps=false){
    const n=pts.length, rings=[];
    let prev=null;
    for(let i=0;i<n;i++){
      const p=pts[i],q=pts[i+1]??(closed?pts[0]:p),s=pts[i-1]??(closed?pts[n-1]:p);
      const a=unit(add(unit(sub(p,s)),unit(sub(q,p))));
      if(!prev)prev=Math.abs(a[1])<.92?[0,1,0]:[1,0,0];
      const b=unit(sub(prev,mul(a,dot(prev,a)))),c=cross(a,b);
      const rad=typeof r==='number'?r:r(i);
      rings.push(steps(sides,k=>add(p,add(mul(b,rad*Math.cos(k*tau/sides)),mul(c,rad*Math.sin(k*tau/sides))))));
      prev=b;
    }
    this.grid(paint,sides,n-(closed?0:1),(i,j)=>rings[j][i],{wrap:true,loop:closed});
    if(caps&&!closed){this.cap(paint,rings[0],true);this.cap(paint,rings[n-1]);}
  }
  rod(paint,p,q,r,n=6,caps=false){this.tube(paint,[p,q],r,n,false,caps);}
  hoop(paint,x,y,z,r,t,n=40,sides=6){this.tube(paint,steps(n,i=>pointOnCircle(x,y,z,r,tau*i/n)),t,sides,true);}
  shadow(x,z,w,d,strength=.64,y=.004,radius=null){
    const levels=[.025,.64,.77,.9,1],a=[strength,strength,.72*strength,.22*strength,0];
    const ring=levels.map(k=>cornerLoop(x,y,z,w*k,d*k,(radius??Math.min(w,d)*.49)*k,5));
    this.grid(P.contact,ring[0].length,levels.length-1,(i,j)=>ring[j][i],{wrap:true,alpha:(i,j)=>a[j]});
  }
  finish(root,instances=null){
    for(const [kind,part] of Object.entries(this.parts)){
      const g=part.geometry(),mat=this.mat[kind];
      const m=instances?new T.InstancedMesh(g,mat,instances.length):new T.Mesh(g,mat);
      m.name=g.name=this.name+' / '+kind;
      if(instances){instances.forEach((a,i)=>m.setMatrixAt(i,a));m.computeBoundingSphere();}
      m.receiveShadow=kind!=='lamp'&&kind!=='ao';
      m.castShadow=m.receiveShadow&&kind!=='window'&&kind!=='pool';
      if(kind==='ao')m.renderOrder=-1;
      root.add(m);
    }
    this.parts={};
  }
}
