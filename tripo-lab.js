import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/addons/loaders/GLTFLoader.js';

const MANIFEST=[
  {id:'ally',file:'ally-detail.glb',fallback:'ally.glb',normal:'ally-normal.webp',tier:'Detail 80K · Baked AO + Normal',tierZh:'高精度 8 萬面 · 烘焙 AO 與法線',t:'tm_ally',d:'tmd_ally',rotY:.28},
  {id:'guard',file:'guard-detail.glb',fallback:'guard.glb',normal:'guard-normal.webp',tier:'Detail 80K · Baked AO + Normal',tierZh:'高精度 8 萬面 · 烘焙 AO 與法線',t:'tm_guard',d:'tmd_guard',rotY:.28},
  {id:'craft',file:'craft.glb',tier:'Open-Bow PBR GLB',tierZh:'開艏登陸艇 PBR',t:'tm_craft',d:'tmd_craft',rotY:.48},
  {id:'tank',file:'tank.glb',tier:'50K Tripo Mesh + ORM',tierZh:'5 萬面 Tripo + ORM',t:'tm_tank',d:'tmd_tank',rotY:.42},
  {id:'car',file:'car.glb',tier:'49K Tripo Mesh + ORM',tierZh:'4.9 萬面 Tripo + ORM',t:'tm_car',d:'tmd_car',rotY:.46},
  {id:'mortar',file:'mortar.glb',tier:'Tripo PBR GLB',tierZh:'Tripo PBR 建模',t:'tm_mortar',d:'tmd_mortar',rotY:.34},
  {id:'wire',file:'wire.glb',tier:'Instanced ORM PBR',tierZh:'實例化 ORM 材質',t:'tm_wire',d:'tmd_wire',rotY:.25},
  {id:'bags',file:'bags.glb',tier:'Instanced ORM PBR',tierZh:'實例化 ORM 材質',t:'tm_bags',d:'tmd_bags',rotY:.28},
  {id:'steel',file:'steel.glb',tier:'Instanced ORM PBR',tierZh:'實例化 ORM 材質',t:'tm_steel',d:'tmd_steel',rotY:.42},
  {id:'teeth',file:'teeth.glb',tier:'Instanced ORM PBR',tierZh:'實例化 ORM 材質',t:'tm_teeth',d:'tmd_teeth',rotY:.38}
];

function disposeObject(root){
  if(!root)return;
  const mats=new Set(),texs=new Set();
  root.traverse(o=>{
    if(o.isMesh){
      o.geometry?.dispose();
      const list=Array.isArray(o.material)?o.material:[o.material];
      for(const m of list){
        if(!m)continue;
        mats.add(m);
        for(const v of Object.values(m))if(v?.isTexture)texs.add(v);
      }
    }
  });
  for(const tex of texs)tex.dispose();
  for(const m of mats)m.dispose();
}

export function createTripoLab(ui,getLang,show,close,openArmory){
  const dialog=ui.tripoDialog,stage=ui.tripoStage;
  if(!dialog||!stage)return {open(){},refresh(){},close:()=>{}};
  let activeId=MANIFEST[0].id,lighting='dawn',wireframe=false,autoSpin=true;
  let yaw=.35,pitch=.24,zoom=3.15,loadToken=0,raf=0;
  let renderer=null,scene=null,camera=null,pivot=null,currentModel=null,pedestal=null;
  let hemi=null,keyLight=null,rimLight=null,drag=null;
  let lastTri=0,lastVert=0;
  const loader=new GLTFLoader();

  const zh=()=>getLang()==='zh';

  const buttons=MANIFEST.map(spec=>{
    const b=document.createElement('button');
    b.type='button';b.className='tripoChip';
    b.dataset.model=spec.id;
    b.onclick=()=>{if(activeId!==spec.id){activeId=spec.id;yaw=spec.rotY;selectModel(spec);refresh();}};
    ui.tripoModels.append(b);
    return b;
  });

  function applyLighting(){
    if(!scene||!hemi||!keyLight||!rimLight)return;
    if(lighting==='moon'){
      scene.background=new T.Color(0x0c1724);
      hemi.color.setHex(0x6e8cb8);hemi.groundColor.setHex(0x1f2836);hemi.intensity=1.05;
      keyLight.color.setHex(0xb4d2ff);keyLight.intensity=2.15;
      rimLight.color.setHex(0xffa060);rimLight.intensity=1.05;
    }else if(lighting==='studio'){
      scene.background=new T.Color(0x171f23);
      hemi.color.setHex(0xe8eff4);hemi.groundColor.setHex(0x464844);hemi.intensity=1.35;
      keyLight.color.setHex(0xffffff);keyLight.intensity=2.45;
      rimLight.color.setHex(0xd2e3ee);rimLight.intensity=1.5;
    }else{
      scene.background=new T.Color(0x1b2a30);
      hemi.color.setHex(0xc8dcf0);hemi.groundColor.setHex(0x5e5142);hemi.intensity=1.28;
      keyLight.color.setHex(0xffe4b8);keyLight.intensity=2.55;
      rimLight.color.setHex(0x88bade);rimLight.intensity=1.38;
    }
  }

  function applyWire(){
    if(!currentModel)return;
    currentModel.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      const list=Array.isArray(o.material)?o.material:[o.material];
      for(const m of list)if(m)m.wireframe=wireframe;
    });
  }

  function updateStats(loading=false){
    if(!ui.tripoStats)return;
    const spec=MANIFEST.find(m=>m.id===activeId)??MANIFEST[0];
    if(loading){
      ui.tripoStats.textContent=tLabel('tripoLoading','Loading model…');
      return;
    }
    const tris=lastTri?lastTri.toLocaleString():'—';
    const verts=lastVert?lastVert.toLocaleString():'—';
    const tier=zh()?spec.tierZh:spec.tier;
    ui.tripoStats.textContent=`${tLabel('tripoTris','TRIANGLES')}: ${tris}  ·  ${tLabel('tripoVerts','VERTICES')}: ${verts}  ·  ${tier}`;
  }

  let labelFn=k=>k;
  function tLabel(key,fallback){
    const v=labelFn(key);
    return v&&v!==key?v:fallback;
  }

  function refresh(translator){
    if(translator)labelFn=translator;
    const spec=MANIFEST.find(m=>m.id===activeId)??MANIFEST[0];
    buttons.forEach((b,i)=>{
      const s=MANIFEST[i];
      b.setAttribute('aria-pressed',String(s.id===activeId));
      b.textContent=tLabel(s.t,s.id.toUpperCase());
    });
    if(ui.tripoDesc)ui.tripoDesc.textContent=tLabel(spec.d,'');
    if(ui.tripoAuto)ui.tripoAuto.setAttribute('aria-pressed',String(autoSpin));
    if(ui.tripoWire)ui.tripoWire.setAttribute('aria-pressed',String(wireframe));
    for(const [btn,modeName] of [[ui.tripoLightDawn,'dawn'],[ui.tripoLightMoon,'moon'],[ui.tripoLightStudio,'studio']]){
      btn?.setAttribute('aria-pressed',String(lighting===modeName));
    }
    updateStats(!currentModel);
  }

  async function selectModel(spec){
    const token=++loadToken;
    if(currentModel&&pivot){
      pivot.remove(currentModel);
      disposeObject(currentModel);
      currentModel=null;
    }
    lastTri=lastVert=0;
    updateStats(true);
    let gltf;
    try{
      gltf=await loader.loadAsync(new URL('./assets/tripo/'+spec.file,import.meta.url).href);
    }catch{
      if(!spec.fallback||token!==loadToken)return;
      try{gltf=await loader.loadAsync(new URL('./assets/tripo/'+spec.fallback,import.meta.url).href);}
      catch{return;}
    }
    if(token!==loadToken||!pivot||!renderer){disposeObject(gltf.scene);return;}
    const model=gltf.scene;
    const closeObj=model.getObjectByName('Close');
    if(closeObj){
      model.traverse(o=>{if(o.name==='Distant')o.visible=false;});
    }
    let tris=0,verts=0;
    model.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      const g=o.geometry;
      verts+=g.attributes.position?.count??0;
      tris+=g.index?g.index.count/3:(g.attributes.position?.count??0)/3;
      o.castShadow=o.receiveShadow=true;
      const m=o.material;
      if(m){
        m.dithering=true;m.wireframe=wireframe;
        if(m.map){m.map.anisotropy=8;}
      }
    });
    if(spec.normal){
      const nUrl=new URL('./assets/tripo/'+spec.normal,import.meta.url).href;
      new T.TextureLoader().load(nUrl,tex=>{
        if(token!==loadToken||currentModel!==model){tex.dispose();return;}
        tex.flipY=false;
        model.traverse(o=>{
          if(o.isMesh&&o.visible&&o.material){
            o.material.normalMap=tex;
            o.material.normalScale?.set(.52,-.52);
            o.material.needsUpdate=true;
          }
        });
      });
    }
    model.updateMatrixWorld(true);
    const box=new T.Box3();
    model.traverse(o=>{if(o.isMesh&&o.visible)box.expandByObject(o);});
    const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
    const maxDim=Math.max(.001,size.x,size.y,size.z);
    const scale=1.78/maxDim;
    model.scale.setScalar(scale);
    model.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
    pivot.add(model);
    currentModel=model;
    lastTri=Math.round(tris);lastVert=Math.round(verts);
    updateStats(false);
  }

  function resizeStage(){
    if(!renderer||!camera)return;
    const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
    renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
  }

  function tick(){
    if(!renderer||!dialog.open)return;
    raf=requestAnimationFrame(tick);
    if(autoSpin&&!drag)yaw+=.006;
    const cx=Math.sin(yaw)*Math.cos(pitch)*zoom;
    const cy=.82+Math.sin(pitch)*zoom;
    const cz=Math.cos(yaw)*Math.cos(pitch)*zoom;
    camera.position.set(cx,cy,cz);
    camera.lookAt(0,.78,0);
    renderer.render(scene,camera);
  }

  function initStage(){
    if(renderer)return true;
    try{
      renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    }catch{
      stage.dataset.fallback='1';
      return false;
    }
    delete stage.dataset.fallback;
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.22;
    renderer.shadowMap.enabled=true;
    stage.append(renderer.domElement);
    scene=new T.Scene();
    camera=new T.PerspectiveCamera(42,stage.clientWidth/Math.max(1,stage.clientHeight),.05,40);
    hemi=new T.HemisphereLight(0xc8dcf0,0x5e5142,1.28);
    keyLight=new T.DirectionalLight(0xffe4b8,2.55);
    keyLight.position.set(3.2,4.6,3.4);
    keyLight.castShadow=true;
    keyLight.shadow.mapSize.set(1024,1024);
    Object.assign(keyLight.shadow.camera,{left:-2,right:2,top:2.4,bottom:-2,near:.5,far:14});
    rimLight=new T.DirectionalLight(0x88bade,1.38);
    rimLight.position.set(-3.4,2.8,-3.1);
    scene.add(hemi,keyLight,rimLight);
    pedestal=new T.Group();
    const baseDisc=new T.Mesh(
      new T.CylinderGeometry(1.16,1.24,.06,48),
      new T.MeshStandardMaterial({color:0x1f2b2e,roughness:.72,metalness:.25})
    );
    baseDisc.position.y=-.03;baseDisc.receiveShadow=true;
    const trimRing=new T.Mesh(
      new T.RingGeometry(1.13,1.165,48).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xf2c386,side:T.DoubleSide})
    );
    trimRing.position.y=.003;
    pedestal.add(baseDisc,trimRing);
    scene.add(pedestal);
    pivot=new T.Group();
    scene.add(pivot);
    applyLighting();
    resizeStage();
    return true;
  }

  function shutdownStage(){
    loadToken++;
    cancelAnimationFrame(raf);raf=0;drag=null;
    if(currentModel){disposeObject(currentModel);currentModel=null;}
    if(pedestal){disposeObject(pedestal);pedestal=null;}
    if(renderer){renderer.domElement.remove();renderer.dispose();renderer=null;}
    scene=camera=pivot=hemi=keyLight=rimLight=null;
  }

  stage.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    try{stage.setPointerCapture(e.pointerId);}catch{}
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  stage.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.x=e.clientX;drag.y=e.clientY;
    yaw-=dx*.012;
    pitch=Math.max(-.18,Math.min(.95,pitch+dy*.009));
  });
  for(const ev of ['pointerup','pointercancel','lostpointercapture']){
    stage.addEventListener(ev,e=>{if(drag?.id===e.pointerId)drag=null;});
  }
  stage.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom=Math.max(1.9,Math.min(5.2,zoom+e.deltaY*.0022));
  },{passive:false});

  ui.tripoAuto?.addEventListener('click',()=>{autoSpin=!autoSpin;refresh();});
  ui.tripoWire?.addEventListener('click',()=>{wireframe=!wireframe;applyWire();refresh();});
  ui.tripoZoomIn?.addEventListener('click',()=>{zoom=Math.max(1.9,zoom-.35);});
  ui.tripoZoomOut?.addEventListener('click',()=>{zoom=Math.min(5.2,zoom+.35);});
  ui.tripoLightDawn?.addEventListener('click',()=>{lighting='dawn';applyLighting();refresh();});
  ui.tripoLightMoon?.addEventListener('click',()=>{lighting='moon';applyLighting();refresh();});
  ui.tripoLightStudio?.addEventListener('click',()=>{lighting='studio';applyLighting();refresh();});
  ui.tripoOpenArmory?.addEventListener('click',()=>{
    close(dialog);
    openArmory?.();
  });
  dialog.addEventListener('close',shutdownStage);
  window.addEventListener('resize',()=>{if(dialog.open)resizeStage();});

  return {
    open(translator){
      refresh(translator);
      show(dialog);
      const spec=MANIFEST.find(m=>m.id===activeId)??MANIFEST[0];
      yaw=spec.rotY;
      if(initStage()){
        selectModel(spec);
        cancelAnimationFrame(raf);
        tick();
      }
    },
    refresh,
    close:()=>close(dialog)
  };
}
