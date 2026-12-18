import * as T from './vendor/three.module.min.js';
import {take} from './opening.js';
import {schedule} from './jobs.js';

// Only these models ship both a packed mesh and a PBR bundle.
const packedSurfaces=new Set(['bags','car','craft','steel','tank','teeth','wire']);

// Quantized positions, UV seams, split normals and 24-ray baked visibility
// from the source meshes. Keep the original material and collision envelope.
export async function fullMesh(key){
  const bytes=await take('surface/'+key+'.bin',key==='craft'?'high':'low');
  return schedule(async()=>{
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buffer=await new Response(stream).arrayBuffer();
    const [n,m]=new Uint32Array(buffer,0,2);
    if(n>65535||8+n*14+m*2!==buffer.byteLength)throw Error('Invalid surface '+key);
    const view=new DataView(buffer),xyz=new Float32Array(n*3),uv=new Uint16Array(n*2);
    const normal=new Int8Array(n*3),rgb=new Uint8Array(n*3);
    for(let i=0,p=8;i<n;i++,p+=14){
      for(let j=0;j<3;j++){
        xyz[3*i+j]=view.getInt16(p+2*j,true)/32760;
        normal[3*i+j]=view.getInt8(p+10+j);
      }
      uv[2*i]=view.getUint16(p+6,true);uv[2*i+1]=view.getUint16(p+8,true);
      const ao=view.getUint8(p+13);
      rgb[i*3]=51+ao*.8;rgb[i*3+1]=59+ao*.768;rgb[i*3+2]=72+ao*.717;
    }
    const g=new T.BufferGeometry();
    g.setIndex(new T.BufferAttribute(new Uint16Array(buffer,8+n*14,m),1));
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
    g.setAttribute('uv',new T.BufferAttribute(uv,2,true));
    g.setAttribute('color',new T.BufferAttribute(rgb,3,true));
    g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  },key==='craft'?1:4);
}

// Surface maps share the same UVs as the lower resolution GLB. The sRGB
// colour and linear ORM maps use different samplers and colour spaces.
async function finish(key){
  const data=await take('surface/'+key+'.pbr',key==='craft'?'high':'low');
  return schedule(()=>decodeMaps(data),key==='craft'?1:5);
}
async function decodeMaps(data){
  const n=new DataView(data).getUint32(0,true);
  const decode=async(bytes,color)=>{
    const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/webp'}),{colorSpaceConversion:'none'});
    const tex=new T.Texture(bitmap);
    if(color)tex.colorSpace=T.SRGBColorSpace;
    tex.flipY=false;tex.anisotropy=color?8:4;tex.needsUpdate=true;
    tex.addEventListener('dispose',()=>bitmap.close());
    return tex;
  };
  const map=await decode(new Uint8Array(data,4,n),true);
  try{return {map,orm:await decode(new Uint8Array(data,n+4),false)};}
  catch(error){map.dispose();throw error;}
}

export function surfaceDetail(scene){
  let closed=false,quality='fast';
  const entries=new Map();
  function paint(entry){
    const rich=quality==='ultra'||quality==='high';
    if(!entry.maps&&rich&&!entry.pending&&globalThis.createImageBitmap){
      entry.pending=true;
      finish(entry.key).then(maps=>{
        if(closed){maps.map.dispose();maps.orm.dispose();return;}
        entry.maps=maps;paint(entry);
      }).catch(e=>console.warn('Using base colour',e.message));
    }
    if(!entry.maps)return;
    for(const [mat,base] of entry.materials){
      mat.map=rich?entry.maps.map:base.map;
      mat.metalnessMap=mat.roughnessMap=rich?entry.maps.orm:null;
      mat.roughness=rich?.95:base.roughness;mat.metalness=rich?.64:base.metalness;
      mat.needsUpdate=true;
    }
  }
  function load(entry){
    paint(entry);
    if(entry.loading||quality==='fast'||!globalThis.DecompressionStream)return;
    if(quality==='auto'&&!['tank','car'].includes(entry.key))return;
    entry.loading=true;
    fullMesh(entry.key).then(g=>{
      if(closed){g.dispose();return;}
      entry.prepare?.(g);
      entry.full=g;
      for(const attach of entry.attach)attach(g);
    }).catch(e=>console.warn('Keeping regular surface',entry.key,e.message));
  }
  function track(key,mesh,prepare){
    if(!packedSurfaces.has(key))return;
    if(!entries.has(key))entries.set(key,{key,prepare,materials:new Map(),attach:[],swaps:[]});
    const entry=entries.get(key);
    const mat=mesh.material;
    if(!entry.materials.has(mat))entry.materials.set(mat,{map:mat.map,roughness:mat.roughness,metalness:mat.metalness});
    const attach=g=>{
      if(mesh.userData.shoreRadius){
        const near=new T.InstancedMesh(g,mesh.material,mesh.instanceMatrix.count);
        near.name=mesh.name+' near';near.castShadow=near.receiveShadow=true;
        near.instanceMatrix.array.set(mesh.userData.originalSlots);
        const band={radius:0};
        mesh.userData.farBand=band;near.userData.nearBand=band;
        near.userData.shoreRadius=mesh.userData.shoreRadius;
        near.computeBoundingSphere();scene.add(near);entry.band=band;
      }else entry.swaps.push({mesh,normal:mesh.geometry});
    };
    entry.attach.push(attach);
    if(entry.full)attach(entry.full);load(entry);
  }
  function choose(q){
    quality=q;
    for(const entry of entries.values())load(entry);
  }
  function update(camera){
    for(const entry of entries.values()){
      if(!entry.full)continue;
      const range=quality==='ultra'?30:quality==='high'?18:quality==='auto'&&['tank','car'].includes(entry.key)?14:0;
      if(entry.band)entry.band.radius=range;
      for(const {mesh,normal} of entry.swaps){
        const p=mesh.isInstancedMesh?mesh.boundingSphere.center:mesh.parent.parent.position;
        mesh.geometry=range&&camera.position.distanceToSquared(p)<(range+6)**2?entry.full:normal;
      }
    }
  }
  function dispose(){
    closed=true;quality="fast";
    for(const e of entries.values()){
      for(const {mesh,normal} of e.swaps)mesh.geometry=normal;
      paint(e);e.maps?.map.dispose();e.maps?.orm.dispose();e.full?.dispose();
    }
    entries.clear();
  }
  return {track,choose,update,dispose};
}
