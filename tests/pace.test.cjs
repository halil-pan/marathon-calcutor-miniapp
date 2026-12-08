const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate, formatPace, formatPacePlan, parseDistance } = require('../miniprogram/utils/pace');
const run = (distance, targetValue, startValue = [8, 0, 0]) => calculate({ distance, targetValue, startValue });

test('5/10 km: exact whole-minute pace, final duration and arrival', () => {
  for (const [distance, target] of [[5, [0, 30, 0]], [10, [1, 0, 0]]]) {
    const r = run(distance, target);
    assert.equal(r.ok, true);
    assert.equal(r.paceText, '06:00');
    assert.equal(r.rows.length, distance);
    assert.equal(r.rows[0].time, '00:06:00');
    assert.equal(r.rows.at(-1).time, distance === 5 ? '00:30:00' : '01:00:00');
    assert.equal(r.rows.at(-1).finishTime, distance === 5 ? '08:30:00' : '09:00:00');
  }
});

test('half/full marathon preserve 4-place distance and fractional last segment', () => {
  for (const [distance, target, count, final] of [['21.0975', [2, 6, 35], 22, '02:06:35'], ['42.195', [4, 13, 10], 43, '04:13:10']]) {
    const r = run(distance, target);
    assert.equal(r.ok, true);
    assert.equal(r.rows.length, count);
    assert.equal(r.paceText, '06:00');
    assert.equal(r.rows.at(-1).km, distance);
    assert.equal(r.rows.at(-1).time, final);
    assert.equal(r.rows.at(-1).elapsedSeconds, r.targetSeconds);
    assert.ok(r.rows.at(-1).elapsedSeconds > r.rows.at(-2).elapsedSeconds);
  }
});

test('cumulative rounding is independent and cannot accumulate drift', () => {
  const r = run('3', [0, 0, 10]);
  assert.deepEqual(r.rows.map(x => x.elapsedSeconds), [3, 7, 10]);
  assert.equal(formatPace(359.999999999), '06:00');
  assert.equal(formatPace(59.5), '01:00');
  assert.equal(formatPace(3599.5), '01:00:00');
});

test('custom decimal and leading zeros: valid distance, exact final total', () => {
  const r = run('0012.345', [1, 23, 45]);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 13);
  assert.equal(r.rows.at(-1).km, '12.345');
  assert.equal(r.rows.at(-1).time, '01:23:45');
  assert.equal(run('.5', [0, 3, 0]).rows[0].km, '0.5');
});

test('midnight and rounded midnight are explicitly next day', () => {
  assert.equal(run('10', [1, 0, 0], [23, 30, 0]).rows.at(-1).finishTime, '次日 00:30:00');
  assert.equal(run('2', [0, 0, 1], [23, 59, 59]).rows[0].finishTime, '次日 00:00:00');
  assert.equal(run('1', [23, 59, 59], [23, 59, 59]).rows[0].finishTime, '次日 23:59:58');
});

test('invalid and incomplete distance clears results; no coercion or huge lists', () => {
  for (const distance of ['', '0', '-1', '12.', '.', '1.23456', '1000.0001', '1e3', ' 5 ', 'NaN', 'Infinity', Infinity, NaN, null, {}, '0.00001']) {
    const r = run(distance, [1, 0, 0]);
    assert.equal(r.ok, false, String(distance));
    assert.ok(r.error);
    assert.equal(r.paceText, '');
    assert.deepEqual(r.rows, []);
  }
});

test('distance boundaries: minimum one row and maximum 1000 rows', () => {
  assert.equal(run('0.0001', [0, 0, 1]).rows.length, 1);
  const r = run('1000', [23, 59, 59]);
  assert.equal(r.rows.length, 1000);
  assert.equal(r.rows.at(-1).time, '23:59:59');
  assert.deepEqual(parseDistance('21.0975'), { units: 210975 });
});

test('reject zero/invalid target and invalid start, accept midnight start', () => {
  for (const value of [[0, 0, 0], [24, 0, 0], [-1, 0, 0], [1, 60, 0], [1, 0, 60], [1, 0, NaN], [1.5, 0, 0], ['1', 0, 0], [1, 0], null]) {
    assert.equal(run('10', value).ok, false, String(value));
  }
  for (const value of [[24, 0, 0], [0, -1, 0], [0, 0, 60], null]) {
    assert.equal(run('10', [1, 0, 0], value).ok, false);
  }
  assert.equal(run('10', [1, 0, 0], [0, 0, 0]).rows.at(-1).finishTime, '01:00:00');
});

test('pace input determines finish time and exact whole-kilometer splits', () => {
  const paceValue = [0, 6, 0];
  for (const [distance, expected] of [[10, '01:00:00'], [21.0975, '02:06:35'], ['12.345', '01:14:04']]) {
    const result = calculate({ distance, paceValue, startValue: [0, 0, 0] });
    assert.equal(result.ok, true);
    assert.equal(result.paceText, '06:00');
    assert.equal(result.rows[0].time, '00:06:00');
    assert.equal(result.rows.at(-1).time, expected);
    assert.equal(result.rows.at(-1).finishTime, expected);
  }
  for (const [distance, pace] of [[42.195, [0, 0, 0]], [0.0001, [0, 0, 1]], [1000, paceValue]]) {
    assert.equal(calculate({ distance, paceValue: pace }).ok, false);
  }
});

test('key splits include the full marathon halfway mark and fractional finish', () => {
  const full = calculate({ distance: 42.195, targetValue: [4, 0, 0], keySplits: true });
  assert.deepEqual(full.rows.map(row => row.km), ['5', '10', '15', '20', '21.0975', '25', '30', '35', '40', '42.195']);
  assert.equal(full.rows[0].time, '00:28:26');
  assert.equal(full.rows[4].time, '02:00:00');
  assert.deepEqual(full.halfway, full.rows[4]);
  assert.equal(full.rows.at(-1).time, '04:00:00');
  assert.ok(full.rows.every(row => row.finishTime === ''));
  const half = calculate({ distance: 21.0975, paceValue: [0, 6, 0], keySplits: true });
  assert.deepEqual(half.rows.map(row => row.km), ['5', '10', '15', '20', '21.0975']);
  assert.equal(half.halfway, null);
  const five = calculate({ distance: 5, paceValue: [0, 6, 0], keySplits: true });
  assert.deepEqual(five.rows.map(row => row.km), ['5']);
});

test('full marathon halfway preview is stable across split views and midnight', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 1], startValue: [23, 0, 0] };
  const key = calculate({ ...input, keySplits: true });
  const kilometers = calculate(input);
  assert.equal(kilometers.rows.some(row => row.km === '21.0975'), false);
  assert.deepEqual(kilometers.halfway, key.halfway);
  assert.equal(kilometers.halfway.time, '02:00:01');
  assert.equal(kilometers.halfway.finishTime, '次日 01:00:01');
});

test('copied marathon plan uses key splits and includes overnight arrivals when set', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], keySplits: false };
  const plan = formatPacePlan(input);
  assert.match(plan, /^配速计划 · 42\.195 公里\n平均配速 05:41 \/ 公里\n完赛用时 04:00:00\n/);
  assert.match(plan, /\n5 公里  00:28:26\n/);
  assert.match(plan, /\n半程 21\.0975 公里  02:00:00\n/);
  assert.match(plan, /终点 42\.195 公里  04:00:00$/);
  assert.doesNotMatch(plan, /\n1 公里|起跑时刻|预计完赛|到达时刻/);

  const scheduledPlan = formatPacePlan({ ...input, startValue: [23, 0, 0] });
  assert.match(scheduledPlan, /起跑时刻 23:00:00\n预计完赛 次日 03:00:00/);
  assert.match(scheduledPlan, /\n半程 21\.0975 公里  02:00:00 \/ 次日 01:00:00\n/);
});

test('copied short custom plan uses the selected pace and preserves the fractional finish', () => {
  const input = { distance: '2.5', paceValue: [0, 6, 0], startValue: [0, 0, 0] };
  const plan = formatPacePlan(input);
  assert.match(plan, /配速计划 · 2\.5 公里\n平均配速 06:00 \/ 公里\n完赛用时 00:15:00/);
  assert.match(plan, /\n1 公里  00:06:00 \/ 00:06:00\n2 公里  00:12:00 \/ 00:12:00\n/);
  assert.match(plan, /终点 2\.5 公里  00:15:00 \/ 00:15:00$/);
  assert.equal(formatPacePlan({ ...input, distance: '2.' }), '');
});
