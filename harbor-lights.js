import * as T from './vendor/three.module.min.js';
import {passages,vessel,activeLamp,buoys,reel} from './convoy.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {waveHeight,deckY,lampPulse} from './crossing.js';

export function harborLights(scene,template){
  const group=new T.Group();group.name='Second wave';group.visible=false;scene.add(group);
  const steel=new T.MeshStandardMaterial({color:0x4c5859,metalness:.52,roughness:.66});
  const canvas=new T.MeshStandardMaterial({color:0x838165,roughness:.95});
  const timber=new T.MeshStandardMaterial({color:0x74573c,roughness:.85});
  const rope=new T.MeshStandardMaterial({color:0xa39675,roughness:.96});
  const box=new T.BoxGeometry(),mast=new T.CylinderGeometry(.052,.069,1,12);
  const coil=new T.TorusGeometry(.34,.035,7,30),drum=new T.CylinderGeometry(.44,.44,.72,20);
  const lens=new T.SphereGeometry(1,14,10);
  function mesh(parent,g,m,x,y,z,w=1,h=1,d=1){
    const obj=new T.Mesh(g,m);obj.position.set(x,y,z);obj.scale.set(w,h,d);parent.add(obj);return obj;
  }
  // Merge the repeating cargo and fittings, leaving the lights and fabric free to move.
  function batch(root){
    for(const mat of [steel,canvas,timber,rope]){
      const parts=root.children.filter(p=>p.isMesh&&p.material===mat);
      if(parts.length<2)continue;
      const pieces=parts.map(obj=>{
        obj.updateMatrix();root.remove(obj);
        return obj.geometry.clone().applyMatrix4(obj.matrix);
      });
      const assembly=new T.Mesh(mergeGeometries(pieces),mat);
      assembly.castShadow=assembly.receiveShadow=true;root.add(assembly);
      pieces.forEach(g=>g.dispose());
    }
  }
  const haloPixels=new Uint8Array(64*64*4);
  for(let i=0;i<4096;i++){
    const fade=Math.max(0,1-Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32);
    haloPixels.set([255,255,255,Math.round(fade**3*235)],4*i);
  }
  const glow=new T.DataTexture(haloPixels,64,64);glow.magFilter=T.LinearFilter;glow.needsUpdate=true;
  function halo(parent,tint,x,y,z,r){
    const lamp=new T.Sprite(new T.SpriteMaterial({map:glow,color:tint,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    lamp.position.set(x,y,z);lamp.scale.set(r,r,1);parent.add(lamp);return lamp;
  }
  const floats=buoys.map((b,i)=>{
    const body=new T.Group(),color=i?0xffb035:0x56d9ff;
    group.add(body);
    mesh(body,drum,steel,0,.18,0,2.65,.84,2.65);
    mesh(body,drum,rope,0,.49,0,1.92,.25,1.92);
    mesh(body,mast,steel,0,1.23,0,3.4,1.58,3.4);
    mesh(body,lens,new T.MeshBasicMaterial({color}),0,2.1,0,.29,.36,.29);
    const beam=halo(body,color,0,2.1,0,5.5);batch(body);
    return {body,beam};
  });
  const spool=new T.Group();group.add(spool);spool.position.set(-18.45,2.21,reel.z);
  for(const x of [-.41,.41])mesh(spool,drum,timber,x,0,0,1.28,.11,1.28).rotation.z=Math.PI/2;
  for(let i=0;i<12;i++)mesh(spool,coil,steel,.35-i*.063,0,0,1.19,1.19,1).rotation.y=Math.PI/2;
  mesh(spool,drum,steel,0,0,0,.42,1.4,.42).rotation.z=Math.PI/2;
  batch(spool);
  const cable=mesh(group,box,steel,-18.45,1.705,reel.z,.075,.065,1);
  const boats=passages.map((leg,j)=>{
    const body=new T.Group();group.add(body);const shell=template.clone(true);body.add(shell);
    const ramp=shell.getObjectByName('ramp');if(ramp){ramp.rotation.x=0;ramp.scale.y=1;}
    mesh(body,mast,steel,.76,1.9,-2.4,1,2.6,1);
    const lamp=new T.MeshBasicMaterial({color:leg.color});
    const bulb=mesh(body,lens,lamp,.76,3.24,-2.4,.16,.17,.16);
    const flag=new T.Mesh(new T.PlaneGeometry(1.22,.71,8,3),new T.MeshStandardMaterial({color:leg.color,side:T.DoubleSide,roughness:1}));
    flag.position.set(1.38,2.83,-2.4);body.add(flag);
    for(let n=0;n<6;n++){
      const x=n%2?.81:-.81,z=-.9+Math.floor(n/2)*1.25;
      if(j===1){
        const obj=mesh(body,drum,steel,x,deckY+.52,z);obj.rotation.z=Math.PI/2;
        for(const off of [-.39,.39]){const end=mesh(body,drum,timber,x+off,deckY+.52,z,1.18,.10,1.18);end.rotation.z=Math.PI/2;}
      }else{
        mesh(body,box,j===0?canvas:timber,x,deckY+.315,z,.99,.63,.89);
        for(const off of [-.31,.31])mesh(body,box,rope,x+off,deckY+.325,z,.052,.66,.92);
      }
    }
    const blink=halo(body,leg.color,.76,3.24,-2.4,5);
    batch(body);
    const station=new T.Group();group.add(station);station.position.set(-21.85,1.65,leg.lightZ);
    mesh(station,box,timber,0,.6,0,.16,1.2,.17);
    mesh(station,box,steel,0,1.20,0,.34,.07,.35);
    mesh(station,lens,lamp,0,1.44,0,.145,.205,.145);
    mesh(station,box,steel,0,1.67,0,.32,.06,.32);
    for(const dx of [-.13,.13])for(const dz of [-.13,.13])mesh(station,mast,steel,dx,1.43,dz,.21,.4,.21);
    const ring=mesh(station,coil,rope,0,.54,.14);ring.scale.setScalar(.82);
    halo(station,leg.color,0,1.44,0,1.95);batch(station);
    return {body,flag,blink,station,bulb};
  });
  group.userData.disposeGlow=()=>glow.dispose();
  return function update(s){
    group.visible=!!s.convoy;if(!group.visible)return;
    const c=s.convoy;
    floats.forEach(({body,beam},i)=>{
      const b=buoys[i];body.position.set(-b.x,waveHeight(b.x,b.z,s.time),b.z);
      body.rotation.z=.12*Math.sin(s.time*1.67+i);
      beam.material.opacity=i<c.buoy?.94:c.task==='buoy'&&c.buoy===i?.68+.32*Math.sin(s.time*4):.15;
    });
    spool.visible=c.index>=1;
    cable.visible=c.cable>0;cable.scale.z=20*c.cable;cable.position.z=reel.z+10*c.cable;
    boats.forEach(({body,flag,blink,station,bulb},i)=>{
      body.visible=i<=s.convoy.index;station.visible=passages[i]===activeLamp(c)&&c.task!=='pickup';
      if(!body.visible)return;
      const b=vessel(s,i),t=s.time,h=waveHeight(b.x,b.z,t);
      body.position.set(-b.x,h,b.z);body.rotation.set(.035*Math.cos(t*1.7+i),-b.yaw,.057*Math.sin(t*1.33+i),'YXZ');
      const echo=s.phase==='won'||s.phase==='done';
      const pulse=lampPulse(echo?3.5-s.celebrate-i*.31:t);
      const k=echo?.27+.73*pulse:i===c.index?(c.guiding?1:.30+.70*pulse):.31;
      bulb.scale.setScalar(.105+.18*k);blink.material.opacity=k;
      const cloth=flag.geometry.attributes.position;
      for(let j=0;j<cloth.count;j++){
        const u=(cloth.getX(j)+.61)/1.22;
        cloth.setZ(j,.17*u*Math.sin(7*u-4.7*t+cloth.getY(j)*1.9+i));
      }
      cloth.needsUpdate=true;
      flag.rotation.y=.24+.25*Math.sin(t*4.1+i);

    });
  };
}
