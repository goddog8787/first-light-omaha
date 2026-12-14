import assert from 'node:assert/strict';
import {hitOpacity,recoil} from '../feedback.js';
import {kits,profile} from '../kits.js';

assert.equal(hitOpacity(-1),0);
assert.equal(hitOpacity(0),0);
assert.ok(hitOpacity(.012)>0&&hitOpacity(.012)<1);
assert.equal(hitOpacity(.045),1);
assert.ok(hitOpacity(.12)>hitOpacity(.18)&&hitOpacity(.18)>0);
assert.equal(hitOpacity(.2),0);

function trace(id,hz,{aim=0,quiet=false,count=1}={}){
  const s={kit:profile(id),aim,shots:0};
  const view={pitch:0,yaw:0};
  let peak=0,sway=0;
  for(let frame=0;frame<3*hz;frame++){
    const fire=s.shots<count&&frame/hz>=s.shots*s.kit.interval;
    if(fire)s.shots++;
    recoil(s,view,1/hz,fire,quiet);
    if(frame===hz){view.pitch-=.08;view.yaw+=.15;}
    if(frame<hz){
      peak=Math.max(peak,view.pitch);
      sway=Math.max(sway,Math.abs(view.yaw));
    }
  }
  assert.ok(peak>0&&sway>0);
  assert.ok(Math.abs(view.pitch+.08)<1e-8&&Math.abs(view.yaw-.15)<1e-8);
  assert.equal(s.recoil,null);
  return peak;
}
for(const hz of [30,60,120]){
  assert.ok(trace('frost',hz)>trace('dawn',hz)&&trace('dawn',hz)>trace('swift',hz));
  for(const {id} of kits){
    const peak=trace(id,hz);
    assert.ok(Math.abs(peak-trace(id,120))<.002);
    assert.ok(trace(id,hz,{count:3})>peak);
    assert.ok(trace(id,hz,{aim:1})<peak);
    assert.ok(trace(id,hz,{quiet:true})<peak*.4);
  }
}
console.log('Hit fades, recoil, repeated input and view recovery passed at 30/60/120 Hz.');
