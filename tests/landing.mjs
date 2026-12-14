import assert from 'node:assert/strict';
import {createMission,step,beachSurface} from '../mission.js';
import {squadAdvance} from '../garrison.js';
import {passengerPose,passengerFoot,deckPoint,boatPose,fleet,collapseTime,seats} from '../crossing.js';

const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
for(const fps of [30,60,120]){
  const s=createMission(),previous=[],velocities=[],partners=new Set(),cover=new Set();
  const landed=new Set(),deck=new Set(),teamwork=new Set(),active=new Set();
  let reversals=0,peak=0;
  for(let tick=0;tick<81*fps;tick++){
    step(s,1/fps,{x:0,z:tick>23*fps&&tick<27*fps?.8:0,steady:true});
    for(const hull of fleet){
      if(s.time>30&&hull.id>=3)continue;
      const b=boatPose(hull,s.time,s);
      for(let i=0;i<seats;i++){
        const k=hull.id*seats+i;
        if(s.losses[k])continue;
        let p=squadAdvance(s,hull.id,i);
        if(!p){
          if(s.time>30)continue;
          const r=passengerPose(hull.id,i,s.time);
          p={...deckPoint(b,r.x,passengerFoot(b,r,beachSurface),r.z),
            yaw:r.turn+b.yaw,head:r.head,phase:r.gait,crouch:r.crouch};
          deck.add(k);
        }else{
          assert.equal(collapseTime(hull.id,i),Infinity);
          landed.add(k);
          if(p.cover&&p.pace<.12)cover.add(k);
          if(p.moving&&s.time>48)active.add(k);
          if(p.support){
            const other=p.support-1;
            assert.equal(Math.floor(k/3),Math.floor(other/3));
            assert.notEqual(other,k);
            assert.ok(!p.moving);
            partners.add(k);
            if(p.firing===1)teamwork.add(k);
          }
        }
        const last=previous[k];previous[k]=p;
        if(!last)continue;
        const dx=(p.x-last.x)*fps,dz=(p.z-last.z)*fps;
        const velocity=velocities[k];
        if(velocity&&velocity.dx*dx+velocity.dz*dz< -1)reversals++;
        velocities[k]={dx,dz};
        peak=Math.max(peak,Math.hypot(dx,dz,(p.y-last.y)*fps));
        assert.ok(Math.abs(delta(p.yaw,last.yaw))*fps<9,'turn '+k+' '+s.time);
        assert.ok(Math.abs(delta(p.phase,last.phase))*fps<32,'step '+k+' '+s.time);
        assert.ok(Math.abs(p.head-last.head)*fps<10,'head '+k+' '+s.time);
        assert.ok(Math.abs(p.crouch-last.crouch)*fps<10,'posture '+k+' '+s.time);
      }
    }
  }
  console.log({fps,deck:deck.size,landed:landed.size,cover:cover.size,active:active.size,
    partners:partners.size,teamwork:teamwork.size,reversals,peak});
  assert.equal(deck.size,84);assert.equal(landed.size,31);
  assert.ok(cover.size>=10&&active.size>=16);
  assert.ok(partners.size>=12&&teamwork.size>=4);
  assert.ok(reversals<8&&peak<6);
}
