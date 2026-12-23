import {sceneBeats} from './strand-beats.js';
import {crossingSeconds,ease} from './crossing.js';
import {stand,travel,clear,free} from './footpaths.js';
import {quayGuard,assaultEntry} from './convoy.js';
import {structures} from './harbor-layout.js';
export const bunkers=structures.filter(a=>a.kind==='casemate');
export const bunkerStart=24;
// Fictional cast positions in the playable set. Heights are sampled at runtime.
export const posts=[
  [-15,15],[-11,21.25],[.75,17.3],[7.2,21.3],[14,19.5],[-19,23],
  [-15,29],[-7,27],[.1,28.6],[8.8,31.3],[14.7,31],[20.4,34],
  [-10.2,40],[-3.2,39],[4.3,39.5],[12.4,41.2],[17.3,44],[19,40],
  [11,6],[30,3],[13.4,11],[10.8,3],[28.5,6],[13,14],
  ...bunkers.map(a=>[a.x,a.z-a.d/2-.45])
];
// Each actor has a short, obstacle-checked strip. Restrict the whole strip,
// not just the end poses, to keep the silhouettes out of the scenery.
const variation=n=>.5+.5*Math.sin(n*13.717+Math.sin(n*2.41)*3.19);
// Keep the wave roster and the objective indices stable. Six beach slots
// become fixed ridge weapons in the story, with no additional actor budget.
const positions=[[-15,27],[-11,23],[.75,28],[7.2,21.3],[14,27],[-19,25],
  [-17,44],[-8,44],[1,45],[10,38],[14,45],[22,41]];
export const fieldGun=(s,i)=>!s.skirmish&&i>=6&&i<12;
function makeLane([x,z],i){
  const home=stand(x,z);
  const ends=[-1,1].map(side=>{
    for(const d of [1.42,1.04,.71,.4])for(const dz of [.33,-.26,0]){
      const p={x:home.x+side*d,z:home.z+dz*d};
      if(free(p.x,p.z)&&clear(home,p))return p;
    }
    return home;
  });
  return {home,ends,period:6.35+2.25*variation(i),lag:.10+.20*variation(i+21),
    breath:1.57+.65*variation(i+37),watch:1.04+1.23*variation(i+53),stance:.10+.21*variation(i+17)};
}
const lanes=posts.map(makeLane),story=positions.map(makeLane);
// West sand, east strand, seawall cut and the gap beside the hut.
// The paths are disjoint even in the six-man final assault.
const approaches=[
  [1,5,13.7,4.2],[37,3,26.4,3.4],[5,9,14.7,9.2],
  [25,18.6,24.8,10.6],[37,7,25.4,7.1],[5,15,14.2,15.2]
].map(([x,z,u,v],i)=>({start:{x,z},...makeLane([u,v],18+i)}));
const lane=(s,i)=>s.convoy?.defense&&i>=18&&i<24?approaches[i-18]:!s.skirmish&&story[i]||lanes[i];
const smooth=t=>t*t*(3-2*t);
function patrol(s,i,t){
  const {home,ends,period}=lane(s,i);
  const entry=assaultEntry(s,i);
  let patrolWeight=1;
  if(entry!=null){
    const start=approaches[i-18].start;
    const duration=Math.hypot(home.x-start.x,home.z-start.z)/(2.25+.42*variation(i+s.convoy.index));
    const u=Math.max(0,(t-entry)/duration);
    if(u<1){
      const p=travel(s,1600+i,start,home,u);
      return {...p,gait:Math.min(.92,(1-u)*7),lean:0};
    }
    patrolWeight=ease((u-1)*duration/1.35);
  }
  if(fieldGun(s,i))return {...home,gait:0,lean:0,strip:{home,k:0,dx:0,dz:0}};
  // Pick the length and pauses once per outing. Both feet come home
  // before changing direction, including at the landing transition.
  const remaining=Math.max(0,crossingSeconds-t);
  t+=.36*(remaining<4?remaining*remaining/8:remaining-2);
  const clock=t*(s.veteran?2.12:2)/period+variation(i+71);
  const n=Math.floor(clock),v=clock-n,seed=n*37+i*7;
  const pause=.05+.165*variation(seed+1);
  const duration=.345+.037*variation(seed+2);
  const edge=ends[(n+Number(variation(seed+4)<.22))%2];
  const reach=(.60+.40*variation(seed+3))*patrolWeight;
  const r=Math.max(0,Math.min(1,Math.min(v-pause,1-v)/duration));
  const k=smooth(r),dx=(edge.x-home.x)*reach,dz=(edge.z-home.z)*reach;
  return {x:home.x+k*dx,z:home.z+k*dz,strip:{dx,dz,k,home},
    gait:4*r*(1-r)*Math.min(.82,Math.hypot(dx,dz)*.54),lean:0};
}
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const cap=(v,m)=>Math.min(m,Math.max(-m,v));
const sector=(s,i)=>{
  if(s.convoy?.defense&&i>=18&&i<24){
    // Face the point being assaulted, without knowing where the player went.
    const p=approaches[i-18].start;
    return Math.atan2(20-p.x,6-p.z);
  }
  return Math.atan2(-lane(s,i).home.x,-14-lane(s,i).home.z);
};

// Shot changes are simulated once, never on a HUD or renderer read.
function watch(i,t){
  const u=t/lanes[i].watch+i*.618,n=Math.floor(u);
  const a=variation(n+31*i),b=variation(n+1+31*i);
  return (a+(b-a)*ease((u-n)/.31)-.5)*1.08;
}
// Notify only the nearby, present cast. The reaction remembers the event
// location, never a hidden player's position.
export function noticeLoss(s,id,p){
  for(let i=0;i<bunkerStart;i++){
    const m=s.lookouts[i];
    if(!m||id===i||Number.isFinite(s.defeated[i])||(i<18?Number.isFinite(s.retreatAt):!quayGuard(s,i)))continue;
    const here=patrol(s,i,m.clock);
    const dx=p.x-here.x,dz=p.z-here.z,d=Math.hypot(dx,dz);
    if(d>10.5)continue;
    m.notice={at:s.time+lanes[i].lag+.019*d,yaw:Math.atan2(dx,dz),amount:.32+.48*(1-d/10.5)};
  }
}

export function updateLookouts(s,dt,height,canSee,target){
  const beats=sceneBeats(s).live;
  for(let i=0;i<bunkerStart;i++){
    if(Number.isFinite(s.defeated[i])||(i>=18?!quayGuard(s,i):Number.isFinite(s.retreatAt)))continue;
    const style=lanes[i],entering=!s.lookouts[i];
    const m=s.lookouts[i]??={yaw:sector(s,i),head:0,seen:-Infinity,next:0,visible:false,
      clock:s.time-dt,shock:0,hiding:false,duck:0,alertAt:-Infinity,attention:0,raised:0};
    const hiding=s.quietUntil[i]>s.time;
    const aim=s.burst?.id===i?s.burst:s.guardAim?.id===i?s.guardAim:s.windup?.id===i?s.windup:null;
    const b=s.minds?.enemies[i];
    const local=b?.target!=null&&b.target>=0&&s.time-b.seen<.53&&
      (!m.visible||s.time-s.firedAt[i]<1.4||s.time-s.lastSupport[b.target]<1.1)?b:null;
    const squadTarget=aim?aim.end:(m.follow?.until>s.time?m.follow:local);
    const focused=!!aim||!!squadTarget||s.time-s.firedAt[i]<.52;
    const p=patrol(s,i,m.clock);
    // No awareness of the player during the crossing or regroup animation.
    if(!target||hiding){m.visible=false;m.next=0;}
    else if(s.time>=m.next){
      m.next=s.time+.145+.44*style.lag;
      m.visible=canSee(s,{x:p.x,y:height(p.x,p.z)+1.48,z:p.z},target);
      if(m.visible){
        if(s.time-m.seen>1.25)m.alertAt=s.time+(entering?0:style.lag);
        m.x=target.x;m.z=target.z;m.seen=s.time;
      }
    }
    let shock=0,glance=0;
    for(const b of beats){
      if(b.age>2.5)continue;
      const d=Math.hypot(b.x-p.x,b.z-p.z);
      if(d>13)continue;
      const age=b.age-.018*d-style.lag;
      const amount=(1-ease((d-2)/11))*ease(age/.19)*(1-ease((age-.46)/1.19));
      if(amount>shock){
        shock=amount;
        glance=cap(delta(m.yaw,Math.atan2(b.x-p.x,b.z-p.z)),.74)*ease((age-.08)/.35);
      }
    }
    if(m.notice){
      const u=s.time-m.notice.at;
      const amount=m.notice.amount*ease(u/.21)*(1-ease((u-.55)/.85));
      if(amount>shock){shock=amount;glance=cap(delta(m.yaw,m.notice.yaw),.95);}
      if(u>1.4)m.notice=null;
    }
    m.shock=shock;
    // Slow through the current stride. Hold only on a double support pose.
    const pause=hiding||focused||shock>.23;
    // Stop on the current foot before scanning, recover the stride after a burst.
    if(!pause||p.gait>0)m.clock+=dt*(pause?.73:1);
    const ready=aim&&!hiding?ease((s.time-aim.start)/.22):0;
    const follow=hiding?0:1-ease((s.time-s.firedAt[i]-.36)/.34);
    m.poseAt=s.time;
    m.raised=Math.max(ready,follow,m.raised-dt*4.2);
    m.duck=Math.min(1,Math.max(0,m.duck+dt*(hiding?4.65:-2.35)));
    m.hiding=hiding;
    const age=s.time-m.seen;
    const scan=watch(i,s.time),idle=sector(s,i)+.54*scan;
    const memory=1-ease((age-.58)/1.68);
    const look=squadTarget?Math.atan2(squadTarget.x-p.x,squadTarget.z-p.z):memory?Math.atan2(m.x-p.x,m.z-p.z):idle;
    const searching=(!squadTarget&&!m.visible&&memory>0)?.39*Math.sin(age*4.1+i)*ease(age/.63):0;
    // Eyes and neck lead the shoulders. Keep the previous direction for a
    // moment after contact breaks, then check the nearby space in stages.
    const noticed=focused?1:memory*ease((s.time-m.alertAt+.07)/.18);
    const track=focused?1:memory*ease((s.time-m.alertAt-.055)/.32);
    m.attention+=(noticed-m.attention)*(1-Math.exp(-dt*6));
    const homeTurn=delta(m.yaw,idle),lookTurn=delta(m.yaw,look)+searching;
    const error=homeTurn+(lookTurn-homeTurn)*track;
    const rate=focused?7.2:m.visible?3.65:1.77;
    m.yaw+=cap(error*(1-Math.exp(-dt*(focused?17:5.7))),dt*rate);
    const gaze=homeTurn+noticed*(lookTurn-homeTurn);
    const seek=cap(gaze,.68)+.46*scan*(1-noticed)+.048*Math.sin(i+s.time*style.breath);
    const neck=cap(seek+(glance-seek)*Math.min(1,shock*1.48),.74);
    m.head+=cap((neck-m.head)*(1-Math.exp(-dt*11)),dt*3.8);
  }
}
export function soldier(s,i,height){
  const [,pz]=(!s.skirmish&&positions[i])||posts[i],down=s.defeated[i];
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
  const aim=s.burst?.id===i?s.burst:s.guardAim?.id===i?s.guardAim:s.windup?.id===i?s.windup:null;
  const ready=aim&&!hiding&&!Number.isFinite(down)?smooth(Math.min(1,(s.time-aim.start)/.22)):0;
  // The windup is cleared in the same tick as the event. Hold the raised
  // pose across that transition, then ease back into the carrying pose.
  const elapsed=s.time-s.firedAt[i];
  const raised=Number.isFinite(down)?0:(1-stride)*Math.max(mind?mind.raised-4.2*(s.time-mind.poseAt):0,ready,
    hiding?0:1-ease((elapsed-.36)/.34));
  const hide=mind?ease(mind.duck):Number(hiding);
  const shock=mind?.shock??0;
  const style=lanes[i],breath=Math.sin(s.time*style.breath+i*2.31);
  const attention=mind?.attention??0;
  const rest=(style.stance+.039*breath+.115*attention)*(1-.68*origin.gait);
  const crouch=Math.max(hide*.79,shock*.88,rest)*(1-raised);
  const progress=Number.isFinite(down)?Math.min(1,Math.max(0,(s.time-down)/(.53+.056*(i%4)))):0;
  const fall=progress*progress*(3-2*progress);
  const recoil=Math.sin(progress*Math.PI);
  const strip=!bunker&&!Number.isFinite(down)&&age===0?origin.strip:null;
  const settling=Number.isFinite(down)&&fall<.52?origin.strip:null;
  // The game uses a marker outside the solid facade. Draw the actor behind
  // its sill so boots and knees remain occluded from below and the sides.
  const drawZ=bunker?bunker.z-bunker.d*.5+.33:z;
  const drawY=bunker?y-.135:y;
  let facing=mind?.yaw??(bunker?Math.PI:sector(s,i));

  if(route>0)facing+=delta(facing,pos.yaw??0)*stride;
  return {id:i,x,y,z,drawY,drawZ,strip,settling,breath,yaw:Number.isFinite(down)?(s.restYaw?.[i]??i*2.4):facing,
    gun:fieldGun(s,i),bunker:!!bunker,pace:route>0?.93*stride:origin.gait*(1-ease(fall/.52)),ready,crouch,lean:origin.lean,
    head:(mind?.head??(bunker?.48*watch(i,s.time):.19*Math.sin(s.time*1.23+i)))*(1-raised),
    firing,raised,brace:.24+.34*raised+Math.max(.61*hide,.49*shock,.12*attention)*(1-raised),fall,recoil,visible:(present||(Number.isFinite(down)&&s.time-down<2.1))&&route<1,active:present&&!Number.isFinite(down)&&!hiding&&age===0};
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
