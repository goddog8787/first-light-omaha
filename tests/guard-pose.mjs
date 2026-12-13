import assert from 'node:assert/strict';
import {createMission,step,beachSurface} from '../mission.js';
import {soldier} from '../battlefield.js';

for(const veteran of [false,true])for(const fps of [30,60,120]){
  const s=Object.assign(createMission(veteran),{
    phase:'wall',x:6,z:18,time:45,nextVolley:45,nextBurst:Infinity
  });
  let id,at;
  const pose=()=>soldier(s,id,beachSurface);
  for(let n=0;n<fps;n++){
    const events=step(s,1/fps,{x:0,z:0});
    if(s.windup)id=s.windup.id;
    if(events.includes('enemyFire')){
      assert.equal(s.projectiles.at(-1).id,id);
      assert.equal(s.windup,null);
      at=s.time;
      assert.equal(pose().raised,1);
      assert.equal(pose().crouch,0);
      break;
    }
  }
  assert.ok(Number.isFinite(at));
  let prev=1;
  for(let n=1;n<=fps;n++){
    s.time=at+n/fps;
    const {raised}=pose();
    if(n/fps<.36)assert.equal(raised,1);
    assert.ok(raised<=prev&&prev-raised<=4.5/fps);
    prev=raised;
  }
  assert.equal(prev,0);
  s.time=at+.1;s.defeated[id]=at;
  assert.equal(pose().raised,0);
}
console.log('Guard animation holds across actual events and blends out at 30/60/120 Hz.');
