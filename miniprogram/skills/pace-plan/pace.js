// Pure CommonJS: shared by the native Mini Program and node --test.
const DISTANCE_SCALE = 10000;
const MAX_DISTANCE_KM = 1000;
const MAX_TARGET_SECONDS = 86399;
const MARATHON_UNITS = 421950;
const STRATEGY_LABELS = { even: '均匀配速', negative: '负分段', positive: '正分段' };

function parseDistance(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return { error: '请输入有效距离' };
  const text = String(raw);
  if (!/^(?:\d+|\d*\.\d{1,4})$/.test(text)) {
    return { error: '请输入有效距离，最多保留 4 位小数' };
  }
  const km = Number(text);
  if (!Number.isFinite(km) || km < 0.0001 || km > MAX_DISTANCE_KM) {
    return { error: '距离须在 0.0001～1000 公里之间' };
  }
  return { units: Math.round(km * DISTANCE_SCALE) };
}

function secondsFromTime(value) {
  if (!Array.isArray(value) || value.length !== 3 ||
      !value.every(Number.isInteger) || value[0] < 0 || value[0] > 23 ||
      value[1] < 0 || value[1] > 59 || value[2] < 0 || value[2] > 59) return null;
  return value[0] * 3600 + value[1] * 60 + value[2];
}

const pad = n => String(n).padStart(2, '0');

function timeFromSeconds(seconds) {
  const rounded = Math.round(seconds);
  return [Math.floor(rounded / 3600), Math.floor(rounded / 60) % 60, rounded % 60];
}

function formatDuration(seconds) {
  return timeFromSeconds(seconds).map(pad).join(':');
}

function formatPace(seconds) {
  const value = timeFromSeconds(seconds);
  return value[0] ? value.map(pad).join(':') : value.slice(1).map(pad).join(':');
}

function formatArrival(seconds) {
  const rounded = Math.round(seconds);
  const days = Math.floor(rounded / 86400);
  return (days ? `次日 ` : '') + formatDuration(rounded % 86400);
}

function splitUnits(finish, keySplits) {
  const step = (keySplits ? 5 : 1) * DISTANCE_SCALE;
  const splits = [];
  for (let units = step; units < finish; units += step) splits.push(units);
  if (keySplits && finish === MARATHON_UNITS) {
    const halfway = finish / 2;
    splits.splice(Math.floor(halfway / step), 0, halfway);
  }
  splits.push(finish);
  return splits;
}

function calculate({ distance, targetValue, paceValue, startValue, keySplits = false,
  strategy = 'even', deltaSeconds = 0 } = {}) {
  const parsed = parseDistance(distance);
  const byPace = paceValue !== undefined;
  const inputSeconds = secondsFromTime(byPace ? paceValue : targetValue);
  const hasStart = startValue !== undefined;
  const startSeconds = hasStart ? secondsFromTime(startValue) : null;
  const error = parsed.error ||
    (!inputSeconds ? `${byPace ? '配速' : '目标用时'}须在 00:00:01～23:59:59 之间` : '') ||
    (hasStart && startSeconds === null ? '请选择有效的起跑时刻（00:00:00～23:59:59）' : '');
  if (error) return { ok: false, error, paceText: '', rows: [] };

  const distanceKm = parsed.units / DISTANCE_SCALE;
  const inputDistanceUnits = byPace ? DISTANCE_SCALE : parsed.units;
  const paceSeconds = inputSeconds * DISTANCE_SCALE / inputDistanceUnits;
  const targetSeconds = Math.round(inputSeconds * parsed.units / inputDistanceUnits);
  if (targetSeconds < 1 || targetSeconds > MAX_TARGET_SECONDS) {
    return { ok: false, error: '按此配速计算的完赛用时须在 00:00:01～23:59:59 之间', paceText: '', rows: [] };
  }

  const activeStrategy = byPace ? 'even' : strategy;
  const delta = activeStrategy === 'even' ? 0 : deltaSeconds;
  const deltaLimit = Math.min(Math.floor(targetSeconds / 10), 1800);
  if (!Object.keys(STRATEGY_LABELS).includes(activeStrategy)) {
    return { ok: false, error: '请选择有效的配速策略', paceText: '', rows: [] };
  }
  if (!Number.isInteger(delta) || delta < 0 || delta >= targetSeconds || delta > deltaLimit) {
    const error = `前后半程用时差须为 0～${deltaLimit} 秒`;
    return { ok: false, error, strategyError: error, paceText: '', rows: [] };
  }
  const signedDelta = activeStrategy === 'positive' ? -delta : delta;
  const halfwayUnits = parsed.units / 2;
  const halfElapsed = Math.round((targetSeconds + signedDelta) / 2);

  function elapsedAt(units) {
    if (!signedDelta) return inputSeconds * units / inputDistanceUnits;
    if (units <= halfwayUnits) return (targetSeconds + signedDelta) * units / parsed.units;
    const remaining = (targetSeconds - signedDelta) * (parsed.units - units);
    return (targetSeconds * parsed.units - remaining) / parsed.units;
  }

  // Calculate each split from the original input before rounding any result.
  function splitAt(units) {
    const elapsedSeconds = Math.round(elapsedAt(units));
    return {
      km: String(units / DISTANCE_SCALE),
      elapsedSeconds,
      time: formatDuration(elapsedSeconds),
      finishTime: hasStart ? formatArrival(startSeconds + elapsedSeconds) : ''
    };
  }
  const rows = splitUnits(parsed.units, keySplits).map(splitAt);
  const halfway = parsed.units === MARATHON_UNITS ? splitAt(MARATHON_UNITS / 2) : null;
  const pacing = activeStrategy === 'even' ? null : {
    strategyLabel: STRATEGY_LABELS[activeStrategy],
    firstHalfTime: formatDuration(halfElapsed),
    secondHalfTime: formatDuration(targetSeconds - halfElapsed)
  };
  return { ok: true, error: '', distanceKm, targetSeconds, paceSeconds, paceText: formatPace(paceSeconds), rows, halfway, pacing };
}

function formatPacePlan(input) {
  const result = calculate({ ...input, keySplits: Number(input.distance) > 10 });
  if (!result.ok) return '';

  const { distanceKm, paceText, rows } = result;
  const finish = rows[rows.length - 1];
  const hasStart = Boolean(finish.finishTime);
  const lines = [
    `配速计划 · ${distanceKm} 公里`,
    `平均配速 ${paceText} / 公里`,
    `完赛用时 ${finish.time}`
  ];
  if (result.pacing) {
    const { strategyLabel, firstHalfTime, secondHalfTime } = result.pacing;
    lines.push(`配速策略 ${strategyLabel}（前半程 ${firstHalfTime} / 后半程 ${secondHalfTime}）`);
  }
  if (hasStart) {
    lines.push(`起跑时刻 ${formatDuration(secondsFromTime(input.startValue))}`, `预计完赛 ${finish.finishTime}`);
  }
  lines.push('', hasStart ? '分段（累计用时 / 到达时刻）' : '分段（累计用时）');
  for (const row of rows) {
    const halfway = distanceKm === MARATHON_UNITS / DISTANCE_SCALE && Number(row.km) === distanceKm / 2;
    const point = row === finish ? '终点 ' : (halfway ? '半程 ' : '');
    const arrival = hasStart ? ` / ${row.finishTime}` : '';
    lines.push(`${point}${row.km} 公里  ${row.time}${arrival}`);
  }
  return lines.join('\n');
}

module.exports = { calculate, parseDistance, secondsFromTime, timeFromSeconds, formatDuration,
  formatPace, formatPacePlan, MAX_TARGET_SECONDS };
