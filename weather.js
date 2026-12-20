import {effects} from './squadron.js';
import {horizon,flight} from './airspace.js';
import {sceneBeats} from './strand-beats.js';
import {bunkers,bunkerStart} from './battlefield.js';
import * as T from './vendor/three.module.min.js';
import {splashes,waveHeight} from './crossing.js';
import {ground} from './terrain.js';

const frac=v=>v-Math.floor(v);
const hash=i=>frac(Math.sin(i*12.793+1.63)*35356.82);
const drops=Array.from({length:140},(_,i)=>{
  const angle=hash(i)*6.283,r=.6+hash(i+27)*3.4;
  return {dx:r*Math.cos(angle),dz:r*Math.sin(angle),v:4+hash(i+52)*9,delay:hash(i+243)*.21};
});

// A small seamless cloud field shared by every smoke, dust and spray card.
function gritMap(){
  const size=128,data=new Uint8Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let value=0;
    for(let grid=4,weight=.505;grid<=64;grid*=2,weight*=.53){
      const a=x*grid/size,b=y*grid/size,i=Math.floor(a),j=Math.floor(b);
      const u=(a-i)**2*(3-2*(a-i)),v=(b-j)**2*(3-2*(b-j));
      const row=k=>hash(i+grid*(k%grid))*(1-u)+hash((i+1)%grid+grid*(k%grid))*u;
      value+=(row(j)*(1-v)+row(j+1)*v)*weight;
    }
    data[x+size*y]=Math.min(255,value*245);
  }
  const m=new T.DataTexture(data,size,size,T.RedFormat);
  m.minFilter=T.LinearMipMapLinearFilter;m.magFilter=T.LinearFilter;m.generateMipmaps=true;
  m.wrapS=m.wrapT=T.RepeatWrapping;m.needsUpdate=true;return m;
}
const clods=Array.from({length:122},(_,i)=>{
  const a=i*2.39996,r=1.8+hash(i+72)*6.9;
  return {vx:Math.cos(a)*r,vz:Math.sin(a)*r,lift:2.7+hash(i+191)*11.5,w:.022+.084*hash(i+71),angle:a};
});

// One pooled, camera-facing batch for spray, wind-bent smoke, embers and dust.
export function createWeather(scene,cloud){
  const grit=gritMap();
  const accents=effects(scene);
  const capacity=1800,geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1);
  geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);
  const attr=(name,n)=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(n*capacity),n).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);return a;
  };
  const loc=attr('centerSize',4),form=attr('heightAngle',3),tint=attr('tone',4);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{smudge:{value:cloud},turbulence:{value:grit}},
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
      varying vec2 uvP;varying vec4 shade;varying float kind;uniform sampler2D smudge,turbulence;
      void main(){
        vec2 p=uvP*2.-1.;
        float r=dot(p,p);
        // A rotating four-sided fleck for paper or broken roof tile.
        if(kind<-.5){gl_FragColor=shade;return;}
        if(r>=1.)discard;
        float alpha=1.-r;vec3 rgb=shade.rgb;
        if(kind>2.5){
          vec2 offset=vec2(fract(kind*12.7),fract(kind*47.53));
          float field=texture2D(turbulence,uvP*.96+offset).r;
          float fine=texture2D(turbulence,uvP*3.7-offset).r;
          float density=field+.37*(fine-.5);
          alpha=smoothstep(.20,.79,density+.32-.84*r);
          rgb*=.63+.49*density+.17*p.y+.14*p.x;
        }else if(kind<.5){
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
  let n=0,lite=false,ultra=false,view=null,hx=1,hy=1,pressure=0;
  function puff(x,y,z,w,h,a,r,g,b,opacity,kind=0){
    if(n>=capacity||opacity<.007)return;
    // These quads are expanded entirely in view XY. Cull their bounding
    // circle before writing the instance, even during a rapid camera turn.
    if(view){
      const depth=x*view[2]-y*view[6]-z*view[10]-view[14];
      if(depth<=.6)return;
      const radius=.51*Math.max(w,h);
      const sy=-x*view[1]+y*view[5]+z*view[9]+view[13];
      if(Math.abs(sy)>depth*hy+radius)return;
      const sx=-x*view[0]+y*view[4]+z*view[8]+view[12];
      if(Math.abs(sx)>depth*hx+radius)return;
      if(pressure&&kind===2&&w<depth*(pressure>1?.0036:.0021))return;
    }
    loc.setXYZW(n,-x,y,z,w);form.setXYZ(n,h,a,kind);tint.setXYZW(n,r,g,b,opacity);n++;
  }
  const lampPoint=new T.Vector3();
  function navigationLight(ship,x,y,z,size,r,g,b,brightness){
    lampPoint.set(x,y,z).applyMatrix4(ship.matrixWorld);
    puff(-lampPoint.x,lampPoint.y,lampPoint.z,size,size,0,r,g,b,brightness,2);
    puff(-lampPoint.x,lampPoint.y,lampPoint.z,size*2.8,size*2.8,0,r,g,b,brightness*.22,2);
  }
  function fieldEffects(s,t,thin,calm,light){
    const {motorPool,ruin,packs}=scene.userData;
    if(motorPool&&(s.x-30)**2+(s.z-24)**2<52*52){
      if(light>0)for(const p of motorPool.lamps){
        // Only the front of each lamp faces the player.
        const dx=s.x-p.x,dz=s.z-p.z;
        const facing=(-.4794*dx+.8776*dz)/Math.max(1,Math.hypot(dx,dz));
        const k=light*Math.min(1,Math.max(0,2.3*facing));
        puff(p.x,p.y,p.z,.27,.27,0,1,.91,.64,k,2);
        puff(p.x,p.y,p.z,.86,.86,0,1,.67,.28,k*.34,2);
      }
      const count=thin?7:10;
      for(let j=0;j<2;j++){
        const p=motorPool.pipes[j];
        for(let i=0;i<count;i++){
          // Keep the exhaust above wet sand long enough to read from the ramp.
          const u=frac(t*.42+i/count+.28*j),size=.38+1.30*u;
          const pulse=.85+.15*Math.sin(7*t-16*u+j);
          puff(p.x-.93*u+.09*Math.sin(i+t*2)*u,p.y+.53*u+1.38*u*u,p.z-2.58*u,
            size,size*1.16,t*.18+i,.087,.097,.102,pulse*(1-u*u)*.67,3.84+i*.019);
        }
      }
    }
    if(ruin&&(s.x-22.25)**2+(s.z-48)**2<68*68){
      const age=(t+5)%11,p=ruin.window,q=ruin.roof;
      for(let i=0;i<(thin?6:9);i++){
        const u=(age-i*(thin?.58:.38))/4.8;
        if(u<=0||u>=1)continue;
        const size=.76+u*1.80;
        puff(p.x+u*u*1.76,p.y+3.5*u,p.z-1.64*u,size,size*1.2,u+i,
          .095,.091,.085,.74*Math.sin(Math.PI*Math.pow(u,.72)),3.57+i*.023);
      }
      if(age>2&&age<4.9){
        for(let j=0;j<(thin||calm?4:7);j++){
          const a=age-2-j*.127;
          if(a<0||a>1.8)continue;
          const dx=(hash(j+8)-.5)*.64;
          if(a<.795)puff(q.x+dx+.21*a,q.y-.14*a-4.9*a*a,q.z-.44*a,
            .21,.124,8*a+j,.25,.14,.068,.98,-1);
          const u=a/1.8,w=.44+1.04*u;
          puff(q.x+dx+.54*u,q.y-2.65*u,q.z-.38*u,w,w*1.4,u+j,
            .78,.69,.55,.51*Math.sin(Math.PI*u),3.36+j*.023);
        }
      }
    }
    if(packs)for(const p of packs){
      const age=t-p.at;
      if(age<0||age>4.1)continue;
      for(let j=0;j<(thin||calm?12:18);j++){
        const a=age-.026*j;
        if(a<0)continue;
        const u=a/(2.64+.98*hash(j+1));
        if(u>=1)continue;
        const angle=j*2.4,k=u*(4.1+1.9*hash(j+3)),spin=5*a+j;
        puff(p.x+k*Math.cos(angle)+u*u,p.y+.34*(1-u)+u*(1-u)*(7+4*hash(j+11)),
          p.z+k*Math.sin(angle),.30+.08*hash(j+5),.072+.18*Math.abs(Math.sin(spin)),spin,
          1.,.93,.78,Math.min(.96,5*(1-u)),-1);
      }
    }
  }
  const plumes=[[-15.35,10.1,1.26,1],[-22,36,2,.77],[10,50,2.38,.87],[27,39.5,2.0,.70],[16.4,25.4,1.02,.79],[-37,17,.62,1.12]];
  const steps=[];
  function stepSpray(person,index,camera){
    if(person.z>3||person.z< -15||person.pace<.14||person.y>.35||
       (camera.position.x+person.x)**2+(camera.position.z-person.z)**2>17**2)return;
    steps.push(person);
  }
  function update(s,camera,level=0){
    // lookAt changes orientation before the next renderer pass. Cull against this frame.
    camera?.updateMatrixWorld?.();
    view=camera?.matrixWorldInverse.elements;
    if(view){hx=1/camera.projectionMatrix.elements[0];hy=1/camera.projectionMatrix.elements[5];}
    pressure=lite?2:level;
    const lean=pressure>0,thin=pressure>1;
    n=0;const t=s.time,night=s.night,dim=night?.59:1,calm=s.reducedMotion;
    accents.update(s,lite,ultra,pressure);
    // Share culling, textures and the existing weather draw with both props.
    const ship=scene.userData.landingShip,light=ship?.userData.lights;
    if(light>0){
      ship.updateMatrixWorld();
      navigationLight(ship,5.88,4.48,-12.6,.96,1,.06,.02,light);
      navigationLight(ship,-5.61,4.48,-13.1,.96,.04,1,.49,light);
      navigationLight(ship,0,11.22,-13.66,1.15,1,.86,.57,light*(calm?.85:.4+.6*Math.pow(.5+.5*Math.sin(t*2.2),4)));
    }
    fieldEffects(s,t,thin,calm,light??(night?1:0));
    const motor=scene.userData.fighterEngine;
    if(motor&&(s.x-motor.x)**2+(s.z-motor.z)**2<90*90){
      const {x,y,z}=motor,billows=thin?7:10;
      for(let i=0;i<billows;i++){
        const u=frac(i/billows+t*.18),w=.72+1.65*u,lum=(.053+.13*u)*dim;
        puff(x+u*u*2.8+.12*Math.sin(8*u+t),y+u*4.6,z+.3*u,w,w*1.31,i+t*.29,
          lum,lum,lum*1.07,Math.min(1,13*u)*.66*(1-u*u),3.2+.021*i);
      }
      const flicker=calm?.4:.68+.25*Math.sin(14*t)+.07*Math.cos(23*t);
      puff(x,y+.09,z,.64,.64*flicker+.24,-.3,1,.37,.04,flicker,1);
      // A short, warm burst with a two-pixel floor at normal beach distances.
      const ember=Math.min(.17,Math.max(.085,.005*Math.hypot(s.x-x,s.z-z)));
      for(let i=0;i<(thin||calm?4:7);i++){
        const u=((t+1.53-.066*i)%2.42)/1.05;
        if(u>=1)continue;
        const px=x+u*(.65+.94*hash(i+5)),py=y+.12+u*(2.65+.86*hash(i))-1.4*u*u;
        const pz=z+u*(hash(i+13)-.5)*1.55,alpha=(1-u*u)*(calm?.8:1);
        puff(px,py,pz,ember*2.7,ember*2.7,0,1,.20,.016,alpha*.44,2);
        puff(px,py,pz,ember,ember*1.7,-.42,1,.72,.17,alpha,2);
      }
    }
    const count=lite?9:ultra?21:15;
    for(let j=0;j<plumes.length;j++){
      const [x,z,h,size]=plumes[j],y=ground(x,z)+h;
      const speed=.088+.005*j;
      const drift=6+5*hash(j+23),eddy=hash(j+52)*6.28;
      const distant=thin&&(s.x-x)**2+(s.z-z)**2>34*34;
      for(let i=0;i<count;i++){
        if(distant&&i%2)continue;
        const u=frac(t*speed+i/count+.17*j),bend=u*u*(drift+4*size);
        const curl=Math.sin(eddy+t*.39-u*9);
        const w=(1.48+7.4*u)*size*(1+.15*curl);
        const lum=(.098+.18*u+.028*Math.sin(i*12.7))*dim;
        const alpha=(j===0?.82:.64)*(1-u*u)*Math.min(1,10*u)*(lite?1.27:1)*(distant?1.46:1);
        puff(x+bend+curl*w*.28,y+u*(12+hash(j+17)*5)*size,z+Math.cos(eddy+i)*u*1.47,
          w*1.24,w*1.51,t*.25+i*3.13,lum,lum*1.04,lum*1.11,alpha,3+i*.017+j*.013);
      }
      if(j===0||j===4){
        const pulse=calm?.89:.91+.075*Math.sin(t*18)+.09*Math.cos(t*8);
        puff(x,y+.23,z-.39,4.8,3.4,0,1,.39,.09,.27*pulse,2);
        for(let i=0;i<10;i++){
          const a=frac(t*(.81+hash(i)*.76)+i*.28),f=Math.sin(Math.PI*a);
          puff(x+.37*Math.sin(i*3.7)+.39*a,y-.33+1.33*a,z-.44+.31*Math.cos(i*1.83),
            .76*(1.12-.44*a),1.61*pulse,-.23+.27*Math.cos(t*3+i),1,.26+.37*(1-a),.043,.90*f,1);
        }
        for(let i=0;i<(lean?8:21);i++){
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
      for(let i=0;i<(thin?46:lean?82:140);i++){
        const d=drops[i],u=age-d.delay,y=d.v*u-7.5*u*u;
        if(u<0||y<0)continue;
        puff(x+d.dx*u,base+y,z+d.dz*u,.039+.025*fade,.054+.09*fade,-d.dx*.13,white*.94,white,white,.94*fade,2);
      }
    }
    const live=sceneBeats(s).live;
    for(const cue of live){
      const {x,z,age:a,water,size:k}=cue;
      const base=water?waveHeight(x,z,t):cue.y;
      const brightness=night?.59:1;
      const seed=cue.at*4.31,spin=seed%6.283;
      const far=cue.distance>33,spare=thin||far;
      // A fast wave of spray or sand fans out along the surface. The
      // small gaps between lobes make the front break up as it travels.
      if(a<1.36){
        const radius=k*(.37+4.8*Math.sqrt(a)),fade=(1-a/1.36)**2;
        const count=spare?11:ultra?34:21;
        for(let i=0;i<count;i++){
          const angle=i*2.39996+spin,v=hash(i+seed),d=radius*(.84+.27*v);
          const px=x+d*Math.cos(angle),pz=z+d*Math.sin(angle);
          const y=water?waveHeight(px,pz,t):ground(px,pz);
          const c=(water?.88:.42+v*.19)*brightness;
          puff(px,y+.07+.16*a,pz,(spare?.95:.68)+radius*.23,.16+(.48+.27*v)*a,
            .14*Math.sin(i),c,c*(water?1.06:.86),c*(water?1.1:.72),fade*(water?.9:.62),3.72+i*.02);
        }
      }
      // Low rolling front, then separate columns of dirt reaching different heights.
      for(let i=0;i<(spare?4:lean?6:9);i++){
        const angle=i*2.39996+spin,d=k*(.18+Math.sqrt(a)*1.39);
        const drift=a*(.44+hash(i)*.48),w=k*(1+Math.sqrt(a)*2.52);
        const shade=brightness*(water?.89:.29+.21*hash(i)+.045*a);
        const opacity=water?.47*Math.max(0,1-a/2.4):.48*Math.max(0,1-a/8.5)**2;
        if(opacity<.012)break;
        puff(x+d*Math.cos(angle)+drift,base+.15+a*(water?.17:.41),z+d*Math.sin(angle),
          w,w*(.42+.24*hash(i+18)),.08*Math.sin(angle+t),shade,shade*(water?1.04:.93),
          shade*(water?1.09:.84),opacity,4+i*.019);
      }
      if(a>3.6)continue;
      for(let i=0;i<(spare?6:lean?8:11);i++){
        const u=a-i*.009;
        if(u<0)continue;
        const v=hash(i+seed),q=i*2.39996+spin,force=1-Math.exp(-u*(4.1+2.2*v));
        const rise=(1.85+5.12*v)*k*force;
        const h=water?rise*Math.max(.04,1-u*u*.33):rise*(1-.095*u);
        const spread=(.89+1.64*hash(i+seed+72))*force*k;
        const cx=x+Math.sin(q)*spread+u*u*.33+.33*u*Math.sin(q+u),cz=z+Math.cos(q)*spread;
        const grey=brightness*(water?.82+.13*v:.104+.18*v+.08*u);
        const opacity=(water?.88:.96)*Math.max(0,1-u/(water?1.62:3.5))**1.6;
        const angle=-Math.sin(q)*.36/(1+u);
        const inner=water||calm?0:Math.exp(-u*4)*(.28+.65*v);
        puff(cx,base+h*.50,cz,k*(.56+u*1.58),h*1.36+.4,angle,grey+inner,grey*(water?1.07:.92)+inner*.39,
          grey*(water?1.12:.81),opacity,3.4+i*.014);
        puff(cx+.33*k*Math.sin(q),base+h*.89,cz,k*(.5+u*2.4),k*(1+u*1.81),q+u*.48,
          grey*1.1+inner*.52,grey*1.04+inner*.22,grey,opacity*.87,3.6+hash(i+seed)*.6);
      }
      if(!water&&a<.86&&!calm){
        const heat=Math.exp(-9*a);
        puff(x,base+.86*k,z,6.3*k,3.6*k,0,1,.65,.31,.93*heat,2);
        // Staggered incandescent pockets cool from ivory through amber.
        for(let i=0;i<(spare?4:7);i++){
          const v=hash(seed+i),u=a-v*.091;
          if(u<0)continue;
          const f=u/(.36+.37*v);
          if(f>=1)continue;
          const angle=spin+i*2.4,d=k*(.13+Math.sqrt(f)*1.45);
          const r=k*(.33+1.48*Math.sin(Math.PI*Math.sqrt(f)));
          puff(x+Math.sin(angle)*d,base+k*(.35+f*(1.47+v)),z+Math.cos(angle)*d,r,r*1.34,
            angle+u,1-.43*f,.19+.61*(1-f)**3,.035+.33*(1-f)**5,.95*(1-f)**1.4,1);
        }
      }
      const cs=Math.cos(spin),sn=Math.sin(spin);
      if(a<1.9)for(let i=0;i<(spare?32:lean?57:clods.length);i++){
        const d=clods[i],y=a*(d.lift-7.62*a);
        if(y<0)continue;
        const w=d.w*k,shade=water?.93*brightness:.071+.086*hash(i+133);
        const ember=!calm&&!water&&i%5===1?Math.max(0,1-a*1.58):0;
        const dx=d.vx*cs-d.vz*sn,dz=d.vz*cs+d.vx*sn;
        puff(x+dx*a*k,base+y*k,z+dz*a*k,w,w*(water?2.49:1.71+ember*2),d.angle+t*6,
          shade+ember,shade*.96+.57*ember,shade*.91+.14*ember,Math.min(.91,y*5),2);
      }
    }
    // Use the same phase as the feet. Moving legs leave two little wakes.
    for(const a of steps){
      const u=frac((a.phase+1.57)/Math.PI);
      const side=Math.floor((a.phase+1.57)/Math.PI)%2?1:-1;
      const x=a.x+Math.cos(a.yaw)*side*.16,z=a.z-Math.sin(a.yaw)*side*.16;
      const bed=Math.max(a.y,waveHeight(x,z,t)),foam=night?.4:.88;
      const strength=(1-u)*a.pace;
      for(let i=0;i<(thin?2:5);i++){
        const d=(.06+i*.042)*u;
        puff(x+d*side,bed+(.04+.25*Math.sin(u*3.14))*a.pace,z-d*i,
          .11+.16*u,.19+.23*u,.49*side,foam*.88,foam*.95,foam,.71*strength,4.8+i*.1);
      }
    }
    // Warm windborne embers and low, wind-sheared wash. Keep the centre readable.
    const h=horizon(t);
    if(h.age>=0&&h.age<1.94&&s.phase!=='won'){
      const a=h.age,y=ground(h.x,h.z)+4;
      if(!calm&&a<.34)puff(h.x,y,h.z,12,8,0,1,.62,.23,.78*Math.exp(-a*11),1);
      puff(h.x+a,y+1.8*a,h.z,3+4*a,3+3*a,.18,.32*dim,.30*dim,.28*dim,.44*(1-a/1.94),3.3);
    }
    if(!calm&&s.flareAt>0){
      const fa=t-s.flareAt;
      if(fa>=0&&fa<7){
        const fx=s.flareX-fa*.24,fy=4+Math.min(1,fa*2)*8-fa*.41,fz=s.flareZ;
        for(let i=0;i<(lite?3:7);i++){
          const su=frac(t*1.25+i*.19);
          puff(fx+.35*Math.sin(i*4.2+t*3),fy-.25-su*2.4,fz+.25*Math.cos(i*3.1),
            .05,.16,.18*Math.sin(i+t*6),1,.82,.42,(1-su)*(1-fa/7)*.85,2);
          const cu=frac(t*.42+i*.14);
          puff(fx+cu*1.4,fy+.25+cu*2.6,fz+.4*Math.sin(i),.6+cu*1.7,.6+cu*1.9,cu+i,
            .92,.85,.72,(1-cu)*(1-fa/7)*.34,3.1+i*.03);
        }
      }
    }
    if(!thin){
      const aaCycle=flight(t)?3.2:6.8;
      for(let f=0;f<3;f++){
        const period=aaCycle+f*1.37,age=frac((t+f*2.41)/period)*period;
        if(age>5.5)continue;
        const n=Math.floor((t+f*2.41)/period);
        const fx=-36+f*34+14*Math.sin(n*7.3+f),fy=28+14*hash(n*11+f),fz=16+34*hash(n*17+f);
        if(!calm&&age<.18){
          const heat=1-age/.18;
          puff(fx,fy,fz,3.2,3.2,n,1,.62,.22,.9*heat,1);
        }
        const drift=age*.72,fade=Math.max(0,1-age/5.5);
        const lum=(.12+.04*hash(n+f))*dim;
        puff(fx+drift,fy+age*.28,fz,2.8+age*.9,2.4+age*.8,n+age*.15,lum,lum,lum*1.04,.64*fade*Math.min(1,age*8),3.4+f*.1);
      }
      for(const [x,z,height] of plumes){
        if((s.x-x)**2+(s.z-z)**2>65*65)continue;
        const bed=ground(x,z)+height;
        for(let i=0;i<(lean?8:ultra?38:16);i++){
          const v=hash(i+61),u=frac(t*(.36+.34*v)+hash(i+9));
          const spread=(hash(i+71)-.5)*2.11;
          const hot=(1-u)*(.63+.35*Math.sin(t*7+i));
          puff(x+spread+3*u*u+.36*Math.sin(9*u+i),bed+.22+u*(1.25+4.1*v),z+.91*Math.sin(i*2.4+u),
            .026+.047*v,.13+.12*v,-.24-u,1,.46+.37*v,.096,hot,2);
        }
      }
      for(let i=0;i<(ultra?20:9);i++){
        const u=frac(t*.116+hash(i+145)),x=hash(i+33)*108-54+u*8,z=-16+hash(i)*15+u*3;
        const warmFog=night?.85:1.04;
        puff(x,waveHeight(x,z,t)+.27,z,4+u*8,.7+u*1.2,.06,.78*dim*warmFog,.85*dim,.88*dim*(night?1:.90),.155*Math.sin(u*3.14),3.1+hash(i));
      }
      // Drifting coastal ash & ember flecks around the player's local volume.
      for(let i=0;i<(lean?12:24);i++){
        const span=16;
        const wx=s.x+((((hash(i*13+1)*span+t*(.85+.35*hash(i+5))-s.x)%span)+span)%span)-8;
        const wz=s.z+((((hash(i*19+3)*span+Math.sin(t*.7+i)*1.2-s.z)%span)+span)%span)-8;
        const wy=Math.max(ground(wx,wz),0)+.45+((((hash(i*23+7)*4.5+t*(i%5===0?.38:-.18))%4.5)+4.5)%4.5);
        const ember=i%5===0&&!calm;
        const lum=ember?1:(.72+.16*hash(i+11))*dim;
        puff(wx,wy,wz,ember?.038:.044,ember?.055:.034,t*.9+i,lum,ember?.62:lum*1.03,ember?.20:lum*1.07,ember?.72:.26,ember?2:0);
      }
      // Smoldering smoke plumes rising from silenced concrete casemates.
      if(s.defeated){
        for(let bi=0;bi<bunkers.length;bi++){
          const defAt=s.defeated[bunkerStart+bi];
          if(!Number.isFinite(defAt))continue;
          const b=bunkers[bi],bx=b.x,bz=b.z-b.d*.5-.2,by=ground(b.x,b.z)+b.h*.75;
          for(let k=0;k<6;k++){
            const u=frac(t*.22+k/6+bi*.31);
            const lum=(.11+.09*u)*dim;
            puff(bx+u*u*3.2+Math.sin(t+k)*.35,by+u*6.5,bz+Math.cos(k*2)*.35,
              1.1+u*3.2,1.2+u*3.6,t*.3+k,lum,lum*.98,lum*.95,(1-u)*Math.min(1,u*6)*.65,3.2+k*.04);
          }
        }
      }
      // Aircraft wingtip contrails.
      const fl=flight(t);
      if(fl){
        const spd=Math.hypot(fl.vx,fl.vz)||1,rx=-fl.vz/spd,rz=fl.vx/spd;
        for(const side of [-1,1]){
          for(let k=0;k<(ultra?9:6);k++){
            const age=k*.065,wx=fl.x+rx*side*4.6-fl.vx*age,wy=fl.y+fl.bank*side*2.1-fl.vy*age,wz=fl.z+rz*side*4.6-fl.vz*age;
            const fade=(1-k/(ultra?9:6))*.27;
            puff(wx,wy,wz,.42+k*.21,.30+k*.17,0,.88*dim,.93*dim,.98*dim,fade,0);
          }
        }
      }
    }
    // Keep local effects visible when background detail is reduced.
    {
      // Red/amber marking flare smoke for active naval barrage.
      if(s.barrage&&!calm){
        const ba=t-s.barrage.calledAt;
        if(ba>=0&&ba<2.4){
          const fade=Math.min(1,ba*4)*Math.max(0,1-ba/2.4);
          puff(s.barrage.x,s.barrage.y+.25,s.barrage.z,2.4,1.6,t,1,.36,.12,.55*fade,1);
          for(let i=0;i<(thin?4:12);i++){
            const mu=frac(t*.62+i/12);
            puff(s.barrage.x+Math.sin(t*2+i)*.45+mu*1.4,s.barrage.y+.3+mu*5.2,s.barrage.z+Math.cos(i*2.4)*.45,
              .9+mu*2.2,1.1+mu*2.5,t*.4+i,1,.34*dim,.14*dim,(1-mu)*Math.min(1,mu*6)*.72*fade,3.1+i*.04);
          }
        }
      }
      // Draw only recorded positions. The wake thins and breaks up as it cools.
      if(!calm)for(const g of s.grenades??[]){
        const tail=g.tail;
        if(!tail)continue;
        for(let i=tail.length-1;i>=0;i-=thin?2:1){
          const p=tail[i],u=(t-p.at)/.26;
          if(u>=1)break;
          const size=.13+.26*u;
          puff(p.x+.06*u*u,p.y+.06+.13*u,p.z,size,size,i,
            1,.78+.16*u,.44+.46*u,(1-u)*.67,0);
        }
        puff(g.x,g.y+.09,g.z,.33,.33,0,1,.60,.19,.58,1);
        const c=g.contact;
        if(c&&t-c.at<.36){
          const u=(t-c.at)/.36;
          puff(c.x,c.y+.13*u,c.z,.35+1.1*u,.16+.42*u,0,
            c.water?.85:.68,c.water?.94:.53,c.water?1:.33,(1-u)*.8,0);
        }
      }
      // Uneven ground skirt, then separated curls of dust or returning foam.
      // Reuse the existing batch and trade particles for detail under load.
      for(const b of s.blasts??[]){
        const wood=b.material==='wood',stone=b.material==='stone',metal=b.material==='metal';
        const loose=!b.water&&!wood&&!stone&&!metal;
        const age=t-b.at,life=b.heavy?2.1:b.water?1.45:loose?2.85:1.95,sc=b.heavy?1.65:1;
        if(age<0||age>life)continue;
        const lifeFade=1-age/life,by0=b.y??ground(b.x,b.z);
        // A spreading front at ground level, followed by staggered lifting fans.
        if(!b.water&&!b.heavy){
          const count=thin?6:lean?9:ultra?22:16;
          for(let j=0;j<count;j++){
            const v=hash(j+b.at),a=j*2.4+b.at,u=age-v*.068;
            if(u<0)continue;
            const rise=1-Math.exp(-u*6),fade=rise*lifeFade**1.42;
            const r=(.28+rise*(1.65+1.6*v)+u*.44)*(loose?1:.68);
            const x=b.x+r*Math.sin(a)+u*u*.18,z=b.z+r*Math.cos(a);
            const y=wood?by0:ground(x,z);
            const k=(stone?.59:wood?.37:metal?.24:.49)*dim;
            const w=(.8+rise*1.4+u*.83)*(loose?1:.79);
            const shade=k*(.74+v*.54),green=shade*(stone||metal?.99:.81),blue=shade*(stone||metal?1:.59);
            puff(x,y+.19+u*(.16+.28*v),z,w,w*(.39+.28*v),a+u*.37,
              shade,green,blue,fade*.96,3.2+j*.051);
            if(!calm&&u<1.32&&j%2===0){
              const h=(.78+v*4.25)*rise*(1-u*.48)*(loose?1:.73);
              puff(b.x+(x-b.x)*.53,by0+h*.54,b.z+(z-b.z)*.53,.48+u*1.57,h*1.62,
                -.49*Math.sin(a),shade*.65,green*.65,blue*.65,Math.min(1,u*21)*(1-u/1.32),3.71+j*.04);
            }
          }
        }
        const lobes=thin||calm?3:lean?5:ultra?11:8;
        for(let i=0;i<lobes;i++){
          const seed=i*2.39996+b.at,offset=hash(i+b.at),u=(age-.085*offset)/life;
          if(u<=0)continue;
          const rise=Math.min(1,u*15),fade=rise*(1-u)**1.45;
          const r=(.14+(.75+offset)*Math.sqrt(u)*(i%2?2:3.55))*sc;
          const x=b.x+r*Math.cos(seed)+u*u*1.28,z=b.z+r*Math.sin(seed);
          if(b.water){
            const h=(.24+(1.9+offset*3.15)*Math.sin(Math.min(1,u*1.23)*Math.PI)**.78)*sc;
            const width=(.84+offset*.51+u*1.84)*sc,tilt=-.38*Math.cos(seed);
            const px=b.x+(x-b.x)*.62,pz=b.z+(z-b.z)*.62;
            puff(px,by0+h*.42,pz,width,h*1.19,tilt,
              .81*dim,.92*dim,dim,.91*fade,3.2+i*.067);
            if(!lean&&!calm){
              puff(px-.38*tilt,by0+h*.85,pz,width*.86,width*.89,seed,
                .91*dim,.96*dim,dim,.88*fade,3.5+i*.046);
              puff(x,by0+.14,z,width*1.45,.26+u*.62,0,.84*dim,.96*dim,dim,.95*fade,0);
            }
          }else{
            const h=(i%2?.38+u*(2+offset*3):.18+u*.57)*sc;
            const w=(.56+Math.sqrt(u)*(2.25+offset))*sc,hot=calm?0:Math.max(0,1-4*u);
            const shade=(i%2?.21:.46)*dim+offset*.12;
            puff(x,by0+h,z,w,w*(i%2?1.3:.58),seed+u*1.15,
              shade+.56*hot,shade*.87+.14*hot,shade*.71,.92*fade,3+i*.053);
          }
        }
        if(calm)continue;
        if(b.water&&!lean)for(let i=0;i<(ultra?60:32);i++){
          const d=drops[i],v=age-d.delay,h=(d.v*v-6.8*v*v)*sc;
          if(v<0||h<0)continue;
          puff(b.x+d.dx*v*sc,by0+h,b.z+d.dz*v*sc,.054*sc,.115*sc,-d.dx*.18,.9*dim,.96*dim,dim,lifeFade,2);
        }
        const cnt=thin?5:lean?9:b.heavy?(ultra?36:22):(ultra?24:14);
        for(let i=0;i<cnt;i++){
          const ang=i*2.39996+b.at*5,hSpeed=(2.2+(i%5)*1.15)*sc,v0=(5.8+(i%4)*1.5)*sc;
          const cx=b.x+Math.cos(ang)*hSpeed*age,cz=b.z+Math.sin(ang)*hSpeed*age;
          const cy=by0+v0*age-4.9*age*age;
          if(cy<by0)continue;
          const c=b.water?(.86+.08*(i%2)):(.22+.14*(i%3));
          if(wood||stone){
            const w=(.045+hash(i)*.052)*sc,c=dim*(.36+hash(i+3)*.37);
            puff(cx,cy,cz,w,w*(wood?4.9:1.38),i+age*13,c,c*(wood?.65:.97),c*(wood?.33:.94),lifeFade,2);
            continue;
          }
          const spark=!b.water&&(metal||i%3===1)&&age<.61;
          const w=(b.water?.18:spark?.078:.135)*sc;
          puff(cx,cy,cz,w,w*(spark?4.1:b.water?1.95:1.42),spark?-.7*Math.cos(ang):age*8+i,
            spark?1:c*dim,spark?.73:c*(b.water?.96:.78)*dim,spark?.28:c*(b.water?1.04:.62)*dim,lifeFade*.93,b.water?0:2);
        }
      }
    }
    steps.length=0;
    geo.instanceCount=n;
    for(const a of [loc,form,tint]){
      a.clearUpdateRanges();
      if(n){a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true;}
    }
  }
  return {update,stepSpray,quality:q=>{lite=q==='fast';ultra=q==='ultra';},dispose(){accents.dispose();scene.remove(batch);geo.dispose();grit.dispose();mat.dispose();}};
}
