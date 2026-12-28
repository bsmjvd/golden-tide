import * as T from 'three';
import {PI,TAU,sin,cos,V,mix,clamp,ease,interp,curve,mesh,group,line,oval,cylinder,torus,metal,lit,patch,surface,round,batch,canvasTex,loft} from './geo.mjs';
const sides=[-1,1],P=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n)),A=(p,x=0,y=0,z=0)=>[p[0]+x,p[1]+y,p[2]+z],sq=x=>x*x;
function rivet(p,m,xyz,r=.005){cylinder(p,m.dark,xyz,r,.004,'z',8);cylinder(p,m.polished,A(xyz,0,0,.0021),r*.56,.0012,'z',6)}
function badge(p,m,U,pos,angle=0,rear=false){
 const t=group(p);t.position.set(...pos);t.rotation.set(angle,rear?PI:0,0,'YXZ');
 const tex=canvasTex(512,320,(c,w,h)=>{
  c.save();c.translate(w/2,h/2);
  if(U){
   for(let i of [0,1,2]){
    c.fillStyle=['#d9c7a5','#241d28','#bac1bf'][i];c.beginPath();c.ellipse(0,0,242-13*i,98-13*i,0,0,TAU);c.fill()
   }
   c.fillStyle='#151523';c.font='900 84px Arial';c.textAlign='center';c.fillText('PAGANI',0,30);c.font='bold 18px Arial';c.fillText('A U T O M O B I L I',0,56)
  }else{
   c.beginPath();c.moveTo(-122,-131);c.quadraticCurveTo(0,-165,122,-131);c.lineTo(106,36);c.quadraticCurveTo(88,101,0,148);c.quadraticCurveTo(-88,101,-106,36);c.closePath();
   c.fillStyle='#e5b44c';c.fill();c.save();c.clip();
   for(let row=0;row<=5;row++)for(let i=0;i<6;i++){let x=i*57-142+(row%2)*28,y=-110+row*58;c.fillStyle=(row+i)%2?'#a01b15':'#d92d24';c.beginPath();c.moveTo(x,y-27);c.lineTo(x+25,y);c.lineTo(x,y+25);c.lineTo(x-25,y);c.fill()}
   c.restore();c.lineWidth=11;c.strokeStyle='#c9b577';c.stroke()
  }c.restore()
 });
 const mat=metal(0xffffff,.41,.29,{map:tex,alphaTest:.42,side:T.FrontSide});
 const w=U?.092:.096;
 mesh(t,new T.PlaneGeometry(w,w*.625),mat)
}
function projector(parent,m,pos,r,tilt=0,yaw=0){
 const p=group(parent);p.position.set(...pos);p.rotation.set(tilt,yaw,0,'YXZ');
 cylinder(p,m.gap,[0,0,-.009],r,.023,'z',36);
 cylinder(p,m.chrome,[0,0,.004],r*.909,.008,'z',40);
 torus(p,m.polished,[0,0,.0075],r*.84,.0045,'z',48);
 cylinder(p,m.dark,[0,0,.009],r*.734,.006,'z',32);
 oval(p,m.lightGlass,[0,0,.012],[r*.673,r*.673,r*.306],null,32);
 torus(p,m.guide,[0,0,.016],r*.64,.0021,'z',44);
 oval(p,m.projector,[0,.0008,.021],[r*.451,r*.451,.0048],null,28);
 oval(p,m.lens,[0,0,.017],[r*.725,r*.725,.019],null,32);
}
function headlamp(p,m,c,s){
 const {U,top}=c;
 if(U){
  const light=group(p);light.position.set(s*.733,.64,2.068);light.scale.set(.873,.88,.86);light.rotation.set(-.793,s*.175,0,'YXZ');
  // Clear ellipsoidal blister over an inset, triangular three-lens carrier.
  oval(light,m.paint,[0,0,-.09],[.185,.224,.118],null,46);
  oval(light,m.gap,[0,.002,-.020],[.145,.189,.068],null,40);
  const lip=(r,h,z)=>P(65,u=>[r*cos(TAU*u),h*sin(TAU*u),z+.014*sin(TAU*u)]);
  line(light,m.trim,lip(.144,.191,-.005).slice(0,-1),.0042,70,7,true);
  line(light,m.dark,lip(.137,.184,-.009).slice(0,-1),.007,72,7,true);
  projector(light,m,[s*.032,.057,.034],.068,.365,-s*.112);
  projector(light,m,[-s*.055,-.047,.018],.044,.315,-s*.151);
  projector(light,m,[s*.051,-.072,.012],.041,.36,-s*.163);
  line(light,m.guide,P(22,u=>{let a=mix(PI*.551,PI*1.338,u);return [s*.119*cos(a),.158*sin(a),.019]}),.004,28);
  patch(light,m.lens,50,16,(u,v)=>[.142*cos(TAU*u)*cos(v*PI/2),.194*sin(TAU*u)*cos(v*PI/2),-.012+.017*sin(TAU*u)+.117*sin(v*PI/2)],false,true);
 }else{
  const table=[[.49,2.202,.006],[.538,2.194,.037],[.666,2.155,.101],[.782,2.109,.125],[.877,2.051,.116],[.933,1.981,.084],[.956,1.886,.013]];
  function cover(u,v,depth=0){
   const [q,z,w]=interp(table,u);
   let a=top(z+(v-.5)*w*2,s*q);
   let h=Math.pow(Math.max(.0001,sin(PI*u)),.51);
   // Return the clear cover and its gasket down the outer shoulder.
   const roll=ease(.863,1,u)*(.012-.008*(v-.5));
   return A(a,0,(.004+.012*Math.sin(PI*v)+.028*v)*h+depth-roll,.014*h*v+depth*.78);
  }
  patch(p,m.gap,52,10,(u,v)=>cover(u,v,.003));
  for(let v of [0,1])line(p,m.cf,P(46,u=>cover(u,v,.004)),.0075,51,7);
  line(p,m.guide,P(44,u=>cover(.044+.90*u,.751-.208*Math.sin(PI*u),.011)),.009,54,9);
  line(p,m.guide,P(36,u=>cover(.156+.682*u,.862-.14*Math.sin(PI*u),.011)),.003,42);
  for(let j of [0,1,2,3,4,5]){
   const u=.28+j*.096;
   line(p,j%3===1?m.chrome:m.guide,[cover(u,.585,.009),cover(u+.014,.684,.01)],.0025,4,6);
  }
  projector(p,m,cover(.651,.273,.001),.036,-.625,s*.17);
  projector(p,m,cover(.493,.178,.001),.029,-.56,s*.15);
  line(p,m.trim,P(11,u=>cover(.854+.07*u,.3,.01)),.004,12);
  patch(p,m.lens,96,28,(u,v)=>cover(u,v,.008+.038*Math.sin(PI*v)*Math.sin(PI*u)))
 }
}
function front(p,m,c){
 const {U,top,L,width,belt}=c;
 const w=width(L);
 round(p,m.cavity,[0,.264,L-.194],[1.354,.221,.054],.026,null,2);
 function brow(q,v){
  const b=top(L,q),a=Math.abs(q);
  const base=U?.313-.042*Math.sin(a*PI)+.042*a*a:.314-.036*Math.sin(a*PI*1.13)+.016*a;
  const z=b[2]+(U?.012:.016)*sin(v*PI)-.052*v*v;
  return [q*w*(1+.028*v),mix(b[1],base,v),z]
 }
 patch(p,m.paint,128,10,(u,v)=>brow(u*2-1,v));
 const chin=(q,v)=>{
  let a=Math.abs(q);
  let rear=U?.254:.201, z=L-.026-.1*sq(q)-rear*a**4-(U?0:.062)*Math.sin(PI*a)**2;
  return [q*(U?.974:1),.126+v*(.031+.031*sq(a)),z-.012*sq(v-.7)+.006*sin(v*PI)]
 };
 patch(p,m.cf,112,7,(u,v)=>chin(u*2-1,v));
 patch(p,m.cf,110,9,(u,v)=>{let a=chin(u*2-1,1);return A(a,0,.006*v,-.286*v)});
 patch(p,m.cf,100,3,(u,v)=>A(chin(2*u-1,0),0,0,-.31*v));
 line(p,U?m.trim:m.paint,P(94,u=>A(chin(2*u-1,.41),0,0,.004)),.0038,97);
 for(let s of sides){
  const aperture=(u,v,k=0)=>{
   let x=(U?.02:.008)+u*(U?.93:.928),a=brow(s*x,1);
   const bottom=chin(s*x,1);
   return [mix(bottom[0],a[0],v),mix(bottom[1],a[1]+.013,v),mix(bottom[2],a[2],v)-.117-k+.026*Math.sin(v*PI)]
  };
  patch(p,m.grille,48,15,(u,v)=>aperture(u,v));
  patch(p,m.gap,44,11,(u,v)=>{
   const a=aperture(u,1),b=brow(s*(.01+u*.93),1);return a.map((x,i)=>mix(x,b[i],v))
  });
  patch(p,m.cf,44,8,(u,v)=>{const a=aperture(u,0),b=chin(s*(.012+u*.935),.98);return a.map((x,i)=>mix(x,b[i],v))});
  // Paint turns back into each duct and exposes the woven return.
  patch(p,m.paint,36,24,(u,v)=>{
   let a=brow(s*mix(.87,1,u),1),b=chin(s*mix(.858,.967,u),.88);
   let o=interp([a,A(a,s*.016,-.021,-.038),A(b,s*.008,.025,-.076),b],v);
   return A(o,s*.047*sin(PI*v),0,.032*sin(PI*u))
  });
  const boundary=U?.672:.601;
  const pier=(u,v)=>{
   let a=brow(s*mix(boundary-.042,boundary+.072,u),.895);
   let b=chin(s*mix(boundary-.17,boundary-.124,u),.84);
   let out=a.map((x,i)=>mix(x,b[i],v));
   return A(out,-s*.037*sin(PI*v),0,.014*sin(PI*u)-.035*sin(v*PI))
  };
  patch(p,m.paint,12,18,pier);line(p,m.cf,P(16,v=>pier(.99,v)),.014,22);
  for(let i=0;i<(U?3:2);i++){
   const h=.24+i*.215;
   patch(p,m.cf,18,5,(u,v)=>{
    let q=U?.67+.26*u:.605+.326*u;
    return A(aperture(q,h+.083*u),0,.012*v,.034+.049*v);
   });
   line(p,U?m.chrome:m.dark,P(20,u=>A(aperture((U?.67:.605)+(U?.26:.326)*u,h+.083*u),0,.011,.081)),.005,21);
  }
  const wall=(u,v)=>{
   const a=belt(mix(1.812,L,u),s,v),b=chin(s*mix(.971,1,1-u),.92);
   return [mix(a[0],b[0],ease(.55,1,u)*v),a[1],a[2]+ease(.7,1,u)*v*(b[2]-a[2])]
  };
  patch(p,m.cf,8,12,(u,v)=>{const a=belt(L,s,v),b=chin(s*(.921+v*.053),.94);
   return [mix(a[0],b[0],u*v),a[1],mix(a[2],b[2],u*v)]});
  // Stacked front dive planes, reliefs above the arches, bonnet shut lines.
  for(let j=0;j<(U?1:2);j++) {
   const jet=(u,v)=>{const a=belt(mix(1.828,L-.034,u),s,.72+j*.121);return A(a,s*(.013+v*.033)*sin(u*PI),v*.015+(.047-.064*u)*(1-j*.38),-.016*v)};
   patch(p,m.cf,27,5,jet);line(p,m.cf,P(26,t=>jet(t,1)),.006,27);
  }
  line(p,m.gap,P(60,u=>top(mix(1.0,L-.021,u),s*(U?.484+.11*sin(u*PI):.44+.067*u),.0018)),.0024,73,6);
  if(!U){
   for(let k=0;k<3;k++){
    const vent=(u,v)=>top(1.16+.252*u-.034*v,s*(.805+k*.041+.019*v),.002+sin(u*PI)*.005*(1-v));
    patch(p,m.gap,22,6,vent);line(p,m.cf,P(16,t=>vent(t,0)),.004,22)
   }
   patch(p,m.cf,18,26,(u,v)=>top(mix(1.076,1.57-.128*u,v),s*(.011+u*(.319-.114*v)),.006));
   for(let j=0;j<5;j++){
    let z=1.127+.059*j;
    line(p,m.dark,P(12,u=>top(z,s*(.026+u*(.274-.022*j)),.013)),.007,15)
   }
  }else{
   line(p,m.trim,P(48,u=>top(mix(1.012,2.269,u),s*.044,.005)),.0025,45);
   for(let k=0;k<3;k++){
    patch(p,m.cf,26,5,(u,v)=>top(mix(1.1,1.419,u),s*(.482+k*.038+.019*v),.0045+.011*sin(u*PI)*(1-v)))
   }
  }
  headlamp(p,m,c,s);
 }
 if(U){
  const blade=(u,v)=>{let b=brow((u-.5)*.046,.98);return [b[0],mix(.154,b[1],v),b[2]-.047*(1-v)+.008*sin(u*PI)]};
  patch(p,m.paint,8,14,blade);line(p,m.trim,P(17,u=>blade(.5,u)),.003,19);
  badge(p,m,true,A(top(2.234,0),0,.012,.009),-.833)
 }else{
  badge(p,m,false,A(top(2.205,0),0,.011,0),-1.145);
  for(let s of sides)line(p,m.cf,P(13,t=>A(chin(s*(.05+.445*t),.96),0,.004,-.009)),.006,14)
 }
}
function rear(p,m,c){
 const {U,top,L,width,belt}=c;
 const w=width(-L);
 const edge=(u,v)=>{
  const q=2*u-1,b=top(-L,q);
  return [q*(w+.029*v),mix(b[1],.179+.034*q*q,v),b[2]+.027*sin(PI*v)+.067*v]
 };
 patch(p,m.grille,100,24,edge);
 patch(p,m.paint,92,8,(u,v)=>A(edge(u,v*.16),0,0,-.011-.014*sin(PI*v)));
 line(p,m.cf,P(64,u=>A(edge(u,.17),0,0,-.018)),.012,80);
 const diff=(u,v)=>{let q=u*2-1;return [q*(.95-.17*v),.137+(.098-.026*Math.abs(q))*(1-v)**2,-L+.036+.149*sq(q)+.48*v]};
 patch(p,m.cf,56,15,diff);
 for(let q of [.084,.176,.274,.358,.642,.726,.824,.916]){
  const pts=P(24,v=>diff(q,v));line(p,m.cf,pts,.014,24);
  patch(p,m.cf,3,12,(u,v)=>{let a=diff(q,v);return A(a,0,(.125-a[1])*u,-.033*u)})
 }
 for(let s of sides){
  patch(p,m.paint,12,34,(u,v)=>{
   let a=edge(s<0?.053:.947,v),b=belt(-L,s,v);
   return [mix(a[0],b[0],u)+s*.011*sin(PI*u),mix(a[1],b[1],u),mix(a[2],b[2],u)-.03*sin(PI*u)]
  });
  if(U){
   for(let j=0;j<3;j++){
    let x=s*(.613+j*.116),z=-L+.030+j*.033,y=.544+.026*j;
    cylinder(p,m.gap,[x,y,z],.062,.151,'z',32);
    torus(p,m.chrome,[x,y,z-.077],.057,.004,'z',44);
    cylinder(p,m.red,[x,y,z-.079],.048,.014,'z',32);
    torus(p,j===2?m.brake:m.tail,[x,y,z-.088],.041,.0065,'z',44);
    torus(p,m.tail,[x,y,z-.088],.024,.0023,'z',36);
   }
  }else{
   const light=(u,v)=>{let q=mix(.336,.944,u);return A(edge((1+s*q)/2,.226+v*.172+.022*cos(PI*u)),0,0,-.039-.016*sin(v*PI))};
   patch(p,m.red,44,14,light);
   for(let j of [0,1])line(p,j?m.brake:m.tail,P(46,u=>light(u,.2+j*.54)),.009,52);
   line(p,m.tail,P(14,u=>light(.015,u)),.008,19);
   for(let i=0;i<7;i++)line(p,m.dark,P(5,u=>A(edge(.5+s*(.185+.032*i),.525+.394*u),0,0,-.026)),.011,7)
  }
  // Turbine vents and service seams in the rear clamshell.
  line(p,m.gap,P(48,t=>top(-.82-1.452*t,s*(.77-.32*t),.002)),.0027,52);
  for(let j=0;j<7;j++){
    let z=-1.17-j*.122;
    patch(p,m.cf,20,4,(u,v)=>top(z-.085*v,s*(.086+.404*u),.007+.029*(1-v)*sin(PI*u)));
    line(p,m.dark,P(16,u=>top(z-.004,s*(.086+.404*u),.014+.029*sin(PI*u))),.005,22)
  }
 }
 if(U){
  cylinder(p,m.cf,[0,.482,-L+.024],.201,.152,'z',64);torus(p,m.trim,[0,.482,-L-.054],.192,.0054,'z');
  for(let s of sides)for(let v of sides){
   const pos=[s*.079,.48+.078*v,-L-.029];
   cylinder(p,m.chrome,pos,.073,.145,'z',36);cylinder(p,m.cavity,A(pos,0,0,-.074),.065,.003,'z',32);
   torus(p,m.polished,A(pos,0,0,-.079),.069,.0043);
   torus(p,m.dark,A(pos,0,0,-.08),.057,.003)
  }
  for(let s of sides)line(p,m.trim,P(31,t=>top(mix(-2.25,-.81,t),s*(.056+.032*t),.008)),.0034,36);
  badge(p,m,true,[0,.708,-L+.017],.1,true)
 }else{
  oval(p,m.dark,[0,.326,-L+.036],[.173,.086,.123]);
  oval(p,m.cavity,[0,.326,-L-.037],[.15,.066,.071]);torus(p,m.chrome,[0,.326,-L-.094],.112,.006).scale.set(1.29,.547,1);
  line(p,m.brake,[[-.186,.651,-L-.014],[0,.652,-L-.026],[.186,.651,-L-.014]],.007,16);
  const wing=(u,v)=>{
   let q=u*2-1;
   return [q*1.019,1.172+.066*sq(q)+.042*(1-v)+.016*sin(PI*v),-2.248+.143*q*q+.347*v]
  };
  patch(p,m.cf,76,18,wing);patch(p,m.cf,76,12,(u,v)=>A(wing(u,v),0,-.017-.017*sin(PI*v),0));
  for(let k of [0,1]){
   line(p,m.cf,P(66,t=>A(wing(t,k),0,-.008,0)),.012,72);
   line(p,m.paint,P(43,t=>A(wing(t,0),0,.002,-.005)),.0035,58);
   const s=k?1:-1;
   // A swept carbon endplate, rounded at the leading edge and relieved
   // below the trailing fence. The laminate returns down both sides.
   const end=(u,v,th=0)=>{
    let [z,lo,hi]=interp([[-2.162,1.254,1.291],[-2.139,1.166,1.309],[-2.061,1.113,1.309],
      [-1.981,1.113,1.30],[-1.93,1.145,1.291],[-1.86,1.181,1.277],[-1.777,1.212,1.258],[-1.733,1.231,1.246]],u);
    return [s*(1.016+th+.0055*Math.sin(PI*v)+.002*Math.sin(PI*u)),mix(lo,hi,v),z+.011*v]
   };
   for(let side of [-1,1])patch(p,m.cf,50,7,(u,v)=>end(u,v,side*.0043));
   for(let h of [0,1]){
    patch(p,m.cf,48,3,(u,v)=>end(u,h,.0086*(v-.5)));
    patch(p,m.cf,6,3,(u,v)=>end(h,u,.0086*(v-.5)));
    line(p,h?m.dark:m.cf,P(36,t=>end(t,h)),.0049,43,6)
   }
   line(p,m.trim,P(32,t=>end(.073+.844*t,.89,.005)),.00165,43,5);
   for(let row=0;row<2;row++){
    line(p,m.gap,P(15,t=>end(.195+.40*t,.43+.111*row,.005)),.00445,18,6);
    line(p,m.dark,P(15,t=>end(.194+.40*t,.416+.111*row,.007)),.00145,18,5)
   }
   for(let u of [.139,.393,.683])cylinder(p,m.polished,end(u,.691,.006),.0042,.005,'x',7);
   for(let lane of [-1,1]){
    const structure=[[-1.432,.757,.417],[-1.637,.875,.435],[-1.684,1.079,.415],[-1.741,1.21,.405],[-1.884,1.23,.412],[-2.047,1.204,.425]];
    patch(p,m.cf,36,8,(u,v)=>{let [z,y,x]=interp(structure,u);return [s*x+lane*.018,y-.074*v,z-.073*v*(1-u)]});
    line(p,m.cf,structure.map(([z,y,x])=>[s*x+lane*.018,y,z]),.014,42);
   }
   line(p,m.cf,[[s*.526,.759,-1.74],[s*.443,.898,-1.696],[s*.412,1.097,-1.739]],.028,18,9);
  }
 }
}
export function makeFascias(p,m,c){front(p,m,c);rear(p,m,c)}