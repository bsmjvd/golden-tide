import {patch,metal,line,round,mix,ease,cylinder,PI} from './geo.mjs';
// A recessed pair of converging floor tunnels, removable keel plates and
// sacrificial runners. Everything stays above the rigid 124 mm clearance.
export function underbody(p,m,U){
 const carbon=metal(0x151b26,.33,.57,{envMapIntensity:.31});
 const runner=metal(U?0x625c4b:0x4e5662,.48,.43,{envMapIntensity:.52});
 const heat=metal(0x454449,.59,.42,{envMapIntensity:.52});
 const path=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
 const floor=(s,u,v)=>{
  const z=mix(-2.005,2.101,v),x=mix(.13,.619,u);
  const bell=Math.sin(PI*u)**1.06;
  const duct=(.026+.083*ease(-.32,-2.005,z)+.047*ease(1.16,1.96,z))*(U?.83:1);
  return [s*x,.137+duct*bell-.006*Math.cos(PI*u)+.008*Math.sin(PI*v),z]
 };
 round(p,carbon,[0,.262,0],[1.21,.071,3.963],.021,null,2);
 round(p,m.gap,[0,.156,.013],[.279,.041,4.052],.012,null,2);
 for(const [z,d] of [[1.612,.772],[.645,1.132],[-.569,1.258],[-1.614,.814]]){
  round(p,carbon,[0,.137,z],[.268,.017,d],.006,null,2);
  for(const s of [-1,1])for(const k of [-1,0,1])
   cylinder(p,heat,[s*.107,.127,z+k*(d*.5-.037)],.008,.004,'y',8)
 }
 for(const s of [-1,1]){
  patch(p,carbon,32,82,(u,v)=>floor(s,u,v));
  patch(p,m.liner,4,52,(u,v)=>{let [x,y,z]=floor(s,1,v);return [x,mix(y,.252,u),z]});
  for(let i=0;i<(U?2:3);++i){
   const rail=v=>(U?[.292,.802]:[.218,.587,.88])[i]+(.047-i*.019)*Math.sin(PI*v);
   const z0=.012+.049*i,z1=.985-.022*i;
   const edge=v=>{const k=mix(z0,z1,v),[x,y,z]=floor(s,rail(k),k);return [x,y-(y-.128)*Math.pow(Math.sin(PI*v),.42),z]};
   patch(p,carbon,3,54,(u,v)=>{const k=mix(z0,z1,v),b=floor(s,rail(k),k),a=edge(v);return [a[0]+s*.007*u,mix(a[1],b[1]+.003,u),a[2]]});
   line(p,i===0?runner:m.liner,path(45,edge),.0037,63,6)
  }
  for(const v of [.109,.312,.525,.756,.91]){
   line(p,m.gap,path(26,u=>floor(s,u,v)),.0028,34,5);
   for(const k of [.035,.961]){let [x,y,z]=floor(s,k,v);
    cylinder(p,heat,[x,y-.002,z],.008,.006,'y',8)}
  }
  // A flat carbon outrigger mates the tub to the rolled rocker.
  patch(p,carbon,18,25,(u,v)=>[s*(.594+u*.23),.142-.012*u+.011*Math.sin(u*PI),-.915+v*1.813]);
  round(p,runner,[s*.668,.139,-.016],[.028,.022,1.72],.006,null,2);
  for(const front of [-1,1]){
   const z=front*(U?1.40:1.35);
   // Inboard pivots and cooling ducts inside the wheel cutouts.
   round(p,m.black,[s*.587,.235,z],[.092,.105,.424],.031,null,2);
   for(const k of [-1,1]){
    cylinder(p,heat,[s*.636,.246,z+k*.174],.028,.035,'x',16);
    cylinder(p,m.dark,[s*.657,.246,z+k*.174],.014,.013,'x',6)
   }
  }
 }
}