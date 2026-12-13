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

export async function loadModel(key){
  const priority=({ally:0,guard:0,craft:0,'ally-detail':1,'guard-detail':3,'ally-portrait':1,steel:1,'guard-portrait':3})[key]??2;
  const {scene}=await schedule(()=>new GLTFLoader().loadAsync(new URL('./assets/tripo/'+key+'.glb',import.meta.url).href),priority);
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
  function place(key,slots,proxy=null,parent=scene){
    if(!slots.length)return;
    loadModel(key).then(model=>{
      if(closed){discard(model);return;}
      const source=model.getObjectByName('Close'),g=source.geometry;
      g.computeBoundingBox();const size=g.boundingBox.getSize(new T.Vector3());
      const group=new T.InstancedMesh(g,source.material,slots.length),o=new T.Object3D();
      group.name='Tripo '+key;group.castShadow=group.receiveShadow=true;
      slots.forEach(({x,z,y,width,height,depth,yaw=0},i)=>{
        o.position.set(-x,y??beachSurface(x,z)-.035,z);o.rotation.y=yaw;
        o.scale.set(width/size.x,height/size.y,depth/size.z);o.updateMatrix();group.setMatrixAt(i,o.matrix);
      });
      if(parent===scene&&slots.length>=6)group.userData.shoreRadius=key==='bags'?5.5:3.8;
      group.computeBoundingSphere();parent.add(group);scene.userData.surfaces?.track(key,group);
      if(proxy)proxy.visible=false;
    }).catch(err=>console.warn('Scenery unavailable:',key,err.message));
  }
  return {place,close(){closed=true;}};
}
