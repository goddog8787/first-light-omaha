import {handMotion} from './feedback.js';
import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';

import {plume,driftingSmoke} from './glints.js';
export function createCarriedProp(view){
  const holder=new T.Group();view.add(holder);
  const body=new T.Group();holder.add(body);
  const metal=new T.MeshStandardMaterial({color:0x394044,roughness:.43,metalness:.39});
  const timber=new T.TextureLoader().load(new URL('./assets/wet-deck.webp',import.meta.url).href);
  timber.colorSpace=T.SRGBColorSpace;
  const wood=new T.MeshStandardMaterial({map:timber,color:0x9d7253,roughness:.73});
  // Wind a continuous UV strip around the changing cross-section of the wooden silhouette.
  const outline=[[-.43,.019,.022,-.022],[-.38,.025,.027,-.024],[-.26,.032,.031,-.028],
    [-.14,.037,.034,-.029],[-.04,.039,.039,-.034],[.035,.031,.029,-.042],
    [.095,.026,.034,-.051],[.15,.034,.056,-.069],[.24,.041,.068,-.076]];
  const positions=[],uv=[],indices=[],segments=24;
  for(let ring=0;ring<outline.length;ring++){
    const [z,rx,ry,cy]=outline[ring];
    for(let i=0;i<=segments;i++){
      const a=i*2*Math.PI/segments,co=Math.cos(a),si=Math.sin(a);
      positions.push(rx*Math.sign(co)*Math.abs(co)**.72,cy+ry*Math.sign(si)*Math.abs(si)**.74,z);
      uv.push((z+.43)/.67,i/segments);
      if(ring&&i){const j=ring*(segments+1)+i;indices.push(j-segments-2,j-segments-1,j,j-segments-2,j,j-1);}
    }
  }
  // Close the end faces, also visible in the narrow field of view.
  const end=(outline.length-1)*(segments+1);
  for(let i=1;i<segments-1;i++)indices.push(0,i+1,i,end,end+i,end+i+1);
  const stock=new T.BufferGeometry();
  stock.setAttribute('position',new T.Float32BufferAttribute(positions,3));stock.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  stock.setIndex(indices);stock.computeVertexNormals();body.add(new T.Mesh(stock,wood));
  // A fine brushed finish and a lengthwise grain shared across the variants.
  for(const mat of [wood,metal]){
    mat.customProgramCacheKey=()=>mat===wood?'grain33':'steel33';
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 localProp;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalProp=position;');
      if(mat===metal)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=.045+.955*smoothstep(.15,.56,-localProp.z);
        totalEmissiveRadiance+=vec3(.027,.036,.042)*(.28+.72*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.));
      `);
      shader.fragmentShader='varying vec3 localProp;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 q=localProp;
        float grain=sin(1150.*q.x+810.*q.y+2.6*sin(q.z*49.+q.y*37.)+1.3*cos(q.z*117.));
        float wear=sin(1720.*q.z+19.*sin(q.x*31.))*cos(710.*q.x+160.*q.y);
        diffuseColor.rgb*=1.+${mat===wood?'.135*grain+.052*wear':'.093*wear+.038*grain'};
      `);
    };
  }
  const trim=[];
  for(const [x,y,z,w,h,d] of [[0,.011,-.22,.048,.021,.13],[0,.009,-.081,.055,.022,.14],[.031,.014,-.06,.022,.021,.031],[0,.006,-.416,.047,.038,.017]]){
    const shape=new T.BoxGeometry(w,h,d).toNonIndexed();shape.translate(x,y,z);trim.push(shape);
  }
  const sling=new T.CatmullRomCurve3([new T.Vector3(-.031,-.043,-.34),new T.Vector3(-.055,-.123,-.06),new T.Vector3(-.045,-.131,.18)]);
  const webbing=new T.TubeGeometry(sling,20,.006,5,false);body.add(new T.Mesh(webbing,new T.MeshStandardMaterial({color:0x69644c,roughness:.94})));
  body.add(new T.Mesh(mergeGeometries(trim),metal));trim.forEach(g=>g.dispose());
  const rail=new T.Mesh(new T.CylinderGeometry(.014,.021,.54,28),metal);
  rail.rotation.x=Math.PI/2;rail.position.set(0,-.002,-.27);body.add(rail);
  const sightRing=new T.Mesh(new T.TorusGeometry(.015,.0035,10,24),metal);
  sightRing.position.set(0,.038,-.012);body.add(sightRing);
  const frontSight=new T.Mesh(new T.BoxGeometry(.005,.028,.008),metal);
  frontSight.position.set(0,.025,-.518);body.add(frontSight);
  const receiver=new T.Mesh(new T.CapsuleGeometry(.017,.14,5,14),metal);
  receiver.rotation.x=Math.PI/2;receiver.position.set(0,.008,-.104);body.add(receiver);
  const details=[],brass=new T.MeshStandardMaterial({color:0xc7a477,metalness:.59,roughness:.38});
  // Follow the exact superellipse at each ring to keep the metal in contact.
  for(const z of [-.386,-.354,-.238,-.084,.018,.096]){
    const j=outline.findIndex(r=>r[0]>=z),stride=segments+1;
    const f=(z-outline[j-1][0])/(outline[j][0]-outline[j-1][0]);
    const points=[];
    for(let n=0;n<segments;n++){
      const a=new T.Vector3().fromArray(positions,3*((j-1)*stride+n));
      const b=new T.Vector3().fromArray(positions,3*(j*stride+n));
      points.push(a.lerp(b,f));
    }
    details.push(new T.TubeGeometry(new T.CatmullRomCurve3(points,true),segments,.00145,5,true));
  }
  for(const side of [-1,1])for(const z of [-.148,-.105,-.06,.011]){
    details.push(new T.SphereGeometry(.003,8,5).translate(side*.031,-.01,z));
  }
  body.add(new T.Mesh(mergeGeometries(details),brass));details.forEach(g=>g.dispose());
  const swift=new T.Mesh(new T.CapsuleGeometry(.029,.089,4,12),metal);
  swift.position.set(0,-.082,-.05);swift.rotation.z=-.15;body.add(swift);
  const frost=new T.Mesh(new T.CylinderGeometry(.021,.026,.19,18),metal);
  frost.rotation.x=Math.PI/2;frost.position.set(0,.031,-.236);body.add(frost);
  // Rings are normal to the centreline of each limb, including the bend at the wrist.
  // One indexed surface per finger, batched into one draw per fabric.
  const fabric=new T.MeshStandardMaterial({color:0x666549,roughness:.99});
  const glove=new T.MeshStandardMaterial({color:0x74513b,roughness:.76});
  const seam=new T.MeshStandardMaterial({color:0x47392a,roughness:.97});
  const patches=new Map([[fabric,[]],[glove,[]],[seam,[]]]);
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  function shape(mat,knots,fold=0){
    const pos=[],idx=[],uv=[],steps=20;
    const points=knots.map(([x,y,z])=>V(x,y,z));
    let tangent=V(0,1,0);
    points.forEach((point,i)=>{
      const axis=points[Math.min(points.length-1,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      const side=tangent.clone().cross(axis).normalize();tangent=axis.clone().cross(side).normalize();
      for(let j=0;j<steps;j++){
        const a=2*Math.PI*j/steps,k=1+fold*(.052*Math.cos(6*a+.7*i)+.033*Math.sin(11*a-1.2*i));
        const p=point.clone().addScaledVector(side,k*knots[i][3]*Math.cos(a)).addScaledVector(tangent,k*(knots[i][4]??knots[i][3])*Math.sin(a));
        pos.push(p.x,p.y,p.z);uv.push(i/knots.length,j/steps);
        if(i){
          const l=i*steps+j,r=i*steps+(j+1)%steps;
          idx.push(l-steps,r-steps,r,l-steps,r,l);
        }
      }
    });
    const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();patches.get(mat).push(g);
  }
  function arm(start,wrist,rad){
    const sample=(t,r)=>[...start.clone().lerp(wrist,t).toArray(),rad*r];
    shape(fabric,[[0,1.02],[.18,1.03],[.27,.94],[.31,1.05],[.37,1.02],[.5,.92],[.56,.99],[.66,1.01],[.71,.91],[.75,.98],[.8,.89],[.835,.95],[.87,.73],[.91,.72],[.95,.74],[.96,.15]].map(([t,r])=>sample(t,r)),1);
    shape(seam,[sample(.855,.77),sample(.872,.8),sample(.896,.77),sample(.902,.72)]);
    shape(glove,[sample(.928,.73),sample(.942,.77),sample(.995,.705),sample(1.08,.57)]);
  }
  arm(V(-.235,-.244,.133),V(-.061,-.079,-.132),.056);
  arm(V(.185,-.245,.222),V(.044,-.084,.082),.058);
  shape(glove,[[-.066,-.084,-.115,.029],[-.055,-.074,-.136,.04,.036],[-.039,-.065,-.164,.043,.033],[-.028,-.062,-.189,.038,.029],[-.022,-.065,-.209,.023,.02],[-.02,-.069,-.218,.001]]);
  for(let j=0;j<4;j++){
    const z=-.207+j*.022,x=.026+(j===3?-.004:0),r=j===3?.0095:.011;
    shape(glove,[[-.025,-.078,z,.012],[.006,-.075,z,r*1.12],[x,-.064,z,r],[x+.009,-.05,z-.003,r],[x+.01,-.033,z-.006,r*.94],[x+.006,-.022+j*.002,z-.01,r*.83],[x+.002,-.018+j*.002,z-.011,.001]]);
  }
  shape(glove,[[-.063,-.063,-.135,.016],[-.055,-.043,-.151,.019],[-.046,-.025,-.174,.016],[-.044,-.017,-.196,.013],[-.042,-.014,-.208,.009],[-.041,-.015,-.213,.001]]);
  shape(glove,[[.055,-.101,.098,.034],[.043,-.073,.076,.039],[.035,-.06,.051,.031,.04],[.031,-.057,.031,.024,.032],[.026,-.055,.018,.001]]);
  shape(glove,[[.032,-.046,.06,.019],[.041,-.025,.045,.016],[.035,-.01,.019,.014],[.032,-.011,-.006,.011],[.03,-.01,-.012,.001]]);
  for(const [mat,parts] of patches){
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 surface=-vViewPosition;
        float weave=(sin(surface.x*1470.)*sin(surface.y*1840.+surface.z*950.));
        diffuseColor.rgb*=1.+.056*weave;
      `);
    };
    holder.add(new T.Mesh(mergeGeometries(parts),mat));parts.forEach(g=>g.dispose());
  }
  const flicker=plume(holder,true),smoke=driftingSmoke(view.parent);
  let lowered=0,current=null,custom=null,tip=0,size=0,previous=0;
  return {update(state,quiet){
    holder.visible=['wall','gate','head','quay','convoy'].includes(state.phase)&&state.recover===0;
    if(!holder.visible){smoke(state,holder,0,0,0,true);return;}
    const k=state.kit;
    if(current!==k||custom!==state.skin?.root){
      current=k;
      if(custom)holder.remove(custom);
      custom=state.skin?.root;body.visible=!custom;
      if(custom)holder.add(custom);
      swift.visible=k.id==='swift';frost.visible=k.id==='frost';
      body.scale.set(swift.visible?1.09:1,1,k.length);
      wood.color.setHex(swift.visible?0x485a4e:frost.visible?0x6a818a:0xc08655);
      metal.color.setHex(swift.visible?0x3d4e49:frost.visible?0x526a7a:0x515960);
      tip=custom?-.15-state.skin.span*.5:-.54*k.length;
      size=custom?Math.max(.24,.35*state.skin.span):.205*k.length;
    }
    const age=state.time-state.flashAt;
    const {kick,load,adjust,sway,bob}=handMotion(state,quiet);
    flicker(age,0,custom?state.skin.glintY:0,tip-.029,size*(1.22-.32*state.aim),state.shots,quiet,k.color,state.aim);
    const heat=quiet||age>.14?0:Math.exp(-age*32);
    metal.emissive.setHex(k.color);metal.emissiveIntensity=heat*.16;
    glove.emissive.setHex(k.color);glove.emissiveIntensity=heat*.023;
    const aim=state.aim??0;
    const signaling=state.phase==='convoy'&&state.convoy.task!=='guard'&&!aim&&age>.35;
    const elapsed=Math.min(.2,Math.max(0,state.time-previous));previous=state.time;
    lowered=quiet?Number(signaling):lowered+(Number(signaling)-lowered)*(1-Math.exp(-elapsed*11));
    const twist=kick*Math.sin(state.shots*2.39);
    holder.position.set(.255*(1-aim)+sway+.009*twist-.037*load+.041*adjust,
      -.244-.115*lowered+(custom?.123:frost.visible?.171:.205)*aim-.068*load+.058*adjust+bob+.008*kick,
      -.46+kick*.069+.039*load-.05*adjust);
    holder.rotation.set(.075*(1-aim)+kick*(.129-.079*aim)-.062*load+.102*adjust,
      .13*(1-aim)+.12*load+.019*twist+.58*sway,
      -.06*(1-aim)-load*.59+.17*adjust+.054*twist+1.7*sway);
    smoke(state,holder,tip,custom?state.skin.glintY:0,size,quiet);
  }};
}
