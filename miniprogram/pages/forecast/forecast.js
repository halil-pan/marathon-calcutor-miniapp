const { DEFAULT_EXPONENT, EXPONENTS, forecastTime } = require('../../utils/forecast');
const { formatDuration, parseDistance, secondsFromTime } = require('../../utils/pace');

const sourceOptions = ['5 公里', '10 公里', '半马', '自定义'];
const sourceDistances = [5, 10, 21.0975];
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));

Page({
  data: {
    sourceOptions,
    sourceDistanceIndex: 1,
    sourceDistance: '',
    sourceDistanceInitialValue: '',
    timeRanges: [range(24), range(60), range(60)],
    sourceValue: null,
    emptyTime: [0, 0, 0],
    sourceText: '',
    exponentOptions: EXPONENTS,
    exponent: DEFAULT_EXPONENT,
    targetDistance: '',
    forecastSeconds: 0,
    forecastText: '',
    error: ''
  },
  onLoad({ distance = '' } = {}) {
    this.updateForecast({ targetDistance: distance });
  },
  onSourceDistanceChange(event) {
    const sourceDistanceIndex = Number(event.currentTarget.dataset.index);
    if (sourceDistanceIndex === this.data.sourceDistanceIndex) return;
    const patch = { sourceDistanceIndex };
    if (sourceDistanceIndex === sourceDistances.length) {
      patch.sourceDistanceInitialValue = this.data.sourceDistance;
    }
    this.updateForecast(patch);
  },
  onCustomInput(event) {
    this.updateForecast({ sourceDistance: event.detail.value });
  },
  dismissKeyboard() { wx.hideKeyboard(); },
  onTimeChange(event) {
    const sourceValue = event.detail.value.map(Number);
    this.updateForecast({ sourceValue, sourceText: formatDuration(secondsFromTime(sourceValue)) });
  },
  onExponentChange(event) {
    this.updateForecast({ exponent: Number(event.currentTarget.dataset.exponent) });
  },
  onUseTarget() {
    const { forecastSeconds } = this.data;
    if (!forecastSeconds) return;
    this.getOpenerEventChannel().emit('applyTarget', forecastSeconds);
    wx.navigateBack();
  },
  updateForecast(patch) {
    const state = { ...this.data, ...patch };
    const sourceDistance = sourceDistances[state.sourceDistanceIndex] ?? state.sourceDistance;
    const { seconds = 0, error = '' } = state.sourceValue
      ? forecastTime(sourceDistance, state.sourceValue, state.targetDistance, state.exponent)
      : { error: parseDistance(sourceDistance).error || parseDistance(state.targetDistance).error };
    this.setData({ ...patch, forecastSeconds: seconds, forecastText: seconds ? formatDuration(seconds) : '', error });
  }
});
