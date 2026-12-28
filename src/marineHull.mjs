import {P,Batch,tau,mix,ease,between,cornerLoop,path,steps,value} from './marineMesh.mjs';

// Deck station z, depth d below deck. A fine stem, flare into the shoulder,
// long parallel midbody, receding transom and round bilges below the boot top.
// The first 0.55 m stay vertical so the deck fillet is the only tyre contact.
function station(edge,s,z,d,offset=0){
  const h=Math.max(0,d-.55)/22.1;
  const fore=Math.exp(-z*.013), aft=ease(874,1040,z);
  const dz=h**1.32*(6.7*fore-4.65*aft);
  const flare=(.035+.155*fore+.027*aft)*h**1.6;
  const turn=.862*Math.max(0,(d-21)/16)**2.3;
  const x=(1-flare)*(1-turn)*edge(z);
  return [s*(x+offset*ease(0,.44,z)),-d,z+dz];
}
const stripe=z=>3.82-.81*Math.exp(-z/75)+.79*Math.sin((z+43)*.012)
  +4.18*ease(397,651,z)-3.02*ease(787,1037,z);
function stations(){
  const zs=[0];
  const span=(a,b,n,e=1)=>{for(let i=1;i<=n;i++)zs.push(a+(b-a)*(i/n)**e);};
  span(0,2,20,2);span(2,12,40);span(12,36,40);span(36,100,64);span(100,242,71);
  span(242,267,100);span(267,280,260);span(280,314,136);span(314,514,100);
  span(514,915,138);span(915,1018,57);span(1018,1040,44);
  return zs;
}
function shell(b,edge,edgeHeight){
  const zs=stations();
  const rows=zs.map(z=>{
    const stripeY=stripe(z), sh=-edgeHeight(edge(z),z);
    // [depth, outboard offset] from the shared deck boundary to centreline.
    return [[sh,0],[.262,0],[.285,-.01],[.302,-.024],[.365,-.024],[.39,-.009],[.401,0],
      [.546,0],[.58,-.015],[.62,-.032],[.689,-.032],[.711,-.014],[.733,0],
      [stripeY-.14,0],[stripeY, -.03],[stripeY+.124,-.061],[stripeY+.196,-.052],[stripeY+.31,0],
      [stripeY+3.47,0],[stripeY+3.65,-.039],[stripeY+3.85,-.038],[stripeY+4.02,0],
      [15,0],[17.6,0],[19.82,0],[20.23,0],[20.86,0],[21.02,0],[22.65,0],[24,0],
      [26,0],[28,0],[30,0],[31.8,0],[33.45,0],[34.81,0],[35.82,0],[36.55,0],[37,0]];
  });
  const bands=[
    [P.inox,0,2],[P.gun,2,5],[P.cham,5,7],[P.pewter,7,9],[value(P.lamp,.41),9,10],
    [P.shade,10,12],[P.pearl,12,14],[P.cham,14,16],[P.gun,16,17],[P.navy,17,19],
    [P.pewter,19,21],[P.ink,21,24],[P.frost,24,25],[P.navy,25,26],[P.cham,26,27],
    [P.bottom,27,38]
  ];
  const at=(s,i,j)=>{
    const z=zs[i],[depth,offset]=rows[i][j];
    const cut=.075*ease(1.8,1.2,Math.abs(z-273))*ease(.285,.401,depth)*ease(2,1.2,depth);
    return station(edge,s,z,depth,offset-cut);
  };
  for(const [paint,l,u] of bands){
    for(const s of [-1,1]){
      // On the rounded stunt shoulder the cap rail terminates completely.
      // Keep the exposed topside smooth and inside the contact boundary.
      if(l===0){
        for(const [first,last,style] of [[0,zs.indexOf(247),paint],[zs.indexOf(247),zs.indexOf(310),P.pearl],[zs.indexOf(310),zs.length-1,paint]])
          b.grid(style,last-first,u-l,(i,j)=>at(s,i+first,l+j),{flip:s<0});
      }else b.grid(paint,zs.length-1,u-l,(i,j)=>at(s,i,l+j),{flip:s<0});
    }
    b.grid(paint,1,u-l,(i,j)=>at(i?1:-1,zs.length-1,l+j),{flip:true});
  }
  b.grid(P.bottom,zs.length-1,1,(i,j)=>at(j?-1:1,i,38));
}

// Drain outlet under the rounded shoulder. Its grating is recessed into the
// side, wholly below the tyre contact patch and inside the simulation boundary.
function scupper(b,edge,s){
  const point=(z,d,reveal)=>station(edge,s,273+z,d,reveal);
  const rim=(half,depth,k)=>path(48,t=>point(mix(-half,half,t),depth,k));
  b.strip(P.gun,rim(1.16,.411,-.047),rim(1.16,.779,-.047));
  b.strip(P.black,rim(1.045,.454,-.042),rim(1.045,.736,-.042));
  for(const d of [.428,.753])b.tube(P.inox,rim(1.138,d,-.024),.014,6);
  for(const i of [-1,1]){
    const z=i*1.108;
    b.rod(P.inox,point(z,.43,-.022),point(z,.751,-.022),.014,7);
    for(const d of [.494,.684])
      b.rod(P.pewter,point(z,d,-.032),point(z,d,-.007),.019,6,true);
  }
  for(let i=-10;i<=10;i++){
    const z=.094*i;
    b.rod(P.pewter,point(z-.031,.451,-.027),point(z+.03,.731,-.027),.014,6);
  }
}

// A rounded opening is mapped back to the curved topside. Subdivide the long
// edges of the transom and salon ports so each rim follows the sheer line.
function port(b,edge,s,cz,cd,w,h,skew,style,surround=false){
  const depth=(z,d)=>d+(surround?stripe(z):0);
  const join=(z,d,k)=>station(edge,s,z,depth(z,d),k);
  const outline=(margin,k)=>{
    const ring=cornerLoop(0,0,0,w+2*margin,h+2*margin,h*.38+margin,4),out=[];
    for(let i=0;i<ring.length;i++){
      const a=ring[i],c=ring[(i+1)%ring.length],n=Math.max(1,Math.ceil(Math.abs(a[0]-c[0])/2.2));
      for(let j=0;j<n;j++){
        const [dx,,dy]=between(a,c,j/n);
        out.push(join(cz+dx-skew*dy,cd+dy,k));
      }
    }
    return out;
  };
  const lip=outline(.07,.097),face=outline(0,.078);
  b.strip(P.gun,outline(.155,.023),lip,true);
  b.strip(P.inox,lip,face,true);
  // Reverse the lower chain to match corresponding edges, avoiding a large
  // planar fan which would cut through a curved hull on the longest apertures.
  const n=face.length/2;
  b.grid(style,n-1,1,(i,j)=>face[j?face.length-1-i:i],{tint:(i,j)=>j?.57:1.05});
  if(w<4)return;
  const panels=Math.max(1,Math.round(w/5.4));
  for(let i=1;i<panels;i++){
    const centre=cz+w*(i/panels-.5);
    b.grid(P.pewter,1,1,(k,j)=>{
      const dy=h*(j-.5);return join(centre+.107*(k-.5)-skew*dy,cd+dy,.102);
    });
  }
  if(w>9){
    const v=cd+h*.35;
    b.grid(value(P.candle,.37),panels*2,1,(i,j)=>
      join(cz+mix(-w*.43,w*.434,i/(panels*2))-skew*h*.35,v+j*.095,.11));
  }
}

function bowHardware(b,edge,s){
  // Recessed hawse with a seated shank, stock and flukes. Keep it above the
  // design waterline and away from the broadest part of the pressure wave.
  const z=38, depth=11.4, at=(u,v,out)=>station(edge,s,z+u,depth+v,out);
  const oval=(a,d,t)=>steps(40,i=>{const angle=tau*i/40;return at(a*Math.cos(angle)-.58*Math.sin(angle),d*Math.sin(angle),t);});
  b.strip(P.pewter,oval(4.5,2.74,.066),oval(4.36,2.6,.202),true);
  b.strip(P.cham,oval(4.36,2.6,.202),oval(4.2,2.47,.179),true);
  b.cap(P.black,oval(4.2,2.47,.174),false,at(0,0,.137));
  b.rod(P.pewter,at(1.6,-2,.28),at(-.88,1.3,.49),.327,12,true);
  b.rod(P.inox,at(-2.83,.32,.369),at(1.86,2.02,.369),.273,12,true);
  for(const q of [-1,1]){
    const pts=[[-.37,1.46],[1.38,.82],[2.23,-.18],[2.0,.94],[1.6,1.23]];
    const blade=k=>pts.map(([u,v])=>at(q*u-.43,v+.37*q*u,k));
    b.solid(P.inox,blade(.271),blade(.586),true);
  }
  for(const [zz,d,w] of [[11.9,2.35,2.7],[24.3,2.6,3.2],[30.5,2.6,3.2],[58.2,2.88,3.8]])
    port(b,edge,s,zz,d,w,1.005,.15,P.obsidian);
}

function hullWindows(b,edge,s){
  let k=0;
  for(const [start,end,count] of [[54,155,5],[169,361,8],[383,538,6],[542,742,7],[759,891,5],[910,985,4]]){
    const pitch=(end-start)/count;
    for(let i=0;i<count;i++){
      const z=start+(i+.5)*pitch;
      port(b,edge,s,z,1.895,pitch-2.62,2.357,.35,(k++%3?P.glass:P.obsidian),true);
    }
  }
  // Lower stateroom ports in grouped banks separated by service trunks.
  for(let block=0;block<14;block++){
    const z0=67+block*64;
    for(let n=0;n<5;n++){
      const z=z0+n*9.9;
      port(b,edge,s,z,15.31+.62*Math.sin(z*.0074),5.04,1.33,.19,(block+n)%7?P.obsidian:P.glass);
    }
  }
  for(let i=0;i<3;i++)port(b,edge,s,933+25*i,14.46,19.95,3.53,.15,P.obsidian);
  bowHardware(b,edge,s);
}

export function buildHull(root,mats,edge,edgeHeight){
  const b=new Batch('Flared hull • Eclipse V',mats);
  shell(b,edge,edgeHeight);
  for(const s of [-1,1]){hullWindows(b,edge,s);scupper(b,edge,s);}
  b.finish(root);
}
