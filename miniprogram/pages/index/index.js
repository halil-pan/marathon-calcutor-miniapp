const { calculate, formatDuration, formatPace, formatPacePlan, parseDistance, secondsFromTime, timeFromSeconds, MAX_TARGET_SECONDS } = require('../../utils/pace');
const distanceOptions = ['5 公里', '10 公里', '半马', '全马', '自定义'];
const distances = [5, 10, 21.0975, 42.195];
const targetPresets = [[25, 30, 35], [45, 50, 60], [90, 105, 120], [210, 240, 270], []]
  .map(minutes => minutes.map(value => ({ seconds: value * 60, label: formatDuration(value * 60).slice(0, 5) })));
const pacePresets = [270, 300, 330, 360, 390, 420]
  .map(seconds => ({ seconds, label: formatPace(seconds).replace(/^0/, '') }));
const defaultTargetValue = [4, 0, 0];
const defaultStartPickerValue = [7, 0, 0];
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));

function calculationInput(state) {
  return {
    distance: distances[state.distanceIndex] ?? state.customDistance,
    targetValue: state.targetValue,
    paceValue: state.mode === 'pace' ? state.paceValue : undefined,
    startValue: state.startValue || undefined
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
    targetValue: defaultTargetValue.slice(),
    targetPickerValue: defaultTargetValue.slice(),
    paceValue: [0, 6, 0],
    pacePickerValue: [0, 6, 0],
    startValue: defaultStartPickerValue.slice(),
    startPickerValue: defaultStartPickerValue.slice(),
    splitSelection: '',
    targetPresets: [],
    pacePresets,
    selectedTargetSeconds: 0,
    selectedPaceSeconds: 0,
    distanceText: '',
    targetText: '',
    startText: '',
    error: '',
    paceText: '',
    paceInputText: '',
    finishDuration: '',
    finishArrival: '',
    halfwayText: '',
    finishDistance: '',
    keySplits: false,
    canChooseSplits: false,
    isFullMarathon: false,
    rows: []
  },
  onLoad(query = {}) {
    this.updateCalculation(pacePlanPatch(query));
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
    this.updateCalculation({ customDistance: event.detail.value });
  },
  onModeChange(event) {
    const mode = event.currentTarget.dataset.mode;
    const previousMode = this.data.mode;
    if (mode === previousMode) return;
    const patch = { mode };
    // Keep the original input when returning from an unedited, rounded conversion.
    if (mode === this._modeSource) {
      this.updateCalculation(patch);
      return;
    }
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
    if (patch[`${mode}Value`]) this._modeSource = previousMode;
  },
  onTimePreset(event) {
    const { kind, seconds } = event.currentTarget.dataset;
    const value = timeFromSeconds(Number(seconds));
    this.updateCalculation({ [`${kind}Value`]: value, [`${kind}PickerValue`]: value.slice() });
  },
  onOpenForecast() {
    const { distance } = calculationInput(this.data);
    const { error } = parseDistance(distance);
    if (error) {
      wx.showToast({ title: error, icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/forecast/forecast?distance=${encodeURIComponent(distance)}`,
      events: {
        applyTarget: seconds => this.updateCalculation({ targetValue: timeFromSeconds(seconds), mode: 'target' })
      }
    });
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
    if (patch.targetValue || patch.paceValue || patch.distanceIndex !== undefined || patch.customDistance !== undefined) {
      this._modeSource = undefined;
    }
    const state = Object.assign({}, this.data, patch);
    const input = calculationInput(state);
    const presetDistance = distances[state.distanceIndex];
    const distanceKm = Number(input.distance);
    const canChooseSplits = distanceKm > 5;
    const keySplits = canChooseSplits && (state.splitSelection ? state.splitSelection === 'key' : distanceKm > 10);
    const targetSeconds = secondsFromTime(state.targetValue);
    const paceSeconds = secondsFromTime(state.paceValue);
    const result = calculate({ ...input, keySplits });
    this._result = result;
    const finish = result.rows[result.rows.length - 1];
    this.setData(Object.assign({}, patch, {
      ...(patch.targetValue && { targetPickerValue: state.targetValue.slice() }),
      targetPresets: targetPresets[state.distanceIndex],
      selectedTargetSeconds: targetSeconds,
      selectedPaceSeconds: paceSeconds,
      distanceText: presetDistance > 10 ? `${presetDistance} 公里` : '',
      targetText: formatDuration(targetSeconds),
      paceInputText: formatDuration(paceSeconds),
      startText: state.startValue ? formatDuration(secondsFromTime(state.startValue)) : '',
      error: result.error,
      paceText: result.paceText,
      finishDuration: finish ? finish.time : '',
      finishArrival: finish ? finish.finishTime : '',
      halfwayText: result.halfway ? result.halfway.finishTime || result.halfway.time : '',
      finishDistance: finish ? finish.km : '',
      keySplits,
      canChooseSplits,
      isFullMarathon: Boolean(result.halfway),
      rows: result.rows
    }));
  }
});
