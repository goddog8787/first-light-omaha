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
  const dx=a.x-eye.x,dz=a.drawZ-eye.z;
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
    'gradeLabel','gradeS','gradeA','gradeB','gradeC','quickModeHint',
    'frag','fragControl','fragOut','multiKill','doubleKill','tripleKill',
    'kfHeadshot','kfKill','kfBunker','kfFrag','kfAlly','scopeBreathOn','scopeBreathHint'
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
  const {profile}=await import('../kits.js');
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
  const combatState=Object.assign(createMission(false,'frost'),{phase:'head',time:42});
  audio.update(42,false,combatState,sceneBeats(combatState),0);
  audio.reply(profile('dawn'),1,'wall');
  audio.reply(profile('swift'),2,'gate');
  audio.reply(profile('frost'),3,'head');
  audio.surface({distance:10,material:'stone'});
  audio.surface({distance:8,material:'water'});
  audio.surface({distance:6,material:'wood'});
  audio.incomingHit(.35,true);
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
  audio.fragThrow();
  audio.fragBounce(.2,8);
  audio.fragBoom(-.3,12,false);
  audio.fragBoom(.1,10,true);
  audio.equipWeapon('frost');
  audio.adsCloth(true);
  audio.adsCloth(false);
  audio.breathHold();
  audio.multiKill(3);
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

  for(const k of ['playAssault','playCampaign','skipBoat','assaultAct','assaultObjective','assaultWave','assaultCleared','swapWeapon','crosshair','crosshairColor','chCross','chTCross','chCircle','chDot','chOpen','chIvory','chGold','chGreen','chCyan','chRed','chPreviewNote','assaultSurfAct','assaultSurfObjective']){
    assert.notEqual(getText('en',k),k,'Missing EN key: '+k);
    assert.notEqual(getText('zh',k),k,'Missing ZH key: '+k);
    assert.notEqual(getText('en',k),getText('zh',k),'ZH equals EN: '+k);
  }
}

// 5. Dynamic movement spread bloom, smooth stop recovery, ballistic deviation, and Assault sea rush
{
  const {spreadCone}=await import('../mission.js');
  const {configureAssault,waveRemaining}=await import('../skirmish.js');
  const s=Object.assign(createMission(false,'dawn'),{
    time:40,phase:'wall',x:1,z:12,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity
  });
  assert.equal(spreadCone(s),0);

  // Moving smoothly expands spread and deviates shots away from dead center
  for(let i=0;i<28;i++)step(s,1/60,{x:1,z:0});
  assert.ok(s.moveSpread>.4,'Movement should smoothly open crosshair spread');
  assert.ok(spreadCone(s)>.02,'Spread cone must be active while running');
  const aimYaw=.12,aimPitch=-.04;
  step(s,1/60,{x:1,z:0,fire:true,yaw:aimYaw,pitch:aimPitch});
  const dev=Math.hypot(s.lastShotDir.yaw-aimYaw,s.lastShotDir.pitch-aimPitch);
  assert.ok(dev>1e-4,'Moving hipfire shot must deviate inside the bloom cone');

  // Stopping contracts spread monotonically and restores pinpoint accuracy
  let prevSpread=s.spread;
  for(let i=0;i<60;i++){
    step(s,1/60,idle);
    assert.ok(s.spread<=prevSpread+1e-9,'Spread must contract smoothly when stopped');
    prevSpread=s.spread;
  }
  assert.equal(spreadCone(s),0,'Stopping cleanly closes the spread cone');
  step(s,1/60,{...idle,fire:true,yaw:aimYaw,pitch:aimPitch});
  assert.ok(Math.hypot(s.lastShotDir.yaw-aimYaw,s.lastShotDir.pitch-aimPitch)<1e-9,'Stopped settled shot hits dead-center');

  // Assault seaRush starts on ocean craft and lands into Wave 1 ashore
  const rush=configureAssault(createMission(false,'dawn'),true);
  assert.equal(rush.phase,'boat');
  assert.equal(rush.time,15.5);
  assert.ok(waveRemaining(rush)>=8);
  for(let i=0;i<500&&rush.phase==='boat';i++)step(rush,1/60,idle);
  assert.equal(rush.phase,'wall');
  assert.ok(waveRemaining(rush)>=8);
}

// 6. Casemate ridge placement & embrasure firing arc prevent sideways concrete-wall shots
{
  const {extent,inBunkerArc}=await import('../mission.js');
  for(const b of bunkers){
    assert.ok(b.z>=34,'All bunkers sit on the inland ridge behind beach obstacles: '+JSON.stringify(b));
    assert.ok(Math.abs(b.x)<=extent.x,'All bunkers stay inside playable map flanks');
  }
  const eastId=bunkerStart+2;
  const s=Object.assign(createMission(true,'dawn'),{
    phase:'wall',time:45,x:14,z:15,nextSupport:Infinity,nextVolley:Infinity,nextBurst:45,burstIndex:2
  });
  const east=soldier(s,eastId,beachSurface);
  assert.equal(inBunkerArc(east,{x:14,y:1.2,z:15}),true,'Eastern ridge bunker must see beach flank cleanly in front');
  const q=aimAt(s,eastId,'slit');
  assert.equal(pickGuard(s,q.eye,q.yaw,q.pitch).target,eastId,'Player can engage relocated eastern bunker cleanly');

  // Flanking beside a bunker's concrete cheek (82 deg sideways) must not trigger bunker bursts
  const flanker=Object.assign(createMission(true,'dawn'),{
    phase:'wall',time:45,x:3.5,z:37.5,nextSupport:Infinity,nextVolley:Infinity,nextBurst:45,burstIndex:2
  });
  flanker.defeated[bunkerStart]=flanker.defeated[bunkerStart+1]=0;
  flanker.lost=20;
  assert.equal(inBunkerArc(east,{x:flanker.x,y:1.5,z:flanker.z}),false,'Side-flank position must be outside casemate arc');
  for(let i=0;i<30;i++)step(flanker,1/60,idle);
  assert.equal(flanker.projectiles.length,0,'Casemate must not fire sideways through concrete walls');
}

// 7. Mk II frag grenade physics, ground bounce, AoE kills, bunker clearance, and restock
{
  const {objective}=await import('../mission.js');
  const {configureAssault,scoreAssaultKill,scoreFragMulti}=await import('../skirmish.js');

  const aim0=aimAt(Object.assign(createMission(false,'dawn'),{phase:'wall',time:40,x:0,z:12}),2,false);
  const s=Object.assign(createMission(false,'dawn'),{
    phase:'wall',time:40,x:0,z:12,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity
  });
  assert.equal(s.frags,2);
  const throwEvents=step(s,1/60,{...idle,frag:true,yaw:aim0.yaw,pitch:aim0.pitch});
  assert.ok(throwEvents.includes('fragThrow'));
  assert.equal(s.frags,1);
  assert.equal(s.grenades.length,1);

  let bounced=false,boomed=false;
  for(let i=0;i<130&&!boomed;i++){
    const ev=step(s,1/60,idle);
    if(ev.includes('fragBounce'))bounced=true;
    if(ev.includes('fragBoom'))boomed=true;
  }
  assert.equal(bounced,true,'Frag grenade must bounce on beach surface');
  assert.equal(boomed,true,'Frag grenade must detonate after 1.55s fuse');
  assert.equal(s.grenades.length,0);
  assert.equal(s.blasts.length,1);

  // Detonation within blast radius eliminates nearby active bunker gunner and nearby foot soldier
  const bState=Object.assign(createMission(false,'dawn'),{
    time:55,phase:'head',x:bunkers[0].x,z:bunkers[0].z-14,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity,gateAt:45
  });
  const throwB=step(bState,1/60,{...idle,frag:true,yaw:0,pitch:-.05});
  assert.ok(throwB.includes('fragThrow'));
  const saw=new Set();
  for(let i=0;i<130;i++){
    for(const e of step(bState,1/60,idle))saw.add(e);
    if(saw.has('fragBoom'))break;
  }
  assert.ok(saw.has('fragBoom'));
  assert.ok(saw.has('fragKill'),'Frag blast near bunker should clear defenders');
  assert.ok(saw.has('bunkerCleared'),'Frag blast near casemate should silence bunker gunner');
  assert.equal(bState.bunkersCleared,1);

  // Sherman resupply waypoint grants +1 frag
  const supply=Object.assign(createMission(false,'dawn'),{
    phase:'wall',time:40,waypoint:1,frags:1,supplied:false,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity
  });
  const wreck=objective(supply);
  assert.equal(wreck.label,'wreckName');
  supply.x=wreck.x;supply.z=wreck.z;
  const supEv=step(supply,1/60,idle);
  assert.ok(supEv.includes('resupply'));
  assert.equal(supply.supplied,true);
  assert.equal(supply.frags,2);

  // Assault mode starts with 3 frags, restocks below 3 every 4 kills, and scores multi-kills
  const a=configureAssault(createMission(false,'dawn'));
  assert.equal(a.frags,3);
  a.frags=1;
  for(let i=0;i<3;i++)assert.equal(scoreAssaultKill(a,{head:false}).grantedFrag,false);
  const k4=scoreAssaultKill(a,{head:true});
  assert.equal(k4.grantedFrag,true);
  assert.equal(a.frags,2);
  const mk=scoreFragMulti(a,2);
  assert.ok(mk.pts>300&&mk.count===2);
}

console.log('Polish telemetry, spread dispersion, bunkers/nearMiss, bunker arcs, bilingual speechMeta, WebAudio, frag grenades, and Quick Assault passed.');
