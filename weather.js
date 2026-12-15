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
  let n=0,lite=false,ultra=false;
  function puff(x,y,z,w,h,a,r,g,b,opacity,kind=0){
    if(n>=capacity||opacity<.007)return;
    loc.setXYZW(n,-x,y,z,w);form.setXYZ(n,h,a,kind);tint.setXYZW(n,r,g,b,opacity);n++;
  }
  const plumes=[[-15.35,10.1,1.26,1],[-22,36,2,.77],[10,50,2.38,.87],[27,39.5,2.0,.70],[16.4,25.4,1.02,.79],[-37,17,.62,1.12]];
  const steps=[];
  function stepSpray(person,index,camera){
    if(person.z>3||person.z< -15||person.pace<.14||person.y>.35||
       (camera.position.x+person.x)**2+(camera.position.z-person.z)**2>17**2)return;
    steps.push(person);
  }
  function update(s){
    n=0;const t=s.time,night=s.night,dim=night?.59:1,calm=s.reducedMotion;
    accents.update(s,lite,ultra);
    const count=lite?9:ultra?21:15;
    for(let j=0;j<plumes.length;j++){
      const [x,z,h,size]=plumes[j],y=ground(x,z)+h;
      const speed=.088+.005*j;
      for(let i=0;i<count;i++){
        const u=frac(t*speed+i/count+.17*j),bend=u*u*(9+5*size);
        const w=(1.48+7.4*u)*size;
        const lum=(.098+.18*u+.028*Math.sin(i*12.7))*dim;
        const alpha=(j===0?.82:.64)*(1-u*u)*Math.min(1,10*u)*(lite?1.27:1);
        puff(x+bend+Math.sin(t*.48+u*12)*w*.14,y+u*14*size,z+Math.cos(i)*u*.95,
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
    for(const cue of sceneBeats(s).live){
      const {x,z,age:a,water,size:k}=cue;
      const base=water?waveHeight(x,z,t):cue.y;
      const brightness=night?.59:1;
      // Low rolling front, then separate columns of dirt reaching different heights.
      for(let i=0;i<(lite?5:10);i++){
        const angle=i*2.39996,d=k*(.18+Math.sqrt(a)*1.39);
        const drift=a*(.44+hash(i)*.48),w=k*(1+Math.sqrt(a)*2.52);
        const shade=brightness*(water?.89:.29+.21*hash(i)+.045*a);
        const opacity=water?.47*Math.max(0,1-a/2.4):.52*Math.max(0,1-a/8.5)**2;
        puff(x+d*Math.cos(angle)+drift,base+.15+a*(water?.17:.41),z+d*Math.sin(angle),
          w,w*(.42+.24*hash(i+18)),.08*Math.sin(angle+t),shade,shade*(water?1.04:.93),
          shade*(water?1.09:.84),opacity,4+i*.019);
      }
      if(a>3.6)continue;
      for(let i=0;i<(lite?7:13);i++){
        const u=a-i*.009;
        if(u<0)continue;
        const v=hash(i+29),q=i*2.39996,force=1-Math.exp(-u*4.7);
        const rise=(1.85+5.12*v)*k*force;
        const h=water?rise*Math.max(.04,1-u*u*.33):rise*(1-.095*u);
        const spread=(1.28+.92*hash(i+72))*force*k;
        const cx=x+Math.sin(q)*spread+u*u*.33,cz=z+Math.cos(q)*spread;
        const grey=brightness*(water?.82+.13*v:.104+.18*v+.08*u);
        const opacity=(water?.88:.96)*Math.max(0,1-u/(water?1.62:3.5))**1.6;
        const angle=-Math.sin(q)*.47/(1+u);
        puff(cx,base+h*.50,cz,k*(.51+u*1.68),h*1.49+.4,angle,grey,grey*(water?1.07:.92),
          grey*(water?1.12:.81),opacity,3.4+i*.014);
        puff(cx+.33*k*Math.sin(q),base+h*.89,cz,k*(.5+u*2.4),k*(1+u*1.81),q+u*.48,
          grey*1.1,grey*1.04,grey,opacity*.87,3.6+i*.015);
      }
      if(!water&&a<.52){
        const heat=Math.exp(-7.5*a)*(calm?.23:1);
        puff(x,base+.96*k,z,8*k,5*k,0,1,.54,.19,.95*heat,2);
        for(let i=0;i<5;i++)puff(x+.71*Math.cos(i*4),base+.68+.21*i,z-.63,1.5*k,2.8*k,.51*Math.sin(i),1,.48,.105,heat,1);
      }
      if(a<2.2)for(let i=0;i<(lite?39:clods.length);i++){
        const d=clods[i],y=a*(d.lift-7.62*a);
        if(y<0)continue;
        const w=d.w*k,shade=water?.93*brightness:.071+.086*hash(i+133);
        puff(x+d.vx*a*k,base+y*k,z+d.vz*a*k,w,w*(water?2.49:1.71),d.angle+t*6,
          shade,shade*.96,shade*.91,Math.min(.91,y*5),2);
      }
    }
    // Use the same phase as the feet. Moving legs leave two little wakes.
    for(const a of steps){
      const u=frac((a.phase+1.57)/Math.PI);
      const side=Math.floor((a.phase+1.57)/Math.PI)%2?1:-1;
      const x=a.x+Math.cos(a.yaw)*side*.16,z=a.z-Math.sin(a.yaw)*side*.16;
      const bed=Math.max(a.y,waveHeight(x,z,t)),foam=night?.4:.88;
      const strength=(1-u)*a.pace;
      for(let i=0;i<(lite?2:5);i++){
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
    if(!lite){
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
        for(let i=0;i<(ultra?38:16);i++){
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
      for(const b of sceneBeats(s).live){
        if(b.age>1.5)continue;
        const a=b.age,r=b.size*(.48+5*Math.sqrt(a)),fade=(1-a/1.5)**2;
        for(let i=0;i<(ultra?60:28);i++){
          const angle=i*2.39996,x=b.x+r*Math.cos(angle),z=b.z+r*Math.sin(angle);
          const y=b.water?waveHeight(x,z,t):ground(x,z);
          const c=b.water?.94:.54;
          puff(x,y+.11,z,.48+r*.13,.16+.39*a,.07*Math.sin(i),c*dim,c*(b.water?1.02:.82)*dim,c*(b.water?1.05:.65)*dim,fade*(b.water?.76:.48),3.72+i*.02);
        }
      }
      // Drifting coastal ash & ember flecks around the player's local volume.
      for(let i=0;i<24;i++){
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
      // Red/amber marking flare smoke for active naval barrage.
      if(s.barrage&&!calm){
        const ba=t-s.barrage.calledAt;
        if(ba>=0&&ba<2.4){
          const fade=Math.min(1,ba*4)*Math.max(0,1-ba/2.4);
          puff(s.barrage.x,s.barrage.y+.25,s.barrage.z,2.4,1.6,t,1,.36,.12,.55*fade,1);
          for(let i=0;i<12;i++){
            const mu=frac(t*.62+i/12);
            puff(s.barrage.x+Math.sin(t*2+i)*.45+mu*1.4,s.barrage.y+.3+mu*5.2,s.barrage.z+Math.cos(i*2.4)*.45,
              .9+mu*2.2,1.1+mu*2.5,t*.4+i,1,.34*dim,.14*dim,(1-mu)*Math.min(1,mu*6)*.72*fade,3.1+i*.04);
          }
        }
      }
      // Ballistic blast clods & water plumes from detonated Mk II frags and naval barrage shells.
      for(const b of s.blasts??[]){
        const age=t-b.at,life=b.heavy?2.1:1.45,sc=b.heavy?1.65:1;
        if(age<0||age>life)continue;
        const lifeFade=1-age/life,by0=b.y??ground(b.x,b.z);
        const cnt=b.heavy?(ultra?36:22):(ultra?24:14);
        for(let i=0;i<cnt;i++){
          const ang=i*2.39996+b.at*5,hSpeed=(2.2+(i%5)*1.15)*sc,v0=(5.8+(i%4)*1.5)*sc;
          const cx=b.x+Math.cos(ang)*hSpeed*age,cz=b.z+Math.sin(ang)*hSpeed*age;
          const cy=Math.max(by0-.15,by0+v0*age-4.9*age*age);
          const c=b.water?(.86+.08*(i%2)):(.28+.18*(i%3));
          puff(cx,cy,cz,(b.water?.38:.24)*sc,(b.water?.52:.26)*sc,age*8+i,
            c*dim,c*(b.water?.96:.78)*dim,c*(b.water?1.04:.62)*dim,lifeFade*(b.water?.68:.78),b.water?0:2);
        }
      }
    }
    steps.length=0;
    geo.instanceCount=n;
    for(const a of [loc,form,tint])a.needsUpdate=true;
  }
  return {update,stepSpray,quality:q=>{lite=q==='fast';ultra=q==='ultra';},dispose(){accents.dispose();scene.remove(batch);geo.dispose();grit.dispose();mat.dispose();}};
}
