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
  audio.signal('rollCallPhone');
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
  // High losses no longer force fire onto the player. Isolate this one
  // gun and remove all other eligible targets for this arc test.
  flanker.defeated.fill(0,6,12);
  flanker.losses=flanker.squadHP.map(()=>({at:40,x:-10,y:0,z:1,yaw:0,phase:0}));
  flanker.lost=flanker.losses.length;
  assert.equal(inBunkerArc(east,{x:flanker.x,y:1.5,z:flanker.z}),false,'Side-flank position must be outside casemate arc');
  for(let i=0;i<30;i++)step(flanker,1/60,idle);
  assert.equal(flanker.projectiles.filter(p=>p.burst).length,0,'Casemate must not fire sideways through concrete walls');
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

// 8. v42 Naval Barrage, Tactical Crouch, Wave Modifiers, Localization & Audio Cues
{
  const {chargeBarrage,barrageTarget,spreadCone,extent}=await import('../mission.js');
  const {waveModifier,scoreBarrageMulti,configureAssault:confAssault}=await import('../skirmish.js');

  // 8a. chargeBarrage clamping and single ready event
  const s=createMission(false,'dawn');
  const evs=[];
  chargeBarrage(s,60,evs);
  assert.equal(s.barrageCharge,60);
  assert.deepEqual(evs,[]);
  chargeBarrage(s,80,evs);
  assert.equal(s.barrageCharge,100);
  assert.deepEqual(evs,['barrageReady']);
  chargeBarrage(s,20,evs);
  assert.equal(s.barrageCharge,100);
  assert.equal(evs.length,1);

  // 8b. barrageTarget beach bounds and lower crouched origin
  s.phase='wall';s.x=0;s.z=6;s.crouch=0;
  const tStand=barrageTarget(s,0,-0.08);
  s.crouch=1;
  const tCrouch=barrageTarget(s,0,-0.08);
  assert.ok(Math.abs(tStand.x)<=extent.x-3&&tStand.z>=4&&tStand.z<=48);
  assert.ok(tCrouch.z<tStand.z);

  // 8c. Tactical Crouch lowers spreadCone, dampens incoming damage, and clears on jump
  const cs=Object.assign(createMission(false,'dawn'),{
    time:42,phase:'wall',waypoint:1,x:2,z:14,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity
  });
  for(let i=0;i<15;i++)step(cs,1/30,{x:0,z:1,yaw:0,pitch:0,crouch:false});
  const standSpread=spreadCone(cs);
  for(let i=0;i<20;i++)step(cs,1/30,{x:0,z:1,yaw:0,pitch:0,crouch:true});
  assert.ok(cs.crouch>0.85);
  assert.ok(spreadCone(cs)<standSpread);

  // Incoming projectile damage reduction while crouched
  const makeDmgProbe=(crouching)=>{
    const ty=walkingSurface(2,14)+1.23-(crouching?0.42:0);
    const p=Object.assign(createMission(false,'dawn'),{
      time:42,phase:'wall',waypoint:1,x:2,z:14,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity,
      crouch:crouching?1:0,
      projectiles:[{id:0,origin:{x:2,y:ty,z:14.4},end:{x:2,y:ty,z:13.6},at:42,duration:.03,processed:false,progress:0}]
    });
    step(p,1/30,{...idle,yaw:0,pitch:0,crouch:crouching});
    return 100-p.health;
  };
  const dmgStand=makeDmgProbe(false),dmgCrouch=makeDmgProbe(true);
  assert.ok(dmgStand>10&&dmgCrouch<dmgStand);

  // Jumping resets crouch
  step(cs,1/30,{...idle,yaw:0,pitch:0,crouch:true,jump:true});
  assert.ok(cs.crouch<0.85);

  // 8d. 3-shell Naval Barrage execution, zero self-damage, and target eliminations
  const bState=Object.assign(createMission(false,'dawn'),{
    time:45,phase:'wall',waypoint:2,x:0,z:12,barrageCharge:100,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity
  });
  const firstGuard=soldier(bState,0,beachSurface);
  const {yaw:aimYaw,pitch:aimPitch}=aimAt(bState,0,false);
  const callEvs=step(bState,1/30,{...idle,yaw:aimYaw,pitch:aimPitch,barrage:true});
  assert.ok(callEvs.includes('barrageCalled'));
  assert.equal(bState.barrageCharge,0);
  assert.equal(bState.barragesCalled,1);
  assert.ok(bState.barrage&&bState.barrage.shells.length===3);
  // Put barrage target near active guard 0 while standing inside the blast radius to prove zero self-damage
  bState.barrage.x=firstGuard.x;bState.barrage.z=firstGuard.z;
  for(const sh of bState.barrage.shells){sh.x=firstGuard.x;sh.z=firstGuard.z;}
  bState.x=firstGuard.x;bState.z=firstGuard.z;bState.health=100;
  const simEvs=[...callEvs];
  for(let i=0;i<110;i++)simEvs.push(...step(bState,1/30,{...idle,yaw:aimYaw,pitch:aimPitch}));
  assert.equal(simEvs.filter(e=>e==='barrageWhistle').length,3);
  assert.equal(simEvs.filter(e=>e==='barrageImpact').length,3);
  assert.ok(simEvs.includes('barrageKill'));
  assert.equal(bState.health,100);
  assert.equal(bState.barrage,null);

  // 8e. Quick Assault waveModifier & scoreBarrageMulti
  assert.equal(waveModifier(1),'vanguard');
  assert.equal(waveModifier(2),'crossfire');
  assert.equal(waveModifier(3),'heavy');
  assert.equal(waveModifier(4),'counterattack');
  const ba=confAssault(createMission(false,'dawn'));
  assert.equal(ba.barrageCharge,50);
  const bm=scoreBarrageMulti(ba,2);
  assert.ok(bm&&bm.pts>0&&bm.count===2);

  // 8f. v42 bilingual localization parity & harbor speechMeta
  const v42Keys=[
    'tripoLabTitle','tripoLabLead','tm_ally','tmd_ally','tm_guard','tmd_guard',
    'tm_craft','tmd_craft','tm_tank','tmd_tank','tm_car','tmd_car','tm_mortar','tmd_mortar',
    'tm_wire','tmd_wire','tm_bags','tmd_bags','tm_steel','tmd_steel','tm_teeth','tmd_teeth',
    'barrageControl','barrageReadyToast','barrageCallToast','barrageCharging','barrageCalledLine',
    'kfBarrage','barragesLabel','crouchControl','toastCrouch','toastCrouchBrace',
    'photoControl','photoQuickSaved','mod_vanguard','mod_crossfire','mod_heavy','mod_counterattack',
    'chapterOneEyebrow','chapterOneTitle','chapterOneBody','chapterOneAssaultTitle','chapterOneAssaultBody',
    'saveCard','cardSaved','historyMemory'
  ];
  for(const k of v42Keys){
    const enVal=getText('en',k,{n:50,size:'1280 × 720'}),zhVal=getText('zh',k,{n:50,size:'1280 × 720'});
    assert.notEqual(enVal,k,`Missing en key: ${k}`);
    assert.notEqual(zhVal,k,`Missing zh key: ${k}`);
    assert.notEqual(enVal,zhVal,`Untranslated zh key: ${k}`);
  }
  assert.equal(speechMeta('barrageCalledLine').channel,'harbor');

  // 8g. All 6 new v42 WebAudio procedural cues execute cleanly
  const mockParam=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const mockNode=()=>({
    gain:mockParam(),frequency:mockParam(),Q:mockParam(),pan:mockParam(),
    threshold:mockParam(),knee:mockParam(),ratio:mockParam(),attack:mockParam(),release:mockParam(),
    type:'lowpass',buffer:null,connect(){return this;},disconnect(){},start(){},stop(){}
  });
  const mockCtx={
    currentTime:0,sampleRate:48000,destination:mockNode(),
    createDynamicsCompressor:mockNode,createGain:mockNode,createOscillator:mockNode,
    createBiquadFilter:mockNode,createBufferSource:mockNode,createStereoPanner:mockNode
  };
  const sfx=crossingAudio(mockCtx,{});
  sfx.barrageReady();
  sfx.barrageCall();
  sfx.barrageWhistle(-0.4);
  sfx.barrageImpact(0.3,12,false);
  sfx.crouchCloth(true);
  sfx.photoShutter();
}

console.log('Polish telemetry, spread dispersion, bunkers/nearMiss, bunker arcs, bilingual speechMeta, WebAudio, frag grenades, Quick Assault, Naval Barrage, and Tactical Crouch passed.');
