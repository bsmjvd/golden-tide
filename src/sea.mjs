import * as T from 'three';
import {surface,V,mesh,clamp} from './geo.mjs';
import {vessel} from './sim.mjs';
import {skyCode} from './sky.mjs';
import {target} from './film.mjs';
const swell=[[.119,.071,.49,1.19],[.051,-.165,.43,2.4],[-.192,.222,.31,4.2],[.315,.22,.19,5.9],[.46,-.62,.104,1.4],[.91,.32,.07,2.43],[1.5,-.84,.048,5.7],[-1.47,2.16,.037,2.7],[2.75,2.99,.023,1.9],[5.43,-2.1,.016,4.4]];
const bands=swell.map(([x,z,a,p])=>[x,z,a,p,Math.sqrt(9.81*Math.hypot(x,z))]);
export function seaHeight(x,z,t){
 const b=vessel(t);let h=0;
 for(let [kx,kz,a,p,w] of bands){let q=kx*x+kz*(z-11*t)-w*t+p;h+=a*(Math.sin(q)-.153*Math.cos(q*2))}
 const bow=Math.exp(-(((x-37)/25)**2+((z+43)/56)**2));
 return -22.65-b.y-b.roll*x-b.pitch*(z-520)+h*(1-.71*bow)+1.65*bow;
}
// Low-pass the geometry by projected grid cell. Recover unresolved slopes
// analytically at the fragment footprint rather than shading mesh triangles.
const code=bands.map(([x,z,a,p,w],i)=>`q=dot(v,vec2(${x},${z}))-uClock*${w}+${p};h+=${a}*(sin(q)-.153*cos(q*2.))*(1.-smoothstep(.82,2.85,dot(pitch,abs(vec2(${x},${z})))));`).join('\n');
const normalBands=bands.map(([x,z,a,p,w],i)=>`{
  vec2 K=vec2(${x},${z});
  float phase=dot(waveP,K)-t*${w}+${p};
  float gain=${a}*(1.-smoothstep(.68,2.74,dot(foot,abs(K))));
  slope+=K*gain*(cos(phase)+.306*sin(phase*2.));
  waveH+=gain*(sin(phase)-.153*cos(phase*2.));
 }`).join('\n');
const vertex=`
uniform float uClock;
uniform vec3 uShip;
uniform vec2 uOrigin;
uniform float uScale;
varying vec3 wpos;
varying float crest;
void main(){
 vec2 a=position.xy;
 vec2 deck=uOrigin+a*(15.*uScale+68.*uScale*pow(abs(a),vec2(2.))+15100.*pow(abs(a),vec2(8.)));
 vec2 v=deck-vec2(0.,11.*uClock);
 vec2 pitch=(15.*uScale+204.*uScale*a*a+135900.*pow(abs(a),vec2(8.)))/213.;
 float q,h=0.;
 ${code}
 vec2 delta=(deck-vec2(37.,-43.))/vec2(25.,56.);
 float bow=exp(-dot(delta,delta));
 h=h*(1.-.71*bow)+1.65*bow;
 float z=deck.y,x=abs(deck.x);
 float rw=abs(x-(3.2+pow(max(0.,z-4.),.54)*2.65));
 h+=exp(-rw*.11)*(.61+.37*sin(x*.603-z*.5+uClock*2.1))*smoothstep(-12.,15.,z)*(1.-smoothstep(83.,280.,z));
 float k=x-11.-.259*z;
 h+=sin(k*.59+uClock*1.058)*exp(-abs(k)*.028)*.61*smoothstep(-12.,45.,z)*(1.-smoothstep(.85,3.,dot(pitch,vec2(.59,.153))));
 crest=h;
 wpos=vec3(deck.x,-22.65-uShip.x-uShip.y*deck.x-uShip.z*(deck.y-520.)+h,deck.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(wpos,1.);
}`;
const fragment=skyCode+`
uniform sampler2D uDetail,uBelow,uRefractDepth;
uniform vec2 uRes;
uniform vec3 uLens,uShip;
uniform float uUnder;
varying vec3 wpos;
varying float crest;
float band(vec2 d){return texture2D(uDetail,d).b;}
float linD(float z){return uLens.x*uLens.y/(uLens.y-z*(uLens.y-uLens.x));}
float hullEdge(float z){
 float b=sqrt(max(.0,z-4.));
 return mix(4.49*b,71.1,smoothstep(105.,431.,z))*(1.-.34*smoothstep(912.,1056.,z));
}
void main(){
 vec3 view=normalize(cameraPosition-wpos);
 float d=distance(cameraPosition,wpos),z=wpos.z,x=abs(wpos.x);
 vec2 p=wpos.xz-vec2(0.,uClock*11.);
 float t=uClock;
 vec2 foot=max(abs(dFdx(p)),abs(dFdy(p)));
 float coast=smoothstep(88.,590.,d);
 vec2 wind=vec2(gtNoise(p*.012),gtNoise(p*.0085+38.3))-.5;
 vec2 drift=vec2(gtNoise(p*.033+wind*.73),gtNoise(p*.027+wind*.62+11.37))-.5;
 vec2 waveP=p+coast*(wind*39.6+drift*14.7+vec2(sin(p.y*.031+p.x*.027),cos(p.y*.023-p.x*.011))*6.1);
 vec2 slope=vec2(0.);
 float waveH=0.;
 ${normalBands}
 vec2 bowVec=(wpos.xz-vec2(37.,-43.))/vec2(25.,56.);
 float bow=exp(-dot(bowVec,bowVec));
 slope=slope*(1.-.71*bow)-2.*bow*bowVec/vec2(25.,56.)*(1.65-.71*waveH);
 float lead=x-11.-.259*z;
 float shipSlope=.61*exp(-abs(lead)*.028)*smoothstep(-12.,45.,z)*.59*cos(lead*.59+uClock*1.058);
 slope+=vec2(sign(wpos.x),-.259)*shipSlope;
 // Wind streaks and short-crested wakes break up coherent swells offshore.
 vec2 chop=vec2(gtNoise(waveP*vec2(.114,.052)),gtNoise(waveP*vec2(.063,.163)+7.67))-.5;
 slope=mix(slope,slope*.53+wind*.104+drift*.137+chop*.23,coast);
 vec3 N=normalize(vec3(uShip.y-slope.x,1.,uShip.z-slope.y));
 float seaCrest=mix(crest,waveH*.37+.44*wind.x+.48*drift.y+.67*chop.x,coast);
 float n0=band(p*.011+vec2(.001,-.002)*t),n1=band(vec2(p.x*.071,p.y*.049)+t*.006),n2=band(vec2(p.x*.13-p.y*.06,p.y*.21)+t*.018),n3=band(p.yx*.6+t*.041);
 vec2 ripple=vec2(n1+n2-.99,n3+n0-1.);
 float close=1.-smoothstep(24.,339.,d);
 N=normalize(N+vec3(ripple.x,.0,ripple.y)*(.12+.215*close));
 float nv=clamp(dot(view,N),0.,1.);
 vec3 R=reflect(-view,N);
 vec3 sky=skyColor(normalize(vec3(R.x,abs(R.y)+.005,R.z)),.0);
 float fres=.028+.942*pow(1.-nv,4.45);
 float gate=smoothstep(-12.,24.,z)*(1.-smoothstep(1020.,1085.,z));
 float hull=hullEdge(z);
 float turbulence=.54*gtNoise(waveP*vec2(.107,.071)+.05*t)+.29*gtNoise(waveP*.235)+.17*gtNoise(p*.64);
 float turb=mix(.58*n0+.27*n1+.15*n2,turbulence,.16+.72*coast);
 float alongHull=exp(-abs(x-hull)*.101)*gate;
 alongHull*=.85+.15*sin(z*.31+12.*turb)+.15*gtNoise(p*.24);
 float bank=abs(x-9.-.268*z+7.*(turb-.5)+2.75*sin(p.y*.032+x*.22));
 float wake=exp(-bank*.035)*smoothstep(-17.,86.,z)*exp(-max(.0,z-95.)*.001);
 float boil=exp(-pow(x/(47.+max(.0,z-1040.)*.19),2.))*smoothstep(1007.,1059.,z)*exp(-max(.0,z-1040.)*.0027);
 float churn=clamp(alongHull*1.5+wake*.89+boil*1.03,0.,1.3);
 float cap=smoothstep(.53,.94,seaCrest+.21*turb)*smoothstep(.55,.84,turb)*coast;
 float froth=clamp(cap*.24+churn*(.18+smoothstep(.37,.71,turb)*.98)+smoothstep(.93,1.93,seaCrest)*smoothstep(.57,.73,turb)*.42,0.,1.);
 vec3 sea=mix(vec3(.0017,.022,.041),vec3(.009,.156,.182),clamp(.34+.19*seaCrest+(turb-.53)*.52,0.,1.));
 sea+=vec3(.004,.082,.073)*pow(max(.0,1.-nv),2.);
 sea*=.36+.83*uDay;
 float shine=pow(max(0.,dot(R,uSun)),890.);
 vec3 c=mix(sea,sky,fres*.85)+vec3(1.,.481,.157)*shine*(.39+uDay*4.6);
 c+=churn*vec3(.005,.104,.122)*(.69+uDay*.28)*(.57+.76*turb);
 c=mix(c,vec3(.47,.689,.742)*(.38+.669*uDay)*(.78+n3*.47),froth);
 if(uUnder>.5){
  vec2 st=gl_FragCoord.xy/uRes;
  vec2 refr=st+N.xz*vec2(.023,-.036);
  vec4 behind=texture2D(uBelow,refr);
  float submerged=linD(texture2D(uRefractDepth,refr).r)-linD(gl_FragCoord.z);
  vec3 atten=exp(-max(.0,submerged)*vec3(.30,.105,.083));
  c=mix(c,behind.rgb*atten*vec3(.81,1.27,1.39)+(1.-atten)*sea,behind.a*(.96-fres*.29)*smoothstep(-.05,.021,submerged));
 }
 if(uLens.z<.0)c=mix(c,vec3(.029,.31,.36)*(.3+.52*uDay),.55);
 float horizon=smoothstep(1230.,10400.,d);
 c=mix(c,gtAtmos(normalize(uBoat*(-view)),vec3(0.),0.)*.79,horizon*.88);
 gl_FragColor=vec4(max(c,vec3(.0)),1.);
}`;
export function makeOcean(root,sky,detail){
 let behind=target(16,9,{depthTexture:true});
 const u={...sky,uOrigin:{value:new T.Vector2()},uScale:{value:1},uShip:{value:V()},uDetail:{value:detail},uBelow:{value:behind.texture},uRefractDepth:{value:behind.depthTexture},uRes:{value:new T.Vector2()},uUnder:{value:0},uLens:{value:V()}};
 const mat=new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide});
 const ocean=mesh(root,surface(426,426,(u,v)=>[2*u-1,2*v-1,0]),mat);
 ocean.frustumCulled=false;ocean.name='Tidal sea • ship wake';ocean.renderOrder=5;
 function set(cam,s,w,h,depth=false){
   u.uRes.value.set(w,h);u.uUnder.value=depth?1:0;
   u.uBelow.value=depth?behind.texture:null;u.uRefractDepth.value=depth?behind.depthTexture:null;
   let a=cam.position,b=s.boat;
   u.uLens.value.set(cam.near,cam.far,a.y-seaHeight(a.x,a.z,s.t));
   u.uOrigin.value.set(a.x,a.z);u.uScale.value=clamp((a.y+26)*.13,.82,25);
   u.uShip.value.set(b.y,b.roll,b.pitch)
 }
 return {set,ocean,behind,u}
}