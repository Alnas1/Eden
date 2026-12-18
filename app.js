/* ===== EDEN 游戏引擎 v27（架构加固） =====
 * v4：切片世界(流速/相位后台)、need、enter/stay/dispatch。
 * v5：世界皮肤、箱子、页签入口。 v6：编辑页世界表+机制字段合并。
 * v7：新开场替代捏人——黑场大字「伊甸」→ 滴滴音效(sfx)→ 热气球对焦小游戏(focus)
 *     → 复诵姓名/性别/年龄(ask，年龄数字，余额=(120-年龄)/7天)→ 合同。身份卡已删。
 * v8：黑场大字卡改版——字直接蹦出（不淡入不缩放）→ 渐隐；开场用「伊甸」，
 *     进入切片世界（node.enter）自动用世界名放同款卡。
 *     文本行首 `*灰：` = 该行灰色。导航栏最右 ▸▸ = 输出方式设置：
 *     全出/逐行/逐字 + 慢/中/快，存 eden-fx-v1（独立于存档），默认逐行·中速，
 *     打字中点屏幕=立刻显示完；选项按钮在打字结束后才出现。
 * v9：大字卡节奏=亮1.5秒→淡1秒；对焦小游戏热气球改用真图 th.jpg（数字浮在球体上）。
 * v10：悬浮收音机（radio.js）替代 pinbanner 常驻顶部——开场新增调频节点(tune)，
 *     滑声波锁到目标台才推进剧情；每个世界可藏电台 worlds[名].radio=[{id,f,name,tag,text,flag,add,unlock}]，
 *     首次锁定把节目文字落进 log（radioLogs，随档保存），可给 flag/天数/收藏品。
 * v11：收音机层按外部原型 V3 一比一重做（通栏横幅+满幅声波+REC 徽标+MHz 胶囊+底部滑杆+把手拖拽，
 *     下滑自动收起；开场直接从展开态开始，锁定 104.8 后自动收起常驻）。对外 API 不变。
 */
(function () {
  'use strict';

  /* VNE「预览伊甸版」：preview=1 时用独立存档，绝不碰正式游玩进度；
     带 scene 参数时每次按钮点击都从转换器指定的新起点重新开始。 */
  var PREVIEW = /(?:^|[?&])preview=1(?:&|$)/.test(window.location.search);
  var PREVIEW_SCENE = (function () {
    try { return new URLSearchParams(window.location.search).get('scene') || ''; } catch (e) { return ''; }
  })();
  var SAVE_KEY = PREVIEW ? 'eden-vne-preview-save-v1' : 'eden-save-v5';
  var SAVE_BACKUP_KEY = PREVIEW ? 'eden-vne-preview-backup-v1' : 'eden-save-backup-v1';
  var CHECKPOINT_KEY = PREVIEW ? 'eden-vne-preview-checkpoint-v1' : 'eden-checkpoint-v1';
  var SAVE_VERSION = 1;
  var CUSTOM_KEY = PREVIEW ? 'eden-vne-preview-content-v1' : 'eden-content-v1';
  var FX_KEY = 'eden-fx-v1';
  var AVG_LIFE = 120;
  var lastCheckpointPayload = null;

  var toastTimer = 0;
  function showToast(message, isError) {
    var box = document.getElementById('save-toast');
    if (!box) return;
    box.textContent = message;
    box.classList.toggle('error', !!isError);
    box.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove('show'); }, isError ? 5200 : 3200);
  }

  /* 输出方式（打字效果）：独立于存档，重开游戏保留。默认 逐字·快（v25） */
  var fx = { mode: 'char', speed: 'fast', auto: true };
  try {
    var fx0 = JSON.parse(localStorage.getItem(FX_KEY) || 'null');
    if (fx0 && (fx0.mode === 'none' || fx0.mode === 'line' || fx0.mode === 'char')) fx = fx0;
    if (typeof fx.auto !== 'boolean') fx.auto = true;   /* v27.1：旧设置里没有"自动续播"，默认开 */
  } catch (e) { }
  function saveFx() { try { localStorage.setItem(FX_KEY, JSON.stringify(fx)); } catch (e) { } }
  var LINE_MS = { slow: 420, mid: 240, fast: 110 };   /* 逐行：每行停顿 */
  var CHAR_MS = { slow: 55, mid: 30, fast: 15 };      /* 逐字：每字停顿 */
  var UNIT_GAP = { slow: 260, mid: 160, fast: 80 };   /* 逐字：段与段之间 */

  var D = JSON.parse(JSON.stringify(window.EDEN_DATA));
  window.__edenD = D;   /* 调试钩子：控制台可改运行时剧情（自动化测试用），不影响存档 */

  // 合并编辑页导出的自定义内容（同 id 覆盖内置，新 id 追加）
  try {
    var custom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null');
    if (custom && custom.nodes) {
      Object.keys(custom.nodes).forEach(function (id) { D.nodes[id] = custom.nodes[id]; });
    }
    if (custom && custom.items) {
      Object.keys(custom.items).forEach(function (id) { D.items[id] = custom.items[id]; });
    }
    /* v23：收藏品系统已删，编辑页遗留的 custom.collect 不再合入 */
    if (custom && custom.map) { D.map = custom.map; }
    // 世界也可被编辑页覆盖：按字段合并（只改图不必重写流速/相位）
    if (custom && custom.worlds) {
      D.worlds = D.worlds || {};
      Object.keys(custom.worlds).forEach(function (name) {
        D.worlds[name] = Object.assign({}, D.worlds[name] || {}, custom.worlds[name]);
      });
    }
    if (custom && custom.start) { D.start = custom.start; }
    if (custom && custom.returnStart) { D.returnStart = custom.returnStart; }
  } catch (e) { /* 坏数据就当没有 */ }

  /* v25：编辑页允许给内置剧情改「内部编号」。改名记录在 custom.renames.nodes（旧id→新id），
     这里先按记录改 D.nodes 的键、再顺手把全库指向旧id的跳转都改到新id。 */
  var NODE_RENAMED = {};
  try {
    var rnNodes = custom && custom.renames && custom.renames.nodes;
    if (rnNodes && typeof rnNodes === 'object') {
      var rmap = {};
      Object.keys(rnNodes).forEach(function (oldId) {
        var newId = rnNodes[oldId];
        if (!oldId || !newId || oldId === newId) return;
        if (!D.nodes[oldId]) return;            /* 旧id不存在（已被上一条改名覆盖）就不管 */
        if (D.nodes[newId] && D.nodes[newId] !== D.nodes[oldId]) {
          /* 新id上已有编辑页写的覆盖内容：保留它，只删旧键 */
          delete D.nodes[oldId];
        } else {
          D.nodes[newId] = D.nodes[oldId];
          delete D.nodes[oldId];
        }
        rmap[oldId] = newId;
      });
      var hit = function (id) { return (typeof id === 'string' && rmap[id]) ? rmap[id] : id; };
      Object.keys(D.nodes).forEach(function (id) {
        var nd = D.nodes[id]; if (!nd || typeof nd !== 'object') return;
        if (typeof nd.next === 'string') nd.next = hit(nd.next);
        if (nd.choices && nd.choices.length) {
          nd.choices.forEach(function (c) { if (c && typeof c.to === 'string') c.to = hit(c.to); });
        }
        if (nd.to && typeof nd.to === 'object') {
          Object.keys(nd.to).forEach(function (k) { nd.to[k] = hit(nd.to[k]); });
        }
      });
      if (typeof D.start === 'string') D.start = hit(D.start);
      if (typeof D.returnStart === 'string') D.returnStart = hit(D.returnStart);
      NODE_RENAMED = rmap;
    }
  } catch (e) { NODE_RENAMED = {}; }
  function remapNodeId(id) { return (typeof id === 'string' && NODE_RENAMED[id]) ? NODE_RENAMED[id] : id; }
  function hasDataNode(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(D.nodes, id); }

  /* 启动时用与编辑器完全相同的契约校验最终合并后的剧情。
     不合法的本机草稿不得进入游戏循环，也不得覆盖玩家存档。 */
  if (!window.EdenRules || !window.EdenContract) {
    var missingView = document.getElementById('view');
    if (missingView) {
      var missingTitle = document.createElement('h2');
      missingTitle.textContent = '游戏核心模块缺失';
      var missingText = document.createElement('p');
      missingText.textContent = '请重新载入页面；若问题持续，请清除旧缓存后再打开。';
      missingView.appendChild(missingTitle);
      missingView.appendChild(missingText);
    }
    var unavailableRadio = document.getElementById('radio');
    var unavailableTabs = document.getElementById('tabbar');
    var unavailableIntro = document.getElementById('intro');
    if (unavailableRadio) unavailableRadio.hidden = true;
    if (unavailableTabs) unavailableTabs.hidden = true;
    if (unavailableIntro) unavailableIntro.hidden = true;
    return;
  }
  var RULES = window.EdenRules;
  var startupReport = window.EdenContract.validateContent(D);
  if (startupReport.errors.length) {
    var errorView = document.getElementById('view');
    if (errorView) {
      errorView.innerHTML = '';
      var errorTitle = document.createElement('h2');
      errorTitle.textContent = '剧情数据检查未通过';
      var errorIntro = document.createElement('p');
      errorIntro.textContent = '游戏已安全停止，当前存档未被此错误覆盖。请修复下列问题后重新打开。';
      var errorList = document.createElement('ul');
      startupReport.errors.forEach(function (message) {
        var item = document.createElement('li');
        item.textContent = message;
        errorList.appendChild(item);
      });
      var editorLink = document.createElement('a');
      editorLink.href = 'dev.html';
      editorLink.textContent = '打开内容工作台';
      errorView.appendChild(errorTitle);
      errorView.appendChild(errorIntro);
      errorView.appendChild(errorList);
      errorView.appendChild(editorLink);
    }
    var radioRoot = document.getElementById('radio');
    var tabRoot = document.getElementById('tabbar');
    var introRoot = document.getElementById('intro');
    if (radioRoot) radioRoot.hidden = true;
    if (tabRoot) tabRoot.hidden = true;
    if (introRoot) introRoot.hidden = true;
    console.error('[EDEN] 内容契约校验失败：', startupReport.errors);
    return;
  }

  /* v25：世界里玩家看到的名字 = worlds[键].label（编辑页可改）；没设就显示内部键 */
  function worldTitle(name) {
    var w = (D.worlds || {})[name];
    return (w && w.label) ? String(w.label) : String(name == null ? '' : name);
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ---- 合成音效：不需要音频文件；首次触屏后才有播放权限 ---- */
  var actx = null;
  function audio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }
  document.addEventListener('pointerdown', function once() { audio(); document.removeEventListener('pointerdown', once); });
  function tone(f, d, type, at) {
    var ac = audio(); if (!ac) return;
    var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (at || 0);
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + d + 0.05);
  }
  function playSfx(kind) {
    if (kind === 'beep') {           // 哔哔——滴滴滴……
      tone(700, 0.12, 'square', 0); tone(700, 0.12, 'square', 0.24);
      tone(1150, 0.07, 'sine', 0.62); tone(1150, 0.07, 'sine', 0.95); tone(1150, 0.07, 'sine', 1.28);
    }
  }

  /* ---- 切片：流速与相位在后台运行，永不弹窗解释 ---- */
  function newSlice(name) {
    var w = (D.worlds || {})[name] || { rate: [1, 1], phases: { '常态': [30, 30] } };
    var rate = Math.round(rnd(w.rate[0], w.rate[1]) * 100) / 100;
    var order = [], lens = {}, tot = 0;
    Object.keys(w.phases).forEach(function (p) {
      var L = Math.floor(rnd(w.phases[p][0], w.phases[p][1] + 1));
      lens[p] = L; order.push(p); tot += L;
    });
    var age = Math.floor(Math.random() * tot), acc = 0, phase = order[0], left = tot;
    for (var i = 0; i < order.length; i++) {
      var p = order[i];
      if (acc + lens[p] > age) { phase = p; left = acc + lens[p] - age; break; }
      acc += lens[p];
    }
    return { name: name, rate: rate, phase: phase, left: left, age: age, spent: 0, charged: 0 };
  }

  /* v15：聊天室临时身份。食物名+三位数字，仅进入带 cookie:true 的世界且尚无身份时烘焙。 */
  function bakeCookie() {
    var foods = (D.slice && D.slice.foods) || ['蜂蜜松饼'];
    return foods[Math.floor(Math.random() * foods.length)] + Math.floor(100 + Math.random() * 900);
  }

  function newState() {
    var startId = PREVIEW && PREVIEW_SCENE && D.nodes[PREVIEW_SCENE] ? PREVIEW_SCENE : D.start;
    var s = {
      v: SAVE_VERSION,
      pod: String(Math.floor(Math.random() * 1000)).padStart(3, '0'),
      day: 0, years: 0, quiz: 0, node: startId, feed: [], items: [],
      flags: {}, status: '正常运行', tab: 'log',
      char: null, slice: null, world: '舰内',
      cookie: null, scene: { anchor: 'entry', hold: null, sit: false, mode: 'scene' }, scenelog: []
    };
    if (PREVIEW) {
      /* 写作预览不弹复诵表：给一个成年人占位身份和正常余额，方便看文本/选项/结算。 */
      s.char = { name: '预览员', sex: '未登记', age: 20 };
      s.years = AVG_LIFE - 20;
      s.day = RULES.initialBalance(AVG_LIFE, 20);
      s.dayMax = s.day;
      try {
        var carry = JSON.parse(localStorage.getItem('eden-vne-preview-items-v1') || '[]');
        if (Array.isArray(carry)) s.items = carry.filter(function (x) { return typeof x === 'string'; });
      } catch (e) {}
    }
    applyNode(D.nodes[startId], s);
    s.feed = [startId];
    return s;
  }

  function validArray(value) { return Array.isArray(value); }
  function validObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  /* 老档迁移和新档共用同一条整理路径。无法确认当前剧情节点的数据不会被静默覆盖，
     而是由 loadState 尝试上一版备份。 */
  function normalizeState(raw) {
    /* v25：编辑页改过剧情内部编号时，旧档里的节点id也跟着改，保证老档还能读 */
    if (validObject(raw) && typeof raw.node === 'string') raw.node = remapNodeId(raw.node);
    /* v28b：脐带切片按 VNE 重写，被删的旧节点 id 兜底到新切片里的对应节点，旧档不会卡死 */
    var SLICE_LEGACY = {
      u1: 'u_idle', u_chat: 'u_idle', u_loop: 'u_idle', u_wall: 'u_idle',
      g_idle: 'g_zero', g_gardener: 'g_garden', g_gardener2: 'g_garden', g_touch: 'g_garden',
      g_rose: 'g_zero', g_rose_done: 'g_zero', g_bench: 'g_zero', g_wall: 'g_zero', g_cut: 'u_idle'
    };
    if (validObject(raw) && typeof raw.node === 'string' && Object.prototype.hasOwnProperty.call(SLICE_LEGACY, raw.node)) raw.node = SLICE_LEGACY[raw.node];
    if (!validObject(raw) || !raw.node || !hasDataNode(raw.node)) {
      /* v26：开场整段重写（旧 o、n、c 系节点已删）。旧档若停在那条线上，
         已复诵的请回舰内「回到伊甸」页，天数/背包等进度保留，收音机视为已带上；
         还没复诵过的按新档重来；其他无法识别的节点照旧返回 null，由 loadState 回退上一版备份。 */
      if (!validObject(raw) || typeof raw.node !== 'string' || !/^(c|o|n)\d/i.test(raw.node)) return null;
      if (raw.char && typeof raw.char === 'object') {
        raw.node = D.returnStart || 'return_eden';
        if (!validObject(raw.flags)) raw.flags = {};
        raw.flags['带上收音机'] = 1;
      } else {
        raw.node = D.start;
        raw.feed = [];
        raw.day = 0; raw.years = 0; raw.dayMax = undefined;
        raw.items = []; raw.returnPoint = null;
      }
      raw.world = '舰内';
      raw.slice = null;
    }
    var s = raw;
    s.v = SAVE_VERSION;
    ['feed', 'items', 'radioLogs', 'scenelog'].forEach(function (key) {
      if (!validArray(s[key])) s[key] = [];
    });
    if (Object.keys(NODE_RENAMED).length) {
      s.feed = s.feed.map(function (x) { return (typeof x === 'string' && x.charAt(0) !== '»') ? remapNodeId(x) : x; });
      if (s.returnPoint && typeof s.returnPoint.node === 'string') s.returnPoint.node = remapNodeId(s.returnPoint.node);
    }
    /* v23：箱子/收藏品系统删除——旧档里的收藏数据直接丢弃，背包保留 */
    delete s.collect;
    delete s.box;
    s.items = s.items.filter(function (name) { return name !== '手表型探测器'; });
    /* v23：白玫瑰温室正式更名 /dev/zero，旧档世界名跟着换 */
    if (s.world === '白玫瑰温室') s.world = '/dev/zero';
    if (s.slice && s.slice.name === '白玫瑰温室') s.slice.name = '/dev/zero';
    if (s.returnPoint && s.returnPoint.world === '白玫瑰温室') s.returnPoint.world = '/dev/zero';
    if (!s.feed.length || s.feed[s.feed.length - 1] !== s.node) s.feed.push(s.node);
    if (!validObject(s.flags)) s.flags = {};
    /* v28b：旧档若人已停在舰内，视为已进伊甸，沙漏页不因新门禁被关掉 */
    if (s.world === '舰内' && !s.slice) s.flags['进过伊甸'] = 1;
    if (typeof s.day !== 'number' || !isFinite(s.day)) s.day = 0;
    s.day = RULES.clampBalance(s.day);
    /* v24：沙漏满量程=开局余额（沙量跟余额走）。旧档没有 dayMax：回退 25，
       且不得小于当前余额，保证沙面不会超过满格。 */
    if (typeof s.dayMax !== 'number' || !isFinite(s.dayMax) || s.dayMax <= 0) {
      s.dayMax = Math.max(25, s.day);
    }
    if (typeof s.pod !== 'string') s.pod = String(s.pod || '000').padStart(3, '0');
    if (typeof s.status !== 'string') s.status = '正常运行';
    if (s.cookie === undefined) s.cookie = null;
    if (validObject(s.char)) {
      s.char.name = String(s.char.name || '');
      s.char.sex = String(s.char.sex || '');
    } else {
      s.char = null;
    }
    if (s.slice !== null && !validObject(s.slice)) s.slice = null;
    if (s.slice) {
      s.slice.steps = Math.max(0, Number(s.slice.steps) || 0);
      s.slice.spent = Math.max(0, Number(s.slice.spent) || 0);
      s.slice.charged = Math.max(0, Number(s.slice.charged) || 0);
      if (!validArray(s.slice.extra)) s.slice.extra = [];   /* v26：结算小票的「特殊选项」流水 */
    }
    if (s.returnPoint && (!validObject(s.returnPoint) || !s.returnPoint.node || !hasDataNode(s.returnPoint.node))) delete s.returnPoint;
    if (!s.world) s.world = (s.slice && s.slice.name) || '舰内';
    if (!validObject(s.scene)) s.scene = {};
    if (!s.scene.anchor || typeof s.scene.anchor !== 'string') s.scene.anchor = 'entry';
    if (!('hold' in s.scene)) s.scene.hold = null;
    s.scene.sit = !!s.scene.sit;
    if (s.scene.mode !== 'radio' && s.scene.mode !== 'scene') s.scene.mode = 'scene';
    if (['log', 'hour', 'bag', 'box', 'map'].indexOf(s.tab) < 0) s.tab = 'log';
    if (s.tab === 'album' || s.tab === 'box' || s.tab === 'map') s.tab = 'log';   /* v23：箱子页签已删 */
    if (s.radio !== undefined && !validObject(s.radio)) delete s.radio;
    /* v23：log 清屏游标（进新世界时记录各流长度）；旧档没有=不隐藏 */
    if (!validObject(s.feedCut)) s.feedCut = { f: 0, r: 0, s: 0 };
    ['f', 'r', 's'].forEach(function (k) { s.feedCut[k] = Math.max(0, Number(s.feedCut[k]) || 0); });
    return s;
  }

  function readStoredState(key) {
    try {
      return normalizeState(JSON.parse(localStorage.getItem(key) || 'null'));
    } catch (e) {
      return null;
    }
  }

  function loadState() {
    if (PREVIEW) return newState();   /* v30 修：预览档不续旧进度，但必须给出新档——此前返回 null 会让整个启动崩在 save()/state.char 上，?preview=1 白屏 */
    var s = readStoredState(SAVE_KEY);
    if (s) return s;
    s = readStoredState(SAVE_BACKUP_KEY);
    if (s) {
      showToast('主存档无法读取，已恢复上一版自动备份。', true);
      return s;
    }
    return newState();
  }

  function applyNode(node, s) {
    if (!node) return;
    if (typeof node.days === 'number') s.day = node.days;
    if (typeof node.add === 'number') s.day = RULES.addDays(s.day, node.add);
    if (node.status) s.status = node.status;
    if (node.enter && D.worlds && D.worlds[node.enter]) {
      s.slice = newSlice(node.enter); s.world = node.enter;
      /* v15：进入切片世界时烘焙临时 Cookie（只在没有时生成；重生才重置）。
         注意 node.world（区域切换）不走这里，不重掷流速——脐带/温室同属一个切片。 */
      if (D.worlds[node.enter].cookie && !s.cookie) s.cookie = bakeCookie();
      s.scene = { anchor: 'entry', hold: s.scene ? s.scene.hold : null, sit: false, mode: 'scene' };
    }
    if (node.world) s.world = node.world;
    if (node.sit) s.scene.sit = true;                       /* v22：坐下=挂随机"被挤下去"文字事件的开关 */
    if (typeof node.stay === 'number') {
      if (s.slice) {
        var ch = RULES.stayCharge(node.stay, s.slice.rate);
        s.slice.spent = (s.slice.spent || 0) + node.stay;
        s.slice.charged = (s.slice.charged || 0) + ch;
        s.day = RULES.subtractDays(s.day, ch);
      } else {
        s.day = RULES.subtractDays(s.day, node.stay);
      }
    }
    (node.gain || []).forEach(function (i) { if (s.items.indexOf(i) < 0) s.items.push(i); });
    Object.keys(node.flags || {}).forEach(function (k) { s.flags[k] = node.flags[k]; });
  }

  var state = loadState();
  function save() {
    if (window.EdenRadio && EdenRadio.isReady()) EdenRadio.saveTo(state);
    state.v = SAVE_VERSION;
    try {
      var previous = localStorage.getItem(SAVE_KEY);
      if (previous && readStoredState(SAVE_KEY)) localStorage.setItem(SAVE_BACKUP_KEY, previous);
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('存档没有写进浏览器。请在沙漏页封存当前进度，或复制存档码。', true);
    }
  }
  save();

  /* 文本占位符：??? 舱号；{名字} {性别} {年限} {余额} {停留} {扣减} {相位} {cookie}
     v23：{余额} 按小数口径显示（一位小数，整数不带尾巴） */
  function fmtDay(d) { return RULES.formatDay(d); }
  function sub(text) {
    var s = String(text).replace(/\?\?\?/g, state.pod);
    s = s.replace(/\{cookie\}/g, state.cookie || '???');
    s = s.replace(/\{名字\}/g, state.char ? state.char.name : '???');
    s = s.replace(/\{性别\}/g, state.char ? state.char.sex : '???');
    s = s.replace(/\{年限\}/g, state.years || '???');
    s = s.replace(/\{余额\}/g, fmtDay(state.day));
    if (state.slice) {
      s = s.replace(/\{停留\}/g, state.slice.spent);
      s = s.replace(/\{扣减\}/g, state.slice.charged);
      s = s.replace(/\{相位\}/g, state.slice.phase);
    }
    return s;
  }

  function needTerm(term) {
    term = String(term).trim();
    if (!term) return true;
    var neg = term.charAt(0) === '!';              /* v15："!旗标" = 未设置时才显示 */
    if (neg) term = term.slice(1);
    var p = term.split('=');
    var v = state.flags[p[0]];
    var ok = p.length > 1 ? String(v) === p[1] : !!v;
    return neg ? !ok : ok;
  }

  function needOk(need) {
    if (!need) return true;
    var s = String(need);
    if (s.indexOf('|') < 0 && s.indexOf('&') < 0) return needTerm(s);  /* v28 前旧语义原样 */
    return s.split('|').some(function (grp) {      /* v28："a & b | c" = (a且b) 或 c */
      return grp.split('&').every(needTerm);
    });
  }

  function itemGate(require) {
    if (!require || !window.EdenConditions) return { ok: true, reason: '', hide: false };
    var result = window.EdenConditions.evaluate(require, state);
    return {
      ok: result.ok,
      reason: result.ok ? '' : window.EdenConditions.describe(require, result),
      hide: !result.ok && require.hide === true
    };
  }

  function appendLockedButton(tail, label, reason) {
    var button = el('button', 'btn choice-locked', formatInline(sub(label)));
    button.disabled = true;
    if (reason) {
      var why = el('span', 'choice-lock-reason');
      why.textContent = reason;
      button.appendChild(why);
    }
    tail.appendChild(button);
    return button;
  }

  function appendNoRoute(tail, message) {
    tail.appendChild(el('div', 'choice-lock-note', esc(message || '暂时没有可以继续的路。')));
  }

  function appendNextControl(tail, node, label) {
    var gate = itemGate(node && node.nextRequire);
    if (gate.ok) {
      var button = el('button', 'btn plain', esc(label || '继 续'));
      button.onclick = function () { go(node.next); };
      tail.appendChild(button);
      return true;
    }
    if (!gate.hide) appendLockedButton(tail, label || '继 续', gate.reason);
    else appendNoRoute(tail, '现在还不能继续。');
    return false;
  }

  var $view = document.getElementById('view');
  var $tabs = document.getElementById('tabbar');

  var TABS = [
    { id: 'log', label: 'log' },
    { id: 'hour', label: '沙漏' },
    { id: 'bag', label: '背包' }
  ];   /* v16：地图页签入口已撤；v22：场景互动删除；v23：箱子/收藏品删除，只留背包 */

  function renderTabs() {
    var tools = $tabs.querySelector('.tabtools');
    /* v28b：沙漏页至少在玩家进过一次伊甸后才出现（Miu 2026-12-06 工单） */
    var vis = TABS.filter(function (t) { return t.id !== 'hour' || (state.flags && state.flags['进过伊甸']); });
    var btns = $tabs.querySelectorAll('.tab');
    /* v25：页签按钮只建一次，之后只改高亮——避免每次重绘把正在点的按钮换掉（手机上会吞点击） */
    if (btns.length !== vis.length) {
      Array.prototype.forEach.call(btns, function (b) { b.parentNode.removeChild(b); });
      vis.forEach(function (t) {
        var b = document.createElement('button');
        b.className = 'tab';
        b.dataset.tab = t.id;
        b.textContent = t.label;
        b.onclick = function () {
          /* v16：切页签前记下 log 当前阅读位置（打字跟随产生的临时位置不记，其余页签由 render() 统一记录） */
          if (state.tab === 'log') noteLogPos();
          if (state.tab === t.id) return;
          state.tab = t.id; save(); render();
        };
        $tabs.insertBefore(b, tools);
      });
      btns = $tabs.querySelectorAll('.tab');
    }
    Array.prototype.forEach.call(btns, function (b) {
      b.classList.toggle('active', b.dataset.tab === state.tab);
    });
  }

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  function blockNode(node, enter) {
    var box = el('div', 'block' + (enter ? ' enter' : ''));
    if (node.speaker) box.appendChild(el('h2', null, esc(sub(node.speaker))));
    (node.text || []).forEach(function (p) {
      p = String(p);
      var grey = /^\*灰：/.test(p) || /^\s*>/.test(p);
      if (/^\*灰：/.test(p)) p = p.slice(3);
      else if (/^\s*>/.test(p)) p = p.replace(/^\s*>\s?/, '');
      var isSys = grey || /^[【—（哔滴]|摘要/.test(p);
      box.appendChild(el('p', isSys ? 'sys' : null, formatInline(sub(p))));
    });
    (node.gain || []).forEach(function (i) {
      box.appendChild(el('div', 'gain', '获得 <b>' + esc(sub(i)) + '</b>'));
    });
    return box;
  }

  /* 只支持安全、常用的行内 Markdown：粗体、斜体、删除线、行内代码。
     先转义普通文字，再插入固定标签；剧情文本不会被当成 HTML 执行。 */
  function formatInline(value) {
    var source = String(value == null ? '' : value);
    var token = /(\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|`[^`\n]+?`|\*[^*\n]+?\*)/g;
    var out = '', last = 0, match;
    while ((match = token.exec(source))) {
      out += esc(source.slice(last, match.index));
      var part = match[0];
      if (part.slice(0, 2) === '**') {
        out += '<strong>' + esc(part.slice(2, -2)) + '</strong>';
      } else if (part.slice(0, 2) === '~~') {
        out += '<del>' + esc(part.slice(2, -2)) + '</del>';
      } else if (part.charAt(0) === '`') {
        out += '<code style="padding:0 3px;border-radius:3px;background:rgba(127,127,127,.16);font-size:.92em">' + esc(part.slice(1, -1)) + '</code>';
      } else {
        out += '<em>' + esc(part.slice(1, -1)) + '</em>';
      }
      last = match.index + part.length;
    }
    out += esc(source.slice(last));
    return out;
  }

  function esc(s) {
    return String(s).replace(/[&<>\"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c];
    });
  }
  /* ===== 打字效果：新剧情段按设置逐行/逐字出现，点屏幕立刻出完 =====
   * 隐藏段照常占位（.th），所以整段高度从开始就是固定的。
   * v18：整段只在出现前定位一次，字在固定阅读带里原位出现；段内不再跟随滚动。
   * v27.1：自动续播——打完字后若这段只有一个纯「继续」（无选项/focus/tune/end/ask/settle），
   *   不再显示按钮，停 AUTO_NEXT_MS 后自动播下一段；期间点屏幕=立刻跳过去。
   *   设置面板"自动续播"可关（fx.auto）。存档与扣天逻辑走原 go()，完全不变。 */
  var typing = null;
  var autoTimer = null;
  var autoFn = null;
  var AUTO_NEXT_MS = 1000;
  function stopAutoNext() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    document.removeEventListener('pointerdown', skipAutoNext, true);
  }
  function skipAutoNext() { fireAutoNext(); }
  function fireAutoNext() {
    if (!autoTimer) return;
    var fn = autoFn;
    stopAutoNext();
    if (fn) fn();
  }
  function scheduleAutoNext(targetId) {
    autoFn = function () { go(targetId); };
    document.addEventListener('pointerdown', skipAutoNext, true);
    autoTimer = setTimeout(fireAutoNext, AUTO_NEXT_MS);
  }
  var READING_TOP_PX = 24;
  var READING_BOTTOM_PX = 76;

  function holdReadingStart(box) {
    var sc = docScroll();
    if (!sc || !box.parentNode) return;
    var r = box.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    var topRel = r.top - sr.top;
    var bottomRel = r.bottom - sr.top;
    var available = sc.clientHeight - READING_TOP_PX - READING_BOTTOM_PX;
    var target = sc.scrollTop;

    if (r.height <= available) {
      if (bottomRel > sc.clientHeight - READING_BOTTOM_PX) {
        target += bottomRel - (sc.clientHeight - READING_BOTTOM_PX);
      }
      if (topRel < READING_TOP_PX) target += topRel - READING_TOP_PX;
    } else if (topRel < READING_TOP_PX || bottomRel > sc.clientHeight - READING_BOTTOM_PX) {
      target += topRel - READING_TOP_PX;
    }
    sc.scrollTop = Math.max(0, Math.min(target, sc.scrollHeight - sc.clientHeight));
  }

  function typeBlock(box, done) {
    if (typing) typing.finish();
    if (fx.mode === 'none' || !box.parentNode || !box.children.length) { done(); return; }

    var units = Array.prototype.slice.call(box.children);
    var i = 0, timer = null, dead = false;

    units.forEach(function (u) { u.style.visibility = 'hidden'; });
    holdReadingStart(box);

    function finish() {
      if (dead) return;
      dead = true;
      if (timer) { clearTimeout(timer); timer = null; }
      document.removeEventListener('pointerdown', skip, true);
      if (typing && typing.box === box) typing = null;
      units.forEach(function (u) {
        u.style.visibility = '';
        if (u.__edenRichHTML !== undefined) {
          u.innerHTML = u.__edenRichHTML;
          delete u.__edenRichHTML;
        } else {
          var tv = u.querySelector('.tv'), th = u.querySelector('.th');
          if (tv && th) { tv.textContent = tv.textContent + th.textContent; u.removeChild(th); }
        }
      });
      done();
    }
    function skip() { finish(); }

    function nextUnit() {
      if (dead || i >= units.length) { finish(); return; }
      var u = units[i++];
      if (fx.mode === 'char' && u.tagName === 'P' && u.textContent) {
        typeChars(u, function () { timer = setTimeout(nextUnit, UNIT_GAP[fx.speed] || 160); });
      } else {
        u.style.visibility = 'visible';
        timer = setTimeout(nextUnit, fx.mode === 'line' ? (LINE_MS[fx.speed] || 240) : 90);
      }
    }

    function typeChars(u, cb) {
      var full = u.textContent;
      /* 逐字播放期间暂时显示纯文字，结束/跳过时恢复原始格式。 */
      u.__edenRichHTML = u.innerHTML;
      u.innerHTML = '<span class="tv"></span><span class="th">' + esc(full) + '</span>';
      var tv = u.firstChild, th = u.lastChild;
      var n = 0, per = CHAR_MS[fx.speed] || 30;
      (function step() {
        if (dead) return;
        n++;
        tv.textContent = full.slice(0, n);
        th.textContent = full.slice(n);
        if (n === 1) u.style.visibility = 'visible';
        if (n < full.length) timer = setTimeout(step, per);
        else { th.textContent = ''; timer = setTimeout(cb, 60); }
      })();
    }

    document.addEventListener('pointerdown', skip, true);
    typing = { box: box, finish: finish };
    nextUnit();
  }

  /* log 页：feed 常驻，点选项只追加新段落 + 换尾部按钮，整屏不重画（防闪） */
  var feedEl = null;
  var tailEl = null;
  var focusHolder = null;
  /* v16：打字进行中先别把阅读位置写进 tabScroll——跟随滚动是临时的，
     否则中途切走会把"半截位置"存成阅读进度。 */
  function noteLogPos() { if (!typing) tabScroll.log = docScroll().scrollTop; }
  /* 对焦小游戏挂到 window 上的监听/计时器统一回收：
   * 每次进节点都会重画 focuspad，若不摘旧监听会一直累积。 */
  var focusPadCleanup = null;

  function renderTail(animate) {
    stopAutoNext();   /* v27.1：重画尾部前先撤掉上一段挂着的自动续播 */
    if (tailEl && tailEl.parentNode) tailEl.parentNode.removeChild(tailEl);
    tailEl = el('div', 'choice-list');
    if (animate) tailEl.classList.add('tail-enter');
    var cur = D.nodes[state.node];

    if (cur && cur.tune) {
      /* 调频节点：不出按钮，推进全靠上方收音机锁定目标台 */
      var tip = el('div', 'fhint', esc(sub(cur.tunehint || '收音机还活着。拉开它，左右划动声波调频——找到目标频率，信号强了就停住别动。')));
      tailEl.appendChild(tip);
    } else if (cur && cur.focus) {
      focusHolder = el('div', 'choice-list');
      tailEl.appendChild(focusHolder);
      renderFocusCard(cur);
    } else {
      focusHolder = null;
      renderFocusCard(null);
      if (cur && cur.end) {
        tailEl.appendChild(el('div', 'endcard',
          '<b>' + esc(cur.endnote || '第一章 · 完') + '</b><br>倒计时已经开始了，' + esc(state.pod) + ' 号。<br>' +
          '后面的章节还没有出版——你可以在 dev.html 编辑页自己写一章，<br>导出后发给 AI 合进正式版。'));
        var again = el('button', 'btn plain', '重新开始（清掉存档）');
        again.onclick = reset;
        tailEl.appendChild(again);
      } else if (cur && cur.ask) {
        if (!state.char) {
          var b0 = el('button', 'btn', '（开口复诵）');
          b0.onclick = openAsk;
          tailEl.appendChild(b0);
        } else if (cur.next) {
          appendNextControl(tailEl, cur, '继 续');
        }
      } else if (cur && cur.choices && cur.choices.length) {
        var shown = cur.choices.filter(function (c) { return needOk(c.need); });
        var renderedChoices = 0;
        var hiddenByItems = 0;
        shown.forEach(function (c) {
          var gate = itemGate(c.require);
          if (!gate.ok && gate.hide) { hiddenByItems++; return; }
          if (!gate.ok) {
            appendLockedButton(tailEl, c.t, gate.reason);
            renderedChoices++;
            return;
          }
          var b = el('button', 'btn', formatInline(sub(c.t)));
          b.onclick = function () { go(c.to, c.t, c); };   /* v23：选项文字随跳转留痕；v26：选项对象透传（dt 即时加减天数） */
          tailEl.appendChild(b);
          renderedChoices++;
        });
        if (!renderedChoices && cur.next) {
          appendNextControl(tailEl, cur, '继 续');
        } else if (!renderedChoices && hiddenByItems) {
          appendNoRoute(tailEl, '暂时没有能继续的选择。');
        } else if (!shown.length && !cur.next) {
          var w = el('button', 'btn plain', '继 续');
          w.onclick = function () { go(cur.next || state.node); };
          tailEl.appendChild(w);
        }
      } else if (cur && cur.next) {
        var nextGate = itemGate(cur.nextRequire);
        /* v27.1：纯续场节点（一句一节点的连续对白）——开了自动续播就不挂按钮，直接排自动推进。
           排除带交互钩子的节点（ask/settle/chat/sit），那些打完字另有动作，保持原样。 */
        if (nextGate.ok && fx.auto && !cur.ask && !cur.settle && !cur.chat && !cur.sit && !cur.end) {
          $view.appendChild(tailEl);
          scheduleAutoNext(cur.next);
          return;
        }
        appendNextControl(tailEl, cur, '继 续');
      } else {
        var back = el('button', 'btn plain', '回到 log');
        back.onclick = function () { state.tab = 'log'; save(); render(); };
        tailEl.appendChild(back);
      }
    }
    $view.appendChild(tailEl);
  }

  /* 对焦小游戏（v14）：不再占用正文上方的图片卡，而是暂时「夺舍」收音机——
     收音机强制展开、控件淡出，模糊的热气球占中，按住任意处把它拧清晰。 */
  function renderFocusCard(cur) {
    var old = document.getElementById('focuspad');
    if (old) old.parentNode.removeChild(old);
    if (focusPadCleanup) { focusPadCleanup(); focusPadCleanup = null; }
    var radioEl = document.getElementById('radio');
    if (!cur || !cur.focus || !radioEl) {
      if (window.EdenRadio && EdenRadio.isReady()) EdenRadio.setFocusView(false);
      return;
    }

    var pad = el('div', 'focuspad');
    pad.id = 'focuspad';
    pad.innerHTML =
      '<div class="fg">' +
      '<img class="fballoon" src="th.jpg" alt="" draggable="false">' +
      '<div class="fnum">' + state.quiz + '</div>' +
      '</div>' +
      '<div class="fhint">按住画面 · 把热气球拧到清晰</div>';
    radioEl.appendChild(pad);
    if (window.EdenRadio && EdenRadio.isReady()) EdenRadio.setFocusView(true);

    var fg = pad.querySelector('.fg');
    var hint = pad.querySelector('.fhint');
    var blur = 16, timer = null, sharp = false;
    fg.style.filter = 'blur(' + blur + 'px)';

    function stopPress() { if (timer) { clearInterval(timer); timer = null; } }
    function reveal() {
      if (!focusHolder || focusHolder.childNodes.length) return;
      var set = [state.quiz];
      while (set.length < 3) {
        var r = 10 + Math.floor(Math.random() * 90);
        if (set.indexOf(r) < 0) set.push(r);
      }
      set.sort(function () { return Math.random() - 0.5; });
      set.forEach(function (n) {
        var b = el('button', 'btn', esc(String(n)));
        b.onclick = function () { go(n === state.quiz ? cur.focus.ok : cur.focus.no); };
        focusHolder.appendChild(b);
      });
      if (hint) hint.textContent = '看清了。把数字报给伊甸——往下滑。';
    }
    function onPadDown(e) {
      e.preventDefault();
      audio();
      stopPress();
      timer = setInterval(function () {
        blur -= 1.2;
        if (blur <= 0) {
          blur = 0; stopPress();
          fg.style.filter = 'none';
          if (!sharp) { sharp = true; pad.classList.add('sharp'); reveal(); }
        } else {
          fg.style.filter = 'blur(' + blur + 'px)';
        }
      }, 70);
    }
    /* 按住收音机任意处都算——不只是热气球那一小块 */
    radioEl.addEventListener('pointerdown', onPadDown);
    window.addEventListener('pointerup', stopPress);
    window.addEventListener('pointercancel', stopPress);
    focusPadCleanup = function () {
      stopPress();
      radioEl.removeEventListener('pointerdown', onPadDown);
      window.removeEventListener('pointerup', stopPress);
      window.removeEventListener('pointercancel', stopPress);
    };
  }

  /* 收音机收听记录块（v10）：首次锁定某台时落进 log，重开档也在 */
  function radioBlock(rec) {
    var box = el('div', 'block');
    box.appendChild(el('h2', null, esc('📻 ' + rec.name)));
    (rec.lines || []).forEach(function (p) {
      p = String(p);
      if (/^\*灰：/.test(p)) p = p.slice(3);
      else if (/^\s*>/.test(p)) p = p.replace(/^\s*>\s?/, '');
      box.appendChild(el('p', 'sys radioquote', formatInline(sub(p))));
    });
    return box;
  }

  function rebuildFeed(noTail, hideNew) {
    $view.innerHTML = '';
    tailEl = null;
    feedEl = el('div');
    $view.appendChild(feedEl);
    /* v16：历史段一律不淡入（enter=false），只有 proceed/appendLog 新追加的那一段有动画。
       回 log 页时整屏重排但位置直接落回 tabScroll.log，不会看到从顶滚下来的过程。 */
    var cut = feedCutIdx();
    /* v26：hideNew=true 时连"刚推进 feed 的最后一段（选项留痕+新节点）"也不画——
       进世界的首段由 proceed 打字追加，rebuildFeed 再画一遍就是 Miu 说的"第一个文段重复"。 */
    var hideFrom = state.feed.length;
    if (hideNew) {
      hideFrom--;
      if (hideFrom > 0 && typeof state.feed[hideFrom - 1] === 'string' && state.feed[hideFrom - 1].charAt(0) === '»') hideFrom--;
    }
    var hist = [];
    for (var i = 0; i < state.feed.length; i++) {
      var id = state.feed[i];
      if (typeof id === 'string' && id.charAt(0) === '»') {          /* v23：选项留痕 */
        if (i >= cut.f && i < hideFrom) hist.push(echoBlock(id.slice(1)));
        continue;
      }
      var n = D.nodes[id];
      /* v25：普通剧情块同样受清屏游标约束——旧版只过滤了选项留痕，导致进新世界后
         上一世界的正文还留在 log 里（Miu 反馈的"切世界没清屏"就是这个）。 */
      if (n && i >= cut.f && i < hideFrom) hist.push(blockNode(n, false));
    }
    (state.radioLogs || []).forEach(function (r, j) { if (j >= cut.r) hist.push(radioBlock(r)); });
    (state.scenelog || []).forEach(function (r, j) { if (j >= cut.s) hist.push(sceneBlock(r)); });
    if (cut.f > 0 || cut.r > 0 || cut.s > 0) {
      var hint = el('div', 'hist-hint');
      hint.textContent = '↑ 往上翻，看这个切片之前的事';
      hint.onclick = revealHistory;
      feedEl.appendChild(hint);
    }
    hist.forEach(function (b) { feedEl.appendChild(b); });
    if (noTail) { renderTail(true); if (tailEl && tailEl.parentNode) tailEl.parentNode.removeChild(tailEl); }
    else renderTail(false);
  }

  /* v23：log 清屏——feedCut={f,r,s} 是"本世界起点"在 feed/radioLogs/scenelog 里的下标；
     上翻到头（或点提示条）把 cut 归零，历史段整体放出来，不重播动画。 */
  function feedCutIdx() {
    var c = state.feedCut;
    if (!c || typeof c !== 'object') c = { f: 0, r: 0, s: 0 };
    return { f: Math.max(0, c.f | 0), r: Math.max(0, c.r | 0), s: Math.max(0, c.s | 0) };
  }
  function historyHidden() {
    var c = feedCutIdx();
    return c.f > 0 || c.r > 0 || c.s > 0;
  }
  function revealHistory() {
    if (!historyHidden()) return;
    state.feedCut = { f: 0, r: 0, s: 0 };
    save();
    var sc = docScroll();
    var wasTop = sc.scrollTop <= 2;
    rebuildFeed();
    if (wasTop) sc.scrollTop = 0;
  }
  function echoBlock(text) {
    return el('p', 'echo', '▶ ' + formatInline(sub(text)));
  }

  /* 相位路由：返回最终节点 id + 节点对象；显式检测循环，不依赖任意跳数上限。 */
  function resolve(id) {
    var currentId = id;
    var visited = Object.create(null);
    while (hasDataNode(currentId)) {
      if (visited[currentId]) {
        showToast('剧情分流形成循环：' + currentId + '。请检查内容工作台。', true);
        return null;
      }
      visited[currentId] = true;
      var node = D.nodes[currentId];
      if (!node.dispatch) return { id: currentId, node: node };
      var key = node.dispatch === 'phase' ? (state.slice ? state.slice.phase : 'default') : 'default';
      var targetId = node.to && (node.to[key] || node.to.default);
      if (!targetId || !hasDataNode(targetId)) {
        showToast('当前相位没有可用的剧情去向：' + currentId + '。', true);
        return null;
      }
      currentId = targetId;
    }
    showToast('剧情节点不存在：' + String(currentId) + '。', true);
    return null;
  }

  /* v13：正文滚动搬进 #content-scroll（收音机与正文上下分屏），body 不再滚 */
  function docScroll() { return document.getElementById('content-scroll') || document.documentElement; }

  function go(id, echo, ch) {
    var resolved = resolve(id);
    if (!resolved) return;
    var current = D.nodes[state.node];
    var require = ch && ch.require;
    if (!ch && current && current.next === id) require = current.nextRequire;
    var gate = itemGate(require);
    if (!gate.ok) {
      showToast(gate.reason || '现在还不能过去。', true);
      renderTail(true);
      return;
    }
    if (ch && ch.need && !needOk(ch.need)) {
      showToast('这个选项的旧条件还没有满足。', true);
      renderTail(true);
      return;
    }
    var node = resolved.node;
    /* v23：echo=玩家点选的选项文字，作为留痕段落进 log（仅当节点确实落屏时）
       v26：ch=选项对象本身，取可选字段 dt（该选项额外获得/消耗的天数，即时结算） */
    if (node.fade && fadeEl) {
      fadeEl.classList.add('on');
      setTimeout(function () {
        proceed(resolved.id, node, echo, ch);
        setTimeout(function () { fadeEl.classList.remove('on'); }, 560);
      }, 500);
    } else { proceed(resolved.id, node, echo, ch); }
  }

  function proceed(id, node, echo, ch) {
    var prevWorld = state.world;
    applyNode(node, state);
    state.node = id;
    /* v28b：踏上舰内（非切片）即记「进过伊甸」——沙漏页签的门禁旗标 */
    if (!state.slice && state.world === '舰内' && state.flags && !state.flags['进过伊甸']) state.flags['进过伊甸'] = 1;
    if (node.focus) { state.quiz = 10 + Math.floor(Math.random() * 90); }
    /* v23：切片世界里每走一步 -0.1 天（暂定口径，以后按世界分规格）；步数同口径 */
    if (state.slice && state.world !== '舰内' && !node.focus) {
      state.day = RULES.chargeStep(state.day);
      state.slice.steps = (state.slice.steps || 0) + 1;
    }
    /* v26：选项自带 dt（额外获得/消耗天数）——即时结算；切片里的流水记进 extra，回舰结算小票列账 */
    if (ch && typeof ch.dt === 'number' && isFinite(ch.dt) && ch.dt !== 0) {
      state.day = RULES.applyRoundedDelta(state.day, ch.dt);
      if (state.slice) {
        if (!Array.isArray(state.slice.extra)) state.slice.extra = [];
        state.slice.extra.push({ t: String(ch.t || echo || ''), dt: ch.dt });
      }
    }
    /* v23：log 清屏——进新世界只显本世界的行动，旧段落收进"上翻"里。
       例外：从"回到伊甸"进舰内不清屏——那是随时翻旧记录的仪表盘式页签，不是切片现场。 */
    if (state.world !== prevWorld && !(state.world === '舰内' && !state.slice)) {
      state.feedCut = { f: state.feed.length, r: (state.radioLogs || []).length, s: (state.scenelog || []).length };
    }
    if (echo) state.feed.push('»' + echo);
    state.feed.push(state.node);
    var wasLog = state.tab === 'log';
    tabScroll.log = tabScroll.log || 0;
    state.tab = 'log';
    save();

    applyTheme();
    radioSync();
    renderTabs();
    /* 打字期间旧选项先撤掉，防止连点两下跳两节 */
    if (tailEl && tailEl.parentNode) tailEl.parentNode.removeChild(tailEl);

    /* 剧情真正落屏（打完字）之后，才放尾部按钮和复诵弹窗 */
    function settle() {
      renderTail(true);
      var sc = docScroll();
      if (wasLog) {
        /* v16：直接落到底部（instant），不要 smooth 长距离滚动动画。
           打字跟随已经把视口停在输出行附近，这里只是补齐选项按钮露出来的一点高度。 */
        sc.scrollTop = Math.max(0, sc.scrollHeight - sc.clientHeight);
        tabScroll.log = sc.scrollTop;
      } else {
        /* v16：从别的页签点选项回 log——新段落照常追加进 feed（数据不丢、不重播），
           但阅读位置保持离开时的样子；玩家自己往下翻就能看到新内容。 */
        sc.scrollTop = tabScroll.log || 0;
      }
      if (node.ask) openAsk();
      if (node.settle) openSettlement();   /* v26：调频回舰的剧情打完字，直接落结算小票页 */
      /* v22：场景模块删除后，切片交互改为打完字后的纯文字事件 */
      if (node.chat) nodeChat();
      if (node.sit) scheduleSitPush(state.node);
    }
    function typeIn() {
      if (node.sfx) playSfx(node.sfx);
      if (state.world !== prevWorld) {
        /* v23：进新世界先清屏——rebuildFeed 按 feedCut 只留本世界的行动（含刚点的选项留痕），
           但此刻先别挂选项按钮（renderTail 置空），新段落打完字后 settle 再挂，顺序才正确。 */
        rebuildFeed(true, true);
        if (echo && feedEl) feedEl.appendChild(echoBlock(echo));   /* v26：换世界路径补上选项留痕（rebuildFeed 已跳过它） */
        var blk2 = blockNode(node, true);
        feedEl.appendChild(blk2);
        typeBlock(blk2, function () { if (blk2.parentNode) settle(); });
      } else if (wasLog && feedEl && feedEl.parentNode === $view) {
        if (echo) feedEl.appendChild(echoBlock(echo));   /* v23：即时路径也要落选项留痕 */
        var blk = blockNode(node, true);
        feedEl.appendChild(blk);
        typeBlock(blk, function () { if (blk.parentNode) settle(); });
      } else {
        rebuildFeed();
        settle();
      }
    }
    if (node.enter) { showTitleCard(worldTitle(node.enter), typeIn); }
    else if (state.world !== prevWorld) { showTitleCard(worldTitle(state.world), typeIn); }  /* v23：换世界统一上大字卡（剪开/回舰都算） */
    else { typeIn(); }
  }

  function renderHour() {
    var hourglass = el('div', 'hourglass');
    hourglass.id = 'hourglass';
    hourglass.setAttribute('aria-hidden', 'true');
    /* v24：沙漏物理修正。
       · 满量程 = 开局余额（state.dayMax，复诵年龄时定格；旧档缺省回退 25 且不小于当前余额），
         不再按 0~100 天算，避免开局下格就堆着四分之三"已漏的沙"。
       · 上格沙 bottom 锚定贴颈口堆，沙面随消耗下降（顶部空腔变大）；下格沙=已漏。
       · 上下沙堆都用"下窄上宽"的截锥：顶边宽度按沙面在漏斗里的高度算，沙面才是平直的。
       · 粗略十格刻度画在上格（剩几格=剩多少），每格约十分之一量程。
       沙漏完全静态，不播落沙动画——沙量只随余额变化（v25 按 Miu 要求删掉动画）。 */
    var dayF = Math.max(0, Math.min(100, Number(state.day) || 0));
    var dayMax = Number(state.dayMax) > 0 ? Number(state.dayMax) : Math.max(25, dayF);
    var topPct = Math.max(0, Math.min(100, dayF / dayMax * 100));   /* 上部沙量 = 余额 */
    var botPct = 100 - topPct;                                      /* 下部沙量 = 已漏 */
    var ticks = '';
    for (var ti = 1; ti < 10; ti++) ticks += '<s style="bottom:' + (ti * 10) + '%"></s>';
    /* 漏斗侧壁：从上到下由宽收窄（上格顶边 0~100%、颈口 45%~55%）；截锥顶边跟沙面走 */
    var surfT = 100 - topPct;
    var topClip = 'polygon(' + (45 * surfT / 100).toFixed(1) + '% 0,' +
                  (100 - 45 * surfT / 100).toFixed(1) + '% 0,55% 100%,45% 100%)';
    var surfB = 100 - botPct;
    var botClip = 'polygon(' + (45 * surfB / 100).toFixed(1) + '% 0,' +
                  (100 - 45 * surfB / 100).toFixed(1) + '% 0,100% 100%,0 100%)';
    hourglass.className = 'hourglass';
    hourglass.innerHTML =
      '<span class="hg-cap top"></span>' +
      '<span class="hg-bulb top"><i class="hg-sand top" style="height:' + topPct.toFixed(1) +
        '%;clip-path:' + topClip + '"></i><span class="hg-ticks">' + ticks + '</span></span>' +
      '<span class="hg-neck"></span>' +
      '<span class="hg-bulb bottom"><i class="hg-sand bottom" style="height:' + botPct.toFixed(1) +
        '%;clip-path:' + botClip + '"></i></span>' +
      '<span class="hg-cap bottom"></span>';
    var hourglassWrap = el('div', 'hourglass-wrap');
    hourglassWrap.appendChild(hourglass);
    $view.appendChild(hourglassWrap);
    $view.appendChild(el('div', 'countdown', state.day > 0 ? fmtDay(state.day) + ' 天' : '— —'));
    $view.appendChild(el('div', 'countdown-label', '剩余有效时间 · 舱号 EDEN/' + state.pod));
    /* v23：甲方合同文案按 Miu 要求整段删除；"先讲故事不跑真实时间"说明行也删 */
    if (state.slice && state.slice.spent > 0) {
      var receipt = el('div', 'time-receipt');
      receipt.appendChild(el('h3', null, '沙漏 · 时间回执'));
      var receiptRow = el('div', 'receipt-row');
      receiptRow.appendChild(el('span', null, '主观停留 ' + state.slice.spent + ' 天'));
      receiptRow.appendChild(el('span', null, '账户扣除 ' + (state.slice.charged || 0) + ' 天'));
      receipt.appendChild(receiptRow);
      var stepRow = el('div', 'receipt-row');
      stepRow.appendChild(el('span', null, '本切片行走'));
      stepRow.appendChild(el('span', null, (state.slice.steps || 0) + ' 步'));
      receipt.appendChild(stepRow);
      $view.appendChild(receipt);
    }

    renderTimeSeal();
  }

  function checkpointCost() {
    var steps = state.slice ? Math.max(0, Number(state.slice.steps) || 0) : 0;
    return RULES.checkpointCost(steps);
  }

  function encodeSaveCode(payload) {
    var bytes = new TextEncoder().encode(JSON.stringify(payload));
    var binary = '';
    for (var i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return 'EDEN1.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeSaveCode(value) {
    var code = String(value || '').trim();
    if (code.indexOf('EDEN1.') !== 0) throw new Error('bad prefix');
    var base64 = code.slice(6).replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) base64 += '=';
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function readCheckpoint() {
    try {
      var payload = lastCheckpointPayload;
      if (!payload || payload.format !== 'eden-checkpoint') payload = JSON.parse(localStorage.getItem(CHECKPOINT_KEY) || 'null');
      if (!payload || payload.format !== 'eden-checkpoint') return null;
      payload.state = normalizeState(payload.state);
      return payload.state ? payload : null;
    } catch (e) {
      var fallback = lastCheckpointPayload;
      if (!fallback) return null;
      fallback.state = normalizeState(fallback.state);
      return fallback.state ? fallback : null;
    }
  }

  function writeActiveSave(candidate) {
    try {
      var previous = localStorage.getItem(SAVE_KEY);
      if (previous && readStoredState(SAVE_KEY)) localStorage.setItem(SAVE_BACKUP_KEY, previous);
      localStorage.setItem(SAVE_KEY, JSON.stringify(candidate));
      location.reload();
    } catch (e) {
      showToast('存档无法写入浏览器，请检查浏览器存储空间。', true);
    }
  }

  function copyText(text, success) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(success || '存档码已复制。');
      }, function () {
        showToast('自动复制失败，请长按选择存档码。', true);
      });
    } else {
      showToast('请长按选择存档码后复制。', true);
    }
  }

  function makeCheckpoint() {
    var cost = checkpointCost();
    if (state.day < cost) {
      showToast('剩余天数不足，无法封存。', true);
      return;
    }
    if (window.EdenRadio && EdenRadio.isReady()) EdenRadio.saveTo(state);
    var snapshot = JSON.parse(JSON.stringify(state));
    snapshot.day = RULES.subtractDays(snapshot.day, cost);
    snapshot.v = SAVE_VERSION;
    var payload = {
      format: 'eden-checkpoint',
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      cost: cost,
      steps: state.slice ? (state.slice.steps || 0) : 0,
      state: snapshot
    };
    var stored = false;
    try {
      localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(payload));
      stored = true;
    } catch (e) {
      lastCheckpointPayload = payload;
    }
    lastCheckpointPayload = payload;
    state.day = RULES.subtractDays(state.day, cost);
    save();
    render();
    showToast(stored ? '时间已封存，消耗 ' + cost + ' 天。' : '已生成存档码，但本机存储失败，请立刻复制。', !stored);
  }

  function loadCheckpoint() {
    var payload = readCheckpoint();
    if (!payload) {
      showToast('没有找到可读取的时间封存。', true);
      return;
    }
    if (!confirm('读取这份时间封存？当前进度会被覆盖。')) return;
    writeActiveSave(payload.state);
  }

  function restoreSaveCode(value) {
    try {
      var payload = decodeSaveCode(value);
      if (!payload || payload.format !== 'eden-checkpoint') throw new Error('bad format');
      var candidate = normalizeState(payload.state);
      if (!candidate) throw new Error('bad state');
      if (!confirm('读取这个存档码？当前进度会被覆盖。')) return;
      writeActiveSave(candidate);
    } catch (e) {
      showToast('存档码不完整或已损坏。', true);
    }
  }

  function renderTimeSeal() {
    var box = el('div', 'time-seal');
    box.appendChild(el('h3', null, '时间封存'));
    var steps = state.slice ? Math.max(0, Number(state.slice.steps) || 0) : 0;
    var cost = checkpointCost();
    box.appendChild(el('p', 'desc',
      state.slice
        ? '本切片已行走 ' + steps + ' 步。步数越多，封存需要支付的时间越多。'
        : '当前不在切片中。封存需要支付 1 天。'));

    var sealButton = el('button', 'btn plain', '封存当前进度 · 消耗 ' + cost + ' 天');
    sealButton.disabled = state.day < cost;
    if (sealButton.disabled) sealButton.textContent = '天数不足 · 需要 ' + cost + ' 天';
    sealButton.onclick = makeCheckpoint;
    box.appendChild(sealButton);

    var saved = readCheckpoint();
    if (saved) {
      var savedAt = new Date(saved.savedAt);
      var savedLabel = isNaN(savedAt.getTime()) ? '本地时间封存' : savedAt.toLocaleString('zh-CN', { hour12: false });
      box.appendChild(el('p', 'desc', '已封存：' + savedLabel + ' · 花费 ' + (saved.cost || 1) + ' 天'));
      var loadButton = el('button', 'btn plain', '读取这份时间封存');
      loadButton.onclick = loadCheckpoint;
      box.appendChild(loadButton);

      var code = encodeSaveCode(saved);
      var codeBox = el('div', 'save-code-box');
      codeBox.appendChild(el('label', null, '跨设备存档码'));
      var codeField = el('textarea', 'save-code');
      codeField.readOnly = true;
      codeField.value = code;
      codeBox.appendChild(codeField);
      var copyButton = el('button', 'btn plain', '复制存档码');
      copyButton.onclick = function () { copyText(code, '存档码已复制，可以存到便签里。'); };
      codeBox.appendChild(copyButton);
      box.appendChild(codeBox);
    }

    var restore = el('details', 'restore-code');
    restore.appendChild(el('summary', null, '用存档码恢复'));
    var input = el('textarea', 'save-code');
    input.placeholder = '在这里粘贴以 EDEN1. 开头的存档码';
    restore.appendChild(input);
    var restoreButton = el('button', 'btn plain', '读取存档码');
    restoreButton.onclick = function () { restoreSaveCode(input.value); };
    restore.appendChild(restoreButton);
    box.appendChild(restore);

    if (state.slice && state.world !== '舰内') {
      /* v26：两段式确认——第一次点击变红「确认返回？」，再点进入结算小票页 */
      var returnButton = el('button', 'btn plain', '回到伊甸');
      returnButton.onclick = function () {
        if (returnButton.classList.contains('danger')) { openSettlement(); return; }
        returnButton.classList.add('danger');
        returnButton.textContent = '确认返回？';
      };
      box.appendChild(returnButton);
    } else if (state.returnPoint && state.returnPoint.node && D.nodes[state.returnPoint.node]) {
      var resumeButton = el('button', 'btn plain', '返回' + state.returnPoint.world);
      resumeButton.onclick = resumeSlice;
      box.appendChild(resumeButton);
    }
    $view.appendChild(box);
  }

  function returnToShip(button) {
    if (!state.slice) return;
    var hourglass = document.getElementById('hourglass');
    if (button) button.disabled = true;
    function leaveSlice() {
      state.returnPoint = {
        node: state.node,
        world: state.world,
        slice: JSON.parse(JSON.stringify(state.slice)),
        scene: JSON.parse(JSON.stringify(state.scene))
      };
      state.world = '舰内';
      state.slice = null;
      state.scene = { anchor: 'entry', hold: null, sit: false, mode: 'scene' };
      go(D.returnStart || state.node);
    }
    if (hourglass) {
      hourglass.classList.add('flipping');
      var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(leaveSlice, reduceMotion ? 0 : 720);
    } else {
      leaveSlice();
    }
  }

  function resumeSlice() {
    var point = state.returnPoint;
    if (!point || !hasDataNode(point.node) || !point.slice || !Object.prototype.hasOwnProperty.call(D.worlds, point.world)) {
      showToast('刚才的切片进度已经无法恢复。', true);
      return;
    }
    state.node = point.node;
    state.world = point.world;
    state.slice = point.slice;
    state.scene = point.scene || { anchor: 'entry', hold: null, sit: false, mode: 'scene' };
    state.returnPoint = null;
    state.tab = 'log';
    save();
    render();
  }

  /* ===== v26：回舰结算页（小票账单） =====
     步数、停留折算、特殊选项都是「即时项」——点的那一刻已经从账户扣掉，这里只列账；
     背包里标了收购价（items[].sell>0）的东西是「本次结」项——伊甸收购，盖章才加天。 */
  var selling = null;   /* { 物品名: true/false } —— 每次进结算页重建 */

  function settlementParts() {
    var sl = state.slice || {};
    var steps = Math.max(0, Number(sl.steps) || 0);
    var now = [];
    now.push({ label: '本世界走过 ' + steps + ' 步', amt: Math.round(steps * 0.1 * 10) / 10 });
    if (Number(sl.charged) > 0) now.push({ label: '停留 ' + sl.spent + ' 天 · 时间流速折算', amt: Number(sl.charged) });
    (sl.extra || []).forEach(function (x) {
      var t = String(x.t || '特殊选项');
      if (t.length > 14) t = t.slice(0, 14) + '…';
      now.push({ label: t, amt: 0 - (Number(x.dt) || 0), plus: (Number(x.dt) || 0) > 0 });
    });
    var buy = [], noBuy = [];
    state.items.forEach(function (n) {
      var it = D.items[n];
      if (it && Number(it.sell) > 0) buy.push(n); else noBuy.push(n);
    });
    return { steps: steps, now: now, buy: buy, noBuy: noBuy };
  }

  function renderSettlement() {
    var p = settlementParts();
    $view.innerHTML = '';
    feedEl = null; tailEl = null;

    var card = el('div', 'settle-receipt');
    card.appendChild(el('div', 'settle-perf'));
    card.appendChild(el('h3', null, 'EDEN · 切片结算'));
    card.appendChild(el('div', 'settle-sub', esc(worldTitle(state.world)) + (state.cookie ? ' · ' + esc(state.cookie) : '') +
      ' · EDEN/' + esc(state.pod)));

    card.appendChild(el('div', 'settle-sec', '即时项 · 已记入你的账户'));
    p.now.forEach(function (r) {
      var row = el('div', 'settle-row');
      row.appendChild(el('span', null, esc(r.label)));
      row.appendChild(el('b', r.plus ? 'pos' : 'neg', (r.plus ? '+' : '−') + fmtDay(Math.abs(r.amt)) + ' 天'));
      card.appendChild(row);
    });

    card.appendChild(el('div', 'settle-sec', '收购项 · 回舰才结'));
    if (p.buy.length) {
      p.buy.forEach(function (n) {
        var it = D.items[n];
        var row = el('div', 'settle-row sell' + (selling[n] ? ' on' : ''));
        row.appendChild(el('span', null, esc((it.icon || '📦') + ' ' + (it.name || n))));
        row.appendChild(el('b', null, '+' + fmtDay(Number(it.sell)) + ' 天 ' + (selling[n] ? '☑' : '☐')));
        row.onclick = function () { selling[n] = !selling[n]; renderSettlement(); };
        card.appendChild(row);
      });
    } else {
      card.appendChild(el('div', 'settle-note', '背包里没有伊甸收购的东西。'));
    }
    if (p.noBuy.length) {
      card.appendChild(el('div', 'settle-note', '不收的：' + p.noBuy.map(function (n) {
        var it = D.items[n] || {};
        return it.name || n;
      }).join('、')));
    }

    var total = 0;
    p.buy.forEach(function (n) { if (selling[n]) total += Number(D.items[n].sell) || 0; });
    total = RULES.sumDays(p.buy.filter(function (n) { return !!selling[n]; }).map(function (n) { return Number(D.items[n].sell) || 0; }));
    var sum = el('div', 'settle-total');
    sum.appendChild(el('span', null, '应付合计'));
    sum.appendChild(el('b', null, '+' + fmtDay(total) + ' 天'));
    card.appendChild(sum);
    card.appendChild(el('div', 'settle-perf bottom'));

    var stamp = el('button', 'btn danger solid', '盖章 · 回到伊甸' + (total > 0 ? '（+' + fmtDay(total) + ' 天）' : ''));
    stamp.onclick = function () {
      if (total > 0) state.day = RULES.applyRoundedDelta(state.day, total);
      state.items = state.items.filter(function (n) { return !selling[n]; });
      selling = null;
      showToast(total > 0 ? '伊甸收购 +' + fmtDay(total) + ' 天。' : '没有收购项，直接回舰。');
      returnToShip(null);
    };
    card.appendChild(stamp);
    var cancel = el('button', 'btn plain', '再想想，继续逛');
    cancel.onclick = function () { selling = null; render(); };
    card.appendChild(cancel);

    $view.appendChild(card);
    var sc = docScroll();
    sc.scrollTop = 0;
  }

  function openSettlement() {
    if (!state.slice) { returnToShip(null); return; }
    selling = {};
    state.items.forEach(function (n) {
      var it = D.items[n];
      if (it && Number(it.sell) > 0) selling[n] = true;
    });
    renderSettlement();
  }

  /* ===== v31 试作：背包图标点击放大查看 =====
     物品图标可以是图片（ITEM_ART），没有图片就用放大的 emoji；点图标弹出整屏查看层，点任意处关闭。 */
  var ITEM_ART = {
    '白玫瑰': { icon: 'rose_pixel_64.png', big: 'rose_pixel_320.png' }
  };
  var itemViewEl = null;
  function closeItemView() {
    if (itemViewEl && itemViewEl.parentNode) itemViewEl.parentNode.removeChild(itemViewEl);
    itemViewEl = null;
  }
  function openItemView(name, it) {
    closeItemView();
    var art = ITEM_ART[name];
    var title = sub(it.name || name);
    var box = el('div', 'itemview');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    var card = el('div', 'itemview-card');
    var artBox = el('div', 'itemview-art');
    if (art) {
      var img = document.createElement('img');
      img.className = 'itemicon pixel';
      img.src = art.big || art.icon;
      img.alt = title;
      artBox.appendChild(img);
    } else {
      artBox.appendChild(el('div', 'itemview-emoji', esc(it.icon || '📦')));
    }
    card.appendChild(artBox);
    card.appendChild(el('div', 'itemview-name', esc(title)));
    if (it.desc) card.appendChild(el('div', 'itemview-desc', esc(sub(it.desc))));
    card.appendChild(el('div', 'itemview-hint', '点任意处关闭'));
    box.appendChild(card);
    box.onclick = closeItemView;
    document.body.appendChild(box);
    itemViewEl = box;
  }

  /* 背包：还带在身上、可能用得上的东西（v23：箱子删除，背包是唯一的行囊） */
  function renderBag() {
    if (!state.items.length) { $view.appendChild(el('div', 'empty', '背包是空的。')); return; }
    state.items.forEach(function (name, i) {
      var it = D.items[name] || { icon: '📦', desc: '' };
      var r = el('div', 'row');
      var art = ITEM_ART[name];
      var head = el('div', 'itemhead');
      var ib = document.createElement('button');
      ib.type = 'button'; ib.className = 'itemicon-btn';
      ib.setAttribute('aria-label', '放大查看' + sub(it.name || name));
      if (art) {
        var icimg = document.createElement('img');
        icimg.className = 'itemicon pixel';
        icimg.src = art.icon;
        icimg.alt = '';
        ib.appendChild(icimg);
      } else {
        ib.appendChild(el('span', 'itemicon-emoji', esc(it.icon || '📦')));
      }
      ib.onclick = (function (n, item) { return function () { openItemView(n, item); }; })(name, it);
      head.appendChild(ib);
      /* v25：编辑页可以给内置物品起「显示名」，背包显示它；内部键不变，节点 gain/unlock 不受影响 */
      head.appendChild(el('b', null, esc(sub(it.name || name))));
      r.appendChild(head);
      if (it.desc) r.appendChild(el('div', 'desc', esc(sub(it.desc))));
      /* v28b：可用道具——背包里出「使用」按钮，点了直接跳剧情（数据形 items[name].use={text,to,consume}） */
      var use = it.use;
      if (use && D.nodes[use.to]) {
        var ub = document.createElement('button');
        ub.type = 'button'; ub.className = 'baguse';
        ub.textContent = sub(use.text || '使用');
        ub.onclick = function () {
          if (use.consume) { var k = state.items.indexOf(name); if (k >= 0) state.items.splice(k, 1); }
          go(use.to, null);
        };
        r.appendChild(ub);
      }
      $view.appendChild(r);
    });
  }

  function reset() {
    if (!confirm('重新开始？这会清掉本机进度、自动备份和时间封存，舱号会换一个新的。')) return;
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(SAVE_BACKUP_KEY);
    localStorage.removeItem(CHECKPOINT_KEY);
    location.reload();
  }

  function renderHead() {
    applyTheme();
    renderTabs();
    radioSync();
  }

  /* 每个世界一套图片+配色：D.worlds[世界名] = { img, label, theme:{CSS变量} } */
  var appliedVars = [];
  function applyTheme() {
    var w = (D.worlds || {})[state.world] || {};
    /* v26：开场拿到「请带上我」收音机（flag 带上收音机）之前，收音机面板整体收起。
       沙漏/背包页签按 Miu 要求保留可见，方便调试。 */
    document.body.classList.toggle('no-radio', !(state.flags && state.flags['带上收音机']));
    var th = w.theme || {};
    appliedVars.forEach(function (k) { document.documentElement.style.removeProperty(k); });
    appliedVars = Object.keys(th);
    appliedVars.forEach(function (k) { document.documentElement.style.setProperty(k, th[k]); });
    /* v16：收音机主题色改走 CSS 变量（--radio-accent/--radio-glow），换世界时
       展开态/收起态/读数区/信号强调/横幅背景全部跟着变，不再只靠正文换肤。 */
    var accent = th['--accent'] || '#5f67e0';
    var shell = th['--shell'] || '#f4f5fb';
    document.documentElement.style.setProperty('--radio-world-color', shell);
    document.documentElement.style.setProperty('--radio-accent', accent);
    document.documentElement.style.setProperty('--radio-glow', hexGlow(accent));
    /* v32：画风改细像素后，data 里仍保留原图名；这里统一换成对应的像素版。
       原图留在仓库和离线缓存里，以后新增世界没映射就照原图显示。 */
    var img = w.img || 'space.jpg';
    var pixel = { 'space.jpg': 'space_pixel.png', 'umbilical.jpg': 'umbilical_pixel.png', 'greenhouse.jpg': 'greenhouse_pixel.png' }[img];
    if (pixel) img = pixel;
    if (window.EdenRadio && EdenRadio.isReady()) EdenRadio.setPhoto(img);
    if (window.EdenRadio && EdenRadio.isReady()) EdenRadio.setWorld(worldTitle(state.world || ''));
  }
  /* #rrggbb -> "r,g,b"（供 rgba(var(--radio-glow), .x) 用）；非 hex 退回主题紫 */
  function hexGlow(c) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(c).trim());
    if (!m) return '95,103,224';
    var n = parseInt(m[1], 16);
    return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  }

  var tabScroll = { log: 0, hour: 0, bag: 0 };
  var lastRenderedTab = state.tab;
  function render() {
    /* v28b：沙漏页门禁兜底——页签没解锁时停在这页直接弹回 log */
    if (state.tab === 'hour' && !(state.flags && state.flags['进过伊甸'])) state.tab = 'log';
    var scrollerNow = docScroll();
    if (lastRenderedTab === 'log') noteLogPos();
    else if (lastRenderedTab) tabScroll[lastRenderedTab] = scrollerNow.scrollTop;
    renderHead();
    if (state.tab === 'log') {
      rebuildFeed();
      /* v16：先落位再让浏览器画下一帧——scrollTop 必须在内容重排后、绘制前设置，
         否则手机上会闪一下"从顶部滚回阅读位置"。 */
      var sc = docScroll();
      sc.scrollTop = tabScroll.log || 0;
      requestAnimationFrame(function () { sc.scrollTop = tabScroll.log || 0; });
    } else {
      feedEl = null; tailEl = null;
      $view.innerHTML = '';
      if (state.tab === 'hour') renderHour();
      else if (state.tab === 'bag') renderBag();
      docScroll().scrollTop = tabScroll[state.tab] || 0;
    }
    lastRenderedTab = state.tab;
  }

  /* ===== v10 悬浮收音机：常驻顶部，开场调频 + 每世界藏台 ===== */
  function worldRadio() {
    var w = (D.worlds || {})[state.world] || {};
    return (w.radio || []).slice();
  }
  function radioSync() {
    if (!window.EdenRadio || !EdenRadio.isReady()) return;
    var list = worldRadio();
    var cur = D.nodes[state.node];
    var tgt = (cur && cur.tune) ? cur.tune.station : null;
    if (tgt) list.sort(function (a, b) { return (b.id === tgt) - (a.id === tgt); });
    EdenRadio.setStations(list);
    EdenRadio.setTarget(tgt);
    /* v16：换世界/换节点后强制刷一次读数与波形颜色——radio 内部缓存的 lastSig
       在新世界电台集下可能不变，不补这一下就会残留上一个世界的锁定黄态。 */
    if (EdenRadio.refresh) EdenRadio.refresh();
  }
  /* 首次锁定某台：节目文字落进 log，附赠 flag/天数/收藏品；重复锁定只算回味 */
  function radioLock(st, firstTime) {
    if (!st || !firstTime || !st.text || !st.text.length) return;
    var rec = { id: st.id, name: st.name, lines: st.text.slice() };
    if (!Array.isArray(state.radioLogs)) state.radioLogs = [];
    if (!state.flags || typeof state.flags !== 'object') state.flags = {};
    state.radioLogs.push(rec);
    if (st.flag) state.flags[st.flag] = 1;
    if (typeof st.add === 'number') state.day = RULES.addDays(state.day, st.add);
    save();
    if (state.tab === 'log' && feedEl && feedEl.parentNode === $view) {
      var blk = radioBlock(rec);
      feedEl.appendChild(blk);
      typeBlock(blk, function () { renderTail(true); });
    }
  }
  function radioTuneDone() {
    var cur = D.nodes[state.node];
    if (cur && cur.tune) setTimeout(function () { go(cur.tune.ok); }, 700);
  }

  /* ===== v15 剪切转场黑幕 / 场景事件日志（v22：切片场景模块已删，事件改纯文字） ===== */
  var fadeEl = document.getElementById('cutfade');
  /* 场景事件（气泡、被挤下长椅…）落进同一条 log 流；重开档在 feed、电台记录之后重建 */
  function sceneBlock(rec) { return blockNode({ speaker: rec.sp, text: rec.lines }, false); }
  function appendLog(speaker, lines) {
    var rec = { sp: speaker || '系统', lines: (lines || []).slice() };
    if (!Array.isArray(state.scenelog)) state.scenelog = [];
    state.scenelog.push(rec);
    if (state.scenelog.length > 60) state.scenelog.shift();
    save();
    if (state.tab === 'log' && feedEl && feedEl.parentNode === $view) {
      var blk = blockNode({ speaker: rec.sp, text: rec.lines }, true);
      feedEl.appendChild(blk);
      typeBlock(blk, function () { renderTail(true); });
    }
  }

  var r0 = state.radio || {};
  EdenRadio.init({
    stations: worldRadio(),
    seen: r0.seen || {}, seenTarget: !!state.seenTarget,
    freq: r0.freq, pinned: r0.pinned, muted: !!r0.muted,
    collapsed: r0.collapsed !== undefined ? !!r0.collapsed : false,
    targetSeen: r0.targetSeen,
    audio: audio,
    statusText: function () { return sub(state.status); },
    onLock: radioLock,
    onTuneDone: radioTuneDone
  });

  /* ===== v22：切片场景删除后的纯文字事件（匿名语录随机掉落 / 长椅随机挤下去） ===== */
  var sitPushTimer = null;
  function nodeChat() {
    var A = (D.slice && D.slice.areas) ? D.slice.areas[state.world] : null;
    var pool = (A && A.chat) || [];
    if (!pool.length) { return; }
    var idx = [];
    while (idx.length < Math.min(3, pool.length)) {
      var r = Math.floor(Math.random() * pool.length);
      if (idx.indexOf(r) < 0) { idx.push(r); }
    }
    var lines = idx.map(function (i) { return pool[i]; });
    lines.push('*灰：泡泡碎了。对方没有再说话。');
    appendLog('匿名 · 气泡', lines);
  }
  function scheduleSitPush(nodeId) {
    if (sitPushTimer) { clearTimeout(sitPushTimer); sitPushTimer = null; }
    sitPushTimer = setTimeout(function () {
      sitPushTimer = null;
      if (state.node !== nodeId || !state.scene.sit) { return; }
      state.scene.sit = false;
      appendLog('长椅', [
        '一个幽灵挨过来坐下，又挨过来一点。',
        '你被挤下去了。',
        '*灰：中间的座位从来坐不久。'
      ]);
    }, 8000 + Math.random() * 8000);
  }

  document.getElementById('tabreset').onclick = reset;

  /* v23：log 清屏后"上翻到头"自动放出历史——在 content-scroll 顶部继续往上拉（或点提示条）即展开 */
  (function () {
    var lastTop = -1;
    docScroll().addEventListener('scroll', function () {
      var t = this.scrollTop;
      if (t <= 1 && lastTop > 30 && historyHidden()) revealHistory();
      lastTop = t;
    }, { passive: true });
  })();

  /* ===== 输出方式设置面板（导航栏最右 ▸▸）===== */
  var fxBtn = document.getElementById('tabfx');
  var fxPanel = document.getElementById('fxpanel');
  function fxSync() {
    Array.prototype.slice.call(fxPanel.querySelectorAll('.seg')).forEach(function (seg) {
      var key = seg.id === 'fxmode' ? 'mode' : 'speed';
      Array.prototype.slice.call(seg.querySelectorAll('button')).forEach(function (b) {
        b.classList.toggle('active', fx[key] === b.getAttribute('data-v'));
      });
    });
    /* v27.1：自动续播开关（checkbox，不在 .seg 里，单独同步） */
    var ab = document.getElementById('fxauto');
    if (ab) ab.checked = !!fx.auto;
  }
  fxBtn.onclick = function (e) {
    e.stopPropagation();
    fxPanel.hidden = !fxPanel.hidden;
    fxSync();
  };
  Array.prototype.slice.call(fxPanel.querySelectorAll('.seg button')).forEach(function (b) {
    b.onclick = function () {
      var seg = b.parentNode;
      fx[seg.id === 'fxmode' ? 'mode' : 'speed'] = b.getAttribute('data-v');
      saveFx(); fxSync();
    };
  });
  /* v27.1：自动续播开关。关掉时若有排着的自动推进，立刻补挂「继续」按钮，别让屏幕卡住 */
  var fxAutoBox = document.getElementById('fxauto');
  if (fxAutoBox) fxAutoBox.onchange = function () {
    fx.auto = !!fxAutoBox.checked;
    saveFx();
    if (!fx.auto && autoTimer) { fireAutoNext(); }
  };
  document.addEventListener('pointerdown', function (e) {
    if (fxPanel.hidden) return;
    if (!fxPanel.contains(e.target) && e.target !== fxBtn) fxPanel.hidden = true;
  });

  /* ===== 黑场大字卡：字直接蹦出（无淡入无缩放）→ 停两秒 → 慢慢渐隐。
   * 开场放「伊甸」，进入切片世界放世界名；点屏幕跳过；done 在卡完全谢幕时回调 ===== */
  var introEl = document.getElementById('intro');
  /* v24：大字卡按字数自适应字号——最多两行、绝不裁字。
     v25：改成「按词断行」：英文/数字整词不拆（/dev/zero 的 zero 必须完整待在一行），
     中文按字排；行宽用 em 估，再反推字号，保证每行都塞得进 86vw。 */
  var TITLE_CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  function titleUnitEm(u) {
    var w = 0;
    for (var i = 0; i < u.length; i++) {
      var ch = u.charAt(i);
      if (/\s/.test(ch)) w += 0.48;
      else if (TITLE_CJK.test(ch)) w += 1.18;          /* 汉字 + .18em 字距 */
      else if (/[A-Za-z0-9]/.test(ch)) w += 0.74;      /* 拉丁字母略窄 */
      else w += 0.62;                                   /* 标点：· / . 等 */
    }
    return w;
  }
  function titleLines(text) {
    var s = String(text).trim();
    var units = s.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]|\s+|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]+/g) || [s];
    var ems = units.map(titleUnitEm);
    var total = ems.reduce(function (a, b) { return a + b; }, 0);
    if (total <= 4.3) return [{ text: s, em: total }];
    var rows = [], cur = [], curEm = 0, target = total / 2;
    function flush() {
      var t = cur.join('').replace(/\s+$/, '').replace(/^\s+/, '');
      if (t) {
        var e = curEm;
        /* 行尾空白不算宽度 */
        while (cur.length && /^\s+$/.test(cur[cur.length - 1])) { e -= titleUnitEm(cur[cur.length - 1]); cur.pop(); }
        rows.push({ text: t, em: Math.max(e, 0.1) });
      }
      cur = []; curEm = 0;
    }
    for (var i = 0; i < units.length; i++) {
      var u = units[i], w = ems[i];
      var isSpace = /^\s+$/.test(u);
      var isPunct = !TITLE_CJK.test(u.charAt(0)) && !/[A-Za-z0-9]/.test(u.charAt(0));
      var canBreak = !isSpace && !isPunct;      /* 不在空格/标点前面断行，避免行首出现 · 或 / */
      if (canBreak && cur.length && curEm + w > target && rows.length < 1) {
        flush();
      }
      if (isSpace && !cur.length) continue;     /* 行首不放空格 */
      cur.push(u); curEm += w;
    }
    flush();
    return rows.length ? rows : [{ text: s, em: total }];
  }
  function fitTitleSize(it, text) {
    var vw = window.innerWidth || 375;
    var rows = titleLines(text);
    var maxEm = Math.max.apply(null, rows.map(function (r) { return r.em; }).concat([1]));
    var size = Math.min(vw * 0.30, 150, (vw * 0.86) / maxEm);
    it.style.fontSize = Math.max(22, size).toFixed(1) + 'px';
    it.innerHTML = rows.map(function (r) {
      return '<span class="tl">' + esc(r.text) + '</span>';
    }).join('');
  }
  function showTitleCard(text, done) {
    var it = introEl.querySelector('.ititle');
    var timers = [], finished = false;
    fitTitleSize(it, String(text));
    introEl.hidden = false;
    document.body.classList.add('locked');
    function uncover() {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout); timers = [];
      it.classList.remove('on');
      introEl.classList.add('out');
      setTimeout(function () {
        introEl.hidden = true;
        introEl.classList.remove('out');
        document.body.classList.remove('locked');
        introEl.removeEventListener('click', skipCard);
        if (done) done();
      }, 750);
    }
    function skipCard() { uncover(); }
    introEl.addEventListener('click', skipCard);
    timers.push(setTimeout(function () { it.classList.add('on'); }, 350));      /* 黑半秒，字突然出现 */
    timers.push(setTimeout(function () { it.classList.remove('on'); }, 1850));  /* 亮 1.5 秒，开始 1 秒渐隐 */
    timers.push(setTimeout(uncover, 2950));                                     /* 淡完再黑 0.1 秒，谢幕 */
  }

  /* ===== 复诵档案：姓名/性别/年龄；年龄必须是数字，决定折算余额 ===== */
  var askEl = document.getElementById('ask');
  function openAsk() {
    if (state.char) return;
    askEl.hidden = false;
    document.body.classList.add('locked');
    document.getElementById('aok').onclick = function () {
      var nm = (document.getElementById('aname').value || '').trim() || ('EDEN/' + state.pod);
      var sx = (document.getElementById('asex').value || '').trim() || '未登记';
      var txt = (document.getElementById('aage').value || '').trim();
      var ag = /^\d{1,3}$/.test(txt) ? parseInt(txt, 10) : NaN;
      if (!(ag >= 1 && ag < AVG_LIFE)) {
        document.getElementById('aerr').textContent = '伊甸没能识别这个年龄——请填写 1 到 ' + (AVG_LIFE - 1) + ' 之间的数字。';
        return;
      }
      state.char = { name: nm, sex: sx, age: ag };
      state.years = AVG_LIFE - ag;
      state.day = RULES.initialBalance(AVG_LIFE, ag);
      state.dayMax = state.day;   /* v24：沙漏满量程=开局余额，这一局里不再变 */
      save();
      askEl.hidden = true;
      document.body.classList.remove('locked');
      var t = D.nodes[state.node];
      if (t && t.ask && t.next) go(t.next); else render();
    };
  }

  if (state.char) {
    render();
  } else {
    showTitleCard('伊甸', function () {
      render();
      var n = D.nodes[state.node];
      if (n && n.sfx) playSfx(n.sfx);
    });
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
