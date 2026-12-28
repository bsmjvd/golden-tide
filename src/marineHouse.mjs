import * as T from 'three';
import {P,Batch,between,bezier,tau,ease,mix,steps,path,cornerLoop,value} from './marineMesh.mjs';

// Successive decks step away from both the forecourt and the beach club.
// Dimensions [sole, crown, front, transom, half-beam, front glass setback,
// aft glass setback, gallery width]. The wheelhouse has reverse-raked panes.
export const decks=[
  [0,10.8,551,934,65.4, 6,25,5.2],
  [10.8,21.2,574,897,61.2, 6,24,5.5],
  [21.2,31.1,599,861,56.8, 5,22,5.1],
  [31.1,40.5,625,827,51.3, 6,22,4.8],
  [40.5,49.6,651,795,46.5, 10,20,5],
  [49.6,56.8,685,773,36.1, 9,13,4.8],
];
const raise=(p,y)=>[p[0],p[1]+y,p[2]];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);

// Resample the starboard half of a four-piece fair curve by length. Raked
// glazing and balcony handrails then meet the same stations around the stem.
function outline(a,z,r,n){
  const l=z-a, f=Math.min(l*.39,r*1.28), e=Math.min(l*.244,r*.69);
  const p=[[0,0,a],[r*.955,0,a+f*.649],[r,0,a+f],[r*.922,0,z-e],[0,0,z]];
  const curve=[
    [p[0],[r*.465,0,a],[r*.824,0,a+f*.186],p[1]],
    [p[1],[r*.99,0,a+f*.776],[r,0,a+f*.88],p[2]],
    [p[2],[r,0,mix(a+f,z-e,.33)],[r*.991,0,mix(a+f,z-e,.72)],p[3]],
    [p[3],[r*.841,0,z-e*.056],[r*.634,0,z],p[4]]
  ];
  const points=[p[0]],length=[0];
  for(const c of curve)for(let i=1;i<=40;i++){
    const q=bezier(...c,i/40);
    length.push(length.at(-1)+dist(points.at(-1),q));points.push(q);
  }
  let j=1;
  const half=path(n,t=>{
    const s=t*length.at(-1);while(j<length.length-1&&length[j]<s)j++;
    const v=between(points[j-1],points[j],(s-length[j-1])/(length[j]-length[j-1]));
    return v;
  });
  return half.concat(half.slice(1,-1).reverse().map(([x,y,z])=>[-x,y,z]));
}
function deckRing(deck,y,inset=0,n=84){
  return outline(deck[2]+inset,deck[3]-inset,deck[4]-inset,n).map(p=>raise(p,y));
}
function zAtStern(ring,x){
  const half=ring.length/2;
  for(let j=half;j>0;j--)if(ring[j-1][0]>=x){
    const a=ring[j],b=ring[j-1];
    return mix(a[2],b[2],(x-a[0])/(b[0]-a[0]));
  }
  return ring[half][2];
}
function xAt(ring,z){
  for(let i=1;i<=ring.length/2;i++)if(ring[i][2]>=z){
    const a=ring[i-1],b=ring[i];
    return mix(a[0],b[0],Math.max(0,(z-a[2])/(b[2]-a[2])));
  }
  return 0;
}

export function rail(b,pts,{height=1.23,spacing=3.8,glass=false,closed=false,light=false}={}){
  if(pts.length<2)return;
  const ring=h=>pts.map(p=>raise(p,h));
  b.tube(P.inox,ring(height),.072,6,closed);
  b.tube(P.pewter,ring(.28),.032,4,closed);
  if(glass)b.strip(P.screen,ring(.25),ring(height-.09),closed);
  else b.tube(P.pewter,ring(.72),.037,4,closed);
  if(light)b.strip(value(P.lamp,.43),ring(.066),ring(.158),closed);
  let run=spacing;
  for(let i=0;i<pts.length;i++){
    if(i)run+=dist(pts[i],pts[i-1]);
    if(run>spacing-.001||(!closed&&i===pts.length-1)){
      b.rod(P.inox,pts[i],raise(pts[i],height),.064,5);
      run=0;
    }
  }
}

// A continuous narrow wing section with a return, hidden drip groove and
// downlights. Crown widths and tapers vary independently of the glass plans.
function canopy(b,d,k){
  const [lo,y,a,z,r]=d,L=z-a;
  const n=Math.round(L/5+17), ring=(inset,h)=>deckRing(d,y-h,inset,n);
  const edge=(inset,h)=>ring(inset,h).map(([x,yy,zz])=>{
    const steep=ease(.1,.7,h);
    const lift=(.38*ease(a+L*.19,a,zz)+.28*ease(z-L*.12,z,zz))*steep;
    return [x,yy+lift,zz];
  });
  const sole=ring(.81,0), line=ring(.51,.002);
  b.cap(k>3?P.honey:P.teak,sole,true);
  b.strip(P.gun,sole,line,true);
  b.strip(P.cham,line,ring(.32,.025),true);
  const layers=[edge(.32,.025),edge(.144,.092),edge(.052,.177),edge(0,.314),edge(.041,.519),edge(.202,.805),edge(.658,1.24)];
  b.grid(P.white,2*n,layers.length-1,(i,j)=>layers[j][i],{wrap:true,tint:(i,j)=>1.035-.045*j});
  const return1=edge(1.14,1.447), gasket=edge(1.262,1.533), light=edge(1.397,1.685);
  b.strip(P.pearl,layers.at(-1),return1,true);
  b.strip(P.gun,return1,gasket,true);
  b.strip(value(P.lamp,.83),gasket,light,true);
  b.strip(P.shade,light,ring(1.915,1.874),true);
  const ceiling=ring(2.29,1.94);
  b.strip(P.mahog,ring(1.915,1.874),ceiling,true);
  b.cap(P.mahog,ceiling);
  // Leave a full landing at the twin stairs. The rails turn onto the incline.
  const pts=deckRing(d,y,.75,n),sx=stairX(d);
  for(const side of [-1,1]){
    const half=pts.slice(0,n+1).map(([x,y,z])=>[x*side,y,z]);
    const approach=half.filter(([x,yy,zz])=>zz<z-13||Math.abs(x)>sx+3);
    const middle=half.filter(([x,yy,zz])=>zz>z-13&&Math.abs(x)<sx-3);
    for(const [p,dx] of [[approach,3.08],[middle,-3.08]]){
      const end=sx+dx,z0=zAtStern(pts,end);
      if(dx>0)p.push([side*end,y,z0]);else p.unshift([side*end,y,z0]);
      rail(b,p,{glass:k<3,spacing:3.7});
    }
  }
}

function house(b,d,k){
  const [sole,roof,a,z,r,fore,aft,inset]=d;
  const low=sole+.63, high=roof-1.98,n=Math.round((z-a+1.15*r)/5.65);
  const bridge=k===4;
  const shell=(t,reveal=0)=>{
    const x=r-inset-reveal+(bridge?1.5*t:-1.3*t);
    const front=a+fore+reveal+(bridge?-4.2:4.48)*t;
    const rear=z-aft-reveal-t*(k===5?2.22:4.34);
    const y=mix(low,high,t);
    return outline(front,rear,x,n).map(p=>raise(p,y));
  };
  const foot=shell(0),head=shell(1),ledge=shell(0,-.65),innerA=shell(0,3.9),innerB=shell(1,3.9);
  const sill=ledge.map(p=>raise(p,-.637));
  b.strip(P.pearl,sill,ledge,true);
  b.strip(P.gun,ledge,foot,true);
  b.strip(P.obsidian,foot,innerA,true);
  b.strip(P.salon,foot,head,true);
  // Alternating dark compartment backs, backlit fabric blinds and warm floor
  // washes are several metres behind the continuous marine glazing.
  b.strip(P.obsidian,innerA,innerB,true,{tint:(i,j)=>j?.56:.98});
  const ribbon=(style,u,v,depth)=>{
    b.strip(style,shell(u,depth),shell(v,depth),true);
  };
  ribbon(P.gun,0,.053,-.039);
  ribbon(P.inox,.053,.069,-.059);
  ribbon(P.pewter,.932,.953,-.064);
  ribbon(P.gun,.953,1,-.051);
  ribbon(value(P.lamp,.58),.063,.102,1.18);
  ribbon(value(P.linen,.63),.848,.879,2.24);
  for(let i=0;i<n*2;i++){
    const j=(i+1)%(2*n),a=foot[i],c=head[i],h=(i*7+3*k)%17;
    const cell=(u,t,front=false)=>{
      const lower=front?foot:innerA,upper=front?head:innerB;
      return between(between(lower[i],lower[j],u),between(upper[i],upper[j],u),t);
    };
    b.rod(i%5?P.pewter:P.inox,a,c,i%5?.086:.167,6);
    if(i%5===0){
      b.quad(P.shade,cell(.02,.05,true),cell(.18,.05),cell(.18,.98),cell(.02,.98,true));
    }
    if(h<11){
      const width=h%3===0?.75:.43, left=h%2?.15:.08;
      const p=(u,t)=>between(cell(u,t),cell(u,t,true),.14);
      b.quad(value(h%4?P.lamp:P.linen,.055+.016*(h%5)),p(left,.12),p(left+width,.12),
        p(left+width,.812),p(left,.812),(u,v)=>v?.95:.47);
      if(h%3===0)for(let l=1;l<4;l++){
        const u=left+l*width/4;
        b.rod(P.bronze,p(u,.12),p(u,.83),.082,4);
      }
    }
  }
}

const stairX=d=>d[4]*.374;
export function stair(b,x,y,z,H,run,w){
  const count=Math.ceil(H/.1875), step=run/count, rise=H/count;
  for(let i=0;i<count;i++){
    const a=z+i*step, top=y+H-i*rise;
    const q=(s,u,v)=>[x+s*w/2,top+v,a+u];
    b.quad(P.teak,q(-1,0,0),q(-1,step+.012,0),q(1,step+.012,0),q(1,0,0));
    b.quad(P.frost,q(-1,step,-rise),q(1,step,-rise),q(1,step,0),q(-1,step,0));
    if(i%4===0)
      b.quad(value(P.lamp,.7),q(-.94,step+.005,-.066),q(.94,step+.005,-.066),q(.94,step+.005,-.024),q(-.94,step+.005,-.024));
  }
  for(const s of [-1,1]){
    const vs=x+s*w*.5;
    const edge=k=>[[vs+k,y+H-.88,z-.36],[vs+k,y+H+.13,z-.36],[vs+k,y+.27,z+run],[vs+k,y,z+run],[vs+k,y,z+run-.8]];
    b.solid(P.pearl,edge(-.168),edge(.168),true);
    rail(b,path(6,t=>[vs,y+H*(1-t)+.085,z+t*run]),{spacing:2.24,glass:true});
  }
  b.quad(P.shade,[x-w/2,y+H-.77,z],[x+w/2,y+H-.77,z],[x+w/2,y,z+run-.8],[x-w/2,y,z+run-.8]);
}

function terracing(b,d,k){
  const [base,roof]=d, ring=deckRing(d,roof,.75,88),x=stairX(d);
  const z=zAtStern(ring,x)-.45, H=roof-base;
  for(const side of [-1,1])stair(b,side*x,base,z,H,1.665*H,6.16);
}

// Hull-side galleries and the two swept structural blades are faired through
// the actual cornices. Their roots are taken into the deckhouse; the reverse
// edge opens into a shadowed reveal with a narrow bronze fillet.
function buttresses(b,edge,s){
  const roofs=decks.map(d=>deckRing(d,d[1],0,110));
  const width=(y,z)=>{
    let k=0;while(k<decks.length-1&&y>decks[k][1])k++;
    const u=(y-decks[k][0])/(decks[k][1]-decks[k][0]);
    const top=xAt(roofs[k],z);
    const low=k===0?edge(z)-2.1:xAt(roofs[k-1],z);
    return mix(low,top,u);
  };
  // The forward eyebrow follows an extended cubic up the decks. The aft
  // diagonals fall the other way, framing the open stern terraces.
  for(const [height,z0,z1,z2,z3,b0,b1,dir] of [
    [49.43,567,666,663,724,80,11.4,1],
    [40.26,942,873,846,777,46,10.5,-1],
  ]){
    const surface=(t,u,k)=>{
      const y=t*height;
      const z=bezier([0,0,z0],[0,0,z1],[0,0,z2],[0,0,z3],t)[2]+dir*u*mix(b0,b1,Math.sqrt(t));
      return [s*(width(y,z)+k),y,z];
    };
    const cut=[[-1.6,0],[-.12,-.012],[.37,.002],[.81,.054],[1.018,.19],[.91,.42],[.64,.685],[.24,.715],[-1.77,.75]];
    b.grid(P.pearl,cut.length-1,48,(i,j)=>surface(j/48,cut[i][1],cut[i][0]));
    for(const [a,c,k,material] of [[.744,.943,-.58,P.navy],[.936,.977,-.46,P.cham],[.97,1.05,-.42,P.frost]])
      b.grid(material,1,48,(i,j)=>surface(j/48,i?c:a,k));
    b.grid(P.shade,1,48,(i,j)=>surface(j/48,1.05,i?-.42:-5.6));
    b.grid(P.pearl,1,48,(i,j)=>surface(j/48,0,i?-1.6:-6.3));
    const returnA=path(48,t=>surface(t,.708,.21)), returnB=path(48,t=>surface(t,.756,-.5));
    b.strip(value(P.lamp,.38),returnA,returnB);
  }
  // Scalloped bulwark around the side galleries, feathered out of the
  // topsides after the racing surface ends.
  const gunwale=(t,u,dx=0)=>{
    const z=mix(548,982,t), width=edge(z);
    const shape=(.24+6.66*ease(548,665,z)-4.24*ease(671,835,z)+.61*ease(835,954,z))*ease(982,913,z);
    return [s*(width-.064-u*(1.63+1.46*Math.sin(t*Math.PI))+dx),u*shape-.052,z];
  };
  b.grid(P.pearl,104,4,(i,j)=>gunwale(i/104,j/4,.76*Math.sin(j*Math.PI/4)));
  b.grid(P.shade,104,1,(i,j)=>gunwale(i/104,1,-.71*j));
  b.grid(P.frost,104,1,(i,j)=>gunwale(i/104,j,-.71));
  b.tube(P.cham,path(104,t=>gunwale(t,1,-.02)),.091,6);
  b.tube(value(P.lamp,.73),path(104,t=>gunwale(t,1,-.68)),.087,5);
  rail(b,path(102,t=>gunwale(t,1,-.34)),{light:false,glass:true});
}

function bridgeWings(b,s){
  const y=40.5;
  // A cantilevered docking station on either side of the bridge. The glass
  // fronts angle away from the direction of travel to prevent glare.
  const wing=(h,dx,dz)=>{
    const plan=[[33,687],[40,688],[51,694],[56,699],[56.7,701],[56.4,706],[55,710],[41,715],[32,715]];
    return plan.map(([x,z])=>[s*(x+dx),y+h,z+dz]);
  };
  b.solid(P.pearl,wing(-1.2,-1,.6),wing(.153,.16,0),true);
  b.strip(P.navy,wing(.153,.16,0),wing(.814,-.01,0),true);
  b.strip(P.inox,wing(.814,-.01,0),wing(.98,0,0),true);
  b.strip(P.glass,wing(.98,0,0),wing(4.44,.58,-.6),true);
  const lo=wing(.98,.01,0),hi=wing(4.44,.58,-.6);
  for(let i=1;i<lo.length;i++)b.rod(P.pewter,lo[i],hi[i],.108,6);
  b.strip(P.cham,hi,wing(4.55,.59,-.6),true);
  b.solid(P.pearl,wing(4.54,.84,-.71),wing(5.06,.63,-.69),true);
  b.rod(s>0?P.green:P.red,[s*57.35,y+.74,701],[s*57.22,y+.74,705],.215,7,true);
}

export function buildHouse(root,mats,edge){
  const b=new Batch('Panoramic salons • raised bridge',mats);
  decks.forEach((d,k)=>{house(b,d,k);canopy(b,d,k);terracing(b,d,k);});
  for(const s of [-1,1]){buttresses(b,edge,s);bridgeWings(b,s);}
  b.finish(root);
}

function radome(b,x,y,z,r){
  b.turn(P.pewter,x,z,[[r*.69,y],[r*.69,y+.31],[r*.48,y+.45],[r*.47,y+.86],[r*.69,y+1.08]],24,true);
  const centre=y+1.08+r*.48;
  const shell=path(18,t=>{
    const a=mix(-.506,1.521,t);
    return [r*Math.cos(a),centre+.953*r*Math.sin(a)];
  });
  b.turn(P.white,x,z,shell,32,true);
  b.hoop(P.shade,x,centre,z,r,.036,32,5);
  b.hoop(P.pewter,x,centre-.41*r,z,r*.9,.067,32,5);
}

function arrayRadar(root,mats,z,y,length){
  const group=new T.Group();group.name='X-band open array';group.position.set(0,y,z);root.add(group);
  const b=new Batch('Rotating scanner',mats);
  b.plate(P.pewter,0,0,0,3.86,1.9,.784,.76,.123);
  b.plate(P.pearl,0,.742,0,length,1.24,.777,.557,.139);
  b.box(P.navy,0,1.11,-.623,length-1.2,.186,.022);
  b.finish(group);
  return group;
}

export function buildMast(root,mats){
  const b=new Batch('Navigation • satcom and exhaust',mats);
  const pod=(y,z,w,d,r)=>cornerLoop(0,y,z,w,d,r,7);
  const heel=pod(56.72,733,37,44,12.8), waist=pod(60.33,736,32,36,12),
    throat=pod(69.62,744,23,20,8),crown=pod(70.66,744.5,23.42,20.8,8);
  b.strip(P.pearl,heel,waist,true);
  b.strip(P.navy,waist,throat,true);
  for(let i=0;i<9;i++){
    const u=(i+.68)/9.4;
    const ring=waist.map((p,j)=>between(p,throat[j],u));
    b.tube(i===8?P.cham:P.pewter,ring,.121,5,true);
  }
  b.strip(P.pearl,throat,crown,true);
  b.cap(P.navy,crown,true);
  for(const s of [-1,1]){
    // Recessed twin exhaust bellmouths, bounded by taller curved fins.
    for(const dz of [-1,1]){
      const x=4.64*s,z=744+3.86*dz;
      b.turn(P.gun,x,z,[[3.37,70.6],[3.45,71.9],[3.22,72.17],[2.91,72.19],[2.78,71.8],[2.78,70.65]],24);
      b.cyl(P.black,x,70.64,z,2.84,.034,24);
    }
    const blade=(y,x,z,w,d)=>cornerLoop(s*x,y,z,w,d,w*.42,4);
    const ribs=[blade(56.77,18.68,717,5.92,43),blade(59,18,717.5,5.8,40),
      blade(71.72,12.9,724.15,4,17.26),blade(78.8,9.87,733,3.41,11.66)];
    b.grid(P.pearl,ribs[0].length,3,(i,j)=>ribs[j][i],{wrap:true});
    b.cap(P.pearl,ribs[3],true);
    b.strip(P.navy,ribs[3],blade(79.28,9.87,733,3.41,11.66),true);
    const boot=(h,x,z,w,d)=>cornerLoop(s*x,h,z,w,d,Math.min(w,d)*.42,5);
    b.solid(P.pearl,boot(56.79,25.87,735,8.27,12.01),boot(63.32,25.91,737,7,9.16));
    radome(b,s*25.91,63.32,737,5.41);
    b.solid(P.pewter,boot(56.79,21.7,754.8,6.4,7.8),boot(59.81,21.66,755.3,4.63,5.7));
    radome(b,s*21.66,59.81,755.3,3.52);
    for(let i=0;i<3;i++){
      const x=s*(18.1+i*2.76);
      b.cyl(P.pewter,x,56.8,707+i*2,.432,1.7,12);
      b.rod(P.inox,[x,58.5,707+i*2],[x,65.7+2.1*i,707.7+i*2],.093,6,true);
    }
  }
  b.solid(P.frost,pod(77.5,733,29.4,9.78,3.68),pod(79.48,733,34.6,11.5,4.48));
  b.plate(P.ink,0,79.43,733,33.15,10.51,.34,4.06,.087);
  for(const s of [-1,1]){
    radome(b,s*12.11,79.77,732.58,3.62);
    b.cyl(P.gun,s*7.77,79.77,735.37,.47,1.94,12);
    b.rod(P.white,[s*7.77,81.71,735.37],[s*7.77,91.24,735.98],.122,6,true);
  }
  b.solid(P.pearl,pod(79.74,733.3,7.25,9.8,2.45),pod(95.37,741,2.57,3.98,1.17));
  b.solid(P.gun,pod(83.88,731,5.62,16.27,2.41),pod(84.85,730.55,5.87,16.97,2.41));
  b.solid(P.pearl,pod(90.54,737.88,19.53,4.68,2.11),pod(91.08,737.88,20.76,5,2.12));
  for(const side of [-1,1])for(let i=0;i<2;i++){
    const x=side*(6.34+i*2.52);
    b.cyl(P.inox,x,91.08,737.77,.261,.72,10);
    b.cyl(P.white,x,91.8,737.77,.101,6.58-i*1.69,6);
  }
  b.cyl(P.ink,0,84.85,724.72,1.42,1.27,24);
  b.cyl(P.ink,0,95.37,741,1.126,1.06,24);
  b.rod(P.pewter,[0,90.92,739.8],[0,101.4,751.5],.196,8,true);
  b.cyl(P.red,0,101.39,751.5,.312,.52,12);
  b.finish(root);
  const lower=arrayRadar(root,mats,724.72,86.12,14.44);
  const upper=arrayRadar(root,mats,741,96.43,9.78);
  return t=>{lower.rotation.y=t*tau*.42+.8;upper.rotation.y=t*tau*.53;};
}
