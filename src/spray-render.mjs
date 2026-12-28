import * as T from 'three';

// A periodic texture of stretched air cells, long and short density variation
// and grain. Generated once, with mip levels so the veins can go subpixel.
function waterMap() {
  const n=256, pixels=new Uint8Array(n*n*4);
  function hash(x,y,k,s) {
    let i=Math.imul((x+k)%k,0x1f123bb5)^Math.imul((y+k)%k,0x71e27c55)^s;
    i=Math.imul(i^(i>>>16),0x45d9f3b);
    return ((i^(i>>>16))>>>0)/4294967296;
  }
  function noise(u,v,k,s) {
    const x=Math.floor(u*k), y=Math.floor(v*k);
    let a=u*k-x,b=v*k-y;
    a*=a*(3-2*a); b*=b*(3-2*b);
    return (1-b)*((1-a)*hash(x,y,k,s)+a*hash(x+1,y,k,s))+
      b*((1-a)*hash(x,y+1,k,s)+a*hash(x+1,y+1,k,s));
  }
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const u=i/n,v=j/n,o=4*(i+n*j);
    const a=noise(u,v,7,47), b=noise(u,v,11,7355);
    const x=17*u+.64*b,y=17*v+.73*a;
    let d1=4,d2=4;
    for(let iy=Math.floor(y)-1;iy<=Math.floor(y)+1;iy++) {
      for(let ix=Math.floor(x)-1;ix<=Math.floor(x)+1;ix++) {
        const dx=ix+.1+.8*hash(ix,iy,17,912)-x;
        const dy=iy+.1+.8*hash(ix,iy,17,15434)-y;
        const d=dx*dx+dy*dy;
        if(d<d1) { d2=d1; d1=d; }
        else if(d<d2) d2=d;
      }
    }
    pixels[o]   =255*(.56*a+.27*noise(u,v,18,362)+.17*noise(u,v,40,563));
    pixels[o+1] =255*Math.max(0,1-5.6*(Math.sqrt(d2)-Math.sqrt(d1)));
    pixels[o+2] =255*(.5*b+.31*noise(u,v,27,231)+.19*noise(u,v,62,924));
    pixels[o+3] =255*hash(i,j,n,48931);
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.name='Spray • entrained air';
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipMapLinearFilter;
  tex.needsUpdate=true;
  return tex;
}

const lightVertex=/* glsl */`
uniform vec4 carA, carB;
uniform vec2 braking;
uniform float daylight;
varying vec3 spill;
// Finite rear lamp and headlamp footprints, evaluated at each sheet vertex
// or droplet, including during the two landings in totality.
vec3 lamp(vec3 p,vec4 c,float brake) {
  vec3 q=p-c.xyz;
  if (dot(q,q)>96.0) return vec3(0.);
  vec2 f=vec2(sin(c.w),cos(c.w));
  float z=dot(q.xz,f);
  float x=abs(dot(q.xz,vec2(f.y,-f.x)))-.739;
  float h=q.y-.595;
  float h2=x*x+h*h;
  float r=clamp((-z-1.55)*1.6,0.,1.);
  float b=clamp((z-1.49)*2.,0.,1.);
  float back=r*(.083+.50*brake)/(.36+6.*h2+(z+2.17)*(z+2.17)*.53);
  float front=b*(.075+.77*(1.-daylight))/(.55+8.*h2+.115*(z-2.)*(z-2.));
  return (vec3(1.,.047,.008)*back+vec3(.75,.9,1.)*front)*(1.-smoothstep(37.,90.,dot(q,q)));
}
vec3 lamps(vec3 p) { return lamp(p,carA,braking.x)+lamp(p,carB,braking.y); }
`;

const scattering=/* glsl */`
uniform sampler2D cells;
uniform float daylight;
uniform vec3 sunDir;
varying vec3 spill;
varying vec3 toEye;
vec3 keyColor() { return mix(vec3(.82,.88,1.),vec3(1.,.62,.31),daylight); }
vec3 skyColor() { return mix(vec3(.067,.116,.192),vec3(.476,.642,.765),daylight); }
float fifth(float a) { float b=a*a; return b*b*a; }
`;

const sheetVertex=lightVertex+/* glsl */`
attribute vec4 liquid;
varying vec4 film;
varying vec2 st;
varying vec3 n;
varying vec3 toEye;
void main() {
  film=liquid;
  st=uv;
  n=normal;
  spill=lamps(position);
  vec4 world=modelMatrix*vec4(position,1.);
  toEye=(cameraPosition-world.xyz)*mat3(modelMatrix);
  gl_Position=projectionMatrix*viewMatrix*world;
}
`;

const sheetFragment=scattering+/* glsl */`
varying vec4 film;
varying vec2 st;
varying vec3 n;
void main() {
  // The uv basis moves with the discharged water. Growing voids eat
  // through the film first in thin areas, leaving reinforced rims.
  vec4 lo=texture2D(cells,st);
  vec4 hi=texture2D(cells,st*vec2(3.15,2.63)+.072*lo.rb);
  float crest=step(.9,film.w);
  vec4 lace=texture2D(cells,st*vec2(7.89,6.75)+.083*hi.rb);
  float airy=smoothstep(.26,.74,.51*lace.r+.28*hi.r+.21*lo.b);
  float mass=.55*lo.r+.19*lo.b+.16*hi.r+.10*hi.a+.13*lo.g;
  float tear=mass-film.y+crest*(airy-.47)*.325;
  float aa=min(.12,.024+.47*fwidth(tear));
  float cover=smoothstep(-aa,aa,tear);
  float rim=1.-smoothstep(.0,.078+aa,abs(tear));
  float veins=.56*lo.g+.30*hi.g+.14*hi.a;
  float foam=clamp(film.z*(.44+.66*lo.b+.64*veins)+.53*rim,0.,1.);
  foam=mix(foam,clamp(.41*foam+.49*airy+.26*lace.g,0.,1.),crest*.82);
  float d=length(toEye);
  vec3 V=toEye/max(.001,d);
  vec3 N=normalize(n+.25*vec3(lo.r-.5,hi.b-.5,lo.b-.5)+crest*.66*(lace.gbr-.5)+vec3(.0001));
  float nv=abs(dot(N,V));
  float fresnel=.023+.85*fifth(1.-min(nv,1.));
  vec3 R=reflect(-V,N);
  float glint=clamp(dot(R,sunDir),0.,1.);
  float glimmer=pow(glint,48.)+3.7*pow(glint,454.);
  float through=pow(max(0.,dot(-V,sunDir)),6.);
  float key=.085+1.51*daylight;
  vec3 sky=skyColor();
  vec3 sun=keyColor()*key;
  vec3 blue=mix(vec3(.041,.267,.308),vec3(.011,.081,.129),film.w)*(.37+.82*daylight);
  vec3 reflection=mix(vec3(.026,.077,.094),sky*1.21,smoothstep(-.4,.38,R.y));
  vec3 clear=mix(blue,reflection,fresnel)+sun*(glimmer*(.18+.69*fresnel)+.125*through);
  vec3 bubbles=sky*(.78+.46*hi.r)+sun*(.11+.15*abs(dot(N,sunDir))+.36*through);
  vec3 color=mix(clear,bubbles,foam)+spill*(.48+foam);
  float alpha=film.x*(.36+.36*fresnel+.48*foam+.16*rim+.11*min(1.,glimmer));
  alpha*=cover*smoothstep(.12,.38,d);
  color+=crest*vec3(.004,.067,.069)*(1.-foam)*daylight;
  gl_FragColor=vec4(color,min(.92,alpha));
}
`;

// Streaks are projected from two real positions. Recomputing the projected
// axis per pass also gives the correct parallax in glass and wet reflections.
const sprayVertex=lightVertex+/* glsl */`
attribute vec4 origin;
attribute vec4 tip;
attribute vec4 params;
varying vec4 info;
varying vec2 uvDrop;
varying vec3 toEye;
varying float span;
void main() {
  vec3 center=.5*(origin.xyz+tip.xyz);
  vec4 a=modelViewMatrix*vec4(origin.xyz,1.);
  vec4 b=modelViewMatrix*vec4(tip.xyz,1.);
  vec2 line=(b.xy-a.xy)+(b.z-a.z)*(.5*(a.xy+b.xy))/max(.06,-.5*(a.z+b.z));
  float len=length(line);
  vec2 axis=len>.00001?line/len:vec2(1.,0.);
  vec2 side=vec2(-axis.y,axis.x);
  float dist=-.5*(a.z+b.z);
  float radius=max(origin.w,dist*.00062/max(.2,projectionMatrix[1][1]));
  vec4 p=mix(a,b,.5+.5*position.x);
  p.xy+=radius*(side*position.y+axis*position.x);
  span=.5*len/max(radius,.00001);
  uvDrop=position.xy;
  info=params;
  info.x*=smoothstep(.105,.39,dist)*min(1.,origin.w/radius);
  spill=lamps(center);
  toEye=(cameraPosition-(modelMatrix*vec4(center,1.)).xyz)*mat3(modelMatrix);
  gl_Position=projectionMatrix*p;
}
`;

const sprayFragment=scattering+/* glsl */`
varying vec4 info;
varying vec2 uvDrop;
varying float span;
void main() {
  vec3 V=normalize(toEye);
  float back=pow(max(0.,dot(-V,sunDir)),6.);
  vec3 sky=skyColor();
  vec3 light=keyColor()*(.06+1.41*daylight);
  float s=info.y;
  float age=info.w;
  float alpha=info.x;
  vec2 u=uvDrop;
  vec3 color;
  if(info.z>.5 && info.z<1.5) {
    // Fine atomised drops have dispersed enough to scatter as a volume.
    vec2 w=u*vec2(.175,.137)+vec2(s*7.2,s*3.7);
    vec4 m=texture2D(cells,w+vec2(.035,-.117)*age);
    vec4 b=texture2D(cells,w*2.38+vec2(-.051,.095)*age+.087*m.rb);
    float weight=max(0.,1.-dot(u,u));
    alpha*=weight*weight*smoothstep(.216,.739,.54*m.r+.24*m.b+.22*b.r);
    color=sky*(.71+.34*b.r)+light*(.073+.79*back)+spill;
  } else {
    // Rounded projected caps on the ligaments. The stretched beads lose
    // contrast with length rather than turning into glowing white streaks.
    bool thread=info.z>1.5;
    float x=thread?max(0.,abs(u.x)*(span+1.)-span):abs(u.x);
    float rr=x*x+u.y*u.y;
    float w=min(.35,.04+.39*fwidth(rr));
    float bell=1.-smoothstep(.42-w,1.+w,rr);
    float edge=smoothstep(.03,.81,rr);
    float streak=exp(-24.*(u.y-.28)*(u.y-.28));
    float spec=streak*(thread?.36:.72)*(.16+.84*s*s);
    color=mix(vec3(.018,.080,.098),sky*(.83+.37*s),.58+.38*edge);
    color+=light*(.09+spec*(.54+back)+.47*back)+spill*(.82+.37*edge);
    alpha*=bell*(.7+.30*edge)*(thread?1.:inversesqrt(1.+.078*span));
  }
  gl_FragColor=vec4(color,alpha);
}
`;

function material(uniforms,sheet) {
  const m=new T.ShaderMaterial({
    name:sheet?'Spray • films':'Spray • droplets',
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:sheet?sheetVertex:sprayVertex,
    fragmentShader:sheet?sheetFragment:sprayFragment
  });
  m.forceSinglePass=true;
  return m;
}

function addMesh(root,geo,mat,label,order) {
  const mesh=new T.Mesh(geo,mat);
  mesh.frustumCulled=false;
  mesh.renderOrder=order;
  mesh.name='Spray • '+label;
  root.add(mesh);
  return mesh;
}

function upload(buf,count) {
  buf.clearUpdateRanges();
  buf.addUpdateRange(0,count);
  buf.needsUpdate=true;
}

// One draw call per pool. No per-frame allocation of GPU buffers.
function plumePool(root,mat,mist) {
  const count=mist?8192:36864;
  const g=new T.InstancedBufferGeometry();
  const data=new Float32Array(count*12);
  const buf=new T.InstancedInterleavedBuffer(data,12).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  g.setAttribute('origin',new T.InterleavedBufferAttribute(buf,4,0));
  g.setAttribute('tip',new T.InterleavedBufferAttribute(buf,4,4));
  g.setAttribute('params',new T.InterleavedBufferAttribute(buf,4,8));
  const mesh=addMesh(root,g,mat,mist?'mist':'beads and ligaments',mist?1.2:1.3);
  let j=0;
  return {
    put(x,y,z,r,ex,ey,ez,alpha,seed,kind,age) {
      if(alpha<=.001 || j>=data.length) return;
      data[j++]=x; data[j++]=y; data[j++]=z; data[j++]=r;
      data[j++]=ex; data[j++]=ey; data[j++]=ez; data[j++]=0;
      data[j++]=alpha; data[j++]=seed; data[j++]=kind; data[j++]=age;
    },
    flush() {
      mesh.visible=!!j;
      g.instanceCount=j/12;
      if(j) upload(buf,j);
      j=0;
    }
  };
}

function films(root,mat) {
  const maxVertices=57344;
  const data=new Float32Array(maxVertices*12), index=new Uint16Array(maxVertices*6);
  const buf=new T.InterleavedBuffer(data,12).setUsage(T.DynamicDrawUsage);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0));
  g.setAttribute('normal',new T.InterleavedBufferAttribute(buf,3,3));
  g.setAttribute('uv',new T.InterleavedBufferAttribute(buf,2,6));
  g.setAttribute('liquid',new T.InterleavedBufferAttribute(buf,4,8));
  g.setIndex(new T.BufferAttribute(index,1).setUsage(T.DynamicDrawUsage));
  const mesh=addMesh(root,g,mat,'sheets',1.1);
  let p=0,k=0,start=0;
  return {
    put(x,y,z,u,v,alpha,tear,foam,density) {
      data[p++]=x; data[p++]=y; data[p++]=z;
      p+=3;
      data[p++]=u; data[p++]=v;
      data[p++]=alpha; data[p++]=tear; data[p++]=foam; data[p++]=density;
    },
    // Each completed patch is a contiguous grid. Differentiate within it
    // rather than sharing normals across separate filaments and foam sheets.
    finish(width) {
      const end=p/12;
      if(end>maxVertices) throw new Error('Spray sheet buffer full');
      for(let i=start;i<end;i++) {
        const left=(i-start)%width===0, right=(i-start+1)%width===0;
        const top=i<start+width,bottom=i>=end-width;
        const j=i*12;
        const a=left?j:j-12,b=right?j:j+12,c=top?j:j-12*width,d=bottom?j:j+12*width;
        const x=data[b]-data[a],y=data[b+1]-data[a+1],z=data[b+2]-data[a+2];
        const u=data[d]-data[c],v=data[d+1]-data[c+1],w=data[d+2]-data[c+2];
        const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
        const il=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-21);
        data[j+3]=nx*il; data[j+4]=ny*il; data[j+5]=nz*il;
        if(!right&&!bottom) {
          index[k++]=i; index[k++]=i+1; index[k++]=i+width;
          index[k++]=i+1; index[k++]=i+width+1; index[k++]=i+width;
        }
      }
      start=end;
    },
    flush() {
      mesh.visible=!!k;
      g.setDrawRange(0,k);
      if(k) { upload(buf,p); upload(g.index,k); }
      start=p=k=0;
    }
  };
}

export function sprayRenderer(root) {
  const uniforms={
    cells:{value:waterMap()},daylight:{value:1},
    sunDir:{value:new T.Vector3(0,.12,-.993)},
    carA:{value:new T.Vector4()},carB:{value:new T.Vector4()},braking:{value:new T.Vector2()}
  };
  const beads=material(uniforms,false);
  const sheets=films(root,material(uniforms,true)), mist=plumePool(root,beads,true), drops=plumePool(root,beads,false);
  return {
    sheets,mist,drops,
    flush(state) {
      const [a,b]=state.cars;
      uniforms.daylight.value=state.light;
      uniforms.sunDir.value.copy(state.sun);
      uniforms.carA.value.set(a.x,a.y,a.z,a.yaw);
      uniforms.carB.value.set(b.x,b.y,b.z,b.yaw);
      uniforms.braking.value.set(a.brake,b.brake);
      sheets.flush(); mist.flush(); drops.flush();
    }
  };
}
