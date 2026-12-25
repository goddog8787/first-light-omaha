import {stickVector,releaseStick} from './sprint.js';
import {createTitleScene} from './title-scene.js';
import {hitOpacity,recoil,bodyMotion,scenery} from './feedback.js';
import {armory} from './armory.js';
import {boardingImage,primeOpening} from './opening.js';
import {sceneBeats} from './strand-beats.js';
import {enableLayoutEditor} from './touch-layout.js';
import {guardsLeft,vessel,passages,activeLamp,startPierDrill} from './convoy.js';
import {fleet,seats,passengerEye,lampPulse,crossingRate,crossingRemaining} from './crossing.js';
import {crossingAudio} from './crossing-audio.js';
import {createMission,requestCover,canOrder,step,threatSources,walkingSurface,leadLaunch,objective,onObjective,clearPath,shoreCount,ridgeCount,shoreGoal,ridgeGoal,hitAngle,hitLife,project,spreadCone} from './mission.js';
import {defenders,squadAdvance} from './garrison.js';
import {bunkers,bunkerStart} from './battlefield.js';
import {sectorOrder,pier,wire,structures} from './harbor-layout.js';
import {campaignRadio} from './field-radio.js';
import {getText,speechMeta,defenseLine} from './omaha-text.js';
import {createCanvas} from './beach-fallback.js';
import {createGyro} from './gyro.js';
import {configureAssault,spawnWave,waveRemaining,skipCrossing,switchKit,scoreAssaultKill,scoreFragMulti,scoreBarrageMulti,aimAssistDelta} from './skirmish.js';

const ui=Object.fromEntries([...document.querySelectorAll('[id]')].map(el=>[el.id,el]));
const defaults={language:/^zh/i.test(navigator.language)?'zh':'en',meter:false,quality:'auto',crosshair:'cross',crosshairColor:'ivory',sound:true,music:true,sensitivity:100,gyro:'off',padding:18,stickSize:106,stickInset:7,night:false,veteran:false,motion:matchMedia('(prefers-reduced-motion:reduce)').matches};
const options={...defaults};
try{
  const stored=JSON.parse(localStorage.getItem('omaha-settings')||'{}');
  for(const [id,value] of Object.entries(defaults))if(typeof stored[id]===typeof value)options[id]=stored[id];
}catch{}
if(!['en','zh'].includes(options.language))options.language='en';
if(!['auto','high','fast','ultra'].includes(options.quality))options.quality='auto';
if(!['cross','tcross','circle','dot','open'].includes(options.crosshair))options.crosshair='cross';
if(!['ivory','gold','green','cyan','red'].includes(options.crosshairColor))options.crosshairColor='ivory';
let savedQuality=options.quality,savedVeteran=options.veteran;
const difficulty=new URLSearchParams(location.search).get('difficulty');
if(difficulty==='veteran'||difficulty==='regular')options.veteran=difficulty==='veteran';
if(new URLSearchParams(location.search).get('quality')==='ultra')options.quality='ultra';
const words=[...document.querySelectorAll('[data-t],[data-t-aria]')].map(el=>[el,el.dataset.t??el.dataset.tAria,el.dataset.t?el.textContent:el.getAttribute('aria-label')]);
const english=new Map(words.map(([,key,label])=>[key,label]));
const classicHarbor=new URLSearchParams(location.search).get('classic')==='1';
const directPier=!classicHarbor&&new URLSearchParams(location.search).get('mode')==='pier';
const elapsed=s=>Math.max(0,s.time-(s.skirmish?(s.assaultStart??26):(s.drillStart??0)));
const t=(key,params)=>(classicHarbor?null:defenseLine(options.language,key,params))??
  (options.language==='en'&&english.has(key)?english.get(key):getText(options.language,key,params));
const loadout=armory(ui,()=>options.language,show);
const orientation=matchMedia('(orientation: landscape)');
const coarse=matchMedia('(pointer:coarse)').matches;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const keys=new Set(),held=[];
const camera={x:0,y:1.64,z:-63,yaw:0,pitch:0,fov:63};
let renderer=null,mode='title',state=null,mobile=coarse,pending=false,gesture=false,gpuPromise=null,gpuDisabled=false;
let lastForward=-Infinity,keySprint=false;
let before=0,noticeUntil=0,openingBeat=-1,statsAt=0,heartbeatAt=0,lookDrag=null,stick={x:0,z:0},touchAct=false,touchSteady=false,touchFire=false,mouseFire=false;
let aimed=false,mouseAim=false,firePress=false,jumpPress=false,reloadPress=false,flarePress=false,fragPress=false,barragePress=false,crouched=false,pendingPhoto=false;
let wasAimed=false,wasBreath=false,feedRows=[],tripoLab=null,tripoPromise=null,lastSummary=null;
let audio=null,noise=null,lastGyro='',soundscape=null;
let radio=null;
let pendingSpeech=null,activePriority=0,toastUntil=0,cardUntil=0,lastCardPhase='',shownBoatCard=false;
let playedBoatSoon=false,playedShermanNear=false,lastBreachSec=99,lastConvoyIndex=0,lastCableTick=0,lastLampPulse=false;
let landingAlignUntil=0,lastCameraYaw=0,liveFps=0,prevRenderAt=0;
const gyro=createGyro({
  active:()=>mode==='play'&&mobile&&options.gyro==='on',corrected:()=>true,
  apply:(x,y)=>{turn(x*options.sensitivity/100,y*options.sensitivity/100);},
  status:key=>{lastGyro=key;ui.gyroStatus.textContent=t(key);}
});
const phases=['boat','wall','gate','head','quay','convoy'];
let pauseAt=-Infinity,locked=false,freeCursor=false,tipKey='';
function groupSettings(touch){
  ui.settings.dataset.touch=String(touch);
  ui.touchTab.setAttribute('aria-pressed',touch);
  ui.visualTab.setAttribute('aria-pressed',!touch);
}
groupSettings(false);
ui.touchTab.onclick=()=>groupSettings(true);
ui.visualTab.onclick=()=>groupSettings(false);
ui.expand.hidden=!document.fullscreenEnabled;
document.addEventListener('fullscreenchange',()=>ui.expand.setAttribute('aria-pressed',Boolean(document.fullscreenElement)));
ui.expand.onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{ui.expand.hidden=true;}
};
const svgNS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs){
  const el=document.createElementNS(svgNS,tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
  return el;
}
function renderTacticalMap(s){
  if(!ui.tacticalMap)return;
  const svg=ui.tacticalMap;
  svg.replaceChildren();
  const pt=(x,z)=>[x,-z];
  // Sea zone & shoreline wave line
  svg.append(svgEl('rect',{x:-32,y:0,width:76,height:40,fill:'#0c222b',opacity:.68}));
  svg.append(svgEl('path',{d:'M-32 0 Q-16 3 0 0 T32 0 T44 -2',fill:'none',stroke:'#6da5b5','stroke-width':.6,opacity:.75}));
  // Barbed wire & seawalls
  svg.append(svgEl('line',{x1:-32,y1:-wire.z,x2:wire.left,y2:-wire.z,stroke:'#8e8670','stroke-width':.8,'stroke-dasharray':'1.6 1.2'}));
  svg.append(svgEl('line',{x1:wire.right,y1:-wire.z,x2:44,y2:-wire.z,stroke:'#8e8670','stroke-width':.8,'stroke-dasharray':'1.6 1.2'}));
  if(!Number.isFinite(s.gateAt)){
    svg.append(svgEl('line',{x1:wire.left,y1:-wire.z,x2:wire.right,y2:-wire.z,stroke:'#ffc171','stroke-width':1.1,'stroke-dasharray':'1.4 1.1'}));
  }else{
    svg.append(svgEl('line',{x1:wire.left,y1:-wire.z,x2:wire.right,y2:-wire.z,stroke:'#6ee7b7','stroke-width':.7,opacity:.5,'stroke-dasharray':'1 2'}));
  }
  for(const st of structures){
    if(st.kind==='wall'||st.kind==='hut'){
      svg.append(svgEl('rect',{x:st.x-st.w/2,y:-st.z-st.d/2,width:st.w,height:st.d,fill:st.kind==='hut'?'#425a60':'#686c63',opacity:.9}));
    }else if(st.kind==='wreck'){
      svg.append(svgEl('rect',{x:st.x-2,y:-st.z-1.2,width:4,height:2.4,fill:'#a8643a',rx:.4}));
    }
  }
  // Wooden pier
  svg.append(svgEl('rect',{x:pier.x-pier.width/2,y:-pier.land,width:pier.width,height:pier.land-pier.throat,fill:'#7b6245',stroke:'#d6b384','stroke-width':.4}));
  svg.append(svgEl('rect',{x:pier.x-pier.headWidth/2,y:-pier.throat,width:pier.headWidth,height:pier.throat-pier.head,fill:'#7b6245',stroke:'#d6b384','stroke-width':.4}));
  // Ridge flag
  svg.append(svgEl('circle',{cx:11.5,cy:-46,r:1.5,fill:Number.isFinite(s.retreatAt)?'#7fe3a8':'#c8c4b6'}));
  // 3 Casemate bunkers
  bunkers.forEach((b,idx)=>{
    const cleared=Number.isFinite(s.retreatAt)||Number.isFinite(s.defeated[bunkerStart+idx]);
    const [bx,by]=pt(b.x,b.z);
    svg.append(svgEl('polygon',{
      points:`${bx},${by-2.2} ${bx+2.2},${by} ${bx},${by+2.2} ${bx-2.2},${by}`,
      fill:cleared?'#465b55':'#c95742',stroke:cleared?'#87a89d':'#ffb89e','stroke-width':.5
    }));
  });
  // Convoy tracks when active
  if(s.convoy){
    passages.forEach((leg,i)=>{
      const p=i<s.convoy.index?1:i===s.convoy.index?s.convoy.progress:0;
      if(i>s.convoy.index)return;
      const v=vessel(s,i);
      svg.append(svgEl('circle',{cx:v.x,cy:-v.z,r:1.7,fill:'#'+leg.color.toString(16).padStart(6,'0'),opacity:p>=1?.55:.95}));
    });
  }
  // Only plot recently observed contacts. A vessel is not a waypoint
  // during the counterattack, even when no enemy is visible.
  const defending=s.phase==='convoy'&&s.convoy.defense;
  if(s.minds){
    const contacts=new Map();
    s.minds.friends.forEach((b,k)=>{
      if(!b||s.losses[k])return;
      const ally=squadAdvance(s,Math.floor(k/seats),k%seats);
      if(!ally)return;
      const firing=s.time-s.lastSupport[k]<1;
      svg.append(svgEl('circle',{cx:ally.x,cy:-ally.z,r:firing?1.12:.66,
        stroke:'#0d3335','stroke-width':.3,fill:firing?'#c8fff7':'#60c2b6'}));
      if(b.target==null||Number.isFinite(s.defeated[b.target])||s.time-b.seen>.65)return;
      if(!contacts.has(b.target)||contacts.get(b.target).seen<b.seen)contacts.set(b.target,b);
    });
    for(const {x,z} of contacts.values()){
      svg.append(svgEl('path',{d:'M'+(x-1.25)+' '+(-z-.7)+' l1.25 1.6 1.25 -1.6',stroke:'#ff986c','stroke-width':.85,fill:'none'}));
    }
  }
  const p=defending?null:navigationTarget(s);
  if(p){
    const [ox,oy]=pt(p.x,p.z);
    svg.append(svgEl('polygon',{points:`${ox},${oy-2.8} ${ox+2.8},${oy} ${ox},${oy+2.8} ${ox-2.8},${oy}`,fill:'none',stroke:'#ffc171','stroke-width':1}));
  }
  // Live player position & heading arrow
  const [px,py]=pt(s.x,s.z);
  const deg=(camera.yaw*180/Math.PI).toFixed(1);
  svg.append(svgEl('polygon',{
    points:'0,-3.1 2.2,2.4 0,1.2 -2.2,2.4',
    fill:'#fff7dc',stroke:'#10191b','stroke-width':.5,
    transform:`translate(${px.toFixed(2)},${py.toFixed(2)}) rotate(${deg})`
  }));
}
// Route only the HUD through the breach. The playable objectives, capture
// radii and saved checkpoints still come from the mission.
const breachExit={x:(wire.left+wire.right)/2,z:wire.z-1.5,label:'actSub_gate'};
function navigationTarget(s){
  if(s.phase==='quay'&&s.z>wire.z-wire.depth/2-.29&&Number.isFinite(s.gateAt))return breachExit;
  return objective(s);
}
function refreshOrders(){
  if(!state)return;
  const stage=phases.indexOf(state.phase);
  ui.missionStamp.textContent=time(elapsed(state))+'   /   '+t(state.veteran?'expert':'regular')+'   /   '+t(options.night?'clearNight':'clearDay');
  ui.chapters.replaceChildren(...phases.map((phase,i)=>{
    const li=document.createElement('li');li.textContent=t(phase+'Act');
    li.className=stage<0||i<stage?'done':i===stage?'active':'';
    return li;
  }));
  ui.currentOrder.textContent=state.drillStart?t('drillBrief'):ui.objective.textContent;
  if(ui.commsHistory){
    const log=radio?radio.log.slice(-4):state.commsLog?.slice(-4)??[];
    if(!log.length){
      const li=document.createElement('li');li.textContent=t('noCommsYet');
      ui.commsHistory.replaceChildren(li);
    }else{
      ui.commsHistory.replaceChildren(...log.map(entry=>{
        const li=document.createElement('li'),b=document.createElement('b');
        const msg=radio?radio.text(entry,options.language,t):{speaker:t(entry.speaker),line:entry.line};
        b.textContent=msg.speaker;li.append(b,msg.line);return li;
      }));
    }
  }
  renderTacticalMap(state);
}
function updateSettings(){
  loadout.render();
  document.documentElement.lang=options.language==='zh'?'zh-Hant':'en';
  if(radio?.current&&ui.spoken.dataset.live==='true')paintMessage(radio.current);
  document.title=options.language==='zh'?'奧馬哈：天光初現':'FIRST LIGHT | Omaha, 1944';
  for(const [el,key,label] of words){
    const value=t(key);if(el.dataset.t)el.textContent=value===key?label:value;
    else el.setAttribute('aria-label',value===key?label:value);
  }
  for(const id of Object.keys(defaults)){
    const control=ui[id];
    if(!control)continue;
    if(control.type==='checkbox')control.checked=options[id];
    else control.value=String(options[id]);
  }
  ui.senseRead.value=ui.sensitivity.value+'%';
  ui.app.dataset.night=String(options.night);
  ui.likeBtn.setAttribute('aria-label',options.language==='zh'?'喜歡這款遊戲':'Like this game');
  ui.modeRead.textContent=t(options.veteran?'expert':'regular')+'  /  '+t(options.night?'clearNight':'clearDay');
  if(ui.toggleDiff){
    ui.toggleDiff.querySelector('span').textContent=t(options.veteran?'expert':'regular');
    ui.toggleDiff.dataset.on=String(options.veteran);
    ui.toggleDiff.title=t('quickModeHint');
  }
  if(ui.toggleLight){
    ui.toggleLight.querySelector('span').textContent=t(options.night?'clearNight':'clearDay');
    ui.toggleLight.dataset.on=String(options.night);
    ui.toggleLight.title=t('quickModeHint');
  }
  ui.presetHelp.textContent=t(({auto:'tipAuto',fast:'tipFast',high:'tipHigh',ultra:'tipUltra'})[options.quality]);
  if(mode==='paused'){updateHud();refreshOrders();}
  options.padding=Number(ui.padding.value);options.sensitivity=Number(ui.sensitivity.value);
  ui.stick.style.setProperty('--stick-size',clamp(options.stickSize,88,145)+'px');
  ui.stick.style.setProperty('--stick-inset',clamp(options.stickInset,0,16)+'vw');
  ui.stick.style.setProperty('--pad',options.padding+'px');ui.app.dataset.lowMotion=String(options.motion);
  ui.focus.dataset.style=options.crosshair;ui.focus.dataset.color=options.crosshairColor;
  if(ui.chPreviewReticle){ui.chPreviewReticle.dataset.style=options.crosshair;ui.chPreviewReticle.dataset.color=options.crosshairColor;}
  ui.gyroStatus.textContent=lastGyro?t(lastGyro):'';
  syncMute();
  tripoLab?.refresh(t);
}
function syncMute(){
  ui.muteHud.setAttribute('aria-pressed',String(!options.sound));
  ui.muteHud.setAttribute('aria-label',t(options.sound?'muteAudio':'unmuteAudio'));
  ui.muteOn.hidden=!options.sound;ui.muteOff.hidden=options.sound;
}
ui.muteHud.addEventListener('click',()=>{
  options.sound=!options.sound;ui.sound.checked=options.sound;
  if(options.sound){readyAudio();soundscape?.unmute();soundscape?.setMusic(options.music);}else soundscape?.mute();
  syncMute();
  try{localStorage.setItem('omaha-settings',JSON.stringify({...options,quality:savedQuality,veteran:savedVeteran}));}catch{}
});
ui.toggleDiff?.addEventListener('click',()=>{
  options.veteran=savedVeteran=!options.veteran;
  updateSettings();
  try{localStorage.setItem('omaha-settings',JSON.stringify({...options,quality:savedQuality,veteran:savedVeteran}));}catch{}
});
ui.toggleLight?.addEventListener('click',()=>{
  options.night=!options.night;
  updateSettings();drawTitleFx(performance.now());
  try{localStorage.setItem('omaha-settings',JSON.stringify({...options,quality:savedQuality,veteran:savedVeteran}));}catch{}
});
ui.restart.addEventListener('click',()=>{
  if(ui.paused.open)ui.paused.close();
  launch(null,true);
});
for(const id of Object.keys(defaults)){
  ui[id]?.addEventListener('input',()=>{
    const el=ui[id];
    options[id]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
    if(id==='sound'){if(options.sound){readyAudio();soundscape?.unmute();soundscape?.setMusic(options.music);}else soundscape?.mute();syncMute();}
    if(id==='music'){soundscape?.setMusic(options.music);}
    if(id==='gyro'&&options.gyro==='on')gyro.enable({gesture:true});
    if(id==='gyro'&&options.gyro==='off'){gyro.stop();lastGyro='';}
    updateSettings();if(id==='quality')renderer?.resize(options.quality,options.night);
    if(id==='quality'&&renderer){
      if(mode==='play')enableGpu();
    }
    if(id==='quality'){
      savedQuality=options.quality;
      if(mode==='title')warmTitle();
    }
    if(id==='veteran')savedVeteran=options.veteran;
    if(id==='night'||id==='motion')drawTitleFx(performance.now());
    try{localStorage.setItem('omaha-settings',JSON.stringify({...options,quality:savedQuality,veteran:savedVeteran}));}catch{}
  });
}
updateSettings();
const paintCover=createTitleScene(ui.titleFx,ui.cover);
function drawTitleFx(now){if(mode==='title')paintCover(now,options);}
drawTitleFx(performance.now());
function readyAudio(){
  if(!options.sound)return;
  try{
    if(!audio){
      audio=new AudioContext();
      noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.9),audio.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      soundscape=crossingAudio(audio,noise);
      soundscape.setMusic(options.music);
    }
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  }catch{}
}
function wash(loud=.15,length=.65,cutoff=710){
  if(!options.sound||audio?.state!=='running')return;
  const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),amp=audio.createGain(),now=audio.currentTime;
  source.buffer=noise;filter.frequency.value=cutoff;filter.type='lowpass';
  amp.gain.setValueAtTime(.001,now);amp.gain.linearRampToValueAtTime(loud,now+.13);
  amp.gain.exponentialRampToValueAtTime(.001,now+length);
  source.connect(filter).connect(amp).connect(audio.destination);source.start();source.stop(now+length);
}
const haptic=p=>{if(mobile&&!options.motion&&navigator.vibrate)try{navigator.vibrate(p);}catch{}};
function turn(horizontal,vertical){
  const damp=1-(state?.kit?.id==='frost'?.68:.48)*(state?.aim??0);
  camera.yaw+=horizontal*damp;camera.pitch=clamp(camera.pitch-vertical*damp,-1.16,1.12);
}
let drillSession=false,assaultSession=false,lastPipCap=0,lastPipAmmo=-1,fovKick=0,sprintFov=0;
function moveLook(dx,dy){
  let gain=(mobile?.0038:.0022)*options.sensitivity/100;
  if(mobile&&state&&state.phase!=='boat'){
    const assist=aimAssistDelta(state,camera,aimed||touchFire);
    gain*=assist.damp;
    turn(dx*gain+assist.dYaw,dy*gain-assist.dPitch);
    return;
  }
  turn(dx*gain,dy*gain);
}
function resetInput(){
  aimed=mouseAim=firePress=jumpPress=reloadPress=flarePress=fragPress=barragePress=pendingPhoto=wasAimed=wasBreath=false;keys.clear();touchAct=touchSteady=touchFire=mouseFire=false;lookDrag=null;
  for(const clear of held)clear();
  keySprint=false;lastForward=-Infinity;clearStick();
  if(state)state.sprint=0;
  sprintFov=0;
}
function setMode(next){
  if(next!=='play')soundscape?.mute();
  mode=next;ui.app.dataset.screen=state?'game':'title';ui.hud.hidden=!state;
  ui.hud.dataset.touch=String(mobile);ui.touch.hidden=!mobile;
  if(next==='title')drawTitleFx(performance.now());
}
function show(dialog,back=null){
  if(back?.open)back.close();
  dialog.returnDialog=back;dialog.showModal();
}
function close(dialog){
  if(dialog===ui.rotate)pending=false;
  const back=dialog.returnDialog;dialog.returnDialog=null;dialog.close();
  if(back&&!back.open)back.showModal();
}
enableLayoutEditor(ui,t,()=>show(ui.layoutEditor,ui.settings));
for(const dialog of document.querySelectorAll('dialog')){
  dialog.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>close(dialog)));
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    if(dialog===ui.paused){if(performance.now()-pauseAt>220)resume();return;}
    if(dialog!==ui.result)close(dialog);
  });
}
function launch(event,replay=false,assault=assaultSession,drill=replay?drillSession:directPier){
  if(pending)return;
  assaultSession=Boolean(assault);
  drillSession=Boolean(drill&&!assault&&!classicHarbor);
  if(!replay)mobile=event?.pointerType==='touch'||(event?.pointerType!=='mouse'&&coarse);
  readyAudio();if(mobile&&options.gyro==='on')gyro.enable({gesture:true});
  if(mobile&&!orientation.matches){
    pending=true;show(ui.rotate,replay?ui.result:null);return;
  }
  begin(true,assaultSession);
}
function orientationChanged(){
  if(mode==="title")requestAnimationFrame(drawTitleFx);
  renderer?.resize(options.quality,options.night);
  if(!pending||!orientation.matches)return;
  pending=false;ui.rotate.close();begin(false,assaultSession);
}
orientation.addEventListener('change',orientationChanged);
window.addEventListener('resize',orientationChanged);
function requestLock(){
  if(mobile||!gesture)return;
  freeCursor=false;
  try{
    const promise=ui.viewport.requestPointerLock?.();
    promise?.catch(()=>{});
  }catch{}
}
// Use a single GPU scene for both idle setup and play. No simulation, input
// or clock runs on the hidden scene. Canvas remains interactive during setup.
let staged=null,standbyQueued=false;
function warmAssets(playing){
  primeOpening(options.quality,playing);
  if(staged)return;
  // Fetch the sky and shader modules in parallel after controls are bound.
  boardingImage('dawn.webp');
  import('./launch-render.js').catch(()=>{});
  import('./strand-render.js').catch(()=>{});
  import('./harbor-render.js').catch(()=>{});
  import('./vendor/three.core.min.js').catch(()=>{});
  import('./vendor/three.module.min.js').catch(()=>{});
  import('./tripo-models.js').then(m=>{
    if(!staged&&!renderer?.hardware&&!gpuDisabled&&(mode==='play'||mode==='title')&&!document.hidden)
      m.prepareCast(options.quality);
  }).catch(()=>{});
  import('./beach.js').catch(()=>{});
}
function canStage(){
  const network=navigator.connection;
  return mode==='title'&&!document.hidden&&!gpuDisabled&&!network?.saveData&&!/(^|-)2g/.test(network?.effectiveType??'');
}
function stageBeach(createBeach){
  if(staged||gpuDisabled||renderer?.hardware)return staged;
  const next=createBeach(ui.viewport,()=>{
    if(renderer===next){gpuDisabled=true;useCanvas();}
    else if(staged===next){gpuDisabled=true;staged=null;next.dispose();}
  });
  if(!next){gpuDisabled=true;return null;}
  staged=next;
  next.resize(options.quality,options.night);
  return next;
}
function abandonStage(){
  const old=staged;staged=null;old?.dispose();
}
function warmTitle(){
  if(!canStage())return;
  warmAssets(false);
  import('./physics.js').then(m=>m.warmPhysics()).catch(()=>{});
  if(standbyQueued||staged)return;
  standbyQueued=true;
  import('./beach.js').then(({createBeach})=>{
    const prepare=()=>{
      standbyQueued=false;
      if(!canStage()||state)return;
      try{stageBeach(createBeach);}catch{abandonStage();}
    };
    if(window.requestIdleCallback)window.requestIdleCallback(prepare,{timeout:800});
    else setTimeout(prepare,0);
  }).catch(()=>{standbyQueued=false;});
}
warmTitle();
function enableGpu(){
  if(gpuDisabled||gpuPromise||renderer?.hardware)return;
  gpuPromise=import('./beach.js').then(async({createBeach})=>{
    if(!state)return;
    const next=stageBeach(createBeach);
    if(!next)return;
    await next.board();
    if(!state||staged!==next)return;
    next.resize(options.quality,options.night);
    // Swap only once a real frame has been submitted, including on pause.
    state.night=options.night;state.reducedMotion=options.motion;camera.quiet=options.motion;
    next.render(camera,state);
    renderer.dispose();renderer=next;staged=null;
    next.canvas.style.visibility='';
    ui.viewport.dataset.renderer='webgl2';
  }).catch(err=>{
    console.warn('Keeping Canvas renderer:',err.message);abandonStage();gpuDisabled=true;
  }).finally(()=>{
    gpuPromise=null;
    if(state&&mode==='play'&&!renderer?.hardware&&!gpuDisabled)enableGpu();
  });
}
function useCanvas(){
  const current=renderer;renderer=createCanvas(ui.viewport);
  ui.viewport.dataset.renderer='canvas';
  renderer.resize(options.quality,options.night);
  if(state)renderer.render(camera,state);
  current?.dispose();
}
function renderKillFeed(){
  if(!ui.killFeed)return;
  ui.killFeed.hidden=feedRows.length===0;
  ui.killFeed.replaceChildren(...feedRows.map(r=>{
    const row=document.createElement('div');
    row.className='kfRow';row.dataset.tone=r.tone;row.textContent=r.label;
    return row;
  }));
}
function pushKill(tone,label){
  if(!state||!ui.killFeed)return;
  feedRows.unshift({tone,label,until:state.time+3.8});
  if(feedRows.length>3)feedRows.length=3;
  renderKillFeed();
}
function begin(userGesture,assault=false){
  if(ui.result.open)ui.result.close();
  state?.physics?.dispose();
  for(const arc of ui.hitCompass.children)arc.style.opacity=0;
  if(ui.compassThreats)for(const b of ui.compassThreats.children)b.style.opacity=0;
  delete ui.focus.dataset.hit;ui.focus.style.removeProperty('--confirm');
  ui.hitCaption.hidden=true;ui.danger.style.opacity=0;heartbeatAt=0;
  pendingSpeech=null;activePriority=0;toastUntil=0;cardUntil=0;lastCardPhase='';shownBoatCard=false;
  playedBoatSoon=false;playedShermanNear=false;lastBreachSec=99;lastConvoyIndex=0;lastCableTick=0;lastLampPulse=false;
  landingAlignUntil=0;liveFps=0;prevRenderAt=0;lastPipCap=0;lastPipAmmo=-1;fovKick=sprintFov=0;
  wasAimed=wasBreath=crouched=false;fragPress=barragePress=false;feedRows=[];renderKillFeed();
  delete ui.hud.dataset.scope;delete ui.hud.dataset.breath;
  ui.chapterCard.hidden=true;delete ui.chapterCard.dataset.show;
  ui.arrival.hidden=true;
  ui.tacticalToast.hidden=true;ui.braceBadge.hidden=true;ui.flareBadge.hidden=true;ui.reloadRing.hidden=true;
  ui.skipBoat.hidden=true;ui.swapKit.hidden=true;ui.ammoPips.hidden=true;ui.streakHud.hidden=true;ui.fragHud.hidden=true;
  if(ui.barrageHud)ui.barrageHud.hidden=true;
  ui.requestCover.hidden=true;
  if(ui.crouch)ui.crouch.hidden=true;
  if(ui.barrage)ui.barrage.hidden=true;
  ui.spoken.hidden=true;ui.spoken.dataset.live='false';ui.spokenTag.textContent='';ui.spokenLine.textContent='';
  // Start transfers before physics initialization, Canvas setup and the first WebGL frame.
  // A replay keeps the live GPU scene, not the previous simulation.
  // A lost context or a return to the menu still takes the cold path.
  const reuse=renderer?.hardware&&!gpuDisabled;
  if(!reuse&&!gpuDisabled)warmAssets(true);
  const selected=loadout.select();
  gesture=userGesture;state=createMission(options.veteran,selected.id);state.skin=selected.skin;state.classicHarbor=classicHarbor;
  if(assault)configureAssault(state,true);
  else if(drillSession){
    startPierDrill(state);
    state.physicalY=walkingSurface(state.x,state.z);
  }
  radio=null;
  if(!assault&&!drillSession&&!classicHarbor){
    let name;
    try{name=localStorage.getItem('fl_callsign');}catch{}
    radio=campaignRadio(name);
  }
  ui.pauseRadio.hidden=ui.resultRadio.hidden=!radio;
  ui.mateName.hidden=true;
  delete ui.spoken.dataset.role;
  before=performance.now();openingBeat=-1;statsAt=0;
  const mission=state;
  ui.viewport.dataset.physics='loading';
  import('./physics.js').then(m=>m.createPhysics()).then(physics=>{
    if(state!==mission){physics.dispose();return;}
    mission.physics=physics;
    if((mission.skirmish||mission.drillStart)&&mission.phase!=='boat')physics.regroup(mission);
    ui.viewport.dataset.physics='rapier';
  }).catch(()=>{if(state===mission)ui.viewport.dataset.physics='fallback';});
  if(state.phase==='boat'){
    const eye=passengerEye(state,options.motion);
    Object.assign(camera,{x:eye.x,y:eye.y,z:eye.z,yaw:assault?.05:-.10,fov:63,pitch:assault?-.03:-.050,roll:eye.roll,deckPitch:eye.pitch});
    ui.app.dataset.cinema=String(!options.motion);
  }else{
    Object.assign(camera,{x:state.x,y:walkingSurface(state.x,state.z)+1.66,z:state.z,yaw:drillSession?-1.52:0,fov:63,pitch:drillSession?-.135:-.02,roll:0,deckPitch:0});
    ui.app.dataset.cinema='false';
  }
  lastCameraYaw=camera.yaw;
  soundscape?.reset();
  resetInput();setMode('play');
  if(reuse){
    state.night=options.night;state.reducedMotion=options.motion;camera.quiet=options.motion;
    renderer.resize(options.quality,options.night);
    renderer.render(camera,state);
  }else useCanvas();
  updateHud();
  if(assault)showToast(state.phase==='boat'?'assaultSurfAct':'assaultWave','gold',2.0,{w:1});
  else if(!drillSession){introBeat();if(radio)readRadio();}
  if(!mobile&&userGesture)requestLock();
  if(!reuse)requestAnimationFrame(()=>{if(mode==='play')enableGpu();});
}
function pause(){
  if(mode!=='play')return;
  pauseAt=performance.now();updateHud();refreshOrders();
  resetInput();setMode('paused');if(document.pointerLockElement)document.exitPointerLock();
  ui.photoStatus.hidden=true;show(ui.paused);
}
function resume(){
  if(!state||state.phase==='done')return;
  if(ui.paused.open)ui.paused.close();before=performance.now();prevRenderAt=0;readyAudio();resetInput();setMode('play');gesture=true;requestLock();
  if(!renderer.hardware)enableGpu();
}
function menu(){
  if(ui.paused.open)ui.paused.close();if(ui.result.open)ui.result.close();
  resetInput();state?.physics?.dispose();state=null;radio=null;renderer?.dispose();renderer=null;abandonStage();
  delete ui.app.dataset.cinema;fovKick=sprintFov=0;
  wasAimed=wasBreath=crouched=false;fragPress=barragePress=false;feedRows=[];renderKillFeed();
  delete ui.hud.dataset.scope;delete ui.hud.dataset.breath;
  if(ui.compassThreats)for(const b of ui.compassThreats.children)b.style.opacity=0;
  ui.chapterCard.hidden=true;ui.tacticalToast.hidden=true;ui.braceBadge.hidden=true;ui.flareBadge.hidden=true;ui.reloadRing.hidden=true;
  ui.skipBoat.hidden=true;ui.swapKit.hidden=true;ui.ammoPips.hidden=true;ui.streakHud.hidden=true;ui.fragHud.hidden=true;
  if(ui.barrageHud)ui.barrageHud.hidden=true;
  ui.requestCover.hidden=true;
  if(ui.crouch)ui.crouch.hidden=true;
  if(ui.barrage)ui.barrage.hidden=true;
  ui.spoken.hidden=true;ui.spoken.dataset.live='false';
  setMode('title');ui.play.focus();
}
function time(value){
  return String(Math.floor(value/60)).padStart(2,'0')+':'+String(Math.floor(value%60)).padStart(2,'0');
}
function finish(){
  crouched=false;barragePress=false;
  if(ui.barrageHud)ui.barrageHud.hidden=true;
  ui.requestCover.hidden=true;
  if(ui.crouch)ui.crouch.hidden=true;
  if(ui.barrage)ui.barrage.hidden=true;
  if(ui.cardStatus)ui.cardStatus.hidden=true;
  resetInput();setMode('done');if(document.pointerLockElement)document.exitPointerLock();
  delete ui.app.dataset.cinema;
  const drill=!!state.drillStart;
  const report=!!state.convoy?.defense&&!state.expired;
  ui.result.dataset.defense=String(report);
  ui.pierReport.hidden=ui.pierAgain.hidden=!report;
  ui.pierAgain.textContent=t(drill?'fullReplay':'drillReplay');
  ui.replay.textContent=t(drill?'repeatPier':'replay');
  ui.resultBunkers.nextElementSibling.textContent=t(drill?'drillKills':'bunkersLabel');
  if(report){
    ui.waveRows.replaceChildren(...state.convoy.log.map((wave,i)=>{
      const row=document.createElement('tr');
      const columns=['0'+(i+1)+'  '+t(['westAssault','eastAssault','bothAssault'][i]),
        wave.kills,wave.support,wave.seconds.toFixed(1)+' s'];
      columns.forEach((value,j)=>{
        const cell=document.createElement(j?'td':'th');
        if(!j)cell.scope='row';
        cell.textContent=value;row.append(cell);
      });
      return row;
    }));
  }
  const elapsedSec=elapsed(state);
  const accStr=state.shots?Math.round(((state.playerHits??0)/state.shots)*100)+'%':'—';
  ui.resultTime.textContent=time(elapsedSec);
  ui.resultShots.textContent=String(state.shots);
  ui.resultRegroups.textContent=String(state.regroups);
  if(state.skirmish){
    const slot='first-light-assault-'+(state.veteran?'veteran':'regular');
    let bestScore=state.score??0,bestWave=state.wave??1;
    try{
      const saved=JSON.parse(localStorage.getItem(slot)||'{}');
      if(saved.score>bestScore){bestScore=saved.score;bestWave=saved.wave??bestWave;}
      localStorage.setItem(slot,JSON.stringify({score:bestScore,wave:Math.max(bestWave,state.wave??1)}));
    }catch{}
    ui.result.querySelector('.eyebrow').textContent=t('assaultTag');
    ui.resultTitle.textContent=t('assaultTitle',{w:state.wave??1,score:state.score??0});
    ui.endingText.textContent=t('assaultStory',{w:state.wave??1,kills:state.playerKills??0,headshots:state.headshots??0});
    ui.resultSupport.textContent=t('supportStats',{shots:state.allyShots,n:state.allyKills});
    ui.honours.hidden=true;
    ui.record.hidden=ui.gradeRow.hidden=ui.combatStats.hidden=false;
    ui.record.textContent=t(state.veteran?'expert':'regular')+' · '+t('assaultBest',{score:bestScore,w:bestWave});
    const gradeKey=(state.wave??1)>=4?'gradeS':(state.wave??1)>=3?'gradeA':(state.wave??1)>=2?'gradeB':'gradeC';
    ui.gradeValue.textContent=t(gradeKey);
    ui.resultHeadshots.textContent=String(state.headshots??0);
    ui.resultAccuracy.textContent=accStr;
    ui.resultBunkers.textContent=String(state.bunkersCleared??0);
    if(ui.chapterOneTeaser){
      ui.chapterOneTeaser.hidden=false;
      ui.c1Eyebrow.textContent=t('chapterOneEyebrow');
      ui.c1Title.textContent=t('chapterOneAssaultTitle');
      ui.c1Body.textContent=t('chapterOneAssaultBody');
    }
    lastSummary={skirmish:true,expired:false,veteran:state.veteran,wave:state.wave??1,score:state.score??0,time:time(elapsedSec),shots:state.shots,regroups:state.regroups,headshots:state.headshots??0,acc:accStr,bunkers:String(state.bunkersCleared??0),barrages:state.barragesCalled??0,grade:t(gradeKey),stars:0};
    wash(.11,.84,370);show(ui.result);
    return;
  }
  ui.resultSupport.textContent=drill?t('drillTask'):t('supportStats',{shots:state.allyShots,n:state.allyKills})+' · '+t('lossReport',{n:state.lost+5});
  ui.resultTitle.textContent=t(state.expired?'lateTitle':'harborTitle');
  ui.result.querySelector('.eyebrow').textContent=t(state.expired?'lateTag':drill?'drillTag':'endTag');
  ui.endingText.textContent=t(state.expired?'lateStory':state.leadReplied?'lampEnding':'harborEnding',{n:state.delivered});
  if(radio&&!state.expired)ui.endingText.textContent=radio.ending(state,options.language);
  if(drill&&!state.expired)ui.endingText.textContent=t('drillLine',{k:state.playerKills,a:state.allyKills});
  const awards=drill?state.convoy.log.map((w,i)=>['drillAward',w.kills>0,{n:i+1}]):[['earlyStar',radio?radio.answered:state.leadReplied],['beamStar',state.convoy?.clean===3],['cleanStar',state.regroups===0]];
  ui.honours.hidden=ui.record.hidden=ui.gradeRow.hidden=ui.combatStats.hidden=state.expired;
  let gradeLabel='gradeC',earned=0;
  if(!state.expired){
    const slot=(drill?'first-light-pier-drill-best-':classicHarbor?'first-light-best-':'first-light-defense-best-')+(state.veteran?'veteran':'regular');
    let best=elapsedSec;
    try{
      const last=Number(localStorage.getItem(slot));
      if(last>0&&last<best)best=last;
      localStorage.setItem(slot,String(best));
    }catch{}
    ui.record.textContent=t(state.veteran?'expert':'regular')+' · '+t('personalBest',{time:time(best)});
    earned=awards.filter(([,ok])=>ok).length;
    const bunkersCount=state.bunkersCleared??0;
    gradeLabel=earned===3&&state.regroups===0&&(drill||bunkersCount>=2)?'gradeS':earned>=2?'gradeA':earned>=1?'gradeB':'gradeC';
    ui.gradeValue.textContent=t(gradeLabel);
    ui.resultHeadshots.textContent=String(state.headshots??0);
    ui.resultAccuracy.textContent=accStr;
    ui.resultBunkers.textContent=drill?String(state.playerKills):bunkersCount+' / '+bunkers.length;
  }
  if(ui.chapterOneTeaser){
    ui.chapterOneTeaser.hidden=state.expired||drill;
    if(!state.expired){
      ui.c1Eyebrow.textContent=t('chapterOneEyebrow');
      ui.c1Title.textContent=t('chapterOneTitle');
      ui.c1Body.textContent=t(radio?'onward':'chapterOneBody');
    }
  }
  lastSummary={skirmish:false,drill,kills:state.playerKills,expired:state.expired,veteran:state.veteran,time:time(elapsedSec),shots:state.shots,regroups:state.regroups,headshots:state.headshots??0,acc:accStr,bunkers:(state.bunkersCleared??0)+' / '+bunkers.length,barrages:state.barragesCalled??0,grade:t(gradeLabel),stars:earned};
  ui.honours.replaceChildren(...awards.map(([key,ok,params])=>{
    const label=document.createElement('span');label.dataset.earned=String(ok);
    label.textContent=(ok?'★ ':'☆ ')+t(key,params);return label;
  }));
  wash(.11,.84,370);show(ui.result);
  // Chrome focuses the first action in a modal. Start on the report
  // heading even on screens too short to fit every detail at once.
  ui.replay.focus({preventScroll:true});
  ui.result.scrollTop=0;
}
function paintMessage(entry){
  const {speaker,line}=radio.text(entry,options.language,t);
  ui.spokenTag.textContent=speaker;
  ui.spokenLine.textContent=line;
  ui.spoken.dataset.channel=entry.channel;
  ui.spoken.dataset.role=entry.role??'';
}
function readRadio(){
  const entry=radio.next(state);
  if(entry){
    paintMessage(entry);
    ui.spoken.dataset.live='true';ui.spoken.hidden=false;
    if(options.sound&&entry.channel!=='log')soundscape?.radioClick(entry.channel==='ellis');
  }else if(state.time>=radio.until&&!ui.spoken.hidden){
    ui.spoken.dataset.live='false';ui.spoken.hidden=true;
  }
}
function showLog(back){
  if(!radio)return;
  ui.radioStamp.textContent=t('radioUnit')+'   /   '+radio.call(options.language);
  const rows=document.createDocumentFragment();
  let group;
  for(const entry of radio.log){
    const msg=radio.text(entry,options.language,t);
    const phase=entry.phase==='done'?'won':entry.phase;
    if(phase!==group){
      group=phase;
      const heading=document.createElement('li');
      heading.className='radioStage';heading.textContent=t(group+'Act');
      rows.append(heading);
    }
    const item=document.createElement('li');
    item.dataset.channel=entry.channel;
    item.dataset.role=entry.role??'';
    const stamp=document.createElement('time'),speaker=document.createElement('b'),line=document.createElement('span');
    stamp.textContent=time(entry.time);
    speaker.textContent=msg.speaker;line.textContent=msg.line;
    item.append(stamp,speaker,line);rows.append(item);
  }
  ui.radioRows.replaceChildren(rows);
  show(ui.transcript,back);
  ui.radioRows.scrollTop=back===ui.paused?ui.radioRows.scrollHeight:0;
}
ui.pauseRadio.addEventListener('click',()=>showLog(ui.paused));
ui.resultRadio.addEventListener('click',()=>showLog(ui.result));
function speak(key,seconds=2.8,extra={}){
  if(state?.skirmish)return;
  if(radio){radio.say(state,key,seconds,key==='resupply'?{touch:mobile}:extra);return;}
  const {speakerKey,channel,priority}=speechMeta(key);
  if(ui.spoken.dataset.live==='true'&&state.time<noticeUntil-.4&&priority<activePriority){
    if(!pendingSpeech||priority>=speechMeta(pendingSpeech.key).priority)pendingSpeech={key,seconds,extra};
    return;
  }
  const line=t(key==='resupply'&&mobile?'resupplyTouch':key,extra);
  ui.spokenTag.textContent=t(speakerKey);
  ui.spokenLine.textContent=line;
  ui.spoken.dataset.channel=channel;
  ui.spoken.dataset.live='true';
  ui.spoken.hidden=false;
  noticeUntil=state.time+(state?.phase==='boat'?Math.min(seconds*1.45,4.5):Math.min(seconds,3.2));
  activePriority=priority;
  if(options.sound&&['ellis','squad','coxswain','harbor'].includes(channel))soundscape?.radioClick(channel==='ellis');
  state.commsLog??=[];
  if(state.commsLog.at(-1)?.line!==line){
    state.commsLog.push({speaker:speakerKey,line,channel,time:state.time});
    if(state.commsLog.length>12)state.commsLog.shift();
  }
}
function showChapterCard(){}
function showToast(key,tone='gold',seconds=1.8,params={}){
  ui.tacticalToast.textContent=t(key,params);
  ui.tacticalToast.dataset.tone=tone;
  ui.tacticalToast.hidden=false;
  toastUntil=state.time+seconds;
}
function introBeat(){
  if(radio){radio.approach(state);return;}
  const next=state.time<4?0:state.time<8.6?1:state.time<15?2:3;
  if(next===openingBeat)return;
  openingBeat=next;
  // Do not contradict or cut off the acknowledgement with a lost-lamp cue.
  if(next>0&&state.leadReplied)return;
  speak(['early','boatControls','boatLoss','boatLine'][next],[2.8,3.0,3.2,3.2][next]);
  wash(next===2?.23:.13,.84,next===2?465:760);
}
function bindHeld(el,start,move,end){
  let id=null;
  function release(e){if(id===null)return;const old=id;id=null;if(el.hasPointerCapture(old))el.releasePointerCapture(old);end(e);}
  held.push(release);
  el.addEventListener('pointerdown',e=>{
    if(mode!=='play'||!mobile||id!==null||e.button!==0)return;
    e.preventDefault();el.setPointerCapture(e.pointerId);id=e.pointerId;start(e);
  });
  if(move)el.addEventListener('pointermove',e=>{if(e.pointerId===id)move(e);});
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    el.addEventListener(event,e=>{if(e.pointerId===id)release(e);});
  }
}
function canSprint(){
  return state&&mode==='play'&&!state.recover&&state.phase!=='boat'&&state.phase!=='won'&&state.phase!=='done'
    &&!crouched&&!aimed&&!mouseAim&&!touchSteady&&!keys.has('ShiftLeft')&&!keys.has('ShiftRight');
}
function showStick(status){
  if(ui.stick.dataset.run===status&&ui.runGate.lang===options.language)return;
  ui.runGate.lang=options.language;
  ui.stick.dataset.run=status;
  ui.runGate.disabled=status!=='locked';
  ui.runGate.lastElementChild.textContent=t(status==='locked'?'runStop':status==='armed'?'runRelease':'runSlide');
}
function clearStick(){
  stick=releaseStick(stick,false);ui.stick.firstElementChild.style.transform='';showStick('idle');
}
let grip;
function startStick(e){
  clearStick();
  const r=ui.stick.getBoundingClientRect(),scale=r.width/ui.stick.offsetWidth;
  // Keep the lock lane reachable with large sticks and custom HUD positions.
  const cy=r.top+r.height/2,gate=Math.max(.41*r.width,Math.min(.68*r.width,cy-32*scale));
  ui.stick.style.setProperty('--gate',gate/scale+'px');
  grip={cx:r.left+r.width/2,cy,width:r.width,scale,gate:gate-.06*r.width};
  stickUpdate(e);
}
function stickUpdate(e){
  const {cx,cy,width,scale,gate}=grip;
  const point=stickVector(e.clientX-cx,cy-e.clientY,width,gate,stick,canSprint());
  if(point.armed&&!stick.armed)haptic(12);
  stick=point;
  const reach=width*.35/scale;
  ui.stick.firstElementChild.style.transform='translate('+stick.x*reach+'px,'+(-stick.z*reach)+'px)';
  showStick(stick.armed?'armed':stick.sprint?'running':'drag');
}
let lastX=0,lastY=0;
bindHeld(ui.stick,startStick,stickUpdate,e=>{
  if(e?.type==='pointerup')stickUpdate(e);
  stick=releaseStick(stick,e?.type==='pointerup'&&canSprint());
  if(!stick.locked){clearStick();return;}
  ui.stick.firstElementChild.style.transform='translateY(-88%)';showStick('locked');
});
ui.runGate.addEventListener('pointerdown',e=>{
  if(stick.locked){e.preventDefault();e.stopPropagation();clearStick();}
});
ui.runGate.addEventListener('click',()=>{if(stick.locked)clearStick();});
bindHeld(ui.look,e=>{lastX=e.clientX;lastY=e.clientY;},e=>{moveLook(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY;},()=>{});
function heldLook(button,onChange){
  let x=0,y=0;
  bindHeld(button,e=>{x=e.clientX;y=e.clientY;onChange(true);},e=>{
    moveLook(e.clientX-x,e.clientY-y);x=e.clientX;y=e.clientY;
  },()=>onChange(false));
}
bindHeld(ui.jump,()=>{jumpPress=true;},null,()=>{});
bindHeld(ui.reload,()=>{reloadPress=true;},null,()=>{});
let aimX=0,aimY=0;
bindHeld(ui.aim,e=>{aimed=!aimed;aimX=e.clientX;aimY=e.clientY;},e=>{
  moveLook(e.clientX-aimX,e.clientY-aimY);aimX=e.clientX;aimY=e.clientY;
},()=>{});
heldLook(ui.assist,on=>{if(on&&ui.assist.dataset.flare==='true')flarePress=true;else touchAct=on;});
heldLook(ui.fire,on=>{touchFire=on;if(on)firePress=true;});
bindHeld(ui.steady,()=>{touchSteady=true;if(stick.locked)clearStick();},null,()=>{touchSteady=false;});
function triggerBarrage(){
  if(!state||mode!=='play'||state.phase==='boat'||state.recover>0)return;
  const ch=Math.floor(state.barrageCharge??0);
  if(state.barrage){showToast('barrageCallToast','gold',1.2);return;}
  if(ch<100){showToast('barrageCharging','gold',1.3,{n:ch});return;}
  barragePress=true;
}
bindHeld(ui.frag,()=>{
  if(state&&state.phase!=='boat'&&!state.recover){
    if((state.frags??0)<=0)showToast('fragOut','gold',1.2);
    else fragPress=true;
  }
},null,()=>{});
function callSquad(){
  if(mode!=='play'||!state)return;
  const key=requestCover(state,camera.yaw,camera.pitch);
  if(key)showToast(key,'gold',key==='coverPending'?3:1.2,{n:Math.ceil(state.coverReady-state.time)});
  statsAt=0;
}
bindHeld(ui.requestCover,callSquad,null,()=>{});
bindHeld(ui.crouch,()=>{
  if(state&&state.phase!=='boat'&&!state.recover){
    crouched=!crouched;
    if(options.sound)soundscape?.crouchCloth?.(crouched);
    haptic(10);
  }
},null,()=>{});
bindHeld(ui.barrage,()=>{triggerBarrage();},null,()=>{});
// PointerDown/Up only report the first and last held mouse buttons.
// Mouse events keep the two buttons independent when the user chords them.
let buttonTime=-Infinity,lockX=0,lockY=0;
document.addEventListener('mousedown',e=>{
  if(!document.pointerLockElement){lockX=e.clientX;lockY=e.clientY;}
},true);
ui.viewport.addEventListener('mousedown',e=>{
  if(mode!=='play'||mobile)return;
  e.preventDefault();buttonTime=e.timeStamp;
  if(e.button===0){firePress=mouseFire=true;if(!document.pointerLockElement){gesture=true;requestLock();}}
  if(e.button===2)mouseAim=true;
  if(e.button===1||e.button===2){lookDrag=e.button;lastX=e.clientX;lastY=e.clientY;}
});
ui.viewport.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('mouseup',e=>{
  buttonTime=e.timeStamp;
  if(e.button===2)mouseAim=false;
  if(e.button===0)mouseFire=false;
  if(e.button===lookDrag)lookDrag=null;
});
window.addEventListener('pointercancel',e=>{if(e.pointerType==='mouse')resetInput();});
window.addEventListener('blur',()=>{if(!mobile&&mode==='play')pause();else resetInput();});
document.addEventListener('pointerlockchange',()=>{
  const wasLocked=locked;
  locked=document.pointerLockElement===ui.viewport;
  if(wasLocked&&!locked&&!freeCursor&&!mobile&&mode==='play')pause();
});
document.addEventListener('mousemove',e=>{
  if(mode!=='play'||mobile)return;
  if(document.pointerLockElement){
    const x=e.movementX,y=e.movementY;
    if(!x&&!y)return;
    // Some locked cursors warp to the window origin on mouse-button changes.
    // Ignore only the first implausible origin delta, preserving normal drags.
    const fromLockPoint=Math.abs(x+lockX)<2&&Math.abs(y+lockY)<2;
    // Chromium can retain the locked client coordinates while reporting
    // movement all the way to (0,0) on a button transition.
    const resetDelta=fromLockPoint||(Math.abs(x+e.clientX)<2&&Math.abs(y+e.clientY)<2);
    const warp=(resetDelta||(!e.clientX&&!e.clientY&&e.timeStamp-buttonTime<100))&&!e.buttons&&
      x<=0&&y<=0&&(Math.abs(x)>innerWidth*.23||Math.abs(y)>innerHeight*.23);
    buttonTime=-Infinity;
    if(!warp)moveLook(x,y);
  }
  else if(lookDrag!==null){moveLook(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY;}
});
function cycleKit(id){
  if(!state||mode!=='play'||state.phase==='boat'||state.recover>0)return;
  if(switchKit(state,id)){
    if(options.sound)soundscape?.equipWeapon?.(state.kit.id);
    lastPipCap=0;statsAt=0;updateHud();
  }
}
document.addEventListener('keydown',e=>{
  if(mode==='title'&&e.code==='Enter'&&!e.repeat&&e.target===document.body&&!document.querySelector('dialog[open]')){
    e.preventDefault();launch(e,false,false);return;
  }
  if(mode==='paused'&&ui.paused.open&&!e.repeat&&e.code==='KeyP'){e.preventDefault();captureStill();return;}
  if(mode!=='play')return;
  if(e.code==='Tab'&&!mobile){e.preventDefault();if(!e.repeat)pause();return;}
  if(e.code==='Escape'){e.preventDefault();pause();return;}
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  if(e.altKey||e.metaKey)return;
  // Prevent browser shortcuts from stealing movement and actions while playing.
  if(['KeyW','KeyA','KeyS','KeyD','KeyF','KeyG','KeyR','KeyQ','KeyP','KeyB','KeyE','KeyX','KeyC','KeyV','Digit1','Digit2','Digit3','ControlLeft','ControlRight'].includes(e.code))e.preventDefault();
  if(e.code==='KeyV'&&!mobile){
    if(!e.repeat){
      if(document.pointerLockElement){
        freeCursor=true;mouseFire=mouseAim=firePress=false;lookDrag=null;
        document.exitPointerLock();
      }else{gesture=true;requestLock();}
    }
    return;
  }
  if(e.code==='Enter'&&!mobile&&state.phase==='boat'){
    e.preventDefault();if(!e.repeat)ui.skipBoat.click();return;
  }
  if(!e.repeat&&e.code==='KeyW'){
    keySprint=e.timeStamp-lastForward<310;lastForward=e.timeStamp;
  }
  if(!e.repeat&&e.code==='KeyX')flarePress=true;
  if(!e.repeat&&e.code==='Space')jumpPress=true;
  if(!e.repeat&&e.code==='KeyF')firePress=true;
  if(!e.repeat&&e.code==='KeyR')reloadPress=true;
  if(!e.repeat&&e.code==='KeyQ')aimed=!aimed;
  if(!e.repeat&&!e.ctrlKey&&e.code==='KeyT')callSquad();
  if(!e.repeat&&e.code==='KeyB')triggerBarrage();
  if(!e.repeat&&e.code==='KeyC'){
    if(state.phase!=='boat'&&!state.recover){
      crouched=!crouched;
      if(options.sound)soundscape?.crouchCloth?.(crouched);
      statsAt=0;
    }
  }
  if(!e.repeat&&e.code==='KeyP'){e.preventDefault();if(!capturing)pendingPhoto=true;return;}
  if(!e.repeat&&e.code==='KeyG'){
    if(state.phase!=='boat'&&!state.recover){
      if((state.frags??0)<=0)showToast('fragOut','gold',1.2);
      else fragPress=true;
    }
  }
  if(!e.repeat&&/^(Digit|Numpad)[123]$/.test(e.code)){
    cycleKit(['dawn','swift','frost'][Number(e.code.at(-1))-1]);
  }
  keys.add(e.code);
});
document.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyW')keySprint=false;});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(mode==='title')warmTitle();});
ui.playAssault?.addEventListener('click',e=>launch(e,false,true));
ui.play.addEventListener('click',e=>launch(e,false,false));
ui.replay.addEventListener('click',event=>launch(event,true,assaultSession));
ui.pierAgain.addEventListener('click',event=>launch(event,true,false,!drillSession));
ui.skipBoat?.addEventListener('click',e=>{
  e.stopPropagation();
  if(!state||mode!=='play'||!skipCrossing(state))return;
  if(radio){speak('landing');}
  state.physics?.regroup(state);
  camera.yaw=0;camera.pitch=-.02;camera.roll=0;camera.deckPitch=0;
  ui.app.dataset.cinema='false';
  ui.spoken.hidden=true;ui.spoken.dataset.live='false';
  wash(.24,.6,490);statsAt=0;updateHud();
});
ui.swapKit?.addEventListener('click',e=>{e.stopPropagation();cycleKit();});
ui.fragHud?.addEventListener('click',e=>{
  e.stopPropagation();
  if(mode!=='play'||!state||state.phase==='boat'||state.recover>0)return;
  if((state.frags??0)<=0){showToast('fragOut','gold',1.2);return;}
  fragPress=true;
});
ui.barrageHud?.addEventListener('click',e=>{e.stopPropagation();triggerBarrage();});
async function openTripoLab(){
  if(!tripoLab){
    tripoPromise??=import('./tripo-lab.js').then(m=>m.createTripoLab(ui,()=>options.language,show,close,()=>ui.chooseKit?.click())).catch(err=>{tripoPromise=null;throw err;});
    try{tripoLab=await tripoPromise;}catch{return;}
  }
  tripoLab.open(t);
}
ui.tripoLabButton?.addEventListener('click',openTripoLab);
ui.settingsButton.addEventListener('click',()=>show(ui.settings));
ui.controlsButton.addEventListener('click',()=>show(ui.controls));
ui.historyButton.addEventListener('click',()=>show(ui.history));
ui.resultHistory.addEventListener('click',()=>show(ui.history,ui.result));
// Pause on press, including a second touch while the stick is held.
// A drag or cancelled release need not generate a synthetic click.
ui.pause.addEventListener('pointerdown',e=>{
  if(mode!=='play'||e.button!==0)return;
  e.stopPropagation();e.preventDefault();pause();
},{capture:true});
ui.pause.addEventListener('click',e=>{
  e.stopPropagation();
  if(mode==='play')pause(); // keyboard and assistive activation
});
let capturing=false;
async function captureFromCanvas(snapshot,fromKey=false){
  if(capturing||!snapshot||!renderer)return;
  capturing=true;
  if(ui.saveStill)ui.saveStill.disabled=true;
  if(!fromKey&&ui.photoStatus){ui.photoStatus.hidden=false;ui.photoStatus.textContent=t('preparingPhoto');}
  try{
    const {canvas}=renderer,w=canvas.width,h=canvas.height,size=w+' × '+h;
    const out=document.createElement('canvas');out.width=w;out.height=h;
    const ctx2d=out.getContext('2d');
    if(!ctx2d)throw Error('No 2D context');
    ctx2d.drawImage(canvas,0,0);
    const blob=await new Promise(resolve=>out.toBlob(resolve,'image/png'));
    if(!blob?.size)throw Error('Empty frame');
    if(state!==snapshot)return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='first-light-'+snapshot.phase+'-'+Math.floor(snapshot.time*1000)+'.png';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    if(options.sound)soundscape?.photoShutter?.();
    if(fromKey)showToast('photoQuickSaved','gold',1.8,{size});
    else if(ui.photoStatus){ui.photoStatus.hidden=false;ui.photoStatus.textContent=t('photoSaved',{size});}
  }catch{
    if(fromKey)showToast('photoFailed','gold',1.8);
    else if(ui.photoStatus){ui.photoStatus.hidden=false;ui.photoStatus.textContent=t('photoFailed');}
  }
  finally{capturing=false;if(ui.saveStill)ui.saveStill.disabled=false;}
}
function captureStill(){
  if(capturing||mode!=='paused'||!state||!renderer)return;
  renderer.render(camera,state);
  return captureFromCanvas(state,false);
}
ui.saveStill.addEventListener('click',()=>captureStill());
ui.saveCard?.addEventListener('click',async()=>{
  if(!lastSummary||ui.saveCard.disabled)return;
  ui.saveCard.disabled=true;
  try{
    const c=document.createElement('canvas');c.width=1200;c.height=630;
    const g=c.getContext('2d'),zh=options.language==='zh';
    const bg=g.createLinearGradient(0,0,1200,630);
    bg.addColorStop(0,'#0b1518');bg.addColorStop(.55,'#152324');bg.addColorStop(1,'#292016');
    g.fillStyle=bg;g.fillRect(0,0,1200,630);
    const sun=g.createRadialGradient(990,90,20,990,90,520);
    sun.addColorStop(0,'rgba(242,195,134,0.28)');sun.addColorStop(1,'rgba(242,195,134,0)');
    g.fillStyle=sun;g.fillRect(0,0,1200,630);
    g.strokeStyle='rgba(242,195,134,0.52)';g.lineWidth=2;g.strokeRect(26,26,1148,578);
    g.strokeStyle='rgba(211,214,199,0.18)';g.lineWidth=1;g.strokeRect(36,36,1128,558);
    g.fillStyle='#f2c386';g.font='700 18px ui-monospace,Consolas,monospace';
    g.fillText(t(lastSummary.skirmish?'assaultTag':lastSummary.expired?'lateTag':lastSummary.drill?'drillTag':'endTag').toUpperCase(),68,84);
    g.fillStyle='#f4f0e5';g.font='700 44px system-ui,-apple-system,sans-serif';
    g.fillText(zh?'奧馬哈：天光初現 · 嘉獎紀念卡':'FIRST LIGHT · NEPTUNE VANGUARD',68,142);
    g.fillStyle='#bac7bf';g.font='600 22px system-ui,-apple-system,sans-serif';
    const sub=ui.resultTitle.textContent+'  ·  '+t(lastSummary.veteran?'expert':'regular');
    g.fillText(sub,68,184);
    // Right grade medallion
    g.save();g.translate(1035,136);
    g.beginPath();g.arc(0,0,66,0,Math.PI*2);g.fillStyle='rgba(58,43,19,0.72)';g.fill();
    g.lineWidth=3;g.strokeStyle='#f2c386';g.stroke();
    g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#ffe8ba';g.font='800 50px system-ui,-apple-system,sans-serif';
    g.fillText(lastSummary.grade,0,lastSummary.skirmish||lastSummary.expired?0:-8);
    if(!lastSummary.skirmish&&!lastSummary.expired){
      g.fillStyle='#f2c386';g.font='700 18px system-ui,sans-serif';
      g.fillText('★'.repeat(lastSummary.stars)+'☆'.repeat(3-lastSummary.stars),0,36);
    }
    g.restore();
    // 6-tile combat & tactical summary grid
    const labels=zh?['作戰時間','命中率','爆頭次數','摧毀碉堡',t('barragesLabel'),'重整次數']:['TIME','ACCURACY','HEADSHOTS','BUNKERS',t('barragesLabel'),'REGROUPS'];
    const vals=[lastSummary.time,lastSummary.acc,String(lastSummary.headshots),lastSummary.bunkers,String(lastSummary.barrages??0),String(lastSummary.regroups)];
    if(lastSummary.drill){labels[3]=t('drillKills');vals[3]=String(lastSummary.kills);}
    for(let i=0;i<6;i++){
      const col=i%3,row=Math.floor(i/3),x=68+col*360,y=246+row*126;
      g.fillStyle='rgba(12,22,25,0.78)';g.fillRect(x,y,338,104);
      g.strokeStyle='rgba(242,195,134,0.3)';g.lineWidth=1;g.strokeRect(x,y,338,104);
      g.fillStyle='#a8b7af';g.font='700 15px ui-monospace,Consolas,monospace';g.fillText(labels[i],x+22,y+34);
      g.fillStyle='#f6f2e6';g.font='700 34px ui-monospace,Consolas,monospace';g.fillText(vals[i],x+22,y+78);
    }
    // Footer strip
    g.fillStyle='#f2c386';g.font='700 16px ui-monospace,Consolas,monospace';
    g.fillText('TRIPOTHON S1.5 · CHAPTER ZERO · TRIPO 3D × WEBGL2 / WEBGPU',68,554);
    g.textAlign='right';g.fillStyle='#b8c4bc';
    g.fillText('goddog8787.github.io/first-light-omaha',1132,554);
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
    if(!blob?.size)throw Error('Card export failed');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='first-light-commendation-'+(lastSummary.skirmish?'assault':lastSummary.drill?'pier':'chapter-zero')+'.png';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    if(options.sound)soundscape?.photoShutter?.();
    if(ui.cardStatus){ui.cardStatus.hidden=false;ui.cardStatus.textContent=t('cardSaved');}
  }catch{}
  finally{ui.saveCard.disabled=false;}
});
ui.pauseControls.addEventListener('click',()=>show(ui.controls,ui.paused));
ui.pauseSettings.addEventListener('click',()=>show(ui.settings,ui.paused));
ui.resume.addEventListener('click',e=>{
  if(mode==='paused'&&(!e.detail||performance.now()-pauseAt>180))resume();
});
ui.leave.addEventListener('click',menu);
ui.resultMenu.addEventListener('click',menu);
// Relative heading in the fictional chapter: zero faces inland.
for(let i=-2;i<=10;i++){
  const mark=document.createElement('b');mark.style.left=i*108+'px';
  mark.textContent=['S','SW','W','NW','N','NE','E','SE'][(i+8)%8];
  ui.bearing.append(mark);
}
function compass(angle){
  if(mobile)return;
  const turns=camera.yaw/(Math.PI*2);
  const tr='translate3d('+(-864*(turns-Math.floor(turns))).toFixed(2)+'px,0,0)';
  if(ui.bearing.style.transform!==tr)ui.bearing.style.transform=tr;
  const hideHeading=angle==null;
  if(ui.heading.hidden!==hideHeading)ui.heading.hidden=hideHeading;
  if(!hideHeading){
    const hLeft=(50+clamp(angle*43,-45,45)).toFixed(2)+'%';
    if(ui.heading.style.left!==hLeft)ui.heading.style.left=hLeft;
  }
  if(ui.compassThreats&&state){
    const dots=ui.compassThreats.children,threats=threatSources(state,dots.length);
    for(let i=0;i<dots.length;i++){
      const th=threats[i],el=dots[i];
      if(!th){if(el.style.opacity!=='0')el.style.opacity='0';continue;}
      const b=hitAngle(th.origin,state.x,state.z,camera.yaw);
      const left=(50+clamp(b*43,-45,45)).toFixed(1)+'%';
      const op=th.fade.toFixed(2);
      if(el.style.left!==left)el.style.left=left;
      if(el.style.opacity!==op)el.style.opacity=op;
    }
  }
}
function quickKeys(s){
  const index=phases.indexOf(s.phase);
  ui.hud.dataset.stage=s.phase;
  for(let i=0;i<phases.length;i++)ui.phaseStrip.children[i].className=i===index?'active':index<0||i<index?'complete':'';
  const bReadyHud=Math.floor(s.barrageCharge??0)>=100&&!s.barrage;
  const tag=[options.language,s.phase,s.convoy?.task,s.leadReplied,s.flareCharge,!!s.reloadUntil,s.ammo===0,(s.frags??0)>0,bReadyHud,document.pointerLockElement===ui.viewport].join();
  if(tipKey===tag)return;
  tipKey=tag;
  const key=(code,text)=>{
    const item=document.createElement('span'),cap=document.createElement('kbd');
    cap.textContent=code;item.append(cap,t(text));return item;
  };
  const look=key(document.pointerLockElement===ui.viewport?'MOUSE':'MMB','quickLook');
  const entries=[key('Tab','quickPause')];
  if(s.phase==='boat'){
    entries.push(look);
    if(!s.skirmish&&!s.leadReplied)entries.push(key('E','quickSignal'));
    entries.push(key('Shift','braceDeck'));
  }else if(s.skirmish){
    entries.push(key('RMB','aim'),key('LMB','quickFire'),key('R','reload'),key('C','crouch'),key('1-3','swapWeapon'));
    if((s.frags??0)>0)entries.push(key('G','frag'));
    if(bReadyHud)entries.push(key('B','barrage'));
    if(s.flareCharge)entries.push(key('X','flare'));
  }else if(s.phase==='gate'||s.phase==='convoy'&&s.convoy?.task!=='guard'){
    const task=s.convoy?.task;
    entries.push(key('WASD','quickMove'),key('E',task==='pickup'?'carryKey':task==='connect'?'joinKey':'actButton'));
  }else if(index>=0){
    entries.push(key('RMB','aim'),key('LMB','quickFire'),key('R','reload'),key('C','crouch'),key('1-3','swapWeapon'));
    if((s.frags??0)>0)entries.push(key('G','frag'));
    if(bReadyHud)entries.push(key('B','barrage'));
    if(s.flareCharge)entries.push(key('X','flare'));
  }
  if(canOrder(s))entries.splice(1,0,key('T','coverButton'));
  entries.splice(1,0,key('V','cursorKey'),s.phase==='boat'?key('Enter','skipBoat'):key('W + Ctrl','sprintKey'));
  ui.tips.replaceChildren(...entries);
}
function shieldHud(s){
  const left=s.protectedUntil-s.time;
  if(left>0&&!s.recover&&s.phase!=='won'&&s.phase!=='done'){
    const text=(options.language==='zh'?'保護 ':'Safe ')+(Math.max(1,Math.ceil(left*10-1e-8))/10).toFixed(1)+'s';
    if(ui.vitals.dataset.shield!==text)ui.vitals.dataset.shield=text;
  }else if(ui.vitals.hasAttribute('data-shield'))delete ui.vitals.dataset.shield;
}
// Show a correction only while the signal is held, so the destination
// and its distance stay visible the rest of the time.
function aimHint(s,p){
  const yaw=hitAngle(p,s.x,s.z,camera.yaw);
  const boat=s.phase==='boat';
  const eye=boat?passengerEye(s,false).y:(s.physicalY??0)+1.66;
  const pitch=Math.atan2(p.y-eye,Math.hypot(p.x-s.x,p.z-s.z))-camera.pitch;
  // Compare against the actual signal cone on each axis, ignoring view bob.
  const horizontal=boat?.36:Math.acos(s.convoy.task==='buoy'?.988:s.veteran?.986:.96);
  const vertical=boat?.28:s.veteran?.16:.24;
  const arrow=Math.abs(yaw)/horizontal>Math.abs(pitch)/vertical?(yaw<0?'←':'→'):(pitch<0?'↓':'↑');
  return t('alignLamp',{arrow});
}
function updateHud(){
  shieldHud(state);
  const s=state,p=s.skirmish?null:navigationTarget(s),phase=s.phase==='done'?'won':s.phase;
  ui.hud.dataset.stage=s.phase;
  if(!mobile)quickKeys(s);
  ui.hud.dataset.kit=s.kit.id;
  if(s.skirmish&&phase==='boat'){
    ui.act.textContent=t('assaultSurfAct')+(s.veteran?' · '+t('expert'):'');
    ui.objective.textContent=t('assaultSurfObjective',{w:s.wave??1});
    ui.tracking.textContent=t('boatAct')+' · '+time(Math.ceil(crossingRemaining(s.time)));
  }else if(s.skirmish){
    const left=waveRemaining(s);
    ui.act.textContent=t('assaultAct',{w:s.wave??1})+' · '+t('mod_'+(s.waveModifier||'vanguard'))+(s.veteran?' · '+t('expert'):'');
    ui.objective.textContent=t('assaultObjective',{n:left});
    ui.tracking.textContent=t('livesLeft',{n:s.lives??3})+' · '+t('guardsRepelled')+' '+(s.playerKills??0);
  }else{
    ui.act.textContent=t(phase+'Act');
    ui.objective.textContent=t(phase+'Objective',{goal:shoreGoal(s)});
    if(options.language==='en'){
      if(phase==='boat'&&!s.leadReplied)ui.objective.textContent=t('leadLaunch');
      if(p===breachExit)ui.objective.textContent=t('waypoint');
      if(phase==='gate'&&Number.isFinite(s.breachAt))ui.objective.textContent=t('countdown');
    }
    if(phase==='wall'&&(shoreCount(s)>=shoreGoal(s)||s.waypoint<2)){
      ui.objective.textContent=t(s.waypoint===1&&ui.viewport.dataset.renderer!=='webgl2'?'wreckName':['reachTide','reachWreck','reachWall'][Math.min(s.waypoint,2)]);
    }
    if(s.veteran)ui.act.textContent+=' · '+t('expert');
    ui.tracking.textContent=p?t(p.label)+' · '+t('distance',{n:Math.ceil(Math.hypot(s.x-p.x,s.z-p.z))}):
      phase==='boat'?time(Math.ceil(crossingRemaining(s.time))):t('victoryProgress');
  }
  if(radio&&phase==='won'&&!s.expired){
    ui.objective.textContent=t('medicsLanded');
    ui.tracking.textContent=t('rollNow');
  }
  const inside=!s.skirmish&&onObjective(s);
  ui.actionPrompt.hidden=!inside||!!s.recover;
  if(inside)ui.actionText.textContent=t(phase==='gate'?'turnWinch':'autoCapture',
    {key:mobile?t('actButton'):'E',n:Math.floor(100*s.control)});
  if(inside&&p&&!p.seconds)ui.actionText.textContent=t('routeHint');
  if(!s.skirmish&&phase==='head'&&ridgeCount(s)<ridgeGoal(s))ui.tracking.textContent=t('guardCount',{n:ridgeCount(s),goal:ridgeGoal(s)})+' · '+t(p.label);
  if(inside&&phase==='head'&&ridgeCount(s)<ridgeGoal(s))ui.actionText.textContent=t('guardCount',{n:ridgeCount(s),goal:ridgeGoal(s)});
  ui.actionBar.style.width=(s.control*100)+'%';
  ui.fire.hidden=!['wall','gate','head','quay','convoy'].includes(phase);
  const signal=!s.skirmish&&(phase==='convoy'||(phase==='gate'&&inside&&!Number.isFinite(s.breachAt)));
  const armed=!ui.fire.hidden;
  ui.assist.hidden=!armed||(!signal&&!s.flareCharge);
  ui.assist.dataset.flare=String(!signal);
  ui.assist.textContent=t(signal?'actButton':'flare');
  for(const button of [ui.aim,ui.reload,ui.jump,ui.steady,ui.frag])button.hidden=!armed;
  ui.steady.hidden=phase!=='boat'&&!armed;
  const caption=t(phase==='boat'?'braceDeck':'steady');
  if(ui.steady.textContent!==caption)ui.steady.textContent=caption;
  ui.skipBoat.hidden=phase!=='boat';
  ui.swapKit.hidden=!armed||!!s.recover;
  if(!ui.swapKit.hidden){
    const kitLabel=options.language==='zh'?s.kit.zh:s.kit.en;
    const swapText=mobile?kitLabel:(t('swapWeapon')+' · '+kitLabel);
    if(ui.swapKit.textContent!==swapText)ui.swapKit.textContent=swapText;
  }
  ui.ammo.hidden=!armed;
  ui.ammo.textContent=s.reloadUntil?t('reloading'):String(s.ammo)+' / '+s.kit.capacity;
  const lowAmmo=String(!s.reloadUntil&&s.ammo>0&&s.ammo<=Math.max(2,Math.ceil(s.kit.capacity*.25)));
  ui.ammo.dataset.low=lowAmmo;
  ui.ammo.dataset.empty=String(!s.reloadUntil&&s.ammo===0);
  ui.ammoPips.dataset.low=lowAmmo;
  ui.ammoPips.hidden=!armed||!!s.recover;
  if(!ui.ammoPips.hidden&&(lastPipCap!==s.kit.capacity||lastPipAmmo!==s.ammo)){
    if(lastPipCap!==s.kit.capacity){
      lastPipCap=s.kit.capacity;
      ui.ammoPips.replaceChildren(...Array.from({length:s.kit.capacity},()=>document.createElement('i')));
    }
    lastPipAmmo=s.ammo;
    for(let i=0;i<ui.ammoPips.children.length;i++)ui.ammoPips.children[i].className=i<s.ammo?'':'spent';
  }
  const frags=s.frags??0;
  ui.fragHud.hidden=!armed||!!s.recover;
  ui.fragCount.textContent=String(frags);
  ui.fragHud.dataset.empty=String(frags<=0);
  ui.frag.dataset.empty=String(frags<=0);
  const fragText=t('frag')+'\n'+frags;
  if(ui.frag.textContent!==fragText)ui.frag.textContent=fragText;
  if(mobile){
    ui.runGate.hidden=!armed||!!s.recover||crouched||aimed||touchSteady;
    if(ui.runGate.hidden&&stick.locked)clearStick();
  }
  ui.requestCover.hidden=!canOrder(s);
  if(!ui.requestCover.hidden){
    const sec=Math.ceil(s.coverReady-s.time),active=s.coverOrder?.answered;
    const label=t('coverButton')+(sec>0?'\n'+sec:s.coverOrder?'…':'');
    if(ui.requestCover.textContent!==label)ui.requestCover.textContent=label;
    ui.requestCover.dataset.state=active?'firing':sec>0?'waiting':'ready';
  }
  if(ui.crouch){ui.crouch.hidden=!armed||!!s.recover;ui.crouch.setAttribute('aria-pressed',String(crouched));}
  const bCharge=Math.min(100,Math.floor(s.barrageCharge??0)),bReady=bCharge>=100&&!s.barrage;
  const bVal=s.barrage?(options.language==='zh'?'齊射':'LIVE'):bCharge+'%';
  if(ui.barrageHud){
    ui.barrageHud.hidden=!armed||!!s.recover;
    ui.barrageHud.style.setProperty('--barrage-pct',bCharge+'%');
    ui.barrageHud.dataset.ready=String(bReady);
    if(ui.barragePct)ui.barragePct.textContent=bVal;
  }
  if(ui.barrage){
    ui.barrage.hidden=!armed||!!s.recover;
    ui.barrage.dataset.ready=String(bReady);
    const bText=t('barrage')+'\n'+bVal;
    if(ui.barrage.textContent!==bText)ui.barrage.textContent=bText;
  }
  const streakActive=s.skirmish&&(s.streak??0)>=2&&s.time<=(s.streakUntil??0);
  ui.streakHud.hidden=!s.skirmish;
  if(s.skirmish){
    ui.waveScore.textContent='W'+(s.wave??1)+' · '+(s.score??0)+' PTS';
    ui.streakBadge.hidden=!streakActive;
    if(streakActive)ui.streakBadge.textContent='×'+s.streak;
  }
  ui.flareBadge.hidden=!s.flareCharge||phase==='boat'||!!s.recover||!armed;
  if(!ui.flareBadge.hidden)ui.flareBadge.textContent=t(mobile?'flareTouchReady':'toastFlareReady');
  const reloading=Boolean(s.reloadUntil&&s.reloadUntil>s.time);
  ui.reloadRing.hidden=!reloading||!!s.recover;
  if(reloading){
    const frac=clamp(1-(s.reloadUntil-s.time)/s.kit.refill,0,1);
    ui.reloadRing.style.setProperty('--arc',(360*frac).toFixed(1)+'deg');
  }
  ui.aim.setAttribute('aria-pressed',String(armed&&(aimed||mouseAim)));
  ui.hud.dataset.aim=String(armed&&s.aim>.5);
  if(!s.skirmish&&phase==='wall'&&s.waypoint>=2&&shoreCount(s)<shoreGoal(s)){
    ui.objective.textContent=t('clearBeach');
    ui.tracking.textContent=t('shoreFight',{n:shoreCount(s),goal:shoreGoal(s)});
    if(inside)ui.actionText.textContent=ui.tracking.textContent;
  }
  if(!s.skirmish&&phase==='gate'&&Number.isFinite(s.breachAt)){ui.actionPrompt.hidden=false;ui.actionText.textContent=t('breachClock',{n:Math.max(0,Math.ceil(s.breachAt-s.time))});}
  if(!s.skirmish&&phase==='boat'&&s.time>=2.5&&!s.leadReplied){
    ui.objective.textContent=t('boatLampTask',{key:mobile?t('lampButton'):'E'});
    ui.assist.hidden=false;ui.assist.dataset.flare='false';ui.assist.textContent=t('lampButton');
    if(s.leadLock>0)ui.tracking.textContent=t('signalHold')+' '+Math.floor(100*s.leadLock)+'%';
    else if(s.leadAligned)ui.tracking.textContent=t('lampAligned',{key:mobile?t('lampButton'):'E'});
    else if(s.signaling)ui.tracking.textContent=aimHint(s,leadLaunch(s));
  }
  ui.berths.hidden=!s.convoy?.defense||s.phase!=='convoy';
  if(s.phase==='convoy'){
    const c=s.convoy,ship=passages[c.index],lantern=activeLamp(c);
    const action=c.task==='pickup'?'carryKey':c.task==='connect'?'joinKey':'lampButton';
    const key=mobile?t(action):'E';
    ui.assist.hidden=c.task==='guard'&&!s.flareCharge;
    ui.assist.dataset.flare=String(c.task==='guard');
    ui.assist.textContent=t(c.task==='guard'?'flare':action);
    ui.act.textContent=t('convoyAct')+' · '+t(ship.name);
    ui.objective.textContent=t('order_'+c.task,{key,n:guardsLeft(s),lamp:t(lantern.name+'Lamp'),mark:options.language==='en'?t(p.label).toLowerCase():t(p.label),done:c.buoy});
    ui.tracking.textContent=t(c.boost?'beamBoost':c.guiding&&c.task==='guide'?'beamOn':'boatRange',{n:Math.round(c.progress*100)});
    if(s.signaling&&!c.aligned&&['guide','reply','buoy'].includes(c.task))ui.tracking.textContent=aimHint(s,p);
    if(c.defense){
      const next=c.entries.find(([i,at])=>s.time<c.start+at);
      const fighting=c.entries.some(([i,at])=>s.time>=c.start+at&&!Number.isFinite(s.defeated[i]));
      const clear=c.clearAt!=null;
      const label=s.time<c.start?'drillStart':clear?'pierHeld':next&&!fighting?'nextContact':['defendWest','defendEast',radio?'medicsObjective':'defendBoth'][c.index];
      ui.act.textContent=t(s.drillStart?'drillWave':'waveTitle',{wave:c.index+1});
      ui.objective.textContent=t(label,{n:next?Math.ceil(c.start+next[1]-s.time):0});
      ui.tracking.textContent=t(clear?'defenseSafe':'defenseStatus',{n:guardsLeft(s),boat:t(radio&&c.index===2?'reliefBoat':ship.name),pct:Math.floor(100*c.progress)});
      for(let i=0;i<3;i++){
        const el=ui.berths.children[i];
        el.classList.toggle('docked',i<c.index);
        el.style.setProperty('--filled',i<c.index?1:i===c.index?c.progress:0);
      }
    }
    if(c.task==='connect')ui.tracking.textContent=t('cableLaid',{n:Math.round(c.cable*100)});
    if(p.radius&&!inside)ui.tracking.textContent+=' · '+t('distance',{n:Math.ceil(Math.hypot(s.x-p.x,s.z-p.z))});
    ui.actionPrompt.hidden=!c.lock;ui.actionText.textContent=t('signalHold');ui.actionBar.style.width=(100*c.lock)+'%';
  }
  const ring=ui.beamRing,c=phase==='convoy'?s.convoy:null;
  ring.hidden=!(c?.aligned||(!s.skirmish&&phase==='boat'&&s.leadAligned&&!s.leadReplied));
  if(!ring.hidden){
    const fraction=c?(c.task==='guide'?(c.answered?1:(c.contact||0)/2):c.lock):s.leadLock;
    ring.style.setProperty('--arc',360*fraction+'deg');
  }
  ui.frameMeter.hidden=!options.meter;
  if(options.meter){
    const meter=ui.viewport.dataset;
    const fpsVal=Number(meter.fps)>0?meter.fps:liveFps>0?String(Math.round(liveFps)):'';
    const label=renderer?.hardware?(fpsVal?fpsVal+' FPS':'… FPS')+'  ·  '+meter.resolution+(meter.postfx==='webgpu'?'  ·  GL2+WebGPU':'  ·  GL2'):'Canvas';
    if(ui.frameMeter.textContent!==label)ui.frameMeter.textContent=label;
  }
  ui.clock.textContent=time(elapsed(s));
  const hp=Math.ceil(s.health),low=hp>0&&hp<40;
  ui.health.textContent=hp;ui.vitals.setAttribute('aria-valuenow',hp);
  ui.vitals.dataset.hit=String(s.time-s.lastHit<.35);
  ui.vitals.dataset.low=String(low||hp===0);
  ui.healthLabel.textContent=t(hp===0?'recovering':low?'lowHealth':'hpLabel');
  ui.nerve.style.width=hp+'%';
  if(phase==='boat'){
    ui.count.textContent=String(fleet.length);ui.counterLabel.textContent=t('landingCraft');
  }else if(s.skirmish){
    ui.count.textContent=String(waveRemaining(s));
    ui.counterLabel.textContent=t('assaultAct',{w:s.wave??1});
  }else if(phase==='wall'||phase==='head'){
    ui.count.textContent=(phase==='wall'?shoreCount(s):ridgeCount(s))+' / '+(phase==='wall'?shoreGoal(s):ridgeGoal(s));
    ui.counterLabel.textContent=t('guardsRepelled');
  }else if(phase==='convoy'||phase==='quay'||phase==='won'){
    ui.count.textContent=s.delivered+' / 3';ui.counterLabel.textContent=t('berthed');
  }else{
    ui.count.textContent=s.secured+' / '+sectorOrder.length;ui.counterLabel.textContent=t('sectors');
  }
}
function marker(){
  let p=state.skirmish?null:state.phase==='boat'&&state.time>=2.5&&!state.leadReplied?leadLaunch(state):navigationTarget(state),guard=false;
  const shoreFight=!state.skirmish&&state.phase==='wall'&&state.waypoint>=2&&shoreCount(state)<shoreGoal(state);
  const quayFight=state.phase==='convoy'&&state.convoy.task==='guard';
  if(state.skirmish||quayFight||shoreFight||(state.phase==='head'&&state.waypoint>0&&ridgeCount(state)<ridgeGoal(state))){
    const troops=defenders(state);
    const alive=(state.skirmish?troops:quayFight?troops.slice(18):shoreFight?troops.slice(0,12):troops.slice(12,18)).filter(a=>a.active);
    // A ship is not the current objective while the quay event is active.
    // If scenery masks the entire cast, point back to a visible pier station.
    if(quayFight)p=null;
    let least=Infinity;
    for(const a of alive){
      const distance=Math.hypot(a.x-state.x,a.z-state.z);
      if(distance>=least||!clearPath(state,camera,{x:a.x,y:a.y+1.05,z:a.z}))continue;
      least=distance;p={...a,label:quayFight?'quayGuard':shoreFight?'beachGuard':'ridgeGuard'};guard=true;
    }
  }
  if(quayFight&&!p){
    if(state.convoy.defense){
      // Avoid pointing at an empty strip of deck between incoming groups.
      const active=state.convoy.entries.some(([i,t])=>state.time>=state.convoy.start+t&&!Number.isFinite(state.defeated[i]));
      if(!active){compass(null);ui.marker.hidden=true;return;}
    }
    const z=state.z<0?4:-4;
    p={x:20,z,label:'newPosition'};
  }
  if(!p){compass(null);ui.marker.hidden=true;return;}
  const w=ui.viewport.clientWidth,h=ui.viewport.clientHeight,bearing=hitAngle(p,state.x,state.z,camera.yaw);
  const lead=p.label==='leadLaunch';
  const point=lead?p:
    {x:p.x,z:p.z,y:(!guard&&p.y!=null)?p.y:walkingSurface(p.x,p.z)+1.45};
  const m=project(point,camera,w,h);
  const inside=!guard&&onObjective(state);
  compass(inside?null:bearing);
  ui.marker.hidden=inside;
  if(inside)return;
  const onScreen=m&&m.x>=28&&m.x<=w-28;
  ui.marker.classList.toggle('leadCue',lead);
  ui.marker.classList.toggle('contactCue',guard&&!!onScreen);
  ui.marker.classList.toggle('lampCue',!!onScreen&&state.phase==='convoy'&&state.convoy.task==='reply');
  // Leave just the progress ring when the signal is being held.
  const close=lead?clamp((Math.hypot(p.x-state.x,p.z-state.z)-7.6)/4.2,0,1):1;
  ui.marker.style.opacity=lead&&onScreen?String((.36+.64*close)*(1-state.leadLock)):'';
  ui.marker.classList.toggle('smallCue',mobile&&!lead);
  const inset=lead?29:mobile?25:Math.min(120,w*.09);
  ui.marker.style.left=(onScreen?clamp(m.x,inset,w-inset):bearing<0?inset:w-inset)+'px';
  ui.marker.style.top=(onScreen?clamp(m.y-(lead?23:guard?30:p.y!=null?Math.min(52,h*.105):0),h*.23,h*.61):mobile?h*.31:h*.44)+'px';
  ui.marker.firstElementChild.textContent=onScreen?(lead||guard?'':'◇'):bearing<0?'◀':'▶';
  ui.marker.firstElementChild.classList.toggle('diamond',lead&&!!onScreen);
  const label=lead?'':t(p.label);if(ui.marker.lastElementChild.textContent!==label)ui.marker.lastElementChild.textContent=label;
}
// One marker, only over a visible ally actually firing in support.
// Keep it off the reticle and leave the objective diamond unambiguous.
function coverHud(){
  const mark=ui.coverMate;
  if(canOrder(state)&&state.aim<.65){
    for(let i=state.coverFire.length-1;i>=0;i--){
      const f=state.coverFire[i],age=state.time-f.at;
      if((!f.escort&&!state.convoy?.defense&&f.k!==radio?.reed)||age<0||age>.96||state.losses[f.k])continue;
      const a=squadAdvance(state,Math.floor(f.k/seats),f.k%seats);
      if(!a||a.low>.45||Math.hypot(a.x-camera.x,a.z-camera.z)>(state.convoy?.defense?24:14))continue;
      const w=ui.viewport.clientWidth,h=ui.viewport.clientHeight;
      const point={x:a.x,y:a.y+1.54-.34*a.crouch,z:a.z};
      const m=project(point,camera,w,h);
      if(!m||m.depth<1.6||m.x<22||m.x>w-22||m.y<108||m.y>h*.79||
          !clearPath(state,camera,point))continue;
      const y=m.y-.36*m.scale-9;
      if(y<70||Math.hypot(m.x-w/2,y-h/2)<36)continue;
      mark.style.transform='translate3d('+Math.round(m.x-10)+'px,'+Math.round(y-7)+'px,0)';
      mark.style.opacity=String(Math.min(1,(.96-age)/.28));
      ui.mateName.hidden=radio?.reed!==f.k;
      if(!ui.mateName.hidden)ui.mateName.textContent=t('reedName');
      mark.hidden=false;
      return;
    }
  }
  mark.hidden=true;
}
function flareHud(){
  const pool=ui.flareMarks.children,time=state.time-state.flareAt;
  let count=0;
  if(time>=0&&time<7){
    const w=ui.viewport.clientWidth,h=ui.viewport.clientHeight;
    for(const a of defenders(state)){
      const point={x:a.x,y:a.y+1.42,z:a.z};
      if(!a.active||Math.hypot(a.x-state.flareX,a.z-state.flareZ)>24)continue;
      const screen=project(point,camera,w,h);
      if(!screen||screen.x<20||screen.x>w-20||screen.y<26||screen.y>h-6||!clearPath(state,camera,point))continue;
      const mark=pool[count++];mark.hidden=false;
      mark.style.left=screen.x+'px';mark.style.top=(screen.y-14)+'px';
      if(count===pool.length)break;
    }
  }
  for(let i=count;i<pool.length;i++)pool[i].hidden=true;
}
function damageHud(){
  const nodes=ui.hitCompass.children,hits=state.hits;
  const newest=hits.at(-1);
  ui.hitCaption.hidden=!newest;
  for(let i=0;i<nodes.length;i++){
    const hit=hits[hits.length-1-i],arc=nodes[i];
    if(!hit){arc.style.opacity=0;continue;}
    const angle=hitAngle(hit.origin,hit.x,hit.z,camera.yaw);
    const fade=clamp((hitLife-state.time+hit.at)/.79,0,1);
    arc.style.transform='rotate('+angle+'rad)';
    arc.style.opacity=String(fade*(i===0?1:.58));
    if(i===0){
      const arrow=['↑','→','↓','←'][(Math.round(angle/(Math.PI*.5))+4)%4];
      ui.hitCaption.textContent=arrow+' −'+Math.ceil(hit.amount);
      ui.hitCaption.style.opacity=String(fade*.92);
    }
  }
}
function frame(now){
  requestAnimationFrame(frame);
  if(mode==='title'){
    if(!options.motion&&!document.hidden)drawTitleFx(now);
    return;
  }
  // Do not replay seconds of stale input after a long driver stall.
  const dt=Math.min(.16,Math.max(0,(now-before)/1000));before=now;
  if(mode!=='play'||!state)return;
  if(prevRenderAt>0){
    const gap=now-prevRenderAt;
    if(gap>0&&gap<2500){
      const inst=1000/gap;
      liveFps=liveFps>0?liveFps*.85+inst*.15:inst;
    }
  }
  prevRenderAt=now;
  if(keys.has('ArrowLeft'))turn(-1.85*dt,0);
  if(keys.has('ArrowRight'))turn(1.85*dt,0);
  if(keys.has('ArrowUp'))turn(0,-1.25*dt);
  if(keys.has('ArrowDown'))turn(0,1.25*dt);
  if(stick.locked&&(!canSprint()||keys.has('KeyS')||keys.has('KeyA')||keys.has('KeyD')))clearStick();
  const lr=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+stick.x;
  const fb=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+stick.z;
  const divisor=Math.max(1,Math.hypot(lr,fb));
  const x=(lr*Math.cos(camera.yaw)+fb*Math.sin(camera.yaw))/divisor;
  const z=(fb*Math.cos(camera.yaw)-lr*Math.sin(camera.yaw))/divisor;
  const events=[];
  if(state.recover>0||state.phase==='boat'||jumpPress)crouched=false;
  const input={x,z,sprint:fb>.65&&(stick.sprint||keySprint||(keys.has('KeyW')&&(keys.has('ControlLeft')||keys.has('ControlRight'))))&&canSprint(),yaw:camera.yaw,pitch:camera.pitch,act:keys.has('KeyE')||touchAct,fire:keys.has('KeyF')||touchFire||mouseFire,aim:aimed||mouseAim,jump:jumpPress,flare:flarePress,frag:fragPress,barrage:barragePress,crouch:crouched,reload:reloadPress,steady:keys.has('ShiftLeft')||keys.has('ShiftRight')||touchSteady};
  const armedFrame=['wall','gate','head','quay','convoy'].includes(state.phase)&&!state.recover;
  if(armedFrame&&input.aim!==wasAimed){
    wasAimed=input.aim;
    if(options.sound)soundscape?.adsCloth?.(input.aim);
  }else if(!armedFrame)wasAimed=false;
  if(state.time<landingAlignUntil&&!options.motion&&Math.abs(camera.yaw-lastCameraYaw)<1e-4){
    camera.yaw*=Math.exp(-dt*4.5);
  }
  lastCameraYaw=camera.yaw;
  // A quick down/up can fall entirely between animation frames.
  const holding=input.fire;
  input.fire=holding||firePress;
  const simDt=state.phase==='boat'?dt*crossingRate(state.time):dt;
  const steps=Math.ceil(simDt/(state.physics?1/45:.045));
  for(let i=0;i<steps;i++){
    const shots=state.shots;
    input.yaw=camera.yaw;input.pitch=camera.pitch;
    events.push(...step(state,simDt/steps,input));
    if(state.shots!==shots){
      fovKick=Math.min(1.6,fovKick+(state.kit.id==='frost'?1.15:state.kit.id==='swift'?.55:.85));
      haptic(state.kit.id==='frost'?16:10);
      const shotDir=state.lastShotDir??{yaw:input.yaw,pitch:input.pitch};
      const contact=scenery(state,shotDir.yaw,shotDir.pitch);
      if(contact){
        state.scenery=contact;
        const latest=state.playerTracers?.at(-1);
        if(latest&&contact.distance<Math.hypot(latest.end.x-latest.origin.x,latest.end.y-latest.origin.y,latest.end.z-latest.origin.z)){
          latest.end={x:contact.x,y:contact.y,z:contact.z};
        }
        if(options.sound)soundscape?.surface(contact);
      }
    }
    recoil(state,camera,simDt/steps,state.shots!==shots,options.motion);
    input.fire=holding;input.jump=input.reload=input.flare=input.frag=input.barrage=false;
  }
  if(steps)firePress=jumpPress=reloadPress=flarePress=fragPress=barragePress=false;
  bodyMotion(state,camera,dt);
  fovKick*=Math.exp(-dt*14);
  const targetSprint=(!options.motion&&state.phase!=='boat'&&state.aim<.15&&(state.bodyMotion?.pace??0)>.35&&fb>.25)?(2.4+4.4*state.sprint)*state.bodyMotion.pace:0;
  sprintFov+=(targetSprint-sprintFov)*(1-Math.exp(-dt*7));
  const scoped=armedFrame&&state.kit.id==='frost'&&!state.skin?.root&&state.aim>.72;
  const breath=Boolean(scoped&&input.steady);
  if(breath&&!wasBreath&&options.sound)soundscape?.breathHold?.();
  wasBreath=breath;
  const aimZoom=state.kit.id==='frost'?(breath?40.2:38):21;
  state.night=options.night;camera.fov=63-aimZoom*state.aim+sprintFov-(options.motion?0:fovKick);
  ui.hud.dataset.scope=String(scoped);
  ui.hud.dataset.breath=String(breath);
  if(ui.scopeBreath){
    const breathLabel=t(breath?'scopeBreathOn':'scopeBreathHint');
    if(ui.scopeBreath.textContent!==breathLabel)ui.scopeBreath.textContent=breathLabel;
  }
  if(scoped&&ui.scopeOverlay){
    const swayMul=breath?.15:1;
    const sx=options.motion?0:(Math.sin(state.time*1.85)*2.4+(state.bodyMotion?.turn??0)*18)*swayMul;
    const sy=options.motion?0:(Math.cos(state.time*2.55)*1.9+(state.bodyMotion?.tilt??0)*16)*swayMul;
    ui.scopeOverlay.style.setProperty('--scope-x',clamp(sx,-6,6).toFixed(2)+'px');
    ui.scopeOverlay.style.setProperty('--scope-y',clamp(sy,-6,6).toFixed(2)+'px');
  }
  ui.app.dataset.cinema=String((state.phase==='boat'||state.phase==='won')&&!options.motion);
  if(state.phase==='boat'){
    if(!state.skirmish){
      introBeat();
      if(!shownBoatCard&&state.time>=3.7){shownBoatCard=true;showChapterCard('boat');}
      if(!playedBoatSoon&&state.time>=17.5){playedBoatSoon=true;speak('boatRampSoon',4.2);}
    }
  }else if(['wall','gate','head','quay','convoy'].includes(state.phase)){
    showChapterCard(state.phase);
  }
  if(state.phase==='wall'&&!state.supplied&&!playedShermanNear&&Math.hypot(state.x+11.5,state.z-8)<11){
    playedShermanNear=true;speak('shermanNear',4.8);
  }
  if(state.phase==='gate'&&Number.isFinite(state.breachAt)){
    const sec=Math.max(0,Math.ceil(state.breachAt-state.time));
    if(sec!==lastBreachSec&&sec>0){
      lastBreachSec=sec;
      if(options.sound)soundscape?.countdownTick(sec);
      if(sec===2)speak('breachFinal',3);
    }
  }
  if(state.phase==='convoy'){
    if(state.convoy.index!==lastConvoyIndex){
      lastConvoyIndex=state.convoy.index;
      if(lastConvoyIndex===1)speak('convoyCableCall',5);
      if(lastConvoyIndex===2)speak('convoySupplyCall',5);
    }
    if(state.convoy.task==='connect'){
      const tick=Math.floor(state.convoy.cable*5);
      if(tick>lastCableTick){lastCableTick=tick;if(options.sound)soundscape?.cableTick();}
    }
  }
  if(state.signaling){
    const pulseOn=lampPulse(state.time)>.5;
    if(pulseOn!==lastLampPulse){
      lastLampPulse=pulseOn;
      if(pulseOn&&options.sound){
        const lock=state.phase==='boat'?state.leadLock:state.convoy?.lock??0;
        soundscape?.lampClick(true,lock);
      }
    }
  }else lastLampPulse=false;

  const undertow=state.time>=27.82&&state.time-dt<27.82;
  if(!radio&&!state.skirmish&&undertow&&state.phase==='wall'&&state.waypoint===0&&state.time>noticeUntil)speak(state.leadReplied?'ellisCall':'checkLine',2.9);
  if(radio)radio.observe(state);
  let bunkerKillsThisFrame=0;
  for(const event of events){
    if(event==='complete'){updateHud();finish();return;}
    if(event==='regroup'&&state.skirmish){
      state.lives=Math.max(0,(state.lives??3)-1);
      state.streak=0;
      if(state.lives===0){state.phase='done';updateHud();finish();return;}
    }
    if(event==='incoming'||event==='backIn'){
      statsAt=0;
      if(event==='incoming'){
        if(options.sound){const latest=state.hits.at(-1);soundscape?.incomingHit(latest?Math.sin(hitAngle(latest.origin,state.x,state.z,camera.yaw)):0,(latest?.amount??10)>=12);}
        haptic(34);
        continue;
      }
    }
    if(event==='coverAnswered'||event==='coverLost'){
      showToast(event,'gold',1.8);statsAt=0;
      if(event==='coverAnswered')haptic(18);
      continue;
    }
    if(event==='coveredGun'||event==='coveredRifle'){
      if(state.time>=toastUntil&&!state.recover)showToast(event,'gold',1.65);
      continue;
    }
    if(event==='allyFire'){
      const cue=state.coverFire.at(-1);
      if(cue&&options.sound)soundscape?.support(Math.sin(hitAngle(cue.origin,state.x,state.z,camera.yaw)),Math.hypot(cue.origin.x-state.x,cue.origin.z-state.z));
      continue;
    }
    if(event==='allyKill'){pushKill('ally',t('kfAlly'));if(!radio&&!state.skirmish&&state.time-(state.lastKillCall??-10)>9){state.lastKillCall=state.time;speak(event,1.8);}continue;}
    if(event==='enemyFire'||event==='squadUnderFire'||event==='bunkerFire'||event==='bunkerEcho'){
      const mg=event==='bunkerFire'||event==='bunkerEcho';
      const cue=state.projectiles.findLast(p=>mg?p.burst:!p.burst&&(p.casualty>=0)===(event==='squadUnderFire'));
      if(cue&&options.sound)soundscape?.volley(Math.sin(hitAngle(cue.origin,state.x,state.z,camera.yaw)),mg,Math.hypot(cue.origin.x-state.x,cue.origin.z-state.z));
      continue;
    }
    if(event==='nearMiss'){
      if(options.sound&&state.nearMissOrigin)soundscape?.nearMiss(Math.sin(hitAngle(state.nearMissOrigin,state.x,state.z,camera.yaw)));
      continue;
    }
    if(event==='returnFire'){statsAt=0;if(options.sound)soundscape?.reply(state.kit,state.shots,state.phase);continue;}
    if(event==='refillStart'){if(options.sound)soundscape?.refill(state.kit);continue;}
    if(event==='fragThrow'){
      if(options.sound)soundscape?.fragThrow?.();
      haptic(14);statsAt=0;continue;
    }
    if(event==='fragBounce'){
      const gr=state.grenades?.at(-1);
      if(options.sound)soundscape?.fragBounce?.(gr?Math.sin(hitAngle(gr,state.x,state.z,camera.yaw)):0,gr?Math.hypot(gr.x-state.x,gr.z-state.z):8);
      continue;
    }
    if(event==='fragBoom'){
      const bl=state.blasts?.at(-1);
      if(options.sound)soundscape?.fragBoom?.(bl?Math.sin(hitAngle(bl,state.x,state.z,camera.yaw)):0,bl?Math.hypot(bl.x-state.x,bl.z-state.z):10,bl?.water);
      haptic([28,22,40]);wash(.32,.9,380);statsAt=0;continue;
    }
    if(event==='fragKill'){
      const n=state.lastFragKills||1;
      pushKill('frag',n>1?`${t('kfFrag')} ×${n}`:t('kfFrag'));
      if(n>=2&&options.sound)soundscape?.multiKill?.(n);
      if(state.skirmish){
        const extra=Math.max(0,n-bunkerKillsThisFrame);
        const r=extra>0?scoreFragMulti(state,extra):null;
        if(r&&n>=2)showToast(n===2?'doubleKill':n===3?'tripleKill':'multiKill','gold',1.8,{n,pts:r.pts});
        else if(r)showToast('kfFrag','gold',1.4,{n,pts:r.pts});
      }else if(n>=2){
        showToast(n===2?'doubleKill':n===3?'tripleKill':'multiKill','gold',1.8,{n});
      }
      statsAt=0;continue;
    }
    if(event==='barrageReady'){
      if(options.sound)soundscape?.barrageReady?.();
      showToast('barrageReadyToast','gold',2.2);
      statsAt=0;continue;
    }
    if(event==='barrageCalled'){
      if(options.sound)soundscape?.barrageCall?.();
      haptic([24,20,36]);
      showToast('barrageCallToast','gold',2.2);
      if(!state.skirmish)speak('barrageCalledLine',3.0);
      statsAt=0;continue;
    }
    if(event==='barrageWhistle'){
      const b=state.barrage;
      if(options.sound)soundscape?.barrageWhistle?.(b?Math.sin(hitAngle(b,state.x,state.z,camera.yaw)):0);
      continue;
    }
    if(event==='barrageImpact'){
      const bl=state.blasts?.at(-1);
      if(options.sound)soundscape?.barrageImpact?.(bl?Math.sin(hitAngle(bl,state.x,state.z,camera.yaw)):0,bl?Math.hypot(bl.x-state.x,bl.z-state.z):14,bl?.water);
      haptic([42,26,58]);wash(.46,1.15,310);statsAt=0;continue;
    }
    if(event==='barrageKill'){
      const n=state.lastBarrageKills||1;
      pushKill('barrage',n>1?`${t('kfBarrage')} ×${n}`:t('kfBarrage'));
      if(n>=2&&options.sound)soundscape?.multiKill?.(n);
      if(state.skirmish){
        const extra=Math.max(0,n-bunkerKillsThisFrame);
        const r=extra>0?scoreBarrageMulti(state,extra):null;
        if(r&&n>=2)showToast(n===2?'doubleKill':n===3?'tripleKill':'multiKill','gold',1.9,{n,pts:r.pts});
        else if(r)showToast('kfBarrage','gold',1.6,{n,pts:r.pts});
      }else if(n>=2){
        showToast(n===2?'doubleKill':n===3?'tripleKill':'multiKill','gold',1.9,{n});
      }
      statsAt=0;continue;
    }
    if(event==='bodyHit'){if(options.sound)soundscape?.hitConfirm(false,false);haptic(12);continue;}
    if(event==='finishHit'){
      if(options.sound)soundscape?.hitConfirm(false,true);
      haptic(20);
      if(!bunkerKillsThisFrame){
        pushKill('kill',t('kfKill'));
        if(state.skirmish){
          const r=scoreAssaultKill(state,{head:false,bunker:false});
          if(r)showToast(r.streak>=2?'streakToast':'killToast','gold',1.4,{n:r.streak,pts:r.pts});
          statsAt=0;
        }
      }
      continue;
    }
    if(event==='headHit'){
      if(options.sound)soundscape?.hitConfirm(true,true);
      haptic([16,26,22]);
      if(!bunkerKillsThisFrame){
        pushKill('head',t('kfHeadshot'));
        if(state.skirmish){
          const r=scoreAssaultKill(state,{head:true,bunker:false});
          if(r)showToast(r.streak>=2?'streakToast':'toastHeadshot','head',1.6,{n:r.streak,pts:r.pts});
          statsAt=0;
        }else showToast('toastHeadshot','head',1.5);
      }
      continue;
    }
    if(event==='bunkerCleared'){
      bunkerKillsThisFrame++;
      pushKill('bunker',t('kfBunker'));
      if(options.sound)soundscape?.bunkerBoom();
      haptic([40,30,50]);
      if(state.skirmish){
        const r=scoreAssaultKill(state,{head:false,bunker:true});
        showToast(r&&r.streak>=2?'streakToast':'toastBunker','gold',2.0,{n:r?.streak??1,pts:r?.pts??250});
        statsAt=0;
      }else{
        showToast('toastBunker','gold',2.2);
        speak('bunkerCleared'+Math.min(3,state.bunkersCleared||1),3.2);
      }
      continue;
    }
    if(event==='emptyChime'){
      if(options.sound){
        if(state.kit.id==='dawn')soundscape?.garandPing();
        else soundscape?.emptyChime();
      }
      continue;
    }
    if(event==='lightUp'){if(options.sound)soundscape?.flareLaunch();}
    if(event==='resupply'){statsAt=0;showToast('tankSaved','gold',2.2);}
    if(options.sound)soundscape?.signal(event==='harborSafe'&&radio?.answered?'rollCallPhone':event);
    if(event==='gateTaken')wash(.41,.88,290);
    if(event==='landing'){
      wash(.24,.79,490);statsAt=0;
      if(state.skirmish)showToast('assaultWave','gold',2.0,{w:1});
      if(!options.motion&&Math.abs(camera.yaw)>.55)landingAlignUntil=state.time+.6;
    }
    if(event==='leadReply'){
      statsAt=0;
      showToast('earlyStar','gold',4.2);
      haptic([22,55,22]);
    }
    if(event==='pierHeld'){statsAt=0;if(radio)speak(event,2.15);continue;}
    if(event==='boatSecured'){
      statsAt=0;
      showToast('berthed','gold',3);
      ui.tacticalToast.append('  '+state.delivered+' / '+passages.length+'  ✓');
      haptic([35,55,65]);
      if(state.convoy.defense)continue;
    }
    if(event==='onCourse'){
      wash(.065,.29,960);
      showToast('toastBoost','gold',2.4);
      if(state.delivered===0&&state.convoy?.buoy===0)speak('onCourse',2.4);
      continue;
    }
    if(event==='lineReady'||event==='channelClear')wash(.12,.82,740);
    if(event==='lineReady'&&state.leadReplied){speak('ellisLine');continue;}
    speak(event);
  }
  if(state.skirmish&&state.phase!=='boat'&&!state.recover&&waveRemaining(state)===0){
    const cleared=state.wave??1;
    state.health=Math.min(100,state.health+35);
    state.ammo=state.kit.capacity;state.reloadUntil=0;state.flareCharge=true;
    state.frags=Math.min(3,(state.frags??0)+1);
    spawnWave(state,cleared+1);
    if(options.sound)soundscape?.signal('harborSafe');
    showToast('assaultCleared','gold',2.4,{w:cleared});
    statsAt=0;
  }
  if(radio)readRadio();
  else if(state.time>noticeUntil&&ui.spoken.dataset.live==='true'){
    if(pendingSpeech){
      const next=pendingSpeech;pendingSpeech=null;activePriority=0;
      speak(next.key,next.seconds,next.extra);
    }else{
      ui.spoken.dataset.live='false';ui.spoken.hidden=true;
      ui.spokenTag.textContent='';ui.spokenLine.textContent='';activePriority=0;
    }
  }
  if(!ui.chapterCard.hidden&&state.time>cardUntil){
    delete ui.chapterCard.dataset.show;
    if(state.time>cardUntil+.45)ui.chapterCard.hidden=true;
  }
  if(!ui.tacticalToast.hidden&&state.time>toastUntil)ui.tacticalToast.hidden=true;
  if(feedRows.length&&feedRows.some(r=>r.until<=state.time)){
    feedRows=feedRows.filter(r=>r.until>state.time);
    renderKillFeed();
  }
  const isCrouched=(state.crouch??0)>.35;
  const combined=input.steady&&isCrouched;
  const braceText=mobile?t(combined?'bothMobile':isCrouched?'crouchMobile':'braceMobile')
    :t(combined?'toastCrouchBrace':isCrouched?'toastCrouch':'toastBrace');
  ui.braceBadge.hidden=!(input.steady||isCrouched)||!!state.recover||state.phase==='won';
  if(!ui.braceBadge.hidden&&ui.braceBadge.textContent!==braceText)ui.braceBadge.textContent=braceText;
  const vh=ui.viewport.clientHeight||innerHeight||720;
  const pxPerRad=(vh*.5)/Math.tan(camera.fov*Math.PI/360);
  const conePx=spreadCone(state)*pxPerRad;
  const kickPx=(state.shotBloom??0)*(mobile?18:26)*(1-.75*state.aim);
  const spreadPx=state.phase==='boat'?0:clamp(conePx+kickPx,0,Math.min(64,vh*.135));
  ui.focus.style.setProperty('--spread',spreadPx.toFixed(2)+'px');
  ui.focus.style.setProperty('--bloom',clamp(state.spread??0,0,1).toFixed(3));
  ui.focus.dataset.reloading=String(Boolean(state.reloadUntil&&state.reloadUntil>state.time));

  const shake=options.motion?0:state.shake;
  const gait=state.bodyMotion,phase=(gait?.steps??0)*Math.PI;
  const walk=(gait?.pace??0)*(1-.66*state.aim);
  const run=state.sprint*walk;
  const boat=state.phase==='boat';camera.quiet=options.motion;state.reducedMotion=options.motion;
  if(boat){
    const eye=passengerEye(state,options.motion,input.steady);
    Object.assign(camera,{x:eye.x,y:eye.y,z:eye.z,deckPitch:eye.pitch,roll:eye.roll});
  }else{
    camera.x=state.x;camera.z=state.z;camera.roll=0;camera.deckPitch=0;
    camera.y=(state.physicalY??walkingSurface(state.x,state.z))+1.66-.54*(state.crouch??0)+
      (options.motion?0:-Math.cos(2*phase)*(.023*walk+.037*run)-.107*(gait?.dip??0)+Math.cos(state.time*31)*shake*.07);
  }
  if(state.phase==='won'&&!input.x&&!input.z&&!options.motion){
    const flag=state.convoy?vessel(state):{x:11.5,z:46},k=1-Math.exp(-dt*1.65);
    camera.yaw+=hitAngle(flag,state.x,state.z,camera.yaw)*k;
    const vertical=Math.atan2(walkingSurface(flag.x,flag.z)+4.8-camera.y,Math.max(.5,Math.hypot(flag.x-state.x,flag.z-state.z)));
    camera.pitch+=(vertical-camera.pitch)*k;
  }
  const beats=sceneBeats(state);
  if(!options.motion){
    const t=state.time,hold=(input.steady||input.aim)?.24:1;
    const dip=t>22.94&&t<24.55?Math.sin((t-22.94)*Math.PI/1.61)**2:0;
    camera.y-=dip*.56;
    camera.roll+=hold*(beats.kick*.034+dip*.041);
    camera.deckPitch+=hold*(beats.kick*.037-dip*.071);
    if(gait){
      camera.roll+=hold*((.011*walk+.019*run)*Math.sin(phase)-.018*gait.lean)+(state.recoil?.roll??0);
      camera.deckPitch+=hold*((.005*walk+.008*run)*Math.sin(phase*2)-.022*gait.dip);
    }
  }
  if(options.sound)soundscape?.update(state.time,boat,state,beats,camera.yaw);
  if(state.time>statsAt){statsAt=state.time+.09;updateHud();}
  else shieldHud(state);
  ui.arrival.hidden=true;
  const low=state.health>0&&state.health<40;
  if(low&&state.time>=heartbeatAt){
    heartbeatAt=state.time+1.25;
    if(options.sound)soundscape?.heartbeat();
  }
  ui.danger.style.opacity=String(Math.min(.82,(state.recover?.55:low?.27:0)+state.shake*(options.motion?.22:1.15)));
  const hit=state.lastImpact;
  const opacity=hit?hitOpacity(state.time-hit.at+Math.min(.014,dt*.5)):0;
  if(opacity>0){
    const popScale=1+.42*Math.exp(-Math.max(0,state.time-hit.at)*26);
    ui.focus.dataset.hit=hit.head?'head':hit.defeated?'kill':'body';
    ui.focus.style.setProperty('--confirm',opacity.toFixed(3));
    ui.focus.style.setProperty('--hit-scale',popScale.toFixed(3));
  }else if(ui.focus.dataset.hit){
    delete ui.focus.dataset.hit;ui.focus.style.removeProperty('--confirm');ui.focus.style.removeProperty('--hit-scale');
  }
  renderer.render(camera,state);
  if(pendingPhoto){pendingPhoto=false;captureFromCanvas(state,true);}
  marker();damageHud();flareHud();coverHud();
}
requestAnimationFrame(frame);

