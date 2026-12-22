import assert from 'node:assert/strict';
import {createMission,step,beachSurface,clearPath,inBunkerArc} from '../mission.js';
import {soldier,fieldGun,bunkerStart} from '../battlefield.js';
import {squadAdvance} from '../garrison.js';
import {seats} from '../crossing.js';
const idle={x:0,z:0};
const line=[6,7,8,9,10,11,24,25,26];
for(const fps of [30,60,120]){
  const s=createMission(true),mates=new Set(),guns=new Set(),shooters=new Set();
  let total=0,player=0,reply=0,relief=0,redirected=0;
  const seen=new WeakSet();
  for(let i=0;i<48*fps;i++){
    const e=step(s,1/fps,idle);
    if(s.windup?.k>=0)redirected++;
    for(const p of s.projectiles){
      if(seen.has(p))continue;
      seen.add(p);
      total++;
      if(p.casualty>=0)mates.add(p.casualty);else player++;
      if(p.burst){
        guns.add(p.id);
        assert.ok(inBunkerArc(soldier(s,p.id,beachSurface),p.end));
      }
      assert.equal(p.burst===true,line.includes(p.id));
      assert.ok(clearPath(s,p.origin,p.end));
    }
    if(e.includes('allyFire')){
      const f=s.coverFire.at(-1);
      shooters.add(f.k);
      if(line.includes(f.id))reply++;
      const q=squadAdvance(s,Math.floor(f.k/seats),f.k%seats);
      if(q.support)relief++;
    }
  }
  assert.equal(s.shots,0);
  assert.deepEqual(guns,new Set(line));
  assert.ok(player>0&&player<total*.25&&mates.size>=10);
  assert.ok(shooters.size>=12&&s.allyKills>0&&s.squadHits>0);
  assert.ok(reply>5&&relief>0&&redirected>0);
  console.log({fps,player,total,mates:mates.size,shooters:shooters.size,reply,relief,kills:s.allyKills});
}
// The old veteran casualty threshold must not force the next burst onto the player.
const t=Object.assign(createMission(true),{phase:'wall',x:0,z:1,time:44,
  nextBurst:44,nextSupport:Infinity,nextCrossfire:Infinity,nextVolley:Infinity,lost:17});
for(let k=0;k<17;k++)t.losses[k]={at:40,x:-20,y:0,z:0,yaw:0,phase:0};
for(let i=0;i<180;i++)step(t,1/60,idle);
assert.ok(t.projectiles.some(p=>p.burst&&p.casualty>=17));
// A blocked line must never produce a burst, and dead gunners cannot finish one.
const u=Object.assign(createMission(),{phase:'wall',time:42,x:0,z:0,nextBurst:42,
  nextVolley:Infinity,nextCrossfire:Infinity,nextSupport:Infinity});
u.defeated.fill(0);u.defeated[8]=Infinity;
u.physics={move(){},floatBoats(){},obstructed:()=>true};
for(let i=0;i<120;i++)step(u,1/60,idle);
assert.equal(u.projectiles.length,0);
u.physics=null;
for(let i=0;i<120&&!u.burst;i++)step(u,1/60,idle);
assert.equal(u.burst?.id,8);
u.defeated[8]=u.time;
for(let i=0;i<60;i++)step(u,1/60,idle);
assert.equal(u.projectiles.length,0);
for(let i=0;i<bunkerStart;i++){
  assert.equal(fieldGun({skirmish:true},i),false);
  const a=soldier(t,i,beachSurface);
  if(i<6)assert.ok(a.z>20);
  if(fieldGun(t,i))assert.ok(a.z>=38&&a.pace===0);
}
