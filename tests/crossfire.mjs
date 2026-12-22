import assert from 'node:assert/strict';
import {createMission,step,shoreCount} from '../mission.js';
import {spawnWave} from '../skirmish.js';
import {squadAdvance} from '../garrison.js';
import {seats} from '../crossing.js';

const idle={x:0,z:0};
function cache(){
  const s=Object.assign(createMission(true),{
    time:43,phase:'wall',waypoint:1,x:-2,z:2,nextVolley:Infinity,nextBurst:Infinity
  });
  for(const id of [1,3,4,6]){s.defeated[id]=41;s.enemyHP[id]=0;}
  assert.equal(shoreCount(s),4);
  return s;
}
const block=s=>{s.physics={move(){},floatBoats(){},obstructed:()=>true};};
for(const fps of [30,60,120]){
  // Even with the beach quota full and the player and bunkers silent,
  // riflemen on both sides must acquire, fire, hit and lose targets.
  const s=cache(),shooters=new Set(),targets=new Set();
  let concurrent=0;
  for(let i=0;i<fps*24;i++){
    const events=step(s,1/fps,idle);
    concurrent=Math.max(concurrent,s.allyCues.length);
    assert.equal(new Set(s.allyCues.map(c=>c.k)).size,s.allyCues.length);
    if(events.includes('allyFire')){
      const f=s.coverFire.at(-1);
      assert.ok(!s.losses[f.k]||s.losses[f.k].at===s.time);
      shooters.add(f.k);
    }
    if(events.includes('squadUnderFire')){
      const p=s.projectiles.at(-1);
      assert.ok(!p.burst&&p.casualty>=0);
      targets.add(p.casualty);
    }
  }
  console.log({fps,concurrent,shooters:shooters.size,targets:targets.size,kills:s.allyKills,hits:s.squadHits,lost:s.lost});
  assert.ok(concurrent>=2&&shooters.size>2&&targets.size>1);
  assert.ok(s.allyKills>0&&s.squadHits>0&&s.lost>0);
  assert.equal(s.squadHits,s.squadHP.reduce((sum,h)=>sum+2-h,0));
  assert.equal(s.lost,s.squadHP.filter(h=>h===0).length);
  for(let k=0;k<s.squadHP.length;k++)if(s.losses[k]){
    const p=squadAdvance(s,Math.floor(k/seats),k%seats);
    assert.equal(p.firing,0);assert.equal(p.pace,0);
  }
  assert.equal(s.playerKills,0);assert.equal(s.health,100);assert.equal(shoreCount(s),4);
}
const interrupted=cache();
step(interrupted,1/60,idle);
assert.ok(interrupted.guardAim&&interrupted.allyCues.length);
block(interrupted);
for(let i=0;i<180;i++)step(interrupted,1/60,idle);
assert.equal(interrupted.squadShots,0);assert.equal(interrupted.allyShots,0);

// A blocker appearing during flight prevents even a previously accurate shot.
const blocked=cache();
for(let i=0;i<90&&!blocked.projectiles.some(p=>!p.processed);i++)step(blocked,1/60,idle);
assert.ok(blocked.projectiles.some(p=>!p.processed));
const prior=blocked.squadHits,health=blocked.enemyHP.slice();
block(blocked);
for(let i=0;i<60;i++)step(blocked,1/60,idle);
assert.equal(blocked.squadHits,prior);assert.deepEqual(blocked.enemyHP,health);

const wave=cache();
wave.nextVolley=43;
for(let i=0;i<120;i++){
  step(wave,1/60,idle);
  if(wave.windup&&wave.guardAim)assert.notEqual(wave.windup.id,wave.guardAim.id);
}
assert.ok(wave.coverFire.length&&wave.projectiles.length);
spawnWave(wave,2);
assert.equal(wave.guardAim,null);assert.equal(wave.windup,null);
assert.equal(wave.allyCues.length+wave.coverFire.length+wave.projectiles.length,0);
