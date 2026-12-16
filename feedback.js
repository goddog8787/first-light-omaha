import {beachSurface} from './terrain.js';
import {deckHeight} from './harbor-layout.js';

// The aim dot stays visible. Fade the four ticks on the simulation clock
// so pause, replay and successive hits do not need DOM timers.
export function hitOpacity(age){
  if(age<0||age>=.20)return 0;
  const t=Math.min(1,age/.028,(.20-age)/.125);
  return t*t*(3-2*t);
}

const clamp=(x,b)=>Math.max(-b,Math.min(b,x));

// Separate the short jolt from the slower settling of the view. Only apply
// changes in offset, so a swipe or a gyro input survives the return.
export function recoil(s,view,dt,fired,quiet){
  if(!fired&&!s.recoil)return;
  const k=s.kit;
  const r=s.recoil??={up:0,side:0,lag:0,cross:0,tail:0,y:0,x:0,roll:0};
  if(fired){
    const phase=s.shots*2.39+.31;
    const power=k.kick*(1-.29*s.aim)*(1-.32*(s.crouch??0))*(quiet?.25:1)*(.99+.045*Math.sin(phase*1.31));
    const lift=.119*power,side=k.sway*power*(.22+Math.sin(phase));
    r.up+=lift*.78;r.tail+=lift*.22;r.lag+=lift;
    r.side+=side;r.cross+=side;
  }
  const decay=Math.exp(-dt*k.settle),fast=Math.exp(-dt*68);
  r.up*=decay;r.lag*=fast;r.tail*=Math.exp(-dt*3.45);
  r.side*=decay;r.cross*=fast;
  const done=s.recover||s.phase==='won'||r.up+r.tail<.00004;
  const y=done?0:Math.min(.245,r.up+r.tail-r.lag);
  const x=done?0:clamp(r.side-r.cross,.058);
  // At the view limit, recover only the portion of the jolt actually shown.
  const applied=Math.min(y-r.y,1.12-view.pitch);
  view.pitch=Math.max(-1.16,view.pitch+applied);
  view.yaw+=x-r.x;
  r.y+=applied;r.x=x;
  r.roll=quiet?0:clamp(x*.85+y*.07,.026);
  if(done)s.recoil=null;
}

// Motion and audio share distance travelled, even when the stick is held
// against an obstacle. Reset after a checkpoint warp or a scene change.
export function bodyMotion(s,view,dt){
  if(s.phase==='boat'||s.recover||s.phase==='won'||s.phase==='done'){
    s.bodyMotion=null;return;
  }
  const m=s.bodyMotion??={x:s.x,z:s.z,yaw:view.yaw-(s.recoil?.x??0),pitch:view.pitch-(s.recoil?.y??0),pace:0,
    steps:0,breath:0,air:0,landAt:-10,weight:0,turn:0,tilt:0,lean:0};
  const dx=s.x-m.x,dz=s.z-m.z,d=Math.hypot(dx,dz);
  const speed=dt>0&&s.grounded&&d<=dt*6?d/dt:0;
  m.surface=deckHeight(s.x,s.z)!==null?'wood':s.z<0?'water':s.z<16?'sand':'earth';
  const stride=1.13+.055*Math.min(4,speed);
  m.steps+=speed*dt/stride;
  m.pace+=(Math.min(1,speed/4.15)-m.pace)*(1-Math.exp(-dt*13));
  m.breath+=dt*(.31+m.pace*.27);
  if(!s.grounded)m.air+=dt;
  else{
    if(m.air>.15){m.landAt=s.time;m.weight=Math.min(1,m.air*1.25);}
    m.air=0;
  }
  const age=s.time-m.landAt;
  m.dip=age<.38?m.weight*Math.sin(age*21)*Math.exp(-age*10):0;
  const ease=1-Math.exp(-dt*14);
  const yaw=view.yaw-(s.recoil?.x??0),pitch=view.pitch-(s.recoil?.y??0);
  m.turn=clamp((m.turn+yaw-m.yaw)*(1-ease),.16);
  m.tilt=clamp((m.tilt+pitch-m.pitch)*(1-ease),.12);
  const lateral=speed?(dx*Math.cos(yaw)-dz*Math.sin(yaw))/(dt*4.15):0;
  m.lean+=(clamp(lateral,1)-m.lean)*ease;
  m.yaw=yaw;m.pitch=pitch;m.x=s.x;m.z=s.z;
}

// Small independent rotation and displacement for the hands. Ease into
// two different poses during the reload instead of a single downward arc.
export function handMotion(s,quiet){
  const m=s.bodyMotion,age=s.time-s.flashAt;
  const power=quiet?0:s.kit.kick*(1-.25*s.aim);
  const kick=age<.5?power*((1.34-.93*Math.exp(-age*98))*Math.exp(-age*16)
    -.16*Math.sin(age*23-1)*Math.exp(-age*6)):0;
  const u=s.reloadUntil?Math.min(1,Math.max(0,1-(s.reloadUntil-s.time)/s.kit.refill)):0;
  const smooth=t=>{const v=Math.max(0,Math.min(1,t));return v*v*(3-2*v);};
  const load=smooth(u/.24)*(1-smooth((u-.69)/.31));
  const adjust=quiet?0:Math.sin(Math.PI*smooth((u-.24)/.47));
  const phase=(m?.steps??0)*Math.PI,pace=m?.pace??0;
  const free=quiet||!m?0:1-.91*s.aim;
  const swing=pace*(1+.85*(s.sprint??0));
  const sway=free?free*(.015*Math.sin(phase)*swing-.16*m.turn-.011*m.lean):0;
  const bob=free?free*(.0038*Math.sin(m.breath*6.283)-.014*Math.cos(2*phase)*swing-.11*m.tilt-.042*m.dip):0;
  return {kick,load,adjust,sway,bob};
}

// Cosmetic scene contacts never change the simulation or the hit marker.
export function scenery(s,yaw,pitch){
  if(s.lastImpact?.at===s.flashAt)return null;
  const eye={x:s.x,y:(s.physicalY??deckHeight(s.x,s.z)??beachSurface(s.x,s.z))+1.66-.54*(s.crouch??0),z:s.z};
  const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:Math.cos(yaw)*Math.cos(pitch)};
  const at=d=>({x:eye.x+dir.x*d,y:eye.y+dir.y*d,z:eye.z+dir.z*d});
  const limit=68;
  let d=s.physics?.sceneDistance?.(eye,dir,limit)??Infinity;
  if(!s.physics?.sceneDistance){
    for(let i=.25;i<=limit;i+=.25){
      const p=at(i);
      const h=deckHeight(p.x,p.z)??beachSurface(p.x,p.z);
      if(p.y<=h){d=i;break;}
    }
  }
  // The animated surface is above the collision mesh on the seaward side.
  const sea=dir.y<0?(.08-eye.y)/dir.y:Infinity;
  if(sea>0&&sea<d&&sea<=limit){
    const p=at(sea);
    if(p.z<0&&deckHeight(p.x,p.z)===null)d=sea;
  }
  if(!Number.isFinite(d)||d<.32||d>limit)return null;
  const p=at(d),deck=deckHeight(p.x,p.z);
  const material=d===sea?'water':deck!==null&&Math.abs(p.y-deck)<.32?'wood':
    Math.abs(p.y-beachSurface(p.x,p.z))<.32?(p.z<16?'sand':'earth'):'stone';
  return {...at(d-.055),material,distance:d,at:s.flashAt,source:s.shots};
}
