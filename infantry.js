import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {plant} from './footing.js';
import * as T from './vendor/three.module.min.js';
import {beachSurface} from './terrain.js';
import {loadModel,discard} from './tripo-models.js';

// Bind the unrigged guard scan once per LOD, before instancing. Both hands
// and the carried prop share landmarks in model space, independent of scale.
const palmA=[-.052,.773,.184],palmB=[-.052,.773,.354];
function bindGuard(g,weights){
  const {position,normal}=g.attributes;
  const smooth=T.MathUtils.smoothstep;
  const v=new T.Vector3(),p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3();
  const V=(...xyz)=>new T.Vector3(...xyz);
  function segment(start,end,toStart,toEnd){
    const axis=end.clone().sub(start),dest=toEnd.clone().sub(toStart);
    const ratio=dest.length()/axis.length()-1;
    const rot=new T.Quaternion().setFromUnitVectors(axis.normalize(),dest.normalize());
    return {rot,move(a){
      a.sub(start);a.addScaledVector(axis,a.dot(axis)*ratio);
      return a.applyQuaternion(rot).add(toStart);
    }};
  }
  for(const sign of [-1,1]){
    const left=sign<0;
    const shoulder=left?V(-.156,.764,-.038):V(.156,.764,.048);
    const elbow=left?V(-.213,.628,-.091):V(.212,.625,.057);
    const palm=left?V(-.221,.48,.006):V(.172,.502,.188);
    const joint=left?V(-.19,.627,.059):V(.105,.636,.218);
    const upper=segment(shoulder,elbow,shoulder,joint);
    const lower=segment(elbow,palm,joint,left?V(...palmA):V(...palmB));
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i);
      const {x,y,z}=v;
      if(x*sign<=0||y>.83||y<.38)continue;
      const fore=1-smooth(y,.575,.675);
      const border=left?.123+.044*fore:.111+.025*fore-.036*smooth(z,.10,.155);
      const mask=smooth(x*sign,border-.016,border+.019)*(1-smooth(y,.756,.821))
        *smooth(y,.385,.448)*(left?smooth(z,-.19,-.14):smooth(z,-.05,.018));
      if(!mask)continue;
      upper.move(p.copy(v));lower.move(q.copy(v));
      v.lerp(p.lerp(q,fore),mask);
      position.setXYZ(i,v.x,v.y,v.z);
      n.fromBufferAttribute(normal,i);
      p.copy(n).applyQuaternion(upper.rot);q.copy(n).applyQuaternion(lower.rot);
      n.lerp(p.lerp(q,fore),mask).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
      weights[i]=mask;
    }
  }
  g.computeBoundingSphere();
}

const deformation=`
// Share a single attribute slot on devices limited to 16 vertex attributes.
attribute vec3 actionPose;
attribute vec4 kit; // pack size, canvas darkness, helmet style and coat warmth
varying vec4 kitTone;
varying vec3 localVertex;
attribute float sleeve;

attribute vec4 movement;
attribute vec4 bootPlant;
// Flexion, pelvis offset, shoulder rotation and chest rise in mesh space.
attribute vec4 posture;
mat2 bend(float a) { float c=cos(a),s=sin(a);return mat2(c,s,-s,c); }
vec3 poseInfantry(vec3 v, bool normalOnly){
  // Negative ally aim encodes a supply pose without another vertex attribute.
  bool carrying=sleeve<0. && actionPose.z<0.;
  float coverWeight=carrying?-actionPose.z-1.:0.;
  float lowPose=actionPose.x,firingPose=actionPose.y,aimingPose=sleeve<0.?max(0.,actionPose.z):0.;
  if(!normalOnly){
    kitTone=kit;
    localVertex=position;
    float pack=smoothstep(.40,.54,position.y)*(1.-smoothstep(.755,.85,position.y))
      *(1.-smoothstep(-.14,-.067,position.z));
    v.xz*=1.+vec2(.55,1.)*pack*kit.x;
    v.y+=(position.y-.61)*kit.x*pack*.68;
  }
  // Fold the flattened fingertips of the source scan toward the palm.
  if(sleeve<0. && position.x<-.048 && position.z>.148 && position.y>.68 && position.y<.83){
    float tip=smoothstep(.048,.073,-position.x)*smoothstep(.68,.733,position.y);
    float d=position.z-.148,theta=min(2.85,d*33.)*tip;
    float thickness=position.y-(.757+.32*d);
    if(normalOnly)v.yz=bend(-theta)*v.yz;
    else v.yz=mix(v.yz,vec2(.757+.026*(1.-cos(theta))+cos(theta)*thickness,
                         .148+.026*sin(theta)-sin(theta)*thickness),tip);
  }
  float hand=max(sleeve,0.);
  float leg=(1.-smoothstep(.36,.54,position.y))*(1.-hand);
  float arm=smoothstep(.09,.18,abs(position.x))*smoothstep(.40,.58,position.y)*(1.-smoothstep(.74,.84,position.y));
  float side=mix(-1.,1.,smoothstep(-.035,.035,position.x));
  float stride=sin(movement.x)*movement.y*side;
  float legStride=bootPlant.x>0.?0.:stride;
  float heel=sleeve<0.?-.151:mix(-.132,.074,step(0.,side));
  vec2 knee=normalOnly?vec2(0.):vec2(.24,heel*.5);
  float shin=leg*(1.-smoothstep(.18,.295,position.y));
  float push=bootPlant.x>0.?0.:max(0.,-cos(movement.x)*movement.y*side);
  v.yz=knee+bend((2.*posture.x+push*.58)*shin)*(v.yz-knee);
  vec2 hip=normalOnly?vec2(0.):vec2(.48,0.);
  v.yz=hip+bend((legStride*.535-posture.x-push*.245)*leg)*(v.yz-hip);
  if(carrying){
    // Use the scanned palms as anchors. Blend into the sleeves, keeping
    // the upper arms attached. Both hands rise to the helmet under fire.
    float right=smoothstep(-.070,-.022,position.x);
    vec3 palm=mix(vec3(-.114,.764,.147),vec3(.023,.766,.060),right);
    vec3 target=mix(vec3(-.143,.73,.227),vec3(.059,.751,.137),right);
    target=mix(target,vec3(mix(-.107,.056,right),.929,.052),coverWeight);
    float front=smoothstep(.019,.059,position.z);
    float sleeveEdge=smoothstep(.11,.16,abs(position.x));
    float high=mix(.812,.825,smoothstep(.109,.15,position.z));
    float grip=max(front,sleeveEdge*.36)*smoothstep(.56,.736,position.y)
      *(1.-smoothstep(.777,high,position.y));
    if(!normalOnly){
      vec3 local=v-palm;
      local.xz=bend(mix(-.14,.23,right))*local.xz;
      v=mix(v,target+local,grip);
    }
  }else if(sleeve<0.){
    float reach=smoothstep(.022,.108,position.z)*smoothstep(.49,.66,position.y)*(1.-smoothstep(.784,.826,position.y));
    vec2 anchor=normalOnly?vec2(0.):vec2(.738,-.005);
    v.yz=anchor+bend((kit.y*.33+.08)*reach*(1.-aimingPose))*(v.yz-anchor);
  }
  vec2 shoulder=normalOnly?vec2(0.):vec2(.76,0.);
  float swing=carrying?0.:sleeve<0.?arm*(-stride*.09*(1.-aimingPose)-.16*firingPose-.47*aimingPose):hand*actionPose.z;
  v.yz=shoulder+bend(swing)*(v.yz-shoulder);
  float top=max(hand,smoothstep(.47,.71,position.y));
  vec2 waist=normalOnly?vec2(0.):vec2(.49,0.);
  v.yz=waist+bend(.38*movement.z*top)*(v.yz-waist);
  v.xz=bend(posture.z*top)*v.xz;
  if(!normalOnly)v.y+=posture.y+posture.w*top;
  float neck=smoothstep(.785,.816,position.y)*(1.-hand);
  vec2 collar=normalOnly?vec2(0.):vec2(.818,.013);
  float nod=(sleeve<0.?-.18:-.065)+.027*sin(movement.x*.38)
    -.061*movement.z+.020*movement.y*cos(movement.x*2.);
  v.yz=collar+bend(nod*neck)*(v.yz-collar);
  v.xz=bend(neck*(movement.w+1.0*aimingPose))*v.xz;
  if(!normalOnly)v.y+=(.017*abs(cos(movement.x))*movement.y-.045*movement.z)*smoothstep(.09,.45,position.y);
  // Keep the sole level on the supporting side. Both original meshes have
  // off-centre ankles, so rotating at the model origin alone lifts the boots.
  if(position.y<.17){
    float ankle=1.-smoothstep(.053,.17,position.y);
    float thigh=legStride*.535-posture.x-push*.245;
    float calf=thigh+2.*posture.x+push*.58;
    if(normalOnly)v.yz=bend(-calf*ankle)*v.yz;
    else{
      float soleZ=-.24*(sin(thigh)+sin(calf))+.5*heel*(cos(thigh)+cos(calf));
      v.yz=mix(v.yz,vec2(position.y+.066*push,position.z-heel+soleZ),ankle);
    }
  }
  if(lowPose>0.){
    float chin=smoothstep(.775,.86,position.y);
    vec2 base=normalOnly?vec2(0.):vec2(.8,.04);
    v.yz=base+bend(-.69*lowPose*chin)*(v.yz-base);
    if(!normalOnly){
      float legWeight=1.-smoothstep(.10,.52,position.y);
      v.z+=lowPose*legWeight*(.134-.47*heel);
    }
  }
  // The signed pose channel is positive for prone allies, negative for
  // resting guards. Draw the knees together as the body settles sideways.
  if(lowPose<0. && !normalOnly && position.y<.5){
    float relax=-lowPose*(1.-smoothstep(.21,.50,position.y));
    v.x-=relax*heel*.54;
    v.z+=relax*.055*(1.-smoothstep(.08,.31,position.y));
  }
  if(bootPlant.x>0. && position.y<.46 && !normalOnly){
    vec2 foot=position.x<0.?bootPlant.xy:bootPlant.zw;
    vec2 d=vec2(floor(foot.x/4096.),mod(foot.x,4096.))/2047.-1.;
    float sole=1.-smoothstep(.085,.46,position.y);
    v+=sole*vec3(d.x,foot.y,d.y);
    // Keep crouch flexion at the knees, never in the boot itself.
    v=mix(position+vec3(d.x,foot.y,d.y),v,smoothstep(.085,.19,position.y));
  }
  return v;
}`;
// Screen-door fade uses one shared threshold for the body and carried
// objects, independent of render order. Far instances take the fast path.
function softenCamera(shader){
  shader.vertexShader='attribute float proximity; varying float visibilityNear;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvisibilityNear=proximity;');
  shader.fragmentShader='varying float visibilityNear;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    if(visibilityNear<1.){
      float grain=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
      if(grain>=visibilityNear) discard;
    }
  `);
}
export function animateShader(material,portrait=false){
  material.onBeforeCompile=shader=>{
    if(!material.isMeshDepthMaterial)softenCamera(shader);
    shader.vertexShader=deformation+'\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=poseInfantry(transformed,false);')
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=poseInfantry(objectNormal,true);');
    if(!material.isMeshDepthMaterial){
      shader.fragmentShader='varying vec4 kitTone; varying vec3 localVertex;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float webbing=smoothstep(.44,.53,localVertex.y)*(1.-smoothstep(.75,.82,localVertex.y))*(1.-smoothstep(-.127,-.069,localVertex.z));
        float cover=smoothstep(.904,.927,localVertex.y);
        float strap=(1.-smoothstep(.008,.012,abs(localVertex.y-.938)))*step(1.5,kitTone.z);
        float cloth=(1.-cover)*(1.-smoothstep(.78,.815,localVertex.y));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.96+kitTone.w,.99,.98-kitTone.w*.60),cloth);
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.39,.48,.42),vec3(1.04,1.,.89),kitTone.y),webbing);
        vec3 canvas=mix(vec3(.104,.108,.067),vec3(.04,.055,.043),kitTone.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,canvas,cover*(kitTone.z<.5?.88:.08));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.196,.158,.091),strap*.83);
        float hem=localVertex.y+.036*sin(localVertex.x*54.+kitTone.z)*cos(localVertex.z*27.);
        float damp=1.-smoothstep(.16+.26*kitTone.y,.30+.28*kitTone.w+.20*kitTone.y,hem);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.44,.47,.49),damp);
        diffuseColor.rgb*=1.-.15*webbing;
      `).replace('#include <opaque_fragment>',`
        float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float fabricRim=edge*edge*edge*smoothstep(-.2,.72,normal.y);
        outgoingLight+=vec3(.238,.244,.258)*fabricRim*(.20+min(1.,outgoingLight.g*6.));
        ${portrait?`float skinRim=edge*edge*.5+.5*edge*smoothstep(.05,.20,diffuseColor.r-diffuseColor.b);
        outgoingLight+=vec3(.255,.132,.098)*skinRim*(.22+min(1.,outgoingLight.g*5.5));`:''}
        #include <opaque_fragment>
      `);
    }
    if(!portrait)return;
    shader.vertexShader='varying vec3 garmentPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngarmentPoint=position;');
    shader.fragmentShader='varying vec3 garmentPoint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 albedo=diffuseColor.rgb;
      float warmth=(albedo.r-albedo.g)/max(.035,albedo.r);
      float skin=smoothstep(.34,.56,warmth);
      float fabric=(1.-skin)*smoothstep(.015,.10,max(albedo.r,albedo.g)-albedo.b);
      float luma=dot(albedo,vec3(.213,.715,.072));
      vec3 canvasTone=mix(albedo,vec3(luma),.26)*vec3(.83,.93,.98);
      diffuseColor.rgb=mix(albedo,canvasTone,fabric);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(albedo,vec3(luma),.17)*vec3(1.03,1.04,1.01),skin*.62);
      vec2 threads=vec2(garmentPoint.x+.38*garmentPoint.z,garmentPoint.y-.18*garmentPoint.z)*1150.;
      vec2 filtering=1.-smoothstep(vec2(.35),vec2(2.8),fwidth(threads));
      float weave=dot(sin(threads)*filtering,vec2(.044,.032));
      diffuseColor.rgb*=1.+fabric*weave;
    `);
  };
  material.customProgramCacheKey=()=>portrait?'infantry-cloth-v6':'infantry-pose-v5';
  return material;
}
const poseAttributes=['proximity','kit','actionPose','movement','posture','bootPlant'];
export function appendShadows(close,hero){
  const n=close.userData.extraShadows=Math.min(hero?.count??0,close.instanceMatrix.count-close.count);
  if(!n)return;
  function copy(dst,src){
    dst.array.set(src.array.subarray(0,n*src.itemSize),close.count*dst.itemSize);
  }
  copy(close.instanceMatrix,hero.instanceMatrix);
  for(const key of poseAttributes){
    copy(close.geometry.attributes[key],hero.geometry.attributes[key]);
  }
}

function upload(attribute,count){
  if(!count)return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0,count*attribute.itemSize);
  attribute.needsUpdate=true;
}

// Painted boards, straps, catches and a small stencil. Both couriers
// share one instanced draw, and the same screen-door fade as their bodies.
function supplyCases(){
  const pieces=[];
  function board(x,y,z,w,h,d,tint){
    const g=new T.BoxGeometry(w,h,d).translate(x,y,z);
    const rgb=new T.Color(tint),colors=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(g);
  }
  board(0,0,0,.302,.154,.188,0x777049);
  board(0,.073,0,.31,.021,.195,0xa08c57);
  for(const side of [-1,1]){
    board(.111*side,0,0,.022,.176,.202,0x373b2e);
    board(.155*side,-.007,0,.018,.027,.113,0x46432f);
    board(.065*side,.04,.098,.028,.043,.012,0x403e2d);
  }
  for(let i=-3;i<=3;i++)board(.011*i,-.012,.095,.007,.022,.003,0xd1b77c);
  const geometry=mergeGeometries(pieces);
  for(const part of pieces)part.dispose();
  const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.86}),2);
  mesh.name='Ammunition cases';
  return mesh;
}

export function createInfantry(scene,ready,onFailure) {
  const max=160,pose=new T.Object3D(),color=new T.Color();
  const mats=[],batches=[],frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),1.3);
  let pressure=0;
  let closed=false,quality='auto',readyForFrames=false;
  const depth=animateShader(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}));
  mats.push(depth);
  const handA=new T.Vector3(),handB=new T.Vector3(),forward=new T.Vector3(0,0,1);
  const factions={},grip=new T.Object3D(),propMatrix=new T.Matrix4();
  const outline=new T.Shape();
  outline.moveTo(-.18,-.036);outline.lineTo(-.116,-.031);outline.quadraticCurveTo(-.067,-.004,-.03,-.018);
  outline.lineTo(.168,-.013);outline.lineTo(.168,.015);outline.lineTo(-.145,.024);outline.lineTo(-.18,.015);outline.closePath();
  const furniture=new T.ExtrudeGeometry(outline,{depth:.021,bevelEnabled:true,bevelSize:.003,bevelThickness:.003,bevelSegments:2,curveSegments:5});
  furniture.translate(0,0,-.0105);furniture.rotateY(-Math.PI/2);
  const tube=new T.CylinderGeometry(.014,.018,.35,8);tube.rotateX(Math.PI/2);tube.translate(0,.018,.27);
  const equipment=[new T.InstancedMesh(furniture,new T.MeshStandardMaterial({color:0x644734,roughness:.79}),max),
    new T.InstancedMesh(tube,new T.MeshStandardMaterial({color:0x414647,roughness:.54,metalness:.42}),max)];
  // The ridge weapon uses the existing hand transform and a single shared batch.
  const jacket=new T.CylinderGeometry(.024,.028,.47,10).rotateX(Math.PI/2).translate(0,.018,.345);
  const steel=[jacket,new T.BoxGeometry(.068,.072,.25).translate(0,0,.026),
    new T.BoxGeometry(.118,.112,.122).translate(.057,-.056,.042),
    new T.CylinderGeometry(.031,.019,.06,8).rotateX(Math.PI/2).translate(0,.018,.605)];
  for(const side of [-1,1])steel.push(new T.CylinderGeometry(.009,.012,.19,5)
    .rotateZ(.49*side).translate(.047*side,-.068,.424));
  const automatic=new T.InstancedMesh(mergeGeometries(steel),equipment[1].material.clone(),max);
  for(const g of steel)g.dispose();
  const gunParts=[equipment[0],automatic];
  const cases=supplyCases(),props=[...equipment,automatic,cases];
  for(const m of props){
    m.material.onBeforeCompile=softenCamera;
    m.geometry.setAttribute('proximity',new T.InstancedBufferAttribute(new Float32Array(max),1).setUsage(T.DynamicDrawUsage));
    m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(m);}
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({
    vertexShader:`varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;void main(){gl_FragColor=vec4(.035,.026,.018,.62*pow(max(0.,1.-dot(v,v)),2.));}`,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }),max*2);
  const foot=new T.Object3D();shade.count=0;shade.frustumCulled=false;scene.add(shade);
  // A small dead band keeps rocking boats from switching a passenger
  // between portrait and regular geometry on alternating frames.
  const detailLevel=new Uint8Array(256);
  const portraits={},requested=new Set(),variants={},maps={};
  const detailed=()=>quality==='ultra'||quality==='high';
  function batch(key,name,part){
    const g=part.geometry,material=animateShader(part.material,name==='Portrait');mats.push(material);
    const pos=g.attributes.position,weights=new Float32Array(pos.count);
    if(key==='guard')bindGuard(g,weights);else weights.fill(-1);
    g.setAttribute('sleeve',new T.BufferAttribute(weights,1));
    for(const [attr,n] of [['proximity',1],['kit',4],['actionPose',3],['movement',4],['posture',4],['bootPlant',4]]){
      g.setAttribute(attr,new T.InstancedBufferAttribute(new Float32Array(max*n),n).setUsage(T.DynamicDrawUsage));
    }
    const mesh=new T.InstancedMesh(g,material,max);mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.name=key+' '+name;mesh.frustumCulled=false;
    mesh.receiveShadow=true;mesh.castShadow=name==='Close';mesh.customDepthMaterial=depth;
    if(mesh.castShadow){
      mesh.onBeforeShadow=()=>{mesh.count+=mesh.userData.extraShadows||0;};
      mesh.onAfterShadow=()=>{mesh.count-=mesh.userData.extraShadows||0;};
    }
    scene.add(mesh);batches.push(mesh);return mesh;
  }
  function ultraMap(key){
    const id=key+'4k';
    if(requested.has(id))return;
    requested.add(id);
    const url=new URL('./assets/tripo/'+key+'-4k.webp',import.meta.url);
    new T.TextureLoader().load(url.href,tex=>{
      if(closed){tex.dispose();return;}
      tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
      maps[key]=tex;
      const hero=variants[key+'-detail'];
      if(quality==='ultra'&&hero)hero.material.map=tex;
    },undefined,()=>requested.delete(id));
  }
  function portrait(key){
    if(quality==='fast'||!factions[key])return;
    const id=key+(detailed()?'-detail':'-portrait');
    const hero=variants[id];
    if(hero){
      portraits[key]=hero;
      scene.userData[key+'Portrait']=true;
      const m=hero.material;
      m.map=quality==='ultra'&&maps[key]?maps[key]:hero.userData.atlas;
      return;
    }
    if(requested.has(id))return;
    requested.add(id);
    loadModel(id).then(model=>{
      if(closed){discard(model);return;}
      const mesh=batch(key,'Portrait',model.getObjectByName('Close'));
      mesh.userData.atlas=mesh.material.map;
      variants[id]=mesh;
      portrait(key);
    }).catch(()=>requested.delete(id));
  }
  for(const key of ['ally','guard']){
    loadModel(key).then(model=>{
      if(closed){discard(model);return;}
      const pair=['Close','Distant'].map(name=>batch(key,name,model.getObjectByName(name)));
      const skin=pair[0].material;
      new T.TextureLoader().load(new URL('./assets/tripo/'+key+'-normal.webp',import.meta.url).href,tex=>{
        if(closed){tex.dispose();return;}
        tex.flipY=false;skin.normalMap=tex;skin.normalScale.set(.48,-.48);skin.needsUpdate=true;

      });
      factions[key]=pair;readyForFrames=Boolean(factions.guard&&factions.ally);
      if(readyForFrames){ready();portrait('ally');portrait('guard');}
    }).catch(err=>{
      if(closed)return;
      console.warn('Infantry unavailable:',key,err.message);
      onFailure?.();
    });
  }
  return {
    get ready(){return readyForFrames;},
    setQuality(q){
      quality=q;
      if(q==='ultra'){ultraMap('ally');ultraMap('guard');}
      if(readyForFrames){portrait('ally');portrait('guard');}
    },
    begin(camera,level=0){
      pressure=level;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      shade.count=0;for(const m of batches)m.count=0;
      for(const m of props)m.count=0;
    },
    carry(camera,p){
      const range=quality==='fast'||pressure>1?34:quality==='auto'?48:62;
      const dist=Math.hypot(camera.position.x+p.x,camera.position.z-p.z);
      if(dist>=range)return;
      const crouch=p.cover*1.06+.35*p.handle*(1-p.cover);
      const brace=.15+.72*p.cover+.20*p.handle*(1-p.cover);
      const roll=.026*Math.sin(p.phase)*p.pace;
      const fade=1-T.MathUtils.smoothstep(dist,range-5,range);
      this.add(camera,p.x,p.y,p.z,p.yaw,roll,0,p.height,p.phase,p.pace,brace,
        .09*Math.sin(p.phase*.3),p.seed,false,0,0,crouch,0,0,0,null,0,0,{...p,fade});
    },
    add(camera,x,y,z,yaw,roll,pitch,height,phase,pace,brace,head,seed,german=false,firing=0,aboard=0,crouch=0,breath=0,low=0,aim=0,feet=null,fall=0,hitFlash=0,courier=null,gun=false){
      if(!readyForFrames)return;
      const distance=(camera.position.x+x)**2+(camera.position.z-z)**2;
      // Fade the entire instance, including props, when the camera enters a body.
      const visibility=(courier?.fade??1)*(distance>=.79*.79||camera.position.y>=y+height+.15?1:T.MathUtils.smoothstep(Math.sqrt(distance),.45,.79));
      if(visibility<=0)return;
      bounds.center.set(-x,y+height*.55,z);
      if(!frustum.intersectsSphere(bounds))return;
      if(low>0){
        const sx=Math.sin(yaw),sz=Math.cos(yaw);
        const a=beachSurface(x-.72*sx,z-.72*sz),b=beachSurface(x+.89*sx,z+.89*sz);
        const slope=Math.atan2(b-a,1.61);
        // Knees fold first, hands and chest settle next, then the chin lifts.
        const settle=T.MathUtils.smoothstep(low,.12,1);
        const fold=Math.sin(Math.PI*low);
        x-=.74*sx*settle;z-=.74*sz*settle;
        y+=settle*(a-y)+.245*settle*settle;
        pitch+=(1.497-slope)*settle;
        roll+=.076*fold*Math.sin(seed*4.1);
        brace=brace*(1-settle)+.39*fold;pace*=1-low;
        crouch=(1-settle)*Math.min(1,crouch+low*2.8);
        head*=1-low*.58;
      }
      const width=.925+.145*Math.sin(seed*40);
      if(feet&&distance<8100&&feet.weight>.5){
        // Anchor contact darkening to each sole, including distant patrols.
        const floor=scene.userData.guardFloor||beachSurface;
        const c=Math.cos(yaw),s=Math.sin(yaw),w=height*width;
        for(let j=0;j<2;j++){
          const f=j?feet.right:feet.left,bx=(j?.073:-.11)*w,bz=(j?.074:-.132)*height;
          const fx=f.x-bx*c+bz*s,fz=f.z+bx*s+bz*c;
          foot.position.set(-fx,floor(fx,fz)+.019,fz);
          foot.rotation.y=-yaw;
          foot.scale.set(.60-f.lift,1,.84-f.lift);
          foot.updateMatrix();shade.setMatrixAt(shade.count++,foot.matrix);
        }
      }else if(distance<625&&z>0&&(!german||y-beachSurface(x,z)<.65)){
        const offset=.145-.88*low;
        foot.position.set(-x+Math.sin(yaw)*offset,low?beachSurface(x-offset*Math.sin(yaw),z-offset*Math.cos(yaw))+.034:y+.034,z-Math.cos(yaw)*offset);foot.rotation.y=-yaw;
        foot.scale.set(1.16+pace*.19,1,1.18+pace*.61+1.59*low);foot.updateMatrix();
        shade.setMatrixAt(shade.count++,foot.matrix);
      }
      const limit=(quality==='ultra'?19:quality==='high'?15.5:quality==='fast'?5.2:11)*(camera.fov<54?1.48:1);
      const key=german?'guard':'ally',portraitLimit=quality==='ultra'?10:quality==='high'?6:3.5;
      const previous=detailLevel[seed];
      const hero=quality!=='fast'&&distance<(portraitLimit+(previous===2?.8:0))**2&&
        portraits[key]&&portraits[key].count<Math.max(2,(quality==='ultra'?8:4)-pressure);
      const near=distance<(limit*(1-.12*pressure)+(previous?1.25:0))**2;
      detailLevel[seed]=hero?2:near?1:0;
      const m=hero?portraits[key]:factions[key][near?0:1],i=m.count++;
      const boots=m.geometry.attributes.bootPlant;
      if(feet){
        plant(boots,i,feet,x,y,z,yaw,height,width,scene.userData.guardFloor||beachSurface);
        const release=1-(feet.weight??1);
        pitch*=release;roll*=release;
      }else boots.setXYZW(i,0,0,0,0);
      pose.position.set(-x,y,z);pose.rotation.set(pitch,-yaw,roll,'YXZ');
      const dye=.5+.49*Math.sin(seed*9.89-1.44);
      // Counter the torso bend so the prop stays level through the action.
      const angle=courier?-1-courier.cover:german?.56*(1-aim)-.38*brace-.055*firing:aim;
      m.geometry.attributes.actionPose.setXYZ(i,german?-fall:low,firing,angle);
      m.geometry.attributes.kit.setXYZW(i,german?0:.21*Math.sin(1.63*seed+.7),
        german?.78:dye,german?1:(seed+Math.floor(seed/5))%3,.104*Math.cos(seed*12.95));
      pose.scale.set(height*width,height,height);pose.updateMatrix();
      m.setMatrixAt(i,pose.matrix);
      // Equal shin and thigh lengths give the knee a forward arc while the
      // pelvis comes down. Compute once for each instance, including its shadow.
      const flex=.98*crouch*(1-.82*pace);
      const sink=.48*(Math.cos(flex)-1);
      // The ally scan holds its weapon across the chest. Turn the shoulders
      // until both palms line up downrange, counter-turning the neck above.
      const twist=courier?0:(.145*pace*Math.sin(phase-.24)+.32*head+.032*breath)*(1-.87*aim)-(german?0:aim);
      const rise=.005*breath;
      m.geometry.attributes.posture.setXYZW(i,flex,sink,twist,rise);
      if(courier){
        const lift=.017*Math.abs(Math.cos(phase))*pace;
        const bend=.38*brace,dy=.653-.49,dz=.196;
        const heldY=.49+Math.cos(bend)*dy-Math.sin(bend)*dz+sink-.045*brace+lift;
        const heldZ=Math.sin(bend)*dy+Math.cos(bend)*dz;
        // Put the box on the sand while both hands cover the helmet.
        const down=courier.cover;
        const reach=.415*height;
        const floor=down?beachSurface(x+Math.sin(yaw)*reach,z+Math.cos(yaw)*reach):y;
        grip.position.set(0,heldY*(1-down)+(.086+(floor-y)/height)*down,heldZ*(1-down)+.415*down);
        grip.rotation.set(.045*Math.cos(phase*2)*pace,0,.028*Math.sin(phase)*pace);
        grip.scale.setScalar(1);grip.updateMatrix();
        propMatrix.multiplyMatrices(pose.matrix,grip.matrix);
        cases.geometry.attributes.proximity.setX(cases.count,visibility);
        cases.setMatrixAt(cases.count,propMatrix);
        cases.setColorAt(cases.count++,color.setHex(courier.back?0xb2b7b1:0xffffff));
      }else{
        // Fit the prop between two hand landmarks on this faction's actual mesh.
        if(german){handA.fromArray(palmA);handB.fromArray(palmB);}
        else{handA.set(.023,.766,.060);handB.set(-.114,.764,.147);}
        for(const hand of [handA,handB]){
          const arm=german?1:T.MathUtils.smoothstep(Math.abs(hand.x),.09,.18)*T.MathUtils.smoothstep(hand.y,.4,.58)*(1-T.MathUtils.smoothstep(hand.y,.74,.84));
          const swing=german?angle:arm*(-Math.sin(phase)*pace*Math.sign(hand.x)*.09*(1-aim)-.16*firing-.47*aim);
          const top=german?1:T.MathUtils.smoothstep(hand.y,.47,.71);
          if(!german){
            const dip=(.33*dye+.08)*(1-aim)*T.MathUtils.smoothstep(hand.z,.022,.108);
            const dy=hand.y-.738,dz=hand.z+.005;
            hand.y=.738+Math.cos(dip)*dy-Math.sin(dip)*dz;
            hand.z=-.005+Math.sin(dip)*dy+Math.cos(dip)*dz;
          }
          const y=hand.y-.76,z=hand.z;
          hand.y=.76+Math.cos(swing)*y-Math.sin(swing)*z;hand.z=Math.sin(swing)*y+Math.cos(swing)*z;
          const tilt=.38*brace*top,wy=hand.y-.49,wz=hand.z;
          hand.y=.49+Math.cos(tilt)*wy-Math.sin(tilt)*wz-.045*brace+.017*Math.abs(Math.cos(phase))*pace;
          const hx=hand.x,hz=Math.sin(tilt)*wy+Math.cos(tilt)*wz;
          const turn=twist*top;
          hand.x=Math.cos(turn)*hx-Math.sin(turn)*hz;
          hand.z=Math.sin(turn)*hx+Math.cos(turn)*hz;
          hand.y+=sink+rise*top;
        }
        grip.position.copy(handA).lerp(handB,german?.46:.58);grip.position.y+=german?0:.009;
        grip.quaternion.setFromUnitVectors(forward,handB.sub(handA).normalize());
        // Keep the outside silhouettes out of the passenger camera in the narrow aisle.
        grip.scale.setScalar(german?1:1-.39*aboard);
        grip.updateMatrix();propMatrix.multiplyMatrices(pose.matrix,grip.matrix);
        for(const prop of gun?gunParts:equipment){
          prop.geometry.attributes.proximity.setX(prop.count,visibility);
          prop.setMatrixAt(prop.count++,propMatrix);
        }
      }
      m.geometry.attributes.proximity.setX(i,visibility);
      const value=.78+.28*(.5+.5*Math.cos(seed*3.4));
      if(german)color.setRGB(value*.95,value*.98,value);
      else color.setRGB(value,value*(.978+.018*Math.sin(seed)),value*.96);
      if(hitFlash>0){color.r=Math.min(1.38,color.r+hitFlash*.38);color.g=Math.min(1.25,color.g+hitFlash*.20);}
      m.setColorAt(i,color);
      m.geometry.attributes.movement.setXYZW(i,phase,pace,brace,head);
      return propMatrix; // Scratch matrix, consumed before the next instance.
    },
    end(){
      // Append the portrait transforms to the medium LOD's unused tail.
      // Only the shadow pass sees those slots. The colour pass still draws
      // every 80k-triangle portrait with its own material and animation.
      for(const key of ['ally','guard']){
        const close=factions[key]?.[0];
        if(close)appendShadows(close,portraits[key]);
      }
      upload(shade.instanceMatrix,shade.count);
      if(cases.instanceColor)upload(cases.instanceColor,cases.count);
      for(const m of props){
        upload(m.instanceMatrix,m.count);
        upload(m.geometry.attributes.proximity,m.count);
      }
      for(const m of batches){
        const count=m.count+(m.userData.extraShadows||0);
        m.visible=count>0;
        if(!m.visible)continue;
        for(const key of poseAttributes)upload(m.geometry.attributes[key],count);
        upload(m.instanceMatrix,count);
        if(m.instanceColor)upload(m.instanceColor,m.count);
      }
    },
    dispose(){
      scene.remove(shade);shade.geometry.dispose();shade.material.dispose();shade.dispose();
      closed=true;
      for(const tex of Object.values(maps))tex.dispose();
      for(const hero of Object.values(variants))hero.userData.atlas.dispose();
      for(const m of new Set(mats)){m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.dispose();}
      for(const m of props){scene.remove(m);m.geometry.dispose();m.material.dispose();m.dispose();}
      for(const m of batches){scene.remove(m);m.geometry.dispose();m.dispose();}
    }
  };
}
