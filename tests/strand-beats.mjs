import assert from 'node:assert/strict';
import {createMission,step} from '../mission.js';
import {fleet} from '../crossing.js';
import {squadAdvance} from '../garrison.js';
import {sceneBeats} from '../strand-beats.js';

const s=createMission(true);
for(let i=0;i<23*60;i++){
  step(s,1/60,{x:0,z:0});
  const frame=sceneBeats(s);
  assert.ok(Number.isFinite(frame.kick+frame.shock+frame.wet));
  assert.equal(s.hits.length,0);
  assert.equal(s.health,100);
}
const shore=Object.assign(createMission(true),{time:70,phase:'wall',x:7.6,z:-.9,waypoint:1});
const drops=new Map();
let deep=0,standing=0,reacted=false;
for(let i=0;i<=6*60;i++){
  shore.time=70+i/60;
  const beat=sceneBeats(shore);
  deep=standing=0;
  assert.equal(sceneBeats(shore),beat);
  assert.ok(beat.live.length<=4);
  for(const b of fleet)for(let j=0;j<12;j++){
    const p=squadAdvance(shore,b.id,j);
    if(!p)continue;
    const key=b.id*12+j;
    assert.ok(Number.isFinite(p.x+p.y+p.z+p.low));
    if(drops.has(key))assert.ok(Math.abs(p.prone-drops.get(key))<=3.51/60);
    drops.set(key,p.prone);
    if(p.low>.85)deep++;if(p.low<.05)standing++;
  }
  if(i===120){
    assert.ok(beat.shock>.1);
    assert.ok(beat.live.some(a=>a.at===71.43));
    assert.equal(drops.size,31);
  }
  // The staggered response to the 71.43 s cue takes several frames.
  if(i>=120&&i<=135&&deep>=8&&standing>=12)reacted=true;
}
assert.ok(reacted,'Expected a mix of prone and upright actors during the shock');
assert.equal(shore.health,100);
assert.equal(shore.hits.length,0);
assert.equal(shore.shake,0);
assert.equal(shore.shots,0);
shore.phase='head';shore.time=shore.gateAt=77.75;
assert.equal(sceneBeats(shore).live.filter(c=>c.gate).length,1);
shore.time+=9;
assert.equal(sceneBeats(shore).live.length,0);
console.log({deep,standing,damageEvents:shore.hits.length});
