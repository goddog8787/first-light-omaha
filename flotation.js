import {fleet,course,waveHeight,crossingSeconds} from './crossing.js';

// Safe contact points sampled at ramp release in the full Rapier crossing.
// The ideal course ends inside the shore or caisson for several launches.
const landing=[[.1,-14.6],[7.9,-9.3],[-9.5,-10.5],[13.8,-8.3],[-22,-13],[31.1,-24.5],[-37.9,-8]];
const corners=[[-1.38,-3],[1.38,-3],[-1.38,3],[1.38,3]];
export function addFlotation(R,world){
  const hulls=fleet.map(b=>{
    const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(b.x,.12,b.start)
      .setRotation({x:0,y:Math.sin(b.yaw/2),z:0,w:Math.cos(b.yaw/2)})
      .setLinearDamping(.54).setAngularDamping(1.48).setCanSleep(false));
    world.createCollider(R.ColliderDesc.cuboid(1.68,.29,4.24).setMass(1600).setCollisionGroups(0x00020002),body);
    return body;
  });
  return {
    align(t){
      for(const craft of fleet){
        const body=hulls[craft.id],p=course(craft,t),next=course(craft,t+.04);
        if(t>=crossingSeconds){
          const [x,z]=landing[craft.id];
          body.setTranslation({x,y:.18,z},true);
          body.setRotation({x:0,y:Math.sin(craft.yaw/2),z:0,w:Math.cos(craft.yaw/2)},true);
          body.setLinvel({x:0,y:0,z:0},true);
          body.setAngvel({x:0,y:0,z:0},true);
          continue;
        }
        body.setTranslation({x:p.x,y:waveHeight(p.x,p.z,t),z:p.z},true);
        body.setLinvel({x:(next.x-p.x)/.04,y:0,z:(next.z-p.z)/.04},true);
      }
    },
    before(t){
      hulls.forEach((body,i)=>{
        const b=fleet[i],p=body.translation(),q=body.rotation(),v=body.linvel(),w=body.angvel();
        body.resetForces(true);body.resetTorques(true);
        const goal=course(b,t),next=course(b,t+.04);
        body.addForce({x:(goal.x-p.x)*1850-v.x*2200,y:0,z:(goal.z-p.z)*1850+((next.z-goal.z)/.04-v.z)*2300},true);
        for(const [x,z] of corners){
          const rx=(1-2*(q.y*q.y+q.z*q.z))*x+2*(q.x*q.z+q.y*q.w)*z;
          const ry=2*(q.x*q.y+q.z*q.w)*x+2*(q.y*q.z-q.x*q.w)*z;
          const rz=2*(q.x*q.z-q.y*q.w)*x+(1-2*(q.x*q.x+q.y*q.y))*z;
          const sample={x:p.x+rx,y:p.y+ry,z:p.z+rz};
          const vy=v.y+w.z*rx-w.x*rz;
          const lift=Math.max(0,Math.min(11200,3924+12800*(waveHeight(sample.x,sample.z,t)-sample.y)-1780*vy));
          body.addForceAtPoint({x:0,y:lift,z:0},sample,true);
        }
        const yaw=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x));
        body.addTorque({x:0,y:(b.yaw-yaw)*9500-w.y*6500,z:0},true);
      });
    },
    beach(){for(const body of hulls)body.setBodyType(R.RigidBodyType.Fixed,true);},
    poses(){return hulls.map((body,i)=>{
      const p=body.translation(),q=body.rotation();
      return {...p,yaw:fleet[i].yaw,pitch:Math.asin(Math.max(-1,Math.min(1,2*(q.w*q.x-q.y*q.z)))),
        roll:Math.atan2(2*(q.w*q.z+q.x*q.y),1-2*(q.x*q.x+q.z*q.z))};
    });}
  };
}
