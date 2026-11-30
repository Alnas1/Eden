/* ===== v15 切片场景模块（聊天室世界）=====
 * 固定镜头 2D 场景（SVG）+ 俯视地图 + 幽灵 NPC，与 app.js 的 log 系统联动。
 * 只在切片世界（D.slice.areas 里登记的世界）启用；舰内仍是收音机。
 * 依赖：radio.js 的 setStageMode（互动区借给场景），app.js 传入 go/appendLog/save/sub。
 */
(function (global) {
'use strict';

var D = null;            /* = data.js 的 D.slice */
var H = null;            /* app.js 注入的钩子 */
var ready = false;

/* --- 场景 DOM / 状态 --- */
var stageEl = null, modeBtn = null;
var curArea = null;      /* 当前场景的世界名 */
var sceneSVG = null;
var playerG = null, playerPos = [0, 0];
var npcs = [], roseDeco = [], bubbles = [];
var timers = [], bubbleTimer = null, pushTimer = null, roseTimer = null;
var walking = false;
var lastWorld = null;
var reducedMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

/* --- SVG 小工具 --- */
var NS = 'http://www.w3.org/2000/svg';
function mk(tag, attrs, parent) {
  var n = document.createElementNS(NS, tag);
  if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
function txt(parent, x, y, s, attrs) {
  var t = mk('text', Object.assign({ x: x, y: y, 'text-anchor': 'middle' }, attrs || {}), parent);
  t.textContent = s;
  return t;
}
function rnd(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }

function isSliceWorld(w) { return !!(D && D.areas && D.areas[w]); }

function chatPool(A) {
  if (A.chat && A.chat.length) return A.chat;
  for (var k in D.areas) { var c = D.areas[k].chat; if (c && c.length) return c; }
  return [];
}

/* ---------- 幽灵造型 ---------- */
function ghost(g, color, op, scale, stroke) {
  var body = mk('path', {
    d: 'M-8,6 V-4 a8,8 0 0 1 16,0 V6 l-2.7,-3 -2.6,3 -2.7,-3 -2.6,3 -2.7,-3 Z',
    fill: color, opacity: op || 1, stroke: stroke || 'rgba(0,0,0,.15)', 'stroke-width': stroke ? 1 : 0.6
  }, g);
  mk('circle', { cx: -3, cy: -4, r: 1.1, fill: '#2a2230' }, g);
  mk('circle', { cx: 3, cy: -4, r: 1.1, fill: '#2a2230' }, g);
  if (scale) g.setAttribute('transform', 'scale(' + scale + ')');
  return body;
}

/* ---------- 场景美术：脐带 ---------- */
function drawUmbilical(g, A) {
  var defs = mk('defs', null, sceneSVG);
  var lg = mk('linearGradient', { id: 'fleshg', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  mk('stop', { offset: 0, 'stop-color': '#4c1220' }, lg);
  mk('stop', { offset: .55, 'stop-color': '#7a2a3a' }, lg);
  mk('stop', { offset: 1, 'stop-color': '#57182a' }, lg);
  mk('rect', { x: 0, y: 0, width: 640, height: 360, fill: 'url(#fleshg)' }, g);
  /* 肉壁：上下起伏的有机轮廓 */
  mk('path', { d: 'M0,0 H640 V96 C560,130 520,60 440,100 C380,130 330,70 260,104 C190,136 120,74 60,106 C40,116 20,100 0,110 Z', fill: '#3c0e1c', opacity: .9 }, g);
  mk('path', { d: 'M0,360 H640 V300 C580,286 520,318 450,296 C390,278 330,320 250,298 C180,280 100,318 40,300 C26,296 12,302 0,298 Z', fill: '#5e1a2c', opacity: .85 }, g);
  /* 血管纹理 */
  for (var i = 0; i < 7; i++) {
    var x0 = rnd(20, 620);
    mk('path', { d: 'M' + x0 + ',' + rnd(110, 160) + ' q' + rnd(-30, 30) + ',' + rnd(20, 50) + ' ' + rnd(-10, 40) + ',' + rnd(60, 90), stroke: '#8f3a4c', 'stroke-width': rnd(1.5, 3.5), fill: 'none', opacity: .35 }, g);
  }
  /* 胎脂薄膜地面 */
  mk('ellipse', { cx: 320, cy: 330, rx: 340, ry: 46, fill: '#c9a2a8', opacity: .18 }, g);
  /* 中央长椅：椅背上刻着各国语言的「妈妈」 */
  var b = A.anchors.bench.s;
  var bench = mk('g', { transform: 'translate(' + b[0] + ',' + b[1] + ')' }, g);
  mk('rect', { x: -34, y: -26, width: 68, height: 20, rx: 4, fill: '#3d2b2f' }, bench);
  mk('rect', { x: -38, y: -8, width: 76, height: 8, rx: 3, fill: '#54383c' }, bench);
  mk('rect', { x: -34, y: 0, width: 6, height: 14, fill: '#33242a' }, bench);
  mk('rect', { x: 28, y: 0, width: 6, height: 14, fill: '#33242a' }, bench);
  txt(bench, 0, -12, '妈妈 Mama Madre ママ Maman', { 'font-size': 7, fill: '#d8b9bd', opacity: .8 });
  /* 白玫瑰（可点的由热点层负责，这里是装饰底） */
  roseDeco = [];
  ['rose1', 'rose2', 'rose3', 'rose4', 'rose5'].forEach(function (k) {
    var p = A.anchors[k].s;
    var rg = mk('g', { transform: 'translate(' + p[0] + ',' + p[1] + ')' }, g);
    mk('path', { d: 'M0,0 v-8', stroke: '#6b7f5a', 'stroke-width': 1.4 }, rg);
    mk('circle', { cx: 0, cy: -11, r: 4.5, fill: '#f4eef0' }, rg);
    mk('circle', { cx: 0, cy: -11, r: 2, fill: '#ddd0d4' }, rg);
    roseDeco.push(rg);
  });
  /* 剪开点：血肉墙壁上一道虚线 */
  var w = A.anchors.wallcut.s;
  var cut = mk('g', { transform: 'translate(' + w[0] + ',' + w[1] + ')' }, g);
  mk('line', { x1: 0, y1: -46, x2: 0, y2: 46, stroke: '#e8c9cf', 'stroke-width': 2, 'stroke-dasharray': '5 4', class: 'sp-cut' }, cut);
  txt(cut, 0, -54, '✂', { 'font-size': 14, fill: '#f2dfe3' });
}

/* ---------- 场景美术：白玫瑰温室 ---------- */
function drawGreenhouse(g, A) {
  var defs = mk('defs', null, sceneSVG);
  var lg = mk('linearGradient', { id: 'glassg', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  mk('stop', { offset: 0, 'stop-color': '#eef3ea' }, lg);
  mk('stop', { offset: 1, 'stop-color': '#cfd9c8' }, lg);
  mk('rect', { x: 0, y: 0, width: 640, height: 360, fill: 'url(#glassg)' }, g);
  /* 玻璃穹顶骨架 */
  for (var i = 1; i <= 5; i++) {
    mk('path', { d: 'M' + (320 - i * 66) + ',300 Q320,' + (60 - i * 8) + ' ' + (320 + i * 66) + ',300', fill: 'none', stroke: '#ffffff', 'stroke-width': 1.6, opacity: .55 }, g);
  }
  for (var j = 0; j < 9; j++) {
    var x = 40 + j * 70;
    mk('line', { x1: x, y1: 300, x2: x, y2: 96 + Math.abs(4 - j) * 14, stroke: '#ffffff', 'stroke-width': 1, opacity: .4 }, g);
  }
  /* 地板与根须（根须之下可见血管纠缠） */
  mk('rect', { x: 0, y: 296, width: 640, height: 64, fill: '#b9bfae', opacity: .6 }, g);
  for (var k = 0; k < 8; k++) {
    var x0 = rnd(10, 630);
    mk('path', { d: 'M' + x0 + ',300 q' + rnd(-20, 20) + ',20 ' + rnd(-30, 30) + ',52', stroke: '#8a4a52', 'stroke-width': rnd(1, 2.4), fill: 'none', opacity: .45 }, g);
  }
  /* 玻璃架与花田 */
  [110, 520].forEach(function (x) {
    mk('rect', { x: x - 40, y: 180, width: 80, height: 116, rx: 3, fill: '#dfe6d8', stroke: '#ffffff', opacity: .8 }, g);
    for (var r = 0; r < 3; r++) {
      mk('line', { x1: x - 40, y1: 210 + r * 30, x2: x + 40, y2: 210 + r * 30, stroke: '#c3ccb8' }, g);
      for (var f = 0; f < 3; f++) mk('circle', { cx: x - 26 + f * 26, cy: 204 + r * 30, r: 5, fill: '#f6f2f0' }, g);
    }
  });
  /* 中央花圃（完熟玫瑰） */
  var rb = A.anchors.rosebush.s;
  var bush = mk('g', { transform: 'translate(' + rb[0] + ',' + rb[1] + ')', id: 'rosebush-art' }, g);
  mk('ellipse', { cx: 0, cy: 8, rx: 46, ry: 12, fill: '#7d8a6d', opacity: .7 }, bush);
  for (var q = 0; q < 7; q++) {
    var qx = rnd(-40, 40), qy = rnd(-16, 2);
    mk('circle', { cx: qx, cy: qy, r: 9, fill: '#f7f3f1' }, bush);
    mk('circle', { cx: qx, cy: qy, r: 3.6, fill: '#e3d8da' }, bush);
  }
  /* 园丁：黑西装上半身 + 直径两米的半绽放白玫瑰头，机械铲土 */
  var gd = A.anchors.gardener.s;
  var gard = mk('g', { transform: 'translate(' + gd[0] + ',' + gd[1] + ')' }, g);
  mk('ellipse', { cx: 0, cy: 18, rx: 40, ry: 9, fill: '#6e5a3e', opacity: .5 }, gard);   /* 土堆 */
  mk('path', { d: 'M-20,18 L-15,-26 H15 L20,18 Z', fill: '#1d1f26' }, gard);              /* 西装 */
  mk('path', { d: 'M-6,-26 L0,-8 L6,-26', fill: 'none', stroke: '#e8e4dc', 'stroke-width': 2 }, gard);
  var shovel = mk('g', { class: 'sp-shovel' }, gard);
  mk('animateTransform', { attributeName: 'transform', type: 'rotate', values: '-12 16 -18; 16 16 -18; -12 16 -18', dur: '1.8s', repeatCount: 'indefinite' }, shovel);
  mk('line', { x1: 16, y1: -18, x2: 38, y2: 14, stroke: '#8a6a45', 'stroke-width': 3 }, shovel);
  mk('path', { d: 'M34,10 l10,4 -4,10 -9,-6 Z', fill: '#9aa0a8' }, shovel);
  /* 玫瑰头（巨大、半绽放） */
  var head = mk('g', { transform: 'translate(0,-58)' }, gard);
  mk('circle', { cx: 0, cy: 0, r: 34, fill: '#f2ede9' }, head);
  mk('path', { d: 'M-24,10 Q-30,-14 -8,-22 Q6,-30 20,-16 Q32,-4 22,12', fill: 'none', stroke: '#dcd2cf', 'stroke-width': 2.5 }, head);
  mk('path', { d: 'M-12,6 Q-14,-10 0,-14 Q14,-12 12,6', fill: 'none', stroke: '#d5c9c6', 'stroke-width': 2 }, head);
  mk('circle', { cx: 0, cy: -2, r: 5, fill: '#e6dbd8' }, head);
  /* 长椅 */
  var b = A.anchors.bench.s;
  var bench = mk('g', { transform: 'translate(' + b[0] + ',' + b[1] + ')' }, g);
  mk('rect', { x: -30, y: -22, width: 60, height: 17, rx: 4, fill: '#8f9a86' }, bench);
  mk('rect', { x: -34, y: -7, width: 68, height: 7, rx: 3, fill: '#a4ad99' }, bench);
  mk('rect', { x: -30, y: 0, width: 5, height: 12, fill: '#7c8574' }, bench);
  mk('rect', { x: 25, y: 0, width: 5, height: 12, fill: '#7c8574' }, bench);
  /* 剪开点（蒙着玻璃质感的肉墙） */
  var w = A.anchors.wallcut.s;
  var cut = mk('g', { transform: 'translate(' + w[0] + ',' + w[1] + ')' }, g);
  mk('line', { x1: 0, y1: -42, x2: 0, y2: 42, stroke: '#8fa383', 'stroke-width': 2, 'stroke-dasharray': '5 4', class: 'sp-cut' }, cut);
  txt(cut, 0, -50, '✂', { 'font-size': 14, fill: '#5d6e54' });
  /* 穹顶名称 */
  txt(g, 320, 46, '/dev/zero', { 'font-size': 15, fill: '#8b9484', 'letter-spacing': 3, opacity: .85 });
  roseDeco = [];
}

/* ---------- 热点层（透明大触摸区 + 图标 + 名称） ---------- */
function hotspotLayer(g, A, st) {
  var ink = A.art === 'greenhouse' ? '#42503c' : '#ffffff';
  (A.hotspots || []).forEach(function (hs) {
    var p = A.anchors[hs.anchor];
    if (!p) return;
    if (hs.id === 'rosebush' && hs.doneFlag && st.flags[hs.doneFlag]) return; /* 剪过了，热点走 doneNode 由地图/场景重画时替换 */
    var hg = mk('g', { class: 'hs', transform: 'translate(' + p.s[0] + ',' + (p.s[1] - 26) + ')' }, g);
    var icon = hs.icon === 'cut' ? '✂' : hs.icon === 'rose' ? '❀' : hs.icon === 'flower' ? '✿' : hs.icon === 'bench' ? '▭' : '↺';
    mk('circle', { cx: 0, cy: 0, r: 12, fill: A.art === 'greenhouse' ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.14)', stroke: ink, 'stroke-opacity': .6, 'stroke-width': 1, class: 'hs-ring' }, hg);
    txt(hg, 0, 5, icon, { 'font-size': 13, fill: ink });
    if (hs.map) txt(hg, 0, 26, hs.label, { 'font-size': 10, fill: ink, 'fill-opacity': .9 });
    var hit = mk('circle', { cx: 0, cy: 12, r: 40, fill: 'transparent', class: 'hs-hit' }, hg);
    hit.addEventListener('click', function () { onHotspot(hs); });
  });
}

function onHotspot(hs) {
  var st = H.state();
  var node = hs.node;
  if (hs.doneFlag && st.flags[hs.doneFlag] && hs.doneNode) node = hs.doneNode;
  if (walking) return;
  walkPlayer(hs.anchor, function () { H.go(node); });
}

/* ---------- NPC ---------- */
function spawnNpcs(gN, gB, A) {
  npcs = []; bubbles = [];
  var colors = ['#e8e4f0', '#dfe9e4', '#f0e4dc', '#e2e2ee', '#e9e0ea', '#dce6ef', '#efe6dd', '#e5e9dc'];
  var n = A.npcs || 6;
  for (var i = 0; i < n; i++) {
    var ng = mk('g', null, gN);
    ghost(ng, colors[i % colors.length], .75, .9, A.art === 'greenhouse' ? 'rgba(88,108,84,.6)' : null);
    var o = {
      g: ng,
      x: rnd(60, 580), y: rnd(262, 330),
      tx: rnd(60, 580), ty: rnd(262, 330),
      pauseUntil: 0,
      sitter: i === 0 && !!A.anchors.bench,
      bubbleG: null
    };
    if (o.sitter) { o.x = A.anchors.bench.s[0] - 14; o.y = A.anchors.bench.s[1] - 6; }
    ng.setAttribute('transform', 'translate(' + o.x + ',' + o.y + ')');
    npcs.push(o);
  }
  scheduleBubble(gB, A);
  scheduleRoseTease(A);
}

function npcBounds(A) {
  return A.art === 'greenhouse' ? [70, 570, 258, 330] : [50, 590, 262, 330];
}

function tickNpcs(gB, A) {
  var now = performance.now();
  var bnd = npcBounds(A);
  npcs.forEach(function (o) {
    if (o.sitter) {
      /* 坐长椅的：偶尔起身溜达再坐回来 */
      if (!o.standing && now > (o.standAt || 0) && o.standAt) { o.standing = true; o.tx = rnd(bnd[0], bnd[1]); o.ty = rnd(bnd[2], bnd[3]); }
      if (o.standing && now > (o.sitAt || 0) && o.sitAt) {
        o.standing = false; o.sitAt = 0; o.standAt = 0;
        o.tx = A.anchors.bench.s[0] - 14; o.ty = A.anchors.bench.s[1] - 6;
      }
      if (o.standing && !o.sitAt) o.sitAt = now + rnd(6000, 12000);
      if (!o.standing && !o.standAt) o.standAt = now + rnd(10000, 22000);
    }
    if (now < o.pauseUntil) return;
    var dx = o.tx - o.x, dy = o.ty - o.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) {
      o.pauseUntil = now + rnd(900, 3200);
      if (!o.sitter || o.standing) { o.tx = rnd(bnd[0], bnd[1]); o.ty = rnd(bnd[2], bnd[3]); }
      return;
    }
    var sp = 0.55;
    o.x += dx / d * sp; o.y += dy / d * sp;
    o.g.setAttribute('transform', 'translate(' + o.x.toFixed(1) + ',' + o.y.toFixed(1) + ')');
  });
}

/* 消息泡泡：4~12 秒随机冒一个，5 秒后消失；点击 → 完整发言进 log */
function scheduleBubble(gB, A) {
  var pool = chatPool(A);
  if (!pool.length) return;
  bubbleTimer = later(function () {
    if (!sceneSVG) return;
    var o = pick(npcs);
    var line = pick(pool);
    if (o && !o.bubbleG) {
      var bg = mk('g', { class: 'bubble', transform: 'translate(' + (o.x) + ',' + (o.y - 24) + ')' }, gB);
      var short = line.length > 9 ? line.slice(0, 9) + '…' : line;
      var wpx = short.length * 10 + 12;
      mk('rect', { x: -wpx / 2, y: -15, width: wpx, height: 21, rx: 8, fill: 'rgba(255,255,255,.92)', stroke: 'rgba(0,0,0,.12)' }, bg);
      mk('path', { d: 'M-3,6 L0,12 L4,6 Z', fill: 'rgba(255,255,255,.92)' }, bg);
      txt(bg, 0, 0, short, { 'font-size': 10, fill: '#3a3040' });
      o.bubbleG = bg;
      bg.addEventListener('click', function () {
        H.appendLog('匿名 · 气泡', [line, '*灰：泡泡碎了。对方没有再说话。']);
      });
      later(function () {
        if (bg.parentNode) bg.parentNode.removeChild(bg);
        o.bubbleG = null;
      }, 5000);
    }
    scheduleBubble(gB, A);
  }, rnd(4000, 12000));
}

/* 幽灵捡/放白玫瑰：纯视觉，玫瑰消失一会儿又出现 */
function scheduleRoseTease(A) {
  if (!roseDeco.length) return;
  roseTimer = later(function () {
    var idx = Math.floor(Math.random() * roseDeco.length);
    var r = roseDeco[idx];
    if (r && sceneSVG) {
      r.style.opacity = 0;
      later(function () { if (r) r.style.opacity = 1; }, rnd(5000, 9000));
    }
    scheduleRoseTease(A);
  }, rnd(14000, 26000));
}

/* ---------- 玩家 ---------- */
function makePlayer(g, A, st) {
  playerG = mk('g', { id: 'player' }, g);
  ghost(playerG, '#fdfdff', 1, 1, A.art === 'greenhouse' ? 'rgba(70,90,66,.7)' : null);
  var hold = mk('g', { id: 'phold', transform: 'translate(9,2)' }, playerG);
  mk('line', { x1: 0, y1: 4, x2: 0, y2: -2, stroke: '#6b7f5a', 'stroke-width': 1.2 }, hold);
  mk('circle', { cx: 0, cy: -5, r: 3.4, fill: '#f5f0f1' }, hold);
  mk('circle', { cx: 0, cy: -5, r: 1.4, fill: '#ded3d6' }, hold);
  hold.style.display = st.scene.hold ? '' : 'none';
  var p = A.anchors[st.scene.anchor] || A.anchors.entry;
  playerPos = p.s.slice();
  if (st.scene.sit && A.anchors.bench) playerPos = [A.anchors.bench.s[0] + 8, A.anchors.bench.s[1] - 8];
  setPlayerPos(playerPos[0], playerPos[1]);
}
function setPlayerPos(x, y) {
  playerPos = [x, y];
  if (playerG) playerG.setAttribute('transform', 'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')');
  var hold = playerG && playerG.querySelector('#phold');
  if (hold) hold.style.display = H.state().scene.hold ? '' : 'none';
}

/* 走到锚点：200~500ms 缓动；地图上的玩家标记同步移动 */
function walkPlayer(key, cb) {
  var st = H.state();
  var A = D.areas[st.world];
  if (!A || !A.anchors[key]) { if (cb) cb(); return; }
  if (walking) return;
  var to = A.anchors[key].s;
  st.scene.sit = false;
  var from = playerPos.slice();
  var dx = to[0] - from[0], dy = to[1] - from[1];
  var dist = Math.sqrt(dx * dx + dy * dy);
  var dur = Math.min(500, Math.max(200, dist * 2.5));
  /* 地图标记的同步起止点 */
  var mFrom = (A.anchors[st.scene.anchor] && A.anchors[st.scene.anchor].m) || to;
  var mTo = A.anchors[key].m || mFrom;
  var t0 = performance.now();
  walking = true;
  function step(t) {
    var k = Math.min(1, (t - t0) / dur);
    var e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    setPlayerPos(from[0] + dx * e, from[1] + dy * e);
    if (dx < 0) playerG.setAttribute('transform', 'translate(' + playerPos[0].toFixed(1) + ',' + playerPos[1].toFixed(1) + ') scale(-1,1)');
    moveMapMark(mFrom[0] + (mTo[0] - mFrom[0]) * e, mFrom[1] + (mTo[1] - mFrom[1]) * e);
    if (k < 1) requestAnimationFrame(step);
    else {
      walking = false;
      st.scene.anchor = key;
      if (st.slice && dist > 0) st.slice.steps = (st.slice.steps || 0) + Math.max(1, Math.round(dist / 10));
      H.save();
      moveMapMark(mTo[0], mTo[1]);
      if (cb) cb();
    }
  }
  requestAnimationFrame(step);
}

var pmark = null;
function moveMapMark(x, y) {
  if (pmark) pmark.setAttribute('transform', 'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')');
}

/* ---------- 长椅：坐下后随机被挤下去 ---------- */
function schedulePush(A) {
  var st = H.state();
  if (!st.scene.sit || pushTimer) return;
  pushTimer = later(function () {
    pushTimer = null;
    var s2 = H.state();
    if (!s2.scene.sit || !sceneSVG) return;
    s2.scene.sit = false;
    H.save();
    /* 一个幽灵走过来坐上长椅，把你挤下去 */
    if (npcs.length) {
      var o = pick(npcs);
      o.pauseUntil = 0;
      o.tx = A.anchors.bench.s[0]; o.ty = A.anchors.bench.s[1] - 6;
    }
    setPlayerPos(A.anchors.bench.s[0] + 30, A.anchors.bench.s[1] + 2);
    H.appendLog('长椅', ['一个幽灵挨过来坐下，又挨过来一点。', '你被挤下去了。', '*灰：中间的座位从来坐不久。']);
  }, rnd(8000, 16000));
}

/* ---------- 场景构建 / 模式 ---------- */
function buildScene(area) {
  var st = H.state();
  var A = D.areas[area];
  teardownTimers();
  stageEl.innerHTML = '';
  sceneSVG = mk('svg', { viewBox: '0 0 640 360', preserveAspectRatio: 'xMidYMid slice', id: 'scene-svg' });
  stageEl.appendChild(sceneSVG);
  var gBg = mk('g', null, sceneSVG);
  var gNpc = mk('g', null, sceneSVG);
  var gPlayer = mk('g', null, sceneSVG);
  var gBubble = mk('g', null, sceneSVG);
  var gHot = mk('g', null, sceneSVG);
  if (A.art === 'greenhouse') drawGreenhouse(gBg, A); else drawUmbilical(gBg, A);
  makePlayer(gPlayer, A, st);
  spawnNpcs(gNpc, gBubble, A);
  hotspotLayer(gHot, A, st);
  curArea = area;
  /* NPC 走动主循环 */
  var tick = setInterval(function () { if (sceneSVG) tickNpcs(gBubble, A); }, reducedMotion ? 180 : 50);
  timers.push(tick);
  schedulePush(A);
}

function setMode(mode, expand) {
  var st = H.state();
  var changed = st.scene.mode !== mode;
  st.scene.mode = mode;
  if (changed) H.save();
  if (mode === 'scene' && isSliceWorld(st.world) && !sceneSVG) buildScene(st.world);
  if (mode !== 'scene' && sceneSVG) pauseScene();
  if (modeBtn) modeBtn.textContent = mode === 'scene' ? '♫' : '◉';
  if (global.EdenRadio && EdenRadio.isReady()) EdenRadio.setStageMode(mode === 'scene', !!expand);
}

function teardownTimers() {
  timers.forEach(function (t) { clearTimeout(t); clearInterval(t); });
  timers = [];
  if (bubbleTimer) { clearTimeout(bubbleTimer); bubbleTimer = null; }
  if (roseTimer) { clearTimeout(roseTimer); roseTimer = null; }
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
}

function pauseScene() {
  teardownTimers();
  sceneSVG = null; curArea = null; npcs = []; roseDeco = []; pmark = null; playerG = null;
  if (stageEl) stageEl.innerHTML = '';
}

function teardown() {
  pauseScene();
  if (modeBtn) modeBtn.hidden = true;
  if (global.EdenRadio && EdenRadio.isReady()) EdenRadio.setStageMode(false);
}

/* app.js 每次 go/renderHead 都会调这个 */
function sync() {
  if (!ready) return;
  var st = H.state();
  var w = st.world;
  if (!isSliceWorld(w)) { if (curArea || lastWorld !== w) teardown(); lastWorld = w; return; }
  if (modeBtn) {
    modeBtn.hidden = false;
    modeBtn.onclick = function () { setMode(st.scene.mode === 'scene' ? 'radio' : 'scene', true); };
  }
  var entering = lastWorld !== w;
  var mode = st.scene.mode || 'scene';
  if (mode === 'scene') {
    if (curArea !== w || !sceneSVG) buildScene(w);
    else schedulePush(D.areas[w]);
  }
  setMode(mode, entering);
  lastWorld = w;
}

/* ---------- 俯视地图（地图页签） ---------- */
function renderMap(view, st) {
  if (!isSliceWorld(st.world)) return false;
  var A = D.areas[st.world];
  var wrap = document.createElement('div');
  wrap.className = 'mapwrap';
  view.appendChild(wrap);
  var svg = mk('svg', { viewBox: '0 0 320 320', preserveAspectRatio: 'xMidYMid meet' });
  wrap.appendChild(svg);

  if (A.art === 'greenhouse') {
    mk('rect', { x: 0, y: 0, width: 320, height: 320, fill: '#e6ebe1' }, svg);
    mk('circle', { cx: 160, cy: 160, r: 138, fill: '#f2f5ee', stroke: '#b7c2ae', 'stroke-width': 2 }, svg);
    for (var i = 1; i <= 4; i++) mk('circle', { cx: 160, cy: 160, r: i * 34, fill: 'none', stroke: '#cfd8c7', 'stroke-width': 1, opacity: .7 }, svg);
    /* 苗床 */
    mk('rect', { x: 52, y: 96, width: 44, height: 60, rx: 5, fill: '#d9e0d1', stroke: '#b7c2ae' }, svg);
    mk('rect', { x: 224, y: 96, width: 44, height: 60, rx: 5, fill: '#d9e0d1', stroke: '#b7c2ae' }, svg);
    mk('rect', { x: 190, y: 190, width: 76, height: 44, rx: 6, fill: '#ccd6c2', stroke: '#a9b49e' }, svg);
    txt(svg, 160, 34, '/dev/zero', { 'font-size': 10, fill: '#8b9484', 'letter-spacing': 2 });
  } else {
    mk('rect', { x: 0, y: 0, width: 320, height: 320, fill: '#e8d7da' }, svg);
    /* 环形走廊：外圈肉壁，内圈中空，走一圈回到长椅 */
    mk('circle', { cx: 160, cy: 160, r: 132, fill: '#c9a2aa', stroke: '#a67b86', 'stroke-width': 3 }, svg);
    mk('circle', { cx: 160, cy: 160, r: 78, fill: '#e8d7da', stroke: '#a67b86', 'stroke-width': 2 }, svg);
    mk('circle', { cx: 160, cy: 160, r: 105, fill: 'none', stroke: '#b98d97', 'stroke-width': 1, 'stroke-dasharray': '3 5', opacity: .8 }, svg);
    txt(svg, 160, 18, '↺ 循环走廊 · 走一圈回到长椅', { 'font-size': 9, fill: '#8a616c' });
    /* NPC 活动区 */
    mk('circle', { cx: 160, cy: 236, r: 40, fill: 'none', stroke: '#b98d97', 'stroke-dasharray': '2 4' }, svg);
    txt(svg, 122, 240, '幽灵们', { 'font-size': 8, fill: '#8a616c' });
    /* 玫瑰散点 */
    ['rose1', 'rose2', 'rose3', 'rose4', 'rose5'].forEach(function (k) {
      var m = A.anchors[k].m;
      mk('circle', { cx: m[0], cy: m[1], r: 3, fill: '#f6f1f2', stroke: '#c9b2b8' }, svg);
    });
  }

  /* 热点标记（≥40px 触摸区） */
  pmark = null;
  (A.hotspots || []).forEach(function (hs) {
    if (!hs.map) return;   /* 只有登记进地图的热点才画标记（玫瑰散点只在场景里） */
    var m = A.anchors[hs.anchor].m;
    var node = (hs.doneFlag && st.flags[hs.doneFlag] && hs.doneNode) ? hs.doneNode : hs.node;
    var g = mk('g', { class: 'hs', transform: 'translate(' + m[0] + ',' + m[1] + ')' }, svg);
    var icon = hs.icon === 'cut' ? '✂' : hs.icon === 'rose' ? '❀' : hs.icon === 'flower' ? '✿' : hs.icon === 'bench' ? '▭' : '↺';
    mk('circle', { cx: 0, cy: 0, r: 10, fill: '#fff', stroke: '#9a737e', 'stroke-width': 1.5 }, g);
    txt(g, 0, 4, icon, { 'font-size': 11, fill: '#6e4a55' });
    txt(g, 0, 24, hs.label, { 'font-size': 9, fill: '#6e4a55' });
    var hit = mk('circle', { cx: 0, cy: 0, r: 20, fill: 'transparent', class: 'hs-hit' }, g);
    hit.addEventListener('click', function () {
      walkPlayer(hs.anchor, function () { H.go(node); });
    });
  });

  /* 玩家当前位置 */
  var pa = A.anchors[st.scene.anchor] || A.anchors.entry;
  pmark = mk('g', { id: 'pmark', transform: 'translate(' + pa.m[0] + ',' + pa.m[1] + ')' }, svg);
  mk('circle', { cx: 0, cy: 0, r: 6, fill: '#a63a52', stroke: '#fff', 'stroke-width': 2 }, pmark);
  mk('circle', { cx: 0, cy: 0, r: 11, fill: 'none', stroke: '#a63a52', 'stroke-width': 1, opacity: .5, class: 'pmpulse' }, pmark);
  txt(pmark, 0, -14, '你', { 'font-size': 9, fill: '#a63a52' });

  var note = document.createElement('div');
  note.className = 'note';
  note.textContent = st.world === '脐带'
    ? '俯视图与上方场景对应。点标记，小幽灵会走过去。走廊是环形的——怎么走都会回到长椅附近。'
    : '俯视图与上方场景对应。点标记，小幽灵会走过去。穹顶之外没有登记在案的地点。';
  view.appendChild(note);
  return true;
}

/* ---------- 对外 ---------- */
global.EdenSlice = {
  init: function (hooks) {
    H = hooks;
    D = hooks.data;
    stageEl = document.getElementById('slice-stage');
    modeBtn = document.getElementById('rdmode');
    if (!D || !stageEl) return;
    document.addEventListener('visibilitychange', function () {
      if (!ready) return;
      var st = H.state();
      if (document.hidden && st.scene.mode === 'scene' && sceneSVG) pauseScene();
      else if (!document.hidden && isSliceWorld(st.world) && st.scene.mode === 'scene') sync();
    });
    ready = true;
  },
  isReady: function () { return ready; },
  isSliceWorld: isSliceWorld,
  sync: sync,
  renderMap: renderMap,
  walkPlayer: walkPlayer
};
})(window);
