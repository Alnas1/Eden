/* EDEN VNE V5：物品条件、许愿池、未保存提醒、关系图与本段试玩。
   依赖 dev.js 暴露的 window.EdenDev；不直接改正式剧情数据。 */
(function () {
  'use strict';

  var api = null;
  var cleanSignature = '';
  var graphTimer = null;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function asText(value) {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') return String(value.text || value.content || '');
    return '';
  }
  function wishesOf(node) {
    return node && Array.isArray(node.wishes) ? node.wishes.map(asText).filter(Boolean) : [];
  }

  /* ===== 未保存提醒 ===== */
  function formNode() { return $('node-form'); }
  function signature() {
    var form = formNode();
    if (!form) return '';
    var parts = [];
    Array.prototype.forEach.call(form.querySelectorAll('input, textarea, select'), function (field, index) {
      if (field.dataset && field.dataset.dirtyIgnore != null) return;
      if (field.type === 'button' || field.type === 'submit') return;
      var value = field.type === 'checkbox' || field.type === 'radio' ? (field.checked ? '1' : '0') : field.value;
      parts.push(index + ':' + (field.name || field.id || field.className) + ':' + value);
    });
    return parts.join('\u0001');
  }
  function isDirty() { return !!cleanSignature && signature() !== cleanSignature; }
  function refreshDirty() {
    cleanSignature = signature();
    updateDirty();
  }
  function updateDirty() {
    var indicator = $('dirty-indicator');
    if (!indicator) return;
    var dirty = isDirty();
    indicator.classList.toggle('hidden', !dirty);
  }
  function confirmLeave() {
    if (!isDirty()) return true;
    return window.confirm('这段还有没保存的修改。\n\n点“确定”放弃修改并切换；点“取消”留在这段。');
  }

  /* ===== 物品条件编辑器 ===== */
  var ITEM_FIELDS = [
    { key: 'allItems', label: '必须全部带有', hint: '少一件都不行' },
    { key: 'anyItems', label: '至少带有一件', hint: '这里面任选一件' },
    { key: 'noneItems', label: '不能带着', hint: '带着其中任何一件都不行' }
  ];

  function allItemNames(require) {
    var names = api.getItemNames();
    ITEM_FIELDS.forEach(function (field) {
      var values = require && require[field.key];
      if (Array.isArray(values)) values.forEach(function (name) {
        if (typeof name === 'string' && name && names.indexOf(name) < 0) names.push(name);
      });
    });
    return names.sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
  }

  function normalizeRequire(source) {
    var req = source && typeof source === 'object' && !Array.isArray(source) ? clone(source) : {};
    ITEM_FIELDS.forEach(function (field) {
      req[field.key] = Array.isArray(req[field.key]) ? req[field.key].filter(function (x) { return typeof x === 'string' && x.trim(); }) : [];
    });
    req.hide = req.hide === true;
    req.lockedText = typeof req.lockedText === 'string' ? req.lockedText : '';
    return req;
  }

  function createConditionEditor(parent, source, title) {
    var req = normalizeRequire(source);
    var details = el('details', 'x-cond');
    var summary = el('summary', 'x-cond-head');
    summary.appendChild(el('span', 'x-cond-title', title || '物品条件'));
    var summaryText = el('span', 'x-cond-summary');
    summary.appendChild(summaryText);
    details.appendChild(summary);
    if (ITEM_FIELDS.some(function (f) { return req[f.key].length; }) || req.lockedText || req.hide) details.open = true;

    var body = el('div', 'x-cond-body');
    var raw = el('textarea', 'require-json x-require-raw');
    raw.setAttribute('aria-hidden', 'true');
    raw.tabIndex = -1;
    body.appendChild(raw);

    var names = allItemNames(req);
    var chips = {};
    var picks = {};

    function commit() {
      req.hide = hideBox.checked;
      req.lockedText = lockedInput.value.trim();
      var empty = window.EdenConditions ? window.EdenConditions.isEmpty(req) : !ITEM_FIELDS.some(function (f) { return req[f.key] && req[f.key].length; });
      raw.value = empty ? '' : JSON.stringify(req);
      var text = window.EdenConditions ? window.EdenConditions.summary(req) : '';
      summaryText.textContent = empty ? '未设置（点开可加）' : text;
      details.classList.toggle('is-set', !empty);
      updateDirty();
    }

    ITEM_FIELDS.forEach(function (field) {
      var row = el('div', 'x-cond-row');
      var head = el('div', 'x-cond-row-head');
      head.appendChild(el('b', null, field.label));
      head.appendChild(el('span', 'x-muted', field.hint));
      row.appendChild(head);

      var pick = document.createElement('select');
      pick.className = 'x-item-pick';
      pick.dataset.dirtyIgnore = '1';
      var placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = '选择物品后点“加入”';
      pick.appendChild(placeholder);
      names.forEach(function (name) {
        var option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        pick.appendChild(option);
      });
      picks[field.key] = pick;
      var add = el('button', 'button secondary small', '＋ 加入');
      add.type = 'button';
      add.addEventListener('click', function () {
        var name = pick.value;
        if (!name) return;
        if (req[field.key].indexOf(name) < 0) req[field.key].push(name);
        renderChips(field.key);
        pick.value = '';
        commit();
      });
      var line = el('div', 'x-cond-pickline');
      line.appendChild(pick); line.appendChild(add);
      row.appendChild(line);
      var chipBox = el('div', 'x-chips');
      chips[field.key] = chipBox;
      row.appendChild(chipBox);
      body.appendChild(row);
    });

    var options = el('div', 'x-cond-options');
    var hideLabel = el('label', 'x-check');
    var hideBox = document.createElement('input');
    hideBox.type = 'checkbox';
    hideBox.checked = req.hide;
    hideLabel.appendChild(hideBox);
    hideLabel.appendChild(el('span', null, '不满足时直接藏起来；不勾就显示灰色按钮和原因'));
    options.appendChild(hideLabel);
    var lockedLabel = el('label', 'field x-cond-locked');
    lockedLabel.appendChild(el('span', null, '自定义锁定提示（可留空，自动说明缺什么）'));
    var lockedInput = document.createElement('input');
    lockedInput.type = 'text';
    lockedInput.value = req.lockedText;
    lockedInput.placeholder = '例如：没有通行证，进不去。';
    lockedLabel.appendChild(lockedInput);
    options.appendChild(lockedLabel);
    body.appendChild(options);
    details.appendChild(body);
    parent.appendChild(details);

    function renderChips(key) {
      var box = chips[key];
      box.innerHTML = '';
      if (!req[key].length) {
        box.appendChild(el('span', 'x-chip-empty', '还没加物品'));
        return;
      }
      req[key].forEach(function (name) {
        var chip = el('span', 'x-chip');
        chip.appendChild(el('span', null, name));
        var remove = el('button', 'x-chip-remove', '×');
        remove.type = 'button';
        remove.title = '移除 ' + name;
        remove.setAttribute('aria-label', '移除 ' + name);
        remove.addEventListener('click', function () {
          req[key] = req[key].filter(function (x) { return x !== name; });
          renderChips(key);
          commit();
        });
        chip.appendChild(remove);
        box.appendChild(chip);
      });
    }

    hideBox.addEventListener('change', commit);
    lockedInput.addEventListener('input', commit);
    ITEM_FIELDS.forEach(function (field) { renderChips(field.key); });
    commit();
    return { raw: raw, req: req };
  }

  function currentNode() { return api.getNode(api.getCurrentId()) || {}; }

  function mountChoiceConditions() {
    var list = $('choice-list');
    if (!list) return;
    var node = currentNode();
    var choices = Array.isArray(node.choices) ? node.choices : [];
    Array.prototype.forEach.call(list.querySelectorAll('.choice-card'), function (card, index) {
      if (card.querySelector('.x-cond')) return;
      var choice = choices[index] || {};
      createConditionEditor(card, choice.require, '这个选项需要的物品');
    });
  }

  function mountNextCondition() {
    var slot = $('f-next-require-slot');
    if (!slot) return;
    slot.innerHTML = '';
    createConditionEditor(slot, currentNode().nextRequire, '“继续”按钮需要的物品');
    var raw = slot.querySelector('.require-json');
    if (raw) raw.id = 'next-require-json';
  }

  /* ===== 许愿池 ===== */
  function ensureCustomNode(id) {
    var custom = api.getCustom();
    if (!custom.nodes[id]) custom.nodes[id] = clone(api.getNode(id) || {});
    return custom.nodes[id];
  }

  function renderNodeWishes() {
    var slot = $('node-wish-slot');
    if (!slot) return;
    slot.innerHTML = '';
    var id = api.getCurrentId();
    if (!id) return;
    var node = currentNode();
    slot.appendChild(el('h3', 'x-section-title', '这段还想加什么？'));
    slot.appendChild(el('p', 'x-muted x-help', '复杂想法先写在这里，不会自动实现；导出或存草稿时会一起带给 AI。'));
    var list = el('div', 'x-wish-list');
    var wishes = wishesOf(node);
    wishes.forEach(function (text, index) {
      var row = el('div', 'x-wish-item');
      row.appendChild(el('span', null, text));
      var del = el('button', 'button danger small', '删除');
      del.type = 'button';
      del.addEventListener('click', function () {
        var target = ensureCustomNode(id);
        target.wishes = wishesOf(target);
        target.wishes.splice(index, 1);
        if (!target.wishes.length) delete target.wishes;
        api.persist();
        renderNodeWishes();
      });
      row.appendChild(del);
      list.appendChild(row);
    });
    if (!wishes.length) list.appendChild(el('p', 'x-muted', '还没有许愿。'));
    slot.appendChild(list);

    var input = document.createElement('textarea');
    input.rows = 2;
    input.placeholder = '例如：想让这台收音机在雨天多一个台；先记下来，不用现在做。';
    input.dataset.dirtyIgnore = '1';
    var add = el('button', 'button secondary', '记下这个愿望');
    add.type = 'button';
    add.addEventListener('click', function () {
      var text = input.value.trim();
      if (!text) return;
      var target = ensureCustomNode(id);
      target.wishes = wishesOf(target);
      target.wishes.push(text);
      api.persist();
      input.value = '';
      renderNodeWishes();
      api.say('愿望已记在这段里。');
    });
    slot.appendChild(input);
    slot.appendChild(add);
  }

  function renderGlobalWishes() {
    var slot = $('global-wish-slot');
    if (!slot) return;
    slot.innerHTML = '';
    var custom = api.getCustom();
    if (!Array.isArray(custom.wishes)) custom.wishes = [];
    slot.appendChild(el('h3', null, '全局许愿池'));
    slot.appendChild(el('p', 'x-muted', '还没想清楚放在哪一段的想法写这里。它们只是留言，不会自动改游戏。'));
    var list = el('div', 'x-wish-list');
    custom.wishes.forEach(function (entry, index) {
      var text = asText(entry);
      if (!text) return;
      var row = el('div', 'x-wish-item');
      row.appendChild(el('span', null, text));
      var del = el('button', 'button danger small', '删除');
      del.type = 'button';
      del.addEventListener('click', function () {
        custom.wishes.splice(index, 1);
        api.persist();
        renderGlobalWishes();
      });
      row.appendChild(del);
      list.appendChild(row);
    });
    if (!custom.wishes.length) list.appendChild(el('p', 'x-muted', '还没有全局愿望。'));
    slot.appendChild(list);
    var input = document.createElement('textarea');
    input.rows = 2;
    input.placeholder = '例如：希望以后整理物品时能按种类筛选。';
    var add = el('button', 'button secondary', '放进许愿池');
    add.type = 'button';
    add.addEventListener('click', function () {
      var text = input.value.trim();
      if (!text) return;
      custom.wishes.push(text);
      api.persist();
      input.value = '';
      renderGlobalWishes();
      api.say('已放进全局许愿池。');
    });
    slot.appendChild(input);
    slot.appendChild(add);
  }

  /* ===== 从当前段试玩 ===== */
  function requiredItems(node) {
    var names = [];
    function add(require, anyOnly) {
      if (!require || typeof require !== 'object') return;
      var all = Array.isArray(require.allItems) ? require.allItems : [];
      var any = Array.isArray(require.anyItems) ? require.anyItems : [];
      all.forEach(function (name) { if (typeof name === 'string' && names.indexOf(name) < 0) names.push(name); });
      if (anyOnly && any[0] && names.indexOf(any[0]) < 0) names.push(any[0]);
    }
    add(node.nextRequire, true);
    (Array.isArray(node.choices) ? node.choices : []).forEach(function (choice) { add(choice.require, true); });
    return names;
  }

  function previewCurrent() {
    var id = api.getCurrentId();
    if (!id) return;
    if (api.saveNode() === false) return;
    var mode = $('preview-items') ? $('preview-items').value : 'required';
    var items = [];
    if (mode === 'all') items = api.getItemNames();
    else if (mode === 'required') items = requiredItems(api.getNode(id) || {});
    try {
      localStorage.setItem('eden-vne-preview-content-v1', JSON.stringify(api.getCustom()));
      localStorage.setItem('eden-vne-preview-items-v1', JSON.stringify(items));
    } catch (e) {
      api.say('浏览器存储空间不够，暂时没法生成试玩内容。先导出备份，再清理旧草稿。', true);
      return;
    }
    var url = 'index.html?preview=1&scene=' + encodeURIComponent(id);
    var win = window.open(url, '_blank');
    if (!win) api.say('浏览器拦住了预览窗口，请允许这个页面打开新窗口后再试。', true);
  }

  /* ===== 关系图（只看和跳转，不拖线） ===== */
  function nodeLinks(node) {
    node = node || {};
    var links = [];
    function add(to, kind) {
      if (typeof to === 'string' && to) links.push({ to: to, kind: kind });
    }
    add(node.next, 'next');
    (Array.isArray(node.choices) ? node.choices : []).forEach(function (choice) {
      if (choice) add(choice.to, 'choice');
    });
    if (node.to && typeof node.to === 'object' && !Array.isArray(node.to)) {
      Object.keys(node.to).forEach(function (phase) {
        add(node.to[phase], 'next');
      });
    }
    if (node.focus && typeof node.focus === 'object') {
      add(node.focus.ok, 'focus'); add(node.focus.no, 'focus');
    }
    if (node.tune && typeof node.tune === 'object') add(node.tune.ok, 'tune');
    return links;
  }

  function outgoing(nodes, id) {
    return nodeLinks(nodes[id]).filter(function (link) { return !!nodes[link.to]; });
  }

  function graphHealth(nodes) {
    var base = api.getBase() || {};
    var reachable = {};
    var queue = [];
    [base.start, base.returnStart].forEach(function (id) {
      if (typeof id === 'string' && nodes[id] && !reachable[id]) {
        reachable[id] = true;
        queue.push(id);
      }
    });
    for (var cursor = 0; cursor < queue.length; cursor++) {
      outgoing(nodes, queue[cursor]).forEach(function (link) {
        if (!reachable[link.to]) { reachable[link.to] = true; queue.push(link.to); }
      });
    }
    var broken = {};
    Object.keys(nodes).forEach(function (id) {
      var missing = nodeLinks(nodes[id]).filter(function (link) { return !nodes[link.to]; }).map(function (link) { return link.to; });
      if (missing.length) broken[id] = missing;
    });
    return { reachable: reachable, broken: broken };
  }

  function buildGraph() {
    var nodes = api.getMergedNodes();
    var current = api.getCurrentId();
    var scope = $('graph-scope').value;
    var group = $('graph-group').value;
    var query = ($('graph-search').value || '').trim().toLowerCase();
    var ids = Object.keys(nodes);
    var health = graphHealth(nodes);
    var visible = {};
    var matchFirst = null;

    ids.forEach(function (id) {
      var node = nodes[id] || {};
      var groupOK = group === 'all' || api.nodeGroup(id) === group;
      var text = [id, node.speaker, (Array.isArray(node.text) ? node.text.join(' ') : node.text || '')].join(' ').toLowerCase();
      var searchOK = !query || text.indexOf(query) >= 0;
      if (groupOK && searchOK) {
        visible[id] = true;
        if (!matchFirst) matchFirst = id;
      }
    });

    if (scope === 'near' && current) {
      var near = {};
      near[current] = true;
      outgoing(nodes, current).forEach(function (link) { near[link.to] = true; });
      ids.forEach(function (id) {
        if (outgoing(nodes, id).some(function (link) { return link.to === current; })) near[id] = true;
      });
      Object.keys(visible).forEach(function (id) { if (!near[id]) delete visible[id]; });
      if (!Object.keys(visible).length && nodes[current]) visible[current] = true;
    } else if (query && matchFirst) {
      var related = {};
      related[matchFirst] = true;
      outgoing(nodes, matchFirst).forEach(function (link) { related[link.to] = true; });
      Object.keys(visible).forEach(function (id) { if (!related[id]) delete visible[id]; });
    }

    var focus = query && matchFirst ? matchFirst : (scope === 'all' && api.getBase().start ? api.getBase().start : current);
    if (!visible[focus]) focus = Object.keys(visible)[0];
    var depth = {};
    var queue = [];
    if (focus && visible[focus]) { depth[focus] = 0; queue.push(focus); }
    while (queue.length) {
      var at = queue.shift();
      outgoing(nodes, at).forEach(function (link) {
        if (!visible[link.to] || depth[link.to] != null) return;
        depth[link.to] = depth[at] + 1;
        queue.push(link.to);
      });
    }
    ids.forEach(function (id) { if (visible[id] && depth[id] == null) depth[id] = 0; });

    var columns = {};
    Object.keys(visible).forEach(function (id) {
      var d = depth[id] || 0;
      if (!columns[d]) columns[d] = [];
      columns[d].push(id);
    });
    var depths = Object.keys(columns).map(Number).sort(function (a, b) { return a - b; });
    var maxRows = 1;
    depths.forEach(function (d) { maxRows = Math.max(maxRows, columns[d].length); });
    var width = Math.max(900, (depths.length ? depths[depths.length - 1] : 0) * 250 + 290);
    var height = Math.max(420, maxRows * 92 + 70);
    var wrap = $('graph-wrap');
    wrap.innerHTML = '';
    if (!depths.length) {
      wrap.appendChild(el('div', 'x-graph-empty', '没有符合条件的剧情。'));
      return;
    }

    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'x-graph-svg');
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    var defs = document.createElementNS(NS, 'defs');
    var marker = document.createElementNS(NS, 'marker');
    marker.setAttribute('id', 'x-graph-arrow');
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('refX', '9'); marker.setAttribute('refY', '5');
    marker.setAttribute('markerWidth', '6'); marker.setAttribute('markerHeight', '6');
    marker.setAttribute('orient', 'auto-start-reverse');
    var arrowPath = document.createElementNS(NS, 'path');
    arrowPath.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
    arrowPath.setAttribute('fill', '#b9cac2');
    marker.appendChild(arrowPath); defs.appendChild(marker); svg.appendChild(defs);

    var positions = {};
    depths.forEach(function (d) {
      columns[d].sort(function (a, b) { return a.localeCompare(b); }).forEach(function (id, row) {
        positions[id] = { x: 36 + d * 250, y: 34 + row * 92 };
      });
    });

    Object.keys(positions).forEach(function (id) {
      outgoing(nodes, id).forEach(function (link) {
        var from = positions[id], to = positions[link.to];
        if (!from || !to) return;
        var path = document.createElementNS(NS, 'path');
        path.setAttribute('class', 'x-graph-edge' + (link.kind === 'choice' ? ' choice' : ''));
        path.setAttribute('d', 'M ' + (from.x + 208) + ' ' + (from.y + 31) +
          ' C ' + (from.x + 232) + ' ' + (from.y + 31) + ', ' + (to.x - 24) + ' ' + (to.y + 31) + ', ' + to.x + ' ' + (to.y + 31));
        path.setAttribute('marker-end', 'url(#x-graph-arrow)');
        svg.appendChild(path);
      });
    });

    var currentPosition = null;
    Object.keys(positions).forEach(function (id) {
      var p = positions[id];
      if (id === current) currentPosition = p;
      var missing = health.broken[id] || [];
      var unreachable = !health.reachable[id];
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'x-graph-node' + (id === current ? ' current' : '') +
        (missing.length ? ' broken' : '') + (unreachable ? ' unreachable' : ''));
      g.setAttribute('transform', 'translate(' + p.x + ',' + p.y + ')');
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', '打开剧情 ' + id);
      var title = document.createElementNS(NS, 'title');
      var warnings = [];
      if (missing.length) warnings.push('断链：' + missing.join('、'));
      if (unreachable) warnings.push('从故事起点和返回入口都走不到');
      title.textContent = id + '\n' + nodePreview(nodes[id]) + (warnings.length ? '\n⚠ ' + warnings.join('\n⚠ ') : '');
      g.appendChild(title);
      var rect = document.createElementNS(NS, 'rect');
      rect.setAttribute('width', 208); rect.setAttribute('height', 62); rect.setAttribute('rx', 9);
      g.appendChild(rect);
      var idText = document.createElementNS(NS, 'text');
      idText.setAttribute('class', 'x-graph-id');
      idText.setAttribute('x', 11); idText.setAttribute('y', 20);
      idText.textContent = truncate(id, 28);
      g.appendChild(idText);
      var preview = document.createElementNS(NS, 'text');
      preview.setAttribute('x', 11); preview.setAttribute('y', 39);
      preview.textContent = truncate(nodePreview(nodes[id]), 28);
      g.appendChild(preview);
      var groupText = document.createElementNS(NS, 'text');
      groupText.setAttribute('x', 11); groupText.setAttribute('y', 54);
      groupText.setAttribute('opacity', '.65');
      if (missing.length) {
        groupText.setAttribute('class', 'x-graph-warning');
        groupText.textContent = truncate('⚠ 断链 → ' + missing.join('、'), 28);
      } else if (unreachable) {
        groupText.setAttribute('class', 'x-graph-unreachable');
        groupText.textContent = truncate('走不到 · ' + api.nodeGroup(id), 28);
      } else {
        groupText.textContent = truncate(api.nodeGroup(id), 28);
      }
      g.appendChild(groupText);
      function openNode() {
        if (api.selectNode(id) !== false) $('graph-modal').classList.add('hidden');
      }
      g.addEventListener('click', openNode);
      g.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openNode(); }
      });
      svg.appendChild(g);
    });
    wrap.appendChild(svg);
    if (currentPosition) {
      wrap.scrollLeft = Math.max(0, currentPosition.x - 120);
      wrap.scrollTop = Math.max(0, currentPosition.y - 100);
    }
  }

  function nodePreview(node) {
    if (!node) return '';
    var text = node.speaker || (Array.isArray(node.text) ? node.text[0] : node.text) || '';
    return String(text).replace(/^\*灰：/, '').replace(/^>\s*/, '');
  }
  function truncate(text, n) {
    text = String(text || '');
    var width = 0;
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      var charWidth = code > 255 ? 2 : 1;
      if (width + charWidth > n - 1) return text.slice(0, i) + '…';
      width += charWidth;
    }
    return text;
  }

  function openGraph() {
    var select = $('graph-group');
    var groups = {};
    Object.keys(api.getMergedNodes()).forEach(function (id) { groups[api.nodeGroup(id)] = true; });
    var old = select.value || 'all';
    select.innerHTML = '';
    var all = document.createElement('option'); all.value = 'all'; all.textContent = '全部分组'; select.appendChild(all);
    Object.keys(groups).sort().forEach(function (name) {
      var option = document.createElement('option'); option.value = name; option.textContent = name; select.appendChild(option);
    });
    select.value = groups[old] ? old : 'all';
    $('graph-modal').classList.remove('hidden');
    buildGraph();
  }

  function initGraph() {
    $('btn-graph').addEventListener('click', openGraph);
    $('btn-graph-close').addEventListener('click', function () { $('graph-modal').classList.add('hidden'); });
    $('graph-modal').addEventListener('click', function (event) {
      if (event.target === $('graph-modal')) $('graph-modal').classList.add('hidden');
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') $('graph-modal').classList.add('hidden');
    });
    ['graph-scope', 'graph-group'].forEach(function (id) { $(id).addEventListener('change', buildGraph); });
    $('graph-search').addEventListener('input', function () {
      clearTimeout(graphTimer);
      graphTimer = setTimeout(buildGraph, 220);
    });
  }

  /* ===== GitHub 草稿箱 ===== */
  function repoStatus(message, kind) {
    var box = $('repo-status');
    box.textContent = message;
    box.className = 'x-repo-status' + (kind ? ' ' + kind : '');
  }

  function initRepo() {
    var repo = window.EdenRepo;
    if (!repo || !$('btn-repo-save')) return;
    var tokenInput = $('repo-token');
    var saveButton = $('btn-repo-save');
    var loadButton = $('btn-repo-load');
    tokenInput.value = repo.getToken();
    if (tokenInput.value) repoStatus('本机已保存 GitHub 钥匙。可以存取草稿；它不会写进导出的内容。', 'ok');

    $('btn-repo-token').addEventListener('click', function () {
      var token = tokenInput.value.trim();
      if (!token) {
        repo.clearToken();
        repoStatus('已清除本机钥匙。');
        return;
      }
      repo.setToken(token);
      tokenInput.value = token;
      repoStatus('钥匙已保存在当前浏览器。它只会用于访问 Alnas1/Eden 的草稿分支。', 'ok');
    });

    $('btn-repo-clear').addEventListener('click', function () {
      repo.clearToken();
      tokenInput.value = '';
      repoStatus('已清除本机钥匙；GitHub 上的草稿没有删除。');
    });

    function busy(isBusy) {
      saveButton.disabled = isBusy;
      loadButton.disabled = isBusy;
    }

    saveButton.addEventListener('click', async function () {
      var token = repo.getToken() || tokenInput.value.trim();
      if (!token) { repoStatus('先粘贴 GitHub 令牌，再保存草稿。', 'error'); tokenInput.focus(); return; }
      if (isDirty() && api.saveNode() === false) return;
      busy(true);
      repoStatus('正在把完整草稿送到 GitHub 的 editor-drafts 分支……');
      try {
        var result = await repo.saveDraft({ token: token, content: JSON.stringify(api.getCustom(), null, 2) });
        repoStatus('已存到 GitHub：' + result.branch + ' / ' + result.path + '。提交号 ' + String(result.commitSha || '').slice(0, 8) + '。没有动正式游戏主线。', 'ok');
      } catch (error) {
        repoStatus(error.message || '保存失败，请稍后重试。', 'error');
      } finally { busy(false); }
    });

    loadButton.addEventListener('click', async function () {
      var token = repo.getToken() || tokenInput.value.trim();
      if (!token) { repoStatus('先粘贴 GitHub 令牌，再读回草稿。', 'error'); tokenInput.focus(); return; }
      if (isDirty() && api.saveNode() === false) return;
      if (!window.confirm('从 GitHub 读回会覆盖本机的同名内容，本机额外新建的内容会保留。继续吗？')) return;
      busy(true);
      repoStatus('正在读取 GitHub 草稿……');
      try {
        var result = await repo.loadDraft({ token: token });
        if (!result.exists) {
          repoStatus('GitHub 草稿箱里还没有 drafts/miu-current.json。先保存一次吧。');
          return;
        }
        JSON.parse(result.content);
        $('f-import').value = result.content;
        if (api.importAll()) {
          renderGlobalWishes();
          repoStatus('已读回并合并 GitHub 草稿。建议检查剧情列表和发布前检查结果。', 'ok');
        } else {
          repoStatus('读回没有完成；本机草稿保持不变或仍停在导入确认处。', 'error');
        }
      } catch (error) {
        repoStatus(error.message || '读回失败，请检查令牌、网络和草稿 JSON。', 'error');
      } finally { busy(false); }
    });
  }

  function init() {
    api = window.EdenDev;
    if (!api) return;
    document.addEventListener('eden:node-selected', function () {
      mountNextCondition();
      mountChoiceConditions();
      renderNodeWishes();
      refreshDirty();
    });
    document.addEventListener('eden:node-saved', function () { refreshDirty(); });
    var list = $('choice-list');
    if (list && window.MutationObserver) {
      var observer = new MutationObserver(function () { mountChoiceConditions(); updateDirty(); });
      observer.observe(list, { childList: true });
    }
    formNode().addEventListener('input', updateDirty);
    formNode().addEventListener('change', updateDirty);
    window.addEventListener('beforeunload', function (event) {
      if (!isDirty()) return;
      event.preventDefault();
      event.returnValue = '';
    });
    $('btn-preview').addEventListener('click', previewCurrent);
    renderGlobalWishes();
    initGraph();
    if (api.getCurrentId()) {
      mountNextCondition(); mountChoiceConditions(); renderNodeWishes();
    }
    refreshDirty();
    window.EdenDevExtras = { isDirty: isDirty, confirmLeave: confirmLeave, refreshDirty: refreshDirty, buildGraph: buildGraph };
    initRepo();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
