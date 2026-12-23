// The campaign listens to the simulation. It never changes a soldier's
// orders, health, route or survival to make a particular scene happen.
import {seats} from './crossing.js';
import {speechMeta} from './omaha-text.js';

const voices={
  cole:['squad','SGT. COLE','柯爾中士'],
  reed:['squad','PVT. REED','二等兵里德'],
  wire:['squad','ENGINEERS','爆破組'],
  ellis:['ellis','ELLIS','艾利斯'],
  medic:['harbor','MEDICAL TEAM','醫護組'],
  lines:['harbor','WIRE CREW','線務組'],
  helm:['coxswain','COXSWAIN','登陸艇舵手'],
  field:['log','FIELD NOTES','戰地筆記']
};

// The last two priorities can interrupt conversation for a changing
// objective or an immediate danger. A radio log entry survives a cut.
const script={
  early:['cole',3,'Two short, one long. That’s Ellis on our right.','兩短一長。右邊那盞燈是艾利斯。'],
  boatControls:['cole',2,'Flash him back. Let him know we’re here.','回他一個燈號，讓他知道我們還在。'],
  leadReply:['ellis',4,'Got you, {call}. Put my name down for roll call.','收到，{call}。待會兒點名，別漏了我。'],
  lastBoat:['ellis',2,'I’ve got medics on the last boat. Keep that pier open.','醫護兵在最後一艘。替他們守住碼頭。'],
  darkBoat:['cole',2,'Can’t tell if he saw us. His last boat’s carrying medics.','不知道他看見沒。醫護兵在他最後一艘艇上。'],
  boatRampSoon:['helm',3,'Hang on! Move as soon as the ramp drops!','抓穩了！跳板一放就往前衝！'],
  landing:['helm',4,'Off the ramp! Follow the tide marker!','快下船！跟著潮線標樁走！'],
  ellisSurf:['ellis',3,'I see you, {call}. Burned-out tank on your left!','{call}，看見你了！往左，找那輛燒毀的戰車！'],
  lostSurf:['cole',3,'We’ll try Ellis from the pier. Left, to the tank!','到碼頭再聯絡艾利斯。先往左，到戰車那裡！'],
  reedCover:['reed',2,'{call}, it’s Reed. I’ll cover you. Move!','{call}，我是里德。我掩護，你快走！'],
  reedAgain:['reed',2,'Still here, {call}. I’ve got your back.','{call}，我還在。你背後交給我。'],
  reedHurt:['reed',2,'I’m hit. I can still shoot.','我中彈了。還能開槍。'],
  reedDown:['cole',3,'Reed’s down. Write his name on my sleeve.','里德倒下了。把他的名字寫在我袖口。'],
  rollCall:['cole',2,'Sound off! I need names for the medics.','報名字！我得把名單交給醫護兵。'],
  sleeve:['reed',2,'Paper’s soaked, Sarge. Let me write their names on your sleeve.','中士，紙濕透了。借我袖口，記下傷兵的名字。'],
  ink:['cole',2,'Press hard, Reed. It’s got to last till the medics get here.','里德，寫重一點。得撐到醫護兵上岸。'],
  fewLeft:['cole',2,'I’m missing names. Sound off again!','名單上少了人。再報一次！'],
  shermanNear:['cole',2,'Get behind the tracks. Ammo’s by the tank.','躲到履帶後面。彈藥在戰車旁。'],
  wallTaken:['cole',4,'Wounded behind the wall. Signal the men at the wire!','傷兵留在海牆後。去鐵絲網前給工兵信號！'],
  countdown:['wire',4,'Got your signal. Five seconds. Stay down!','收到信號。五秒後爆破，趴下！'],
  breachFinal:['wire',5,'Two seconds! Heads down!','還有兩秒！低頭！'],
  gateTaken:['wire',4,'Gap’s open! Through the wire, up the hill!','缺口開了！穿過鐵絲網，往上衝！'],
  ridgeCall:['cole',2,'Take the flag. We need eyes on the pier.','拿下那面旗，從高地看清碼頭！'],
  colorsUp:['cole',4,'They’re heading for the pier! Back through the gap!','敵軍往碼頭去了！從缺口回防！'],
  pierCall:['cole',3,'One flash from the radio post. Ellis will take it from there.','到電台回一次燈。引船交給艾利斯。'],
  convoyStart:['ellis',2,'{call}, one flash if you still hold the pier.','{call}，碼頭還守得住就閃一下。'],
  replyLit:['ellis',4,'Same light as before. Watch the west beach!','認得這盞燈。小心西側灘頭！'],
  replyDark:['ellis',4,'There you are, {call}! They’re coming from the west!','終於找到你了，{call}！敵軍從西邊來了！'],
  convoyCableCall:['ellis',4,'First boat’s in. Watch the hut to the east!','第一艘靠岸了。盯緊東邊木屋！'],
  convoySupplyCall:['lines',4,'Phone’s live! Cover both sides for the medics!','電話接通了！守住兩翼，讓醫護兵上岸！'],
  clearPair:['cole',2,'Good teamwork. Reload!','這波配合得好，快換彈！'],
  clearSquad:['cole',2,'The squad stopped them. Reload!','弟兄們攔住了。趁現在換彈！'],
  clearSolo:['cole',2,'You got them all, {call}. Reload!','這波全靠你了，{call}。快換彈！'],
  medicsIn:['medic',4,'Stretchers ready. Where are the wounded?','擔架備好了。傷兵在哪裡？'],
  harborSafe:['cole',5,'Behind the seawall! Ellis, you’re first on the roll.','海牆後面！艾利斯，點名從你開始。'],
  echo:['ellis',2,'{call}, Ellis reporting in.','{call}，艾利斯報到。'],
  found:['ellis',2,'{call}? It’s Ellis. Been calling you since dawn.','{call}？我是艾利斯。從天亮就開始找你了。'],
  nameCheck:['cole',2,'Reed?','里德？'],
  here:['reed',2,'Here.','到。'],
  silence:['field',2,'Cole reads Reed’s name twice. Only the surf answers.','柯爾把里德的名字念了兩遍。只有浪聲。'],
  answered:['field',2,'You take the receiver and give your name.','你接過聽筒，報上自己的名字。']
};

const closing={
  here:['Cole reads the next name. “Reed?” “Here.” You know that voice from the beach.','柯爾接著念：「里德？」「到。」你認得那個聲音。是灘頭掩護你的那個人。'],
  silence:['Cole smooths his sleeve and reads Reed’s name again. This time nobody hurries him.','柯爾把袖口撫平，又念了一遍里德的名字。這回沒人催他。'],
  answered:['You say your name. Someone at the seawall repeats it, letter by letter.','你報上自己的名字。海牆那頭，有人一個字一個字地複誦。']
};
const part=(pair,lang)=>pair[lang==='zh'?1:0];
function format(line,call){return line.replaceAll('{call}',()=>call);}

export function campaignRadio(saved=''){
  const name=Array.from(String(saved??'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,'').trim()).slice(0,12).join('');
  const call=lang=>name||(lang==='zh'?'狗綠一號':'Dog One');
  const log=[],pending=[];
  let reed=null,down=false,hurt=false,returned=false,answered=false,closed=false;
  let current=null,until=0,started=0,opening=-1;
  let introduced=Infinity,sleeveAt=Infinity,ink=false,receiveAt=Infinity;

  function say(s,key,seconds=2.8,extra={}){
    if(closed||key==='allyKill')return;
    if(key==='leadReply')answered=true;
    // A fast reply takes only .65 s. Don't start a sentence the player
    // has already acted on unless they still need a cue after arriving.
    if(key==='convoyStart'){receiveAt=s.time+1.6;return;}
    if(key==='promptEllis')key='convoyStart';
    if(key==='replyReceived')key=answered?'replyLit':'replyDark';
    if(key==='ellisSurf'||key==='lostSurf')key=answered?'ellisSurf':'lostSurf';
    const cleared=key==='pierHeld';
    if(cleared){
      const wave=s.convoy.log[s.convoy.index];
      key=s.convoy.index===2?'medicsIn':wave.support?(wave.kills?'clearPair':'clearSquad'):'clearSolo';
    }
    if(key==='resupply'&&extra.touch)key='resupplyTouch';
    const row=script[key],meta=row?null:speechMeta(key==='resupplyTouch'?'resupply':key);
    const role=row?.[0],priority=row?.[1]??(key==='regroup'?5:key==='backIn'?4:Math.min(2,meta.priority));
    const entry={key,role,channel:role?voices[role][0]:meta.channel,speaker:meta?.speakerKey,
      extra,priority,phase:s.phase,wave:s.convoy?.index,time:s.time,seconds};
    if(log.at(-1)?.key===key&&s.time-log.at(-1).time<3)return;
    log.push(entry);
    if(log.length>160)log.splice(1,1);
    // The next wave can begin 2.2 seconds after clearance. If an urgent
    // call is still playing, keep the acknowledgement in the log only.
    if(cleared&&priority<4&&until>s.time+.35&&(current.priority>=3||s.time-started<1.7))return;
    if(cleared&&s.time-started>=1.7)until=Math.min(until,s.time);
    pending.push(entry);
  }
  function approach(s){
    const beat=s.time<4.8?0:s.time<11.2?1:2;
    if(beat===opening)return;
    opening=beat;
    if(!beat)say(s,'early');
    else if(beat===1){if(!s.leadReplied&&!s.leadLock)say(s,'boatControls');}
    else say(s,s.leadReplied?'lastBoat':'darkBoat');
  }
  function observe(s){
    if(closed)return;
    if(reed!==null&&!down&&s.losses[reed]){
      down=true;
      if(current?.role==='reed'||current?.key==='ink')until=0;
      say(s,'reedDown');
    }
    if(s.phase==='convoy'&&s.convoy.task==='reply'&&s.time>=receiveAt&&!s.convoy.lock){
      receiveAt=Infinity;say(s,'promptEllis');
    }
    if(reed!==null&&!down&&!s.recover&&s.phase==='gate'&&!Number.isFinite(s.breachAt)){
      if(sleeveAt===Infinity&&s.time>=s.wallAt+3.3&&s.time>=until){
        sleeveAt=s.time;say(s,'sleeve',3.1);
      }else if(!ink&&s.time>=sleeveAt+3.35&&s.time>=until){
        ink=true;say(s,'ink');
      }
    }
    const shot=s.coverFire.at(-1);
    if(!shot||s.losses[shot.k]||s.time-shot.at>.12||s.recover)return;
    // Prefer a rifleman actually protecting the player or a returning
    // section. Once named, never recast a casualty as another man.
    if(reed===null&&s.phase==='wall'&&s.time>=26&&
        (shot.escort||Math.floor((shot.k%seats)/3)===1||s.time>=32)){
      reed=shot.k;introduced=s.time;
      say(s,'reedCover');
    }else if(shot.k===reed&&!down){
      if(!hurt&&s.squadHP[reed]===1&&s.time-introduced>6){
        hurt=true;say(s,'reedHurt');
      }else if(s.convoy?.defense&&!returned&&s.time>=s.convoy.start+3&&s.convoy.clearAt==null){
        returned=true;say(s,'reedAgain');
      }
    }
  }
  // Select once after all simulation substeps. Retire a queued order when
  // its objective changes, even if another line was on screen at the time.
  function next(s){
    for(let i=pending.length-1;i>=0;i--){
      const e=pending[i];
      if(e.phase!==s.phase||e.wave!==s.convoy?.index||s.time-e.time>3.6||
          (e.key==='boatControls'&&s.leadLock>0)||(e.key==='ink'&&down)||
          (e.role==='reed'&&down)||(answered&&['darkBoat','boatControls'].includes(e.key))||
          (e.key==='convoyStart'&&s.convoy?.defense)||(e.key==='shermanNear'&&s.supplied)||
          (e.key==='reedAgain'&&s.convoy?.clearAt!=null)||
          (e.key==='regroup'&&!s.recover)||(s.recover&&e.key!=='regroup')||
          (Number.isFinite(s.breachAt)&&s.phase==='gate'&&!['countdown','breachFinal','regroup','backIn'].includes(e.key)))
        pending.splice(i,1);
    }
    let best=-1;
    for(let i=0;i<pending.length;i++)if(best<0||pending[i].priority>pending[best].priority)best=i;
    if(best<0)return null;
    const e=pending[best];
    if(s.time<until&&e.priority<4&&
       (e.priority<=current.priority||s.time-started<(s.phase==='boat'?3.4:1.9)))return null;
    pending.splice(best,1);
    current=e;started=s.time;
    until=started+(s.phase==='boat'?Math.min(5.6,e.seconds*1.95):Math.min(3.2,e.seconds));
    return e;
  }
  function text(entry,lang,t){
    const row=script[entry.key],i=lang==='zh'?1:0;
    return row?{speaker:voices[entry.role][i+1],line:format(row[i+2],call(lang))}:
      {speaker:t(entry.speaker),line:t(entry.key,entry.extra)};
  }
  function ending(s,lang){
    const outcome=reed===null?'answered':s.losses[reed]?'silence':'here';
    if(!closed){
      say(s,answered?'echo':'found');
      if(outcome==='here')say(s,'nameCheck');
      say(s,outcome);closed=true;
    }
    const voice=script[answered?'echo':'found'][lang==='zh'?3:2];
    const bell=answered?part(['Two short rings, one long. ','電話鈴兩短一長。'],lang):'';
    const first=bell+(lang==='zh'?'「'+voice+'」':'“'+voice+'”');
    return format(first,call(lang))+'\n'+part(closing[outcome],lang);
  }
  return {say,observe,next,approach,text,ending,call,log,get until(){return until;},
    get reed(){return reed;},get answered(){return answered;},get current(){return current;}};
}
