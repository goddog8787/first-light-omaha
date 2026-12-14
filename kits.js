// Fictional arcade profiles shared by the menu, simulation and renderers.
export const kits=Object.freeze([
  {id:'dawn',en:'Dawn',zh:'破曉',capacity:8,interval:.32,refill:1.35,color:0xffb658,tone:1,kick:1,sway:.018,settle:6.6,length:1},
  {id:'swift',en:'Swift',zh:'雨燕',capacity:16,interval:.158,refill:1.72,color:0xff884c,tone:1.32,kick:.71,sway:.03,settle:7.4,length:.81},
  {id:'frost',en:'Frost',zh:'霜影',capacity:6,interval:.46,refill:1.12,color:0xffce8a,tone:.78,kick:1.31,sway:.014,settle:5.7,length:1.14}
].map(Object.freeze));
export const profile=id=>kits.find(k=>k.id===id)??kits[0];
