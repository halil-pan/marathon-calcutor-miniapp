const { calculate, normalizeCheckpointUnits, secondsFromTime } = require('./pace');

const VERSION = 1;
const LAST_STATE_KEY = 'pace-plan:last-state';
const FAVORITES_KEY = 'pace-plan:favorites';
const MAX_FAVORITES = 10;
const MAX_NAME_LENGTH = 24;
const WRITE_INTERVAL = 400;
const distances = [5, 10, 21.0975, 42.195];
const splitModes = ['key', 'kilometers', 'custom'];

function snapshotState(state) {
  const { distanceIndex, customDistance, mode, targetValue, paceValue, startValue, splitSelection, checkpointUnits } = state;
  return {
    distanceIndex, customDistance, mode, splitSelection,
    ...(Array.isArray(checkpointUnits) && { checkpointUnits: normalizeCheckpointUnits(checkpointUnits) }),
    targetValue: targetValue.slice(),
    paceValue: paceValue.slice(),
    startValue: startValue && startValue.slice()
  };
}

function validState(state) {
  if (!state || typeof state !== 'object') return false;
  const { distanceIndex, customDistance, mode, targetValue, paceValue, startValue, splitSelection } = state;
  if (!Number.isInteger(distanceIndex) || distanceIndex < 0 || distanceIndex > distances.length ||
      typeof customDistance !== 'string' || !/^\d*(?:\.\d*)?$/.test(customDistance) || customDistance.length > 9 ||
      !['target', 'pace'].includes(mode) || (splitSelection !== '' && !splitModes.includes(splitSelection)) ||
      ![targetValue, paceValue, ...(startValue === null ? [] : [startValue])]
        .every(value => Number.isInteger(secondsFromTime(value)))) return false;

  const distance = distances[distanceIndex] ?? customDistance;
  return calculate({
    distance, targetValue, paceValue: mode === 'pace' ? paceValue : undefined,
    startValue: startValue ?? undefined, keySplits: true
  }).ok;
}

function createPlanStorage(api) {
  let pendingState;
  let timer;
  let lastWritten;

  function read(key) {
    try {
      const entry = api.getStorageSync(key);
      return entry && entry.version === VERSION ? entry.value : undefined;
    } catch {
      return undefined;
    }
  }

  function write(key, value) {
    try {
      api.setStorageSync(key, { version: VERSION, value });
      return true;
    } catch {
      return false;
    }
  }

  function flushLastState() {
    clearTimeout(timer);
    timer = undefined;
    if (!pendingState) return;
    const serialized = JSON.stringify(pendingState);
    if (serialized !== lastWritten && write(LAST_STATE_KEY, pendingState)) lastWritten = serialized;
    pendingState = undefined;
  }

  return {
    loadLastState() {
      const value = read(LAST_STATE_KEY);
      if (!validState(value)) return null;
      const state = snapshotState(value);
      lastWritten = JSON.stringify(state);
      return state;
    },
    queueLastState(state) {
      pendingState = snapshotState(state);
      if (timer === undefined) timer = setTimeout(flushLastState, WRITE_INTERVAL);
    },
    flushLastState,
    loadFavorites() {
      const value = read(FAVORITES_KEY);
      if (!Array.isArray(value)) return [];
      const favorites = [];
      const seen = new Set();
      for (const entry of value) {
        if (!entry || typeof entry.name !== 'string' || !entry.name.trim() ||
            Array.from(entry.name).length > MAX_NAME_LENGTH || !Number.isSafeInteger(entry.updatedAt) ||
            entry.updatedAt <= 0 || seen.has(entry.updatedAt) || !validState(entry.state)) continue;
        seen.add(entry.updatedAt);
        favorites.push({ name: entry.name.trim(), updatedAt: entry.updatedAt, state: snapshotState(entry.state) });
        if (favorites.length === MAX_FAVORITES) break;
      }
      return favorites;
    },
    saveFavorites(favorites) {
      return write(FAVORITES_KEY, favorites);
    }
  };
}

module.exports = { createPlanStorage, snapshotState, distances, splitModes, MAX_FAVORITES, MAX_NAME_LENGTH };
