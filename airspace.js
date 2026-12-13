// Same clock for the formation, its moving shadows, and the sound field.
export function flight(t){
  if(t<0)return null;
  const k=Math.floor((t+7)/34.7),u=t-(6.6+34.7*k);
  if(Math.abs(u)>9)return null;
  const dir=k%2?-1:1;
  return {x:u*dir*45,y:18+4*Math.cos(k),z:12+15*Math.sin(k*3.9)+u*9,dir,u};
}
// A distant flash precedes the roll that reaches the listener.
export function horizon(t){
  const n=Math.floor(t/4.87),at=n*4.87+.75+.64*Math.sin(n*13.7);
  return {n,age:t-at,x:51*Math.sin(n*4.727+.3),z:59+11*Math.cos(n*1.9)};
}
