import {boardingImage,wreckFaces} from './opening.js';
import {shelter,incomingFire} from './supply.js';
import {sceneBeats} from './strand-beats.js';
import {rolledSteel,hedgehog,concertina} from './shore-steel.js';
import {createSpray} from './spray.js';
import {surfaceGLSL} from './swell.js';
import {terrainWear} from './aftermath.js';
import {terrainSampler} from './footing.js';
import * as T from './vendor/three.module.min.js';
import {setDressing} from './tripo-models.js';
import {passages,vessel} from './convoy.js';
import {fleet,boatPose,waveHeight,mooredPose} from './crossing.js';
import {beachSurface} from './mission.js';
import {bankPoint,flotsam,sunDirection} from './littoral.js';
import {horizon} from './airspace.js';

function imageMap(name,color=false,mirror=false){
  const map=new T.TextureLoader().load(new URL('./assets/'+name,import.meta.url).href);
  map.wrapS=map.wrapT=mirror?T.MirroredRepeatWrapping:T.RepeatWrapping;
  map.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;
  map.anisotropy=8;
  return map;
}
const atmosphere=`
  uniform sampler2D cloudMap;
  uniform vec3 sunDir;uniform float moonlit;uniform float cloudReady;uniform float dawnProgress;uniform float clock;
  vec3 cloudLight(vec3 d){
    float h=max(.0,d.y);
    // Keep both sky discs inside the texture. Mirroring a moving seam
    // across the horizon used to stretch streaks into vertical curtains.
    vec2 disk=d.xz/(1.+h);
    vec2 drift=vec2(sin(clock*.009),cos(clock*.007));
    vec2 uv=.5+.405*disk+.066*drift;
    vec2 crosswind=mat2(.6,.8,-.8,.6)*disk;
    vec3 sampled=texture2D(cloudMap,uv).rgb;
    vec3 upper=texture2D(cloudMap,.5+.34*crosswind+.093*drift.yx).rgb;
    sampled=mix(sampled,upper,.43);
    sampled=mix(vec3(.64,.68,.71),sampled,.46+.54*smoothstep(.01,.32,h));
    float bands=sin(d.x*7.+d.z*5.)*cos(d.z*9.-d.x*4.)*.5+.5;
    vec3 fallbackSky=mix(vec3(.62,.68,.73),vec3(.28,.36,.44),smoothstep(.0,.75,h))+vec3(.04,.045,.05)*bands*(1.-smoothstep(.0,.5,h));
    vec3 sky=mix(fallbackSky,sampled,step(.5,cloudReady)*step(.001,dot(sampled,vec3(1.))));
    float facing=clamp(dot(d,sunDir),0.,1.);
    float bloom=1./(1.+255.*(1.-facing));
    float core=smoothstep(.99980,.999946,facing);
    if(moonlit>.5){
      float lunarLift=mix(1.,1.16,dawnProgress);
      return sky*vec3(.101,.157,.26)*lunarLift+vec3(.44,.61,.87)*(.42*bloom+1.65*core)*lunarLift;
    }
    float haze=(1.-smoothstep(.015,.43,h))*(1.-smoothstep(.0,.56,1.-facing));
    float horizonGlow=pow(1.-smoothstep(0.,.24,h),2.2)*(.45+.55*facing);
    sky=mix(sky,vec3(.95,.75,.52),mix(.34,.60,dawnProgress)*haze);
    vec3 solar=mix(vec3(1.,.676,.38),vec3(1.,.78,.46),dawnProgress);
    vec3 skyTint=mix(vec3(.67,.75,.83),vec3(.78,.81,.83),dawnProgress);
    // Hold colour in the backlit channel. Roll off the wide halo and
    // reflected sky before the film pass, leaving the solar disc intact.
    vec3 air=sky*skyTint+solar*(.175*pow(facing,9.)+.87*bloom)+vec3(.113,.073,.038)*horizonGlow*mix(.65,1.15,dawnProgress);
    float roll=max(0.,dot(air,vec3(.24,.67,.09))-.38);
    return air/(1.+roll*.86)+solar*9.*core;
  }
  float shoreLine(float x){return 2.2*sin(-x*.048)+3.1*sin(-x*.017+.8);}
`;
const worldVertex=`
  varying vec3 wp;
  void main(){wp=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}
`;
const outputChunks=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// Reuse the same vertex buffers. Preserve every playable sand sample and
// every near-tide row. Reduce triangles outside the walkable area first.
export function sparseGrid(source,water){
  const {widthSegments:w,heightSegments:h}=source.parameters;
  const pos=source.attributes.position,rows=[],cols=[],indices=[];
  for(let i=0;i<=h;i++){
    const z=pos.getZ(i*(w+1));
    if(i===h||!(i%(water?(z< -75?4:z< -7?2:1):(z< -13||z>56?4:1))))rows.push(i);
  }
  for(let i=0;i<=w;i++){
    const x=Math.abs(pos.getX(i));
    if(i===w||!(i%(x>65?4:water||x>30?2:1)))cols.push(i);
  }
  for(let j=1;j<rows.length;j++)for(let i=1;i<cols.length;i++){
    const top=rows[j-1]*(w+1),bottom=rows[j]*(w+1);
    indices.push(top+cols[i-1],bottom+cols[i-1],top+cols[i],
      bottom+cols[i-1],bottom+cols[i],top+cols[i]);
  }
  const reduced=new T.BufferGeometry();
  for(const [k,v] of Object.entries(source.attributes))reduced.setAttribute(k,v);
  reduced.setIndex(indices);
  return reduced;
}

export function beachGrid(){
  const seabed=new T.PlaneGeometry(840,260,210,100);
  seabed.rotateX(-Math.PI/2);
  const pos=seabed.attributes.position;
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)/420,v=(pos.getZ(i)+130)/260;
    // Concentrate terrain samples where the player can walk.
    const x=Math.sign(u)*(Math.abs(u)*62+358*Math.abs(u)**4);
    const z=v<.16?-77+v*350:v<.82?-21+(v-.16)*121.21:59+(v-.82)*688.9;
    pos.setXYZ(i,x,beachSurface(-x,z),z);
  }
  seabed.computeVertexNormals();
  return seabed;
}

export function buildCoast(scene,ready){
  const shared={moonlit:{value:0},cloudReady:{value:0},dawnProgress:{value:0},foamMap:null,cloudMap:null,sunDir:{value:new T.Vector3(...sunDirection).normalize()},
    wader:{value:new T.Vector3()},field:null,clock:{value:0},arriving:{value:passages.map(()=>new T.Vector4())},
    lanterns:{value:passages.map(()=>new T.Vector4())},boatCount:{value:0},hullTilt:{value:[...fleet,...passages].map(()=>new T.Vector4())},launches:{value:fleet.map(()=>new T.Vector4())}};
  const skyImage=boardingImage('dawn.webp');
  const cloud=new T.Texture(),sand=imageMap('strand.webp',true);
  cloud.colorSpace=T.SRGBColorSpace;cloud.wrapS=cloud.wrapT=T.MirroredRepeatWrapping;
  const skyLoaded=()=>{cloud.image=skyImage;cloud.needsUpdate=true;shared.cloudReady.value=1;};
  if(skyImage.complete&&skyImage.naturalWidth)skyLoaded();
  else skyImage.addEventListener('load',skyLoaded,{once:true});
  const noise=imageMap('ripple.webp'),cliff=imageMap('bluff.webp',true,true);
  const lace=imageMap('lace.webp',false,true);
  cloud.anisotropy=1;noise.anisotropy=2;lace.anisotropy=2;
  shared.foamMap={value:lace};shared.cloudMap={value:cloud};shared.field={value:noise};
  const signalColors=passages.map(leg=>new T.Color(leg.color));
  const spray=createSpray(scene,shared);
  const sky=new T.Mesh(new T.SphereGeometry(475,20,12),new T.ShaderMaterial({
    uniforms:shared,side:T.BackSide,depthWrite:false,vertexShader:worldVertex,
    fragmentShader:`varying vec3 wp;${atmosphere}
    void main(){gl_FragColor=vec4(cloudLight(normalize(wp-cameraPosition)),1.);
    ${outputChunks}
    }`}));
  sky.renderOrder=3;scene.add(sky);

  const seabed=beachGrid();
  const shade=new T.BufferAttribute(new Float32Array(seabed.attributes.position.count),1);
  seabed.setAttribute('wear',shade);
  const updateWear=terrainWear(seabed.attributes.position,shade);
  const landMat=new T.MeshStandardMaterial({color:0xffffff,map:sand,roughness:.88});
  landMat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,shared);
    shader.vertexShader='attribute float wear; varying float worn; varying vec3 beachPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nworn=wear; beachPos=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying float worn; varying vec3 beachPos; uniform sampler2D field;\n'+atmosphere+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 bp=beachPos.xz;
      float basin=texture2D(field,bp*.026).r*.63+texture2D(field,bp*.073+vec2(.32,.11)).r*.37;
      float coastDist=bp.y-shoreLine(bp.x);
      float washWave=1.55*sin(clock*.82+bp.x*.075)+1.2*texture2D(field,bp*.056+vec2(clock*.004,-clock*.011)).r;
      float washFilm=(1.-smoothstep(-1.2,4.8+washWave,coastDist))*(1.-smoothstep(10.,18.,coastDist));
      float wet=max(1.-smoothstep(-1.,14.,coastDist),
         smoothstep(.54,.67,basin)*(1.-smoothstep(37.,87.,coastDist)));
      wet=max(wet,washFilm*.92);
      float pools=smoothstep(.60,.69,basin)*(1.-smoothstep(32.,78.,coastDist));
      vec3 grit=texture2D(map,bp*.40).rgb;
      vec3 gravel=texture2D(map,mat2(.81,.59,-.59,.81)*bp*.155).rgb;
      float nearDetail=1.-smoothstep(5.,21.,distance(cameraPosition,beachPos));
      float fine=texture2D(field,bp*2.8).r-.5;
      vec2 churn=mat2(.82,.57,-.57,.82)*bp;
      float cuts=texture2D(field,churn*vec2(.58,1.42)).r;
      float flecks=texture2D(map,churn*1.53).r;
      float mud=smoothstep(.35,.71,basin*.51+cuts*.49);
      diffuseColor.rgb*=mix(1.,clamp(.99+.76*(flecks-.17)+.47*(cuts-.5)-.27*mud,.54,1.53),nearDetail*(1.-pools));
      float ridges=sin(bp.y*28.+4.*texture2D(field,bp*.28).r+1.4*sin(bp.x*1.1));
      diffuseColor.rgb*=1.+nearDetail*(.20*fine+.041*ridges)*(1.-.78*pools);
      diffuseColor.rgb*=mix(grit,gravel,.28)*mix(vec3(.96,.97,1.0),vec3(.38,.47,.54),wet)*(.84+.37*basin);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 grains=texture2D(field,bp*.87).gb-.5;
      vec2 ripple=vec2(grains.x,grains.y+.31*ridges)*(.43-.25*wet)*nearDetail;
      ripple+=vec2(dFdx(cuts+flecks),dFdy(cuts+flecks))*.28*nearDetail;
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)*(1.-pools));
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=mix(.94,.07,max(max(wet*.78,pools),washFilm));');
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(cameraPosition-beachPos);
      vec3 N=normalize(vec3((texture2D(field,bp*.18).g-.5)*.10,1.,(texture2D(field,bp*.18).b-.5)*.10));
      vec3 reflected=reflect(-eye,N);
      float fresnel=pow(1.-max(dot(eye,N),0.),3.);
      // A broad, moving break in the overcast. Keep the sky in shaded pools.
      float cloudBand=texture2D(field,bp*vec2(.006,.012)+vec2(clock*.003,.42)).r;
      float dawn=smoothstep(.29,.70,cloudBand);
      outgoingLight*=mix(vec3(.62,.71,.83),vec3(1.035,1.002,.976),dawn);
      vec2 fromWreck=beachPos.xz-vec2(15.35,10.1);
      float warmth=max(0.,1.-dot(fromWreck,fromWreck)*.060);
      vec2 fromJeep=beachPos.xz-vec2(-16.4,25.4);
      float jeepWarmth=max(0.,1.-dot(fromJeep,fromJeep)*.085);
      float fireFlicker=.82+.18*sin(clock*11.3+sin(clock*4.7)*2.1);
      float jeepFlicker=.84+.16*sin(clock*13.7+cos(clock*5.9)*1.8);
      outgoingLight+=vec3(.37,.112,.021)*(warmth*warmth*fireFlicker+jeepWarmth*jeepWarmth*jeepFlicker*.82);
      vec3 H=normalize(eye+sunDir);
      float wetSpec=pow(clamp(dot(N,H),0.,1.),mix(64.,140.,max(pools,washFilm)));
      vec3 specTint=mix(vec3(1.,.76,.48),vec3(.56,.78,1.),moonlit);
      outgoingLight+=specTint*wetSpec*(.38*max(pools,washFilm)+.16*wet)*(1.-.45*moonlit);
      vec3 wetSky=cloudLight(reflected);
      outgoingLight=mix(outgoingLight,wetSky,(.14+.73*fresnel)*max(pools,wet*.55));
      outgoingLight*=clamp(1.-worn*(.89+.29*cuts+.31*fine),.24,1.45);
      #include <opaque_fragment>
    `);
  };
  const beach=new T.Mesh(seabed,landMat);beach.receiveShadow=true;scene.add(beach);

  const oceanGeo=new T.PlaneGeometry(920,475,204,142);
  oceanGeo.rotateX(-Math.PI/2);
  const seaGrid=oceanGeo.attributes.position;
  const substrate=new Float32Array(seaGrid.count);
  for(let i=0;i<seaGrid.count;i++){
    const u=seaGrid.getX(i)/460,v=(seaGrid.getZ(i)+237.5)/475;
    const along=Math.abs(u),depth=1-v;
    seaGrid.setXYZ(i,Math.sign(u)*(along*62+398*along**9),0,11.5-depth*94-381*depth**9);
    substrate[i]=beachSurface(-seaGrid.getX(i),seaGrid.getZ(i));
  }
  oceanGeo.setAttribute('rock',new T.BufferAttribute(substrate,1));
  oceanGeo.computeBoundingSphere();
  const waterMat=new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,
    vertexShader:`uniform float clock;attribute float rock;varying float waterDepth;varying vec3 wp;varying vec2 slope;
    void main(){
      wp=position;wp.y=.1;slope=vec2(0.);
      float shoal=.54+.46*clamp((-wp.z+1.)/23.,0.,1.);
      ${surfaceGLSL}
      waterDepth=wp.y-rock;
      wp.y=max(wp.y,rock+.035);
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
    fragmentShader:`varying float waterDepth;varying vec3 wp;varying vec2 slope;uniform vec3 wader;uniform sampler2D field;uniform vec4 launches[7],hullTilt[10];
    uniform vec4 arriving[3];uniform vec4 lanterns[3];uniform int boatCount;uniform sampler2D foamMap;
    ${atmosphere}
    bool inHull(float side,float aft,vec4 tilt){
        // Undo the launch yaw, pitch and roll in render coordinates.
        // Only cull water inside the hull. Keep wave crests outside the rail.
        if(abs(side)<2.4&&abs(aft)<6.4){
          float dy=wp.y-tilt.x;
          float fore=-aft*tilt.z-dy*tilt.y;
          float up=dy*tilt.z-aft*tilt.y;
          float lateral=side;
          float localX=(lateral-up*tilt.w)*inversesqrt(1.+tilt.w*tilt.w);
          float halfWidth=1.49-.30*smoothstep(4.42,5.65,abs(fore));
          return abs(localX)<halfWidth&&fore> -4.05&&fore<4.23;
        }
      return false;
    }
    void main(){
      vec2 p=wp.xz;float t=clock;float d=shoreLine(p.x)-p.y;
      vec3 macro=texture2D(field,p*.056+vec2(t*.004,-t*.011)).rgb;
      float runup=1.45*sin(t*.82+p.x*.075)+macro.r*2.+.21*sin(p.x*3.1+t);
      if(d+runup<0.)discard;
      float viewDist=length(wp-cameraPosition);
      vec2 fine=texture2D(field,p*vec2(.32,.54)+vec2(-t*.013,-t*.03)).gb-.5;
      vec2 detail=texture2D(field,p*vec2(.12,.24)+vec2(t*.018,t*.008)).gb-.5;
      float phase=p.y*.74+sin(p.x*.17+p.y*.08)*.95+sin(p.x*.057-p.y*.105)*1.63+macro.r*3.9-t*1.45;
      float fade=1.-smoothstep(28.,162.,viewDist);
      vec2 ripple=(macro.gb-.5)*.135+detail*.23+fine*.28*fade;
      vec2 local=mix(slope,vec2(-.055*sin(phase*.57),.13*cos(phase)),smoothstep(26.,105.,viewDist));
      vec3 n=normalize(vec3(ripple.x-local.x,1.,ripple.y-local.y));
      vec3 eye=normalize(cameraPosition-wp);
      vec3 ray=reflect(-eye,n);
      float grazing=1.-clamp(dot(eye,n),0.,1.);
      float f=.032+.92*pow(grazing,4.3);
      float crest=smoothstep(.16,.59,wp.y+detail.r*.18);
      float facing=max(0.,dot(-eye.xz,sunDir.xz));
      float transmission=crest*(.19+.81*facing*facing);
      vec3 body=mix(vec3(.074,.106,.108),vec3(.022,.041,.053),smoothstep(0.,28.,d));
      body+=vec3(.038,.066,.067)*transmission;
      vec3 env=cloudLight(vec3(ray.x,abs(ray.y),ray.z));
      vec3 col=mix(body*(.75+.48*macro.r),env,f);
      float halfway=clamp(dot(n,normalize(eye+sunDir)),0.,1.);
      float glint=pow(halfway,mix(165.,510.,fade));
      // Wide reflection from wind-roughened water, fine glints on short waves.
      float sheen=pow(halfway,44.)*(.26+.56*grazing);
      vec3 spec=mix(vec3(1.,.71,.43),vec3(.52,.75,1.),moonlit);
      col+=spec*(glint*(1.05+1.82*fade)+sheen*.37);
      float scatter=transmission*smoothstep(.01,.32,local.y+detail.y+crest*.12);
      col+=vec3(.085,.31,.255)*scatter*(1.+.45*grazing);
      float hullShade=0.,wake=0.,silhouette=0.,contact=0.;
      vec2 offset=eye.xz*clamp(1.24/max(.05,eye.y),0.,9.)+ripple*3.;
      if(abs(p.x)<52.&&p.y> -85.)for(int i=0;i<7;i++){
        vec2 rel=p-launches[i].xy;
        float across=abs(dot(rel,vec2(launches[i].w,-launches[i].z)));
        float aft=-dot(rel,launches[i].zw);
        if(inHull(dot(rel,vec2(launches[i].w,-launches[i].z)),aft,hullTilt[i]))discard;
        hullShade=max(hullShade,(1.-smoothstep(1.,4.7,across))*(1.-smoothstep(3.,7.5,abs(aft))));
        if(i==5){
          float rimDist=abs(max(across-1.89,abs(aft)-4.02)+.16*(macro.r-.5));
          contact=(1.-smoothstep(.05,.58,rimDist))*smoothstep(28.,33.,t);
        }
        vec2 groundRay=rel-offset;
        float hullWidth=abs(dot(groundRay,vec2(launches[i].w,-launches[i].z)));
        float hullLength=abs(dot(groundRay,launches[i].zw));
        silhouette=max(silhouette,(1.-smoothstep(1.4,2.63,hullWidth))*(1.-smoothstep(3.7,5.18,hullLength)));
        float edge=abs(across-(1.48+max(0.,aft+2.2)*.185));
        wake=max(wake,(1.-smoothstep(.05,1.1,edge))*smoothstep(-4.6,-1.7,aft)*(1.-smoothstep(4.,23.,aft)));
      }
      vec3 glimmer=vec3(0.);
      float churn=0.;
      for(int i=0;i<3;i++){
        if(i>=boatCount)break;
        vec2 rel=p-arriving[i].xy,dir=arriving[i].zw;
        vec2 starboard=vec2(dir.y,-dir.x);
        float across=abs(dot(rel,starboard)),aft=-dot(rel,dir);
        if(inHull(dot(rel,starboard),aft,hullTilt[7+i]))discard;
        hullShade=max(hullShade,(1.-smoothstep(1.2,4.5,across))*(1.-smoothstep(3.7,7.,abs(aft))));
        float edge=abs(across-(1.9+.235*max(0.,aft+2.5))+.7*(macro.r-.5));
        float V=(1.-smoothstep(.1,1.65,edge))*smoothstep(-4.7,-2.3,aft);
        float trail=(1.-smoothstep(1.7,4.5,across))*smoothstep(2.5,6.,aft);
        churn=max(churn,(V+trail*.75)*(1.-smoothstep(4.,23.,aft))*lanterns[i].w);
        vec2 lightToEye=cameraPosition.xz-arriving[i].xy;
        float L=max(length(lightToEye),.1);
        vec2 unit=lightToEye/L;
        vec2 toLamp=rel+2.4*dir-.76*starboard;
        float perp=abs(dot(toLamp,vec2(unit.y,-unit.x))+n.x*2.3);
        float segment=dot(toLamp,unit);
        float reflection=smoothstep(-1.,.8,segment)*(1.-smoothstep(.42*L,.95*L,segment));
        float shine=smoothstep(.35,.77,macro.r+detail.y*.5);
        glimmer+=lanterns[i].rgb*reflection*shine*(1.-smoothstep(.1,1.45,perp));
      }
      col*=1.-.54*hullShade*(1.-.55*contact);
      col=mix(col,vec3(.016,.035,.045),silhouette*clamp(.51+detail.y*.75,0.,.8));
      float band=.5+.5*sin(phase);
      float lace=texture2D(field,p*.28+vec2(t*.004,-t*.017)).r;
      float strands=texture2D(foamMap,p*vec2(.21,.34)+vec2(t*.012,-t*.028)+macro.gb*.06).r;
      float breaker=smoothstep(.78,.999,band)*(.013+.987*(1.-smoothstep(2.,25.,d)));
      breaker+=crest*smoothstep(.27,.61,wp.y+macro.r*.105)*(.21+.38*fade);
      float rim=1.-smoothstep(.06,.68,abs(d+runup-.37+fine.x*.45));
      float foot=length(wader.xy-p);
      float kick=wader.z*(1.-smoothstep(.05,.19,abs(foot-.16-1.15*fract(t*1.79))))*(1.-smoothstep(.38,1.4,foot));
      float patches=smoothstep(.39,.68,macro.r+.13*sin(p.x*.29+p.y*.16));
      float foam=clamp((breaker*(.08+patches)*.64+rim+kick)*(.035+strands*1.53+lace*.14),0.,1.);
      float edgeWater=waterDepth+.14*fine.x+.1*(macro.r-.5);
      float laceRim=(1.-smoothstep(.008,.065,abs(edgeWater)))*smoothstep(.12,.59,lace);
      foam+=(1.-foam)*max(.35*rim*rim,laceRim*.53);
      foam=max(foam,contact*clamp(.08+.68*strands+.17*lace,0.,.64));
      foam=max(foam,wake*(1.-smoothstep(20.,30.,t))*(.22+strands*.75));
      foam=max(foam,min(1.,churn*(.17+strands*1.75+.34*lace)));
      vec3 froth=mix(vec3(.41,.46,.49),vec3(1.1,1.02,.90),.48+.4*crest+.11*macro.r);
      froth*=.74+.42*smoothstep(-.32,.40,dot(n,sunDir));
      col=mix(col,froth,foam);
      col=mix(col,vec3(.45,.48,.52),smoothstep(92.,373.,viewDist)*.63);
      col=mix(col,col*vec3(.28,.38,.55),moonlit)+glimmer*mix(.33,.88,moonlit);gl_FragColor=vec4(col,smoothstep(0.,.4,d+runup)*mix(.67,1.,smoothstep(.1,1.75,d+runup))*mix(.15,1.,smoothstep(-.15,.11,edgeWater)));
      ${outputChunks}
    }`});
  const water=new T.Mesh(oceanGeo,waterMat);water.renderOrder=1;scene.add(water);
  makeFragments(scene,sand,shared);
  const fleetHorizon=makeShips(scene);
  makeBluff(scene,cliff);
  const dressing=setDressing(scene);
  const {shadowMap,beams}=makeShoreObjects(scene);
  const obstacleSlots=(kind,width,height,depth)=>flotsam.filter(p=>p.kind===kind).map(p=>({
    x:p.x,z:p.z,width:width*p.scale,height:height*p.scale,depth:depth*p.scale,yaw:p.yaw
  }));
  dressing.place('steel',obstacleSlots('iron',2.1,1.62,1.42),beams);
  // Visual dressing in shore coordinates. The stretcher faces the aid tent.
  const gait={value:new T.Vector4()},engine=new T.Vector3(-27.40,2.20,-1.70);
  let lastTime=-1,medics;
  dressing.place('medics',[{x:-22,z:15,width:2.7,height:1.82,depth:.75,yaw:Math.atan2(9.9,-5)}],null,scene,(mesh,size)=>{
    medics=mesh;
    // A single unrigged scan. Separate the two pairs of boots by their
    // local X valleys and keep both grips coupled to the litter.
    mesh.material.customProgramCacheKey=()=>'field-medics';
    mesh.material.onBeforeCompile=shader=>{
      shader.uniforms.gait=gait;shader.uniforms.bounds={value:size};
      shader.vertexShader='uniform vec4 gait;uniform vec3 bounds;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        vec3 p=position/bounds;
        float foot=1.-smoothstep(.06,.46,p.y);
        float pair=2.*smoothstep(.268,.335,abs(p.x))-1.;
        float leg=pair*sign(p.x)*gait.x;
        p.x+=foot*leg*.073;
        p.y+=foot*.058*max(0.,leg);
        float carried=smoothstep(.08,.43,p.y);
        // Lower both grips and the litter together. The bearers tuck
        // their heads inward while their boots retain the walking cycle.
        float tuck=smoothstep(.68,.96,p.y)*smoothstep(.18,.31,abs(p.x))*gait.w;
        p.y+=carried*(gait.y+.026*gait.z*p.x-.158*gait.w)-.059*tuck;
        p.z+=carried*.032*gait.z;
        p.x-=sign(p.x)*.056*tuck;
        vec3 transformed=p*bounds;
      `);
    };
  });
  // Pitch the wreck about its local axle so the tail wheel reaches the sand.
  const positions=[],tints=[];
  for(const {points,color} of wreckFaces){
    const tint=new T.Color(color);
    for(let i=2;i<points.length;i++)for(const p of [points[0],points[i-1],points[i]]){
      positions.push(-p.x,p.y,p.z);tints.push(tint.r,tint.g,tint.b);
    }
  }
  const proxyGeometry=new T.BufferGeometry();
  proxyGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  proxyGeometry.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  const airframe=new T.Mesh(proxyGeometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  airframe.name='Approach wreck';scene.add(airframe);
  scene.userData.fighterEngine=engine;
  dressing.place('fighter',[{x:-24,z:0,y:beachSurface(-24,0)-.34,width:10.4,height:3.2,depth:10.4,yaw:2.02,pitch:-.028}],airframe,scene,()=>{
    scene.remove(airframe);proxyGeometry.dispose();airframe.material.dispose();
  });
  const gearSlots=[
    {x:-19,z:3.5,width:1.7,height:.45,depth:1.44,yaw:.4},
    // Set the bags into the outer lip of the crater near (10, 10).
    {x:11.6,z:7.4,y:beachSurface(11.6,7.4)-.135,width:1.5,height:.4,depth:1.27,yaw:2.1},
    {x:-20.35,z:25.7,width:1.9,height:.5,depth:1.61,yaw:1.2}
  ];
  const gearMotion=fieldPacks(scene,dressing,gearSlots);
  // The cable boat starts at (58, -118). Keep the anchored hull seaward of it.
  const ship=new T.Group();
  ship.position.set(-58,0,-137);ship.rotation.order='YXZ';ship.rotation.y=1.45;scene.add(ship);
  dressing.place('lst',[{x:0,z:0,y:-2.4,width:16.5,height:13.5,depth:56}],null,ship,()=>{
    scene.userData.landingShip=ship;
  });
  // Sample the same spectrum as the water in the ship's local frame.
  // Four stations reject short crests. Smooth only these visual offsets.
  const C=Math.cos(1.45),S=Math.sin(1.45);
  const seaAt=(x,z,t)=>waveHeight(58-C*x-S*z,-137-S*x+C*z,t)-.1;
  function fieldMotion(s){
    const t=s.time,reset=lastTime<0||t<lastTime||t-lastTime>.5;
    const dt=reset?0:t-lastTime;
    lastTime=t;
    gearMotion(s);
    if(medics){
      // Absolute game time keeps the stride phase continuous through a blast.
      const a=t*5.7,m=s.reducedMotion?.83:1;
      gait.value.set(m*Math.sin(a),m*.044*(.5-.5*Math.cos(2*a)),m*Math.cos(a),
        Math.max(shelter(s,-22,15,15),.76*incomingFire(s,-22,beachSurface(-22,15)+1.15,15,42)));
    }
    const bow=seaAt(0,21,t),stern=seaAt(0,-21,t),port=seaAt(-6,0,t),star=seaAt(6,0,t);
    // Smooth a six-second swell under the short waves. Bound displacement
    // so even the high side of the anchored hull keeps its draft.
    const gain=reset?1:1-Math.exp(-dt*1.45),amp=s.reducedMotion?.85:1;
    const swell=t*.94+1.13;
    const heave=.80*Math.tanh((bow+stern+port+star)*1.45+.82*Math.sin(swell));
    const pitch=.034*Math.tanh((stern-bow)*2.25+.70*Math.cos(swell));
    const roll=(3.5*Math.PI/180)*Math.tanh((star-port)*2.45+.91*Math.sin(.83*swell));
    ship.position.y+=gain*(amp*heave-ship.position.y);
    ship.rotation.x+=gain*(amp*pitch-ship.rotation.x);
    ship.rotation.z+=gain*(amp*roll-ship.rotation.z);
    ship.userData.lights=s.night?1:Math.max(0,.56-1.6*shared.dawnProgress.value);
  }
  let alive=true;
  // Do not wait on the retired low-poly prop atlas for the concrete teeth.
  const blocks=flotsam.filter(p=>p.kind==='Block');
  const concrete=new T.CylinderGeometry(.29,.87,1.36,4).rotateY(Math.PI/4).translate(0,.63,0);
  const proxy=instanceProps(scene,concrete,new T.MeshStandardMaterial({color:0x837d6f,roughness:.94}),blocks);
  dressing.place('teeth',obstacleSlots('Block',1.25,1.32,1.28),proxy);
  queueMicrotask(()=>{if(alive)ready();});
  const sandLite=sparseGrid(seabed,false),seaLite=sparseGrid(oceanGeo,true);
  const width=seabed.parameters.widthSegments+1;
  const floor=terrainSampler(seabed,width),liteFloor=terrainSampler(sandLite,width);
  scene.userData.guardFloor=floor;
  // One filtered sky capture per lighting change. The lower hemisphere
  // represents diffuse sand bounce. No reflection pass in the frame loop.
  let probe=null,probeNight=null,probeSize=0,probeFailed=false;
  function releaseProbe(){
    scene.environment=null;probe?.dispose();probe=null;probeNight=null;probeSize=0;
  }
  function lightProbe(renderer,night,size=128){
    if(probeFailed||(probeNight===night&&probeSize===size)||!cloud.image||!renderer.extensions.has('EXT_color_buffer_float'))return;
    releaseProbe();
    shared.moonlit.value=night?1:0;
    const dome=new T.Scene(),generator=new T.PMREMGenerator(renderer);
    const material=new T.ShaderMaterial({uniforms:shared,side:T.BackSide,
      vertexShader:worldVertex,fragmentShader:`varying vec3 wp;${atmosphere}
      void main(){
        vec3 dir=normalize(wp);
        vec3 ground=mix(vec3(.16,.13,.095),vec3(.016,.021,.032),moonlit);
        vec3 light=cloudLight(vec3(dir.x,abs(dir.y),dir.z));
        gl_FragColor=vec4(mix(ground,light,smoothstep(-.23,.04,dir.y)),1.);
      }`});
    dome.add(new T.Mesh(sky.geometry,material));
    try{
      probe=generator.fromScene(dome,0,.1,700,{size});
      scene.environment=probe.texture;scene.environmentIntensity=night?.98:.58;
      probeNight=night;probeSize=size;renderer.shadowMap.needsUpdate=true;
    }catch{probeFailed=true;releaseProbe();}
    finally{generator.dispose();material.dispose();}
  }
  function computeDawn(state){
    if(state.phase==='boat')return Math.min(.14,state.time/160);
    if(state.phase==='wall')return .16+.08*Math.min(2,state.waypoint);
    if(state.phase==='gate')return .38;
    if(state.phase==='head')return .58;
    if(state.phase==='quay')return .74;
    if(state.phase==='convoy')return .78+.20*((state.delivered+(state.convoy?.progress??0))/3);
    return 1;
  }
  return {lightProbe,detail(lite,ultra,keepProbe=false){
    if(!keepProbe&&probe)releaseProbe();
    scene.userData.guardFloor=lite?liteFloor:floor;
    beach.geometry=lite?sandLite:seabed;water.geometry=lite?seaLite:oceanGeo;
    sand.anisotropy=cliff.anisotropy=lite?2:8;
  },update(camera,state){updateWear(state.marks);sky.position.copy(camera.position);shared.clock.value=state.time;shared.moonlit.value=state.night?1:0;
    shared.dawnProgress.value=computeDawn(state);fieldMotion(state);
    fleetHorizon.update(state.time,state.night,state.reducedMotion,state.barrage);
    spray.update(state);
    shared.wader.value.set(-state.x,state.z,state.phase==='wall'?state.move:0);
    shared.boatCount.value=state.convoy?state.convoy.index+1:0;
    for(let i=0;i<shared.boatCount.value;i++){
      const b=vessel(state,i),current=i===state.convoy.index&&state.phase==='convoy';
      const pose=mooredPose(b,state.time);
      shared.hullTilt.value[7+i].set(pose.y,Math.sin(pose.pitch),Math.cos(pose.pitch),Math.tan(pose.roll));
      shared.arriving.value[i].set(-b.x,b.z,-Math.sin(b.yaw),Math.cos(b.yaw));
      const tint=signalColors[i],k=current?(state.convoy.guiding?1.15:.64+.29*Math.sin(state.time*5.8)):.4;
      shared.lanterns.value[i].set(tint.r*k,tint.g*k,tint.b*k,current?Math.min(1,(1-state.convoy.progress)*12):0);
    }
    for(const craft of fleet){
      const p=boatPose(craft,state.time,state);
      shared.hullTilt.value[craft.id].set(p.y,Math.sin(p.pitch),Math.cos(p.pitch),Math.tan(p.roll));
      shared.launches.value[craft.id].set(-p.x,p.z,-Math.sin(p.yaw),Math.cos(p.yaw));
    }},
    dispose(){
      delete scene.userData.guardFloor;
      releaseProbe();
      (beach.geometry===seabed?sandLite:seabed).dispose();
      (water.geometry===oceanGeo?seaLite:oceanGeo).dispose();
      alive=false;delete scene.userData.landingShip;delete scene.userData.fighterEngine;delete scene.userData.packs;fleetHorizon.dispose();spray.dispose();dressing.close();for(const t of [cloud,sand,noise,cliff,lace,shadowMap])t.dispose();}};
}

function makeBluff(scene,map){
  const positions=[],uv=[],indices=[];
  const rows=8,cols=342;
  for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++){
    const p=bankPoint(-423+i*2.5,j/rows);
    positions.push(-p.x,p.y,p.z);uv.push(p.u,j/rows);
    if(i&&j){const d=i*(rows+1)+j,a=d-rows-2;indices.push(a,d-1,d,a,d,a+1);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({map,color:0xe0dbcf,roughness:.92,side:T.DoubleSide});
  mat.customProgramCacheKey=()=>'bluff-strata-v1';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 bluffPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbluffPos=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 bluffPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float strata=.91+.09*sin(bluffPos.y*3.2+sin(bluffPos.x*.18)*1.8)+.05*cos(bluffPos.y*7.8);
      float cliffMoist=.64+.36*smoothstep(0.,3.2,bluffPos.y);
      diffuseColor.rgb*=strata*cliffMoist;
    `);
  };
  const m=new T.Mesh(g,mat);m.receiveShadow=true;scene.add(m);
}

function instanceProps(scene,geometry,material,list,factor=1){
  const batch=new T.InstancedMesh(geometry,material,list.length),o=new T.Object3D();
  list.forEach((p,i)=>{
    o.position.set(-p.x,beachSurface(p.x,p.z)-.035,p.z);
    o.rotation.y=p.yaw;o.scale.setScalar(p.scale*factor);o.updateMatrix();batch.setMatrixAt(i,o.matrix);
  });
  batch.userData.shoreRadius=3;batch.castShadow=batch.receiveShadow=true;scene.add(batch);return batch;
}
function makeShoreObjects(scene){
  const steel=rolledSteel(),sections=hedgehog();
  const pieces=flotsam.filter(p=>p.kind==='Debris'||p.kind==='Steel');
  const bars=instanceProps(scene,sections,steel,pieces);
  bars.name='Riveted beach obstacles';
  const beams=instanceProps(scene,sections,steel,flotsam.filter(p=>p.kind==='iron'),.92);
  const coils=pieces.filter(p=>p.kind==='Debris').map(p=>{
    // Offset to one side in the original cluster's local frame, then sample
    // the bed again. The steel joint stays on the existing collision centre.
    const yaw=p.yaw-.58;
    return {...p,x:p.x+1.04*p.scale*Math.sin(yaw),z:p.z-1.04*p.scale*Math.cos(yaw),yaw};
  });
  const wire=instanceProps(scene,concertina(),new T.MeshStandardMaterial({
    color:0x604a39,metalness:.26,roughness:.79
  }),coils);
  wire.name='Coiled beach wire';
  const log=new T.CylinderGeometry(.12,.15,1.72,9);log.translate(0,.65,0);log.rotateZ(.27);
  instanceProps(scene,log,new T.MeshStandardMaterial({color:0x645440,roughness:.93}),flotsam.filter(p=>p.kind==='post'));
  const c=document.createElement('canvas');c.width=c.height=48;
  const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(24,24,1,24,24,24);
  grad.addColorStop(0,'rgba(32,25,22,.56)');grad.addColorStop(.5,'rgba(41,32,25,.26)');grad.addColorStop(1,'rgba(46,39,29,0)');
  ctx.fillStyle=grad;ctx.fillRect(0,0,48,48);
  const tex=new T.CanvasTexture(c),g=new T.PlaneGeometry(3.15,1.9);g.rotateX(-Math.PI/2);
  const contacts=new T.InstancedMesh(g,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),flotsam.length);
  const o=new T.Object3D();
  flotsam.forEach((p,i)=>{
    o.position.set(-p.x-.32,beachSurface(p.x,p.z)+.018,p.z+.39);o.rotation.y=.54;
    o.scale.setScalar(p.scale);o.updateMatrix();contacts.setMatrixAt(i,o.matrix);
  });
  scene.add(contacts);return {shadowMap:tex,beams};
}

function makeFragments(scene,texture,shared){
  let seed=19044;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const stone=new T.IcosahedronGeometry(1,1);
  const vertices=stone.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const n=.96+.12*Math.sin(2.94*x-1.82*y+z)*Math.sin(3.72*z+1.94*y);
    vertices.setXYZ(i,x*n+.12*y,y*n,z*n);
  }
  stone.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color:0xe9dfd2,roughness:.78,map:texture});
  const pebbles=new T.InstancedMesh(stone,material,1450);
  const o=new T.Object3D(),color=new T.Color();
  for(let i=0;i<pebbles.count;i++){
    const x=(random()-.5)*206;
    const z=(i%4===0?10:38)+9*Math.sin(x*.036)+Math.sin(x*.13)*3+(random()-.5)*(i%3===0?54:9);
    const size=.034+random()**3*(z<22?.192:.35);
    o.position.set(-x,beachSurface(x,z)+size*.05,z);
    o.scale.set(size*(1+random()),size*(.23+random()*.32),size);
    o.rotation.set(random()*.18,random()*6.28,random()*.22);o.updateMatrix();pebbles.setMatrixAt(i,o.matrix);
    color.setScalar(.57+random()*.77);pebbles.setColorAt(i,color);
  }
  pebbles.userData.shoreRadius=1.1;pebbles.userData.shoreRange=48;
  pebbles.receiveShadow=true;scene.add(pebbles);
  // Small banks of shingle break up the open tidal flats. One instanced batch.
  const chips=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,2550);
  let sx=0,sz=0;
  for(let i=0;i<chips.count;i++){
    if(i%17===0){sx=random()*69-34;sz=2+random()*25+Math.sin(sx*.52)*2;}
    const x=sx+(random()-.5)*5.4,z=sz+(random()-.5)*1.6;
    const r=.013+.069*random()**3;
    o.position.set(-x,beachSurface(x,z),z);
    o.rotation.set(.1,random()*6.28,.12);
    o.scale.set(r*1.42,r*.51,r);o.updateMatrix();chips.setMatrixAt(i,o.matrix);
    const value=.42+random()*1.51;
    chips.setColorAt(i,color.setRGB(value,value*.97,value*.91));
  }
  chips.userData.shoreRadius=.16;chips.userData.shoreRange=18;chips.receiveShadow=true;scene.add(chips);
  // Dune grass roots follow the toe of the bank, breaking up its outline.
  const blades=[],colors=[],tips=[];
  for(let i=0;i<1850;i++){
    const x=(random()-.5)*344,z=bankPoint(x,0).z-1-random()**2*14;
    const y=beachSurface(x,z)-.055,dark=.12+random()*.12;
    for(let j=0;j<5;j++){
      const offset=random()*.34-.17,length=.24+random()*.61;
      blades.push(-x+offset-.038,y,z,-x+offset+.041,y,z+.03,-x+offset+.09+random()*.23,y+length,z+random()*.19);
      colors.push(dark,.14,.072,dark,.14,.072,.42,.36,.19);
      tips.push(0,0,1);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(blades,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('tip',new T.Float32BufferAttribute(tips,1));g.computeVertexNormals();
  const grass=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  grass.customProgramCacheKey=()=>'dune-grass-wind-v1';
  grass.onBeforeCompile=shader=>{
    shader.uniforms.clock=shared.clock;
    shader.vertexShader='uniform float clock;\nattribute float tip;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x+=tip*sin(clock*2.4+position.x*.45+position.z*.3)*.065;\ntransformed.z+=tip*cos(clock*1.9+position.x*.35)*.032;');
  };
  const dune=new T.Mesh(g,grass);dune.receiveShadow=true;scene.add(dune);
}

// All three piles share a single indexed mesh. Two planes through the
// gaps of this scan isolate the upright pack (including its strap).
function fieldPacks(scene,dressing,slots){
  const kick=new T.InstancedBufferAttribute(new Float32Array(slots.length*4),4);
  kick.setUsage(T.DynamicDrawUsage);
  const travel=1.12; // metres on the reference pile, scaled per instance
  const packs=slots.map(p=>({...p,y:p.y??beachSurface(p.x,p.z)-.035,at:-Infinity,move:0,from:0,amplitude:0}));
  let last=-1;
  dressing.place('gear',slots,null,scene,(mesh,size)=>{
    scene.userData.packs=packs;
    mesh.geometry.setAttribute('packMotion',kick);
    const deform=shader=>{
      shader.uniforms.packBounds={value:size};
      shader.vertexShader=`
        uniform vec3 packBounds;
        attribute vec4 packMotion;
        bool rollingPack(vec3 p){
          return packMotion.w>.5 && p.x>.11 && p.z+.054*p.x-.147*p.y<-.117;
        }
        mat2 rollPack(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        if(rollingPack(position/packBounds))objectNormal.yz=rollPack(packMotion.x)*objectNormal.yz;
      `).replace('#include <begin_vertex>',`
        vec3 transformed=position;
        vec3 p=position/packBounds;
        if(rollingPack(p)){
          vec3 metres=vec3(1.7,.45,1.44),pivot=vec3(.246,.50,-.226);
          vec3 rel=(p-pivot)*metres;
          rel.yz=rollPack(packMotion.x)*rel.yz;
          rel.y+=packMotion.y;
          rel.z-=packMotion.z;
          transformed=(rel/metres+pivot)*packBounds;
        }
      `);
    };
    mesh.material.onBeforeCompile=deform;
    mesh.material.customProgramCacheKey=()=>'field-pack-roll';
    const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    shadow.onBeforeCompile=deform;
    shadow.customProgramCacheKey=()=>'field-pack-depth';
    mesh.customDepthMaterial=shadow;
    mesh.material.addEventListener('dispose',()=>shadow.dispose());
  });
  return s=>{
    if(!scene.userData.packs)return;
    const t=s.time,rewind=t<last,live=sceneBeats(s).live;
    let dirty=false;
    for(let i=0;i<packs.length;i++){
      const p=packs[i];
      if(rewind){
        p.at=-Infinity;p.move=0;
        if(kick.getW(i)){kick.setXYZW(i,0,0,0,0);dirty=true;}

      }
      for(let j=0;j<live.length+(s.blasts?.length??0);j++){
        const b=j<live.length?live[j]:s.blasts[j-live.length];
        if(t<b.at||t-b.at>1.65||b.at-p.at<1.65)continue;
        const d=Math.hypot(p.x-b.x,p.z-b.z),radius=b.heavy?10:7;
        if(d>radius)continue;
        p.at=b.at;p.from=p.move<travel*.5?0:travel;p.amplitude=(s.reducedMotion?.74:1)*(1.45+.54*(1-d/radius));
      }
      if(!Number.isFinite(p.at)||last>=p.at+1.65)continue;
      const u=Math.min(1,Math.max(0,(t-p.at)/1.65));
      const f=Math.min(1,u/.78),bounce=Math.max(0,(u-.78)/.22);
      const rise=p.amplitude*(2.24*f*(1-f)+.32*bounce*(1-bounce));
      // Three half turns leave a different face up, even after the dust
      // settles. Reverse on the next impact without drifting off the pile.
      p.move=p.from+(travel-2*p.from)*(f*f*(3-2*f));
      kick.setXYZW(i,-3*Math.PI*p.move/travel,rise,p.move,1);dirty=true;
    }
    if(dirty)kick.needsUpdate=true;
    last=t;
  };
}

function makeShips(scene){
  const anchorList=[[-124,-221,.85],[94,-188,.62],[-44,-243,.55],[172,-206,.83]];
  const mat=new T.MeshStandardMaterial({color:0x657479,roughness:.72,metalness:.22});
  const geometry=new T.BoxGeometry(),ships=new T.InstancedMesh(geometry,mat,36);
  const piece=new T.Object3D();let slot=0;
  for(const [x,z,scale] of anchorList){
    const parts=[
      [0,.62,0,15,1.15,2.6],[.7,1.52,0,6,.85,2],[-1.5,2.14,0,2.6,.66,1.65],
      [.5,2.47,.1,.8,1.25,.7],[-4,2.27,0,.09,3.6,.09],
      [2.1,2.32,0,.72,1.15,.65],[-4.6,1.38,0,1.55,.58,1.15],[4.5,1.36,0,1.45,.56,1.1],[-4,3.65,0,.14,.14,1.35]
    ];
    for(const [ox,oy,oz,w,h,d] of parts){
      piece.position.set(x+ox*scale,oy*scale,z+oz*scale);piece.scale.set(w*scale,h*scale,d*scale);piece.updateMatrix();ships.setMatrixAt(slot++,piece.matrix);
    }
  }
  scene.add(ships);

  const balloonGeo=new T.SphereGeometry(1,12,8),balloonMat=new T.MeshLambertMaterial({color:0x77848b});
  const balloons=new T.InstancedMesh(balloonGeo,balloonMat,anchorList.length);
  balloons.frustumCulled=false;balloons.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(balloons);

  const tetherPositions=new Float32Array(anchorList.length*6);
  const tetherGeo=new T.BufferGeometry();
  tetherGeo.setAttribute('position',new T.BufferAttribute(tetherPositions,3).setUsage(T.DynamicDrawUsage));
  const tetherMat=new T.LineBasicMaterial({color:0x4b565c,transparent:true,opacity:.42});
  const tethers=new T.LineSegments(tetherGeo,tetherMat);tethers.frustumCulled=false;scene.add(tethers);

  const flashPixels=new Uint8Array(32*32*4);
  for(let i=0;i<1024;i++){
    const dx=(i%32-15.5)/16,dy=(Math.floor(i/32)-15.5)/16;
    const k=Math.exp(-5.5*(dx*dx+dy*dy));
    flashPixels.set([255,220,150,Math.round(k*255)],i*4);
  }
  const flashTex=new T.DataTexture(flashPixels,32,32);flashTex.magFilter=flashTex.minFilter=T.LinearFilter;flashTex.needsUpdate=true;
  const broadsides=[0,1,2,3].flatMap(idx=>{
    const [x,z,scale]=anchorList[idx];
    return [-3.8,3.6].map((ox,muzzle)=>{
      const sp=new T.Sprite(new T.SpriteMaterial({map:flashTex,color:0xffbe6b,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
      sp.position.set(x+ox*scale,2.65*scale,z+2.3*scale);sp.scale.set(18,12,1);sp.visible=false;scene.add(sp);
      return {sp,idx,muzzle};
    });
  });

  const baseHeights=[41,44,47,39];
  return {
    update(t,night,quiet,barrage=null){
      for(let i=0;i<anchorList.length;i++){
        const [x,z,scale]=anchorList[i];
        const swayX=x+Math.sin(t*.42+i*1.9)*2.4;
        const swayZ=z+Math.cos(t*.35+i*2.3)*1.6;
        const by=baseHeights[i]+Math.sin(t*.55+i)*1.1;
        piece.position.set(swayX,by,swayZ);
        piece.rotation.set(.05*Math.sin(t*.4+i),.22+.12*Math.sin(t*.27+i),.04*Math.cos(t*.5+i));
        piece.scale.set(4.2,1.8,1.9);piece.updateMatrix();
        balloons.setMatrixAt(i,piece.matrix);
        tetherPositions[i*6]=x;tetherPositions[i*6+1]=2.4*scale;tetherPositions[i*6+2]=z;
        tetherPositions[i*6+3]=swayX;tetherPositions[i*6+4]=by-.9;tetherPositions[i*6+5]=swayZ;
      }
      balloons.instanceMatrix.needsUpdate=true;
      tetherGeo.attributes.position.needsUpdate=true;
      const h=horizon(t);
      const salving=Boolean(barrage&&!quiet&&t-barrage.calledAt>=0&&t-barrage.calledAt<1.15);
      const active=salving||(!quiet&&h.age>=0&&h.age<.30);
      const pickIdx=(Math.abs(h.n)%2)*2;
      broadsides.forEach(b=>{
        const muzzleAge=salving?((t-barrage.calledAt)-b.idx*.14-b.muzzle*.055):h.age-b.muzzle*.045;
        b.sp.visible=active&&(salving?muzzleAge>=0&&muzzleAge<.38:b.idx===pickIdx&&muzzleAge>=0);
        if(b.sp.visible){
          const fade=Math.exp(-muzzleAge*(salving?10:14));
          b.sp.material.opacity=fade*(night?1.35:1.0);
          const s=(salving?18:13)+muzzleAge*(salving?44:38);b.sp.scale.set(s*1.45,s*1.05,1);
        }
      });
    },
    dispose(){
      scene.remove(ships,balloons,tethers);
      geometry.dispose();mat.dispose();ships.dispose();
      balloonGeo.dispose();balloonMat.dispose();balloons.dispose();
      tetherGeo.dispose();tetherMat.dispose();
      for(const b of broadsides){scene.remove(b.sp);b.sp.material.dispose();}
      flashTex.dispose();
    }
  };
}

