/* EDEN 悬浮收音机（v11）——按外部原型 eden_radio_floating_overlay_v3.html 一比一移植：
   通栏横幅贴顶、声波满幅、REC 徽标左上、MHz 胶囊+静音+图钉右上、展开=台名行+底部原生滑杆、
   收起=底行小字+信号%、把手拖拽 ±42px 吸附、正文下滑 30px 自动收起（从不自动展开）。
   结构与样式在 index.html + style.css（选择器全部以 #radio 开头），本文件只管状态机与交互。
   对外 API（app.js 调用，勿改签名）：
     EdenRadio.init(hook)  hook={stations,seen,seenTarget,freq,pinned,muted,collapsed,audio,statusText,onLock,onTuneDone}
     EdenRadio.setStations(list)   // [{id,f,name,tag}] 当前世界电台
     EdenRadio.setTarget(id|null)  // 开场调频目标：非 null 进入搜寻态（强制展开、只显该台、把手禁用），锁定后自动收起常驻
     EdenRadio.isSeen(id) / markSeen(id)
     EdenRadio.saveTo(state)
   首次锁定某台的节目文字由 app.js 落进 log（一次性）。 */
(function (global) {
'use strict';

var BAND_MIN = 88, BAND_MAX = 108;
var LOCK_ON = 0.88;          /* 原型：信号 > 0.88 起算锁定 */
var LOCK_MS = 500;           /* 原型：须连续保持 500ms，掉信号按半速衰减 */
var LOCK_WINDOW = 2.2;       /* 原型：sig = 1 - dist/2.2 */
var SCROLL_COLLAPSE = 30;    /* 原型：累计下滑 30px 自动收起 */
var DRAG_SNAP = 42;          /* 原型：把手拖动方向阈值 */
var LOCK_SHOW_MS = 1600;     /* 目标台锁定后"已锁定"展示多久再收起 */
var LOCK_FADE_MS = 3800;     /* 非目标台锁定态显示时长 */

var banner = null, els = {}, ctx = null, hookFn = null;
var stations = [], seen = {}, seenTarget = false, targetIdLast = null;
var freq = 91.5, collapsed = true, pinned = false, muted = false;
var hunting = false, target = null, locked = null, lockedLabel = '', lockedUntil = 0;
var lockHoldMs = 0, startedAt = Date.now(), ready = false;
var lastSig = 0.08;

/* 音频（复用 app.js 的 audio() 单例，别开第二个 AudioContext） */
var actxRef = null, noiseGain = null, carrier = null, carrierGain = null;

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function miniH() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--radio-mini-h')) || 96; }
function fullH() { return clamp(window.innerHeight * 0.46, 250, 460); }
function haptic(p) { if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ---------- 电台与信号（原型 getStations / computeSignal） ---------- */
function getStations() {
  var list = [], i;
  if (hunting) {
    for (i = 0; i < stations.length; i++) if (stations[i].id === target) return [stations[i]];
  }
  for (i = 0; i < stations.length; i++) {
    if (stations[i].id === targetIdLast && seenTarget) continue;   /* 伊甸是信标，用完即隐 */
    else if (target && stations[i].id === target) continue;        /* 搜寻前其他台听不到伊甸 */
    list.push(stations[i]);
  }
  return list;
}
function computeSignal() {
  var list = getStations(), best = { sig: 0.08, station: null };
  for (var i = 0; i < list.length; i++) {
    var dist = Math.abs(freq - list[i].f);
    var sig = Math.max(0.08, 1 - dist / LOCK_WINDOW);
    if (sig > best.sig) best = { sig: sig, station: list[i] };
  }
  return best;
}

/* ---------- 展开 / 收起（原型 setCollapsed） ---------- */
function setCollapsed(next) {
  if (hunting && next) return;                  /* 搜寻伊甸期间不许收起 */
  collapsed = Boolean(next);
  banner.classList.toggle('collapsed', collapsed);
  banner.style.height = '';
  banner.classList.remove('dragging');
  els.toggle.setAttribute('aria-expanded', String(!collapsed));
  resizeCanvas();
}

/* ---------- 文案与读数（原型 updateFreq） ---------- */
function updateFreq(value) {
  freq = clamp(value, BAND_MIN, BAND_MAX);
  els.dial.value = String(Math.round(freq * 10));
  els.freqPill.textContent = freq.toFixed(1) + ' MHz';

  var n = computeSignal();
  lastSig = n.sig;
  var pct = Math.round(n.sig * 100);
  els.signal.textContent = '信号 ' + pct + '%';
  els.miniSignal.textContent = '信号 ' + pct + '%';

  var stationText;
  if (locked) {
    els.freqPill.classList.add('locked');
    els.station.innerHTML = '<strong style="color:var(--radio-amber)">' + lockedLabel + '</strong>';
    stationText = lockedLabel;
  } else if (n.station && n.sig > 0.72) {
    els.freqPill.classList.toggle('locked', hunting);
    els.station.innerHTML = '<strong style="color:' + (hunting ? 'var(--radio-amber)' : 'var(--radio-green)') + '">' +
      n.station.name + '</strong> · ' + (n.station.tag || '');
    stationText = n.station.name + ' · ' + (n.station.tag || '');
  } else {
    els.freqPill.classList.remove('locked');
    els.station.innerHTML = hunting
      ? '<strong>宇宙背景噪声</strong> · 搜寻 ' + targetFreq() + ' MHz'
      : '<strong>干扰噪声</strong> · 左右滑动调频';
    stationText = hunting ? '宇宙背景噪声 · 搜寻中' : '干扰噪声 · 正在扫描';
  }
  els.miniStation.textContent = stationText;
  applyAudio();
}
function targetFreq() {
  for (var i = 0; i < stations.length; i++) if (stations[i].id === (target || targetIdLast)) return stations[i].f.toFixed(1);
  return '104.8';
}

/* ---------- 音频（原型 initAudio / 噪声+载波数值原样） ---------- */
function ensureAudio() {
  if (!hookFn || !hookFn.audio) return;
  var actx = hookFn.audio();
  if (!actx) return;
  actxRef = actx;
  if (actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
  if (noiseGain) return;
  var len = Math.floor(actx.sampleRate * 2);
  var buf = actx.createBuffer(1, len, actx.sampleRate);
  var data = buf.getChannelData(0);
  for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  var noise = actx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  var filter = actx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 1400;
  noiseGain = actx.createGain(); noiseGain.gain.value = 0;
  noise.connect(filter); filter.connect(noiseGain); noiseGain.connect(actx.destination); noise.start();
  carrier = actx.createOscillator(); carrier.type = 'sine'; carrier.frequency.value = 440;
  carrierGain = actx.createGain(); carrierGain.gain.value = 0;
  carrier.connect(carrierGain); carrierGain.connect(actx.destination); carrier.start();
  applyAudio();
}
function applyAudio() {
  if (!noiseGain || !actxRef) return;
  var now = actxRef.currentTime;
  var n = computeSignal();
  var noiseLevel = muted ? 0 : (1 - n.sig * 0.75) * 0.035;
  var toneLevel = muted ? 0 : (n.sig > 0.65 ? (n.sig - 0.65) * 0.14 : 0);
  noiseGain.gain.setTargetAtTime(noiseLevel, now, 0.06);
  carrierGain.gain.setTargetAtTime(toneLevel, now, 0.06);
  var baseHz = hunting ? 528 : (n.station && n.station.f > 95 ? 392 : 293.66);
  carrier.frequency.setTargetAtTime(baseHz + (n.sig - 0.8) * 18, now, 0.06);
}

/* ---------- 锁定（原型 render 里的 hold 判定 + 我们的 onLock 回调） ---------- */
function attemptLock(dt) {
  if (collapsed || dragging !== null) return;
  var n = computeSignal();
  if (n.station && n.sig > LOCK_ON) {
    lockHoldMs += dt;
    if (lockHoldMs >= LOCK_MS) doLock(n.station);
  } else {
    lockHoldMs = Math.max(0, lockHoldMs - dt * 0.5);
  }
}
function doLock(st) {
  lockHoldMs = 0;
  locked = st;
  lockedLabel = (st.id === target) ? '伊甸 · 已锁定' : st.name + ' · 已锁定';
  var isTarget = st.id === target;
  lockedUntil = performance.now() + (isTarget ? LOCK_SHOW_MS : LOCK_FADE_MS);
  var first;
  if (isTarget) { first = !seenTarget; seenTarget = true; targetIdLast = target; }
  else { first = !seen[st.id]; seen[st.id] = 1; }
  haptic([35, 40, 60]);
  updateFreq(isTarget ? st.f : freq);
  if (hookFn && hookFn.onLock) hookFn.onLock(st, first);
  if (isTarget) {
    hunting = false; target = null;
    banner.classList.remove('hunt');
    setTimeout(function () { if (!pinned) setCollapsed(true); }, LOCK_SHOW_MS);
    if (hookFn && hookFn.onTuneDone) hookFn.onTuneDone(st);
  }
}
function clearLock() {
  locked = null; lockedLabel = '';
  updateFreq(freq);
}

/* ---------- 把手：拖拽 + 点击（原型 toggle-btn 逻辑） ---------- */
var dragging = null, ignoreHandleClick = false, lastMoveY = 0;
function onHandleDown(ev) {
  if (hunting) return;
  if (ev.button !== undefined && ev.button !== 0) return;
  dragging = { startY: ev.clientY, startHeight: banner.getBoundingClientRect().height };
  lastMoveY = ev.clientY; ignoreHandleClick = false;
  banner.classList.add('dragging');
  if (els.toggle.setPointerCapture) { try { els.toggle.setPointerCapture(ev.pointerId); } catch (e) {} }
  ev.preventDefault();
}
function onHandleMove(ev) {
  if (!dragging) return;
  var deltaY = ev.clientY - dragging.startY;
  lastMoveY = ev.clientY;
  if (Math.abs(deltaY) > 5) ignoreHandleClick = true;
  banner.style.height = clamp(dragging.startHeight + deltaY, miniH(), fullH()) + 'px';
  resizeCanvas();
}
function finishHandleDrag() {
  if (!dragging) return;
  var deltaY = lastMoveY - dragging.startY;
  if (Math.abs(deltaY) > 8) {
    if (deltaY > DRAG_SNAP) setCollapsed(false);
    else if (deltaY < -DRAG_SNAP) setCollapsed(true);
    else setCollapsed(banner.getBoundingClientRect().height < (miniH() + fullH()) / 2);
  } else {
    banner.classList.remove('dragging');
    banner.style.height = '';
  }
  dragging = null;
}
function onHandleClick(ev) {
  ev.stopPropagation();
  if (ignoreHandleClick) { ignoreHandleClick = false; ev.preventDefault(); return; }
  setCollapsed(!collapsed);
}

/* ---------- 声波区左右拖动调频（原型 tuneStartX） ---------- */
var tuneStartX = null, tuneStartFreq = freq;
function onZoneDown(ev) {
  if (!ev.target.closest || !ev.target.closest('.rd-wavezone')) return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  ensureAudio();
  tuneStartX = ev.clientX; tuneStartFreq = freq;
  if (banner.setPointerCapture) { try { banner.setPointerCapture(ev.pointerId); } catch (e) {} }
}
function onZoneMove(ev) {
  if (tuneStartX === null) return;
  updateFreq(tuneStartFreq + (ev.clientX - tuneStartX) * 0.08);
}
function stopTune() { tuneStartX = null; }

/* ---------- 滚动自动收起（原型：只收不展，图钉忽略） ---------- */
var lastScrollY = window.scrollY || 0, downScroll = 0;
function onScroll() {
  var currentY = window.scrollY || 0, delta = currentY - lastScrollY;
  lastScrollY = currentY;
  if (pinned || hunting) { downScroll = 0; return; }
  if (delta > 0) {
    downScroll += delta;
    if (downScroll > SCROLL_COLLAPSE && !collapsed) { setCollapsed(true); downScroll = 0; }
  } else if (delta < 0) {
    downScroll = 0;
  }
}

/* ---------- 波形画布（原型 render 的原样移植：中线+包络正弦+噪声抖动） ---------- */
function resizeCanvas() {
  if (!ctx) return;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var w = banner.clientWidth, h = banner.clientHeight;
  if (!w || !h) return;
  banner.__cw = Math.round(w * dpr); banner.__ch = Math.round(h * dpr);
  els.scope.width = banner.__cw; els.scope.height = banner.__ch;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawWave(now) {
  var w = banner.clientWidth, h = banner.clientHeight;
  if (!w || !h) return;
  ctx.clearRect(0, 0, w, h);
  var isMini = collapsed;
  var waveTop = 96, waveBottom = h - 56;
  var room = Math.max(28, waveBottom - waveTop);
  var midY = isMini ? h * 0.52 : waveTop + room * 0.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.055)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(w, midY); ctx.stroke();

  var amp = (isMini ? 6 : Math.min(25, room * 0.27)) * (0.25 + lastSig * 0.85);
  var noiseAmount = (1 - lastSig) * (isMini ? 3 : Math.min(9, room * 0.1));
  var waveColor = locked ? '#fbbf24' : (hunting && lastSig > 0.7 ? '#fbbf24' : '#6ee7b7');
  ctx.strokeStyle = waveColor;
  ctx.lineWidth = isMini ? 1.4 : 2.1;
  ctx.beginPath();
  for (var x = 0; x <= w; x += 4) {
    var phase = now * 0.005 + x * (0.025 + (freq - BAND_MIN) * 0.0008);
    var jitter = (Math.random() - 0.5) * noiseAmount;
    var y = midY + Math.sin(phase) * amp * Math.sin((x / Math.max(w, 1)) * Math.PI) + jitter;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/* ---------- 主循环 ---------- */
var lastFrame = 0;
function render(now) {
  var dt = Math.min(now - lastFrame, 80); lastFrame = now;
  var elapsed = Math.floor((now - startedAt) / 1000);
  els.recTime.textContent = 'REC ' + pad2(Math.floor(elapsed / 3600)) + ':' + pad2(Math.floor(elapsed % 3600 / 60)) + ':' + pad2(elapsed % 60);
  if (locked && now > lockedUntil) clearLock();
  var n = computeSignal();
  if (!locked && Math.abs(n.sig - lastSig) > 0.004) updateFreq(freq);   /* 信号条随锁定/台集变化刷新 */
  else lastSig = locked ? 1 : n.sig;
  if (!locked) attemptLock(dt);
  drawWave(now);
  requestAnimationFrame(render);
}

/* ---------- 启动 ---------- */
function init(hook) {
  hookFn = hook || {};
  banner = document.getElementById('radio');
  if (!banner) return;
  var IDS = { scope: 'rdscope', recTime: 'rdrectime', freqPill: 'rdfreqpill', mute: 'rdmute', pin: 'rdpin',
    station: 'rdstation', signal: 'rdsignal', dial: 'rddial', miniStation: 'rdministation',
    miniSignal: 'rdminisignal', cabin: 'rdcabin', toggle: 'rdtoggle' };
  Object.keys(IDS).forEach(function (k) { els[k] = document.getElementById(IDS[k]); });
  ctx = els.scope.getContext('2d');

  stations = (hookFn.stations || []).slice();
  seen = hookFn.seen || {};
  seenTarget = !!hookFn.seenTarget;
  targetIdLast = hookFn.targetSeen || (seenTarget ? 'eden' : null);
  pinned = !!hookFn.pinned; muted = !!hookFn.muted;
  freq = (hookFn.freq && hookFn.freq > BAND_MIN && hookFn.freq < BAND_MAX) ? hookFn.freq : 91.5;

  els.pin.setAttribute('aria-pressed', String(pinned));
  els.pin.title = pinned ? '已固定：滚动时不会自动收起' : '固定横幅';
  els.mute.textContent = muted ? '×' : '♪';

  setCollapsed(hookFn.collapsed !== false);   /* 新档开局直接是调频页，不出现小条 */
  resizeCanvas();
  updateFreq(freq);

  els.toggle.addEventListener('pointerdown', onHandleDown);
  els.toggle.addEventListener('pointermove', onHandleMove);
  els.toggle.addEventListener('pointerup', finishHandleDrag);
  els.toggle.addEventListener('pointercancel', finishHandleDrag);
  els.toggle.addEventListener('lostpointercapture', finishHandleDrag);
  els.toggle.addEventListener('click', onHandleClick);
  banner.addEventListener('pointerdown', onZoneDown);
  banner.addEventListener('pointermove', onZoneMove);
  banner.addEventListener('pointerup', stopTune);
  banner.addEventListener('pointercancel', stopTune);
  els.dial.addEventListener('input', function (ev) { ensureAudio(); updateFreq(Number(ev.target.value) / 10); });
  els.mute.addEventListener('click', function (ev) {
    ev.stopPropagation();
    muted = !muted;
    els.mute.textContent = muted ? '×' : '♪';
    els.mute.setAttribute('aria-pressed', String(muted));
    applyAudio();
  });
  els.pin.addEventListener('click', function (ev) {
    ev.stopPropagation();
    pinned = !pinned;
    els.pin.setAttribute('aria-pressed', String(pinned));
    els.pin.title = pinned ? '已固定：滚动时不会自动收起' : '固定横幅';
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { resizeCanvas(); });
  if ('ResizeObserver' in window) { try { new ResizeObserver(resizeCanvas).observe(banner); } catch (e) {} }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && noiseGain && actxRef) { noiseGain.gain.setTargetAtTime(0, actxRef.currentTime, 0.05); carrierGain.gain.setTargetAtTime(0, actxRef.currentTime, 0.05); }
    else applyAudio();
  });

  /* 首次手势解锁音频 */
  function unlockArm() { ensureAudio(); window.removeEventListener('pointerdown', unlockArm, true); }
  window.addEventListener('pointerdown', unlockArm, true);

  setInterval(function () {
    if (els.cabin && hookFn.statusText) els.cabin.textContent = hookFn.statusText();
  }, 800);
  if (els.cabin && hookFn.statusText) els.cabin.textContent = hookFn.statusText();

  ready = true;
  requestAnimationFrame(render);
}

global.EdenRadio = {
  init: init,
  setStations: function (list) { stations = (list || []).slice(); updateFreq(freq); },
  setTarget: function (id) {
    if (id === target) return;
    target = id || null;
    hunting = !!id;
    if (id) {
      locked = null; lockHoldMs = 0;
      banner.classList.add('hunt');
      setCollapsed(false);                      /* 搜寻态：强制展开 */
    } else {
      banner.classList.remove('hunt');
    }
    updateFreq(freq);
  },
  isSeen: function (id) { return id === targetIdLast ? seenTarget : !!seen[id]; },
  markSeen: function (id) { seen[id] = 1; },
  saveTo: function (state) {
    state.radio = { freq: +freq.toFixed(1), seen: seen, pinned: !!pinned, muted: !!muted, collapsed: !!collapsed, targetSeen: targetIdLast };
    if (seenTarget) state.seenTarget = 1;
  },
  isReady: function () { return ready; }
};
})(window);
