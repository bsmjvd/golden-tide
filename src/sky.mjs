import * as T from 'three';
import { V,clamp,mix,curve,ease,PI,TAU,mesh } from './geo.mjs';
import skyURL from './atmosphere.jpg';
const alpha=6.8*PI/180, centre=V(0,Math.sin(alpha),-Math.cos(alpha));
const opticalPath=[[0,1.74],[142,1.49],[288,1.26],[470,.91],[660,.51],[790,.252],[869,.12],[900,.076],[925,.034],[942.5,0],[960,-.034],[997,-.043],[1100,-.047],[1270,-.054],[1499,-.089]];
export function sunlight(f) {
 const transit=curve(opticalPath,f),d=Math.abs(transit),R=1.034;
 let area=0;
 if(d>R-1) {
  const a=Math.acos(clamp((d*d+1-R*R)/(2*d),-1,1)), b=Math.acos(clamp((d*d+R*R-1)/(2*d*R),-1,1));
  area=1-(a+R*R*b-.5*Math.sqrt(Math.max(0,(-d+1+R)*(d+1-R)*(d-1+R)*(d+1+R))))/PI
 }
 const light=Math.pow(clamp(area),.43);
 return {light,night:1-light,area,transit}
}
export function sunState(f,t,boat){
 const x=sunlight(f),mat=new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(-boat.pitch,0,boat.roll,'XYZ')));
 return {...x,t,f,boat,mat,sun:centre.clone().applyMatrix3(mat.clone().transpose()),seaLevel:-22.65}
}
export const skyCode=`
uniform vec3 uSun;
uniform mat3 uBoat;
uniform float uClock,uDay,uTransit;
uniform sampler2D uSkyTex;
const vec3 sunWorld=vec3(0.,0.11840397,-0.9929655);
const float sunRadius=.05240778;
float gtSat(float a){return clamp(a,0.,1.);}
float gtSq(float a){return a*a;}
float gtHash(vec2 p) {
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
float gtNoise(vec2 p){
 vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(gtHash(a),gtHash(a+vec2(1,0)),f.x),mix(gtHash(a+vec2(0,1)),gtHash(a+vec2(1)),f.x),f.y);
}
vec3 gtClouds(vec3 dir){
 float phi=atan(dir.x,-dir.z)*.15915494309+.5;
 float lat=pow(max(0.,asin(clamp(dir.y,0.,1.))*.6366197724),.70422535);
 vec2 uv=vec2(phi,lat);
 vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=round(dx.x);dy.x-=round(dy.x);
 vec3 m=textureGrad(uSkyTex,uv,dx,dy).rgb;
 return vec3(m.r,m.g*m.g,m.b);
}
vec3 gtAtmos(vec3 view,vec3 cloud,float glowV){
 float y=max(0.,view.y);
 float haze=exp(-y*9.8);
 float day=uDay;
 float sd=length(view-sunWorld);
 float aureole=1./(1.+7.8*sd*sd);
 float rim=exp(-abs(view.y)*26.);
 vec3 sky=mix(vec3(.009,.033,.079),vec3(.079,.206,.342),exp(-y*3.2));
 sky+=vec3(.155,.069,.009)*haze;
 vec3 warm=mix(vec3(1.,.32,.058),vec3(1.,.465,.122),aureole);
 vec3 sunset=(warm*(.134+.56*aureole)*haze+vec3(.59,.164,.021)*(.23+.73*aureole)*rim);
 sky=sky*(.128+.92*day)+sunset*(.058+.85*day);
 vec3 scattered=mix(vec3(.009,.019,.043),vec3(.025,.05,.09),day);
 scattered+=vec3(.097,.133,.183)*(.25+.7*day)*cloud.b;
 vec3 highSun=warm*(.028+day*.84)*(.22+aureole*2.94);
 vec3 base=sky*(1.-cloud.x)+scattered*cloud.x + highSun*cloud.y;
 base+=warm*(.074+.5*day)*haze*cloud.x*(.135+.6*aureole);
 base+=vec3(1.,.38,.109)*aureole*haze*.135*(.13+.81*day);
 float scatter=(1.-.94*cloud.r);
 base+=warm*scatter*(.035+.56*day)*aureole*exp(-sd*5.1);
 // shafts extend from the same eclipsed source and pass through the broken cloud field
 if(glowV>.1 && sd<.72){
    vec2 v=view.xy-sunWorld.xy;
    vec2 sv=v/(.001+length(v));
    float ray=gtNoise(sv*11.05+32.1)*.53+gtNoise(sv*27.12)*.33+gtNoise(sv*73.51+2.12)*.14;
    base+=warm*(ray*ray)*glowV*(.043+day)*.35*exp(-sd*5.)*(1.-.85*cloud.x);
 }
 return base;
}
vec3 gtEclipse(vec3 d,vec3 base,float cloud,float lens){
 float toward=dot(d,sunWorld);
 if(toward<.87)return base;
 vec2 p=vec2(d.x,d.y*(-sunWorld.z)+d.z*sunWorld.y)/(toward*sunRadius);
 float r=length(p);
 vec2 transit=vec2(.759934,-.65);
 vec2 m=p-transit*uTransit;
 float mr=length(m);
 float theta=atan(p.y,p.x);
 float mt=atan(m.y,m.x);
 float relief=.0009*sin(41.*mt)+.0018*sin(79.*mt)*sin(29.*mt)+.00075*sin(151.*mt);
 float aa=max(.0006,fwidth(r)*.56);
 float sd=1.-smoothstep(1.-aa,1.+aa,r);
 float moon=1.-smoothstep(1.034-aa,1.034+aa,mr+relief);
 float visible=sd*(1.-moon);
 float night=1.-smoothstep(.008,.28,uDay);
 float pen=1.-smoothstep(.018,.4,uDay);
 float dist=max(0.,r-1.);
 vec2 unit=p/max(.01,r);
 float filaments=.31*gtNoise(unit*18.+dist*1.7)+.39*gtNoise(unit*38.+.87*dist)+.2*gtNoise(unit*94.+.45*dist)+.1*gtNoise(unit*245.);
 float stream=.54+.34*sin(2.*theta+.39)+.18*cos(5.*theta+1.3);
 float corona=(.36+filaments*.94)*(.34+.66*stream);
 float glow=(.055+.69*uDay)*exp(-max(r-1.,0.)*.84);
 vec3 beam=vec3(1.,.425,.083);
 vec3 solar=vec3(1.,.545,.123);
 vec3 halo=beam*glow+mix(solar,vec3(.39,.62,1.),night*.78)*corona*(.08+.92*pen)*(exp(-dist*18.)*2.4+exp(-dist*3.6)*.63+exp(-dist*1.43)*.12);
 base+=halo*(1.-cloud*.92);
 float grains=mix(.82,1.,gtNoise(p*120.))+.05*gtNoise(p*33.);
 vec3 profile=vec3(1.,.516,.088)*(.24+.76*sqrt(max(0.,1.-r*r)))*grains;
 vec3 umbra=vec3(.003,.0055,.0115)*(.58+.34*mr+.12*gtNoise(m*5.1)) + vec3(.055,.027,.013)*(.21+uDay)*pow(min(mr,1.),7.);
 base=mix(base,umbra,moon*(1.-cloud*.022));
 base+=profile*visible*(4.32+1.29*lens)*(1.-cloud*.94);
 // limb: Baily beads are modulated by topographic relief and visible photosphere
 float emergence=smoothstep(.033,.068,-uTransit);
 vec2 beadPoint=transit*(1.003+min(.005,-uTransit*.02));
 float br=length(p-beadPoint);
 float limb=(.6+gtNoise(unit*38.))*(1.-smoothstep(.034,.10,abs(uTransit)));
 float pearls=pow(gtSat(.58+.295*sin(31.*theta+.43)+.29*sin(53.*theta)),6.);
 base+=solar*pearls*limb*visible*11.;
 float diamond=emergence*exp(-br*15.)*10.5+emergence*exp(-br*3.89)*1.21;
 base+=(solar*diamond+beam*emergence*pow(max(0.,1.-br),6.)*.67)*(1.-cloud*.92);
 return base;
}
vec3 skyColor(vec3 deck,float lens){
 vec3 w=normalize(uBoat*deck);
 vec3 adv=normalize(w+vec3(.00035,0.,-.00023)*uClock*max(w.y,0.));
 vec3 cloud=gtClouds(adv);
 vec3 base=gtAtmos(w,cloud,lens);
 base=gtEclipse(w,base,cloud.x,lens);
 return max(base,vec3(0.));
}
`;
const skyVert=`
varying vec3 ray;
void main(){
 ray=position;
 vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
 gl_Position=p.xyww;
}`;
export async function makeSky(scene,renderer){
 const map=await new T.TextureLoader().loadAsync(skyURL);map.wrapS=T.RepeatWrapping;map.anisotropy=4;
 const uniforms={uSkyTex:{value:map},uClock:{value:0},uDay:{value:1},uTransit:{value:1.74},uSun:{value:centre.clone()},uBoat:{value:new T.Matrix3()}};
 let sky=mesh(scene,new T.BoxGeometry(2,2,2),new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,depthTest:true,vertexShader:skyVert,fragmentShader:skyCode+`
 varying vec3 ray;
 void main(){gl_FragColor=vec4(skyColor(normalize(ray),1.),1.);}
 `}));
 sky.name='Atmosphere';sky.frustumCulled=false;sky.renderOrder=50;
 // A high dynamic range strip of sky and reflected teak for the GGX light probe.
 const env=new T.Scene();
 const eMat=new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,vertexShader:skyVert,fragmentShader:skyCode+`
 varying vec3 ray;
 void main(){
  vec3 d=normalize(ray);
  vec3 sky=skyColor(d,0.);
  float horizon=abs(d.y);
  vec3 reflected=skyColor(vec3(d.x,abs(d.y),d.z),0.);
  vec3 ground=vec3(.069,.035,.019)*(.84+.16*sin(81.*d.x/max(.01,horizon)))+reflected*(.055+.61*exp(-horizon*11.));
  vec3 color=mix(ground,sky,smoothstep(-.018,.0,d.y));
  float nearSun=pow(max(dot(d,sunWorld),0.),260.);
  color+=vec3(7.,3.,.94)*nearSun;
  // Long highlights from bright breaks in the clouds wrapping around both flanks.
  float a=.27+.11*d.z-.067*d.x;
  color+=vec3(1.,1.21,1.48)*2.5*exp(-gtSq((d.y-a)/.074))*smoothstep(-.45,.65,d.z);
  color+=vec3(1.5,1.25,.96)*1.8*exp(-gtSq((d.y-.055)/.018))*(.34+.64*abs(d.x));
  color+=vec3(.92,1.,1.2)*1.9*exp(-gtSq((d.y-.78)/.18))*(.4+.55*d.x);
  gl_FragColor=vec4(color,1.);
 }
 `});
 const skyProbe=mesh(env,new T.BoxGeometry(2,2,2),eMat);skyProbe.frustumCulled=false;
 const pmrem=new T.PMREMGenerator(renderer);
 const probe=pmrem.fromScene(env,.0,.1,40,{size:512});
 scene.environment=probe.texture;pmrem.dispose();skyProbe.geometry.dispose();eMat.dispose();
 const hemi=new T.HemisphereLight(0xd2e5ff,0x986449,1.55);scene.add(hemi);
 const key=new T.DirectionalLight(0xffce94,3.75);scene.add(key,key.target);
 // Stabilized high-resolution directional map around the race. The same
 // light-space transform is used by the body shaders and the wet deck.
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;
 key.castShadow=true;key.shadow.mapSize.set(3072,2048);
 const shadowCam=key.shadow.camera;
 Object.assign(shadowCam,{left:-7.5,right:7.5,top:4.25,bottom:-4.25,near:5,far:98});
 shadowCam.updateProjectionMatrix();
 key.shadow.bias=-.000055;key.shadow.normalBias=.007;
 const fill=new T.DirectionalLight(0xb2d5ff,.43);fill.position.set(-4,5,2);scene.add(fill);
 const rim=new T.DirectionalLight(0xffbf81,.62);rim.position.set(3,2,-1.1);scene.add(rim);
 const day=new T.Color(1,.62,.31),dark=new T.Color(.82,.88,1);
 function update(state) {
  uniforms.uClock.value=state.t;uniforms.uDay.value=state.light;uniforms.uTransit.value=state.transit;
  uniforms.uSun.value.copy(state.sun);uniforms.uBoat.value.copy(state.mat);
  const a=state.light,b=Math.pow(a,.7);
  hemi.intensity=.54+1.04*b;key.intensity=.34+3.51*a;key.color.copy(dark).lerp(day,Math.min(1,b*2.22));
  if(state.cars){
   const [ca,cb]=state.cars;
   const midX=(ca.x+cb.x)*.5,midZ=(ca.z+cb.z)*.5;
   key.target.position.set(Math.round(midX*204.8)/204.8,.672,Math.round(midZ*60)/60)
  }
  key.position.copy(state.sun).multiplyScalar(50).add(key.target.position);
  fill.intensity=.22+.39*b;rim.intensity=.19+.48*b;
  scene.environmentIntensity=.39+.64*b;
 }
 return {sky,uniforms,update,key,probe,hemi,fill,rim}
}