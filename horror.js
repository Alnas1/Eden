/* ===== EDEN · 残响 第一章《潮噪》=====
 * 雾港落潮祭：一整夜（18:00 → 05:00）的克苏鲁式海边小镇调查。
 * 玩法：8 个地点 / 五维检定（筋骨·手艺·眼力·见识·心弦）/ 格子背包 / 道具合成与使用 /
 *       道具当选项钥匙 / 回合制战斗（武器·消耗品·防御·逃跑）/ 潮痕、体力、理智三重压力 / 6 个结局。
 * 文件分两层：上半是纯逻辑（可在 Node 里测试），下半是界面与动效（仅浏览器）。
 * 存档：独立键 eden-horror-v1，不碰旧章 eden-save-v5。内容在 horror-data.js，美术在 horror-art.js。
 */
(function (root) {
  'use strict';
  var SAVE_KEY = 'eden-horror-v1';
  var SOUND_KEY = 'eden-horror-sound';
  var STATS = {
    str: { name: '筋骨', glyph: '力' }, dex: { name: '手艺', glyph: '巧' }, per: { name: '眼力', glyph: '察' },
    kno: { name: '见识', glyph: '识' }, cha: { name: '心弦', glyph: '弦' }
  };
  var TYPE_LABEL = { weapon: '兵器', consumable: '消耗品', tool: '工具', charm: '护身物', key: '要紧之物' };

  function D() { return root.EDEN_HORROR || {}; }
  function ART(key) { var a = root.EDEN_HORROR_ART || {}; return a[key] || ''; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function timeStr(st) { var mins = 18 * 60 + (st.tick || 0) * 30; var h = Math.floor(mins / 60) % 24, m = mins % 60; return pad(h) + ':' + pad(m); }
  function archById(id) { var list = D().archetypes || []; for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0] || { id: 'warden', name: '守夜学徒', stats: {}, items: [], hp: 10, san: 10, intro: [], tagline: '' }; }
  function itemDef(id) { var d = D().items || {}; return d[id] || { name: id, icon: '？', desc: '', w: 1, h: 1, type: 'tool' }; }

  /* ================= 纯逻辑 ================= */

  function newState(archId) {
    var d = D(), cfg = d.config || {}, a = archById(archId);
    return {
      v: 1, view: 'boot', arch: a.id, tick: cfg.startTick || 0, location: null, event: null, chain: [],
      hp: a.hp, maxHp: a.hp, san: a.san, maxSan: a.san, doom: 0,
      flags: {}, clues: [], items: (a.items || []).slice(), bag: [], done: {}, combat: null, ending: null,
      flashes: [], tally: { rolls: 0, success: 0, kills: 0, itemsFound: 0 }, started: Date.now()
    };
  }

  /* 条件串：& 且、| 或、! 非；原子 item:<id> / flag:<名> / time>=N / doom>=N */
  function atomOk(atom, st) {
    var neg = false; atom = String(atom || '').trim();
    if (atom.charAt(0) === '!') { neg = true; atom = atom.slice(1).trim(); }
    var r = false;
    if (atom.indexOf('item:') === 0) r = st.items.indexOf(atom.slice(5)) >= 0;
    else if (atom.indexOf('flag:') === 0) r = !!(st.flags && st.flags[atom.slice(5)]);
    else {
      var m = /^(time|doom|hp|san)(>=|<=|>|<|==)(\d+)$/.exec(atom);
      if (m) {
        var v = m[1] === 'time' ? st.tick : st[m[1]], n = +m[3], op = m[2];
        r = op === '>=' ? v >= n : op === '<=' ? v <= n : op === '>' ? v > n : op === '<' ? v < n : v === n;
      }
    }
    return neg ? !r : r;
  }
  function needOk(cond, st) {
    if (!cond) return true;
    return String(cond).split('|').some(function (orPart) {
      return orPart.split('&').every(function (a) { return atomOk(a, st); });
    });
  }
  function avail(c, st) { return !c.need || needOk(c.need, st); }

  function statBonus(st, stat) {
    var total = 0, seen = {};
    (st.items || []).forEach(function (id) {
      if (seen[id]) return; seen[id] = 1;
      var def = itemDef(id);
      if (def.checks && def.checks[stat]) total += def.checks[stat];
    });
    return total;
  }
  function totalStat(st, stat) { var a = archById(st.arch); return ((a.stats && a.stats[stat]) || 0) + statBonus(st, stat); }
  function rollChance(check, st) {
    var v = totalStat(st, check.stat) + (check.mod || 0);
    return clamp(Math.round(v), 5, 95);
  }
  function fleeChance(st) { return clamp(55 + Math.round((totalStat(st, 'dex') - 45) / 2), 20, 85); }

  /* 格子背包：5 列，按放入顺序从上到下、从左到右第一个放得下的位置码放；行数随物品增长 */
  function packBag(items, cols, baseRows) {
    cols = cols || 5;
    var grid = [], out = [], maxRow = 0;
    function isFree(r, c, w, h) {
      for (var y = r; y < r + h; y++) for (var x = c; x < c + w; x++) if (grid[y] && grid[y][x]) return false;
      return true;
    }
    function mark(r, c, w, h) { for (var y = r; y < r + h; y++) { if (!grid[y]) grid[y] = []; for (var x = c; x < c + w; x++) grid[y][x] = 1; } }
    (items || []).forEach(function (id) {
      var def = itemDef(id), w = Math.max(1, Math.min(cols, def.w || 1)), h = Math.max(1, def.h || 1);
      for (var r = 0; r < 80; r++) {
        var placed = false;
        for (var c = 0; c <= cols - w; c++) {
          if (isFree(r, c, w, h)) { mark(r, c, w, h); out.push({ id: id, col: c, row: r, w: w, h: h }); maxRow = Math.max(maxRow, r + h); placed = true; break; }
        }
        if (placed) break;
      }
    });
    var rows = Math.max(baseRows || 4, maxRow);
    return { slots: out, rows: rows, cols: cols };
  }

  /* ---------- 可手动整理的格子行囊 ----------
   * st.bag 记着每件东西的位置与朝向：{ id, col, row, rot }（rot=1 表示横竖对调）。
   * 物品增删（获得/交出/用掉/合成）不需要各处去改位置：每次取布局时自动对账——
   * 位置仍合法的保留，新来的（或旧位置不再合法的）从左上到右下找第一个放得下的空格；
   * 实在放不下就往新的一行放（行囊向下兜底增长，5×5 是底格大小）。 */
  function itemDims(def, rot) {
    var w = Math.max(1, def.w || 1), h = Math.max(1, def.h || 1);
    return rot ? { w: h, h: w } : { w: w, h: h };
  }
  function bagFree(grid, x, y, w, h, cols) {
    if (x < 0 || y < 0 || x + w > cols) return false;
    for (var yy = y; yy < y + h; yy++) for (var xx = x; xx < x + w; xx++) if (grid[yy] && grid[yy][xx]) return false;
    return true;
  }
  function bagOccupy(grid, x, y, w, h) {
    for (var yy = y; yy < y + h; yy++) { if (!grid[yy]) grid[yy] = []; for (var xx = x; xx < x + w; xx++) grid[yy][xx] = 1; }
  }
  function bagLayout(st) {
    var cfg = D().config || {}, cols = cfg.bagCols || 5, baseRows = cfg.bagRows || 5;
    var items = st.items || [], grid = [], kept = [], remaining = items.slice();
    var saved = Array.isArray(st.bag) ? st.bag : [];
    saved.forEach(function (s) {
      if (!s || typeof s.id !== 'string') return;
      var k = remaining.indexOf(s.id); if (k < 0) return; // 东西已经不在了
      var def = itemDef(s.id), rot = s.rot ? 1 : 0, d = itemDims(def, rot);
      if ((def.w || 1) === (def.h || 1)) rot = 0;
      var col = Math.round(+s.col || 0), row = Math.max(0, Math.round(+s.row || 0));
      if (!bagFree(grid, col, row, d.w, d.h, cols)) return; // 旧位置失效，交给后面自动找位
      bagOccupy(grid, col, row, d.w, d.h);
      remaining.splice(k, 1);
      kept.push({ id: s.id, col: col, row: row, rot: rot });
    });
    remaining.forEach(function (id) {
      var def = itemDef(id), d = itemDims(def, 0);
      for (var r = 0; r < 200; r++) {
        var done = false;
        for (var c = 0; c <= cols - d.w; c++) if (bagFree(grid, c, r, d.w, d.h, cols)) { bagOccupy(grid, c, r, d.w, d.h); kept.push({ id: id, col: c, row: r, rot: 0 }); done = true; break; }
        if (done) break;
      }
    });
    st.bag = kept;
    var maxRow = 0;
    var slots = kept.map(function (e) {
      var def = itemDef(e.id), d = itemDims(def, e.rot);
      maxRow = Math.max(maxRow, e.row + d.h);
      return { id: e.id, col: e.col, row: e.row, rot: e.rot, w: d.w, h: d.h };
    });
    return { slots: slots, rows: Math.max(baseRows, maxRow), cols: cols };
  }
  /* 手动把一件东西挪到 (col,row)：不越界、不压到别的东西才成 */
  function placeItem(st, id, col, row, rot) {
    if (!st || st.view === 'ending') return { ok: false, reason: 'state' };
    if (st.items.indexOf(id) < 0) return { ok: false, reason: 'missing' };
    bagLayout(st);
    var idx = -1; for (var i = 0; i < st.bag.length; i++) if (st.bag[i].id === id) { idx = i; break; }
    if (idx < 0) return { ok: false, reason: 'missing' };
    var ent = st.bag[idx], def = itemDef(id), cols = (D().config || {}).bagCols || 5;
    var r = rot === 0 || rot === 1 ? rot : ent.rot;
    if ((def.w || 1) === (def.h || 1)) r = 0;
    var d = itemDims(def, r), c0 = Math.round(+col), r0 = Math.round(+row);
    if (!isFinite(c0) || !isFinite(r0) || r0 < 0 || c0 < 0 || c0 + d.w > cols) return { ok: false, reason: 'blocked' };
    var grid = [];
    st.bag.forEach(function (e, k) {
      if (k === idx) return;
      var dd = itemDims(itemDef(e.id), e.rot);
      bagOccupy(grid, e.col, e.row, dd.w, dd.h);
    });
    if (!bagFree(grid, c0, r0, d.w, d.h, cols)) return { ok: false, reason: 'blocked' };
    ent.col = c0; ent.row = r0; ent.rot = r;
    return { ok: true };
  }
  /* 原地转 90°（横竖对调）；原地转不开就挪到最近一个转得开的格子 */
  function rotateItem(st, id) {
    if (!st || st.view === 'ending') return { ok: false, reason: 'state' };
    if (st.items.indexOf(id) < 0) return { ok: false, reason: 'missing' };
    var lay = bagLayout(st), idx = -1;
    for (var i = 0; i < lay.slots.length; i++) if (lay.slots[i].id === id) { idx = i; break; }
    if (idx < 0) return { ok: false, reason: 'missing' };
    var ent = st.bag[idx], def = itemDef(id), cols = lay.cols;
    if ((def.w || 1) === (def.h || 1)) return { ok: false, reason: 'square' };
    var nr = ent.rot ? 0 : 1, d = itemDims(def, nr), grid = [];
    st.bag.forEach(function (e, k) {
      if (k === idx) return;
      var dd = itemDims(itemDef(e.id), e.rot);
      bagOccupy(grid, e.col, e.row, dd.w, dd.h);
    });
    if (bagFree(grid, ent.col, ent.row, d.w, d.h, cols)) { ent.rot = nr; return { ok: true, moved: false, rot: nr }; }
    var best = null;
    for (var r = 0; r < 200; r++) for (var c = 0; c <= cols - d.w; c++) {
      if (!bagFree(grid, c, r, d.w, d.h, cols)) continue;
      var dist = Math.abs(c - ent.col) + Math.abs(r - ent.row);
      if (!best || dist < best.dist) best = { col: c, row: r, dist: dist };
    }
    if (!best) return { ok: false, reason: 'blocked' };
    ent.col = best.col; ent.row = best.row; ent.rot = nr;
    return { ok: true, moved: true, rot: nr };
  }

  function markDone(st, id) { var e = (D().events || {})[id]; if (e && e.once !== false) st.done[id] = 1; }

  function finish(st, endingId) { st.ending = endingId; st.view = 'ending'; st.combat = null; st.event = null; st.chain = []; return st; }

  function combineAll(st) {
    var d = D(), merged = true, guard = 0;
    while (merged && guard++ < 20) {
      merged = false;
      var list = d.combines || [];
      for (var i = 0; i < list.length; i++) {
        var cb = list[i], ia = st.items.indexOf(cb.a), ib = st.items.indexOf(cb.b);
        if (ia >= 0 && ib >= 0) {
          st.items.splice(Math.max(ia, ib), 1); st.items.splice(Math.min(ia, ib), 1); st.items.push(cb.out);
          st.flashes.push({ k: 'combine', item: cb.out, other: cb.a === cb.out ? cb.b : cb.a, text: cb.text || '' });
          merged = true; break;
        }
      }
    }
  }

  function applyOutcome(st, out) {
    var d = D(), cfg = d.config || {}, fl = st.flashes;
    out = out || {};
    if (out.hp) { var bh = st.hp; st.hp = clamp(st.hp + out.hp, 0, st.maxHp); if (st.hp !== bh) fl.push({ k: 'hp', amt: st.hp - bh }); if (out.hp > 0 && st.hp === bh) fl.push({ k: 'hp', amt: 0, text: '体力已满' }); }
    if (out.san) { var bs = st.san; st.san = clamp(st.san + out.san, 0, st.maxSan); if (st.san !== bs) fl.push({ k: 'san', amt: st.san - bs }); if (out.san > 0 && st.san === bs) fl.push({ k: 'san', amt: 0, text: '理智已满' }); }
    if (out.doom) { var bd = st.doom; st.doom = clamp(st.doom + out.doom, 0, cfg.doomMax || 7); if (st.doom !== bd) fl.push({ k: 'doom', amt: st.doom - bd }); }
    if (out.flags) Object.keys(out.flags).forEach(function (k) { st.flags[k] = out.flags[k]; });
    if (out.clues) out.clues.forEach(function (c) { if (st.clues.indexOf(c) < 0) { st.clues.push(c); fl.push({ k: 'clue', text: '线索已记下' }); } });
    if (out.take) out.take.forEach(function (id) { var k = st.items.indexOf(id); if (k >= 0) st.items.splice(k, 1); });
    if (out.give) out.give.forEach(function (id) {
      st.items.push(id); st.tally.itemsFound++;
      var def = itemDef(id); fl.push({ k: 'item', item: id, text: '获得 ' + def.name });
    });
    if (out.give && out.give.length) combineAll(st);
    if (out.cost) st.tick = Math.min(cfg.maxTick || 22, (st.tick || 0) + out.cost);
  }

  function enterLocation(st) {
    var d = D(), loc = d.locations[st.location], list = (loc && loc.events) || [];
    for (var i = 0; i < list.length; i++) {
      var id = list[i], e = (d.events || {})[id];
      if (!e) continue;
      if (e.once !== false && st.done[id]) continue;
      if (!needOk(e.showIf, st)) continue;
      st.event = id; st.chain = [id]; st.view = 'event'; return id;
    }
    st.event = null; st.view = 'map'; st.chain = [];
    return null;
  }

  function beginNight(st) {
    var d = D(), cfg = d.config || {};
    st.tick = cfg.startTick || 0; st.flags = {}; st.clues = []; st.done = {}; st.ending = null; st.combat = null; st.flashes = []; st.bag = [];
    st.location = cfg.startLocation || (d.locationOrder || [])[0];
    enterLocation(st);
    return st;
  }

  /* 地图移动：换地点花 moveCost 刻；同一地点只算环顾，不花时间。到 05:00 直接天亮结局 */
  function travelTo(st, locId) {
    var d = D(), cfg = d.config || {}, loc = (d.locations || {})[locId];
    if (!loc || st.view !== 'map') return { ok: false };
    if (loc.open && !needOk(loc.open, st)) return { ok: false, locked: true, lockText: loc.lockText || '现在还去不了' };
    st.flashes = [];
    if (locId === st.location) { enterLocation(st); return { ok: true, moved: false, event: st.event }; }
    var cost = cfg.moveCost == null ? 1 : cfg.moveCost;
    if ((st.tick || 0) + cost >= (cfg.maxTick || 22)) { st.tick = cfg.maxTick || 22; finish(st, 'dawn'); return { ok: true, moved: true, ending: true }; }
    st.tick += cost; st.location = locId; st.chain = []; st.event = null;
    enterLocation(st);
    return { ok: true, moved: true, event: st.event };
  }

  /* 核心：选择一个选项。roll 可传入（测试用），不传则真掷 1..100 */
  function resolveChoice(st, evId, idx, roll) {
    var d = D(), cfg = d.config || {}, ev = (d.events || {})[evId];
    if (!ev || !ev.choices || !ev.choices[idx] || st.view !== 'event' || st.event !== evId) return null;
    var c = ev.choices[idx]; if (!avail(c, st)) return null;
    st.flashes = [];
    var meta = { check: null };
    var out = c;
    if (c.check) {
      var ch = rollChance(c.check, st);
      var r = roll != null ? roll : (1 + Math.floor(Math.random() * 100));
      var ok = r <= ch;
      st.tally.rolls++; if (ok) st.tally.success++;
      meta.check = { stat: c.check.stat, chance: ch, roll: r, ok: ok };
      out = (ok ? c.ok : c.no) || {};
    }
    out = out || {};
    applyOutcome(st, out);
    /* 1) 玩家明确写死的结局 */
    if (out.end) { finish(st, out.end); markDone(st, evId); return meta; }
    /* 2) 三条红线：体力、理智、潮痕 */
    if (st.hp <= 0) { finish(st, 'eaten'); return meta; }
    if (st.san <= 0) { finish(st, 'hollow'); return meta; }
    if (st.doom >= (cfg.doomMax || 7)) { finish(st, 'drowned'); return meta; }
    /* 3) 天亮了 */
    if ((st.tick || 0) >= (cfg.maxTick || 22)) { finish(st, 'dawn'); return meta; }
    /* 4) 进入战斗：不急着把当前事件记为完成，逃跑时整条事件链回滚 */
    if (out.combat && d.enemies && d.enemies[out.combat]) {
      var en = d.enemies[out.combat];
      st.combat = { enemy: out.combat, hp: en.hp, maxHp: en.hp, guard: false, stunned: false, turn: 1, log: [], win: out.win || null, from: evId, chain: (st.chain || [evId]).slice() };
      st.view = 'combat'; st.event = null; st.chain = [];
      return meta;
    }
    /* 5) 去下一个事件 / 回地图 */
    var to = out.to || 'map';
    if (to === 'map' || !d.events[to]) { markDone(st, evId); st.event = null; st.view = 'map'; st.chain = []; }
    else if (to === evId) { /* 留在原地（用于可重复事件） */ }
    else { markDone(st, evId); st.event = to; st.chain = (st.chain || [evId]).concat([to]); st.view = 'event'; }
    return meta;
  }

  /* 行囊里直接用（非战斗）：扣掉一件，回体力/理智 */
  function useItem(st, id) {
    var def = (D().items || {})[id], idx = st.items.indexOf(id);
    if (!def || !def.use || idx < 0 || st.combat) return false;
    st.flashes = [];
    st.items.splice(idx, 1);
    st.flashes.push({ k: 'use', item: id, text: def.use.text || ('你用了' + def.name + '。') });
    applyOutcome(st, { hp: def.use.hp || 0, san: def.use.san || 0 });
    return true;
  }

  /* ---------- 战斗 ---------- */
  function winCombat(st, steps) {
    var d = D(), c = st.combat;
    st.tally.kills++;
    markDone(st, c.from);
    var win = c.win;
    st.combat = null;
    steps.push({ k: 'dead' });
    if (win && d.events[win]) { st.view = 'event'; st.event = win; st.chain = [win]; st.event = win; }
    else { st.view = 'map'; st.event = null; st.chain = []; }
    steps.push({ k: 'win', line: '它不动了。', outcome: 'win' });
    return { outcome: 'win', steps: steps };
  }
  function enemyTurn(st, en, steps, rnd) {
    var c = st.combat; if (!c || c.hp <= 0) return;
    c.turn = (c.turn || 1) + 1; // 回合数由引擎记：每过一回合（含敌人被粗盐定住的那回合）加 1
    if (c.stunned) {
      c.stunned = false;
      var sl = '它被这一下镇住了，整回合动弹不得。';
      steps.push({ k: 'stun', line: sl, php: st.hp, psan: st.san, ehp: c.hp });
      c.log.push({ who: 'sys', text: sl }); return;
    }
    var moves = en.moves && en.moves.length ? en.moves : [{ name: '扑击', dmg: en.atk || [1, 1], line: en.name + '扑了上来。' }];
    var mv = moves[Math.floor(rnd() * moves.length)] || moves[0];
    var range = mv.dmg || en.atk || [1, 1];
    var dmg = range[0] + Math.floor(rnd() * (range[1] - range[0] + 1));
    if (c.guard) dmg = Math.max(1, Math.ceil(dmg / 2));
    c.guard = false;
    st.hp = Math.max(0, st.hp - dmg);
    steps.push({ k: 'enemy', move: mv.name, dmg: dmg, line: mv.line || (en.name + '动了。'), php: st.hp, psan: st.san, ehp: c.hp });
    c.log.push({ who: 'enemy', text: (mv.line || (en.name + '动了。')) + '（体力 -' + dmg + '）' });
    if (c.log.length > 40) c.log = c.log.slice(-40);
  }
  function combatAct(st, action, rnd) {
    rnd = rnd || Math.random;
    var d = D(), en, c = st.combat;
    if (!c || st.view !== 'combat') return { outcome: 'none', steps: [] };
    en = (d.enemies || {})[c.enemy] || { name: '潮物', hp: 8, atk: [1, 2], moves: [] };
    var steps = [], action2 = action || { type: 'guard' };
    function randInt(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
    function finishEnemyOrLose() {
      if (st.hp <= 0) { steps.push({ k: 'lose', line: '你的膝盖一软，咸水从鞋底一直漫了上来。', php: 0, psan: st.san, ehp: c.hp }); finish(st, 'eaten'); return { outcome: 'lose', steps: steps }; }
      return null;
    }
    if (action2.type === 'weapon') {
      var def = (d.items || {})[action2.item];
      if (!def || !def.dmg || st.items.indexOf(action2.item) < 0) return { outcome: 'none', steps: [] };
      var hitCh = def.hit || 85, r = randInt(1, 100), hit = r <= hitCh, dmg = 0;
      if (hit) { dmg = randInt(def.dmg[0], def.dmg[1]); c.hp = Math.max(0, c.hp - dmg); }
      var l1 = hit ? ('你抡起' + def.name + '，结结实实砸下去——' + dmg + ' 点伤害。') : ('你挥出' + def.name + '，只劈到了一把咸湿的空气。');
      steps.push({ k: 'atk', who: 'player', item: action2.item, hit: hit, roll: r, chance: hitCh, dmg: dmg, line: l1, php: st.hp, psan: st.san, ehp: c.hp });
      c.log.push({ who: 'player', text: l1 });
      if (c.hp <= 0) return winCombat(st, steps);
      enemyTurn(st, en, steps, rnd);
      return finishEnemyOrLose() || { outcome: 'continue', steps: steps };
    }
    if (action2.type === 'item') {
      var dm = (d.items || {})[action2.item], cb = dm && dm.combat, ix = st.items.indexOf(action2.item);
      if (!cb || ix < 0) return { outcome: 'none', steps: [] };
      st.items.splice(ix, 1);
      var bits = [];
      if (cb.dmg) { c.hp = Math.max(0, c.hp - cb.dmg); bits.push('造成 ' + cb.dmg + ' 点伤害'); }
      if (cb.stun) { c.stunned = true; bits.push('它僵住了'); }
      if (cb.hp) { var b1 = st.hp; st.hp = clamp(st.hp + cb.hp, 0, st.maxHp); if (st.hp > b1) bits.push('体力 +' + (st.hp - b1)); }
      if (cb.san) { var b2 = st.san; st.san = clamp(st.san + cb.san, 0, st.maxSan); if (st.san > b2) bits.push('理智 +' + (st.san - b2)); }
      var l2 = '你用了' + dm.name + '：' + (cb.text || (bits.join('，') + '。'));
      steps.push({ k: 'item', who: 'player', item: action2.item, line: l2, text: cb.text || '', dmg: cb.dmg || 0, stun: !!cb.stun, php: st.hp, psan: st.san, ehp: c.hp });
      c.log.push({ who: 'player', text: l2 });
      if (c.hp <= 0) return winCombat(st, steps);
      enemyTurn(st, en, steps, rnd);
      return finishEnemyOrLose() || { outcome: 'continue', steps: steps };
    }
    if (action2.type === 'guard') {
      c.guard = true;
      var sBefore = st.san; st.san = clamp(st.san + 1, 0, st.maxSan);
      var l3 = '你压低呼吸，稳住脚跟，准备硬吃这一下。' + (st.san > sBefore ? '（理智 +' + (st.san - sBefore) + '）' : '');
      steps.push({ k: 'guard', line: l3, php: st.hp, psan: st.san, ehp: c.hp });
      c.log.push({ who: 'player', text: l3 });
      enemyTurn(st, en, steps, rnd);
      return finishEnemyOrLose() || { outcome: 'continue', steps: steps };
    }
    if (action2.type === 'flee') {
      if (en.flee === false) {
        var l4 = '它把退路堵死了。这里只能站着把事做完。';
        steps.push({ k: 'noflee', line: l4, php: st.hp, psan: st.san, ehp: c.hp });
        c.log.push({ who: 'sys', text: l4 });
        enemyTurn(st, en, steps, rnd);
        return finishEnemyOrLose() || { outcome: 'continue', steps: steps };
      }
      var fc = fleeChance(st), fr = randInt(1, 100), ok = fr <= fc;
      if (ok) {
        var l5 = '你转身就跑——潮声追了几步，就停在了雾里。';
        steps.push({ k: 'fled', line: l5, roll: fr, chance: fc, php: st.hp, psan: st.san, ehp: c.hp });
        var chain = (c.chain || [c.from]).slice();
        chain.forEach(function (id) { delete st.done[id]; });
        /* 回到这条链的头一个事件，并把链收回头部：重新选路时再按实际走到的节点往后接 */
        st.combat = null; st.view = 'event'; st.event = chain[0]; st.chain = [chain[0]];
        return { outcome: 'fled', steps: steps };
      }
      var l6 = '你想跑，脚踝却被什么东西缠住了。（逃跑失败）';
      steps.push({ k: 'fleefail', line: l6, roll: fr, chance: fc, php: st.hp, psan: st.san, ehp: c.hp });
      c.log.push({ who: 'sys', text: l6 });
      enemyTurn(st, en, steps, rnd);
      return finishEnemyOrLose() || { outcome: 'continue', steps: steps };
    }
    return { outcome: 'none', steps: [] };
  }

  var api = {
    SAVE_KEY: SAVE_KEY, STATS: STATS, TYPE_LABEL: TYPE_LABEL,
    newState: newState, beginNight: beginNight, needOk: needOk, avail: avail, totalStat: totalStat, rollChance: rollChance,
    fleeChance: fleeChance, packBag: packBag, enterLocation: enterLocation, travelTo: travelTo, resolveChoice: resolveChoice,
    useItem: useItem, bagLayout: bagLayout, placeItem: placeItem, rotateItem: rotateItem, combatAct: combatAct, applyOutcome: applyOutcome, timeStr: timeStr, finish: finish
  };
  root.EdenHorror = api;

  /* ================= 仅浏览器：界面与动效 ================= */
  if (typeof document === 'undefined' || !document.body) return;

  var st = null;
  var ui = { sheet: null, detail: null, busy: false, sound: false, gate: true };
  var bagDrag = null, bagJustDragged = false;
  var gateEl, rootEl, hudEl, mainEl, sheetWrap, diceEl, toastsEl, bgArtEl, curtainEl, logTimer = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function sub(text) {
    var a = st ? archById(st.arch) : { name: '' };
    return String(text == null ? '' : text).replace(/\{hour\}/g, st ? timeStr(st) : '18:00').replace(/\{player\}/g, a.name || '你');
  }

  /* ---------- 音效：合成潮声底噪 + 提示音（首次点击后才启动） ---------- */
  var actx = null, drone = null;
  try { ui.sound = localStorage.getItem(SOUND_KEY) === '1'; } catch (e) { }
  function ensureAudio() {
    if (actx) return true;
    try { var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return false; actx = new AC(); return true; } catch (e) { return false; }
  }
  function startDrone() {
    if (drone || !ensureAudio()) return;
    try {
      if (actx.state === 'suspended') actx.resume();
      var t = actx.currentTime; drone = [];
      var o1 = actx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55; var g1 = actx.createGain(); g1.gain.value = 0.04; o1.connect(g1).connect(actx.destination); o1.start(t); drone.push(o1, g1);
      var o2 = actx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 82.4; var g2 = actx.createGain(); g2.gain.value = 0.012; o2.connect(g2).connect(actx.destination); o2.start(t); drone.push(o2, g2);
      var len = Math.floor(actx.sampleRate * 4), buf = actx.createBuffer(1, len, actx.sampleRate), data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
      var flt = actx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 380;
      var g3 = actx.createGain(); g3.gain.value = 0.03;
      var lfo = actx.createOscillator(); lfo.frequency.value = 0.11; var lg = actx.createGain(); lg.gain.value = 0.018; lfo.connect(lg).connect(g3.gain); lfo.start(t);
      src.connect(flt).connect(g3).connect(actx.destination); src.start(t); drone.push(src, flt, g3, lfo, lg);
    } catch (e) { }
  }
  function stopDrone() {
    if (!drone) return;
    drone.forEach(function (n) { try { if (n.stop) n.stop(); if (n.disconnect) n.disconnect(); } catch (e) { } });
    drone = null;
  }
  function blip(freq, dur, type, gain, when) {
    if (!ui.sound || !ensureAudio()) return;
    try {
      if (actx.state === 'suspended') actx.resume();
      var t = actx.currentTime + (when || 0), o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain || 0.06, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12));
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + (dur || 0.12) + 0.03);
    } catch (e) { }
  }
  function sfx(name) {
    if (!ui.sound) return;
    if (name === 'click') blip(240, 0.05, 'triangle', 0.045);
    else if (name === 'step') { blip(90, 0.13, 'sine', 0.09); blip(70, 0.16, 'sine', 0.06, 0.09); }
    else if (name === 'hit') { blip(85, 0.16, 'square', 0.08); blip(60, 0.2, 'sawtooth', 0.06, 0.03); }
    else if (name === 'hurt') { blip(130, 0.22, 'sawtooth', 0.09); blip(98, 0.24, 'sawtooth', 0.06, 0.06); }
    else if (name === 'heal') { blip(523, 0.16, 'sine', 0.06); blip(659, 0.2, 'sine', 0.05, 0.09); }
    else if (name === 'item') { blip(784, 0.09, 'triangle', 0.06); blip(1047, 0.14, 'triangle', 0.05, 0.07); }
    else if (name === 'clue') { blip(440, 0.12, 'sine', 0.055); blip(620, 0.18, 'sine', 0.045, 0.1); }
    else if (name === 'success') { blip(659, 0.12, 'triangle', 0.06); blip(880, 0.2, 'triangle', 0.05, 0.08); }
    else if (name === 'fail') { blip(155, 0.26, 'sawtooth', 0.075); blip(116, 0.3, 'sawtooth', 0.06, 0.08); }
    else if (name === 'win') { blip(392, 0.2, 'triangle', 0.06); blip(523, 0.24, 'triangle', 0.05, 0.12); blip(659, 0.34, 'triangle', 0.045, 0.24); }
    else if (name === 'bell') { blip(196, 0.8, 'sine', 0.07); blip(392, 0.6, 'sine', 0.03, 0.02); }
    else if (name === 'dice') { blip(900, 0.03, 'square', 0.025); }
    else if (name === 'seal') { blip(220, 0.3, 'sine', 0.07); blip(165, 0.5, 'sine', 0.06, 0.14); }
    else if (name === 'combine') { blip(523, 0.1, 'triangle', 0.055); blip(784, 0.12, 'triangle', 0.05, 0.09); blip(1047, 0.24, 'triangle', 0.045, 0.19); }
  }
  function toggleSound() {
    ui.sound = !ui.sound;
    try { localStorage.setItem(SOUND_KEY, ui.sound ? '1' : '0'); } catch (e) { }
    if (ui.sound) { startDrone(); sfx('heal'); } else stopDrone();
    var b = rootEl && rootEl.querySelector('[data-act="sound"]'); if (b) b.classList.toggle('is-on', ui.sound);
  }

  /* ---------- 存档 ---------- */
  function save() { if (!st) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(st)); } catch (e) { } }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!s || s.v !== 1 || !s.arch) return null;
      if (s.view === 'boot') return null;
      if (!s.flags) s.flags = {}; if (!s.clues) s.clues = []; if (!s.items) s.items = []; if (!s.done) s.done = {};
      if (!Array.isArray(s.bag)) s.bag = [];
      if (!s.tally) s.tally = { rolls: 0, success: 0, kills: 0, itemsFound: 0 };
      if (typeof s.tick !== 'number') s.tick = 0;
      return s;
    } catch (e) { return null; }
  }

  /* 封面上的“上次到这了”小票 */
  function saveMeta(s) {
    if (!s || !s.arch) return '';
    var a = archById(s.arch), right;
    if (s.view === 'ending') { var e = (D().endings || {})[s.ending]; right = e ? '结局 · ' + e.title : '已落幕'; }
    else if (s.view === 'combat') right = '正卡在 ' + timeStr(s) + ' 的遭遇里';
    else right = timeStr(s) + ' · 灯火未熄';
    return a.name + ' · ' + right;
  }

  /* ================= 界面骨架 ================= */
  function gateHtml() {
    var sv = load(), has = !!sv, ended = has && sv.view === 'ending';
    var d = D();
    var prime = has && !ended ? '<button class="hxg-btn hxg-btn--prime" data-gate="continue"><span>继续守夜</span><small>' + esc(saveMeta(sv)) + '</small></button>'
      : '<button class="hxg-btn hxg-btn--prime" data-gate="new"><span>走进雾港</span><small>' + (ended ? '上一夜已经落幕 · 再挑一个人下车' : '选一个出身 · 一整夜 · 一条命') + '</small></button>';
    var sec = has ? '<button class="hxg-btn" data-gate="new"><span>' + (ended ? '再走一夜' : '换一个人出身') + '</span><small>重新从 18:00 开始</small></button>' : '';
    return [
      '<div class="hxg-bg" style=\'background-image:', ART('gate'), '\'></div>',
      '<div class="hxg-tint"></div>',
      '<div class="hxg-fog hxg-fog--a"></div><div class="hxg-fog hxg-fog--b"></div>',
      '<div class="hxg-grain"></div><div class="hxg-vig"></div>',
      '<div class="hxg-beam"></div>',
      '<div class="hxg-scan"></div>',
      '<div class="hxg-top"><span>EDEN // 残响档案 001</span><span class="hxg-rec"><i></i>频道 104.8 已被潮声占用</span></div>',
      '<div class="hxg-main">',
      '  <div class="hxg-kicker">伊甸 · 残响 第一章</div>',
      '  <h1 class="hxg-title" data-text="潮噪">潮噪</h1>',
      '  <div class="hxg-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>',
      '  <div class="hxg-sub">雾港<span>·</span>落潮祭</div>',
      '  <p class="hxg-tag">', esc(d.cover && d.cover.tagline || '每晚 23:47，雾港广播会念一串淹死者的名字。'), '</p>',
      '  <div class="hxg-actions">', prime, sec, '</div>',
      '  <button class="hxg-btn hxg-btn--ghost" data-gate="old"><span>旧章 · 伊甸号</span><small>继续原来的航程（进度不受影响）</small></button>',
      '</div>',
      '<div class="hxg-foot"><span>18:00 → 05:00</span><i></i><span>五维检定</span><i></i><span>格子行囊</span><i></i><span>六个结局</span></div>'
    ].join('');
  }
  function showGate() {
    if (!gateEl) return;
    ui.gate = true; ui.sheet = null; ui.busy = false;
    gateEl.innerHTML = gateHtml(); gateEl.hidden = false;
    rootEl.hidden = true; document.body.classList.add('hx-gate-open'); document.body.classList.remove('hx-on');
    hudEl.hidden = true; if (sheetWrap) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; }
    stopDrone();
  }
  function dismissGateToOld() {
    gateEl.hidden = true; rootEl.hidden = true; ui.gate = false; stopDrone();
    document.body.classList.remove('hx-gate-open', 'hx-on');
    var intro = document.getElementById('intro'); if (intro) { intro.hidden = true; intro.classList.remove('out'); }
    document.body.classList.remove('locked');
  }
  function showHorror() {
    gateEl.hidden = true; rootEl.hidden = false; ui.gate = false;
    document.body.classList.remove('hx-gate-open'); document.body.classList.add('hx-on');
    if (ui.sound) startDrone();
  }

  function buildDom() {
    gateEl = document.createElement('div'); gateEl.id = 'hxg'; gateEl.className = 'hxg'; gateEl.setAttribute('role', 'dialog'); gateEl.setAttribute('aria-label', '潮噪 · 封面');
    document.body.appendChild(gateEl);
    rootEl = document.createElement('div'); rootEl.id = 'hx'; rootEl.className = 'hx'; rootEl.hidden = true;
    rootEl.innerHTML = [
      '<div class="hx-bg" aria-hidden="true">',
      '  <div class="hx-bg-art" id="hxbgart"></div>',
      '  <div class="hx-bg-tint"></div><div class="hx-fog hx-fog--a"></div><div class="hx-fog hx-fog--b"></div>',
      '  <div class="hx-rain"></div><div class="hx-grain"></div><div class="hx-vig"></div>',
      '</div>',
      '<header class="hx-top" id="hxtop" hidden></header>',
      '<main class="hx-main" id="hxmain"></main>',
      '<div class="hx-sheetwrap" id="hxsheet" hidden></div>',
      '<div class="hx-dice" id="hxdice" hidden></div>',
      '<div class="hx-toasts" id="hxtoasts" aria-live="polite"></div>',
      '<div class="hx-curtain" id="hxcurtain" aria-hidden="true"></div>'
    ].join('');
    document.body.appendChild(rootEl);
    hudEl = $('hxtop'); mainEl = $('hxmain'); sheetWrap = $('hxsheet'); diceEl = $('hxdice'); toastsEl = $('hxtoasts'); bgArtEl = $('hxbgart'); curtainEl = $('hxcurtain');
    /* 旧章页签栏注入一个入口 */
    var tools = document.querySelector('#tabbar .tabtools');
    if (tools && !document.getElementById('hx-entry')) {
      var entry = document.createElement('button'); entry.className = 'tbtn'; entry.id = 'hx-entry'; entry.type = 'button'; entry.title = '潮噪 · 新章'; entry.textContent = '潮';
      entry.onclick = function () { showGate(); };
      tools.insertBefore(entry, tools.firstChild);
    }
    gateEl.addEventListener('click', onGateClick);
    rootEl.addEventListener('click', onRootClick);
    sheetWrap.addEventListener('pointerdown', onBagPointerDown);
    sheetWrap.addEventListener('pointermove', onBagPointerMove);
    sheetWrap.addEventListener('pointerup', onBagPointerUp);
    sheetWrap.addEventListener('pointercancel', onBagPointerCancel);
  }

  /* ================= HUD ================= */
  var ICON = {
    bag: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h14l1 11H4L5 9Z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/><path d="M9 14h6"/></svg>',
    clue: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z"/><path d="M8 20a3 3 0 0 1 0-6h11"/><path d="M9 8h6"/></svg>',
    sound: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path class="w1" d="M16 9a4 4 0 0 1 0 6"/><path class="w2" d="M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
    cover: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h5v16h-5"/><path d="M4 12h11"/><path d="m11 8 4 4-4 4"/></svg>'
  };
  function phaseOf(tick) { return tick < 4 ? '黄昏' : tick < 9 ? '入夜' : tick < 14 ? '子夜' : tick < 20 ? '凌晨' : '潮水将退'; }

  function renderHud(show) {
    if (!hudEl) return;
    hudEl.hidden = !show;
    if (!show || !st || st.view === 'boot') { hudEl.innerHTML = ''; return; }
    var d = D(), cfg = d.config || {}, maxTick = cfg.maxTick || 22, doomMax = cfg.doomMax || 7;
    var pct = Math.round(clamp(st.tick / maxTick, 0, 1) * 100), hpPct = Math.round(clamp(st.hp / st.maxHp, 0, 1) * 100), sanPct = Math.round(clamp(st.san / st.maxSan, 0, 1) * 100);
    var pips = ''; for (var i = 0; i < doomMax; i++) pips += '<i class="' + (i < st.doom ? 'on' : '') + '"></i>';
    var low = st.hp <= 3 ? 'is-low' : '';
    hudEl.innerHTML = [
      '<div class="hx-hud-row hx-hud-row--brand">',
      '  <div class="hx-brand"><b>潮噪</b><span>雾港落潮祭</span></div>',
      '  <div class="hx-tools">',
      '    <button class="hx-tool" data-act="bag" title="行囊" aria-label="打开行囊">' + ICON.bag + '<span>行囊</span><i class="hx-badge">' + st.items.length + '</i></button>',
      '    <button class="hx-tool" data-act="clues" title="线索簿" aria-label="打开线索簿">' + ICON.clue + '<span>线索</span></button>',
      '    <button class="hx-tool ' + (ui.sound ? 'is-on' : '') + '" data-act="sound" title="潮声" aria-label="开关潮声音效">' + ICON.sound + '</button>',
      '    <button class="hx-tool" data-act="cover" title="回到封面" aria-label="回到封面">' + ICON.cover + '</button>',
      '  </div>',
      '</div>',
      '<div class="hx-hud-row hx-hud-row--vitals">',
      '  <div class="hx-clock"><b class="hx-time">' + timeStr(st) + '</b><span class="hx-phase">' + phaseOf(st.tick) + '</span>',
      '    <div class="hx-night" title="离 05:00 还有 ' + (maxTick - st.tick) + ' 刻"><i style="width:' + pct + '%"></i><u style="left:25%"></u><u style="left:50%"></u><u style="left:75%"></u></div>',
      '  </div>',
      '  <div class="hx-vital ' + low + '" data-v="hp"><div class="hx-vital-top"><span>体力</span><b><span id="hxhp-num">' + st.hp + '</span><em>/' + st.maxHp + '</em></b></div><div class="hx-meter hx-meter--hp"><i id="hxhp-fill" style="width:' + hpPct + '%"></i></div></div>',
      '  <div class="hx-vital" data-v="san"><div class="hx-vital-top"><span>理智</span><b><span id="hxsan-num">' + st.san + '</span><em>/' + st.maxSan + '</em></b></div><div class="hx-meter hx-meter--san"><i id="hxsan-fill" style="width:' + sanPct + '%"></i></div></div>',
      '  <div class="hx-vital hx-vital--doom" data-v="doom"><div class="hx-vital-top"><span>潮痕</span><b><span id="hxdoom-num">' + st.doom + '</span><em>/' + doomMax + '</em></b></div><div class="hx-pips" id="hxdoom-pips">' + pips + '</div></div>',
      '</div>'
    ].join('');
  }
  function setVitalNums(hp, san, doom) {
    if (!hudEl || hp == null) return;
    var hpN = $('hxhp-num'); if (hpN) { hpN.textContent = hp; var f = $('hxhp-fill'); if (f) f.style.width = Math.round(clamp(hp / st.maxHp, 0, 1) * 100) + '%'; var b = hpN.closest('.hx-vital'); if (b) b.classList.toggle('is-low', hp <= 3); }
    if (san != null) { var sN = $('hxsan-num'); if (sN) { sN.textContent = san; var f2 = $('hxsan-fill'); if (f2) f2.style.width = Math.round(clamp(san / st.maxSan, 0, 1) * 100) + '%'; } }
    if (doom != null) { var dN = $('hxdoom-num'); if (dN) dN.textContent = doom; var p = $('hxdoom-pips'); if (p) Array.prototype.forEach.call(p.children, function (el, i) { el.classList.toggle('on', i < doom); }); }
  }
  function pulseVital(v) { var el = hudEl && hudEl.querySelector('[data-v="' + v + '"]'); if (!el) return; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }

  /* ================= 各视图 ================= */
  function setArt(key) {
    var k = ART(key) ? key : (ART('gate') ? 'gate' : 'gate');
    if (bgArtEl) bgArtEl.style.backgroundImage = ART(k) || 'none';
    rootEl.dataset.loc = k;
  }
  function statBar(val, cls) { var w = Math.round(clamp(val, 0, 70) / 70 * 100); return '<span class="hx-statbar ' + (cls || '') + '"><i style="width:' + w + '%"></i></span>'; }

  function bootHtml() {
    var d = D(); var glyph = { warden: '🕯', reporter: '✒', scavenger: '⚓' };
    return [
      '<section class="hx-view hx-boot">',
      '<div class="hx-kicker">雾港落潮祭 · 入场登记</div>',
      '<h1 class="hx-big">今夜，谁在站牌下醒来？</h1>',
      '<p class="hx-lead">末班车把你丢在了雾港。三个人的口袋不一样，骨头也不一样——但都只剩这一夜。</p>',
      '<div class="hx-arches">',
      (d.archetypes || []).map(function (a, i) {
        var stats = Object.keys(STATS).map(function (k) { return '<div class="hx-arch-stat"><span>' + STATS[k].name + '</span>' + statBar((a.stats || {})[k] || 0, 'hx-statbar--' + k) + '<b>' + ((a.stats || {})[k] || 0) + '</b></div>'; }).join('');
        var items = (a.items || []).map(function (id) { var it = itemDef(id); return '<span class="hx-arch-item" title="' + esc(it.name) + '">' + esc(it.icon || '📦') + '</span>'; }).join('');
        return [
          '<button class="hx-arch" data-act="start" data-arch="' + esc(a.id) + '" style="--d:' + (0.08 + i * 0.09) + 's">',
          '  <span class="hx-arch-glyph" aria-hidden="true">' + (glyph[a.id] || '◆') + '</span>',
          '  <span class="hx-arch-en">' + esc(a.en || '') + '</span>',
          '  <b class="hx-arch-name">' + esc(a.name) + '</b>',
          '  <em class="hx-arch-tag">' + esc(a.tagline || '') + '</em>',
          '  <span class="hx-arch-desc">' + esc(a.desc || '') + '</span>',
          '  <span class="hx-arch-stats">' + stats + '</span>',
          '  <span class="hx-arch-foot"><span class="hx-arch-vit"><i>♥</i>' + a.hp + '<i>◈</i>' + a.san + '</span><span class="hx-arch-items">' + items + '</span><span class="hx-arch-go">以 TA 的身份下车 →</span></span>',
          '</button>'
        ].join('');
      }).join(''),
      '</div>',
      '<div class="hx-boot-foot">检定成功率 = 出身属性 ± 情境修正 + 行囊里的加成。掷 1–100，不大于成功率就算成。<br>每去一个地方花 1 刻（半小时），18:00 到次日 05:00。</div>',
      '</section>'
    ].join('');
  }

  function introHtml() {
    var a = archById(st.arch), d = D();
    var paras = (a.intro || []).map(function (p, i) { return '<p class="hx-para" style="--d:' + (0.15 + i * 0.16) + 's">' + esc(sub(p)) + '</p>'; }).join('');
    return [
      '<section class="hx-view hx-intro">',
      '<div class="hx-kicker">序 · ' + esc(a.name) + '</div>',
      '<h1 class="hx-title-lg">' + esc(a.tagline || '末班车到了终点') + '</h1>',
      '<div class="hx-paper hx-paper--wide">' + paras + '</div>',
      '<div class="hx-cta-row"><button class="hx-btn hx-btn--prime" data-act="begin">睁开眼，下车 <i>→</i></button></div>',
      '</section>'
    ].join('');
  }

  function mapHtml() {
    var d = D(), cfg = d.config || {}, loc = d.locations[st.location] || {}, list = d.locationOrder || Object.keys(d.locations || {});
    var whispers = loc.whispers || [], whisper = whispers.length ? whispers[(st.tick + 1) % whispers.length] : '';
    var cards = list.map(function (id, i) {
      var l = d.locations[id]; if (!l) return '';
      var open = !l.open || needOk(l.open, st), here = id === st.location;
      return [
        '<button class="hx-loc ' + (open ? '' : 'is-locked ') + (here ? 'is-here' : '') + '" data-act="travel" data-loc="' + esc(id) + '" data-open="' + (open ? '1' : '0') + '" style=\'--d:', (0.05 + i * 0.055).toFixed(2), 's;--art:', ART(l.art || id) || ART('station'), '\'>',
        '  <span class="hx-loc-art"></span><span class="hx-loc-shade"></span>',
        '  <span class="hx-loc-txt"><small>' + esc(l.en || '') + '</small><b>' + esc(l.name) + '</b><em>' + (here ? '你在这里 · 环顾四周' : (open ? '走过去 · 半小时' : '潮水挡着路')) + '</em></span>',
        open ? '' : '  <span class="hx-loc-lock"><i>🔒</i><span>' + esc(l.lockText || '现在还去不了') + '</span></span>',
        here ? '  <span class="hx-loc-flag">此刻</span>' : '',
        '</button>'
      ].join('');
    }).join('');
    var checklist = (d.checklist || []).map(function (c) {
      var has = st.items.indexOf(c.item) >= 0;
      return '<div class="hx-check-row ' + (has ? 'on' : '') + '"><i>' + (has ? '✓' : '○') + '</i><div><b>' + esc(c.label) + '</b><small>' + (has ? '已到手' : esc(c.hint || '')) + '</small></div></div>';
    }).join('');
    var have = (d.checklist || []).filter(function (c) { return st.items.indexOf(c.item) >= 0; }).length, total = (d.checklist || []).length;
    return [
      '<section class="hx-view hx-map">',
      '<div class="hx-maphead">',
      '  <div><div class="hx-kicker">雾港 · ' + phaseOf(st.tick) + ' · ' + timeStr(st) + '</div><h1 class="hx-big">天还没亮。</h1></div>',
      '  <div class="hx-moon" aria-hidden="true">' + phaseOf(st.tick) + '</div>',
      '</div>',
      whisper ? '<blockquote class="hx-whisper">' + esc(sub(whisper)) + '<cite>—— 站在' + esc(loc.name || '雾港') + '听见的</cite></blockquote>' : '',
      '<div class="hx-locgrid">' + cards + '</div>',
      '<div class="hx-check"><div class="hx-check-head"><span>守夜清单</span><b>' + have + ' / ' + total + (have >= total && total ? ' · 该去灯塔了' : '') + '</b></div>' + checklist + '</div>',
      '<div class="hx-mapfoot">每换一个地方，花掉 <b>1 刻</b>（半小时）。<br>潮痕满了、体力或理智见底，这一夜就提前结束——05:00 一到，潮水也会替你做完决定。</div>',
      '</section>'
    ].join('');
  }

  function choiceTags(c, ok) {
    var tags = '';
    if (c.check) {
      var ch = rollChance(c.check, st);
      tags += '<span class="hx-tag hx-tag--' + (ch >= 60 ? 'good' : ch >= 35 ? 'mid' : 'bad') + '">' + STATS[c.check.stat].name + ' ' + ch + '%</span>';
    }
    if (c.combat) tags += '<span class="hx-tag hx-tag--fight">会动手</span>';
    if (c.end) tags += '<span class="hx-tag hx-tag--end">抉择</span>';
    if (c.need && !ok) tags += '<span class="hx-tag hx-tag--lock">' + esc(c.needText || '条件不足') + '</span>';
    return tags;
  }
  function eventHtml() {
    var d = D(), loc = d.locations[st.location] || {}, ev = d.events[st.event] || { text: ['……'], choices: [] };
    var title = ev.title || loc.name || '';
    var paras = (ev.text || []).map(function (p, i) { return '<p class="hx-para" style="--d:' + (0.12 + Math.min(i, 9) * 0.13).toFixed(2) + 's">' + esc(sub(p)) + '</p>'; }).join('');
    var choices = (ev.choices || []).map(function (c, i) {
      var ok = avail(c, st);
      return '<button class="hx-choice ' + (ok ? '' : 'is-locked ') + (c.check ? 'has-check ' : '') + '" data-act="choose" data-i="' + i + '" data-open="' + (ok ? '1' : '0') + '" style="--d:' + (0.28 + Math.min((ev.text || []).length, 8) * 0.12 + i * 0.07).toFixed(2) + 's"><span class="hx-choice-t">' + esc(sub(c.t)) + '</span><span class="hx-choice-tags">' + choiceTags(c, ok) + '</span></button>';
    }).join('');
    var wl = (loc.whispers || []); var wh = wl.length ? wl[(st.tick + st.clues.length) % wl.length] : '';
    return [
      '<section class="hx-view hx-event">',
      '<div class="hx-evt-head"><span class="hx-chip">' + esc(loc.name || '雾港') + '</span><span class="hx-chip">' + timeStr(st) + '</span></div>',
      '<h1 class="hx-evt-title">' + esc(sub(title)) + '</h1>',
      '<div class="hx-paper" data-act="reveal">' + paras + '</div>',
      '<div class="hx-choices">' + choices + '</div>',
      wh ? '<div class="hx-evt-whisper">' + esc(sub(wh)) + '</div>' : '',
      '</section>'
    ].join('');
  }

  function combatHtml() {
    var d = D(), c = st.combat; if (!c) return '';
    var en = (d.enemies || {})[c.enemy] || { name: '潮物', art: 'saltcoat', hp: 8, atk: [1, 2], moves: [] };
    var pct = Math.round(clamp(c.hp / c.maxHp, 0, 1) * 100);
    var seen = {}, weapons = [], eats = [];
    st.items.forEach(function (id) { if (seen[id]) return; seen[id] = 1; var def = itemDef(id); if (def.dmg) weapons.push({ id: id, def: def }); else if (def.combat) eats.push({ id: id, def: def }); });
    var wb = weapons.map(function (w) {
      return '<button class="hx-cbtn hx-cbtn--weapon" data-act="cact" data-kind="weapon" data-item="' + esc(w.id) + '"><span class="hx-cbtn-ico">' + esc(w.def.icon) + '</span><span class="hx-cbtn-t"><b>' + esc(w.def.name) + '</b><small>伤害 ' + w.def.dmg[0] + '–' + w.def.dmg[1] + ' · 命中 ' + (w.def.hit || 85) + '%</small></span></button>';
    }).join('');
    var eb = eats.map(function (w) {
      var cnt = st.items.filter(function (x) { return x === w.id; }).length, cb = w.def.combat, sum = cb.dmg ? ('伤害 ' + cb.dmg + (cb.stun ? ' · 定住它' : '')) : (cb.hp ? ('体力 +' + cb.hp) : ('理智 +' + cb.san));
      return '<button class="hx-cbtn hx-cbtn--item" data-act="cact" data-kind="item" data-item="' + esc(w.id) + '"><span class="hx-cbtn-ico">' + esc(w.def.icon) + '</span><span class="hx-cbtn-t"><b>' + esc(w.def.name) + (cnt > 1 ? ' ×' + cnt : '') + '</b><small>' + sum + '</small></span></button>';
    }).join('');
    if (!wb && !eb) wb = '<div class="hx-cnone">行囊里没有能用的东西了——只能靠稳住自己和两条腿。</div>';
    var flee = en.flee === false ? '' : '<button class="hx-cbtn hx-cbtn--flee" data-act="cact" data-kind="flee"><span class="hx-cbtn-ico">🏃</span><span class="hx-cbtn-t"><b>转身就跑</b><small>成功约 ' + fleeChance(st) + '%</small></span></button>';
    var log = (c.log || []).slice(-4).map(function (l) { return '<p class="hx-clogline hx-clogline--' + (l.who || 'sys') + '">' + esc(l.text) + '</p>'; }).join('');
    return [
      '<section class="hx-view hx-combat" id="hxcombat">',
      '<div class="hx-cb-top"><span class="hx-chip hx-chip--blood">遭遇战</span><span class="hx-cb-turn">第 ' + c.turn + ' 回合</span></div>',
      '<div class="hx-enemy hx-enemy--' + esc(en.art || c.enemy) + '" id="hxenemy">',
      '  <div class="hx-enemyart" style=\'background-image:', ART(en.art || c.enemy) || '', '\'></div>',
      '  <div class="hx-enemyaura"></div>',
      '  <div class="hx-enemybar"><div class="hx-enemy-name"><b>' + esc(en.name) + '</b><small>' + esc(en.en || '') + '</small></div><div class="hx-meter hx-meter--enemy"><i id="hxehp-fill" style="width:' + pct + '%"></i></div><div class="hx-enemy-hp"><span id="hxehp-num">' + c.hp + '</span> / ' + c.maxHp + '</div></div>',
      '</div>',
      '<div class="hx-clog" id="hxclog">' + log + '</div>',
      '<div class="hx-cactions" id="hxcactions">',
      '  <div class="hx-cgroup"><div class="hx-cgroup-t">兵器</div><div class="hx-cgrid">' + wb + '</div></div>',
      eb ? '  <div class="hx-cgroup"><div class="hx-cgroup-t">消耗品</div><div class="hx-cgrid">' + eb + '</div></div>' : '',
      '  <div class="hx-cgroup"><div class="hx-cgroup-t">稳住自己</div><div class="hx-cgrid">',
      '    <button class="hx-cbtn hx-cbtn--guard" data-act="cact" data-kind="guard"><span class="hx-cbtn-ico">✋</span><span class="hx-cbtn-t"><b>稳住防御</b><small>少挨近一半伤害 · 理智 +1</small></span></button>',
      flee, '</div></div>',
      '</div>',
      '</section>'
    ].join('');
  }

  function endingHtml() {
    var d = D(), end = (d.endings || {})[st.ending] || { title: '夜结束了', kind: 'bad', sub: '', text: ['……'], tip: '' }, kind = end.kind || 'bad';
    var mark = kind === 'true' ? '终幕 · 天亮了' : kind === 'bitter' ? '余烬' : kind === 'death' ? '这一夜没能走出雾港' : '落幕';
    var paras = (end.text || []).map(function (p, i) { return '<p class="hx-para" style="--d:' + (0.2 + Math.min(i, 10) * 0.16).toFixed(2) + 's">' + esc(sub(p)) + '</p>'; }).join('');
    var t = st.tally || {};
    return [
      '<section class="hx-view hx-ending hx-ending--' + esc(kind) + '">',
      '<div class="hx-end-mark">' + mark + '</div>',
      '<h1 class="hx-end-title">' + esc(end.title) + '</h1>',
      end.sub ? '<div class="hx-end-sub">' + esc(end.sub) + '</div>' : '',
      '<div class="hx-paper hx-paper--wide">' + paras + '</div>',
      end.tip ? '<p class="hx-end-tip">' + esc(end.tip) + '</p>' : '',
      '<div class="hx-end-stats"><span>止于 <b>' + timeStr(st) + '</b></span><span>掷骰 <b>' + t.rolls + '</b> 次 · 成 <b>' + t.success + '</b></span><span>潮痕 <b>' + st.doom + '/' + ((d.config || {}).doomMax || 7) + '</b></span><span>线索 <b>' + st.clues.length + '</b></span><span>行囊 <b>' + st.items.length + '</b> 件</span></div>',
      '<div class="hx-cta-row"><button class="hx-btn hx-btn--prime" data-act="newrun">再走一夜 <i>↻</i></button><button class="hx-btn" data-act="cover">回到封面</button></div>',
      '</section>'
    ].join('');
  }

  /* ---------- 行囊 / 线索抽屉 ---------- */
  function itemEffectText(def) {
    var lines = [];
    if (def.dmg) lines.push('战斗中使用：伤害 ' + def.dmg[0] + '–' + def.dmg[1] + '，命中率 ' + (def.hit || 85) + '%。');
    if (def.use) lines.push('平时可用：' + [def.use.hp ? '体力 +' + def.use.hp : '', def.use.san ? '理智 +' + def.use.san : ''].filter(Boolean).join('，') + '（用掉一件）。');
    if (def.combat && !def.dmg) {
      var bits = [];
      if (def.combat.dmg) bits.push('造成 ' + def.combat.dmg + ' 点伤害');
      if (def.combat.stun) bits.push('让它停一回合');
      if (def.combat.hp) bits.push('体力 +' + def.combat.hp);
      if (def.combat.san) bits.push('理智 +' + def.combat.san);
      lines.push('战斗中可用：' + bits.join('，') + '（用掉一件）。');
    }
    var checks = Object.keys(def.checks || {});
    if (checks.length) lines.push('带在身上：' + checks.map(function (k) { return (STATS[k] ? STATS[k].name : k) + ' +' + def.checks[k]; }).join('，') + '（检定成功率直接加上）。');
    return lines;
  }
  function bagSheetHtml() {
    var d = D(), cols = (d.config || {}).bagCols || 5, pack = api.bagLayout(st);
    var cells = '';
    for (var rr = 0; rr < pack.rows; rr++) for (var cc = 0; cc < cols; cc++) cells += '<i class="hx-slot" style="grid-column:' + (cc + 1) + ';grid-row:' + (rr + 1) + '"></i>';
    var items = pack.slots.map(function (s) {
      var def = itemDef(s.id), sel = ui.detail === s.id ? ' is-sel' : '', wide = s.w > s.h ? ' is-wide' : '';
      return '<button class="hx-bagitem' + sel + wide + '" data-act="bagitem" data-item="' + esc(s.id) + '" style="grid-column:' + (s.col + 1) + ' / span ' + s.w + ';grid-row:' + (s.row + 1) + ' / span ' + s.h + '" title="' + esc(def.name) + '（按住拖动可换位置）"><span class="hx-bagitem-ico">' + esc(def.icon || '📦') + '</span><span class="hx-bagitem-name">' + esc(def.name) + '</span></button>';
    }).join('');
    var detail = '';
    if (ui.detail && st.items.indexOf(ui.detail) >= 0) {
      var dd = itemDef(ui.detail), lines = itemEffectText(dd);
      var selSlot = null;
      for (var si = 0; si < pack.slots.length; si++) if (pack.slots[si].id === ui.detail) { selSlot = pack.slots[si]; break; }
      var dW = selSlot ? selSlot.w : (dd.w || 1), dH = selSlot ? selSlot.h : (dd.h || 1);
      var combos = (d.combines || []).filter(function (cb) { return cb.a === ui.detail || cb.b === ui.detail; });
      var hint = '';
      if (combos.length) { var cb = combos[0], other = cb.a === ui.detail ? cb.b : cb.a; hint = '<p class="hx-detail-hint">◆ 好像还能和别的东西拼在一起——缺的那件在雾港的某个角落。</p>'; }
      detail = [
        '<div class="hx-detail">',
        '  <div class="hx-detail-head"><span class="hx-detail-ico">' + esc(dd.icon || '📦') + '</span><div><b>' + esc(dd.name) + '</b><small>' + (TYPE_LABEL[dd.type] || '物件') + ' · 占 ' + dW + '×' + dH + ' 格</small></div><button class="hx-mini" data-act="detail-close">收起</button></div>',
        '  <p class="hx-detail-desc">' + esc(dd.desc || '') + '</p>',
        lines.map(function (l) { return '<p class="hx-detail-eff">' + esc(l) + '</p>'; }).join(''),
        dd.use ? '<p class="hx-detail-eff hx-detail-eff--own">' + esc(dd.use.text || '') + '</p>' : '',
        hint,
        (dd.use || (dd.w || 1) !== (dd.h || 1)) ? '<div class="hx-detail-btns">' +
          ((dd.w || 1) !== (dd.h || 1) ? '<button class="hx-btn hx-btn--sm" data-act="rotateitem" data-item="' + esc(ui.detail) + '"><span>旋转 · ' + (dd.w || 1) + '×' + (dd.h || 1) + '</span><i class="hx-btn-glyph">↻</i></button>' : '') +
          (dd.use ? '<button class="hx-btn hx-btn--prime hx-btn--sm" data-act="useitem" data-item="' + esc(ui.detail) + '"><span>' + esc(dd.use.btn || '使用') + '</span><i class="hx-btn-glyph">◇</i></button>' : '') +
          '</div>' : '',
        '</div>'
      ].join('');
    }
    return [
      '<div class="hx-sheet-head"><div><h2>行囊</h2><small>' + st.items.length + ' 件 · 每格一物，长条和方形各占各的位置</small></div><button class="hx-x" data-act="sheet-close" aria-label="关闭">✕</button></div>',
      '<div class="hx-bagwrap"><div class="hx-baggrid" style="--cols:' + cols + ';--rows:' + pack.rows + '">' + cells + items + '</div></div>',
      st.items.length ? '' : '<div class="hx-empty">行囊空空。雾港会往里塞点什么的。</div>',
      detail || '<div class="hx-baghint">点一件东西看看它能做什么；按住拖动可以换位置，详情里可以旋转。<br>能拼的会在拿到手时自己拼好；要紧之物别指望能当柴烧。</div>'
    ].join('');
  }
  function cluesSheetHtml() {
    var list = st.clues.map(function (c, i) { return '<li style="--d:' + (i * 0.04) + 's"><span>' + pad(i + 1) + '</span><p>' + esc(sub(c)) + '</p></li>'; }).join('');
    return [
      '<div class="hx-sheet-head"><div><h2>线索簿</h2><small>' + st.clues.length + ' 条 · 雾港只说实话，但不说全</small></div><button class="hx-x" data-act="sheet-close" aria-label="关闭">✕</button></div>',
      list ? '<ol class="hx-cluelist">' + list + '</ol>' : '<div class="hx-empty">耳朵里只有潮声。还没听到什么值得记下的东西。</div>'
    ].join('');
  }
  function renderSheet() {
    if (!sheetWrap) return;
    if (!ui.sheet) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; return; }
    sheetWrap.hidden = false;
    sheetWrap.innerHTML = '<div class="hx-sheet-back" data-act="sheet-close"></div><div class="hx-sheetpanel" role="dialog" aria-modal="true"><div class="hx-sheet-grab"></div>' + (ui.sheet === 'bag' ? bagSheetHtml() : cluesSheetHtml()) + '</div>';
    var panel = sheetWrap.querySelector('.hx-sheetpanel'); if (panel) { panel.classList.remove('in'); void panel.offsetWidth; panel.classList.add('in'); }
  }

  /* ---------- 提示浮层（数值变化 / 得到道具 / 合成叙述） ---------- */
  function pushToast(html, cls, ttl) {
    if (!toastsEl) return;
    var el = document.createElement('div'); el.className = 'hx-toast ' + (cls || ''); el.innerHTML = html; toastsEl.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 380); }, ttl || 2400);
  }
  function flashToast(f) {
    if (f.k === 'hp') { if (f.amt) { pushToast('<b>体力 ' + (f.amt > 0 ? '+' : '') + f.amt + '</b>', f.amt > 0 ? 'ok' : 'bad'); pulseVital('hp'); } else if (f.text) pushToast('<b>' + esc(f.text) + '</b>', 'mute'); }
    else if (f.k === 'san') { if (f.amt) { pushToast('<b>理智 ' + (f.amt > 0 ? '+' : '') + f.amt + '</b>', f.amt > 0 ? 'ok' : 'bad'); pulseVital('san'); } else if (f.text) pushToast('<b>' + esc(f.text) + '</b>', 'mute'); }
    else if (f.k === 'doom') { if (f.amt) { pushToast('<b>潮痕 ' + (f.amt > 0 ? '+' : '') + f.amt + '</b><small>又在身上多了一道洗不掉的咸</small>', 'bad'); pulseVital('doom'); } }
    else if (f.k === 'item') { var it = itemDef(f.item); pushToast('<span class="hx-t-ico">' + esc(it.icon || '📦') + '</span><span><b>获得 · ' + esc(it.name) + '</b><small>' + (it.type === 'key' ? '要紧之物，别弄丢了' : '已放进格子行囊') + '</small></span>', 'item', 2800); sfx('item'); }
    else if (f.k === 'clue') { pushToast('<b>✎ 线索已记下</b><small>点右上角「线索」翻看</small>', 'clue', 2000); sfx('clue'); }
    else if (f.k === 'use') { pushToast('<b>' + esc(itemDef(f.item).name) + '</b><small>' + esc(sub(f.text)) + '</small>', 'item', 3400); }
    else if (f.k === 'combine') { var o = itemDef(f.item); pushToast('<span class="hx-t-ico">' + esc(o.icon || '✨') + '</span><span><b>拼在一起了 · ' + esc(o.name) + '</b><small>' + esc(f.text || '') + '</small></span>', 'combine', 5200); sfx('combine'); }
  }
  function showFlashes(list) { (list || []).forEach(function (f, i) { if (f.k === 'item' || f.k === 'clue' || f.k === 'combine') return; setTimeout(function () { flashToast(f); }, i * 180); }); (list || []).forEach(function (f, i) { if (f.k === 'item' || f.k === 'clue' || f.k === 'combine') setTimeout(function () { flashToast(f); }, i * 340); }); }

  /* ---------- 骰子 ---------- */
  function showDice(check, chance, roll, ok) {
    return new Promise(function (resolve) {
      if (!diceEl) { resolve(); return; }
      diceEl.hidden = false; diceEl.className = 'hx-dice is-rolling';
      diceEl.innerHTML = '<div class="hx-dice-box"><div class="hx-dice-glyph">' + (STATS[check.stat] ? STATS[check.stat].glyph : '？') + '</div><div class="hx-dice-stat">' + (STATS[check.stat] ? STATS[check.stat].name : '') + '检定</div><div class="hx-dice-num">--</div><div class="hx-dice-meta">成功率 <b>' + chance + '%</b></div></div>';
      var num = diceEl.querySelector('.hx-dice-num'), tick = 0;
      var iv = setInterval(function () { tick++; num.textContent = pad(1 + Math.floor(Math.random() * 100)); if (tick % 2 === 0) sfx('dice'); }, 55);
      setTimeout(function () {
        clearInterval(iv);
        diceEl.className = 'hx-dice is-rolling ' + (ok ? 'is-ok' : 'is-bad');
        num.textContent = pad(roll);
        var meta = diceEl.querySelector('.hx-dice-meta');
        if (meta) meta.innerHTML = '掷出 <b>' + roll + '</b> · 要 ≤ ' + chance + ' · <em>' + (ok ? '成了' : '败了') + '</em>';
        setTimeout(function () {
          diceEl.classList.add('is-out');
          setTimeout(function () { diceEl.hidden = true; diceEl.className = 'hx-dice'; resolve(); }, 240);
        }, 820);
      }, 640);
    });
  }

  /* ================= 渲染入口 ================= */
  function render(opts) {
    opts = opts || {};
    if (!rootEl) return;
    if (!st) {
      rootEl.className = 'hx hx--boot'; delete rootEl.dataset.loc;
      setArt('station'); renderHud(false);
      mainEl.innerHTML = bootHtml();
      mainEl.scrollTop = 0; rootEl.scrollTop = 0;
      if (ui.sheet) { ui.sheet = null; renderSheet(); }
      return;
    }
    var artKey = 'station';
    if (st.view === 'ending') artKey = st.ending === 'true_end' ? 'lighthouse' : st.ending === 'keep' ? 'gate' : (st.ending === 'dawn' ? 'station' : 'tideflat');
    else if (st.location && (D().locations || {})[st.location]) artKey = (D().locations[st.location].art || st.location);
    rootEl.className = 'hx hx--' + (st.view || 'map'); setArt(artKey);
    renderHud(st.view !== 'boot');
    if (st.view === 'intro') mainEl.innerHTML = introHtml();
    else if (st.view === 'map') mainEl.innerHTML = mapHtml();
    else if (st.view === 'event') mainEl.innerHTML = eventHtml();
    else if (st.view === 'combat') mainEl.innerHTML = combatHtml();
    else if (st.view === 'ending') mainEl.innerHTML = endingHtml();
    else mainEl.innerHTML = mapHtml();
    var view = mainEl.querySelector('.hx-view');
    if (view) { view.classList.remove('hx-enter'); void view.offsetWidth; view.classList.add('hx-enter'); }
    mainEl.scrollTop = 0; rootEl.scrollTop = 0;
    renderSheet();
  }

  /* ---------- 交互 ---------- */
  function lockShake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function onGateClick(e) {
    var b = e.target.closest('[data-gate]'); if (!b) return;
    var what = b.dataset.gate; sfx('click');
    if (what === 'old') { dismissGateToOld(); return; }
    if (what === 'continue') {
      var s = load(); if (!s || s.view === 'boot') { st = null; } else { st = s; if (st.view === 'ending') st = null; }
      if (!st) { showHorror(); render(); return; }
      showHorror(); render(); if (st.view === 'ending') sfx('seal');
      return;
    }
    if (what === 'new') { st = null; showHorror(); render(); }
  }

  /* ---------- 格子行囊：按住拖动（鼠标与手指通用，走 pointer events） ---------- */
  function bagGeometry() {
    if (!sheetWrap) return null;
    var grid = sheetWrap.querySelector('.hx-baggrid'); if (!grid) return null;
    var cols = +grid.style.getPropertyValue('--cols') || 5, rows = +grid.style.getPropertyValue('--rows') || 5;
    var r = grid.getBoundingClientRect(); if (!r.width || !r.height) return null;
    return { grid: grid, cols: cols, rows: rows, rect: r, cw: r.width / cols, ch: r.height / rows };
  }
  /* 指针落在哪一格：以被拖的东西左上角最近的格子为准，并夹在行囊边界内 */
  function bagDropCell(d, clientX, clientY) {
    var g = d.geom, left = clientX - g.rect.left - d.offX, top = clientY - g.rect.top - d.offY;
    var col = Math.round(left / g.cw), row = Math.round(top / g.ch);
    col = Math.max(0, Math.min(g.cols - d.w, col)); row = Math.max(0, Math.min(g.rows - d.h, row));
    return { col: col, row: row };
  }
  function onBagPointerDown(e) {
    if (!st || ui.sheet !== 'bag' || ui.busy || bagDrag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var el = e.target && e.target.closest ? e.target.closest('.hx-bagitem') : null; if (!el || !sheetWrap.contains(el)) return;
    var g = bagGeometry(); if (!g) return;
    var id = el.dataset.item, lay = api.bagLayout(st), slot = null;
    for (var i = 0; i < lay.slots.length; i++) if (lay.slots[i].id === id) { slot = lay.slots[i]; break; }
    if (!slot) return;
    var tr = el.getBoundingClientRect();
    bagDrag = { id: id, w: slot.w, h: slot.h, rot: slot.rot, geom: g, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, offX: e.clientX - tr.left, offY: e.clientY - tr.top, moved: false, el: el, ghost: null, mark: null, rectW: tr.width, rectH: tr.height, cell: null };
    try { el.setPointerCapture(e.pointerId); } catch (err) { }
  }
  function onBagPointerMove(e) {
    var d = bagDrag; if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.moved) {
      var dx = e.clientX - d.startX, dy = e.clientY - d.startY;
      if (dx * dx + dy * dy < 36) return;
      d.moved = true;
      d.el.classList.add('is-dragging');
      var gh = document.createElement('div'); gh.className = 'hx-bagghost' + (d.w > d.h ? ' is-wide' : '');
      gh.innerHTML = d.el.innerHTML; gh.style.width = d.rectW + 'px'; gh.style.height = d.rectH + 'px';
      rootEl.appendChild(gh); d.ghost = gh;
      var mk = document.createElement('div'); mk.className = 'hx-dropmark';
      d.geom.grid.appendChild(mk); d.mark = mk;
      try { sfx('click'); } catch (err) { }
    }
    if (e.cancelable) e.preventDefault();
    d.ghost.style.transform = 'translate3d(' + (d.x - d.offX) + 'px,' + (d.y - d.offY) + 'px,0) rotate(-1.5deg) scale(1.05)';
    var cell = bagDropCell(d, d.x, d.y); d.cell = cell;
    d.mark.style.gridColumn = (cell.col + 1) + ' / span ' + d.w;
    d.mark.style.gridRow = (cell.row + 1) + ' / span ' + d.h;
  }
  function bagEndDrag(commit) {
    var d = bagDrag; if (!d) return; bagDrag = null;
    try { if (d.el.hasPointerCapture && d.el.hasPointerCapture(d.pointerId)) d.el.releasePointerCapture(d.pointerId); } catch (err) { }
    d.el.classList.remove('is-dragging');
    if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
    if (d.mark && d.mark.parentNode) d.mark.parentNode.removeChild(d.mark);
    if (!d.moved) return; // 只是点了一下：交给随后的 click 去选中看详情
    bagJustDragged = true; setTimeout(function () { bagJustDragged = false; }, 0);
    if (!commit) { renderSheet(); return; }
    var cell = d.cell || bagDropCell(d, d.x, d.y), res = api.placeItem(st, d.id, cell.col, cell.row, d.rot);
    if (res.ok) { sfx('click'); save(); renderSheet(); }
    else { pushToast('<b>这里放不下</b><small>被别的东西占着，换个空位试试</small>', 'mute', 1800); sfx('fail'); renderSheet(); }
  }
  function onBagPointerUp(e) { if (!bagDrag || e.pointerId !== bagDrag.pointerId) return; bagEndDrag(true); }
  function onBagPointerCancel(e) { if (!bagDrag || e.pointerId !== bagDrag.pointerId) return; bagEndDrag(false); }

  function onRootClick(e) {
    var t = e.target.closest('[data-act]'); if (!t || !rootEl.contains(t)) return;
    var act = t.dataset.act;
    if (act === 'reveal') { var v = mainEl.querySelector('.hx-view'); if (v) v.classList.add('hx-instant'); return; }
    if (act === 'sound') { toggleSound(); return; }
    if (act === 'cover') { save(); showGate(); return; }
    if (ui.busy) return;
    if (act === 'bag') { ui.sheet = 'bag'; ui.detail = null; renderSheet(); sfx('click'); return; }
    if (act === 'clues') { ui.sheet = 'clues'; renderSheet(); sfx('click'); return; }
    if (act === 'sheet-close') { ui.sheet = null; ui.detail = null; renderSheet(); return; }
    if (act === 'bagitem') { if (bagJustDragged) { bagJustDragged = false; return; } ui.detail = t.dataset.item; renderSheet(); sfx('click'); return; }
    if (act === 'detail-close') { ui.detail = null; renderSheet(); return; }
    if (act === 'rotateitem') {
      var rid = t.dataset.item, rr = api.rotateItem(st, rid);
      if (rr.ok) { save(); sfx('click'); renderSheet(); if (rr.moved) pushToast('<b>转了一下</b><small>原位转不开，往旁边挪了挪</small>', 'mute', 1600); }
      else { lockShake(t); pushToast('<b>转不开</b><small>' + (rr.reason === 'square' ? '这件东西是方的，怎么转都一样' : '行囊里实在腾不出地方，先挪挪别的') + '</small>', 'mute', 2200); sfx('fail'); }
      return;
    }
    if (act === 'useitem') {
      var id = t.dataset.item;
      if (engineUse(id)) { st.flashes = []; ui.detail = null; save(); render({ instant: true }); renderSheet(); var fl = st.flashes.slice(); showFlashes(fl); st.flashes = []; sfx('heal'); }
      return;
    }
    if (act === 'start') { startArch(t.dataset.arch); return; }
    if (act === 'begin') { beginNight(st); save(); sfx('step'); render(); return; }
    if (act === 'newrun') { st = null; ui.sheet = null; ui.detail = null; saveEmpty(); sfx('bell'); render(); return; }
    if (act === 'travel') { onTravel(t); return; }
    if (act === 'choose') { onChoose(t); return; }
    if (act === 'cact') { onCombat(t); return; }
  }
  function engineUse(id) { return api.useItem(st, id); }
  function saveEmpty() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
  function startArch(id) { st = api.newState(id); st.view = 'intro'; save(); sfx('bell'); render(); }

  function onTravel(t) {
    var locId = t.dataset.loc, d = D(), loc = (d.locations || {})[locId]; if (!loc) return;
    if (t.dataset.open !== '1') { lockShake(t); pushToast('<b>' + esc(loc.name || '') + '</b><small>' + esc(loc.lockText || '现在还去不了') + '</small>', 'bad', 2600); sfx('fail'); return; }
    sfx('step'); var res = api.travelTo(st, locId); save(); render();
    if (res.ending) { sfx('seal'); }
  }

  function onChoose(t) {
    var idx = +t.dataset.i, evId = st.event, ev = (D().events || {})[evId]; if (!ev || !ev.choices || !ev.choices[idx]) return;
    var c = ev.choices[idx];
    if (!avail(c, st)) { lockShake(t); pushToast('<b>还不行</b><small>' + esc(sub(c.needText || '条件不足')) + '</small>', 'mute', 2000); sfx('fail'); return; }
    if (c.check) {
      ui.busy = true;
      var chance = rollChance(c.check, st), roll = 1 + Math.floor(Math.random() * 100), ok = roll <= chance;
      showDice(c.check, chance, roll, ok).then(function () {
        var meta = api.resolveChoice(st, evId, idx, roll); ui.busy = false; save();
        sfx(ok ? 'success' : 'fail');
        var fl = st.flashes.slice(); render(); showFlashes(fl); st.flashes = []; save();
        if (st.view === 'ending') afterEndingSfx();
      });
      return;
    }
    sfx('click');
    var meta = api.resolveChoice(st, evId, idx); if (!meta) return;
    save();
    var fl = st.flashes.slice(); render(); showFlashes(fl); st.flashes = []; save();
    if (st.view === 'ending') afterEndingSfx();
  }
  function afterEndingSfx() { setTimeout(function () { sfx('seal'); }, 300); }

  /* 战斗动画：消费引擎返回的步骤脚本，界面跟着一步步演 */
  function logAppend(text, who) {
    var box = $('hxclog'); if (!box) return;
    var p = document.createElement('p'); p.className = 'hx-clogline hx-clogline--' + (who || 'sys') + ' is-new'; p.textContent = text; box.appendChild(p);
    while (box.children.length > 4) box.removeChild(box.firstChild);
  }
  function floatNum(text, where, cls) {
    var host = where === 'enemy' ? $('hxenemy') : $('hxcombat');
    if (!host) return;
    var s = document.createElement('span'); s.className = 'hx-float ' + (cls || ''); s.textContent = text; host.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1100);
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function animStep(s) {
    var enemyEl = $('hxenemy'), ehf = $('hxehp-fill'), ehn = $('hxehp-num');
    function setEhp(v) { if (ehf) ehf.style.width = Math.round(clamp(v / st.combatMax || 1, 0, 1) * 100) + '%'; }
    return new Promise(function (resolve) {
      var done = function () { setTimeout(resolve, 90); };
      if (s.k === 'atk') {
        if (s.hit) { sfx('hit'); logAppend(s.line, 'player'); floatNum('-' + s.dmg, 'enemy', 'is-dmg'); if (enemyEl) { enemyEl.classList.add('is-hit'); setTimeout(function () { enemyEl.classList.remove('is-hit'); }, 360); } if (ehf && s.ehp != null) { ehf.style.width = Math.round(clamp(s.ehp / (enemyEl ? +(ehn && $('hxehp-fill').dataset.max || 0) : 1, 0, 1)) * 100) + '%'; } setEnemyHp(s.ehp); }
        else { sfx('click'); logAppend(s.line, 'player'); floatNum('落空', 'enemy', 'is-miss'); }
        setTimeout(done, 430);
      } else if (s.k === 'item') {
        logAppend(s.line, 'player'); sfx(s.stun || s.dmg ? 'item' : 'heal');
        if (s.dmg) { floatNum('-' + s.dmg, 'enemy', 'is-dmg'); if (enemyEl) { enemyEl.classList.add('is-hit'); setTimeout(function () { enemyEl.classList.remove('is-hit'); }, 360); } setEnemyHp(s.ehp); }
        if (s.stun) floatNum('僵住', 'enemy', 'is-miss');
        if (s.php != null) setVitalNums(s.php, s.psan);
        setTimeout(done, 480);
      } else if (s.k === 'guard') {
        logAppend(s.line, 'player'); sfx('heal'); floatNum('防御', 'player', 'is-guard'); if (s.php != null) setVitalNums(s.php, s.psan);
        var cv = $('hxcombat'); if (cv) { cv.classList.add('is-guard'); setTimeout(function () { cv.classList.remove('is-guard'); }, 520); }
        setTimeout(done, 380);
      } else if (s.k === 'stun') {
        logAppend(s.line, 'sys'); sfx('click'); floatNum('定', 'enemy', 'is-miss');
        setTimeout(done, 420);
      } else if (s.k === 'enemy') {
        logAppend(s.line + '（体力 -' + s.dmg + '）', 'enemy'); sfx('hurt'); floatNum('-' + s.dmg, 'player', 'is-hurt');
        if (enemyEl) { enemyEl.classList.add('is-lunge'); setTimeout(function () { enemyEl.classList.remove('is-lunge'); }, 380); }
        if (s.php != null) setVitalNums(s.php, s.psan);
        var rt = $('hx'); if (rt) { rt.classList.remove('hx-hurt'); void rt.offsetWidth; rt.classList.add('hx-hurt'); }
        setTimeout(done, 560);
      } else if (s.k === 'fled') {
        logAppend(s.line, 'sys'); sfx('step'); setTimeout(done, 520);
      } else if (s.k === 'fleefail') {
        logAppend(s.line, 'sys'); sfx('fail'); setTimeout(done, 420);
      } else if (s.k === 'noflee') {
        logAppend(s.line, 'sys'); sfx('fail'); setTimeout(done, 480);
      } else if (s.k === 'dead') {
        if (enemyEl) enemyEl.classList.add('is-dead'); sfx('win');
        setTimeout(done, 760);
      } else if (s.k === 'win') {
        logAppend(s.line, 'sys'); setTimeout(done, 620);
      } else if (s.k === 'lose') {
        logAppend(s.line, 'enemy'); setTimeout(done, 720);
      } else { done(); }
    });
  }
  function setEnemyHp(v) {
    var f = $('hxehp-fill'), n = $('hxehp-num'); if (n) n.textContent = Math.max(0, v == null ? 0 : v);
    if (f && st && st.combat) f.style.width = Math.round(clamp((v == null ? st.combat.hp : v) / st.combat.maxHp, 0, 1) * 100) + '%';
    else if (f) { var max = +(f.dataset.max || 1); f.style.width = Math.round(clamp((v || 0) / max, 0, 1) * 100) + '%'; }
  }
  function onCombat(t) {
    if (!st.combat) return; var kind = t.dataset.kind, id = t.dataset.item;
    ui.busy = true;
    var enemyFull = st.combat.maxHp, hpf = $('hxehp-fill'); if (hpf) { hpf.dataset.max = enemyFull; hpf.dataset.enemy = st.combat.enemy; }
    var action = kind === 'weapon' ? { type: 'weapon', item: id } : kind === 'item' ? { type: 'item', item: id } : { type: kind };
    var res;
    try { res = api.combatAct(st, action); } catch (err) { ui.busy = false; throw err; }
    st.combatMax = enemyFull;
    var steps = res.steps || [], i = 0;
    var finalCombat = st.combat; /* 胜利/失败时已置空；continue 保留 */
    save();
    function next() {
      if (i >= steps.length) {
        ui.busy = false; delete st.combatMax; save();
        if (res.outcome === 'win' || res.outcome === 'fled' || res.outcome === 'lose') { render(); if (res.outcome === 'lose' || st.view === 'ending') afterEndingSfx(); }
        else { render(); }
        return;
      }
      var s = steps[i++];
      /* 用 finalCombat 的 maxHp 算血条比例 */
      if (s.k === 'atk') {
        if (s.hit) { sfx('hit'); logAppend(s.line, 'player'); floatNum('-' + s.dmg, 'enemy', 'is-dmg'); var en = $('hxenemy'); if (en) { en.classList.add('is-hit'); setTimeout(function () { en.classList.remove('is-hit'); }, 360); } var f = $('hxehp-fill'), n = $('hxehp-num'); if (f) f.style.width = Math.round(clamp(s.ehp / enemyFull, 0, 1) * 100) + '%'; if (n) n.textContent = s.ehp; }
        else { sfx('click'); logAppend(s.line, 'player'); floatNum('落空', 'enemy', 'is-miss'); }
        setTimeout(next, 520);
      } else if (s.k === 'item') {
        logAppend(s.line, 'player'); sfx(s.stun || s.dmg ? 'item' : 'heal');
        if (s.dmg) { floatNum('-' + s.dmg, 'enemy', 'is-dmg'); var en2 = $('hxenemy'); if (en2) { en2.classList.add('is-hit'); setTimeout(function () { en2.classList.remove('is-hit'); }, 360); } var f2 = $('hxehp-fill'), n2 = $('hxehp-num'); if (f2) f2.style.width = Math.round(clamp(s.ehp / enemyFull, 0, 1) * 100) + '%'; if (n2) n2.textContent = s.ehp; }
        if (s.stun) floatNum('僵住', 'enemy', 'is-miss');
        if (s.php != null) setVitalNums(s.php, s.psan);
        setTimeout(next, 580);
      } else if (s.k === 'guard') {
        logAppend(s.line, 'player'); sfx('heal'); floatNum('防御', 'player', 'is-guard'); if (s.php != null) setVitalNums(s.php, s.psan);
        var cv = $('hxcombat'); if (cv) { cv.classList.add('is-guard'); setTimeout(function () { cv.classList.remove('is-guard'); }, 520); }
        setTimeout(next, 480);
      } else if (s.k === 'stun') {
        logAppend(s.line, 'sys'); sfx('click'); floatNum('定', 'enemy', 'is-miss'); setTimeout(next, 520);
      } else if (s.k === 'enemy') {
        logAppend(s.line + '（体力 -' + s.dmg + '）', 'enemy'); sfx('hurt'); floatNum('-' + s.dmg, 'player', 'is-hurt');
        var en3 = $('hxenemy'); if (en3) { en3.classList.add('is-lunge'); setTimeout(function () { en3.classList.remove('is-lunge'); }, 380); }
        if (s.php != null) setVitalNums(s.php, s.psan);
        rootEl.classList.remove('hx-hurt'); void rootEl.offsetWidth; rootEl.classList.add('hx-hurt');
        setTimeout(next, 640);
      } else if (s.k === 'fled') { logAppend(s.line, 'sys'); sfx('step'); setTimeout(next, 600); }
      else if (s.k === 'fleefail') { logAppend(s.line, 'sys'); sfx('fail'); setTimeout(next, 500); }
      else if (s.k === 'noflee') { logAppend(s.line, 'sys'); sfx('fail'); setTimeout(next, 560); }
      else if (s.k === 'dead') { var en4 = $('hxenemy'); if (en4) en4.classList.add('is-dead'); sfx('win'); setTimeout(next, 820); }
      else if (s.k === 'win') { logAppend(s.line, 'sys'); setTimeout(next, 700); }
      else if (s.k === 'lose') { logAppend(s.line, 'enemy'); setTimeout(next, 800); }
      else next();
    }
    next();
  }

  /* 键盘：Esc 关抽屉 */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ui.sheet) { ui.sheet = null; ui.detail = null; renderSheet(); }
  });

  buildDom();
  /* VNE 旧章段落试玩要直接落在剧情上，不能被「潮噪」封面拦住。 */
  if (/(?:^|[?&])preview=1(?:&|$)/.test(window.location.search)) dismissGateToOld();
  else showGate();
})(typeof window !== 'undefined' ? window : globalThis);
