const { MAX_TARGET_SECONDS, parseDistance, secondsFromTime } = require('./pace');

const EXPONENTS = [1.05, 1.06, 1.07];
const DEFAULT_EXPONENT = EXPONENTS[1];
const timeRange = '用时须在 00:00:01～23:59:59 之间';

function forecastTime(sourceDistance, sourceValue, targetDistance, exponent = DEFAULT_EXPONENT) {
  const source = parseDistance(sourceDistance);
  const target = parseDistance(targetDistance);
  const sourceSeconds = secondsFromTime(sourceValue);
  const error = source.error || target.error ||
    (!sourceSeconds ? `已有成绩${timeRange}` : '') ||
    (!EXPONENTS.includes(exponent) ? '请选择 1.05、1.06 或 1.07 的指数' : '');
  if (error) return { error };

  const seconds = Math.round(sourceSeconds * (target.units / source.units) ** exponent);
  if (seconds < 1 || seconds > MAX_TARGET_SECONDS) return { error: `估算${timeRange}` };
  return { seconds };
}

module.exports = { DEFAULT_EXPONENT, EXPONENTS, forecastTime };
