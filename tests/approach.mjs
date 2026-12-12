import assert from 'node:assert/strict';
import {createMission,step} from '../mission.js';
import {fleet,boatPose,crewIdentity,passengerEye,passengerPose,collapseTime,deckPoint,splashes} from '../crossing.js';
import {squadAdvance} from '../garrison.js';
const crew=fleet.flatMap(({id})=>Array.from({length:12},(_,i)=>crewIdentity(id,i)));
assert.equal(new Set(crew.map(p=>p.phase)).size,84);
assert.ok(crew.every(p=>p.height>=1.71*.95&&p.height<=1.71*1.05&&Math.abs(p.turn)<=Math.PI/18));
assert.equal(new Set(crew.slice(0,12).map(p=>p.role)).size,3);
const test=createMission();
for(const {at} of splashes){
  test.time=at+.08;
  const full=passengerEye(test,false),steady=passengerEye(test,false,true),quiet=passengerEye(test,true);
  assert.equal(Math.hypot(quiet.roll,quiet.pitch),0);
  assert.ok(Math.hypot(steady.roll,steady.pitch)<Math.hypot(full.roll,full.pitch));
}
let min=Infinity,count=0;
for(const side of [-1,0,1]){
  const s=createMission();
  for(let frame=0;frame<=32*60;frame++){
    step(s,1/60,{x:side*.16,z:frame<23*60?0:.84});
    if(s.phase==='boat')assert.equal(s.health,100);
    if(frame<20*60)continue;
    const group=[];
    for(const boat of fleet)for(let i=0;i<12;i++){
      if(Number.isFinite(collapseTime(boat.id,i)))continue;
      const r=passengerPose(boat.id,i,s.time);
      const p=squadAdvance(s,boat.id,i)??deckPoint(boatPose(boat,s.time,s),r.x,0,r.z);
      for(const other of group)min=Math.min(min,Math.hypot(p.x-other.x,p.z-other.z));
      count++;group.push(p);
    }
  }
}
assert.ok(min>.69);
const s=Object.assign(createMission(),{phase:'wall',time:40,x:0,z:6,nextVolley:80});
let rings=0;
for(let frame=0;frame<210;frame++){
  const events=step(s,1/60,{x:0,z:0,fire:true});
  if(events.includes('emptyChime')){assert.equal(s.ammo,0);rings++;}
}
assert.equal(rings,1);
console.log({count,min,rings});
