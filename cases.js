import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {crates} from './beach-props.js';

// Boards, steel bands, lid rails and fasteners use a shared procedural wood grain.
// Only the five rigid transforms change each frame.
export function createCases(scene){
  const parts=[];
  function piece(g,x,y,z,color){
    const c=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g.translate(x,y,z));
  }
  const bar=(x,y,z,w,h,d,color)=>piece(new T.BoxGeometry(w,h,d),x,y,z,color);
  const wood=0x867458,edge=0x998363,steel=0x3b4140;
  bar(0,0,0,.58,.439,.434,0x4a4032);
  for(let j=0;j<5;j++)bar(0,(j-2)*.087,0,.59,.083,.46,j%2?wood:0x7b7057);
  for(const side of [-1,1]){
    bar(0,side*.226,0,.615,.034,.481,edge);
    bar(side*.303,0,0,.022,.43,.462,wood);
    bar(side*.317,.073,0,.014,.044,.167,steel);
    const x=side*.192;
    for(const k of [-1,1]){
      bar(x,k*.244,0,.036,.008,.485,steel);
      bar(x,0,k*.236,.036,.48,.014,steel);
      for(const y of [-.19,.19])bar(x,y,k*.245,.014,.014,.008,0xb0a488);
      bar(0,.163,k*.235,.08,.086,.023,steel);
      bar(0,.155,k*.249,.039,.048,.011,0x97835c);
      bar(0,-.011,k*.232,.224,.095,.009,0x514936);
      for(let j=0;j<4;j++)bar(-.063+j*.041,-.01,k*.238,.016,.042,.005,0xd7c591);
    }
  }
  const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());parts.length=0;
  const tex=new T.TextureLoader().load(new URL('./assets/hull-plywood.webp',import.meta.url).href);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(1.5,1);
  const mat=new T.MeshStandardMaterial({map:tex,vertexColors:true,roughness:.82});
  const batch=new T.InstancedMesh(g,mat,crates.length);
  batch.frustumCulled=false;batch.receiveShadow=batch.castShadow=true;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(batch);
  const lamp=new T.Group();scene.add(lamp);
  const base=.248;
  for(const [y,w,h] of [[.026,.116,.052],[.074,.098,.044],[.232,.099,.027],[.257,.063,.028]]){
    piece(new T.CylinderGeometry(w,w+.004,h,16),0,base+y,0,steel);
  }
  for(let i=0;i<6;i++)bar(Math.cos(i*1.047)*.085,base+.156,Math.sin(i*1.047)*.085,.01,.15,.01,steel);
  piece(new T.TorusGeometry(.066,.007,6,16,Math.PI),0,base+.27,0,steel);
  const casing=new T.Mesh(mergeGeometries(parts),mat);lamp.add(casing);parts.forEach(p=>p.dispose());
  const glass=new T.MeshStandardMaterial({color:0x9f794a,emissive:0xffb847,roughness:.32});
  const lens=new T.Mesh(new T.CylinderGeometry(.079,.081,.14,20),glass);
  lens.position.y=base+.155;lamp.add(lens);
  const pose=new T.Object3D();
  return s=>{
    (s.crates??crates).forEach((p,i)=>{
      const q=p.rotation;
      pose.position.set(-p.x,p.y,p.z);
      pose.quaternion.set(q?.x??0,-(q?.y??0),-(q?.z??0),q?.w??1);
      pose.updateMatrix();batch.setMatrixAt(i,pose.matrix);
      if(!i){lamp.position.copy(pose.position);lamp.quaternion.copy(pose.quaternion);}
    });
    batch.instanceMatrix.needsUpdate=true;
    const beat=s.time%1.65;
    glass.emissiveIntensity=s.supplied?0:(beat<.21||beat>.38&&beat<.6?3.4:.36);
  };
}
