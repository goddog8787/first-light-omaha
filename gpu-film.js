// Three.js owns the world and depth. The resolved sRGB canvas is the only
// input to this optional WebGPU compositor. Never read pixels through JS.
import {sceneBeats} from './strand-beats.js';

const glowWGSL=`
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var dst:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(2) var linearSampler:sampler;
@compute @workgroup_size(8,8)
fn glow(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(dst);
  if(any(id.xy>=size)){return;}
  let uv=(vec2f(id.xy)+.5)/vec2f(size);
  var light=vec3f(0.);
  for(var j=-1;j<=1;j++){
    for(var i=-1;i<=1;i++){
      let p=uv+vec2f(f32(i),f32(j))*.65/vec2f(size);
      let c=textureSampleLevel(src,linearSampler,p,0.).rgb;
      let y=dot(c,vec3f(.24,.67,.09));
      let ember=smoothstep(.26,.62,c.r-c.b)*smoothstep(.69,.94,c.r);
      light+=c*c*max(ember,smoothstep(.74,1.,y));
    }
  }
  textureStore(dst,vec2i(id.xy),vec4f(light/9.,1.));
}`;
const filmWGSL=`
struct Params {size:vec2f,time:f32,night:f32,wet:f32,shock:f32,flash:f32,detail:f32,lowPulse:f32,hitPulse:f32,suppress:f32,aimFocus:f32,sunX:f32,sunY:f32,sunVis:f32,blastPulse:f32}
@group(0) @binding(0) var pic:texture_2d<f32>;
@group(0) @binding(1) var glow:texture_2d<f32>;
@group(0) @binding(2) var linearSampler:sampler;
@group(0) @binding(3) var<uniform> p:Params;
@vertex fn vert(@builtin(vertex_index) index:u32)->@builtin(position) vec4f{
  let x=f32(index&1u)*4.-1.;
  let y=f32(index>>1u)*4.-1.;
  return vec4f(x,y,0.,1.);
}
fn noise(v:vec2f)->f32{return fract(52.982*fract(dot(v,vec2f(.06711056,.00583715))));}
fn readColor(uv:vec2f)->vec3f{return textureSampleLevel(pic,linearSampler,uv,0.).rgb;}
fn haze(uv:vec2f)->vec3f{return textureSampleLevel(glow,linearSampler,uv,0.).rgb;}
@fragment fn frag(@builtin(position) pos:vec4f)->@location(0) vec4f{
  var uv=pos.xy/p.size;
  let st=uv*2.-1.;
  let edge=dot(st,st);
  var glint=0.;
  if(p.wet>.002 && edge>.09){
    let s=vec2f(p.size.x/p.size.y,1.)*13.;
    let v=uv*s+vec2f(0.,-p.time*.39);
    let cell=floor(v);
    let seed=noise(cell);
    var d=fract(v)-.24-.51*vec2f(noise(cell+14.),noise(cell+26.));
    d.y*=.74;
    let r=.037+.149*seed*seed;
    let m=p.wet*smoothstep(.09,.53,edge)*(1.-smoothstep(.70,1.,length(d)/r));
    uv+=d/s*m*1.74;
    glint=m*(.38*pow(max(0.,dot(d/r,vec2f(-.52,-.85))),3.)-.055);
  }
  var c=readColor(uv);
  let jolt=max(p.shock,max(p.hitPulse*.85,p.blastPulse*.72));
  if(jolt>.017){
    let push=st*(.00055+.0031*jolt);
    let ghost=(readColor(uv+push)+readColor(uv-push*.72))*.5;
    let chroma=vec3f(readColor(uv+push*1.18).r,c.g,readColor(uv-push*1.18).b);
    c=mix(c,mix(ghost,chroma,.38),min(.71,jolt*(.34+edge*.45)));
  }else if(p.detail+p.aimFocus*.08>.001){
    let v=vec2f(.85)/p.size;
    let mean=(readColor(uv+v)+readColor(uv-v)+readColor(uv+vec2f(-v.x,v.y))+readColor(uv+vec2f(v.x,-v.y)))*.25;
    c+=clamp((c-mean)*(p.detail+p.aimFocus*.08),vec3f(-.024),vec3f(.024));
  }
  let l=dot(c,vec3f(.24,.67,.09));
  let heat=smoothstep(.19,.58,c.r-c.b)*smoothstep(.62,.99,c.r);
  c=mix(vec3f(l),c,clamp(.72+.14*p.night-.26*p.shock-.16*p.suppress-.12*p.hitPulse+.22*heat,.2,1.));
  let key=clamp(c,vec3f(0.),vec3f(1.));
  c=mix(c,key*key*(vec3f(3.)-vec3f(2.)*key),.155);
  let chromaL=dot(c,vec3f(.24,.67,.09));
  c=mix(vec3f(chromaL),c,1.11);
  c=(c-vec3f(.335))*mix(1.14,1.04,p.night)+vec3f(mix(.35,.363,p.night));
  c+=mix(vec3f(.012,.034,.039),vec3f(.032,.021,-.011),smoothstep(.12,.76,l));
  c+=p.night*vec3f(.012,.022,.033)+vec3f(glint)+p.flash*vec3f(.135,.101,.058);
  let t=vec2f(6.)/p.size;
  let bloom=(haze(uv)*2.+haze(uv+t)+haze(uv-t)+haze(uv+vec2f(-t.x,t.y))+haze(uv+vec2f(t.x,-t.y)))/6.;
  c+=bloom*(vec3f(1.)-clamp(c,vec3f(0.),vec3f(1.)))*(.35+.28*p.night);
  if(p.sunVis>.01){
    let toSun=vec2f(p.sunX,p.sunY)-uv;
    let sunDist=length(toSun*vec2f(p.size.x/max(1.,p.size.y),1.));
    var shaft=vec3f(0.);
    for(var i=1;i<=5;i++){
      let f=f32(i)*.135;
      let sp=clamp(uv+toSun*f,vec2f(.002),vec2f(.998));
      let sc=readColor(sp);
      let sy=dot(sc,vec3f(.24,.67,.09));
      shaft+=(haze(sp)*.85+sc*smoothstep(.62,.97,sy)*.55)*(1.-f*.85);
    }
    let rayTint=mix(vec3f(1.,.80,.50),vec3f(.56,.74,1.),p.night);
    let halo=exp(-sunDist*sunDist*6.5)*.16;
    c+=(shaft*.062+vec3f(halo))*rayTint*p.sunVis*(1.-p.night*.42)*(vec3f(1.)-clamp(c,vec3f(0.),vec3f(1.))*.55);
  }
  if(p.sunVis>.01 || p.blastPulse>.05){
    let hOff=vec2f(18./max(1.,p.size.x),0.);
    let streak=(haze(clamp(uv+hOff,vec2f(.002),vec2f(.998)))+haze(clamp(uv-hOff,vec2f(.002),vec2f(.998))))*.5;
    let stTint=mix(vec3f(1.,.78,.44),vec3f(.56,.74,1.),p.night);
    c+=streak*stTint*(.18*p.sunVis+.26*min(1.,p.blastPulse));
  }
  if(p.lowPulse>.01){
    c=mix(c,c*vec3f(1.12,.72,.68),smoothstep(.45,1.85,edge)*p.lowPulse*.40);
  }
  if(p.hitPulse>.01){
    c=mix(c,c*vec3f(1.26,.58,.52),smoothstep(.26,1.62,edge)*p.hitPulse*.52);
  }
  if(p.blastPulse>.01){
    c+=vec3f(.14,.09,.035)*p.blastPulse*(1.-edge*.32);
  }
  c*=1.-smoothstep(.1,2.12,edge)*(.32-.11*p.night+.15*p.shock+.22*p.suppress+.12*p.aimFocus);
  c+=vec3f((noise(pos.xy+floor(p.time*22.)*vec2f(3.87,17.18))-.5)*(.028+.014*p.shock));
  c=min(c*1.012,vec3f(1.));
  return vec4f(max(c,vec3f(.013,.019,.021)),1.);
}`;

export function gpuFilm(container,source){
  const out=document.createElement('canvas');
  out.style.pointerEvents='none';
  const params=new Float32Array(16);
  let device,ctx,compute,render,sampler,buffer,input,light,groupA,groupB;
  let started=false,closed=false,ready=false,active=false;
  function hide(){
    if(active){out.remove();active=false;}
    delete container.dataset.postfx;
  }
  function stop(error){
    if(closed)return;
    closed=true;ready=false;hide();
    if(error)console.warn('WebGPU compositor unavailable',error.message);
    ctx?.unconfigure();device?.destroy();
  }
  async function start(){
    const adapter=await navigator.gpu.requestAdapter();
    if(!adapter||closed)return;
    if(adapter.info?.isFallbackAdapter||adapter.info?.architecture==='swiftshader'||adapter.isFallbackAdapter)return;
    const dev=await adapter.requestDevice();
    if(closed){dev.destroy();return;}
    device=dev;
    dev.lost.then(info=>stop(info));
    dev.addEventListener('uncapturederror',e=>stop(e.error));
    ctx=out.getContext('webgpu');
    if(!ctx)return stop();
    const format=navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({device,format,alphaMode:'opaque'});
    const module=dev.createShaderModule({code:filmWGSL});
    [compute,render]=await Promise.all([
      dev.createComputePipelineAsync({layout:'auto',compute:{module:dev.createShaderModule({code:glowWGSL}),entryPoint:'glow'}}),
      dev.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vert'},fragment:{module,entryPoint:'frag',targets:[{format}]}})
    ]);
    if(closed)return;
    sampler=dev.createSampler({minFilter:'linear',magFilter:'linear'});
    buffer=dev.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    ready=true;
  }
  function allocate(w,h){
    if(w>device.limits.maxTextureDimension2D||h>device.limits.maxTextureDimension2D)throw Error('Display too large');
    input?.destroy();light?.destroy();
    out.width=w;out.height=h;
    const U=GPUTextureUsage;
    input=device.createTexture({size:[w,h],format:'rgba8unorm',usage:U.COPY_DST|U.TEXTURE_BINDING|U.RENDER_ATTACHMENT});
    light=device.createTexture({size:[Math.ceil(w/4),Math.ceil(h/4)],format:'rgba8unorm',usage:U.STORAGE_BINDING|U.TEXTURE_BINDING});
    const bind=(pipeline,resources)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:resources.map((resource,binding)=>({resource,binding}))});
    const textures=[input.createView(),light.createView(),sampler];
    groupA=bind(compute,textures);groupB=bind(render,[...textures,{buffer}]);
  }
  return {dispose:stop,draw(s,lite,quality,sunScreen=null){
    if(closed)return false;
    if(lite){
      hide();
      if(input){input.destroy();light.destroy();input=light=groupA=groupB=null;out.width=out.height=1;}
      return false;
    }
    if(!started){
      started=true;
      if(navigator.gpu&&new URLSearchParams(location.search).get('gpu')!=='off')start().catch(stop);
    }
    if(!ready)return false;
    try{
      const {width:w,height:h}=source;
      if(!input||w!==out.width||h!==out.height)allocate(w,h);
      const b=sceneBeats(s),calm=s.reducedMotion;
      const low=!calm&&s.health>0&&s.health<40?(.5+.5*Math.sin(s.time*5.2))*(1-s.health/40):0;
      const hitAge=s.time-(s.lastHit??-10);
      const hitPulse=(!calm&&hitAge>=0&&hitAge<.42)?Math.pow(1-hitAge/.42,1.45):0;
      const nmAge=s.time-(s.lastNearMissAt??-10);
      const suppress=(!calm&&nmAge>=0&&nmAge<.72)?Math.pow(1-nmAge/.72,1.6):0;
      const aimFocus=s.aim??0;
      const lb=s.blasts?.at(-1),bAge=lb?s.time-lb.at:9;
      const bDur=lb?.heavy?.66:.42;
      const blastPulse=(!calm&&bAge>=0&&bAge<bDur)?Math.pow(1-bAge/bDur,1.4)*(lb?.heavy?1.25:1):0;
      params.set([w,h,calm?0:s.time,+!!s.night,calm?0:b.wet,calm?0:b.shock,calm?0:b.flash,quality==='auto'?.12:.22,low,hitPulse,suppress,aimFocus,sunScreen?sunScreen.x:.5,sunScreen?sunScreen.yGPU:.5,(!calm&&sunScreen)?sunScreen.vis:0,blastPulse]);
      const q=device.queue;
      q.writeBuffer(buffer,0,params);
      q.copyExternalImageToTexture({source},{texture:input},[w,h]);
      const encoder=device.createCommandEncoder();
      const a=encoder.beginComputePass();
      a.setPipeline(compute);a.setBindGroup(0,groupA);a.dispatchWorkgroups(Math.ceil(w/32),Math.ceil(h/32));a.end();
      const f=encoder.beginRenderPass({colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'}]});
      f.setPipeline(render);f.setBindGroup(0,groupB);f.draw(3);f.end();
      q.submit([encoder.finish()]);
      if(!active){container.append(out);container.dataset.postfx='webgpu';active=true;}
      return true;
    }catch(error){stop(error);return false;}
  }};
}
