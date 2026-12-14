import assert from 'node:assert/strict';
import {kits} from '../kits.js';
import {createMission,step,pickGuard,hitZones,walkingSurface,beachSurface,shoreCount} from '../mission.js';
import {soldier} from '../battlefield.js';
import {openConvoy} from '../convoy.js';
import {flight} from '../airspace.js';

const spawn=kit=>Object.assign(createMission(false,kit.id),{time:40,phase:'wall',x:1,z:13,nextSupport:Infinity,nextVolley:Infinity,nextBurst:Infinity});
const idle={x:0,z:0};
function point(s,head){
  const a=soldier(s,2,beachSurface),zone=hitZones(a,2);
  const y=head?zone.top:zone.split-.29;
  const x=a.x-s.x,z=a.z-s.z,eye={x:s.x,y:walkingSurface(s.x,s.z)+1.66,z:s.z};
  const yaw=Math.atan2(x,z),pitch=Math.atan2(y-eye.y,Math.hypot(x,z));
  return {eye,yaw,pitch};
}
assert.equal(createMission(false,'absent').kit.id,'dawn');
for(const fps of [30,60,120])for(const kit of kits){
  const dt=1/fps;
  const s=spawn(kit);
  assert.equal(s.ammo,kit.capacity);
  function trigger(s,head,expected){
    const {eye,yaw,pitch}=point(s,head);
    const q=pickGuard(s,eye,yaw,pitch);
    assert.equal(q.target,2);assert.equal(q.head,head);
    const events=step(s,dt,{...idle,fire:true,yaw,pitch});
    assert.ok(events.includes(expected),JSON.stringify(events));
  }
  trigger(s,false,'bodyHit');
  assert.equal(s.enemyHP[2],1);assert.equal(s.enemyHP[1],2);
  assert.equal(shoreCount(s),0);assert.equal(s.defeated[2],Infinity);
  while(s.time<s.flashAt+kit.interval)step(s,dt,idle);
  trigger(s,false,'finishHit');
  assert.equal(s.enemyHP[2],0);assert.equal(shoreCount(s),1);
  assert.equal(s.ammo,kit.capacity-2);
  const second=spawn(kit);
  trigger(second,true,'headHit');assert.equal(second.enemyHP[2],0);
  assert.equal(second.ammo,kit.capacity-1);assert.equal(shoreCount(second),1);
  assert.ok(step(second,dt,{...idle,reload:true}).includes('refillStart'));
  for(let i=0;i<Math.ceil(kit.refill*fps)+1;i++)step(second,dt,idle);
  assert.equal(second.ammo,kit.capacity);
  second.ammo=0;openConvoy(second);assert.equal(second.ammo,kit.capacity);
  const crouch=spawn(kit);crouch.quietUntil[2]=42;
  for(let i=0;i<fps*.33;i++)step(crouch,dt,idle);
  assert.ok(soldier(crouch,2,beachSurface).crouch>.7);
  trigger(crouch,true,'headHit');
  const wall=spawn(kit),q=point(wall,true);
  wall.physics={obstructed:()=>true};
  assert.equal(pickGuard(wall,q.eye,q.yaw,q.pitch).target,-1);
}
for(const t of [5,6.6,7,41,76]){
  const p=flight(t),q=flight(t+.001);
  assert.ok(Math.abs((q.z-p.z)*1000-p.vz)<.002);
  assert.ok(Math.abs((q.y-p.y)*1000-p.vy)<.002);
  assert.ok(Number.isFinite(p.yaw+p.pitch+p.bank));
}
console.log('All three kits, standing and crouched hit zones, occlusion, restocking and formation motion passed.');
