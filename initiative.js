// Decisions run on simulation time, separately from pose sampling and the
// shared firing budgets. Observations store a position, never a live target.
import {squadSize} from './crossing.js';
import {posts,bunkerStart,soldier} from './battlefield.js';
import {beachSurface} from './terrain.js';

const fraction=n=>n-Math.floor(n);
const mix=(a,b,w)=>a+(b-a)*w;
function mind(i,time){
  const temperament=fraction((i+1)*.618034);
  return {next:time+fraction(i*.38197)*.26,temperament,interval:.26+.16*temperament,
    target:null,seen:-Infinity,mode:'watch',scans:0};
}
function observe(s,b,source,list,friend,id,canSee){
  const now=s.time;
  b.next=now+b.interval;b.scans++;
  if(source.pinned){
    b.mode='recover';b.target=null;return;
  }
  // The sensor tests at most three rays. Rank only those contacts in
  // one pass, keeping the original scan order on equal scores.
  let first,second,third,high=-Infinity,mid=-Infinity,low=-Infinity;
  for(const q of list){
    const dx=q.x-source.x,dz=q.z-source.z,d=Math.hypot(dx,dz);
    if(d<.7||d>(source.gun?72:friend?64:52))continue;
    if(source.port&&(dz>=-1.2||Math.abs(dx)>-dz*1.65))continue;
    if(q.port&&(dz<=1.2||Math.abs(dx)>dz*1.65))continue;
    const front=(dx*source.sx+dz*source.sz)/d;
    const loud=now-q.fired<1.95;
    if(front<-.25&&d>8&&!loud&&q.id!==b.target)continue;
    const buddy=friend&&s.returnAt[id]?.id===q.id&&now-s.returnAt[id].at<3;
    const threat=loud?13:0;
    const ordered=friend&&s.coverOrder?.id===q.id;
    const tagged=!friend&&q.id>=0&&now-s.lastTarget[q.id]<1.8;
    const priority=(ordered?60:0)+(buddy?18:0)+threat+(q.gun?8:0)+(q.id===b.target?5:0)
      +front*6-d*mix(.42,.94,b.temperament)-(tagged?16:0)-(q.low?6:0);
    if(priority>high){
      third=second;low=mid;second=first;mid=high;first=q;high=priority;
    }else if(priority>mid){
      third=second;low=mid;second=q;mid=priority;
    }else if(priority>low){
      third=q;low=priority;
    }
  }
  for(let n=0;n<3;n++){
    const q=n===0?first:n===1?second:third;
    if(!q)break;
    if(!canSee(s,source,q))continue;
    const moved=b.target!==q.id;
    if(moved)b.ready=now+.12+.18*b.temperament;
    b.target=q.id;b.x=q.x;b.z=q.z;b.seen=now;
    b.mode=source.hurt&&source.cover?'shelter':source.fast?'bound':'watch';
    if(!moved&&now>=b.ready&&!source.fast&&b.mode!=='shelter')b.mode='engage';
    return;
  }
  b.target=null;
  b.mode=source.hurt?'shelter':now-b.seen<1.35?'search':'advance';
}
function point(i,p,y,fired){
  return {id:i,x:p.x,y,z:p.z,sx:Math.sin(p.yaw),sz:Math.cos(p.yaw),
    low:p.crouch>.65,fast:p.pace>.54,cover:!!p.cover,fired};
}
export function initiative(s,mate,canSee,player){
  if(s.phase==='quay'||s.phase==='convoy'&&!s.convoy.defense)return;
  const now=s.time;
  const m=s.minds??={friends:[],enemies:[],tick:0};
  if(now<m.tick)return;
  m.tick=now+.055;
  const friends=[],enemies=[];
  for(let i=0;i<squadSize;i++){
    const p=mate(s,i);
    if(!p){m.friends[i]=undefined;continue;}
    const q=point(i,p,p.y+1.18-.32*p.crouch-.65*(p.low??0),s.lastSupport[i]);
    q.hurt=s.squadHP[i]===1;q.pinned=p.startled>.52||p.low>.62;
    friends.push(q);
    m.friends[i]??=mind(i,now);
  }
  for(let i=0;i<posts.length;i++){
    if(Number.isFinite(s.defeated[i])){m.enemies[i]=undefined;continue;}
    const a=soldier(s,i,beachSurface);
    if(!a.visible){m.enemies[i]=undefined;continue;}
    const q=point(i,a,a.bunker?a.drawY+1.34:a.y+1.15-.25*a.crouch,s.firedAt[i]);
    q.gun=a.gun||a.bunker;q.port=i>=bunkerStart;q.hurt=s.enemyHP[i]===1;
    q.pinned=!a.active||s.lookouts[i]?.shock>.62;
    enemies.push(q);
    m.enemies[i]??=mind(i+squadSize,now);
  }
  for(const p of friends){
    const b=m.friends[p.id];
    if(now>=b.next)observe(s,b,p,enemies,true,p.id,canSee);
  }
  if(now>=s.protectedUntil)friends.push({...player,id:-1,fired:s.flashAt,low:s.crouch>.65});
  for(const p of enemies){
    const b=m.enemies[p.id];
    if(now>=b.next)observe(s,b,p,friends,false,p.id,canSee);
  }
}
