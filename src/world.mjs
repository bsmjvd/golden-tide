import * as T from 'three';
import {updateShutter} from './shutter.mjs';
import {V,group,clamp,mix} from './geo.mjs';
import {times} from './clock.mjs';
import {createRenderer,makeFilm} from './film.mjs';
import {cameras,cameraRig} from './camera.mjs';
import {makeSky,sunState} from './sky.mjs';
import {makeOcean,seaHeight} from './sea.mjs';
import {makeCar} from './coach.mjs';
import {makeYacht} from './yacht.mjs';
import {makeWindbreak} from './reflection.mjs';
import {makeDolphins} from './dolphins.mjs';
import {makeDeck} from './deck.mjs';
import {makeSpray} from './spray.mjs';
import {simulate,vessel,edge,edgeHeight,ramp,water} from './sim.mjs';
function blend(a,b,u){
 if(typeof a==='number')return mix(a,b,u);
 const dest=Array.isArray(a)?[]:{};
 for(let k in a)dest[k]=k==='gear'?a[k]:blend(a[k],b[k],u);return dest
}
export async function buildWorld(canvas,status){
 const r=createRenderer(canvas),film=makeFilm(r),rig=cameraRig(canvas);
 r.setClearColor(0x061022,1);
 const scene=new T.Scene();
 await status(6,'Simulating motion and tyre grip');
 if(cameras.some((c,i)=>Math.abs(times[i]-c.t)>1e-8))throw Error('The action clock does not match the camera timeline.');
 const sim=simulate(times);
 await status(15,'Building the sky and solar corona');
 const sky=await makeSky(scene,r);
 const set=group(scene,'Eclipse V'),marine=group(set),stage=group(set);
 await status(24,'Building the hull and deck');
 const yacht=makeYacht(marine,{edge,edgeHeight});
 const deck=await makeDeck(stage,sky.uniforms,sim.frames,sky.key.shadow);
 const glass=makeWindbreak(stage,sky.uniforms);
 const ocean=makeOcean(scene,sky.uniforms,deck.u.uTeak.value);
 await status(37,'Jesko  /  Liquid Gold');
 const racing=group(set),cars=[makeCar(racing,0)];
 await status(49,'Utopia  /  Amethyst');
 cars.push(makeCar(racing,1));
 await status(62,'Preparing waves and spray');
 const fx=group(set),spray=makeSpray(fx,{...sim,water,edge,edgeHeight,ramp,vessel});
 const seaLife=group(scene),dolphins=makeDolphins(seaLife,{seaHeight,times});
 await status(73,'Setting up lighting, water and glass');
 let size=[-1,-1],last;
 const paneBox=new T.Box3(V(24,.38,251.994),V(47.72,3.642,252.01));
 const vp=new T.Matrix4(),frustum=new T.Frustum();
 function draw(f,w,h,mode=rig.mode){
  f=clamp(f,0,1499);let whole=Math.floor(f);
  r.info.reset();
  if(w!==size[0]||h!==size[1]){
   film.size(w,h);size=[w,h];
   deck.mirror.size(w,h,.75);glass.mirror.size(w,h,.91);
  }
  const base=sim.frames[whole],snap=f===whole?base:blend(base,sim.frames[whole+1],f-whole);
  const s={...sunState(f,snap.t,vessel(snap.t)),...snap,events:sim.events,frames:sim.frames};
  last=s;sky.update(s);yacht.update(s);deck.update(s);
  for(let o of cars)o.update(s);
  const cam=rig.set(s,cars,mode),eye=cam.position;
  const pw=Math.abs(eye.z-252);
  const closeSea=eye.y<10&&eye.z<15;
  seaLife.visible=eye.z<168||mode===5;
  if(seaLife.visible)dolphins.update(s);
  const needWater=closeSea||eye.y>1.4||Math.abs(eye.x)>edge(eye.z)-14||mode!==1||eye.z<55;
  racing.visible=true;fx.visible=eye.distanceTo(cars[0].body.position)<172;
  if(fx.visible)spray.update(s);
  if(closeSea){
   const rt=ocean.behind;
   if(rt.width!==w||rt.height!==h)rt.setSize(w,h);
   set.visible=sky.sky.visible=ocean.ocean.visible=false;
   r.setRenderTarget(rt);r.setClearColor(0x000000,0);r.render(scene,cam);r.setClearColor(0x061022,1);
   set.visible=sky.sky.visible=true;
  }
  r.shadowMap.needsUpdate=true;
  const reflect=(camera,allowed=true)=>{
   const mir=deck.mirror;
   deck.u.uReflect.value=0;
   if(!allowed||!mir.facing(camera))return;
   const virt=mir.aim(camera);
   deck.deck.visible=deck.lid.visible=false;
   ocean.ocean.visible=seaLife.visible=false;
   r.setRenderTarget(mir.rt);r.render(scene,virt);
   deck.deck.visible=deck.lid.visible=true;
   deck.u.uReflect.value=1;
  };
  const face=glass.mirror;
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  const glassVisible=pw<140&&face.facing(cam)&&frustum.intersectsBox(paneBox);
  glass.pane.visible=false;glass.uniforms.uOptical.value=0;
  // An inactive sampler must never resurrect an old-size depth attachment
  // before WebGLRenderer has allocated the resized reflection framebuffer.
  glass.uniforms.uPaneDepth.value=null;glass.uniforms.uMirror.value=null;
  if(glassVisible){
    const virt=face.aim(cam);updateShutter(glass.uniforms,virt,s);
    reflect(virt);
    ocean.ocean.visible=true;ocean.set(virt,s,w,h);
    r.setRenderTarget(face.rt);r.render(scene,virt);
    glass.uniforms.uPaneDepth.value=face.rt.depthTexture;glass.uniforms.uMirror.value=face.rt.texture;
    glass.uniforms.uOptical.value=1
  }
  reflect(cam,eye.y<55&&!closeSea);
  glass.pane.visible=true;
  ocean.ocean.visible=needWater;seaLife.visible=eye.z<168||mode===5;
  ocean.set(cam,s,w,h,closeSea);
  r.setRenderTarget(film.base);r.render(scene,cam);film.draw(cam,s,glass.uniforms);
  return s
 }
 return {draw,sim,film,rig,r,scene,cars,ocean,glass,deck,sky,yacht,dolphins,get last(){return last}}
}