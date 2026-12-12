import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {deckY,hinge,rampLength,rampAngle,fleet,boatPose,passengers,passengerPose,passengerFoot,deckPoint,collapseTime,ease} from './crossing.js';

import {surfaceGLSL} from './swell.js';
import {beachSurface} from './mission.js';
import {createInfantry} from './infantry.js';
import {loadModel,discard} from './tripo-models.js';
import {harborLights} from './harbor-lights.js';
import {posts} from './battlefield.js';
import {squadAdvance,defenders} from './garrison.js';

const box=new T.BoxGeometry(1,1,1);
const rotation=new T.Euler(),matrix=new T.Matrix4(),q=new T.Quaternion();
function painted(name,repeatX=1,repeatY=1){
  const map=new T.TextureLoader().load(new URL('./assets/'+name,import.meta.url).href);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(repeatX,repeatY);map.anisotropy=8;return map;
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
  const sides=[];
  for(const side of [-1,1]){
    sides.push(box.clone().scale(.105,.76,6.35).translate(side*1.485,.815,1.265));
    sides.push(box.clone().scale(.14,.045,6.35).translate(side*1.485,1.21,1.265));
    for(let j=0;j<7;j++)sides.push(box.clone().scale(.075,.52,.085).translate(side*1.4,.93,j-1.72));
  }
  const rails=new T.Mesh(mergeGeometries(sides),materials[0]);rails.name='Rails';rails.receiveShadow=rails.castShadow=true;
  model.add(rails);sides.forEach(g=>g.dispose());
  const ramp=new T.Group();ramp.position.set(0,deckY,hinge);
  const panel=new T.Mesh(box,materials[0]);panel.scale.set(2.86,rampLength,.16);panel.position.y=rampLength/2;ramp.add(panel);
  const ribs=Array.from({length:5},(_,i)=>box.clone().scale(2.8,.036,.055).translate(0,i*.237+.14,-.093));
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

export function createLaunches(scene,ready){
  const wakes=wakeBatch(scene);
  const infantry=createInfantry(scene,ready);
  const hull=hullModel(),atlas=painted('crew-views.webp');
  atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;
  const cloud=vignetteTexture(),mistMat=new T.SpriteMaterial({map:cloud,color:0xe4eeea,opacity:.44,transparent:true,depthWrite:false});
  const smokeMat=new T.SpriteMaterial({map:cloud,color:0x4c5354,opacity:.28,transparent:true,depthWrite:false});
  const boats=fleet.map(b=>{
    const root=new T.Group(),timber=hull.clone(true);root.add(timber);root.name='Landing craft '+(b.id+1);
    const crew=crowd(atlas,b.id);root.add(crew);scene.add(root);

    return {root,timber,crew,ramp:root.getObjectByName('ramp')};
  });
  const leadBulb=new T.Mesh(new T.SphereGeometry(.13,12,8),new T.MeshBasicMaterial({color:0xffdd91}));
  leadBulb.position.set(-.85,1.62,-1.6);boats[1].root.add(leadBulb);
  let closed=false;
  loadModel('craft').then(model=>{
    if(closed){discard(model);return;}
    const shell=model.getObjectByName('Close'),g=shell.geometry,raw=g.attributes.position;
    const xyz=new Float32Array(raw.count*3);
    for(let i=0;i<raw.count;i++){
      const z=raw.getZ(i);
      xyz[i*3]=raw.getX(i)*8.65;xyz[i*3+1]=raw.getY(i)*6.15-.80;
      xyz[i*3+2]=-1.12+z*(z<0?9.3:16.1);
    }
    g.setAttribute('position',new T.BufferAttribute(xyz,3));g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
    boats.forEach(b=>{
      for(const child of b.timber.children)child.visible=child===b.ramp||child.name==="Sole"||child.name==="Rails";
      const mesh=new T.Mesh(g,shell.material);mesh.name='Tripo LCVP';mesh.castShadow=mesh.receiveShadow=true;
      b.timber.add(mesh);
    });
  }).catch(err=>console.warn('Landing craft unavailable:',err.message));
  const smoke=Array.from({length:5},()=>{const s=new T.Sprite(smokeMat);scene.add(s);return s;});
  const spray=Array.from({length:6},()=>{const s=new T.Sprite(mistMat);scene.add(s);return s;});
  const silhouettes=crowd(atlas,7,posts.length);silhouettes.material.color.set(0x899592);scene.add(silhouettes);
  const o=new T.Object3D();
  let renderConvoy;
  function update(camera,state){
    if(state.convoy){renderConvoy??=harborLights(scene,boats[0].timber);renderConvoy(state);}else if(renderConvoy)renderConvoy(state);
    const time=state.time;leadBulb.visible=state.phase==='boat'&&!state.leadReplied&&Math.sin(time*6)>-.2;infantry.begin(camera);wakes.begin(state);
    boats.forEach(({root,crew,ramp},id)=>{
      const p=boatPose(fleet[id],time,state);
      root.position.set(-p.x,p.y,p.z);
      root.rotation.set(p.pitch,-p.yaw,-p.roll,'YXZ');
      ramp.rotation.x=rampAngle(id,time);
      crew.visible=!infantry.ready;
      for(let i=0;i<passengers.length;i++){
        const seat=passengers[i],local=passengerPose(id,i,time);
        if(infantry.ready){
          const base=deckPoint(p,local.x,passengerFoot(p,local,beachSurface),local.z);
          const march=Number.isFinite(collapseTime(id,i))?null:squadAdvance(state,id,i,base);
          const a=march??base;
          if(local.off>.9||march)wakes.add(a,i+id*12,camera);
          const aisle=id===0&&i===0&&!march?1-local.off:0;
          const rhythm=time*(1.62+.40*Math.sin(i*4.13+id))+i*5.7+id*2.32;
          const breath=Math.sin(rhythm);
          const stoop=march?.brace??(local.fall*.8+Math.max(0,local.bend)+.48*aisle+.05*(1+breath));
          const glance=.22*Math.sin(i*2.4+id);
          const turn=seat.turn-.37*aisle+glance*(.8+.2*Math.sin(time*.63+i))*(1-ease((time-14)/5));
          infantry.add(camera,a.x,a.y,a.z,march?march.yaw:p.yaw+turn,march?.roll??(-p.roll*(1-local.off)+local.fall*.13),
            p.pitch*(1-local.off)+local.fall*.18,seat.height*(1-local.fall*.33),march?.phase??(time*7.1+i*1.73+id*2.1),
            march?march.pace:Math.min(1,Math.abs(local.walk)*1.8),stoop,march?.head??(.27*Math.sin(rhythm*.48)),
            i+id*17,false,march?.firing??0,march?0:1-local.off,march?.crouch??0,breath);
          continue;
        }
        const angle=Math.atan2(camera.position.x-root.position.x+local.x,camera.position.z-root.position.z-local.z)+p.yaw;
        const idx=(Math.round((angle+seat.turn)*8/Math.PI)+32)%16;
        crew.geometry.attributes.portrait.setXYZW(i,(idx%4)*.25,(3-Math.floor(idx/4))*.25,.25,.25);
        o.position.set(-local.x,passengerFoot(p,local,beachSurface),local.z);o.rotation.set(0,angle,-local.lean,'YXZ');
        o.scale.set(local.height*.51,local.height,1);o.updateMatrix();crew.setMatrixAt(i,o.matrix);
      }
      if(crew.visible){crew.geometry.attributes.portrait.needsUpdate=true;crew.instanceMatrix.needsUpdate=true;}
    });
    silhouettes.visible=!infantry.ready;silhouettes.count=0;
    defenders(state).forEach((a,i)=>{
      if(silhouettes.visible&&a.visible){
        const n=silhouettes.count++,angle=Math.atan2(camera.position.x+a.x,camera.position.z-a.z);
        const frame=(Math.round((angle+a.yaw)*8/Math.PI)+32)%16;
        silhouettes.geometry.attributes.portrait.setXYZW(n,frame%4*.25,(3-Math.floor(frame/4))*.25,.25,.25);
        o.position.set(-a.x,a.y,a.z);o.rotation.set(0,angle,a.fall*1.35,'YXZ');
        o.scale.set(.84,1.67,1);o.updateMatrix();silhouettes.setMatrixAt(n,o.matrix);
      }
      if(a.visible)infantry.add(camera,a.x,a.y,a.z,a.yaw,a.fall*(i%2?1.38:-1.36),.08-.12*a.firing,1.67,time*(6.4+.7*Math.sin(i*1.4))+i,a.pace,a.brace*(1-a.fall),
        (1-a.fall)*.15*Math.sin(time*1.23+i),170+i,true,a.firing,0,(1-a.fall)*(.12+.44*a.brace),(1-a.fall)*Math.sin(time*1.91+i));
    });
    if(silhouettes.visible){silhouettes.instanceMatrix.needsUpdate=true;silhouettes.geometry.attributes.portrait.needsUpdate=true;}
    infantry.end();wakes.end();
    smoke.forEach((s,i)=>{
      const u=(time*.068+(i%4)*.25)%1,lane=Math.floor(i/4);
      s.position.set(14.5-u*2.4,1.45+u*4.4,10+.32*Math.sin(time*.4+i));
      s.scale.set(1.2+u*2.5,2.1+u*2.8,1);
    });
    spray.forEach((s,i)=>{
      const start=8.35+(i%3)*.19+(i>=3?3:0);
      const age=time-start;s.visible=age>=0&&age<.95;
      if(!s.visible)return;
      const p=boatPose(fleet[i<3?1:2],time,state);
      s.position.set(-p.x+(i%3)*1.2-1.8,.3+Math.sin(age*Math.PI)*.85,p.z+4.4+i%2);
      s.scale.set(.42+age*.64,1.6*Math.sin(age*Math.PI)+.12,1);
    });
  }
  return {update,setQuality:q=>infantry.setQuality(q),boatSlot:{group:boats[0].root,proxy:boats[0].timber,size:[4.2,1.86,8.3]},dispose(){closed=true;infantry.dispose();atlas.dispose();mistMat.dispose();smokeMat.dispose();cloud.dispose();}};
}
