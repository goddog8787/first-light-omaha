import {sceneBeats} from './strand-beats.js';
import {routeFor,clear,free,giveRoom} from './footpaths.js';
import {ease,passengerPose,fleet,boatPose,deckPoint,collapseTime,shoreBoats,squadSize,seats} from './crossing.js';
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
const final=[[-15,33],[6,40],[20,33],[22,28],[12,44],[2,38],[24,24],[22,20]];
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
// Reserve both ends of a short, unobstructed movement before assigning the next actor.
function assign(stage,landmark){
  const used=[];
  for(const a of cast){
    const [x,z]=landmark(a),n=a.k+stage*127;
    let home,other;
    for(let j=0;j<256;j++){
      const angle=n*1.23+j*2.39996,d=(.46+noise(n+12)*.21)*Math.sqrt(j+1);
      const u=x+Math.cos(angle)*d,v=z+Math.sin(angle)*d;
      if(!allowed(u,v,stage)||used.some(b=>(b.x-u)**2+(b.z-v)**2<2.8))continue;
      home={x:u,z:v};break;
    }
    if(!home)throw Error('No free landing spot for '+n);
    if(a.i%3!==1)for(let j=0;j<14;j++){
      const angle=n*3.11+j*2.4,d=1.9+noise(n+33)*2.2;
      const b={x:home.x+Math.cos(angle)*d,z:home.z+Math.sin(angle)*d};
      if(!allowed(b.x,b.z,stage)||!clear(home,b)||used.some(c=>sq(c,b)<2.8))continue;
      other=b;used.push(b);break;
    }
    used.push(home);
    a.stops??=[];a.stops.push({home,other});
  }
}
assign(0,({id,i})=>lead[id][Math.floor(i/3)]);
for(const [j,goals] of [middle,upper,final].entries()){
  assign(j+1,({id,i,k})=>{
    const section=Math.floor(i/3);
    if(id>=4||section===3){
      const [x,z]=lead[id][section];
      return [x+(id===5?1:-1)*(j+1),Math.min(27,z+4+j*4)];
    }
    return goals[(id*2+section+j)%goals.length];
  });
}
function starts(s,a,stage){
  const delay=a.seed*1.8+Math.floor(a.i/3)*.55;
  if(!stage)return 28.1+a.seed*1.08+(seats-a.i)*.048;
  if(stage===1)return s.wallAt+delay+a.id*.16;
  if(stage===2)return s.gateAt+.32+delay+a.id*.23;
  return s.retreatAt+delay*1.54+a.id*.25;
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
    origin=deckPoint(boatPose(fleet[a.id],start,s),p.x,0,p.z);
    fanOut(origin,a,p,start);
  }
  const path=routeFor(s,700+key,origin,a.stops[stage].home);
  const duration=Math.max(1.2,path.distance/(1.74+a.seed*.65));
  return paths[key]={start,path,duration};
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
// A short acceleration and braking segment keeps foot cadence tied to distance.
function sample(s,a,stage,time){
  const {start,path,duration}=route(s,a,stage);
  const reaction=s.responses[a.k],lag=reaction?time-reaction.at:-1;
  const startled=lag>0?reaction.strength*ease(lag/.17)*(1-ease((lag-reaction.hold)/.81)):0;
  // Ease the motion clock towards a brief hesitation and recover it slowly.
  // Its derivative stays positive and route endpoints do not move.
  const hesitate=lag>0&&time-start>.05?reaction.strength*.34*ease(lag/.58)*
      (1-ease((lag-.72)/2.6))*ease((time-start)/.85):0;
  const age=time-start-hesitate;
  const {home,other}=a.stops[stage];
  const clock=a.tempo*time+a.seed*65;
  const watch=.72*Math.sin(clock*.27+a.i)+.37*Math.sin(clock*.67)+.28*Math.sin(a.k);
  let x=home.x,z=home.z,yaw=watch,pace=0,walked=path.distance;
  if(age<duration){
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
  }else if(other){
    const period=5.6+6.8*a.seed,elapsed=age-duration;
    const cycle=Math.floor(elapsed/period),t=elapsed-cycle*period;
    const from=cycle%2?other:home,to=cycle%2?home:other;
    const distance=Math.sqrt(sq(from,to)),run=.83+distance*.44;
    const linger=.42+1.34*noise(a.k*9.8+cycle*3.7+stage);
    const u=(t-period+run+linger)/run;
    x=mix(from.x,to.x,ease(u));z=mix(from.z,to.z,ease(u));
    walked+=(cycle+ease(u))*distance;
    pace=u<=0||u>=1?0:Math.sin(u*Math.PI)*.84;
    yaw=turn(watch,Math.atan2(to.x-from.x,to.z-from.z),ease((u+.19)/.32)*ease((1.23-u)/.4));
  }
  const breath=Math.sin(clock*2.08);
  let duck=0,tilt=0;
  for(const b of sceneBeats(s).live){
    const d=Math.hypot(x-b.x,z-b.z);
    const lag=b.age-.037-.18*a.seed-.009*d;
    if(lag<0||d>20)continue;
    const urgency=(1-ease((d-4)/16))*ease(lag/.23)*(1-ease((lag-.61)/(1.7+a.seed*1.32)));
    if(urgency>duck){duck=urgency;tilt=Math.sign(x-b.x)*duck;}
  }
  const lower=ease((Math.cos(clock*.79)+.33)*1.28);
  const rest=a.i%3===1?.73+.27*lower:a.i%3===2?.24+.70*lower:.11+.36*lower;
  const pinned=startled*(reaction?.watch ? .63 : 1);
  const crouch=Math.max(rest,duck,pinned)*(1-pace);
  const drop=Math.max(a.seed>.48?ease((Math.sin(clock*.34)+.47)*1.75):0,
      a.k%4===0?0:ease((duck-.2)*1.71));
  const prone=drop*(1-ease(pace*2.6))*ease((age-duration+.22)/.88);
  if(prone>.01)yaw=turn(yaw,(a.seed-.5)*1.42+.065*breath,prone);
  const brace=.16+.42*pace+.51*crouch+.064*breath+.22*duck+.19*startled;
  let head=.19*Math.sin(clock*1.27)+.12*Math.sin(clock*.49);
  if(startled){
    const look=Math.atan2(reaction.x-x,reaction.z-z);
    const shift=Math.max(-1,Math.min(1,turn(yaw,look,1)-yaw));
    head=mix(head,shift*.85,startled*(reaction.watch?1:.44));
    yaw+=shift*startled*(reaction.watch?.64:.22)*(1-pace)*ease(lag/.4);
  }
  const phase=walked*(3.65+.53*a.seed)+a.seed*100;
  return {x,z,yaw,pace,brace,crouch,head,phase,prone,startled,
    roll:.035*breath*(1-pace)-.145*tilt,firing:0,aim:0};
}

// All renderers use the same frame. Never push a neighbour across a solid edge.
const frames=new WeakMap();
const cell=(x,z)=>Math.floor(x/2)*256+Math.floor(z/2);
function fits(map,v,r){
  const center=cell(v.x,v.z);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    for(let q=map.get(center+i*256+j);q;q=q.next)if(sq(v,q)<r*r)return false;
  }
  return true;
}
function steer(map,s,wanted,prev,dt,a){
  // Start from the last visible position. Bound lateral motion even during turns.
  let anchor=wanted;
  if(prev&&dt&&clear(prev,wanted)){
    const d=Math.sqrt(sq(prev,wanted)),stride=dt*(3.1+wanted.pace*1.6);
    if(d>stride)anchor=giveRoom(s,mix(prev.x,wanted.x,stride/d),mix(prev.z,wanted.z,stride/d),a.i%2?1:-1);
  }
  if(fits(map,anchor,.99))return anchor;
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
  if(!best)return anchor;
  if(prev&&dt&&clear(prev,best)){
    const u=Math.min(1,dt*4.7/Math.max(.001,Math.sqrt(sq(prev,best))));
    const step={x:mix(prev.x,best.x,u),z:mix(prev.z,best.z,u)};
    if(sq(step,s)>=1.44&&fits(map,step,.73))return step;
  }
  return best;
}
function frame(s){
  let f=frames.get(s);
  if(!f){f={out:[],buckets:new Map()};frames.set(s,f);}
  if(f.time===s.time&&f.x===s.x&&f.z===s.z&&f.phase===s.phase)return f.out;
  const dt=s.time>f.time&&s.time-f.time<.25?s.time-f.time:0;
  Object.assign(f,{time:s.time,x:s.x,z:s.z,phase:s.phase});
  const map=f.buckets;map.clear();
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
      f.out[a.k]={...lost,pace:0,low:0,prone:0,fall,roll:fall*1.49,aim:0,firing:0};
      continue;
    }
    let wading;
    if(s.time<starts(s,a,0)){
      const r=passengerPose(a.id,a.i,s.time);
      if(r.off<1){f.out[a.k]=null;continue;}
      const wp=deckPoint(boatPose(fleet[a.id],s.time,s),r.x,0,r.z);
      const {drift}=fanOut(wp,a,r,s.time);
      const heave=Math.sin(r.gait)*r.pace;
      wading={x:wp.x,z:wp.z,pace:r.pace,phase:r.gait,head:.22*r.sway+drift*.63,
        brace:.16+.12*r.pace+.09*heave*heave,crouch:0,yaw:fleet[a.id].yaw+r.turn+drift*.46,roll:.052*heave,firing:0};
    }
    let stage=0;
    while(stage<3&&s.time>=starts(s,a,stage+1))stage++;
    const p=wading??sample(s,a,stage,s.time),prev=f.out[a.k];
    p.lastDrop=dt?prev?.prone:undefined;
    const wanted=giveRoom(s,p.x,p.z,a.i%2?1:-1);
    const pos=steer(map,s,{...wanted,pace:p.pace},prev,dt,a);
    p.x=pos.x;p.z=pos.z;p.y=beachSurface(p.x,p.z);
    if(prev&&dt){
      const distance=Math.sqrt(sq(pos,prev));
      const response=1-Math.exp(-dt*9);
      p.yaw=turn(prev.yaw,p.yaw,response);
      p.phase=prev.phase+Math.min(4.7*dt,distance)*(3.65+.53*a.seed);
      p.pace=mix(prev.pace,Math.min(1,distance/(dt*2.9)),response);
      p.head=mix(prev.head,p.head,1-Math.exp(-dt*15));
      p.crouch=mix(prev.crouch,p.crouch,response);
      p.brace=mix(prev.brace,p.brace,response);
    }
    if(a.active){const code=cell(p.x,p.z);p.next=map.get(code);map.set(code,p);}
    f.out[a.k]=p;
  }
  // Check the extended silhouette on both sides of the pelvis. A blocked
  // character stays kneeling instead of lying through a wall or a neighbour.
  for(const p of f.out){
    if(!p)continue;
    if(p.fall!=null)continue;
    let target=p.prone??0;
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
    const change=dt?dt*(target>prior?2.22:3.5):1;
    p.prone=prior+Math.max(-change,Math.min(change,target-prior));
    p.low=ease(p.prone);
  }
  return f.out;
}
export function squadAdvance(s,id,i){
  if(s.time<21||id>=shoreBoats)return null;
  const k=id*seats+i,p=frame(s)[k];
  if(s.losses[k])return p;
  if(!p)return null;
  const shot=s.coverFire.find(f=>f.k===k);
  const cue=s.allyCue?.k===k?s.allyCue:null;
  const abort=s.aborted?.k===k&&s.time-s.aborted.at<.36?s.aborted:null;
  const action=shot??cue??abort;
  if(!action)return p;
  const age=s.time-action.at;
  const aim=shot?1-ease((age-.38)/.44):cue?ease((s.time-cue.start)/(cue.at-cue.start)):1-ease(age/.36);
  // Preserve the direction of the initial turn as the walking pose
  // crosses the +/- pi seam. The head leads the shoulders.
  const desired=Math.atan2(action.end.x-p.x,action.end.z-p.z);
  const yaw=turn(action.heading??p.yaw,desired,1);
  const focus=Math.max(-.73,Math.min(.73,yaw-p.yaw));
  const head=p.head*(1-aim)+(cue?focus*Math.sin(aim*Math.PI):0);
  return {...p,yaw:mix(p.yaw,yaw,aim),head,aim,firing:shot?1-ease(age/.24):0};
}
export function defenders(s){return posts.map((_,i)=>soldier(s,i,beachSurface));}
