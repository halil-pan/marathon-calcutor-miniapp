const { racePerformance, equivalentTime } = require('../../utils/forecast');
const { DISTANCE_SCALE, formatDuration, formatPace, parseDistance,
  secondsFromTime, timeFromSeconds } = require('../../utils/pace');
const { createRaceBaselineStorage, distances } = require('../../utils/storage');
const { messagesFor, createTranslator, distanceLabels, normalizeDistanceInput } = require('../../i18n/index');

const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));
const emptyTime = [0, 0, 0];

function languagePatch(locale) {
  const m = messagesFor(locale);
  return { locale, m, sourceOptions: distanceLabels(m) };
}

function displayResult(result) {
  return result.error ? result : {
    ...result,
    time: formatDuration(result.seconds),
    pace: formatPace(result.paceSeconds)
  };
}

function displayBaseline({ distanceKm, seconds, date = '' }) {
  return { distanceKm, time: formatDuration(seconds), date };
}

Page({
  data: {
    ...languagePatch('zh-CN'),
    sourceDistanceIndex: 1,
    customIndex: distances.length,
    sourceDistance: '',
    sourceDistanceInitialValue: '',
    timeRanges: [range(24), range(60), range(60)],
    sourceValue: null,
    sourcePickerValue: emptyTime,
    sourceText: '',
    raceDate: '',
    today: '',
    baseline: null,
    baselineOnly: false,
    targetDistance: '',
    target: null,
    equivalents: [],
    hasExtrapolation: false,
    vdot: '',
    sourceError: ''
  },
  onLoad({ distance = '', mode } = {}) {
    const locale = getApp().languageSettings.getLocale();
    this._storage = createRaceBaselineStorage(wx);
    const baseline = this._storage.load();
    const now = new Date();
    const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map(value => String(value).padStart(2, '0')).join('-');
    const patch = { ...languagePatch(locale), targetDistance: distance, baselineOnly: mode === 'baseline', today };
    if (baseline) {
      const preset = distances.indexOf(baseline.distanceKm);
      const customDistance = preset < 0 ? String(baseline.distanceKm) : '';
      const sourceValue = timeFromSeconds(baseline.seconds);
      Object.assign(patch, {
        baseline: displayBaseline(baseline),
        sourceDistanceIndex: preset < 0 ? distances.length : preset,
        sourceDistance: customDistance,
        sourceDistanceInitialValue: customDistance,
        sourceValue,
        sourcePickerValue: sourceValue.slice(),
        raceDate: baseline.date || ''
      });
    }
    this.updateForecast(patch);
  },
  onShow() {
    const locale = getApp().languageSettings.getLocale();
    if (locale !== this.data.locale) this.updateForecast(languagePatch(locale));
    const { baselineOnly, m } = this.data;
    wx.setNavigationBarTitle({ title: baselineOnly ? m.myBaseline : m.forecastTitle });
  },
  onSourceDistanceChange(event) {
    const sourceDistanceIndex = Number(event.currentTarget.dataset.index);
    if (sourceDistanceIndex === this.data.sourceDistanceIndex) return;
    const patch = { sourceDistanceIndex };
    if (sourceDistanceIndex === distances.length) {
      patch.sourceDistanceInitialValue = this.data.sourceDistance;
    }
    this.updateForecast(patch);
  },
  onCustomInput(event) {
    this.updateForecast({ sourceDistance: normalizeDistanceInput(event.detail.value) });
  },
  dismissKeyboard() { wx.hideKeyboard(); },
  onTimeColumnChange(event) {
    const sourcePickerValue = this.data.sourcePickerValue.slice();
    sourcePickerValue[event.detail.column] = event.detail.value;
    this.setData({ sourcePickerValue });
  },
  onTimeChange(event) {
    const sourceValue = event.detail.value.map(Number);
    this.updateForecast({ sourceValue, sourcePickerValue: sourceValue.slice() });
  },
  onTimeCancel() {
    this.setData({ sourcePickerValue: (this.data.sourceValue || emptyTime).slice() });
  },
  onDateChange(event) {
    this.setData({ raceDate: event.detail.value });
  },
  onClearDate() {
    this.setData({ raceDate: '' });
  },
  onSaveBaseline() {
    if (!this._race) return;
    const { seconds, units } = this._race;
    const { raceDate: date, m } = this.data;
    const baseline = { distanceKm: units / DISTANCE_SCALE, seconds, date };
    if (!this._storage.save(baseline)) return wx.showToast({ title: m.baselineError, icon: 'none' });
    this.setData({ baseline: displayBaseline(baseline) });
    wx.showToast({ title: m.baselineSaved, icon: 'none' });
  },
  onClearBaseline() {
    const { m } = this.data;
    wx.showModal({
      title: m.clearBaseline,
      confirmText: m.remove,
      cancelText: m.cancel,
      success: ({ confirm }) => {
        if (!confirm) return;
        if (this._storage.clear()) this.setData({ baseline: null });
        else wx.showToast({ title: m.baselineError, icon: 'none' });
      }
    });
  },
  onUseTarget() {
    const { target } = this.data;
    if (!target?.seconds) return;
    this.getOpenerEventChannel().emit('applyTarget', target.seconds);
    wx.navigateBack();
  },
  updateForecast(patch) {
    const state = { ...this.data, ...patch };
    const t = createTranslator(state.locale);
    const sourceDistance = distances[state.sourceDistanceIndex] ?? state.sourceDistance;
    const seconds = secondsFromTime(state.sourceValue);
    const race = state.sourceValue ? racePerformance(sourceDistance, seconds, t) : parseDistance(sourceDistance, t);
    this._race = race.vdot ? race : null;
    const showEquivalents = this._race && !state.baselineOnly;
    const equivalents = showEquivalents ? distances.map((distance, index) => ({
      ...displayResult(equivalentTime(race, distance, t)),
      label: state.sourceOptions[index]
    })) : [];
    this.setData({
      ...patch,
      sourceText: seconds ? formatDuration(seconds) : '',
      sourceError: race.error || '',
      vdot: this._race ? race.vdot.toFixed(3) : '',
      target: showEquivalents ? displayResult(equivalentTime(race, state.targetDistance, t)) : null,
      equivalents,
      hasExtrapolation: equivalents.some(result => result.extrapolated)
    });
  }
});
