import assert from 'node:assert/strict';
import {createMission,step,shoreCount,shoreGoal,ridgeCount,ridgeGoal} from '../mission.js';
import {passengerPose,rampAngle,fleet,seats,shoreBoats} from '../crossing.js';
import {squadAdvance} from '../garrison.js';
import {openConvoy,guardsLeft} from '../convoy.js';
import {getText} from '../omaha-text.js';

const idle={x:0,z:0};
function run(s,seconds,input=idle){
  const events=[];
  for(let n=0;n<seconds*60;n++)events.push(...step(s,1/60,input));
  return events;
}
const onShore=()=>Object.assign(createMission(),{phase:'wall',time:40,x:0,z:6,nextVolley:Infinity});
const squad=onShore(),actors=new Set();
for(let n=0;n<1200;n++){
  if(!step(squad,1/60,idle).includes('allyFire'))continue;
  const shot=squad.coverFire.at(-1),{k}=shot;
  actors.add(k);
  const pose=squadAdvance(squad,Math.floor(k/seats),k%seats);
  assert.equal(pose.firing,1);assert.equal(pose.aim,1);
  const before=squad.allyShots;
  squadAdvance(squad,Math.floor(k/seats),k%seats);
  assert.equal(squad.allyShots,before);
  assert.ok(squad.coverFire.length<=4);
}
assert.ok(actors.size>=4);assert.equal(squad.shots,0);
assert.ok(squad.allyKills>0);
assert.equal(squad.allyKills,squad.defeated.filter(Number.isFinite).length);
assert.equal(shoreCount(squad),Math.min(shoreGoal(squad),squad.defeated.slice(0,12).filter(Number.isFinite).length));
assert.ok(squad.quietUntil.some(t=>t>40));
for(const {id} of fleet.slice(shoreBoats)){
  assert.equal(rampAngle(id,60),0);
  for(let i=0;i<seats;i++){
    assert.equal(passengerPose(id,i,60).off,0);assert.equal(squadAdvance(squad,id,i),null);
  }
}
const blocked=onShore();blocked.physics={move(){},floatBoats(){},obstructed:()=>true};
run(blocked,3);assert.equal(blocked.allyShots,0);
const hill=Object.assign(onShore(),{phase:'head',wallAt:29,gateAt:34,x:4,z:35});
run(hill,20);assert.ok(ridgeCount(hill)>=ridgeGoal(hill)-1);
// Exercise the original cable-boat guard pair with the original staging.
const pier=Object.assign(onShore(),{classicHarbor:true,x:20,z:4,wallAt:28,gateAt:32,retreatAt:37});
openConvoy(pier);pier.convoy.task='guard';pier.convoy.index=1;
run(pier,20);assert.equal(guardsLeft(pier),1);

for(const steady of [false,true]){
  const s=onShore();
  s.projectiles.push({id:3,origin:{x:0,y:1.23,z:12},end:{x:0,y:1.23,z:6},at:40,duration:.8});
  assert.ok(run(s,1,{...idle,steady}).includes('incoming'));
  assert.equal(s.health,steady?93:86);
  s.health=60;run(s,5);assert.equal(s.health,60);
  run(s,2);assert.ok(s.health>60);run(s,9);assert.equal(s.health,75);
}
const exposed=createMission();exposed.nextSupport=Infinity;run(exposed,18);assert.equal(exposed.allyShots,0);
const events=run(exposed,90);assert.ok(events.includes('regroup')&&events.includes('backIn'));
assert.ok(exposed.health>0);assert.equal(createMission().coverFire.length,0);
for(const leadReplied of [true,false]){
  const s=Object.assign(onShore(),{leadReplied,x:1.5,z:1.5});
  const cue=leadReplied?'ellisSurf':'lostSurf';
  assert.ok(step(s,1/60,idle).includes(cue));
  for(const lang of ['en','zh'])assert.notEqual(getText(lang,cue),cue);
}
console.log({shooters:actors.size,shots:squad.allyShots,alliedCredits:squad.allyKills,regroups:exposed.regroups});
