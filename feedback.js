// The aim dot stays visible. Fade the four ticks on the simulation clock
// so pause, replay and successive hits do not need DOM timers.
export function hitOpacity(age){
  if(age<0||age>=.20)return 0;
  const t=Math.min(1,age/.028,(.20-age)/.125);
  return t*t*(3-2*t);
}

// Difference of two decays gives a quick lift followed by a slower return.
// Move only by the change in offset, preserving the player's own look input.
export function recoil(s,view,dt,fired,quiet){
  if(!fired&&!s.recoil)return;
  const k=s.kit;
  const r=s.recoil??={up:0,side:0,lag:0,cross:0};
  const y=r.up-r.lag,x=r.side-r.cross;
  if(fired){
    const power=k.kick*(1-.38*s.aim)*(quiet?.36:1);
    const lift=.055*power,drift=k.sway*power*Math.sin(s.shots*2.39+.31);
    r.up+=lift;r.lag+=lift;
    r.side+=drift;r.cross+=drift;
  }
  const decay=Math.exp(-dt*k.settle),fast=Math.exp(-dt*68);
  r.up*=decay;r.lag*=fast;
  r.side*=decay;r.cross*=fast;
  if(s.recover||s.phase==='won'||r.up<.000035){
    r.up=r.lag=r.side=r.cross=0;s.recoil=null;
  }
  const pitch=view.pitch+r.up-r.lag-y;
  view.pitch=Math.min(1.12,Math.max(-1.16,pitch));
  view.yaw+=r.side-r.cross-x;
  // Skip the clipped part of the return at the upper view limit.
  if(pitch>1.12)r.up=Math.max(r.lag,r.up-(pitch-1.12));
}
