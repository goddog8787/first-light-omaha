import {crossingSeconds} from './crossing.js';
import {stand,travel,clear,free} from './footpaths.js';
import {quayGuard} from './convoy.js';
import {structures} from './harbor-layout.js';
export const bunkers=structures.filter(a=>a.kind==='casemate');
export const bunkerStart=24;
// Fictional cast positions in the playable set. Heights are sampled at runtime.
export const posts=[
  [-15,15],[-11,21.25],[.75,17.3],[7.2,21.3],[14,19.5],[-19,23],
  [-15,29],[-7,27],[.1,28.6],[8.8,31.3],[14.7,31],[20.4,34],
  [-10.2,40],[-3.2,39],[4.3,39.5],[12.4,41.2],[17.3,44],[21.4,46.2],
  [11,6],[30,3],[13.4,11],[10.8,3],[28.5,6],[13,14],
  ...bunkers.map(a=>[a.x,a.z-a.d/2-.45])
];
// Each actor has a short, obstacle-checked strip. Restrict the whole strip,
// not just the end poses, to keep the silhouettes out of the scenery.
const lanes=posts.map(([x,z],i)=>{
  const home=stand(x,z);
  const ends=[-1,1].map(side=>{
    for(const d of [1.42,1.04,.71,.4])for(const dz of [.33,-.26,0]){
      const p={x:home.x+side*d,z:home.z+dz*d};
      if(free(p.x,p.z)&&clear(home,p))return p;
    }
    return home;
  });
  return {home,ends,period:3.75+1.85*(.5+.5*Math.sin(i*13.7))};
});
const smooth=t=>t*t*(3-2*t);
function patrol(s,i,t){
  const {home,ends,period}=lanes[i];
  // Ease into normal patrol speed over the final four seconds afloat.
  // The original clock, positions and difficulty resume exactly at landing.
  const remaining=Math.max(0,crossingSeconds-t);
  t+=.58*(remaining<4?remaining*remaining/8:remaining-2);
  const rate=(s.veteran?1.21:1)/period;
  const u=(t*rate+i*.6180339)%1;
  const side=u<.5?0:1,v=(u*2)%1;
  const edge=ends[side],r=Math.min(1,Math.min(v,1-v)*2.9);
  // Pick a shorter reach per complete outing. Changing reach mid-step
  // would drag the planted foot as the boat approaches the beach.
  const reach=t+(1-v)/(2*rate)<crossingSeconds?.72:1;
  const k=smooth(r),dx=(edge.x-home.x)*reach,dz=(edge.z-home.z)*reach;
  return {x:home.x+k*dx,z:home.z+k*dz,strip:{dx,dz,k,home},
    gait:4*r*(1-r)*Math.min(.82,Math.hypot(dx,dz)*.54),lean:Math.sign(dx)*Math.sin(v*6.283)*.16};
}
export function soldier(s,i,height){
  const [,pz]=posts[i],down=s.defeated[i];
  const bunker=bunkers[i-bunkerStart];
  const reinforcement=i>=18&&!bunker;
  const present=bunker?!Number.isFinite(s.retreatAt)&&!Number.isFinite(down):!reinforcement||quayGuard(s,i);
  const end=!reinforcement&&Number.isFinite(s.retreatAt)?s.retreatAt:Infinity;
  const age=Math.max(0,s.time-end-i*.045),route=Number.isFinite(down)?0:Math.min(1,age/3.6);
  const origin=bunker?{x:bunker.x,z:pz,gait:0,lean:0}:patrol(s,i,Math.min(s.time,down,end+i*.045));
  const pos=route&&!bunker?travel(s,400+i,origin,{x:origin.x+(i%2?4:-3),z:pz+9},route):origin;
  const {x,z}=pos;
  const y=bunker?height(bunker.x,bunker.z)+bunker.h*.745-1.17:height(x,z);
  const firing=Math.max(0,1-(s.time-s.firedAt[i])/.42);
  const hiding=s.quietUntil[i]>s.time;
  const ready=s.windup?.id===i&&!hiding&&!Number.isFinite(down)?smooth(Math.min(1,(s.time-s.windup.start)/.22)):0;
  // The windup is cleared in the same tick as the event. Hold the raised
  // pose across that transition, then ease back into the carrying pose.
  const elapsed=s.time-s.firedAt[i];
  const raised=hiding||Number.isFinite(down)||age>0?0:Math.max(ready,
    1-smooth(Math.max(0,Math.min(1,(elapsed-.36)/.34))));
  const left=s.quietUntil[i]-s.time;
  const hide=hiding?smooth(Math.min(1,left*4,Math.max(0,((s.veteran?1.23:1.9)-left)*7))):0;
  const crouch=hide*.69+(.10+.11*(1+Math.cos(s.time*1.7+i*2.3)))*(1-raised)*(1-hide)*(1-origin.gait);
  const progress=Number.isFinite(down)?Math.min(1,Math.max(0,(s.time-down)/(.53+.056*(i%4)))):0;
  const fall=progress*progress*(3-2*progress);
  const recoil=Math.sin(progress*Math.PI);
  const strip=!bunker&&!Number.isFinite(down)&&age===0?origin.strip:null;
  let facing=Math.atan2(s.x-x,s.z-z);
  if(strip&&s.time<crossingSeconds){
    const angle=Math.atan2(-strip.home.x,-14-strip.home.z)-facing;
    facing+=Math.atan2(Math.sin(angle),Math.cos(angle))*smooth(Math.min(1,(crossingSeconds-s.time)/3));
  }
  return {x,y,z,strip,yaw:Number.isFinite(down)?(s.restYaw?.[i]??i*2.4):age>0?(pos.yaw??0):facing,
    bunker:!!bunker,pace:route>0?.93:fall?0:origin.gait,ready,crouch,lean:origin.lean,
    firing,raised,brace:hiding?.85:.24+.34*raised,fall,recoil,visible:(present||s.time-down<2.1)&&route<1,active:present&&!Number.isFinite(down)&&!hiding&&age===0};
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
