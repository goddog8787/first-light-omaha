import {hitZones,beachSurface,walkingSurface,objective,leadLaunch,clearPath,shoreCount,ridgeCount,shoreGoal,ridgeGoal,onObjective} from '../../mission.js'
import {soldier} from '../../battlefield.js'
export function drive(s){
 if(['won','done'].includes(s.phase))return {x:0,z:0,yaw:0,pitch:-.03};
 let t=s.time,p=objective(s),c=s.convoy,phase=s.phase,o={x:0,z:0,yaw:0,pitch:-.035};
 const look=(x,z,y)=>{o.yaw=Math.atan2(x-s.x,z-s.z);o.pitch=y==null?-.045:Math.atan2(y-((s.physicalY??walkingSurface(s.x,s.z))+1.66-.54*s.crouch),Math.hypot(x-s.x,z-s.z))}
 const go=(x,z,k=.72)=>{look(x,z);if(Math.hypot(x-s.x,z-s.z)>.37){o.x=k*Math.sin(o.yaw);o.z=k*Math.cos(o.yaw)}};
 const fight=(a,b)=>{
 let d=Infinity,tgt;
 for(let i=a;i<b;i++){
 if(isFinite(s.defeated[i]))continue;
 const q=soldier(s,i,beachSurface),y=hitZones(q,i).split-.23,h=Math.hypot(q.x-s.x,q.z-s.z)
 if(!q.visible||h>d||!clearPath(s,{x:s.x,y:(s.physicalY??walkingSurface(s.x,s.z))+1.66,z:s.z},{x:q.x,y,z:q.z}))continue;
 d=h;tgt=[q.x,q.drawZ,y]}
 if(tgt){look(...tgt);o.aim=true;o.fire=t-s.flashAt>.57;o.steady=true}
 return !!tgt}
 if(phase==='boat'){if(t>3&&t<9){const q=leadLaunch(s);look(q.x,q.z,q.y);o.act=t>5&&!s.leadReplied}else o.yaw=-.1}
 if(phase==='wall'){
 if(!s.waypoint){if(t>25)go(p.x,p.z)}
 else if(t<34){fight(0,12)}
 else if(s.waypoint===1)go(p.x,p.z)
 else if(shoreCount(s)<shoreGoal(s)||t<40){fight(0,12);o.crouch=true}else go(p.x,p.z)}
 if(phase==='gate'){
 if(s.z<21)go(-3,22,.58)
 else if(!onObjective(s))go(p.x,p.z,.55)
 else {o.act=t>=52;o.steady=true;o.crouch=true;look(3.6,33)}}
 if(phase==='head'){
 if(s.z<33)go(3.6,35)
 else if(ridgeCount(s)<ridgeGoal(s)&&fight(12,18)){}
 else go(p.x,p.z)}
 if(phase==='quay'){
 if(s.z>34&&s.x>4.5)go(3.6,35)
 else if(s.z>29.5)go(3.6,29)
 else if(s.x<19.5)go(20,28)
 else go(20,p.z)}
 if(c){
 if(c.task==='guard'){if(!fight(18,24))go(20,6)}
 else if(p.radius){go(p.x,p.z);if(onObjective(s)){o.act=true;look(p.x,p.z+Math.sign(p.z-s.z)*.1)}}
 else{look(p.x,p.z,p.y);o.act=true}
 }
 return o
}
