// Eclipse V. All geometry is generated in the same right-handed, metre-scale
// deck frame as the simulation, including the fairing at the scupper.
import {finishes,ease} from './marineMesh.mjs';
import {courseFittings,addCourse,windbreak} from './marineGear.mjs';
import {buildHull} from './marineHull.mjs';
import {buildHouse,buildMast} from './marineHouse.mjs';
import {buildBeach} from './marineBeach.mjs';

export {courseFittings} from './marineGear.mjs';

export function makeYacht(root,{edge,edgeHeight,routeFittings=courseFittings}){
  const mats=finishes(),obstacles=[];
  // Only sample the outermost shoulder. The main deck, including its rolled
  // edge profile, optical pane and tender hatch, is drawn by the stage.
  const outerY=edgeHeight??((x,z)=>-.22*ease(247,258,z)*ease(310,291,z));
  buildHull(root,mats,edge,outerY);
  buildHouse(root,mats,edge);
  const radar=buildMast(root,mats);
  const pool=buildBeach(root,mats,edge);
  addCourse(root,mats,routeFittings,obstacles);
  windbreak(root,mats,obstacles);
  function update({t=0,light=1,night=1-light}={}){
    radar(t);pool(t,night);
    mats.lamp.color.setScalar(1.92+2.64*night);
  }
  update();
  return {update,obstacles};
}
