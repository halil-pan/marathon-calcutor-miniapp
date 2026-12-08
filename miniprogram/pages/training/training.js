const { trainingForBaseline, MIN_TRAINING_VDOT, MAX_TRAINING_VDOT } = require('../../utils/training-paces');
const { formatDuration } = require('../../utils/pace');
const { createRaceBaselineStorage } = require('../../utils/storage');
const { messagesFor, createTranslator } = require('../../i18n/index');

Page({
  data: { m: messagesFor('zh-CN'), baseline: null, rows: [], rangeNote: '' },

  onShow() {
    const locale = getApp().languageSettings.getLocale();
    const m = messagesFor(locale);
    const baseline = createRaceBaselineStorage(wx).load();
    const { vdot, paces } = trainingForBaseline(baseline);
    this.setData({
      m,
      baseline: baseline && { ...baseline, time: formatDuration(baseline.seconds), vdot: vdot.toFixed(3) },
      rows: paces ? Object.entries(paces).map(([type, pace]) => ({
        type,
        title: m[`training${type}`],
        description: m[`training${type}Use`],
        pace
      })) : [],
      rangeNote: baseline && !paces ? createTranslator(locale)('trainingRange', {
        min: MIN_TRAINING_VDOT, max: MAX_TRAINING_VDOT
      }) : ''
    });
    wx.setNavigationBarTitle({ title: m.trainingTitle });
  },

  onEditBaseline() {
    wx.navigateTo({ url: '/pages/forecast/forecast?mode=baseline' });
  },

  onOpenWorkouts() {
    wx.navigateTo({ url: '/pages/workouts/workouts' });
  }
});
