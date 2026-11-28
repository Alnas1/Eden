/* EDEN 悬浮收音机（v10）——移植自外部原型 eden_radio_floating_overlay_v3.html，深色悬浮设备风。
   结构/样式在 index.html + style.css（选择器全部以 #radio 开头），本文件只管状态机与交互。
   对外 API（app.js 调用，勿改签名）：
     EdenRadio.hook({stations, tuneTarget, onLock, onTuneDone, statusText})
     EdenRadio.setStations(list)   // [{id,f,name,tag}] 当前世界电台（目标台排最前）
     EdenRadio.setTarget(id|null)  // 开场调频目标，非 null 时展开并显示"未知频率"扫描态
     EdenRadio.isSeen(id)
     EdenRadio.saveTo(state)       // 写 state.radio={freq,seen,pinned,muted,collapsed}
   首次锁定某台后由 app.js 在 log 里落该台的节目文字（一次性）。 */
(function (global) {
'use strict';

var BAND = { min: 88, max: 108, target: 104.8 };
var LOCK_ON = 0.86;            /* 锁定所需信号 */
var LOCK_MS = 600;             /* 信号须连续保持的时长(ms) */
var LOCK_WINDOW = 2.2;         /* 每台可被搜到的半宽 MHz */
var EXPAND_TRIGGER = 70, COLLAPSE_TRIGGER = 170, REST_H = 96;
var FLING = 950, FAST_SNAP = 110, SLOW_HOLD = 1500, LOCK_LINGER = 3800;

var S = null, els = {}, audio = null, unlockArm = null;
var wave, waveCtx, dial, dialCtx;
var stations = [], seen = {}, seenTarget = false;
var dragging = null, downAt = 0, lastClientY = 0, lastTime = 0, velocity = 0, wasOver = false;
var suppressClick = false, tuneActive = false, hookFn = null, first = false;
var recClockT = null, keepT = null, revealT = null, lastAuto = 0;
var lastTick = 0, lastAudio = 0, lastMove = 0, scrollTimer = 0, docPointerAt = 0;
var reduceMotion = false, ready = false;

/* ---------- 工具 ---------- */
function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
function clampSignal(v) { return clamp(v, 0, 1); }
function clampHeight(v) { return clamp(v, 86, Math.max(200, S.getBoundingClientRect().height * 0.78)); }
function haptic(pattern) { if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} } }
function fmtTime(sec) {
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function currentStations() {
  return stations.filter(function (x) { return !x.hidden || seen[x.id] || seenTarget; });
}
function nearestStation() {
  var list = currentStations(), best = null, d = 1e9;
  for (var i = 0; i < list.length; i++) {
    var dist = Math.abs(list[i].f - S.freq);
    if (dist < d) { d = dist; best = list[i]; }
  }
  return { station: best, distance: d };
}
function signalStrength() {
  if (S.locked) return 1;
  var n = nearestStation();
  if (!n.station) return clampSignal(0.04 + Math.random() * 0.03);
  var t = clamp(n.distance / LOCK_WINDOW, 0, 1);
  var base = Math.pow(1 - t, 2.2);
  var targetBoost = tuneActive && n.station.id === S.target ? 0.35 : 0;
  return clampSignal(base + targetBoost + (Math.random() - 0.5) * 0.06);
}
function radioStateText() {
  if (S.locked) return '已锁定 · ' + S.locked.name;
  if (tuneActive) return '未知频率 · 正在扫描';
  if (nearestStation().station && S.signal > 0.25) return '正在接收 · ' + nearestStation().station.name;
  return '干扰噪声 · 正在扫描';
}

/* ---------- 音频（复用 app.js 的全局 audio() 单例，别开第二个 AudioContext） ---------- */
function ensureAudio() {
  var actx = hookFn.audio();
  if (!actx) return null;
  if (!audio) {
    audio = { actx: actx, master: actx.createGain(), noise: null, carrier: null, cGain: null };
    audio.master.gain.value = 0;
    audio.master.connect(actx.destination);
  }
  if (audio.actx.state === 'suspended') { try { audio.actx.resume(); } catch (e) {} }
  if (!audio.noise) {
    var len = Math.floor(audio.actx.sampleRate * 0.7);
    var buf = audio.actx.createBuffer(1, len, audio.actx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    var src = audio.actx.createBufferSource(); src.buffer = buf; src.loop = true;
    var f = audio.actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.5;
    var ng = audio.actx.createGain(); ng.gain.value = 0.12;
    src.connect(f); f.connect(ng); ng.connect(audio.master); src.start();
    audio.noise = ng;
  }
  if (!audio.carrier) {
    var o = audio.actx.createOscillator(); o.type = 'triangle'; o.frequency.value = 620;
    var cg = audio.actx.createGain(); cg.gain.value = 0.02;
    o.connect(cg); cg.connect(audio.master); o.start();
    audio.carrier = o; audio.cGain = cg;
  }
  return audio;
}
function updateAudio() {
  if (!audio || S.muted) return;
  var t = audio.actx.currentTime;
  audio.master.gain.setTargetAtTime(S.collapsed ? 0.01 : 0.1, t, 0.12);
  audio.noise.gain.setTargetAtTime(0.015 + (1 - S.signal) * 0.2, t, 0.12);
  var n = nearestStation();
  audio.carrier.frequency.setTargetAtTime(360 + (n.station ? n.station.f * 5 : S.freq * 3), t, 0.12);
  audio.cGain.gain.setTargetAtTime(0.002 + S.signal * 0.045, t, 0.12);
}
function lockChirp() {
  if (S.muted) return;
  var a = ensureAudio(); if (!a) return;
  try {
    var t = a.actx.currentTime;
    var o = a.actx.createOscillator(), g = a.actx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(104.8 * 8, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g); g.connect(a.master); o.start(t); o.stop(t + 0.65);
  } catch (e) {}
}

/* ---------- 波形画布 ---------- */
function fitWave() {
  var r = wave.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  wave.width = Math.max(1, Math.round(r.width * dpr));
  wave.height = Math.max(1, Math.round(r.height * dpr));
  waveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawWave(now) {
  var w = wave.clientWidth, h = wave.clientHeight, mid = h / 2, step = Math.max(4, w / 72), x = 0;
  waveCtx.clearRect(0, 0, w, h);
  waveCtx.lineCap = 'round';
  waveCtx.strokeStyle = 'rgba(124,255,178,.10)'; waveCtx.lineWidth = 1;
  waveCtx.beginPath(); waveCtx.moveTo(0, mid); waveCtx.lineTo(w, mid); waveCtx.stroke();
  while (x < w) {
    var center = 1 - Math.abs(x - w / 2) / (w / 2);
    var noise = 4 + Math.random() * 20 * (1 - S.signal);
    var tone = Math.sin(x * 0.07 + now * 0.006) * (8 + 42 * S.signal) * (0.2 + center);
    var amp = clamp(Math.abs(noise + tone) * (S.muted ? 0.22 : 1), 1, h * 0.4);
    var hot = S.signal > 0.72 && Math.abs(x - w / 2) < w * 0.12;
    waveCtx.strokeStyle = hot ? 'rgba(255,208,132,.95)' : (S.signal > 0.72 ? 'rgba(124,255,178,.72)' : 'rgba(191,222,211,.38)');
    waveCtx.lineWidth = hot ? 3 : 2;
    waveCtx.beginPath(); waveCtx.moveTo(x, mid - amp); waveCtx.lineTo(x, mid + amp); waveCtx.stroke();
    x += step;
  }
  var x2 = w / 2 + Math.sin(now * 0.0016) * 2;
  waveCtx.strokeStyle = S.signal > 0.72 ? 'rgba(255,208,132,.95)' : 'rgba(124,255,178,.62)';
  waveCtx.lineWidth = 2; waveCtx.beginPath(); waveCtx.moveTo(x2, h * 0.1); waveCtx.lineTo(x2, h * 0.9); waveCtx.stroke();
}

/* ---------- 调频刻度尺 ---------- */
function fitDial() {
  var r = dial.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  dial.width = Math.max(1, Math.round(r.width * dpr));
  dial.height = Math.max(1, Math.round(r.height * dpr));
  dialCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawDial() {
  var w = dial.clientWidth, h = dial.clientHeight;
  dialCtx.clearRect(0, 0, w, h);
  var span = BAND.max - BAND.min;
  function fx(v) { return clamp((v - BAND.min) / span, 0, 1) * w; }
  dialCtx.strokeStyle = 'rgba(124,255,178,.08)'; dialCtx.lineWidth = 1;
  dialCtx.beginPath(); dialCtx.moveTo(0, h - 9); dialCtx.lineTo(w, h - 9); dialCtx.stroke();
  for (var f = 88; f <= 108; f += 0.5) {
    var major = Math.abs(f % 2) < 0.01;
    dialCtx.strokeStyle = major ? 'rgba(191,222,211,.35)' : 'rgba(191,222,211,.13)';
    dialCtx.lineWidth = major ? 1.2 : 1;
    var th = major ? 11 : 6;
    dialCtx.beginPath(); dialCtx.moveTo(fx(f) + .5, h - 13); dialCtx.lineTo(fx(f) + .5, h - 13 - th); dialCtx.stroke();
  }
  for (var i = 0; i < stations.length; i++) {
    var x = fx(stations[i].f);
    dialCtx.fillStyle = stations[i].id === S.target ? 'rgba(255,208,132,.9)' : 'rgba(124,255,178,.82)';
    dialCtx.beginPath(); dialCtx.arc(x, h - 30, stations[i].id === S.target ? 3.2 : 2.6, 0, Math.PI * 2); dialCtx.fill();
  }
  var cx = fx(S.freq);
  dialCtx.fillStyle = '#ffd084';
  dialCtx.beginPath(); dialCtx.moveTo(cx, 2); dialCtx.lineTo(cx + 5, 10); dialCtx.lineTo(cx - 5, 10); dialCtx.closePath(); dialCtx.fill();
  dialCtx.fillRect(cx - 1, 10, 2, h - 23);
}

/* ---------- 布局与呈现 ---------- */
function setHeight(h, animate) {
  S.height = clampHeight(h);
  S.root.style.transition = animate ? 'height .46s cubic-bezier(.2,.9,.15,1)' : 'none';
  S.root.style.height = S.height + 'px';
}
function updateVisualHeight(force) {
  var h = els.radio.getBoundingClientRect().height;
  if (Math.abs(h - S.visualHeight) > 1 || force) { S.visualHeight = h; updateScrollGuard(true); }
}
function updateScrollGuard(force) {
  if (!force && Math.abs((S.visualHeight || 0) - S.visualHeight) < 1) return;
  document.documentElement.style.setProperty('--radio-h', Math.round(S.visualHeight || 0) + 'px');
}
function updateReadout() {
  els.freq.textContent = S.freq.toFixed(1);
  els.sig.textContent = Math.round(S.signal * 100) + '%';
  els.sig.style.color = S.signal > 0.72 ? 'var(--radio-amber)' : 'var(--radio-mint)';
  els.miniSignal.textContent = Math.round(S.signal * 100) + '%';
  var n = nearestStation();
  els.station.textContent = S.locked ? S.locked.name : (tuneActive ? '未知频率' : (n.station && S.signal > 0.25 ? n.station.name : '干扰噪声'));
  els.tag.textContent = S.locked ? S.locked.tag : (tuneActive ? '目标附近请停留 0.5 秒' : '宇宙背景噪声');
  els.miniStation.textContent = radioStateText();
  els.reticle.classList.toggle('hot', S.signal > 0.72);
  els.waveWrap.classList.toggle('is-strong', S.signal > 0.72);
  els.waveWrap.classList.toggle('is-lock', !!S.locked);
  els.root.classList.toggle('is-tune', tuneActive);
}
function renderStations() {
  var list = currentStations();
  els.dots.innerHTML = '';
  for (var i = 0; i < list.length; i++) {
    var st = list[i];
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'dot';
    b.setAttribute('aria-label', '调至 ' + st.name + ' ' + st.f.toFixed(1));
    b.innerHTML = '<i></i><em>' + st.f.toFixed(1) + '</em><span class="dn">' + st.name + '</span>';
    (function (f) { b.onclick = function () { tuneTo(f); }; })(st.f);
    els.dots.appendChild(b);
  }
}
function tuneTo(f) {
  S.freq = clamp(f, BAND.min, BAND.max); updateReadout(); drawDial();
  if (els.root.classList.contains('mini')) els.root.classList.remove('mini');
  haptic(8);
}

/* ---------- 展开 / 收起 ---------- */
function applyState() {
  els.root.classList.toggle('mini', S.collapsed);
  els.root.classList.toggle('is-pinned', !!S.pinned);
  els.pin.setAttribute('aria-pressed', S.pinned ? 'true' : 'false');
  els.pin.textContent = S.pinned ? '📌' : '○';
  els.mute.textContent = S.muted ? '🔇' : '♪';
  els.mute.setAttribute('aria-pressed', S.muted ? 'true' : 'false');
  if (S.collapsed) { stopRec(); } else { startRec(); updateAudio(); }
}
function setCollapsed(collapsed, reason) {
  S.collapsed = collapsed; S.collapseReason = collapsed ? reason : '';
  var h = collapsed ? REST_H : S.openHeight;
  setHeight(h, !dragging);
  applyState();
  if (!collapsed) {
    S.root.style.transition = 'height .46s cubic-bezier(.2,.9,.15,1)';
    requestAnimationFrame(function () { requestAnimationFrame(function () { fitWave(); updateVisualHeight(true); }); });
    if (reason === 'manual-open') clearLockVisual();
  }
}
function clearLockVisual() {
  els.reticle.classList.remove('locked');
  els.reticle.querySelector('span').textContent = '';
  clearTimeout(lockT); lockT = null;
}
function openRadio(reason) {
  if (S.locked) startKeep();
  if (!S.pinned) {
    S.autoCollapseAt = Date.now() + SLOW_HOLD;
    clearTimeout(keepT); keepT = null;
  }
  setCollapsed(false, reason || 'manual-open');
  setTimeout(function () {
    if (!S.collapsed) S.openHeight = els.radio.getBoundingClientRect().height;
  }, 520);
}
function maybeAutoCollapse() {
  if (S.pinned || S.collapsed || !S.autoCollapseAt) return;
  if (Date.now() < S.autoCollapseAt) return;
  if (Math.abs(window.scrollY - S.lastScrollY) > 1) { S.lastScrollY = window.scrollY; S.autoCollapseAt = Date.now() + SLOW_HOLD; return; }
  setCollapsed(true, 'slow-scroll');
}
function startRec() {
  if (recClockT) return;
  var clock = els.rec.querySelector('time');
  recClockT = setInterval(function () { clock.textContent = fmtTime(Math.max(0, Math.round((Date.now() - S.startedAt) / 1000))); }, 1000);
}
function stopRec() { clearInterval(recClockT); recClockT = null; }

/* ---------- 指针交互：把手拖拽 / 声波调频 / 正文滚动自动收起 ---------- */
var lockT = null;
function onDown(e) {
  if (e.target.closest && e.target.closest('.icon-btn')) return;
  downAt = { x: e.clientX, y: e.clientY }; lastClientY = e.clientY;
  lastTime = performance.now(); velocity = 0;
  var waveHit = e.target === els.wave || (e.target.closest && e.target.closest('.wave-area'));
  dragging = waveHit ? 'wave' : (e.target === els.toggle || (e.target.closest && e.target.closest('#rdtoggle')) ? 'handle' : null);
  if (!dragging) return;
  suppressClick = false;
  S.drag = { startY: e.clientY, startCollapsed: S.collapsed, baseH: S.height };
  S.root.classList.add('dragging');
  S.autoCollapseAt = 0; clearTimeout(keepT);
  if (dragging === 'handle') els.root.setPointerCapture && els.root.setPointerCapture(e.pointerId);
  e.preventDefault();
}
function onMove(e) {
  var now = performance.now(), dt = Math.max(16, now - lastTime);
  velocity = (e.clientY - lastClientY) / dt * 1000; lastClientY = e.clientY; lastTime = now;
  if (!dragging) return;
  var dy = e.clientY - downAt.y;
  if (Math.abs(e.clientX - downAt.x) + Math.abs(dy) > 8) suppressClick = true;
  if (dragging === 'handle') {
    setHeight(S.drag.startCollapsed ? REST_H + Math.max(0, dy) : S.drag.baseH + dy, false);
  } else if (dragging === 'wave') {
    /* 左右划 = 调频，dx*0.08 */
    S.freq = clamp(S.freq + (e.movementX || 0) * 0.08, BAND.min, BAND.max);
    updateReadout(); drawDial();
    if (!S.collapsed) S.autoCollapseAt = Date.now() + SLOW_HOLD;
  }
}
function onUp() {
  if (dragging === 'wave') {
    dragging = null; S.root.classList.remove('dragging');
    return;
  }
  if (dragging === 'handle') {
    var dy = lastClientY - S.drag.startY;
    var collapse;
    if (velocity > FLING) collapse = false;                 /* 快甩下 = 开 */
    else if (velocity < -FLING) collapse = true;            /* 快推上 = 收 */
    else collapse = S.drag.startCollapsed ? dy < EXPAND_TRIGGER : dy < -COLLAPSE_TRIGGER;
    dragging = null; S.root.classList.remove('dragging');
    setCollapsed(collapse, 'drag');
  }
}
function onWheel(e) {
  var over = els.root.contains(e.target);
  if (over) { S.autoCollapseAt = Date.now() + SLOW_HOLD; clearTimeout(scrollTimer); scrollTimer = setTimeout(maybeAutoCollapse, 180); return; }
  if (e.deltaY > 4 && !S.collapsed && !S.pinned && !dragging) {
    var now = Date.now();
    if (now - lastAuto > 1000) { lastAuto = now; setCollapsed(true, 'page-scroll'); }
  }
}

/* ---------- 锁定 ---------- */
function attemptLock() {
  var n = nearestStation();
  var nearTarget = tuneActive && n.station && n.station.id === S.target;
  var ok = S.signal >= LOCK_ON && n.station && (nearTarget || n.distance <= LOCK_WINDOW);
  if (!ok) {
    els.reticle.classList.remove('holding');
    if (lockT) { clearTimeout(lockT); lockT = null; els.reticle.querySelector('span').textContent = ''; }
    return;
  }
  if (lockT) return;
  els.reticle.classList.add('holding');
  els.reticle.querySelector('span').textContent = nearTarget ? '锁定中 · 伊甸' : '锁定中';
  lockT = setTimeout(function () { doLock(n.station); }, LOCK_MS);
}
function doLock(st) {
  lockT = null;
  S.locked = st; els.reticle.classList.remove('holding'); els.reticle.classList.add('locked');
  els.reticle.querySelector('span').textContent = st.id === S.target ? '伊甸 · 已锁定' : '已锁定 · ' + st.name;
  haptic([0, 18, 40, 10]); lockChirp();
  S.autoCollapseAt = Date.now() + LOCK_LINGER;
  clearTimeout(revealT);
  revealT = setTimeout(function () {
    if (!S.locked || S.locked.id !== st.id) return;
    els.reticle.classList.remove('locked'); els.reticle.querySelector('span').textContent = '';
    S.locked = null; updateReadout();
  }, LOCK_LINGER);
  if (st.id === S.target) { first = !seenTarget; seenTarget = true; }
  else { first = !seen[st.id]; seen[st.id] = 1; }
  updateReadout();
  if (hookFn && hookFn.onLock) hookFn.onLock(st, first);
  if (st.id === S.target && hookFn && hookFn.onTuneDone) {
    tuneActive = false; S.target = null;
    hookFn.onTuneDone(st);
  }
}

/* ---------- 主循环（rAF：信号衰减 + 波形） ---------- */
function tick(now) {
  if (!lastTick) lastTick = now;
  var dt = Math.min(120, now - lastTick); lastTick = now;
  if (S.locked) S.signal = 1;
  else {
    var target = signalStrength();
    S.signal += (target - S.signal) * Math.min(1, dt / 170);
  }
  if (now - lastAudio > 140) { lastAudio = now; updateAudio(); }
  if (!S.collapsed) { drawWave(now); if (!dragging) attemptLock(); }
  if (!dragging) maybeAutoCollapse();
  updateReadout();
  requestAnimationFrame(tick);
}

/* ---------- 启动 ---------- */
function init(hook) {
  hookFn = hook || {};
  S = {
    freq: (hookFn.freq && hookFn.freq > BAND.min && hookFn.freq < BAND.max) ? hookFn.freq : 91.5,
    signal: 0.06, height: 278, visualHeight: 96, openHeight: 278,
    collapsed: hookFn.collapsed !== false, pinned: !!hookFn.pinned, muted: !!hookFn.muted,
    locked: null, lastScrollY: window.scrollY, autoCollapseAt: 0, collapseReason: 'boot',
    startedAt: Date.now(), lastY: 0, root: null
  };
  seen = hookFn.seen || {};
  seenTarget = !!hookFn.seenTarget;
  stations = hookFn.stations || [];
  reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var IDS = { radio: 'radio', root: 'rdradio', toggle: 'rdtoggle', station: 'rdstation', tag: 'rdtag',
    waveWrap: 'rdwaveWrap', wave: 'rdwave', freq: 'rdfreq', sig: 'rdsig', dots: 'rddots',
    dial: 'rddial', reticle: 'rdreticle', rec: 'rdrec', miniStation: 'rdminiStation',
    miniSignal: 'rdminiSignal', pin: 'rdpin', mute: 'rdmute' };
  Object.keys(IDS).forEach(function (k) { els[k] = document.getElementById(IDS[k]); });
  wave = els.wave; dial = els.dial;
  waveCtx = wave.getContext('2d'); dialCtx = dial.getContext('2d');
  fitWave(); fitDial();
  stations = (hookFn.stations || []).slice();
  renderStations(); applyState(); updateReadout(); drawDial();
  document.body.classList.add('has-radio');
  updateScrollGuard(true);
  ready = true;

  els.root.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('scroll', function () {
    if (!S.collapsed && !S.pinned && !dragging && window.scrollY - S.lastScrollY > 26) {
      setCollapsed(true, 'page-scroll');
    }
    S.lastScrollY = window.scrollY;
  }, { passive: true });
  els.pin.onclick = function () { S.pinned = !S.pinned; if (S.pinned) S.autoCollapseAt = 0; else S.autoCollapseAt = Date.now() + SLOW_HOLD; applyState(); };
  els.mute.onclick = function () { S.muted = !S.muted; applyState(); if (audio) audio.master.gain.setTargetAtTime(S.muted ? 0 : 0.1, audio.actx.currentTime, 0.1); };
  els.rec.onclick = function () { if (suppressClick) return; els.root.classList.contains('mini') ? openRadio('tap') : setCollapsed(true, 'tap'); };
  els.waveWrap.onclick = function (e) {
    if (suppressClick) { suppressClick = false; return; }
    if (e.target.closest('.icon-btn')) return;
    if (els.root.classList.contains('mini')) return;
    ensureAudio();
  };
  /* 触屏调频：拖动 movementX 在 touch 下不总可用，用差分兜底 */
  els.root.addEventListener('touchmove', function (e) {
    if (dragging !== 'wave') return;
    var t = e.touches[0];
    if (t && lastTouchX != null) {
      S.freq = clamp(S.freq + (t.clientX - lastTouchX) * 0.08, BAND.min, BAND.max);
      updateReadout(); drawDial();
    }
    lastTouchX = t ? t.clientX : null;
  }, { passive: true });
  els.root.addEventListener('touchstart', function (e) { lastTouchX = e.touches[0] ? e.touches[0].clientX : null; }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden && audio) audio.master.gain.setTargetAtTime(0, audio.actx.currentTime, 0.05); });

  /* 首次手势解锁音频 */
  unlockArm = function () {
    ensureAudio();
    window.removeEventListener('pointerdown', unlockArm, true);
    unlockArm = null;
  };
  window.addEventListener('pointerdown', unlockArm, true);

  window.addEventListener('resize', function () { fitWave(); fitDial(); updateVisualHeight(true); });
  setInterval(function () {
    if (hookFn.statusText) { var el = document.getElementById('rdcabin'); if (el) el.textContent = hookFn.statusText(); }
  }, 800);

  setCollapsed(S.collapsed, 'boot');
  requestAnimationFrame(tick);
}
var lastTouchX = null;

global.EdenRadio = {
  init: init,
  setStations: function (list) { stations = list || []; renderStations(); },
  setTarget: function (id, opts) {
    S.target = id; tuneActive = !!id;
    if (id) { seenTarget = false; openRadio('tune'); clearTimeout(keepT); }
  },
  isSeen: function (id) { return id === S.target ? seenTarget : !!seen[id]; },
  saveTo: function (state) {
    state.radio = { freq: +S.freq.toFixed(1), seen: seen, pinned: !!S.pinned, muted: !!S.muted, collapsed: !!S.collapsed };
    if (seenTarget) state.seenTarget = 1;
  },
  markSeen: function (id) { seen[id] = 1; },
  isReady: function () { return ready; }
};
})(window);
