import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {MeshoptDecoder} from '../vendor/meshopt/meshopt_decoder.module.js';
import {pacing} from '../pacing.js';
import {appendShadows} from '../infantry.js';
import {primeOpening,take,modelPath} from '../opening.js';
import {shoreVisibility} from '../visibility.js';
import * as T from '../vendor/three.module.min.js';

await MeshoptDecoder.ready;
function glb(path){
  const bytes=readFileSync(new URL('../assets/'+path,import.meta.url));
  const end=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return {doc:JSON.parse(bytes.subarray(20,end)),bin:bytes.subarray(end+8),size:bytes.length};
}
const slice=(buffer,v)=>buffer.subarray(v.byteOffset,v.byteOffset+v.byteLength);
let original=0,packed=0;
for(const key of ['ally','guard','craft','ally-detail','guard-detail','ally-portrait','guard-portrait']){
  const a=glb('tripo/'+key+'.glb'),b=glb(modelPath(key));
  assert.ok(b.size<a.size);
  if(!key.endsWith('-portrait')){original+=a.size;packed+=b.size;}
  for(const field of ['accessors','meshes','nodes','materials','images','textures'])assert.deepEqual(a.doc[field],b.doc[field]);
  for(const [i,v] of b.doc.bufferViews.entries()){
    const src=slice(a.bin,a.doc.bufferViews[i]);
    const ext=v.extensions?.EXT_meshopt_compression;
    if(!ext){assert.deepEqual(slice(b.bin,v),src);continue;}
    const dst=Buffer.alloc(v.byteLength);
    MeshoptDecoder.decodeGltfBuffer(dst,ext.count,ext.byteStride,slice(b.bin,ext),ext.mode);
    if(ext.mode==='ATTRIBUTES'){assert.deepEqual(dst,src);continue;}
    // The triangle codec may rotate the first corner, preserving winding.
    for(let at=0;at<dst.length;at+=6){
      const x=src.readUInt16LE(at),y=src.readUInt16LE(at+2),z=src.readUInt16LE(at+4);
      const u=dst.readUInt16LE(at),v=dst.readUInt16LE(at+2),w=dst.readUInt16LE(at+4);
      assert.ok(x===u&&y===v&&z===w||x===v&&y===w&&z===u||x===w&&y===u&&z===v);
    }
  }
}
console.log({original,packed});
const realFetch=globalThis.fetch,requests=[];
try{
  globalThis.fetch=async url=>{requests.push(url.pathname);return new Response(new Uint8Array([2]));};
  primeOpening('fast');
  assert.equal(requests.length,3);
  primeOpening('high');primeOpening('high',true);
  await take(modelPath('ally-detail'));
  await take(modelPath('guard-detail'));
  assert.equal(requests.filter(r=>r.includes('ally-detail')).length,1);
  assert.equal(requests.filter(r=>r.includes('guard-detail')).length,1);
  assert.equal(requests.length,new Set(requests).size);
}finally{globalThis.fetch=realFetch;}

const p=pacing(true);
let time=0;
function frames(n,dt){for(let i=0;i<n;i++)p.sample(time+=dt);}
for(const preset of ['high','ultra']){
  p.reset(preset);
  frames(120,16.67);frames(1,140);frames(80,16.67);
  assert.equal(p.level,0,'Ignore a single stall');
  frames(260,25);assert.equal(p.level,2,'Sustained 40 Hz on touch');
  frames(1,8000);assert.equal(p.level,2,'No change on resume');
  frames(970,16.67);assert.equal(p.level,0,'Restore resolution on recovery');
  for(let i=0;i<100;i++){frames(3,10);frames(1,33);}
  assert.ok(p.level>0,'Repeated long frames despite high mean fps');
}
const scene=new T.Scene(),view=new T.PerspectiveCamera(60,1,.1,200);
const cull=shoreVisibility(scene);
const group=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1);
group.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-80));
group.castShadow=true;group.userData.shoreRadius=3;scene.add(group);
view.updateMatrixWorld();cull.update(view);
assert.equal(group.count,1);assert.equal(group.castShadow,false);
view.position.z=-49;view.updateMatrixWorld();cull.update(view);
assert.equal(group.castShadow,true);
cull.dispose();

function actors(count,value){
  const m=new T.InstancedMesh(new T.BufferGeometry(),new T.MeshBasicMaterial(),6);
  m.count=count;m.instanceMatrix.array.fill(value);
  for(const [attr,n] of Object.entries({proximity:1,kit:4,actionPose:3,movement:4,posture:4,bootPlant:4}))
    m.geometry.setAttribute(attr,new T.InstancedBufferAttribute(new Float32Array(6*n).fill(value),n));
  return m;
}
const close=actors(2,1),hero=actors(3,2);
appendShadows(close,hero);
assert.equal(close.count,2);assert.equal(close.userData.extraShadows,3);
for(const attr of [close.instanceMatrix,...Object.values(close.geometry.attributes)]){
  for(let i=0;i<6;i++)assert.equal(attr.array[i*attr.itemSize],i>=2&&i<5?2:1);
}
appendShadows(close,null);assert.equal(close.userData.extraShadows,0);
console.log('Opening geometry, images, prefetch, mobile pacing and character shadows passed.');
