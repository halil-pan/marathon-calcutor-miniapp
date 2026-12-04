const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate, targetForDistance, formatPace, parseDistance } = require('../miniprogram/utils/pace');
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

test('preset duration follows exact last valid pace and handles range overflow', () => {
  assert.deepEqual(targetForDistance(10, 360, [4, 13, 10]), { value: [1, 0, 0], notice: '' });
  const prior = run('10', [1, 23, 45]);
  assert.deepEqual(targetForDistance(5, prior.paceSeconds, [1, 23, 45]).value, [0, 41, 53]);
  const outOfRange = targetForDistance(42.195, 863990000, [23, 59, 59]);
  assert.deepEqual(outOfRange.value, [23, 59, 59]);
  assert.ok(outOfRange.notice);
});
