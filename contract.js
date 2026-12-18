/* EDEN 内容契约
 * 统一校验剧情图、切片世界、电台与物品。游戏启动与编辑器预检共用同一套规则，
 * 避免「编辑页说可以出版、游戏运行时却走不通」的两套标准。
 */
(function (global) {
  'use strict';

  function isRecord(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function hasOwn(record, key) {
    return !!record && Object.prototype.hasOwnProperty.call(record, key);
  }

  function validateContent(data) {
    data = isRecord(data) ? data : {};
    var nodes = isRecord(data.nodes) ? data.nodes : {};
    var worlds = isRecord(data.worlds) ? data.worlds : {};
    var items = isRecord(data.items) ? data.items : {};
    var errors = [], warnings = [];
    if (data.collect !== undefined) {
      if (!isRecord(data.collect)) error('collect 必须是对象');
      else if (Object.keys(data.collect).length) warn('collect 收藏品表已在 v23 移除；当前版本不会读取');
    }
    var stationIds = Object.create(null);
    var stationCount = 0;
    var nodeIds = Object.keys(nodes);
    var worldNames = Object.keys(worlds);
    var allowedPlaceholders = Object.create(null);
    Object.assign(allowedPlaceholders, {
      '名字': 1, '性别': 1, '年限': 1, '余额': 1,
      '停留': 1, '扣减': 1, '相位': 1, 'cookie': 1
    });

    function error(message) { errors.push(message); }
    function warn(message) { warnings.push(message); }
    function hasNode(id) { return typeof id === 'string' && hasOwn(nodes, id) && !!nodes[id]; }
    function checkTarget(id, source, field) {
      if (typeof id !== 'string' || !id.trim()) {
        error(source + ' 缺少 ' + field + ' 去向');
      } else if (!hasNode(id)) {
        error(source + ' 的 ' + field + ' 指向不存在的剧情「' + id + '」');
      }
    }
    function checkText(value, source) {
      var text = String(value == null ? '' : value);
      var match, pattern = /\{([^{}]+)\}/g;
      while ((match = pattern.exec(text))) {
        if (!allowedPlaceholders[match[1]]) warn(source + ' 含有未登记的占位符 {' + match[1] + '}');
      }
    }
    function checkTextArray(value, source, required) {
      if (value === undefined && !required) return;
      if (!Array.isArray(value)) {
        error(source + ' 必须是逐行文本列表');
        return;
      }
      value.forEach(function (line, index) {
        if (typeof line !== 'string') error(source + ' 第 ' + (index + 1) + ' 行不是文字');
        else checkText(line, source);
      });
    }
    function checkRequire(value, source) {
      if (value === undefined) return;
      if (!isRecord(value)) {
        error(source + ' 必须是对象');
        return;
      }
      ['allItems', 'anyItems', 'noneItems'].forEach(function (field) {
        var names = value[field];
        if (names === undefined) return;
        if (!Array.isArray(names)) {
          error(source + ' 的 ' + field + ' 必须是物品名称字符串数组');
          return;
        }
        names.forEach(function (name, index) {
          if (typeof name !== 'string') {
            error(source + ' 的 ' + field + ' 第 ' + (index + 1) + ' 项必须是物品名称文字');
          } else if (!hasOwn(items, name)) {
            error(source + ' 的 ' + field + ' 引用了不存在的物品「' + name + '」');
          }
        });
      });
      if (value.hide !== undefined && typeof value.hide !== 'boolean') {
        error(source + ' 的 hide 必须是布尔值');
      }
      if (value.lockedText !== undefined && typeof value.lockedText !== 'string') {
        error(source + ' 的 lockedText 必须是文字');
      }
    }

    if (!Object.keys(nodes).length) error('没有可用的剧情节点');
    if (!Object.keys(worlds).length) error('没有配置任何世界');
    if (!Object.keys(items).length) warn('物品说明表为空；剧情仍可运行，但背包物品会使用默认图标');

    /* 世界与电台契约 */
    worldNames.forEach(function (worldName) {
      var world = worlds[worldName];
      var source = '世界「' + worldName + '」';
      if (!isRecord(world)) {
        error(source + ' 不是有效对象');
        return;
      }

      ['img', 'label'].forEach(function (field) {
        if (world[field] !== undefined && typeof world[field] !== 'string') error(source + ' 的 ' + field + ' 必须是文字');
      });
      if (world.cookie !== undefined && typeof world.cookie !== 'boolean') error(source + ' 的 cookie 必须是布尔值');
      if (world.theme !== undefined) {
        if (!isRecord(world.theme)) error(source + ' 的 theme 必须是样式变量对象');
        else Object.keys(world.theme).forEach(function (key) {
          if (typeof world.theme[key] !== 'string') error(source + ' 的 theme.' + key + ' 必须是文字');
        });
      }

      if (!Array.isArray(world.rate) || world.rate.length !== 2 ||
          !isFiniteNumber(world.rate[0]) || !isFiniteNumber(world.rate[1]) ||
          world.rate[0] <= 0 || world.rate[1] < world.rate[0]) {
        error(source + ' 的 rate 必须是 [最小流速, 最大流速]，且均为正数');
      }

      if (!isRecord(world.phases) || !Object.keys(world.phases).length) {
        error(source + ' 至少需要一个相位时间范围');
      } else {
        Object.keys(world.phases).forEach(function (phase) {
          var range = world.phases[phase];
          if (!Array.isArray(range) || range.length !== 2 ||
              !isFiniteNumber(range[0]) || !isFiniteNumber(range[1]) ||
              range[0] < 1 || range[1] < range[0]) {
            error(source + ' 的相位「' + phase + '」时间范围无效');
          }
        });
      }

      if (world.radio !== undefined && !Array.isArray(world.radio)) {
        error(source + ' 的 radio 必须是电台列表');
      }
      (Array.isArray(world.radio) ? world.radio : []).forEach(function (station, index) {
        var stationSource = source + ' 的第 ' + (index + 1) + ' 台电台';
        if (!isRecord(station)) {
          error(stationSource + ' 格式不正确');
          return;
        }
        if (typeof station.id !== 'string' || !station.id.trim()) {
          error(stationSource + ' 缺少唯一 id');
        } else if (stationIds[station.id]) {
          error(stationSource + ' 的 id「' + station.id + '」与' + stationIds[station.id] + '重复');
        } else {
          stationIds[station.id] = stationSource;
        }
        if (typeof station.name !== 'string' || !station.name.trim()) error(stationSource + ' 缺少显示名称');
        if (station.tag !== undefined && typeof station.tag !== 'string') error(stationSource + ' 的 tag 必须是文字');
        if (!isFiniteNumber(station.f) || station.f < 88 || station.f > 108) {
          error(stationSource + ' 的频率必须在 88–108 MHz 之间');
        }
        checkTextArray(station.text, stationSource + ' 的节目正文', false);
        if (station.flag !== undefined && typeof station.flag !== 'string') error(stationSource + ' 的 flag 必须是文字');
        if (station.add !== undefined && !isFiniteNumber(station.add)) error(stationSource + ' 的 add 必须是有限数字');
        if (station.unlock !== undefined) warn(stationSource + ' 使用了已移除的 unlock 字段；当前版本不会处理电台收藏品解锁');
        stationCount++;
      });
    });

    /* 物品契约 */
    Object.keys(items).forEach(function (name) {
      var item = items[name];
      if (!isRecord(item)) {
        error('物品「' + name + '」不是有效对象');
        return;
      }
      if (item.sell !== undefined && (!isFiniteNumber(item.sell) || item.sell < 0)) {
        error('物品「' + name + '」的 sell 必须是大于等于 0 的有限数字');
      }
      ['name', 'icon', 'desc'].forEach(function (field) {
        if (item[field] !== undefined && typeof item[field] !== 'string') error('物品「' + name + '」的 ' + field + ' 必须是文字');
      });
      /* v28b：物品「使用」契约（items[name].use={text,to,consume}） */
      if (item.use !== undefined) {
        if (!isRecord(item.use)) {
          error('物品「' + name + '」的 use 必须是对象');
        } else {
          if (typeof item.use.to !== 'string' || !hasNode(item.use.to)) error('物品「' + name + '」的 use.to 必须是存在的节点');
          if (item.use.text !== undefined && typeof item.use.text !== 'string') error('物品「' + name + '」的 use.text 必须是文字');
          if (item.use.consume !== undefined && typeof item.use.consume !== 'boolean') error('物品「' + name + '」的 use.consume 必须是布尔');
        }
      }
    });

    /* 剧情节点契约 */
    nodeIds.forEach(function (id) {
      var node = nodes[id];
      var source = '剧情「' + id + '」';
      if (!isRecord(node)) {
        error(source + ' 不是有效对象');
        return;
      }
      checkTextArray(node.text, source + ' 的正文', false);
      ['speaker', 'ask', 'sfx', 'tunehint', 'status'].forEach(function (field) {
        if (node[field] !== undefined && typeof node[field] !== 'string') error(source + ' 的 ' + field + ' 必须是文字');
        else if (node[field]) checkText(node[field], source + ' 的 ' + field);
      });

      if (node.next !== undefined) checkTarget(node.next, source, 'next');
      checkRequire(node.nextRequire, source + ' 的继续按钮 nextRequire');
      if (node.choices !== undefined && !Array.isArray(node.choices)) {
        error(source + ' 的 choices 必须是列表');
      }
      (Array.isArray(node.choices) ? node.choices : []).forEach(function (choice, index) {
        var choiceSource = source + ' 的第 ' + (index + 1) + ' 个选项';
        if (!isRecord(choice)) {
          error(choiceSource + ' 格式不正确');
          return;
        }
        if (typeof choice.t !== 'string' || !choice.t.trim()) error(choiceSource + ' 缺少显示文字');
        else checkText(choice.t, choiceSource);
        checkTarget(choice.to, choiceSource, 'to');
        if (choice.need !== undefined && typeof choice.need !== 'string') error(choiceSource + ' 的 need 必须是文字');
        checkRequire(choice.require, choiceSource + ' 的 require');
        if (choice.dt !== undefined && !isFiniteNumber(choice.dt)) error(choiceSource + ' 的 dt 必须是有限数字');
      });

      if (node.dispatch !== undefined) {
        if (node.dispatch !== 'phase') error(source + ' 使用了不支持的分流类型「' + node.dispatch + '」');
        if (!isRecord(node.to) || !Object.keys(node.to).length) {
          error(source + ' 使用阶段分流，但没有填写阶段去向');
        } else {
          Object.keys(node.to).forEach(function (phase) { checkTarget(node.to[phase], source, '阶段「' + phase + '」'); });
        }
      } else if (node.to !== undefined) {
        if (!isRecord(node.to)) error(source + ' 的 to 必须是阶段去向对象');
        else Object.keys(node.to).forEach(function (phase) { checkTarget(node.to[phase], source, '阶段「' + phase + '」'); });
      }

      if (node.focus !== undefined) {
        if (!isRecord(node.focus)) error(source + ' 的 focus 格式不正确');
        else {
          checkTarget(node.focus.ok, source, 'focus.ok');
          checkTarget(node.focus.no, source, 'focus.no');
        }
      }
      if (node.tune !== undefined) {
        if (!isRecord(node.tune)) error(source + ' 的 tune 格式不正确');
        else {
          if (typeof node.tune.station !== 'string' || !node.tune.station.trim()) {
            error(source + ' 的 tune.station 缺失');
          } else if (!stationIds[node.tune.station]) {
            error(source + ' 要搜寻的电台「' + node.tune.station + '」不存在');
          }
          checkTarget(node.tune.ok, source, 'tune.ok');
        }
      }
      if (node.enter !== undefined) {
        if (typeof node.enter !== 'string') error(source + ' 的 enter 必须是世界名称文字');
        else if (!hasOwn(worlds, node.enter)) error(source + ' 要进入的世界「' + node.enter + '」不存在');
      }
      if (node.world !== undefined) {
        if (typeof node.world !== 'string') error(source + ' 的 world 必须是世界名称文字');
        else if (!hasOwn(worlds, node.world)) error(source + ' 要切换到的世界「' + node.world + '」不存在');
      }
      if (node.days !== undefined && (!isFiniteNumber(node.days) || node.days < 0)) error(source + ' 的 days 必须是非负有限数字');
      if (node.add !== undefined && !isFiniteNumber(node.add)) error(source + ' 的 add 必须是有限数字');
      if (node.stay !== undefined && (!isFiniteNumber(node.stay) || node.stay < 0)) error(source + ' 的 stay 必须是非负有限数字');
      if (node.gain !== undefined && !Array.isArray(node.gain)) error(source + ' 的 gain 必须是物品名称列表');
      (Array.isArray(node.gain) ? node.gain : []).forEach(function (name) {
        if (typeof name !== 'string') error(source + ' 的 gain 含有非文字物品名称');
        else if (!hasOwn(items, name)) warn(source + ' 获得的物品「' + name + '」没有说明');
      });
      if (node.flags !== undefined && !isRecord(node.flags)) error(source + ' 的 flags 必须是对象');
      ['settle', 'chat', 'sit', 'fade'].forEach(function (field) {
        if (node[field] !== undefined && typeof node[field] !== 'boolean') error(source + ' 的 ' + field + ' 必须是布尔值');
      });
    });

    /* 分流节点之间若形成闭环，运行时无法落到可玩的剧情节点。 */
    var dispatchVisiting = Object.create(null), dispatchDone = Object.create(null);
    function visitDispatch(id, path) {
      if (dispatchVisiting[id]) {
        var cycle = path.concat([id]).join(' → ');
        error('阶段分流形成循环：' + cycle);
        return;
      }
      if (dispatchDone[id]) return;
      var node = nodes[id];
      if (!node || !node.dispatch || !isRecord(node.to)) { dispatchDone[id] = 1; return; }
      dispatchVisiting[id] = 1;
      Object.keys(node.to).forEach(function (phase) {
        var target = node.to[phase];
        if (hasNode(target) && nodes[target] && nodes[target].dispatch) visitDispatch(target, path.concat([id]));
      });
      delete dispatchVisiting[id];
      dispatchDone[id] = 1;
    }
    nodeIds.forEach(function (id) { if (nodes[id] && nodes[id].dispatch) visitDispatch(id, []); });

    var start = data.start;
    var returnStart = data.returnStart;
    if (typeof start !== 'string' || !hasNode(start)) error('故事起点 start 指向不存在的剧情');
    if (returnStart !== undefined && returnStart !== null && !hasNode(returnStart)) error('返回伊甸入口 returnStart 指向不存在的剧情');

    /* 从主线和回舰入口同时遍历；所有正式节点都应能从某个入口抵达。 */
    var reached = Object.create(null), queue = [];
    if (hasNode(start)) queue.push(start);
    if (hasNode(returnStart)) queue.push(returnStart);
    var cursor = 0;
    function enqueue(id) { if (hasNode(id) && !reached[id]) queue.push(id); }
    while (cursor < queue.length) {
      var currentId = queue[cursor++];
      if (reached[currentId]) continue;
      reached[currentId] = 1;
      var current = nodes[currentId] || {};
      enqueue(current.next);
      (Array.isArray(current.choices) ? current.choices : []).forEach(function (choice) { enqueue(choice && choice.to); });
      if (isRecord(current.to)) Object.keys(current.to).forEach(function (phase) { enqueue(current.to[phase]); });
      if (isRecord(current.focus)) { enqueue(current.focus.ok); enqueue(current.focus.no); }
      if (isRecord(current.tune)) enqueue(current.tune.ok);
    }
    nodeIds.forEach(function (id) {
      if (!reached[id]) warn('剧情「' + id + '」从故事起点和回舰入口都走不到');
    });

    return {
      errors: errors,
      warnings: warnings,
      total: nodeIds.length,
      reachable: Object.keys(reached).length,
      worlds: worldNames.length,
      stations: stationCount
    };
  }

  global.EdenContract = Object.freeze({ validateContent: validateContent });
})(window);
