import {bankPoint,tideLine,flotsam} from './littoral.js';
import {beachSurface,project} from './mission.js';

const textures=new Map(),size=128,mask=size-1;
function texture(file){
  if(textures.has(file))return textures.get(file);
  const result={image:new Image(),pixels:null};textures.set(file,result);
  result.image.crossOrigin='anonymous';
  result.image.onload=()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(result.image,0,0,size,size);
    result.pixels=c.getImageData(0,0,size,size).data;
  };
  result.image.src=new URL('./assets/'+file,import.meta.url);return result;
}
function uv(x,y){return ((((Math.floor(y)&mask)*size)+(Math.floor(x)&mask))*4);}
const sat=value=>Math.min(1,Math.max(0,value));

export function canvasCoast(){
  const sky=texture('cloudbank.webp'),sand=texture('strand.webp'),noise=texture('ripple.webp'),bluff=texture('bluff.webp');
  const floor=document.createElement('canvas'),fc=floor.getContext('2d',{alpha:false});
  let frame,previous=null,previousTime=-1;
  function background(c,cam,w,h,time){
    const width=Math.min(346,Math.max(200,Math.round(w*.36))),height=Math.max(100,Math.round(width*h/w));
    const key=[cam.x,cam.z,cam.y,cam.pitch,cam.yaw,w,h].join('/');
    if(previous!==null&&time>=previousTime&&time-previousTime<(previous===key?1/24:1/34)&&floor.width===width&&floor.height===height){c.drawImage(floor,0,0,w,h);return;}
    previous=key;previousTime=time;
    if(floor.width!==width||floor.height!==height||!frame){floor.width=width;floor.height=height;frame=fc.createImageData(width,height);}
    const px=frame.data,skyPix=sky.pixels,sandPix=sand.pixels,field=noise.pixels;
    const cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch),cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw);
    const focal=height*.5/Math.tan(cam.fov*Math.PI/360);
    let i=0;
    for(let y=0;y<height;y++){
      const dy=(height/2-y)/focal,up=sp+dy*cp,forward=cp-dy*sp;
      const distance=up<-.001?Math.min(800,Math.max(.35,cam.y-(cam.z<-2?.07:beachSurface(cam.x,cam.z)))/-up):Infinity;
      for(let x=0;x<width;x++,i+=4){
        const side=(x-width/2)/focal,dx=sy*forward+cy*side,dz=cy*forward-sy*side;
        const inv=1/Math.sqrt(dx*dx+dz*dz+up*up);
        const sx=dx*inv,sz=dz*inv,alt=Math.abs(up*inv);
        const skyIdx=uv(64+sx*65/(alt+.52),52+sz*50/(alt+.55));
        const facing=Math.max(0,-sx*.56+alt*.32-sz*.765);const shine=Math.pow(facing,17);
        let r=(skyPix?.[skyIdx]??167)+shine*55,g=(skyPix?.[skyIdx+1]??189)+shine*43,b=(skyPix?.[skyIdx+2]??193)+shine*30;
        if(up<-.001){
          const wx=cam.x+dx*distance,wz=cam.z+dz*distance;
          const d=tideLine(wx)-wz,ni=uv(wx*4.5+time*1.3,wz*5.1-time*2.1);
          const ripple=(field?.[ni]??125)/255,runup=Math.sin(wx*.07+time*.82)*1.43+ripple*2.;
          if(d+runup>0){
            const fi=uv(wx*19-time*2.6,wz*27+time*3.1);
            const nx=((field?.[fi+1]??128)-128)*.0021;
            const phase=wz*.76+Math.sin(wx*.12)*.95+ripple*1.8-time*1.45;
            const nz=Math.cos(phase)*.115+((field?.[fi+2]??128)-128)*.0021;
            const reflection=.17+.7*Math.pow(1-alt,3);
            const spec=Math.pow(Math.max(0,(-sx*.56+alt*.32-sz*.765)+nx*.45+nz*.56),38);
            const foam=sat(((.5+.5*Math.sin(phase))**4*(d<28?.65:.28)+ripple*.55+Math.max(0,1-Math.abs(d+runup-.5))*.7-.55)*3);
            r=52+(r-52)*reflection+100*spec;g=89+(g-89)*reflection+83*spec;b=94+(b-94)*reflection+61*spec;
            r+=(228-r)*foam*.9;g+=(234-g)*foam*.9;b+=(229-b)*foam*.9;
          }else{
            const si=uv(wx*14,wz*14),basin=(field?.[uv(wx*2.3,wz*2.3)]??124)/255;
            const wet=Math.max(sat(1+d/15),sat((basin-.52)*5)*sat((75-wz)/43));
            const glimmer=wet*(.08+.42*(1-alt)**3);
            r=(sandPix?.[si]??147)*(1-.41*wet)*(1-glimmer)+r*glimmer;
            g=(sandPix?.[si+1]??129)*(1-.35*wet)*(1-glimmer)+g*glimmer;
            b=(sandPix?.[si+2]??107)*(1-.30*wet)*(1-glimmer)+b*glimmer;
            const fine=((field?.[uv(wx*64,wz*64)]??128)-128)*.068*(1-wet)*sat(1-distance/15);
            r+=fine;g+=fine;b+=fine;
          }
          const fog=sat((distance-75)/500)*.84;r+=(182-r)*fog;g+=(192-g)*fog;b+=(195-b)*fog;
        }
        px[i]=r;px[i+1]=g;px[i+2]=b;px[i+3]=255;
      }
    }
    fc.putImageData(frame,0,0);c.drawImage(floor,0,0,w,h);
  }
  function cliffs(c,cam,w,h){
    if(!bluff.pixels)return;
    // Vertical slices share a textured sloping face and meet at the same projected edges.
    const img=bluff.image;
    for(let x=-286;x<286;x+=2){
      const base=bankPoint(x,0),adj=bankPoint(x+2,0);
      const a=project(base,cam,w,h),b=project(adj,cam,w,h);
      const t=project(bankPoint(x,1),cam,w,h),e=project(bankPoint(x+2,1),cam,w,h);
      if(!a||!b||!t||!e||Math.max(a.x,b.x,t.x,e.x)<0||Math.min(a.x,b.x,t.x,e.x)>w)continue;
      const sx=Math.min(base.u,adj.u)*img.width,sw=Math.max(1,Math.abs(base.u-adj.u)*img.width);
      c.save();c.beginPath();c.moveTo(t.x,t.y);c.lineTo(e.x+.5,e.y);c.lineTo(b.x+.5,b.y);c.lineTo(a.x,a.y);c.closePath();c.clip();
      const lo=Math.min(a.x,b.x,t.x,e.x),hi=Math.max(a.x,b.x,t.x,e.x);
      c.drawImage(img,Math.min(img.width-1,sx),0,Math.min(img.width-sx,sw),img.height,lo,Math.min(t.y,e.y),hi-lo+1,Math.max(a.y,b.y)-Math.min(t.y,e.y)+1);
      c.restore();
    }
  }
  function append(cam,w,h,draw){
    for(const p of flotsam){
      const at={x:p.x,y:beachSurface(p.x,p.z),z:p.z};
      const base=project(at,cam,w,h);
      if(!base||base.depth<.7||base.x< -w*.2||base.x>w*1.2)continue;
      const size=base.scale*p.scale;
      draw.push({d:base.depth,paint(c){
        c.save();c.translate(base.x,base.y);c.scale(size,size);
        c.fillStyle='rgba(34,32,28,.28)';c.beginPath();c.ellipse(.28,.04,1.00,.16,-.1,0,2*Math.PI);c.fill();
        const fog=sat((base.depth-25)/200);c.globalAlpha=1-fog*.62;
        if(p.kind==='iron'||p.kind==='Steel'||p.kind==='Debris'){
          if(p.kind==='Debris'){
            c.strokeStyle='#514035';c.lineWidth=.023;
            for(let k=0;k<7;k++){
              c.beginPath();c.ellipse(.13+k*.20,-.38,.23,.38,.27,0,2*Math.PI);c.stroke();
            }
          }
          for(let j=0;j<3;j++){
            const angle=p.yaw+j*2.094;const dx=Math.cos(angle)*.76,dz=Math.sin(angle)*.16;
            c.strokeStyle=j===1?'#3f3630':'#645246';c.lineWidth=.13;
            c.beginPath();c.moveTo(-dx,-.04-dz);c.lineTo(dx,-1.48+dz);c.stroke();
            c.lineWidth=.025;c.strokeStyle='#a08b76';c.stroke();
          }
        }else if(p.kind==='post'){
          c.strokeStyle='#524437';c.lineWidth=.18;c.beginPath();c.moveTo(0,0);c.lineTo(.38,-1.45);c.stroke();
        }else{
          const half=.55;
          c.fillStyle='#766c5b';c.beginPath();c.moveTo(-half,0);c.lineTo(-.13,-1.16);c.lineTo(.22,-1.14);c.lineTo(half,.02);c.fill();
          c.fillStyle='#554f44';c.beginPath();c.moveTo(.22,-1.14);c.lineTo(half,.02);c.lineTo(.17,.03);c.fill();
        }
        c.restore();
      }});
    }
  }
  return {background,cliffs,append};
}
