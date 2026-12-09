const { MAX_TARGET_SECONDS } = require('./pace');

function parseDurationInput(value) {
  const match = /^(?:(\d{1,2}):)?(\d{1,4}):([0-5]\d)$/.exec(value.trim().normalize('NFKC'));
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  if (hours && (minutes.length > 2 || Number(minutes) > 59)) return null;
  const total = Number(hours || 0) * 3600 + Number(minutes) * 60 + Number(seconds);
  return total > 0 && total <= MAX_TARGET_SECONDS ? total : null;
}

module.exports = { parseDurationInput };
