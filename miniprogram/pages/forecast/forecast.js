const { DEFAULT_EXPONENT, EXPONENTS, forecastTime } = require('../../utils/forecast');
const { formatDuration, parseDistance, secondsFromTime } = require('../../utils/pace');
const { messagesFor, createTranslator, distanceLabels, normalizeDistanceInput } = require('../../i18n/index');

const sourceDistances = [5, 10, 21.0975];
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));

function languagePatch(locale) {
  const m = messagesFor(locale);
  return { locale, m, sourceOptions: [...distanceLabels(m).slice(0, sourceDistances.length), m.custom] };
}

Page({
  data: {
    ...languagePatch('zh-CN'),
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
    const locale = getApp().languageSettings.getLocale();
    this.updateForecast({ ...languagePatch(locale), targetDistance: distance });
  },
  onShow() {
    const locale = getApp().languageSettings.getLocale();
    if (locale !== this.data.locale) this.updateForecast(languagePatch(locale));
    wx.setNavigationBarTitle({ title: this.data.m.forecastTitle });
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
    this.updateForecast({ sourceDistance: normalizeDistanceInput(event.detail.value) });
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
    const t = createTranslator(state.locale);
    const sourceDistance = sourceDistances[state.sourceDistanceIndex] ?? state.sourceDistance;
    const { seconds = 0, error = '' } = state.sourceValue
      ? forecastTime(sourceDistance, state.sourceValue, state.targetDistance, state.exponent, t)
      : { error: parseDistance(sourceDistance, t).error || parseDistance(state.targetDistance, t).error };
    this.setData({ ...patch, forecastSeconds: seconds, forecastText: seconds ? formatDuration(seconds) : '', error });
  }
});
