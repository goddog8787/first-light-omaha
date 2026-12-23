import {structures} from './harbor-layout.js';
import {waveHeight} from './swell.js';
import {tideLine,flotsam} from './littoral.js';
import {sceneBeats} from './strand-beats.js';
import {routeFor,nextCorner,clear,free,giveRoom} from './footpaths.js';
import {ease,passengerPose,passengerFoot,fleet,boatPose,deckPoint,collapseTime,shoreBoats,squadSize,seats} from './crossing.js';
import {beachSurface} from './terrain.js';
import {posts,soldier} from './battlefield.js';

// One stable cast per run. Each group has its own landmarks, not a rectangular slot grid.
const noise=n=>{const v=Math.sin(n*41.139+1.6)*43758.5453;return v-Math.floor(v);};
const lead=[
 [[-2,9],[-12,15],[-16,8],[-1,26]],
 [[7,9],[10,16],[14,11],[8,24]],
 [[-13,6],[-16,13],[-9,16],[-20,18]],
 [[14,6],[13,16],[10,10],[11,21]],
 [[-22,8],[-25,13],[-18,16],[-26,20]],
 [[27,7],[33,15],[30,20],[38,10]],
 [[-36,10],[-31,13],[-39,17],[-34,23]]
];
const middle=[[-5,21],[-1,24],[7,25],[10,28],[-8,24],[-11,27],[3,23],[14,23]];
const upper=[[-7,31],[1,37],[10,35],[13,41],[4,42],[-5,38],[7,45],[15,37]];
const final=[[-15,33],[6,40],[20,33],[22,28],[12,44],[2,38],[17,27],[15,22]];
// Reserve a shoulder-width buffer on both sides of each boundary.
const staging=p=>(p.x>14&&p.x<34&&p.z<27)||
  (p.x> -19&&p.x< -6&&p.z>6&&p.z<21);
// Three assault craft put men ashore. Twelve seats each keeps the beach at a
// section scale so the player can read individual riflemen and their fire.
const cast=Array.from({length:squadSize},(_,k)=>{
  const id=Math.floor(k/seats),i=k%seats;
  return {k,id,i,seed:noise(k+101),tempo:.84+.32*noise(k+93),
    active:!Number.isFinite(collapseTime(id,i))};
});
const sq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const mix=(x,y,t)=>x+(y-x)*t;
const turn=(x,y,t)=>x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*t;
function allowed(x,z,stage){
  if(!free(x,z)||Math.abs(x)>43||z<4||z>46||(stage<2&&z>30.4))return false;
  if(stage===0&&Math.abs(x+6)<2.82)return false;
  if(Math.hypot(x-3.6,z-28)<2.4||Math.hypot(x-8.4,z-43.8)<2.6)return false;
  return !posts.some(([a,b])=>Math.abs(a-x)<1.93&&Math.abs(b-z)<1.23);
}
// Generate usable spots from the same objects that block movement.
// Each landing reserves the spots once per stage, outside the frame loop.
const shelters=[];
for(const b of structures){
  // Keep the short tank return clear for the player and the supply light.
  if(b.onHull)continue;
  if(!['sandbags','wall','wreck','car','hut','casemate'].includes(b.kind))continue;
  for(let x=-b.w/2+.28;x<=b.w/2-.24;x+=.54){
    shelters.push({x:b.x+x,z:b.z-b.d/2-1.99,cover:b.kind});
  }
  for(const sign of [-1,1]){
    shelters.push({x:b.x+sign*(b.w/2+1.56),z:b.z-b.d*.45,cover:b.kind});
  }
}
for(const b of flotsam){
  if(!['Block','Steel','Debris'].includes(b.kind)||Math.abs(b.x)>28)continue;
  const r=1.37+b.scale*(b.kind==='Debris'?.72:1.1);
  for(const side of [-1,0,1])shelters.push({x:b.x+side*.86*r,z:b.z-r,cover:b.kind});
}
const goals=[null,middle,upper,final];
// A section from each boat follows the player back. Keep the ramp, the
// two counterattack lanes and the original ridge garrison clear.
const reserve=[[8,18],[14,20],[22,22]];
const plans=new WeakMap();
function stops(s,stage){
  let stages=plans.get(s);
  if(!stages){stages=[];plans.set(s,stages);}
  if(stages[stage])return stages[stage];
  const used=[],out=[],available=shelters.filter(p=>allowed(p.x,p.z,stage));
  const room=(p,r)=>sq(p,s)>1.8&&!used.some(q=>sq(p,q)<r);
  for(const a of cast){
    if(!a.active||s.losses[a.k])continue;
    const section=Math.floor(a.i/3),n=a.k+stage*127;
    const returning=stage===3&&!s.classicHarbor&&section===1;
    const [x,z]=returning?reserve[a.id]:stage?goals[stage][(a.id*2+section+stage-1)%8]:lead[a.id][section];
    let home,other,best=49;
    for(const p of available){
      const cost=(p.x-x)**2+(p.z-z)**2+noise(n+p.x)*1.3;
      if(cost>=best||!room(p,2.04))continue;
      home=p;best=cost;
    }
    for(let j=0;!home&&j<340;j++){
      const angle=n*1.23+j*2.39996,d=(.46+noise(n+12)*.21)*Math.sqrt(j+1);
      const p={x:x+Math.cos(angle)*d,z:z+Math.sin(angle)*d};
      if(allowed(p.x,p.z,stage)&&room(p,2.18))home=p;
    }
    if(!home)throw Error('No free landing spot for '+n);
    used.push(home);
    // A second spot must be reachable without cutting through scenery.
    // Prefer progress into shelter, retaining a short clear alternate path.
    best=Infinity;
    function offer(p){
      const d=sq(home,p);
      if(d<2.4||d>23||!room(p,1.72)||!clear(home,p))return;
      const cost=(p.cover?0:6)+Math.abs(d-10)*.21-(p.z-home.z)*.41;
      if(cost<best){other=p;best=cost;}
    }
    for(const p of available)offer(p);
    if(!other)for(let j=0;j<46;j++){
      const angle=n*3.11+j*2.4,d=1.64+noise(n+33+j)*2.52;
      const p={x:home.x+Math.cos(angle)*d,z:home.z+Math.sin(angle)*d};
      if(allowed(p.x,p.z,stage))offer(p);
    }
    // Crowded corners can have no long straight exit. Try a shorter
    // step along the edge rather than leaving a permanent idle actor.
    if(!other)for(let j=0;j<108;j++){
      const angle=n*1.7+j*2.4,d=1.13+(j%5)*.65;
      const p={x:home.x+Math.cos(angle)*d,z:home.z+Math.sin(angle)*d};
      if(!allowed(p.x,p.z,stage)||!room(p,1.16)||!clear(home,p))continue;
      other=p;break;
    }
    if(other)used.push(other);
    out[a.k]={home,other};
  }
  // Keep the unused spots available if a partner is lost or the
  // player's position blocks an upcoming move.
  out.spare=available.filter(p=>room(p,1.35));
  return stages[stage]=out;
}
function starts(s,a,stage){
  const delay=a.seed*.54+Math.floor(a.i/3)*.48+(a.i%3)*1.52;
  if(!stage)return 28.1+a.seed*1.08+(seats-a.i)*.048;
  if(stage===1)return s.wallAt+delay+a.id*.16;
  if(stage===2)return s.gateAt+.32+delay+a.id*.23;
  return s.retreatAt+delay*1.24+a.id*.25;
}
// Keep the handoff to pathfinding on the same diverging track.
function fanOut(wp,a,r,w){
  const run=r.z-6.77,side=a.i%2?1:-1;
  const spread=side*(.35+1.42*a.seed)*ease(run/3.7);
  const drift=ease(run/2.2)*.34*Math.sin(w*a.tempo*1.53+a.k);
  wp.x+=spread+drift;
  return {drift};
}
const routeCache=new WeakMap();
function route(s,a,stage){
  let paths=routeCache.get(s);
  if(!paths){paths=[];routeCache.set(s,paths);}
  const key=stage*squadSize+a.k;
  if(paths[key])return paths[key];
  const start=starts(s,a,stage);
  let origin;
  if(stage)origin=sample(s,a,stage-1,start);
  else{
    const p=passengerPose(a.id,a.i,start);
    const hull=boatPose(fleet[a.id],start,s);
    origin=deckPoint(hull,p.x,passengerFoot(hull,p,beachSurface),p.z);
    fanOut(origin,a,p,start);
  }
  const {home,other}=stops(s,stage)[a.k];
  const path=routeFor(s,700+key,origin,home);
  const duration=Math.max(1.2,path.distance/(1.74+a.seed*.65));
  const group=Math.floor(a.k/3),slot=2.35+.48*noise(group+stage*43);
  const offset=(noise(group+stage*71)*3+a.i%3)*slot;
  const period=3*slot,first=offset+Math.ceil((start+duration+.24-offset)/period)*period;
  return paths[key]={start,path,duration,home,other,slot,period,first};
}
// After losing a sixth of the landing party, the surviving sections
// give the healthy members the first turn and keep wounded men low.
export function conserve(s,k){
  return !s.skirmish&&s.lost>=squadSize/6&&s.squadHP[k]===1&&
    (s.phase==='wall'||s.phase==='gate'||s.phase==='head');
}
// Record a local event once. A nearby friend checks the fallen actor,
// another hesitates, while distant squads continue their own movement.
export function reactNearby(s,point,who){
  const group=frame(s);
  for(const a of cast){
    const p=group[a.k];
    if(!p||s.losses[a.k])continue;
    const d2=sq(p,point);
    if(d2>81)continue;
    const d=Math.sqrt(d2),buddy=who>=0&&Math.floor(who/3)===Math.floor(a.k/3);
    const strength=(who<0?.71:1)*(1-ease((d-1.5)/7.5));
    const prev=s.responses[a.k];
    if(strength<.08||prev&&s.time-prev.at<.58)continue;
    s.responses[a.k]={x:point.x,z:point.z,at:s.time+.08+.19*a.seed+d*.018,
      strength,watch:buddy||a.i%3===1,hold:.36+.77*noise(a.k+who*13)};
  }
}
// A brief involuntary shoulder response, then a slower glance and recovery.
// Use each actor's own distance and orientation, including the first steps ashore.
function startle(s,a,x,z,yaw){
  let duck=0,tilt=0,flinch=0,look=0;
  const cues=sceneBeats(s).live;
  for(let i=0;i<cues.length+(s.blasts?.length??0);i++){
    const b=i<cues.length?cues[i]:s.blasts[i-cues.length];
    const age=s.time-b.at,size=b.size??(b.heavy?1.2:.75);
    if(age>4.5)continue;
    const dx=b.x-x,dz=b.z-z,d2=dx*dx+dz*dz;
    if(d2>400)continue;
    const d=Math.sqrt(d2),lag=age-.037-.18*a.seed-.009*d;
    if(lag<0)continue;
    const strength=1-ease((d-4*size)/(12+4*size));
    const urgency=strength*ease(lag/.23)*(1-ease((lag-.61)/(1.7+a.seed*1.32)));
    if(urgency<=duck)continue;
    const lateral=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(1,d);
    duck=urgency;tilt=-lateral*duck;
    flinch=strength*ease(lag/.095)*(1-ease((lag-.13)/.44));
    look=lateral*duck*ease((lag-.16)/.26)*(1-ease((lag-.61)/.84));
  }
  return {duck,tilt,flinch,look};
}
// A short acceleration and braking segment keeps foot cadence tied to distance.
function sample(s,a,stage,time){
  const plan=route(s,a,stage);
  const {start,path,duration,home,other,slot,period,first}=plan;
  const reaction=s.responses[a.k],lag=reaction?time-reaction.at:-1;
  const startled=lag>0?reaction.strength*ease(lag/.17)*(1-ease((lag-reaction.hold)/.81)):0;
  // Ease the motion clock towards a brief hesitation and recover it slowly.
  // Its derivative stays positive and route endpoints do not move.
  const hesitate=lag>0&&time-start>.05?reaction.strength*.34*ease(lag/.58)*
      (1-ease((lag-.72)/2.6))*ease((time-start)/.85):0;
  const age=time-start-hesitate;
  let cover=home.cover;
  const clock=a.tempo*time+a.seed*65;
  const scan=.72*Math.sin(clock*.27+a.i)+.37*Math.sin(clock*.67)+.28*Math.sin(a.k);
  const watch=stage===3&&!s.classicHarbor?Math.atan2(19-home.x,5-home.z)+scan*.56:scan;
  let x=home.x,z=home.z,yaw=watch,pace=0,walked=path.distance;
  if(age<duration){
    if(age<duration-.3)cover=null;
    const u=ease(age/duration);
    walked=u*path.distance;
    let d=walked;
    for(const l of path.legs){
      if(d<=l.size){
        const f=l.size?d/l.size:0;
        x=mix(l.a.x,l.b.x,f);z=mix(l.a.z,l.b.z,f);
        pace=Math.min(1,path.distance/duration/2.45*6*age/duration*(1-age/duration));
        yaw=turn(l.yaw,watch,ease((age-duration+.76)/.76));
        break;
      }
      d-=l.size;
    }
  }else if(other&&time>=first){
    // The three members share one clock. Switch turns only at a complete
    // stop so losing a neighbour never teleports the remaining actors.
    const elapsed=time-first,cycle=Math.floor(elapsed/period),t=elapsed-cycle*period;
    if(plan.cycle!==cycle){
      const previous=plan.cycle===cycle-1?plan.to:null;
      const from=previous??(cycle%2?other:home);
      let to=from===home?other:home;
      const mind=s.minds?.friends[a.k];
      const overwatch=mind?.mode==='engage'&&from.cover&&time-s.lastSupport[a.k]<1.65;
      const stay=overwatch||mind?.mode==='shelter'&&from.cover;
      const spots=stops(s,stage);
      const blocked=p=>sq(p,s)<2.2||s.losses.some(q=>q&&sq(p,q)<1.2);
      if(!to.cover||blocked(to)||startled>.25){
        let best=Infinity;
        for(const p of spots.spare){
          const d=sq(from,p);
          if(d<2||d>21||d>=best||blocked(p)||!clear(from,p))continue;
          best=d;to=p;
        }
        if(best<Infinity)spots.spare=spots.spare.filter(p=>sq(to,p)>=1.35);
      }
      if(blocked(to)||sq(from,to)<1){
        // Find a new resting spot if the old one is now occupied.
        to=from;
        for(let j=0;j<80;j++){
          const angle=a.k*1.7+j*2.4+cycle*.7,d=1.8+noise(a.k*4+j)*1.75;
          const p={x:from.x+Math.cos(angle)*d,z:from.z+Math.sin(angle)*d};
          if(blocked(p)||!allowed(p.x,p.z,stage)||!clear(from,p)||
             spots.some(b=>b&&(sq(b.home,p)<1.04||b.other&&sq(b.other,p)<1.04)))continue;
          to=p;break;
        }
      }
      if(stay&&!blocked(from))to=from;
      Object.assign(plan,{cycle,from,to});
    }
    const {from,to}=plan;
    const distance=Math.sqrt(sq(from,to)),run=Math.min(slot-.21,1+distance*.34);
    const u=(t-.11-.1*noise(a.k+cycle*3.7+stage))/run;
    cover=u<.12?from.cover:u>.88?to.cover:null;
    x=mix(from.x,to.x,ease(u));z=mix(from.z,to.z,ease(u));
    walked+=(cycle+ease(u))*distance;
    pace=u<=0||u>=1||distance<.01?0:Math.sin(u*Math.PI)*.84;
    yaw=turn(watch,Math.atan2(to.x-from.x,to.z-from.z),ease((u+.19)/.32)*ease((1.23-u)/.4));
  }
  const breath=Math.sin(clock*2.08);
  const {duck,tilt,flinch,look}=startle(s,a,x,z,yaw);
  const lower=ease((Math.cos(clock*.79)+.33)*1.28);
  const rest=a.i%3===1?.73+.27*lower:a.i%3===2?.24+.70*lower:.11+.36*lower;
  const pinned=startled*(reaction?.watch ? .63 : 1);
  // Wounded soldiers stay low between turns. The prone
  // clearance pass below still vetoes obstructed or crowded positions.
  const wounded=conserve(s,a.k);
  const shelter=wounded?.92:0;
  const crouch=Math.max(rest,duck,pinned,shelter,cover ? .63+.18*lower : 0)*(1-pace);
  const drop=Math.max(wounded?.95:0,cover&&a.seed>.61?ease((lower-.78)*4):0,
      a.k%4===0?0:ease((duck-.12)*2.22));
  const prone=drop*(1-ease(pace*1.78))*ease((age-duration+.22)/.88);
  if(prone>.01)yaw=turn(yaw,(a.seed-.5)*1.42+.065*breath,prone);
  const brace=.16+.42*pace+.51*crouch+.064*breath+.22*duck+.19*startled+.32*flinch;
  let head=.19*Math.sin(clock*1.27)+.12*Math.sin(clock*.49)+.54*look;
  if(startled){
    const look=Math.atan2(reaction.x-x,reaction.z-z);
    const shift=Math.max(-1,Math.min(1,turn(yaw,look,1)-yaw));
    head=mix(head,shift*.85,startled*(reaction.watch?1:.44));
    yaw+=shift*startled*(reaction.watch?.64:.22)*(1-pace)*ease(lag/.4);
  }
  const phase=walked*(3.65+.53*a.seed)+a.seed*100;
  return {x,z,yaw,pace,brace,crouch,head,phase,prone,startled,cover,
    roll:.024*breath*(1-pace)-(.098+.076*flinch)*tilt,firing:0,aim:0};
}

// All renderers use the same frame. Never push a neighbour across a solid edge.
const frames=new WeakMap();
const cell=(x,z)=>Math.floor(x/2)*256+Math.floor(z/2);
function fits(map,v,r){
  const center=cell(v.x,v.z);
  const wide=staging(v);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    for(let q=map.get(center+i*256+j);q;q=q.next)if(!q.released){
      const span=wide||staging(q)?Math.max(1.14,r):r;
      if(sq(v,q)<span*span)return false;
    }
  }
  return true;
}
function steer(map,s,wanted,prev,dt,a){
  // Start from the last visible position. Bound lateral motion even during turns.
  let anchor=wanted;
  let via;
  if(prev&&dt){
    if(!clear(prev,wanted)){
      via=prev.via&&sq(prev,prev.via)>.0004&&clear(prev,prev.via)?prev.via:nextCorner(prev,wanted);
      wanted={...via,pace:wanted.pace};anchor=wanted;
    }
    const d=Math.sqrt(sq(prev,wanted)),stride=dt*(3.1+wanted.pace*1.6);
    if(d>stride)anchor=giveRoom(s,mix(prev.x,wanted.x,stride/d),mix(prev.z,wanted.z,stride/d),a.i%2?1:-1);
  }
  if(fits(map,anchor,.99))return {...anchor,via};
  let best,score=Infinity;
  for(let ring=1;ring<=6;ring++){
    const radius=ring*.38;
    for(let j=0;j<12;j++){
      const t=j*Math.PI/6+a.seed*2.1;
      const p={x:anchor.x+radius*Math.cos(t),z:anchor.z+radius*Math.sin(t)};
      if(sq(p,s)<1.44||!free(p.x,p.z)||!fits(map,p,.93)||!clear(anchor,p))continue;
      const cost=sq(wanted,p)+(prev&&dt?3*sq(prev,p):0);
      if(cost<score){score=cost;best=p;}
    }
    if(best)break;
  }
  if(!best&&staging(anchor)&&prev&&dt&&fits(map,prev,.7))return {x:prev.x,z:prev.z,via};
  if(!best)return anchor;
  if(prev&&dt&&clear(prev,best)){
    const u=Math.min(1,dt*4.7/Math.max(.001,Math.sqrt(sq(prev,best))));
    const step={x:mix(prev.x,best.x,u),z:mix(prev.z,best.z,u)};
    if(sq(step,s)>=1.44&&fits(map,step,.73))return {...step,via};
  }
  if(prev&&dt){
    // Choose a short free step instead of snapping to the next free ring.
    let safe=null,cost=Infinity;
    const angle=Math.atan2(best.z-prev.z,best.x-prev.x);
    for(let j=0;j<16;j++){
      const theta=angle+(j%2?1:-1)*Math.ceil(j/2)*Math.PI/8;
      const q={x:prev.x+4.7*dt*Math.cos(theta),z:prev.z+4.7*dt*Math.sin(theta)};
      const score=sq(q,best);
      if(score>=cost||!fits(map,q,.705)||sq(q,s)<1.44||!clear(prev,q))continue;
      safe=q;cost=score;
    }
    if(safe)return {...safe,via};
    if(fits(map,prev,.695))return {x:prev.x,z:prev.z,via};
  }
  return best;
}
// Smooth the velocity, not the destination. In particular a neighbour
// straddling a separation threshold must not reverse a foot each frame.
function glide(map,s,prev,pos,dt){
  const blend=1-Math.exp(-dt*12);
  const length=Math.sqrt(sq(pos,prev));
  if(length>dt*4.8){
    const fraction=dt*4.8/length;
    const q={x:mix(prev.x,pos.x,fraction),z:mix(prev.z,pos.z,fraction),via:pos.via};
    if(clear(prev,q)&&fits(map,q,.695))pos=q;
    else if(fits(map,prev,.695))pos={x:prev.x,z:prev.z,via:pos.via};
  }
  const dx=pos.x-prev.x,dz=pos.z-prev.z;
  const vx=mix(prev.vx??dx/dt,dx/dt,blend),vz=mix(prev.vz??dz/dt,dz/dt,blend);
  const coast={x:prev.x+dt*vx,z:prev.z+dt*vz,via:pos.via};
  if(s.phase==='wall'&&(prev.vx??0)*dx+(prev.vz??0)*dz<-dt&&fits(map,prev,.705)&&sq(prev,s)>1.44)
    return {x:prev.x,z:prev.z,via:pos.via};
  if(fits(map,coast,.716)&&sq(coast,s)>1.44&&clear(prev,coast))return coast;
  if(fits(map,prev,.716)&&sq(prev,s)>1.44&&dx*vx+dz*vz<0)return {x:prev.x,z:prev.z,via:pos.via};
  return pos;
}
function frame(s){
  let f=frames.get(s);
  if(!f){f={out:[],buckets:new Map()};frames.set(s,f);}
  if(f.time===s.time&&f.x===s.x&&f.z===s.z)return f.out;
  const dt=s.time>f.time&&s.time-f.time<.25?s.time-f.time:0;
  Object.assign(f,{time:s.time,x:s.x,z:s.z});
  const map=f.buckets;map.clear();
  // Reserve each remaining person's footprint until their turn. A
  // crowded actor should never have to jump out of the way in one tick.
  if(dt)for(const a of cast){
    const p=f.out[a.k];
    if(!p||s.losses[a.k])continue;
    const code=cell(p.x,p.z);
    p.next=map.get(code);map.set(code,p);
  }
  for(const lost of s.losses){
    if(!lost)continue;
    const code=cell(lost.x,lost.z);
    map.set(code,{x:lost.x,z:lost.z,next:map.get(code)});
  }
  for(const a of cast){
    if(!a.active){f.out[a.k]=null;continue;}
    const lost=s.losses[a.k];
    if(lost){
      const fall=ease((s.time-lost.at)/.7);
      // Use a persistent tidal band. A negative wave-to-bed depth at
      // low tide must never select the dry, standing-height offset.
      const wet=ease((tideLine(lost.x)+.45-lost.z)/1.35);
      const sea=wet?Math.min(.1,waveHeight(lost.x,lost.z,s.time)):0;
      const restLift=mix(.18,Math.max(-.13,sea-.34-lost.y),wet);
      f.out[a.k]={...lost,restLift,pace:0,low:0,prone:0,fall,roll:fall*(1.49+.075*wet),aim:0,firing:0};
      continue;
    }
    let wading;
    if(s.time<starts(s,a,0)){
      const r=passengerPose(a.id,a.i,s.time);
      if(r.off<1){f.out[a.k]=null;continue;}
      const hull=boatPose(fleet[a.id],s.time,s);
      const wp=deckPoint(hull,r.x,passengerFoot(hull,r,beachSurface),r.z);
      const {drift}=fanOut(wp,a,r,s.time);
      const heave=Math.sin(r.gait)*r.pace;
      wading={x:wp.x,z:wp.z,pace:r.pace,phase:r.gait,head:r.head+drift*.63,
        brace:r.brace+.07*r.pace+.06*heave*heave,crouch:0,yaw:fleet[a.id].yaw+r.turn+drift*.46,roll:.052*heave,firing:0};
    }
    if(wading&&(!dt||f.out[a.k])){
      const r=startle(s,a,wading.x,wading.z,wading.yaw);
      wading.head+=.55*r.look;
      wading.brace+=.4*r.flinch+.23*r.duck;
      wading.crouch=.44*r.duck;
      wading.roll-=.108*r.tilt;
    }
    let stage=0;
    while(stage<3&&s.time>=starts(s,a,stage+1))stage++;
    const p=wading??sample(s,a,stage,s.time),prev=f.out[a.k];
    if(prev&&dt)prev.released=true;
    p.offRampAt=prev?.offRampAt??(wading?s.time:s.time-1);
    p.lastDrop=dt?prev?.prone:undefined;
    if(prev&&dt){
      p.lastYaw=prev.displayYaw??prev.yaw;p.lastHead=prev.displayHead??prev.head;p.dt=dt;
    }
    const wanted=giveRoom(s,p.x,p.z,a.i%2?1:-1);
    const step=steer(map,s,{...wanted,pace:p.pace},prev,dt,a);
    const pos=prev&&dt?glide(map,s,prev,step,dt):step;
    p.x=pos.x;p.z=pos.z;p.via=pos.via;p.y=beachSurface(p.x,p.z);
    p.stanceX=prev?.displayX??0;p.stanceZ=prev?.displayZ??0;
    if(prev&&dt){
      const distance=Math.sqrt(sq(pos,prev));
      p.vx=(pos.x-prev.x)/dt;p.vz=(pos.z-prev.z)/dt;
      const response=1-Math.exp(-dt*9);
      // Follow the actual detour around neighbours, easing into the turn.
      const speed=distance/dt;
      if(speed>.35&&!wading){
        const direction=Math.atan2(p.vx,p.vz);
        const angle=turn(p.yaw,direction,1)-p.yaw;
        const follow=ease((speed-.35)/1.8)*(1-ease((Math.abs(angle)-1.5)/1.1));
        p.yaw+=angle*.78*follow;
        p.head-=.21*angle*follow;
      }
      const change=turn(prev.yaw,p.yaw,response)-prev.yaw;
      p.yaw=prev.yaw+Math.max(-dt*5.2,Math.min(dt*5.2,change));
      const corner=Math.max(-1,Math.min(1,change/(dt*4)));
      p.roll=mix(prev.roll,p.roll+.075*corner*p.pace,response);
      p.brace+=.10*Math.max(0,Math.min(1,speed/3)-prev.pace);
      p.phase=prev.phase+Math.min(4.7*dt,distance)*(3.65+.53*a.seed);
      p.pace=mix(prev.pace,Math.min(1,distance/(dt*2.9)),response);
      p.head=mix(prev.head,p.head,1-Math.exp(-dt*12));
      p.crouch=mix(prev.crouch,p.crouch,response);
      const plant=Math.floor((p.phase+1.57)/Math.PI);
      p.contactAt=plant!==Math.floor((prev.phase+1.57)/Math.PI)&&p.pace>.34?s.time:prev.contactAt;
      p.brace=mix(prev.brace,p.brace,response);
    }
    if(a.active){const code=cell(p.x,p.z);p.next=map.get(code);map.set(code,p);}
    f.out[a.k]=p;
  }
  // Space the visible resting poses separately from the exact navigation
  // and ballistic anchors. Reserve the original and shifted footprints
  // so a neighbour can always return to its anchor when firing.
  for(const p of f.out){
    if(!p||p.fall!=null||!staging(p))continue;
    const rest=1-ease((p.pace-.06)/.30);
    let ox=0,oz=0,nearest=1.68;
    for(const q of f.out){
      if(!q||p===q)continue;
      const dx=p.x-q.x,dz=p.z-q.z,d2=dx*dx+dz*dz;
      if(d2<.001||d2>=nearest*nearest)continue;
      nearest=Math.sqrt(d2);
      const k=Math.min(.23,(1.68-nearest)*.5)*rest/nearest;
      ox=dx*k;oz=dz*k;
    }
    const gain=dt?1-Math.exp(-dt*6):1;
    p.stanceX=mix(p.stanceX,ox,gain);p.stanceZ=mix(p.stanceZ,oz,gain);
    if(Math.abs(p.stanceX)+Math.abs(p.stanceZ)<.001)continue;
    const v={x:p.x+p.stanceX,z:p.z+p.stanceZ};
    if(!clear(p,v)||sq(v,s)<1.44||f.out.some(q=>q&&q!==p&&
      (sq(v,q)<1.14**2||(v.x-q.x-(q.displayX??0))**2+(v.z-q.z-(q.displayZ??0))**2<1.14**2)))continue;
    p.displayX=p.stanceX;p.displayZ=p.stanceZ;
  }
  // Choose a present companion who is actually moving, even if a
  // different member is missing. No new animation or timer per pair.
  for(const a of cast){
    const p=f.out[a.k];
    if(!p||s.losses[a.k])continue;
    const first=a.k-a.i%3;
    p.moving=p.pace>.24;
    if(p.moving||p.z<2)continue;
    for(let j=first;j<first+3;j++){
      const q=f.out[j];
      if(j===a.k||!q||s.losses[j]||q.pace<=.24||sq(p,q)>144)continue;
      p.support=j+1;
      // A brief glance follows the moving companion, then returns ahead.
      const look=turn(p.yaw,Math.atan2(q.x-p.x,q.z-p.z),1)-p.yaw;
      p.glance=Math.max(-.34,Math.min(.34,look))*(1-ease(q.pace))*.55;
      break;
    }
  }
  // Check the extended silhouette on both sides of the pelvis. A blocked
  // character stays kneeling instead of lying through a wall or a neighbour.
  for(const p of f.out){
    if(!p)continue;
    if(p.fall!=null)continue;
    // Keep the staging lanes clear for other soldiers.
    let target=p.x>14&&p.x<34&&p.z<27?0:p.prone??0;
    if(target&&(s.allyCues.some(c=>f.out[c.k]===p)||
      s.coverFire.some(c=>f.out[c.k]===p&&s.time-c.at<.55)))target=0;
    const prior=p.lastDrop??0;
    if(target>.002||prior>.002){
      const sx=Math.sin(p.yaw),sz=Math.cos(p.yaw);
      const a={x:p.x-.78*sx,z:p.z-.78*sz},b={x:p.x+.98*sx,z:p.z+.98*sz};
      if(!clear(a,b)||sq(a,s)<1.12||sq(b,s)<1.12)target=0;
      if(target)for(const q of f.out){
        if(!q||p===q||sq(q,p)>4.4)continue;
        const dx=q.x-p.x,dz=q.z-p.z;
        const u=Math.max(-.78,Math.min(.98,dx*sx+dz*sz));
        if((dx-u*sx)**2+(dz-u*sz)**2<.65){target=0;break;}
      }
    }
    const change=dt?dt*(target>prior?2.02+.24*Math.sin(p.phase):2.94+.36*Math.cos(p.phase)):1;
    p.prone=prior+Math.max(-change,Math.min(change,target-prior));
    p.low=ease(p.prone);
  }
  for(const a of cast){
    const p=f.out[a.k];
    if(!p||s.losses[a.k])continue;
    poseFor(s,a.k,p);
  }
  return f.out;
}
export function advanceSquad(s){
  if(s.time<21)return;
  frame(s);
}
export function squadAdvance(s,id,i){
  if(s.time<21||id>=shoreBoats)return null;
  const k=id*seats+i,p=frame(s)[k];
  // Damage can land after the live pose has already been cached.
  if(s.losses[k])return p&&p.fall==null?
    {...s.losses[k],pace:0,low:0,fall:0,roll:0,aim:0,firing:0}:p;
  return p?poseFor(s,k,p):null;
}
function poseFor(s,k,p){
  const shot=s.coverFire.find(f=>f.k===k&&s.time-f.at<.82);
  const cue=s.allyCues.find(c=>c.k===k);
  const abort=s.time-s.cancelled[k]?.at<.36?s.cancelled[k]:null;
  const action=shot??cue??abort;
  if(!action&&p.lastYaw==null&&!p.glance)return p;
  if(!action){
    const b=s.minds?.friends[k];
    if(b&&s.time-b.seen<1.35&&b.mode!=='recover'&&p.low<.55){
      // Track the last seen position while the neighbouring section moves.
      const d=turn(p.yaw,Math.atan2(b.x-p.x,b.z-p.z),1)-p.yaw;
      const weight=(1-p.pace)*(1-ease((s.time-b.seen-.46)/.89));
      const aim=b.mode==='engage'?.62*weight:0;
      return {...settle(p,p.yaw+d*weight*.86,mix(p.head,Math.max(-.55,Math.min(.55,d)),weight*.54)),aim};
    }
    return settle(p,p.yaw,p.head+(p.glance??0));
  }
  const age=s.time-action.at;
  const aim=shot?1-ease((age-.38)/.44):cue?ease((s.time-cue.start)/(cue.at-cue.start)):1-ease(age/.36);
  // Preserve the direction of the initial turn as the walking pose
  // crosses the +/- pi seam. The head leads the shoulders.
  const desired=Math.atan2(action.end.x-p.x,action.end.z-p.z);
  const yaw=turn(p.yaw,desired,1);
  const focus=Math.max(-.73,Math.min(.73,yaw-p.yaw));
  const head=p.head*(1-aim)+(cue?focus*Math.sin(aim*Math.PI):0);
  // Lift the firing shoulder above the rest pose, then sink back under cover.
  const lift=s.skirmish||s.phase==='convoy'&&!s.convoy.defense?0:aim*(1-(p.startled??0))*(1-p.pace);
  return {...settle(p,mix(p.yaw,yaw,aim),head),crouch:p.crouch*(1-.68*lift),
    brace:p.brace*(1-.48*lift),aim,firing:shot?1-ease(age/.24):0};
}
// Limit the final, layered pose, including a cancelled turn. Repeated reads
// of a frame use the same starting pose, even if the cue changed this tick.
function settle(p,yaw,head){
  if(p.lastYaw!=null){
    const dy=turn(p.lastYaw,yaw,1)-p.lastYaw;
    yaw=p.lastYaw+Math.max(-8*p.dt,Math.min(8*p.dt,dy));
    head=p.lastHead+Math.max(-7*p.dt,Math.min(7*p.dt,head-p.lastHead));
  }
  p.displayYaw=yaw;p.displayHead=head;
  if(Math.abs(yaw-p.yaw)<1e-8&&Math.abs(head-p.head)<1e-8)return p;
  return {...p,yaw,head};
}
export function defenders(s){return posts.map((_,i)=>soldier(s,i,beachSurface));}

// Pick one audible ground contact per frame. Read the cached poses, not
// another pathfinding or pose pass, and never replay a step after a stall.
export function nearbyStep(s,since){
  const f=frames.get(s);
  if(!f||f.time!==s.time)return;
  let nearest,d2=81;
  for(const p of f.out){
    if(!p||!(p.contactAt>since)||s.time-p.contactAt>.09||p.low>.45||p.fall!=null)continue;
    const d=sq(p,s);
    if(d<d2){nearest=p;d2=d;}
  }
  return nearest;
}
