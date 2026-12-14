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
  const {haze}=textures??=makeTextures();
  const puff=new T.Sprite(new T.SpriteMaterial({map:haze,transparent:true,depthWrite:false}));
  scene.add(puff);puff.visible=false;
  return s=>{
    const mark=s.scenery,u=mark?(s.time-mark.at)/.56:1;
    puff.visible=u>=0&&u<1&&!s.reducedMotion;
    if(!puff.visible)return;
    const wet=mark.material==='water',rise=Math.sin(Math.sqrt(u)*Math.PI);
    const h=wet?.09+.66*rise:.14+.39*Math.sqrt(u);
    puff.position.set(-mark.x+u*.11,mark.y+h*.43,mark.z);
    puff.scale.set(.16+u*.54,h,1);
    puff.material.rotation=wet?-.12:mark.source+u;
    puff.material.color.setHex(wet?0xe7f3f9:mark.material==='stone'?0xbdbab5:0xbfa481);
    puff.material.opacity=(1-u)*.78;
  };
}

export function hitSparks(scene){
  const {sparks,haze}=textures??=makeTextures();
  const flash=new T.Sprite(new T.SpriteMaterial({map:sparks,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
  const dust=new T.Sprite(new T.SpriteMaterial({map:haze,transparent:true,depthWrite:false}));
  flash.visible=dust.visible=false;scene.add(flash,dust);
  return s=>{
    const hit=s.lastImpact,age=hit?s.time-hit.at:9;
    const active=!!hit&&age>=0&&age<.36&&!s.reducedMotion;
    flash.visible=dust.visible=active;
    if(!active)return;
    const u=age/.36,scale=hit.head?1.25:.72;
    flash.position.set(-hit.x,hit.y,hit.z);
    flash.scale.setScalar((.35+1.3*u)*scale);
    flash.material.rotation=hit.at*7.3;
    flash.material.color.setHex(hit.head?0xfff2b8:0xffca7a);
    flash.material.opacity=(1-u)*(1-u)*(hit.head?1:.8);
    dust.position.set(-hit.x,hit.y+.12*u,hit.z);
    dust.scale.setScalar((.28+.85*Math.sqrt(u))*(hit.head?.95:.75));
    dust.material.color.setHex(hit.head?0xffe4ad:0xe8c99b);
    dust.material.opacity=(1-u)*.48;
  };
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

