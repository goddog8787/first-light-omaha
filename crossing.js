import {waveHeight} from './swell.js';
export {waveHeight};
export const crossingSeconds=23;
// Stagger the port launch astern to open the initial sightline to the wreck.
// Its course still finishes at the original landing point and time.
export const fleet=[
  [0,-54,-14,0], [8.1,-44,-8,-.09], [-9.4,-50,-9,.06],
  [13.8,-35,-7,-.15], [-22,-47,-12,.12], [32,-49,-14,-.13], [-38,-32,-6,.11]
].map(([x,start,end,yaw],id)=>({id,x,start,end,yaw}));
export const clamp01=x=>Math.max(0,Math.min(1,x));
export function ease(x){const t=clamp01(x);return t*t*(3-2*t);}
// Keep the fast opening, but return to real time before the first step off deck.
// Interpolate seconds per scene second, so the HUD integrates the same curve.
const releaseAt=20.3,slowdown=3,cruise=1/1.95;
export function crossingRate(t){
  return 1/(1-(1-cruise)*ease((releaseAt-t)/slowdown));
}
export function crossingRemaining(t){
  const u=clamp01((releaseAt-t)/slowdown);
  const saved=(1-cruise)*(Math.max(0,releaseAt-slowdown-t)+slowdown*u*u*u*(1-.5*u));
  return Math.max(0,crossingSeconds-t-saved);
}
export function course(boat,t){
  const k=clamp01(t/(crossingSeconds-.8+boat.id*.3));
  const travel=1-(1-k)**1.35;
  return {x:boat.x+Math.sin(k*Math.PI)*Math.sin(boat.yaw)*2.8,z:boat.start+(boat.end-boat.start)*travel};
}
// Fit a water plane to both rails. Cap the height at the low-side
// waterline so a short trough cannot reveal a sliver of the keel.
export function mooredPose(p,t){
  const {x,z,yaw}=p,c=Math.cos(yaw),s=Math.sin(yaw);
  const sea=(a,b)=>waveHeight(x+c*a+s*b,z-s*a+c*b,t);
  const lf=sea(-1.4,3.8),rf=sea(1.4,3.8),la=sea(-1.4,-3.8),ra=sea(1.4,-3.8);
  const lm=sea(-1.4,0),rm=sea(1.4,0);
  const pitch=(la+ra-lf-rf)*.053,roll=(rf+rm+ra-lf-lm-la)*.072;
  let y=(lf+rf+la+ra+lm+rm+2*sea(0,0))*.125-.245;
  for(let side=-1;side<=1;side+=2){
    const a=side*1.4;
    for(let j=-2;j<=2;j++){
      const b=1.9*j;
      const level=j===0?(side<0?lm:rm):j===-2?(side<0?la:ra):j===2?(side<0?lf:rf):sea(a,b);
      y=Math.min(y,level+b*pitch-a*roll+.27);
    }
  }
  return {x,z,yaw,y,pitch,roll};
}
export function boatPose(boat,t,state){
  const fixed=state?.boats?.[boat.id];
  // The starboard launch rests against the caisson, well short of
  // course(). Retain its actual stopped X/Z rather than the route end.
  if(boat.id===5&&t>30.85){
    const p=mooredPose({...(fixed??course(boat,t)),yaw:boat.yaw},t);
    if(fixed&&t<32.25){
      const u=ease((t-30.85)/1.4);
      for(const key of ['y','pitch','roll'])p[key]=fixed[key]+(p[key]-fixed[key])*u;
    }
    return p;
  }
  // The fourth launch stays alongside the pier. Rapier freezes the fleet
  // after landing, so settle this non-playable hull against the live sea.
  // Average over the waterplane instead of following each short crest.
  if(boat.id===3&&t>30.85){
    const p=fixed??course(boat,t),u=ease((t-30.85)/1.4);
    const {x,z}=p,yaw=boat.yaw,c=Math.cos(yaw),s=Math.sin(yaw);
    const sample=(a,b)=>waveHeight(x+c*a+s*b,z-s*a+c*b,t);
    const fore=sample(0,3),aft=sample(0,-3),left=sample(-1.4,0),right=sample(1.4,0);
    const y=(fore+aft+left+right+2*sample(0,0))/6-.23;
    return {x,z,yaw,y:(fixed?.y??sample(0,0))*(1-u)+u*y,
      pitch:(fixed?.pitch??0)*(1-u)+u*(aft-fore)*.066,
      roll:(fixed?.roll??0)*(1-u)+u*(right-left)*.12};
  }
  if(fixed)return fixed;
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
// One clock drives audio, plumes and the camera. These are scenery cues only.
export const approachCues=[
  [3.6,-.62,'wash'],[5.85,.88,'pass'],[6.16,-.57,'clang'],
  [8.55,.72,'wash'],[10.24,-.66,'pass'],[10.48,.37,'clang'],
  [11.36,-.74,'wash'],[14.64,.71,'pass'],[15.81,.45,'wash'],
  [17.65,-.8,'clang'],[18.08,.64,'clang'],[19.33,-.38,'wash']
];
// Anchor a splash to the sea at the moment of the sound, not to a moving hull.
export const splashes=approachCues.filter(c=>c[2]==='wash').map(([at,pan],i)=>{
  const p=course(fleet[0],at);
  return {at,x:p.x+pan*(6.1+i%2),z:p.z+10+i%3*1.8};
});
export function passengerEye(state,reduced,steady=false){
  const p=boatPose(fleet[0],state.time,state);
  const exit=ease((state.time-20.2)/2.8);
  const a=deckPoint(p,0,deckY+1.63-.20*exit,-1.18+exit*6.75);
  let kick=0,rock=0;
  const t=state.time,weight=(1-exit)*(reduced?0:steady?.24:1);
  if(weight)for(const [at,pan,kind] of approachCues){
    const age=t-at;
    if(age<0||age>.68||kind==='pass')continue;
    const water=kind==='wash';
    const impulse=Math.sin(age*(water?23:49))*Math.exp(-age*(water?6:10));
    kick+=impulse*(water?.021:.013);rock+=pan*impulse*.028;
  }
  return {...a,roll:weight*(p.roll*.88+.013*Math.sin(t*2.5)+rock),
    pitch:weight*(-p.pitch*.78+.008*Math.sin(t*2.9+.8)+kick)};
}
// Cast size for this scene, not a historical passenger capacity.
export const seats=12,boats=fleet.length;
export const passengers=[];
for(let row=0;row<6;row++)for(const side of [-1,1]){
  const i=passengers.length;
  passengers.push({x:side*.88,z:-1.33+row*.97+(side>0?.13:0)-(row===0?.36:0),
    height:1.60+.16*(.5+.5*Math.sin(i*27.9)),turn:side*.09+.06*Math.sin(i),seed:i});
}
// Only three craft actually put men ashore; the rest stay as flotilla scenery.
export const shoreBoats=3;
export const squadSize=seats*shoreBoats;
// Stable identities follow the same people through the ramp and onto shore.
const hash=n=>{const v=Math.sin(472.35+n*71.83)*43758.5453;return v-Math.floor(v);};
const actors=Array.from({length:boats*seats},(_,k)=>({
  height:1.71*(.95+.10*hash(k+23)),turn:(hash(k+73)-.5)*.349,
  phase:hash(k+93)*Math.PI*2,rate:1.31+.73*hash(k+84),
  weight:hash(k+196),role:(k*7+Math.floor(k/4)+Math.floor(k/12))%3,
  delay:hash(k+87)*.38
}));
export const crewIdentity=(boat,index)=>actors[boat*12+index];
export function collapseTime(id,index){
  if(id===1&&[4,7,10].includes(index))return 8.7+index*.064;
  if(id===2&&[8,11].includes(index))return 11.45+(index-8)*.11;
  if(id===3&&index===9)return 15.9;
  return Infinity;
}
const blocked=fleet.map(({id})=>passengers.filter(s=>Number.isFinite(collapseTime(id,s.seed))));
// Neighbours exchange a look at different times. A nearby impact or a
// missing seatmate interrupts it. Keep these cues out of the deck path.
const pulse=(t,rise,hold,fade)=>ease(t/rise)*(1-ease((t-hold)/fade));
const reactions=actors.map((actor,k)=>{
  const id=Math.floor(k/seats),i=k%seats,seat=passengers[i];
  const side=Math.sign(seat.x),row=i>>1;
  const check=1.05+hash(id*6+row+410)*3.05+(side>0?.41:0);
  const cues=[];
  for(const [at,pan,kind] of approachCues){
    const close=Math.sign(pan)===side,weight=hash(k*31+at);
    if((!close&&weight<.47)||(kind==='pass'&&weight<.64))continue;
    const strength=(kind==='clang'?1:kind==='wash'?.74:.43)*(close?1:.68)*(.54+.46*weight);
    cues.push({at:at+.065+actor.delay*.63+.13*weight,pan,strength});
  }
  const mate=[i^1,i+2,i-2].find(j=>j>=0&&j<seats&&Number.isFinite(collapseTime(id,j)));
  const lost=mate==null?Infinity:collapseTime(id,mate)+.19+actor.delay;
  return {cues,check,lost,look:mate===undefined?0:Math.sign(passengers[mate].x-seat.x)||side};
});
export function passengerPose(id,index,t){
  const seat=passengers[index],actor=crewIdentity(id,index),fall=ease((t-collapseTime(id,index))/.67);
  const local=t-actor.delay,phase=t*actor.rate+actor.phase;
  const tension=ease((local-8.6-id*.17)/.43)*(1-ease((local-13.5-id*.22)/2.8));
  const bend=fall*.95+(1-fall)*(tension*(.09+.09*Math.cos(index))+.036*Math.sin(phase));
  // Release the forward pairs first, leaving a pocket for the player.
  const rear=id===0&&index<6?.53:0;
  const clear=id>=shoreBoats||Number.isFinite(collapseTime(id,index))?0:Math.max(0,t-20.33-(3.65-seat.z)*.139-id*.10-rear-actor.delay*.31);
  const distance=Math.min((clear<.24?clear*clear/.48:clear-.12)*(1.78+(id===0&&index>=6?.26:0)+.082*(seat.z+1.7)+.064*actor.weight),16-seat.z+3.1*Math.sin(index*2.7));
  const z=seat.z+fall*.24+distance,off=ease((z-rampEnd)/1.05);
  const gait=distance*(4.15+.65*actor.weight)+actor.phase;
  const pace=ease(distance/.75)*ease((16-seat.z+3.1*Math.sin(index*2.7)-distance)/.75);
  const walk=Math.sin(gait)*pace;
  const waiting=(1-fall)*(1-ease(distance/1.19)),side=Math.sign(seat.x);
  const sway=Math.sin(phase*.57+actor.phase);
  const cue=reactions[id*seats+index];
  let flinch=0,glance=0,shoulder=0;
  if(waiting){
    for(const event of cue.cues){
      const age=t-event.at;
      if(age<0||age>1.65)continue;
      const shock=event.strength*pulse(age,.245,.32,.64+.49*actor.weight);
      flinch=Math.max(flinch,shock);
      glance+=event.pan*event.strength*pulse(age-.18,.31,.64,.72);
    }
    const check=pulse(t-cue.check,.28,.74,.45);
    const grief=pulse(t-cue.lost,.29,.91,.62);
    const ramp=id<shoreBoats?ease((local-17.9+.14*seat.z)/1.45):0;
    const exchange=-side*check*(1-flinch);
    glance=(glance*.62+exchange*.81+cue.look*grief*.95)*(1-ramp);
    shoulder=(-side*.28*pulse(t-cue.check-.14,.31,.62,.54)+cue.look*.34*grief)*(1-ramp);
    flinch=Math.max(flinch,.46*grief,ramp*(.34+.33*actor.weight));
  }
  const head=(1-fall)*(waiting*Math.max(-.93,Math.min(.93,glance+.12*sway))+.055*Math.sin(phase));
  const rest=actor.role===0?.61+.14*sway:actor.role===1?.05:.25+.13*sway;
  const crouch=waiting*Math.min(.94,rest+(.94-rest)*flinch);
  const brace=pace*(.13+.09*actor.weight+.065*Math.cos(gait*2))+waiting*(.07+.42*crouch+.33*flinch+.06*Math.sin(phase));
  const launch=ease((z-hinge)/1.28);
  const turn=launch*side*(.17+.18*actor.weight)+actor.turn+waiting*(seat.turn+(index<4?side*.56:actor.role===2?side*.29:-.17)+.12*sway+shoulder);
  const shift=waiting*side*(index<2?.123:.095*(actor.weight-.44));
  let bypass=0;
  if(clear>0)for(const obstacle of blocked[id]){
    if(Math.sign(obstacle.x)===side&&obstacle.z>seat.z){
      const near=1-ease((Math.abs(z-obstacle.z-.24)-.35)/.88);
      bypass=Math.max(bypass,near*ease(distance/.49));
    }
  }
  // Pier launches only. The quay faces opposite rails on these two hulls.
  // Put the near file low, the lookouts high and offset along the deck.
  // Preserve the original identities, hit reactions and scripted casualty.
  if(id===3||id===5){
    const row=index>>1,near=side===(id===5?-1:1);
    const lane=(row%2===0?1:-1)*side;
    const restPose=near?.84+.06*sway:.14+.07*sway;
    const cover=waiting*(restPose+(.94-restPose)*flinch);
    return {x:side*(.805+.28*lane),z:-1.77+row*1.11+(near?.27:0),
      height:actor.height*(1-bend*.57),lean:fall*.96+.035*Math.sin(phase),
      gait,pace,crouch:cover,brace:waiting*(.12+.24*cover+.16*flinch+.02*Math.sin(phase)),
      turn:turn*.22+side*(.10+.21*lane),head:head*.78,phase,sway,waiting,lift:0,off:0,walk,fall,bend};
  }
  return {x:seat.x+shift+side*(.15*fall-.54*bypass)+ease((z-rampEnd)/3.6)*(seat.x*1.4+Math.sin(index*2.2)*1.5),
    z,height:actor.height*(1-bend*.57),lean:fall*.96+Math.sin(phase)*.035+walk*.04,
    gait,pace,crouch,brace,turn,head,phase,sway,waiting,
    lift:.035*Math.abs(walk),off,walk,fall,bend};
}

// A continuous raised sole clears the asymmetrical seats in the imported hull.
export const deckY=.67,hinge=4.44,rampLength=1.28,rampEnd=hinge+rampLength;
export function rampAngle(id,t){return id<shoreBoats?Math.PI*.5*ease((t-18.4+id*.24)/2.05):0;}
// The open ramp slopes into the water. Keep its projected length in
// sync with the walkable surface and both draw paths.
export const rampDrop=.53;
export function rampPose(id,t){
  const k=rampAngle(id,t)*2/Math.PI;
  return {angle:k*(Math.PI*.5+Math.atan(rampDrop/rampLength)),
    stretch:1+k*(Math.hypot(rampLength,rampDrop)/rampLength-1)};
}
export function passengerFoot(pose,person,beach){
  const h=deckY+.082*ease((person.z-hinge+.21)/.26)-rampDrop*clamp01((person.z-hinge)/rampLength);
  if(person.off===0)return h+person.lift;
  const deck=deckPoint(pose,person.x,h,person.z);
  const vertical=Math.max(.75,Math.cos(pose.pitch)*Math.cos(pose.roll));
  // A vertical correction on a tilted ship also shifts the world-space sample.
  const estimate=h+(beach(deck.x,deck.z)-deck.y)/vertical;
  const landing=deckPoint(pose,person.x,estimate,person.z);
  return h+person.lift+person.off*(beach(landing.x,landing.z)-deck.y)/vertical;
}

// A repeating story cue shared by Ellis's boat and the arriving convoy.
export function lampPulse(time){
  const u=(time+2.6)%2.6;
  const pulse=(a,b)=>ease((u-a)/.066)*(1-ease((u-b)/.062));
  return pulse(0,.19)+pulse(.4,.59)+pulse(.8,1.51);
}
