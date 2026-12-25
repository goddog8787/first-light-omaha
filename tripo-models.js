import {take,modelPath,getDecoder} from './opening.js';
import {schedule} from './jobs.js';
import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/addons/loaders/GLTFLoader.js';
import {beachSurface} from './terrain.js';

// Baked hemispherical visibility for the shipped GLBs. One byte per vertex,
 // shared across instances and poses. Never hold up spawning for a shading file.
const ambient={};
function shade(part,key){
  const file=key.endsWith('-detail')?'./assets/tripo/detail-ao.bin':'./assets/ambient.bin';
  ambient[file]??=fetch(new URL(file,import.meta.url).href)
    .then(r=>{if(!r.ok)throw new Error('AO');return r.arrayBuffer();})
    .then(buffer=>{
      const map=new Map(),infile=new DataView(buffer),decoder=new TextDecoder();
      for(let offset=0;offset<buffer.byteLength;){
        const len=infile.getUint8(offset),count=infile.getUint16(offset+1,true);
        offset+=3;
        const name=decoder.decode(new Uint8Array(buffer,offset,len));
        offset+=len;
        map.set(name,new Uint8Array(buffer,offset,count));offset+=count;
      }
      return map;
    }).catch(()=>null);
  const geometry=part.geometry,n=geometry.attributes.position.count;
  if(geometry.attributes.color)return;
  const rgb=new Uint8Array(3*n).fill(255);
  const color=new T.BufferAttribute(rgb,3,true);
  geometry.setAttribute('color',color);part.material.vertexColors=true;
  ambient[file].then(cache=>{
    const data=cache?.get(key+'#'+n);
    if(!data)return;
    for(let i=0;i<n;i++){
      const v=data[i];
      rgb[3*i]=Math.round(58+.77*v);
      rgb[3*i+1]=Math.round(65+.745*v);
      rgb[3*i+2]=Math.round(84+.67*v);
    }
    color.needsUpdate=true;
  });
}

const transfers=new Map();
function modelBytes(file,priority){
  if(!transfers.has(file)){
    transfers.set(file,take(file,priority<2?'high':'low').finally(()=>transfers.delete(file)));
  }
  return transfers.get(file);
}
// Decode the opening cast while the title is idle. Hand ownership to the
// first scene only. A failed speculative decode is retried on demand.
const prepared=new Map();
export function prepareCast(q){
  const keys=['craft','ally','guard'];
  if(q!=='fast')keys.push(q==='auto'?'ally-portrait':'ally-detail');
  for(const [key,job] of prepared){
    if(keys.includes(key))continue;
    prepared.delete(key);job.then(discard,()=>{});
  }
  for(const key of keys){
    if(prepared.has(key))continue;
    const job=decodeModel(key);
    prepared.set(key,job);
    job.catch(()=>{if(prepared.get(key)===job)prepared.delete(key);});
  }
}
export function loadModel(key){
  const job=prepared.get(key);
  prepared.delete(key);
  return job?job.catch(()=>decodeModel(key)):decodeModel(key);
}
async function decodeModel(key){
  const priority=({ally:0,guard:0,craft:0,fighter:1,'ally-detail':1,'guard-detail':2,'ally-portrait':1,steel:1,'guard-portrait':3})[key]??2;
  const path=modelPath(key);
  // Network waits don't occupy any of the three decode slots. Share bytes
  // for concurrent requests (e.g. two wire groups), never mutable scenes.
  async function parse(file,compressed){
    const [data,decoder]=await Promise.all([modelBytes(file,priority),compressed?getDecoder():null]);
    if(compressed&&!decoder)throw Error('No mesh decoder');
    return schedule(()=>new GLTFLoader().setMeshoptDecoder(decoder).parseAsync(data,''),priority);
  }
  let gltf;
  if(path.startsWith('packed/')){
    try{gltf=await parse(path,true);}
    catch{gltf=await parse('tripo/'+key+'.glb',false);}
  }else gltf=await parse(path,false);
  const {scene}=gltf;
  scene.traverse(part=>{
    if(!part.isMesh)return;
    const m=part.material;
    // Dither the vertex-baked ambient term so the soft gradient never bands.
    m.side=T.FrontSide;m.dithering=true;
    shade(part,key);
    // Grazing shots are the selling point: keep the Tripo textures crisp at slope.
    for(const slot of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']){
      const tex=m[slot];
      if(tex){tex.anisotropy=8;if(tex.minFilter!==T.LinearMipmapLinearFilter)tex.minFilter=T.LinearMipmapLinearFilter;}
    }
  });
  return scene;
}
export function discard(model){
  const materials=new Set();
  model.traverse(o=>{if(o.isMesh){o.geometry.dispose();materials.add(o.material);}});
  for(const m of materials){m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.dispose();}
}
export function setDressing(scene){
  let closed=false;
  async function place(key,slots,proxy=null,parent=scene,prepare=null){
    if(!slots.length)return;
    // Keep the large inland props off the title's network and decode queue.
    if(scene.userData.waitForLanding&&key!=='fighter'){
      await scene.userData.waitForLanding;
      if(closed)return;
    }
    loadModel(key).then(model=>{
      if(closed){discard(model);return;}
      const source=model.getObjectByName('Close'),g=source.geometry;
      g.computeBoundingBox();const size=g.boundingBox.getSize(new T.Vector3());
      const group=new T.InstancedMesh(g,source.material,slots.length),o=new T.Object3D();
      group.name='Tripo '+key;group.castShadow=group.receiveShadow=true;
      slots.forEach(({x,z,y,width,height,depth,yaw=0,pitch=0},i)=>{
        o.position.set(-x,y??beachSurface(x,z)-.035,z);o.rotation.set(pitch,yaw,0,'YXZ');
        o.scale.set(width/size.x,height/size.y,depth/size.z);o.updateMatrix();group.setMatrixAt(i,o.matrix);
      });
      if(parent===scene&&slots.length>=6)group.userData.shoreRadius=key==='bags'?5.5:3.8;
      prepare?.(group,size);
      group.computeBoundingSphere();parent.add(group);scene.userData.surfaces?.track(key,group);
      if(proxy)proxy.visible=false;
    }).catch(err=>console.warn('Scenery unavailable:',key,err.message));
  }
  return {place,close(){closed=true;}};
}
