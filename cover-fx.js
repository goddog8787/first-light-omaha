/* Cover FX v45 — high-craft micro-interactions for the title screen.
   Additive only: never blocks the game's own handlers. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;

  /* ---------- i18n helper ---------- */
  let getTextFn = null;
  const lang = () => {
    try { return JSON.parse(localStorage.getItem('omaha-settings') || '{}').language || 'en'; }
    catch { return 'en'; }
  };
  import('./omaha-text.js').then(m => { getTextFn = m.getText; }).catch(() => {});
  const T = (key, fallback) => {
    try { return getTextFn ? getTextFn(lang(), key) : fallback; } catch { return fallback; }
  };

  /* ---------- toast ---------- */
  const toast = $('#toast'), toastText = $('#toastText');
  let toastTimer = 0;
  function showToast(text, type = 'ok') {
    if (!toast) return;
    if (panel.open) panel.append(toast);
    toastText.textContent = text;
    toast.classList.toggle('error', type === 'error');
    toast.hidden = false;
    requestAnimationFrame(() => toast.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => { toast.hidden = true; }, 350);
    }, 2600);
  }

  // Print wear is generated once. A single static mask covers both lines of type.
  const stock = document.createElement('canvas');
  stock.width=960;stock.height=740;
  const ink=stock.getContext('2d');
  let seed=1944;
  function rnd(){seed=seed*16807%2147483647;return seed/2147483647;}
  if(ink){
    ink.fillStyle='#fff';ink.fillRect(0,0,960,740);
    ink.globalCompositeOperation='destination-out';
    for(let i=0;i<17000;i++){
      const x=rnd()*960,y=rnd()*740,sz=.55+Math.pow(rnd(),6)*3.4;
      ink.globalAlpha=.1+rnd()*.72;
      ink.fillRect(x,y,sz,sz*.8);
      if(i%8===0)ink.fillRect(x+3,y-1,rnd()*10,1);
      if(i%170===0)ink.fillRect(x,y,1,rnd()*51);
    }
    $('#name').style.setProperty('--wear','url('+stock.toDataURL()+')');
    stock.width=stock.height=160;
    const pixels=ink.createImageData(160,160);
    for(let i=0;i<pixels.data.length;i+=4){
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=rnd()>.5?255:0;
      pixels.data[i+3]=rnd()*180;
    }
    ink.putImageData(pixels,0,0);
    app.style.setProperty('--grain','url('+stock.toDataURL()+')');
  }

  // Only move the scene. Keep title and controls still under the pointer.
  if(finePointer&&!reduced){
    const cover=$('#cover');
    let pending=0,x=0,y=0;
    function shift(e){
      if(app.dataset.screen!=='title'||app.dataset.lowMotion==='true')return;
      x=e?(e.clientX/innerWidth-.5)*-12:0;
      y=e?(e.clientY/innerHeight-.5)*-8:0;
      if(!pending)pending=requestAnimationFrame(()=>{
        pending=0;
        cover.style.setProperty('--px',x+'px');
        cover.style.setProperty('--py',y+'px');
      });
    }
    addEventListener('pointermove',shift,{passive:true});
    document.addEventListener('pointerleave',()=>shift(null));
  }

  const likeBtn=$('#likeBtn');
  function like(value){
    likeBtn.classList.toggle('liked',value);
    likeBtn.setAttribute('aria-pressed',String(value));
  }
  try{like(localStorage.getItem('fl_liked')==='1');}catch{like(false);}
  likeBtn.addEventListener('click',()=>{
    const liked=!likeBtn.classList.contains('liked');
    like(liked);
    try{localStorage.setItem('fl_liked',liked?'1':'0');}catch{}
    likeBtn.classList.remove('pop');void likeBtn.offsetWidth;likeBtn.classList.add('pop');
    if(liked)showToast(T('toastLike','Thanks for the support'));
  });
  $('.avatars').addEventListener('click',()=>$('.squad').classList.toggle('open'));
  const plus=$('#briefPlus'),panel=$('#briefPanel');
  plus.addEventListener('click',()=>{
    panel.showModal();
    panel.scrollTop=0;
    panel.querySelectorAll('[data-count]').forEach(el=>el.textContent=el.dataset.count);
  });
  panel.addEventListener('close',()=>{
    toast.hidden=true;
    app.append(toast);
  });
  panel.addEventListener('click',e=>{
    if(e.target!==panel)return;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
  });

  /* ---------- callsign: dissolve clear + error shake + save ---------- */
  const input = $('#callsignInput'), clearBtn = $('#callsignClear'), saveBtn = $('#callsignSave');
  if (input) {
    let saved;
    try { saved = localStorage.getItem('fl_callsign'); } catch {}
    if (saved) { input.value = saved; input.closest('.inputWrap').classList.add('hasVal'); }
    input.addEventListener('input', () =>
      input.closest('.inputWrap').classList.toggle('hasVal', input.value.length > 0));
    clearBtn?.addEventListener('click', () => {
      if (!input.value) return;
      input.classList.add('dissolve');
      setTimeout(() => {
        input.value = ''; input.classList.remove('dissolve');
        input.closest('.inputWrap').classList.remove('hasVal'); input.focus();
      }, 360);
    });
    saveBtn?.addEventListener('click', () => {
      const v = input.value.trim();
      if (!v) {
        const w = input.closest('.inputWrap');
        w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
        showToast(T('toastEmpty', 'Enter a callsign first'), 'error');
        input.focus(); return;
      }
      try { localStorage.setItem('fl_callsign', v); }
      catch { showToast(lang()==='zh'?'瀏覽器無法儲存呼號':'Browser storage unavailable', 'error'); return; }
      showToast(T('toastSaved', 'Callsign saved'));
    });
  }
  const tips = $('#tipsCheck');
  if (tips) {
    try { tips.checked = localStorage.getItem('fl_tips') !== '0'; } catch {}
    tips.addEventListener('change', () => { try { localStorage.setItem('fl_tips', tips.checked ? '1' : '0'); } catch {} });
  }

  /* ---------- kit dialog morph (dropdown morph) ---------- */
  const kitBtn = $('#chooseKit'), kitDialog = $('#kitDialog');
  kitBtn?.addEventListener('click', () => {
    if (!kitDialog || reduced || app.dataset.lowMotion==='true') return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!kitDialog.open) return;
      const b = kitBtn.getBoundingClientRect(), d = kitDialog.getBoundingClientRect();
      const inset = `${Math.max(b.top - d.top, 0)}px ${Math.max(d.right - b.right, 0)}px ${Math.max(d.bottom - b.bottom, 0)}px ${Math.max(b.left - d.left, 0)}px`;
      kitDialog.animate([
        { clipPath: `inset(${inset} round 10px)`, opacity: .4 },
        { clipPath: 'inset(0 0 0 0 round 4px)', opacity: 1 }
      ], { duration: 340, easing: 'cubic-bezier(.2,1.1,.3,1)' });
    }));
  });
})();
