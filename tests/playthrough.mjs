// Run from the project root with node --test tests/playthrough.mjs.
// The route reads the simulation's objectives, but only sends normal inputs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createMission,step} from '../mission.js';
import {createPhysics} from '../physics.js';
import {drive} from './scenarios/route.mjs';
import {squadSize,seats,collapseTime} from '../crossing.js';

const landing=Array.from({length:squadSize},(_,k)=>collapseTime(Math.floor(k/seats),k%seats))
  .filter(t=>!Number.isFinite(t)).length;
const original=globalThis.fetch;
async function run(veteran,hz,idle=false){
  const s=createMission(veteran);
  s.physics=await createPhysics();
  let cover=0;
  try{
    for(let n=0;n<hz*(idle?120:260)&&s.phase!=='done';n++){
      let input={x:0,z:0};
      if(!idle)input=drive(s);
      else if(s.time>24&&s.time<35&&s.phase==='wall'){
        const dx=-13-s.x,dz=3-s.z,d=Math.hypot(dx,dz);
        if(d>.4){input.x=dx*.6/d;input.z=dz*.6/d;}
      }
      const events=step(s,1/hz,input);
      if(events.includes('coveredGun')||events.includes('coveredRifle')){
        assert.ok(s.hits.some(h=>s.quietUntil[h.source]>s.time+1));
        cover++;
      }
    }
    console.log({veteran,hz,idle,time:s.time,delivered:s.delivered,
      allies:landing-s.lost,allyKills:s.allyKills,cover});
    if(idle){
      assert.equal(s.shots,0);
      assert.ok(s.lost<landing&&s.lost>0);
      assert.ok(s.allyKills>0&&s.allyKills<21);
      assert.ok(cover>0);
    }else{
      assert.equal(s.phase,'done');
      assert.ok(s.leadReplied);
      assert.equal(s.delivered,3);
      assert.ok(s.shots>0&&s.allyKills>0);
    }
  }finally{s.physics.dispose();}
}
try{
  globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'Content-Type':'application/wasm'}});
  for(const hard of [false,true]){
    await run(hard,60);
    for(const hz of [30,60])await run(hard,hz,true);
  }
}finally{globalThis.fetch=original;}
