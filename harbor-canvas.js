import {steps} from './footing.js';
import {pier,structures,mooringPosts,gateZ,deckHeight,wire,wireSections} from './harbor-layout.js';
import {ground,beachSurface,project} from './mission.js';
import {ease} from './crossing.js';
import {defenders} from './garrison.js';

export function appendHarbor(camera,state,w,h,draw,box){
  const pt=(v)=>project({x:v[0],y:v[1],z:v[2]},camera,w,h);
  function face(points,color){
    const pixels=points.map(pt);if(pixels.some(p=>!p))return;
    draw.push({d:pixels.reduce((s,p)=>s+p.depth,0)/pixels.length,paint(c){
      c.fillStyle=color;c.beginPath();pixels.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fill();
    }});
  }
  function line(a,b,r,color){
    const p=pt(a),q=pt(b);if(!p||!q)return;
    draw.push({d:(p.depth+q.depth)*.5,paint(c){c.strokeStyle=color;c.lineWidth=Math.max(.7,r*(p.scale+q.scale)*.5);
      c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke();}});
  }
  const x=pier.x,D=pier.height;
  let n=0;
  for(let z=pier.head;z<pier.land-.01;z+=.52){
    const a=z,b=Math.min(pier.land,z+.52),half=(z<pier.throat?pier.headWidth:pier.width)/2;
    const ya=deckHeight(x,a)??0,yb=deckHeight(x,b)??0;
    const shade=['#716854','#827762','#766a57','#80745e','#756956'][n++%5];
    for(const side of [-1,1]){const edge=x+half*side;
      face([[x,ya,a],[edge,ya,a],[edge,yb,b],[x,yb,b]],shade);
      face([[edge,ya,a],[edge,yb,b],[edge,yb-.27,b],[edge,ya-.27,a]],'#514b3e');
    }
  }
  const prev=new Map();
  for(const p of mooringPosts){
    line([p.x,-.65,p.z],[p.x,D+.76,p.z],.28,'#595747');
    if(prev.has(p.side)){
      const a=prev.get(p.side),mid=[(p.x+a[0])/2,D+.42,(p.z+a[2])/2];
      line(a,mid,.065,'#a09274');line(mid,[p.x,D+.7,p.z],.065,'#a09274');
    }
    prev.set(p.side,[p.x,D+.7,p.z]);
  }
  for(const s of structures){
    const y=beachSurface(s.x,s.z);box(s.x,y+s.h*.5,s.z,s.w,s.h,s.d,s.kind==='hut'?'#586865':'#797c70');
    if(['casemate','hut','caisson'].includes(s.kind)){
      box(s.x,y+s.h+.13,s.z,s.w+.44,.28,s.d+.37,'#666b62');
      box(s.x,y+s.h*.75,s.z-s.d/2-.04,s.w*.71,.41,.13,'#303733');
    }
  }
  const cx=26.9,cz=-15.5;
  for(const dx of [-1,1])for(const dz of [-1,1]){
    const a=[cx+dx*1.18,D,cz+dz],b=[cx+dx*.65,8.3,cz+dz*.63];
    line(a,b,.20,'#675c48');line(a,[cx-dx*.65,8.2,cz+dz*.63],.10,'#595748');
    line(b,[20.1,12,-17.9],.18,'#72644e');
  }
  box(cx,8.2,cz,2.4,.91,2.16,'#586766');line([20.1,12,-17.9],[20.1,5.45,-17.9],.047,'#434944');
  const lift=ease((state.time-state.gateAt)/1.5)*2.62;
  for(const side of [-1,1])line([x+side*2.72,D,gateZ],[x+side*2.72,D+3.5,gateZ],.2,'#434e4b');
  for(const y of [.22,1.45])line([x-2.65,D+y+lift,gateZ],[x+2.65,D+y+lift,gateZ],.12,'#75664e');
  for(let i=-4;i<=4;i++)line([x+i*.585,D+lift+.12,gateZ],[x+i*.585,D+lift+1.68,gateZ],.08,'#75664e');
  const poleX=11.5,poleZ=46,poleY=beachSurface(poleX,poleZ);
  line([poleX,poleY,poleZ],[poleX,poleY+5.03,poleZ],.115,'#626b64');
  const raised=Number.isFinite(state.retreatAt)?.58+.42*ease((state.time-state.retreatAt)/2.9):state.phase==='head'?state.control*.58:0;
  if(raised>.01){
    const y=poleY+.67+4.19*raised;
    for(let i=0;i<13;i++){
      const top=y-i*.106,end=top+.12*Math.sin(state.time*3.9+i*.09);
      face([[poleX,top,poleZ],[poleX-2.5,end,poleZ+.34],[poleX-2.5,end-.106,poleZ+.34],[poleX,top-.106,poleZ]],i%2?'#d5cdb6':'#914d43');
    }
    face([[poleX,y,poleZ-.02],[poleX-1,y+.01,poleZ+.09],[poleX-1,y-.59,poleZ+.09],[poleX,y-.62,poleZ-.02]],'#405665');
  }
  for(const {from,to,opens} of wireSections){
    const drop=opens?1.6*ease((state.time-state.gateAt)/.35):0;
    if(drop>=1.6)continue;
    const steps=Math.ceil((to-from)/.165);
    let prev;
    for(let i=0;i<=steps;i++){
      const x=from+(to-from)*i/steps;
      const point=[x,beachSurface(x,wire.z)+.68+.43*Math.sin(i*1.7)-drop,wire.z+wire.depth/2*Math.cos(i*1.7)];
      if(prev)line(prev,point,.025,'#515048');
      prev=point;
    }
  }
  defenders(state).forEach((a,i)=>{
    const feet=a.strip||a.settling?steps(a):null;
    if(!a.visible)return;
    const q=(1-a.fall*.76)*(1-.24*a.crouch),y=a.y,step=Math.sin(state.time*7+i)*a.pace;
    const x=a.x+a.fall*.4,z=a.z;
    if(a.bunker){
      box(x,y+.55,z,.78,1.1,.48,'#777970');
    }
    box(x,y+q*1.02,z,.48,.70*q,.30,'#56615c');
    box(x,y+q*1.52,z,.32,.27*q,.31,'#555c55');
    const c=Math.cos(a.yaw),sn=Math.sin(a.yaw),carry=1-a.raised;
    const point=(d,h)=>[x+sn*d,y+q*(h-carry*d*.46),z+c*d];
    if(a.gun){
      line(point(.10,1.27),point(1.46,1.27),.095,'#333a39');
      line(point(.56,1.27),point(.56,1.09),.16,'#404439');
    }else if(!a.bunker)line(point(.13,1.27),point(1.04,1.27),.075,'#3e3830');
    for(const side of [-1,1]){
      const boot=side<0?feet?.left:feet?.right;
      if(!a.bunker){
        const fx=(boot?.x??x)-side*c*.16,fz=(boot?.z??z)+side*sn*.16;
        const end=boot?[fx,beachSurface(fx,fz)+.08+boot.lift,fz]:[fx,y+.08,fz+side*step*.35];
        line([x-side*c*.14,y+q*.78,z+side*sn*.14],end,.16,'#505851');
      }
      line([x-c*side*.21,y+q*1.24,z+sn*side*.21],point(side<0?.32:.58,1.25),.13,'#62695e');
    }
  });
  for(const p of state.projectiles.concat(state.coverFire)){
    const u=(state.time-p.at)/p.duration;if(u>1)continue;
    const point=t=>['x','y','z'].map(k=>p.origin[k]+t*(p.end[k]-p.origin[k]));
    const ally=p.k!=null;
    line(point(Math.max(0,u-(ally?.25:.12))),point(u),.035,ally?'#fff5c5':'#ffdda3');
    const age=state.time-p.at,spot=age<.18&&pt(point(0));
    if(spot)draw.push({d:spot.depth-.02,paint(c){
      canvasFlash(c,spot.x,spot.y,Math.max(3,spot.scale*(p.burst?.56:.35)),age,p.at,ally?'#ffce78':'#ff994d',state.reducedMotion);
    }});
  }
}

export function canvasFlash(c,x,y,r,age,seed,color,quiet){
  if(age<0||age>=.32)return;
  c.save();c.translate(x,y);
  if(quiet)r*=.48;
  if(age<.112){
    const g=c.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,'#fff9e4');g.addColorStop(.34,color+'ad');g.addColorStop(1,color+'00');
    c.globalAlpha=(1-(age/.112)**2)*(quiet?.4:1);c.fillStyle=g;
    c.fillRect(-r,-r,r*2,r*2);
  }
  if(!quiet&&age<.18){
    const t=age/.18;
    c.lineWidth=Math.min(2,Math.max(.75,r*.045));c.strokeStyle='#ffe3ad';
    c.globalAlpha=(1-t)**1.5;c.beginPath();
    for(let i=0;i<10;i++){
      const a=i*2.4+seed*2.41,d=r*(.65+.35*Math.cos(i*4.6))*(.62+1.16*t);
      const dx=d*Math.cos(a),dy=d*Math.sin(a);
      c.moveTo(dx*(.38+t*.58),dy*(.38+t*.58));c.lineTo(dx,dy);
    }
    c.stroke();
  }
  if(!quiet&&age>.03){
    const u=(age-.03)/.29;
    c.globalAlpha=.15*Math.sin(Math.PI*u);c.fillStyle='#e1ded1';
    c.beginPath();c.arc(r*u*.23,-r*u*.8,r*(.25+.47*u),0,2*Math.PI);c.fill();
  }
  c.restore();
}
