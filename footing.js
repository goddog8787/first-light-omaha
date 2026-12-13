// Both quality levels index the same non-uniform grid. Follow its rendered
// triangle diagonal instead of evaluating the continuous terrain between nodes.
export function terrainSampler(grid,width){
  const p=grid.attributes.position,used=new Set(grid.index.array),cols=[],rows=[];
  for(let j=0;j<width;j++)if(used.has(j))cols.push(j);
  for(let i=0;i<p.count;i+=width)if(used.has(i))rows.push(i);
  const xs=cols.map(i=>p.getX(i)),zs=rows.map(i=>p.getZ(i));
  function cell(axis,value){
    let lo=0,hi=axis.length-1;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(value<axis[mid])hi=mid;else lo=mid;
    }
    return lo;
  }
  return (x,z)=>{
    const j=cell(xs,-x),i=cell(zs,z);
    const u=(-x-xs[j])/(xs[j+1]-xs[j]),v=(z-zs[i])/(zs[i+1]-zs[i]);
    const b=p.getY(rows[i]+cols[j+1]),c=p.getY(rows[i+1]+cols[j]);
    return u+v<=1?p.getY(rows[i]+cols[j])*(1-u-v)+b*u+c*v:
      p.getY(rows[i+1]+cols[j+1])*(u+v-1)+b*(1-v)+c*(1-u);
  };
}

// One foot stays on a fixed point of the patrol strip while its partner
// swings. Reading the same sequence backwards prevents a pop at either end.
const wide=[0,0,.44,.56,1,1],short=[0,0,1,1];
export function steps(a){
  const {dx,dz,k}=a.strip;
  const sin=Math.sin(a.yaw),cos=Math.cos(a.yaw),length=Math.hypot(dx,dz);
  const count=length>.68?4:2,f=k*count,n=Math.min(count-1,Math.floor(f)),t=f-n;
  // Side-step, then gather. A conventional alternating walk would cross
  // the legs on step two because the shoulders still face out to sea.
  const marks=count===4?wide:short;
  const support=marks[n+1],ease=t*t*(3-2*t);
  const from=marks[n],to=marks[n+2];
  const rightFirst=dz*sin-dx*cos>0;
  const swing=(from+(to-from)*ease-k),fixed=support-k;
  const lift=Math.min(.125,length*.18)*Math.sin(Math.PI*t)**2;
  const rightMoving=rightFirst===(n%2===0);
  function foot(moving){
    const d=moving?swing:fixed;
    return {x:a.x+dx*d,z:a.z+dz*d,lift:moving?lift:0};
  }
  return {left:foot(!rightMoving),right:foot(rightMoving),phase:Math.PI*(f+Number(rightFirst))};
}

// One vec4 for both feet, including the shadow pass. A pair of 12-bit
// horizontal offsets fits exactly in a float32. Zero disables planting.
export function plant(attr,index,feet,x,y,z,yaw,height,width,floor){
  const s=Math.sin(yaw),c=Math.cos(yaw),w=height*width;
  function horizontal(foot){
    const dx=foot.x-x,dz=foot.z-z;
    return Math.round((1+(dz*s-dx*c)/w)*2047)*4096+Math.round((1+(dx*s+dz*c)/height)*2047);
  }
  function vertical(foot,bx,bz){
    return (floor(foot.x-bx*w*c+bz*height*s,foot.z+bx*w*s+bz*height*c)+foot.lift-y)/height;
  }
  attr.setXYZW(index,horizontal(feet.left),vertical(feet.left,-.11,-.132)-.003,
    horizontal(feet.right),vertical(feet.right,.073,.074));
}
