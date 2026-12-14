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
    mist.visible=active&&age>.02&&!quiet;
    dust.visible=active&&age<.177&&!quiet;
    if(bloom)bloom.visible=flash.visible&&!quiet;
    if(!active)return;
    const rotation=seed*2.41;
    const radius=scale*(.99+.12*Math.sin(seed*7.24));
    if(flash.visible){
      const k=age/.112,d=radius*(.85+.39*Math.sin(k*Math.PI))*(quiet?.52:1);
      flash.position.set(x,y,z);flash.scale.set(d*(1.4+.4*aim),d*1.15,1);
      flash.material.color.setHex(color);flash.material.rotation=rotation+k*.45;
      flash.material.opacity=(1-k*k)*(quiet?.42:1)*(1-.43*aim);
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
      dust.material.opacity=(1-u)**1.15;
    }
    if(mist.visible){
      const u=(age-.02)/.44;
      mist.position.set(x+radius*u*.25*Math.sin(seed),y+u*radius*.52,z);
      mist.scale.setScalar(radius*(.53+u*.97));mist.material.rotation=seed+.66*u;
      mist.material.opacity=.42*Math.sin(Math.PI*Math.sqrt(u))*(1-u);
    }
  };
}
