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

  /* ---------- confetti ---------- */
  const canvas = $('#fxCanvas'), ctx = canvas?.getContext('2d');
  let parts = [], rafId = 0;
  function sizeCanvas() { if (canvas) { canvas.width = innerWidth; canvas.height = innerHeight; } }
  sizeCanvas(); addEventListener('resize', sizeCanvas);
  const COLORS = ['#f2c386', '#ffe9bf', '#9fd8c4', '#e8d9b5', '#ffc171'];
  function burst(x, y, n = 70, power = 1) {
    if (!ctx || reduced || app.dataset.screen !== 'title') return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (2 + Math.random() * 7) * power;
      parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3.2 * power,
        w: 4 + Math.random() * 5, h: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI, vr: (Math.random() - .5) * .35,
        life: 1, decay: .008 + Math.random() * .012,
        color: COLORS[(Math.random() * COLORS.length) | 0]
      });
    }
    if (!rafId) tick();
  }
  function tick() {
    if (app.dataset.screen !== 'title') {
      parts.length = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    parts = parts.filter(p => p.life > 0);
    if (!parts.length) { cancelAnimationFrame(rafId); rafId = 0; return; }
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += .22; p.vx *= .985; p.rot += p.vr; p.life -= p.decay;
      ctx.save(); ctx.globalAlpha = Math.max(p.life, 0); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
  }
  const burstAt = (el, n, power) => {
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, n, power);
  };

  /* ---------- title char split (text reveal) ---------- */
  const h1 = $('#home h1');
  if (h1) {
    const letters = (word, base) => [...word].map((c, i) =>
      `<span class="ch" style="--d:${base + i}">${c}</span>`).join('');
    h1.innerHTML = letters('FIRST', 0) + ' <em>' + letters('LIGHT', 6) +
      '<span class="oldName ch" style="--d:11">.</span></em>';
  }

  /* ---------- eyebrow digit pop-in ---------- */
  const eyebrow = $('#home .eyebrow [data-t="titleDate"]');
  let wrapping = false;
  function wrapDigits() {
    if (!eyebrow || wrapping) return;
    const raw = eyebrow.textContent;
    if (!/\d/.test(raw)) return;
    wrapping = true;
    let d = 0;
    eyebrow.innerHTML = raw.replace(/\d/g, c => `<span class="dg" style="--d:${d++}">${c}</span>`);
    wrapping = false;
  }
  if (eyebrow) {
    new MutationObserver(() => { if (!wrapping && !eyebrow.querySelector('.dg')) wrapDigits(); })
      .observe(eyebrow, { childList: true, characterData: true, subtree: true });
    wrapDigits();
  }

  /* ---------- skeleton -> reveal ---------- */
  let readyDone = false;
  function markReady() {
    if (readyDone) return; readyDone = true;
    app.classList.add('ready');
    setTimeout(() => $('#skeleton')?.remove(), 700);
  }
  addEventListener('load', () => setTimeout(markReady, 450));
  setTimeout(markReady, 2600);

  /* ---------- 3D tilt + parallax ---------- */
  if (finePointer && !reduced) {
    const home = $('#home'), cover = $('#cover');
    let tx = 0, ty = 0, cx = 0, cy = 0, tiltRaf = 0;
    const step = () => {
      cx += (tx - cx) * .07; cy += (ty - cy) * .07;
      if (tw) tw.style.setProperty('--ry', (cx * 3.2).toFixed(2) + 'deg');
      const tw = $('.titleWrap'); if (tw) tw.style.setProperty('--rx', (-cy * 2.4).toFixed(2) + 'deg');
      cover.style.setProperty('--px', (cx * -12).toFixed(1) + 'px');
      cover.style.setProperty('--py', (cy * -8).toFixed(1) + 'px');
      if (Math.abs(tx - cx) > .001 || Math.abs(ty - cy) > .001) tiltRaf = requestAnimationFrame(step);
      else tiltRaf = 0;
    };
    addEventListener('pointermove', e => {
      if (app.dataset.screen !== 'title') return;
      tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5;
      if (!tiltRaf) tiltRaf = requestAnimationFrame(step);
    }, { passive: true });
  }

  /* ---------- text state swaps ---------- */
  function watchSwap(el, onChange) {
    if (!el) return;
    let last = el.textContent;
    new MutationObserver(() => {
      if (el.textContent === last) return;
      last = el.textContent;
      el.classList.remove('swapIn'); void el.offsetWidth; el.classList.add('swapIn');
      onChange?.(last);
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }
  watchSwap($('#toggleDiff'), t => showToast(t));
  watchSwap($('#toggleLight'), t => showToast(t));
  watchSwap($('#chooseKit'), () => showToast(T('toastKit', 'Kit ready')));

  /* ---------- like button ---------- */
  const likeBtn = $('#likeBtn'), likeCount = $('#likeCount');
  if (likeBtn) {
    let liked = localStorage.getItem('fl_liked') === '1';
    const render = () => {
      likeBtn.classList.toggle('liked', liked);
      likeCount.textContent = String(128 + (liked ? 1 : 0));
    };
    render();
    likeBtn.addEventListener('click', () => {
      liked = !liked;
      localStorage.setItem('fl_liked', liked ? '1' : '0');
      render();
      likeBtn.classList.remove('pop'); void likeBtn.offsetWidth; likeBtn.classList.add('pop');
      if (liked) { burstAt(likeBtn, 26, .55); showToast(T('toastLike', 'Thanks for the support')); }
    });
  }

  /* ---------- squad + card stack tap toggles ---------- */
  $('.avatars')?.addEventListener('click', () => $('.squad')?.classList.toggle('open'));
  const stack = $('#cardStack');
  stack?.addEventListener('click', () => stack.classList.toggle('open'));

  /* ---------- brief panel (gooey plus) ---------- */
  const wrap = $('#briefWrap'), plus = $('#briefPlus'), panel = $('#briefPanel');
  let briefToasted = false;
  function countUp(el) {
    const target = +el.dataset.count, t0 = performance.now(), dur = 750;
    const step = now => {
      const k = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(target * e));
      if (k < 1) requestAnimationFrame(step);
      else { el.style.transform = 'scale(1.18)'; setTimeout(() => el.style.transform = '', 160); }
    };
    el.style.transition = 'transform .16s';
    requestAnimationFrame(step);
  }
  plus?.addEventListener('click', () => {
    const open = wrap.classList.toggle('open');
    plus.setAttribute('aria-expanded', String(open));
    if (open) {
      panel.hidden = false;
      panel.querySelectorAll('[data-count]').forEach(countUp);
      if (!briefToasted) { briefToasted = true; showToast(T('toastBrief', 'Brief open')); }
    } else {
      setTimeout(() => { if (!wrap.classList.contains('open')) panel.hidden = true; }, 320);
    }
  });

  /* ---------- callsign: dissolve clear + error shake + save ---------- */
  const input = $('#callsignInput'), clearBtn = $('#callsignClear'), saveBtn = $('#callsignSave');
  if (input) {
    const saved = localStorage.getItem('fl_callsign');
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
      localStorage.setItem('fl_callsign', v);
      burstAt(saveBtn, 18, .45);
      showToast(T('toastSaved', 'Callsign saved'));
    });
  }
  const tips = $('#tipsCheck');
  if (tips) {
    tips.checked = localStorage.getItem('fl_tips') !== '0';
    tips.addEventListener('change', () => localStorage.setItem('fl_tips', tips.checked ? '1' : '0'));
  }

  /* ---------- campaign start: confetti + success check ---------- */
  const go = $('#goOverlay');
  function celebrate(btn, big) {
    burstAt(btn, big ? 110 : 60, big ? 1.15 : .8);
    if (go && big) {
      go.classList.remove('play'); void go.offsetWidth; go.classList.add('play');
      setTimeout(() => go.classList.remove('play'), 1000);
    }
  }
  $('#play')?.addEventListener('click', e => celebrate(e.currentTarget, true));
  $('#playAssault')?.addEventListener('click', e => celebrate(e.currentTarget, false));

  /* ---------- kit dialog morph (dropdown morph) ---------- */
  const kitBtn = $('#chooseKit'), kitDialog = $('#kitDialog');
  kitBtn?.addEventListener('click', () => {
    if (!kitDialog || reduced) return;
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
