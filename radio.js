/* EDEN 收音机（v16）——与正文上下分屏：
   #radio 是 #app 的第一个子元素，自己占高度；#content-scroll 吃掉剩下的高度并独立滚动。
   v16 改动：
   1) 删掉底部频率滑杆（.rd-tuner），调频只靠声波区左右拖动；
   2) 修锁定黄色卡住：锁定过期统一走 clearLock()，锁定期间不画黄波、台名行不用内联色，
      离开锁定态必然回到当前世界主题色；
   3) 展开/收起不再补偿滚动位置——固定的是文档滚动位置本身，横幅收起可以吃掉一部分可见文字，
      再次展开也不跳回原处（阅读位置由 app.js 的 tabScroll 负责跨页签保存）。
   结构在 index.html，样式在 style.css（选择器以 #radio/.rd- 开头），本文件只管状态机与交互。
   对外 API（app.js 调用，勿改签名）：
     EdenRadio.init(hook)  hook={stations,seen,seenTarget,freq,pinned,muted,collapsed,audio,onLock,onTuneDone}
     EdenRadio.setStations(list)   // [{id,f,name,tag}] 当前世界电台
     EdenRadio.setTarget(id|null)  // 开场调频目标：非 null 进入搜寻态（强制展开、只显该台、把手禁用），锁定后自动收起常驻
     EdenRadio.setWorld(name)      // 顶部左端的世界名（app.js 按 state.world 传）
     EdenRadio.setPhoto(src)       // 世界照片铺满整块收音机（app.js 按 state.world 的 img 传）
     EdenRadio.setFocusView(on)    // 对焦小游戏「夺舍」收音机：强制展开、藏起控件，让热气球占中
     EdenRadio.isSeen(id) / markSeen(id)
     EdenRadio.saveTo(state)
   首次锁定某台的节目文字由 app.js 落进 log（一次性）。 */
(function (global) {
'use strict';

var BAND_MIN = 88, BAND_MAX = 108;
var LOCK_ON = 0.88;          /* 信号 > 0.88 起算锁定 */
var LOCK_MS = 500;           /* 须连续保持 500ms，掉信号按半速衰减 */
var LOCK_WINDOW = 2.2;       /* sig = 1 - dist/2.2 */
var SCROLL_COLLAPSE = 30;    /* 累计下滑 30px 自动收起 */
var DRAG_SNAP = 42;          /* 把手拖动方向阈值 */
var LOCK_SHOW_MS = 1600;     /* 目标台锁定后"已锁定"展示多久再收起 */
var LOCK_FADE_MS = 3800;     /* 非目标台锁定态显示时长 */
var TRANS_MS = 320;          /* 与 CSS 高度过渡 .3s 对齐 */

var banner = null, scroller = null, ctx = null, hookFn = null, els = {};
var stations = [], seen = {}, seenTarget = false, targetIdLast = null;
var freq = 91.5, collapsed = true, pinned = false, muted = false;
var hunting = false, target = null, locked = null, lockedLabel = '', lockedUntil = 0;
var lockHoldMs = 0, ready = false;
var lastSig = 0.08;
var themeAccent = '#6ee7b7';
/* v14：世界照片 + 对焦夺舍态 */
var photo = 'space.jpg', focusing = false;

/* 音频（复用 app.js 的 audio() 单例，别开第二个 AudioContext） */
var actxRef = null, noiseGain = null, carrier = null, carrierGain = null;

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
function escapeHTML(value) {
  return String(value == null ? '' : value).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}
function safeTop() { return banner ? (parseFloat(getComputedStyle(banner).paddingTop) || 0) : 0; }
function miniH() {
  var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--radio-mini-h'));
  return (v || 72) + safeTop();
}
function fullH() { return clamp(window.innerHeight * 0.36, 220, 360) + safeTop(); }
function haptic(p) { if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ---------- 电台与信号 ---------- */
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

/* 展开/收起时的高度过渡本身会引发一次 scroll 事件（可用高度变了，位置会被夹回），
   这段时间里的滚动不算"玩家在往下翻"，否则刚展开就又被自动收起。 */
var scrollGuardUntil = 0;

/* ---------- 展开 / 收起 ----------
   v16：不做滚动补偿。keepTop 只在一种情况下还原——收起时内容被夹到顶（scrollTop 被浏览器
   强行归零），展开恢复高度后把玩家的位置还给他。其余情况一律不动滚动位置：
   横幅收起可以吃掉一部分当前可见文字，正文不许跟着跳动。 */
var transTimer = 0;
function setCollapsed(next) {
  if (hunting && next) return;                  /* 搜寻伊甸期间不许收起 */
  if (focusing && next) return;                 /* 对焦小游戏夺舍期间不许收起 */
  var keepTop = scroller ? scroller.scrollTop : 0;
  var wasPinnedBottom = scroller && keepTop <= 1 && !collapsed &&
    scroller.scrollHeight - scroller.clientHeight > 40;   /* 收起前贴着顶部且内容够长：夹零属于被动归零 */
  collapsed = Boolean(next);
  downScroll = 0;
  /* v25：收起/展开不再退出"只看图"——收音机与图片各有自己的正常态和窄条态，
     收起只是变矮，照片模式原样保留（再点开还是图片，不会跳回收音机机身）。 */
  scrollGuardUntil = performance.now() + TRANS_MS + 150;
  banner.classList.toggle('collapsed', collapsed);
  banner.style.height = '';
  banner.classList.remove('dragging');
  if (els.toggle) els.toggle.setAttribute('aria-expanded', String(!collapsed));
  syncZoneAccessibility();
  clearTimeout(transTimer);
  transTimer = setTimeout(function () {
    resizeCanvas();
    if (scroller && wasPinnedBottom && Math.abs(scroller.scrollTop - keepTop) > 1) {
      scroller.scrollTop = keepTop;             /* 只还原"被夹零"的那一种 */
    }
    lastScrollY = scroller ? scroller.scrollTop : 0;
    downScroll = 0;
  }, TRANS_MS);
}

/* ---------- 文案与读数 ---------- */
function updateFreq(value) {
  freq = clamp(value, BAND_MIN, BAND_MAX);
  /* v16：锁定过期统一在这里清除（原来这里只清 locked 不清 lockedLabel，主循环又清一遍，
     两条路径不同步导致黄态残留）。主循环 render() 里也有同一条兜底。 */
  if (locked && !hunting && performance.now() > lockedUntil) clearLock();
  els.freqPill.textContent = freq.toFixed(1) + ' MHz';
  if (els.zone) els.zone.setAttribute('aria-valuenow', freq.toFixed(1));

  var n = computeSignal();
  lastSig = n.sig;
  var pct = Math.round(n.sig * 100);
  els.signal.textContent = pct + '%';

  if (locked) {
    els.freqPill.classList.add('locked');
    els.station.innerHTML = '<strong class="lk">' + escapeHTML(lockedLabel) + '</strong>';
  } else if (n.station && n.sig > 0.72) {
    els.freqPill.classList.toggle('locked', hunting);
    els.station.innerHTML = '<strong>' + escapeHTML(n.station.name) + '</strong> · ' + escapeHTML(n.station.tag || '');
  } else {
    els.freqPill.classList.remove('locked');
    els.station.innerHTML = hunting
      ? '<strong>宇宙背景噪声</strong> · 搜寻 ' + targetFreq() + ' MHz'
      : '<strong>干扰噪声</strong> · 左右滑动调频';
  }
  applyAudio();
}
function targetFreq() {
  for (var i = 0; i < stations.length; i++) if (stations[i].id === (target || targetIdLast)) return stations[i].f.toFixed(1);
  return '104.8';
}

function syncZoneAccessibility() {
  if (els.zone) els.zone.tabIndex = (!collapsed && !focusing) ? 0 : -1;
}

function syncThemeAccent() {
  var value = getComputedStyle(document.documentElement).getPropertyValue('--radio-accent').trim();
  themeAccent = value || '#6ee7b7';
}

/* ---------- 音频（噪声+载波） ---------- */
/* v28b：收音机没到手（body.no-radio）时不建噪声流、环境音归零——面板只留底图地力作视觉参照 */
function radioDormant() {
  try { return document.body.classList.contains('no-radio'); } catch (e) { return false; }
}
function ensureAudio() {
  if (!hookFn || !hookFn.audio) return;
  if (radioDormant()) return;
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
  var silent = muted || radioDormant();
  var noiseLevel = silent ? 0 : (1 - n.sig * 0.75) * 0.035;
  var toneLevel = silent ? 0 : (n.sig > 0.65 ? (n.sig - 0.65) * 0.14 : 0);
  noiseGain.gain.setTargetAtTime(noiseLevel, now, 0.06);
  carrierGain.gain.setTargetAtTime(toneLevel, now, 0.06);
  var baseHz = hunting ? 528 : (n.station && n.station.f > 95 ? 392 : 293.66);
  carrier.frequency.setTargetAtTime(baseHz + (n.sig - 0.8) * 18, now, 0.06);
}

/* ---------- 锁定（hold 判定 + onLock 回调） ---------- */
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
  locked = null; lockedLabel = ''; lockedUntil = 0;
  updateFreq(freq);
}

/* ---------- 把手：拖拽 + 点击。拖动用 rAF 合并，避免每个 pointermove 都改布局/重设画布 ---------- */
var dragging = null, ignoreHandleClick = false, lastMoveY = 0, pendingH = 0, rafDrag = false;
function onHandleDown(ev) {
  if (hunting || focusing) return;
  if (ev.button !== undefined && ev.button !== 0) return;
  dragging = { startY: ev.clientY, startHeight: banner.getBoundingClientRect().height };
  lastMoveY = ev.clientY; ignoreHandleClick = false;
  banner.classList.add('dragging');
  if (els.toggle.setPointerCapture) { try { els.toggle.setPointerCapture(ev.pointerId); } catch (e) {} }
  ev.preventDefault();
}
function onHandleMove(ev) {
  if (!dragging) return;
  lastMoveY = ev.clientY;
  var deltaY = ev.clientY - dragging.startY;
  if (Math.abs(deltaY) > 5) ignoreHandleClick = true;
  pendingH = clamp(dragging.startHeight + deltaY, miniH(), fullH());
  if (!rafDrag) {
    rafDrag = true;
    requestAnimationFrame(function () {
      rafDrag = false;
      if (dragging) banner.style.height = pendingH + 'px';
    });
  }
}
function finishHandleDrag() {
  if (!dragging) return;
  var deltaY = lastMoveY - dragging.startY;
  var h = banner.getBoundingClientRect().height;
  dragging = null;
  if (Math.abs(deltaY) > 8) {
    if (deltaY > DRAG_SNAP) setCollapsed(false);
    else if (deltaY < -DRAG_SNAP) setCollapsed(true);
    else setCollapsed(h < (miniH() + fullH()) / 2);
  } else {
    banner.classList.remove('dragging');
    banner.style.height = '';
    resizeCanvas();
  }
}
function onHandleClick(ev) {
  ev.stopPropagation();
  if (focusing) return;
  if (ignoreHandleClick) { ignoreHandleClick = false; ev.preventDefault(); return; }
  setCollapsed(!collapsed);
}

/* ---------- 声波区左右拖动调频（v16：唯一的调频入口） ---------- */
var tuneStartX = null, tuneStartFreq = freq, tuneMoved = false, tuneMovedAt = 0;
function onZoneDown(ev) {
  if (focusing) return;
  if (!ev.target.closest || !ev.target.closest('.rd-wavezone')) return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  ensureAudio();
  tuneStartX = ev.clientX; tuneStartFreq = freq; tuneMoved = false;
  if (banner.setPointerCapture) { try { banner.setPointerCapture(ev.pointerId); } catch (e) {} }
}
function onZoneMove(ev) {
  if (tuneStartX === null) return;
  if (Math.abs(ev.clientX - tuneStartX) > 4) { tuneMoved = true; tuneMovedAt = performance.now(); }
  updateFreq(tuneStartFreq + (ev.clientX - tuneStartX) * 0.08);
}
function stopTune() { tuneStartX = null; }
/* v24：展开态点画面任意处（非按钮、非拖拽）= 切"只看图"干净模式——
   信息行、声波区、照片都算热区；左右拖动调频时 tuneMoved 置位，不误切。
   只看图态里控件全退场，点画面任意处恢复。 */
function onBannerClick(ev) {
  if (collapsed || focusing || hunting) return;
  if (ev.target.closest('button, #rdtoggle')) return;
  var dragged = tuneMoved && performance.now() - tuneMovedAt < 1200;
  tuneMoved = false;
  if (dragged) return;
  banner.classList.toggle('photo');
}
function onZoneKey(ev) {
  var delta = 0;
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') delta = -0.1;
  else if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') delta = 0.1;
  else if (ev.key === 'PageDown') delta = -1;
  else if (ev.key === 'PageUp') delta = 1;
  else if (ev.key === 'Home') delta = BAND_MIN - freq;
  else if (ev.key === 'End') delta = BAND_MAX - freq;
  else return;
  ev.preventDefault();
  ensureAudio();
  updateFreq(freq + delta);
}

/* ---------- 滚动自动收起（只收不展，图钉忽略）。监听 #content-scroll ---------- */
var lastScrollY = 0, downScroll = 0;
function onScroll() {
  if (!scroller) return;
  var currentY = scroller.scrollTop, delta = currentY - lastScrollY;
  lastScrollY = currentY;
  /* 已收起/固定/搜寻/过渡中：不累计——收起状态下累积的位移会在下次展开时立刻把它又收回去 */
  if (pinned || hunting || focusing || collapsed || performance.now() < scrollGuardUntil) { downScroll = 0; return; }
  if (delta > 0) {
    downScroll += delta;
    if (downScroll > SCROLL_COLLAPSE) { setCollapsed(true); downScroll = 0; }
  } else if (delta < 0) {
    downScroll = 0;
  }
}

/* ---------- 波形画布：只有真实尺寸变化才重设缓冲区；拖动期间不动 ---------- */
function resizeCanvas() {
  if (!ctx || !banner || dragging) return;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var w = banner.clientWidth, h = banner.clientHeight;
  if (!w || !h) return;
  var cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  if (cw === banner.__cw && ch === banner.__ch) return;
  banner.__cw = cw; banner.__ch = ch;
  els.scope.width = cw; els.scope.height = ch;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawWave(now) {
  var w = banner.clientWidth, h = banner.clientHeight;
  if (!w || !h) return;
  ctx.clearRect(0, 0, w, h);
  var top = 40, bottom = h - 40;
  if (els.zone) {
    var br = banner.getBoundingClientRect(), zr = els.zone.getBoundingClientRect();
    top = Math.max(0, zr.top - br.top);
    bottom = Math.min(h, zr.bottom - br.top);
  }
  var room = Math.max(10, bottom - top);
  var midY = top + room / 2;

  ctx.strokeStyle = 'rgba(255,255,255,0.055)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(w, midY); ctx.stroke();

  var isMini = collapsed;
  var amp = Math.min(isMini ? 7 : 25, room * 0.42) * (0.25 + lastSig * 0.85);
  var noiseAmount = (1 - lastSig) * Math.min(isMini ? 3 : 9, room * 0.18);
  /* 正常声波跟随当前世界主题色；琥珀色只留给真锁定和搜寻强信号。 */
  var waveColor = locked ? '#fbbf24' : (hunting && lastSig > 0.7 ? '#fbbf24' : themeAccent);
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
var renderFrame = 0;
function render(now) {
  var dt = Math.min(now - lastFrame, 80); lastFrame = now;
  if (locked && now > lockedUntil) { clearLock(); updateFreq(freq); }  /* 过期清除后强制刷一次文案，勿依赖 lastSig 阈值 */
  var n = computeSignal();
  if (!locked && Math.abs(n.sig - lastSig) > 0.004) updateFreq(freq);   /* 信号条随锁定/台集变化刷新 */
  else lastSig = locked ? 1 : n.sig;
  if (!locked) attemptLock(dt);
  drawWave(now);
  if (!document.hidden) renderFrame = requestAnimationFrame(render);
}

/* ---------- 启动 ---------- */
function init(hook) {
  hookFn = hook || {};
  banner = document.getElementById('radio');
  if (!banner) return;
  var IDS = { scope: 'rdscope', world: 'rdworld', freqPill: 'rdfreqpill', signal: 'rdsignal', bg: 'rdbg',
    mute: 'rdmute', pin: 'rdpin', station: 'rdstation', toggle: 'rdtoggle' };
  Object.keys(IDS).forEach(function (k) { els[k] = document.getElementById(IDS[k]); });
  els.zone = banner.querySelector('.rd-wavezone');
  ctx = els.scope.getContext('2d');

  scroller = document.getElementById('content-scroll');
  stations = (hookFn.stations || []).slice();
  seen = hookFn.seen || {};
  seenTarget = !!hookFn.seenTarget;
  targetIdLast = hookFn.targetSeen || (seenTarget ? 'eden' : null);
  pinned = !!hookFn.pinned; muted = !!hookFn.muted;
  freq = (hookFn.freq && hookFn.freq > BAND_MIN && hookFn.freq < BAND_MAX) ? hookFn.freq : 91.5;

  els.pin.setAttribute('aria-pressed', String(pinned));
  els.pin.title = pinned ? '已固定：滚动时不会自动收起' : '固定收音机';
  els.mute.textContent = muted ? '×' : '♪';

  setCollapsed(hookFn.collapsed !== false);   /* 新档开局直接是调频页，不出现小条 */
  syncThemeAccent();
  if (els.bg) els.bg.src = photo;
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
  banner.addEventListener('click', onBannerClick);   /* v23：只看图开关 */
  if (els.zone) els.zone.addEventListener('keydown', onZoneKey);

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
    els.pin.title = pinned ? '已固定：滚动时不会自动收起' : '固定收音机';
  });
  if (scroller) {
    lastScrollY = scroller.scrollTop || 0;
    scroller.addEventListener('scroll', onScroll, { passive: true });
  }
  window.addEventListener('resize', function () { resizeCanvas(); });
  if ('ResizeObserver' in window) {
    try {
      new ResizeObserver(function () {
        if (dragging) return;
        if (rafDrag) return;
        requestAnimationFrame(resizeCanvas);
      }).observe(banner);
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && noiseGain && actxRef) { noiseGain.gain.setTargetAtTime(0, actxRef.currentTime, 0.05); carrierGain.gain.setTargetAtTime(0, actxRef.currentTime, 0.05); }
    else applyAudio();
    if (!document.hidden) {
      cancelAnimationFrame(renderFrame);
      lastFrame = performance.now();
      renderFrame = requestAnimationFrame(render);
    }
  });

  /* 首次手势解锁音频 */
  function unlockArm() { ensureAudio(); if (!radioDormant()) window.removeEventListener('pointerdown', unlockArm, true); }  /* v28b：休眠期监听常驻，拿到收音机后再正常解锁 */
  window.addEventListener('pointerdown', unlockArm, true);

  ready = true;
  renderFrame = requestAnimationFrame(render);
}

global.EdenRadio = {
  init: init,
  setStations: function (list) {
    var same = list && list.length === stations.length;
    if (same) for (var i = 0; i < list.length; i++) if (list[i] !== stations[i]) { same = false; break; }
    stations = (list || []).slice();
    /* v16：换世界先清掉旧世界的锁定残留，再刷读数——同列表重复调用不折腾 */
    if (!same) { locked = null; lockedLabel = ''; lockedUntil = 0; lockHoldMs = 0; }
    updateFreq(freq);
  },
  setWorld: function (name) {
    if (els.world) els.world.textContent = name || '';
    syncThemeAccent();
  },
  /* v14：世界照片铺满收音机；对焦夺舍期间不改它（夺舍结束再补上） */
  setPhoto: function (src) {
    photo = src || 'space.jpg';
    if (els.bg && !focusing) els.bg.src = photo;
  },
  /* v14：对焦小游戏暂时夺舍——强制展开、藏控件，热气球由 app.js 挂进来 */
  setFocusView: function (on) {
    focusing = !!on;
    if (!banner) return;
    if (focusing) banner.classList.remove('photo');   /* v25：对焦要露控件，先退出只看图 */
    banner.classList.toggle('focusing', focusing);
    if (focusing) {
      setCollapsed(false);
      if (els.bg) els.bg.src = photo;   /* 先摆好底图，CSS 里 focus 态会把它藏起来 */
    } else {
      banner.classList.remove('focusing');
      if (els.bg) els.bg.src = photo;
      resizeCanvas();
    }
    syncZoneAccessibility();
  },
  setTarget: function (id) {
    if (id === target) return;
    target = id || null;
    hunting = !!id;
    if (id) {
      locked = null; lockedLabel = ''; lockHoldMs = 0;
      banner.classList.remove('photo');         /* v25：搜寻要调频，先退出只看图 */
      banner.classList.add('hunt');
      setCollapsed(false);                      /* 搜寻态：强制展开 */
    } else {
      banner.classList.remove('hunt');
    }
    updateFreq(freq);
  },
  isSeen: function (id) { return id === targetIdLast ? seenTarget : !!seen[id]; },
  markSeen: function (id) { seen[id] = 1; },
  /* v16：app 换世界/换节点后补刷一次读数与波形（清掉跨世界的锁定残留显示） */
  refresh: function () {
    if (!ready) return;
    syncThemeAccent();
    updateFreq(freq);
  },
  saveTo: function (state) {
    state.radio = { freq: +freq.toFixed(1), seen: seen, pinned: !!pinned, muted: !!muted, collapsed: !!collapsed, targetSeen: targetIdLast };
    if (seenTarget) state.seenTarget = 1;
  },
  isReady: function () { return ready; }
};
})(window);
