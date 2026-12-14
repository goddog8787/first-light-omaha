import {sceneBeats} from './strand-beats.js';
import {crossingSeconds,ease} from './crossing.js';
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
  // Make a fresh decision only at the home mark. The feet still finish
  // every step, even when the next outing includes a longer watch.
  const outing=Math.floor((t*rate+i*.6180339)*2);
  const pause=.115*(1+Math.sin(outing*3.71+i*8.13));
  const edge=ends[side],r=Math.max(0,Math.min(1,Math.min(v-pause,1-v)*2.9));
  // Pick a shorter reach per complete outing. Changing reach mid-step
  // would drag the planted foot as the boat approaches the beach.
  const reach=t+(1-v)/(2*rate)<crossingSeconds?.72:1;
  const k=smooth(r),dx=(edge.x-home.x)*reach,dz=(edge.z-home.z)*reach;
  return {x:home.x+k*dx,z:home.z+k*dz,strip:{dx,dz,k,home},
    gait:4*r*(1-r)*Math.min(.82,Math.hypot(dx,dz)*.54),lean:Math.sign(dx)*Math.sin(v*6.283)*.16};
}
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const cap=(v,m)=>Math.min(m,Math.max(-m,v));
const sector=i=>Math.atan2(-lanes[i].home.x,-14-lanes[i].home.z);

// Update attention only in the simulation. HUD, collision and both renderers
// can read a pose repeatedly without advancing the character's reaction.
export function updateLookouts(s,dt,height,canSee,target){
  const beats=sceneBeats(s).live;
  for(let i=0;i<bunkerStart;i++){
    if(Number.isFinite(s.defeated[i])||(i>=18?!quayGuard(s,i):Number.isFinite(s.retreatAt)))continue;
    const m=s.lookouts[i]??={yaw:sector(i),head:.19*Math.sin(s.time*1.23+i),seen:-Infinity,next:0,visible:false,
      clock:s.time-dt,shock:0,hiding:false,duck:0};
    const hiding=s.quietUntil[i]>s.time;
    const focused=s.windup?.id===i||s.time-s.firedAt[i]<.52;
    const p=patrol(s,i,m.clock);
    // Pause at the end of a step, never with a foot suspended mid-stride.
    if(!(p.gait===0&&(hiding||focused||m.shock>.22)))m.clock+=dt;
    if(s.time>=m.next||(m.hiding&&!hiding)){
      m.next=s.time+.19+.13*(.5+.5*Math.sin(i*31.65));
      m.visible=!hiding&&canSee(s,{x:p.x,y:height(p.x,p.z)+1.48,z:p.z},target);
      if(m.visible){m.x=target.x;m.z=target.z;m.seen=s.time;}
    }
    let shock=0;
    for(const b of beats){
      if(b.age>2.2)continue;
      const d=Math.hypot(b.x-p.x,b.z-p.z);
      if(d>13)continue;
      const age=b.age-.09-.018*d-.085*(1+Math.sin(8*i));
      shock=Math.max(shock,(1-ease((d-2)/11))*ease(age/.16)*(1-ease((age-.45)/1.1)));
    }
    m.shock=shock;
    // Remember the raised pose when a scene cue is interrupted.
    const ready=s.windup?.id===i&&!hiding?ease((s.time-s.windup.start)/.22):0;
    const follow=hiding?0:1-ease((s.time-s.firedAt[i]-.36)/.34);
    m.poseAt=s.time;
    m.raised=Math.max(ready,follow,(m.raised??0)-dt*4.2);
    m.duck=Math.min(1,Math.max(0,m.duck+dt*(hiding?6:-3.6)));
    m.hiding=hiding;
    const age=s.time-m.seen;
    const idle=sector(i)+.42*Math.sin(s.time*.57+i*2.47);
    const memory=1-ease((age-.64)/1.55);
    const look=memory?Math.atan2(m.x-p.x,m.z-p.z):idle;
    const searching=(!m.visible&&memory>0)?.39*Math.sin(age*4.1+i)*ease(age/.63):0;
    const wanted=idle+memory*(delta(idle,look)+searching);
    const error=delta(m.yaw,wanted);
    const rate=focused?8.6:m.visible?4.25:1.84;
    m.yaw+=cap(error*(1-Math.exp(-dt*(focused?21:6))),dt*rate);
    const glance=cap(.78*error+.14*Math.sin(i*1.44+s.time*1.34),.76);
    m.head+=(glance-m.head)*(1-Math.exp(-dt*13));
  }
}
export function soldier(s,i,height){
  const [,pz]=posts[i],down=s.defeated[i];
  const bunker=bunkers[i-bunkerStart];
  const reinforcement=i>=18&&!bunker;
  const present=bunker?!Number.isFinite(s.retreatAt)&&!Number.isFinite(down):!reinforcement||quayGuard(s,i);
  const end=!reinforcement&&Number.isFinite(s.retreatAt)?s.retreatAt:Infinity;
  const depart=end+i*.032+.24*(1+Math.sin(i*8.47));
  const age=Math.max(0,s.time-depart),stride=ease(age/.46);
  const route=Number.isFinite(down)?0:Math.min(1,age*stride/(3.5+.24*Math.sin(i*1.73)));
  const mind=s.lookouts?.[i];
  const origin=bunker?{x:bunker.x,z:pz,gait:0,lean:0}:patrol(s,i,Math.min(mind?.clock??s.time,down,depart));
  const pos=route&&!bunker?travel(s,400+i,origin,{x:origin.x+(i%2?4:-3),z:pz+9},route):origin;
  const {x,z}=pos;
  const y=bunker?height(bunker.x,bunker.z)+bunker.h*.745-1.17:height(x,z);
  const firing=Math.max(0,1-(s.time-s.firedAt[i])/.42);
  const hiding=s.quietUntil[i]>s.time;
  const ready=s.windup?.id===i&&!hiding&&!Number.isFinite(down)?smooth(Math.min(1,(s.time-s.windup.start)/.22)):0;
  // The windup is cleared in the same tick as the event. Hold the raised
  // pose across that transition, then ease back into the carrying pose.
  const elapsed=s.time-s.firedAt[i];
  const raised=Number.isFinite(down)?0:(1-stride)*Math.max(mind?mind.raised-4.2*(s.time-mind.poseAt):0,ready,
    hiding?0:1-ease((elapsed-.36)/.34));
  const hide=mind?ease(mind.duck):Number(hiding);
  const shock=mind?.shock??0;
  const rest=(.10+.11*(1+Math.cos(s.time*1.7+i*2.3)))*(1-origin.gait);
  const crouch=Math.max(hide*.79,shock*.88,rest)*(1-raised);
  const progress=Number.isFinite(down)?Math.min(1,Math.max(0,(s.time-down)/(.53+.056*(i%4)))):0;
  const fall=progress*progress*(3-2*progress);
  const recoil=Math.sin(progress*Math.PI);
  const strip=!bunker&&!Number.isFinite(down)&&age===0?origin.strip:null;
  let facing=mind?.yaw??(bunker?Math.PI:sector(i));

  if(route>0)facing+=delta(facing,pos.yaw??0)*stride;
  return {x,y,z,strip,yaw:Number.isFinite(down)?(s.restYaw?.[i]??i*2.4):facing,
    bunker:!!bunker,pace:route>0?.93*stride:fall?0:origin.gait,ready,crouch,lean:origin.lean,
    head:(mind?.head??.19*Math.sin(s.time*1.23+i))*(1-raised),
    firing,raised,brace:.24+.34*raised+Math.max(.61*hide,.49*shock)*(1-raised),fall,recoil,visible:(present||s.time-down<2.1)&&route<1,active:present&&!Number.isFinite(down)&&!hiding&&age===0};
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
