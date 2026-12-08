const { calculate, formatDuration, formatPace, formatPacePlan, parseDistance, secondsFromTime, timeFromSeconds,
  normalizeCheckpointUnits, DISTANCE_SCALE, MAX_CHECKPOINTS, MAX_TARGET_SECONDS, PACE_TOLERANCES } = require('../../utils/pace');
const { createPlanStorage, snapshotState, distances, splitModes, MAX_FAVORITES, MAX_NAME_LENGTH } = require('../../utils/storage');
const { createPaceImage, drawPaceImage } = require('../../utils/pace-card');
const { createExportAd } = require('../../utils/export-ad');
const { messagesFor, createTranslator, languageNames, preferences, distanceLabels, normalizeDistanceInput } = require('../../i18n/index');
const albumScope = 'scope.writePhotosAlbum';
const pagePath = 'pages/index/index';
const exportAdUnitId = 'adunit-dc0ede779dbd8d8c';
const targetPresets = [[25, 30, 35], [45, 50, 60], [90, 105, 120], [210, 240, 270], []]
  .map(minutes => minutes.map(value => ({ seconds: value * 60, label: formatDuration(value * 60).slice(0, 5) })));
const pacePresets = [270, 300, 330, 360, 390, 420]
  .map(seconds => ({ seconds, label: formatPace(seconds).replace(/^0/, '') }));
const defaultTargetValue = [4, 0, 0];
const defaultStartPickerValue = [7, 0, 0];
const DISTANCE_DEBOUNCE_MS = 180;
const MAX_KILOMETER_ROWS = 300;
const SPLIT_BATCH_SIZE = 50;
const MAX_CHECKPOINT_QUERY_LENGTH = MAX_CHECKPOINTS * 6 - 1;
const defaultPlan = {
  distanceIndex: 3,
  customDistance: '',
  mode: 'target',
  targetValue: defaultTargetValue,
  paceValue: [0, 6, 0],
  startValue: defaultStartPickerValue,
  splitSelection: '',
  checkpointUnits: []
};
const range = length => Array.from({ length }, (_, i) => String(i).padStart(2, '0'));

function languagePatch(locale) {
  const m = messagesFor(locale);
  return {
    locale,
    m,
    languageName: languageNames[locale],
    distanceOptions: distanceLabels(m),
    strategyOptions: [
      { value: 'even', label: m.evenPace },
      { value: 'negative', label: m.negativeSplit },
      { value: 'positive', label: m.positiveSplit }
    ]
  };
}

function sharePath(query) {
  return `/${pagePath}${query ? '?' + query : ''}`;
}

function calculationInput(state) {
  return {
    distance: distances[state.distanceIndex] ?? state.customDistance,
    targetValue: state.targetValue,
    paceValue: state.mode === 'pace' ? state.paceValue : undefined,
    startValue: state.startValue || undefined,
    strategy: state.strategy,
    deltaSeconds: state.deltaValue[0] * 60 + state.deltaValue[1],
    paceTolerance: state.paceTolerance,
    checkpointUnits: state.splitSelection === 'custom' ? state.checkpointUnits : undefined
  };
}

function secondsFromQuery(value) {
  if (typeof value !== 'string' || !/^\d{1,5}$/.test(value)) return null;
  const seconds = Number(value);
  return seconds <= MAX_TARGET_SECONDS ? seconds : null;
}

function checkpointsFromQuery(value, finish) {
  if (typeof value !== 'string' || value.length > MAX_CHECKPOINT_QUERY_LENGTH ||
      !/^[0-9a-z]{1,5}(?:\.[0-9a-z]{1,5})*$/.test(value)) return [];
  const points = value.split('.');
  if (points.length > MAX_CHECKPOINTS) return [];
  return normalizeCheckpointUnits(points.map(point => parseInt(point, 36)), finish);
}

function pacePlanPatch(query) {
  if (query.pacePlan !== '1') return null;
  const { distanceKm, mode, split } = query;
  const { units } = parseDistance(distanceKm);
  const seconds = secondsFromQuery(query.seconds);
  const startSeconds = query.startSeconds === undefined ? null : secondsFromQuery(query.startSeconds);
  if (!units || !seconds || !['target', 'pace'].includes(mode) || !splitModes.includes(split) ||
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
    splitSelection: split,
    checkpointUnits: split === 'custom' ? checkpointsFromQuery(query.points, units) : []
  };
}

function restorePlanPatch(state) {
  return {
    checkpointUnits: [],
    ...snapshotState(state),
    checkpointDraft: '',
    checkpointErrorKey: '',
    customDistanceInitialValue: state.customDistance,
    targetPickerValue: state.targetValue.slice(),
    pacePickerValue: state.paceValue.slice(),
    startPickerValue: (state.startValue || defaultStartPickerValue).slice(),
    strategy: 'even',
    deltaValue: [0, 0],
    deltaPickerValue: [0, 0],
    paceTolerance: 0
  };
}

Page({
  data: {
    ...languagePatch('zh-CN'),
    ...restorePlanPatch(defaultPlan),
    checkpointError: '',
    timeRanges: [range(24), range(60), range(60)],
    favorites: [],
    needsAlbumPermission: false,
    deltaRanges: [range(31), range(60)],
    deltaText: '',
    strategyError: '',
    targetPresets: [],
    pacePresets,
    selectedTargetSeconds: 0,
    selectedPaceSeconds: 0,
    distanceText: '',
    targetText: '',
    startText: '',
    error: '',
    paceText: '',
    paceTolerances: PACE_TOLERANCES,
    paceRangeText: '',
    paceInputText: '',
    finishDuration: '',
    finishArrival: '',
    showStickyResult: false,
    halfwayText: '',
    finishDistance: '',
    keySplits: false,
    splitMode: '',
    checkpoints: [],
    splitLimitText: '',
    isFullMarathon: false,
    rows: []
  },
  onLoad(query = {}) {
    this._planStorage = createPlanStorage(wx);
    const locale = getApp().languageSettings.getLocale();
    const state = pacePlanPatch(query) || this._planStorage.loadLastState() || defaultPlan;
    this.updateCalculation({
      ...languagePatch(locale),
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
    this.refreshLanguage();
    wx.setNavigationBarTitle({ title: this.data.m.appTitle });
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
  },
  refreshLanguage() {
    const locale = getApp().languageSettings.getLocale();
    if (locale !== this.data.locale) this.updateCalculation(languagePatch(locale));
  },
  async onLanguageChange() {
    const { m } = this.data;
    try {
      const { tapIndex } = await wx.showActionSheet({
        itemList: preferences.map(preference => languageNames[preference] ?? m.followWechat)
      });
      getApp().languageSettings.setPreference(preferences[tapIndex]);
      this.refreshLanguage();
      wx.setNavigationBarTitle({ title: this.data.m.appTitle });
    } catch {
      // Dismissing the sheet leaves the current language selected.
    }
  },
  onHide() {
    if (this._pendingDistance !== undefined) this.updateCalculation();
    this._planStorage.flushLastState();
  },
  onPageScroll({ scrollTop }) {
    this.updateStickyResult(scrollTop);
  },
  onResize() {
    this.measureResultBottom(this._result);
  },
  onBackToTop() {
    wx.pageScrollTo({ scrollTop: 0, duration: 300 });
  },
  updateStickyResult(scrollTop) {
    const showStickyResult = Boolean(this._result?.ok && scrollTop >= this._resultBottom);
    if (showStickyResult !== this.data.showStickyResult) this.setData({ showStickyResult });
  },
  measureResultBottom(result) {
    if (!result?.ok || result !== this._result) return;
    const query = this.createSelectorQuery();
    query.select('#result-card').boundingClientRect();
    query.selectViewport().scrollOffset();
    query.exec(([card, viewport]) => {
      if (!card || !viewport || result !== this._result) return;
      this._resultBottom = card.bottom + viewport.scrollTop;
      this.updateStickyResult(viewport.scrollTop);
    });
  },
  onUnload() {
    wx.offAppShow(this._onAppShow);
    this._planStorage.flushLastState();
    clearTimeout(this._distanceTimer);
    this._pendingDistance = undefined;
    this._result = null;
    this._exportAd?.dispose();
  },
  onDistanceChange(event) {
    const distanceIndex = Number(event.currentTarget.dataset.index);
    if (distanceIndex === this.data.distanceIndex) return;
    const patch = { distanceIndex, splitSelection: this.data.splitSelection === 'custom' ? 'custom' : '', checkpointErrorKey: '' };
    if (distanceIndex === distances.length) {
      // Restore the last edit when the field mounts, without writing back on each keypress.
      patch.customDistanceInitialValue = this.data.customDistance;
    }
    this.updateCalculation(patch);
  },
  onCustomInput(event) {
    this._pendingDistance = normalizeDistanceInput(event.detail.value);
    clearTimeout(this._distanceTimer);
    this._distanceTimer = setTimeout(() => this.updateCalculation(), DISTANCE_DEBOUNCE_MS);
  },
  onModeChange(event) {
    const mode = event.currentTarget.dataset.mode;
    const previousMode = this.data.mode;
    if (mode === previousMode) return;
    if (this._pendingDistance !== undefined) this.updateCalculation();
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
    if (this._pendingDistance !== undefined) this.updateCalculation();
    const { distance } = calculationInput(this.data);
    const { error } = parseDistance(distance, createTranslator(this.data.locale));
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
  onOpenTraining() {
    wx.navigateTo({ url: '/pages/training/training' });
  },
  onStrategyChange(event) {
    this.updateCalculation({ strategy: event.currentTarget.dataset.strategy });
  },
  onPaceToleranceChange(event) {
    const paceTolerance = Number(event.currentTarget.dataset.seconds);
    if (paceTolerance !== this.data.paceTolerance) this.updateCalculation({ paceTolerance });
  },
  onSplitChange(event) {
    this.updateCalculation({ splitSelection: event.currentTarget.dataset.split, checkpointDraft: '', checkpointErrorKey: '' });
  },
  onCheckpointInput(event) {
    this.setData({ checkpointDraft: event.detail.value, ...(this.data.checkpointErrorKey && { checkpointErrorKey: '', checkpointError: '' }) });
  },
  onAddCheckpoint(event) {
    const raw = normalizeDistanceInput(event.detail?.value ?? this.data.checkpointDraft);
    const { units, error } = parseDistance(raw, key => key);
    const distance = this.data.distanceIndex === distances.length
      ? this._pendingDistance ?? this.data.customDistance : distances[this.data.distanceIndex];
    const { units: finish } = parseDistance(distance);
    const points = this.data.checkpointUnits;
    let checkpointErrorKey = error;
    if (!checkpointErrorKey) {
      if (!finish) checkpointErrorKey = 'checkpointMissingDistance';
      else if (units > finish) checkpointErrorKey = 'checkpointOutside';
      else if (units === finish) checkpointErrorKey = 'checkpointFinish';
      else if (points.includes(units)) checkpointErrorKey = 'checkpointDuplicate';
      else if (points.length >= MAX_CHECKPOINTS) checkpointErrorKey = 'checkpointLimit';
    }
    if (checkpointErrorKey) {
      const t = createTranslator(this.data.locale);
      this.setData({ checkpointErrorKey, checkpointError: t(checkpointErrorKey, { max: MAX_CHECKPOINTS }) });
      return;
    }
    this.updateCalculation({ checkpointUnits: normalizeCheckpointUnits([...points, units]), checkpointDraft: '', checkpointErrorKey: '' });
  },
  onRemoveCheckpoint(event) {
    const units = Number(event.currentTarget.dataset.units);
    this.updateCalculation({ checkpointUnits: this.data.checkpointUnits.filter(point => point !== units), checkpointErrorKey: '' });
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
    return { title, path: sharePath(query) };
  },
  onShareTimeline() {
    return this.sharePlan();
  },
  sharePlan() {
    const result = this._result;
    const { locale, m, distanceOptions, distanceIndex, mode, startValue, splitSelection, splitMode, checkpointUnits, finishDuration } = this.data;
    if (!result?.ok) return { title: m.appTitle, query: '' };
    const t = createTranslator(locale);
    const parameters = {
      pacePlan: 1,
      distanceKm: result.distanceKm,
      mode,
      seconds: secondsFromTime(this.data[`${mode}Value`]),
      split: splitSelection || splitMode
    };
    if (startValue) parameters.startSeconds = secondsFromTime(startValue);
    if (result.customSplits) {
      const { units: finish } = parseDistance(result.distanceKm);
      parameters.points = normalizeCheckpointUnits(checkpointUnits, finish).map(units => units.toString(36)).join('.');
    }
    const query = Object.entries(parameters).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
    const distance = distanceIndex === distances.length ? t('kmValue', { km: result.distanceKm }) : distanceOptions[distanceIndex];
    const pace = `${result.paceText} ${m.perKm}`;
    const title = t(mode === 'pace' ? 'shareByPace' : 'shareByTarget', { distance, pace, time: finishDuration });
    return { title, query };
  },
  onSaveFavorite() {
    if (!this._result.ok) return;
    const { m, locale, finishDuration } = this.data;
    const t = createTranslator(locale);
    if (this.data.favorites.length >= MAX_FAVORITES) {
      wx.showToast({ title: t('favoriteLimit', { max: MAX_FAVORITES }), icon: 'none' });
      return;
    }
    const state = snapshotState(this.data);
    const defaultName = `${t('kmValue', { km: this._result.distanceKm })} · ${finishDuration}`;
    wx.showModal({
      title: m.favoriteSave,
      editable: true,
      placeholderText: defaultName,
      confirmText: m.save,
      cancelText: m.cancel,
      success: ({ confirm, content }) => {
        if (!confirm) return;
        const name = (content || '').trim() || defaultName;
        if (Array.from(name).length > MAX_NAME_LENGTH) {
          wx.showToast({ title: t('favoriteNameLimit', { max: MAX_NAME_LENGTH }), icon: 'none' });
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
    const { m } = this.data;
    const updatedAt = Number(event.currentTarget.dataset.updatedAt);
    const favorite = this.data.favorites.find(item => item.updatedAt === updatedAt);
    if (!favorite) return;
    wx.showModal({
      title: m.favoriteDelete,
      content: favorite.name,
      confirmText: m.remove,
      cancelText: m.cancel,
      success: ({ confirm }) => {
        if (confirm) this.saveFavorites(this.data.favorites.filter(item => item.updatedAt !== updatedAt));
      }
    });
  },
  saveFavorites(favorites) {
    if (this._planStorage.saveFavorites(favorites)) this.setData({ favorites });
    else wx.showToast({ title: this.data.m.favoriteError, icon: 'none' });
  },
  async onExportImage() {
    if (this._exporting) return;
    if (this._pendingDistance !== undefined) this.updateCalculation();
    const result = this._result;
    if (!result?.ok) return;
    const { startText, m, locale } = this.data;
    const t = createTranslator(locale);
    const input = calculationInput(this.data);
    const entrancePath = sharePath(this.sharePlan().query);
    this._exporting = true;
    let failureMessage = m.exportError;
    try {
      const { tapIndex: format } = await wx.showActionSheet({ itemList: [m.paceCard, m.paceBand] });
      if (!this._result) return;
      this._exportAd ??= createExportAd(wx, exportAdUnitId);
      if (this._exportAd) {
        const { confirm } = await wx.showModal({
          title: m.exportImage,
          content: m.exportAdPrompt,
          confirmText: m.watchExportAd,
          cancelText: m.back
        });
        if (!confirm || !this._result) return;
        const canExport = await this._exportAd.play();
        if (!this._result) return;
        if (!canExport) {
          wx.showToast({ title: m.exportAdIncomplete, icon: 'none' });
          return;
        }
      }
      const kind = format === 0 ? 'card' : 'band';
      // The visible key splits may omit 2 km points. Use the same plan to get full kilometer rows.
      const imageResult = kind === 'band' && !result.customSplits
        ? calculate({ ...input, checkpointUnits: undefined }, t)
        : result;
      const image = createPaceImage(imageResult, { kind, startText, t });
      const filePath = await this.exportPaceImage(image);
      const { tapIndex: action } = await wx.showActionSheet({
        ...(kind === 'band' && { alertText: m.printBand }),
        itemList: [m.saveToAlbum, m.shareImage]
      });
      if (action === 0) {
        failureMessage = m.saveImageError;
        await this.savePaceImage(filePath);
      } else {
        failureMessage = m.shareImageError;
        await wx.showShareImageMenu({ path: filePath, entrancePath, needShowEntrance: true });
      }
    } catch (error) {
      if (!/cancel/i.test(error?.errMsg || '')) wx.showToast({ title: failureMessage, icon: 'none' });
    } finally {
      this._exporting = false;
    }
  },
  exportPaceImage(image) {
    return new Promise((resolve, reject) => {
      this.createSelectorQuery().select('#pace-image-canvas').fields({ node: true }).exec(([selection]) => {
        try {
          const canvas = selection.node;
          drawPaceImage(canvas, image);
          wx.canvasToTempFilePath({
            canvas,
            width: image.width,
            height: image.height,
            destWidth: image.width,
            destHeight: image.height,
            fileType: 'png',
            success: ({ tempFilePath }) => resolve(tempFilePath),
            fail: reject
          });
        } catch (error) {
          reject(error);
        }
      });
    });
  },
  async savePaceImage(filePath) {
    const { m } = this.data;
    try {
      await wx.saveImageToPhotosAlbum({ filePath });
    } catch (error) {
      const setting = await wx.getSetting().catch(() => null);
      if (setting?.authSetting?.[albumScope] !== false &&
          !/auth (deny|denied|reject)|authorize:fail|permission denied/i.test(error?.errMsg || '')) throw error;

      this._pendingAlbumImage = filePath;
      this.setData({ needsAlbumPermission: true });
      wx.showToast({ title: m.allowAlbumFirst, icon: 'none' });
      return;
    }
    this._pendingAlbumImage = null;
    if (this.data.needsAlbumPermission) this.setData({ needsAlbumPermission: false });
    wx.showToast({ title: m.albumSaved, icon: 'success' });
  },
  async onOpenAlbumSetting() {
    const filePath = this._pendingAlbumImage;
    if (!filePath || this._exporting) return;
    this._exporting = true;
    try {
      // WeChat requires a direct button tap to open settings.
      const { authSetting } = await wx.openSetting();
      if (authSetting?.[albumScope]) await this.savePaceImage(filePath);
      else wx.showToast({ title: this.data.m.albumDisabled, icon: 'none' });
    } catch {
      wx.showToast({ title: this.data.m.actionError, icon: 'none' });
    } finally {
      this._exporting = false;
    }
  },
  onCopyPlan() {
    const { locale, m } = this.data;
    const data = formatPacePlan(calculationInput(this.data), { t: createTranslator(locale) });
    if (!data) return;
    wx.setClipboardData({
      data,
      fail() {
        wx.showToast({ title: m.copyError, icon: 'none' });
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
    if (patch.targetValue || patch.paceValue || patch.distanceIndex !== undefined || patch.customDistance !== undefined) {
      this._modeSource = undefined;
    }
    const state = Object.assign({}, this.data, patch);
    const t = createTranslator(state.locale);
    const input = calculationInput(state);
    const presetDistance = distances[state.distanceIndex];
    const distanceKm = Number(input.distance);
    const requestedSplit = state.splitSelection || (distanceKm > 10 ? 'key' : 'kilometers');
    const splitLimited = requestedSplit === 'kilometers' && distanceKm > MAX_KILOMETER_ROWS;
    const splitMode = splitLimited ? 'key' : requestedSplit;
    const targetSeconds = secondsFromTime(state.targetValue);
    const paceSeconds = secondsFromTime(state.paceValue);
    const result = calculate({ ...input, keySplits: splitMode === 'key' }, t);
    this._result = result;
    if (result.ok) this._planStorage.queueLastState(state);
    else this._resultBottom = undefined;
    const keySplits = splitMode === 'key' || (splitMode === 'custom' && !result.customSplits);
    const { units: finishUnits } = parseDistance(input.distance);
    const finish = result.rows[result.rows.length - 1];
    const firstRows = result.rows.slice(0, SPLIT_BATCH_SIZE);
    this.setData(Object.assign({}, patch, {
      ...(patch.targetValue && { targetPickerValue: state.targetValue.slice() }),
      targetPresets: targetPresets[state.distanceIndex],
      selectedTargetSeconds: targetSeconds,
      selectedPaceSeconds: paceSeconds,
      distanceText: presetDistance > 10 ? t('kmValue', { km: presetDistance }) : '',
      targetText: formatDuration(targetSeconds),
      paceInputText: formatDuration(paceSeconds),
      startText: state.startValue ? formatDuration(secondsFromTime(state.startValue)) : '',
      deltaText: state.deltaValue.map(value => String(value).padStart(2, '0')).join(':'),
      strategyError: result.strategyError || '',
      error: result.error,
      checkpointError: state.checkpointErrorKey ? t(state.checkpointErrorKey, { max: MAX_CHECKPOINTS }) : '',
      paceText: result.paceText,
      paceRangeText: result.paceRangeText || '',
      finishDuration: finish ? finish.time : '',
      finishArrival: finish ? finish.finishTime : '',
      ...(!result.ok && { showStickyResult: false }),
      halfwayText: result.halfway ? result.halfway.finishTime || result.halfway.time : '',
      finishDistance: finish ? finish.km : '',
      keySplits,
      splitMode,
      checkpoints: state.checkpointUnits.map(units => ({ units, km: units / DISTANCE_SCALE, active: units < finishUnits })),
      splitLimitText: splitLimited ? t('splitLimit', { max: MAX_KILOMETER_ROWS }) : '',
      isFullMarathon: Boolean(result.halfway),
      rows: firstRows
    }), result.ok ? () => {
      this.measureResultBottom(result);
      if (firstRows.length < result.rows.length) this.appendSplitRows(result, firstRows.length);
    } : undefined);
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
