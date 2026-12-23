import {wreckFaces} from './opening.js';
import {handMotion} from './feedback.js';
import {vessel,passages,activeLamp,buoys,reel} from './convoy.js';
import {appendLaunches} from './launch-canvas.js';
import {canvasCoast} from './strand-canvas.js';
import {appendHarbor,canvasFlash} from './harbor-canvas.js';
import {crates} from './beach-props.js';
import {project} from './mission.js';
import {sceneBeats} from './strand-beats.js';
import {splashes} from './crossing.js';


const faces=[
  [[0,3,2,1],.75],[[4,5,6,7],.95],[[0,4,7,3],.79],[[1,2,6,5],.85],
  [[3,7,6,2],1.13]
];
const vertices=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];

function tint(color,light,depth){
  const fog=Math.min(.75,depth*.0062);
  const n=parseInt(color.slice(1),16);
  return 'rgb('+[n>>16,(n>>8)&255,n&255].map((v,i)=>Math.round(Math.min(255,v*light*(1-fog)+[151,161,154][i]*fog))).join(',')+')';
}
export function createCanvas(container){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{alpha:false});
  const coast=canvasCoast(),prop=new Image();
  prop.src=new URL('./assets/carried-view.webp',import.meta.url).href;
  container.append(canvas);
  let w=1,h=1,scale=1;
  function resize(caps){
    w=Math.max(1,container.clientWidth);h=Math.max(1,container.clientHeight);
    scale=Math.min(devicePixelRatio,caps==='high'?1.6:caps==='fast'?.84:1.18);
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  }
  function render(cam,state){
    c.setTransform(scale,0,0,scale,0,0);
    coast.background(c,cam,w,h,state.time);coast.cliffs(c,cam,w,h);
    const to=(x,y,z)=>project({x,y,z},cam,w,h);
    const shape=(p,color)=>{
      c.beginPath();
      p.forEach(({x,y},i)=>{if(i===0)c.moveTo(x,y);else c.lineTo(x,y);});
      c.closePath();c.fillStyle=color;c.fill();
    };
    const draw=[];
    function submit(o){
      const center=to(o.x,o.y,o.z);
      if(!center||center.depth>(o.kind==='cliff'?180:115)||center.x< -w||center.x>w*2)return;
      const pts=vertices.map(([x,y,z])=>to(o.x+x*o.w/2,o.y+y*o.h/2,o.z+z*o.d/2));
      for(const [ids,light] of faces){
        const p=ids.map(i=>pts[i]);
        if(p.some(v=>!v))continue;
        const cross=(p[1].x-p[0].x)*(p[2].y-p[0].y)-(p[1].y-p[0].y)*(p[2].x-p[0].x);
        if(cross>=0)continue;
        draw.push({p,d:p.reduce((a,b)=>a+b.depth,0)/p.length,light,color:o.color});
      }
    }
    coast.append(cam,w,h,draw);
    for(const o of state.crates??crates)submit(o);
    function item(x,y,z,width,height,depth,color){submit({x,y,z,w:width,h:height,d:depth,color});}
    appendHarbor(cam,state,w,h,draw,item);
    appendLaunches(cam,state,w,h,draw);
    // Canvas fallback uses a small set of translucent puffs in the same draw queue.
    const cloud=(x,y,z,width,height,rgb,opacity)=>{
      const p=to(x,y,z);
      if(!p||p.depth<1||opacity<.01)return;
      draw.push({d:p.depth,paint(ctx){
        ctx.save();ctx.translate(p.x,p.y);ctx.scale(width*p.scale,height*p.scale);
        const g=ctx.createRadialGradient(0,0,0,0,0,1);
        g.addColorStop(0,'rgba('+rgb+','+opacity+')');g.addColorStop(1,'rgba('+rgb+',0)');
        ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }});
    };
    if(state.phase==='boat'){
      for(const {color,points} of wreckFaces){
        const p=points.map(v=>to(v.x,v.y,v.z));
        if(p.every(Boolean))draw.push({p,color,light:1,d:p.reduce((sum,v)=>sum+v.depth,0)/p.length});
      }
      for(let i=0;i<8;i++){
        const u=(state.time*.18+i/8)%1;
        cloud(-27.4+u*u*2.8,2.2+u*4.6,-1.7,.64+u,1+u,'23,25,27',.88*(1-u*u));
      }
    }
    for(let i=0;i<10;i++){
      const u=(state.time*.11+i*.1)%1;
      cloud(-15.35+u*u*5,1.6+9*u,10,1+u*3,1.4+u*3,'32,37,42',.85*(1-u*u));
    }
    cloud(-15.35,1.9,9.4,1,1.38,'255,122,36',.95);
    for(const m of state.marks??[]){
      const p=to(m.x,m.y+.015,m.z);
      if(!p||p.depth<.6)continue;
      const wood=m.material==='wood';
      draw.push({d:p.depth-.3,paint(ctx){
        ctx.save();ctx.translate(p.x,p.y);
        ctx.scale(m.r*p.scale,m.r*p.scale*Math.max(.09,Math.min(1,(cam.y-m.y)/p.depth)));
        const g=ctx.createRadialGradient(0,0,0,0,0,1);
        g.addColorStop(0,'#17130f');g.addColorStop(.62,wood?'#241b14':'#382b21bd');
        g.addColorStop(.82,wood?'#8e6744':'#c4a87ca8');g.addColorStop(1,'#85674400');
        ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }});
    }
    for(const g of state.grenades??[]){
      if(!cam.quiet)for(const p of g.tail??[]){
        const fade=1-(state.time-p.at)/.26;
        if(fade>0)cloud(p.x,p.y+.06,p.z,.13,.13,'255,208,135',fade*.73);
      }
      const p=to(g.x,g.y+.05,g.z);
      if(p&&p.depth>.5)draw.push({d:p.depth,paint(ctx){
        const r=Math.max(1.9,.085*p.scale);
        ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);
        ctx.fillStyle='#384236';ctx.fill();ctx.strokeStyle='#f6cc7d';ctx.lineWidth=1;ctx.stroke();
      }});
    }
    // Share the WebGL cue clock for both local and ambient effects.
    const cues=sceneBeats(state).live;
    for(let i=0;i<cues.length+(state.blasts?.length??0);i++){
      const b=i<cues.length?cues[i]:state.blasts[i-cues.length];
      const {x,y,z,water,at}=b,a=state.time-at,size=b.size??(b.heavy?1.6:1);
      const life=water?1.9:4;
      if(a<0||a>=life)continue;
      const fade=Math.min(1,a*12)*(1-a/life),spread=Math.min(1,a*2.8)*size;
      for(let i=0;i<4;i++){
        const side=Math.sin(at+i*2.4),h=size*(water?
          Math.max(.12,a*(11+side-7*a)):.2+(3.5+side)*Math.min(1,a*1.9)+a*.86);
        cloud(x+side*spread*(.75+.44*a)+a*a*.15,y+.51*h,z+.36*Math.cos(at+i),
          .24+spread*(water?.41:.76)+.53*a,.68*h,water?'211,229,232':'73,65,56',.85*fade);
      }
      if(i>=cues.length&&a<1.18){
        cloud(x,y+.18,z,spread*(4.1+a),.36+a*.84,water?'226,242,255':'180,152,116',.76*(1-a/1.18));
      }
      if(!water&&!cam.quiet&&a<.45)
        cloud(x,y+.72*size,z-.53,(1.5+3*a)*size,(1+3*a)*size,'255,160,61',1-a/.45);
    }
    const mark=state.scenery;
    if(mark&&!cam.quiet&&state.time-mark.at<.52){
      const u=(state.time-mark.at)/.52,water=mark.material==='water';
      const lift=(water?.39:.18)*Math.sin(u*Math.PI);
      cloud(mark.x+u*.11,mark.y+lift,mark.z,.08+.2*u,.09+lift,
        water?'220,235,238':mark.material==='stone'?'175,169,161':'172,151,117',.69*(1-u));
    }
    if(state.phase==='boat')for(const {at,x,z} of splashes){
      const age=state.time-at;
      if(age<=0||age>1.8)continue;
      const height=Math.max(.5,age*(12-7*age));
      cloud(x,height*.45,z,.8+age,height,'218,237,247',.95*(1-age/1.8));
    }
    if(state.convoy){
      buoys.forEach((b,i)=>{
        item(b.x,.85,b.z,1,1.7,1,'#465763');
        item(b.x,1.96,b.z,.78,.72,.78,i?'#ffbc53':'#56d9ff');
      });
      if(state.convoy.index>0)item(18.45,2.23,reel.z,1.1,1.2,1.1,'#957356');
      const l=state.convoy.cable*20;
      if(l>0)item(18.45,1.71,reel.z+l/2,.1,.1,l,'#202527');
    }
    if(state.convoy)for(let i=0;i<=state.convoy.index;i++){
      const boat=vessel(state,i),mark='#'+passages[i].color.toString(16);
      item(boat.x,.62,boat.z,3.7,1.3,8.5,'#596764');
      item(boat.x-.7,1.8,boat.z-2,.1,3,.1,'#625440');
      if(i===2&&!state.classicHarbor&&!state.drillStart){
        // Draw the stripes and cloth as one depth-sorted item. Separate
        // boxes can sort behind the flag when seen obliquely from the pier.
        const fabric=(left,right,h)=>[
          to(boat.x-left,2.7+h,boat.z-2),to(boat.x-right,2.7+h,boat.z-2),
          to(boat.x-right,2.7-h,boat.z-2),to(boat.x-left,2.7-h,boat.z-2)
        ];
        const cloth=fabric(.7,3.1,.55);
        if(cloth.every(Boolean))draw.push({d:cloth[0].depth,paint(){
          shape(cloth,'#edc274');
          for(const [a,b] of [[.89,1.24],[1.43,1.79],[1.98,2.91]])shape(fabric(a,b,.18),'#162934');
        }});
      }else item(boat.x-1.1,2.9,boat.z-2,.95,.55,.1,mark);
      if(i===state.convoy.index){const l=activeLamp(state.convoy);item(21.85,2.55,l.lightZ,.23,1.8,.23,'#'+l.color.toString(16));}
    }
    draw.sort((a,b)=>b.d-a.d);
    for(const f of draw){if(f.paint)f.paint(c);else shape(f.p,tint(f.color,f.light,f.d));}
    if(['wall','gate','head','quay','convoy'].includes(state.phase)&&!state.recover&&prop.naturalWidth){
      const k=state.kit,age=state.time-state.flashAt;
      const {kick,load,adjust,sway,bob}=handMotion(state,cam.quiet);
      const x=w/2+h*(.195-.16*state.aim+sway-.03*load+.02*adjust);
      const y=h*(.475-kick*.045+.15*load-.036*adjust-bob);
      c.save();c.filter=k.id==='swift'?'hue-rotate(48deg)':k.id==='frost'?'grayscale(.8) brightness(1.15)':'none';
      c.translate(x,y);c.rotate(load*.23-.04*kick);c.drawImage(prop,0,0,h*.805*k.length,h*.525);c.restore();
      if(age<.32)canvasFlash(c,x+h*.012,y+h*.19,h*.084*k.length,age,state.shots,'#'+k.color.toString(16).padStart(6,'0'),cam.quiet);
    }
    if(state.night){c.fillStyle=state.time-state.flareAt<7?'rgba(24,33,50,.29)':'rgba(17,29,59,.56)';c.fillRect(0,0,w,h);}
    if(state.phase==='boat'){
      const f=c.createLinearGradient(0,h*.82,0,h);
      f.addColorStop(0,'#333e3b00');f.addColorStop(1,'#132826bc');c.fillStyle=f;c.fillRect(0,h*.82,w,h*.18);
    }
  }
  return {canvas,resize,render,dispose(){canvas.remove();}};
}
