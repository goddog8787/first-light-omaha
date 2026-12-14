import assert from 'node:assert/strict';
import {kits} from '../kits.js';
import {bodyMotion,handMotion,recoil,scenery} from '../feedback.js';

for(const hz of [30,60,120]){
  const dt=1/hz;
  const view={yaw:0,pitch:0};
  const s={phase:'wall',grounded:true,x:0,z:4,aim:0,time:30,kit:kits[0],move:1,flashAt:-10};
  function tick(){s.time+=dt;bodyMotion(s,view,dt);}
  for(let i=0;i<hz;i++)tick();
  assert.equal(s.bodyMotion.steps,0);
  assert.equal(s.bodyMotion.surface,'sand');
  for(let i=0;i<hz;i++){s.z+=4.15*dt;tick();}
  const steps=s.bodyMotion.steps;
  assert.ok(steps>3&&steps<3.2);
  s.grounded=false;
  for(let i=0;i<hz*.6;i++){s.z+=3*dt;tick();}
  assert.equal(s.bodyMotion.steps,steps);
  s.grounded=true;tick();
  assert.equal(s.bodyMotion.landAt,s.time);
  for(let i=0;i<hz*.05;i++)tick();
  assert.ok(s.bodyMotion.dip>.22);
  for(let i=0;i<hz;i++)tick();
  assert.equal(s.bodyMotion.dip,0);
  s.z=-7;tick();assert.equal(s.bodyMotion.surface,'water');
  s.x=20;tick();assert.equal(s.bodyMotion.surface,'wood');
  assert.equal(s.bodyMotion.steps,steps);
  s.z=27;tick();assert.equal(s.bodyMotion.surface,'earth');
  s.recover=1;tick();assert.equal(s.bodyMotion,null);
  for(const kit of kits){
    const a={kit,aim:0,shots:1};
    for(const start of [0,1.115,1.12]){
      const camera={yaw:.3,pitch:start};
      let peak=0;
      for(let i=0;i<3*hz;i++){
        recoil(a,camera,dt,i===0,false);
        assert.ok(camera.pitch<=1.12+1e-10);
        peak=Math.max(peak,camera.pitch);
      }
      if(!start)assert.ok(peak>.054);
      assert.ok(Math.abs(camera.pitch-start)<1e-8);
      assert.ok(Math.abs(camera.yaw-.3)<1e-8);
    }
    Object.assign(a,{time:40,flashAt:39.96,reloadUntil:0});
    assert.ok(handMotion(a,false).kick>0);
    assert.equal(handMotion(a,true).kick,0);
    a.reloadUntil=a.time+.5*kit.refill;
    assert.ok(handMotion(a,false).adjust>.95);
    assert.equal(handMotion(a,false).load,1);
  }
}
console.log('Gait, ground contact, hands and camera limits passed.');
const s={x:1,z:4,shots:1,flashAt:38};
assert.equal(scenery(s,0,-.6).material,'sand');
assert.equal(scenery({...s,z:-10},0,-.6).material,'water');
assert.equal(scenery({...s,x:20,z:-10},0,-.6).material,'wood');
assert.equal(scenery({...s,z:23},0,-.6).material,'earth');
assert.equal(scenery(s,0,.4),null);
assert.equal(scenery({...s,physics:{sceneDistance:()=>1}},0,0).material,'stone');
assert.equal(scenery({...s,lastImpact:{at:38}},0,-.6),null);
