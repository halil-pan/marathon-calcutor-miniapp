const { formatMessage } = require('../utils/pace');
const zhCN = require('./zh-CN');
const en = require('./en');

const catalogs = { 'zh-CN': zhCN, en };
const languageNames = { 'zh-CN': '简体中文', en: 'English' };
const preferences = ['wechat', 'zh-CN', 'en'];
const storageKey = 'pace-plan:language';

function messagesFor(locale) {
  return catalogs[locale] || zhCN;
}

function createTranslator(locale) {
  const messages = messagesFor(locale);
  return (key, values) => formatMessage(messages[key] ?? zhCN[key], values);
}

function createLanguageSettings(api) {
  let preference = 'wechat';
  try {
    const saved = api.getStorageSync(storageKey);
    if (preferences.includes(saved)) preference = saved;
  } catch {
    // Use the WeChat language when local storage is unavailable.
  }

  return {
    getLocale() {
      if (preference !== 'wechat') return preference;
      const language = api.getAppBaseInfo?.()?.language;
      return !language || /^zh(?:[-_]|$)/i.test(language) ? 'zh-CN' : 'en';
    },
    setPreference(value) {
      if (!preferences.includes(value)) return;
      preference = value;
      try {
        api.setStorageSync(storageKey, value);
      } catch {
        // Keep the choice for this session when local storage is unavailable.
      }
    }
  };
}

function distanceLabels(messages) {
  return [messages.distance5, messages.distance10, messages.halfMarathon, messages.fullMarathon, messages.custom];
}

function normalizeDistanceInput(value) {
  return value.replace(',', '.');
}

module.exports = { messagesFor, createTranslator, createLanguageSettings, languageNames, preferences,
  distanceLabels, normalizeDistanceInput };
