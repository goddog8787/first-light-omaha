// Cinematic cues in shore coordinates. No collision, health or input effects.
import {beachSurface} from './terrain.js';
import {ease} from './crossing.js';
const cache=new WeakMap();
const beach=[
  [1.84,-17,12,1.14],[6.45,11,23,1.04],[10.8,-10,31,.79],[15.62,8,7,1.20],
  [20.35,-7,14,1.38],[23.18,3.65,-2.45,.98],[27.08,-4.3,2.9,1.05],
  [31.15,11,19,.99],[34.25,-19,13,1.25],[39.16,-1,18,1.14],
  [42.73,-9,6,.65],[47.25,14,11,1.08],[51.27,-3,21,1.13],
  [54.4,19,20,1.21],[59.2,-18,26,1.19],[63.7,8,24,1.03],
  [67.4,-8,12,.86],[71.43,3.8,11,1.35],[75.23,19,13,1.03]
];
const reprise=[[1.9,-13,20],[6.2,10,15],[11.7,-2,6],[16.1,24,18],[21.5,-21,30],[26.9,4,25]];
export function sceneBeats(s){
  let f=cache.get(s);
  if(!f){f={live:[]};cache.set(s,f);}
  if(f.time===s.time&&f.gate===s.gateAt&&f.phase===s.phase&&f.x===s.x&&f.z===s.z)return f;
  const t=s.time;
  Object.assign(f,{time:t,gate:s.gateAt,phase:s.phase,x:s.x,z:s.z,kick:0,shock:0,flash:0,wet:0});
  f.live.length=0;
  function add(at,x,z,size,gate=false){
    const age=t-at;
    if(age<0||age>8.5)return;
    const water=z<.3;
    if(water&&age>2.4)return;
    const distance=Math.hypot(s.x-x,s.z-z);
    const power=size*Math.max(.04,1-ease((distance-3)/26));
    const smoke=age<.14?age/.14:Math.exp(-.47*(age-.14));
    f.live.push({at,age,x,z,y:water?0:beachSurface(x,z),size,water,gate,power,distance,smoke});
    f.kick+=power*Math.exp(-age*6.6)*Math.sin(age*32);
    f.flash=Math.max(f.flash,power*Math.exp(-age*16));
    f.shock=Math.max(f.shock,power*ease(age/.083)*(1-ease((age-.16)/1.45)));
    if(water)f.wet=Math.max(f.wet,power*ease(age/.26)*(1-ease((age-.36)/2.05)));
  }
  for(const b of beach){
    if(t<b[0])break;
    if(t-b[0]<8.5&&(!Number.isFinite(s.gateAt)||b[0]<s.gateAt-1))add(...b);
  }
  if(t>=78&&(!Number.isFinite(s.gateAt)||t<s.gateAt+7.5)){
    const cycle=Math.floor((t-78)/31);
    for(let k=Math.max(0,cycle-1);k<=cycle;k++)for(const [dt,x,z] of reprise){
      const at=78+31*k+dt;
      if(!Number.isFinite(s.gateAt)||at<s.gateAt-1)add(at,x+2*Math.sin(k+dt),z,.86+.19*Math.cos(k*4+dt));
    }
  }
  if(Number.isFinite(s.gateAt))add(s.gateAt,3.6,32,1.03,true);
  if(t>18&&t<21)f.wet=Math.max(f.wet,.57*ease((t-19.33)/.27)*(1-ease((t-19.9)/1.1)));
  f.wet=Math.max(f.wet,.84*ease((t-22.92)/.35)*(1-ease((t-23.5)/3.3)));
  return f;
}
