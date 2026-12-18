// Shared by the WebGL and Canvas actors. Enlarge solid footprints to include
// shoulders, swinging arms, parapet caps and the curved edge of the sandbags.
import {structures,wire,wireSections} from './harbor-layout.js';
import {crates} from './beach-props.js';
import {flotsam} from './littoral.js';
const boxes=structures.map(({x,z,w,d,kind})=>{
  const pad=kind==='wall'||kind==='sandbags'?.92:.71;
  return {left:x-w/2-pad,right:x+w/2+pad,near:z-d/2-pad,far:z+d/2+pad};
});
// Include the small props along the beach and the pier, which has a raised deck.
// The central strip remains open for the player. Extra scenery is local to this field.
for(const p of flotsam){
  if(Math.abs(p.x)>45||p.z<.5||p.z>48)continue;
  const r=.39+p.scale*(p.kind==='post'?.32:p.kind==='Debris'?.72:1.1);
  boxes.push({left:p.x-r,right:p.x+r,near:p.z-r,far:p.z+r});
}
for(const {x,z} of crates){
  boxes.push({left:x-.9,right:x+.9,near:z-.9,far:z+.9});
}
boxes.push({left:16.46,right:23.54,near:-1,far:19.32});
for(const {from,to,opens} of wireSections){
  if(!opens)boxes.push({left:from-.6,right:to+.6,near:wire.z-.92,far:wire.z+.92});
}
// NPC routing only. The player and ballistics retain the original map.
// Keep the ramp shoulders clear for passing and route around the new sets.
boxes.push({left:24.95,right:35.05,near:19.05,far:28.95},
  {left:16.6,right:27.95,near:42.65,far:53.35},
  {left:-34.5,right:-19.55,near:-3.35,far:11.55},
  {left:-30.35,right:-23.65,near:21.65,far:28.15});
const inside=(x,z,b)=>x>b.left&&x<b.right&&z>b.near&&z<b.far;
export const free=(x,z)=>!boxes.some(b=>inside(x,z,b));
const corners=[];
for(const b of boxes)for(const x of [b.left-.03,b.right+.03])for(const z of [b.near-.03,b.far+.03]){
  if(free(x,z))corners.push({x,z});
}
const length=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
export function stand(x,z){
  if(free(x,z))return {x,z};
  let best,dist=Infinity;
  function offer(a,b){
    const d=(a-x)**2+(b-z)**2;
    if(d<dist&&free(a,b)){dist=d;best={x:a,z:b};}
  }
  for(const b of boxes)if(inside(x,z,b)){
    offer(b.left-.02,z);offer(b.right+.02,z);offer(x,b.near-.02);offer(x,b.far+.02);
  }
  if(!best)for(const p of corners)offer(p.x,p.z);
  return best;
}
export function clear(a,b){
  const dx=b.x-a.x,dz=b.z-a.z;
  for(const r of boxes){
    if(Math.max(a.x,b.x)<=r.left||Math.min(a.x,b.x)>=r.right||
       Math.max(a.z,b.z)<=r.near||Math.min(a.z,b.z)>=r.far)continue;
    if(!dx||!dz)return false;
    const x1=(r.left-a.x)/dx,x2=(r.right-a.x)/dx,z1=(r.near-a.z)/dz,z2=(r.far-a.z)/dz;
    if(Math.max(0,Math.min(x1,x2),Math.min(z1,z2))<Math.min(1,Math.max(x1,x2),Math.max(z1,z2)))return false;
  }
  return true;
}
// Cache the corner graph once. Only build paths on a change of destination.
const links=corners.map(a=>corners.map(b=>clear(a,b)?length(a,b):Infinity));
function plan(start,end){
  if(clear(start,end))return [start,end];
  const dist=corners.map(p=>clear(start,p)?length(start,p):Infinity);
  const prev=dist.map(()=>-1),closed=new Set();
  let best=Infinity,last=-1;
  while(true){
    let i=-1,cost=best;
    for(let j=0;j<dist.length;j++)if(dist[j]<cost&&!closed.has(j)){i=j;cost=dist[j];}
    if(i<0)break;
    closed.add(i);
    const full=cost+length(corners[i],end);
    if(full<best&&clear(corners[i],end)){last=i;best=full;}
    for(let j=0;j<dist.length;j++){
      const v=cost+links[i][j];
      if(v<dist[j]){prev[j]=i;dist[j]=v;}
    }
  }
  if(last<0)return [start,start];
  const path=[end];
  for(let i=last;i>=0;i=prev[i])path.unshift(corners[i]);
  return [start,...path];
}
// A moving neighbour may push the actor off the planned path.
export function nextCorner(start,end){return plan(start,end)[1];}
const paths=new WeakMap();
export function routeFor(state,key,origin,target){
  let cache=paths.get(state);
  if(!cache){cache=new Map();paths.set(state,cache);}
  let rec=cache.get(key);
  if(!rec){
    const route=plan(stand(origin.x,origin.z),stand(target.x,target.z));
    let distance=0;
    const legs=route.slice(1).map((b,i)=>{
      const a=route[i],size=length(a,b);distance+=size;
      return {a,b,size,yaw:Math.atan2(b.x-a.x,b.z-a.z)};
    });
    rec={legs,distance};cache.set(key,rec);
  }
  return rec;
}
export function travel(state,key,origin,target,u){
  if(u<=0)return stand(origin.x,origin.z);
  if(u>=1)return stand(target.x,target.z);
  const rec=routeFor(state,key,origin,target);
  let t=u*rec.distance;
  for(const {a,b,size,yaw} of rec.legs){
    if(t<=size){
      const f=size?t/size:0;
      return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,yaw};
    }
    t-=size;
  }
  return rec.legs.at(-1).b;
}
// Camera separation may not shove a character through cover.
export function giveRoom(state,x,z,side){
  const p=stand(x,z),dx=p.x-state.x,dz=p.z-state.z;
  if(dx*dx+dz*dz>=1.44)return p;
  const a=dx||dz?Math.atan2(dz,dx):side>0?0:Math.PI;
  for(let k=0;k<=16;k++){
    const t=a+(k%2?-1:1)*Math.ceil(k/2)*Math.PI/8;
    const q={x:state.x+1.2*Math.cos(t),z:state.z+1.2*Math.sin(t)};
    if(clear(p,q)&&free(q.x,q.z))return q;
  }
  return p;
}
