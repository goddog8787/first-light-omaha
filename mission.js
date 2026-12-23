import {initiative} from './initiative.js';
import {addBlast} from './aftermath.js';
import {profile} from './kits.js';
import {harborTarget,openConvoy,advanceConvoy} from './convoy.js';
import {conserve,squadAdvance,reactNearby,advanceSquad} from './garrison.js';
import {beachSurface} from './terrain.js';
export {ground,beachSurface} from './terrain.js';
import {flotsam} from './littoral.js';
import {fieldGun,posts,updateLookouts,noticeLoss,soldier,intersectsBox,mixPoint,bunkers,bunkerStart} from './battlefield.js';
import {crossingSeconds,fleet,passengerEye,boatPose,deckPoint,seats,squadSize} from './crossing.js';
import {sectors,deckHeight,gateZ,pier,structures,extent,wire,wirePanels,constrainWire} from './harbor-layout.js';

export const boatSeconds = crossingSeconds;
// Start when control returns. The hit test and HUD both read the simulation clock.
export function protectSpawn(s){
  s.protectedUntil=s.time+3.5;
}
export {extent};
const clamp = (x,a,b)=>Math.min(b,Math.max(a,x));
export function walkingSurface(x,z) { return deckHeight(x,z)??beachSurface(x,z); }
export function createMission(veteran=false,choice='dawn') {
  const kit=profile(choice);
  return {
    veteran,leadLock:0,leadAligned:false,leadReplied:false,delivered:0,convoy:null,expired:false,kit,ammo:kit.capacity,reloadUntil:0,jumpHeight:0,jumpSpeed:0,grounded:true,aim:0,supplied:false,flareAt:-Infinity,flareCharge:false,
    phase:'boat',waypoint:0,time:0,x:.98,z:fleet[0].start-2.33,health:100,control:0,secured:0,
    protectedUntil:0,nextVolley:25,volley:0,windup:null,lastGuard:-Infinity,guardPhase:null,pressure:0,anchor:null,hits:[],lastHit:-10,recover:0,regroups:0,checkpoint:{x:.2,z:-8},
    shake:0,move:0,sprint:0,moveSpread:0,shotBloom:0,spread:0,lastShotDir:null,flashAt:-10,shots:0,allyShots:0,allyKills:0,nextSupport:24,coverFire:[],coverReady:0,coverOrder:null,
    losses:[],lost:0,burst:null,nextBurst:Infinity,burstIndex:0,lastPlayerBurst:-Infinity,lastTarget:[],
    lookouts:[],responses:[],allyCues:[],cancelled:[],supportCursor:0,
    get allyCue(){return this.allyCues[0]??null;},
    lastSupport:Array(squadSize).fill(-Infinity),returnAt:[],squadHP:Array(squadSize).fill(2),
    guardAim:null,guardCursor:0,nextCrossfire:25,squadShots:0,squadHits:0,
    quietUntil:posts.map(()=>0), firedAt:posts.map(()=>-20), defeated:posts.map(()=>Infinity),
    enemyHP:posts.map(()=>2),lastImpact:null,restYaw:[], projectiles:[], breachAt:Infinity,answerAt:-10,retreatAt:Infinity,wallAt:Infinity,gateAt:Infinity,celebrate:0,
    headshots:0,playerKills:0,playerHits:0,bunkersCleared:0,playerTracers:[],lastNearMissAt:-10,nearMissOrigin:null,signaling:false,
    frags:2,grenades:[],blasts:[],marks:[],lastFragAt:-10,lastFragKills:0,
    crouch:0,barrageCharge:0,barrage:null,barragesCalled:0,lastBarrageKills:0
  };
}
const approach={
  wall:[{x:1.5,z:1.5,radius:4,label:'surfName'},{x:-11.5,z:8,radius:3.6,label:'wreckName'}],
  head:[{x:3.8,z:36.4,radius:2.9,label:'riseName'}]
};
export function leadLaunch(s){const lamp=deckPoint(boatPose(fleet[1],s.time,s),.85,1.62,-1.6);
  return {...lamp,label:'leadLaunch'};}
export function objective(s){if(s.phase==='quay'||s.phase==='convoy')return harborTarget(s);return approach[s.phase]?.[s.waypoint]??sectors[s.phase]??null;}
export const shoreGoal=s=>s.veteran?4:2;
export const ridgeGoal=s=>s.veteran?3:2;
export function shoreCount(s){return Math.min(shoreGoal(s),s.defeated.slice(0,12).filter(Number.isFinite).length);}
export function ridgeCount(s){return Math.min(ridgeGoal(s),s.defeated.slice(12,18).filter(Number.isFinite).length);}
export function onObjective(s) {
  const p=objective(s);
  return !!p && Math.hypot(s.x-p.x,s.z-p.z)<p.radius;
}
// The desktop compass has four slots. A full burst plus the resulting
// damage must occupy just one. Ignore shots aimed at other squad members.
export function threatSources(s,capacity){
  const threats=[];
  function add(id,origin,at,life){
    const age=s.time-at;
    if(!origin||age<0||age>=life||threats.some(t=>t.id===id))return;
    threats.push({id,origin,fade:1-age/life});
  }
  for(let i=s.projectiles.length-1;i>=0&&threats.length<capacity;i--){
    const p=s.projectiles[i];
    if(!(p.casualty>=0))add(p.id,p.origin,p.at,2.1);
  }
  for(let i=s.hits.length-1;i>=0&&threats.length<capacity;i--){
    const h=s.hits[i];
    add(h.source,h.origin,h.at,2.4);
  }
  return threats;
}
export function hitAngle(source,x,z,yaw) {
  const delta=Math.atan2(source.x-x,source.z-z)-yaw;
  return Math.atan2(Math.sin(delta),Math.cos(delta));
}
export const hitLife=1.65;
const solidCover=structures.map(p=>({...p,y:beachSurface(p.x,p.z)+p.h/2}));
const strandCover=flotsam.filter(p=>p.kind==='Block'||p.kind==='Debris'||p.kind==='Steel').map(p=>({
  x:p.x,z:p.z,y:beachSurface(p.x,p.z)+p.scale*.56,w:p.scale*1.12,h:p.scale*1.12,d:p.scale*1.12
}));
const wireCover=wirePanels.map(({x,z,width,opens})=>({x,z,w:width,h:1.4,d:.36,y:beachSurface(x,z)+.7,opens}));
export function clearPath(s,a,b){
  if(solidCover.some(p=>intersectsBox(a,b,p)))return false;
  if(strandCover.some(p=>intersectsBox(a,b,p)))return false;
  if(Math.min(a.z,b.z)<=wire.z+.18&&Math.max(a.z,b.z)>=wire.z-.18&&
     wireCover.some(p=>(!p.opens||!Number.isFinite(s.gateAt))&&intersectsBox(a,b,p)))return false;
  if(s.physics?.obstructed?.(a,b))return false;
  for(let i=1;i<12;i++){
    const p=mixPoint(a,b,i/12);
    if(p.y<walkingSurface(p.x,p.z)+.035)return false;
  }
  return true;
}
const bodyPoint=s=>({x:s.x,y:(s.physicalY??walkingSurface(s.x,s.z))+1.23-.42*(s.crouch??0),z:s.z});
export function originOf(a){return a.bunker?{x:a.x,y:a.y+1.24,z:a.z+.12}:{x:a.x+Math.sin(a.yaw)*.42,y:a.y+1.24,z:a.z+Math.cos(a.yaw)*.42};}
export function chargeBarrage(s,amount,events){
  const prev=s.barrageCharge??0;
  const next=clamp(prev+amount,0,100);
  s.barrageCharge=next;
  if(prev<100&&next>=100)events?.push('barrageReady');
}
export function barrageTarget(s,yaw=0,pitch=0){
  const eyeY=(s.physicalY??walkingSurface(s.x,s.z))+1.66-.54*(s.crouch??0);
  const cp=Math.cos(pitch),dx=Math.sin(yaw)*cp,dy=Math.sin(pitch),dz=Math.cos(yaw)*cp;
  let tx=s.x+Math.sin(yaw)*28,tz=s.z+Math.cos(yaw)*28;
  for(let d=10;d<=56;d+=.75){
    const px=s.x+dx*d,py=eyeY+dy*d,pz=s.z+dz*d;
    if(py<=walkingSurface(px,pz)){tx=px;tz=pz;break;}
  }
  tx=clamp(tx,-extent.x+3,extent.x-3);
  tz=clamp(tz,4,48);
  return {x:tx,y:walkingSurface(tx,tz),z:tz};
}
// Only the simulation awards support hits. Both renderers read the same short history.
function damage(s,id,a,head){
  if(Number.isFinite(s.defeated[id]))return false;
  s.enemyHP[id]=head?0:Math.max(0,s.enemyHP[id]-1);
  if(s.enemyHP[id]){
    s.quietUntil[id]=Math.max(s.quietUntil[id],s.time+.26);
    return false;
  }
  noticeLoss(s,id,a);s.restYaw[id]=a.yaw;s.defeated[id]=s.time;
  return true;
}

// Match the two arcade hit zones to the same pose as the WebGL mesh.
export function hitZones(a,i){
  const height=1.67+.065*Math.sin(i*7.7);
  const flex=.98*a.crouch*(1-.82*a.pace);
  const drop=.48*(1-Math.cos(flex))+.045*a.brace;
  const top=a.drawY+height*(.915-drop);
  return {top,bottom:a.bunker?top-.34:a.y+.04,split:top-height*.098,cap:top+height*.105};
}

export function pickGuard(s,eye,yaw,pitch){
  let target=-1,nearMiss=-1,nearest=Infinity,nearDistance=Infinity,head=false,point=null;
  const slope=Math.tan(pitch),sin=Math.sin(yaw),cos=Math.cos(yaw);
  for(let i=0;i<posts.length;i++){
    if(Number.isFinite(s.defeated[i]))continue;
    const a=soldier(s,i,beachSurface);
    if(!a.visible)continue;
    if(a.bunker&&(a.z-eye.z<=.2||Math.abs(eye.x-a.x)>(a.z-eye.z)*1.75))continue;
    const dx=a.x-eye.x,dz=a.drawZ-eye.z,d=dx*sin+dz*cos;
    if(d<.05||d>=nearest)continue;
    const offset=Math.abs(dx*cos-dz*sin);
    if(offset>1.45)continue;
    const y=eye.y+slope*d,zone=hitZones(a,i);
    if(y<zone.bottom||y>zone.cap)continue;
    const high=y>=zone.split;
    const contact={x:a.x,y,z:a.z};
    if(!clearPath(s,eye,contact))continue;
    if(offset>(high?.173:.365)+Math.min(.096,d*.0028)){
      if(d<nearDistance){nearDistance=d;nearMiss=i;}
      continue;
    }
    target=i;nearest=d;head=high;point=contact;
  }
  return {target,head,point,nearMiss};
}

// Fire control runs on the simulation clock. The renderers only read poses
// and the short projectile histories. Positions use the shore frame.
const mate=(s,k)=>s.losses[k]?null:squadAdvance(s,Math.floor(k/seats),k%seats);
const chest=p=>({x:p.x,y:p.y+1.13-.32*p.crouch-.65*(p.low??0),z:p.z});
const muzzle=p=>({x:p.x,y:p.y+1.28-.32*p.crouch,z:p.z});
const guardChest=a=>({x:a.x,y:a.bunker?a.drawY+1.34:a.y+1.09-.24*a.crouch,z:a.z});
function scatter(s,origin,target,accuracy,seed){
  // Stable shot-to-shot variation, independent of render rate or pose reads.
  const wave=Math.sin(seed*12.9898+7.2)*43758.5453;
  const roll=wave-Math.floor(wave);
  if(roll<accuracy)return target;
  const dx=target.x-origin.x,dz=target.z-origin.z;
  const offset=(.59+1.06*roll)*(wave<0?-1:1)/Math.max(.01,Math.hypot(dx,dz));
  for(const sign of [1,-1]){
    const end={x:target.x+sign*dz*offset,y:target.y+.18*Math.sin(seed),z:target.z-sign*dx*offset};
    if(clearPath(s,origin,end))return end;
  }
  return null;
}

// Cover an exposed sprint before the first hit. Look for a firing cue
// or a recent round aimed at the player, not incoming fire at a neighbour.
function playerThreat(s,id){
  if(s.hits.some(h=>h.source===id))return true;
  if(!(s.sprint>.28))return false;
  return (s.burst?.id===id&&s.burst.k<0)||
    (s.windup?.id===id&&!(s.windup.k>=0))||
    s.projectiles.some(p=>p.id===id&&!(p.casualty>=0)&&s.time-p.at<1.15);
}

// A nearby witness can take the return shot while the man under fire ducks.
function callContact(s,k,p,id){
  const first=k-k%3;
  for(let j=first;j<first+3;j++){
    const q=mate(s,j);
    if(q&&Math.hypot(p.x-q.x,p.z-q.z)<14)s.returnAt[j]={id,at:s.time};
  }
}
// The player can direct an existing fire team, never create a free hit.
// Use the reticle first, then a known attacker or another visible threat.
export function canOrder(s){
  return !s.skirmish&&!s.recover&&(['wall','gate','head'].includes(s.phase)||
    s.phase==='convoy'&&s.convoy.defense&&s.convoy.clearAt==null);
}
export function requestCover(s,yaw=0,pitch=0){
  if(!canOrder(s))return null;
  if(s.time<s.coverReady)return 'coverWait';
  if(s.coverOrder)return 'coverPending';
  const eye={...bodyPoint(s),y:(s.physicalY??walkingSurface(s.x,s.z))+1.66-.54*s.crouch};
  let best=-Infinity,id=-1;
  for(let i=0;i<posts.length;i++){
    if((s.phase==='convoy'?(i<18||i>=bunkerStart):(i>=18&&i<bunkerStart))||Number.isFinite(s.defeated[i]))continue;
    const a=soldier(s,i,beachSurface);
    if(!a.active||!a.visible)continue;
    const dst=guardChest(a),d=Math.hypot(dst.x-s.x,dst.z-s.z);
    const error=Math.hypot(hitAngle(dst,s.x,s.z,yaw),Math.atan2(dst.y-eye.y,d)-pitch);
    const seen=error<.82&&(!a.bunker||inBunkerArc(a,s))&&clearPath(s,eye,dst);
    const threat=playerThreat(s,i);
    if(!seen&&!threat)continue;
    const score=(seen&&error<.21?100:0)+(threat?48:0)
      +(s.time-s.firedAt[i]<2.5?9:0)+(a.bunker||a.gun?4:0)-error*20-d*.18;
    if(score>best){best=score;id=i;}
  }
  if(id<0)return 'coverNoTarget';
  s.coverOrder={id,phase:s.phase,until:s.time+3,answered:false};
  s.nextSupport=Math.min(s.nextSupport,s.time);
  return 'coverPending';
}
function support(s,events){
  let call=s.coverOrder;
  if(call&&(s.time>=call.until||s.phase!==call.phase||Number.isFinite(s.defeated[call.id]))){
    if(!call.answered&&call.phase===s.phase)events.push('coverLost');
    call=s.coverOrder=null;
  }
  while(s.coverFire.length&&s.time-s.coverFire[0].at>1)s.coverFire.shift();
  // Bullets travel to the last observed position. A guard can move, drop
  // behind cover or be hit by the player while the tracer is in flight.
  for(const shot of s.coverFire){
    if(shot.processed||s.time-shot.at<shot.duration)continue;
    shot.processed=true;
    const {id,end,origin}=shot,a=soldier(s,id,beachSurface);
    if(!a.visible||Number.isFinite(s.defeated[id])||!clearPath(s,origin,end))continue;
    const zone=hitZones(a,id),d=Math.hypot(a.x-end.x,a.z-end.z);
    const covering=shot.directed||!s.skirmish&&s.phase!=='convoy'&&a.active&&
      s.hits.some(h=>h.source===id&&s.time-h.at<hitLife);
    if(d<.37&&end.y>=zone.bottom&&end.y<=zone.cap){
      if(damage(s,id,a,false)){s.allyKills++;events.push('allyKill');}
    }else if(d<1.35&&s.quietUntil[id]<s.time-.9&&s.windup?.id!==id){
      s.quietUntil[id]=s.time+(covering?1.15:.36);
      if(covering&&s.time-(s.lastCoverAt??-10)>5){
        s.lastCoverAt=s.time;
        events.push(a.gun||a.bunker?'coveredGun':'coveredRifle');
      }
    }
  }
  const quay=s.phase==='convoy'&&s.convoy.task==='guard',ridge=s.phase==='head';
  const pier=quay&&s.convoy.defense;
  // A visible, ducking counterattacker can still be covered while the
  // player fires. Check the actual chest ray again before release.
  const engageable=a=>a.active||(pier&&a.visible&&!Number.isFinite(s.defeated[a.id]));
  const engaged=quay||ridge||s.phase==='wall'||s.phase==='gate';
  const beach=!s.skirmish&&!quay;
  const orders=s.allyCues;
  const cue=orders[0];
  if(cue&&s.time>=cue.at){
    orders.shift();
    const {k,id}=cue,p=mate(s,k),a=soldier(s,id,beachSurface);
    const origin=p&&muzzle(p),target=guardChest(a);
    let end=null;
    if(engaged&&p&&p.low<.28&&p.pace<.87&&!(p.startled>.6)&&s.phase===cue.phase&&engageable(a)&&
        Math.abs(hitAngle(target,p.x,p.z,p.yaw))<.38&&clearPath(s,origin,target)){
      const dist=Math.hypot(target.x-p.x,target.z-p.z);
      const threat=s.time-s.firedAt[id]<2.5||s.windup?.id===id||s.guardAim?.id===id;
      // At long range the bulk of covering fire pins down the ridge.
      const penalty=beach&&s.phase==='wall'&&id>=6?.045:0;
      const chance=clamp((ridge&&id>=12&&id<18?.22:beach?.16:.14)+(threat?.14:0)+(p.support?.035:0)
        -.003*dist-.075*p.pace-(s.veteran?(beach?.023:.04):0)-penalty,beach?.035:.045,.32);
      // Long-range support should suppress the next line while the player
      // crosses the beach. Close fights and the pier keep full accuracy.
      const long=beach&&s.phase==='wall'&&id>=6&&dist>17;
      const crossing=long&&shoreCount(s)>=shoreGoal(s);
      // Lead a running counterattacker from two real sightings, not a
      // future pose. Once fired the tracer cannot follow a change of course.
      let point=target;
      if(pier&&a.pace>.25){
        const dx=target.x-cue.end.x,dz=target.z-cue.end.z;
        const gain=Math.min(.21/Math.max(.1,s.time-cue.start),.61/Math.max(.01,Math.hypot(dx,dz)));
        const estimate={x:target.x+dx*gain,z:target.z+dz*gain,y:target.y};
        if(clearPath(s,origin,estimate))point=estimate;
      }
      end=scatter(s,origin,point,crossing?chance*.28:long?chance*(s.veteran?.82:.53):chance,37*s.allyShots+13*k+id);
    }
    if(end){
      // Only a real shot from a live soldier can light the cover indicator.
      const directed=call?.id===id;
      if(directed&&!call.answered){
        call.answered=true;call.until=s.time+3.5;s.coverReady=s.time+10;
        events.push('coverAnswered');
      }
      const escort=directed||beach&&(cue.escort||playerThreat(s,id));
      if(s.coverFire.length===4)s.coverFire.shift();
      s.coverFire.push({k,id,origin,end,at:s.time,duration:.24,processed:false,escort,directed});
      s.lastSupport[k]=s.time;s.allyShots++;events.push('allyFire');
    }else s.cancelled[k]={...cue,at:s.time};
  }
  if(!engaged||s.time<s.nextSupport||orders.length>=3)return;
  s.nextSupport=s.time+.16;
  const candidates=[];
  for(let id=quay?18:0;id<(quay?bunkerStart:s.skirmish?18:posts.length);id++){
    if(!quay&&id>=18&&id<bunkerStart)continue;
    const a=soldier(s,id,beachSurface);
    if(!engageable(a))continue;
    const covering=beach&&playerThreat(s,id);
    // If the player has already pinned one flank, cover the other.
    const split=pier&&s.lastImpact?.id===id&&s.time-s.lastImpact.at<.8?18:0;
    const danger=(call?.id===id?48:0)-split+(s.burst?.id===id?12:0)+(covering?24:0)+
      (s.windup?.id===id?13:0)+(s.time-s.firedAt[id]<2.5?8:0)+
      (s.guardAim?.id===id?6:0)+(s.enemyHP[id]===1?4:0)+(ridge&&id>=12&&id<18?29:0);
    candidates.push({id,a,covering,end:guardChest(a),priority:danger-(orders.some(c=>c.id===id)?11:0)});
  }
  if(!candidates.length)return;
  // Rotate sections and favour a stationary partner while another crosses.
  // Score cheaply before testing a bounded number of sight lines.
  const choices=[];
  for(let j=0;j<squadSize;j++){
    const k=(s.supportCursor+j)%squadSize;
    if(s.time-s.lastSupport[k]<(beach?1.48:2.35)||s.time-s.cancelled[k]?.at<.38||orders.some(c=>c.k===k))continue;
    const p=mate(s,k);
    if(!p||(!beach&&p.low>.36)||p.pace>.75||p.startled>.44||s.time-p.offRampAt<.4)continue;
    const near=Math.max(0,16-Math.hypot(s.x-p.x,s.z-p.z));
    const flank=orders.some(c=>Math.floor(c.k/3)===Math.floor(k/3));
    const wounded=conserve(s,k);
    if(wounded&&s.responses[k]&&s.time-s.responses[k].at<2.8)continue;
    const escort=beach&&s.sprint>.28&&near>4&&p.pace<.25;
    const bonus=near*.57+(escort?10:0)-(wounded?11:0)+(p.support?10:0)-p.pace*6-(flank?12:0)-.16*j;
    for(const c of candidates){
      const d=Math.hypot(p.x-c.a.x,p.z-c.a.z);
      if(d<1||d>(beach?64:44)||(c.a.bunker&&!inBunkerArc(c.a,p)))continue;
      const turn=hitAngle(c.a,p.x,p.z,p.yaw);
      const intent=s.minds?.friends[k];
      const chosen=intent?.target===c.id&&s.time>=intent.ready;
      const initiative=chosen?(intent.mode==='engage'?17:6):0;
      const score=bonus+initiative+c.priority+(c.covering?near*.82:0)-d*(beach?.35:.54)-Math.abs(turn)*3+(s.returnAt[k]?.id===c.id&&s.time-s.returnAt[k].at<4?16:0);
      choices.push({score,k,id:c.id,p,end:c.end,turn,escort:escort||c.covering});
    }
  }
  choices.sort((a,b)=>b.score-a.score);
  for(let j=0;j<Math.min(choices.length,36);j++){
    const {k,id,p,end,turn,escort}=choices[j];
    if(!clearPath(s,muzzle(p),end))continue;
    const previous=orders.at(-1)?.at??s.coverFire.at(-1)?.at??-Infinity;
    const tracked=s.minds?.friends[k]?.target===id;
    const delayToAim=pier?(tracked?.18:.235):.34;
    const at=Math.max(s.time+delayToAim+(pier?.135:.18)*Math.abs(turn)+(beach?.17*p.low:0),previous+(beach?.215:.30));
    orders.push({k,id,end,start:s.time,at,phase:s.phase,escort});
    // Once the squad reaches the seawall, save fire for threats while
    // the player stays still and no one is engaging them.
    const holding=s.phase==='wall'&&s.waypoint>=2&&s.time-Math.max(s.lastHit,s.flashAt)>4&&s.move<.1;
    const directed=call?.id===id;
    const delay=!beach?.30:directed?.25:holding?.48:s.phase==='wall'&&shoreCount(s)>=shoreGoal(s)?.30:.19;
    s.supportCursor=(k+7)%squadSize;s.nextSupport=s.time+delay+.07*(.5+.5*Math.sin(k*5.43));
    return;
  }
  s.supportCursor=(s.supportCursor+11)%squadSize;
}

function fireAtMate(s,order,events){
  const {id,k}=order,p=mate(s,k),a=soldier(s,id,beachSurface);
  if(!p||p.low>.64||!a.active||order.phase!==s.phase)return;
  const origin=originOf(a),target=chest(p);
  if(Math.abs(hitAngle(target,a.x,a.z,a.yaw))>.35||!clearPath(s,origin,target))return;
  const d=Math.hypot(target.x-a.x,target.z-a.z);
  const shelter=id<18&&!s.skirmish&&s.squadHP[k]===1?.10*p.crouch+(p.cover?.08:0):0;
  const accuracy=clamp((s.veteran?.52:.43)-.005*d-.18*p.pace-.11*p.crouch-(p.cover?.07:0)-shelter,.07,.52);
  const end=scatter(s,origin,target,accuracy,17*s.squadShots+31*id+k);
  if(!end)return;
  s.projectiles.push({id,casualty:k,origin,end,at:s.time,duration:.16+d*.006,processed:false});
  s.firedAt[id]=s.time;s.lookouts[id].follow={...target,until:s.time+(id<18?1.18:.44)};
  s.lastTarget[k]=s.time;s.squadShots++;events.push('squadUnderFire');
}
// Rank live, exposed members of the landing force, rechecking the final
// sight line before firing. Avoid piling multiple shooters on one soldier.
function exposedMate(s,a,origin,mg){
  const pool=[];
  for(let k=0;k<squadSize;k++){
    if(k===s.guardAim?.k||k===s.windup?.k||k===s.burst?.k)continue;
    const p=mate(s,k);
    if(!p||p.low>.55||s.time-p.offRampAt<.6)continue;
    const d=Math.hypot(p.x-a.x,p.z-a.z);
    if(d<1||d>(mg?72:50)||mg&&!inBunkerArc(a,p))continue;
    const turn=Math.abs(hitAngle(p,a.x,a.z,a.yaw));
    if(!a.bunker&&turn>1.85)continue;
    const score=d*.38-(s.minds?.enemies[a.id]?.target===k?8:0)+(a.bunker?0:turn*3)+p.crouch*3+(p.cover?3:0)
      -(s.time-s.lastSupport[k]<2.75?10:0)-(p.aim?3:0)+(s.time-s.lastTarget[k]<2.2?16:0);
    pool.push({k,end:chest(p),score,turn});
  }
  pool.sort((a,b)=>a.score-b.score);
  return pool.slice(0,10).find(t=>clearPath(s,origin,t.end));
}
// A different rifleman can engage the squad during the player's warning.
// A shared cooldown prevents a guard from shooting both targets at once.
function engageSquad(s,events){
  if(s.time<s.nextCrossfire)return;
  const order=s.guardAim;
  if(order){
    s.guardAim=null;s.nextCrossfire=s.time+.16;
    if(s.windup?.id!==order.id)fireAtMate(s,order,events);
    return;
  }
  s.nextCrossfire=s.time+.23;
  if(s.phase==='quay'||s.phase==='convoy'&&s.convoy.task!=='guard')return;
  const troops=[];
  for(let k=0;k<squadSize;k++){
    const p=mate(s,k);
    if(!p||p.low>.55||s.time-p.offRampAt<.6||k===s.windup?.k||k===s.burst?.k)continue;
    troops.push({k,p,point:chest(p)});
  }
  if(!troops.length)return;
  // Scan a few guards per decision, including ones with no sight of the player.
  for(let j=0,checked=0;j<bunkerStart&&checked<5;j++){
    const id=s.guardCursor;
    s.guardCursor=(id+1)%bunkerStart;
    // Allow one player-target scan after recoil so the last rifleman
    // cannot indefinitely preempt his own warning against a visible player.
    const reserve=s.lookouts[id]?.visible&&s.nextVolley<=s.time+.28&&!s.windup;
    const cooldown=reserve?(s.veteran?2.05:2.75):(s.veteran?1.65:2.15);
    if(fieldGun(s,id)||s.windup?.id===id||s.time-s.firedAt[id]<cooldown||!s.lookouts[id])continue;
    const a=soldier(s,id,beachSurface);
    if(!a.active)continue;
    checked++;
    const eye={x:a.x,y:a.y+1.35,z:a.z},choices=[];
    for(const {k,p,point} of troops){
      const d=Math.hypot(p.x-a.x,p.z-a.z),turn=Math.abs(hitAngle(point,a.x,a.z,a.yaw));
      const recent=s.time-s.lastSupport[k]<2.6;
      if(d<1||d>46||turn>1.96&&!recent&&d>7)continue;
      const score=d-(s.minds?.enemies[id]?.target===k?15:0)+(id<18&&s.time-s.lastTarget[k]<2.2?14:0)+turn*4+p.crouch*2+(p.cover?3:0)-(recent?11:0)-(p.aim?4:0);
      choices.push({score,k,point,turn});
    }
    choices.sort((a,b)=>a.score-b.score);
    for(const {k,point,turn} of choices.slice(0,6)){
      if(!clearPath(s,eye,point))continue;
      s.guardAim={id,k,end:point,phase:s.phase,start:s.time};
      s.nextCrossfire=s.time+.32+.16*turn;
      return;
    }
  }
}
// Keep a single readable wind-up. Resolve it against the world again when
// the animation completes, so the player can interrupt or move out of sight.
function guardTurn(s,target,events){
  if(s.time<s.nextVolley)return;
  const hard=s.veteran;
  if(!s.windup){
    let choice=-1,best=-Infinity;
    for(let id=0;id<bunkerStart;id++){
      if(fieldGun(s,id)||s.guardAim?.id===id||s.firedAt[id]+(hard?1.7:2.4)>s.time||s.defeated[id]<=s.time)continue;
      const a=soldier(s,id,beachSurface);
      if(!a.active)continue;
      const origin=originOf(a),d=Math.hypot(origin.x-s.x,origin.z-s.z);
      if(d>55)continue;
      const mind=s.lookouts[id];
      if(!mind?.visible||mind.alertAt>s.time||Math.abs(hitAngle(target,a.x,a.z,a.yaw))>1.84)continue;
      const fresh=Math.min(1,(s.time-s.firedAt[id])/6);
      const score=(s.minds?.enemies[id]?.target===-1?.85:0)+1.45*fresh-d*.042+.68*Math.sin(4.73*id+s.volley*2.35);
      if(score>best&&clearPath(s,origin,target)){choice=id;best=score;}
    }
    if(choice<0){s.nextVolley=s.time+.27;return;}
    const a=soldier(s,choice,beachSurface);
    const other=!s.skirmish&&(choice<18||s.convoy?.defense)?exposedMate(s,a,originOf(a),false):null;
    const recent=s.time-s.lastGuard,playerFired=s.time-s.flashAt<1.3;
    // Do not stack an immediate rifle shot on a burst at the player.
    // A recent shot from the player shortens the diversion, never bypasses cover.
    const diversion=(hard?.68:1.32)-(playerFired?.18:0);
    const sawMate=s.minds?.enemies[choice]?.target===other?.k;
    const switchToMate=other&&((sawMate&&(recent<1.47||s.convoy?.defense&&other.score<2))||s.time-s.lastPlayerBurst<1.35||
      recent<diversion||(recent<1.55&&other.score<2));
    s.windup={id:choice,start:s.time,phase:s.phase,
      ...(switchToMate?{k:other.k,end:other.end}:{})};
    const turn=switchToMate?other.turn:Math.abs(hitAngle(target,a.x,a.z,a.yaw));
    s.nextVolley=s.time+(hard?.28:.42)+Math.max(0,turn-.85)*.08;
    return;
  }
  const order=s.windup,{id,phase}=order;
  s.windup=null;
  if(order.k>=0){
    fireAtMate(s,order,events);
    s.nextVolley=s.time+(hard?.54:.72);
    return;
  }
  const a=soldier(s,id,beachSurface),origin=originOf(a);
  if(phase!==s.phase||!a.active||!clearPath(s,origin,target)){
    s.nextVolley=s.time+.28;return;
  }
  // Pressure ramps up only across consecutive visible turns. A fresh
  // encounter always starts with a warning, including after a regroup.
  const turn=s.volley++,before=s.pressure;
  if(s.time-s.lastGuard>3.6||phase!==s.guardPhase){
    s.pressure=0;s.guardPhase=phase;
    s.anchor={x:s.x,z:s.z};
  }else{
    const held=Math.hypot(s.x-s.anchor.x,s.z-s.anchor.z)<1.35;
    if(!held)s.anchor={x:s.x,z:s.z};
    s.pressure+=(hard?.53:.42)+(held?.12:0);
  }
  const wide=s.pressure<1;
  if(!wide)s.pressure-=1;
  const beat=.5+.5*Math.cos(turn*2.28+id*.49);
  s.nextVolley=s.time+(hard?.63:.87)+.32*beat+(s.phase==='wall'?.08:0);
  const end={...target};
  if(wide){
    // Offset across the screen-space silhouette, even for a side-on
    // approach. A wall blocking both sides must not grant extra pressure.
    const dx=target.x-origin.x,dz=target.z-origin.z;
    const offset=(turn%2?1:-1)*(1.18+.76*beat)/Math.max(.01,Math.hypot(dx,dz));
    for(const sign of [1,-1]){
      end.x=target.x+sign*dz*offset;end.z=target.z-sign*dx*offset;
      if(clearPath(s,origin,end))break;
      if(sign===-1){s.pressure=before;s.nextVolley=s.time+.26;return;}
    }
  }
  const duration=.21+Math.hypot(origin.x-end.x,origin.z-end.z)*.008;
  s.projectiles.push({id,origin,end,at:s.time,duration,processed:false});
  s.lastGuard=s.firedAt[id]=s.time;
  events.push('enemyFire');
}
export function inBunkerArc(a,pt){
  const dz=a.z-pt.z;
  return dz>1.2&&Math.abs(pt.x-a.x)<=dz*1.65;
}
// Interleave the original three casemates with the six open ridge guns.
// One burst budget for the whole line, not nine independent damage timers.
const ridgeLine=[bunkerStart,6,9,bunkerStart+1,7,10,bunkerStart+2,8,11];
function bunkerTurn(s,target,events){
  if(!['wall','gate','head'].includes(s.phase)||s.time<s.nextBurst)return;
  if(!s.burst){
    s.nextBurst=s.time+.45;
    const count=s.skirmish?bunkers.length:ridgeLine.length;
    for(let n=0;n<count;n++){
      const slot=(s.burstIndex+n)%count;
      const id=s.skirmish?bunkerStart+slot:ridgeLine[slot];
      const a=soldier(s,id,beachSurface);
      if(!a.active)continue;
      const origin=originOf(a),other=exposedMate(s,a,origin,true);
      const canTarget=inBunkerArc(a,target)&&clearPath(s,origin,target);
      const gap=s.time-s.lastPlayerBurst;
      const focus=canTarget&&gap>(s.veteran?1.4:1.9)&&(!other||
        gap>(s.time-s.flashAt<1.5?4.6:6.8)&&s.time-s.lastGuard>.68&&
        !s.windup&&s.time>=s.protectedUntil);
      if(!focus&&!other)continue;
      const k=focus?-1:other.k,end=focus?target:other.end;
      s.burst={id,k,end,beat:0,start:s.time};
      s.burstIndex+=n+1;
      if(a.gun){
        s.nextBurst=s.time+.24+.14*Math.abs(hitAngle(end,a.x,a.z,a.yaw));
        return;
      }
      break;
    }
    if(!s.burst)return;
  }
  const b=s.burst,a=soldier(s,b.id,beachSurface),origin=originOf(a);
  if(!a.active||!inBunkerArc(a,b.end)||!clearPath(s,origin,b.end)||
     (!b.beat&&(b.k>=0&&s.losses[b.k]||a.gun&&Math.abs(hitAngle(b.end,a.x,a.z,a.yaw))>.36))){
    s.burst=null;s.nextBurst=s.time+.32;return;
  }
  if(!b.beat){
    if(b.k<0)s.lastPlayerBurst=s.time;
    else s.lastTarget[b.k]=s.time;
    if(a.gun)s.lookouts[b.id].follow={...b.end,until:s.time+1.05};
    events.push('bunkerFire');
  }
  // A burst used to place its damaging round exactly on every stationary
  // ally, regardless of range, stance and cover. Resolve the actual miss
  // at the original aim point. Do not home in after the target has moved.
  let end={...b.end,x:b.end.x+[-1.25,-.7,0,.85][b.beat]};
  if(b.beat===2&&b.k>=0&&!s.skirmish){
    const p=mate(s,b.k);
    if(p){
      const d=Math.hypot(origin.x-end.x,origin.z-end.z);
      const tucked=conserve(s,b.k)?.21*p.crouch:0;
      const accuracy=clamp((s.veteran?.78:.60)-.006*d-.16*p.crouch-(p.cover?.14:0)-.11*p.pace-tucked,tucked?.12:.16,.72);
      end=scatter(s,origin,end,accuracy,73*s.burstIndex+13*b.k+b.id);
    }else end=null;
  }
  if(end&&inBunkerArc(a,end)&&clearPath(s,origin,end)){
    if(b.beat)events.push('bunkerEcho');
    s.projectiles.push({id:b.id,origin,end,at:s.time,duration:.28,burst:true,
      casualty:b.k,processed:b.beat!==2});
    s.firedAt[b.id]=s.time;
  }
  s.nextBurst=s.time+.09;
  if(++b.beat===4){s.burst=null;s.nextBurst=s.time+(s.veteran?.56:.88);}
}
function battle(s,input,events){
  const target=bodyPoint(s);
  initiative(s,mate,clearPath,target);
  support(s,events);
  engageSquad(s,events);
  guardTurn(s,target,events);
  bunkerTurn(s,target,events);
  for(const p of s.projectiles){
    if(p.processed)continue;
    if(p.casualty>=0){
      if(s.time-p.at<p.duration)continue;
      p.processed=true;
      const k=p.casualty,man=squadAdvance(s,Math.floor(k/seats),k%seats);
      if(!man||s.losses[k]||!clearPath(s,p.origin,p.end))continue;
      const miss=Math.hypot(man.x-p.end.x,man.z-p.end.z);
      if(miss<2.2){
        if(s.skirmish||s.phase==='convoy'&&!s.convoy.defense)s.returnAt[k]={id:p.id,at:s.time};
        else callContact(s,k,man,p.id);
      }
      if(miss>(p.burst?.72:.43)||Math.abs(chest(man).y-p.end.y)>.45)continue;
      s.squadHits++;
      if(--s.squadHP[k]>0){
        // A wounded soldier gets low while partners take over the return shot.
        const duck=!s.skirmish&&(s.phase!=='convoy'||s.convoy.defense);
        s.responses[k]={x:p.origin.x,z:p.origin.z,at:s.time,strength:.86,watch:!duck,hold:duck?1.22:.29};
        continue;
      }
      const {x,y,z,yaw,phase}=man;
      s.losses[k]={x,y,z,yaw,phase,at:s.time,brace:0,head:0,crouch:0};
      reactNearby(s,{x,y,z},k);
      s.lost++;if(s.lost===3||s.lost===9)events.push(s.lost===3?'rollCall':'fewLeft');
      continue;
    }
    const u=Math.min(1,(s.time-p.at)/p.duration),from=mixPoint(p.origin,p.end,p.progress??0),to=mixPoint(p.origin,p.end,u);
    p.progress=u;
    const connects=intersectsBox(from,to,{...target,w:.68,h:1.05,d:.68});
    if(!connects){
      p.processed=u>=1;
      if(p.processed){
        const abx=p.end.x-p.origin.x,aby=p.end.y-p.origin.y,abz=p.end.z-p.origin.z;
        const len2=abx*abx+aby*aby+abz*abz;
        const proj=len2>1e-6?clamp(((target.x-p.origin.x)*abx+(target.y-p.origin.y)*aby+(target.z-p.origin.z)*abz)/len2,0,1):0;
        const cx=p.origin.x+abx*proj-target.x,cy=p.origin.y+aby*proj-target.y,cz=p.origin.z+abz*proj-target.z;
        if(Math.hypot(cx,cy,cz)<2.35&&s.time-(s.lastNearMissAt??-10)>.55&&clearPath(s,p.origin,target)){
          s.lastNearMissAt=s.time;s.nearMissOrigin=p.origin;events.push('nearMiss');
        }
      }
      continue;
    }
    p.processed=true;
    if(s.time<s.protectedUntil||!clearPath(s,p.origin,target))continue;
    const amount=Math.min(s.health,(p.burst?8:14)*(input.steady?.5:1)*(1-.25*(s.crouch??0)));
    s.lastHit=s.time;s.health=Math.max(0,s.health-amount);s.shake=input.steady?.2:.37;
    s.hits.push({at:s.time,origin:p.origin,source:p.id,x:s.x,z:s.z,amount});events.push('incoming');
    reactNearby(s,s,-1);
    if(s.health===0){s.minds=null;s.coverOrder=null;s.coverReady=0;s.allyCues.length=s.cancelled.length=0;s.guardAim=null;s.windup=s.burst=null;s.lastGuard=-Infinity;s.recover=2.35;s.regroups++;s.projectiles.length=s.coverFire.length=0;events.push('regroup');break;}
  }
  while(s.projectiles.length&&s.time-s.projectiles[0].at>1.3)s.projectiles.shift();
}
function movePlayer(s,dx,dz,dt,jump) {
  const next={x:clamp(s.x+dx,-extent.x,extent.x),z:clamp(s.z+dz,extent.back,extent.front)};
  constrainWire(s,next);
  const {x,z}=next;
  if(s.physics) s.physics.move(s,x-s.x,z-s.z,dt,jump);
  else{
    const here=walkingSurface(s.x,s.z),target=walkingSurface(x,z);
    const gateClosed=s.time-s.gateAt<=.8&&Math.abs(x-pier.x)<pier.width/2+.2&&Math.abs(z-gateZ)<.38;
    const solid=structures.some(p=>Math.abs(x-p.x)<p.w/2+.22&&Math.abs(z-p.z)<p.d/2+.22);
    if(target-here<.36&&!gateClosed&&!solid){s.x=x;s.z=z;}
    if(jump&&s.grounded)s.jumpSpeed=4.8;
    s.jumpSpeed-=12*dt;s.jumpHeight=Math.max(0,s.jumpHeight+s.jumpSpeed*dt);
    s.grounded=s.jumpHeight===0;if(s.grounded)s.jumpSpeed=0;
    s.physicalY=walkingSurface(s.x,s.z)+s.jumpHeight;
  }
}
function capture(s,events) {
  s.waypoint=0;s.secured++;s.control=0;s.health=Math.min(100,s.health+28);
  if(s.phase==='wall'){
    s.wallAt=s.time;s.checkpoint={x:-5.8,z:16};s.phase='gate';events.push('wallTaken');
  }else if(s.phase==='gate'){
    s.checkpoint={x:3.6,z:28.1};s.gateAt=s.time;s.phase='head';events.push('gateTaken');
  }else{
    s.phase='quay';s.minds=null;s.coverOrder=null;s.allyCues.length=0;s.guardAim=s.windup=null;s.retreatAt=s.time;s.burst=null;s.checkpoint={x:s.x,z:s.z};s.hits.length=s.projectiles.length=0;events.push('colorsUp');
  }
}
export function spreadCone(s){
  const moveComp=Math.max(0,(s.moveSpread??0)-.03);
  const sprayComp=Math.max(0,(s.shotBloom??0)-.16)*.75;
  const eff=clamp((moveComp+sprayComp)*(1-.94*(s.aim??0))*(1-.42*(s.crouch??0)),0,1);
  const maxRad=s.kit.id==='swift'?.064:s.kit.id==='frost'?.094:.076;
  return eff*maxRad*(1+.34*(s.sprint??0));
}
export function step(s,dt,input) {
  if(s.recover||['boat','won','done'].includes(s.phase))s.sprint=0;
  if(s.phase==='done')return [];
  s.time+=dt;
  const events=[];
  const deadline=(s.drillStart??0)+900;
  if(!s.skirmish&&s.time>=deadline){
    s.time=deadline;s.expired=s.phase!=='won';s.phase='done';return ['complete'];
  }
  s.shake=Math.max(0,s.shake-dt*1.18);
  if(!s.boats||s.time<crossingSeconds+8)s.physics?.floatBoats(s,dt);
  if(s.phase==='won'){
    s.celebrate-=dt;
    if(s.celebrate<=0){s.phase='done';events.push('complete');}
    return events;
  }
  while(s.playerTracers?.length&&s.time-s.playerTracers[0].at>.35)s.playerTracers.shift();
  while(s.hits.length&&s.time-s.hits[0].at>=hitLife)s.hits.shift();
  while(s.blasts?.length&&s.time-s.blasts[0].at>3.3)s.blasts.shift();
  if(s.phase==='boat'||s.recover>0)updateLookouts(s,dt,beachSurface,null,null);
  if(s.recover>0){
    s.signaling=false;
    s.recover=Math.max(0,s.recover-dt);
    if(s.recover===0){
      Object.assign(s,s.checkpoint);s.physicalY=walkingSurface(s.x,s.z);
      s.jumpHeight=s.jumpSpeed=s.reloadUntil=s.aim=s.moveSpread=s.shotBloom=s.spread=s.crouch=0;s.ammo=s.kit.capacity;s.grounded=true;
      s.barrage=null;
      if(s.grenades)s.grenades.length=0;
      s.physics?.regroup(s);s.health=100;protectSpawn(s);s.nextVolley=s.time+5;s.hits.length=0;
      s.nextBurst=s.time+4;
      events.push('backIn');
    }
    advanceSquad(s);
    return events;
  }
  s.signaling=Boolean(input.act&&(s.phase==='boat'||(s.phase==='gate'&&onObjective(s)&&!Number.isFinite(s.breachAt))||(s.phase==='convoy'&&['reply','buoy','light','trim','guide'].includes(s.convoy?.task))));
  if(s.phase==='boat'){
    s.moveSpread=s.shotBloom=s.spread=s.crouch=0;
    const eye=passengerEye(s,false);s.x=eye.x;s.z=eye.z;
    advanceSquad(s);
    if(s.time>=2.5&&!s.leadReplied){
      const target=leadLaunch(s);
      const range=Math.hypot(target.x-s.x,target.z-s.z);
      const tilt=Math.atan2(target.y-eye.y,range);
      const aligned=Math.abs(hitAngle(target,s.x,s.z,input.yaw??0))<.36&&Math.abs((input.pitch??0)-tilt)<.28;
      s.leadAligned=aligned;
      s.leadLock=input.act&&aligned?Math.min(1,s.leadLock+dt/.5):0;
      if(s.leadLock>=1){s.leadReplied=true;s.flareCharge=true;events.push('leadReply');}
    }
    if(s.time>=boatSeconds){
      s.phase='wall';protectSpawn(s);s.checkpoint={x:s.x,z:s.z};s.nextVolley=s.time+3.2;s.nextBurst=s.time+1.2;events.push('landing');
    }
    return events;
  }
  if(input.flare&&s.flareCharge){
    s.flareCharge=false;s.flareAt=s.time;
    // Project the pool of light along the view, including seaward pier views.
    const range=s.phase==='wall'&&s.z<10?29:16;
    s.flareX=s.x+Math.sin(input.yaw??0)*range;
    s.flareZ=s.z+Math.cos(input.yaw??0)*range;
    events.push('lightUp');
  }
  if(input.barrage&&(s.barrageCharge??0)>=100&&!s.barrage){
    const tgt=barrageTarget(s,input.yaw??0,input.pitch??0);
    s.barrageCharge=0;s.barragesCalled=(s.barragesCalled??0)+1;
    const offs=[[-3.4,-1.8,1.15],[3.2,1.1,1.58],[.3,3.3,2.02]];
    s.barrage={
      x:tgt.x,y:tgt.y,z:tgt.z,calledAt:s.time,
      shells:offs.map(([ox,oz,delay])=>{
        const sx=clamp(tgt.x+ox,-extent.x+1.5,extent.x-1.5);
        const sz=clamp(tgt.z+oz,2,50);
        return {x:sx,y:walkingSurface(sx,sz),z:sz,at:s.time+delay,whistled:false,hit:false};
      })
    };
    events.push('barrageCalled');
  }
  if(s.barrage){
    for(const shell of s.barrage.shells){
      if(!shell.whistled&&s.time>=shell.at-.48){shell.whistled=true;events.push('barrageWhistle');}
      if(!shell.hit&&s.time>=shell.at){
        shell.hit=true;
        addBlast(s,shell,true);
        events.push('barrageImpact');
        let bKills=0;
        for(let i=0;i<posts.length;i++){
          if(Number.isFinite(s.defeated[i]))continue;
          const a=soldier(s,i,beachSurface);
          if(!a.visible)continue;
          const dist=Math.hypot(a.x-shell.x,(a.drawZ??a.z)-shell.z,(a.y+1.0)-shell.y);
          if(dist<=(a.bunker?10.5:9.5)){
            if(damage(s,i,a,true)){
              bKills++;s.playerKills=(s.playerKills??0)+1;
              if(i>=bunkerStart){s.bunkersCleared=(s.bunkersCleared??0)+1;events.push('bunkerCleared');}
            }
          }
        }
        if(bKills>0){
          s.lastBarrageKills=bKills;
          s.lastImpact={x:shell.x,y:shell.y+1.2,z:shell.z,head:bKills>=2,defeated:true,at:s.time};
          events.push('barrageKill');
        }
        const pd=Math.hypot(s.x-shell.x,s.z-shell.z);
        if(pd<36)s.shake=Math.max(s.shake,Math.min(.78,1.85/(1+pd*.18)));
      }
    }
    if(s.time>s.barrage.calledAt+3.1)s.barrage=null;
  }
  if(input.frag&&(s.frags??0)>0&&s.time-(s.lastFragAt??-10)>.7){
    s.frags--;s.lastFragAt=s.time;
    const eyeY=(s.physicalY??walkingSurface(s.x,s.z))+1.52;
    const yaw=input.yaw??0,pitch=clamp((input.pitch??0)+.24,-.45,1.05);
    const cp=Math.cos(pitch),spd=16.5;
    s.grenades??=[];
    s.grenades.push({x:s.x+Math.sin(yaw)*.45,y:eyeY,z:s.z+Math.cos(yaw)*.45,
      vx:Math.sin(yaw)*cp*spd,vy:Math.sin(pitch)*spd,vz:Math.cos(yaw)*cp*spd,
      at:s.time,detonateAt:s.time+1.55,bounces:0});
    events.push('fragThrow');
  }
  if(s.grenades?.length){
    const next=[];
    for(const g of s.grenades){
      // Keep a short history for the two renderers, even on slow frames.
      if(!s.reducedMotion){
        const tail=g.tail??=[],at=s.time-dt;
        if(!tail.length||at-tail.at(-1).at>=.018){
          const point=tail.length<12?{}:tail.shift();
          point.x=g.x;point.y=g.y;point.z=g.z;point.at=at;tail.push(point);
        }
      }
      g.vy-=14.5*dt;
      let nx=clamp(g.x+g.vx*dt,-extent.x,extent.x),nz=clamp(g.z+g.vz*dt,extent.back,extent.front);
      if(Math.abs(nx)===extent.x){g.vx*=-.55;nx=g.x;}
      if(nz===extent.back||nz===extent.front){g.vz*=-.55;nz=g.z;}
      for(const p of structures){
        const top=beachSurface(p.x,p.z)+p.h;
        if(g.y<top&&Math.abs(nx-p.x)<p.w/2+.12&&Math.abs(nz-p.z)<p.d/2+.12){
          if(Math.abs(g.x-p.x)>=p.w/2+.12)g.vx*=-.55;else g.vz*=-.55;
          nx=g.x;nz=g.z;break;
        }
      }
      g.x=nx;g.z=nz;g.y+=g.vy*dt;
      const floor=Math.max(.08,walkingSurface(g.x,g.z)+.08);
      if(g.y<=floor){
        g.y=floor;
        if(g.vy<-1.15){
          g.bounces++;events.push('fragBounce');
          g.contact={x:g.x,y:g.y,z:g.z,at:s.time,water:g.z<0&&deckHeight(g.x,g.z)===null};
        }
        g.vy=Math.abs(g.vy)>.6?-g.vy*.38:0;
        g.vx*=.62;g.vz*=.62;
      }
      if(s.time>=g.detonateAt){
        addBlast(s,g);
        events.push('fragBoom');
        let fragKills=0;
        for(let i=0;i<posts.length;i++){
          if(Number.isFinite(s.defeated[i]))continue;
          const a=soldier(s,i,beachSurface);
          if(!a.visible)continue;
          const dist=Math.hypot(a.x-g.x,(a.drawZ??a.z)-g.z,(a.y+1.0)-g.y);
          if(dist<=(a.bunker?7.6:6.8)){
            if(damage(s,i,a,true)){
              fragKills++;s.playerKills=(s.playerKills??0)+1;
              if(i>=bunkerStart){s.bunkersCleared=(s.bunkersCleared??0)+1;events.push('bunkerCleared');}
            }
          }
        }
        if(fragKills>0){
          s.lastFragKills=fragKills;
          s.lastImpact={x:g.x,y:g.y+1,z:g.z,head:fragKills>=2,defeated:true,at:s.time};
          if(!s.barrage)chargeBarrage(s,Math.min(75,fragKills*30),events);
          events.push('fragKill');
        }
        const pd=Math.hypot(s.x-g.x,s.z-g.z);
        if(pd<24)s.shake=Math.max(s.shake,Math.min(.62,1.35/(1+pd*.24)));
      }else next.push(g);
    }
    s.grenades=next;
  }
  const water=s.z<0&&deckHeight(s.x,s.z)===null;
  if(s.reloadUntil&&s.time>=s.reloadUntil){s.ammo=s.kit.capacity;s.reloadUntil=0;}
  if(!s.reloadUntil&&s.ammo<s.kit.capacity&&(input.reload||(!s.ammo&&input.fire))){s.reloadUntil=s.time+s.kit.refill;events.push('refillStart');}
  s.aim+=((input.aim&&!s.reloadUntil?1:0)-s.aim)*(1-Math.exp(-dt*16));
  const wantCrouch=!input.jump&&Boolean(input.crouch)&&s.grounded;
  s.crouch=clamp((s.crouch??0)+((wantCrouch?1:0)-(s.crouch??0))*(1-Math.exp(-dt*12)),0,1);
  s.move=Math.min(1,Math.hypot(input.x,input.z));
  const running=input.sprint&&s.move>.75&&!input.steady&&!input.aim&&!input.crouch;
  s.sprint+=((running?1:0)-s.sprint)*(1-Math.exp(-dt*(running?9:15)));
  const speed=(input.steady||input.aim?2.4:4.15+1.1*s.sprint)*(water?.74:1)*(1-.34*s.crouch);
  movePlayer(s,input.x*speed*dt,input.z*speed*dt,dt,input.jump);
  if(!s.grounded)s.crouch=clamp((s.crouch??0)-dt*8,0,1);
  const moveTarget=clamp(((s.move*(.78+.22*s.sprint)*(input.steady?.52:1))+(s.grounded?0:.45))*(1-.90*s.aim)*(1-.42*s.crouch),0,1);
  const moveRate=moveTarget>s.moveSpread?9.2:(s.aim>.35?14:input.steady?9.5:6.8);
  s.moveSpread+=(moveTarget-s.moveSpread)*(1-Math.exp(-dt*moveRate));
  s.shotBloom*=Math.exp(-dt*5.2);
  s.spread=clamp(s.moveSpread+s.shotBloom,0,1);
  if(input.fire&&!s.reloadUntil&&s.ammo>0&&s.time-s.flashAt>=s.kit.interval-1e-8){
    s.ammo--;
    s.flashAt=s.time;s.shots++;events.push('returnFire');
    if(!s.ammo)events.push('emptyChime');
    const eye={...bodyPoint(s),y:(s.physicalY??walkingSurface(s.x,s.z))+1.66-.54*(s.crouch??0)};
    const yaw=input.yaw??0,pitch=input.pitch??0;
    const cone=spreadCone(s);
    let shotYaw=yaw,shotPitch=pitch;
    if(cone>1e-5){
      const h1=Math.sin(s.shots*127.1+s.time*311.7+1.37)*43758.5453;
      const h2=Math.sin(s.shots*269.5+s.time*183.3+4.91)*43758.5453;
      const u1=h1-Math.floor(h1),u2=h2-Math.floor(h2);
      const r=cone*(.28+.72*Math.sqrt(u1)),ang=u2*Math.PI*2;
      shotYaw=yaw+Math.cos(ang)*r;
      shotPitch=clamp(pitch+Math.sin(ang)*r,-1.16,1.12);
    }
    s.lastShotDir={yaw:shotYaw,pitch:shotPitch,cone};
    const {target,head,point,nearMiss}=pickGuard(s,eye,shotYaw,shotPitch);
    const cosP=Math.cos(shotPitch),dir={x:Math.sin(shotYaw)*cosP,y:Math.sin(shotPitch),z:Math.cos(shotYaw)*cosP};
    const rx=Math.cos(shotYaw),rz=-Math.sin(shotYaw),hip=1-s.aim;
    const muzzleOrigin={x:eye.x+rx*(.16*hip)+dir.x*.62,y:eye.y-.09*hip-.02*s.aim+dir.y*.62,z:eye.z+rz*(.16*hip)+dir.z*.62};
    const tracerEnd=point??{x:eye.x+dir.x*48,y:eye.y+dir.y*48,z:eye.z+dir.z*48};
    const dist=Math.hypot(tracerEnd.x-muzzleOrigin.x,tracerEnd.y-muzzleOrigin.y,tracerEnd.z-muzzleOrigin.z);
    s.playerTracers??=[];
    s.playerTracers.push({origin:muzzleOrigin,end:tracerEnd,at:s.time,duration:Math.min(.22,.06+dist*.0022),color:s.kit.color,head});
    if(s.playerTracers.length>6)s.playerTracers.shift();
    if(target>=0){
      const defeated=damage(s,target,soldier(s,target,beachSurface),head);
      s.lastImpact={...point,id:target,head,defeated,at:s.time,hp:s.enemyHP[target]};
      s.answerAt=s.time;
      s.playerHits=(s.playerHits??0)+1;
      if(head)s.headshots=(s.headshots??0)+1;
      if(defeated){
        s.playerKills=(s.playerKills??0)+1;
        if(target>=bunkerStart){s.bunkersCleared=(s.bunkersCleared??0)+1;events.push('bunkerCleared');}
        if(!s.barrage)chargeBarrage(s,target>=bunkerStart?55:head?50:35,events);
      }
      events.push(head?'headHit':defeated?'finishHit':'bodyHit');
    }
    else if(nearMiss>=0)s.quietUntil[nearMiss]=s.time+(s.veteran?1.23:1.9);
    const kick=s.kit.id==='swift'?.14:s.kit.id==='frost'?.22:.18;
    s.shotBloom=Math.min(.48,s.shotBloom+kick*(1-.72*s.aim)*(1-.28*s.crouch));
    s.spread=clamp(s.moveSpread+s.shotBloom,0,1);
  }
  advanceSquad(s);
  updateLookouts(s,dt,beachSurface,clearPath,bodyPoint(s));
  battle(s,input,events);
  if(s.recover)return events;
  if(s.phase==='gate'&&Number.isFinite(s.breachAt)){
    if(s.time>=s.breachAt)capture(s,events);
    return events;
  }
  if(s.health<75&&s.time-s.lastHit>(s.veteran?8:6))s.health=Math.min(75,s.health+dt*(input.steady?4:2));
  if(s.phase==='quay'){
    if(!s.onRamp&&(s.z<=18||Math.hypot(s.x-20,s.z-19.4)<3.1)){
      s.onRamp=true;events.push('pierCall');
    }
    if(s.onRamp&&onObjective(s)){openConvoy(s);events.push('convoyStart');}
    return events;
  }
  if(s.phase==='convoy'){advanceConvoy(s,dt,input,events);return events;}
  if(s.skirmish)return events;
  const current=objective(s);
  if(current&&onObjective(s)&&!current.seconds){
    s.waypoint++;
    if(current.label==='surfName')s.checkpoint={x:current.x,z:current.z};
    if(current.label==='wreckName'&&!s.supplied){
      // Save behind the hull, regardless of which side the player touched.
      s.checkpoint={x:-14.7,z:7.65};
      s.supplied=true;s.flareCharge=true;s.frags=Math.min(3,(s.frags??0)+1);
      s.ammo=s.kit.capacity;s.health=Math.min(100,s.health+30);s.reloadUntil=0;
      events.push('resupply');chargeBarrage(s,40,events);
    }
    else events.push(current.label==='surfName'?(s.leadReplied?'ellisSurf':'lostSurf'):'ridgeCall');
    return events;
  }
  if(s.phase==='wall'&&shoreCount(s)<shoreGoal(s))return events;
  if(s.phase==='head'&&ridgeCount(s)<ridgeGoal(s))return events;
  if(s.phase!=='gate'&&onObjective(s)){capture(s,events);return events;}
  if(onObjective(s)&&(s.phase!=='gate'||input.act)){
    s.control=Math.min(1,s.control+dt/current.seconds);
    if(s.control>=1){if(s.phase==='gate'){s.breachAt=s.time+5;events.push('countdown');}else capture(s,events);}
  }
  return events;
}
export function project(point,camera,width,height){
  const x=point.x-camera.x,y=point.y-camera.y,z=point.z-camera.z;
  const pitch=camera.pitch+(camera.deckPitch??0),roll=camera.roll??0;
  const sin=Math.sin(camera.yaw),cos=Math.cos(camera.yaw),p=Math.sin(pitch),q=Math.cos(pitch);
  const flat=x*sin+z*cos,right=x*cos-z*sin,up=y*q-flat*p;
  const depth=flat*q+y*p;
  if(depth<.17)return null;
  const scale=height*.5/Math.tan(camera.fov*Math.PI/360);
  const cr=Math.cos(roll),sr=Math.sin(roll);
  return {x:width*.5+(right*cr+up*sr)*scale/depth,y:height*.5-(up*cr-right*sr)*scale/depth,depth,scale:scale/depth};
}
