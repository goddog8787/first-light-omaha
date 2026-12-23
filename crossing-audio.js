import {nearbyStep} from './garrison.js';
import {flight,horizon} from './airspace.js';
import {approachCues} from './crossing.js';

export function crossingAudio(ctx,noise){
  const mix=ctx.createGain(),ear=ctx.createBiquadFilter();
  mix.gain.value=0;ear.type='lowpass';ear.frequency.value=17000;ear.Q.value=.24;
  const master=ctx.createDynamicsCompressor();
  master.threshold.value=-13;master.knee.value=12;master.ratio.value=5;
  master.attack.value=.005;master.release.value=.17;
  mix.connect(ear).connect(master).connect(ctx.destination);
  const ringing=ctx.createOscillator(),ringVolume=ctx.createGain();
  ringing.frequency.value=1920;ringVolume.gain.value=0;
  ringing.connect(ringVolume).connect(master);ringing.start();
  let foot=0,breath=0,lastCue=-1,landAt=-10;
  // Air, gravel, water and distant rumble. Reuse the noise buffer throughout.
  function texture(when,pan,duration,f0,f1,volume,width=.64,attack=.008){
    const source=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),env=ctx.createGain();
    const lr=ctx.createStereoPanner?.()??ctx.createGain();
    if(lr.pan)lr.pan.value=Math.max(-1,Math.min(1,pan));
    bp.type='bandpass';bp.Q.value=width;
    bp.frequency.setValueAtTime(f0,when);bp.frequency.exponentialRampToValueAtTime(f1,when+duration);
    env.gain.setValueAtTime(.00001,when);
    env.gain.exponentialRampToValueAtTime(Math.max(.0001,volume),when+attack);
    env.gain.exponentialRampToValueAtTime(.00001,when+duration);
    source.buffer=noise;source.loop=true;source.connect(bp).connect(env).connect(lr).connect(mix);
    source.start(when,Math.abs(Math.sin(when*27.1))*.74);source.stop(when+duration);
    source.onended=()=>{source.disconnect();env.disconnect();bp.disconnect();lr.disconnect();};
  }
  function impact(now,pan,b){
    // Anchor to the simulation clock, including the fraction of a frame
    // that has already elapsed. A distant flash precedes its sound.
    const near=1/(1+.054*b.distance);
    const when=now+Math.max(0,Math.min(.31,b.distance/340)-b.age);
    const variation=.94+.084*Math.sin(13.9*b.at);
    const volume=Math.min(1.08,(.16+.86*near+.26*b.power)*b.size);
    const edge=b.water?1210:b.gate?3370:2480;
    texture(when,pan,.16,edge*variation*(.36+.64*near),270,.89*volume,.58,.0025);
    texture(when+.012,pan,.92,335*variation,58,1.21*volume,.72,.006);
    ring(when+.014,pan,[[63*variation,.87,.21*volume],[119*variation,.41,.095*volume]]);
    // Reflections arrive on the opposite side, with a quieter low tail.
    texture(when+.089+.091*(1-near),-pan*.69,1.59,729*variation,120,.54*volume,.67,.072);
    texture(when+.29,pan*.38,2.37,245,57,.46*volume,.78,.145);
    if(b.water){
      texture(when+.18,pan,1.15,2320,370,.49*volume,.65,.083);
      texture(when+.54,pan*.83,1.38,1280,440,.36*volume,.54,.22);
    }else if(near>.36){
      for(let j=0;j<4;j++){
        const drift=Math.sin(b.at*19+j*7.81);
        texture(when+.29+.125*j+.06*drift,pan+.38*drift,.11+.026*j,
          (b.gate?2650:1180)+drift*446,240,.12*volume,.83,.007);
      }
    }
  }
  // Pair of detuned propeller harmonics with a filtered air bed. Smooth
  // panning follows the camera even when the player turns during the pass.
  const fly=ctx.createGain(),stereo=ctx.createStereoPanner?.()??ctx.createGain();
  fly.gain.value=0;fly.connect(stereo).connect(mix);
  const voices=[1,1.033,2,2.052,4.019].map((ratio,i)=>{
    const osc=ctx.createOscillator(),v=ctx.createGain();
    osc.type='triangle';v.gain.value=[.48,.41,.29,.21,.13][i];
    osc.connect(v).connect(fly);osc.start();return {osc,ratio};
  });
  const air=ctx.createBufferSource(),airBand=ctx.createBiquadFilter();
  air.buffer=noise;air.loop=true;airBand.type='bandpass';airBand.Q.value=.53;
  air.connect(airBand).connect(fly);air.start();
  let nextFar=0,nextNear=0,nextSea=0,roll=-1;
  function layer(now,t,s,yaw){
    const pan=(x,z)=>Math.sin(Math.atan2(x-s.x,z-s.z)-yaw);
    const plane=flight(t),port=s.phase==='convoy'||s.phase==='quay',end=s.phase==='won'||s.phase==='done';
    if(end){fly.gain.setTargetAtTime(0,now,.08);return;}
    if(plane){
      const x=plane.x-s.x,z=plane.z-s.z,range=Math.hypot(x,z,plane.y);
      const rate=81/(1+(x*plane.vx+z*plane.vz+plane.y*plane.vy)/(range*340));
      if(stereo.pan)stereo.pan.setTargetAtTime(pan(plane.x,plane.z),now,.06);
      for(const {osc,ratio} of voices)osc.frequency.setTargetAtTime(rate*ratio*(1+.004*Math.sin(t*5.1+ratio)),now,.048);
      airBand.frequency.setTargetAtTime(170+28300/range,now,.06);
      fly.gain.setTargetAtTime(Math.min(.21,6.5/range)*Math.min(1,9-Math.abs(plane.u))*(port?.53:1),now,.1);
    }else if(flying)fly.gain.setTargetAtTime(0,now,.12);
    flying=!!plane;
    const h=horizon(t);
    if(h.age>.27&&h.age<.57&&h.n!==roll){
      roll=h.n;
      const p=pan(h.x,h.z),v=port?.45:1;
      texture(now,p,1.99,225,54,.37*v,.51,.036);
      ring(now,p,[[52,1.62,.078*v],[71,1.27,.055*v]]);
      texture(now+.26,-p*.64,2.7,338,85,.21*v,.78,.21);
    }
    if(t>=nextFar){
      const a=Math.sin(17.79*t),b=Math.cos(8.39*t);
      const p=pan(a*42,38+13*b),v=port?.43:1;
      nextFar=t+(port?2.95:1.46)+.61*b;
      const count=2+Math.floor((a+1)*2.45);
      for(let i=0;i<count;i++){
        const at=now+i*(.087+.02*a)+.011*Math.sin(i*3.2);
        texture(at,p,.105,2070+810*b,520,v*(.19+.05*Math.cos(i)),.83,.002);
        texture(at+.009,p,.27,344+93*a,136,.24*v,.93,.004);
      }
      texture(now+.22,-p*.57,.89,920,235,.11*v,.74,.12);
    }
    if(t>=nextSea){
      nextSea=t+1.91+.36*Math.sin(t*7.2);
      const p=pan(12*Math.cos(t),-9);
      const vol=s.phase==='boat'?.18:port?.105:.16/(1+Math.abs(s.z)*.036);
      texture(now,p,2.58,1640,322,vol,.59,.44);
      texture(now+.36,-p,1.61,3900,1180,vol*.49,.88,.17);
    }
    if(t>=nextNear){
      const a=Math.cos(t*11.42),p=.87*Math.sin(t*3.6);
      nextNear=t+1.06+.45*a;
      if(port||s.phase==='boat'){
        // Timber strain, chain links and a shorter reflection off the pier.
        texture(now,p,.87,245,110,.14,4,.082);
        for(let i=0;i<3;i++){
          const at=now+i*.092+.023*Math.sin(i+t);
          ring(Math.max(at,now),p,[[608+49*a,.21,.017],[1432+i*88,.17,.011],[2238,.08,.006]]);
        }
        if(port)texture(now+.14,-p,.48,1760,260,.11,.85,.046);
      }else{
        const near=Math.hypot(s.x+15.35,s.z-10.1);
        if(near<17){
          const p=pan(-15.35,10.1),v=(1-near/17);
          texture(now,p,1.66,530,175,.32*v,.6,.14);
          for(let j=0;j<6;j++)texture(now+j*.103+.03*Math.sin(j),p,.074,3600,1140,v*(.13+.06*Math.sin(j*7)),.73,.002);
        }
        if(a>.22){
          breeze(now,p,'pass');
          texture(now+.18,-p,.23,2240,540,.21,.85,.004);
        }else{
          for(let i=0;i<3;i++)texture(now+.15*i,p,.4,s.z<2?2300:560,177,.17,.68,.038);
        }
      }
    }
  }
  let flying=false,nextBoot=0;
  function field(now,t,onBoat,scene,beats,yaw){
    layer(now,t,scene,yaw);
    const dt=Math.min(.16,Math.max(0,t-last));
    for(const b of beats.live){
      if(b.at<=lastCue||b.age>.28)continue;
      lastCue=b.at;
      const pan=Math.sin(Math.atan2(b.x-scene.x,b.z-scene.z)-yaw);
      impact(now,pan,b);
    }
    if(last>=0&&last<27.35&&t>=27.35&&t<27.7){
      for(const d of [0,.18,.83,1.01]){
        ring(now+d,0,[[64,.33,.092],[118,.135,.047]]);
      }
    }
    const wet=t>23&&t<24.2?Math.sin((t-23)*2.61):0;
    const stunned=Math.max(wet,Math.min(1,beats.shock));
    ear.frequency.setTargetAtTime(16500*Math.pow(.031,stunned),now,.046);
    ringVolume.gain.setTargetAtTime(.009*stunned*stunned,now,.086);
    if(last>=0&&last<18.47&&t>=18.47){
      knock(now,-.43);knock(now+.08,.43);
      texture(now,-.2,1.7,940,162,.34);
    }
    if(last>=0&&last<20.39&&t>=20.39){
      ring(now,.06,[[90,.56,.21],[161,.41,.117],[337,.37,.06]]);
      texture(now,0,1.1,730,79,.56);
    }
    if(!onBoat&&t>=nextBoot&&last>=0){
      const actor=nearbyStep(scene,last);
      if(actor){
        const dx=actor.x-scene.x,dz=actor.z-scene.z,wet=actor.z<.3;
        const side=Math.sin(Math.atan2(dx,dz)-yaw);
        const level=(1-Math.hypot(dx,dz)/10)*actor.pace;
        nextBoot=t+.076;
        texture(now,side,.14,183,74,.19*level,.83,.008);
        texture(now+.017,side,wet?.32:.17,wet?1910:1270,430,level*(wet?.23:.115),.76,.022);
      }
    }
    const gait=scene.bodyMotion;
    const speed=gait?.pace??0;
    if(gait){
      const n=Math.floor(gait.steps),land=gait.landAt>landAt&&t-gait.landAt<.15;
      if(land||n>foot){
        const side=land?0:n%2?.17:-.17,material=gait.surface;
        const level=land?1+.56*gait.weight:.48+.54*speed+.14*speed*(scene.sprint??0);
        const variation=1+.09*Math.sin(n*4.51+t);
        texture(now,side,.23,(material==='wood'?212:142)*variation,74,.37*level);
        if(material==='water'){
          texture(now+.02,side,.47,1820*variation,360,.31*level,.67,.038);
          texture(now+.092,-side,.26,2910,900,.108*level);
        }else if(material==='wood'){
          knock(now,side);
          texture(now+.018,side,.16,795*variation,390,.13*level);
        }else{
          const sand=material==='sand';
          texture(now+.026,side,sand?.31:.22,(sand?1270:1860)*variation,390,.19*level,.82,.028);
        }
        if(!land&&scene.sprint>.3)texture(now+.048,-side,.16,840*variation,440,.069*scene.sprint*speed,.96,.027);
        if(land)texture(now+.035,0,.31,126,54,.46*level);
      }
      foot=n;landAt=gait.landAt;
    }else{foot=0;landAt=-10;}
    const prevBreath=breath;
    breath=gait?gait.breath:breath+dt*.31;
    if(Math.floor(breath)>Math.floor(prevBreath)){
      const level=.041+.047*speed+.038*stunned;
      texture(now,.07,.68,560,1050,level,.98,.17);
      texture(now+.51,-.08,1.01,846,379,level*1.69,.94,.105);
    }
  }
  const engine=ctx.createOscillator(),motor=ctx.createGain(),tone=ctx.createBiquadFilter();
  tone.type='lowpass';tone.frequency.value=175;engine.type='sawtooth';engine.frequency.value=41;
  engine.connect(tone).connect(motor).connect(mix);motor.gain.value=.12;engine.start();
  const wash=ctx.createBufferSource(),wind=ctx.createBiquadFilter(),washLevel=ctx.createGain();
  wash.buffer=noise;wash.loop=true;wind.type='lowpass';wind.frequency.value=680;
  wash.connect(wind).connect(washLevel).connect(mix);washLevel.gain.value=.13;wash.start();
  let last=-1,active=false;
  const knocks=[[.75,-.65],[.98,-.65],[1.93,.86],[2.16,.86]];
  function knock(t,pan){
    const oscillator=ctx.createOscillator(),gain=ctx.createGain();
    const panner=ctx.createStereoPanner?.()??ctx.createGain();
    if(panner.pan)panner.pan.value=pan;
    oscillator.type='triangle';oscillator.frequency.setValueAtTime(pan>0?233:186,t);
    oscillator.frequency.exponentialRampToValueAtTime(74,t+.072);
    gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(pan>0?.13:.22,t+.004);
    gain.gain.exponentialRampToValueAtTime(.001,t+.084);
    oscillator.connect(gain).connect(panner).connect(mix);oscillator.start(t);oscillator.stop(t+.09);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();panner.disconnect();};
  }
  function burst(t,pan=0,count=4,level=.31){
    for(let i=0;i<count;i++){
      const at=t+i*.086,src=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      src.buffer=noise;filter.type='bandpass';filter.frequency.value=890+i*67;filter.Q.value=.72;
      gain.gain.setValueAtTime(.001,at);gain.gain.exponentialRampToValueAtTime(level,at+.009);
      gain.gain.exponentialRampToValueAtTime(.001,at+.095);const position=ctx.createStereoPanner?.()??ctx.createGain();if(position.pan)position.pan.value=pan;
      src.connect(filter).connect(gain).connect(position).connect(mix);src.start(at,i*.063);src.stop(at+.105);
      src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();position.disconnect();};
    }
  }
  // Shape one event per visual cue, with distance-dependent brightness,
  // stereo reflections and a short low transient. No fetched audio samples.
  function report(pan,range,tone,gain,place){
    const now=ctx.currentTime+Math.min(.19,range*.0028),near=1/(1+.032*range);
    const level=gain*(.23+.77*near),tilt=tone*(.58+.42*near);
    texture(now,pan,.091,4750*tilt,540*tilt,level,.51,.002);
    texture(now+.002,pan,.29,530*tilt,81*tilt,level*1.24,.65,.004);
    // Shorter, brighter reflections near the wall. Softer tails on the open shore.
    const stone=place==='gate'||place==='head',boards=place==='quay'||place==='convoy';
    const echo=stone?.044:boards?.084:.139;
    texture(now+echo,-pan*.54,stone?.48:.69,(stone?1760:1120)*tilt,135,level*(stone?.41:.24),.57,.02);
    if(place){
      texture(now+echo*1.7,stone?.42:-.33,.84,boards?740:960,144,level*.18,.82,.04);
      texture(now+.012,.06,.17,225*tilt,60,level*.84,.72,.005);
    }
    if(range<12){
      ring(now+.008,pan,[[110*tone,.18,.13*level],[174*tone,.13,.06*level]]);
      texture(now+.13,pan*.26,.64,560,126,level*.14,.55,.042);
    }
  }
  // Short, inharmonic tones for the final-count cue and the moving deck.
  // All nodes feed mix so pause, mute and replay affect them together.
  function ring(at,pan,tones){
    for(const [frequency,length,level] of tones){
      const voice=ctx.createOscillator(),env=ctx.createGain();
      const lr=ctx.createStereoPanner?.()??ctx.createGain();
      if(lr.pan)lr.pan.value=pan;
      voice.frequency.value=frequency;
      env.gain.setValueAtTime(.0001,at);
      env.gain.exponentialRampToValueAtTime(level,at+.003);
      env.gain.exponentialRampToValueAtTime(.0001,at+length);
      voice.connect(env).connect(lr).connect(mix);
      voice.onended=()=>{voice.disconnect();env.disconnect();lr.disconnect();};
      voice.start(at);voice.stop(at+length+.01);
    }
  }
  function breeze(now,pan,kind){
    const sweep=kind==='pass',length=sweep?.33:.78;
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),env=ctx.createGain();
    const lr=ctx.createStereoPanner?.()??ctx.createGain();
    if(lr.pan){
      lr.pan.setValueAtTime(pan,now);
      if(sweep)lr.pan.linearRampToValueAtTime(-pan,now+length);
    }
    src.buffer=noise;filter.type='bandpass';filter.Q.value=sweep?6:.58;
    filter.frequency.setValueAtTime(sweep?3200:150,now);
    filter.frequency.exponentialRampToValueAtTime(sweep?1820:1410,now+length*.39);
    filter.frequency.exponentialRampToValueAtTime(sweep?490:480,now+length);
    env.gain.setValueAtTime(.0001,now);
    env.gain.exponentialRampToValueAtTime(sweep?.29:.35,now+(sweep?.115:.036));
    env.gain.exponentialRampToValueAtTime(.0001,now+length);
    src.connect(filter).connect(env).connect(lr).connect(mix);
    src.onended=()=>{src.disconnect();filter.disconnect();env.disconnect();lr.disconnect();};
    src.start(now);src.stop(now+length);
  }
  const musicGain=ctx.createGain(),musicFilter=ctx.createBiquadFilter();
  musicGain.gain.value=0;musicFilter.type='lowpass';musicFilter.frequency.value=420;musicFilter.Q.value=.6;
  musicFilter.connect(musicGain).connect(mix);
  let musicEnabled=true,nextDrum=0;
  const padSpecs=[[73.42,'sine',.36],[110,'triangle',.28],[164.81,'sine',.18],[146.83,'sine',.22]];
  const padVoices=padSpecs.map(([freq,type,vol])=>{
    const osc=ctx.createOscillator(),g=ctx.createGain();
    osc.type=type;osc.frequency.value=freq;g.gain.value=vol;
    osc.connect(g).connect(musicFilter);osc.start();
    return {osc,g,base:vol};
  });
  function thump(when,pan,f0,f1,dur,vol){
    const osc=ctx.createOscillator(),env=ctx.createGain();
    const lr=ctx.createStereoPanner?.()??ctx.createGain();
    if(lr.pan)lr.pan.value=Math.max(-1,Math.min(1,pan));
    osc.type='sine';
    osc.frequency.setValueAtTime(f0,when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18,f1),when+dur);
    env.gain.setValueAtTime(.0001,when);
    env.gain.exponentialRampToValueAtTime(Math.max(.0002,vol),when+.005);
    env.gain.exponentialRampToValueAtTime(.0001,when+dur);
    osc.connect(env).connect(lr).connect(mix);
    osc.onended=()=>{osc.disconnect();env.disconnect();lr.disconnect();};
    osc.start(when);osc.stop(when+dur+.01);
  }
  function updateScore(now,t,onBoat,scene){
    if(!musicEnabled||!scene||scene.phase==='done'){
      musicGain.gain.setTargetAtTime(0,now,.15);
      return;
    }
    const p=scene.phase;
    let level=.048,cutoff=420,thirdHz=164.81,topHz=146.83,topGain=.16;
    if(p==='boat'){
      const tension=Math.min(1,t/23);
      level=.046+.026*tension;cutoff=340+240*tension;
      thirdHz=164.81;topHz=146.83;topGain=.12+.10*tension;
    }else if(p==='wall'||p==='gate'){
      level=.055;cutoff=460;thirdHz=164.81;topHz=146.83;topGain=.20;
    }else if(p==='head'){
      level=.064;cutoff=580;thirdHz=174.61;topHz=146.83;topGain=.24;
    }else if(p==='quay'||p==='convoy'){
      const prog=Math.min(1,(scene.delivered+(scene.convoy?.progress??0))/3);
      level=.052+.02*prog;cutoff=540+260*prog;
      thirdHz=164.81+20.19*prog;topHz=146.83;topGain=.22+.08*prog;
    }else if(p==='won'){
      level=.078*Math.max(0,Math.min(1,(scene.celebrate??2)/2));cutoff=880;
      thirdHz=185.00;topHz=293.66;topGain=.30;
    }
    musicGain.gain.setTargetAtTime(level,now,.35);
    musicFilter.frequency.setTargetAtTime(cutoff,now,.4);
    padVoices[2].osc.frequency.setTargetAtTime(thirdHz,now,.5);
    padVoices[3].osc.frequency.setTargetAtTime(topHz,now,.5);
    padVoices[3].g.gain.setTargetAtTime(topGain,now,.4);
    if(['wall','gate','head','convoy'].includes(p)&&!scene.recover&&t>=nextDrum){
      nextDrum=t+(p==='head'||scene.skirmish?.95:1.25);
      const drum=ctx.createOscillator(),env=ctx.createGain();
      drum.type='sine';drum.frequency.setValueAtTime(62,now);drum.frequency.exponentialRampToValueAtTime(38,now+.22);
      env.gain.setValueAtTime(.0001,now);env.gain.exponentialRampToValueAtTime(.22,now+.008);
      env.gain.exponentialRampToValueAtTime(.0001,now+.24);
      drum.connect(env).connect(musicFilter);
      drum.onended=()=>{drum.disconnect();env.disconnect();};
      drum.start(now);drum.stop(now+.25);
    }
  }
  return {
    setMusic(enabled){
      musicEnabled=Boolean(enabled);
      if(!musicEnabled)musicGain.gain.setTargetAtTime(0,ctx.currentTime,.08);
    },
    signal(event){
      const now=ctx.currentTime;
      if(event==='leadReply'||event==='replyReceived'){
        for(const d of [0,.4,.8]){
          const length=d===.8?.66:.22;
          texture(now+d,.17,length,900,441,.057,1.6);
          ring(now+d,.17,[[538,length,.026],[804,length*.64,.011]]);
        }
      }else if(event==='onCourse'){
        // A short rising pair confirms steady contact, distinct from the
        // three lamp pulses and the lower whistle when a boat ties up.
        ring(now,0,[[660,.16,.052]]);
        ring(now+.13,0,[[880,.25,.048]]);
      }else if(event==='harborSafe'||event==='boatSecured'||event==='rollCallPhone'){
        const home=event!=='boatSecured';
        // A pair of distant ferry whistles. The receiver clicks on after the last one.
        for(let i=0;i<(home?2:1);i++){
          const at=now+.12+i*.87;
          for(const hz of [149,151.1,223.5,298]){
            const v=ctx.createOscillator(),gain=ctx.createGain();
            v.frequency.setValueAtTime(hz*.94,at);
            v.frequency.exponentialRampToValueAtTime(hz,at+.095);
            gain.gain.setValueAtTime(.0001,at);
            gain.gain.exponentialRampToValueAtTime(.044,at+.09);
            gain.gain.setTargetAtTime(.0001,at+(home?.55:.31),.145);
            v.connect(gain).connect(mix);v.start(at);v.stop(at+1.4);
            v.onended=()=>{v.disconnect();gain.disconnect();};
          }
        }
        if(home){
          if(event==='rollCallPhone'){
            // Echo the lamp code before the 3.5 s victory camera finishes.
            knock(now+1.83,-.16);
            for(const [d,length] of [[1.9,.22],[2.3,.22],[2.7,.66]]){
              ring(now+d,-.16,[[1008,length,.074],[1360,length*.68,.031]]);
            }
          }else{
            knock(now+2.2,-.16);
            for(const d of [2.27,2.71])ring(now+d,-.16,[[1008,.58,.062],[1360,.38,.026]]);
          }
        }
      }
    },
    emptyChime(){texture(ctx.currentTime+.105,.18,.105,830,360,.105);},
    garandPing(){
      const now=ctx.currentTime;
      ring(now+.04,.14,[[2380,.62,.11],[3860,.42,.055],[5120,.26,.025]]);
      texture(now+.02,.12,.14,2100,900,.06,1.2,.004);
    },
    hitConfirm(head=false,defeated=false){
      const now=ctx.currentTime;
      texture(now,0,.09,680,170,.24,.8,.003);
      ring(now,0,[[190,.065,.09]]);
      if(defeated&&!head){
        ring(now+.035,0,[[980,.08,.048],[1320,.09,.036]]);
      }
      if(head){
        ring(now+.02,0,[[1480,.39,.19],[2968,.19,.07],[4490,.095,.022]]);
      }
    },
    incomingHit(pan=0,heavy=false){
      const now=ctx.currentTime;
      thump(now,pan,115,34,.14,heavy?.36:.25);
      texture(now,pan,.09,1100,260,heavy?.38:.28,.9,.002);
      ring(now+.01,pan,[[1860,.18,heavy?.028:.018]]);
    },
    nearMiss(pan=0){
      const now=ctx.currentTime;
      texture(now,pan,.028,7200,1800,.42,1.4,.001);
      texture(now+.008,pan,.11,4600,1100,.34,2.2,.002);
      breeze(now+.014,pan,'pass');
    },
    radioClick(isEllis=false){
      const now=ctx.currentTime,pan=isEllis?.18:-.12;
      texture(now,pan,.09,2400,1300,.085,2.4,.003);
      ring(now,pan,[[isEllis?1120:880,.035,.025]]);
    },
    flareLaunch(){
      const now=ctx.currentTime;
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type='sine';osc.frequency.setValueAtTime(185,now);osc.frequency.exponentialRampToValueAtTime(60,now+.19);
      gain.gain.setValueAtTime(.001,now);gain.gain.exponentialRampToValueAtTime(.22,now+.012);
      gain.gain.exponentialRampToValueAtTime(.0005,now+.22);
      osc.connect(gain).connect(mix);osc.start(now);osc.stop(now+.24);
      osc.onended=()=>{osc.disconnect();gain.disconnect();};
      texture(now+.02,0,.65,780,2600,.14,.8,.04);
      texture(now+.4,0,1.6,3100,1900,.045,1.4,.12);
    },
    bunkerBoom(){
      const now=ctx.currentTime;
      impact(now,0,{age:0,at:now,distance:8,power:.85,size:1,gate:true});
      ring(now+.02,0,[[48,1.25,.24],[72,.82,.15]]);
    },
    fragThrow(){
      const now=ctx.currentTime;
      ring(now,.16,[[3400,.045,.045],[5100,.03,.025]]);
      texture(now+.03,.12,.18,620,1650,.11,.9,.04);
    },
    fragBounce(pan=0,d=8){
      const now=ctx.currentTime,lv=.18/(1+.08*d);
      ring(now,pan,[[920,.055,lv],[1740,.04,lv*.6]]);
      texture(now,pan,.06,1200,380,lv*.8,1.1,.003);
    },
    fragBoom(pan=0,d=10,water=false){
      const now=ctx.currentTime,arrival=now+Math.min(.31,d/340);
      thump(arrival,pan,52,16,.38,Math.min(.62,.95/(1+.04*d)));
      impact(now,pan,{age:0,at:now,distance:d,power:Math.min(1,1.35/(1+.05*d)),water,size:.88});
      const falloff=.13/(1+.075*d);
      texture(arrival+.23,pan*.77,water?.78:.45,water?2130:1170,560,falloff,.84,.064);
      texture(arrival+.41,-pan*.44,water?.54:.33,water?1680:720,380,falloff*.62,.94,.043);
      if(d<12)ring(arrival+.02,0,[[1920,.45,.032]]);
    },
    equipWeapon(id='dawn'){
      const now=ctx.currentTime;
      if(id==='frost')ring(now+.04,.12,[[1180,.055,.045],[2240,.04,.025]]);
      else if(id==='swift')ring(now+.04,.12,[[1680,.04,.045],[2900,.03,.024]]);
      else{knock(now,.14);texture(now+.02,.12,.11,720,380,.055,1.2,.015);}
    },
    adsCloth(inAim=true){
      const now=ctx.currentTime;
      texture(now,.08,.11,inAim?920:640,inAim?480:360,.045,1.1,.02);
    },
    breathHold(){
      texture(ctx.currentTime,0,.42,420,860,.042,1.3,.14);
    },
    multiKill(n=2){
      const now=ctx.currentTime;
      const tones=[[587.33,.28,.065],[880,.32,.055],[1174.66,.38,.045]];
      if(n>=3)tones.push([1760,.36,.032]);
      ring(now,0,tones);
    },
    barrageReady(){
      const now=ctx.currentTime;
      ring(now,0,[[660,.16,.055],[990,.28,.065],[1320,.34,.04]]);
    },
    barrageCall(){
      const now=ctx.currentTime;
      texture(now,.16,.11,2600,1200,.095,2.2,.003);
      ring(now,.16,[[1040,.04,.028],[1480,.06,.024]]);
      for(const d of [.22,.36,.51]){
        thump(now+d,-.12,48,19,.34,.22);
        texture(now+d,-.12,.68,260,68,.24,.65,.025);
      }
    },
    barrageWhistle(pan=0){
      const now=ctx.currentTime;
      texture(now,pan,.46,1900,390,.14,4.2,.06);
      const osc=ctx.createOscillator(),env=ctx.createGain();
      const lr=ctx.createStereoPanner?.()??ctx.createGain();
      if(lr.pan)lr.pan.value=Math.max(-1,Math.min(1,pan));
      osc.type='sine';osc.frequency.setValueAtTime(920,now);
      osc.frequency.exponentialRampToValueAtTime(280,now+.46);
      env.gain.setValueAtTime(.0001,now);
      env.gain.exponentialRampToValueAtTime(.045,now+.12);
      env.gain.exponentialRampToValueAtTime(.0001,now+.46);
      osc.connect(env).connect(lr).connect(mix);
      osc.onended=()=>{osc.disconnect();env.disconnect();lr.disconnect();};
      osc.start(now);osc.stop(now+.47);
    },
    barrageImpact(pan=0,d=14,water=false){
      const now=ctx.currentTime,arrival=now+Math.min(.31,d/340);
      thump(arrival,pan,42,14,.55,Math.min(.78,1.25/(1+.035*d)));
      impact(now,pan,{age:0,at:now,distance:d,power:Math.min(1.2,1.65/(1+.04*d)),water,size:1.14});
      if(d<18)ring(arrival+.03,0,[[1680,.55,.038]]);
    },
    crouchCloth(down=true){
      texture(ctx.currentTime,0,.12,down?520:380,down?280:640,.055,1.1,.02);
    },
    photoShutter(){
      const now=ctx.currentTime;
      texture(now,0,.045,3200,900,.095,1.4,.002);
      ring(now+.035,0,[[2100,.04,.045],[3600,.03,.025]]);
    },
    lampClick(pulseOn=true,lockFraction=0){
      const now=ctx.currentTime;
      ring(now,-.08,[[pulseOn?1420:1120,.03,.03],[480+360*lockFraction,.09,.018]]);
    },
    cableTick(){
      knock(ctx.currentTime,.22);
    },
    countdownTick(sec=1){
      const now=ctx.currentTime;
      texture(now,0,.14,1420,620,.07,1.4,.004);
      ring(now,0,[[sec<=2?520:390,.12,.042]]);
    },
    volley(pan,group=false,d=20){report(pan,d,group?.82:1.08,group?.32:.38);},
    reply(kit,n,place='wall'){
      const now=ctx.currentTime,id=kit?.id??'dawn';
      report(.055,0,kit.tone*(1+.047*Math.sin(n*7.1)),.59,place);
      if(id==='frost'){
        thump(now,.04,62,22,.155,.34);
        texture(now+.12,-.22,.78,680,140,.22,.6,.03);
        ring(now+.18,.14,[[980,.035,.034]]);
        texture(now+.24,.16,.09,2100,950,.075,1.2,.008);
        ring(now+.34,.14,[[740,.04,.04],[1420,.03,.022]]);
      }else if(id==='swift'){
        thump(now,.04,112,48,.075,.21);
        texture(now+.022,.08,.045,3100,1200,.08,1.3,.002);
      }else{
        thump(now,.04,76,28,.11,.28);
        ring(now+.032,.10,[[1480,.038,.038],[2650,.028,.020]]);
      }
      if(['gate','head','quay','convoy'].includes(place)){
        ring(now+.29,.28,[[4200+(n%5)*210,.055,.016],[6100,.035,.009]]);
      }
    },
    support(pan,d=10){report(pan,d,1.18,.27);},
    surface({distance,material}){
      const t=ctx.currentTime+.024+.0048*distance,level=.27/(1+.074*distance);
      if(material==='water'){
        texture(t,.03,.45,2180,370,level,.71,.023);
        texture(t+.071,-.09,.26,3090,890,level*.5);
      }else{
        const hard=material==='stone'||material==='wood';
        texture(t,0,hard?.14:.32,hard?3220:1210,280,level,.63,.006);
        if(material==='wood')ring(t,.12,[[202,.12,level*.45],[364,.084,level*.24]]);
        if(material==='stone'&&Math.floor(ctx.currentTime*13)%3===0){
          const ric=ctx.createOscillator(),env=ctx.createGain();
          ric.type='sine';ric.frequency.setValueAtTime(2900,t);ric.frequency.exponentialRampToValueAtTime(1150,t+.16);
          env.gain.setValueAtTime(.0001,t);env.gain.exponentialRampToValueAtTime(Math.min(.22,level*.32),t+.005);
          env.gain.exponentialRampToValueAtTime(.0001,t+.16);
          ric.connect(env).connect(mix);
          ric.onended=()=>{ric.disconnect();env.disconnect();};
          ric.start(t);ric.stop(t+.17);
        }
      }
    },
    refill(kit){
      const t=ctx.currentTime;
      texture(t,-.17,.18,1640,480,.083);
      texture(t+.51*kit.refill,.15,.16,2820,910,.108);
      ring(t+.87*kit.refill,.11,[[710*kit.tone,.12,.045],[1640,.095,.023]]);
    },
    ding(){
      // A single bright attack with a short, softer overtone.
      ring(ctx.currentTime+.035,0,[[1480,.39,.19],[2968,.19,.07],[4490,.095,.022]]);
    },
    heartbeat(){for(const d of [0,.17])ring(ctx.currentTime+d,0,[[68,.18,.055],[94,.09,.024]]);},
    reset(){nextBoot=nextFar=nextSea=nextNear=nextDrum=0;roll=-1;fly.gain.setTargetAtTime(0,ctx.currentTime,.02);musicGain.gain.setTargetAtTime(0,ctx.currentTime,.04);last=-1;active=false;lastCue=-1;foot=breath=0;landAt=-10;},mute(){active=false;
      ringVolume.gain.setTargetAtTime(0,ctx.currentTime,.014);musicGain.gain.setTargetAtTime(0,ctx.currentTime,.03);mix.gain.setTargetAtTime(0,ctx.currentTime,.035);},
    unmute(){active=true;mix.gain.setTargetAtTime(.75,ctx.currentTime,.09);},
    update(t,onBoat,scene,beats,yaw){
      const now=ctx.currentTime;
      if(!active){active=true;mix.gain.setTargetAtTime(.75,now,.13);}
      if(scene&&beats)field(now,t,onBoat,scene,beats,yaw);
      updateScore(now,t,onBoat,scene);
      if(onBoat&&last>=0){
        for(const [at,pan] of [[8.7,.76],[11.45,-.73],[15.9,.95]])if(last<at&&t>=at&&t-at<.35)burst(now,pan,3,.25);
        for(const [at,pan,kind] of approachCues)if(last<at&&t>=at&&t-at<.35){
          if(kind==='clang'){
            burst(now,pan,1,.29);
            ring(now,pan,[[302,.14,.14],[621,.28,.08],[1244,.15,.04],[2770,.09,.014]]);
          }else{
            breeze(now,pan,kind);
            if(kind==='wash')ring(now,pan,[[59,.6,.18],[87,.4,.104]]);
          }
        }
        for(const [at,pan] of knocks)if(last<at&&t>=at&&t-at<.35)knock(now,pan);
      }
      const muffled=t>15.6&&t<17.15;
      wind.frequency.setTargetAtTime(muffled?215:820+260*Math.sin(t*.82),now,.12);
      motor.gain.setTargetAtTime(onBoat&&t<18.5?.13:.009,now,.27);
      engine.frequency.setTargetAtTime(42+Math.sin(t*1.8)*1.9,now,.11);
      washLevel.gain.setTargetAtTime(.105+.055*Math.sin(t*1.39),now,.16);
      last=t;
    }
  };
}

