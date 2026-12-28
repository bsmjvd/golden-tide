import {makeWheels} from '../src/wheels.mjs';
const cars=[makeWheels(root,0),makeWheels(root,1)];
update=(s,opt)=>{for(let i=0;i<2;i++){cars[i].assembly.visible=i===(opt.index||0);cars[i].update(s,true)}}