// Same clock for the formation, its moving shadows, and the sound field.
export function flight(t){
  if(t<0)return null;
  const k=Math.floor((t+7)/34.7),u=t-(6.6+34.7*k);
  if(Math.abs(u)>9)return null;
  const dir=k%2?-1:1;
  const arc=.52*u+k*1.37;
  const x=u*dir*45,y=19+3*Math.cos(k)+1.8*Math.sin(arc),z=12+15*Math.sin(k*3.9)+u*9+4*Math.sin(arc);
  const vx=dir*45,vy=.936*Math.cos(arc),vz=9+2.08*Math.cos(arc);
  return {x,y,z,dir,u,vx,vy,vz,yaw:Math.atan2(-vx,vz),pitch:-Math.atan2(vy,Math.hypot(vx,vz)),bank:.13*dir*Math.sin(arc)};
}
// A distant flash precedes the roll that reaches the listener.
export function horizon(t){
  const n=Math.floor(t/4.87),at=n*4.87+.75+.64*Math.sin(n*13.7);
  return {n,age:t-at,x:51*Math.sin(n*4.727+.3),z:59+11*Math.cos(n*1.9)};
}
