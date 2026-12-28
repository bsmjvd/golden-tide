import * as T from 'three';
import {shutterCode,shutterUniforms,updateShutter} from './shutter.mjs';
import { V,mix,clamp,ease } from './geo.mjs';
export function target(w,h,{depth=true,depthTexture=false,samples=0,format=T.RGBAFormat,type=T.HalfFloatType,mipmap=false}={}){
 const rt=new T.WebGLRenderTarget(w,h,{type,format,depthBuffer:depth,stencilBuffer:false,samples,generateMipmaps:mipmap,minFilter:mipmap?T.LinearMipmapLinearFilter:T.LinearFilter,magFilter:T.LinearFilter});
 if(depthTexture) rt.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
 return rt;
}
const vertex=`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const bloom=`
uniform sampler2D src;
uniform vec2 dx;
uniform bool extract;
varying vec2 vUv;
vec3 bright(vec3 a){
 a=clamp(a,0.,32.);
 float y=max(max(a.x,a.y),a.z);
 return a*max(y-.72,0.)/max(.1,y);
}
void main(){
 vec2 d=dx;
 vec3 x=texture2D(src,vUv).rgb*.25;
 x+=.125*(texture2D(src,vUv+vec2(d.x,0.)).rgb+texture2D(src,vUv-vec2(d.x,0.)).rgb+
 texture2D(src,vUv+vec2(0.,d.y)).rgb+texture2D(src,vUv-vec2(0.,d.y)).rgb);
 x+=.0625*(texture2D(src,vUv+d).rgb+texture2D(src,vUv-d).rgb+texture2D(src,vUv+vec2(d.x,-d.y)).rgb+texture2D(src,vUv+vec2(-d.x,d.y)).rgb);
 gl_FragColor=vec4(extract?bright(x):x,1.);
}`;
const finalCode=shutterCode+`
uniform sampler2D frameTex,b0,b1,b2,b3,b4,depthTex;
uniform vec2 texel;
uniform sampler2D glassDepth;
uniform mat4 glassVP,glassBack;
uniform float reflectedFocus;
uniform float cameraNear,cameraFar,focusDistance,lens,exposure,day,dofGain,gain;
varying vec2 vUv;
float linearD(float d){return cameraNear*cameraFar/(cameraFar-d*(cameraFar-cameraNear));}
// Through a planar mirror, focus belongs at the virtual object. Its view
// distance is the reciprocal homogeneous W after undoing the oblique clip.
float opticalDepth(vec2 p) {
 float raw=texture2D(depthTex,p).x,z=linearD(raw);
 if(reflectedFocus>.5 && z<156.){
  vec4 w=uShutterBack*vec4(2.*p-1.,2.*raw-1.,1.);
  vec3 pt=w.xyz/w.w;
  if(abs(pt.z-252.)<.001+z*z*2.2e-6 && pt.x>=24. && pt.x<=47.72 && pt.y>=.38 && pt.y<=3.642){
   vec4 q=glassVP*vec4(pt,1.);vec2 uv=q.xy/q.w;
   vec4 obj=glassBack*vec4(uv,2.*textureLod(glassDepth,.5*uv+.5,0.).r-1.,1.);
   z=max(z,1./max(.00005,obj.w));
  }
 }
 return z;
}
float coc(float z){
 float f=lens;
 float disc=f*f*abs(focusDistance-z)/max(.00001,z*(focusDistance-f)*5.6);
 return clamp(disc/.024,0.,.0029)*dofGain;
}
vec3 grade(vec3 c){
 c=max(c,vec3(0.));
 c*=exposure;
 float y=dot(c,vec3(.2126,.7152,.0722));
 c=c*vec3(1.032,1.,.968)+vec3(0.,.0032,.0062)*exp(-y*9.);
 // Soft toe and a film shoulder in linear light, with chroma returned below white.
 vec3 x=c*.86;
 vec3 t=(x*(2.18*x+.079))/(x*(2.05*x+.66)+.183);
 float sat=dot(t,vec3(.2126,.7152,.0722));
 t=mix(vec3(sat),t,1.068);
 t+=vec3(.001,.0015,.0026);
 return clamp(t,0.,1.);
}
vec3 sRGB(vec3 c){return mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));}
void main(){
 vec2 p=vUv;
 float z=opticalDepth(p),r=coc(z);
 vec3 c=wheelExposure(frameTex,depthTex,p,texture2D(frameTex,p));
 if(r>texel.y*.45&&z<5999.){
  float total=1.;
  for(int i=0;i<12;i++){
   float u=float(i)+.5, a=u*2.39996323;
   vec2 q=p+(r*sqrt(u/12.))*vec2(cos(a)*.5625,sin(a));
   float z2=opticalDepth(q);
   float weight=1.-smoothstep(.1,.5,(z-z2)/max(z,.05));
   c+=texture2D(frameTex,q).rgb*weight;total+=weight;
  }
  c/=total;
 }
 vec3 halo=texture2D(b0,p).rgb*.27+texture2D(b1,p).rgb*.22+texture2D(b2,p).rgb*.23+texture2D(b3,p).rgb*.23+texture2D(b4,p).rgb*.33;
 c+=halo*gain;
 vec3 color=sRGB(grade(c));
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 gl_FragColor=vec4(color+vec3((noise-.5)*.0037),1.);
}`;
export function makeFilm(renderer){
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 g.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2));
 const make=(fragmentShader,u)=>new T.ShaderMaterial({depthTest:false,depthWrite:false,fragmentShader,vertexShader:vertex,uniforms:Object.fromEntries(Object.entries(u).map(([k,v])=>[k,{value:v}]))});
 const bh=make(bloom,{src:null,dx:new T.Vector2(),extract:false});
 const finish=make(finalCode,{glassDepth:null,glassVP:new T.Matrix4(),glassBack:new T.Matrix4(),reflectedFocus:0,frameTex:null,depthTex:null,b0:null,b1:null,b2:null,b3:null,b4:null,texel:new T.Vector2(),cameraNear:.03,cameraFar:19500,focusDistance:5,lens:.04,exposure:1,day:1,dofGain:1,gain:.27});
 Object.assign(finish.uniforms,shutterUniforms());
 const quad=new T.Mesh(g,bh);quad.frustumCulled=false;scene.add(quad);
 const base=target(32,18,{samples:4,depthTexture:true});
 const pyramid=Array.from({length:5},()=>target(8,4,{depth:false}));
 function size(w,h){
  if(base.width===w&&base.height===h)return;
  base.setSize(w,h);
  for(let i=0;i<pyramid.length;i++){let k=2**(i+1);pyramid[i].setSize(Math.max(2,Math.round(w/k)),Math.max(2,Math.round(h/k)))}
  renderer.setSize(w,h,false);
 }
 function draw(camera,s,glass=null,out=null){
  quad.material=bh;
  let prev=base;
  for(let i=0;i<pyramid.length;i++){
   const q=pyramid[i];bh.uniforms.src.value=prev.texture;
   bh.uniforms.dx.value.set(1.13/prev.width,1.13/prev.height);
   bh.uniforms.extract.value=i===0;
   renderer.setRenderTarget(q);renderer.render(scene,cam);prev=q;
  }
  quad.material=finish;
  const u=finish.uniforms;updateShutter(u,camera,s);
  u.reflectedFocus.value=glass?.uOptical.value||0;
  if(glass){
   u.glassDepth.value=glass.uPaneDepth.value;
   u.glassVP.value.copy(glass.uShutterVP.value);u.glassBack.value.copy(glass.uShutterBack.value)
  }
  u.frameTex.value=base.texture;u.depthTex.value=base.depthTexture;u.texel.value.set(1/base.width,1/base.height);
  for(let i=0;i<5;i++)u['b'+i].value=pyramid[i].texture;
  u.cameraNear.value=camera.near;u.cameraFar.value=camera.far;
  u.focusDistance.value=camera.userData.focus||8;
  u.lens.value=.012/Math.tan(camera.fov*Math.PI/360);
  u.exposure.value=(.93+.57*(1-Math.pow(s.light,.56)))*(s.exposure||1);
  u.day.value=s.light;u.dofGain.value=camera.userData.aperture??.78;u.gain.value=.205+.066*s.night;
  renderer.setRenderTarget(out);renderer.render(scene,cam);
 }
 return {base,pyramid,draw,size,finish}
}
export function createRenderer(canvas){
 const r=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true,stencil:false,depth:true});
 let gl=r.getContext();
 if(!r.capabilities.isWebGL2||!gl.getExtension('EXT_color_buffer_float'))throw Error('This scene requires WebGL2 with HDR support (EXT_color_buffer_float).');
 r.toneMapping=T.NoToneMapping;r.outputColorSpace=T.SRGBColorSpace;
 r.autoClear=true;r.info.autoReset=false;r.setPixelRatio(1);
 r.debug.onShaderError=(gl,p,v,f)=>{
  const e=gl.getShaderInfoLog(v)+' '+gl.getShaderInfoLog(f);
  const match=e.match(/0:(\d+):/);
  if(match){let line=Number(match[1]);console.error(gl.getShaderSource(f).split('\n').slice(line-4,line+3).join('\n'))}
  console.error(e);throw new Error('GLSL • '+e)
 };
 return r
}