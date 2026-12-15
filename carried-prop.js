import {handMotion} from './feedback.js';
import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {lampPulse} from './crossing.js';
import {activeLamp} from './convoy.js';
import {plume,driftingSmoke} from './glints.js';

export function createCarriedProp(view){
  const holder=new T.Group();view.add(holder);
  const body=new T.Group();holder.add(body);
  const metal=new T.MeshStandardMaterial({color:0x20252a,roughness:.34,metalness:.76});
  const timber=new T.TextureLoader().load(new URL('./assets/wet-deck.webp',import.meta.url).href);
  timber.colorSpace=T.SRGBColorSpace;
  const wood=new T.MeshStandardMaterial({map:timber,color:0x734d31,roughness:.64});
  // Wind a continuous UV strip around the changing cross-section of the wooden silhouette.
  const outline=[[-.43,.019,.022,-.022],[-.38,.025,.027,-.024],[-.26,.032,.031,-.028],
    [-.14,.037,.034,-.029],[-.04,.039,.039,-.034],[.035,.031,.029,-.042],
    [.095,.026,.034,-.051],[.15,.034,.056,-.069],[.24,.041,.068,-.076]];
  const positions=[],uv=[],indices=[],segments=24;
  for(let ring=0;ring<outline.length;ring++){
    const [z,rx,ry,cy]=outline[ring];
    for(let i=0;i<=segments;i++){
      const a=i*2*Math.PI/segments,co=Math.cos(a),si=Math.sin(a);
      positions.push(rx*Math.sign(co)*Math.abs(co)**.72,cy+ry*Math.sign(si)*Math.abs(si)**.74,z);
      uv.push((z+.43)/.67,i/segments);
      if(ring&&i){const j=ring*(segments+1)+i;indices.push(j-segments-2,j-segments-1,j,j-segments-2,j,j-1);}
    }
  }
  // Close the end faces, also visible in the narrow field of view.
  const end=(outline.length-1)*(segments+1);
  for(let i=1;i<segments-1;i++)indices.push(0,i+1,i,end,end+i,end+i+1);
  const stock=new T.BufferGeometry();
  stock.setAttribute('position',new T.Float32BufferAttribute(positions,3));stock.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  stock.setIndex(indices);stock.computeVertexNormals();body.add(new T.Mesh(stock,wood));
  // A fine brushed parkerized finish and oiled walnut grain shared across variants.
  for(const mat of [wood,metal]){
    mat.customProgramCacheKey=()=>mat===wood?'grain37':'steel37';
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 localProp;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalProp=position;');
      if(mat===metal)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=.045+.955*smoothstep(.15,.56,-localProp.z);
        totalEmissiveRadiance+=vec3(.018,.020,.022)*(.18+.82*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.6));
      `);
      shader.fragmentShader='varying vec3 localProp;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 q=localProp;
        float grain=sin(1150.*q.x+810.*q.y+2.6*sin(q.z*49.+q.y*37.)+1.3*cos(q.z*117.));
        float wear=sin(1720.*q.z+19.*sin(q.x*31.))*cos(710.*q.x+160.*q.y);
        diffuseColor.rgb*=1.+${mat===wood?'.155*grain+.058*wear':'.085*wear+.032*grain'};
      `);
    };
  }
  const trim=[];
  for(const [x,y,z,w,h,d] of [[0,.011,-.22,.044,.018,.13],[0,.009,-.081,.050,.019,.14],[0,.006,-.416,.042,.034,.016]]){
    const shape=new T.BoxGeometry(w,h,d).toNonIndexed();shape.translate(x,y,z);trim.push(shape);
  }
  const sling=new T.CatmullRomCurve3([new T.Vector3(-.031,-.043,-.34),new T.Vector3(-.055,-.123,-.06),new T.Vector3(-.045,-.131,.18)]);
  const webbing=new T.TubeGeometry(sling,20,.006,5,false);body.add(new T.Mesh(webbing,new T.MeshStandardMaterial({color:0x585540,roughness:.94})));
  body.add(new T.Mesh(mergeGeometries(trim),metal));trim.forEach(g=>g.dispose());
  // Articulated bolt handle & carrier.
  const boltHandle=new T.Group();
  const boltParts=[
    new T.BoxGeometry(.024,.012,.020).toNonIndexed().translate(.026,.014,-.06),
    new T.SphereGeometry(.010,10,8).toNonIndexed().translate(.039,.014,-.06),
    new T.BoxGeometry(.014,.013,.076).toNonIndexed().translate(.011,.017,-.088)
  ];
  boltHandle.add(new T.Mesh(mergeGeometries(boltParts),metal));boltParts.forEach(g=>g.dispose());
  body.add(boltHandle);

  const rail=new T.Mesh(new T.CylinderGeometry(.012,.018,.54,28),metal);
  rail.rotation.x=Math.PI/2;rail.position.set(0,-.001,-.27);body.add(rail);
  const sightRing=new T.Mesh(new T.TorusGeometry(.0125,.0024,10,24),metal);
  sightRing.position.set(0,.035,-.014);body.add(sightRing);
  const frontSight=new T.Mesh(new T.BoxGeometry(.0038,.025,.007),metal);
  frontSight.position.set(0,.023,-.518);body.add(frontSight);
  const sightHood=new T.Mesh(new T.TorusGeometry(.011,.002,8,16,Math.PI),metal);
  sightHood.position.set(0,.021,-.518);body.add(sightHood);
  const receiver=new T.Mesh(new T.CapsuleGeometry(.015,.14,5,14),metal);
  receiver.rotation.x=Math.PI/2;receiver.position.set(0,.008,-.104);body.add(receiver);
  const details=[],brass=new T.MeshStandardMaterial({color:0xb59164,metalness:.66,roughness:.36});
  // Follow the exact superellipse at each ring to keep the metal in contact.
  for(const z of [-.386,-.354,-.238,-.084,.018,.096]){
    const j=outline.findIndex(r=>r[0]>=z),stride=segments+1;
    const f=(z-outline[j-1][0])/(outline[j][0]-outline[j-1][0]);
    const points=[];
    for(let n=0;n<segments;n++){
      const a=new T.Vector3().fromArray(positions,3*((j-1)*stride+n));
      const b=new T.Vector3().fromArray(positions,3*(j*stride+n));
      points.push(a.lerp(b,f));
    }
    details.push(new T.TubeGeometry(new T.CatmullRomCurve3(points,true),segments,.00135,5,true));
  }
  for(const side of [-1,1])for(const z of [-.148,-.105,-.06,.011]){
    details.push(new T.SphereGeometry(.0028,8,5).translate(side*.031,-.01,z));
  }
  body.add(new T.Mesh(mergeGeometries(details),brass));details.forEach(g=>g.dispose());
  const dawnGroup=new T.Group(),swiftGroup=new T.Group(),frostGroup=new T.Group();
  body.add(dawnGroup,swiftGroup,frostGroup);
  // Dawn (M1 Garand): under-barrel gas cylinder, bayonet lug, protective sight wings, brass windage knobs.
  const dawnSteel=[
    new T.CylinderGeometry(.0085,.0095,.34,12).toNonIndexed().rotateX(Math.PI/2).translate(0,-.018,-.31),
    new T.BoxGeometry(.012,.018,.024).toNonIndexed().translate(0,-.026,-.455),
    new T.BoxGeometry(.003,.024,.012).toNonIndexed().translate(-.010,.021,-.518),
    new T.BoxGeometry(.003,.024,.012).toNonIndexed().translate(.010,.021,-.518)
  ];
  dawnGroup.add(new T.Mesh(mergeGeometries(dawnSteel),metal));dawnSteel.forEach(g=>g.dispose());
  const dawnBrass=new T.CylinderGeometry(.0055,.0055,.034,10).toNonIndexed().rotateZ(Math.PI/2).translate(0,.033,-.014);
  dawnGroup.add(new T.Mesh(dawnBrass,brass));dawnBrass.dispose();

  // Swift (SMG/Carbine): barrel cooling shroud fins, Cutts muzzle brake, side charging knob & animated box mag.
  const swiftSteel=[
    ...[-.24,-.28,-.32,-.36,-.40].map(z=>new T.TorusGeometry(.017,.0028,6,14).toNonIndexed().translate(0,-.001,z)),
    new T.CylinderGeometry(.0155,.0135,.052,12).toNonIndexed().rotateX(Math.PI/2).translate(0,-.001,-.53),
    new T.CylinderGeometry(.0055,.0055,.026,8).toNonIndexed().rotateZ(Math.PI/2).translate(.024,.011,-.12)
  ];
  swiftGroup.add(new T.Mesh(mergeGeometries(swiftSteel),metal));swiftSteel.forEach(g=>g.dispose());
  const swiftMagGeo=new T.BoxGeometry(.024,.118,.044);
  const swiftMag=new T.Mesh(swiftMagGeo,metal);
  swiftMag.position.set(0,-.086,-.088);swiftMag.rotation.x=.12;swiftGroup.add(swiftMag);

  // Frost (M1903A4 + M73B1 Telescopic Scope): tube, bells, rings, brass turrets, elongated barrel & optical glass.
  const frostSteel=[
    new T.CylinderGeometry(.016,.016,.24,16).toNonIndexed().rotateX(Math.PI/2).translate(0,.048,-.155),
    new T.CylinderGeometry(.022,.016,.050,16).toNonIndexed().rotateX(Math.PI/2).translate(0,.048,-.298),
    new T.CylinderGeometry(.0195,.016,.038,16).toNonIndexed().rotateX(Math.PI/2).translate(0,.048,-.020),
    new T.TorusGeometry(.0175,.0032,8,16).toNonIndexed().translate(0,.048,-.095),
    new T.TorusGeometry(.0175,.0032,8,16).toNonIndexed().translate(0,.048,-.205),
    new T.BoxGeometry(.018,.024,.13).toNonIndexed().translate(0,.029,-.15),
    new T.CylinderGeometry(.0105,.0125,.10,14).toNonIndexed().rotateX(Math.PI/2).translate(0,-.001,-.57)
  ];
  frostGroup.add(new T.Mesh(mergeGeometries(frostSteel),metal));frostSteel.forEach(g=>g.dispose());
  const frostTurrets=[
    new T.CylinderGeometry(.006,.006,.016,10).toNonIndexed().translate(0,.066,-.155),
    new T.CylinderGeometry(.006,.006,.016,10).toNonIndexed().rotateZ(Math.PI/2).translate(.019,.048,-.155)
  ];
  frostGroup.add(new T.Mesh(mergeGeometries(frostTurrets),brass));frostTurrets.forEach(g=>g.dispose());
  const scopeGlass=new T.MeshStandardMaterial({color:0x1a3b38,roughness:.08,metalness:.92,emissive:0x0b2624,emissiveIntensity:.5});
  const lensGeo=new T.CircleGeometry(.0165,16);
  const scopeLens=new T.Mesh(lensGeo,scopeGlass);scopeLens.position.set(0,.048,-.0005);frostGroup.add(scopeLens);
  // Rings are normal to the centreline of each limb, including the bend at the wrist.
  // One indexed surface per finger, batched into one draw per fabric.
  const fabric=new T.MeshStandardMaterial({color:0x555842,roughness:.96});
  const glove=new T.MeshStandardMaterial({color:0x4c3527,roughness:.78});
  const seam=new T.MeshStandardMaterial({color:0x32281e,roughness:.96});
  const patches=new Map([[fabric,[]],[glove,[]],[seam,[]]]);
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  function shape(mat,knots,fold=0){
    const pos=[],idx=[],uv=[],steps=20;
    const points=knots.map(([x,y,z])=>V(x,y,z));
    let tangent=V(0,1,0);
    points.forEach((point,i)=>{
      const axis=points[Math.min(points.length-1,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      const side=tangent.clone().cross(axis).normalize();tangent=axis.clone().cross(side).normalize();
      for(let j=0;j<steps;j++){
        const a=2*Math.PI*j/steps,k=1+fold*(.052*Math.cos(6*a+.7*i)+.033*Math.sin(11*a-1.2*i));
        const p=point.clone().addScaledVector(side,k*knots[i][3]*Math.cos(a)).addScaledVector(tangent,k*(knots[i][4]??knots[i][3])*Math.sin(a));
        pos.push(p.x,p.y,p.z);uv.push(i/knots.length,j/steps);
        if(i){
          const l=i*steps+j,r=i*steps+(j+1)%steps;
          idx.push(l-steps,r-steps,r,l-steps,r,l);
        }
      }
    });
    const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();patches.get(mat).push(g);
  }
  function arm(start,wrist,rad){
    const sample=(t,r)=>[...start.clone().lerp(wrist,t).toArray(),rad*r];
    shape(fabric,[[0,1.02],[.18,1.03],[.27,.94],[.31,1.05],[.37,1.02],[.5,.92],[.56,.99],[.66,1.01],[.71,.91],[.75,.98],[.8,.89],[.835,.95],[.87,.73],[.91,.72],[.95,.74],[.96,.15]].map(([t,r])=>sample(t,r)),1);
    shape(seam,[sample(.855,.77),sample(.872,.8),sample(.896,.77),sample(.902,.72)]);
    shape(glove,[sample(.928,.73),sample(.942,.77),sample(.995,.705),sample(1.08,.57)]);
  }
  arm(V(-.235,-.244,.133),V(-.061,-.079,-.132),.056);
  arm(V(.185,-.245,.222),V(.044,-.084,.082),.058);
  shape(glove,[[-.066,-.084,-.115,.029],[-.055,-.074,-.136,.04,.036],[-.039,-.065,-.164,.043,.033],[-.028,-.062,-.189,.038,.029],[-.022,-.065,-.209,.023,.02],[-.02,-.069,-.218,.001]]);
  for(let j=0;j<4;j++){
    const z=-.207+j*.022,x=.026+(j===3?-.004:0),r=j===3?.0095:.011;
    shape(glove,[[-.025,-.078,z,.012],[.006,-.075,z,r*1.12],[x,-.064,z,r],[x+.009,-.05,z-.003,r],[x+.01,-.033,z-.006,r*.94],[x+.006,-.022+j*.002,z-.01,r*.83],[x+.002,-.018+j*.002,z-.011,.001]]);
  }
  shape(glove,[[-.063,-.063,-.135,.016],[-.055,-.043,-.151,.019],[-.046,-.025,-.174,.016],[-.044,-.017,-.196,.013],[-.042,-.014,-.208,.009],[-.041,-.015,-.213,.001]]);
  shape(glove,[[.055,-.101,.098,.034],[.043,-.073,.076,.039],[.035,-.06,.051,.031,.04],[.031,-.057,.031,.024,.032],[.026,-.055,.018,.001]]);
  shape(glove,[[.032,-.046,.06,.019],[.041,-.025,.045,.016],[.035,-.01,.019,.014],[.032,-.011,-.006,.011],[.03,-.01,-.012,.001]]);
  for(const [mat,parts] of patches){
    mat.customProgramCacheKey=()=>mat===glove?'glove-v37':'cloth-v37';
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 limbLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlimbLocal=position;');
      shader.fragmentShader='varying vec3 limbLocal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 surface=-vViewPosition;
        float weave=(sin(surface.x*1470.)*sin(surface.y*1840.+surface.z*950.));
        float crease=sin(limbLocal.z*210.+sin(limbLocal.x*130.)*2.4)*.5+.5;
        float grain=sin(limbLocal.x*320.+limbLocal.y*280.)*cos(limbLocal.z*260.);
        diffuseColor.rgb*=1.+.062*weave${mat===glove?'+.11*(crease-.5)+.05*grain':''};
      `).replace('#include <opaque_fragment>',`
        float rim=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.6);
        outgoingLight+=${mat===glove?'vec3(.075,.048,.032)':'vec3(.048,.052,.044)'}*rim;
        #include <opaque_fragment>
      `);
    };
    holder.add(new T.Mesh(mergeGeometries(parts),mat));parts.forEach(g=>g.dispose());
  }

  // Ejected brass casings & Dawn en-bloc clip in world space.
  const scene=view.parent;
  const brassMat=new T.MeshStandardMaterial({color:0xd9b366,metalness:.82,roughness:.28});
  const brassGeo=new T.CylinderGeometry(.0055,.0062,.038,8);
  const brassBatch=new T.InstancedMesh(brassGeo,brassMat,8);
  brassBatch.frustumCulled=false;brassBatch.count=0;brassBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(brassBatch);
  const clipGeo=new T.BoxGeometry(.018,.032,.024);
  const clipMat=new T.MeshStandardMaterial({color:0x7e7a6d,metalness:.68,roughness:.42});
  const enBlocClip=new T.Mesh(clipGeo,clipMat);enBlocClip.visible=false;scene.add(enBlocClip);
  const casings=Array.from({length:8},()=>({active:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,rx:0,ry:0,rz:0,wx:0,wy:0,wz:0,at:-10}));
  const clipState={active:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,rx:0,ry:0,rz:0,wx:0,wy:0,wz:0,at:-10};
  let casingIdx=0,prevShots=0,brassTime=0;
  const ejectedObj=new T.Object3D(),rxPos=new T.Vector3(),camRight=new T.Vector3(),camUp=new T.Vector3(),camFwd=new T.Vector3();

  // 3D Aldis signal lamp & volumetric beam cone attached to view.
  const signalLamp=new T.Group();signalLamp.visible=false;view.add(signalLamp);
  const lampSteel=new T.MeshStandardMaterial({color:0x2b3235,roughness:.5,metalness:.55});
  const lampBodyParts=[
    new T.CylinderGeometry(.055,.055,.14,16).toNonIndexed().rotateX(Math.PI/2),
    new T.CylinderGeometry(.014,.016,.09,10).toNonIndexed().translate(0,-.08,0)
  ];
  signalLamp.add(new T.Mesh(mergeGeometries(lampBodyParts),lampSteel));lampBodyParts.forEach(g=>g.dispose());
  const lampBezel=new T.Mesh(new T.TorusGeometry(.055,.007,8,20),brass);
  lampBezel.position.z=-.071;signalLamp.add(lampBezel);
  const lampLensMat=new T.MeshBasicMaterial({color:0xffc970,side:T.DoubleSide});
  const lampLens=new T.Mesh(new T.CircleGeometry(.049,16),lampLensMat);
  lampLens.position.z=-.072;signalLamp.add(lampLens);
  const lampSight=new T.Mesh(new T.CircleGeometry(.012,12),lampLensMat);
  lampSight.position.set(0,.018,.072);signalLamp.add(lampSight);
  const coneGeo=new T.CylinderGeometry(.06,1.45,18,16,1,true);
  coneGeo.rotateX(Math.PI/2);coneGeo.translate(0,0,-9.07);
  const coneUniforms={tint:{value:new T.Color(0xffc970)},strength:{value:0},clock:{value:0}};
  const coneMat=new T.ShaderMaterial({
    uniforms:coneUniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,
    vertexShader:`varying vec2 vUv;varying vec3 vN;varying vec3 vV;
      void main(){
        vUv=uv;vN=normalize(normalMatrix*normal);
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vV=normalize(-mv.xyz);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`uniform vec3 tint;uniform float strength;uniform float clock;
      varying vec2 vUv;varying vec3 vN;varying vec3 vV;
      void main(){
        float edge=pow(abs(dot(normalize(vN),normalize(vV))),1.35);
        float axial=pow(clamp(vUv.y,0.,1.),1.55)*(1.-smoothstep(.97,1.,vUv.y)*.35);
        float dust=.88+.12*sin(vUv.y*42.-clock*4.5)*cos(vUv.x*18.+clock*2.1);
        gl_FragColor=vec4(tint*strength*1.35,edge*axial*strength*dust*.42);
      }`
  });
  const lampBeam=new T.Mesh(coneGeo,coneMat);lampBeam.renderOrder=4;signalLamp.add(lampBeam);

  const flicker=plume(holder,true),smoke=driftingSmoke(scene);
  let lowered=0,signalRaise=0,equipAnim=0,rapidHeat=0,current=null,custom=null,tip=0,size=0,previous=0;
  return {update(state,quiet){
    const armed=['wall','gate','head','quay','convoy'].includes(state.phase)&&state.recover===0;
    const elapsed=Math.min(.2,Math.max(0,state.time-previous));previous=state.time;
    const targetRaise=state.signaling&&state.recover===0?1:0;
    signalRaise=quiet?targetRaise:signalRaise+(targetRaise-signalRaise)*(1-Math.exp(-elapsed*14));
    signalLamp.visible=signalRaise>.01&&state.recover===0;
    if(signalLamp.visible){
      const lampHex=state.phase==='convoy'?activeLamp(state.convoy).color:0xffc970;
      const pulse=.28+.72*lampPulse(state.time);
      lampLensMat.color.setHex(lampHex).multiplyScalar(.55+1.1*pulse);
      coneUniforms.tint.value.setHex(lampHex);
      coneUniforms.strength.value=signalRaise*pulse;
      coneUniforms.clock.value=quiet?0:state.time;
      signalLamp.position.set(-.18+.04*signalRaise,-.34+.18*signalRaise,-.42);
      signalLamp.rotation.set(.04,-.08*(1-signalRaise),0);
    }

    const aim=state.aim??0,runCant=(state.moveSpread??0)*(1-aim);
    const scoped=!custom&&state.kit.id==='frost'&&aim>.72;
    holder.visible=armed&&!scoped;
    if(state.time<brassTime||state.recover||!armed||quiet){
      for(const c of casings)c.active=false;
      clipState.active=false;brassBatch.count=0;enBlocClip.visible=false;
      if(state.time<brassTime){prevShots=state.shots;rapidHeat=0;}
    }
    brassTime=state.time;
    if(!armed){
      prevShots=state.shots;rapidHeat=0;
      smoke(state,holder,0,0,0,true);return;
    }
    const k=state.kit;
    if(current!==k||custom!==state.skin?.root){
      if(current&&current!==k&&!quiet){equipAnim=1;rapidHeat=0;}
      current=k;
      if(custom)holder.remove(custom);
      custom=state.skin?.root;body.visible=!custom;
      if(custom)holder.add(custom);
      dawnGroup.visible=k.id==='dawn';swiftGroup.visible=k.id==='swift';frostGroup.visible=k.id==='frost';
      sightRing.visible=sightHood.visible=frontSight.visible=!frostGroup.visible;
      body.scale.set(swiftGroup.visible?1.08:1,1,k.length);
      wood.color.setHex(swiftGroup.visible?0x485a4e:frostGroup.visible?0x6a818a:0xc08655);
      metal.color.setHex(swiftGroup.visible?0x3d4e49:frostGroup.visible?0x526a7a:0x515960);
      tip=custom?-.15-state.skin.span*.5:(frostGroup.visible?-.585:swiftGroup.visible?-.56:-.54)*k.length;
      size=custom?Math.max(.24,.35*state.skin.span):.205*k.length;
    }
    equipAnim=quiet?0:equipAnim*Math.exp(-elapsed*10.5);
    if(equipAnim<.004)equipAnim=0;
    rapidHeat=quiet?0:rapidHeat*Math.exp(-elapsed*.95);
    const age=state.time-state.flashAt;
    const {kick,load,adjust,sway,bob}=handMotion(state,quiet);
    if(!scoped)flicker(age,0,custom?state.skin.glintY:0,tip-.029,size*(1.22-.32*state.aim),state.shots,quiet,k.color,state.aim);
    else flicker(-1,0,0,0,0,0,true,0,0);
    const heat=quiet||age>.14?0:Math.exp(-age*32);
    metal.emissive.setHex(heat>.04?k.color:0xff7636);metal.emissiveIntensity=Math.max(heat*.16,rapidHeat*.07);
    glove.emissive.setHex(k.color);glove.emissiveIntensity=heat*.023;

    // Articulated bolt travel on shot, reload, Frost manual bolt cycle, or locked open on empty magazine.
    let boltBack=0,boltLift=0;
    if(!quiet){
      if(frostGroup.visible&&age>=.14&&age<.42){
        const u=(age-.14)/.28;
        boltBack=Math.sin(u*Math.PI)*.082;
        boltLift=Math.sin(Math.min(1,u*1.8)*Math.PI)*.65;
      }else if(age>=0&&age<.13){
        boltBack=Math.sin((age/.13)*Math.PI)*.072;
      }else if(state.reloadUntil){
        const ru=Math.min(1,Math.max(0,1-(state.reloadUntil-state.time)/k.refill));
        boltBack=Math.sin(Math.min(1,ru*1.4)*Math.PI)*.075;
      }else if(state.ammo===0)boltBack=.068;
    }
    boltHandle.position.z=boltBack;
    boltHandle.rotation.z=boltLift;
    if(swiftGroup.visible&&!quiet&&state.reloadUntil){
      const ru=Math.min(1,Math.max(0,1-(state.reloadUntil-state.time)/k.refill));
      swiftMag.position.y=-.086-.105*Math.sin(Math.min(1,ru*1.12)*Math.PI);
    }else swiftMag.position.y=-.086;

    // Spawn brass casing & Dawn en-bloc clip on shot.
    if(!quiet&&state.shots>prevShots){
      rapidHeat=Math.min(1,rapidHeat+.24);
      view.updateMatrixWorld();holder.updateMatrixWorld();
      rxPos.set(.03,.015,-.07);holder.localToWorld(rxPos);
      camRight.set(1,0,0).transformDirection(view.matrixWorld);
      camUp.set(0,1,0).transformDirection(view.matrixWorld);
      camFwd.set(0,0,-1).transformDirection(view.matrixWorld);
      const c=casings[casingIdx++%casings.length];
      const vR=1.45+.35*Math.sin(state.shots*3.7),vU=1.75+.35*Math.cos(state.shots*5.1);
      Object.assign(c,{active:true,at:state.time,x:rxPos.x,y:rxPos.y,z:rxPos.z,
        vx:camRight.x*vR+camUp.x*vU-camFwd.x*.45,vy:camRight.y*vR+camUp.y*vU-camFwd.y*.45,vz:camRight.z*vR+camUp.z*vU-camFwd.z*.45,
        rx:state.shots,ry:state.shots*2.1,rz:0,wx:18,wy:11,wz:14});
      if(k.id==='dawn'&&state.ammo===0){
        Object.assign(clipState,{active:true,at:state.time,x:rxPos.x,y:rxPos.y+.02,z:rxPos.z,
          vx:camRight.x*.85+camUp.x*2.45-camFwd.x*.25,vy:camRight.y*.85+camUp.y*2.45-camFwd.y*.25,vz:camRight.z*.85+camUp.z*2.45-camFwd.z*.25,
          rx:0,ry:state.shots,rz:0,wx:13,wy:9,wz:16});
      }
    }
    prevShots=state.shots;
    let bCount=0;
    for(const c of casings){
      if(!c.active)continue;
      const u=state.time-c.at;
      if(u<0||u>.85){c.active=false;continue;}
      ejectedObj.position.set(c.x+c.vx*u,c.y+c.vy*u-4.9*u*u,c.z+c.vz*u);
      ejectedObj.rotation.set(c.rx+c.wx*u,c.ry+c.wy*u,c.rz+c.wz*u);
      const sFade=1-Math.max(0,(u-.6)/.25);
      ejectedObj.scale.setScalar(sFade);ejectedObj.updateMatrix();
      brassBatch.setMatrixAt(bCount++,ejectedObj.matrix);
    }
    brassBatch.count=bCount;if(bCount)brassBatch.instanceMatrix.needsUpdate=true;
    enBlocClip.visible=false;
    if(clipState.active){
      const u=state.time-clipState.at;
      if(u<0||u>.95)clipState.active=false;
      else{
        enBlocClip.visible=true;
        enBlocClip.position.set(clipState.x+clipState.vx*u,clipState.y+clipState.vy*u-4.9*u*u,clipState.z+clipState.vz*u);
        enBlocClip.rotation.set(clipState.rx+clipState.wx*u,clipState.ry+clipState.wy*u,clipState.rz+clipState.wz*u);
      }
    }

    const signaling=state.phase==='convoy'&&state.convoy.task!=='guard'&&!aim&&age>.35;
    lowered=quiet?Number(signaling):lowered+(Number(signaling)-lowered)*(1-Math.exp(-elapsed*11));
    const twist=kick*Math.sin(state.shots*2.39);
    holder.position.set(.255*(1-aim)+sway-.016*runCant+.009*twist-.037*load+.041*adjust,
      -.244-.014*runCant-.115*lowered-.11*signalRaise-.17*equipAnim*equipAnim+(custom?.123:frostGroup.visible?.171:.205)*aim-.068*load+.058*adjust+bob+.008*kick,
      -.46+.018*runCant+kick*.069+.039*load-.05*adjust);
    holder.rotation.set(.075*(1-aim)-.048*runCant+kick*(.129-.079*aim)-.062*load+.102*adjust-.34*equipAnim,
      .13*(1-aim)+.085*runCant+.12*load+.019*twist+.58*sway,
      -.06*(1-aim)+.145*runCant-load*.59+.17*adjust+.054*twist+1.7*sway+.18*equipAnim);
    smoke(state,holder,tip,custom?state.skin.glintY:0,size,quiet||scoped);
  },
  dispose(){
    scene.remove(brassBatch,enBlocClip);
    brassGeo.dispose();brassMat.dispose();brassBatch.dispose();
    clipGeo.dispose();clipMat.dispose();
    swiftMagGeo.dispose();lensGeo.dispose();scopeGlass.dispose();
    view.remove(signalLamp);
    coneGeo.dispose();coneMat.dispose();lampSteel.dispose();lampLensMat.dispose();lampLens.geometry.dispose();lampSight.geometry.dispose();
  }};
}

