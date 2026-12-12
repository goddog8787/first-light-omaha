import {waveHeight} from './swell.js';
export {waveHeight};
export const crossingSeconds=23;
export const fleet=[
  [0,-54,-14,0], [8.1,-44,-8,-.09], [-9.4,-41,-9,.06],
  [13.8,-35,-7,-.15], [-22,-47,-12,.12], [32,-49,-14,-.13], [-38,-32,-6,.11]
].map(([x,start,end,yaw],id)=>({id,x,start,end,yaw}));
export const clamp01=x=>Math.max(0,Math.min(1,x));
export function ease(x){const t=clamp01(x);return t*t*(3-2*t);}
export function course(boat,t){
  const k=clamp01(t/(crossingSeconds-.8+boat.id*.3));
  const travel=1-(1-k)**1.35;
  return {x:boat.x+Math.sin(k*Math.PI)*Math.sin(boat.yaw)*2.8,z:boat.start+(boat.end-boat.start)*travel};
}
export function boatPose(boat,t,state){
  if(state?.boats?.[boat.id])return state.boats[boat.id];
  const p=course(boat,t);
  return {...p,y:waveHeight(p.x,p.z,t),yaw:boat.yaw,
    roll:(waveHeight(p.x+1.4,p.z,t)-waveHeight(p.x-1.4,p.z,t))/2.8,
    pitch:-(waveHeight(p.x,p.z+2.7,t)-waveHeight(p.x,p.z-2.7,t))/5.4};
}
export function deckPoint(p,x,y,z){
  const cr=Math.cos(p.roll),sr=Math.sin(p.roll),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
  const X=cr*x-sr*y,Y=sr*x+cr*y,Z=sp*Y+cp*z,cy=Math.cos(p.yaw),sy=Math.sin(p.yaw);
  return {x:p.x+cy*X+sy*Z,y:p.y+cp*Y-sp*z,z:p.z-sy*X+cy*Z};
}
export function passengerEye(state,reduced){
  const p=boatPose(fleet[0],state.time,state);
  const exit=ease((state.time-20.2)/2.8);
  const a=deckPoint(p,0,deckY+1.63-.20*exit,-1.18+exit*6.75);
  return {...a,roll:reduced?0:p.roll*.60*(1-exit),pitch:reduced?0:-p.pitch*.55*(1-exit)};
}
export const passengers=[];
for(let row=0;row<6;row++)for(const side of [-1,1]){
  const i=passengers.length;
  passengers.push({x:side*.88,z:-1.33+row*.97+(side>0?.13:0),
    height:1.60+.16*(.5+.5*Math.sin(i*27.9)),turn:side*.09+.06*Math.sin(i),seed:i});
}
export function collapseTime(id,index){
  if(id===1&&[4,7,10].includes(index))return 8.7+index*.064;
  if(id===2&&[8,11].includes(index))return 11.45+(index-8)*.11;
  if(id===3&&index===9)return 15.9;
  return Infinity;
}
const blocked=fleet.map(({id})=>passengers.filter(s=>Number.isFinite(collapseTime(id,s.seed))));
export function passengerPose(id,index,t){
  const seat=passengers[index],fall=ease((t-collapseTime(id,index))/.67);
  const tension=ease((t-8.6-id*.17)/.25)*(1-ease((t-13.5-id*.22)/2.8));
  const bend=fall*.95+(1-fall)*(tension*(.09+.09*Math.cos(index))+.025*Math.sin(t*2.1+index));
  const clear=Number.isFinite(collapseTime(id,index))?0:Math.max(0,t-20.45-(3.65-seat.z)*.12-id*.10);
  const distance=Math.min(clear*1.67,16-seat.z+3.1*Math.sin(index*2.7));
  const z=seat.z+fall*.24+distance,off=ease((z-rampEnd)/1.05);
  const walk=Math.sin(distance*5.5)*Math.min(1,distance)*Math.min(1,Math.max(0,16-seat.z+3.1*Math.sin(index*2.7)-distance));
  let bypass=0;
  if(clear>0)for(const obstacle of blocked[id]){
    if(obstacle.x===seat.x&&obstacle.z>seat.z){
      const near=1-ease((Math.abs(z-obstacle.z-.24)-.35)/.88);
      bypass=Math.max(bypass,near*ease(distance/.49));
    }
  }
  return {x:seat.x+Math.sign(seat.x)*(.15*fall-.54*bypass)+ease((z-rampEnd)/3.6)*(seat.x*1.4+Math.sin(index*2.2)*1.5),
    z,height:seat.height*(1-bend*.57),lean:fall*.96+Math.sin(t*1.65+index)*.035+walk*.04,
    lift:.035*Math.abs(walk),off,walk,fall,bend};
}

// A continuous raised sole clears the asymmetrical seats in the imported hull.
export const deckY=.67,hinge=4.44,rampLength=1.28,rampEnd=hinge+rampLength;
export function rampAngle(id,t){return Math.PI*.5*ease((t-18.4+id*.24)/2.05);}
export function passengerFoot(pose,person,beach){
  const h=deckY+.082*ease((person.z-hinge+.13)/.17);
  if(person.off===0)return h+person.lift;
  const deck=deckPoint(pose,person.x,h,person.z);
  const vertical=Math.max(.75,Math.cos(pose.pitch)*Math.cos(pose.roll));
  // A vertical correction on a tilted ship also shifts the world-space sample.
  const estimate=h+(beach(deck.x,deck.z)-deck.y)/vertical;
  const landing=deckPoint(pose,person.x,estimate,person.z);
  return h+person.lift+person.off*(beach(landing.x,landing.z)-deck.y)/vertical;
}
