import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createMission,step,clearPath} from '../mission.js';
import {advanceConvoy,quayGuard,startPierDrill} from '../convoy.js';
import {drive} from './scenarios/route.mjs';
import {createPhysics} from '../physics.js';

test('Practice starts in position with no signal or premature enemy spawn',()=>{
  const s=createMission(true);
  startPierDrill(s);
  assert.equal(s.time-s.drillStart,0);
  assert.ok(s.onRamp&&s.convoy.defense&&!s.classicHarbor);
  assert.ok(s.convoy.start>s.time&&s.protectedUntil>s.convoy.start);
  for(let i=0;i<144;i++){
    step(s,1/60,{x:0,z:0});
    assert.equal(s.convoy.progress,0);
    assert.ok(!s.convoy.entries.some(([id])=>quayGuard(s,id)));
  }
  assert.equal(s.allyShots+s.squadShots+s.shots,0);
  assert.equal(s.health,100);
  for(let i=0;i<12;i++)step(s,1/60,{x:0,z:0});
  assert.ok(quayGuard(s,18));
  assert.equal(s.convoy.task,'guard');
});

test('Early clearance advances only future arrivals. Reloading gets a short grace period',()=>{
  function setup(){
    const s=createMission();
    startPierDrill(s);
    s.time=s.convoy.start+1;
    return s;
  }
  for(const busy of [true,false]){
    const a=setup(),b=setup(),original=b.convoy.entries.map(p=>p.slice());
    a.defeated[18]=a.time;
    advanceConvoy(a,.02,{},[]);
    assert.deepEqual(a.convoy.entries,original);
    a.defeated[20]=a.time;
    if(busy)a.reloadUntil=a.time+3;
    advanceConvoy(a,.02,{},[]);
    const eta=a.convoy.entries[2][1]-1;
    assert.ok(Math.abs(eta-(busy?2:1.15))<1e-7);
    assert.deepEqual(a.convoy.entries.slice(0,2),original.slice(0,2));
    assert.deepEqual(b.convoy.entries,original);
    assert.ok(!quayGuard(a,23));
    a.time+=eta+.01;
    assert.ok(quayGuard(a,23));
  }
});

test('Fast veteran run receives real covering fire during every attack and an accurate report',async()=>{
  const original=globalThis.fetch,s=createMission(true),shots=[0,0,0];
  let pace=0,maxGap=0,orders=0,landings=0;
  try{
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'Content-Type':'application/wasm'}});
    s.physics=await createPhysics();
    while(s.phase!=='done'&&s.time<210){
      const ev=step(s,1/60,drive(s)),c=s.convoy;
      if(ev.includes('replyReceived'))orders++;
      if(ev.includes('pierHeld'))landings++;
      if(!c?.defense||s.phase!=='convoy')continue;
      if(ev.includes('allyFire')){
        const f=s.coverFire.at(-1);
        assert.ok(f&&!f.directed&&clearPath(s,f.origin,f.end));
        shots[c.index]++;
      }
      const lull=c.clearAt==null&&!c.entries.some(([id])=>quayGuard(s,id)&&!Number.isFinite(s.defeated[id]));
      pace=lull?pace+1/60:0;
      maxGap=Math.max(maxGap,pace);
    }
    assert.ok(s.phase==='done'&&!s.expired&&orders===1&&landings===3);
    assert.ok(maxGap<=2.05&&shots.every(n=>n>0));
    assert.equal(s.convoy.log.length,3);
    for(const [i,w] of s.convoy.log.entries()){
      assert.equal(w.kills+w.support,[3,4,6][i]);
      assert.ok(w.seconds>0&&w.shots===shots[i]);
    }
    console.log({shots,maxGap});
  }finally{globalThis.fetch=original;s.physics?.dispose();}
});
