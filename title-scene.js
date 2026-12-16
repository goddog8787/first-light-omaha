// Artwork coordinates are relative to the full image, before the cover crop.
const compositions=[
  {ratio:16/9,sun:[.358,.524],fires:[[.751,.611],[.748,.433],[.875,.448]],water:.588},
  {ratio:9/16,sun:[.312,.521],fires:[[.89,.562],[.891,.466],[.61,.563]],water:.58}
];
const airframe=new Path2D('M-43 0Q-42-4-37-5L-26-6Q-23-11-15-11L-8-7 25-3 34-14 39-14 38-3 45-2 45 0 37 2 12 3-15 6-37 5Q-42 4-43 0Z');
const wings=new Path2D('M-21-4 -7-28 2-29 7-27 0-3 -2 0 20 21 17 24 6 24 -22 3Z M24-1 34 7 41 7 36-1Z');
const sparks=Array.from({length:52},(_,i)=>({
  u:(i*.61803)%1,v:.094+.12*((i*31)%29)/29,drift:((i*47)%71)/71,
  scale:.4+(i%7)*.17,phase:i*2.15
}));
function glow(ctx,x,y,r,alpha,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba('+color+','+alpha+')');
  g.addColorStop(.3,'rgba('+color+','+alpha*.38+')');
  g.addColorStop(1,'rgba('+color+',0)');
  ctx.fillStyle=g;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}
function flight(ctx,w,h,t,tall,night){
  const span=Math.min(w,h*1.8),unit=span/1100;
  for(let i=2;i>=0;i--){
    const u=((t+6.2)%26)/26,progress=u*(.6+.4*u);
    const depth=[1,.58,.38][i];
    const x=w*(1.05-progress*1.32)+(i===0?0:i===1?.115:.21)*span;
    if(x<-.1*w||x>1.1*w)continue;
    const y=h*((tall?.405:.345)-.22*progress)+(i===1?-.037:i===2?.014:0)*span;
    const scale=unit*depth*(.84+.71*progress)*(tall?1.58:1);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(.15+.04*Math.sin(i+t*.6));
    ctx.scale(scale,scale);
    ctx.globalAlpha=(.94-i*.15)*Math.min(1,u*10,(1-u)*12);
    const trail=ctx.createLinearGradient(22,0,310,0);
    trail.addColorStop(0,'#ccd2cd54');trail.addColorStop(1,'#c6cfd000');
    ctx.fillStyle=trail;
    ctx.beginPath();ctx.moveTo(20,1);ctx.lineTo(310,-7);ctx.lineTo(310,3);ctx.closePath();ctx.fill();
    ctx.fillStyle=night?'#07141f':'#14202a';ctx.fill(airframe);
    ctx.scale(1,.8+.24*Math.sin(t*.65+i));ctx.fill(wings);
    ctx.fillStyle='#d8d8cc65';ctx.fillRect(-22,-9,7,2);
    ctx.fillStyle='#ced6d048';ctx.fillRect(-5,13,13,1.4);
    ctx.beginPath();ctx.ellipse(-43,0,1.6,14,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=night?'#c5efff':'#ffe2a9';ctx.fillRect(13,22,2.4,1.3);
    ctx.restore();
  }
}

export function createTitleScene(canvas,artwork){
  const ctx=canvas.getContext('2d');
  let last=-Infinity,lastNight,lastStill,lastW,lastH;
  return function draw(now,options){
    if(!ctx||document.hidden)return;
    const night=options.night,still=options.motion;
    if(lastNight===night&&lastStill===still&&now-last<32&&
       canvas.clientWidth===lastW&&canvas.clientHeight===lastH)return;
    last=now;lastNight=night;lastStill=still;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    lastW=w;lastH=h;
    const dpr=Math.min(1.5,devicePixelRatio||1,Math.sqrt(1450000/(w*h)));
    const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const t=still?2.4:now*.001,tall=h>=w,art=compositions[Number(tall)];
    const pane=artwork.clientWidth,width=Math.max(pane,h*art.ratio),height=width/art.ratio;
    const focus=tall||pane>w*.84?.5:.3;
    const ox=w-pane*1.012+(pane-width)*focus*1.024;
    const oy=(h-height)*(tall?.56:.52)*1.024-.012*h;
    const sunX=ox+art.sun[0]*width*1.024,sunY=oy+art.sun[1]*height*1.024;
    const horizon=oy+art.water*height*1.024,unit=Math.min(w,h)/650;
    const warm=night?'151,196,249':'255,183,88';
    flight(ctx,w,h,t,tall,night);
    ctx.globalCompositeOperation='lighter';
    glow(ctx,sunX,sunY,unit*146,.23+.04*Math.sin(t*1.24),warm);
    // A broken path of light on the waves.
    for(let i=0;i<32;i++){
      const a=(i*.618+t*.14)%1;
      const x=sunX+unit*(Math.sin(i*22.1)*(.26+a)*62+Math.sin(t+i)*4);
      const y=horizon+unit*(4+a*74+1.2*Math.sin(t*2.1+i));
      ctx.fillStyle='rgba('+warm+','+.5*Math.sin(a*Math.PI)**2*(.5+.5*Math.cos(t*4+i*2))+')';
      ctx.fillRect(x,y,unit*(2+i%10),unit*.95);
    }
    for(let i=0;i<3;i++){
      const fire=art.fires[i],x=ox+width*1.024*fire[0],y=oy+height*1.024*fire[1];
      if(x<0||x>w)continue;
      const k=.48+.12*Math.sin(t*9+i*3)+.08*Math.cos(17*t+i);
      glow(ctx,x,y,unit*(32+k*33),k,'255,124,38');
      // Airborne cinders follow the wind in short, staggered groups.
      for(let j=i;j<sparks.length;j+=3){
        const s=sparks[j],u=(s.u+t*s.v)%1;
        const px=x+unit*((s.drift-.68)*u*207+Math.sin(s.phase+u*6)*u*28);
        const py=y-unit*(4+u*(85+115*s.drift));
        ctx.globalAlpha=Math.sin(Math.PI*u)*(.74+.24*Math.cos(t*4+j));
        ctx.fillStyle='#ffae55';
        ctx.fillRect(px,py,unit*s.scale*1.32,unit*s.scale);
      }
      ctx.globalAlpha=1;
    }
    // Brief glints over the cliffs, with a quiet interval between passes.
    if(!still){
      const u=(t+2.3)%5.6;
      for(let k=0;k<3;k++){
        const f=(u-k*.23)/.52;
        if(f<0||f>1)continue;
        const x=w*(1.08-.74*f),y=h*(.43+k*.044+f*.155);
        ctx.globalAlpha=.77*Math.sin(Math.PI*f);
        ctx.save();ctx.translate(x,y);ctx.rotate(-Math.atan2(h*.155,w*.74));
        const g=ctx.createLinearGradient(0,0,unit*98,0);
        g.addColorStop(0,'#fff1bd');g.addColorStop(.17,'#ffbd62c9');g.addColorStop(1,'#ffad5800');
        ctx.fillStyle=g;ctx.fillRect(0,0,unit*98,1.35*unit);ctx.restore();
      }
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  };
}
