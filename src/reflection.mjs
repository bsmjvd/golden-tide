import * as T from 'three';
import {V,mesh,clamp,mix,metal,group,batch,line,cylinder,round,PI} from './geo.mjs';
import {target} from './film.mjs';
import {shutterCode,shutterUniforms} from './shutter.mjs';
// Reflect the optical centre & basis about the plane, then project the surface
// back through that same camera. Oblique near clipping prevents the back side
// of the pane and the submerged hull appearing in their own reflections.
export function planar(normal,point,bias=.0002,depthTexture=false){
 const cam=new T.PerspectiveCamera(),plane=new T.Plane().setFromNormalAndCoplanarPoint(normal,point);
 const matrix=new T.Matrix4(),rt=target(64,36,{mipmap:true,depthTexture});
 const facing=c=>plane.distanceToPoint(c.position)>.012;
 function aim(c){
  cam.near=c.near;cam.far=c.far;cam.fov=c.fov;cam.aspect=c.aspect;
  cam.position.copy(c.position).addScaledVector(normal,-2*plane.distanceToPoint(c.position));
  let dir=c.getWorldDirection(V()).reflect(normal);
  cam.up.set(0,1,0).applyQuaternion(c.quaternion).reflect(normal);
  cam.lookAt(dir.add(cam.position));cam.updateMatrixWorld();
  cam.projectionMatrix.copy(c.projectionMatrix);
  const p=plane.clone().applyMatrix4(cam.matrixWorldInverse);
  const clip=new T.Vector4(p.normal.x,p.normal.y,p.normal.z,p.constant+bias);
  const q=new T.Vector4(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(cam.projectionMatrix.clone().invert());
  clip.multiplyScalar(2/Math.max(.00003,clip.dot(q)));
  let e=cam.projectionMatrix.elements;e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);return cam
 }
 function size(w,h,r=1){
  let width=Math.max(96,Math.round(w*r)),height=Math.max(54,Math.round(h*r));
  if(rt.width===width&&rt.height===height)return;
  rt.setSize(width,height);
  if(rt.depthTexture){rt.depthTexture.image.width=width;rt.depthTexture.image.height=height}
 }
 return {rt,cam,plane,facing,aim,size,matrix}
}
export function makeWindbreak(root,sky){
 let mirror=planar(V(0,0,-1),V(0,0,252),.002,true);
 mirror.rt.samples=4;
 let uniforms={...sky,...shutterUniforms(),uPaneDepth:{value:mirror.rt.depthTexture},uMirror:{value:mirror.rt.texture},uMirrorVP:{value:mirror.matrix},uOptical:{value:0}};
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:true,uniforms,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
   varying vec3 world;
   varying vec2 tex;
   void main(){
    tex=uv;world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
  fragmentShader:shutterCode+`
   varying vec3 world;
   varying vec2 tex;
   uniform sampler2D uMirror,uPaneDepth;
   uniform mat4 uMirrorVP;
   uniform float uOptical,uDay;
   float h(vec2 n){vec3 p=fract(n.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
   void main(){
    vec4 q=uMirrorVP*vec4(world,1.);
    vec2 coord=q.xy/q.w*.5+.5;
    vec3 eye=normalize(cameraPosition-world);
    float fres=pow(1.-abs(eye.z),3.);
    float d=min(min(tex.x,1.-tex.x)*23.72,min(tex.y,1.-tex.y)*3.262);
    float dust=h(floor(world.xy*408.));
    float nearEdge=(1.-smoothstep(.006,.096,d))*dust;
    float f=clamp(.876+fres*.07,.82,.977);
    vec3 col=vec3(.0);
    if(uOptical>.5)col=wheelExposure(uMirror,uPaneDepth,coord,textureLod(uMirror,coord,.15+nearEdge));
    col=col*vec3(.91,.982,1.01)*f+vec3(.006,.014,.022);
    col+=vec3(.23,.19,.115)*nearEdge*.51;
    col+=vec3(.15,.215,.27)*.086*smoothstep(.28,.61,tex.y);
    col=mix(vec3(.015,.031,.054),col,uOptical);
    gl_FragColor=vec4(col,.995);
   }`});
 const pane=mesh(root,new T.PlaneGeometry(23.72,3.262),mat,[35.86,2.011,252],[0,PI,0]);pane.name='Eclipse V • deck windbreak';pane.renderOrder=.15;
 return {mirror,pane,uniforms}
}