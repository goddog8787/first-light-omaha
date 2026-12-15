import * as T from './vendor/three.module.min.js';
import {sceneBeats} from './strand-beats.js';

// Sample the resolved, already tone-mapped picture. The HTML HUD remains sharp.
// No second render of the world, depth texture or external assets.
export function createFilm(renderer){
  const scene=new T.Scene(),camera=new T.Camera();
  const uniforms={frame:{value:null},clock:{value:0},size:{value:new T.Vector2()},effect:{value:new T.Vector4()},tuning:{value:new T.Vector2()},combat:{value:new T.Vector4()},sun:{value:new T.Vector3()}};
  const mat=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    varying vec2 v;
    uniform sampler2D frame;
    uniform vec2 size;
    uniform vec4 effect;
    uniform vec2 tuning;
    uniform vec4 combat;
    uniform vec3 sun;
    uniform float clock;
    float hash(vec2 p){return fract(52.982*.999*fract(dot(p,vec2(.06711056,.00583715))));}
    vec3 glowSample(vec2 p){
      vec3 s=texture2D(frame,p).rgb;
      float y=dot(s,vec3(.24,.67,.09));
      float ember=smoothstep(.24,.60,s.r-s.b)*smoothstep(.62,.95,s.r);
      return s*s*max(ember,smoothstep(.76,1.,y));
    }
    void main(){
      vec2 uv=v,st=(uv-.5)*2.;
      float edge=dot(st,st);
      float wet=effect.x,shock=effect.y,night=effect.z;
      float detail=tuning.x,lowPulse=tuning.y;
      float hitPulse=combat.x,suppress=combat.y,aimFocus=combat.z,blastPulse=combat.w;
      float grain=hash(gl_FragCoord.xy+floor(clock*22.)*vec2(3.87,17.18))-.5;
      float glint=0.;
      if(wet>.002&&edge>.09){
        vec2 s=vec2(size.x/size.y,1.)*13.;
        vec2 p=uv*s+vec2(0.,clock*.39);
        vec2 cell=floor(p);
        float seed=hash(cell);
        vec2 d=fract(p)-.24-.51*vec2(hash(cell+14.),hash(cell+26.));
        d.y*=.74;
        float r=.037+.149*seed*seed;
        float m=wet*smoothstep(.09,.53,edge)*(1.-smoothstep(.70,1.,length(d)/r));
        uv+=d/s*m*1.74;
        glint=m*(.38*pow(max(0.,dot(d/r,vec2(-.52,.85))),3.)-.055);
      }
      vec3 c=texture2D(frame,uv).rgb;
      float jolt=max(shock,max(hitPulse*.85,blastPulse*.72));
      if(jolt>.017){
        vec2 push=st*(.00055+.0031*jolt);
        vec3 ghost=(texture2D(frame,uv+push).rgb+texture2D(frame,uv-push*.72).rgb)*.5;
        vec3 chroma=vec3(texture2D(frame,uv+push*1.18).r,c.g,texture2D(frame,uv-push*1.18).b);
        c=mix(c,mix(ghost,chroma,.38),min(.71,jolt*(.34+edge*.45)));
      }else if(detail+aimFocus*.08>.001){
        vec2 px=vec2(.85)/size;
        vec3 mean=(texture2D(frame,uv+px).rgb+texture2D(frame,uv-px).rgb+texture2D(frame,uv+vec2(-px.x,px.y)).rgb+texture2D(frame,uv+vec2(px.x,-px.y)).rgb)*.25;
        c+=clamp((c-mean)*(detail+aimFocus*.08),vec3(-.024),vec3(.024));
      }
      vec2 r1=vec2(6.)/size,r2=vec2(13.)/size;
      vec3 bloom=(glowSample(uv+r1)+glowSample(uv-r1)+glowSample(uv+vec2(-r1.x,r1.y))+glowSample(uv+vec2(r1.x,-r1.y))
        +glowSample(uv+r2)+glowSample(uv-r2)+glowSample(uv+vec2(-r2.x,r2.y))+glowSample(uv+vec2(r2.x,-r2.y)))*.125;
      float l=dot(c,vec3(.24,.67,.09));
      float heat=smoothstep(.19,.58,c.r-c.b)*smoothstep(.62,.99,c.r);
      // Keep more of the film stock's colour: 15% average saturation read as grey.
      float silver=clamp(.70+.16*night-.27*shock-.16*suppress-.12*hitPulse+.21*heat,.2,1.);
      c=mix(vec3(l),c,silver);
      // A gentle film S-curve keeps the print from reading flat at either end,
      // then saturation restores what the curve compresses.
      vec3 key=clamp(c,0.,1.);
      vec3 curve=key*key*(3.-2.*key);
      c=mix(c,curve,.148);
      float chromaL=dot(c,vec3(.24,.67,.09));
      c=mix(vec3(chromaL),c,1.10);
      // Hold cool detail in the shadows and pale warm detail in the sky.
      // Pivot raised off .38: the old line sat on the beach's mid-tones and sank them.
      // Night prints crushed 6% of the frame to black, eating helmet and webbing
      // shapes. Lift the night floor and ease the night slope a touch.
      c=(c-.335)*mix(1.13,1.038,night)+mix(.35,.363,night);
      c+=mix(vec3(.012,.034,.039),vec3(.030,.020,-.012),smoothstep(.12,.76,l));
      c+=night*vec3(.012,.022,.033);
      c+=bloom*(1.-clamp(c,0.,1.))*(.30+.24*night);
      if(sun.z>.01){
        vec2 toSun=sun.xy-uv;
        float sunDist=length(toSun*vec2(size.x/max(1.,size.y),1.));
        vec3 shaft=vec3(0.);
        for(int i=1;i<=5;i++){
          float f=float(i)*.135;
          vec3 sp=texture2D(frame,clamp(uv+toSun*f,vec2(.002),vec2(.998))).rgb;
          float sy=dot(sp,vec3(.24,.67,.09));
          shaft+=sp*smoothstep(.58,.96,sy)*(1.-f*.85);
        }
        vec3 rayTint=mix(vec3(1.,.80,.50),vec3(.56,.74,1.),night);
        float halo=exp(-sunDist*sunDist*6.5)*.16;
        c+=(shaft*.065+halo)*rayTint*sun.z*(1.-night*.42)*(1.-clamp(c,0.,1.)*.55);
      }
      if(sun.z>.01||blastPulse>.05){
        vec2 hOff=vec2(18./max(1.,size.x),0.);
        vec3 streak=(glowSample(clamp(uv+hOff,vec2(.002),vec2(.998)))+glowSample(clamp(uv-hOff,vec2(.002),vec2(.998))))*.5;
        vec3 stTint=mix(vec3(1.,.78,.44),vec3(.56,.74,1.),night);
        c+=streak*stTint*(.18*sun.z+.26*min(1.,blastPulse));
      }
      c+=glint+effect.w*vec3(.135,.101,.058);
      if(lowPulse>.01){
        c=mix(c,c*vec3(1.12,.72,.68),smoothstep(.45,1.85,edge)*lowPulse*.42);
      }
      if(hitPulse>.01){
        c=mix(c,c*vec3(1.26,.58,.52),smoothstep(.26,1.62,edge)*hitPulse*.52);
      }
      if(blastPulse>.01){
        c+=vec3(.14,.09,.035)*blastPulse*(1.-edge*.32);
      }
      c*=1.-smoothstep(.1,2.12,edge)*(.34-.11*night+.15*shock+.22*suppress+.12*aimFocus);
      c+=grain*(.032+.014*shock);
      // Slight lift at the white end sells sun-bleached surf, then clamp.
      c=min(c*1.012,vec3(1.));
      gl_FragColor=vec4(max(c,vec3(.013,.019,.021)),1.);
    }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);quad.frustumCulled=false;scene.add(quad);
  let frame;
  return {
    draw(s,lite,quality='auto',sunScreen=null){
      const {width:w,height:h}=renderer.domElement;
      if(!w||!h||lite)return;
      if(!frame||w!==frame.image.width||h!==frame.image.height){
        frame?.dispose();frame=new T.FramebufferTexture(w,h);
        frame.minFilter=frame.magFilter=T.LinearFilter;
        uniforms.frame.value=frame;uniforms.size.value.set(w,h);
      }
      const b=sceneBeats(s),calm=s.reducedMotion;
      uniforms.clock.value=calm?0:s.time;
      uniforms.effect.value.set(calm?0:b.wet,calm?0:b.shock,Number(!!s.night),calm?0:b.flash);
      const sharpen=quality==='ultra'?.24:quality==='high'?.18:0;
      const low=!calm&&s.health>0&&s.health<40?(.5+.5*Math.sin(s.time*5.2))*(1-s.health/40):0;
      uniforms.tuning.value.set(sharpen,low);
      const hitAge=s.time-(s.lastHit??-10);
      const hitPulse=(!calm&&hitAge>=0&&hitAge<.42)?Math.pow(1-hitAge/.42,1.45):0;
      const nmAge=s.time-(s.lastNearMissAt??-10);
      const suppress=(!calm&&nmAge>=0&&nmAge<.72)?Math.pow(1-nmAge/.72,1.6):0;
      const aimFocus=s.aim??0;
      const lb=s.blasts?.at(-1),bAge=lb?s.time-lb.at:9;
      const bDur=lb?.heavy?.66:.42;
      const blastPulse=(!calm&&bAge>=0&&bAge<bDur)?Math.pow(1-bAge/bDur,1.4)*(lb?.heavy?1.25:1):0;
      uniforms.combat.value.set(hitPulse,suppress,aimFocus,blastPulse);
      uniforms.sun.value.set(sunScreen?sunScreen.x:.5,sunScreen?sunScreen.yGL:.5,(!calm&&sunScreen)?sunScreen.vis:0);
      renderer.copyFramebufferToTexture(frame);
      const auto=renderer.autoClear;renderer.autoClear=false;
      renderer.render(scene,camera);renderer.autoClear=auto;
    },
    dispose(){frame?.dispose();mat.dispose();quad.geometry.dispose();}
  };
}

