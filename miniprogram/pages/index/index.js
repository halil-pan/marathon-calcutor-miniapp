const { calculate, formatDuration, formatPacePlan, parseDistance, secondsFromTime, timeFromSeconds, MAX_TARGET_SECONDS, PACE_TOLERANCES } = require('../../utils/pace');
const distanceOptions = ['5 公里', '10 公里', '半马', '全马', '自定义'];
const distances = [5, 10, 21.0975, 42.195];
const targetPresets = [[25, 30, 35], [45, 50, 60], [90, 105, 120], [210, 240, 270], []]
  .map(minutes => minutes.map(value => ({ seconds: value * 60, label: formatDuration(value * 60).slice(0, 5) })));
const defaultTargetValue = [4, 0, 0];
const defaultStartPickerValue = [7, 0, 0];
const DISTANCE_DEBOUNCE_MS = 180;
const MAX_KILOMETER_ROWS = 300;
const SPLIT_BATCH_SIZE = 50;
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));
const strategyOptions = [
  { value: 'even', label: '均匀配速' },
  { value: 'negative', label: '负分段' },
  { value: 'positive', label: '正分段' }
];

function calculationInput(state) {
  return {
    distance: distances[state.distanceIndex] ?? state.customDistance,
    targetValue: state.targetValue,
    paceValue: state.mode === 'pace' ? state.paceValue : undefined,
    startValue: state.startValue || undefined,
    strategy: state.strategy,
    deltaSeconds: state.deltaValue[0] * 60 + state.deltaValue[1],
    paceTolerance: state.paceTolerance
  };
}

function secondsFromQuery(value) {
  if (typeof value !== 'string' || !/^\d{1,5}$/.test(value)) return null;
  const seconds = Number(value);
  return seconds <= MAX_TARGET_SECONDS ? seconds : null;
}

function pacePlanPatch(query) {
  if (query.pacePlan !== '1') return {};
  const { distanceKm, mode, split } = query;
  const seconds = secondsFromQuery(query.seconds);
  const startSeconds = query.startSeconds === undefined ? null : secondsFromQuery(query.startSeconds);
  if (parseDistance(distanceKm).error || !seconds || !['target', 'pace'].includes(mode) ||
      !['key', 'kilometers'].includes(split) ||
      (query.startSeconds !== undefined && startSeconds === null)) return {};

  const distanceIndex = distances.indexOf(Number(distanceKm));
  const customDistance = distanceIndex === -1 ? String(Number(distanceKm)) : '';
  const value = timeFromSeconds(seconds);
  const startValue = startSeconds === null ? null : timeFromSeconds(startSeconds);
  return {
    distanceIndex: distanceIndex === -1 ? distances.length : distanceIndex,
    customDistance,
    customDistanceInitialValue: customDistance,
    mode,
    [`${mode}Value`]: value,
    [`${mode}PickerValue`]: value.slice(),
    startValue,
    startPickerValue: (startValue || defaultStartPickerValue).slice(),
    splitSelection: split
  };
}

Page({
  data: {
    distanceOptions,
    distanceIndex: 3,
    customDistance: '',
    customDistanceInitialValue: '',
    timeRanges: [range(24), range(60), range(60)],
    mode: 'target',
    strategyOptions,
    strategy: 'even',
    deltaRanges: [range(31), range(60)],
    deltaValue: [0, 0],
    deltaPickerValue: [0, 0],
    deltaText: '',
    strategyError: '',
    targetValue: defaultTargetValue.slice(),
    targetPickerValue: defaultTargetValue.slice(),
    paceValue: [0, 6, 0],
    pacePickerValue: [0, 6, 0],
    startValue: defaultStartPickerValue.slice(),
    startPickerValue: defaultStartPickerValue.slice(),
    splitSelection: '',
    targetPresets: [],
    selectedTargetSeconds: 0,
    distanceText: '',
    targetText: '',
    startText: '',
    error: '',
    paceText: '',
    paceTolerances: PACE_TOLERANCES,
    paceTolerance: 0,
    paceRangeText: '',
    paceInputText: '',
    finishDuration: '',
    finishArrival: '',
    halfwayText: '',
    finishDistance: '',
    keySplits: false,
    canChooseSplits: false,
    splitLimitText: '',
    isFullMarathon: false,
    rows: []
  },
  onLoad(query = {}) {
    this.updateCalculation(pacePlanPatch(query));
  },
  onUnload() {
    clearTimeout(this._distanceTimer);
    this._pendingDistance = undefined;
    this._result = null;
  },
  onDistanceChange(event) {
    const distanceIndex = Number(event.currentTarget.dataset.index);
    if (distanceIndex === this.data.distanceIndex) return;
    const patch = { distanceIndex, splitSelection: '' };
    if (distanceIndex === distances.length) {
      // Restore the last edit when the field mounts, without writing back on each keypress.
      patch.customDistanceInitialValue = this.data.customDistance;
    }
    this.updateCalculation(patch);
  },
  onCustomInput(event) {
    this._pendingDistance = event.detail.value;
    clearTimeout(this._distanceTimer);
    this._distanceTimer = setTimeout(() => this.updateCalculation(), DISTANCE_DEBOUNCE_MS);
  },
  onModeChange(event) {
    const mode = event.currentTarget.dataset.mode;
    if (mode === this.data.mode) return;
    if (this._pendingDistance !== undefined) this.updateCalculation();
    const patch = { mode };
    const result = this._result;
    if (result.ok) {
      const seconds = mode === 'pace' ? Math.round(result.paceSeconds) : result.targetSeconds;
      if (seconds >= 1 && seconds <= MAX_TARGET_SECONDS) {
        const value = timeFromSeconds(seconds);
        patch[`${mode}Value`] = value;
        patch[`${mode}PickerValue`] = value.slice();
      }
    }
    this.updateCalculation(patch);
  },
  onTargetPreset(event) {
    const value = timeFromSeconds(Number(event.currentTarget.dataset.seconds));
    this.updateCalculation({ targetValue: value, targetPickerValue: value.slice() });
  },
  onStrategyChange(event) {
    this.updateCalculation({ strategy: event.currentTarget.dataset.strategy });
  },
  onPaceToleranceChange(event) {
    const paceTolerance = Number(event.currentTarget.dataset.seconds);
    if (paceTolerance !== this.data.paceTolerance) this.updateCalculation({ paceTolerance });
  },
  onSplitChange(event) {
    this.updateCalculation({ splitSelection: event.currentTarget.dataset.split });
  },
  onTimeColumnChange(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = this.data[`${kind}PickerValue`].slice();
    value[event.detail.column] = event.detail.value;
    this.setData({ [`${kind}PickerValue`]: value });
  },
  onTimeChange(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = event.detail.value.map(Number);
    this.updateCalculation({ [`${kind}Value`]: value, [`${kind}PickerValue`]: value.slice() });
  },
  onTimeCancel(event) {
    const kind = event.currentTarget.dataset.kind;
    const value = this.data[`${kind}Value`] || defaultStartPickerValue;
    this.setData({ [`${kind}PickerValue`]: value.slice() });
  },
  onClearStart() {
    this.updateCalculation({ startValue: null, startPickerValue: defaultStartPickerValue.slice() });
  },
  onCopyPlan() {
    const data = formatPacePlan(calculationInput(this.data));
    if (!data) return;
    wx.setClipboardData({
      data,
      fail() {
        wx.showToast({ title: '复制失败，请重试', icon: 'none' });
      }
    });
  },
  dismissKeyboard() { wx.hideKeyboard(); },
  updateCalculation(patch = {}) {
    clearTimeout(this._distanceTimer);
    this._distanceTimer = undefined;
    if (this._pendingDistance !== undefined) {
      patch = { customDistance: this._pendingDistance, ...patch };
      this._pendingDistance = undefined;
    }
    const state = Object.assign({}, this.data, patch);
    const input = calculationInput(state);
    const presetDistance = distances[state.distanceIndex];
    const distanceKm = Number(input.distance);
    const canChooseSplits = distanceKm > 5;
    const requestedKeySplits = state.splitSelection ? state.splitSelection === 'key' : distanceKm > 10;
    const splitLimited = canChooseSplits && !requestedKeySplits && distanceKm > MAX_KILOMETER_ROWS;
    const keySplits = canChooseSplits && (requestedKeySplits || splitLimited);
    const targetSeconds = secondsFromTime(state.targetValue);
    const result = calculate({ ...input, keySplits });
    this._result = result;
    const finish = result.rows[result.rows.length - 1];
    const firstRows = result.rows.slice(0, SPLIT_BATCH_SIZE);
    this.setData(Object.assign({}, patch, {
      targetPresets: targetPresets[state.distanceIndex],
      selectedTargetSeconds: targetSeconds,
      distanceText: presetDistance > 10 ? `${presetDistance} 公里` : '',
      targetText: formatDuration(targetSeconds),
      paceInputText: formatDuration(secondsFromTime(state.paceValue)),
      startText: state.startValue ? formatDuration(secondsFromTime(state.startValue)) : '',
      deltaText: state.deltaValue.map(value => String(value).padStart(2, '0')).join(':'),
      strategyError: result.strategyError || '',
      error: result.error,
      paceText: result.paceText,
      paceRangeText: result.paceRangeText || '',
      finishDuration: finish ? finish.time : '',
      finishArrival: finish ? finish.finishTime : '',
      halfwayText: result.halfway ? result.halfway.finishTime || result.halfway.time : '',
      finishDistance: finish ? finish.km : '',
      keySplits,
      canChooseSplits,
      splitLimitText: splitLimited ? `逐公里超过 ${MAX_KILOMETER_ROWS} 行，已按 5 公里分段显示。` : '',
      isFullMarathon: Boolean(result.halfway),
      rows: firstRows
    }), firstRows.length < result.rows.length ? () => this.appendSplitRows(result, firstRows.length) : undefined);
  },
  appendSplitRows(result, offset) {
    if (result !== this._result) return;
    const patch = {};
    const end = Math.min(offset + SPLIT_BATCH_SIZE, result.rows.length);
    for (let index = offset; index < end; index += 1) {
      patch[`rows[${index}]`] = result.rows[index];
    }
    this.setData(patch, end < result.rows.length ? () => this.appendSplitRows(result, end) : undefined);
  }
});
