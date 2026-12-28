import {buildWorld} from '../src/world.mjs';
import {cameras} from '../src/camera.mjs';
let c=document.querySelector('canvas');
buildWorld(c,async(n,t)=>console.log(n,t)).then(w=>{window.studio=w;window.cameras=cameras;window.ready=true}).catch(e=>{window.fail=e.message;console.error(e.stack)})