import {fleet,boatPose,passengerPose,deckPoint} from '../crossing.js';
import {squadAdvance} from '../garrison.js';
import {createMission} from '../mission.js';
import assert from 'node:assert/strict';
for(const side of [1,-1,0]){
 const s=createMission();let min=10,hidden=0,near=0;
 for(let i=0;i<=132;i++){
  const u=i/60+.57;
  Object.assign(s,{phase:'wall',time:22.43+u,x:side*(.21+.95*u),z:-8.45+1.64*(u-.56)});
  for(let j=0;j<12;j++){
   const a=passengerPose(0,j,s.time);
   const p=squadAdvance(s,0,j)??deckPoint(boatPose(fleet[0],s.time,s),a.x,0,a.z);
   const dist=Math.hypot(s.x-p.x,s.z-p.z);
   min=Math.min(min,dist);if(dist<.45)hidden++;if(dist<.62)near++;
  }
 }
 assert.ok(min>1.2 && hidden===0 && near===0,'Ramp clearance at side '+side);
 console.log({side,min,hidden,near});
}
