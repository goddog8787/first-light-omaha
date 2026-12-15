import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from '../vendor/three.module.min.js';
import {createWeather} from '../weather.js';
import {createMission,step} from '../mission.js';
import {crossingRate,crossingRemaining,crossingSeconds} from '../crossing.js';
import {nearbyStep} from '../garrison.js';

test('visibility, reversible level changes and bounded particle uploads',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,2.1,.095,500);
  scene.add(camera);
  camera.position.set(2,1.6,-6);
  const sky=createWeather(scene,new T.Texture());
  sky.quality('high');
  const batch=scene.getObjectByName('Sea spray & shoreline atmosphere').geometry;
  const s=Object.assign(createMission(),{phase:'wall',x:-2,z:-6,time:27.24});
  function draw(view,pressure=0){
    if(view)view.updateMatrixWorld();
    sky.update(s,view,pressure);
    const n=batch.instanceCount;
    for(const key of ['centerSize','heightAngle','tone']){
      const a=batch.getAttribute(key),size=n*a.itemSize;
      assert.ok(n<=a.count);
      assert.ok(a.array.subarray(0,size).every(Number.isFinite));
      assert.equal(a.updateRanges.length,n?1:0);
      if(n)assert.deepEqual(a.updateRanges[0],{start:0,count:size});
    }
    return n;
  }
  const total=draw(null);
  camera.lookAt(4.3,1,2.9);
  const visible=draw(camera),light=draw(camera,2);
  assert.ok(light>0&&light<visible&&visible<total);
  camera.lookAt(2,1,-12);
  assert.ok(draw(camera)<visible);
  camera.lookAt(4.3,1,2.9);
  assert.equal(draw(camera),visible);
  // Local events still need a visible response with the ambient layer reduced.
  sky.quality('fast');
  const idle=draw(camera);
  s.blasts.push({x:-4,y:0,z:3,at:s.time-.21,heavy:true,water:false});
  const active=draw(camera);
  assert.ok(active>idle&&active-idle<=8);
  s.blasts[0].at-=2.2;
  assert.equal(draw(camera),idle);
  sky.dispose();
});

test('nearby footsteps follow movement and never replay a contact',()=>{
  const s=createMission(true);
  assert.equal(nearbyStep(s,0),undefined);
  let count=0;
  for(let i=0;i<29*30;i++){
    const last=s.time;
    step(s,1/30,{x:0,z:0,steady:true});
    const p=nearbyStep(s,last);
    if(!p)continue;
    assert.ok(p.pace>.34&&p.contactAt>last&&p.contactAt<=s.time);
    assert.ok(Math.hypot(p.x-s.x,p.z-s.z)<9);
    assert.equal(nearbyStep(s,s.time),undefined);
    count++;
  }
  assert.ok(count>0);
});

test('approach countdown holds through ramp slowdown at different frame rates',()=>{
  for(const hz of [30,60,120]){
    let t=0,elapsed=0,last=2;
    while(t<crossingSeconds){
      const rate=crossingRate(t);
      assert.ok(rate<=last&&rate>=1);
      if(t>=20.33)assert.equal(rate,1);
      assert.ok(Math.abs(elapsed+crossingRemaining(t)-crossingRemaining(0))<1/hz);
      last=rate;
      t+=rate/hz;
      elapsed+=1/hz;
    }
    assert.equal(crossingRemaining(t),0);
  }
});
