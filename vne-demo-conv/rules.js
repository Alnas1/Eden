/* EDEN 游戏规则内核
 * 只放纯计算：不读 DOM、不读 localStorage、不改游戏状态。
 * app.js 负责把计算结果写回存档；tests/ 可以直接在 Node 中验证这些规则。
 */
(function (global) {
  'use strict';

  var DAY_SCALE = 10;
  var STEP_COST = 0.1;
  var CHECKPOINT_BASE_COST = 1;
  var CHECKPOINT_STEP_INTERVAL = 120;
  var CHECKPOINT_MAX_EXTRA = 9;

  function finite(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : (fallback || 0);
  }

  function roundDay(value) {
    return Math.round(finite(value, 0) * DAY_SCALE) / DAY_SCALE;
  }

  function clampBalance(value) {
    return Math.max(0, finite(value, 0));
  }

  /* 普通剧情奖励与扣款保留原精度；只有步数和选项 dt 按一位小数结算。 */
  function addDays(balance, delta) {
    return clampBalance(finite(balance, 0) + finite(delta, 0));
  }

  function subtractDays(balance, cost) {
    return clampBalance(finite(balance, 0) - finite(cost, 0));
  }

  function applyRoundedDelta(balance, delta) {
    return clampBalance(roundDay(finite(balance, 0) + finite(delta, 0)));
  }

  function chargeStep(balance) {
    return clampBalance(roundDay(finite(balance, 0) - STEP_COST));
  }

  function stayCharge(stayDays, rate) {
    var stay = finite(stayDays, 0);
    var speed = finite(rate, 0);
    if (speed <= 0) return 1;
    return Math.max(1, Math.round(stay / speed));
  }

  function checkpointCost(steps) {
    var count = Math.max(0, Math.floor(finite(steps, 0)));
    return CHECKPOINT_BASE_COST + Math.min(CHECKPOINT_MAX_EXTRA, Math.floor(count / CHECKPOINT_STEP_INTERVAL));
  }

  function initialBalance(averageLife, age) {
    return Math.max(1, Math.round((finite(averageLife, 120) - finite(age, 0)) / 7));
  }

  function sumDays(values) {
    var total = 0;
    (Array.isArray(values) ? values : []).forEach(function (value) {
      total += finite(value, 0);
    });
    return roundDay(total);
  }

  function formatDay(value) {
    var rounded = roundDay(value);
    return (rounded % 1 === 0) ? String(rounded) : rounded.toFixed(1);
  }

  global.EdenRules = Object.freeze({
    DAY_SCALE: DAY_SCALE,
    STEP_COST: STEP_COST,
    roundDay: roundDay,
    clampBalance: clampBalance,
    addDays: addDays,
    subtractDays: subtractDays,
    applyRoundedDelta: applyRoundedDelta,
    chargeStep: chargeStep,
    stayCharge: stayCharge,
    checkpointCost: checkpointCost,
    initialBalance: initialBalance,
    sumDays: sumDays,
    formatDay: formatDay
  });
})(window);
