import {plume,surfaceCloud,hitSparks,breachRing,bunkerBlasts,aimGlint,fragBlasts} from './glints.js';
import {bunkers,bunkerStart,soldier} from './battlefield.js';
import * as T from './vendor/three.module.min.js';
import {setDressing} from './tripo-models.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';
import {pier,gateZ,structures,sandbagRows,mooringPosts,deckHeight,wirePanels,wireSections,wire} from './harbor-layout.js';
import {beachSurface} from './mission.js';
import {ease} from './crossing.js';
import {flight} from './airspace.js';

function fabric() {
  const c=document.createElement('canvas');c.width=384;c.height=200;
  const g=c.getContext('2d');g.fillStyle='#d0cbb4';g.fillRect(0,0,384,200);
  for(let i=0;i<13;i+=2){g.fillStyle='#944b40';g.fillRect(0,i*200/13,384,200/13+1);}
  const W=157,H=108;g.fillStyle='#3b5260';g.fillRect(0,0,W,H);
  g.fillStyle='#ded9c6';
  for(let j=0;j<6;j++)for(let i=0;i<8;i++){
    const x=(i+.52)*W/8,y=(j+.5)*H/6;g.beginPath();
    for(let n=0;n<10;n++){const a=n*Math.PI/5-Math.PI/2,r=n%2?2:4.6;g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);}g.fill();
  }
  for(let i=0;i<200;i+=2){g.fillStyle='rgba(49,43,36,.055)';g.fillRect(0,i,384,1);}
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}
function weatherMap(){
  const c=document.createElement('canvas');c.width=c.height=160;const g=c.getContext('2d'),im=g.createImageData(160,160);
  let seed=31;for(let y=0;y<160;y++)for(let x=0;x<160;x++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const stain=8*Math.sin(x*.2+Math.cos(y*.07))+7*Math.cos(y*.09+x*.05);
    const val=198+((seed>>>24)-127)*.20+stain-(y%39<2?15:0);
    im.data.set([val,val*.975,val*.919,255],4*(y*160+x));
  }
  g.putImageData(im,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;return t;
}
const coord=(x,y,z)=>new T.Vector3(-x,y,z);
export function createHarbor(scene) {
  const wood=new T.TextureLoader().load(new URL('./assets/wet-deck.webp',import.meta.url).href);
  wood.colorSpace=T.SRGBColorSpace;wood.anisotropy=8;
  const oak=new T.TextureLoader().load(new URL('./assets/quay-oak.webp',import.meta.url).href);
  const grain=new T.TextureLoader().load(new URL('./assets/quay-grain.webp',import.meta.url).href);
  oak.colorSpace=T.SRGBColorSpace;
  for(const map of [oak,grain]){map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;}
  const concrete=weatherMap(),flagTex=fabric();
  const standard=(color,roughness,metalness=0,map=null)=>new T.MeshStandardMaterial({color,roughness,metalness,map});
  const mats={
    plank:standard('#e3e0d5',.68,0,oak),timber:standard('#83765f',.88,0,wood),
    stone:standard('#aaafa1',.92,0,concrete),iron:standard('#424b48',.57,.48),
    rust:standard('#837054',.77,.30,concrete),blue:standard('#596e71',.71,.28),
    canvas:standard('#a49674',.98,0,concrete),rope:standard('#9f8c68',.98),dark:standard('#262f2c',.91),roof:standard('#67797a',.59,.43),
    vermilion:standard('#bb5025',.86),linen:standard('#e1d6b9',.93),
    lamp:new T.MeshBasicMaterial({color:'#ffcf85'}),side:standard('#bfc2b0',.75,0,concrete)
  };
  const masonry={value:0};
  const soot={value:Array.from({length:12},()=>new T.Vector3())},sootCount={value:0};
  // Project run-off in world space to keep stains continuous across separate forms.
  for(const m of [mats.stone,mats.side]){
    m.color.multiplyScalar(.68);
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{masonry,soot,sootCount});
      shader.vertexShader='varying vec3 wall;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nwall=position;');
      shader.fragmentShader='uniform vec3 soot[12]; uniform int sootCount; uniform float masonry;varying vec3 wall;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 wrap=vec2(wall.x+wall.z,wall.y);
        vec3 grit=texture2D(map,wrap*.47).rgb;
        float seep=texture2D(map,wrap*vec2(.85,.071)).r;
        float stain=smoothstep(.31,.60,seep);
        float salt=1.-smoothstep(.05,1.12,wall.y+grit.r*.29);
        float line=1.-smoothstep(.004,.019,abs(fract(wall.y*2.3)-.5));
        diffuseColor.rgb*=grit*(.56+.58*stain)*mix(vec3(1.),vec3(.37,.334,.276),salt);
        diffuseColor.rgb*=1.-.34*line;
        for(int j=0;j<12;j++){
          if(j>=sootCount)break;
          vec3 delta=wall-soot[j];
          float burn=1.-smoothstep(.12,1.84,dot(delta,delta)+.38*grit.g);
          diffuseColor.rgb*=1.-.83*burn;
        }
        if(masonry>.5){
          vec2 face=abs(inverseTransformDirection(normalize(vNormal),viewMatrix).y)>.75?wall.xz:wrap;
          vec3 aggregate=texture2D(map,face*2.63+grit.gb*.052).rgb;
          float pores=smoothstep(.21,.50,aggregate.r);
          diffuseColor.rgb*=mix(vec3(.42,.47,.49),vec3(1.06,1.03,.99),pores);
          diffuseColor.rgb*=.76+.48*texture2D(map,face*vec2(.145,.21)).g;
        }
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        if(masonry>.5){
          vec3 wn=inverseTransformDirection(normal,viewMatrix);
          vec2 plane=abs(wn.y)>.75?wall.xz:wrap;
          vec2 pits=texture2D(map,plane*2.63+grit.gb*.052).rg-vec2(.54,.52);
          vec3 axis=abs(wn.y)>.75?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),wn));
          vec3 micro=axis*pits.x+cross(wn,axis)*(.6*grit.r-.31);
          normal=normalize(normal+mat3(viewMatrix)*micro*.53);
          roughnessFactor=mix(.53,.94,stain);
        }
      `);
    };
  }
  mats.plank.normalMap=grain;mats.plank.normalScale.set(.68,.68);
  mats.plank.customProgramCacheKey=()=>'pier-wet-plank-v1';
  const holes={value:Array.from({length:12},()=>new T.Vector3())},holeCount={value:0};
  let lastMark=null;
  function updateMarks(marks){
    const latest=marks?.at(-1)??null;
    if(lastMark===latest)return;
    lastMark=latest;holeCount.value=sootCount.value=0;
    for(const m of marks??[])if(m.material==='wood'){
      holes.value[holeCount.value++].set(-m.x,m.z,m.r);
    }else if(m.material==='stone'){
      soot.value[sootCount.value++].set(-m.x,m.y+.37,m.z);
    }
  }
  mats.plank.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{holes,holeCount});
    shader.vertexShader='varying vec3 plankWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nplankWorld=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='uniform vec3 holes[12]; uniform int holeCount; varying vec3 plankWorld;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      for(int h=0;h<12;h++){
        if(h>=holeCount)break;
        vec2 delta=(plankWorld.xz-holes[h].xy)/holes[h].z;
        if(dot(delta,delta)>3.6)continue;
        float tooth=fract(sin(floor(plankWorld.z*34.)*76.5)*1421.67);
        float d=length(delta*vec2(.84,1.26))+.31*tooth;
        if(d<.99)discard;
        diffuseColor.rgb*=mix(vec3(.065,.041,.025),vec3(1.),smoothstep(1.07,1.72,d));
        if(d<1.055)diffuseColor.rgb+=vec3(.21,.106,.038)*tooth;
      }
      float wetPatch=smoothstep(-.15,.62,sin(plankWorld.x*1.15+cos(plankWorld.z*.42)*1.8)*cos(plankWorld.z*.63+.35*plankWorld.x));
      roughnessFactor=mix(.76,.32,wetPatch);
    `);
  };
  const capBag=new T.SphereGeometry(1,10,6);
  const box=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,28),ball=new T.SphereGeometry(1,24,14);
  const dressing=setDressing(scene),tankProxy=new T.Group(),bagProxy=new T.Group();
  scene.add(tankProxy,bagProxy);
  const staticParts=new Map(),tankParts=new Map(),bagParts=new Map();let parts=staticParts;
  const o=new T.Object3D(),Y=new T.Vector3(0,1,0);
  function put(proto,mat,at,scale,rot=[0,0,0],align=null){
    const g=proto.index?proto.toNonIndexed():proto.clone();
    if(mat===mats.plank){
      const uv=g.attributes.uv,offset=.17*Math.sin(at.z*9.41),v=(at.z*1.27)%1;
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.5+offset,v+.21*uv.getY(i));
    }
    o.position.copy(at);o.scale.set(...scale);
    if(align)o.quaternion.copy(align);else o.rotation.set(...rot);
    o.updateMatrix();g.applyMatrix4(o.matrix);
    if(!parts.has(mat))parts.set(mat,[]);parts.get(mat).push(g);
  }
  // Keep the authored collision envelope. Recess worn edges inside it.
  function block(mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    if((mat!==mats.stone&&mat!==mats.side)||Math.min(w,h,d)<.09){
      put(box,mat,coord(x,y,z),[w,h,d],[rx,ry,rz]);return;
    }
    const r=Math.min(.12,.24*Math.min(w,h,d));
    const g=new T.BoxGeometry(1,1,1,Math.max(5,Math.ceil(w*3)),5,Math.max(5,Math.ceil(d*3)));
    const p=g.attributes.position,point=new T.Vector3(),core=new T.Vector3();
    const edge=(u,size,n)=>Math.abs(u)>.49999?Math.sign(u)*size*.5:u*(size-2*r)/(1-2/n);
    const {widthSegments:n,depthSegments:m}=g.parameters;
    for(let i=0;i<p.count;i++){
      point.set(edge(p.getX(i),w,n),edge(p.getY(i),h,5),edge(p.getZ(i),d,m));
      core.set(T.MathUtils.clamp(point.x,r-w/2,w/2-r),T.MathUtils.clamp(point.y,r-h/2,h/2-r),T.MathUtils.clamp(point.z,r-d/2,d/2-r));
      const chip=Math.sin(12*point.x+z+53*point.y+16*point.z);
      point.sub(core).setLength(r*(1-.036*(1+chip)-.29*Math.max(0,chip)**9)).add(core);
      p.setXYZ(i,point.x,point.y,point.z);
    }
    g.computeVertexNormals();put(g,mat,coord(x,y,z),[1,1,1],[rx,ry,rz]);g.dispose();
  }
  function cylinder(mat,x,y,z,r,h){put(round,mat,coord(x,y,z),[r,h,r]);}
  function beam(mat,a,b,r,rect=false){
    const v=coord(...a),w=coord(...b),dir=w.clone().sub(v),len=dir.length();
    const align=new T.Quaternion().setFromUnitVectors(Y,dir.normalize());
    put(rect?box:round,mat,v.add(w).multiplyScalar(.5),[r,len,r],[0,0,0],align);
  }
  function cable(a,b,sag,r,mat=mats.rope){
    const A=coord(...a),B=coord(...b),C=A.clone().lerp(B,.5);C.y-=sag;
    const g=new T.TubeGeometry(new T.QuadraticBezierCurve3(A,C,B),22,r,8,false);
    put(g,mat,new T.Vector3(),[1,1,1]);g.dispose();
  }
  const {x:cx,height:D}=pier;
  for(let z=pier.head;z<pier.land-.001;z+=.4){
    const mid=z+.20,width=mid<pier.throat?pier.headWidth:pier.width,h=deckHeight(cx,mid)??0;
    block(mats.plank,cx,h-.071,mid,width,.14,.395,mid>pier.ramp?Math.atan(D/(pier.land-pier.ramp)):0);
  }
  for(let z=-23;z<11;z+=3){
    const half=(z<pier.throat?pier.headWidth:pier.width)*.5;
    block(mats.timber,cx,D-.28,z,half*2+.12,.35,.29);
    for(const s of [-1,1]){
      const x=cx+s*(half-.31);
      cylinder(mats.timber,x,D*.34-.5,z,.205,D+1.44);
      cylinder(mats.iron,x,D-.53,z,.226,.082);
      if(z+3<10)beam(mats.timber,[x,.02,z],[x,D-.28,z+2.7],.19,true);
    }
  }
  // Iron straps, bolt heads and fenders break up the worn boarding at eye level.
  for(let z=-23;z<12;z+=1.6){
    const width=z<pier.throat?pier.headWidth:pier.width,h=deckHeight(cx,z);
    for(const s of [-1,1]){
      for(const inset of [.17,.43]) cylinder(mats.rust,cx+s*(width/2-inset),h+.008,z,.033,.016);
      if(Math.round((z+23)/1.6)%4===0){
        block(mats.iron,cx+s*width*.5,D-.29,z,.09,.45,.26);
        cylinder(mats.timber,cx+s*(width*.5+.19),.47,z,.21,2.15);
      }
    }
  }
  // Eye-level rope turns, iron tie rings and individual fasteners.
  const collar=new T.TorusGeometry(.183,.022,7,26);
  const ring=new T.TorusGeometry(.143,.026,8,26);
  const prev=new Map();
  for(const {x,z,side} of mooringPosts){
    cylinder(mats.iron,x,D+.10,z,.255,.14);cylinder(mats.iron,x,D+.41,z,.165,.58);
    cylinder(mats.rust,x,D+.73,z,.21,.105);
    for(let j=0;j<3;j++)put(collar,mats.rope,coord(x,D+.49+j*.043,z),[1,1,1],[1.57,0,.05*j]);
    put(ring,mats.iron,coord(x,D+.27,z+.19),[1,1,1],[.19,0,0]);
    for(let k=0;k<4;k++)cylinder(mats.rust,x+.216*Math.sin(1.57*k),D+.182,z+.216*Math.cos(1.57*k),.021,.029);
    if(prev.has(side))cable(prev.get(side),[x,D+.67,z],.49,.038);
    prev.set(side,[x,D+.67,z]);
  }
  collar.dispose();ring.dispose();
  // Four alternating cork and canvas sections, lashed to the seaward posts.
  // Each material is merged once with the rest of the static pier.
  const segment=new T.TorusGeometry(.367,.092,8,9,1.22);
  const band=new T.TorusGeometry(.367,.096,8,4,Math.PI/2-1.22);
  const cord=new T.TorusGeometry(.493,.014,5,36);
  for(const {x,z,side} of mooringPosts){
    if(!(side<0&&(z===-17||z===6)||side>0&&z===-6))continue;
    const hook=x+side*.235,y=D+.56;
    cylinder(mats.iron,x,D+.96,z,.042,.51);
    beam(mats.iron,[x,D+1.16,z],[hook,D+1.16,z],.038);
    for(const sign of [-1,1])beam(mats.rope,[hook,D+1.18,z],[hook,y+.29,z+sign*.22],.016);
    for(let k=0;k<4;k++){
      const a=k*Math.PI*.5+.16;
      put(segment,mats.vermilion,coord(hook,y,z),[1,1,1],[0,Math.PI*.5,a]);
      put(band,mats.linen,coord(hook,y,z),[1,1,1],[0,Math.PI*.5,a+1.22]);
      beam(mats.rope,[hook,y+.41*Math.sin(a),z-.41*Math.cos(a)],[hook,y+.50*Math.sin(a),z-.50*Math.cos(a)],.019);
    }
    put(cord,mats.rope,coord(hook,y,z),[1,1,1],[0,Math.PI*.5,0]);
  }
  segment.dispose();band.dispose();cord.dispose();

  // Wind sock at the end of the jetty. Only the fabric moves. The mouth
  // stays pinned to its stays while gusts travel out to the narrow end.
  const pole=cx-pier.width/2-.18,az=8.95,ay=D+4.9;
  cylinder(mats.iron,pole,ay*.5,az,.061,ay);
  cylinder(mats.rust,pole,D+.38,az,.114,.94);
  put(ball,mats.linen,coord(pole,ay,az),[.102,.102,.102]);
  for(const side of [-1,1])beam(mats.rope,[pole,ay,az],[pole+.54,ay+side*.41,az],.016);
  const clothGeo=new T.CylinderGeometry(.41,.175,2.54,10,20,true);
  clothGeo.rotateZ(-Math.PI/2);clothGeo.translate(-1.27,0,0);
  const sleeve=clothGeo.attributes.position,base=sleeve.array.slice();
  const stripe=new T.BufferAttribute(new Float32Array(sleeve.count*3),3);
  const red=new T.Color('#ca5229'),white=new T.Color('#e6dcc6');
  for(let i=0;i<sleeve.count;i++){
    const c=Math.floor((Math.floor(i/11)+.5)/4)%2?white:red;
    stripe.setXYZ(i,c.r,c.g,c.b);
  }
  clothGeo.setAttribute('color',stripe);
  const sock=new T.Mesh(clothGeo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95}));
  sock.position.copy(coord(pole+.54,ay,az));sock.name='Jetty windsock';scene.add(sock);
  let clothTick=-1;
  function gust(s){
    const tick=s.reducedMotion?0:Math.floor(s.time*24);
    if(tick===clothTick)return;
    clothTick=tick;
    const t=tick/24;
    for(let row=0;row<=20;row++){
      const u=row/20,dy=u*(.129*Math.sin(4*t-6*u)-.46*u+.15*Math.cos(1.53*t));
      const dz=u*(.36*Math.sin(t*1.64)+.085*Math.cos(6*t-7*u));
      for(let i=row*11;i<(row+1)*11;i++)sleeve.setXYZ(i,base[i*3],base[i*3+1]+dy,base[i*3+2]+dz);
    }
    sleeve.needsUpdate=true;
  }
  for(const a of structures){
    const y=beachSurface(a.x,a.z);
    if(['car','mortar','sandbags'].includes(a.kind))continue;
    if(a.kind==='wreck'){
      parts=tankParts;
      block(mats.dark,a.x,y+.53,a.z,a.w,1.02,a.d);
      for(const side of [-1,1])for(let j=0;j<5;j++){
        put(ball,mats.iron,coord(a.x+(j-2)*.76,y+.48,a.z+side*1.12),[.43,.44,.21]);
      }
      block(mats.iron,a.x,y+1.09,a.z,3.86,.70,2.1,0,.045,.05);
      put(ball,mats.rust,coord(a.x+.26,y+1.55,a.z),[1.01,.49,.77]);
      beam(mats.iron,[a.x+.55,y+1.65,a.z],[a.x+2.25,y+1.51,a.z-.47],.115);
      parts=staticParts;continue;
    }
    if(a.kind==='casemate'){
      const front=a.z-a.d*.5,top=y+a.h;
      // Deep concrete footing prevents downhill corners from ever hovering on sloped dunes.
      block(mats.stone,a.x,y-.72,a.z,a.w+.26,1.56,a.d+.26);
      block(mats.stone,a.x,y-.72,front-.38,1.88,1.56,1.08);
      // The aperture is recessed behind two projecting cheeks and a chamfered canopy.
      block(mats.stone,a.x,y+a.h*.30,a.z,a.w,a.h*.60,a.d);
      block(mats.stone,a.x,y+a.h*.77,a.z+.38,a.w-.28,a.h*.45,a.d-.78);
      block(mats.dark,a.x,y+a.h*.745,front+.73,a.w*.76,a.h*.29,.095);
      const sill=y+a.h*.745;
      block(mats.stone,a.x,sill*.5+y*.5-.12,front-.38,1.72,sill-y-.24,.94);
      block(mats.iron,a.x,y+a.h*.885,front+.06,a.w*.76,.075,.34);
      for(const side of [-1,1]){
        block(mats.stone,a.x+side*a.w*.438,y+a.h*.75,front+.17,a.w*.124,a.h*.34,.9);
        block(mats.side,a.x+side*a.w*.394,y+a.h*.74,front+.041,.32,a.h*.30,.70,0,side*.37);
      }
      block(mats.stone,a.x,top-.014,a.z,a.w+.43,.38,a.d+.52);
      block(mats.side,a.x,top+.195,a.z,a.w+.22,.10,a.d+.32);
      for(let j=0;j<13;j++){
        const x=a.x+(j/12-.5)*a.w*.88;
        const z=front+.18+.06*Math.cos(j*11);
        const cap=top+.26+Math.sin(j*2.4)*.032;
        put(capBag,mats.timber,coord(x,cap,z),[a.w*.041,.106,.35],[.06,.09*Math.sin(j),.07*Math.cos(j)]);
      }
      for(let j=0;j<6;j++){
        const x=a.x+(j/5-.5)*a.w*.86;
        block(mats.side,x,y+a.h*.39,front-.015,.025,a.h*.42,.025);
      }
      continue;
    }
    if(a.kind==='wall')block(mats.stone,a.x,y-.62,a.z,a.w+.1,1.3,a.d+.1);
    block(a.kind==='hut'?mats.blue:mats.stone,a.x,y+a.h/2,a.z,a.w,a.h,a.d);
    if(a.kind==='wall'){
      const count=Math.ceil(a.w/1.3),span=(a.w+.13)/count;
      for(let i=0;i<count;i++){
        const dx=a.x+(i+.5-count*.5)*span;
        block(mats.side,dx,y+a.h+.06,a.z,span-.012,.15,a.d+.14,0,.004*Math.sin(i),.01*Math.cos(dx));
        for(const sign of [-1,1])for(const up of [.29,.76]){
          put(round,mats.dark,coord(dx,y+a.h*up,a.z+sign*(a.d/2-.009)),[.028,.029,.028],[Math.PI/2,0,0]);
        }
      }
      const chip=new T.DodecahedronGeometry(1,0);
      for(let i=0;i<43;i++){
        const dx=a.x+.49*a.w*Math.sin(i*2.43),dz=a.z-(a.d/2+.1+.28*Math.sin(i*4.7)**6);
        const r=.032+.117*Math.cos(7.2*i)**4;
        put(chip,i%3?mats.stone:mats.side,coord(dx,beachSurface(dx,dz)+.018,dz),[r,r*.62,r*.89],[i,dx,.12*i]);
      }
      chip.dispose();
    }else if(a.kind==='hut'){
      for(const sign of [-1,1]){
        block(mats.roof,a.x+sign*a.w*.27,y+a.h+.44,a.z,a.w*.58,.15,a.d+.5,0,0,-sign*.32);
        for(let j=-5;j<=5;j++)block(mats.iron,a.x+sign*a.w*.27,y+a.h+.55,a.z+j*.51,a.w*.59,.042,.04,0,0,-sign*.32);
      }
      const sideX=a.x-a.w*.5;
      for(let j=-7;j<=7;j++)block(mats.iron,sideX-.013,y+1.6,a.z+j*.359,.039,3.15,.032);
      block(mats.timber,sideX-.051,y+1.15,a.z+1.43,.14,2.28,.98);
      block(mats.dark,sideX-.066,y+2.11,a.z-.71,.11,1.04,1.62);
      block(mats.side,sideX-.14,y+2.11,a.z-.71,.048,.061,1.64);
      block(mats.side,sideX-.14,y+2.11,a.z-.71,.048,1.04,.058);
      for(const dx of [-1.45,.5]){
        block(mats.dark,a.x+dx,y+1.96,a.z-a.d/2-.025,1.15,.88,.1);
        block(mats.side,a.x+dx,y+1.96,a.z-a.d/2-.11,.052,.92,.06);
      }
    }else{
      const front=a.z-a.d/2;
      block(mats.dark,a.x,y+a.h*.75,front-.033,a.w*.76,.46,.12);
      block(mats.stone,a.x,y+a.h+.10,a.z,a.w+.6,.41,a.d+.48);
      for(let j=-2;j<=2;j++)block(mats.stone,a.x+j*a.w*.145,y+a.h*.75,front-.11,.16,.47,.23);
    }
  }
  // Earth-stained courses and uneven shoulders break up the outline of the ridge.
  parts=bagParts;
  const bagSlots=[];
  for(const [cx,cz,rows,height=.82,width=.95] of sandbagRows){
    bagSlots.push({x:cx,z:cz,width,height,depth:rows*.76,yaw:Math.PI/2});
    for(let k=0;k<rows*2-1;k++){
      const upper=k>=rows,j=upper?k-rows:k;
      const x=cx+(j-(rows-1)*.5+(upper?.48:0))*.68,z=cz+.30*(width/.95)*Math.sin(j*.78);
      const sy=height/.82,y=beachSurface(x,z)+(.14+(upper?.23:0))*sy;
      put(ball,mats.canvas,coord(x,y,z),[.45,.177*sy,.29*(width/.95)],[.02,j*.13,.06*Math.sin(k)]);
    }
  }
  parts=staticParts;
  // A lattice cargo derrick gives the pier a distinct silhouette from the water.
  const craneX=26.9,craneZ=-15.5;
  block(mats.stone,craneX,.6,craneZ,3.7,3,4.5);
  cylinder(mats.rust,craneX,2.25,craneZ,1.37,.65);
  cylinder(mats.iron,craneX,2.59,craneZ,1.53,.15);
  const corner=(j,l)=>[craneX+(j%2?1:-1)*(.98-l*.30),2.7+l*5.3,craneZ+(j>1?1:-1)*(.96-l*.33)];
  for(let j=0;j<4;j++){
    beam(mats.rust,corner(j,0),corner(j,1),.205,true);
    const k=[1,3,0,2][j];
    for(let l=0;l<4;l++){
      beam(mats.iron,corner(j,l*.25),corner(k,(l+1)*.25),.081,true);
      beam(mats.rust,corner(j,l*.25),corner(k,l*.25),.113,true);
    }
  }
  block(mats.blue,craneX,8.2,craneZ,2.6,1.05,2.35);
  block(mats.dark,craneX,8.43,craneZ-1.19,1.68,.43,.08);
  const arm=(side,u)=>[craneX-u*6.7,8+u*4,craneZ+(side?1:-1)*(.77-.58*u)-u*2.4];
  for(const side of [0,1]){
    beam(mats.rust,arm(side,0),arm(side,1),.16,true);
    for(let j=0;j<8;j++)beam(mats.iron,arm(side,j/8),arm(1-side,(j+1)/8),.074,true);
  }
  const tip=arm(0,1);
  cable(tip,[tip[0],5.45,tip[2]],.05,.041,mats.iron);
  put(ball,mats.rust,coord(tip[0],5.28,tip[2]),[.23,.29,.23]);
  cable([craneX,10.25,craneZ+.48],tip,.22,.044,mats.iron);
  for(const dx of [-2.65,2.65]){
    block(mats.iron,cx+dx,D+1.70,gateZ,.21,3.5,.27);
    block(mats.rust,cx+dx,D+.12,gateZ,.46,.24,.48);
  }
  block(mats.iron,cx,D+3.48,gateZ,5.65,.24,.34);
  const winchX=18,winchZ=11.8,winchY=deckHeight(winchX,winchZ)+.55;
  block(mats.blue,winchX,winchY-.28,winchZ,.84,.61,.86);
  const wheel=new T.Group();wheel.position.copy(coord(winchX,winchY+.31,winchZ+.35));scene.add(wheel);
  const rim=new T.Mesh(new T.TorusGeometry(.49,.052,12,52),mats.rust);wheel.add(rim);
  for(let i=0;i<5;i++){const spoke=new T.Mesh(box,mats.iron);spoke.scale.set(.038,.92,.052);spoke.rotation.z=Math.PI*i/5;wheel.add(spoke);}
  const gate=new T.Group();gate.position.copy(coord(cx,D,gateZ));scene.add(gate);
  function gateBar(x,y,w,h){const m=new T.Mesh(box,mats.rust);m.scale.set(w,h,.16);m.position.set(x,y,0);m.castShadow=true;gate.add(m);}
  for(let i=-4;i<=4;i++)gateBar(i*.585,.93,.059,1.8);
  for(const y of [.14,.82,1.66])gateBar(0,y,5.45,.116);
  const flagPos=[11.5,beachSurface(11.5,46),46];
  cylinder(mats.iron,flagPos[0],flagPos[1]+2.5,flagPos[2],.078,5);
  cylinder(mats.blue,flagPos[0],flagPos[1]+.27,flagPos[2],.21,.52);
  put(ball,mats.rust,coord(flagPos[0],flagPos[1]+5.03,flagPos[2]),[.13,.13,.13]);
  const flagGeo=new T.PlaneGeometry(2.7,1.39,32,15);
  flagGeo.translate(1.35,-.695,0);
  const flag=new T.Mesh(flagGeo,new T.MeshStandardMaterial({map:flagTex,side:T.DoubleSide,roughness:.95}));
  const cloth=flagGeo.attributes.position,rest=cloth.array.slice();flag.castShadow=true;scene.add(flag);
  // Small lighthouse-style pier lamps and their protective cages.
  for(const z of [-20.5,-8.5,3.6]){
    const edge=cx-(z<pier.throat?pier.headWidth:pier.width)/2-.17;
    cylinder(mats.rust,edge,D+1.15,z,.079,2.33);
    cylinder(mats.iron,edge,D+2.32,z,.19,.10);
    cylinder(mats.lamp,edge,D+2.51,z,.127,.28);
    cylinder(mats.iron,edge,D+2.68,z,.16,.09);
    for(let k=0;k<5;k++){
      const ang=k*Math.PI*2/5;cylinder(mats.iron,edge+.133*Math.cos(ang),D+2.51,z+.133*Math.sin(ang),.011,.30);
    }
  }
  // Support the seaward edge of the ruin on sloping ground.
  const houseY=beachSurface(22.25,48)-.35;
  block(mats.stone,22.25,houseY-.44,48,6.25,.96,4.95,0,2.79);
  const rollers=[];for(const [x,z,r] of [[13.65,17,.73],[12.5,18.8,.51],[24.5,-19.5,.43]]){
    const y=deckHeight(x,z)??beachSurface(x,z);
    for(let l=0;l<4;l++){const ring=new T.TorusGeometry(r-l*.08,.048,8,48);
      put(ring,mats.rope,coord(x,y+.065+l*.035,z),[1,1,1],[Math.PI*.5,0,0]);rollers.push(ring);}
  }
  for(const [batch,parent] of [[staticParts,scene],[tankParts,tankProxy],[bagParts,bagProxy]])for(const [mat,geos] of batch){
    const geom=mergeGeometries(geos);geos.forEach(g=>g.dispose());
    const m=new T.Mesh(geom,mat);m.castShadow=m.receiveShadow=true;parent.add(m);
  }
  rollers.forEach(g=>g.dispose());round.dispose();ball.dispose();capBag.dispose();
  const opening=new T.Group();scene.add(opening);
  for(const opens of [false,true]){
    const parent=opens?opening:scene,proxy=new T.Group();parent.add(proxy);
    for(const section of wireSections){
      if(section.opens!==opens)continue;
      const length=section.to-section.from,steps=Math.ceil(length*2)*24;
      const pts=Array.from({length:steps+1},(_,k)=>{
        const angle=k*Math.PI/12,x=section.from+length*k/steps;
        return coord(x,beachSurface(x,wire.z)+.68+Math.sin(angle)*.43,wire.z+Math.cos(angle)*wire.depth/2);
      });
      const g=new T.BufferGeometry().setFromPoints(pts);
      proxy.add(new T.Line(g,new T.LineBasicMaterial({color:0x464439})));
    }
    dressing.place('wire',wirePanels.filter(p=>p.opens===opens),proxy,parent);
  }
  dressing.place('bags',bagSlots,bagProxy);
  for(const p of structures){
    const key={wreck:'tank',car:'car',mortar:'mortar'}[p.kind];if(!key)continue;
    const turn=key!=='mortar';
    dressing.place(key,[{x:p.x,z:p.z,width:turn?p.d:p.w,depth:turn?p.w:p.d,height:p.h,yaw:turn?Math.PI/2:0}],key==='tank'?tankProxy:null);
  }
  const canvasWind={value:new T.Vector3()};
  dressing.place('tent',[{x:-27,z:24.9,width:5,height:2.7,depth:4.8,yaw:3.24}],null,scene,(mesh,size)=>{
    // The doorway faces local +Z. Use the existing albedo to colour the
    // lantern spill, so the light costs no shadow or extra lighting pass.
    mesh.material.customProgramCacheKey=()=>'aid-station';
    mesh.material.onBeforeCompile=shader=>{
      shader.uniforms.cloth=canvasWind;shader.uniforms.bounds={value:size};
      shader.vertexShader='uniform vec3 cloth,bounds;varying vec3 canvasPt;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        vec3 p=position/bounds;
        float hem=smoothstep(.015,.11,p.y)*(1.-smoothstep(.24,.58,p.y));
        float flap=smoothstep(.24,.38,p.z)*(1.-smoothstep(.19,.38,abs(p.x)));
        float wave=sin(cloth.x*2.4+12.*p.x+5.*p.y)+.3*sin(cloth.x*4.6+17.*p.z);
        canvasPt=p;
        p.z+=cloth.y*wave*hem*(.0015+.009*flap);
        vec3 transformed=p*bounds;
      `);
      shader.fragmentShader='uniform vec3 cloth;varying vec3 canvasPt;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec3 offset=(canvasPt-vec3(0.,.32,.31))*vec3(4.9,2.25,3.1);
        float spill=max(0.,1.-dot(offset,offset));
        totalEmissiveRadiance+=vec3(1.,.42,.085)*cloth.z*spill*spill*(.28+diffuseColor.rgb);
      `);
    };
  });
  // Local anchors in metres, measured on the two scans. Convert once to
  // shore coordinates, independently of draw distance and quality.
  function anchor(p,x,y,z){
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    return {x:p.x-c*x-s*z,y:p.y+y,z:p.z-s*x+c*z};
  }
  const house={x:22.25,z:48,y:houseY,width:8.2,height:6.5,depth:6.6,yaw:2.79};
  dressing.place('house',[house],null,scene,()=>{
    scene.userData.ruin={window:anchor(house,-.24,3.43,2.42),roof:anchor(house,1.53,3.46,2.62)};
  });
  const motor={x:30,z:24,y:beachSurface(30,24)-.085,width:6.4,height:3.1,depth:6,yaw:.5};
  const idle={value:0};
  dressing.place('convoy',[motor],null,scene,(mesh,size)=>{
    scene.userData.motorPool={
      pipes:[anchor(motor,2.82,.80,-2.99),anchor(motor,-2.74,.53,-1.53)],
      lamps:[anchor(motor,1.31,1.42,2.75),anchor(motor,2.46,1.45,2.75),
        anchor(motor,-2.60,1.18,2.37),anchor(motor,-1.615,1.17,2.37)]
    };
    // Keep all tyre contact points fixed. Only vibrate the bodywork.
    mesh.material.customProgramCacheKey=()=>'convoy-idle';
    mesh.material.onBeforeCompile=shader=>{
      shader.uniforms.motorIdle=idle;shader.uniforms.motorSize={value:size};
      shader.vertexShader='uniform float motorIdle;uniform vec3 motorSize;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        vec3 transformed=position;
        float flex=smoothstep(.18,.48,position.y/motorSize.y);
        transformed.y+=motorSize.y*motorIdle*flex;
        transformed.x+=motorSize.x*motorIdle*.21*flex;
      `);
    };
  });
  const contactCloud=surfaceCloud(scene),sparksFx=hitSparks(scene),ringFx=breachRing(scene,beachSurface);
  const blastsFx=bunkerBlasts(scene,bunkers,bunkerStart,beachSurface),glintFx=aimGlint(scene,soldier,beachSurface);
  const fragFx=fragBlasts(scene);
  const fragGeo=new T.SphereGeometry(.078,10,8);fragGeo.scale(.86,1.22,.86);
  const fragMat=new T.MeshStandardMaterial({color:0x4b5642,roughness:.58,metalness:.36});
  const fragSparkGeo=new T.SphereGeometry(.038,6,6);
  const fragSparkMat=new T.MeshBasicMaterial({color:0xffcb74,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const fragMeshes=Array.from({length:4},()=>{
    const g=new T.Group(),body=new T.Mesh(fragGeo,fragMat),spark=new T.Mesh(fragSparkGeo,fragSparkMat);
    spark.position.set(0,.10,0);g.add(body,spark);g.visible=false;scene.add(g);
    return {g,body,spark};
  });
  const bursts=Array.from({length:10},()=>plume(scene));
  // Tapered volumetric 3D tracer beams with strict near-camera clamping (no 1px near-plane line artifacts).
  const tracerAlphaPx=new Uint8Array(32*4);
  for(let i=0;i<32;i++){
    const u=i/31;
    const a=Math.pow(u,1.65)*(1-Math.max(0,(u-.92)/.08)*.35);
    const v=Math.round(a*255);
    tracerAlphaPx.set([v,v,v,255],i*4);
  }
  const tracerAlpha=new T.DataTexture(tracerAlphaPx,1,32);
  tracerAlpha.magFilter=tracerAlpha.minFilter=T.LinearFilter;tracerAlpha.needsUpdate=true;
  const tracerGeo=new T.CylinderGeometry(.019,.004,1,6,1,true);
  const tracerMat=new T.MeshBasicMaterial({color:0xffffff,alphaMap:tracerAlpha,transparent:true,opacity:.92,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
  const tracerPool=new T.InstancedMesh(tracerGeo,tracerMat,30);
  tracerPool.frustumCulled=false;tracerPool.count=0;tracerPool.renderOrder=3;
  tracerPool.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(tracerPool);
  const tObj=new T.Object3D(),tA=new T.Vector3(),tB=new T.Vector3(),tDir=new T.Vector3(),tEye=new T.Vector3(),tCol=new T.Color();
  const grainGeo=new T.BufferGeometry(),drops=new Float32Array(24*3),sizes=new Float32Array(24);
  grainGeo.setAttribute('position',new T.BufferAttribute(drops,3).setUsage(T.DynamicDrawUsage));
  grainGeo.setAttribute('radius',new T.BufferAttribute(sizes,1).setUsage(T.DynamicDrawUsage));
  const dustMat=new T.ShaderMaterial({
    uniforms:{tint:{value:new T.Color()},alpha:{value:1}},transparent:true,depthWrite:false,
    vertexShader:`attribute float radius;void main(){vec4 eye=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(radius/max(.2,-eye.z),1.,46.);gl_Position=projectionMatrix*eye;}`,
    fragmentShader:`uniform vec3 tint;uniform float alpha;void main(){float d=length(gl_PointCoord-.5);
      float a=1.-smoothstep(.05,.5,d);gl_FragColor=vec4(tint,a*alpha);
      #include <colorspace_fragment>
    }`
  });
  const debris=new T.Points(grainGeo,dustMat);debris.frustumCulled=false;debris.renderOrder=2;scene.add(debris);
  function emitTracer(slot,ax,ay,az,bx,by,bz,hex,radiusScale,minEyeDist){
    tA.set(-ax,ay,az);tB.set(-bx,by,bz);
    tDir.subVectors(tB,tA);
    const len=tDir.length();
    if(len<.18)return slot;
    // Prevent any tracer endpoint from crossing the camera near-plane and smearing vertically.
    if(tA.distanceTo(tEye)<minEyeDist||tB.distanceTo(tEye)<minEyeDist)return slot;
    tDir.multiplyScalar(1/len);
    tObj.position.copy(tA).add(tB).multiplyScalar(.5);
    tObj.quaternion.setFromUnitVectors(Y,tDir);
    tObj.scale.set(radiusScale,len,radiusScale);
    tObj.updateMatrix();
    tracerPool.setMatrixAt(slot,tObj.matrix);
    tracerPool.setColorAt(slot,tCol.setHex(hex));
    return slot+1;
  }
  return {detail(ultra){masonry.value=ultra?1:0;},update(s){
    idle.value=Math.hypot(s.x-30,s.z-24)>42?0:
      (s.reducedMotion?.65:1)*(.0030*Math.sin(s.time*33)+.0012*Math.sin(s.time*21));
    canvasWind.value.set(s.time,s.reducedMotion?0:1,s.night?2.1:1.62);
    gust(s);updateMarks(s.marks);
    const raised=ease((s.time-s.gateAt)/1.5);
    gate.position.y=D+raised*2.62;
    wheel.rotation.z=(s.phase==='gate'?s.control:raised)*Math.PI*6;
    const win=Number.isFinite(s.retreatAt);
    const raising=win?.58+.42*ease((s.time-s.retreatAt)/2.9):s.phase==='head'?s.control*.58:0;
    flag.visible=raising>.012;
    flag.position.copy(coord(flagPos[0],flagPos[1]+.67+raising*4.19,flagPos[2]));
    if(flag.visible){
      for(let i=0;i<cloth.count;i++){
        const u=rest[i*3],v=rest[i*3+1],f=u/2.7,wave=Math.sin(4*u+v*1.4-s.time*4.5);
        cloth.setXYZ(i,u*(1-.12*f)+.08*f*wave,v+.09*f*Math.sin(2*u-s.time*3.8),f*(.38*wave+.20*Math.sin(6.4*u-s.time*5.1)));
      }
      cloth.needsUpdate=true;flagGeo.computeVertexNormals();
    }
    const freshHit=s.hits.at(-1);
    contactCloud(s);sparksFx(s);ringFx(s);blastsFx(s);glintFx(s);fragFx(s);
    const gList=s.grenades??[];
    for(let i=0;i<fragMeshes.length;i++){
      const m=fragMeshes[i],gr=gList[i];
      if(!gr||s.time>=gr.detonateAt){m.g.visible=false;continue;}
      m.g.visible=true;
      const gAge=Math.max(0,s.time-gr.at),fuse=Math.max(0,gr.detonateAt-s.time);
      m.g.position.set(-gr.x,gr.y+.05,gr.z);
      m.body.rotation.set(gAge*11,gAge*7.5,gAge*5.2);
      const pulse=fuse<.6?(.5+.5*Math.sin(s.time*34)):(.65+.35*Math.sin(s.time*16));
      m.spark.visible=!s.reducedMotion&&pulse>.35;
      m.spark.scale.setScalar(.7+.8*pulse);
    }
    const mark=s.scenery;
    const latest=mark&&mark.at>(freshHit?.at??-1)?mark:freshHit;
    const hit=Number.isFinite(s.gateAt)&&s.time-s.gateAt<1.15?{at:s.gateAt,x:3.6,z:32,source:1}:latest;
    const age=hit?s.time-hit.at:9,local=!!hit?.material,life=local?.52:1.15;
    debris.visible=!!hit&&age>=0&&age<life&&!(local&&s.reducedMotion);
    if(debris.visible){
      const deck=deckHeight(hit.x,hit.z),sea=local?hit.material==='water':deck==null&&hit.z<1;
      const floor=local?hit.y:deck??(sea?.11:beachSurface(hit.x,hit.z));
      dustMat.uniforms.tint.value.set(sea?'#c4d8db':hit.material==='stone'?'#aaa69e':deck!=null?'#af9983':'#a39a82');
      dustMat.uniforms.alpha.value=(1-age/life)*(sea?.82:.62);
      for(let i=0;i<24;i++){
        const a=i*2.399+hit.source,spread=age*(.28+(i%5)*.17)*(local?.71:1);
        drops[i*3]=-hit.x+Math.cos(a)*spread;
        drops[i*3+1]=floor+Math.max(0,age*(2.5+i%6*.54)*(local?(sea?.73:.42):1)-3.85*age*age);
        drops[i*3+2]=hit.z+Math.sin(a)*spread;
        sizes[i]=(local?(sea?13:16):sea?17:29)*(1+age*.75)*(1+(i%3)*.32);
      }
      grainGeo.attributes.position.needsUpdate=true;grainGeo.attributes.radius.needsUpdate=true;
    }
    opening.position.y=-1.6*ease((s.time-s.gateAt)/.35);
    const recent=s.projectiles.concat(s.coverFire).filter(p=>s.time-p.at<Math.max(.48,p.duration));
    bursts.forEach((draw,i)=>{
      const p=recent[i],o=scene.userData.rifleTips?.get(p)??p?.origin;
      draw(p?s.time-p.at:1,-(o?.x??0),o?.y,o?.z,p?.burst?1.42:p?.directed?1.06:.84,p?.at,s.reducedMotion,
        p?.k!=null?0xffce78:0xff994d);
    });
    tEye.set(-s.x,(s.physicalY??beachSurface(s.x,s.z))+1.66,s.z);
    let tCount=0;
    const flying=recent.filter(p=>s.time-p.at<=p.duration);
    for(let i=0;i<flying.length&&tCount<12;i++){
      const p=flying[i],u=Math.min(1,(s.time-p.at)/p.duration);
      const u0=Math.max(0,u-(p.k==null?.14:.26));
      const o=scene.userData.rifleTips?.get(p)??p.origin;
      const ax=o.x+(p.end.x-o.x)*u0,ay=o.y+(p.end.y-o.y)*u0,az=o.z+(p.end.z-o.z)*u0;
      const bx=o.x+(p.end.x-o.x)*u,by=o.y+(p.end.y-o.y)*u,bz=o.z+(p.end.z-o.z)*u;
      const color=p.directed?0xd6ffeb:p.k!=null?0xffd888:p.burst?0xff7a42:0xffb866;
      tCount=emitTracer(tCount,ax,ay,az,bx,by,bz,color,p.burst?1.45:p.directed?1.31:1.05,2.1);
    }
    if(!s.reducedMotion){
      const pFlying=(s.playerTracers??[]).filter(p=>s.time-p.at>=0&&s.time-p.at<=p.duration);
      for(let i=0;i<pFlying.length&&tCount<22;i++){
        const p=pFlying[i],u=Math.min(1,(s.time-p.at)/p.duration);
        const u0=Math.max(.08,u-.34),u1=Math.min(1,u+.12);
        const ax=p.origin.x+(p.end.x-p.origin.x)*u0,ay=p.origin.y+(p.end.y-p.origin.y)*u0,az=p.origin.z+(p.end.z-p.origin.z)*u0;
        const bx=p.origin.x+(p.end.x-p.origin.x)*u1,by=p.origin.y+(p.end.y-p.origin.y)*u1,bz=p.origin.z+(p.end.z-p.origin.z)*u1;
        tCount=emitTracer(tCount,ax,ay,az,bx,by,bz,p.head?0xfff6cf:0xffe29e,1.15,1.15);
      }
      if(s.barrage){
        for(const shell of s.barrage.shells){
          if(tCount>=26||s.time<shell.at-.44||s.time>shell.at)continue;
          const u=Math.max(0,Math.min(1,(s.time-(shell.at-.44))/.44));
          const u0=Math.max(0,u-.32);
          const sx=shell.x-16,sy=shell.y+56,sz=shell.z-64;
          const ax=sx+(shell.x-sx)*u0,ay=sy+(shell.y-sy)*u0,az=sz+(shell.z-sz)*u0;
          const bx=sx+(shell.x-sx)*u,by=sy+(shell.y-sy)*u,bz=sz+(shell.z-sz)*u;
          tCount=emitTracer(tCount,ax,ay,az,bx,by,bz,0xffd27a,3.4,2.2);
        }
      }
      if(s.phase!=='won'){
        const plane=flight(s.time);
        for(let a=0;a<4&&tCount<30;a++){
          const period=1.15+a*.27,phase=((s.time*.85+a*.41)%period)/period;
          if(phase>.78)continue;
          const cycle=Math.floor((s.time*.85+a*.41)/period);
          const sx=-26+a*17,sz=42+(a%2)*4,sy=beachSurface(sx,sz)+1.6;
          const tx=plane?plane.x+(a-1.5)*9:sx*1.15+Math.sin(cycle*3.7+a)*18;
          const ty=plane?plane.y+Math.sin(cycle*5.1+a)*5:34+Math.cos(cycle*2.3+a)*8;
          const tz=plane?plane.z+(a%2-.5)*7:-22-a*8;
          const u1=Math.min(1,phase/.78),u0=Math.max(.06,u1-.16);
          const ax=sx+(tx-sx)*u0,ay=sy+(ty-sy)*u0,az=sz+(tz-sz)*u0;
          const bx=sx+(tx-sx)*u1,by=sy+(ty-sy)*u1,bz=sz+(tz-sz)*u1;
          tCount=emitTracer(tCount,ax,ay,az,bx,by,bz,0xffb452,1.65,4.0);
        }
      }
    }
    tracerPool.count=tCount;
    tracerPool.visible=tCount>0;
    if(tCount){
      tracerPool.instanceMatrix.needsUpdate=true;
      if(tracerPool.instanceColor)tracerPool.instanceColor.needsUpdate=true;
    }
  },dispose(){delete scene.userData.ruin;delete scene.userData.motorPool;contactCloud.dispose?.();sparksFx.dispose?.();blastsFx.dispose?.();glintFx.dispose?.();fragFx.dispose?.();fragGeo.dispose();fragMat.dispose();fragSparkGeo.dispose();fragSparkMat.dispose();for(const m of fragMeshes)scene.remove(m.g);dressing.close();dustMat.dispose();grainGeo.dispose();wood.dispose();oak.dispose();grain.dispose();concrete.dispose();flagTex.dispose();tracerGeo.dispose();tracerMat.dispose();tracerAlpha.dispose();tracerPool.dispose();}};
}
