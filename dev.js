/* EDEN 内容工作台 v4
   剧情编辑草稿仍使用 eden-content-v1；工作台主题单独保存，不进入游戏数据。 */
(function () {
  'use strict';

  var CUSTOM_KEY = 'eden-content-v1';
  var CUSTOM_BACKUP_KEY = 'eden-content-backup-v1';
  var THEME_KEY = 'eden-editor-theme-v1';
  var BASE = window.EDEN_DATA || { nodes: {}, items: {}, collect: {}, worlds: {} };
  var custom = loadCustom();
  var currentId = null;
  var toastTimer = null;
  var $ = function (id) { return document.getElementById(id); };

  function clone(value) {
    if (value === undefined || value === null) return value;
    return JSON.parse(JSON.stringify(value));
  }

  /* v25：内置剧情也允许改「内部编号」。
     改名表存在草稿的 renames.nodes（旧编号 → 新编号），游戏端 app.js 启动时读同一张表，
     把节点键、next/choices.to/to 里的引用、起始节点一起改成新编号。 */
  var RENAMES = (custom.renames && custom.renames.nodes && typeof custom.renames.nodes === 'object') ? custom.renames.nodes : {};
  custom.renames = custom.renames || {};
  custom.renames.nodes = RENAMES;

  function remapId(id) { return RENAMES[id] || id; }

  function rewriteNodeRefs(nodes) {
    Object.keys(nodes || {}).forEach(function (id) {
      var node = nodes[id];
      if (!node || typeof node !== 'object') return;
      if (typeof node.next === 'string') node.next = remapId(node.next);
      (Array.isArray(node.choices) ? node.choices : []).forEach(function (choice) {
        if (choice && typeof choice.to === 'string') choice.to = remapId(choice.to);
      });
      if (node.to && typeof node.to === 'object') {
        Object.keys(node.to).forEach(function (phase) {
          if (typeof node.to[phase] === 'string') node.to[phase] = remapId(node.to[phase]);
        });
      }
    });
  }

  /* 把改名表应用到工作副本（data.js 的内存版），让列表、下拉框里都是新编号 */
  function applyRenames() {
    Object.keys(RENAMES).forEach(function (from) {
      var to = RENAMES[from];
      if (!to || from === to) return;
      if (BASE.nodes && BASE.nodes[from]) {
        if (!BASE.nodes[to]) BASE.nodes[to] = BASE.nodes[from];
        delete BASE.nodes[from];
      }
      if (custom.nodes && custom.nodes[from]) {
        if (!custom.nodes[to]) custom.nodes[to] = custom.nodes[from];
        delete custom.nodes[from];
      }
    });
    rewriteNodeRefs(BASE.nodes);
    rewriteNodeRefs(custom.nodes);
    if (BASE.start) BASE.start = remapId(BASE.start);
    if (BASE.returnStart) BASE.returnStart = remapId(BASE.returnStart);
  }
  applyRenames();

  function loadCustom() {
    var keys = [CUSTOM_KEY, CUSTOM_BACKUP_KEY];
    for (var i = 0; i < keys.length; i++) {
      try {
        var value = JSON.parse(localStorage.getItem(keys[i]) || 'null');
        if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
        value.nodes = value.nodes && typeof value.nodes === 'object' && !Array.isArray(value.nodes) ? value.nodes : {};
        value.items = value.items && typeof value.items === 'object' && !Array.isArray(value.items) ? value.items : {};
        value.collect = value.collect && typeof value.collect === 'object' && !Array.isArray(value.collect) ? value.collect : {};
        value.worlds = value.worlds && typeof value.worlds === 'object' && !Array.isArray(value.worlds) ? value.worlds : {};
        return value;
      } catch (e) { /* 尝试下一份备份 */ }
    }
    return { nodes: {}, items: {}, collect: {}, worlds: {} };
  }

  function persist() {
    try {
      var serialized = JSON.stringify(custom);
      var previous = localStorage.getItem(CUSTOM_KEY);
      if (previous) {
        try {
          var parsed = JSON.parse(previous);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) localStorage.setItem(CUSTOM_BACKUP_KEY, previous);
        } catch (e) { /* 损坏的上一版不值得备份 */ }
      }
      localStorage.setItem(CUSTOM_KEY, serialized);
      return true;
    } catch (e) {
      say('保存失败：浏览器可能没有足够的储存空间。请先导出草稿备份。', true);
      return false;
    }
  }

  function say(message, isError) {
    var box = $('status');
    if (!box) return;
    box.textContent = message;
    box.style.background = isError ? '#8d3838' : '#263b34';
    box.classList.add('show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { box.classList.remove('show'); }, 3200);
  }

  function lines(value) {
    return String(value || '').split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean);
  }

  function splitNames(value) {
    return lines(String(value || '').replace(/，/g, ',').replace(/,/g, '\n'));
  }

  function allIds() {
    var ids = Object.keys(BASE.nodes || {});
    Object.keys(custom.nodes || {}).forEach(function (id) {
      if (ids.indexOf(id) < 0) ids.push(id);
    });
    return ids;
  }

  function nodeOf(id) { return (custom.nodes && custom.nodes[id]) || (BASE.nodes && BASE.nodes[id]) || null; }

  function nodeGroup(id) {
    if (custom.nodes[id] && !BASE.nodes[id]) return '自建剧情';
    if (/^o\d/i.test(id) || /^d/i.test(id)) return '开场'; /* v26：新开场节点是 d 系列 */
    if (/^n\d/i.test(id)) return '第一章';
    if (/^c\d/i.test(id)) return '第二章';
    if (/^u/i.test(id)) return '脐带切片';
    if (/^g/i.test(id)) return '温室切片';
    return '其他剧情';
  }

  function nodeLabel(id) {
    var node = nodeOf(id) || {};
    var preview = node.speaker || (Array.isArray(node.text) ? node.text[0] : '') || '';
    preview = String(preview).replace(/^\*灰：/, '').slice(0, 34);
    return id + (preview ? ' · ' + preview : '');
  }

  function buildNodeSelect(select, selected, blankLabel) {
    select.innerHTML = '';
    var blank = document.createElement('option');
    blank.value = '';
    blank.textContent = blankLabel || '不指定';
    select.appendChild(blank);
    var ids = allIds();
    ids.forEach(function (id) {
      var option = document.createElement('option');
      option.value = id;
      option.textContent = nodeLabel(id);
      select.appendChild(option);
    });
    if (selected && ids.indexOf(selected) < 0) {
      var missing = document.createElement('option');
      missing.value = selected;
      missing.textContent = selected + ' · 当前编号不在列表中';
      select.appendChild(missing);
    }
    select.value = selected || '';
  }

  function renderGroupOptions() {
    var select = $('node-group');
    var groups = ['开场', '第一章', '第二章', '脐带切片', '温室切片', '自建剧情', '其他剧情'];
    select.innerHTML = '';
    var all = document.createElement('option');
    all.value = 'all'; all.textContent = '全部剧情'; select.appendChild(all);
    groups.forEach(function (name) {
      var option = document.createElement('option');
      option.value = name; option.textContent = name; select.appendChild(option);
    });
  }

  function renderNodeList() {
    var box = $('node-list');
    var search = ($('node-search').value || '').trim().toLowerCase();
    var group = $('node-group').value || 'all';
    box.innerHTML = '';
    var ids = allIds();
    var grouped = {};
    ids.forEach(function (id) {
      var node = nodeOf(id) || {};
      var preview = [id, node.speaker || '', (node.text || []).join(' ')].join(' ').toLowerCase();
      var name = nodeGroup(id);
      if (group !== 'all' && name !== group) return;
      if (search && preview.indexOf(search) < 0) return;
      if (!grouped[name]) grouped[name] = [];
      grouped[name].push(id);
    });
    var order = ['开场', '第一章', '第二章', '脐带切片', '温室切片', '自建剧情', '其他剧情'];
    var shown = 0;
    order.forEach(function (name) {
      if (!grouped[name] || !grouped[name].length) return;
      var heading = document.createElement('div');
      heading.className = 'node-group-title';
      heading.textContent = name;
      box.appendChild(heading);
      grouped[name].forEach(function (id) {
        shown++;
        var node = nodeOf(id) || {};
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'node-row' + (id === currentId ? ' selected' : '');
        var top = document.createElement('span'); top.className = 'node-row-top';
        var idEl = document.createElement('span'); idEl.className = 'node-id'; idEl.textContent = id;
        var origin = document.createElement('span'); origin.className = 'node-origin';
        origin.textContent = custom.nodes[id] ? '本机草稿' : '游戏原有';
        top.appendChild(idEl); top.appendChild(origin);
        var preview = document.createElement('span'); preview.className = 'node-preview';
        var text = (node.text || []).join(' ');
        preview.textContent = node.speaker ? node.speaker + (text ? ' · ' + text : '') : (text || '（暂无正文）');
        row.appendChild(top); row.appendChild(preview);
        row.addEventListener('click', function () { selectNode(id); });
        box.appendChild(row);
      });
    });
    $('node-count').textContent = '显示 ' + shown + ' / 共 ' + ids.length + ' 段剧情';
    if (!shown) {
      var empty = document.createElement('div');
      empty.className = 'muted'; empty.style.cssText = 'padding:18px 8px;font-size:12px;line-height:1.7';
      empty.textContent = '没有找到符合条件的剧情。试试换个关键词，或选择「全部剧情」。';
      box.appendChild(empty);
    }
  }

  function addChoiceRow(choice) {
    choice = choice || {};
    var list = $('choice-list');
    var card = document.createElement('div'); card.className = 'choice-card';
    var head = document.createElement('div'); head.className = 'choice-card-head';
    var title = document.createElement('span'); title.textContent = '玩家选项';
    var remove = document.createElement('button'); remove.type = 'button'; remove.className = 'button danger small'; remove.textContent = '移除';
    remove.addEventListener('click', function () { card.remove(); renumberChoices(); });
    head.appendChild(title); head.appendChild(remove);
    var grid = document.createElement('div'); grid.className = 'choice-grid';
    var textWrap = document.createElement('label'); textWrap.className = 'field';
    var textLabel = document.createElement('span'); textLabel.textContent = '玩家看到的话';
    var text = document.createElement('textarea'); text.className = 'choice-text'; text.rows = 2; text.placeholder = '例如：接受这份工作'; text.value = choice.t || '';
    textWrap.appendChild(textLabel); textWrap.appendChild(text);
    var targetWrap = document.createElement('label'); targetWrap.className = 'field';
    var targetLabel = document.createElement('span'); targetLabel.textContent = '选择后去哪里';
    var target = document.createElement('select'); target.className = 'choice-target';
    buildNodeSelect(target, choice.to || '', '请选择后续剧情');
    targetWrap.appendChild(targetLabel); targetWrap.appendChild(target);
    /* v26：选项可额外给/扣时间（即时结算；切片里会列进回舰小票） */
    var dtWrap = document.createElement('label'); dtWrap.className = 'field';
    var dtLabel = document.createElement('span'); dtLabel.textContent = '额外获得时间（天，可负，留空=不加不减）';
    var dt = document.createElement('input'); dt.className = 'choice-dt'; dt.type = 'number'; dt.step = 'any';
    dt.placeholder = '例如 2 或 -1.5'; dt.value = (typeof choice.dt === 'number' && isFinite(choice.dt)) ? choice.dt : '';
    dtWrap.appendChild(dtLabel); dtWrap.appendChild(dt);
    grid.appendChild(textWrap); grid.appendChild(targetWrap); grid.appendChild(dtWrap);
    var details = document.createElement('details');
    var summary = document.createElement('summary'); summary.textContent = '特殊条件（可不填）';
    var needWrap = document.createElement('label'); needWrap.className = 'field choice-need';
    var needLabel = document.createElement('span'); needLabel.textContent = '满足什么条件才能看到这个选项';
    var need = document.createElement('input'); need.className = 'choice-need-value'; need.placeholder = '例如：身份=摆渡人'; need.value = choice.need || '';
    needWrap.appendChild(needLabel); needWrap.appendChild(need);
    details.appendChild(summary); details.appendChild(needWrap);
    card.appendChild(head); card.appendChild(grid); card.appendChild(details);
    list.appendChild(card);
    renumberChoices();
  }

  function renumberChoices() {
    Array.prototype.forEach.call($('choice-list').querySelectorAll('.choice-card'), function (card, index) {
      var label = card.querySelector('.choice-card-head span');
      if (label) label.textContent = '选项 ' + (index + 1);
    });
  }

  function textForEditor(textLines) {
    return (textLines || []).map(function (line) {
      return String(line).replace(/^\*灰：/, '> ');
    }).join('\n');
  }

  function textForGame(value) {
    return lines(value).map(function (line) {
      var quote = line.match(/^>\s?(.*)$/);
      if (quote) return '*灰：' + quote[1];
      return line;
    });
  }

  function escapePreviewText(value) {
    return String(value).replace(/[&<>\"]/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[character];
    });
  }

  function formatPreviewInline(value) {
    var source = String(value == null ? '' : value);
    var token = /(\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|`[^`\n]+?`|\*[^*\n]+?\*)/g;
    var output = '', last = 0, match;
    while ((match = token.exec(source))) {
      output += escapePreviewText(source.slice(last, match.index));
      var part = match[0];
      if (part.slice(0, 2) === '**') output += '<strong>' + escapePreviewText(part.slice(2, -2)) + '</strong>';
      else if (part.slice(0, 2) === '~~') output += '<del>' + escapePreviewText(part.slice(2, -2)) + '</del>';
      else if (part.charAt(0) === '`') output += '<code>' + escapePreviewText(part.slice(1, -1)) + '</code>';
      else output += '<em>' + escapePreviewText(part.slice(1, -1)) + '</em>';
      last = match.index + part.length;
    }
    output += escapePreviewText(source.slice(last));
    return output;
  }

  function updateTextPreview() {
    var preview = $('text-preview');
    var value = $('f_text').value || '';
    preview.innerHTML = '';
    var rows = value.split(/\r?\n/);
    if (!rows.some(function (row) { return row.trim(); })) {
      preview.textContent = '输入正文后，这里会显示普通文字、灰色旁白和格式效果。';
      return;
    }
    rows.forEach(function (row) {
      if (!row.trim()) return;
      var line = document.createElement('div');
      var quote = row.match(/^\s*>\s?(.*)$/) || row.match(/^\*灰：(.*)$/);
      if (quote) {
        line.className = 'preview-gray';
        line.innerHTML = formatPreviewInline(quote[1]);
      } else {
        line.innerHTML = formatPreviewInline(row);
      }
      preview.appendChild(line);
    });
  }

  function wrapMarkdown(before, after, placeholder) {
    var area = $('f_text');
    var value = area.value;
    var start = area.selectionStart == null ? value.length : area.selectionStart;
    var end = area.selectionEnd == null ? start : area.selectionEnd;
    var selected = value.slice(start, end) || placeholder;
    area.value = value.slice(0, start) + before + selected + after + value.slice(end);
    var selectionStart = start + before.length;
    area.focus();
    area.setSelectionRange(selectionStart, selectionStart + selected.length);
    updateTextPreview();
  }

  function insertGrayQuote() {
    var area = $('f_text');
    var value = area.value;
    var start = area.selectionStart || 0;
    var end = area.selectionEnd || start;
    var lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    var lineEnd = value.indexOf('\n', end);
    if (lineEnd < 0) lineEnd = value.length;
    var selected = value.slice(lineStart, lineEnd);
    var changed = selected.split('\n').map(function (line) {
      if (!line.trim() || /^\s*>/.test(line)) return line;
      return '> ' + line;
    }).join('\n');
    if (!changed && lineStart === lineEnd) changed = '> ';
    area.value = value.slice(0, lineStart) + changed + value.slice(lineEnd);
    var caret = lineStart + changed.length;
    area.focus();
    area.setSelectionRange(caret, caret);
    updateTextPreview();
  }

  function selectNode(id) {
    currentId = id;
    var node = nodeOf(id) || {};
    $('editor-empty').classList.add('hidden');
    $('node-form').classList.remove('hidden');
    $('f_id').value = id;
    $('f_speaker').value = node.speaker || '';
    $('f_text').value = textForEditor(node.text || []);
    updateTextPreview();
    $('f_days').value = typeof node.days === 'number' ? node.days : '';
    $('f_status').value = node.status || '';
    $('f_gain').value = (node.gain || []).join('\n');
    $('f_unlock').value = (node.unlock || []).join('\n');
    buildNodeSelect($('f_next'), node.next || '', '不自动跳转');
    $('f_enter').value = node.enter || '';
    $('f_world').value = node.world || '';
    $('f_stay').value = typeof node.stay === 'number' ? node.stay : '';
    $('f_end').value = node.end ? (node.endnote || 'end') : '';
    $('f_flags').value = Object.keys(node.flags || {}).map(function (key) { return key + '=' + node.flags[key]; }).join('\n');
    $('f_dispatch').value = (node.dispatch === 'phase' && node.to)
      ? Object.keys(node.to).map(function (key) { return key + ':' + node.to[key]; }).join('\n')
      : '';
    $('choice-list').innerHTML = '';
    (node.choices || []).forEach(addChoiceRow);
    $('node-origin-label').textContent = custom.nodes[id] ? '本机草稿' : '游戏原有内容';
    $('btn-delete').disabled = !custom.nodes[id];
    renderNodeList();
  }

  function parsePairs(value, separator) {
    var result = {};
    lines(String(value || '').replace(/[；;]/g, '\n')).forEach(function (line) {
      var index = line.indexOf(separator);
      if (index < 1) return;
      var key = line.slice(0, index).trim();
      var val = line.slice(index + separator.length).trim();
      if (key && val) result[key] = val;
    });
    return result;
  }

  /* v25：把一段剧情从旧编号改成新编号（内置、自建都行），顺手改掉指向它的引用 */
  function renameNode(oldId, newId) {
    if (!newId) { say('内部编号不能为空。', true); return false; }
    if (/^»/.test(newId)) { say('内部编号不能以 » 开头——那是日志留痕的专用记号。', true); return false; }
    var taken = allIds().filter(function (id) { return id !== oldId; });
    if (taken.indexOf(newId) >= 0) { say('已经有剧情在用编号「' + newId + '」了，换一个吧。', true); return false; }
    if (BASE.nodes && BASE.nodes[oldId]) {
      if (!BASE.nodes[newId]) BASE.nodes[newId] = BASE.nodes[oldId];
      delete BASE.nodes[oldId];
    }
    if (custom.nodes[oldId]) {
      if (!custom.nodes[newId]) custom.nodes[newId] = custom.nodes[oldId];
      delete custom.nodes[oldId];
    }
    RENAMES[oldId] = newId;
    Object.keys(RENAMES).forEach(function (from) {
      if (from !== oldId && RENAMES[from] === oldId) RENAMES[from] = newId;
    });
    rewriteNodeRefs(BASE.nodes);
    rewriteNodeRefs(custom.nodes);
    if (BASE.start === oldId) BASE.start = newId; else if (BASE.start) BASE.start = remapId(BASE.start);
    if (BASE.returnStart === oldId) BASE.returnStart = newId; else if (BASE.returnStart) BASE.returnStart = remapId(BASE.returnStart);
    currentId = newId;
    return true;
  }

  function saveNode() {
    var id = $('f_id').value.trim();
    if (!id) return say('请先新建一段剧情。', true);
    var fromId = currentId && currentId !== id ? currentId : null;
    var old = nodeOf(fromId || id);
    var node = old ? clone(old) : {};
    node.speaker = $('f_speaker').value.trim();
    if (!node.speaker) delete node.speaker;
    node.text = textForGame($('f_text').value);

    var choices = [];
    var invalidChoice = false;
    Array.prototype.forEach.call($('choice-list').querySelectorAll('.choice-card'), function (card) {
      var t = card.querySelector('.choice-text').value.trim();
      var to = card.querySelector('.choice-target').value.trim();
      var need = card.querySelector('.choice-need-value').value.trim();
      var dtRaw = card.querySelector('.choice-dt').value.trim();
      if (!t && !to) return;
      if (!t || !to) { invalidChoice = true; return; }
      var oldChoice = ((old && old.choices) || []).filter(function (item) { return item.t === t && item.to === to; })[0];
      var choice = oldChoice ? clone(oldChoice) : {};
      choice.t = t; choice.to = to;
      if (need) choice.need = need; else delete choice.need;
      if (dtRaw !== '' && !isNaN(Number(dtRaw))) choice.dt = Number(dtRaw); else delete choice.dt;
      choices.push(choice);
    });
    if (invalidChoice) return say('有一个选项还没写完整：请同时填写选项文字和后续剧情。', true);
    if (choices.length) node.choices = choices; else delete node.choices;

    var next = $('f_next').value.trim();
    if (next) node.next = next; else delete node.next;
    var days = $('f_days').value.trim();
    if (days !== '' && !isNaN(Number(days))) node.days = Number(days); else if (days === '') delete node.days;
    var status = $('f_status').value.trim();
    if (status) node.status = status; else delete node.status;
    var gain = splitNames($('f_gain').value);
    if (gain.length) node.gain = gain; else delete node.gain;
    var unlock = splitNames($('f_unlock').value);
    if (unlock.length) node.unlock = unlock; else delete node.unlock;

    var enter = $('f_enter').value.trim();
    if (enter) node.enter = enter; else delete node.enter;
    var world = $('f_world').value.trim();
    if (world) node.world = world; else delete node.world;
    var stay = $('f_stay').value.trim();
    if (stay !== '' && !isNaN(Number(stay))) node.stay = Number(stay); else if (stay === '') delete node.stay;
    var end = $('f_end').value.trim();
    if (end) { node.end = 1; node.endnote = end === 'end' ? '' : end; }
    else { delete node.end; delete node.endnote; }
    var flags = parsePairs($('f_flags').value.replace(/，/g, ','), '=');
    if (Object.keys(flags).length) node.flags = flags; else delete node.flags;
    var dispatch = parsePairs($('f_dispatch').value, ':');
    if (Object.keys(dispatch).length) { node.dispatch = 'phase'; node.to = dispatch; }
    else if (node.dispatch === 'phase') { delete node.dispatch; delete node.to; }

    if (!node.text.length && !choices.length && !node.next) return say('至少写一段正文、一个选项，或指定后续剧情。', true);
    if (fromId) {
      if (!renameNode(fromId, id)) return;
    }
    custom.nodes[id] = node;
    rewriteNodeRefs(custom.nodes);
    if (!persist()) return;
    renderNodeList();
    $('node-origin-label').textContent = '本机草稿';
    $('btn-delete').disabled = false;
    say('已保存到这台设备：' + id + '。记得导出后再交给 AI 出版。');
  }

  function newNode() {
    var i = 1;
    while (allIds().indexOf('u' + i) >= 0) i++;
    var id = 'u' + i;
    custom.nodes[id] = { text: [] };
    persist();
    renderGroupOptions();
    selectNode(id);
    $('f_speaker').focus();
    say('新建了一段剧情。写好内容后，点击「保存这段剧情」。');
  }

  function deleteNode() {
    if (!currentId || !custom.nodes[currentId]) return say('游戏原有剧情不能在这里删除。', true);
    if (!window.confirm('确定删除这段自建剧情「' + currentId + '」吗？已经指向它的选项不会自动修改。')) return;
    delete custom.nodes[currentId];
    if (!persist()) return;
    var ids = allIds();
    currentId = null;
    renderGroupOptions();
    renderNodeList();
    if (ids.length) selectNode(ids[0]);
    else { $('node-form').classList.add('hidden'); $('editor-empty').classList.remove('hidden'); }
    say('已删除这段自建剧情。请检查有没有其他剧情还指向它。');
  }

  function mergeMaps(baseMap, customMap) {
    var merged = {};
    Object.keys(baseMap || {}).forEach(function (key) { merged[key] = clone(baseMap[key]); });
    Object.keys(customMap || {}).forEach(function (key) {
      var old = merged[key] && typeof merged[key] === 'object' ? merged[key] : {};
      var add = customMap[key] && typeof customMap[key] === 'object' ? customMap[key] : {};
      merged[key] = Object.assign({}, old, clone(add));
    });
    return merged;
  }

  function buildEntryCard(key, value, type, isBase) {
    value = value || {};
    var card = document.createElement('div'); card.className = 'entry-card';
    card.dataset.key = key || '';
    card.dataset.base = isBase ? '1' : '0';
    var nameWrap = document.createElement('label'); nameWrap.className = 'field entry-name';
    var badge = document.createElement('span'); badge.className = 'entry-badge'; badge.textContent = key ? (isBase ? '游戏原有' : '本机自建') : '新条目';
    var name = document.createElement('input'); name.className = 'entry-key'; name.value = key || ''; name.placeholder = type === 'items' ? '物品名称' : '收藏品名称';
    if (key) name.readOnly = true;
    nameWrap.appendChild(badge); nameWrap.appendChild(name);
    /* v25：内置条目的内部「键」不动（存档里引用的就是它），但可以另设一个显示名 */
    var displayWrap = null;
    if (isBase && key) {
      displayWrap = document.createElement('div'); displayWrap.className = 'field entry-display-field';
      var displayLabel = document.createElement('span'); displayLabel.textContent = '显示名称（游戏里看到的名字）';
      var display = document.createElement('input'); display.className = 'entry-display'; display.value = value.name || ''; display.placeholder = '留空就显示内部名：' + key;
      displayWrap.appendChild(displayLabel); displayWrap.appendChild(display);
      nameWrap.appendChild(displayWrap);
    }
    var iconWrap = document.createElement('label'); iconWrap.className = 'field';
    var iconLabel = document.createElement('span'); iconLabel.textContent = '图标';
    var icon = document.createElement('input'); icon.className = 'entry-icon'; icon.value = value.icon || '📦'; icon.maxLength = 8; icon.placeholder = '📦';
    iconWrap.appendChild(iconLabel); iconWrap.appendChild(icon);
    var descWrap = document.createElement('label'); descWrap.className = 'field entry-desc';
    var descLabel = document.createElement('span'); descLabel.textContent = '说明';
    var desc = document.createElement('textarea'); desc.className = 'entry-desc-value'; desc.value = value.desc || ''; desc.rows = 2; desc.placeholder = '写一两句说明';
    descWrap.appendChild(descLabel); descWrap.appendChild(desc);
    /* v26：物品多了「伊甸收购价」——背包里的东西回舰结算时才卖（收藏品页签已删，只给 items 用） */
    if (type === 'items') {
      var sellWrap = document.createElement('label'); sellWrap.className = 'field';
      var sellLabel = document.createElement('span'); sellLabel.textContent = '伊甸收购价（天，留空=伊甸不收）';
      var sell = document.createElement('input'); sell.className = 'entry-sell'; sell.type = 'number'; sell.step = 'any';
      sell.placeholder = '例如 0.5'; sell.value = (typeof value.sell === 'number' && isFinite(value.sell)) ? value.sell : '';
      sellWrap.appendChild(sellLabel); sellWrap.appendChild(sell);
    }
    var remove = document.createElement('button'); remove.type = 'button'; remove.className = 'button danger small entry-delete'; remove.textContent = '移除';
    remove.disabled = !!(isBase && key);
    remove.title = remove.disabled ? '游戏原有条目暂不支持删除' : '移除这条自建内容';
    remove.addEventListener('click', function () { card.remove(); applyEntryFilter(type); });
    card.appendChild(nameWrap);
    card.appendChild(iconWrap); if (type === 'items') card.appendChild(sellWrap); card.appendChild(descWrap); card.appendChild(remove);
    return card;
  }

  function showFilterEmpty(container, visible, message) {
    var previous = container.querySelector('.filter-empty');
    if (previous) previous.remove();
    if (visible === 0) {
      var empty = document.createElement('div');
      empty.className = 'filter-empty';
      empty.textContent = message || '没有找到符合条件的内容。试试换个关键词或筛选范围。';
      container.appendChild(empty);
    }
  }

  function applyEntryFilter(type) {
    var prefix = type === 'items' ? 'items' : 'collect';
    var list = $(prefix + '-list');
    var query = ($(prefix + '-search').value || '').trim().toLowerCase();
    var filter = $(prefix + '-filter').value || 'all';
    var all = list.querySelectorAll('.entry-card');
    var visible = 0;
    Array.prototype.forEach.call(all, function (card) {
      var name = card.querySelector('.entry-key').value || '';
      var icon = card.querySelector('.entry-icon').value || '';
      var desc = card.querySelector('.entry-desc-value').value || '';
      var display = card.querySelector('.entry-display');
      var text = (name + ' ' + icon + ' ' + desc + ' ' + (display ? display.value : '')).toLowerCase();
      var originOK = filter === 'all' || (filter === 'base' && card.dataset.base === '1') || (filter === 'custom' && card.dataset.base !== '1');
      var match = (!query || text.indexOf(query) >= 0) && originOK;
      card.classList.toggle('filtered-out', !match);
      if (match) visible++;
    });
    $(prefix + '-count').textContent = '显示 ' + visible + ' / 共 ' + all.length + ' 项';
    showFilterEmpty(list, visible, '没有找到符合条件的内容。试试换个关键词，或把范围改成「全部」。');
  }

  function renderEntries() {
    var itemMap = mergeMaps(BASE.items || {}, custom.items || {});
    var collectMap = mergeMaps(BASE.collect || {}, custom.collect || {});
    $('items-list').innerHTML = '';
    $('collect-list').innerHTML = '';
    Object.keys(itemMap).forEach(function (key) { $('items-list').appendChild(buildEntryCard(key, itemMap[key], 'items', !!(BASE.items && BASE.items[key]))); });
    Object.keys(collectMap).forEach(function (key) { $('collect-list').appendChild(buildEntryCard(key, collectMap[key], 'collect', !!(BASE.collect && BASE.collect[key]))); });
    if (!Object.keys(itemMap).length) $('items-list').appendChild(buildEntryCard('', {}, 'items', false));
    if (!Object.keys(collectMap).length) $('collect-list').appendChild(buildEntryCard('', {}, 'collect', false));
    applyEntryFilter('items');
    applyEntryFilter('collect');
  }

  function addEntry(type) {
    var prefix = type === 'items' ? 'items' : 'collect';
    var container = $(prefix + '-list');
    $(prefix + '-search').value = '';
    $(prefix + '-filter').value = 'all';
    container.appendChild(buildEntryCard('', {}, type, false));
    applyEntryFilter(type);
    var last = container.lastElementChild;
    var input = last && last.querySelector('.entry-key');
    if (input) input.focus();
  }

  function saveEntryGroup(containerId, type) {
    var result = {};
    var duplicate = false;
    Array.prototype.forEach.call($(containerId).querySelectorAll('.entry-card'), function (card) {
      var key = card.querySelector('.entry-key').value.trim();
      if (!key) return;
      if (result[key]) { duplicate = true; return; }
      result[key] = {
        icon: card.querySelector('.entry-icon').value.trim() || '📦',
        desc: card.querySelector('.entry-desc-value').value.trim()
      };
      var display = card.querySelector('.entry-display');
      var displayName = display ? display.value.trim() : '';
      if (displayName && displayName !== key) result[key].name = displayName;
      if (type === 'items') {
        var sellInput = card.querySelector('.entry-sell');
        var sellRaw = sellInput ? sellInput.value.trim() : '';
        if (sellRaw !== '' && !isNaN(Number(sellRaw))) result[key].sell = Number(sellRaw);
      }
    });
    if (duplicate) return false;
    custom[type] = result;
    return true;
  }

  function saveEntries() {
    if (!saveEntryGroup('items-list', 'items') || !saveEntryGroup('collect-list', 'collect')) return say('有重名的物品或收藏品，请检查后再保存。', true);
    if (!persist()) return;
    renderEntries();
    say('物品与收藏已保存到本机草稿。');
  }

  function createWorldPhaseRow(name, range) {
    range = range || [];
    var row = document.createElement('div'); row.className = 'mini-row phase-row';
    var phase = document.createElement('input'); phase.className = 'phase-name'; phase.placeholder = '阶段名称'; phase.value = name || '';
    var min = document.createElement('input'); min.className = 'phase-min'; min.type = 'number'; min.placeholder = '最少天'; min.value = range[0] !== undefined ? range[0] : '';
    var max = document.createElement('input'); max.className = 'phase-max'; max.type = 'number'; max.placeholder = '最多天'; max.value = range[1] !== undefined ? range[1] : '';
    var remove = document.createElement('button'); remove.type = 'button'; remove.className = 'button danger small'; remove.textContent = '×'; remove.title = '移除阶段';
    remove.addEventListener('click', function () { row.remove(); });
    row.appendChild(phase); row.appendChild(min); row.appendChild(max); row.appendChild(remove);
    return row;
  }

  function createWorldThemeRow(variable, value) {
    var row = document.createElement('div'); row.className = 'mini-row theme-row';
    var key = document.createElement('input'); key.className = 'theme-key'; key.placeholder = '--bg'; key.value = variable || '';
    var val = document.createElement('input'); val.className = 'theme-value'; val.placeholder = '#d3d2ba'; val.value = value || '';
    var remove = document.createElement('button'); remove.type = 'button'; remove.className = 'button danger small'; remove.textContent = '×'; remove.title = '移除颜色';
    remove.addEventListener('click', function () { row.remove(); });
    row.appendChild(key); row.appendChild(val); row.appendChild(remove);
    return row;
  }

  function buildWorldCard(name, world, isNew) {
    world = world || {};
    var card = document.createElement('article'); card.className = 'world-card';
    card.dataset.originalName = isNew ? '' : name;
    card.dataset.isNew = isNew ? '1' : '0';
    var head = document.createElement('div'); head.className = 'world-head';
    var titleBox = document.createElement('div');
    var title = document.createElement('h3'); title.textContent = isNew ? '新世界' : name;
    var sub = document.createElement('div'); sub.className = 'world-sub'; sub.textContent = isNew ? '填写名称后保存' : (BASE.worlds && BASE.worlds[name] ? '游戏原有世界 · 显示名称可改' : '本机新增世界');
    titleBox.appendChild(title); titleBox.appendChild(sub);
    var nameField = document.createElement('input'); nameField.className = 'world-name'; nameField.value = name || ''; nameField.placeholder = '世界名称'; nameField.style.maxWidth = '220px';
    nameField.readOnly = !!(!isNew && BASE.worlds && BASE.worlds[name]);
    nameField.addEventListener('input', function () { title.textContent = nameField.value || '新世界'; });
    var headActions = document.createElement('div'); headActions.className = 'world-card-head-actions';
    var toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'button secondary small'; toggle.textContent = isNew ? '收起设置' : '展开设置';
    var removeWorld = document.createElement('button');
    removeWorld.type = 'button';
    removeWorld.className = 'button danger small';
    removeWorld.textContent = '移除';
    var isBuiltInWorld = !!(!isNew && BASE.worlds && BASE.worlds[name]);
    removeWorld.disabled = isBuiltInWorld;
    removeWorld.title = isBuiltInWorld ? '游戏原有世界暂不支持删除' : '移除这条自建世界';
    removeWorld.addEventListener('click', function () { card.remove(); applyWorldFilters(); });
    headActions.appendChild(toggle); headActions.appendChild(removeWorld);
    head.appendChild(titleBox); head.appendChild(nameField); head.appendChild(headActions);

    var infoGrid = document.createElement('div'); infoGrid.className = 'field-grid';
    function worldField(labelText, className, value, placeholder) {
      var label = document.createElement('label'); label.className = 'field';
      var span = document.createElement('span'); span.textContent = labelText;
      var input = document.createElement('input'); input.className = className; input.value = value || ''; input.placeholder = placeholder || '';
      label.appendChild(span); label.appendChild(input); infoGrid.appendChild(label);
    }
    worldField('图片文件名', 'world-img', world.img || '', '例如：space.jpg');
    worldField('显示名称（游戏里看到的世界名）', 'world-label', world.label || '', '例如：脐带');
    var rate = Array.isArray(world.rate) ? world.rate : [];
    worldField('时间流速下限', 'world-rate-min', rate[0] !== undefined ? rate[0] : '', '例如：1.1');
    worldField('时间流速上限', 'world-rate-max', rate[1] !== undefined ? rate[1] : '', '例如：1.6');

    var phaseHead = document.createElement('div'); phaseHead.className = 'subhead';
    var phaseTitle = document.createElement('span'); phaseTitle.textContent = '世界阶段（每个阶段持续几天）';
    var addPhase = document.createElement('button'); addPhase.type = 'button'; addPhase.className = 'button secondary small'; addPhase.textContent = '＋ 阶段';
    var phaseList = document.createElement('div'); phaseList.className = 'world-phase-list';
    Object.keys(world.phases || {}).forEach(function (key) { phaseList.appendChild(createWorldPhaseRow(key, world.phases[key])); });
    addPhase.addEventListener('click', function () { phaseList.appendChild(createWorldPhaseRow('', [])); });
    phaseHead.appendChild(phaseTitle); phaseHead.appendChild(addPhase);

    var themeHead = document.createElement('div'); themeHead.className = 'subhead';
    var themeTitle = document.createElement('span'); themeTitle.textContent = '这个世界的界面配色（CSS 颜色变量）';
    var addTheme = document.createElement('button'); addTheme.type = 'button'; addTheme.className = 'button secondary small'; addTheme.textContent = '＋ 颜色';
    var themeList = document.createElement('div'); themeList.className = 'world-theme-list';
    Object.keys(world.theme || {}).forEach(function (key) { themeList.appendChild(createWorldThemeRow(key, world.theme[key])); });
    addTheme.addEventListener('click', function () { themeList.appendChild(createWorldThemeRow('--bg', '#ffffff')); });
    themeHead.appendChild(themeTitle); themeHead.appendChild(addTheme);

    var body = document.createElement('div'); body.className = 'world-body';
    body.appendChild(infoGrid); body.appendChild(phaseHead); body.appendChild(phaseList); body.appendChild(themeHead); body.appendChild(themeList);
    if (!isNew) card.classList.add('collapsed');
    toggle.addEventListener('click', function () {
      var collapsed = card.classList.toggle('collapsed');
      toggle.textContent = collapsed ? '展开设置' : '收起设置';
    });
    nameField.addEventListener('input', applyWorldFilters);
    card.appendChild(head); card.appendChild(body);
    card.addEventListener('input', applyWorldFilters);
    return card;
  }

  function applyWorldFilters() {
    var query = ($('world-search').value || '').trim().toLowerCase();
    var filter = $('world-filter').value || 'all';
    var cards = $('world-list').querySelectorAll('.world-card');
    var visible = 0;
    Array.prototype.forEach.call(cards, function (card) {
      var values = Array.prototype.map.call(card.querySelectorAll('input'), function (input) { return input.value || ''; });
      var text = values.join(' ').toLowerCase();
      var isBase = card.dataset.isNew !== '1' && card.dataset.originalName && BASE.worlds && BASE.worlds[card.dataset.originalName];
      var originOK = filter === 'all' || (filter === 'base' && !!isBase) || (filter === 'custom' && !isBase);
      var match = (!query || text.indexOf(query) >= 0) && originOK;
      card.classList.toggle('filtered-out', !match);
      if (match) visible++;
    });
    $('world-count').textContent = '显示 ' + visible + ' / 共 ' + cards.length + ' 个世界';
    showFilterEmpty($('world-list'), visible, '没有找到这个世界。试试换个名称、图片文件名，或把范围改成「全部世界」。');
  }

  function renderWorlds() {
    var merged = mergeMaps(BASE.worlds || {}, custom.worlds || {});
    var list = $('world-list'); list.innerHTML = '';
    Object.keys(merged).forEach(function (name) { list.appendChild(buildWorldCard(name, merged[name], false)); });
    if (!Object.keys(merged).length) {
      var empty = document.createElement('div'); empty.className = 'panel muted'; empty.textContent = '目前没有世界设定。点击右上角「添加世界」开始建立。'; list.appendChild(empty);
    }
    applyWorldFilters();
  }

  function addWorld() {
    $('world-search').value = '';
    $('world-filter').value = 'all';
    $('world-list').appendChild(buildWorldCard('', {}, true));
    applyWorldFilters();
    var cards = $('world-list').querySelectorAll('.world-card');
    var last = cards[cards.length - 1];
    var name = last && last.querySelector('.world-name');
    if (name) name.focus();
    say('已添加空白世界。填写名称和设定后，点击保存世界设置。');
  }

  function saveWorlds() {
    // 页面里展示了全部内置和自建世界；从空表重建，才能让移除自建世界真正生效。
    var next = {};
    var names = {};
    var error = '';
    Array.prototype.forEach.call($('world-list').querySelectorAll('.world-card'), function (card) {
      var originalName = card.dataset.originalName || '';
      var name = card.querySelector('.world-name').value.trim();
      if (!name) { error = '有一个世界还没有名称。'; return; }
      if (names[name]) { error = '世界名称重复了：' + name; return; }
      names[name] = true;
      if (originalName && originalName !== name && next[originalName]) delete next[originalName];
      var old = originalName ? mergeMaps(BASE.worlds || {}, custom.worlds || {})[originalName] : {};
      var world = clone(old || {});
      var img = card.querySelector('.world-img').value.trim();
      var label = card.querySelector('.world-label').value.trim();
      if (img) world.img = img; else delete world.img;
      if (label) world.label = label; else delete world.label;
      var min = card.querySelector('.world-rate-min').value.trim();
      var max = card.querySelector('.world-rate-max').value.trim();
      if (min !== '' && max !== '' && !isNaN(Number(min)) && !isNaN(Number(max))) world.rate = [Number(min), Number(max)];
      else if (min === '' && max === '') delete world.rate;
      else { error = '世界「' + name + '」的流速上下限需要同时填写数字。'; return; }
      var phases = {};
      Array.prototype.forEach.call(card.querySelectorAll('.phase-row'), function (row) {
        var phaseName = row.querySelector('.phase-name').value.trim();
        var phaseMin = row.querySelector('.phase-min').value.trim();
        var phaseMax = row.querySelector('.phase-max').value.trim();
        if (!phaseName && !phaseMin && !phaseMax) return;
        if (!phaseName || phaseMin === '' || phaseMax === '' || isNaN(Number(phaseMin)) || isNaN(Number(phaseMax))) { error = '世界「' + name + '」有一个阶段没有填完整。'; return; }
        phases[phaseName] = [parseInt(phaseMin, 10), parseInt(phaseMax, 10)];
      });
      if (Object.keys(phases).length) world.phases = phases; else delete world.phases;
      var theme = {};
      Array.prototype.forEach.call(card.querySelectorAll('.theme-row'), function (row) {
        var key = row.querySelector('.theme-key').value.trim();
        var value = row.querySelector('.theme-value').value.trim();
        if (!key && !value) return;
        if (!key || !value) { error = '世界「' + name + '」有一项配色没有填完整。'; return; }
        theme[key] = value;
      });
      if (Object.keys(theme).length) world.theme = theme; else delete world.theme;
      next[name] = world;
    });
    if (error) return say(error, true);
    custom.worlds = next;
    if (!persist()) return;
    renderWorlds();
    say('世界设定已保存到本机草稿。');
  }

  function mergedNodeMap() {
    var nodes = clone(BASE.nodes || {});
    Object.keys(custom.nodes || {}).forEach(function (id) {
      nodes[id] = clone(custom.nodes[id]);
    });
    return nodes;
  }

  function validateGameData() {
    var nodes = mergedNodeMap();
    var worlds = mergeMaps(BASE.worlds || {}, custom.worlds || {});
    var items = mergeMaps(BASE.items || {}, custom.items || {});
    var collect = mergeMaps(BASE.collect || {}, custom.collect || {});
    var errors = [], warnings = [];
    var allowedPlaceholders = {
      '名字': 1, '性别': 1, '年限': 1, '余额': 1,
      '停留': 1, '扣减': 1, '相位': 1, 'cookie': 1
    };
    function array(value) { return Array.isArray(value) ? value : []; }
    function hasTarget(id) { return !!id && !!nodes[id]; }
    function addError(message) { errors.push(message); }
    function addWarning(message) { warnings.push(message); }
    function checkTarget(id, field, source) {
      if (id && !hasTarget(id)) addError(source + ' 的 ' + field + ' 指向了不存在的剧情「' + id + '」');
    }
    function checkPlaceholders(value, source) {
      var text = String(value == null ? '' : value);
      var match, pattern = /\{([^{}]+)\}/g;
      while ((match = pattern.exec(text))) {
        if (!allowedPlaceholders[match[1]]) addWarning(source + ' 含有未登记的占位符 {' + match[1] + '}');
      }
    }
    function checkNodeText(node, source) {
      if (node.text !== undefined && !Array.isArray(node.text)) addError(source + ' 的正文必须是逐行文本');
      array(node.text).forEach(function (line) { checkPlaceholders(line, source); });
      checkPlaceholders(node.speaker || '', source + ' 的说话人');
      array(node.choices).forEach(function (choice, index) { checkPlaceholders(choice && choice.t || '', source + ' 的选项 ' + (index + 1)); });
    }

    Object.keys(nodes).forEach(function (id) {
      var node = nodes[id], source = '剧情「' + id + '」';
      if (!node || typeof node !== 'object' || Array.isArray(node)) {
        addError(source + ' 不是可用的剧情对象');
        return;
      }
      checkNodeText(node, source);
      checkTarget(node.next, 'next', source);
      checkTarget(node.ask && node.next, '复诵后的 next', source);
      if (node.choices !== undefined && !Array.isArray(node.choices)) addError(source + ' 的 choices 必须是列表');
      array(node.choices).forEach(function (choice, index) {
        if (!choice || !choice.t) addError(source + ' 第 ' + (index + 1) + ' 个选项缺少文字');
        checkTarget(choice && choice.to, '第 ' + (index + 1) + ' 个选项', source);
      });
      if (node.dispatch && (!node.to || typeof node.to !== 'object' || Array.isArray(node.to))) {
        addError(source + ' 使用了阶段分流，但没有填写阶段去向');
      } else if (node.dispatch) {
        Object.keys(node.to).forEach(function (phase) { checkTarget(node.to[phase], '阶段「' + phase + '」', source); });
      }
      if (node.focus) {
        checkTarget(node.focus.ok, 'focus.ok', source);
        checkTarget(node.focus.no, 'focus.no', source);
      }
      if (node.tune) {
        checkTarget(node.tune.ok, 'tune.ok', source);
        var stationExists = Object.keys(worlds).some(function (worldName) {
          return array(worlds[worldName] && worlds[worldName].radio).some(function (station) { return station && station.id === node.tune.station; });
        });
        if (node.tune.station && !stationExists) addError(source + ' 要搜寻的电台「' + node.tune.station + '」不存在');
      }
      if (node.enter && !worlds[node.enter]) addError(source + ' 要进入的世界「' + node.enter + '」不存在');
      if (node.world && !worlds[node.world]) addError(source + ' 要切换到的世界「' + node.world + '」不存在');
      array(node.gain).forEach(function (name) {
        if (!items[name]) addWarning(source + ' 获得的物品「' + name + '」还没有说明');
      });
      array(node.unlock).forEach(function (name) {
        if (!collect[name] && !items[name]) addWarning(source + ' 解锁的收藏品「' + name + '」还没有说明');
      });
    });

    Object.keys(worlds).forEach(function (worldName) {
      var world = worlds[worldName];
      if (!world || typeof world !== 'object' || Array.isArray(world)) {
        addError('世界「' + worldName + '」不是可用的世界对象');
        return;
      }
      array(world.radio).forEach(function (station) {
        if (!station || typeof station !== 'object' || Array.isArray(station)) {
          addError('世界「' + worldName + '」中有一个电台格式不正确');
          return;
        }
        array(station.text).forEach(function (line) { checkPlaceholders(line, '世界「' + worldName + '」的电台「' + station.name + '」'); });
        array(station.unlock).forEach(function (name) {
          if (!collect[name] && !items[name]) addWarning('世界「' + worldName + '」的电台奖励「' + name + '」还没有说明');
        });
      });
    });

    var start = custom.start || BASE.start;
    if (!nodes[start]) addError('故事起点「' + start + '」不存在');
    var returnStart = custom.returnStart || BASE.returnStart;
    if (returnStart && !nodes[returnStart]) addError('返回伊甸入口「' + returnStart + '」不存在');
    var reached = {}, queue = [];
    if (nodes[start]) queue.push(start);
    if (returnStart && nodes[returnStart]) queue.push(returnStart);
    function addNext(id) { if (id && nodes[id] && !reached[id]) queue.push(id); }
    while (queue.length) {
      var id = queue.shift();
      if (reached[id]) continue;
      reached[id] = 1;
      var node = nodes[id] || {};
      addNext(node.next);
      array(node.choices).forEach(function (choice) { addNext(choice && choice.to); });
      if (node.to && typeof node.to === 'object' && !Array.isArray(node.to)) {
        Object.keys(node.to).forEach(function (phase) { addNext(node.to[phase]); });
      }
      if (node.focus) { addNext(node.focus.ok); addNext(node.focus.no); }
      if (node.tune) addNext(node.tune.ok);
    }
    Object.keys(nodes).forEach(function (id) {
      if (!reached[id]) addWarning('剧情「' + id + '」从起点走不到');
    });

    return {
      errors: errors,
      warnings: warnings,
      total: Object.keys(nodes).length,
      reachable: Object.keys(reached).length,
      overrides: Object.keys(custom.nodes || {}).length
    };
  }

  function renderPreflight(report) {
    var box = $('preflight-results');
    if (!box) return report;
    box.innerHTML = '';
    box.className = 'preflight-results ' + (report.errors.length ? 'has-errors' : 'is-ok');
    var title = document.createElement('b');
    title.textContent = report.errors.length ? '发现 ' + report.errors.length + ' 个问题，暂不建议出版' : '可以出版';
    box.appendChild(title);
    var summary = document.createElement('p');
    summary.textContent = '共 ' + report.total + ' 个剧情，' + report.reachable + ' 个从起点可达；本机草稿覆盖 ' + report.overrides + ' 个剧情。' +
      (report.warnings.length ? '另有 ' + report.warnings.length + ' 条提醒。' : '');
    box.appendChild(summary);
    var problems = report.errors.concat(report.warnings).slice(0, 60);
    if (problems.length) {
      var list = document.createElement('ul');
      problems.forEach(function (message) {
        var item = document.createElement('li');
        item.textContent = message;
        list.appendChild(item);
      });
      box.appendChild(list);
    }
  }

  function runPreflight(quiet) {
    var report = validateGameData();
    renderPreflight(report);
    if (!quiet) say(report.errors.length ? '检查完成：有 ' + report.errors.length + ' 个问题需要先处理。' : '检查通过，没有发现断链或坏引用。');
    return report;
  }

  function exportAll() {
    runPreflight(true);
    $('f-export').value = JSON.stringify(custom, null, 2);
    say('已生成导出内容。请先看上方检查结果，再下载或复制给 AI。');
  }

  function downloadDraft() {
    exportAll();
    var blob = new Blob([$('f-export').value], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    var now = new Date();
    link.href = url;
    link.download = 'eden-draft-' + now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0') + '.json';
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function mergeDraft(imported) {
    var next = clone(custom);
    ['nodes', 'items', 'collect'].forEach(function (key) {
      if (imported[key] && typeof imported[key] === 'object' && !Array.isArray(imported[key])) {
        next[key] = next[key] || {};
        Object.keys(imported[key]).forEach(function (name) { next[key][name] = clone(imported[key][name]); });
      }
    });
    if (imported.worlds && typeof imported.worlds === 'object' && !Array.isArray(imported.worlds)) {
      next.worlds = next.worlds || {};
      Object.keys(imported.worlds).forEach(function (name) {
        next.worlds[name] = Object.assign({}, next.worlds[name] || {}, clone(imported.worlds[name]));
      });
    }
    Object.keys(imported).forEach(function (key) {
      if (['nodes', 'items', 'collect', 'worlds'].indexOf(key) < 0) next[key] = clone(imported[key]);
    });
    return next;
  }

  function importAll() {
    try {
      var imported = JSON.parse($('f-import').value);
      if (!imported || typeof imported !== 'object' || Array.isArray(imported)) throw new Error('not object');
      var before = clone(custom);
      custom = mergeDraft(imported);
      var report = validateGameData();
      renderPreflight(report);
      if (report.errors.length && !window.confirm('导入后检查发现 ' + report.errors.length + ' 个问题。仍然导入吗？导入后可在「草稿与出版」里继续检查。')) {
        custom = before;
        say('已取消导入，本机草稿没有变化。', true);
        return;
      }
      if (!persist()) { custom = before; return; }
      renderGroupOptions(); renderNodeList(); renderEntries(); renderWorlds();
      if (currentId && nodeOf(currentId)) selectNode(currentId);
      else if (allIds().length) selectNode(allIds()[0]);
      say('导入成功：内容已合并，并完成了发布前检查。');
    } catch (e) {
      say('导入失败：请检查粘贴的内容是不是完整、正确的 JSON。', true);
    }
  }

  function clearAll() {
    if (!window.confirm('确定清除这台设备上的全部 EDEN 内容草稿吗？正式游戏不会受影响。建议先导出备份。')) return;
    localStorage.removeItem(CUSTOM_KEY);
    localStorage.removeItem(CUSTOM_BACKUP_KEY);
    window.location.reload();
  }

  var themes = [
    { id: 'eden', name: '伊甸青绿', color: '#4b7d72' },
    { id: 'ocean', name: '海雾蓝', color: '#567f9e' },
    { id: 'lavender', name: '暮紫', color: '#8170a9' },
    { id: 'rose', name: '玫瑰灰粉', color: '#b47783' },
    { id: 'amber', name: '旧纸琥珀', color: '#ad8250' },
    { id: 'slate', name: '石墨灰', color: '#69747d' }
  ];
  var activeTheme = { id: 'eden', color: '#4b7d72' };

  function shade(hex, amount) {
    var value = hex.replace('#', '');
    var r = parseInt(value.slice(0, 2), 16), g = parseInt(value.slice(2, 4), 16), b = parseInt(value.slice(4, 6), 16);
    function channel(v) { return Math.max(0, Math.min(255, Math.round(v * (1 - amount)))); }
    return '#' + [channel(r), channel(g), channel(b)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  function tint(hex, amount) {
    var value = hex.replace('#', '');
    var rgb = [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
    return '#' + rgb.map(function (v) { return Math.round(v + (255 - v) * amount).toString(16).padStart(2, '0'); }).join('');
  }

  function validHex(value) { return /^#[0-9a-fA-F]{6}$/.test(value); }

  function applyTheme(color, id, save) {
    if (!validHex(color)) return;
    activeTheme = { id: id || 'custom', color: color.toLowerCase() };
    document.documentElement.style.setProperty('--accent', activeTheme.color);
    document.documentElement.style.setProperty('--accent-dark', shade(activeTheme.color, .25));
    document.documentElement.style.setProperty('--accent-soft', tint(activeTheme.color, .89));
    $('custom-accent').value = activeTheme.color;
    $('custom-accent-label').textContent = activeTheme.color.toUpperCase();
    renderThemeCards();
    if (save !== false) {
      try { localStorage.setItem(THEME_KEY, JSON.stringify(activeTheme)); } catch (e) { /* 主题保存失败不影响编辑 */ }
    }
  }

  function renderThemeCards() {
    var grid = $('theme-grid'); grid.innerHTML = '';
    themes.forEach(function (theme) {
      var button = document.createElement('button'); button.type = 'button';
      button.className = 'theme-swatch' + (activeTheme.id === theme.id ? ' selected' : '');
      var dot = document.createElement('span'); dot.className = 'swatch-dot'; dot.style.background = theme.color;
      var info = document.createElement('span');
      var name = document.createElement('span'); name.className = 'theme-name'; name.textContent = theme.name;
      var hex = document.createElement('span'); hex.className = 'theme-hex'; hex.textContent = theme.color.toUpperCase();
      info.appendChild(name); info.appendChild(hex); button.appendChild(dot); button.appendChild(info);
      button.addEventListener('click', function () { applyTheme(theme.color, theme.id, true); });
      grid.appendChild(button);
    });
  }

  function initTheme() {
    try {
      var saved = JSON.parse(localStorage.getItem(THEME_KEY) || 'null');
      if (saved && validHex(saved.color)) activeTheme = saved;
    } catch (e) { /* 用默认主题 */ }
    applyTheme(activeTheme.color, activeTheme.id, false);
  }

  function switchPage(name) {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-button'), function (button) {
      button.classList.toggle('active', button.dataset.page === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.page'), function (page) {
      page.classList.toggle('active', page.id === 'page-' + name);
    });
  }

  function wireEvents() {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-button'), function (button) {
      button.addEventListener('click', function () { switchPage(button.dataset.page); });
    });
    $('node-search').addEventListener('input', renderNodeList);
    $('node-group').addEventListener('change', renderNodeList);
    $('f_text').addEventListener('input', updateTextPreview);
    $('btn-gray-text').addEventListener('click', insertGrayQuote);
    $('btn-md-bold').addEventListener('click', function () { wrapMarkdown('**', '**', '加粗文字'); });
    $('btn-md-italic').addEventListener('click', function () { wrapMarkdown('*', '*', '强调文字'); });
    $('btn-md-strike').addEventListener('click', function () { wrapMarkdown('~~', '~~', '划掉的文字'); });
    $('btn-md-code').addEventListener('click', function () { wrapMarkdown('`', '`', '代码'); });
    $('world-search').addEventListener('input', applyWorldFilters);
    $('world-filter').addEventListener('change', applyWorldFilters);
    $('items-search').addEventListener('input', function () { applyEntryFilter('items'); });
    $('items-filter').addEventListener('change', function () { applyEntryFilter('items'); });
    $('collect-search').addEventListener('input', function () { applyEntryFilter('collect'); });
    $('collect-filter').addEventListener('change', function () { applyEntryFilter('collect'); });
    $('items-list').addEventListener('input', function () { applyEntryFilter('items'); });
    $('collect-list').addEventListener('input', function () { applyEntryFilter('collect'); });
    $('btn-new').addEventListener('click', newNode);
    $('btn-new-inline').addEventListener('click', newNode);
    $('btn-save').addEventListener('click', saveNode);
    $('btn-delete').addEventListener('click', deleteNode);
    $('btn-add-choice').addEventListener('click', function () { addChoiceRow({}); });
    $('btn-add-item').addEventListener('click', function () { addEntry('items'); });
    $('btn-add-collect').addEventListener('click', function () { addEntry('collect'); });
    $('btn-save-items').addEventListener('click', saveEntries);
    $('btn-add-world').addEventListener('click', addWorld);
    $('btn-save-worlds').addEventListener('click', saveWorlds);
    $('btn-export').addEventListener('click', exportAll);
    $('btn-download').addEventListener('click', downloadDraft);
    $('btn-preflight').addEventListener('click', function () { runPreflight(false); });
    $('btn-copy').addEventListener('click', function () {
      exportAll();
      var text = $('f-export').value;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { say('已复制全部草稿，可以直接粘贴给 AI。'); }, function () { say('自动复制失败，请手动全选导出文本。', true); });
      } else {
        $('f-export').focus(); $('f-export').select();
        try { document.execCommand('copy'); say('已尝试复制。若没有成功，请手动全选文本。'); }
        catch (e) { say('请手动全选导出文本并复制。', true); }
      }
    });
    $('btn-import').addEventListener('click', importAll);
    $('btn-clear').addEventListener('click', clearAll);
    $('custom-accent').addEventListener('input', function () { applyTheme($('custom-accent').value, 'custom', true); });
    $('btn-theme-reset').addEventListener('click', function () { applyTheme('#4b7d72', 'eden', true); say('已恢复伊甸青绿主题。'); });
  }

  function init() {
    renderGroupOptions();
    renderNodeList();
    renderEntries();
    renderWorlds();
    runPreflight(true);
    initTheme();
    wireEvents();
    var ids = allIds();
    if (ids.length) selectNode(ids[0]);
    else renderNodeList();
  }

  init();
})();
