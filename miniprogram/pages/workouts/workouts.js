const { messagesFor, createTranslator } = require('../../i18n/index');
const { createRaceBaselineStorage } = require('../../utils/storage');
const { trainingForBaseline, MIN_TRAINING_VDOT, MAX_TRAINING_VDOT } = require('../../utils/training-paces');
const { workouts } = require('../../utils/workouts');

Page({
  data: {
    m: messagesFor('zh-CN'),
    types: workouts.map(({ type }) => type),
    selected: 'E',
    plans: {},
    vdot: '',
    needsBaseline: false,
    rangeNote: ''
  },

  onShow() {
    const locale = getApp().languageSettings.getLocale();
    const m = messagesFor(locale);
    const t = createTranslator(locale);
    const baseline = createRaceBaselineStorage(wx).load();
    const { vdot, paces } = trainingForBaseline(baseline);
    const stageTitles = { warmup: m.workoutWarmup, recovery: m.workoutRecovery, cooldown: m.workoutCooldown };
    const plans = {};
    for (const { type, stages, mainMinutes, totalMinutes } of workouts) {
      plans[type] = {
        title: m[`workoutTitle${type}`],
        purpose: m[`training${type}Use`],
        mainTime: t('workoutMinutes', { minutes: mainMinutes }),
        totalTime: t('workoutMinutes', { minutes: totalMinutes }),
        stages: stages.map(stage => ({
          id: stage.id,
          type: stage.type,
          title: stageTitles[stage.id] || m[`training${type}`],
          duration: t(stage.count > 1 ? 'workoutRepeats' : 'workoutMinutes', stage),
          pace: paces ? paces[stage.type] : ''
        }))
      };
    }
    this.setData({
      m,
      plans,
      vdot: paces ? vdot.toFixed(3) : '',
      needsBaseline: !baseline,
      rangeNote: baseline && !paces ? t('trainingRange', { min: MIN_TRAINING_VDOT, max: MAX_TRAINING_VDOT }) : ''
    });
    wx.setNavigationBarTitle({ title: m.workoutsTitle });
  },

  onSelectWorkout(event) {
    this.setData({ selected: event.currentTarget.dataset.type });
  },

  onEditBaseline() {
    wx.navigateTo({ url: '/pages/forecast/forecast?mode=baseline' });
  }
});
