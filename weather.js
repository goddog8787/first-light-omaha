import * as T from './vendor/three.module.min.js';
import {splashes,waveHeight} from './crossing.js';
import {ground} from './terrain.js';

const frac=v=>v-Math.floor(v);
const hash=i=>frac(Math.sin(i*12.793+1.63)*35356.82);
const drops=Array.from({length:140},(_,i)=>{
  const angle=hash(i)*6.283,r=.6+hash(i+27)*3.4;
  return {dx:r*Math.cos(angle),dz:r*Math.sin(angle),v:4+hash(i+52)*9,delay:hash(i+243)*.21};
});

// One pooled, camera-facing batch for spray, wind-bent smoke, embers and dust.
export function createWeather(scene,cloud){
  const capacity=360,geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1);
  geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);
  const attr=(name,n)=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(n*capacity),n).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);return a;
  };
  const loc=attr('centerSize',4),form=attr('heightAngle',3),tint=attr('tone',4);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{smudge:{value:cloud}},
    vertexShader:`
      attribute vec4 centerSize,tone;attribute vec3 heightAngle;
      varying vec2 uvP;varying vec4 shade;varying float kind;
      void main(){
        float a=heightAngle.y;vec2 offset=position.xy*vec2(centerSize.w,heightAngle.x);
        vec4 eye=viewMatrix*vec4(centerSize.xyz,1.);
        eye.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*offset;
        shade=tone;shade.a*=smoothstep(.6,2.7,-eye.z);
        uvP=position.xy+.5;kind=heightAngle.z;gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 uvP;varying vec4 shade;varying float kind;uniform sampler2D smudge;
      void main(){
        vec2 p=uvP*2.-1.;
        float r=dot(p,p);
        if(r>=1.)discard;
        float alpha=1.-r;vec3 rgb=shade.rgb;
        if(kind<.5){
          float n=texture2D(smudge,uvP).a;
          float n2=texture2D(smudge,vec2(1.-uvP.y,uvP.x)).a;
          alpha=alpha*min(1.,(n*.78+n2*.42)*1.85);
          rgb*=1.+.17*p.y-.21*n2;
        }else if(kind<1.5){
          float n=texture2D(smudge,uvP).a;
          alpha*=alpha*min(1.,.36+n*1.4);
          rgb=mix(rgb,vec3(1.,.95,.52),alpha*alpha*.79);
        }
        gl_FragColor=vec4(rgb,alpha*shade.a);
      }`
  });
  const batch=new T.Mesh(geo,mat);batch.name='Sea spray & shoreline atmosphere';
  batch.frustumCulled=false;batch.renderOrder=3;scene.add(batch);
  let n=0,lite=false;
  function puff(x,y,z,w,h,a,r,g,b,opacity,kind=0){
    if(n>=capacity||opacity<.007)return;
    loc.setXYZW(n,-x,y,z,w);form.setXYZ(n,h,a,kind);tint.setXYZW(n,r,g,b,opacity);n++;
  }
  const plumes=[[-15.35,10.1,1.26,1],[-22,36,2,.56],[10,50,2.38,.43],[35,23,1.8,.43]];
  function update(s){
    n=0;const t=s.time,night=s.night,dim=night?.59:1,calm=s.reducedMotion;
    const count=lite?9:15;
    for(let j=0;j<plumes.length;j++){
      const [x,z,h,size]=plumes[j],y=ground(x,z)+h;
      const speed=.115+.01*j;
      for(let i=0;i<count;i++){
        const u=frac(t*speed+i/count+.17*j),bend=u*u*(6+2*size);
        const w=(1.48+6*u)*size;
        const lum=(.098+.18*u+.028*Math.sin(i*12.7))*dim;
        const alpha=(j===0?.72:.44)*(1-u*u)*Math.min(1,10*u)*(lite?1.27:1);
        puff(x+bend+Math.sin(t*.48+u*12)*w*.14,y+u*10*size,z+Math.cos(i)*u*.95,
          w*1.24,w*1.51,t*.25+i*3.13,lum,lum*1.04,lum*1.11,alpha);
      }
      if(j===0){
        const pulse=calm?.89:.91+.075*Math.sin(t*18)+.09*Math.cos(t*8);
        puff(x,y+.23,z-.39,4.8,3.4,0,1,.39,.09,.27*pulse,2);
        for(let i=0;i<10;i++){
          const a=frac(t*(.81+hash(i)*.76)+i*.28),f=Math.sin(Math.PI*a);
          puff(x+.37*Math.sin(i*3.7)+.39*a,y-.33+1.33*a,z-.44+.31*Math.cos(i*1.83),
            .76*(1.12-.44*a),1.61*pulse,-.23+.27*Math.cos(t*3+i),1,.26+.37*(1-a),.043,.90*f,1);
        }
        for(let i=0;i<(lite?8:21);i++){
          const u=frac(t*.51+i*.297);
          puff(x+.64*Math.sin(i*8.8+u*3)+1.85*u*u,y+u*3,z-.49+.58*Math.cos(i),.037,.11,-.45,1,.65,.21,.9*(1-u),2);
        }
      }else{
        const age=frac((t+1.87*j)/(5.68+j*.92))*(5.68+j*.92);
        if(!calm&&age<.29)puff(x,y-.63,z-2.41,2.4,1.61,0,1,.70,.30,.83*(1-age/.29),1);
      }
    }
    // Dust stays below the horizon. No full-screen flashes or damage events.
    for(let j=0;j<4;j++){
      const u=frac(t*.31+j*.295),x=[-7,9,23,-19][j],z=[14,23,31,24][j];
      const h=ground(x,z),alpha=(1-u)**2*Math.min(1,18*u);
      puff(x+1.39*u,h+u*1.6,z,1+u*4,.67+u*3,-.51,.61*dim,.54*dim,.46*dim,.76*alpha);
      puff(x+u*1.7,h+.22,z,1.3+u*5,.54+u,.03,.53*dim,.46*dim,.4*dim,.72*alpha);
    }
    if(s.phase==='boat')for(const {at,x,z} of splashes){
      const age=t-at;
      if(age<0||age>1.92)continue;
      const base=waveHeight(x,z,t),fade=Math.max(0,1-age/1.92);
      const white=night?.61:.96;
      for(let k=0;k<10;k++){
        const u=age-.033*k;
        if(u<=0)continue;
        const height=.3+Math.max(0,u*(13.4-.55*k-8.4*u)),w=.62+1.7*u;
        puff(x+.37*Math.sin(k*3.55)+age*.45,base+height*.44,z+.3*Math.cos(k*3),w,
          height*1.48,-.1+.26*Math.sin(k*2.3),white*.92,white*.97,white,.82*fade);
      }
      puff(x,base+.18,z,1+age*4,.57+age*.25,0,.83*white,.94*white,white,.88*fade);
      for(let i=0;i<(lite?58:140);i++){
        const d=drops[i],u=age-d.delay,y=d.v*u-7.5*u*u;
        if(u<0||y<0)continue;
        puff(x+d.dx*u,base+y,z+d.dz*u,.039+.025*fade,.054+.09*fade,-d.dx*.13,white*.94,white,white,.94*fade,2);
      }
    }
    geo.instanceCount=n;
    for(const a of [loc,form,tint])a.needsUpdate=true;
  }
  return {update,quality:q=>lite=q==='fast',dispose(){scene.remove(batch);geo.dispose();mat.dispose();}};
}
