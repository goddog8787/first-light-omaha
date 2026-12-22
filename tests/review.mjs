import assert from 'node:assert/strict';
import {createMission,step,threatSources,leadLaunch} from '../mission.js';
import {boatPose,deckPoint,fleet,passengerEye} from '../crossing.js';
for(const time of [3,5,10,15,20,22]){
  const s=createMission();
  s.time=time;
  const lamp=deckPoint(boatPose(fleet[1],time,s),.85,1.62,-1.6);
  assert.deepEqual(leadLaunch(s),{...lamp,label:'leadLaunch'});
}
for(const hz of [30,60]){
  const s=createMission();
  const tick=(act,offset=0)=>{
    const q=leadLaunch(s),eye=passengerEye(s,false);
    return step(s,1/hz,{x:0,z:0,act,yaw:Math.atan2(q.x-eye.x,q.z-eye.z)+offset,
      pitch:Math.atan2(q.y-eye.y,Math.hypot(q.x-eye.x,q.z-eye.z))});
  };
  while(s.time<3)tick(false);
  assert.equal(s.leadAligned,true);
  for(let i=0;i<hz;i++)tick(true,Math.PI);
  assert.equal(s.leadLock,0);
  for(let i=0;i<Math.floor(hz*.35);i++)tick(true);
  assert.equal(s.leadReplied,false);
  tick(false);assert.equal(s.leadLock,0);
  let replies=0;
  for(let i=0;i<hz;i++)if(tick(true).includes('leadReply'))replies++;
  assert.equal(replies,1);assert.ok(s.flareCharge);
}
for(const [z,yaw,xTarget,zTarget] of [[2,-Math.PI/2,-29,2],[18,Math.PI,0,2],[2,0,0,31]]){
  const s=Object.assign(createMission(),{phase:'wall',x:0,z,time:33,flareCharge:true});
  const fire=()=>step(s,1/60,{x:0,z:0,flare:true,yaw}).includes('lightUp');
  assert.ok(fire());assert.ok(!fire());
  assert.ok(Math.hypot(s.flareX-xTarget,s.flareZ-zTarget)<1e-6);
}

// A player-targeted burst, another direction, a shot at an ally and two hits.
const hud=createMission();
hud.time=10;
for(const [id,casualty] of [[1,-1],[2,0],[8,-1],[8,-1],[8,-1],[8,-1]]){
  hud.projectiles.push({id,origin:{x:id,z:30},at:9.7,casualty});
}
for(const source of [3,4,8])hud.hits.push({source,origin:{x:source,z:30},at:9.9});
assert.deepEqual(threatSources(hud,4).map(t=>t.id),[8,1,4,3]);
assert.equal(threatSources(hud,1).length,1);
hud.time=12;
assert.deepEqual(threatSources(hud,4).map(t=>t.id),[8,4,3]);
hud.time=12.4;
assert.equal(threatSources(hud,4).length,0);
