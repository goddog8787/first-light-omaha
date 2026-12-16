import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addBlast,surfaceAt,terrainWear} from '../aftermath.js';
import {createGyro} from '../gyro.js';
import {BufferAttribute} from '../vendor/three.module.min.js';

test('landscape rotation reverses horizontal input without changing pitch',async t=>{
  const target=new EventTarget(),orientation={angle:90};
  t.mock.method(performance,'now',()=>now);
  let now=100;
  Object.assign(globalThis,{screen:{orientation},window:Object.assign(target,{DeviceMotionEvent:Event}),isSecureContext:true});
  const moves=[],gyro=createGyro({active:()=>true,corrected:()=>true,status:()=>{},apply:(x,y)=>moves.push([x,y])});
  assert.equal(await gyro.enable(),'ok');
  function sample(beta,gamma){
    now+=16;
    target.dispatchEvent(Object.assign(new Event('devicemotion'),{rotationRate:{beta,gamma}}));
  }
  sample(0,0);sample(12,-24);sample(-12,24);
  orientation.angle=270;sample(0,0);sample(-12,24);
  gyro.stop();sample(12,-24);
  assert.equal(moves.length,3);
  assert.ok(moves[0][0]>0&&moves[0][1]>0&&moves[1][0]<0&&moves[1][1]<0);
  for(let i=0;i<2;i++)assert.ok(Math.abs(moves[0][i]-moves[2][i])<1e-8);
});

test('surface marks respect the pier, sea and scenery, and expire by capacity',()=>{
  const s={time:25,blasts:[]};
  for(const [x,z,m] of [[20,-7,'wood'],[0,-6,'water'],[2,5,'sand'],[4,22,'earth'],[2.9,19,'stone'],[-14,10,'metal']])
    assert.equal(surfaceAt(x,z),m);
  addBlast(s,{x:0,y:0,z:-5});assert.ok(!s.marks?.length);
  addBlast(s,{x:0,y:5,z:5});assert.ok(!s.marks?.length);
  addBlast(s,{x:20,y:1.7,z:-7});assert.equal(s.marks[0].depth,0);
  for(let i=0;i<15;i++)addBlast(s,{x:i,y:.1,z:4});
  assert.equal(s.marks.length,12);
  assert.equal(s.marks[0].x,3);
});

test('terrain depression and raised lip never accumulate and restore on eviction',()=>{
  const pos=new BufferAttribute(new Float32Array([-2,0,5,-3.5,0,5,-6,0,5]),3);
  const shade=new BufferAttribute(new Float32Array(3),1),wear=terrainWear(pos,shade);
  const s={time:25,blasts:[]};
  addBlast(s,{x:2,y:.08,z:5});wear(s.marks);
  assert.ok(pos.getY(0)<-.15&&pos.getY(1)>0&&pos.getY(2)===0);
  const version=pos.version;
  wear(s.marks);assert.equal(pos.version,version);
  addBlast(s,{x:2,y:.08,z:5});wear(s.marks);assert.ok(pos.getY(0)>-.18);
  wear([]);assert.ok(shade.array.every(x=>x===0)&&pos.getY(0)===0);
});
