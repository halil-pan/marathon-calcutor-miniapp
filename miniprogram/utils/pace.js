// Pure CommonJS: shared by the native Mini Program and node --test.
const DISTANCE_SCALE = 10000;
const MAX_DISTANCE_KM = 1000;
const MAX_TARGET_SECONDS = 86399;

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

function calculate({ distance, targetValue, startValue } = {}) {
  const parsed = parseDistance(distance);
  const targetSeconds = secondsFromTime(targetValue);
  const startSeconds = secondsFromTime(startValue);
  const error = parsed.error ||
    (targetSeconds === null || targetSeconds === 0 ? '目标时间须在 00:00:01～23:59:59 之间' : '') ||
    (startSeconds === null ? '请选择有效的开始时间（00:00:00～23:59:59）' : '');
  if (error) return { ok: false, error, paceText: '', rows: [] };

  const distanceKm = parsed.units / DISTANCE_SCALE;
  const paceSeconds = targetSeconds / distanceKm;
  const rows = [];
  for (let i = 1; i <= Math.ceil(distanceKm); i += 1) {
    const units = Math.min(i * DISTANCE_SCALE, parsed.units);
    // Each cumulative value comes directly from the exact total and distance.
    // Never sum rounded split/pace strings; the final row is the target itself.
    const elapsedSeconds = units === parsed.units ? targetSeconds : targetSeconds * units / parsed.units;
    rows.push({ km: String(units / DISTANCE_SCALE), elapsedSeconds: Math.round(elapsedSeconds),
      time: formatDuration(elapsedSeconds), finishTime: formatArrival(startSeconds + elapsedSeconds) });
  }
  return { ok: true, error: '', distanceKm, targetSeconds, paceSeconds, paceText: formatPace(paceSeconds), rows };
}

// Preset distance changes retain the most recent valid pace. Custom typing keeps
// the target time. An out-of-range converted duration keeps the existing target.
function targetForDistance(distance, paceSeconds, currentTarget) {
  const parsed = parseDistance(distance);
  const seconds = parsed.error ? NaN : Math.round(parsed.units / DISTANCE_SCALE * paceSeconds);
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > MAX_TARGET_SECONDS) {
    return { value: currentTarget.slice(), notice: '按当前配速换算超出目标时间范围，已保留原目标时间，请调整。' };
  }
  return { value: timeFromSeconds(seconds), notice: '' };
}

module.exports = { calculate, parseDistance, secondsFromTime, timeFromSeconds, formatDuration,
  formatPace, formatArrival, targetForDistance, MAX_DISTANCE_KM, MAX_TARGET_SECONDS };
