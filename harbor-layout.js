// Coordinates in the game's shore frame. Positive Z points inland.
export const pier = {
  x: 20, head: -24, throat: -15.5, ramp: 10, land: 19, height: 1.65,
  width: 5.8, headWidth: 10.2
};
export const sectors = {
  wall: {x: -6, z: 14.8, radius: 3.8, seconds: 9, label: 'wallName'},
  gate: {x: 3.6, z: 28.1, radius: 3.0, seconds: 1.4, label: 'gateName'},
  head: {x: 8.4, z: 43.8, radius: 3.6, seconds: 12, label: 'headName'}
};
export const sectorOrder = ['wall', 'gate', 'head'];
export const extent={x:32,back:-29,front:48};
// Extend beyond both the player limits and the wider squad staging area.
const end=extent.x+12,left=sectors.gate.x-7,right=sectors.gate.x+7;
export const wire={z:32,left,right,depth:.73,height:1.28};
export const wireSections=[
  {from:-end,to:left,opens:false},
  {from:right,to:end,opens:false},
  {from:left,to:right,opens:true}
];
export const wirePanels=wireSections.flatMap(({from,to,opens})=>{
  const count=Math.round((to-from)/2.8),width=(to-from)/count;
  return Array.from({length:count},(_,i)=>({x:from+(i+.5)*width,z:wire.z,
    width:width+.08,height:wire.height,depth:wire.depth,opens}));
});

// Clip only the component entering the fence, even if one step spans its depth.
export function constrainWire(s,next){
  // Match the physics body's single precision at both contact faces.
  const pad=.29,near=Math.fround(wire.z-wire.depth/2-pad),far=Math.fround(wire.z+wire.depth/2+pad);
  if(Math.max(s.z,next.z)<=near||Math.min(s.z,next.z)>=far)return;
  const lo=left+pad,hi=right-pad;
  if(s.z>near&&s.z<far){
    if(Number.isFinite(s.gateAt))next.x=Math.max(lo,Math.min(hi,next.x));
    else next.z=s.z<wire.z?near:far;
    return;
  }
  if(Number.isFinite(s.gateAt)&&next.x>=lo&&next.x<=hi){
    const edge=s.z<=near?near:far;
    const entry=s.x+(next.x-s.x)*(edge-s.z)/(next.z-s.z);
    if(entry>=lo&&entry<=hi)return;
  }
  next.z=s.z<=near?near:far;
}
export function deckHeight(x,z) {
  if (z < pier.head || z > pier.land) return null;
  const half = (z < pier.throat ? pier.headWidth : pier.width) / 2;
  if (Math.abs(x - pier.x) > half) return null;
  return pier.height * Math.min(1, (pier.land-z)/(pier.land-pier.ramp));
}
export const mooringPosts = [];
for (const z of [-23,-17,-12,-6,0,6]) {
  const half = (z < pier.throat ? pier.headWidth : pier.width)/2 - .22;
  for (const side of [-1,1]) mooringPosts.push({x:pier.x+side*half,z,side});
}
export const gateZ=7.9;
export const sandbagRows=[[5.1,47.1,5],[12.3,47.45,5],[-8.2,19.2,5],[-14.2,10.9,4],[.1,34.5,4],[7.3,36.7,3],
  // A short return at the exposed track. Height is shared by sight lines, physics and art.
  [-12.94,8.63,2,1.02,.46,true]];
export const structures=[
  ...sandbagRows.map(([x,z,n,h=.82,d=.95,onHull=false])=>({x,z,w:n*.76,d,h,onHull,kind:'sandbags'})),
  {x:8.6,z:49,w:8.1,d:4.6,h:3,kind:'casemate'},
  {x:-14.5,z:10,w:4.2,d:2.5,h:1.8,kind:'wreck'},
  {x:16.4,z:25.4,w:3.8,d:1.65,h:1.42,kind:'car'},
  {x:-17.8,z:35.8,w:1.9,d:1.34,h:.79,kind:'mortar'},
  {x:-10.7,z:19.5,w:5.6,d:.85,h:1.45,kind:'wall'},
  {x:2.9,z:19.5,w:5.8,d:.85,h:1.1,kind:'wall'},
  {x:28.8,z:12.5,w:5.1,d:5.6,h:3.5,kind:'hut'},
  {x:-22,z:35,w:7.3,d:5.5,h:2.35,kind:'casemate'},
  {x:27,z:38.5,w:6.5,d:4.9,h:2.9,kind:'casemate'},
  {x:30.8,z:-17.9,w:4.05,d:4.5,h:1.9,kind:'caisson'}
];
