function screenRates(rate,angle,corrected){
  const radians=angle*Math.PI/180;
  const c=Math.cos(radians),s=Math.sin(radians);
  const horizontal=rate.gamma*c+rate.beta*s;
  const vertical=rate.beta*c-rate.gamma*s;
  return corrected?[vertical,horizontal]:[horizontal,vertical];
}

export function createGyro({active,apply,status,corrected}){
  let connected=false,watching=false,last=0,lastAngle=null,probe;
  function sample(event){
    const rate=event.rotationRate;
    if(!rate||![rate.beta,rate.gamma].every(Number.isFinite))return;
    if(!connected){connected=true;clearTimeout(probe);status('gyroLive');}
    const angle=screen.orientation?.angle??window.orientation??0;
    const now=performance.now(),elapsed=last&&lastAngle===angle?(now-last)/1000:0;
    last=now;lastAngle=angle;
    if(!active()||elapsed<=0||elapsed>.14)return;
    const [horizontal,vertical]=screenRates(rate,angle,corrected());
    const dead=n=>Math.sign(n)*Math.max(0,Math.abs(n)-.85);
    const radians=Math.min(elapsed,.055)*Math.PI/180;
    apply(dead(horizontal)*radians,dead(vertical)*radians);
  }
  function stop(){
    if(watching)window.removeEventListener('devicemotion',sample);
    watching=false;connected=false;last=0;lastAngle=null;clearTimeout(probe);
  }
  async function enable({gesture=false}={}){
    if(watching)return 'ok';
    const api=window.DeviceMotionEvent;
    if(!api||!isSecureContext){status('gyroMissing');return 'unavailable';}
    if(typeof api.requestPermission==='function'){
      if(!gesture){status('gyroIdle');return 'gesture';}
      try{
        if(await api.requestPermission()!=='granted'){status('gyroDenied');return 'denied';}
      }catch{status('gyroDenied');return 'denied';}
    }
    watching=true;status('gyroIdle');
    window.addEventListener('devicemotion',sample,{passive:true});
    probe=setTimeout(()=>{if(!connected)status('gyroUnknown');},3500);
    return 'ok';
  }
  return {enable,stop};
}
