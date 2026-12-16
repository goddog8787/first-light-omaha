// Distances are relative to the rendered stick, including layout-editor scaling.
// The outer lane commits only on release. Dragging back always gives control back.
export function stickVector(dx,forward,width,gate,previous={},enabled=true){
  const length=Math.hypot(dx,forward),travel=.35*width,dead=.065*width;
  const gain=Math.min(1,Math.max(0,(length-dead)/(travel-dead)))/(length||1);
  const sprint=enabled&&forward>=travel*(previous.sprint?.87:1)&&Math.abs(dx)<=forward*.72;
  const armed=sprint&&forward>=gate-(previous.armed?.07*width:0)&&Math.abs(dx)<=width*(previous.armed?.41:.33);
  return {x:dx*gain,z:forward*gain,sprint,armed};
}
export function releaseStick(point,cleanRelease){
  return cleanRelease&&point.armed?{x:0,z:1,sprint:true,locked:true}:{x:0,z:0};
}
