// Recreate the two original CAD masters with Sculta-Pipe. Run
// node qa/yacht-cad.mjs | node <sculta-cli> eval --strict --scene
// Runtime uses matching indexed lathes and ruled sweeps for batched rendering.
import {capstanProfiles, chock,chockSections} from '../src/marineGear.mjs';
const source=['units("m")'];
for(const [name,profile] of Object.entries(capstanProfiles)){
  const points=[[0,profile[0][1]],...profile,[0,profile.at(-1)[1]]];
  source.push('ev_'+name+' = revolve(['+points.map(([x,z])=>'('+x+','+z+')').join(',')+'],segs=64) | smooth(angle=40) | mat("inox",color=(0.74,0.8,0.86),metallic=0.86,roughness=0.21)');
}
for(const inner of [false,true]){
  const sections=chockSections(inner);
  if(inner)sections.unshift({...sections[0],z:-.16}),sections.push({...sections.at(-1),z:.16});
  const rings=sections.map(({z,w,h,r,y})=>'('+z+',rect2d('+w+','+h+',at=(0,'+y+'),r='+r+',segs=12))');
  source.push('_ev_'+(inner?'inner':'outer')+' = loft(['+rings.join(',')+'])');
}
source.push('ev_chock = _ev_outer | cut(_ev_inner) | rot(90,0,0) | move(1.7,0,'+(chock.mount+chock.outer[1]/2)+') | smooth(angle=40) | mat("duplex",color=(0.75,0.81,0.86),metallic=0.87,roughness=0.22)');
source.push('assert clearance(ev_pedestal,ev_chock) > 0.38');
source.push('assert size_x(ev_pedestal) > 1.22');
source.push('assert size_z(ev_chock) > 0.592');
console.log(source.join('\n'));
