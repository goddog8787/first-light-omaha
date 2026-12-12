import {approachCues} from './crossing.js';

export function crossingAudio(ctx,noise){
  const mix=ctx.createGain();mix.gain.value=0;mix.connect(ctx.destination);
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
  return {
    emptyChime(){ring(ctx.currentTime+.096,.18,[[1688,.43,.079],[2448,.52,.063],[3811,.21,.031],[942,.13,.047]]);},
    volley(pan){burst(ctx.currentTime,pan,5,.32);},reply(){burst(ctx.currentTime,.08,1,.24);},
    reset(){last=-1;active=false;},mute(){active=false;mix.gain.setTargetAtTime(0,ctx.currentTime,.035);},
    update(t,onBoat){
      const now=ctx.currentTime;
      if(!active){active=true;mix.gain.setTargetAtTime(.75,now,.13);}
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
      motor.gain.setTargetAtTime(onBoat?.12:.018,now,.27);
      engine.frequency.setTargetAtTime(42+Math.sin(t*1.8)*1.9,now,.11);
      washLevel.gain.setTargetAtTime(.105+.055*Math.sin(t*1.39),now,.16);
      last=t;
    }
  };
}
