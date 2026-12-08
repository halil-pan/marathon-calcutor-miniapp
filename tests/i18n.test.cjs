const assert = require('node:assert/strict');
const test = require('node:test');
const { createLanguageSettings, createTranslator, messagesFor } = require('../miniprogram/i18n/index');
const { calculate, parseDistance } = require('../miniprogram/utils/pace');
const { racePerformance, equivalentTime } = require('../miniprogram/utils/forecast');
const { createPaceImage } = require('../miniprogram/utils/pace-card');

test('language catalogs have the same message keys and interpolation parameters', () => {
  const chinese = messagesFor('zh-CN');
  const english = messagesFor('en');
  assert.deepEqual(Object.keys(english).sort(), Object.keys(chinese).sort());
  const variables = message => Array.from(message.matchAll(/\{(\w+)\}/g), match => match[1]).sort();
  for (const key of Object.keys(chinese)) {
    assert.deepEqual(variables(english[key]), variables(chinese[key]), key);
  }
});

test('follows the WeChat locale until a language is selected and remembers the selection', () => {
  let language = 'zh_HK';
  const store = new Map();
  const api = {
    getAppBaseInfo: () => ({ language }),
    getStorageSync: key => store.get(key),
    setStorageSync: (key, value) => store.set(key, value)
  };
  const settings = createLanguageSettings(api);
  assert.equal(settings.getLocale(), 'zh-CN');
  language = 'en_GB';
  assert.equal(settings.getLocale(), 'en');
  language = 'fr';
  assert.equal(settings.getLocale(), 'en');
  settings.setPreference('zh-CN');
  assert.equal(createLanguageSettings(api).getLocale(), 'zh-CN');
  settings.setPreference('wechat');
  assert.equal(createLanguageSettings(api).getLocale(), 'en');
  assert.equal(createLanguageSettings({}).getLocale(), 'zh-CN');
});

test('English forecast errors and exported images use the chosen language', () => {
  const t = createTranslator('en');
  assert.equal(parseDistance('12.', t).error, 'Enter a distance with up to 4 decimal places');
  assert.match(racePerformance(10, 0, t).error, /^Past race time/);
  assert.match(equivalentTime(racePerformance(10, 3000), 1000, t).error, /^Equivalent time/);
  const result = calculate({ distance: 42.195, targetValue: [4, 0, 0], startValue: [23, 50, 0] }, t);
  const card = createPaceImage(result, { kind: 'card', startText: '23:50:00', t });
  const band = createPaceImage(result, { kind: 'band', t });
  assert.ok(card.labels.some(label => label.text === 'Pace card'));
  assert.ok(card.labels.some(label => label.text === '03:50:00 +1d'));
  assert.ok(band.labels.some(label => label.text === 'Halfway'));
  assert.ok(band.labels.some(label => label.text === 'Finish'));
  assert.doesNotMatch([...card.labels, ...band.labels].map(label => label.text).join(' '), /\p{Script=Han}/u);
});
