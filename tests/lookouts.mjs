import assert from 'node:assert/strict';
import {createMission,step,beachSurface} from '../mission.js';
import {soldier,updateLookouts,bunkers,bunkerStart,noticeLoss} from '../battlefield.js';
import {steps} from '../footing.js';
import {openConvoy} from '../convoy.js';

const pose=(s,i)=>soldier(s,i,beachSurface);
for(const fps of [30,60,120]){
  const dt=1/fps,s=createMission(true),previous=[];
  const reserves=()=>Array.from({length:6},(_,i)=>pose(s,18+i).visible);
  assert.ok(!reserves().some(Boolean));
  let shock=0,peak=0,speed=0;
  for(let n=0;n<24*fps;n++){
    step(s,dt,{x:0,z:0});
    if(s.time<23)assert.equal(s.lookouts[3].visible,false);
    if(s.time>6.6&&s.time<7.6){
      shock=Math.max(shock,pose(s,3).crouch);
      assert.equal(s.lookouts[0].shock,0);
    }
    for(let i=0;i<18;i++){
      const p=pose(s,i),q=previous[i];
      const f=steps(p);
      previous[i]={...p,f};
      if(!q)continue;
      speed=Math.max(speed,Math.hypot(p.x-q.x,p.z-q.z)*fps);
      assert.ok(Math.abs(p.head-q.head)*fps<4.01);
      for(const side of ['left','right']){
        const a=q.f[side],b=f[side];
        peak=Math.max(peak,Math.hypot(a.x-b.x,a.z-b.z,a.lift-b.lift)*fps);
      }
    }
  }
  assert.ok(speed<2.5&&peak<8&&shock>.68);
  for(const [i,b] of bunkers.entries()){
    const a=pose(s,bunkerStart+i);
    assert.ok(a.drawZ>b.z-b.d/2&&a.drawZ<b.z);
  }
  openConvoy(s);s.convoy.task='guard';
  assert.deepEqual(reserves(),[true,false,false,false,false,false]);

  const state=Object.assign(createMission(),{phase:'wall',time:110,gateAt:30});
  const advance=(visible,x,z)=>{
    state.time+=dt;
    updateLookouts(state,dt,beachSurface,()=>visible,{x,z});
  };
  advance(false,0,0);
  const p=pose(state,0);
  noticeLoss(state,0,p);
  state.defeated[0]=state.time;state.restYaw[0]=p.yaw;
  assert.ok(state.lookouts[1].notice);
  assert.equal(state.lookouts[4].notice,undefined);
  assert.equal(state.lookouts[1].shock,0);
  assert.deepEqual(steps(p),steps(pose(state,0)));
  let response=0,turnPeak=0,last;
  // Sweep a full circle repeatedly across both lead-foot changes.
  for(let n=0;n<18*fps;n++){
    const t=n*dt;
    advance(true,-15+10*Math.sin(2*t),29+10*Math.cos(2*t));
    const cur=steps(pose(state,6));
    if(last)for(const side of ['left','right']){
      const a=last[side],b=cur[side];
      turnPeak=Math.max(turnPeak,Math.hypot(a.x-b.x,a.z-b.z,a.lift-b.lift)*fps);
    }
    last=cur;
    response=Math.max(response,state.lookouts[1].shock);
  }
  assert.ok(turnPeak<9&&response>.3);
  assert.equal(state.lookouts[1].shock,0);
  assert.equal(pose(state,0).fall,1);
  assert.equal(pose(state,0).pace,0);
  console.log({fps,shock,speed,peak,turnPeak,response});
}
