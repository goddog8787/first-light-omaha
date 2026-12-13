import assert from 'node:assert/strict';
import {squadAdvance} from '../garrison.js';
import {createMission} from '../mission.js';
import {fleet, boatPose, passengerPose, collapseTime, deckPoint} from '../crossing.js';

// Reproduce the cross-beach view at 01:17. Keep the player still to
// isolate crowd movement from avoidance of the camera.
const s = Object.assign(createMission(), {phase:'wall', x:4, z:24, waypoint:1});
let nearest = Infinity, frames = 0;
for(let tick = 280; tick <= 1800; tick++){
  const t = s.time = tick/10;
  if(t >= 93){ s.phase='gate'; s.wallAt=93; }
  if(t >= 112){ s.phase='head'; s.gateAt=112; }
  if(t >= 136){ s.phase='quay'; s.retreatAt=136; }
  const group = [];
  for(const b of fleet){
    const boat = boatPose(b,t,s);
    for(let i=0; i<12; i++){
      if(Number.isFinite(collapseTime(b.id,i))) continue;
      const r = passengerPose(b.id,i,t);
      const p = squadAdvance(s,b.id,i,deckPoint(boat,r.x,0,r.z));
      if(!p) continue;
      for(const other of group){
        const distance = Math.hypot(p.x-other.x,p.z-other.z);
        assert.ok(distance>=.69, 'Crowd overlap at '+t+'s');
        nearest = Math.min(nearest,distance);
      }
      group.push(p);
    }
  }
  if(t===77){
    const moving = group.filter(p=>p.pace>.13).length;
    const low = group.filter(p=>p.crouch>.55).length;
    const row = Math.max(...group.map(p=>group.filter(q=>Math.abs(q.z-p.z)<.38).length));
    assert.equal(group.length,31);
    assert.ok(moving>=4 && moving<group.length*.77, 'Avoid synchronized stops or marches');
    assert.ok(low>=group.length*.2 && low<=group.length*.77, 'Mix resting postures');
    assert.ok(row<=6, 'Do not park a whole group along one line');
    console.log({moving,low,row});
  }
  frames++;
}
console.log({frames,nearest});
