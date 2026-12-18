import assert from 'node:assert/strict';
import {createMission,step,beachSurface} from '../mission.js';
import {soldier} from '../battlefield.js';
import {free} from '../footpaths.js';
const init=(veteran,x=0,z=6)=>Object.assign(createMission(veteran),{phase:'wall',waypoint:1,x,z,time:40,nextVolley:40});
const locations=[[0,6],[2,9],[-5,10],[-6,14.6],[-1,24],[8,22]];
const idle={x:0,z:0};
function run(s,seconds,fps=60,record=()=>{}){
  for(let i=0;i<seconds*fps;i++)record(step(s,1/fps,idle));
}
for(const fps of [30,60,120]){
  const averages=[];
  for(const hard of [false,true]){
    let total=0;
    for(const [x,z] of locations){
      const s=init(hard,x,z);
      const cast=new Set();
      run(s,12,fps,events=>{
        if(events.includes('enemyFire'))cast.add(s.projectiles.findLast(p=>!p.burst&&!(p.casualty>=0)).id);
        if(events.includes('incoming')){
          const hit=s.hits.at(-1);
          assert.ok(s.projectiles.some(p=>p.processed&&p.id===hit.source&&p.origin===hit.origin));
        }
      });
      assert.ok(cast.size>=2);
      assert.equal(s.regroups,0);
      total+=s.health;
    }
    averages.push(Math.round(total/locations.length));
  }
  console.log({fps,regular:averages[0],veteran:averages[1]});
  assert.ok(averages[0]>45&&averages[0]<90);
  assert.ok(averages[1]>5&&averages[1]<averages[0]-20);
}
for(const cancel of ['defeated','quietUntil','blocked','phase']){
  const s=init(true);run(s,.1);
  const id=s.windup.id;
  assert.ok(soldier(s,id,beachSurface).ready>0);
  if(cancel==='blocked')s.physics={move(){},floatBoats(){},obstructed:()=>true};
  else if(cancel==='phase')s.phase='gate';
  else s[cancel][id]=s.time+(cancel==='quietUntil'?1.23:0);
  run(s,.35);
  assert.equal(s.windup,null);
  assert.equal(s.projectiles.length,0);
  assert.equal(s.health,100);
}
const single=init(false);
single.nextSupport=Infinity; // Keep the lone guard alive for the full pressure test.
run(single,.1);
const first=single.windup.id;
single.defeated.fill(0);single.defeated[first]=Infinity;
run(single,10);
assert.ok(single.health<100,'A lone guard must still be able to apply pressure');
const test=init(true);
for(let tick=0;tick<2400;tick++){
  test.time+=1/60;
  for(let i=0;i<24;i++){
    const a=soldier(test,i,beachSurface);
    assert.ok(free(a.x,a.z),'Patrol crossed scenery at '+i);
  }
}
