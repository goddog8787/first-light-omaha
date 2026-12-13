import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {beachGrid,sparseGrid} from '../strand-render.js';
import {createMission,beachSurface} from '../mission.js';
import {passengerEye,crossingSeconds} from '../crossing.js';
import {soldier,bunkerStart} from '../battlefield.js';
import {terrainSampler,plant,steps} from '../footing.js';

const grid=beachGrid(),width=grid.parameters.widthSegments+1;
const boots=new T.InstancedBufferAttribute(new Float32Array(4),4);
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
let frames=0,swing=0,slip=0,gap=0;
for(const geom of [grid,sparseGrid(grid,false)]){
  const floor=terrainSampler(geom,width),mesh=new T.Mesh(geom);
  // Independent check of winding, diagonal, reduced indices and flipped game X.
  for(let i=0;i<42;i++){
    const x=37*Math.sin(i+.32),z=28+31*Math.cos(i*.79);
    ray.ray.origin.set(-x,20,z);
    assert.ok(Math.abs(ray.intersectObject(mesh)[0].point.y-floor(x,z))<1e-6);
  }
  for(const veteran of [false,true]){
    const s=createMission(veteran),prev=[];
    for(let frame=0;frame<=60*crossingSeconds;frame++){
      s.time=frame/60;
      const eye=passengerEye(s,false);
      s.x=eye.x;s.z=eye.z;
      for(let i=0;i<18;i++){
        const a=soldier(s,i,beachSurface),feet=steps(a);
        const {x,z,yaw}=a,y=floor(x,z),height=1.67+.065*Math.sin(i*7.7),w=.978+.067*Math.sin((i+170)*40);
        plant(boots,0,feet,x,y,z,yaw,height,w,floor);
        assert.ok(feet.left.lift===0||feet.right.lift===0);
        const lateral=(feet.left.x-feet.right.x)*Math.cos(yaw)+(feet.right.z-feet.left.z)*Math.sin(yaw);
        assert.ok(.183*height*w+lateral>.09,'Side-step crossed the legs');
        frames++;
        for(let j=0;j<2;j++){
          const foot=j?feet.right:feet.left,idx=2*i+j;
          const packed=boots.array[2*j];
          assert.ok(packed>0&&packed<2**24);
          // Reconstruct the sole anchor from the same float32 instance data as the GPU.
          const dx=(Math.floor(packed/4096)/2047-1+(j?.073:-.11))*height*w;
          const dz=(packed%4096/2047-1+(j?.074:-.132))*height;
          const px=x-dx*Math.cos(yaw)+dz*Math.sin(yaw);
          const pz=z+dx*Math.sin(yaw)+dz*Math.cos(yaw);
          const py=y+height*(boots.array[2*j+1]+(j?0:.003));
          gap=Math.max(gap,Math.abs(py-floor(px,pz)-foot.lift));
          if(foot.lift>.06)swing++;
          const p=prev[idx];
          if(p&&foot.lift===0)slip=Math.max(slip,Math.hypot(p.x-px,p.z-pz));
          prev[idx]=foot.lift===0?{x:px,z:pz}:null;
        }
      }
    }
    s.defeated[2]=s.time;
    assert.equal(soldier(s,2,beachSurface).strip,null);
    assert.equal(soldier(s,bunkerStart,beachSurface).strip,null);
  }
}
console.log({frames,swing,slip,gap});
assert.ok(swing>10000);
assert.ok(gap<.001,'Sole offset differs from rendered terrain');
assert.ok(slip<.003,'Support foot slid between samples');
