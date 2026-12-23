import {addFlotation} from './flotation.js';
import RAPIER from './vendor/rapier/rapier.mjs';
import {beachSurface,walkingSurface} from './mission.js';
import {pier,mooringPosts,gateZ,structures,constrainWire} from './harbor-layout.js';
import {crates} from './beach-props.js';

import {flotsam} from './littoral.js';

const radius=.29,halfHeight=.51,centerY=radius+halfHeight;
let ready;
function addTerrain(world){
  const columns=53,rows=77,spacing=2;
  const vertices=new Float32Array(columns*rows*3);
  const triangles=new Uint32Array((columns-1)*(rows-1)*6);
  let vertex=0,index=0;
  for(let row=0;row<rows;row++){
    for(let column=0;column<columns;column++){
      const x=(column-(columns-1)/2)*spacing,z=row*spacing-39;
      vertices.set([x,beachSurface(x,z),z],vertex);
      vertex+=3;
      if(row===rows-1||column===columns-1)continue;
      const a=row*columns+column,c=a+columns;
      triangles.set([a,c,a+1,a+1,c,c+1],index);
      index+=6;
    }
  }
  world.createCollider(RAPIER.ColliderDesc.trimesh(vertices,triangles).setFriction(.89));
}

function addPier(world) {
  const slab=(x,y,z,width,height,depth)=>world.createCollider(
    RAPIER.ColliderDesc.cuboid(width/2,height/2,depth/2).setTranslation(x,y,z).setFriction(.9));
  for(const [a,b,width] of [[pier.head,pier.throat,pier.headWidth],[pier.throat,pier.ramp,pier.width]]){
    slab(pier.x,pier.height-.16,(a+b)/2,width,.32,b-a);
  }
  const run=pier.land-pier.ramp,half=pier.width/2;
  const rampVertices=new Float32Array([pier.x-half,pier.height,pier.ramp,pier.x+half,pier.height,pier.ramp,
    pier.x-half,0,pier.land,pier.x+half,0,pier.land]);
  world.createCollider(RAPIER.ColliderDesc.trimesh(rampVertices,new Uint32Array([0,2,1,1,2,3])).setFriction(.9));
  for(const p of mooringPosts)world.createCollider(RAPIER.ColliderDesc.cylinder(.41,.16).setTranslation(p.x,pier.height+.38,p.z));
  for(const p of structures)slab(p.x,beachSurface(p.x,p.z)+p.h/2,p.z,p.w,p.h,p.d);
  return slab(pier.x,pier.height+1.0,gateZ,pier.width,2,.21);
}

export function warmPhysics(){
  return ready??=RAPIER.init().catch(error=>{ready=null;throw error;});
}
export async function createPhysics(){
  await warmPhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  addTerrain(world);
  const gate=addPier(world);
  const boats=addFlotation(RAPIER,world);
  for(const {x,z,scale,kind} of flotsam){
    if(Math.abs(x)>46||z>108)continue;
    const half=(kind==='post'?.12:kind==='Debris'?.72:.42)*scale;
    world.createCollider(RAPIER.ColliderDesc.cylinder(.46*scale,half)
      .setTranslation(x,beachSurface(x,z)+.39*scale,z));
  }

  const cargo=crates.map(({x,y,z,w,h,d})=>{
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x,y+.035,z).setLinearDamping(.32).setAngularDamping(.46).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2)
      .setMass(14).setFriction(.74).setRestitution(.06),body);
    return body;
  });
  const controller=world.createCharacterController(.021);
  controller.setApplyImpulsesToDynamicBodies(true);
  controller.setCharacterMass(52);
  controller.setMaxSlopeClimbAngle(Math.PI*.28);
  controller.enableSnapToGround(.25);
  let body,collider,fall=0,beached=false,lastFloat=-Infinity;
  const poses=crates.map(p=>({...p,rotation:{x:0,y:0,z:0,w:1}}));

  return {
    sceneDistance(origin,direction,limit){
      const ray=new RAPIER.Ray(origin,direction);
      return world.castRay(ray,limit,true,undefined,undefined,collider,body)?.timeOfImpact??Infinity;
    },
    obstructed(a,b){
      const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz);
      if(len<.06)return false;
      const ray=new RAPIER.Ray(a,{x:dx/len,y:dy/len,z:dz/len});
      return !!world.castRay(ray,len-.03,true,undefined,undefined,collider,body);
    },
    floatBoats(state,dt){
      if(beached)return;
      // Skipping the crossing jumps the clock. Snap the fleet to that same instant
      // before paths are sampled, instead of pulling stragglers ashore from open sea.
      if(state.time-lastFloat>.5)boats.align(state.time);
      lastFloat=state.time;
      world.timestep=dt;boats.before(state.time);
      if(state.time>=30.85){boats.beach();beached=true;}
      if(state.phase==='boat')world.step();
      state.boats=boats.poses();
    },
    regroup(state){
      if(!body)return;
      body.setTranslation({x:state.x,y:walkingSurface(state.x,state.z)+centerY+.035,z:state.z},true);
      fall=0;
    },
    move(state,dx,dz,dt,jump){
      if(gate.isEnabled()&&state.time-state.gateAt>.8)gate.setEnabled(false);
      if(!body){
        body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
          .setTranslation(state.x,walkingSurface(state.x,state.z)+centerY+.04,state.z));
        collider=world.createCollider(RAPIER.ColliderDesc.capsule(halfHeight,radius),body);
      }
      world.timestep=dt;
      const grounded=controller.computedGrounded();
      fall=jump&&grounded?4.9:grounded?-.55:Math.max(-22,fall-12*dt);
      const start=body.translation();
      controller.computeColliderMovement(collider,{x:dx,y:fall*dt,z:dz});
      const delta=controller.computedMovement();
      const destination={x:start.x+delta.x,y:start.y+delta.y,z:start.z+delta.z};
      // The controller can add lateral drift on slopes. Clamp before committing the body.
      constrainWire(state,destination);
      body.setNextKinematicTranslation(destination);
      world.step();
      const next=body.translation();
      state.x=next.x;
      state.z=next.z;
      state.physicalY=next.y-centerY;state.grounded=controller.computedGrounded();
      for(let i=0;i<cargo.length;i++){
        Object.assign(poses[i],cargo[i].translation());
        poses[i].rotation=cargo[i].rotation();
      }
      state.crates=poses;
    },
    dispose(){world.removeCharacterController(controller);world.free();}
  };
}
