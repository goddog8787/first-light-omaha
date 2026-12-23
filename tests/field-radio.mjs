import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignRadio} from '../field-radio.js';
import {createMission,step} from '../mission.js';
import {skipCrossing} from '../skirmish.js';
import {drive} from './scenarios/route.mjs';
import {getText,defenseLine} from '../omaha-text.js';
import {createPhysics} from '../physics.js';
import {readFile} from 'node:fs/promises';

const translated=(radio,e,lang='en')=>radio.text(e,lang,(k,p)=>defenseLine(lang,k,p)??getText(lang,k,p));
function support(s,r,k){
  s.coverFire.push({k,at:s.time,escort:true});
  r.observe(s);
}

test('Cole introduces Ellis. A skipped approach cannot forge a reply, even with a free flare',()=>{
  for(const answered of [true,false]){
    const r=campaignRadio('  Finch\n '),s=createMission();
    r.approach(s);
    assert.equal(translated(r,r.next(s)).speaker,'SGT. COLE');
    s.time=5;
    if(answered){
      s.leadReplied=true;r.say(s,'leadReply');
      assert.match(translated(r,r.next(s)).line,/Finch/);
    }
    assert.ok(skipCrossing(s));
    assert.ok(s.flareCharge&&s.protectedUntil>s.time);
    r.say(s,'landing');
    assert.equal(r.next(s).role,'helm');
    s.time+=4;
    r.say(s,'ellisSurf');
    assert.equal(r.next(s).key,answered?'ellisSurf':'lostSurf');
    assert.equal(r.answered,answered);
    s.phase='done';
    assert.match(r.ending(s,'en'),answered?/Two short rings/:/since dawn/);
    assert.equal(r.log.at(-1).key,'answered');
    assert.ok(!r.log.some(e=>e.role==='reed'));
  }
});

test('A real shot assigns Reed. He cannot speak after falling or be replaced by another soldier',()=>{
  const s=Object.assign(createMission(),{phase:'wall',time:29}),r=campaignRadio();
  r.observe(s);assert.equal(r.reed,null);
  s.losses[1]={at:27};support(s,r,1);
  assert.equal(r.reed,null);
  support(s,r,0);assert.equal(r.reed,0);
  assert.equal(r.next(s).key,'reedCover');
  s.time=38;s.squadHP[0]=1;
  support(s,r,0);
  assert.equal(r.next(s).key,'reedHurt');
  s.time=39;s.losses[0]={at:s.time};r.observe(s);
  assert.equal(r.next(s).key,'reedDown');
  s.time=48;support(s,r,5);
  assert.equal(r.reed,0);
  assert.equal(r.next(s),null);
  s.phase='done';
  assert.match(r.ending(s,'zh'),/袖口/);
  assert.match(r.ending(s,'en'),/Reed/);
  assert.equal(r.log.at(-1).key,'silence');
  assert.ok(!r.log.some(e=>e.time>=39&&e.role==='reed'));
  assert.equal(r.log.filter(e=>e.key==='silence').length,1);
  assert.equal(campaignRadio().reed,null);
});

test('Orders preempt the sleeve exchange and stale instructions never resume after a breach',()=>{
  const r=campaignRadio(),s=Object.assign(createMission(),{time:30,phase:'wall'});
  support(s,r,4);r.next(s);
  s.phase='gate';s.wallAt=s.time=43;r.say(s,'wallTaken');r.next(s);
  s.time=46.5;r.observe(s);assert.equal(r.next(s).key,'sleeve');
  s.time=50;r.observe(s);assert.equal(r.next(s).key,'ink');
  s.time=51;s.breachAt=56;
  r.say(s,'countdown');r.say(s,'rollCall');
  assert.equal(r.next(s).key,'countdown');
  s.time=54;r.say(s,'breachFinal');assert.equal(r.next(s).key,'breachFinal');
  s.time=56;s.phase='head';r.say(s,'gateTaken');assert.equal(r.next(s).key,'gateTaken');
  s.time=60;assert.equal(r.next(s),null);
  assert.ok(r.log.some(e=>e.key==='rollCall'));
});

test('Fast responders do not get stale lamp prompts. Slow responders get one reminder',()=>{
  for(const fast of [true,false]){
    const s=Object.assign(createMission(),{time:70,phase:'convoy',convoy:{index:0,task:'reply',lock:0}});
    const r=campaignRadio();r.say(s,'convoyStart');
    assert.equal(r.next(s),null);
    if(!fast){
      s.time+=2;r.observe(s);assert.equal(r.next(s).key,'convoyStart');
    }
    s.time+=.65;s.convoy.defense=true;s.convoy.task='guard';r.say(s,'replyReceived');
    assert.equal(r.next(s).key,'replyDark');
    s.time+=4;r.observe(s);assert.equal(r.next(s),null);
    assert.equal(r.log.filter(e=>e.key==='convoyStart').length,Number(!fast));
  }
});

test('Actual wave totals drive the debrief and the last call always comes from the medical team',()=>{
  for(const [support,kills,expected] of [[1,2,'clearPair'],[3,0,'clearSquad'],[0,3,'clearSolo']]){
    const r=campaignRadio('  $&\u202e\n'),s=Object.assign(createMission(),{phase:'convoy',convoy:{index:0,log:[{support,kills}]}});
    r.say(s,'pierHeld');assert.equal(r.next(s).key,expected);
    s.convoy.index=2;s.time+=15;
    r.say(s,'pierHeld');assert.equal(r.next(s).key,'medicsIn');
    assert.equal(r.call('en'),'$&');
    assert.ok(r.ending(s,'zh').includes('$&'));
  }
});

test('Veteran playthrough follows the same rifleman from the sand to the roll call in both languages',async()=>{
  const s=createMission(true),r=campaignRadio('Dog-1'),original=globalThis.fetch;
  try{
    globalThis.fetch=async url=>new Response(await readFile(url),{headers:{'Content-Type':'application/wasm'}});
    s.physics=await createPhysics();
    let id=null;
    while(s.time<200&&s.phase!=='done'){
      const input=drive(s);
      if(s.convoy?.defense&&(s.time-s.flashAt<1.24||s.time-s.convoy.start<1.8))input.fire=false;
      const events=step(s,1/60,input);
      if(s.phase==='boat')r.approach(s);
      r.observe(s);
      if(r.reed!==null&&id===null){
        id=s.coverFire.at(-1).k;assert.equal(r.reed,id);
      }
      for(const event of events)if(['leadReply','landing','ellisSurf','resupply','wallTaken','countdown','gateTaken','ridgeCall','colorsUp','pierCall','convoyStart','replyReceived','pierHeld','harborSafe'].includes(event))r.say(s,event);
      r.next(s);
    }
    assert.equal(s.delivered,3);
    assert.equal(s.phase,'done');assert.equal(s.regroups,0);
    assert.equal(r.reed,id);assert.notEqual(id,null);
    r.ending(s,'zh');
    assert.equal(r.log.at(-1).key,s.losses[id]?'silence':'here');
    for(const key of ['reedCover','sleeve','ink','replyLit','medicsIn','echo'])assert.ok(r.log.some(e=>e.key===key),key);
    for(const lang of ['zh','en'])for(const entry of r.log){
      const {speaker,line}=translated(r,entry,lang);
      assert.ok(speaker&&line&&line!==entry.key);
      assert.doesNotMatch(line,/undefined|\{call\}/);
      if(lang==='zh')assert.match(line,/\p{Script=Han}/u);
    }
  }finally{s.physics?.dispose();globalThis.fetch=original;}
});
