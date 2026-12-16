import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stickVector,releaseStick} from '../sprint.js';
import {createMission,step,spreadCone} from '../mission.js';
import {bodyMotion,handMotion} from '../feedback.js';

test('scaled stick, forward lane, release lock, drag back and pointer cancellation',()=>{
  for(const w of [66,106,145,217.5]){
    const read=(x,z,prev,enabled)=>stickVector(w*x,w*z,w,.62*w,prev,enabled);
    assert.equal(read(.02,.02).z,0);
    const walk=read(0,.21),run=read(.08,.39),high=read(.18,.79);
    assert.ok(walk.z>.45&&walk.z<.6&&!walk.sprint);
    assert.ok(run.sprint&&!run.armed);
    assert.equal(releaseStick(run,true).z,0);
    assert.ok(high.armed&&read(.19,.585,high).armed);
    assert.deepEqual(releaseStick(high,true),{x:0,z:1,sprint:true,locked:true});
    assert.equal(releaseStick(high,false).z,0);
    for(const p of [read(.89,.71),read(0,-1),read(0,.2,high),read(.1,.82,high,false)]){
      assert.ok(!p.sprint&&!p.armed);
      assert.equal(releaseStick(p,true).z,0);
    }
  }
});

function onBeach(){
  return Object.assign(createMission(),{phase:'wall',x:0,z:1,time:24,nextVolley:Infinity});
}
test('sprint speed, spread, gait, recovery and quiet hands at different frame rates',()=>{
  for(const hz of [30,60,120]){
    const walk=onBeach(),run=onBeach(),view={yaw:0,pitch:0};
    for(let i=0;i<hz;i++)for(const s of [walk,run]){
      step(s,1/hz,{x:0,z:1,sprint:s===run});
      bodyMotion(s,view,1/hz);
    }
    assert.ok(Math.abs(walk.z-5.15)<1e-5);
    assert.ok(run.z-walk.z>.95&&run.z-walk.z<1.05);
    assert.ok(run.bodyMotion.steps>walk.bodyMotion.steps);
    assert.ok(spreadCone(run)>1.65*spreadCone(walk));
    assert.equal(handMotion(run,true).bob,0);
    const z=run.z;
    for(let i=0;i<hz/2;i++)step(run,1/hz,{x:0,z:0,aim:true,sprint:true});
    assert.equal(run.z,z);
    assert.ok(run.sprint<.001&&spreadCone(run)<.001);
    run.sprint=1;run.recover=1;step(run,1/hz,{x:0,z:1,sprint:true});
    assert.equal(run.sprint,0);
  }
});
test('the visual wake stays bounded, follows the simulated object and expires',()=>{
  for(const reducedMotion of [false,true]){
    const s=onBeach();s.reducedMotion=reducedMotion;
    let contact=false;
    for(let i=0;i<210;i++){
      step(s,1/120,{x:0,z:0,frag:i===0,yaw:0,pitch:0});
      const g=s.grenades[0];
      if(!g)continue;
      if(g.contact)contact=true;
      if(reducedMotion){assert.equal(g.tail,undefined);continue;}
      assert.ok(g.tail.length<=12&&g.tail.length>0);
      assert.ok(g.tail.every((p,k)=>p.at<s.time&&(!k||p.at>g.tail[k-1].at)));
    }
    assert.ok(contact);
    assert.equal(s.grenades.length,0);
    assert.equal(s.blasts.length,1);
  }
});
