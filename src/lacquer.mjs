import * as T from 'three';
import {metal,lacquer,lit,canvasTex,PI,TAU,clamp,ease} from './geo.mjs';
const coatCommon=`
varying vec3 vBodyP;
varying vec3 vBodyN;
uniform float uFilm, uLight, uWet;
uniform vec3 uStar;
float cellSeed(vec2 v){
 vec3 h=fract(v.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);
}
float threadHeight(vec2 p){
 vec2 f=fract(p);
 float side=step(2.,mod(floor(p.x)-floor(p.y),4.));
 float a=mix(f.x,f.y,side),b=mix(f.y,f.x,side);
 return .67*sin(3.141593*a)+.23*sin(3.14159*b)+.08*cos(50.26548*a)+.12*side;
}
vec3 sprayBead(vec2 v,float seed){
 vec2 cell=floor(v);float a=cellSeed(cell+seed);
 vec2 g=fract(v)-vec2(.3+.4*cellSeed(cell+.31),.28+.44*cellSeed(cell+.65));
 float radius=.042+pow(a,4.)*.145;
 g.y*=.45+.55*cellSeed(cell+.13);
 vec2 q=g/radius;
 float r=dot(q,q);
 return vec3(q,(1.-smoothstep(.64,1.,r))*smoothstep(.37,.59,a));
}
`;
function preparePaint(m,mode){
 const u={uFilm:{value:0},uLight:{value:1},uWet:{value:.58},uStar:{value:new T.Vector3(0,.118,-.993)}};
 m.userData.fx=u;
 m.customProgramCacheKey=()=>'gt-paint-2-'+mode;
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,u);
  s.vertexShader='varying vec3 vBodyP;varying vec3 vBodyN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBodyP=position;vBodyN=normal;');
  s.fragmentShader=coatCommon+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 qP=vBodyP;
    vec3 aN=abs(normalize(vBodyN));
    vec2 inUV=vec2(qP.x+.87*qP.y,qP.z+.73*qP.y);
    vec2 weave=mat2(.707,.707,-.707,.707)*inUV*424.;
    float aaWeave=1.-smoothstep(.19,.88,max(length(dFdx(weave)),length(dFdy(weave))));
    float twill=threadHeight(weave)-.64;
    float fleck=(cellSeed(floor(inUV*1860.))-.5)*(1.-smoothstep(.30,1.8,length(fwidth(inUV))*1150.));
    diffuseColor.rgb*=1.+${mode===0?'fleck*.38':'twill*aaWeave*.78+fleck*.123'};
    diffuseColor.rgb*=.71+.29*smoothstep(.11,.72,qP.y);
    vec2 dropletUV=inUV*137.;
    // Small pinned droplets and larger wind-sheared beads move at unequal rates.
    float stream=cellSeed(vec2(floor(dropletUV.x),5.74));
    dropletUV.y+=(.24+stream*stream*1.96)*uFilm;
    dropletUV.x+=.049*sin(uFilm*3.1+inUV.y*11.);
    float aaDrop=1.-smoothstep(.14,.58,length(fwidth(dropletUV)));
    vec3 beads=sprayBead(dropletUV,4.192);
    vec3 smaller=sprayBead(inUV*361.68+3.12,2.516);
    if(smaller.z>beads.z)beads=smaller;
    beads.z*=aaDrop*uWet;
  `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.045*twill*aaWeave-.060*beads.z+.015*fleck,.06,.48);
  `).replace('#include <clearcoat_normal_fragment_maps>',`
    #include <clearcoat_normal_fragment_maps>
    vec3 db=normalize(dFdx(vViewPosition)),dt=normalize(dFdy(vViewPosition));
    clearcoatNormal=normalize(clearcoatNormal-(db*beads.x+dt*beads.y)*beads.z*.53);
  `).replace('#include <opaque_fragment>',`
    vec3 wN=inverseTransformDirection(clearcoatNormal,viewMatrix);
    vec3 V=inverseTransformDirection(geometryViewDir,viewMatrix);
    vec3 R=reflect(-V,wN);
    float ed=pow(1.-max(0.,dot(normal,geometryViewDir)),3.);
    float rim=exp(-pow(abs(R.y+.013)*32.,2.));
    float vL=dot(R,uStar);
    float burn=exp(-max(0.,1.-vL)*110.);
    float lower=mix(.49,1.,smoothstep(.09,.57,qP.y));
    outgoingLight*=lower;
    outgoingLight+=vec3(1.,.62,.223)*(burn*1.37+rim*(.075+.19*ed))*(.18+.82*uLight);
    outgoingLight+=vec3(.66,.84,1.)*(.2+.8*uLight)*beads.z*pow(max(0.,R.y),3.)*.69;
    ${mode===1?'outgoingLight+=vec3(.039,.002,.091)*(.43+ed)*lower;':''}
    #include <opaque_fragment>
  `);
 };
 return m
}
function optical(m,depth,reflect,cover=false){
 const sky={gtLensSun:{value:new T.Vector3(0,.118,-.993)},gtLensPhase:{value:1.74},gtLensDay:{value:1}};m.userData.light=sky;
 m.forceSinglePass=true;
 m.customProgramCacheKey=()=> 'gt-lens-'+depth+'-'+reflect;
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,sky);
  s.fragmentShader='uniform vec3 gtLensSun;uniform float gtLensPhase,gtLensDay;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   float incidence=clamp(abs(dot(normal,geometryViewDir)),0.,1.);
   float f=pow(1.-incidence,3.);
   diffuseColor.a=clamp(${depth.toFixed(3)}+f*.71,0.,.94);
   outgoingLight*=.52+${reflect.toFixed(3)}*f;
   // The ray from each curved cover samples the current solar and lunar discs.
   vec3 reflDir=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
   vec3 sx=normalize(cross(gtLensSun,vec3(0.,1.,0.)));
   vec3 sy=cross(sx,gtLensSun);
   float facing=dot(reflDir,gtLensSun);
   vec2 solarP=vec2(dot(reflDir,sx),dot(reflDir,sy))/(max(.2,facing)*.05240778);
   vec2 lunarP=solarP-vec2(.759934,-.65)*gtLensPhase;
   float radius=length(solarP),aa=clamp(fwidth(radius)*.61,.019,.73);
   float hot=(1.-smoothstep(1.-aa,1.+aa,radius))*smoothstep(1.034-aa,1.034+aa,length(lunarP));
   float glint=step(.71,facing)*(hot*4.25+gtLensDay*.44*exp(-radius*.77));
   outgoingLight+=vec3(1.,.61,.187)*glint*(.52+.48*f)*${cover?'1.85':'.65'};
   ${cover?`outgoingLight+=vec3(.46,.593,.725)*(.18+.82*gtLensDay)*(.17+.45*f)
       *exp(-abs(reflDir.y-.084)*12.5);
    diffuseColor.a=clamp(diffuseColor.a+hot*.16*step(.71,facing),0.,.95);`:''}
   #include <opaque_fragment>
  `)
 };
 return m
}
export function carMaterials(i){
 const paint=preparePaint(lacquer(i?0x512087:0xffb525,i?.60:.77,i?.235:.264,.94,{clearcoatRoughness:.092}),i);
 const cf=preparePaint(lacquer(0x1c2028,.46,.326,.53,{clearcoatRoughness:.164}),2);
 const black=metal(0x07090f,.14,.63),liner=metal(0x14151a,.11,.70),gap=metal(0x0d0b0c,.12,.43);
 const polished=metal(0xe6dcce,.95,.156),dark=metal(0x33343a,.77,.28),chrome=metal(0x9b9792,.92,.21),trim=metal(i?0xd4ab72:0xe6b964,.86,.205);
 const glass=optical(lacquer(0x152130,.18,.095,1,{transparent:true,depthWrite:false,clearcoatRoughness:.06,envMapIntensity:1.42}),.395,1.23);
 const lens=optical(lacquer(0x697c8b,.37,.09,1,{transparent:true,depthWrite:false,clearcoatRoughness:.042}),.178,1.35,true);
 const guide=lit(0xe7f7ff,4.36),projector=lit(0xffefd3,3.26),tail=lit(0xff1910,2.2),brake=lit(0xff2908,1.57);
 const red=lacquer(0x790406,.43,.22,.65),cavity=metal(0x020203,.07,.86);
 const meshMap=canvasTex(256,222,(c,w,h)=>{
  c.fillStyle='#151519';c.fillRect(0,0,w,h);
  for(let j=-1;j<6;j++)for(let i=-1;i<5;i++){
   c.beginPath();for(let k=0;k<6;k++){let a=Math.PI/3*k;c.lineTo((i+.5*(j%2))*64+Math.sin(a)*35,j*55.5+Math.cos(a)*35)}
   c.closePath();c.fillStyle='#080a0c';c.fill();c.strokeStyle='#646870';c.lineWidth=3;c.stroke()
  }
 },true);
 const grille=metal(0x99999c,.5,.47,{map:meshMap,bumpMap:meshMap,bumpScale:.0013});
 meshMap.repeat.set(10,3);
 const lightGlass=lacquer(0x363d48,.67,.15,.9,{envMapIntensity:1.35});
 const name=i?'Utopia':'Jesko';
 const palette={paint,cf,black,liner,gap,polished,dark,chrome,trim,glass,lens,guide,projector,tail,brake,red,cavity,grille,lightGlass};
 for(let k in palette)palette[k].name=name+' / '+k;
 function update(s){
  const car=s.cars?.[i],b=car?.brake||0;
  let wet=Math.min(1,.35+(car?.wheels?.[0]?.water??.0006)*68+ease(307,353,s.f)*(1-ease(403,767,s.f))*.4);
  for(let mat of [glass,lens]){
   let v=mat.userData.light;v.gtLensSun.value.copy(s.sun);v.gtLensPhase.value=s.transit;v.gtLensDay.value=s.light
  }
  for(let m of [paint,cf]){
   const u=m.userData.fx;u.uFilm.value=s.t;u.uLight.value=s.light;u.uWet.value=wet;u.uStar.value.copy(s.sun)
  }
  guide.color.set(0xe1f4ff).multiplyScalar(2.65+s.night*2.8);
  projector.color.set(0xf3f7ff).multiplyScalar(.28+ease(.33,.88,s.night)*9.34);
  tail.color.set(0xff1206).multiplyScalar(1.98+b*3.4+s.night*.62);
  brake.color.set(0xff1305).multiplyScalar(.36+ease(.015,.28,b)*6.2);
 }
 return {...palette,update}
}