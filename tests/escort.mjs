// Run from the game root with node --test tests/escort.mjs.
// Both routes start in the landing craft. No player teleport or damage override.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createMission,step,objective,clearPath,walkingSurface} from '../mission.js';
import {createPhysics} from '../physics.js';
import {free} from '../footpaths.js';
import {conserve} from '../garrison.js';
import {drive} from './scenarios/route.mjs';

function control(s,route){
  const o={x:0,z:0};
  function runTo(x,z){
    const dx=x-s.x,dz=z-s.z,d=Math.hypot(dx,dz);
    if(d>.4){
      o.x=dx/d;o.z=dz/d;o.sprint=true;o.yaw=Math.atan2(dx,dz);
    }else if(route==='cover')o.crouch=true;
  }
  if(s.time<=24)return o;
  if(s.phase!=='wall')return drive(s);
  if(s.waypoint<2){
    const p=objective(s);runTo(p.x,p.z);
  }else if(route==='cover')runTo(-14.5,7.6);
  else if(route==='dash'){
    if(s.time>=39)return drive(s);
    runTo(-6.5,13.5);
  }
  return o;
}

async function scenario(hz,route){
  const s=createMission(true);
  s.physics=await createPhysics();
  const escorts=new Set();
  let close=0,early=0,gate=null,cache=0,back=0,signal=0,landed=0;
  try{
    for(let i=0;i<120*hz;i++){
      const e=step(s,1/hz,control(s,route));
      if(e.includes('replyReceived'))signal++;
      if(e.includes('boatSecured')||e.includes('harborSafe'))landed++;
      if(e.includes('allyFire')&&s.coverFire.length){
        const f=s.coverFire.at(-1);
        if(f.escort){
          assert.ok(!s.losses[f.k]||s.losses[f.k].at>=f.at);
          assert.ok(clearPath(s,f.origin,f.end));
          escorts.add(f.k);
        }
        if(Math.hypot(s.x-f.origin.x,s.z-f.origin.z)<10){
          close++;
          if(s.time<=40)early++;
        }
      }
      if(e.includes('resupply')){
        cache++;
        const {x,z}=s.checkpoint;
        assert.ok(free(x,z));
        assert.ok(z<8.75);
        const y=walkingSurface(x,z)+1.23;
        assert.ok(!clearPath(s,{x,y,z},{x,y,z:12}));
      }
      if(e.includes('backIn')&&s.phase==='wall'&&s.supplied){
        back++;
        assert.equal(s.health,100);assert.equal(s.waypoint,2);
        assert.ok(Math.abs(s.protectedUntil-s.time-3.5)<1e-6);
        assert.ok(Math.hypot(s.x+14.7,s.z-7.65)<.01);
        if(route==='return')break;
      }
      if(!gate&&s.phase==='gate')gate=s.time;
    }
    console.log({route,hz,early,close,escort:escorts.size,lost:s.lost,gate,cache,back});
    assert.equal(cache,1);
    assert.ok(escorts.size>=1);
    if(route==='cover'){
      assert.ok(s.lost>0&&s.lost<31);
      assert.ok(close>=20);
      assert.equal(s.shots,0);
    }else if(route==='dash'){
      // The shortened pier defence can finish before this two-minute sample.
      assert.ok(gate>0);
      assert.equal(signal,1);
      assert.equal(landed,s.delivered);
      assert.ok(s.convoy.defense);
      assert.ok(s.phase==='convoy'||(['won','done'].includes(s.phase)&&landed===3&&!s.expired));
    }else assert.equal(back,1);
  }finally{s.physics.dispose();}
}
const check=createMission(true);
check.phase='wall';check.squadHP[0]=1;check.lost=5;
assert.equal(conserve(check,0),false);
check.lost=6;
assert.ok(conserve(check,0));assert.ok(!conserve(check,1));
check.skirmish=true;assert.ok(!conserve(check,0));
check.skirmish=false;check.phase='convoy';assert.ok(!conserve(check,0));
const original=globalThis.fetch;
try{
  globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'Content-Type':'application/wasm'}});
  for(const hz of [30,60]){
    await scenario(hz,'cover');
    await scenario(hz,'dash');
  }
  await scenario(60,'return');
}finally{globalThis.fetch=original;}
