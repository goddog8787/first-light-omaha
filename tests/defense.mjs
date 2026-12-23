import test from 'node:test';
import assert from 'node:assert/strict';
import {createMission,step,canOrder,clearPath} from '../mission.js';
import {skipCrossing,spawnWave} from '../skirmish.js';
import {openConvoy,advanceConvoy,guardsLeft,quayGuard,vessel} from '../convoy.js';
import {drive} from './scenarios/route.mjs';
import {createPhysics} from '../physics.js';
import {readFile} from 'node:fs/promises';

test('One sustained reply starts three independent attacks. No docking or reuse before clearance',()=>{
  const s=Object.assign(createMission(true),{time:84,x:20,z:4});
  openConvoy(s);
  const events=[],c=s.convoy,dt=.01;
  const tick=(act=false)=>{
    const p=vessel(s);
    s.time+=dt;
    advanceConvoy(s,dt,{act,yaw:Math.atan2(p.x-s.x,p.z-s.z),pitch:0},events);
  };
  for(let i=0;i<57;i++)tick(true);
  tick(false);
  assert.equal(c.lock,0);
  for(let i=0;i<64;i++)tick(true);
  assert.equal(c.task,'reply');
  tick(true);
  assert.ok(c.defense&&canOrder(s));
  for(const [wave,count] of [3,4,6].entries()){
    assert.equal(c.index,wave);
    assert.equal(c.task,'guard');
    assert.equal(guardsLeft(s),count);
    assert.equal(new Set(c.entries.map(([id])=>id)).size,count);
    for(const [id,delay] of c.entries){
      assert.equal(quayGuard(s,id),delay===0);
      assert.equal(s.enemyHP[id],2);
      assert.equal(s.defeated[id],Infinity);
    }
    for(let i=0;i<2500;i++)tick();
    assert.equal(s.delivered,wave);
    assert.equal(c.progress,.93);
    for(const [id] of c.entries){
      assert.ok(quayGuard(s,id));
      s.defeated[id]=s.time;s.enemyHP[id]=0;
    }
    s.playerKills++;
    tick();
    assert.ok(!canOrder(s));
    for(let i=0;i<310&&c.index===wave&&s.phase==='convoy';i++)tick();
    assert.equal(s.delivered,wave+1);
  }
  assert.equal(s.phase,'won');
  assert.equal(c.clean,3);
  assert.deepEqual(events,['replyReceived','pierHeld','boatSecured','pierHeld','boatSecured','pierHeld','harborSafe']);
});

test('Both sides scan at different times, choose multiple contacts and lose blocked targets',()=>{
  const s=createMission(true);
  skipCrossing(s);
  const allied=new Set(),foes=new Set(),cadence=new Set(),idle={x:0,z:0};
  for(let i=0;i<540;i++){
    step(s,1/60,{x:0,z:1,fire:true});
    for(const a of s.minds.friends)if(a){cadence.add(a.interval);if(a.target!=null)allied.add(a.target);}
    for(const a of s.minds.enemies)if(a?.target!=null)foes.add(a.target);
  }
  assert.ok(cadence.size>16&&allied.size>2&&foes.size>2&&foes.has(-1));
  s.physics={move(){},floatBoats(){},obstructed:()=>true};
  for(let i=0;i<120;i++)step(s,1/60,idle);
  assert.ok([...s.minds.friends,...s.minds.enemies].every(a=>a?.target==null));
  assert.equal(s.coverFire.length,0);
  spawnWave(s,2);
  assert.ok(!s.minds);
});

test('Veteran pier firefight involves both sides without a manual cover order',async()=>{
  const original=globalThis.fetch;
  const s=createMission(true),waves=[0,0,0],allies=new Set();
  let enemyShots=0,attacksOnPlayer=0,signals=0;
  try{
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'Content-Type':'application/wasm'}});
    s.physics=await createPhysics();
    while(s.time<210&&s.phase!=='done'){
      const input=drive(s);
      if(s.convoy?.defense&&(s.time-s.flashAt<1.24||s.time-s.convoy.start<1.8))input.fire=false;
      const events=step(s,1/60,input);
      if(events.includes('replyReceived'))signals++;
      if(!s.convoy?.defense)continue;
      if(events.includes('allyFire')){
        const f=s.coverFire.at(-1);
        assert.ok(f.id>=18&&f.id<24&&!f.directed&&clearPath(s,f.origin,f.end));
        allies.add(f.k);waves[s.convoy.index]++;
      }
      for(const p of s.projectiles)if(p.at===s.time){
        enemyShots++;if(!(p.casualty>=0))attacksOnPlayer++;
      }
    }
    assert.ok(waves.every(n=>n>0)&&allies.size>=3);
    assert.ok(attacksOnPlayer>0&&enemyShots>attacksOnPlayer);
    assert.equal(signals,1);
    assert.equal(s.delivered,3);
    assert.equal(s.phase,'done');
    assert.equal(s.expired,false);
    console.log({waves,allies:allies.size,enemyShots,attacksOnPlayer});
  }finally{globalThis.fetch=original;s.physics?.dispose();}
});

import {incomingFire} from '../supply.js';
test('Nearby personnel duck after a passing shot, never before or beyond the endpoint',()=>{
  const s={time:5.1,projectiles:[{at:5,duration:.24,origin:{x:-10,y:1,z:0},end:{x:10,y:1,z:0}}]};
  assert.equal(incomingFire(s,0,1,0,0),0);
  s.time=5.3;
  assert.notEqual(incomingFire(s,0,1,0,0),incomingFire(s,0,1,0,1));
  s.time=5.47;
  assert.ok(incomingFire(s,0,1,0,0)>.88);
  assert.equal(incomingFire(s,0,1,7,1),0);
  assert.equal(incomingFire(s,15,1,0,2),0);
  s.time=6;
  assert.equal(incomingFire(s,0,1,0,1),0);
});
