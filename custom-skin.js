import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/addons/loaders/GLTFLoader.js';
import {getDecoder} from './opening.js';

// Imports are transient. The loader may only read embedded, local resources.
export async function readSkin(file,flip=false){
  if(!file||file.size>16*1024*1024)throw Error('size');
  const bytes=await file.arrayBuffer(),data=new DataView(bytes);
  if(data.getUint32(0,true)!==0x46546c67||data.getUint32(4,true)!==2||
     data.getUint32(8,true)!==bytes.byteLength||data.getUint32(16,true)!==0x4e4f534a)throw Error('format');
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,data.getUint32(12,true))));
  if([...(json.buffers||[]),...(json.images||[])].some(p=>p.uri!=null)||
    (json.nodes?.length||0)>256||(json.images?.length||0)>12||!json.meshes?.length||
    (json.accessors||[]).some(a=>a.count>600000))throw Error('external or complex');
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>{if(!url.startsWith('blob:'))throw Error('external');return url;});
  const loader=new GLTFLoader(manager);
  if(json.extensionsUsed?.includes('EXT_meshopt_compression'))loader.setMeshoptDecoder(await getDecoder());
  const {scene}=await loader.parseAsync(bytes,'');
  let triangles=0,parts=0;
  scene.traverse(n=>{
    if(n.isCamera||n.isLight||n.isSkinnedMesh||n.isInstancedMesh||n.isPoints||n.isLine)throw Error('static meshes only');
    if(!n.isMesh)return;
    const g=n.geometry;
    triangles+=(g.index??g.attributes.position).count/3;parts++;
    if(parts>48||triangles>180000)throw Error('complex');
    n.castShadow=false;n.receiveShadow=false;
  });
  if(!parts)throw Error('empty');
  const box=new T.Box3().setFromObject(scene),size=box.getSize(new T.Vector3());
  const pivot=new T.Group();pivot.add(scene);
  if(size.x>size.z&&size.x>=size.y)pivot.rotation.y=Math.PI/2;
  else if(size.y>size.z)pivot.rotation.x=-Math.PI/2;
  const root=new T.Group();root.add(pivot);
  if(flip)root.rotation.y=Math.PI;
  box.setFromObject(root);box.getSize(size);
  const scale=Math.min(.78/size.z,.145/size.x,.205/size.y);
  if(!Number.isFinite(scale)||scale<=0||size.z*scale<.34)throw Error('shape');
  root.scale.setScalar(scale);
  root.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
  root.position.y-=.035;root.position.z-=.15;
  return {root,span:size.z*scale,glintY:size.y*scale*.35-.035,name:file.name.slice(0,48),triangles};
}
