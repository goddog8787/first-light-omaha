// Fictional harbour signal stations. Each incoming craft is a moving mission actor.
export const shoreRadio={x:20,z:4,radius:3.2,label:'quayRadio'};
export const passages=[
  {name:'mailBoat',startX:2,berthX:11.3,berthZ:-30,lightZ:-4,seconds:42,first:18,guards:1,color:0xe6a23e},
  {name:'cableBoat',startX:58,berthX:27.1,berthZ:-19,lightZ:4,seconds:52,first:19,guards:2,color:0x7cc9d4},
  {name:'supplyBoat',startX:-26,berthX:10.4,berthZ:-17,lightZ:-13,seconds:61,first:21,guards:3,color:0xeba18a}
];
export function vessel(s,index=s.convoy.index){
  const leg=passages[index],p=index<s.convoy.index?1:s.convoy.progress;
  const z0=s.classicHarbor?-108-index*10:-75-index*8,z=z0+(leg.berthZ-z0)*p;
  const curve=(index%2?10:-8)*Math.sin(Math.PI*p);
  const x=leg.startX+(leg.berthX-leg.startX)*p+curve;
  const dx=leg.berthX-leg.startX+(index%2?10:-8)*Math.PI*Math.cos(Math.PI*p);
  return {x,z,y:1.9,yaw:Math.atan2(dx,leg.berthZ-z0),label:leg.name};
}
export function activeLamp(c){
  return c.task==='trim'?passages[(c.index+1)%passages.length]:passages[c.index];
}
export const reel={x:20,z:-16,radius:2.7,label:'reel'};
export const buoys=[{x:38,z:-42,y:1.8,label:'blueBuoy'},{x:-9,z:-35,y:1.8,label:'amberBuoy'}];
export function harborTarget(s){
  if(s.phase==='quay')return !s.onRamp&&s.z>18?{x:20,z:19.4,radius:3.1,label:'pierRamp'}:shoreRadio;
  if(s.convoy.task==='pickup')return reel;
  if(s.convoy.task==='connect')return shoreRadio;
  if(s.convoy.task==='buoy')return buoys[s.convoy.buoy];
  const c=s.convoy;
  if(c.task==='light'||c.task==='trim')return {x:20,z:activeLamp(c).lightZ,radius:3,label:'signalLantern'};
  return vessel(s);
}
export function quayGuard(s,i){
  if(s.phase!=='convoy')return false;
  const c=s.convoy,leg=passages[c.index];
  if(c.defense){
    const at=assaultEntry(s,i);
    return at!=null&&s.time>=at&&s.phase==='convoy';
  }
  if(c.task!=='guard')return false;
  return i>=leg.first&&i<leg.first+activeCount(c);
}
function activeCount(c){return c.index===2&&!c.counter?1:passages[c.index].guards;}
export function guardsLeft(s){
  if(s.convoy.defense)return s.convoy.entries.reduce((n,[id])=>n+Number(!Number.isFinite(s.defeated[id])),0);
  const leg=passages[s.convoy.index];
  return s.defeated.slice(leg.first,leg.first+activeCount(s.convoy)).filter(v=>!Number.isFinite(v)).length;
}
export function openConvoy(s){
  s.phase='convoy';s.convoy={index:0,progress:0,task:'reply',lock:0,guiding:false,buoy:0,cable:0,clean:0,beamTime:0,guideTime:0,boost:0};
  s.checkpoint={x:shoreRadio.x,z:shoreRadio.z};s.health=100;s.ammo=s.kit.capacity;s.reloadUntil=0;
}
// One signal, then Ellis takes over the lamps. Six reusable infantry slots
// enter from separate lanes. The boats continue moving while the player fights.
const attacks=[
  [[18,0],[20,.38],[23,5.2]],
  [[19,0],[22,.35],[21,5.5],[18,6.1]],
  [[20,0],[19,.32],[23,5],[22,5.53],[18,10.9],[21,11.5]]
];
const duration=[10,13,16];

// Push the next group up only if the current one has actually gone down.
// Keep the group's formation, and never retime a live soldier or a body.
function closeGap(s){
  const c=s.convoy;
  let next=-1;
  for(let j=0;j<c.entries.length;j++){
    const [id,at]=c.entries[j];
    if(c.start+at>s.time){next=j;break;}
    if(!Number.isFinite(s.defeated[id]))return;
  }
  if(next<=0||next===c.movedGroup)return;
  const delay=Math.max(1.15,Math.min(2,s.reloadUntil-s.time+.35));
  const shift=c.start+c.entries[next][1]-s.time-delay;
  if(shift<=0)return;
  c.movedGroup=next;
  for(let j=next;j<c.entries.length;j++)c.entries[j][1]-=shift;
}
export function startPierDrill(s){
  // Start on the deck, after the wire has been opened. Use the same
  // cast, sight lines, physics and damage as the main campaign.
  s.time=90;s.wallAt=41;s.gateAt=55;s.retreatAt=67;s.breachAt=55;
  s.classicHarbor=false;s.secured=3;s.onRamp=true;s.supplied=true;
  s.x=20;s.z=6.3;s.waypoint=0;s.frags=3;s.barrageCharge=100;
  openConvoy(s);
  s.drillStart=s.time;s.protectedUntil=s.time+3.5;
  beginAttack(s);
  // Look west and get bearings before the first contact.
  s.convoy.start+=2.5;
  s.convoy.log[0].start=s.convoy.start;
  s.nextVolley+=2.5;s.nextCrossfire+=2.5;s.nextSupport+=2.5;
}
function beginAttack(s){
  const c=s.convoy;
  c.defense=true;c.task='guard';c.guiding=c.aligned=false;c.lock=0;
  c.start=s.time;c.entries=attacks[c.index].map(pair=>pair.slice());
  c.clearAt=null;c.movedGroup=-1;
  c.log??=[];
  c.log.push({start:s.time,kills:s.playerKills,support:s.allyKills,shots:s.allyShots});
  c.baseline=s.playerKills;
  // Keep ammo, deaths and wounds of the landing party. A new wave gets
  // fresh defenders, never an old projectile, old deflection or a stale lock.
  s.windup=s.guardAim=s.coverOrder=null;
  s.allyCues.length=s.coverFire.length=s.projectiles.length=s.returnAt.length=0;
  for(let id=18;id<24;id++){
    s.defeated[id]=Infinity;s.firedAt[id]=-20;s.quietUntil[id]=0;
    s.lookouts[id]=undefined;s.enemyHP[id]=2;s.restYaw[id]=undefined;
  }
  if(s.minds){
    s.minds.enemies.fill(undefined,18,24);
    s.minds.friends.fill(undefined);
  }
  s.nextVolley=s.time+.93;s.nextCrossfire=s.time+.22;s.nextSupport=s.time+.08;
  s.flareCharge=true;
}
export function assaultEntry(s,id){
  const c=s.convoy;
  if(!c?.defense||c.task!=='guard')return null;
  const entry=c.entries.find(([i])=>id===i);
  return entry?c.start+entry[1]:null;
}
function defend(s,dt,events){
  const c=s.convoy,left=guardsLeft(s);
  if(s.time<c.start)return;
  if(left)closeGap(s);
  if(left===0&&c.clearAt==null){
    const log=c.log[c.index];
    log.seconds=s.time-log.start;log.kills=s.playerKills-log.kills;
    log.support=s.allyKills-log.support;log.shots=s.allyShots-log.shots;
    c.clearAt=s.time;
    s.coverOrder=null;s.allyCues.length=0;
    events.push('pierHeld');
  }
  // If a wave is cleared early, speed up the final approach. If it takes
  // longer, hold outside the berth until the last defender goes down.
  const speed=left?1/duration[c.index]:Math.max(1/duration[c.index],(1-c.progress)/Math.max(.05,2.5-(s.time-c.clearAt)));
  c.progress=Math.min(left?.93:1,c.progress+dt*speed);
  if(c.index===1)c.cable=c.progress;
  if(left||c.progress<1||s.time-c.clearAt<2.2)return;
  if(s.playerKills>c.baseline)c.clean++;
  s.delivered++;
  s.health=Math.min(100,s.health+20);
  if(s.delivered===3){
    s.phase='won';s.celebrate=3.5;s.hits.length=s.projectiles.length=0;
    events.push('harborSafe');
    return;
  }
  s.frags=Math.min(3,s.frags+1);
  s.ammo=s.kit.capacity;s.reloadUntil=0;
  c.index++;c.progress=0;
  beginAttack(s);events.push('boatSecured');
}

export function advanceConvoy(s,dt,input,events){
  if(s.phase!=="convoy")return;
  const c=s.convoy,leg=passages[c.index];
  if(c.defense){defend(s,dt,events);return;}
  const target=harborTarget(s);
  const dx=target.x-s.x,dz=target.z-s.z;
  const delta=Math.atan2(dx,dz)-(input.yaw??0);
  const tilt=Math.atan2((target.y??3.1)-((s.physicalY??0)+1.66),Math.hypot(dx,dz));
  const sight=Math.cos(delta)>(c.task==='buoy'?.988:s.veteran?.986:.96)&&Math.abs((input.pitch??0)-tilt)<(s.veteran?.16:.24);
  c.aligned=sight&&['guide','reply','buoy'].includes(c.task);
  c.guiding=!!input.act&&c.aligned;
  c.boost=Math.max(0,c.boost-dt);
  if(c.task==='guide'){
    c.guideTime+=dt;
    if(c.guiding)c.beamTime+=dt;
    // A steady contact gives one short surge. The next call starts afresh.
    if(c.guiding&&!c.answered){
      c.contact=(c.contact||0)+dt;
      if(c.contact>=2){c.answered=true;c.boost=3;events.push('onCourse');}
    }else if(!c.guiding)c.contact=0;
  }
  const limit={reply:.21,guard:c.counter?.76:.38,light:.49,buoy:.75,pickup:.49,connect:.70,trim:.87,guide:1}[c.task];
  c.progress=Math.min(limit,c.progress+dt*(c.boost?1.72:c.guiding?1.31:.82)/leg.seconds);
  const change=(task,cue)=>{
    c.task=task;c.lock=0;c.guiding=false;c.aligned=false;c.answered=false;c.contact=0;c.boost=0;
    events.push(cue);
  };
  const held=(ok,seconds)=>{
    c.lock=ok&&input.act?Math.min(1,c.lock+dt/seconds):0;
    return c.lock>=1-1e-9;
  };
  if(c.task==='reply'){
    if(held(sight,.65)){
      if(s.classicHarbor)change('guard','replyReceived');
      else{beginAttack(s);events.push('replyReceived');}
    }
  }else if(c.task==='guard'&&!guardsLeft(s)){
    if(c.counter)change('trim','tideShift');
    else if(c.index===1)change('pickup','cableNeeded');
    else change('light','quayClear');
  }else if(c.task==='pickup'){
    if(held(Math.hypot(dx,dz)<target.radius,.55))change('connect','reelReady');
  }else if(c.task==='connect'){
    if(Math.abs(s.x-20)<2.9)c.cable=Math.max(c.cable,Math.min(1,(s.z-reel.z)/20));
    if(held(Math.hypot(dx,dz)<target.radius,.9)){c.cable=1;change('guide','lineReady');}
  }else if(c.task==='buoy'){
    if(held(sight,.55)){
      c.buoy++;
      if(c.buoy===2){c.corrected=true;change('guide','channelClear');}
      else change('buoy','nextBuoy');
    }
  }else if(c.task==='light'||c.task==='trim'){
    if(held(Math.hypot(dx,dz)<3,.8)){
      c.corrected=c.task==='trim';change('guide','lampLit');
    }
  }else if(c.task==='guide'&&!c.corrected&&c.progress>=.58){
    if(c.index===0)change('buoy','findBuoys');
    if(c.index===1)change('trim','tideShift');
    if(c.index===2){c.counter=true;s.flareCharge=true;change('guard','counterCall');}
  }else if(c.task==='guide'&&c.progress>=1){
    if(c.guideTime>0&&c.beamTime/c.guideTime>=.7)c.clean++;
    s.delivered++;s.health=Math.min(100,s.health+25);
    if(s.delivered===passages.length){
      s.phase='won';s.celebrate=3.5;s.hits.length=s.projectiles.length=0;events.push('harborSafe');
    }else{
      c.index++;c.corrected=false;c.progress=0;c.guideTime=c.beamTime=0;s.flareCharge=true;change('reply','boatSecured');
    }
  }
}
