import * as T from './vendor/three.module.min.js';

// All emitters share the same four small textures. The sparks travel as
// one expanding sprite, avoiding a draw call per fleck on mobile.
let textures;
function stamp(n,alpha){
  const rgba=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1;
    const r=Math.hypot(x,y),a=Math.atan2(y,x);
    const k=Math.min(1,alpha(x,y,r,a)*Math.min(1,Math.max(0,(1-r)*6)));
    rgba.set([255,255,255,Math.round(k*255)],i*4);
  }
  const tex=new T.DataTexture(rgba,n,n);
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}
function makeTextures(){
  const halo=stamp(64,(_,y,r)=>Math.exp(-5*r*r));
  const glow=stamp(128,(x,y,r,a)=>{
    const lobes=.5+.5*Math.cos(a*7+Math.sin(3*a)*1.4);
    const folds=.85+.13*Math.sin(32*x+4*y)*Math.cos(19*y-3*x)+.12*Math.cos(17*a);
    const q=r/(folds*(.38+.22*Math.sin(5*a)+.62*lobes**4));
    return .16*Math.exp(-5*r*r)+1.35*Math.exp(-3.4*q*q)+Math.exp(-72*r*r);
  });
  const haze=stamp(96,(x,y,r,a)=>{
    const swirl=Math.sin(14*x+3*Math.sin(6*y))+Math.cos(17*y+3*Math.sin(8*x));
    return Math.exp(-3.5*r*r)*(.65+.14*swirl+.12*Math.sin(9*a+r*25));
  });
  const trails=Array.from({length:13},(_,i)=>{
    const a=i*2.4+Math.sin(i*17.1)*.16;
    return [Math.cos(a),Math.sin(a),.54+.32*Math.sin(i*4.6),.04+.07*(.5+.5*Math.cos(i*21))];
  });
  const sparks=stamp(128,(x,y)=>{
    let v=0;
    for(const [c,s,d,len] of trails){
      const u=(x*c+y*s-d)/len,w=(x*s-y*c)*60;
      v=Math.max(v,1-u*u-w*w);
    }
    return v;
  });
  return {halo,glow,haze,sparks};
}
export function plume(parent,close=false){
  const {halo,glow,haze,sparks}=textures??=makeTextures();
  const make=(map,blend,color)=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map,blending:blend,color,transparent:true,depthWrite:false,toneMapped:false}));
    sprite.visible=false;parent.add(sprite);return sprite;
  };
  const flash=make(glow,T.AdditiveBlending,0xffb963);
  const core=make(glow,T.AdditiveBlending,0xfff4d9);
  const mist=make(haze,T.NormalBlending,0xbec2c0);
  const dust=make(sparks,T.AdditiveBlending,0xffbe72);
  const bloom=close?make(halo,T.AdditiveBlending,0xffab4e):null;
  if(close){
    // Only the scattered light and tiny flecks can cross the foreground silhouette.
    bloom.material.depthTest=false;dust.material.depthTest=false;
    bloom.renderOrder=4;dust.renderOrder=5;
  }
  return (age,x,y,z,scale,seed,quiet,color,aim=0)=>{
    const active=age>=0&&age<.46;
    flash.visible=active&&age<.112;
    core.visible=flash.visible&&!quiet&&age<.064;
    mist.visible=!close&&active&&age>.02&&!quiet;
    dust.visible=active&&age<.177&&!quiet;
    if(bloom)bloom.visible=flash.visible&&!quiet;
    if(!active)return;
    const rotation=seed*2.41;
    const radius=scale*(.92+.16*Math.sin(seed*7.24));
    if(flash.visible){
      const k=age/.112,d=radius*(.85+.39*Math.sin(k*Math.PI))*(quiet?.52:1);
      flash.position.set(x,y,z);flash.scale.set(d*(1.4+.4*aim),d*1.15,1);
      flash.material.color.setHex(color);flash.material.rotation=rotation+k*.45;
      flash.material.opacity=(1-k**1.35)*(quiet?.42:1)*(1-.43*aim);
      core.position.copy(flash.position);core.scale.setScalar(.7*d);
      core.material.rotation=-rotation;
      core.material.opacity=Math.max(0,1-age/.064)*(1-.5*aim);
      if(bloom?.visible){
        bloom.position.copy(flash.position);bloom.scale.set(d*(1.83+.37*aim),d*(1.24-.4*aim),1);
        bloom.material.color.setHex(color);bloom.material.opacity=(.4-.23*aim)*(1-k)**1.6;
      }
    }
    if(dust.visible){
      const u=age/.177,d=radius*(.74+1.7*(1-(1-u)**2));
      dust.position.set(x,y-radius*.19*u*u,z);
      dust.scale.set(d*(1.2+.27*aim),d*(1-.33*aim),1);dust.material.rotation=rotation;
      dust.material.color.setHex(color).lerp(core.material.color,.36);
      dust.material.opacity=(1-u)**1.62;
    }
    if(mist.visible){
      const u=(age-.02)/.44;
      mist.position.set(x+radius*u*.25*Math.sin(seed),y+u*radius*.52,z);
      mist.scale.setScalar(radius*(.53+u*.97));mist.material.rotation=seed+.66*u;
      mist.material.opacity=.42*Math.sin(Math.PI*Math.sqrt(u))*(1-u);
    }
  };
}

// Store each first-person puff in the scene once. A quick turn leaves
// earlier puffs behind, and successive shots can overlap without popping.
export function driftingSmoke(scene){
  const {haze}=textures??=makeTextures();
  const pool=Array.from({length:5},()=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:haze,transparent:true,depthWrite:false,color:0xc7c7bf}));
    scene.add(sprite);sprite.visible=false;
    return {sprite,base:new T.Vector3(),at:-10,scale:0,seed:0};
  });
  let last=-1,sequence=0;
  return (s,source,tip,height,scale,quiet)=>{
    if(s.time<last||quiet||s.recover||!s.shots){
      for(const p of pool){p.at=-10;p.sprite.visible=false;}
    }
    last=s.time;
    if(!quiet&&source.visible&&s.shots&&s.time-s.flashAt<.18&&sequence!==s.shots){
      const p=pool[s.shots%pool.length];
      p.base.set(0,height,tip-.095);
      source.localToWorld(p.base);
      p.at=s.flashAt;p.scale=scale;p.seed=s.shots;
    }
    sequence=s.shots;
    for(const {sprite,base,at,scale:r,seed} of pool){
      const u=(s.time-at)/.74;
      sprite.visible=!quiet&&u>0&&u<1;
      if(!sprite.visible)continue;
      sprite.position.copy(base);
      sprite.position.x+=u*(.21+.053*Math.sin(seed));
      sprite.position.y+=.23*u+.06*Math.sin(u*2.6);
      const d=r*(.41+1.58*Math.sqrt(u));
      sprite.scale.set(d*(1+.42*u),d,1);
      sprite.material.rotation=seed*3.1+u*.83;
      sprite.material.opacity=(s.night?.17:.31)*Math.sin(Math.PI*Math.sqrt(u))*(1-u);
    }
  };
}

export function surfaceCloud(scene){
  const {haze,sparks}=textures??=makeTextures();
  const slots=Array.from({length:8},()=>{
    const puff=new T.Sprite(new T.SpriteMaterial({map:haze,transparent:true,depthWrite:false}));
    const spark=new T.Sprite(new T.SpriteMaterial({map:sparks,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
    puff.visible=spark.visible=false;scene.add(puff,spark);
    return {puff,spark,at:-10,x:0,y:0,z:0,material:'sand',seed:0};
  });
  let cursor=0,lastSource=-1,lastAt=-1,lastTime=0;
  const update=s=>{
    if(s.time<lastTime||s.reducedMotion){
      for(const slot of slots){slot.at=-10;slot.puff.visible=slot.spark.visible=false;}
      if(s.time<lastTime){lastSource=-1;lastAt=-1;}
    }
    lastTime=s.time;
    const mark=s.scenery;
    if(!s.reducedMotion&&mark&&(mark.source!==lastSource||mark.at!==lastAt)&&s.time-mark.at<.25){
      const slot=slots[cursor++%slots.length];
      Object.assign(slot,{at:mark.at,x:mark.x,y:mark.y,z:mark.z,material:mark.material,seed:mark.source});
      lastSource=mark.source;lastAt=mark.at;
    }
    for(const slot of slots){
      const age=s.time-slot.at,u=age/.56;
      const active=u>=0&&u<1&&!s.reducedMotion;
      slot.puff.visible=active;
      if(active){
        const wet=slot.material==='water',rise=Math.sin(Math.sqrt(u)*Math.PI);
        const h=wet?.11+.72*rise:.15+.42*Math.sqrt(u);
        slot.puff.position.set(-slot.x+u*.11,slot.y+h*.43,slot.z);
        slot.puff.scale.set(.18+u*.58,h,1);
        slot.puff.material.rotation=wet?-.12:slot.seed+u;
        slot.puff.material.color.setHex(wet?0xe7f3f9:slot.material==='stone'?0xbdbab5:slot.material==='wood'?0xc9ab7e:0xbfa481);
        slot.puff.material.opacity=(1-u)*.78;
      }
      const hard=slot.material==='stone'||slot.material==='wood';
      const su=hard?age/(slot.material==='stone'?.22:.15):1;
      slot.spark.visible=active&&hard&&su<1;
      if(slot.spark.visible){
        slot.spark.position.set(-slot.x,slot.y+.04,slot.z);
        slot.spark.scale.setScalar(.24+su*(slot.material==='stone'?.88:.58));
        slot.spark.material.rotation=slot.seed*2.3+su*.6;
        slot.spark.material.color.setHex(slot.material==='stone'?0xffcf7a:0xf0d295);
        slot.spark.material.opacity=(1-su)*(1-su)*(slot.material==='stone'?.95:.65);
      }
    }
  };
  update.dispose=()=>{
    for(const slot of slots){scene.remove(slot.puff,slot.spark);slot.puff.material.dispose();slot.spark.material.dispose();}
  };
  return update;
}

export function hitSparks(scene){
  const {sparks,haze}=textures??=makeTextures();
  const slots=Array.from({length:4},()=>{
    const flash=new T.Sprite(new T.SpriteMaterial({map:sparks,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
    const dust=new T.Sprite(new T.SpriteMaterial({map:haze,transparent:true,depthWrite:false}));
    flash.visible=dust.visible=false;scene.add(flash,dust);
    return {flash,dust,at:-10,x:0,y:0,z:0,head:false};
  });
  let cursor=0,lastAt=-1,lastTime=0;
  const update=s=>{
    if(s.time<lastTime||s.reducedMotion){
      for(const slot of slots){slot.at=-10;slot.flash.visible=slot.dust.visible=false;}
      if(s.time<lastTime)lastAt=-1;
    }
    lastTime=s.time;
    const hit=s.lastImpact;
    if(!s.reducedMotion&&hit&&hit.at!==lastAt&&s.time-hit.at<.2){
      Object.assign(slots[cursor++%slots.length],{at:hit.at,x:hit.x,y:hit.y,z:hit.z,head:!!hit.head});
      lastAt=hit.at;
    }
    for(const slot of slots){
      const age=s.time-slot.at,active=age>=0&&age<.36&&!s.reducedMotion;
      slot.flash.visible=slot.dust.visible=active;
      if(!active)continue;
      const u=age/.36,scale=slot.head?1.28:.75;
      slot.flash.position.set(-slot.x,slot.y,slot.z);
      slot.flash.scale.setScalar((.35+1.3*u)*scale);
      slot.flash.material.rotation=slot.at*7.3;
      slot.flash.material.color.setHex(slot.head?0xfff2b8:0xffca7a);
      slot.flash.material.opacity=(1-u)*(1-u)*(slot.head?1:.8);
      slot.dust.position.set(-slot.x,slot.y+.12*u,slot.z);
      slot.dust.scale.setScalar((.28+.85*Math.sqrt(u))*(slot.head?.95:.75));
      slot.dust.material.color.setHex(slot.head?0xffe4ad:0xe8c99b);
      slot.dust.material.opacity=(1-u)*.48;
    }
  };
  update.dispose=()=>{
    for(const slot of slots){scene.remove(slot.flash,slot.dust);slot.flash.material.dispose();slot.dust.material.dispose();}
  };
  return update;
}

export function bunkerBlasts(scene,bunkers,bunkerStart,beachSurface){
  const {glow,sparks,haze}=textures??=makeTextures();
  const slots=bunkers.map(b=>{
    const core=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff9a44,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
    const spark=new T.Sprite(new T.SpriteMaterial({map:sparks,color:0xffd584,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
    const smoke=new T.Sprite(new T.SpriteMaterial({map:haze,color:0x36322f,transparent:true,depthWrite:false}));
    core.visible=spark.visible=smoke.visible=false;scene.add(core,spark,smoke);
    return {core,spark,smoke,x:-b.x,y:beachSurface(b.x,b.z)+b.h*.72,z:b.z-b.d*.5-.3};
  });
  const update=s=>{
    for(let i=0;i<slots.length;i++){
      const slot=slots[i],at=s.defeated?.[bunkerStart+i];
      const age=Number.isFinite(at)?s.time-at:-1;
      const on=age>=0&&age<2.2&&!s.reducedMotion;
      slot.core.visible=on&&age<.55;
      slot.spark.visible=on&&age<.85;
      slot.smoke.visible=on;
      if(!on)continue;
      if(slot.core.visible){
        const k=age/.55;
        slot.core.position.set(slot.x,slot.y+k*.9,slot.z);
        slot.core.scale.setScalar(1.8+Math.sin(k*Math.PI)*3.6);
        slot.core.material.rotation=k*1.7;
        slot.core.material.opacity=(1-k)*(1-k);
      }
      if(slot.spark.visible){
        const k=age/.85;
        slot.spark.position.set(slot.x,slot.y+.4+k*1.2,slot.z);
        slot.spark.scale.setScalar(1.2+k*4.2);
        slot.spark.material.rotation=-k*1.2;
        slot.spark.material.opacity=(1-k)*.92;
      }
      const su=age/2.2;
      slot.smoke.position.set(slot.x+su*.6,slot.y+.5+su*4.2,slot.z);
      slot.smoke.scale.setScalar(1.8+Math.sqrt(su)*4.6);
      slot.smoke.material.rotation=su*1.4+i;
      slot.smoke.material.opacity=Math.sin(Math.min(1,su*4)*Math.PI*.5)*(1-su)*.84;
    }
  };
  update.dispose=()=>{
    for(const slot of slots){
      scene.remove(slot.core,slot.spark,slot.smoke);
      slot.core.material.dispose();slot.spark.material.dispose();slot.smoke.material.dispose();
    }
  };
  return update;
}

export function aimGlint(scene,soldier,beachSurface){
  const {sparks,halo}=textures??=makeTextures();
  const star=new T.Sprite(new T.SpriteMaterial({map:sparks,color:0xfff1c9,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
  const orb=new T.Sprite(new T.SpriteMaterial({map:halo,color:0xffe2a0,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
  star.visible=orb.visible=false;scene.add(star,orb);
  const update=s=>{
    const w=s.windup?.k>=0?null:s.windup,age=w?s.time-w.start:-1;
    const a=w&&w.id<24&&age>=.08&&age<.48&&!s.reducedMotion?soldier(s,w.id,beachSurface):null;
    const on=Boolean(a?.active);
    star.visible=orb.visible=on;
    if(!on)return;
    const k=Math.sin(((age-.08)/.40)*Math.PI);
    const x=-a.x,y=a.y+1.38,z=a.drawZ-.25;
    star.position.set(x,y,z);star.scale.setScalar(.36+.42*k);
    star.material.rotation=age*5.5;star.material.opacity=k*.62;
    orb.position.set(x,y,z);orb.scale.setScalar(.26+.28*k);
    orb.material.opacity=k*.48;
  };
  update.dispose=()=>{scene.remove(star,orb);star.material.dispose();orb.material.dispose();};
  return update;
}

export function fragBlasts(scene){
  const {glow,sparks,haze}=textures??=makeTextures();
  const ringGeo=new T.RingGeometry(.84,1.05,40);ringGeo.rotateX(-Math.PI/2);
  const slots=Array.from({length:4},()=>{
    const core=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xfff0c4,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
    const fire=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff7b28,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
    const spark=new T.Sprite(new T.SpriteMaterial({map:sparks,color:0xffd478,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
    const smoke=new T.Sprite(new T.SpriteMaterial({map:haze,color:0x36322f,transparent:true,depthWrite:false}));
    const ringMat=new T.MeshBasicMaterial({color:0xf6d89e,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
    const ring=new T.Mesh(ringGeo,ringMat);
    core.visible=fire.visible=spark.visible=smoke.visible=ring.visible=false;
    scene.add(core,fire,spark,smoke,ring);
    return {core,fire,spark,smoke,ring,ringMat};
  });
  const update=s=>{
    const list=s.blasts??[];
    for(let i=0;i<slots.length;i++){
      const slot=slots[i],b=list[list.length-1-i];
      const age=b?s.time-b.at:-1;
      const life=b?.heavy?3.2:2.4,sc=b?.scale??1;
      const on=Boolean(b)&&age>=0&&age<life&&!s.reducedMotion;
      slot.core.visible=on&&!b.water&&age<.48*Math.sqrt(sc);
      slot.fire.visible=on&&!b.water&&age<.85*Math.sqrt(sc);
      slot.spark.visible=on&&age<.95*Math.sqrt(sc);
      slot.smoke.visible=on;
      slot.ring.visible=on&&b.water&&age<1.18*Math.sqrt(sc);
      if(!on)continue;
      const wx=-b.x,wy=b.y,wz=b.z,dtSc=Math.sqrt(sc);
      if(slot.core.visible){
        const k=age/(.48*dtSc);
        slot.core.position.set(wx,wy+.45+k*.9*sc,wz);
        slot.core.scale.setScalar((1.9+Math.sin(k*Math.PI)*3.4)*sc);
        slot.core.material.rotation=k*2.2+b.at;
        slot.core.material.opacity=(1-k)*(1-k);
      }
      if(slot.fire.visible){
        const k=age/(.85*dtSc);
        slot.fire.position.set(wx,wy+.6+k*1.6*sc,wz);
        slot.fire.scale.setScalar((1.6+Math.sqrt(k)*4.8)*sc);
        slot.fire.material.rotation=-k*1.5;
        slot.fire.material.opacity=(1-k)**1.4*.88;
      }
      if(slot.spark.visible){
        const k=age/(.95*dtSc);
        slot.spark.position.set(wx,wy+.35+k*1.5*sc,wz);
        slot.spark.scale.setScalar((1.1+k*5.4)*sc);
        slot.spark.material.rotation=b.at*7.1+k*1.1;
        slot.spark.material.color.setHex(b.water?0xe6f5ff:0xffd478);
        slot.spark.material.opacity=(1-k)*.95;
      }
      const su=age/life;
      const lift=b.water?Math.sin(Math.PI*su)*3.9:su*5.4;
      slot.smoke.position.set(wx-su*su*1.6*sc,wy+.5+lift*sc,wz);
      slot.smoke.scale.set((1.6+Math.sqrt(su)*(b.water?3.6:5.6))*sc,(1.8+Math.sqrt(su)*(b.water?6.8:5.4))*sc,1);
      slot.smoke.material.rotation=su*1.6+b.at;
      slot.smoke.material.color.setHex(b.water?0xdbeff5:0x36322f);
      slot.smoke.material.opacity=Math.sin(Math.min(1,su*4)*Math.PI*.5)*(1-su)*(b.water?.57:.70);
      if(slot.ring.visible){
        const ru=age/(1.18*dtSc);
        slot.ring.position.set(wx,wy+.09,wz);
        slot.ring.scale.setScalar(.5+Math.sqrt(ru)*5.4*sc);
        slot.ringMat.color.setHex(0xc5e2e7);
        slot.ringMat.opacity=(1-ru)*(1-ru)*.28;
      }
    }
  };
  update.dispose=()=>{
    ringGeo.dispose();
    for(const slot of slots){
      scene.remove(slot.core,slot.fire,slot.spark,slot.smoke,slot.ring);
      slot.core.material.dispose();slot.fire.material.dispose();slot.spark.material.dispose();slot.smoke.material.dispose();slot.ringMat.dispose();
    }
  };
  return update;
}

export function breachRing(scene,ground){
  const geo=new T.RingGeometry(.4,1.1,32);geo.rotateX(-Math.PI/2);
  const mat=new T.MeshBasicMaterial({color:0xf3d7a0,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
  const mesh=new T.Mesh(geo,mat);mesh.visible=false;
  mesh.position.set(-3.6,(ground?ground(3.6,32):1.5)+.14,32);
  scene.add(mesh);
  return s=>{
    const age=Number.isFinite(s.gateAt)?s.time-s.gateAt:-1;
    mesh.visible=age>=0&&age<.95&&!s.reducedMotion;
    if(!mesh.visible)return;
    const u=age/.95;
    mesh.scale.setScalar(.8+u*7.4);
    mat.opacity=(1-u)*(1-u)*.55;
  };
}

