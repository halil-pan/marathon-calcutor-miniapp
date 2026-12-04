const { calculate, targetForDistance, formatDuration, secondsFromTime } = require('../../utils/pace');
const distanceOptions = ['5 公里', '10 公里', '半马（21.0975 公里）', '全马（42.195 公里）', '自定义'];
const distances = [5, 10, 21.0975, 42.195];
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));

Page({
  data: {
    distanceOptions,
    distanceIndex: 3,
    customDistance: '',
    customDistanceInitialValue: '',
    timeRanges: [range(24), range(60), range(60)],
    targetValue: [4, 13, 10],
    targetPickerValue: [4, 13, 10],
    startValue: [8, 0, 0],
    startPickerValue: [8, 0, 0],
    targetText: '04:13:10',
    startText: '08:00:00',
    error: '',
    notice: '',
    paceText: '',
    rows: []
  },
  onLoad() {
    this._lastValidPace = 360;
    this.updateCalculation();
  },
  onDistanceChange(event) {
    const distanceIndex = Number(event.detail.value);
    if (!Number.isInteger(distanceIndex) || distanceIndex < 0 || distanceIndex > 4) return;
    const patch = { distanceIndex, notice: '' };
    if (distanceIndex === 4 && this.data.distanceIndex !== 4) {
      // Restore the last edit when the field mounts, without writing back on each keypress.
      patch.customDistanceInitialValue = this.data.customDistance;
    } else if (distanceIndex !== 4) {
      const target = targetForDistance(distances[distanceIndex], this._lastValidPace, this.data.targetValue);
      patch.targetValue = target.value;
      patch.targetPickerValue = target.value.slice();
      patch.notice = target.notice;
    }
    this.updateCalculation(patch);
  },
  onCustomInput(event) {
    this.updateCalculation({ customDistance: event.detail.value, notice: '' });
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
    this.updateCalculation({ [`${kind}Value`]: value, [`${kind}PickerValue`]: value.slice(), notice: '' });
  },
  onTimeCancel(event) {
    const kind = event.currentTarget.dataset.kind;
    this.setData({ [`${kind}PickerValue`]: this.data[`${kind}Value`].slice() });
  },
  dismissKeyboard() { wx.hideKeyboard(); },
  updateCalculation(patch = {}) {
    const state = Object.assign({}, this.data, patch);
    const result = calculate({
      distance: state.distanceIndex === 4 ? state.customDistance : distances[state.distanceIndex],
      targetValue: state.targetValue,
      startValue: state.startValue
    });
    if (result.ok) this._lastValidPace = result.paceSeconds;
    this.setData(Object.assign({}, patch, {
      targetText: formatDuration(secondsFromTime(state.targetValue)),
      startText: formatDuration(secondsFromTime(state.startValue)),
      error: result.error,
      paceText: result.paceText,
      rows: result.rows
    }));
  }
});
