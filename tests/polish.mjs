import assert from 'node:assert/strict';
import {createMission,step,pickGuard,hitZones,walkingSurface,beachSurface} from '../mission.js';
import {soldier,bunkers,bunkerStart} from '../battlefield.js';
import {getText,speechMeta} from '../omaha-text.js';
import {crossingAudio} from '../crossing-audio.js';
import {sceneBeats} from '../strand-beats.js';

const idle={x:0,z:0};
function aimAt(s,id,head){
  const a=soldier(s,id,beachSurface),zone=hitZones(a,id);
  const y=head==='slit'?zone.split:head?zone.top:zone.split-.28;
  const eye={x:s.x,y:walkingSurface(s.x,s.z)+1.66,z:s.z};
  const dx=a.x-eye.x,dz=a.z-eye.z;
  return {eye,yaw:Math.atan2(dx,dz),pitch:Math.atan2(y-eye.y,Math.hypot(dx,dz))};
}

// 1. Mission telemetry, playerTracers, bunkerCleared, nearMiss, and signaling
{
  const s=Object.assign(createMission(false,'dawn'),{
    time:40,phase:'wall',x:1,z:13,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity
  });
  assert.equal(s.headshots,0);
  assert.equal(s.playerKills,0);
  assert.equal(s.playerHits,0);
  assert.equal(s.bunkersCleared,0);
  assert.deepEqual(s.playerTracers,[]);
  assert.equal(s.signaling,false);

  // Signaling flag in boat phase
  const boatState=createMission(false,'dawn');
  step(boatState,1/60,{...idle,act:true});
  assert.equal(boatState.signaling,true);
  step(boatState,1/60,{...idle,act:false});
  assert.equal(boatState.signaling,false);

  // Headshot updates headshots, playerKills, playerHits, and creates tracer
  const targetAim=aimAt(s,2,true);
  const q=pickGuard(s,targetAim.eye,targetAim.yaw,targetAim.pitch);
  assert.equal(q.target,2);
  assert.equal(q.head,true);
  const events=step(s,1/60,{...idle,fire:true,yaw:targetAim.yaw,pitch:targetAim.pitch});
  assert.ok(events.includes('headHit'));
  assert.equal(s.playerHits,1);
  assert.equal(s.headshots,1);
  assert.equal(s.playerKills,1);
  assert.equal(s.playerTracers.length,1);

  // Prune tracers after 0.35s
  for(let i=0;i<30;i++)step(s,1/60,idle);
  assert.equal(s.playerTracers.length,0);

  // Defeating a casemate bunker gunner emits bunkerCleared and increments bunkersCleared
  const bState=Object.assign(createMission(false,'dawn'),{
    time:55,phase:'head',x:8.6,z:35,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity,gateAt:45
  });
  const bunkerAim=aimAt(bState,bunkerStart,'slit');
  const bEvents=step(bState,1/60,{...idle,fire:true,yaw:bunkerAim.yaw,pitch:bunkerAim.pitch});
  assert.ok(bEvents.includes('bunkerCleared'));
  assert.equal(bState.bunkersCleared,1);
  assert.ok(bunkers.length===3);

  // Near-miss emits 'nearMiss' without changing health or hits
  const nm=Object.assign(createMission(false,'dawn'),{
    time:40,phase:'wall',x:0,z:6,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity
  });
  nm.projectiles.push({
    id:3,origin:{x:1.2,y:1.23,z:14},end:{x:1.2,y:1.23,z:5},at:40,duration:.2,processed:false
  });
  let sawNearMiss=false;
  for(let i=0;i<20;i++){
    if(step(nm,1/60,idle).includes('nearMiss'))sawNearMiss=true;
  }
  assert.equal(sawNearMiss,true);
  assert.equal(nm.health,100);
  assert.equal(nm.hits.length,0);
}

// 2. Bilingual text & speechMeta coverage
{
  const newKeys=[
    'boatRampSoon','shermanNear','bunkerCleared1','bunkerCleared2','bunkerCleared3',
    'breachFinal','convoyCableCall','convoySupplyCall',
    'actSub_boat','actSub_wall','actSub_gate','actSub_head','actSub_quay','actSub_convoy',
    'spk_ellis','spk_squad','spk_coxswain','spk_harbor','spk_log',
    'music','toastHeadshot','toastBunker','toastBrace','toastFlareReady','toastBoost',
    'commsLogTitle','noCommsYet','headshotsLabel','accuracyLabel','bunkersLabel',
    'gradeLabel','gradeS','gradeA','gradeB','gradeC','quickModeHint'
  ];
  for(const key of newKeys){
    const en=getText('en',key),zh=getText('zh',key);
    assert.notEqual(en,key,'Missing EN key: '+key);
    assert.notEqual(zh,key,'Missing ZH key: '+key);
    assert.notEqual(en,zh,'ZH should differ from EN: '+key);
  }
  for(const storyKey of ['early','boatRampSoon','landing','shermanNear','wallTaken','gateTaken','colorsUp','convoyStart','allyKill','bunkerCleared3']){
    const meta=speechMeta(storyKey);
    assert.ok(meta.speakerKey.startsWith('spk_'));
    assert.ok(['ellis','squad','coxswain','harbor','log'].includes(meta.channel));
    assert.ok(meta.priority>=1&&meta.priority<=3);
  }
}

// 3. crossingAudio smoke test with mock AudioContext
{
  const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}});
  const node=()=>({
    gain:param(),frequency:param(),Q:param(),pan:param(),
    threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),
    type:'sine',buffer:null,loop:false,onended:null,
    connect(target){return target;},disconnect(){},start(){},stop(){}
  });
  const ctx={
    currentTime:10,sampleRate:44100,state:'running',destination:node(),
    createGain:node,createBiquadFilter:node,createDynamicsCompressor:node,
    createOscillator:node,createBufferSource:node,createStereoPanner:node
  };
  const audio=crossingAudio(ctx,{});
  const s=createMission(false,'dawn');
  s.time=12;
  audio.setMusic(true);
  audio.update(12,true,s,sceneBeats(s),0);
  audio.hitConfirm(false,false);
  audio.hitConfirm(false,true);
  audio.hitConfirm(true,true);
  audio.garandPing();
  audio.nearMiss(.3);
  audio.radioClick(true);
  audio.flareLaunch();
  audio.bunkerBoom();
  audio.lampClick(true,.5);
  audio.cableTick();
  audio.countdownTick(2);
  audio.signal('leadReply');
  audio.signal('harborSafe');
  audio.setMusic(false);
  audio.mute();
  audio.unmute();
  audio.reset();
}

// 4. Quick Assault (skirmish.js) waves, skipCrossing, live kit swap, scoring, and aim assist
{
  const {configureAssault,spawnWave,waveRemaining,skipCrossing,switchKit,scoreAssaultKill,aimAssistDelta}=await import('../skirmish.js');
  const {defenders}=await import('../garrison.js');
  const s=configureAssault(createMission(false,'dawn'));
  assert.equal(s.skirmish,true);
  assert.equal(s.phase,'wall');
  assert.equal(s.wave,1);
  assert.ok(waveRemaining(s)>=8);
  assert.ok(defenders(s).length>0);
  assert.equal(switchKit(s,'swift'),true);
  assert.equal(s.kit.id,'swift');
  assert.equal(s.ammo,16);
  assert.equal(switchKit(s),true);
  assert.equal(s.kit.id,'frost');
  const k1=scoreAssaultKill(s,{head:true});
  assert.equal(k1.streak,1);
  assert.equal(k1.pts,180);
  const k2=scoreAssaultKill(s,{bunker:true});
  assert.equal(k2.streak,2);
  assert.ok(k2.pts>250);
  spawnWave(s,2);
  assert.equal(s.wave,2);
  assert.ok(waveRemaining(s)>=10);
  const assist=aimAssistDelta(s,{x:s.x,y:walkingSurface(s.x,s.z)+1.66,z:s.z,yaw:0,pitch:0},true);
  assert.ok(assist.damp>0&&assist.damp<=1);

  const boat=createMission(false,'dawn');
  assert.equal(skipCrossing(boat),true);
  assert.equal(boat.phase,'wall');
  assert.equal(boat.flareCharge,true);

  for(const k of ['playAssault','playCampaign','skipBoat','assaultAct','assaultObjective','assaultWave','assaultCleared','swapWeapon']){
    assert.notEqual(getText('en',k),k);
    assert.notEqual(getText('zh',k),k);
    assert.notEqual(getText('en',k),getText('zh',k));
  }
}

console.log('Polish telemetry, tracers, bunker/nearMiss cues, bilingual speechMeta, WebAudio, and Quick Assault passed.');

