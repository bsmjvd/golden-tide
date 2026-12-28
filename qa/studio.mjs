import * as T from 'three';
import {times} from '../src/clock.mjs';
import {vessel} from '../src/sim.mjs';
import {makeSky,sunState} from '../src/sky.mjs';
import {createRenderer,makeFilm} from '../src/film.mjs';
import {V,mesh} from '../src/geo.mjs';
const canvas=document.querySelector('canvas'), r=createRenderer(canvas);
const film=makeFilm(r);
const scene=new T.Scene(), cam=new T.PerspectiveCamera(34,16/9,.04,19500);
const sky=await makeSky(scene,r);
const plane=mesh(scene,new T.PlaneGeometry(300,300).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x7c6251,metalness:.4,roughness:.4}));
const root=new T.Group();scene.add(root);
let update=()=>{};
/*BUILD*/
window.frame=async function(opt={}){
 const {eye=[0,.27,7.5],to=[0,.73,0],vfov=32,f=0,hideFloor=false,w=1440,h=810,exposure=1,aperture=.55,roll=0}=opt;
 film.size(w,h);r.info.reset();
 cam.fov=vfov;cam.position.set(...eye);cam.up.set(0,1,0);cam.lookAt(V(...to));cam.rotateZ(roll);
 cam.updateProjectionMatrix();cam.updateMatrixWorld();cam.userData.focus=cam.position.distanceTo(V(...to)); cam.userData.aperture=aperture;
 const state={...sunState(f,times[f],vessel(times[f])),exposure};
 plane.visible=!hideFloor;
 sky.update(state);await update(state,opt);
 r.setRenderTarget(film.base);r.render(scene,cam);film.draw(cam,state);
 console.log('frame',f,r.info.render.triangles,r.info.render.calls,r.info.memory.geometries);
 return canvas.toDataURL('image/png').split(',')[1];
}
window.ready=true;