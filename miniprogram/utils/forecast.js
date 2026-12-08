const { DISTANCE_SCALE, MAX_TARGET_SECONDS, parseDistance } = require('./pace');
const { createTranslator } = require('../i18n/index');

const MIN_RACE_UNITS = 15000;
const MAX_RACE_UNITS = 421950;
const MIN_RACE_SECONDS = 210;
const MAX_RACE_SECONDS = 12600;
const defaultText = createTranslator('zh-CN');

// Daniels–Gilbert: speed in metres per minute, duration in minutes.
function vdotAt(units, seconds) {
  const minutes = seconds / 60;
  const speed = units / (DISTANCE_SCALE / 1000) / minutes;
  const oxygenCost = -4.6 + 0.182258 * speed + 0.000104 * speed ** 2;
  const fraction = 0.8 + 0.1894393 * Math.exp(-0.012778 * minutes)
    + 0.2989558 * Math.exp(-0.1932605 * minutes);
  return oxygenCost / fraction;
}

function racePerformance(distance, seconds, t = defaultText) {
  const { units, error } = parseDistance(distance, t);
  if (error) return { error };
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_TARGET_SECONDS) {
    return { error: t('sourceTimeError') };
  }
  if (units < MIN_RACE_UNITS || units > MAX_RACE_UNITS) return { error: t('sourceDistanceRange') };
  if (seconds < MIN_RACE_SECONDS || seconds > MAX_RACE_SECONDS) return { error: t('sourceTimeRange') };
  const vdot = vdotAt(units, seconds);
  if (vdot < 10 || vdot > 100) return { error: t('sourcePaceRange') };
  return { units, seconds, vdot };
}

function equivalentTime(race, distance, t = defaultText) {
  const { units, error } = parseDistance(distance, t);
  if (error) return { error };
  let seconds = race.seconds;
  if (units !== race.units) {
    // Search over all times that still round to a duration accepted by the home page.
    let low = 0.5;
    let high = MAX_TARGET_SECONDS + 0.5;
    if (vdotAt(units, low) < race.vdot || vdotAt(units, high) >= race.vdot) {
      return { error: t('forecastTimeError') };
    }
    while (high - low > 0.000001) {
      const middle = (low + high) / 2;
      if (vdotAt(units, middle) > race.vdot) low = middle;
      else high = middle;
    }
    seconds = Math.round((low + high) / 2);
  }
  return {
    seconds,
    paceSeconds: seconds * DISTANCE_SCALE / units,
    extrapolated: units < MIN_RACE_UNITS || units > MAX_RACE_UNITS ||
      seconds < MIN_RACE_SECONDS || seconds > MAX_RACE_SECONDS
  };
}

module.exports = { racePerformance, equivalentTime };
