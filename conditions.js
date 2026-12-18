/* EDEN 物品条件
 * 只做纯判断：不读 DOM、不读写存档、不修改条件或物品状态。
 * choice.require 与 node.nextRequire 共用这一份结构。
 */
(function (global) {
  'use strict';

  function isRecord(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  /* 物品名在 data.items 中是字符串键；比较前去掉首尾空白并去重。 */
  function cleanNames(value) {
    var names = [], seen = Object.create(null);
    if (!Array.isArray(value)) return names;
    for (var i = 0; i < value.length; i++) {
      var name = value[i];
      if (typeof name !== 'string') continue;
      name = name.trim();
      if (!name || seen[name]) continue;
      seen[name] = true;
      names.push(name);
    }
    return names;
  }

  function readRequire(require) {
    if (!isRecord(require)) {
      return { all: [], any: [], none: [] };
    }
    return {
      all: cleanNames(require.allItems),
      any: cleanNames(require.anyItems),
      none: cleanNames(require.noneItems)
    };
  }

  function readOwnedItems(stateOrItems) {
    var items = Array.isArray(stateOrItems)
      ? stateOrItems
      : (isRecord(stateOrItems) && Array.isArray(stateOrItems.items) ? stateOrItems.items : []);
    return cleanNames(items);
  }

  function containsAny(owned, names) {
    for (var i = 0; i < names.length; i++) {
      if (owned.indexOf(names[i]) !== -1) return true;
    }
    return false;
  }

  function isEmpty(require) {
    var condition = readRequire(require);
    return !condition.all.length && !condition.any.length && !condition.none.length;
  }

  function evaluate(require, stateOrItems) {
    var condition = readRequire(require);
    var owned = readOwnedItems(stateOrItems);
    var missingAll = [], forbidden = [], reasons = [];
    var missingAny = [];

    for (var i = 0; i < condition.all.length; i++) {
      if (owned.indexOf(condition.all[i]) === -1) missingAll.push(condition.all[i]);
    }
    if (condition.any.length && !containsAny(owned, condition.any)) {
      missingAny = condition.any.slice();
    }
    for (var j = 0; j < condition.none.length; j++) {
      if (owned.indexOf(condition.none[j]) !== -1) forbidden.push(condition.none[j]);
    }

    if (missingAll.length) reasons.push('还缺：' + missingAll.join('、'));
    if (missingAny.length) reasons.push('至少要有一件：' + missingAny.join(' 或 '));
    if (forbidden.length) reasons.push('不能带着：' + forbidden.join('、'));

    return {
      ok: !missingAll.length && !missingAny.length && !forbidden.length,
      missingAll: missingAll,
      missingAny: missingAny,
      forbidden: forbidden,
      reasons: reasons
    };
  }

  function describe(require, evaluation) {
    if (!isRecord(evaluation) || typeof evaluation.ok !== 'boolean') {
      evaluation = evaluate(require, []);
    }
    if (evaluation.ok) return '';
    if (isRecord(require) && typeof require.lockedText === 'string' && require.lockedText.trim()) {
      return require.lockedText;
    }
    return Array.isArray(evaluation.reasons) ? evaluation.reasons.join('；') : '';
  }

  function summary(require) {
    var condition = readRequire(require), parts = [];
    if (condition.all.length) parts.push('需要全部：' + condition.all.join('、'));
    if (condition.any.length) parts.push('至少一件：' + condition.any.join('、'));
    if (condition.none.length) parts.push('不能有：' + condition.none.join('、'));
    return parts.length ? parts.join('；') : '未设置物品条件';
  }

  global.EdenConditions = Object.freeze({
    isEmpty: isEmpty,
    evaluate: evaluate,
    describe: describe,
    summary: summary
  });
})(window);
