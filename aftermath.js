import {deckHeight,structures} from './harbor-layout.js';
import {beachSurface} from './terrain.js';

// Persistent scenery is separate from transient effects and player collision.
export function surfaceAt(x,z){
  if(deckHeight(x,z)!==null)return 'wood';
  if(z<0)return 'water';
  for(const p of structures){
    if(Math.abs(x-p.x)>p.w/2+.38||Math.abs(z-p.z)>p.d/2+.38)continue;
    if(p.kind==='wreck'||p.kind==='car')return 'metal';
    if(p.kind==='wall'||p.kind==='casemate'||p.kind==='caisson')return 'stone';
  }
  return z>16?'earth':'sand';
}

export function addBlast(s,point,heavy=false){
  const {x,y,z}=point,material=surfaceAt(x,z),water=material==='water';
  const b={x,y,z,material,water,at:s.time,heavy,scale:heavy?1.85:1};
  s.blasts.push(b);
  const floor=deckHeight(x,z)??beachSurface(x,z);
  if(water||y-floor>1.8)return;
  const wood=material==='wood',hard=material==='stone'||material==='metal';
  const r=(wood?.39:hard?.92:material==='earth'?1.48:1.85)*(heavy?1.24:1);
  const marks=s.marks??=[];
  marks.push({x,z,y:floor,r,material,depth:hard||wood?0:material==='earth'?.11:.17});
  if(marks.length>12)marks.shift();
}

// Both quality levels share the same position buffer. Revisit only vertices
// touched by the old or new footprint when a mark is added or evicted.
export function terrainWear(position,shade){
  let previous=null;
  const affected=new Map();
  return marks=>{
    const newest=marks?.at(-1)??null;
    if(previous===newest)return;
    previous=newest;
    let lo=position.count,hi=-1;
    for(const [i,height] of affected){
      position.setY(i,height);shade.setX(i,0);lo=Math.min(lo,i);hi=Math.max(hi,i);
    }
    affected.clear();
    for(const m of marks??[]){
      if(m.material==='wood')continue;
      for(let i=0;i<position.count;i++){
        const dx=position.getX(i)+m.x;
        if(Math.abs(dx)>m.r*1.28)continue;
        const dz=position.getZ(i)-m.z;
        if(Math.abs(dz)>m.r*1.28)continue;
        const d=Math.hypot(dx,dz)/m.r*(1+.061*Math.sin(i*3.36));
        if(d>=1.19)continue;
        if(!affected.has(i))affected.set(i,position.getY(i));
        const bowl=Math.max(0,1-d*d*1.56)**2,rim=Math.max(0,1-Math.abs(d-.82)*3.1);
        const stain=Math.max(0,1-d)*.58+bowl*.39-rim*.19;
        if(Math.abs(stain)>=Math.abs(shade.getX(i))){
          position.setY(i,affected.get(i)+m.depth*(.37*rim-bowl));
          shade.setX(i,stain);
        }
        lo=Math.min(lo,i);hi=Math.max(hi,i);
      }
    }
    if(hi<lo)return;
    for(const a of [position,shade]){
      a.addUpdateRange(lo*a.itemSize,(hi-lo+1)*a.itemSize);a.needsUpdate=true;
    }
  };
}
