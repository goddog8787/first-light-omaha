import {posts,bunkers,bunkerStart,soldier} from './battlefield.js';
import {protectSpawn,beachSurface,boatSeconds,hitZones,clearPath,walkingSurface} from './mission.js';
import {kits,profile} from './kits.js';

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

export const waveModifier=w=>w<=1?'vanguard':w===2?'crossfire':w===3?'heavy':'counterattack';
const modBonus=m=>m==='counterattack'?1.5:m==='crossfire'||m==='heavy'?1.25:1;

export function spawnWave(s,wave=1){
  s.wave=wave;
  s.waveModifier=waveModifier(wave);
  const infantryPool=[];
  for(let i=0;i<18;i++)infantryPool.push(i);
  const bunkerCount=Math.min(bunkers.length,wave===1?1:wave===2?2:3);
  const infantryCount=Math.min(infantryPool.length,5+wave*2);
  const offset=(wave*5)%infantryPool.length;
  const active=new Set();
  for(let k=0;k<infantryCount;k++)active.add(infantryPool[(offset+k)%infantryPool.length]);
  for(let b=0;b<bunkerCount;b++)active.add(bunkerStart+((wave-1+b)%bunkers.length));
  s.skirmishRoster=[...active];
  for(let i=0;i<posts.length;i++){
    if(active.has(i)){
      s.defeated[i]=Infinity;
      s.enemyHP[i]=s.veteran&&wave>=3?3:2;
      s.firedAt[i]=-20;
      s.quietUntil[i]=0;
      s.lookouts[i]=null;
    }else{
      s.defeated[i]=0;
      s.enemyHP[i]=0;
    }
  }
  s.minds=null;s.burst=s.windup=s.guardAim=null;
  s.allyCues.length=s.cancelled.length=s.coverFire.length=s.projectiles.length=s.returnAt.length=0;
  s.nextCrossfire=s.time+1.25;
  s.nextVolley=s.time+1.15;
  s.nextBurst=s.time+2.1;
  s.nextSupport=s.time+1.6;
}

export function configureAssault(s,seaRush=false){
  s.skirmish=true;
  s.gateAt=seaRush?boatSeconds:26;
  s.wallAt=seaRush?boatSeconds:26;
  s.waypoint=2;
  s.supplied=true;
  s.leadReplied=true;
  s.flareCharge=true;
  s.frags=3;s.grenades=[];s.blasts=[];
  s.barrageCharge=50;s.barrage=null;s.barragesCalled=0;
  s.assaultStart=seaRush?boatSeconds:26;
  s.health=100;
  s.score=0;
  s.streak=0;
  s.streakUntil=0;
  s.bestStreak=0;
  s.lives=3;
  s.killsForFlare=0;
  if(seaRush){
    s.phase='boat';
    s.time=15.5;
    s.x=.98;s.z=-11.6;
    s.physicalY=walkingSurface(s.x,s.z);
    s.checkpoint={x:.98,z:-7.2};
  }else{
    s.phase='wall';
    s.time=26;
    s.x=.4;s.z=6.5;
    s.physicalY=walkingSurface(s.x,s.z);
    s.checkpoint={x:.4,z:6.5};
  }
  if(!seaRush)protectSpawn(s);
  spawnWave(s,1);
  return s;
}

export function waveRemaining(s){
  if(!s.skirmishRoster)return 0;
  let n=0;
  for(const id of s.skirmishRoster)if(!Number.isFinite(s.defeated[id]))n++;
  return n;
}

export function skipCrossing(s){
  if(s.phase!=='boat')return false;
  s.time=Math.max(s.time,boatSeconds);
  s.phase='wall';
  s.x=.98;s.z=-7.2;
  s.physicalY=walkingSurface(s.x,s.z);
  s.checkpoint={x:s.x,z:s.z};
  s.leadReplied=true;
  s.flareCharge=true;
  protectSpawn(s);
  s.nextVolley=s.time+2.4;
  s.nextBurst=s.time+1.6;
  s.nextSupport=s.time+1.4;
  return true;
}

export function switchKit(s,idOrNext){
  const idx=kits.findIndex(k=>k.id===s.kit.id);
  const next=typeof idOrNext==='string'?profile(idOrNext):kits[(idx+1)%kits.length];
  if(!next||next.id===s.kit.id)return false;
  s.kit=next;
  s.ammo=next.capacity;
  s.reloadUntil=0;
  return true;
}

export function scoreAssaultKill(s,{head=false,bunker=false}){
  if(!s.skirmish)return null;
  if(s.time<=s.streakUntil)s.streak++;
  else s.streak=1;
  s.streakUntil=s.time+6.5;
  if(s.streak>s.bestStreak)s.bestStreak=s.streak;
  const mult=Math.min(3,1+(s.streak-1)*.25)*modBonus(s.waveModifier);
  const base=bunker?250:head?180:100;
  const pts=Math.round(base*mult);
  s.score+=pts;
  const heal=bunker?25:head?18:10;
  s.health=Math.min(100,s.health+heal);
  s.killsForFlare=(s.killsForFlare??0)+1;
  let grantedFlare=false,grantedFrag=false;
  if(s.killsForFlare>=4){
    s.killsForFlare=0;
    if(!s.flareCharge){s.flareCharge=true;grantedFlare=true;}
    if((s.frags??0)<3){s.frags=(s.frags??0)+1;grantedFrag=true;}
  }
  return {pts,streak:s.streak,heal,grantedFlare,grantedFrag};
}

export function scoreFragMulti(s,count){
  if(!s.skirmish||count<1)return null;
  let pts=0,grantedFlare=false,grantedFrag=false;
  for(let i=0;i<count;i++){
    const r=scoreAssaultKill(s,{head:count>=2,bunker:false});
    if(r){pts+=r.pts;if(r.grantedFlare)grantedFlare=true;if(r.grantedFrag)grantedFrag=true;}
  }
  return {pts,streak:s.streak,count,grantedFlare,grantedFrag};
}

export function scoreBarrageMulti(s,count){
  if(!s.skirmish||count<1)return null;
  let pts=0,grantedFlare=false,grantedFrag=false;
  for(let i=0;i<count;i++){
    const r=scoreAssaultKill(s,{head:count>=2,bunker:false});
    if(r){pts+=r.pts;if(r.grantedFlare)grantedFlare=true;if(r.grantedFrag)grantedFrag=true;}
  }
  return {pts,streak:s.streak,count,grantedFlare,grantedFrag};
}

export function aimAssistDelta(s,camera,activePull=false){
  if(!s||s.phase==='boat'||s.recover>0)return {damp:1,dYaw:0,dPitch:0};
  const eye={x:camera.x,y:camera.y,z:camera.z};
  let bestDist=Infinity,bestYaw=0,bestPitch=0;
  for(let i=0;i<posts.length;i++){
    if(Number.isFinite(s.defeated[i]))continue;
    const a=soldier(s,i,beachSurface);
    if(!a.visible)continue;
    const z=hitZones(a,i);
    const ty=(z.top+z.split)*.5;
    const dx=a.x-eye.x,dy=ty-eye.y,dz=a.drawZ-eye.z;
    const flat=Math.hypot(dx,dz);
    if(flat<1.2||flat>62)continue;
    const tyaw=Math.atan2(dx,dz),tpitch=Math.atan2(dy,flat);
    const dyaw=Math.atan2(Math.sin(tyaw-camera.yaw),Math.cos(tyaw-camera.yaw));
    const dpitch=tpitch-camera.pitch;
    const cone=Math.hypot(dyaw,dpitch);
    if(cone>.095)continue;
    if(cone<bestDist&&clearPath(s,eye,{x:a.x,y:ty,z:a.z})){
      bestDist=cone;bestYaw=dyaw;bestPitch=dpitch;
    }
  }
  if(!Number.isFinite(bestDist))return {damp:1,dYaw:0,dPitch:0};
  const pull=activePull?clamp(1-bestDist/.095,0,1)*.11:0;
  return {damp:.62,dYaw:bestYaw*pull,dPitch:bestPitch*pull};
}
