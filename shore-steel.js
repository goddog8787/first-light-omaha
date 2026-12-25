import * as T from './vendor/three.module.min.js';
import {mergeGeometries} from './vendor/addons/utils/BufferGeometryUtils.js';

// One shared, tileable patch of cold rolled steel. Different noise wavelengths
// break up the mill scale, rust islands and grit without another asset fetch.
export function rolledSteel(){
  const n=256,rgba=new Uint8Array(n*n*4);
  let seed=478;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const field=new Float32Array(n*n);
  for(const step of [32,16,8,4,2,1]){
    const m=n/step,grid=Float32Array.from({length:m*m},random);
    for(let y=0;y<n;y++){
      const row=(y/step|0)*m,next=(row+m)%grid.length,v=(y%step)/step;
      for(let x=0;x<n;x++){
        const i=x/step|0,j=(i+1)%m,u=(x%step)/step;
        const a=grid[row+i]*(1-u)+grid[row+j]*u,b=grid[next+i]*(1-u)+grid[next+j]*u;
        field[y*n+x]+=((1-v)*a+v*b-.5)*Math.pow(step,.25);
      }
    }
  }
  for(let i=0;i<field.length;i++){
    const rust=T.MathUtils.clamp((field[i]-.37)*1.7,0,1);
    const grit=48*(random()-.5)+field[i]*9;
    rgba[i*4]=92+rust*51+grit;
    rgba[i*4+1]=96-rust*19+grit;
    rgba[i*4+2]=96-rust*51+grit;
    rgba[i*4+3]=255;
  }
  const map=new T.DataTexture(rgba,n,n);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.anisotropy=8;map.needsUpdate=true;
  return new T.MeshStandardMaterial({map,vertexColors:true,roughness:.81,metalness:.32});
}

// Three orthogonal I-sections, square cut ends and a bolted splice. Vertex
// tint distinguishes exposed flange edges, the recessed web and tidal staining.
export function hedgehog(){
  const parts=[],axis=new T.Matrix4(),vec=new T.Vector3();
  function add(g,x,y,z,tint,web=false){
    const {position:p,normal,uv}=g.attributes;
    const colors=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
      const cap=Math.abs(normal.getY(i))>.9;
      const edge=Math.abs(normal.getX(i))>.9;
      vec.set(u+x,v+y,w+z).applyMatrix4(axis);
      const foot=T.MathUtils.clamp((vec.y+.05)*2.6,0,1);
      const k=tint*(.48+.52*foot)*(cap?1.38:edge&&!web?1.52:1);
      colors.set([k*(1.19-.19*foot),k*.97,k*(.75+.2*foot)],3*i);
      uv.setXY(i,(edge?w+z:u+x)*1.7+vec.y*.035,(cap?w+z:v+y)*1.7);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(g.translate(x,y,z).applyMatrix4(axis));
  }
  const bar=(x,y,z,w,h,d,tint,web)=>add(new T.BoxGeometry(w,h,d),x,y,z,tint,web);
  for(let i=0;i<3;i++){
    axis.makeRotationFromEuler(new T.Euler(Math.acos(1/Math.sqrt(3)),.28+i*2*Math.PI/3,0,'YXZ'));
    axis.setPosition(0,.795,0);
    bar(0,0,0,.026,2.74,.22,.66,true);
    for(const s of [-1,1]){
      bar(0,0,s*.116,.192,2.74,.026,1);
      // Dark joint reinforcement and bright, raised hexagonal fasteners.
      bar(0,0,s*.144,.235,.72,.038,.74);
      for(const dy of [-.28,.28])for(const dx of [-.068,.068]){
        const nut=new T.CylinderGeometry(.025,.031,.024,6).rotateX(Math.PI/2);
        add(nut,dx,dy,s*.173,1.8);
      }
    }
  }
  const geo=mergeGeometries(parts);
  geo.computeBoundingBox();geo.computeBoundingSphere();
  return geo;
}

// A continuous helix with independent tie wires and short, paired barbs.
// Kept separate from the hedgehog so the thin strands can be culled as a unit.
export function concertina(){
  const pts=[],parts=[];
  for(let i=0;i<=96;i++){
    const a=i*Math.PI/8,r=.43+.016*Math.sin(i*2.1);
    pts.push(new T.Vector3(i/32-1.5,.43+r*Math.cos(a),r*Math.sin(a)+.05*Math.sin(i*.2)));
  }
  parts.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts),112,.014,5,false));
  for(const side of [-1,1]){
    parts.push(new T.CylinderGeometry(.012,.012,3.02,5).rotateZ(Math.PI/2).translate(0,.43,side*.41));
  }
  for(let i=2;i<96;i+=4){
    const p=pts[i];
    for(const s of [-1,1])parts.push(new T.ConeGeometry(.017,.093,4).translate(0,.043,0)
      .rotateZ(s*1.12).rotateX(i*Math.PI/8).translate(p.x,p.y,p.z));
  }
  const geo=mergeGeometries(parts);
  geo.computeBoundingSphere();
  return geo;
}
