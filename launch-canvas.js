import {boardingImage} from './opening.js';
import {deckY,hinge,rampLength,rampPose,fleet,boatPose,deckPoint,passengers,passengerPose,passengerFoot,collapseTime,ease} from './crossing.js';
import {squadAdvance} from './garrison.js';
import {project,beachSurface} from './mission.js';

export function appendLaunches(cam,state,w,h,draw){
  const portraits=boardingImage('crew-views.webp');
  const boards=boardingImage('hull-plywood.webp'),deck=boardingImage('wet-deck.webp');
  for(const boat of fleet){
    const p=boatPose(boat,state.time,state);
    const to=(x,y,z)=>project(deckPoint(p,x,y,z),cam,w,h);
    function plank(points,color,image){
      const v=points.map(([x,y,z])=>to(x,y,z));if(v.some(a=>!a))return;
      draw.push({d:v.reduce((sum,a)=>sum+a.depth,0)/v.length,paint(c){
        c.fillStyle=color;c.beginPath();v.forEach((a,i)=>i?c.lineTo(a.x,a.y):c.moveTo(a.x,a.y));c.closePath();c.fill();
        if(!image?.complete||!image.naturalWidth||v[0].depth>24)return;
        // Map both triangles to the same board, including the opening ramp.
        for(const [a,b,d] of [[0,1,3],[2,3,1]]){
          const p=v[a],r=v[b],t=v[d];
          c.save();c.beginPath();c.moveTo(p.x,p.y);c.lineTo(r.x,r.y);c.lineTo(t.x,t.y);c.closePath();c.clip();
          c.transform(t.x-p.x,t.y-p.y,r.x-p.x,r.y-p.y,p.x,p.y);
          if(a===2){c.translate(1,1);c.scale(-1,-1);}
          c.globalAlpha=.78;c.drawImage(image,0,0,1,1);c.restore();
        }
      }});
    }
    for(const side of [-1,1]){
      for(let i=0;i<7;i++){
        const z=-4.49+i*1.28,end=z+1.28,x=side*(1.93-.15*Math.pow(Math.abs(z)/4.5,3));
        for(let j=0;j<4;j++){
          const low=-.22+j*.32,top=low+.33;
          plank([[x,low,z],[x,top,z],[x,top,end],[x,low,end]],['#535c56','#626b65','#737b71','#7d857b'][j],boat.id===0?boards:null);
        }
        plank([[x-.033,1.07,z],[x+.045,1.07,z],[x+.045,1.07,end],[x-.033,1.07,end]],'#9f9b88');
      }
    }
    for(let i=0;i<8;i++){
      const z=-4.53+i*1.1;
      plank([[-1.8,deckY,z],[-1.8,deckY,z+1.1],[1.8,deckY,z+1.1],[1.8,deckY,z]],i%2?'#74614e':'#806d58',deck);
    }
    const {angle,stretch}=rampPose(boat.id,state.time);
    const rz=hinge+Math.sin(angle)*rampLength*stretch,ry=deckY+Math.cos(angle)*rampLength*stretch;
    const gate=(x,f)=>[x,deckY+(ry-deckY)*f,4.44+(rz-4.44)*f];
    plank([gate(-1.7,0),gate(-1.7,1),gate(1.7,1),gate(1.7,0)],'#69726c',boards);
    for(const x of [-1.55,0,1.55])
      plank([gate(x-.05,0),gate(x-.05,1),gate(x+.05,1),gate(x+.05,0)],'#424f50');
    passengers.forEach((seat,i)=>{
      const occupant=passengerPose(boat.id,i,state.time);
      const xyz=deckPoint(p,occupant.x,passengerFoot(p,occupant,beachSurface),occupant.z);
      const march=Number.isFinite(collapseTime(boat.id,i))?null:squadAdvance(state,boat.id,i,xyz);
      const base=project(march??xyz,cam,w,h);
      if(!base||base.depth<.48||base.x< -150||base.x>w+150)return;
      // Match the WebGL opening. Keep the port file below the sightline
      // until the player boat nears shore, even before portraits decode.
      const low=boat.id===0&&occupant.x<0&&state.time<14?.96*(1-ease((state.time-10)/4)):0;
      const crouch=Math.max(low,march?.crouch??occupant.crouch);
      const height=base.scale*occupant.height*(1-.22*crouch),width=base.scale*occupant.height*.51;
      const a=march??xyz,viewAngle=(march?.yaw??p.yaw+occupant.turn)-Math.atan2(cam.x-a.x,cam.z-a.z);
      const idx=(Math.round(viewAngle*8/Math.PI)+32)%16;
      draw.push({d:base.depth,paint(c){
        c.save();c.translate(base.x,base.y-base.scale*(march?.restLift??.18)*(march?.fall??0));c.rotate(march?march.roll+.05*march.pace*Math.sin(march.phase):occupant.lean);
        if(portraits.naturalWidth)c.drawImage(portraits,idx%4*portraits.naturalWidth/4,Math.floor(idx/4)*portraits.naturalHeight/4,portraits.naturalWidth/4,portraits.naturalHeight/4,-width*.56,-height*1.04,width*1.12,height*1.075);
        else{c.fillStyle='#585c46';c.fillRect(-width*.33,-height*.79,width*.66,height*.79);c.beginPath();c.arc(0,-height*.84,width*.23,0,Math.PI*2);c.fill();}
        c.restore();
      }});
    });
  }
}
