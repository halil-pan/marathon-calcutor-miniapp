const assert = require('node:assert/strict');
const test = require('node:test');
const { racePerformance, equivalentTime } = require('../miniprogram/utils/forecast');
const { calculate, formatDuration, timeFromSeconds } = require('../miniprogram/utils/pace');

test('10 km in 50 minutes produces the Daniels–Gilbert score and equivalent times', () => {
  const race = racePerformance(10, 3000);
  assert.ok(Math.abs(race.vdot - 40.01205049340948) < 1e-12);
  const targets = [5, 10, 21.0975, 42.195].map(distance => equivalentTime(race, distance));
  assert.deepEqual(targets.map(result => formatDuration(result.seconds)),
    ['00:24:06', '00:50:00', '01:50:52', '03:49:34']);
  assert.deepEqual(targets.map(result => result.extrapolated), [false, false, false, true]);
});

test('matches the original time at the same distance and accepts valid custom distances', () => {
  const race = racePerformance('12.3450', 3601);
  assert.equal(equivalentTime(race, 12.345).seconds, 3601);
  const result = equivalentTime(race, 15.375);
  assert.equal(result.extrapolated, false);
  assert.ok(result.seconds > race.seconds);
  assert.equal(result.paceSeconds, result.seconds / 15.375);
  assert.equal(equivalentTime(race, 1).extrapolated, true);
  assert.equal(equivalentTime(race, 50).extrapolated, true);
});

test('uses existing distance validation and rejects invalid elapsed times', () => {
  const race = racePerformance(10, 3000);
  for (const distance of ['', '10.', '1.00001', 0, 1000.0001, null]) {
    assert.match(racePerformance(distance, 3000).error, /距离/);
    assert.match(equivalentTime(race, distance).error, /距离/);
  }
  for (const seconds of [null, 0, -1, 3000.5, '3000', NaN, Infinity, 86400]) {
    assert.match(racePerformance(10, seconds).error, /00:00:01～23:59:59/);
  }
});

test('validates the model distance, duration and pace boundaries', () => {
  const key = value => value;
  assert.ok(racePerformance(1.5, 210).vdot);
  assert.ok(racePerformance(42.195, 12600).vdot);
  assert.equal(racePerformance(1.4999, 210, key).error, 'sourceDistanceRange');
  assert.equal(racePerformance(42.1951, 12600, key).error, 'sourceDistanceRange');
  assert.equal(racePerformance(1.5, 209, key).error, 'sourceTimeRange');
  assert.equal(racePerformance(42.195, 12601, key).error, 'sourceTimeRange');
  assert.equal(racePerformance(42.195, 210, key).error, 'sourcePaceRange');
  assert.equal(racePerformance(1.5, 12600, key).error, 'sourcePaceRange');
});

test('blocks targets outside the calculator’s time range', () => {
  const race = racePerformance(10, 3000);
  for (const distance of [0.0001, 1000]) {
    assert.match(equivalentTime(race, distance).error, /超出首页可用范围/);
  }
});

test('the equivalent pace uses the same whole-second target as the home calculator', () => {
  const distance = 42.195;
  const equivalent = equivalentTime(racePerformance(10, 3000), distance);
  const applied = calculate({ distance, targetValue: timeFromSeconds(equivalent.seconds), keySplits: true });
  assert.deepEqual(applied, calculate({ distance, targetValue: [3, 49, 34], keySplits: true }));
  assert.equal(applied.paceSeconds, equivalent.paceSeconds);
});
