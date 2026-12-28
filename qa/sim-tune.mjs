import {DRIVERS,simulate,edge,HATCH} from '../src/sim.mjs'
import {times} from '../src/clock.mjs'
import {SCUPPER} from '../src/sim.mjs'
const dr=structuredClone(DRIVERS)
const args=process.argv.slice(2),flags={}
for(const entry of args){
  if(entry.includes('=')){
    const [key,raw]=entry.split('=')
    if(/^[gp][hsvfr]$/.test(key))dr[key[0]==='p'?1:0][({h:'course',s:'pace',f:'flick',r:'rearBrake'})[key[1]]]=JSON.parse(raw)
    else flags[key]=raw
    continue
  }
  const [car,kind,...idx]=entry.split('')
  const [i,v]=idx.join('').split(':')
  const data=dr[car==='g'?0:1][kind==='h'?'course':'pace']
  if(v.startsWith('+')) data[+i][1]+=+v
  else if(v.startsWith('t')) data[+i][0]=+v.slice(1)
  else data[+i][1]=+v
}
const to=+(flags.to||1499),from=+(flags.from||0)
if(flags.reach)SCUPPER.reach=+flags.reach
if(flags.depth)SCUPPER.depth=+flags.depth
if(flags.cut)SCUPPER.z=+flags.cut
const pretty=(v,n=3)=>JSON.stringify(v,(k,x)=>typeof x==='number'?+x.toFixed(n):x)
if(flags.show)console.log(JSON.stringify(dr,null,0))
let result
for(let i=0;i<+(flags.repeat||1);i++){
 const t=performance.now()
 result=simulate(times.slice(0,to+1),{drivers:dr,rate:+flags.rate||480})
 if(flags.repeat)console.log('solve ms',Math.round(performance.now()-t))
}
const {frames,events,audit:a}=result
console.log('events',pretty(events,2),'hits',a.impacts.length,'gap',a.minimumGap.toFixed(5),'glass',pretty(a.minimumGlass),'outside',a.maxOutside.toFixed(3),'hatch margin',pretty(a.hatchMargin))
if(flags.impact||a.impacts.length)console.log('impact',pretty(a.impacts.filter((v,i)=>i<1||v.jn>50).slice(0,8).map(({before,after,...v})=>v)))
if(flags.metrics)console.log('metrics',pretty(a.metrics))
if(flags.summary)console.log('edge',pretty(a.edge.slice(0,10)),'release',pretty(a.release),'land',pretty(a.land))
let ids=flags.ids?flags.ids.split(',').map(Number):[0,30,60,90,120,142,180,225,255,288,310,324,338,351,370,385,422,470,511,550,597,622,645,674,729,762,792,821,850,869,879,900,925,977,984,1013,1056,1140,1200,1270,1350,1499]
if(flags.every)ids=Array.from({length:Math.floor((to-from)/flags.every)+1},(_,k)=>k*flags.every+from)
const f=(x,n=2)=>x.toFixed(n)
if(!flags.detail)console.log('   f      t  |    X      Z    m/s   yaw   track  β°    δ°   |     X      Z    m/s   yaw   track  β°    δ°   | rel(X,Z)')
for(const i of ids){
  if(i<from||i>to)continue
  const {t,cars}=frames[i], [g,p]=cars
  const yaw=(g.yaw+p.yaw)*.5, c=Math.cos(yaw), s=Math.sin(yaw)
  const dx=p.x-g.x,dz=p.z-g.z
  const row=[String(i).padStart(4),f(t,3).padStart(6)]
  if(!flags.detail){
    for(const car of cars){
      const h=Math.atan2(car.vx,car.vz)
      row.push([car.x,car.z,car.speed,car.yaw,h,(h-car.yaw)*57.2958,car.steer*57.2958].map((x,k)=>f(x,k===3||k===4?3:2).padStart(k===1?6:5)).join(' '))
    }
    row.push([dx*c-dz*s,dz*c+dx*s].map(x=>f(x)).join(','))
  }else for(const car of cars){
    const id=car===p?1:0
    if(flags.which&&+flags.which!==id)continue
    const w=car.wheels,h=Math.atan2(car.vx,car.vz)
    if(flags.detail==='edge'){
      row.push('X/Z '+f(car.x)+'/'+f(car.z)+' V '+f(car.speed)+' ψ,h,β,r '+[car.yaw,h,h-car.yaw,car.ayaw].map(v=>f(v,3)).join('/')+' δ° '+f(car.steer*57.3)+' pitch,roll,Y '+[car.pitch,car.roll,car.y].map(v=>f(v,3)).join('/')+' edge F,R '+[1,3].map(k=>f(w[k].x-edge(w[k].z),3)).join('/')+' YR '+f(w[3].y,3)+' comp '+f(w[3].compression,3)+' loads '+w.map(v=>Math.round(v.load)).join('/'))
    }else if(flags.detail==='jump'){
      row.push('X/Z '+f(car.x)+'/'+f(car.z)+' v '+f(car.speed)+' Y '+f(car.y,3)+' vy '+f(car.vy,3)+' α,β,ψ '+[car.pitch,car.roll,car.yaw].map(v=>f(v,3)).join('/')+' loads '+w.map(v=>Math.round(v.load)).join('/')+' comp '+w.map(v=>f(v.compression,3)).join('/')+' defl '+w.map(v=>f(v.deflection,3)).join('/'))
    }else{
      row.push('X/Z '+f(car.x)+'/'+f(car.z)+' v '+f(car.speed)+' δ° '+f(car.steer*57.3)+' β° '+f((h-car.yaw)*57.3)+' gear,T,B '+[car.gear,f(car.throttle),f(car.brake)].join('/')+' loads '+w.map(v=>Math.round(v.load)).join('/')+' slip '+w.map(v=>f(v.slip,3)).join('/')+' angles '+w.map(v=>f(v.angle*57.3,1)).join('/')+' water '+w.map(v=>f(v.water*1e3,1)).join('/')+' hydro '+w.map(v=>f(v.hydro,2)).join('/'))
    }
  }
  console.log(row.join(' | '))
}
