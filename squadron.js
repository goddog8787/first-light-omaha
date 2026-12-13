import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {flight,horizon} from './airspace.js';
import {beachSurface} from './terrain.js';
import {sceneBeats} from './strand-beats.js';

// Curved fuselage, tapered wing skins, engine covers, glass and tail are
// batched into a single coloured mesh. Local forward axis is +Z.
function transport(){
  const parts=[];
  function add(g,c){
    const rgb=new T.Color(c),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)rgb.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g);
  }
  const pod=(x,y,z,w,h,d,c)=>add(new T.SphereGeometry(1,22,14).scale(w,h,d).translate(x,y,z),c);
  const paint=0x596050,dark=0x202424,glass=0x293840;
  pod(0,0,0,.94,.96,7.8,paint);
  pod(0,.53,4.82,.81,.53,1.47,glass);
  pod(0,.16,5.83,.78,.59,1.42,paint);
  pod(0,1.02,-6.14,.13,1.81,1.19,paint);
  for(const sign of [-1,1]){
    for(const [span,z,chord] of [[10.7,1.18,3.96],[3.7,-5.87,1.98]]){
      const sections=[0,.28,.34,.38,.42,.46,.50,.93,1];
      for(let j=1;j<sections.length;j++){
        const g=new T.BoxGeometry(1,1,1,3,2,6),p=g.attributes.position;
        for(let k=0;k<p.count;k++){
          const u=sections[j-1]+(sections[j]-sections[j-1])*(.5+sign*p.getX(k));
          const v=p.getZ(k),taper=1-.56*u-.22*Math.max(0,(u-.93)/.07);
          p.setXYZ(k,sign*u*span,(z>0?-.18:.49)+.55*u+p.getY(k)*.48*taper*(1-3.35*v*v),z+v*chord*taper-.94*u);
        }
        g.computeVertexNormals();
        add(g,span>5&&j>=2&&j<=6?(j%2?dark:0xd6d0bd):paint);
      }
    }
    pod(sign*2.76,-.1,2.14,.72,.74,2.17,paint);
    pod(sign*2.76,-.1,3.72,.67,.69,.54,dark);
    pod(sign*2.76,-.1,4.25,.23,.23,.41,0x828579);
    for(let i=0;i<7;i++)pod(.938*sign,.12,2.74-i*.76,.053,.18,.17,glass);
  }
  const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g;
}
export function effects(scene){
  const air=new T.InstancedMesh(transport(),new T.MeshStandardMaterial({vertexColors:true,roughness:.62}),3);
  air.name='Coastal flight';air.frustumCulled=false;air.castShadow=true;
  const prop=new T.InstancedMesh(new T.CircleGeometry(1.67,36),new T.MeshBasicMaterial({color:0x4f4937,transparent:true,opacity:.16,side:T.DoubleSide,depthWrite:false}),6);
  prop.frustumCulled=false;
  const pieces=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({color:0x564738,roughness:.97}),160);
  pieces.frustumCulled=false;pieces.name='Thrown earth';
  const flare=new T.PointLight(0xff8a3c,0,13,2);
  scene.add(air,prop,pieces,flare);
  const local=new T.Object3D(),temp=new T.Matrix4(),o=new T.Object3D();
  const seed=i=>Math.abs(Math.sin(i*31.71+7.19)*131.92)%1;
  function update(s,lite,ultra){
    const t=s.time,pass=flight(t);
    air.visible=prop.visible=!!pass&&s.phase!=='won'&&s.phase!=='done';
    if(air.visible){
      air.count=lite?1:3;prop.count=air.count*2;
      for(let i=0;i<air.count;i++){
        const offset=[0,17,-19][i];
        o.position.set(-pass.x+pass.dir*i*26,pass.y+i*3.4+.76*Math.sin(t+i),pass.z+offset-i*6);
        o.rotation.set(.018,-pass.dir*1.373,.095*Math.sin(t*.81+i),'YXZ');
        o.updateMatrix();air.setMatrixAt(i,o.matrix);
        for(let j=0;j<2;j++){
          local.position.set(j?2.76:-2.76,-.1,4.24);
          local.updateMatrix();prop.setMatrixAt(i*2+j,temp.multiplyMatrices(o.matrix,local.matrix));
        }
      }
      air.instanceMatrix.needsUpdate=prop.instanceMatrix.needsUpdate=true;
    }
    pieces.count=0;flare.intensity=0;
    if(lite)return;
    const h=horizon(t);
    if(h.age>=0&&h.age<.32&&!s.reducedMotion){
      flare.position.set(-h.x,beachSurface(h.x,h.z)+2,h.z);
      flare.intensity=85*Math.exp(-h.age*11);
    }
    for(const b of sceneBeats(s).live){
      const {x,z,age:a,size:k}=b;
      if(b.water||a>2.4)continue;
      if(!s.reducedMotion&&a<.68){
        flare.position.set(-x,b.y+1.28,z);
        flare.intensity=310*k*Math.exp(-a*6.7);
      }
      for(let i=0;i<(ultra?80:36)&&pieces.count<160;i++){
        const dt=a-seed(i)*.12;
        if(dt<0)continue;
        const u=dt*(2.7+6.4*seed(i+81))*k,r=i*2.4+b.at;
        const y=dt*((3.2+9.2*seed(i+63))*k-7.7*dt);
        if(y<.01)continue;
        const w=(.021+.118*seed(i+19)**3)*k;
        local.position.set(-x+u*Math.cos(r),b.y+y,z+u*Math.sin(r));
        local.rotation.set(dt*11+i,r,dt*8.7);
        local.scale.set(w,w*.58,w*1.38);local.updateMatrix();
        pieces.setMatrixAt(pieces.count++,local.matrix);
      }
    }
    if(pieces.count)pieces.instanceMatrix.needsUpdate=true;
  }
  return {update,dispose(){for(const mesh of [air,prop,pieces]){scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}scene.remove(flare);}};
}
