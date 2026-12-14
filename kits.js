// Fictional arcade profiles shared by the menu, simulation and renderers.
export const kits=Object.freeze([
  {id:'dawn',en:'Dawn',zh:'破曉',capacity:8,interval:.32,refill:1.35,color:0xffb658,tone:1,kick:1,sway:.011,settle:7.5,length:1},
  {id:'swift',en:'Swift',zh:'雨燕',capacity:16,interval:.158,refill:1.72,color:0xff884c,tone:1.32,kick:.63,sway:.022,settle:8.8,length:.81},
  {id:'frost',en:'Frost',zh:'霜影',capacity:6,interval:.46,refill:1.12,color:0x9edcff,tone:.78,kick:1.38,sway:.007,settle:6.2,length:1.14}
].map(Object.freeze));
export const profile=id=>kits.find(k=>k.id===id)??kits[0];
