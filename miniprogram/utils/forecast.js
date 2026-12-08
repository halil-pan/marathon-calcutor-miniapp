const { MAX_TARGET_SECONDS, parseDistance, secondsFromTime } = require('./pace');
const { createTranslator } = require('../i18n/index');

const EXPONENTS = [1.05, 1.06, 1.07];
const DEFAULT_EXPONENT = EXPONENTS[1];
const defaultText = createTranslator('zh-CN');

function forecastTime(sourceDistance, sourceValue, targetDistance, exponent = DEFAULT_EXPONENT, t = defaultText) {
  const source = parseDistance(sourceDistance, t);
  const target = parseDistance(targetDistance, t);
  const sourceSeconds = secondsFromTime(sourceValue);
  const error = source.error || target.error ||
    (!sourceSeconds ? t('sourceTimeError') : '') ||
    (!EXPONENTS.includes(exponent) ? t('exponentError') : '');
  if (error) return { error };

  const seconds = Math.round(sourceSeconds * (target.units / source.units) ** exponent);
  if (seconds < 1 || seconds > MAX_TARGET_SECONDS) return { error: t('forecastTimeError') };
  return { seconds };
}

module.exports = { DEFAULT_EXPONENT, EXPONENTS, forecastTime };
