import * as T from './vendor/three.module.min.js';

// Small shared atlases, built once, including the low-motion path.
let glow,haze;
function stamp(smoke){
  const n=96,rgba=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1;
    const r=Math.hypot(x,y),a=Math.atan2(y,x);
    const petals=.5+.5*Math.cos(a*7+Math.sin(3*a)*1.4);
    const grain=.76+.13*Math.sin(17*x+5*y)+.11*Math.cos(19*y-3*x);
    const k=smoke?Math.exp(-4*r*r)*grain:Math.exp(-8*r*r)*.6+
      Math.exp(-4*r/(.18+petals**4))*1.55+Math.exp(-85*r*r);
    const alpha=Math.min(1,k*Math.min(1,Math.max(0,(1-r)*5)));
    rgba.set([255,255,255,Math.round(alpha*255)],i*4);
  }
  const tex=new T.DataTexture(rgba,n,n);tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}
export function plume(parent){
  glow??=stamp(false);haze??=stamp(true);
  const make=(map,blend,color)=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map,blending:blend,color,transparent:true,depthWrite:false,toneMapped:false}));
    sprite.visible=false;parent.add(sprite);return sprite;
  };
  const flash=make(glow,T.AdditiveBlending,0xffb963);
  const core=make(glow,T.AdditiveBlending,0xfff4d9);
  const mist=make(haze,T.NormalBlending,0xb6b8b1);
  return (age,x,y,z,scale,seed,quiet,color)=>{
    const active=age>=0&&age<.48;
    flash.visible=active&&age<.102;
    core.visible=flash.visible&&!quiet&&age<.056;
    mist.visible=active&&age>.025&&!quiet;
    if(!active)return;
    if(flash.visible){
      const k=age/.102,d=scale*(.71+.46*Math.sin(k*Math.PI))*(quiet?.52:1);
      flash.position.set(x,y,z);flash.scale.set(d*1.27,d,1);
      flash.material.color.setHex(color);flash.material.rotation=seed*2.41+k*.63;
      flash.material.opacity=(1-k*k)*(quiet?.42:1);
      core.position.copy(flash.position);core.scale.setScalar(.52*d);core.material.opacity=1-k;
    }
    if(mist.visible){
      mist.position.set(x+scale*age*.26*Math.sin(seed),y+age*scale*.65,z);
      mist.scale.setScalar(scale*(.55+age*1.61));mist.material.rotation=seed+.72*age;
      mist.material.opacity=.28*Math.sin(Math.PI*(age-.025)/.455);
    }
  };
}
