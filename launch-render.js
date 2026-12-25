import {boardingImage} from './opening.js';
import {createWeather} from './weather.js';
import {supplyTeam,incomingFire} from './supply.js';
import {steps} from './footing.js';
import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {deckY,hinge,rampLength,rampPose,lampPulse,fleet,boatPose,crewIdentity,passengers,passengerPose,passengerFoot,deckPoint,collapseTime,ease} from './crossing.js';

import {surfaceGLSL} from './swell.js';
import {beachSurface} from './mission.js';
import {createInfantry} from './infantry.js';
import {loadModel,discard} from './tripo-models.js';
import {harborLights} from './harbor-lights.js';
import {posts} from './battlefield.js';
import {squadAdvance,defenders} from './garrison.js';

const box=new T.BoxGeometry(1,1,1);
const rotation=new T.Euler(),matrix=new T.Matrix4(),q=new T.Quaternion();
// Fill every texel even if the WebP request is late or fails. Keep the
// same sampler and material when the full-resolution artwork takes over.
function planks(deck){
  const tile=document.createElement('canvas');tile.width=tile.height=128;
  const c=tile.getContext('2d');
  if(deck){c.translate(128,0);c.rotate(Math.PI/2);}
  for(let i=0;i<8;i++){
    c.fillStyle=(deck?['#7c6b57','#887966','#746551']:['#6b807e','#738581','#657a79'])[i%3];
    c.fillRect(0,16*i,128,16);
    c.fillStyle='#253237';c.fillRect(0,i*16,128,1);
    for(const x of [5,121])c.fillRect(x,16*i+7,2,2);
    c.fillStyle='rgba(203,203,173,.35)';c.fillRect(0,16*i+1,128,1);
    for(let j=0;j<5;j++)c.fillRect((i*71+j*29)%121,16*i+4+j*2,25,.45);
  }
  return tile;
}
function painted(name){
  const img=boardingImage(name),available=img.complete&&img.naturalWidth;
  const map=new T.Texture(available?img:name==='crew-views.webp'?null:planks(name==='wet-deck.webp'));
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=8;if(map.image)map.needsUpdate=true;
  if(!available)img.addEventListener('load',()=>{map.image=img;map.needsUpdate=true;},{once:true});
  return map;
}
function hullModel(){
  const wood=painted('hull-plywood.webp'),deck=painted('wet-deck.webp');
  const materials=[
    new T.MeshStandardMaterial({map:wood,roughness:.73,side:T.DoubleSide}),
    new T.MeshStandardMaterial({map:deck,roughness:.68,side:T.DoubleSide}),
    new T.MeshStandardMaterial({color:0x465153,roughness:.58,metalness:.42}),
    new T.MeshStandardMaterial({color:0x80705a,roughness:.92}),
    new T.MeshStandardMaterial({color:0xa7a494,roughness:.60,metalness:.36})];
  const batches=materials.map(()=>[]);
  function part(geo,material,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
    const g=geo.index?geo.toNonIndexed():geo.clone();
    g.applyMatrix4(matrix.compose(new T.Vector3(x,y,z),q.setFromEuler(rotation.set(rx,ry,rz)),new T.Vector3(w,h,d)));
    batches[material].push(g);
  }
  function timber(m,x,y,z,w,h,d,rz=0){part(box,m,x,y,z,w,h,d,0,0,rz);}
  const stations=[[-4.62,1.49,.89],[-3.88,1.86,1.06],[-1.8,1.99,1.05],[1.4,2.01,1.05],[3.45,1.95,1.10],[4.47,1.70,1.10]];
  function skin(side,inner){
    const p=[],uv=[],index=[];
    stations.forEach(([z,width,top],i)=>{
      const n=inner?.105:0;
      p.push(side*(width-.37-n),-.44,z,side*(width-.16-n),.16,z,side*(width-n),top,z);
      uv.push((z+4.7)/5,0,(z+4.7)/5,.4,(z+4.7)/5,1);
      if(i)for(let h=0;h<2;h++){const a=(i-1)*3+h;index.push(a,a+3,a+1,a+1,a+3,a+4);}
    });
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
    part(g,inner?1:0,0,0,0);g.dispose();
  }
  const bolt=new T.SphereGeometry(.5,6,4);
  for(const side of [-1,1]){
    skin(side,false);skin(side,true);
    for(let i=1;i<stations.length;i++){
      const [za,wa,ha]=stations[i-1],[zb,wb,hb]=stations[i];
      part(box,2,side*(wa+wb)*.5,(ha+hb)*.5,(za+zb)*.5,.145,.08,Math.hypot(zb-za,wb-wa)+.08,0,side*Math.atan2(wb-wa,zb-za));
    }
    for(let i=0;i<11;i++){
      const z=-3.87+i*.74,width=1.85+.11*Math.cos(z*.56);
      timber(0,side*(width-.13),.62,z,.095,.83,.104,side*-.13);
      part(bolt,4,side*(width-.185),.91,z,.075,.075,.075);
    }
    const curve=new T.CatmullRomCurve3([new T.Vector3(side*1.9,1.09,-2.88),new T.Vector3(side*2.05,.72,-2.31),new T.Vector3(side*2.01,.65,-2.06),new T.Vector3(side*1.98,1.09,-1.58)]);
    const line=new T.TubeGeometry(curve,15,.030,6,false);part(line,3,0,0,0);line.dispose();
  }
  for(let i=0;i<12;i++)timber(1,(i-5.5)*.289,.17,0,.279,.16,8.78);
  timber(0,0,.52,-4.43,3.19,1.08,.19);
  for(const z of [-3.55,-1.5,.48,2.65])timber(1,0,.37,z,3.51,.10,.26);
  const model=new T.Group();
  batches.forEach((geos,i)=>{if(!geos.length)return;const g=mergeGeometries(geos);
    geos.forEach(v=>v.dispose());const mesh=new T.Mesh(g,materials[i]);mesh.castShadow=mesh.receiveShadow=true;model.add(mesh);});
  // The deck remains in place when streaming swaps the proxy for the Tripo shell.
  const sole=[box.clone().scale(2.96,.11,6.35).translate(0,deckY-.094,1.265)];
  for(let i=0;i<12;i++)sole.push(box.clone().scale(.242,.054,6.35).translate((i-5.5)*.246,deckY-.027,1.265));
  const boards=new T.Mesh(mergeGeometries(sole),materials[1]);boards.name='Sole';boards.receiveShadow=true;
  model.add(boards);sole.forEach(g=>g.dispose());
  // A continuous coaming joins the scanned hull to the working bow.
  // Batch all the caps, ribs and joints with the two sides.
  const sides=[],edges=[];
  function beam(target,x,y,z,w,h,d){
    target.push(box.clone().scale(w,h,d).translate(x,y,z));
  }
  for(const side of [-1,1]){
    beam(sides,side*1.59,.855,1.21,.32,.73,6.46);
    beam(edges,side*1.59,1.234,1.21,.36,.061,6.48);
    beam(edges,side*1.732,.59,1.21,.105,.13,6.48);
    for(let j=0;j<9;j++){
      const z=j*.776-1.84;
      for(const x of [1.42,1.758])beam(edges,side*x,.913,z,.052,.62,.061);
      beam(edges,side*1.79,1.13,z,.029,.034,.034);
    }
    beam(edges,side*1.597,.451,4.34,.39,1.56,.23);
    beam(edges,side*1.55,.28,4.13,.43,1.02,.51);
  }
  beam(edges,0,.082,4.28,3.36,1.065,.28);
  beam(edges,0,.592,4.44,2.99,.136,.137);
  function rail(parts,material){
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    mesh.name='Rails';mesh.receiveShadow=mesh.castShadow=true;
    model.add(mesh);parts.forEach(g=>g.dispose());
  }
  rail(sides,materials[0]);rail(edges,materials[2]);
  const ramp=new T.Group();ramp.position.set(0,deckY,hinge);
  const panel=new T.Mesh(box,materials[0]);panel.scale.set(2.86,rampLength,.16);panel.position.y=rampLength/2;ramp.add(panel);
  const ribs=Array.from({length:5},(_,i)=>box.clone().scale(2.8,.036,.055).translate(0,i*.237+.14,-.093));
  for(const side of [-1,1]){
    beam(ribs,side*1.372,.64,0,.097,1.30,.206);
    beam(ribs,0,.64,side*.086,.088,1.28,.052);
  }
  for(const y of [.046,1.24])beam(ribs,0,y,.081,2.80,.077,.043);
  ramp.add(new T.Mesh(mergeGeometries(ribs),materials[2]));ribs.forEach(g=>g.dispose());
  panel.castShadow=panel.receiveShadow=true;model.add(ramp);ramp.name='ramp';
  bolt.dispose();return model;
}

function crowd(texture,id,count=passengers.length){
  const geo=new T.PlaneGeometry(1,1);geo.translate(0,.5,0);
  const uvRect=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
  geo.setAttribute('portrait',uvRect);
  const m=new T.MeshLambertMaterial({map:texture,alphaTest:.42,side:T.DoubleSide,color:0xcac8bc,emissive:0xffffff,emissiveIntensity:.36,emissiveMap:texture});
  m.onBeforeCompile=s=>{
    s.vertexShader='attribute vec4 portrait;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=portrait.xy+vMapUv*portrait.zw;\nvEmissiveMapUv=vMapUv;');
  };
  const mesh=new T.InstancedMesh(geo,m,count);
  const tint=new T.Color();
  for(let i=0;i<count;i++){
    const shade=.83+.16*(.5+.5*Math.sin(i*3.28+id));
    mesh.setColorAt(i,tint.setRGB(shade,shade*(.97+.03*(i%2)),shade*.97));
  }
  mesh.frustumCulled=false;mesh.receiveShadow=true;
  return mesh;
}
function vignetteTexture(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d');ctx.clearRect(0,0,96,96);
  let seed=21;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<90;i++){
    const x=48+(rand()-.5)*51,y=48+(rand()-.5)*52,r=4+rand()*17;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(255,255,255,.21)');g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  return new T.CanvasTexture(c);
}
// One short-lived batch of contact shadows and wakes for the wading squad.
// Evaluate the sea spectrum at the vertices, never once per soldier per pixel.
function wakeBatch(scene){
  const grid=new T.PlaneGeometry(1.7,1.9,4,4);
  grid.rotateX(-Math.PI/2);
  const footprint=new T.InstancedBufferAttribute(new Float32Array(4*96),4);
  footprint.setUsage(T.DynamicDrawUsage);grid.setAttribute('footprint',footprint);
  const uniforms={clock:{value:0},night:{value:0}};
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`attribute vec4 footprint;
      varying vec2 delta;varying float life;varying float weight;
      uniform float clock;
      void main(){
        vec3 wp=vec3(footprint.x,.1,footprint.y)+position;
        float shoal=.54+.46*clamp((-wp.z+1.)/23.,0.,1.);
        vec2 slope=vec2(0.);
        ${surfaceGLSL}
        life=fract(footprint.w+clock*1.95);
        delta=position.xz;
        weight=smoothstep(-.04,.09,wp.y-footprint.z);
        wp.y+=.018;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:`varying vec2 delta;varying float life;varying float weight;
      uniform float night;
      void main(){
        vec2 p=delta+vec2(.11*sin(life*6.28),life*.20);
        float r=length(p*vec2(1.,.89));
        float rings=1.-smoothstep(.006,.126,abs(r-.11-.50*life));
        float foam=.63*rings*(1.-life)*(.67+.33*sin(p.x*57.+sin(39.*p.y)));
        float dark=.72*(1.-smoothstep(.07,.62,length(delta)));
        gl_FragColor=vec4(mix(vec3(.013,.037,.048),mix(vec3(.79,.9,.88),vec3(.2,.28,.36),night),smoothstep(.01,.22,foam)),weight*max(dark,foam));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const batch=new T.InstancedMesh(grid,mat,96);
  batch.name='Wading wakes';batch.frustumCulled=false;batch.renderOrder=2;
  const transform=new T.Matrix4();
  for(let i=0;i<96;i++)batch.setMatrixAt(i,transform);
  scene.add(batch);
  return {
    begin(state){batch.count=0;uniforms.clock.value=state.time;uniforms.night.value=Number(!!state.night);},
    add(a,id,camera){
      if(a.z>4||a.z< -18||a.y>.38||(camera.position.x+a.x)**2+(camera.position.z-a.z)**2>30**2)return;
      footprint.setXYZW(batch.count++,-a.x,a.z,a.y,id*.619);
    },
    end(){batch.visible=batch.count>0;if(batch.visible)footprint.needsUpdate=true;}
  };
}

export function createLaunches(scene,ready,onFailure){
  const wakes=wakeBatch(scene);
  const infantry=createInfantry(scene,ready,onFailure),people=[];
  // Record the visible barrel tip once. Never move a shot with a running
  // actor or feed a camera-dependent transform back into the simulation.
  const tips=scene.userData.rifleTips=new WeakMap();
  function recordTip(shot,matrix,gun=false){
    if(!shot||tips.has(shot))return;
    const tip=new T.Vector3(0,.018,gun?.635:.445).applyMatrix4(matrix);
    tip.x=-tip.x;
    tips.set(shot,tip);
  }
  const hull=hullModel(),atlas=painted('crew-views.webp');
  atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;
  const cloud=vignetteTexture(),weather=createWeather(scene,cloud);
  const boats=fleet.map(b=>{
    const root=new T.Group(),timber=hull.clone(true);root.add(timber);root.name='Landing craft '+(b.id+1);
    const crew=crowd(atlas,b.id);root.add(crew);scene.add(root);

    return {root,timber,crew,ramp:root.getObjectByName('ramp')};
  });
  const leadBulb=new T.Mesh(new T.SphereGeometry(.13,12,8),new T.MeshBasicMaterial({color:0xffdd91}));
  leadBulb.position.set(-.85,1.62,-1.6);boats[1].root.add(leadBulb);
  const beacon=new T.Sprite(new T.SpriteMaterial({map:cloud,color:0xffb35a,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  beacon.scale.set(1.12,1.12,1);leadBulb.add(beacon);
  let closed=false;
  const hullReady=loadModel('craft').then(model=>{
    if(closed){discard(model);return;}
    const shell=model.getObjectByName('Close'),g=shell.geometry;
    function fit(g){
      // Both LODs contain remnants of a baked, lowered gate. Clip the
      // bow at the bulkhead, including long triangles spanning the hinge.
      const raw=g.attributes.position,xyz=new Float32Array(raw.count*3);
      const cut=hinge-.10,index=g.index.array,keep=[];
      for(let i=0;i<raw.count;i++){
        const z=raw.getZ(i);
        xyz[i*3]=raw.getX(i)*8.65;xyz[i*3+1]=raw.getY(i)*6.15-.80;
        xyz[i*3+2]=-1.12+z*(z<0?9.3:16.1);
      }
      for(let j=0;j<index.length;j+=3){
        const a=index[j],b=index[j+1],c=index[j+2];
        if(Math.min(xyz[3*a+2],xyz[3*b+2],xyz[3*c+2])<cut)keep.push(a,b,c);
      }
      for(let j=2;j<xyz.length;j+=3)xyz[j]=Math.min(cut,xyz[j]);
      g.setIndex(keep);
      g.setAttribute('position',new T.BufferAttribute(xyz,3));g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
    }
    fit(g);
    boats.forEach(b=>{
      for(const child of b.timber.children)child.visible=child===b.ramp||child.name==="Sole"||child.name==="Rails";
      const mesh=new T.Mesh(g,shell.material);mesh.name='Tripo LCVP';mesh.castShadow=mesh.receiveShadow=true;
      b.timber.add(mesh);
      scene.userData.surfaces?.track('craft',mesh,fit);
    });
    return true;
  }).catch(err=>{console.warn('Landing craft unavailable:',err.message);return false;});
  const silhouettes=crowd(atlas,7,posts.length);silhouettes.material.color.set(0x899592);scene.add(silhouettes);
  const o=new T.Object3D();
  const variations=Float32Array.from({length:Math.max(252+posts.length,62+boats.length*passengers.length)},(_,n)=>{
    const v=Math.sin(137.41+n*91.37)*43758.5453;
    return v-Math.floor(v);
  });
  const chaos=n=>variations[n];
  let renderConvoy;
  function update(camera,state,pressure=0){
    if(state.convoy){renderConvoy??=harborLights(scene,boats[0].timber);renderConvoy(state);}else if(renderConvoy)renderConvoy(state);
    const time=state.time;
    leadBulb.visible=state.phase==='boat'&&!state.leadReplied;
    if(leadBulb.visible){
      const k=lampPulse(time);
      beacon.material.opacity=.12+.85*k;
      leadBulb.material.color.setRGB(.44+1.45*k,.27+.83*k,.08+.38*k);
    }
    people.length=0;
    infantry.begin(camera,pressure);wakes.begin(state);
    boats.forEach(({root,crew,ramp},id)=>{
      const p=boatPose(fleet[id],time,state);
      root.position.set(-p.x,p.y,p.z);
      root.rotation.set(p.pitch,-p.yaw,-p.roll,'YXZ');
      const gate=rampPose(id,time);
      ramp.rotation.x=gate.angle;ramp.scale.y=gate.stretch;
      crew.visible=!!atlas.image&&!infantry.ready;
      const pierCrew=id===3||id===5;
      for(let i=0;i<passengers.length;i++){
        const actor=crewIdentity(id,i),local=passengerPose(id,i,time),seed=i+id*12;
        const w=pierCrew?0:local.waiting*(1-local.fall);
        const r0=chaos(seed+1),r1=chaos(seed+7),r2=chaos(seed+13),r3=chaos(seed+19),r4=chaos(seed+29),r5=chaos(seed+37),r6=chaos(seed+43);
        const side=Math.sign(local.x)||1;
        // Fade the deck offset continuously, even while stepping around a seat.
        const clampedX=local.x+w*(side*Math.min(1.21,Math.max(.60,side*(local.x+(r0-.45)*.44)))-local.x);
        const lz=local.z+w*(Math.min(4.10,Math.max(-2.05,local.z+(r1-.5)*.46))-local.z);
        if(infantry.ready){
          const base=deckPoint(p,clampedX,passengerFoot(p,local,beachSurface),lz);
          const rawMarch=Number.isFinite(collapseTime(id,i))?null:squadAdvance(state,id,i,base);
          let a=rawMarch??base;
          if(rawMarch&&(a.displayX||a.displayZ)){
            const shift=(1-(a.aim??0))*(1-(a.low??0));
            const x=a.x+a.displayX*shift,z=a.z+a.displayZ*shift;
            a={...a,x,z,y:beachSurface(x,z)};
          }
          let mYaw,mRoll,mPitch,mHeight,mPhase,mPace,mStoop,mHead,mCrouch;
          const heightScale=.94+.13*chaos(seed+53);
          if(rawMarch){
            const low=rawMarch.low??0,mw=(1-(rawMarch.fall??0))*(1-low);
            const ashore=ease((time-(rawMarch.offRampAt??0))/.54);
            // The mesh, foot spray and sound must share the simulation's stride and position.
            mYaw=rawMarch.yaw+(actor.turn*(1-rawMarch.pace)+ashore*mw*(r2-.5)*.22)*(1-(rawMarch.aim??0));
            mRoll=(rawMarch.roll??0)+ashore*mw*((r6-.5)*.16+.055*Math.sin(rawMarch.phase*.5+seed));
            mPitch=p.pitch*(1-local.off)+local.fall*.18+ashore*mw*(.035+.085*r4*rawMarch.pace);
            mHeight=actor.height*heightScale;
            mPhase=rawMarch.phase;
            mPace=rawMarch.pace;
            mStoop=(rawMarch.brace??0)+ashore*mw*(.09+.21*r5+.10*rawMarch.pace);
            mHead=Math.max(-.95,Math.min(.95,rawMarch.head+ashore*mw*(chaos(seed+61)-.5)*.32));
            mCrouch=Math.max(0,Math.min(.95,(rawMarch.crouch??0)+ashore*mw*(r4-.32)*.28));
            // Angle an idle rifle away from its nearest companion. An
            // aiming or walking actor retains the existing firing pose.
            if(a.displayX||a.displayZ){
              const side=Math.cos(mYaw)*a.displayX-Math.sin(mYaw)*a.displayZ;
              mYaw+=side*1.35*mw*(1-(a.aim??0));
            }
          }else{
            const yawJit=w*(r2<.38?-side*(.38+.52*r3):r2<.72?side*(.24+.44*r3):(r3-.5)*1.15);
            const crouchShift=w*(r4<.42?.32+.34*r5:r4<.75?-.05+.24*r5:-.22)+w*.06*Math.sin(time*(.7+r5*.7)+seed);
            const flinchWave=w*.055*Math.sin(time*(1.2+r1)+seed*2.1);
            mYaw=p.yaw+local.turn+yawJit;
            // Limit independent shoulder sway in the pier files, keeping the
            // common hull roll intact so boots stay planted on the deck.
            const sway=local.waiting*(pierCrew?.42:1)*(.028*local.sway+.026*Math.sin(local.phase));
            mRoll=-p.roll*(1-local.off)+local.fall*.13+sway+w*((r6-.5)*.26)+flinchWave;
            mPitch=p.pitch*(1-local.off)+local.fall*.18+w*(.04+.18*r4);
            mHeight=actor.height*heightScale*(1-local.fall*.33);
            mPhase=local.gait+w*r2*1.9;
            mPace=local.pace;
            mStoop=local.fall*.8+Math.max(0,local.bend)+local.brace+.07*local.pace+w*(.14+.34*r5);
            mHead=Math.max(-1.02,Math.min(1.02,local.head+w*((chaos(seed+41)-.5)*.55+.16*Math.sin(time*(.65+r2*.8)+seed))));
            mCrouch=Math.max(.04,Math.min(.96,local.crouch+crouchShift));
            if(!local.fall&&local.waiting&&state.projectiles?.length){
              const duck=incomingFire(state,a.x,a.y+1.08,a.z,seed)*local.waiting;
              mCrouch=Math.max(mCrouch,.92*duck);
              mStoop+=.32*duck;
              mHead*=1-.74*duck;
            }
          }
          // During the opening the port file takes cover below the gunwale.
          if(id===0&&side<0&&time<14)mCrouch=Math.max(mCrouch,(.91+.06*r3)*(1-ease((time-10)/4)));
          if(local.off>.9||rawMarch)wakes.add(a,seed,camera);
          if(rawMarch)weather.stepSpray(a,seed,camera);
          if(rawMarch)people.push(a);
          const awake=1-(rawMarch?.fall??local.fall);
          const breath=Math.sin(local.phase)*awake;
          mRoll+=.027*Math.sin(mPhase)*mPace*(1-(rawMarch?.low??0))*awake;
          const gun=infantry.add(camera,a.x,a.y+(a.restLift??.18)*(rawMarch?.fall??0),a.z,mYaw,mRoll,mPitch,mHeight,mPhase,mPace,
            mStoop,mHead,seed,false,rawMarch?.firing??0,rawMarch?0:1-local.off,mCrouch,breath,rawMarch?.low??0,
            rawMarch?.aim??0);
          if(gun&&rawMarch?.firing)recordTip(state.coverFire.find(f=>f.k===seed),gun);
          continue;
        }
        const angle=Math.atan2(camera.position.x-root.position.x+clampedX,camera.position.z-root.position.z-lz)+p.yaw;
        const idx=(Math.round((angle+local.turn)*8/Math.PI)+32)%16;
        crew.geometry.attributes.portrait.setXYZW(i,(idx%4)*.25,(3-Math.floor(idx/4))*.25,.25,.25);
        o.position.set(-clampedX,passengerFoot(p,local,beachSurface),lz);o.rotation.set(0,angle,-local.lean,'YXZ');
        o.scale.set(local.height*.51,local.height*(1-.21*local.crouch),1);o.updateMatrix();crew.setMatrixAt(i,o.matrix);
      }
      if(crew.visible){crew.geometry.attributes.portrait.needsUpdate=true;crew.instanceMatrix.needsUpdate=true;}
    });
    silhouettes.visible=!!atlas.image&&!infantry.ready;silhouettes.count=0;
    defenders(state).forEach((a,i)=>{
      if(!a.visible)return;
      const feet=a.strip||a.settling?steps(a):null;
      const y=!a.bunker&&scene.userData.guardFloor?scene.userData.guardFloor(a.x,a.z):a.drawY;
      if(silhouettes.visible){
        const n=silhouettes.count++,angle=Math.atan2(camera.position.x+a.x,camera.position.z-a.z);
        const frame=(Math.round((angle+a.yaw)*8/Math.PI)+32)%16;
        silhouettes.geometry.attributes.portrait.setXYZW(n,frame%4*.25,(3-Math.floor(frame/4))*.25,.25,.25);
        o.position.set(-a.x,y,a.drawZ);o.rotation.set(0,angle,a.fall*1.35,'YXZ');
        o.scale.set(.84,1.67+.22*((feet?.left.lift||0)+(feet?.right.lift||0)),1);o.updateMatrix();silhouettes.setMatrixAt(n,o.matrix);
      }
      let roll=0;
      if(a.fall>0&&!a.bunker){
        const side=i%2?1:-1,floor=scene.userData.guardFloor||beachSurface;
        const end=floor(a.x+side*1.48*Math.cos(a.yaw),a.z-side*1.48*Math.sin(a.yaw));
        roll=a.fall*side*(1.55-Math.atan2(end-y,1.48));
      }else if(!a.bunker&&a.fall===0){
        roll=(chaos(i+211)-.5)*.14;
      }
      const gChaos=a.bunker?0:1-ease(a.fall*3);
      const gYaw=a.yaw+gChaos*(chaos(i+239)-.5)*.14*(1-a.raised);
      const gBrace=a.brace*(1-a.fall)+gChaos*(.06+.18*chaos(i+223));
      const gHead=(1-a.fall)*a.head+gChaos*.15*Math.sin(time*(.9+chaos(i+251))+i*2.1);
      const hitFlash=state.lastImpact?.id===i&&time-state.lastImpact.at>=0&&time-state.lastImpact.at<.22?1-(time-state.lastImpact.at)/.22:0;
      const gun=infantry.add(camera,a.x,y+.165*a.fall,a.drawZ,gYaw,roll,
        (.08-.09*a.raised-.12*a.firing)*(1-a.fall)-.29*a.recoil,1.67+.065*Math.sin(i*7.7),feet?.phase??(time*(6.4+.7*Math.sin(i*1.4))+i),a.pace,gBrace,
        gHead,170+i,true,a.firing,0,.47*a.recoil+(1-a.fall)*a.crouch,(1-a.fall)*a.breath,0,a.raised,feet,a.fall,hitFlash,null,a.gun);
      if(gun&&a.firing&&!a.bunker)recordTip(state.projectiles.findLast(f=>f.id===i),gun,a.gun);
    });
    if(silhouettes.visible){silhouettes.instanceMatrix.needsUpdate=true;silhouettes.geometry.attributes.portrait.needsUpdate=true;}
    if(infantry.ready){
      for(const courier of supplyTeam(state,people))infantry.carry(camera,courier);
    }
    infantry.end();wakes.end();
    weather.update(state,camera,pressure);
  }
  return {hullReady,update,setQuality:q=>{infantry.setQuality(q);weather.quality(q);},boatSlot:{group:boats[0].root,proxy:boats[0].timber,size:[4.2,1.86,8.3]},dispose(){closed=true;infantry.dispose();atlas.dispose();weather.dispose();cloud.dispose();}};
}
