const { calculate, formatDuration, formatPacePlan, parseDistance, secondsFromTime, timeFromSeconds, MAX_TARGET_SECONDS } = require('../../utils/pace');
const { createPlanStorage, snapshotState, distances, MAX_FAVORITES, MAX_NAME_LENGTH } = require('../../utils/storage');
const pagePath = 'pages/index/index';
const distanceOptions = ['5 公里', '10 公里', '半马', '全马', '自定义'];
const targetPresets = [[25, 30, 35], [45, 50, 60], [90, 105, 120], [210, 240, 270], []]
  .map(minutes => minutes.map(value => ({ seconds: value * 60, label: formatDuration(value * 60).slice(0, 5) })));
const defaultTargetValue = [4, 0, 0];
const defaultStartPickerValue = [7, 0, 0];
const defaultPlan = {
  distanceIndex: 3,
  customDistance: '',
  mode: 'target',
  targetValue: defaultTargetValue,
  paceValue: [0, 6, 0],
  startValue: defaultStartPickerValue,
  splitSelection: ''
};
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
  if (query.pacePlan !== '1') return null;
  const { distanceKm, mode, split } = query;
  const seconds = secondsFromQuery(query.seconds);
  const startSeconds = query.startSeconds === undefined ? null : secondsFromQuery(query.startSeconds);
  if (parseDistance(distanceKm).error || !seconds || !['target', 'pace'].includes(mode) ||
      !['key', 'kilometers'].includes(split) ||
      (query.startSeconds !== undefined && startSeconds === null)) return null;

  const distanceIndex = distances.indexOf(Number(distanceKm));
  const customDistance = distanceIndex === -1 ? String(Number(distanceKm)) : '';
  return {
    ...defaultPlan,
    distanceIndex: distanceIndex === -1 ? distances.length : distanceIndex,
    customDistance,
    mode,
    [`${mode}Value`]: timeFromSeconds(seconds),
    startValue: startSeconds === null ? null : timeFromSeconds(startSeconds),
    splitSelection: split
  };
}

function restorePlanPatch(state) {
  return {
    ...snapshotState(state),
    customDistanceInitialValue: state.customDistance,
    targetPickerValue: state.targetValue.slice(),
    pacePickerValue: state.paceValue.slice(),
    startPickerValue: (state.startValue || defaultStartPickerValue).slice()
  };
}

Page({
  data: {
    distanceOptions,
    ...restorePlanPatch(defaultPlan),
    timeRanges: [range(24), range(60), range(60)],
    favorites: [],
    targetPresets: [],
    selectedTargetSeconds: 0,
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
    this._planStorage = createPlanStorage(wx);
    const state = pacePlanPatch(query) || this._planStorage.loadLastState() || defaultPlan;
    this.updateCalculation({
      ...restorePlanPatch(state),
      favorites: this._planStorage.loadFavorites()
    });
    this._onAppShow = ({ path, query: incoming = {} }) => {
      if (path !== pagePath) return;
      const plan = pacePlanPatch(incoming);
      if (plan) this.updateCalculation(restorePlanPatch(plan));
    };
    wx.onAppShow(this._onAppShow);
  },
  onShow() {
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
  },
  onHide() {
    this._planStorage.flushLastState();
  },
  onUnload() {
    wx.offAppShow(this._onAppShow);
    this._planStorage.flushLastState();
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
    if (mode === this.data.mode) return;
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
  onShareAppMessage() {
    const { title, query } = this.sharePlan();
    return { title, path: `/${pagePath}${query ? '?' + query : ''}` };
  },
  onShareTimeline() {
    return this.sharePlan();
  },
  sharePlan() {
    const result = this._result;
    if (!result?.ok) return { title: '马拉松配速计算器', query: '' };
    const { distanceIndex, mode, startValue, splitSelection, keySplits, finishDuration } = this.data;
    const parameters = {
      pacePlan: 1,
      distanceKm: result.distanceKm,
      mode,
      seconds: secondsFromTime(this.data[`${mode}Value`]),
      split: splitSelection || (keySplits ? 'key' : 'kilometers')
    };
    if (startValue) parameters.startSeconds = secondsFromTime(startValue);
    const query = Object.entries(parameters).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
    const distance = distanceIndex === distances.length ? `${result.distanceKm} 公里` : distanceOptions[distanceIndex];
    const pace = `${result.paceText} / 公里`;
    const title = mode === 'pace'
      ? `${distance} ${pace} → 完赛 ${finishDuration}`
      : `${distance} ${finishDuration} → 平均配速 ${pace}`;
    return { title, query };
  },
  onSaveFavorite() {
    if (!this._result.ok) return;
    if (this.data.favorites.length >= MAX_FAVORITES) {
      wx.showToast({ title: `最多收藏 ${MAX_FAVORITES} 份计划`, icon: 'none' });
      return;
    }
    const state = snapshotState(this.data);
    const defaultName = `${this._result.distanceKm} 公里 · ${this.data.finishDuration}`;
    wx.showModal({
      title: '收藏配速计划',
      editable: true,
      placeholderText: defaultName,
      confirmText: '收藏',
      success: ({ confirm, content }) => {
        if (!confirm) return;
        const name = (content || '').trim() || defaultName;
        if (Array.from(name).length > MAX_NAME_LENGTH) {
          wx.showToast({ title: `名称最多 ${MAX_NAME_LENGTH} 个字`, icon: 'none' });
          return;
        }
        const favorites = this.data.favorites;
        let updatedAt = Date.now();
        while (favorites.some(item => item.updatedAt === updatedAt)) updatedAt++;
        this.saveFavorites([{ name, updatedAt, state }, ...favorites]);
      }
    });
  },
  onLoadFavorite(event) {
    const updatedAt = Number(event.currentTarget.dataset.updatedAt);
    const favorite = this.data.favorites.find(item => item.updatedAt === updatedAt);
    if (favorite) this.updateCalculation(restorePlanPatch(favorite.state));
  },
  onDeleteFavorite(event) {
    const updatedAt = Number(event.currentTarget.dataset.updatedAt);
    const favorite = this.data.favorites.find(item => item.updatedAt === updatedAt);
    if (!favorite) return;
    wx.showModal({
      title: '删除配速计划',
      content: favorite.name,
      confirmText: '删除',
      success: ({ confirm }) => {
        if (confirm) this.saveFavorites(this.data.favorites.filter(item => item.updatedAt !== updatedAt));
      }
    });
  },
  saveFavorites(favorites) {
    if (this._planStorage.saveFavorites(favorites)) this.setData({ favorites });
    else wx.showToast({ title: '收藏更新失败，请重试', icon: 'none' });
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
    const state = Object.assign({}, this.data, patch);
    const input = calculationInput(state);
    const presetDistance = distances[state.distanceIndex];
    const distanceKm = Number(input.distance);
    const canChooseSplits = distanceKm > 5;
    const keySplits = canChooseSplits && (state.splitSelection ? state.splitSelection === 'key' : distanceKm > 10);
    const targetSeconds = secondsFromTime(state.targetValue);
    const result = calculate({ ...input, keySplits });
    this._result = result;
    if (result.ok) this._planStorage.queueLastState(state);
    const finish = result.rows[result.rows.length - 1];
    this.setData(Object.assign({}, patch, {
      targetPresets: targetPresets[state.distanceIndex],
      selectedTargetSeconds: targetSeconds,
      distanceText: presetDistance > 10 ? `${presetDistance} 公里` : '',
      targetText: formatDuration(targetSeconds),
      paceInputText: formatDuration(secondsFromTime(state.paceValue)),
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
