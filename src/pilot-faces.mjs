// Original vector engraving and instrument artwork, rasterised without a DOM.
// Texture Y starts at the top; X runs towards -X as seen from the driver's seat.
import * as T from 'three';
import {TAU, clamp, mix} from './pilot-kit.mjs';

const strokes = {
  A:'0903204369 0565', B:'000956695604 004062644404',
  C:'610210081969', D:'00094069612000', E:'60000969 0454',
  F:'600009 0454', G:'611001081959684834', H:'0009 6069 0464',
  I:'1050 3039 1959', J:'6068591908', K:'0009 600669', L:'000969',
  M:'0900346069', N:'09006960', O:'105061685919080110',
  P:'09005061635404', Q:'105061675919080110 4669', R:'09005061635404 3469',
  S:'61100103145668591908', T:'0060 3039', U:'000819596860',
  V:'00293960', W:'000924456960', X:'0069 0960', Y:'003460 3439',
  Z:'00600969', '0':'105061685919080110', '1':'123039 1050 1959',
  '2':'011050616354080969','3':'005061635404 5465685909',
  '4':'50400666 5059','5':'6000045465685909','6':'61100108195968655404',
  '7':'00606229','8':'14546361501001031405081959686554','9':'08685961501001031464',
  '-':'1454','+':'1454 3137','/':'0960','.':'3839','°':'102031322313020110', ' ':''
};
// Single-stroke caps avoid relying on installed fonts or changing text metrics.
Object.assign(strokes,{
  A:'090220406269 0565', B:'00095068655404 005061635404',
  C:'6150100108195968', D:'00094968614000', G:'61501001081959686535',
  K:'0009 6005 2469', M:'0900346069', S:'605010010314556668591908',
  W:'0019345960', '1':'123039 1959', '4':'50400666 5059',
  '8':'14546361501001031405081959686554', '9':'09596861501001031464'
});
const glyphs = new Map();
for(const [glyph,record] of Object.entries(strokes)) {
  const lines = [];
  for (const strip of record.split(' ')) {
    for(let i=2; i<strip.length;i+=2) lines.push([+strip[i-2],+strip[i-1],+strip[i],+strip[i+1]]);
  }
  glyphs.set(glyph,lines);
}
const white = 0xf9f8f3, dim = 0x8fa0b3, amber = 0xffba42, red = 0xff4c31;

class Face {
  constructor(width,height,background = 0x0b1018) {
    this.width=width; this.height=height;
    this.pixels = new Uint8Array(width*height*4);
    this.rect(0,0,width,height,background);
    const tex = this.map = new T.DataTexture(this.pixels,width,height);
    tex.colorSpace=T.SRGBColorSpace; tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipmapLinearFilter; tex.generateMipmaps=true;
    tex.anisotropy=4; tex.needsUpdate=true;
    const material = new T.MeshBasicMaterial({name:'Cabin / engraved instruments', side:T.DoubleSide,vertexColors:true,map:tex});
    this.ink = {material,color:new T.Color(1.20,1.25,1.28)};
  }
  pixel(x,y,c,k) {
    const a = this.pixels, i = 4*(y*this.width+x);
    a[i] = mix(a[i],c>>16,k); a[i+1] = mix(a[i+1],(c>>8)&255,k); a[i+2] = mix(a[i+2],c&255,k);
  }
  rect(x,y,w,h,c) {
    const endX = Math.min(this.width,Math.ceil(x+w)), endY = Math.min(this.height,Math.ceil(y+h));
    for(let j=Math.max(0,Math.round(y)); j<endY; ++j) for(let i=Math.max(0,Math.round(x)); i<endX; ++i) {
      const k=(j*this.width+i)*4;
      this.pixels[k]=c>>16; this.pixels[k+1]=(c>>8)&255; this.pixels[k+2]=c&255; this.pixels[k+3]=255;
    }
  }
  line(x,y,x2,y2,w,c) {
    const r=.5*w+.5, dx=x2-x, dy=y2-y, d=1/(dx*dx+dy*dy||1);
    const left=Math.max(0,Math.floor(Math.min(x,x2)-r)), right=Math.min(this.width,Math.ceil(Math.max(x,x2)+r));
    const bottom=Math.min(this.height,Math.ceil(Math.max(y,y2)+r));
    for(let j=Math.max(0,Math.floor(Math.min(y,y2)-r));j<bottom;++j) for(let i=left;i<right;++i) {
      const t=clamp(((i-x)*dx+(j-y)*dy)*d,0,1);
      const q=r-Math.sqrt((i-x-t*dx)**2+(j-y-t*dy)**2);
      if(q>0) this.pixel(i,j,c,Math.min(1,q));
    }
  }
  arc(x,y,r,a,b,w,c) {
    const pieces = Math.max(1,Math.ceil((b-a)*Math.sqrt(r)));
    let px=x+r*Math.sin(a),py=y-r*Math.cos(a);
    for(let i=1;i<=pieces;i++) {
      const angle = mix(a,b,i/pieces), qx=x+r*Math.sin(angle),qy=y-r*Math.cos(angle);
      this.line(px,py,qx,qy,w,c); px=qx; py=qy;
    }
  }
  text(s,x,y,h,c = white,wt=.111,spacing=.972) {
    const value=String(s), step=h*spacing, f=h/9;
    let u=x-((value.length-1)*step+h*2/3)*.5;
    for(const char of value) {
      const lines=glyphs.get(char);
      if(lines) for(const [l,t,r,b] of lines) this.line(u+l*f,y+t*f,u+r*f,y+b*f,h*wt,c);
      u+=step;
    }
  }
  screen(p,w,h,z,rect=[0,0,1,1]) {
    p.grid(this.ink,1,1,(u,v)=>[(.5-u)*w,(.5-v)*h,z],
      {uv:(u,v)=>[rect[0]+u*rect[2],rect[1]+v*rect[3]]});
  }
  circle(p,r,z,rect=[0,0,1,1]) {
    p.grid(this.ink,64,1,(u,v)=>[-Math.sin(u*TAU)*v*r, Math.cos(u*TAU)*v*r,z],{
      wrap:true,normal:()=>[0,0,1],uv:(u,v)=>[
        rect[0]+(.5+.5*v*Math.sin(u*TAU))*rect[2],
        rect[1]+(.5-.5*v*Math.cos(u*TAU))*rect[3]
      ]});
  }
}

export const minDial = -2.36, maxDial = 2.36;
export function analogAtlas() {
  // Two primary and four auxiliary gauge faces share one atlas.
  const f = new Face(1024,768,0x0d1117);
  const marks = [[8,1,'RPM X 1000'],[8,50,'KM/H'],[4,1,'BAR'],[5,20,'OIL'],[5,20,'WATER'],[4,25,'LOAD']];
  const uv = [];
  marks.forEach(([count,step,name],id)=>{
    const main=id<2, size=main?512:256, x=main?id*512:(id-2)*256, y=main?0:512;
    const cx=x+size/2,cy=y+size/2,r=size*.491;
    uv.push([x/1024,y/768,size/1024,size/768]);
    for(let i=0;i<7;i++) f.arc(cx,cy,r*(.215+i*.066),0,TAU,.8,0x27303a);
    f.arc(cx,cy,r*.978,0,TAU,1.6,0x98836e);
    f.arc(cx,cy,r*.63,minDial,maxDial,1.35,0x786856);
    f.arc(cx,cy,r*.924,minDial,maxDial,2,0xb0aba5);
    if(id===0) f.arc(cx,cy,r*.966,mix(minDial,maxDial,.842),maxDial,10,red);
    const ticks = count*(main?10:5);
    for(let i=0; i<=ticks; i++) {
      const a = mix(minDial,maxDial,i/ticks), long=i%(main?10:5)===0, mid=i%5===0;
      const dx=Math.sin(a),dy=-Math.cos(a), end=r*(long?.804:mid?.845:.889);
      f.line(cx+r*.945*dx,cy+r*.945*dy,cx+end*dx,cy+end*dy,long?4:mid?2.3:1.25,(id===0 && i>67)?red:0xfbeed7);
      if(long) {
        const h = r*(main ? id===0?.123:.096 : .101);
        f.text((i/(main?10:5))*step,cx+r*.717*dx,cy+r*.717*dy-h*.5,h,0xfff0d5,.116);
      }
    }
    f.text(name,cx,cy+r*.384,r*(main?.069:.092),0xe6ceb2,.113,1.08);
    f.text(main?'UTOPIA':'GT',cx,cy-r*.425,r*.090,0xdfbd98,.111,1.1);
    f.arc(cx,cy,r*.139,0,TAU,3.5,0x997552);
  });
  return {f,uv};
}

export function paganiGear(p) {
  const f = new Face(128,144);
  f.screen(p,.035,.039,-.007);
  let last = '';
  return car=>{
    const gear = String(Math.round(car.gear||1));
    if (gear===last) return;
    last=gear;
    f.rect(0,0,128,144,0x0c1119); f.text(gear,64,17,75,0xffe6b5,.116);
    f.text('GEAR',64,113,13,0xbf9167,.136,1.3);
    f.map.needsUpdate=true;
  };
}

export function paganiBadge(p) {
  const f = new Face(272,80,0x1e1c21);
  f.text('PAGANI',136,22,36,0xf5d6a3,.104,1.095);
  f.screen(p,.045,.012,-.0003);
}

export function jeskoCluster(p) {
  const f = new Face(720,288);
  f.screen(p,.218,.087,-.010);
  for (let i=0;i<112;i++) {
    const x = 360 + 73*Math.sin(i*TAU/112), y = 152 - 73*Math.cos(i*TAU/112);
    f.line(360+(x-360)*.945,152+(y-152)*.945,x,y,i%7?1:2,i%7?0x37404e:0x9aa0ae);
  }
  f.arc(360,152,85,-2.155,2.155,2.5,0xffae19);
  f.arc(360,152,95,-2.155,2.155,1.1,0x987137);
  f.text('KM/H',140,206,14,dim,.126,1.25);
  f.text('RPM',564,206,14,dim,.126,1.27);
  f.text('TRACK',360,250,13,amber,.137,1.35);
  f.text('TC',47,251,11,0xe4e6e0);
  f.text('ABS',666,251,11,0xe4e6e0);
  for (let i=0;i<=9;i++) {
    const x=26+i*74;
    f.text(i,x,53,10,i>=8?red:dim,.116);
  }
  for (let i=0;i<9;i++) f.rect(26+74*i,30,1,18,0x999c9f);
  const base = f.pixels.slice();
  let last = -1;
  return car=>{
    const kmh = Math.round((car.speed||0)*3.6), rev=Math.round((car.rpm||0)/10)*10;
    const gear=Math.round(car.gear||1), gas=Math.round((car.throttle||0)*100), stop=Math.round((car.brake||0)*100);
    const key=((((kmh*12000+rev)*10+gear)*101+gas)*101+stop);
    if(key===last) return;
    last=key;
    f.pixels.set(base);
    f.text(kmh,140,103,78,white,.118,.90);
    f.text(gear,360,114,78,amber,.135);
    f.text(rev,564,124,53,0xdbeafe,.121,.915);
    const rp=clamp(rev/9000,0,1);
    for(let i=0;i<54;i++) {
      const x=26+i*12.333;
      const v=i/54;
      f.rect(x,16,9,18,v>=rp?0x283442:v>.859?red:v>.611?amber:0x96e0ee);
    }
    for(let i=0;i<19;i++) {
      f.rect(73+i*8,254,6,6,gas*.19>i?0x64ecc3:0x283442);
      f.rect(638-i*8,254,6,6,stop*.19>i?red:0x283442);
    }
    f.map.needsUpdate=true;
  };
}

export function jeskoConsole(p) {
  const f = new Face(512,672,0x0b1118);
  f.screen(p,.161,.211,-.015);
  f.text('JESKO',256,26,24,0xf6f6f6,.112,1.478);
  f.line(26,69,486,69,1.5,0x535e69);
  f.text('DRIVE',94,91,15,dim); f.text('CHASSIS',256,91,15,amber);
  f.text('AERO',411,91,15,dim); f.rect(197,125,118,3,amber);
  // Small top projection with section lines for the active damping controls.
  const trace = [[0,168],[45,169],[62,201],[63,253],[49,282],[47,348],[64,378],[67,427],[46,442],[0,448]];
  for(const s of [-1,1]) {
    const path = (points,c,w)=>{
      for(let i=1;i<points.length;i++) f.line(256+s*points[i-1][0],points[i-1][1],256+s*points[i][0],points[i][1],w,c);
    };
    path(trace,0x95a6b5,2.2);
    path([[0,238],[27,239],[46,251],[39,338],[28,356],[0,368]],0x95a6b5,1.8);
    path([[0,280],[26,282],[44,250]],0x95a6b5,1.6);
    path([[46,205],[29,213],[15,220],[7,185]],0x727d8c,1.9);
    path([[25,380],[8,380],[8,420],[45,424],[31,404],[25,380]],0x727d8c,1.8);
    path([[72,431],[72,446],[0,448]],0x96a5b5,3.4);
    for(let i=0;i<2;i++) {
      const y=225+177*i;
      f.rect(256+s*58-6,y-20,12,40,amber);
      f.line(256+s*58,y,256+s*108,y,1.5,amber);
      f.arc(256+s*153,y,35,0,TAU,1.4,0x647489);
      f.arc(256+s*153,y,35,-2,1.15,3.5,amber);
      f.text('R',256+s*153,y-9,19,white,.12);
    }
  }
  f.rect(39,483,434,1,0x495966);
  f.text('DAMPING',109,512,14,dim,.131,1.12);
  f.text('RACE',404,512,14,amber,.131,1.12);
  for(let i=0;i<13;i++) f.rect(53+i*32,548,24,5,i<11?amber:0x536274);
  f.text('21.5°',100,604,24,white,.11); f.text('AUTO',256,607,16,dim);
  f.text('21.5°',412,604,24,white,.11);
}
