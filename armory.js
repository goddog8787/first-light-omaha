import {kits,profile} from './kits.js';

const artwork=[
  'M4 30 L54 27 64 20 134 20 140 15 144 15 144 20 165 20 165 16 175 16 175 23 211 24 236 28 236 49 211 45 181 33 159 33 150 39 144 39 145 32 70 32 60 35 43 33 4 33Z',
  'M16 26 H39 L47 20 H111 L116 15 H127 L131 20 H153 L161 26 176 26 216 20 226 21 V40 H216 L182 33 H154 L150 48 H138 L140 32 H113 L110 52 H94 L97 33 H49 L39 30 H16Z',
  'M2 28 H34 L40 25 82 23 87 19 H129 V15 H113 V10 H126 L136 13 H162 L172 9 H181 V19 H168 V23 H198 L234 28 238 46 H221 L181 32 H163 L158 41 H150 L150 31 H75 L67 34 43 32 H2Z'
];
const stats={
  dawn:{pwr:78,rof:62,acc:84,en:'En-Bloc Ping',zh:'清脆退夾鈴聲'},
  swift:{pwr:54,rof:96,acc:64,en:'Rapid Burst',zh:'高射速連發'},
  frost:{pwr:95,rof:44,acc:98,en:'2.6× Scope',zh:'2.6× 光學狙擊鏡'}
};
export function armory(ui,language,show){
  let chosen=kits[0],skin=null,useSkin=false,version=0;
  try{chosen=profile(localStorage.getItem('first-light-kit'));}catch{}
  const zh=()=>language()==='zh';
  const name=k=>zh()?k.zh:k.en;
  const buttons=kits.map((kit,i)=>{
    const st=stats[kit.id];
    const b=document.createElement('button');b.type='button';
    b.innerHTML='<svg viewBox="0 0 242 62" aria-hidden="true"><path fill="currentColor" d="'+artwork[i]+'"/><path d="M62 28h91" stroke="#192325" stroke-width="2"/></svg><strong></strong><small></small>'
      +'<span class="kitPerk"></span>'
      +'<div class="kitStats">'
      +`<div><span data-stat="pwr"></span><b><i style="width:${st.pwr}%"></i></b></div>`
      +`<div><span data-stat="rof"></span><b><i style="width:${st.rof}%"></i></b></div>`
      +`<div><span data-stat="acc"></span><b><i style="width:${st.acc}%"></i></b></div>`
      +'</div>';
    b.onclick=()=>{
      chosen=kit;useSkin=false;version++;ui.skinStatus.textContent='';
      try{localStorage.setItem('first-light-kit',kit.id);}catch{}
      render();
    };
    ui.kitList.append(b);return b;
  });
  function render(){
    (ui.kitLabel??ui.chooseKit).textContent=(zh()?'武器 · ':'Kit · ')+(useSkin?'GLB':name(chosen));
    ui.kitTitle.textContent=zh()?'選擇武器':'Choose your kit';
    ui.kitRule.textContent=zh()?'身體命中兩次或頭部命中一次即可擊倒敵人。':'Two body hits or one head hit defeat a guard.';
    const rates=zh()?['均衡','快速','沉穩']:['Balanced','Rapid','Measured'];
    const labels=zh()?{pwr:'威力',rof:'射速',acc:'精準'}:{pwr:'PWR',rof:'ROF',acc:'ACC'};
    buttons.forEach((b,i)=>{
      const k=kits[i],st=stats[k.id];
      b.setAttribute('aria-pressed',String(chosen===k));
      b.querySelector('strong').textContent=name(k);
      b.querySelector('small').textContent=rates[i]+' · '+k.capacity+(zh()?' 發':' rounds');
      b.querySelector('.kitPerk').textContent=zh()?st.zh:st.en;
      for(const key of ['pwr','rof','acc'])b.querySelector(`[data-stat="${key}"]`).textContent=labels[key];
    });
    ui.importKit.textContent=zh()?'匯入 GLB':'Import GLB';
    ui.toggleSkin.hidden=ui.flipSkin.hidden=!skin;
    ui.toggleSkin.textContent=useSkin?(zh()?'使用原版':'Use default'):(zh()?'套用外觀':'Apply skin');
    ui.flipSkin.textContent=zh()?'前後翻轉':'Flip';
    ui.getTool.textContent=zh()?'下載 Tripo 本機生成工具':'Get local Tripo generator';
    ui.kitInfo.textContent=zh()?'自訂外觀沿用選定武器的節奏。需 WebGL，限 16 MB 內的單檔 GLB，僅在此分頁使用。Python 工具會使用你自己的 Tripo 點數。':'Skins keep the selected profile. WebGL only. Embedded GLB up to 16 MB, this tab only. The Python tool uses your Tripo credits.';
    ui.kitDone.textContent=zh()?'完成':'Done';
  }
  ui.chooseKit.onclick=()=>{render();show(ui.kitDialog);};
  ui.importKit.onclick=()=>ui.skinFile.click();
  ui.toggleSkin.onclick=()=>{useSkin=!useSkin;render();};
  ui.flipSkin.onclick=()=>{skin.root.rotation.y+=Math.PI;skin.root.position.x*=-1;skin.root.position.z=-.30-skin.root.position.z;useSkin=true;render();};
  ui.skinFile.onchange=async()=>{
    const file=ui.skinFile.files[0];if(!file)return;
    ui.skinFile.value='';
    const id=++version;
    ui.skinStatus.textContent=zh()?'正在讀取模型…':'Reading model…';
    try{
      const next=await (await import('./custom-skin.js')).readSkin(file);
      if(id!==version)return;
      skin=next;useSkin=true;ui.skinStatus.textContent=skin.name+' · '+Math.round(skin.triangles).toLocaleString()+' △';
      render();
    }catch{
      if(id===version)ui.skinStatus.textContent=zh()?'無法匯入。請用內嵌貼圖的長形靜態 GLB，最多 18 萬面。':'Use a long, static GLB with embedded textures and up to 180k triangles.';
    }
  };
  return {render,select(){version++;return {id:chosen.id,skin:useSkin?skin:null};}};
}
