import {surfaceDetail} from './surface.js';
import {gpuFilm} from './gpu-film.js';
import {createFilm} from './film.js';
import {pacing} from './pacing.js';
import {shoreVisibility} from './visibility.js';
import {createLaunches} from './launch-render.js';
import {buildCoast} from './strand-render.js';
import {sunDirection} from './littoral.js';
import {activeLamp} from './convoy.js';
import {lampPulse} from './crossing.js';
import * as T from './vendor/three.module.min.js';
import {ground} from './mission.js';
import {createHarbor} from './harbor-render.js';
import {createCarriedProp} from './carried-prop.js';
import {createCases} from './cases.js';

const block=new T.BoxGeometry();
const materials=new Map();
let patina;
function mat(color){
  if(!materials.has(color)){
    if(!patina){
      const c=document.createElement('canvas');c.width=c.height=96;
      const ctx=c.getContext('2d'),im=ctx.createImageData(96,96);let seed=971;
      for(let i=0;i<96*96;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const n=215+(seed%39)-((i%96)%31<2?18:0);
        im.data.set([n,n,n,255],i*4);
      }
      ctx.putImageData(im,0,0);patina=new T.CanvasTexture(c);
    }
    materials.set(color,new T.MeshStandardMaterial({color,roughness:.79,map:patina}));
  }
  return materials.get(color);
}
function box(parent,x,y,z,w,h,d,color,geometry=block){
  const mesh=new T.Mesh(geometry,mat(color));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.position.set(-x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
}
function assetAnchor(scene,x,z){
  const a=new T.Group();a.position.set(-x,ground(x,z),z);scene.add(a);return a;
}
async function loadTripo(slots){
  const response=await fetch('./tripo-omaha.json');
  if(!response.ok)return;
  const config=await response.json();
  const files=Object.entries(config).filter(([name,spec])=>slots[name]&&spec?.file);
  if(!files.length)return;
  const {GLTFLoader}=await import('./vendor/addons/loaders/GLTFLoader.js');
  const loader=new GLTFLoader();
  const results=await Promise.allSettled(files.map(async([name,spec])=>{
    const url=new URL(spec.file,location.href);
    if(url.origin!==location.origin||!url.pathname.endsWith('.glb'))return;
    const {scene:model}=await loader.loadAsync(url.href);
    const slot=slots[name];model.rotation.y=T.MathUtils.degToRad(Number(spec.yaw)||0);
    const pose=new T.Group();pose.add(model);pose.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(pose),size=bounds.getSize(new T.Vector3());
    if(Math.min(size.x,size.y,size.z)<.001)return;
    const scale=Math.min(...slot.size.map((n,i)=>n/size.getComponent(i)));
    const center=bounds.getCenter(new T.Vector3());
    model.position.set(-center.x,-bounds.min.y,-center.z);pose.scale.setScalar(scale);
    model.traverse(obj=>{if(obj.isMesh)obj.castShadow=obj.receiveShadow=true;});
    slot.group.add(pose);
    if(slot.proxy)slot.proxy.visible=false;
    return true;

  }));
  return results.some(r=>r.value);
}
function dawnProgress(state){
  if(state.phase==='boat')return Math.min(.14,state.time/160);
  if(state.phase==='wall')return .16+.08*Math.min(2,state.waypoint);
  if(state.phase==='gate')return .38;
  if(state.phase==='head')return .58;
  if(state.phase==='quay')return .74;
  if(state.phase==='convoy')return .78+.20*((state.delivered+(state.convoy?.progress??0))/3);
  return 1;
}
function makeFlareHalo(){
  const n=64,px=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const dx=(i%n+.5)/n*2-1,dy=(Math.floor(i/n)+.5)/n*2-1;
    const r=Math.hypot(dx,dy);
    const a=r>=1?0:Math.exp(-4.2*r*r)*(1-r);
    px.set([255,235,190,Math.round(a*255)],i*4);
  }
  const tex=new T.DataTexture(px,n,n);tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}
export function createBeach(container,onLoss){
  let renderer;
  try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch{return null;}
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.24;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  let fallbackPending=false;
  renderer.debug.onShaderError=(gl,program,vertex)=>{
    console.error(gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex));
    if(!fallbackPending){fallbackPending=true;queueMicrotask(onLoss);}
  };
  // A staged canvas cannot cover the interactive fallback, even on a
  // device whose driver is still linking the first shader variants.
  const canvas=renderer.domElement;canvas.style.visibility='hidden';container.append(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();onLoss();});
  const scene=new T.Scene();
  let releaseShore,closed=false;
  scene.userData.waitForLanding=new Promise(resolve=>{releaseShore=resolve;});
  function startShore(){
    delete scene.userData.waitForLanding;
    releaseShore();
  }
  const surfaces=scene.userData.surfaces=surfaceDetail(scene);
  scene.background=new T.Color(0x98a8ac);scene.fog=new T.FogExp2(0xbac6c8,.0044);
  const ambient=new T.HemisphereLight(0xdceaff,0x7b746a,1.35);scene.add(ambient);
  const sun=new T.DirectionalLight(0xffe9c9,2.05);
  sun.castShadow=true;
  sun.shadow.normalBias=.029;sun.shadow.bias=-.00018;
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:80});
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun,sun.target);
  const flare=new T.PointLight(0xffc785,0,44,1.4);
  const spark=new T.Group();
  const flareCore=new T.Mesh(new T.SphereGeometry(.16,12,8),new T.MeshBasicMaterial({color:0xfff3d1}));
  const flareHaloTex=makeFlareHalo();
  const flareHalo=new T.Sprite(new T.SpriteMaterial({map:flareHaloTex,color:0xffb85c,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
  flareHalo.scale.set(3.4,3.4,1);
  const canopy=new T.Mesh(new T.SphereGeometry(.48,12,6,0,Math.PI*2,0,Math.PI*.48),new T.MeshStandardMaterial({color:0xe6dcc8,roughness:.9,side:T.DoubleSide}));
  canopy.position.y=.72;
  const shroudGeo=new T.BufferGeometry().setFromPoints([
    new T.Vector3(-.42,.66,0),new T.Vector3(0,.12,0),
    new T.Vector3(.42,.66,0),new T.Vector3(0,.12,0)
  ]);
  const shrouds=new T.LineSegments(shroudGeo,new T.LineBasicMaterial({color:0x9e9585,transparent:true,opacity:.72}));
  spark.add(flareCore,flareHalo,canopy,shrouds);
  spark.visible=false;flare.add(spark);scene.add(flare);
  const view=new T.PerspectiveCamera(63,1,.095,500);
  const coast=buildCoast(scene,()=>{
    container.dataset.coast='strand';renderer.shadowMap.needsUpdate=true;
  });
  const flotilla=createLaunches(scene,()=>{container.dataset.infantry='mesh';renderer.shadowMap.needsUpdate=true;},onLoss);
  container.dataset.craft='timber';
  const boarding=flotilla.hullReady.then(fitted=>{
    if(closed||!fitted)return;
    container.dataset.craft='mesh';
    renderer.shadowMap.needsUpdate=true;
  });
  const harbor=createHarbor(scene);
  scene.add(view);
  const carried=createCarriedProp(view);
  const cargo=assetAnchor(scene,13.7,22),crate=box(cargo,0,.26,0,.72,.52,.51,'#827256');
  const pouch=assetAnchor(scene,14.3,22.1),proxy=box(pouch,0,.22,0,.58,.41,.40,'#8c7b51');
  const updateCases=createCases(scene);
  let shadowX=Infinity,shadowZ=Infinity,shadowTick=-1;
  loadTripo({
    boat:flotilla.boatSlot,
    aidCrate:{group:cargo,proxy:crate,size:[.72,.58,.70]},
    dispatch:{group:pouch,proxy,size:[.63,.51,.57]},
  }).then(changed=>{if(changed&&!closed){warm=false;warmShaders();}}).catch(()=>{});
  const visibility=shoreVisibility(scene);
  const pace=pacing(matchMedia('(pointer: coarse)').matches),film=createFilm(renderer),fx=gpuFilm(container,canvas);
  let currentQuality='',baseRatio=1,currentRatio=1,reportAt=0;
  let lite=null,warm=false,warming=Promise.resolve();
  const yieldTurn=()=>globalThis.scheduler?.yield?.()??new Promise(done=>setTimeout(done,0));
  const c0=new T.Color(),c1=new T.Color();
  // Pre-link only when the driver supports parallel compilation.
  function warmShaders(night=false){
    if(warm)return;
    warm=true;
    const settle=()=>{if(!closed){renderer.shadowMap.needsUpdate=true;container.dataset.warm='1';}};
    // Yield between context creation, the environment capture and program
    // compilation. Image load events and touch input can run in between.
    warming=(async()=>{
      await yieldTurn();
      if(closed)return;
      if(!lite){
        coast.lightProbe(renderer,night,currentQuality==='ultra'?128:currentQuality==='high'?96:64);
        await yieldTurn();
      }
      if(closed)return;
      if(renderer.compileAsync&&renderer.extensions.has('KHR_parallel_shader_compile'))
        await renderer.compileAsync(scene,view);
    })().then(settle,settle);
  }
  function selectDetail(){
    const reduced=currentQuality==='fast'||(currentQuality==='auto'&&pace.level>=2);
    if(lite===reduced)return;
    canvas.style.filter=reduced?"saturate(.67) contrast(1.09)":"";
    surfaces.choose(reduced?'fast':currentQuality);
    lite=reduced;
    const rich=currentQuality==='ultra'||currentQuality==='high';
    coast.detail(lite,currentQuality==='ultra',!reduced);
    harbor.detail(currentQuality==='ultra');
    flotilla.setQuality(lite?'fast':currentQuality);
    renderer.shadowMap.needsUpdate=true;
  }
  function applyScale(){
    selectDetail();
    currentRatio=baseRatio*pace.scale;
    if(Math.abs(renderer.getPixelRatio()-currentRatio)>.005)renderer.setPixelRatio(currentRatio);
  }
  function resize(quality,night=false){
    if(currentQuality!==quality){pace.reset(quality);currentQuality=quality;lite=null;warm=false;}

    const w=Math.max(container.clientWidth,1),h=Math.max(container.clientHeight,1);
    const compact=matchMedia('(pointer: coarse)').matches;
    const ultra=quality==='ultra';
    const cap=ultra?(compact?2.1:2.5):quality==='fast'?.85:quality==='high'?(compact?1.48:1.85):(compact?1.03:1.26);
    const budget=ultra?(compact?3686400:8294400):quality==='fast'?750000:quality==='high'?(compact?2150000:3300000):(compact?1100000:2000000);
    const ratio=ultra?Math.max(compact?1:1.4,devicePixelRatio):devicePixelRatio;
    baseRatio=Math.min(cap,ratio,Math.sqrt(budget/(w*h)),renderer.capabilities.maxTextureSize/Math.max(w,h));applyScale();
    sun.shadow.normalBias=ultra?.016:.029;
    sun.shadow.radius=ultra?2:1;
    const shadowSize=ultra?Math.min(renderer.capabilities.maxTextureSize,compact?2048:3072):quality==='high'?(compact?1024:2048):(compact||quality==='fast')?512:1024;
    if(sun.shadow.mapSize.x!==shadowSize){
      sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(shadowSize,shadowSize);
    }
    renderer.shadowMap.needsUpdate=true;
    if(canvas.width!==Math.floor(w*currentRatio)||canvas.height!==Math.floor(h*currentRatio))renderer.setSize(w,h,false);
    view.aspect=w/h;view.updateProjectionMatrix();
    warmShaders(night);
  }
  async function board(){
    // Never stall the interactive Canvas on a dropped packet or lost context.
    let timer;
    await Promise.race([Promise.all([boarding,warming]),new Promise(r=>{timer=setTimeout(r,480);})]);
    clearTimeout(timer);
    if(!closed){startShore();await yieldTurn();}
  }
  function render(camera,state){
    const now=performance.now();
    if(pace.sample(now))applyScale();
    if(now>=reportAt){
      container.dataset.fps=String(pace.fps);
      container.dataset.resolution=canvas.width+' × '+canvas.height;
      reportAt=now+450;
    }

    const age=state.time-state.flareAt;
    // Keep one fixed light count so repeated flashes never trigger shader relinking.
    spark.visible=age>=0&&age<7;
    if(spark.visible){
      flare.color.setHex(0xffc785);flare.distance=44;
      flare.position.set(-state.flareX+age*.24,4+Math.min(1,age*2)*8-age*.41,state.flareZ);
      flare.intensity=140*(1-age/7);
      spark.rotation.z=camera.quiet?0:Math.sin(age*3.1)*.16;
      const pulse=camera.quiet?3.4:3.2+.5*Math.sin(age*19.);
      flareHalo.scale.set(pulse,pulse,1);
      flareHalo.material.opacity=Math.max(0,1-age/7);
    }
    const night=!!state.night,dp=dawnProgress(state);
    renderer.toneMappingExposure=night?1.20:1.25;
    if(night){
      ambient.color.setHex(0xacc6e9);ambient.intensity=1.08;
      ambient.groundColor.setHex(0x797887);
      sun.color.setHex(0xc1d5ff);sun.intensity=1.42;
      scene.fog.color.copy(c0.setHex(0x2b3d52).lerp(c1.setHex(0x385068),dp));
      scene.fog.density=.0108-.0020*dp;
    }else{
      ambient.color.copy(c0.setHex(0xbcd0e6).lerp(c1.setHex(0xdce2ea),dp));
      ambient.intensity=1.45;
      ambient.groundColor.setHex(0xa89a8d);
      sun.color.copy(c0.setHex(0xf2dfc6).lerp(c1.setHex(0xffe5b8),dp));
      sun.intensity=1.98+.40*dp;
      scene.fog.color.copy(c0.setHex(0x8ea0ab).lerp(c1.setHex(0xb2b7b4),dp));
      scene.fog.density=.0120-.0028*dp;
    }
    if(view.fov!==camera.fov){view.fov=camera.fov;view.updateProjectionMatrix();}
    const x=camera.x,y=camera.y,z=camera.z;
    const q=Math.cos(camera.pitch+(camera.deckPitch??0));
    view.position.set(-x,y,z);
    coast.update(view,state);
    if(currentQuality==='ultra'){
      coast.lightProbe(renderer,night,128);
      ambient.intensity=night?1.19:1.17;
      sun.intensity=night?1.82:2.25+.35*dp;
    }else if(currentQuality==='high'&&!lite){
      // Smaller probe, same intent: sky bounce in shadow so the rich preset is not flat.
      coast.lightProbe(renderer,night,96);
      ambient.intensity=night?1.02:1.31;
      sun.intensity=night?1.54:1.86+.26*dp;
    }else if(!lite){
      coast.lightProbe(renderer,night,64);
      ambient.intensity=night?1.00:1.33;
      sun.intensity=night?1.50:1.90+.28*dp;
    }
    view.lookAt(-x-Math.sin(camera.yaw)*q,y+Math.sin(camera.pitch+(camera.deckPitch??0)),z+Math.cos(camera.yaw)*q);
    view.rotateZ(camera.roll??0);
    if(!spark.visible){
      const elapsed=state.time-state.flashAt;
      const latestBlast=state.blasts?.at(-1);
      const bAge=latestBlast?state.time-latestBlast.at:9;
      const bDur=latestBlast?.heavy?.82:.52;
      flare.intensity=0;
      if(!camera.quiet&&bAge>=0&&bAge<bDur&&!state.recover){
        flare.color.setHex(latestBlast.water?0xc9e4eb:0xff9a3c);flare.distance=latestBlast?.heavy?58:32;
        flare.position.set(-latestBlast.x,latestBlast.y+(latestBlast?.heavy?2.1:1.4),latestBlast.z);
        flare.intensity=(latestBlast?.heavy?420:240)*Math.exp(-bAge*(latestBlast?.heavy?4.5:6.5));
      }else if(!camera.quiet&&elapsed>=0&&elapsed<.105&&!state.recover){
        flare.color.setHex(state.kit.color);flare.distance=3.6;
        view.localToWorld(flare.position.set(.16*(1-state.aim),-.11,-1.18));
        flare.intensity=(night?1.65:1.12)*Math.exp(-elapsed*33);
      }else if(state.signaling){
        const lampColor=state.phase==='convoy'?activeLamp(state.convoy).color:0xffc970;
        flare.color.setHex(lampColor);flare.distance=8.5;
        view.localToWorld(flare.position.set(-.14,-.06,-.9));
        flare.intensity=(night?3.2:1.4)*lampPulse(state.time);
      }
    }
    flotilla.update(view,state,pace.level);surfaces.update(view);visibility.update(view,lite);
    harbor.update(state);carried.update(state,camera.quiet);
    updateCases(state);
    const nextX=Math.round(x/3)*3,nextZ=Math.round(z/3)*3+4;
    if(nextX!==shadowX||nextZ!==shadowZ){
      shadowX=nextX;shadowZ=nextZ;
      sun.target.position.set(-shadowX,ground(shadowX,shadowZ),shadowZ);
      sun.position.copy(sun.target.position).add(sunOffset);
      renderer.shadowMap.needsUpdate=true;
    }
    if(state.time>shadowTick||state.time<shadowTick-.36){
      shadowTick=state.time+(currentQuality==='fast'?.25:pace.level>1?.21:pace.level===1?.16:currentQuality==='ultra'?.071:.128);
      renderer.shadowMap.needsUpdate=true;
    }
    renderer.render(scene,view);
    view.getWorldDirection(camFwd);
    const facing=camFwd.dot(sunUnit);
    if(facing>.08){
      sunProj.copy(view.position).addScaledVector(sunUnit,240).project(view);
      const rad=Math.hypot(sunProj.x,sunProj.y);
      const edgeFade=Math.max(0,1-Math.max(0,rad-1.05)/1.15);
      sunScreen.x=sunProj.x*.5+.5;
      sunScreen.yGL=sunProj.y*.5+.5;
      sunScreen.yGPU=.5-sunProj.y*.5;
      sunScreen.vis=Math.min(1,(facing-.08)*1.85)*edgeFade*(state.night?1:.52);
    }else{
      sunScreen.vis=0;
    }
    if(!fx.draw(state,lite,currentQuality,sunScreen))film.draw(state,lite,currentQuality,sunScreen);
  }
  const sunOffset=new T.Vector3(...sunDirection).multiplyScalar(45);
  const sunUnit=new T.Vector3(...sunDirection).normalize(),sunProj=new T.Vector3(),camFwd=new T.Vector3();
  const sunScreen={x:.5,yGL:.5,yGPU:.5,vis:0};
  function release(root){
    root.traverse(obj=>{
      obj.userData.disposeGlow?.();
      if(obj.isSprite){obj.material.dispose();return;}
      if(!obj.isMesh&&!obj.isLineSegments)return;
      const m=obj.material;
      if(obj.geometry===block)return;
      obj.geometry.dispose();
      for(const value of Object.values(m))if(value?.isTexture)value.dispose();
      m.dispose();
    });
  }
  return {hardware:true,canvas,resize,render,board,dispose(){
    closed=true;startShore();delete container.dataset.craft;delete container.dataset.warm;
    carried.dispose?.();flareHaloTex.dispose();
    surfaces.dispose();fx.dispose();film.dispose();visibility.dispose();flotilla.dispose();harbor.dispose();coast.dispose();delete container.dataset.infantry;delete container.dataset.coast;canvas.remove();sun.shadow.map?.dispose();
    release(scene);renderer.dispose();
  }};
}

