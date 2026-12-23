import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMission,step,requestCover,clearPath,walkingSurface} from '../mission.js';
import {skipCrossing} from '../skirmish.js';
import {free} from '../footpaths.js';
const idle={x:0,z:0,yaw:0,pitch:-.02};

test('Direct a real shot, with a single acknowledgement and cooldown on fire',()=>{
  for(const hz of [30,60])for(const veteran of [false,true]){
    const s=createMission(veteran);
    assert.equal(requestCover(s),null);
    skipCrossing(s);
    for(let i=0;i<hz;i++)step(s,1/hz,{...idle,z:1,sprint:true});
    assert.equal(requestCover(s,0,-.02),'coverPending');
    const call=s.coverOrder;
    assert.equal(requestCover(s,.25),'coverPending');
    assert.equal(s.coverOrder,call);
    assert.equal(s.coverReady,0);
    let replies=0,shots=0;
    for(let i=0;i<7*hz;i++){
      const e=step(s,1/hz,idle);
      if(e.includes('coverAnswered')){
        assert.ok(e.includes('allyFire'));
        assert.equal(s.coverReady,s.time+10);
        assert.equal(s.coverFire.at(-1).id,call.id);
        assert.equal(requestCover(s),'coverWait');
        replies++;
      }
      if(e.includes('allyFire')&&s.coverFire.at(-1)?.directed){
        const shot=s.coverFire.at(-1);
        assert.ok(shot.escort&&shot.id===call.id&&clearPath(s,shot.origin,shot.end));
        assert.ok(!s.losses[shot.k]||s.losses[shot.k].at>=shot.at);
        shots++;
      }
    }
    assert.equal(replies,1);assert.ok(shots>0);
    assert.equal(s.coverOrder,null);assert.equal(s.shots,0);
  }
});

test('Unavailable, blocked and interrupted orders cannot claim fire or spend cooldown',()=>{
  const s=createMission();skipCrossing(s);
  s.skirmish=true;assert.equal(requestCover(s),null);s.skirmish=false;
  for(let i=0;i<60;i++)step(s,1/60,idle);
  assert.equal(requestCover(s,Math.PI),'coverNoTarget');
  assert.equal(requestCover(s),'coverPending');
  s.physics={move(){},floatBoats(){},obstructed:()=>true};
  let lost=0;
  for(let i=0;i<200;i++){
    const e=step(s,1/60,idle);
    if(e.includes('coverLost'))lost++;
  }
  assert.equal(lost,1);assert.equal(s.coverReady,0);assert.equal(s.allyShots,0);
  assert.equal(requestCover(s),'coverNoTarget');
  s.recover=1;assert.equal(requestCover(s),null);
  s.recover=0;s.phase='quay';assert.equal(requestCover(s),null);
});

test('Tide marker saves progress and regroup preserves spawn protection',()=>{
  const s=createMission(true);skipCrossing(s);
  for(let i=0;i<200&&!s.waypoint;i++)step(s,1/60,{...idle,z:1,sprint:true});
  assert.equal(s.waypoint,1);
  assert.deepEqual(s.checkpoint,{x:1.5,z:1.5});
  assert.ok(free(s.checkpoint.x,s.checkpoint.z));
  s.recover=.01;step(s,1/60,idle);
  assert.equal(s.health,100);assert.equal(s.x,1.5);assert.equal(s.z,1.5);
  assert.equal(s.protectedUntil,s.time+3.5);
});

test('The tank return blocks the flanking gun but leaves the approach exposed',()=>{
  const s=createMission(),gun={x:27,y:3.245,z:35.72};
  const crouched=(x,z)=>({x,z,y:walkingSurface(x,z)+.81});
  assert.ok(!clearPath(s,gun,crouched(-14.2,7.48)));
  assert.ok(clearPath(s,gun,crouched(-11,7.48)));
  assert.ok(free(-14.7,7.65));
});

test('Skipping a running Rapier crossing keeps allies within range and hulls afloat',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {createPhysics}=await import('../physics.js');
  const fetch=globalThis.fetch;
  const s=createMission(true);
  try{
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'Content-Type':'application/wasm'}});
    s.physics=await createPhysics();
    for(let i=0;i<240;i++)step(s,1/60,idle);
    assert.ok(s.boats[0].z<-35);
    assert.ok(skipCrossing(s));s.physics.regroup(s);
    step(s,1/60,idle);
    assert.ok(s.boats[0].z>-16);
    assert.equal(requestCover(s,0,-.02),'coverPending');
    let answered=false;
    while(s.time<31){
      const events=step(s,1/60,idle);
      if(events.includes('coverAnswered'))answered=true;
      assert.ok(s.boats[5].z<-24);
      assert.ok(s.boats.every(p=>Math.abs(p.pitch)<.22&&Math.abs(p.roll)<.22));
    }
    assert.ok(answered);
  }finally{globalThis.fetch=fetch;s.physics?.dispose();}
});
