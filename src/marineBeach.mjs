import * as T from 'three';
import {Batch,P,tau,between,steps,path,pose,cornerLoop,bezier,value} from './marineMesh.mjs';
import {decks,stair,rail} from './marineHouse.mjs';

// A small, seamless, analytic slope field for the sheltered infinity basin.
// Both the map and UVs are generated here, without images or browser APIs.
function basinTexture(){
  const size=128,pixels=new Uint8Array(4*size*size);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const p=(i+size*j)*4,u=tau*i/size,v=tau*j/size;
    const x=.052*Math.cos(5*u+2*v)+.058*Math.sin(8*u-3*v)+.037*Math.cos(9*u+15*v);
    const y=.073*Math.sin(8*v-u)+.051*Math.cos(11*v+4*u)+.029*Math.cos(13*u-5*v);
    const d=127/Math.hypot(x,y,1);
    pixels[p]=128+x*d;pixels[p+1]=128+y*d;pixels[p+2]=128+d;pixels[p+3]=255;
  }
  const tex=new T.DataTexture(pixels,size,size);
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}
function basin(b){
  const z=984, form=(y,m)=>cornerLoop(0,y,z,55-2*m,64-2*m,19-m,18);
  const sole=form(.006,0), ledge=form(.26,-.12), reveal=form(.36,.24), under=form(1.15,.24);
  b.strip(P.gun,sole,ledge,true);
  b.strip(P.cham,ledge,reveal,true);
  b.strip(P.pearl,reveal,under,true);
  b.strip(value(P.lamp,.53),under,form(1.26,.12),true);
  b.strip(P.white,form(1.26,.12),form(1.48,.084),true);
  b.strip(P.honey,form(1.48,.084),form(1.48,1.21),true);
  b.strip(P.inox,form(1.48,1.21),form(1.483,1.5),true);
  b.strip(P.ice,form(1.483,1.5),form(1.29,1.57),true);
  b.strip(value(P.aqua,.47),form(1.29,1.57),form(1.23,1.58),true);
  const border=form(1.235,1.57);
  b.cap(P.water,border,true,[0,1.235,z]);
  // A sunken bench and central hydraulic steps at the forward end.
  b.plate(P.frost,0,1.235,z-28,15.88,6.8,.073,2.62,.027,8);
  for(let i=0;i<4;i++)b.plate(P.pearl,0,1.277+i*.054,z-29-.47*i,13.87-.35*i,3.44-i*.38,.053,.68,.011);
  for(const s of [-1,1]){
    for(const x of [5.32,6.46]){
      const points=path(16,t=>bezier([s*x,1.38,z-31.3],[s*x,3.01,z-31.3],[s*x,2.53,z-25.69],[s*x,1.29,z-25.69],t));
      b.tube(P.bright,points,.065,8);
    }
    // Continuous treads along each side allow guests to step up onto the rim.
    for(let i=0;i<8;i++)
      b.plate(i%2?P.teak:P.honey,s*(30.33-.372*i),.188*i,z,.45,15.4-i*.39,.181,.13,.025,4);
  }
  for(const x of [-6.5,6.5])for(let i=0;i<8;i++)
    b.plate(P.teak,x,i*.182,z+34.46-i*.347,10.4,.395,.178,.11,.018,3);
}

function amenities(b){
  // Small pairs of bolstered daybeds with side tables, in shaded and exposed
  // groups of different orientations. The backrest has a separate pivot rail.
  function cushions(){
    b.plate(P.mahog,0,.043,0,2.45,4.35,.304,.43,.06,3);
    b.plate(P.blue,0,.32,0,2.5,4.39,.216,.46,.08,3);
    b.plate(P.canvas,0,.509,.558,2.42,3.17,.341,.37,.122,3);
    b.rod(P.inox,[-1.25,.59,-.89],[1.25,.59,-.89],.113,8,true);
    b.at(new T.Matrix4().makeRotationX(.411).setPosition(0,.59,-.9),()=>{
      b.plate(P.canvas,0,.019,-.662,2.397,1.356,.312,.29,.1,3);
      b.plate(P.blue,0,.33,-.983,1.76,.516,.19,.205,.081,3);
    });
  }
  const pair=(x,y,z,a)=>{
    b.at(pose(x,y,z,a),()=>{
      for(const s of [-1,1])b.at(pose(2.1*s),cushions);
      b.cyl(P.inox,0,0,0,.37,.66,12);
      b.cyl(P.honey,0,.646,0,.664,.131,16);
      b.hoop(P.cham,0,.74,0,.657,.028,16,4);
    });
  };
  for(const s of [-1,1]){
    for(const [x,z,a] of [[35,961,.31],[38.8,975,.09],[38.3,992,-.17],[33.7,1007,-.41]])
      pair(s*x,0,z,a*s-s*Math.PI/2);
    for(const i of [0,1,2,3]){
      const d=decks[i];
      pair(6*s,d[1],d[3]-8.4,.22*s);
    }
  }
}

function stern(b,edge){
  for(const s of [-1,1]){
    rail(b,path(34,t=>{const z=979+t*61;return [s*(edge(z)-.832),0,z];}),{spacing:2.3,glass:true});
    rail(b,path(13,t=>[s*(15+t*27),0,1039.54]),{spacing:2.1,glass:true});
    b.plate(P.pearl,s*10.1,-.74,1042.02,7.98,6.63,.74,1.71,.27,6);
    b.plate(P.teak,s*10.1,.002,1042.02,7.42,6.04,.041,1.58,.015,6);
    b.at(pose(s*12.68,0,1042.9,s*Math.PI/2),()=>stair(b,0,-10.1,0,10.14,17.85,4.45));
    b.plate(P.pearl,31.44*s,-10.96,1048,7.4,9.37,.86,1.84,.164,6);
    b.plate(P.teak,31.44*s,-10.099,1048,7.19,9.05,.045,1.65,.013,6);
    b.at(pose(s*28.84,0,1050.41,-s*Math.PI/2),()=>stair(b,0,-20.31,0,10.25,17.51,4.09));
    for(const dx of [24,25.3]){
      const x=dx*s;
      b.tube(P.bright,[[x,-23.73,1055.08],[x,-19.51,1055.08],[x,-19.27,1054.94],[x,-19.18,1054.68],
        [x,-19.18,1053.87],[x,-19.32,1053.64],[x,-20.31,1053.56]],.073,7);
    }
    for(let i=0;i<9;i++)b.rod(P.pewter,[24*s,-20.58-.34*i,1055.08],[25.3*s,-20.58-.34*i,1055.08],.081,6);
  }
  rail(b,path(6,t=>[-5.36+10.72*t,0,1039.64]),{glass:true,spacing:2.1});
  // Platforms are structurally tied into the receding transom below deck.
  for(const [y,z,w,d,r] of [[-10.1,1042.55,79,10.48,4.43],[-20.31,1044.54,91,20.69,7.04]]){
    const rim=(h,k)=>cornerLoop(0,y+h,z,w-2*k,d-2*k,r-k,10);
    b.strip(P.gun,rim(-1.412,1.214),rim(-1.21,.7),true);
    b.strip(P.pearl,rim(-1.21,.7),rim(-.305,0),true);
    b.strip(P.cham,rim(-.305,0),rim(-.172,0),true);
    b.strip(value(P.lamp,.74),rim(-.172,0),rim(-.075,.046),true);
    b.strip(P.inox,rim(-.075,.046),rim(0,.348),true);
    b.cap(P.teak,rim(0,.348),true);
    b.cap(P.shade,rim(-1.412,1.214));
  }
  for(const [y,z] of [[-9.98,1040.055],[-20.27,1039.14]]){
    b.box(P.navy,0,y+3.99,z-.68,63.5,7.98,1.7);
    for(let i=-5;i<=5;i++){
      const x=5.72*i;
      b.box(P.glass,x,y+3.82,z+.216,5.44,6.73,.12);
      b.box(P.inox,x+2.804,y+3.82,z+.24,.125,6.78,.226);
      b.box(value(P.lamp,.54),x,y+6.899,z+.28,4.99,.18,.084);
    }
  }
}

export function buildBeach(root,mats,edge){
  const b=new Batch('Beach club • infinity pool',mats);
  basin(b);amenities(b);stern(b,edge);
  b.finish(root);
  const geom=root.children.find(obj=>obj.material===mats.pool).geometry;
  const p=geom.getAttribute('position'),uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/8;uv[i*2+1]=(p.getZ(i)-984)/8;}
  geom.setAttribute('uv',new T.BufferAttribute(uv,2));
  const normal=basinTexture();
  mats.pool.normalMap=normal;
  return (t,night)=>{
    normal.offset.set(t*.053,t*.026);
    mats.pool.emissiveIntensity=.39+.83*night;
  };
}
