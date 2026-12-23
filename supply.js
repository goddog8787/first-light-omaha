// Visual support detail. No damage slots, waypoints or collision bodies.
import {routeFor,travel,clear,free} from './footpaths.js';
import {ease} from './crossing.js';
import {sceneBeats} from './strand-beats.js';
import {beachSurface} from './terrain.js';

// Attack, hold and recover in simulation time. Take the strongest envelope
// so a second detonation cannot snap a crouching soldier upright.
export function shelter(s,x,z,radius){
  let weight=0;
  const near=b=>{
    const age=s.time-b.at;
    if(age<0||age>=1||(x-b.x)**2+(z-b.z)**2>radius*radius)return;
    weight=Math.max(weight,ease(age/.16)*ease((1-age)/.29));
  };
  s.blasts?.forEach(near);
  sceneBeats(s).live.forEach(near);
  return weight;
}

// Unarmed personnel react to a passing hostile round at the closest
// point on its actual flight. A distant shot never stops the whole team.
export function incomingFire(s,x,y,z,seed){
  const rounds=s.projectiles;
  if(!rounds?.length)return 0;
  const bias=((seed+1)*.618034)%1,range=2.6+bias*.95;
  let duck=0;
  for(const p of rounds){
    const a=p.origin,b=p.end;
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    const d2=dx*dx+dy*dy+dz*dz;
    const u=Math.min(1,Math.max(0,((x-a.x)*dx+(y-a.y)*dy+(z-a.z)*dz)/Math.max(.001,d2)));
    const age=s.time-p.at-p.duration*u-.045-bias*.09;
    if(age<0||age>.68)continue;
    const d=Math.hypot(x-a.x-u*dx,y-a.y-u*dy,z-a.z-u*dz);
    if(d>=range)continue;
    const depth=1-ease((d-.9)/(range-.9));
    duck=Math.max(duck,depth*ease(age/.14)*ease((.68-age)/.29));
  }
  return duck;
}

// Separate lanes from the second landing ramp to the eastern sea wall.
// Keep the spare cases moving seaward on the return leg.
const lanes=[
  {start:{x:6.5,z:-2.3},end:{x:4.95,z:17.55},at:32,speed:1.68},
  {start:{x:8.85,z:-2.3},end:{x:7.25,z:17.45},at:38,speed:1.79}
];
const runs=new WeakMap();
const separation=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
function detour(anchor,previous,people,player,other,dt,back){
  // Follow a moving target on the existing route. Steer around a blocked
  // shoulder instead of jumping to a free but disconnected sample.
  const start=previous&&dt<.4?previous:anchor;
  const nearby=people.filter(p=>separation(p,start)<12.25);
  if(other)nearby.push(other);
  nearby.push(player);
  function room(q){
    let gap=4;
    for(const p of nearby)gap=Math.min(gap,separation(p,q)-(p===player?.23:0));
    return gap;
  }
  const step=dt*2.65;
  const d=Math.sqrt(separation(start,anchor));
  const k=Math.min(1,step/Math.max(.00001,d));
  const target={x:start.x+(anchor.x-start.x)*k,z:start.z+(anchor.z-start.z)*k};
  if(room(target)>=1.44&&clear(start,target))return target;
  const lead={x:anchor.x,z:anchor.z+(back?-1:1)*Math.min(1.35,d+.55)};
  let best=start,score=Infinity;
  const radius=start===anchor?1.23:step;
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const q={x:start.x+radius*Math.cos(a),z:start.z+radius*Math.sin(a)};
    const gap=room(q);
    const cost=separation(q,lead)+Math.max(0,1.44-gap)*6+
      Math.max(0,1.21-gap)*45;
    if(cost>=score||!free(q.x,q.z)||!clear(start,q))continue;
    score=cost;best=q;
  }
  return best;
}
export function supplyTeam(s,people){
  if(s.time<32||s.phase==='boat'||s.skirmish){runs.delete(s);return [];}
  let team=runs.get(s);
  if(!team||s.time<team.time){
    team={time:32,actors:lanes.map(()=>({delay:0,pose:null})),visible:[]};
    runs.set(s,team);
  }
  if(team.time===s.time&&team.visible.length)return team.visible;
  const elapsed=s.time-team.time;
  team.time=s.time;team.visible.length=0;
  for(let i=0;i<lanes.length;i++){
    const {start,end,at,speed}=lanes[i];
    if(s.time<at)continue;
    const a=team.actors[i],key='supply'+i,route=routeFor(s,key,start,end);
    const duration=route.distance/speed,half=duration+1.55;
    const dt=Math.min(elapsed,s.time-at);
    const old=a.pose;
    const fire=old?incomingFire(s,old.x,old.y+1.12,old.z,old.seed):0;
    const duck=old?Math.max(shelter(s,old.x,old.z,9),fire>.04?fire:0):0;
    if(dt<.4&&old&&(duck>0||a.wait))a.delay+=dt;
    const clock=Math.max(0,s.time-at-a.delay),leg=Math.floor(clock/half);
    const age=clock-leg*half,back=leg%2===1;
    // Constant walking speed in the middle with short eased starts/stops.
    const u=Math.min(1,age/duration),r=.08;
    const progress=(u<r?.5*u*u/r:u>1-r?1-r-.5*(1-u)**2/r:u-r*.5)/(1-r);
    const anchor=travel(s,key,start,end,back?1-progress:progress);
    const q=duck>0&&old&&dt<.4?old:detour(anchor,old,people,s,team.visible[0],dt,back);
    // Stop advancing the waypoint until the courier catches up along Z.
    a.wait=(back?-1:1)*(anchor.z-q.z)>1.15;
    const turn=ease((age-duration-.18)/1.2);
    const yaw=(anchor.yaw??route.legs[back?0:route.legs.length-1].yaw)+(back?1-turn:turn)*Math.PI;
    const cover=Math.max(duck,shelter(s,q.x,q.z,9));
    const pace=Math.min(1,u/r,(1-u)/r)*.76*(1-cover);
    const phase=old&&dt<.4?old.phase+Math.sqrt(separation(q,old))*4.85:
      (leg+progress)*route.distance*4.85+i*1.8;
    a.pose={x:q.x,z:q.z,y:beachSurface(q.x,q.z),yaw,phase,pace,cover,back,
      handle:Math.sin(Math.PI*turn),seed:148+i,height:i?1.72:1.77};
    team.visible.push(a.pose);
  }
  return team.visible;
}
