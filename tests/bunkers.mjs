import assert from 'node:assert/strict';
import {createMission,step,beachSurface} from '../mission.js';
import {bunkers,bunkerStart,soldier} from '../battlefield.js';
import {squadAdvance} from '../garrison.js';
import {seats} from '../crossing.js';

assert.equal(bunkers.length,3);
const idle={x:0,z:0};
function landing(veteran,disable=false){
  const s=createMission(veteran),guns=new Set();
  s.nextCrossfire=Infinity; // Isolate machine-gun casualties from infantry fire.
  if(disable){s.defeated.fill(0,bunkerStart);s.defeated.fill(0,6,12);}
  for(let i=0;i<70*60;i++){
    const events=step(s,1/60,idle);
    if(events.includes('bunkerFire'))guns.add(s.burst.id);
    if(s.phase==='boat')assert.equal(s.lost,0);
    for(const f of s.coverFire)if(s.losses[f.k])assert.ok(f.at<=s.losses[f.k].at);
  }
  assert.deepEqual(guns,new Set(disable?[]:[6,7,8,9,10,11,24,25,26]));
  assert.equal(s.lost,s.losses.filter(Boolean).length);
  s.losses.forEach((loss,k)=>{
    const p=squadAdvance(s,Math.floor(k/seats),k%seats);
    assert.equal(p.pace,0);assert.equal(p.firing,0);
  });
  return s.lost;
}
assert.equal(landing(false,true),0);
const regular=landing(false),veteran=landing(true);
assert.ok(regular>0&&veteran>regular);
const s=createMission();
while(!s.burst) {step(s,1/60,idle);assert.ok(s.time<30);}
const id=s.burst.id;
s.defeated[id]=s.time;
for(let i=0;i<12;i++)step(s,1/60,idle);
assert.equal(s.burst,null);assert.equal(soldier(s,id,beachSurface).active,false);
assert.equal(s.lost,0);
console.log({regular,veteran});
