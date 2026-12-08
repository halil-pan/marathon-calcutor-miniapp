const assert = require('node:assert/strict');
const test = require('node:test');
const { EXPONENTS, forecastTime } = require('../miniprogram/utils/forecast');
const { formatDuration } = require('../miniprogram/utils/pace');

test('50 minutes for 10 km forecasts exact half and full marathon times', () => {
  const half = forecastTime(10, [0, 50, 0], 21.0975);
  const full = forecastTime(10, [0, 50, 0], 42.195);
  assert.deepEqual(half, { seconds: 6619 });
  assert.deepEqual(full, { seconds: 13801 });
  assert.equal(formatDuration(half.seconds), '01:50:19');
  assert.equal(formatDuration(full.seconds), '03:50:01');
});

test('equal distances preserve the input time at every supported exponent', () => {
  for (const exponent of EXPONENTS) {
    assert.deepEqual(forecastTime(10, [0, 50, 0], '10.0000', exponent), { seconds: 3000 });
    assert.deepEqual(forecastTime('0.0001', [0, 0, 1], 0.0001, exponent), { seconds: 1 });
    assert.deepEqual(forecastTime(1000, [23, 59, 59], 1000, exponent), { seconds: 86399 });
  }
});

test('raising the exponent changes longer and shorter distance estimates monotonically', () => {
  const times = distance => EXPONENTS.map(exponent => forecastTime(10, [0, 50, 0], distance, exponent).seconds);
  const longer = times(42.195);
  const shorter = times(5);
  assert.ok(longer[0] < longer[1] && longer[1] < longer[2]);
  assert.ok(shorter[0] > shorter[1] && shorter[1] > shorter[2]);
});

test('rejects invalid distances, time values and unsupported exponents', () => {
  for (const distance of ['', '10.', '1.00001', 0, 1000.0001, null]) {
    assert.match(forecastTime(distance, [0, 50, 0], 42.195).error, /距离/);
    assert.match(forecastTime(10, [0, 50, 0], distance).error, /距离/);
  }
  for (const value of [null, [0, 0, 0], [24, 0, 0], [0, 60, 0], ['0', 50, 0]]) {
    assert.match(forecastTime(10, value, 42.195).error, /用时须在 00:00:01～23:59:59 之间/);
  }
  for (const exponent of [1.04, 1.08, '1.06', NaN]) {
    assert.match(forecastTime(10, [0, 50, 0], 42.195, exponent).error, /指数/);
  }
});

test('estimates outside the calculator time range cannot be applied as targets', () => {
  assert.match(forecastTime(0.0001, [23, 59, 59], 1000).error, /估算用时/);
  assert.match(forecastTime(1000, [0, 0, 1], 0.0001).error, /估算用时/);
});
