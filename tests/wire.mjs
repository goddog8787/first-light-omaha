import assert from 'node:assert/strict';
import {createMission,step,clearPath} from '../mission.js';
import {readFile} from 'node:fs/promises';
import {extent,wire,wirePanels,sectors,pier,gateZ} from '../harbor-layout.js';
import {routeFor} from '../footpaths.js';

const mid=sectors.gate.x;
function start(x,open=false,z=wire.z-1,physics=null){
  const s=Object.assign(createMission(),{time:50,phase:open?'head':'gate',gateAt:open?48:Infinity,
    x,z,physics,nextVolley:Infinity,nextSupport:Infinity,boats:[]});
  physics?.regroup(s);
  return s;
}
function walk(s,x,z,frames=40,jump=false){
  for(let i=0;i<frames;i++)step(s,1/60,{x,z,jump:jump&&i===3});
}
// Node fetch cannot read the local WASM URL used by the browser loader.
async function localPhysics(){
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async(input,options)=>{
      const url=new URL(input.url??input,import.meta.url);
      if(url.protocol!=='file:')return original(input,options);
      return new Response(await readFile(url),{headers:{'Content-Type':'application/wasm'}});
    };
    const {createPhysics}=await import('../physics.js');
    return await createPhysics();
  }finally{globalThis.fetch=original;}
}
for(const physical of [false,true]){
  const physics=physical?await localPhysics():null;
  try{
    for(const x of [-extent.x,-5,mid,12,extent.x]){
      const s=start(x,false,wire.z-1,physics);
      walk(s,0,1,60,true);
      assert.ok(s.z<wire.z&&s.z>wire.z-1,'closed at '+x+' z='+s.z);
      const opened=start(x,true,wire.z-1,physics);
      walk(opened,0,1);
      assert.equal(opened.z>wire.z,x===mid,'after opening at '+x+' z='+opened.z);
      if(x===mid){walk(opened,0,-1);assert.ok(opened.z<wire.z);}
    }
    const slide=start(-7,false,wire.z-1,physics);
    walk(slide,.7,.7,60);
    assert.ok(slide.x>-5&&slide.z<wire.z);
    const side=start(wire.right-1,true,wire.z,physics);
    walk(side,1,0);assert.ok(side.x<wire.right);
    const countdown=start(mid,false,wire.z-1,physics);
    countdown.breachAt=countdown.time+1;
    walk(countdown,0,1,59);assert.ok(countdown.z<wire.z);
    walk(countdown,0,1,30);assert.ok(countdown.z>wire.z);
    countdown.recover=.01;step(countdown,1/60,{x:0,z:0});
    assert.ok(countdown.z<wire.z&&Number.isFinite(countdown.gateAt));
    walk(countdown,0,1,75);assert.ok(countdown.z>wire.z);
  }finally{physics?.dispose();}
}
const fast=start(12);step(fast,.5,{x:0,z:1});assert.ok(fast.z<wire.z);
for(const x of [-extent.x,-5,mid,12,extent.x]){
  const a={x,z:31,y:.8},b={x,z:33,y:.8};
  assert.equal(clearPath(start(x),a,b),false);
  assert.equal(clearPath(start(x,true),a,b),x===mid);
  assert.ok(wirePanels.some(p=>Math.abs(p.x-x)<=p.width/2&&p.opens===(x===mid)));
}
for(const x of [-9,14]){
  const route=routeFor({},0,{x,z:30},{x,z:36});
  const crossing=route.legs.find(({a,b})=>a.z<=wire.z&&b.z>wire.z);
  assert.ok(crossing);
  const {a,b}=crossing,at=a.x+(b.x-a.x)*(wire.z-a.z)/(b.z-a.z);
  assert.ok(at>wire.left&&at<wire.right);
}
for(const open of [false,true]){
  const s=start(pier.x,open,gateZ-1);walk(s,0,1);assert.equal(s.z>gateZ,open);
}
