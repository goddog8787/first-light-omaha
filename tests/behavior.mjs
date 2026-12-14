import assert from 'node:assert/strict';
import {createMission,step,beachSurface} from '../mission.js';
import {soldier,updateLookouts} from '../battlefield.js';
import {passengerPose,seats} from '../crossing.js';
import {reactNearby,squadAdvance} from '../garrison.js';

const init=()=>Object.assign(createMission(),{time:40,phase:'wall',x:0,z:6,nextVolley:Infinity,nextBurst:Infinity});
const pose=(s,k)=>squadAdvance(s,Math.floor(k/seats),k%seats);
const still={x:0,z:0};
for(const fps of [30,60,120]){
  const dt=1/fps;
  function firstLook(i){
    for(let n=0;n<fps*5;n++){
      if(passengerPose(0,i,n*dt).head*(i%2?-1:1)>.52)return n*dt;
    }
    assert.fail('Missing glance at seat '+i);
  }
  for(let i=0;i<seats;i+=2){
    const lag=firstLook(i+1)-firstLook(i);
    assert.ok(lag>.22&&lag<.6,'Seatmates should respond in sequence');
  }

  // Invisible movement must not leak into the pose, even at high frame rates.
  function observe(unseen){
    const s=init(),trace=[];
    for(let n=0;n<4*fps;n++){
      const visible=n<fps||n>=3*fps;
      const x=n<fps?7:visible?-14:unseen;
      s.time+=dt;
      const prev=s.lookouts[0]?.yaw;
      updateLookouts(s,dt,beachSurface,()=>visible,{x,y:1,z:6});
      const m=s.lookouts[0];
      if(prev!=null)assert.ok(Math.abs(m.yaw-prev)<=dt*4.25+1e-8);
      const a=soldier(s,0,beachSurface);
      assert.deepEqual(soldier(s,0,beachSurface),a);
      if(n>=fps*1.4&&n<fps*3){
        assert.equal(m.visible,false);
        assert.equal(m.x,7);
      }
      trace.push([a.yaw,a.head]);
    }
    assert.equal(s.lookouts[0].x,-14);
    return trace;
  }
  assert.deepEqual(observe(-20),observe(25));

  const s=init();s.time=55;
  const p=pose(s,0),point={x:p.x+1,z:p.z};
  reactNearby(s,point,1);
  assert.equal(pose(s,0).startled,0);
  assert.ok(s.responses[0].watch);
  assert.ok(s.responses.some(Boolean));
  assert.ok(Array.from({length:3*seats},(_,k)=>k).some(k=>pose(s,k)&&!s.responses[k]));
  s.responses.forEach((r,k)=>{
    const a=pose(s,k);
    assert.ok(Math.hypot(point.x-a.x,point.z-a.z)<9);
  });
  for(let n=1;n<=fps*3;n++){
    s.time=55+n*dt;
    const a=pose(s,0);
    if(n===fps*.6)assert.ok(a.startled>.5);
  }
  assert.equal(pose(s,0).startled,0);

  for(const blocked of [true,false]){
    const state=init();
    step(state,dt,still);
    const cue=state.allyCue;
    assert.ok(cue);
    assert.equal(pose(state,cue.k).aim,0);
    while(state.time<(cue.start+cue.at)*.5)step(state,dt,still);
    const halfway=pose(state,cue.k);
    assert.ok(halfway.aim>.4&&halfway.aim<.7);
    assert.equal(halfway.firing,0);
    if(blocked)state.physics={obstructed:()=>true,move(){},floatBoats(){}};
    while(state.time<cue.at)step(state,dt,still);
    assert.equal(state.allyShots,blocked?0:1);
    assert.ok(pose(state,cue.k).aim>.99);
    if(blocked){
      for(let n=0;n<fps*.4;n++)step(state,dt,still);
      assert.equal(pose(state,cue.k).aim,0);
    }
  }
}
console.log('Staggered glances, sight memory, local reactions and interrupted turns passed at 30/60/120 Hz.');
