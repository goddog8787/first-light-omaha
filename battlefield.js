import {stand,travel} from './footpaths.js';
import {quayGuard} from './convoy.js';
// Fictional cast positions in the playable set. Heights are sampled at runtime.
export const posts=[
  [-15,15],[-11,21.25],[.75,17.3],[7.2,21.3],[14,19.5],[-19,23],
  [-15,29],[-7,27],[.1,28.6],[8.8,31.3],[14.7,31],[20.4,34],
  [-10.2,40],[-3.2,39],[4.3,39.5],[12.4,41.2],[17.3,44],[21.4,46.2],
  [11,6],[30,3],[13.4,11],[10.8,3],[28.5,6],[13,14]
];
export function soldier(s,i,height){
  const [px,pz]=posts[i],down=s.defeated[i];
  const reinforcement=i>=18;
  const present=!reinforcement||quayGuard(s,i);
  const end=!reinforcement&&Number.isFinite(s.retreatAt)?s.retreatAt:Infinity;
  const age=Math.max(0,s.time-end-i*.045),route=Number.isFinite(down)?0:Math.min(1,age/3.6);
  const shift=Math.sin(Math.min(s.time,down,end+i*.045)*.78+i*2)*.82;
  const origin={x:px+shift,z:pz};
  const pos=route?travel(s,400+i,origin,{x:origin.x+(i%2?4:-3),z:pz+9},route):stand(origin.x,origin.z);
  const {x,z}=pos;
  const y=height(x,z),firing=Math.max(0,1-(s.time-s.firedAt[i])/.42);
  const hiding=s.quietUntil[i]>s.time;
  const progress=Number.isFinite(down)?Math.min(1,Math.max(0,(s.time-down)/(.53+.056*(i%4)))):0;
  const fall=progress*progress*(3-2*progress);
  const recoil=Math.sin(progress*Math.PI);
  return {x,y,z,yaw:Number.isFinite(down)?(s.restYaw?.[i]??i*2.4):age>0?(pos.yaw??0):Math.atan2(s.x-x,s.z-z),
    pace:route>0?.93:hiding||fall?0:Math.abs(Math.cos(s.time*.78+i*2))*.36,
    firing,brace:hiding?.85:.22,fall,recoil,visible:(present||s.time-down<2.1)&&route<1,active:present&&!Number.isFinite(down)&&!hiding&&age===0};
}
// Slab intersection of a finite segment and an axis-aligned piece of scenery.
export function intersectsBox(a,b,box){
  let near=0,far=1;
  for(const [axis,width] of [['x','w'],['y','h'],['z','d']]){
    const d=b[axis]-a[axis],half=box[width]/2,low=box[axis]-half-a[axis],high=low+2*half;
    if(Math.abs(d)<1e-7){if(low>0||high<0)return false;continue;}
    const u=low/d,v=high/d;
    near=Math.max(near,Math.min(u,v));far=Math.min(far,Math.max(u,v));
    if(far<near)return false;
  }
  return far>.002&&near<.998;
}
export const mixPoint=(a,b,u)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u});
