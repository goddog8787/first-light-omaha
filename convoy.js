// Fictional harbour signal stations. Each incoming craft is a moving mission actor.
export const shoreRadio={x:20,z:4,radius:3.2,label:'quayRadio'};
export const passages=[
  {name:'mailBoat',startX:2,berthX:11.3,berthZ:-30,lightZ:-4,seconds:42,first:18,guards:1,color:0xe6a23e},
  {name:'cableBoat',startX:58,berthX:27.1,berthZ:-19,lightZ:4,seconds:52,first:19,guards:2,color:0x7cc9d4},
  {name:'supplyBoat',startX:-26,berthX:10.4,berthZ:-17,lightZ:-13,seconds:61,first:21,guards:3,color:0xeba18a}
];
export function vessel(s,index=s.convoy.index){
  const leg=passages[index],p=index<s.convoy.index?1:s.convoy.progress;
  const z0=-108-index*10,z= z0+(leg.berthZ-z0)*p;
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
  if(c.task!=='guard')return false;
  return i>=leg.first&&i<leg.first+activeCount(c);
}
function activeCount(c){return c.index===2&&!c.counter?1:passages[c.index].guards;}
export function guardsLeft(s){
  const leg=passages[s.convoy.index];
  return s.defeated.slice(leg.first,leg.first+activeCount(s.convoy)).filter(v=>!Number.isFinite(v)).length;
}
export function openConvoy(s){
  s.phase='convoy';s.convoy={index:0,progress:0,task:'reply',lock:0,guiding:false,buoy:0,cable:0,clean:0,beamTime:0,guideTime:0,boost:0};
  s.checkpoint={x:shoreRadio.x,z:shoreRadio.z};s.health=100;s.ammo=s.kit.capacity;s.reloadUntil=0;
}
export function advanceConvoy(s,dt,input,events){
  if(s.phase!=="convoy")return;
  const c=s.convoy,leg=passages[c.index];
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
    return c.lock>=1;
  };
  if(c.task==='reply'){
    if(held(sight,.65))change('guard','replyReceived');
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
