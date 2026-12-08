// Local simulator only. Official SDK, no Page.setData/callMethod or wx mocks.
// Picker change/cancel below are event-level checks, not manual popup acceptance.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const automator = require('miniprogram-automator');

(async () => {
  const output = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '../.local/smoke');
  await fs.mkdir(output, { recursive: true });
  const mini = await automator.connect({ wsEndpoint: process.env.WECHAT_WS || 'ws://127.0.0.1:9422' });
  const steps = [];
  const exceptions = [];
  mini.on('exception', e => exceptions.push(String(e.message || e)));
  let environment;
  try {
    const page = await mini.reLaunch('/pages/index/index');
    const info = await mini.systemInfo();
    const tool = JSON.parse(await fs.readFile('/Applications/wechatwebdevtools.app/Contents/Resources/app.asar.unpacked/package.json', 'utf8'));
    environment = { toolVersion: tool.version, baseLibrary: info.SDKVersion, platform: info.platform,
      model: info.model, width: info.windowWidth, height: info.windowHeight, physicalDevice: false };
    const get = async selector => {
      await page.waitFor(selector);
      const el = await page.$(selector);
      assert.ok(el, selector + ' exists');
      return el;
    };
    const screenshot = async name => {
      await page.waitFor(500);
      await mini.screenshot({ path: path.join(output, name + '.png') });
    };
    const select = async (selector, value) => {
      await (await get(selector)).trigger('change', { value });
      await page.waitFor(300);
    };
    const tap = async selector => {
      await (await get(selector)).tap();
      await page.waitFor(300);
    };
    const lastText = async selector => {
      const elements = await page.$$(selector);
      assert.ok(elements.length, selector);
      return elements.at(-1).text();
    };
    const initial = await page.data();
    assert.equal(initial.distanceIndex, 3);
    assert.equal(initial.mode, 'target');
    assert.deepEqual(initial.targetValue, [4, 0, 0]);
    assert.deepEqual(initial.startValue, [7, 0, 0]);
    assert.equal(initial.paceText, '05:41');
    assert.deepEqual(initial.rows.map(row => row.km), ['5', '10', '15', '20', '21.0975', '25', '30', '35', '40', '42.195']);
    assert.equal(initial.rows.at(-1).time, '04:00:00');
    assert.equal(await (await get('#pace')).text(), '05:41');
    assert.equal(await (await get('#finish-duration')).text(), '04:00:00');
    assert.equal(await (await get('#copy-plan')).text(), '复制配速计划');
    assert.equal(await (await get('#finish-arrival')).text(), '11:00:00');
    assert.equal(await (await get('#halfway-time')).text(), '09:00:00');
    assert.equal(await (await get('#route-finish-time')).text(), '11:00:00');
    steps.push({ name: 'initial-full-marathon-with-start', target: initial.targetText, start: initial.startText, checkpoints: initial.rows.length });
    await mini.pageScrollTo(0);
    await screenshot('home');

    await tap('#target-preset-12600');
    assert.equal(await page.data('targetText'), '03:30:00');
    await tap('#target-preset-14400');
    assert.equal(await page.data('targetText'), '04:00:00');
    assert.equal(await (await get('#pace')).text(), '05:41');
    assert.equal((await page.data('rows'))[4].time, '02:00:00');
    await tap('#distance-1');
    assert.equal(await page.data('targetText'), '04:00:00');
    assert.equal(await (await get('#pace')).text(), '24:00');
    assert.equal((await page.data('rows')).length, 10);
    assert.ok(await page.$('#target-preset-3600'));
    await tap('#distance-4');
    assert.ok(await page.data('error'));
    assert.equal((await page.$$('.list-row')).length, 0, 'empty distance hides stale rows');
    const input = await get('#custom-distance');
    await input.input('12.');
    await page.waitFor(() => page.data('customDistance').then(v => v === '12.'));
    assert.equal(await input.value(), '12.');
    assert.ok(await page.data('error'));
    assert.equal((await page.$$('.list-row')).length, 0);
    await input.input('12.345');
    await page.waitFor(500);
    assert.equal(await input.value(), '12.345');
    assert.equal(await page.data('customDistance'), '12.345');
    assert.equal(await page.data('error'), '');
    assert.equal(await page.data('targetText'), '04:00:00');
    assert.equal((await page.data('rows')).at(-1).km, '12.345');
    steps.push({ name: 'target-mode-retains-duration-with-preset-and-custom', target: await page.data('targetText'), customDistance: await input.value() });

    await tap('#mode-pace');
    assert.equal(await page.data('mode'), 'pace');
    assert.equal((await page.$$('.target-presets')).length, 0);
    await select('#pace-picker', [0, 6, 0]);
    assert.equal(await (await get('#finish-duration')).text(), '01:14:04');
    await tap('#distance-2');
    assert.equal(await (await get('#pace')).text(), '06:00');
    assert.equal(await (await get('#finish-duration')).text(), '02:06:35');
    await tap('#distance-4');
    assert.equal(await (await get('#custom-distance')).value(), '12.345');
    assert.equal(await (await get('#pace')).text(), '06:00');
    assert.equal(await (await get('#finish-duration')).text(), '01:14:04');
    steps.push({ name: 'pace-mode-retains-pace-with-preset-and-custom', pace: await page.data('paceText'), finish: await page.data('finishDuration') });

    await tap('#mode-target');
    assert.equal(await page.data('targetText'), '01:14:04');
    await select('#target-picker', [1, 23, 45]);
    await tap('#clear-start');
    const startPicker = await get('#start-picker');
    await startPicker.trigger('columnchange', { column: 0, value: 23 });
    await page.waitFor(() => page.data('startPickerValue').then(v => v[0] === 23));
    await startPicker.trigger('cancel', {});
    await page.waitFor(() => page.data('startPickerValue').then(v => v[0] === 7));
    assert.equal((await page.data()).startValue, null);
    await select('#start-picker', [23, 59, 58]);
    assert.deepEqual(await page.data('targetValue'), [1, 23, 45]);
    assert.deepEqual(await page.data('startValue'), [23, 59, 58]);
    assert.equal(await (await get('#pace')).text(), '06:47');
    assert.equal(await lastText('.elapsed'), '01:23:45');
    assert.equal(await lastText('.finish'), '次日 01:23:43');
    assert.equal(await (await get('#finish-arrival')).text(), '次日 01:23:43');
    await screenshot('inputs');
    await tap('#clear-start');
    assert.equal(await page.$('#finish-arrival'), null);
    assert.equal((await page.$$('.finish')).length, 0);
    assert.equal(await (await get('#finish-duration')).text(), '01:23:45');
    steps.push({ name: 'optional-start-add-and-clear', lastArrivalBeforeClear: '次日 01:23:43' });
    // Exercise column drafts and cancel through the component event surface.
    const target = await get('#target-picker');
    await target.trigger('columnchange', { column: 0, value: 9 });
    await page.waitFor(() => page.data('targetPickerValue').then(v => v[0] === 9));
    assert.deepEqual(await page.data('targetPickerValue'), [9, 23, 45]);
    assert.deepEqual(await page.data('targetValue'), [1, 23, 45]);
    await target.trigger('cancel', {});
    await page.waitFor(() => page.data('targetPickerValue').then(v => v[0] === 1));
    assert.deepEqual(await page.data('targetPickerValue'), [1, 23, 45]);
    assert.equal(await page.data('targetText'), '01:23:45');
    steps.push({ name: 'event-confirm-and-cancel', committed: [1, 23, 45], cancelledDraft: [9, 23, 45], scope: 'events; not actual popup' });
    await tap('.keyboard-button');

    await select('#target-picker', [0, 0, 0]);
    assert.ok(await page.data('error'));
    assert.equal((await page.$$('.list-row')).length, 0, 'zero target clears stale rows');
    assert.equal(await page.$('#copy-plan'), null, 'invalid result has no copy action');
    await screenshot('invalid');
    await select('#target-picker', [1, 23, 45]);
    await (await get('#custom-distance')).input('0');
    await page.waitFor(() => page.data('customDistance').then(v => v === '0'));
    assert.ok(await page.data('error'));
    assert.equal((await page.$$('.list-row')).length, 0);
    steps.push({ name: 'invalid-inputs-clear-results', checked: ['empty custom', '12.', 'zero target', 'zero distance'] });

    await tap('#distance-3');
    await tap('#target-preset-14400');
    await select('#start-picker', [8, 0, 0]);
    assert.equal(await (await get('#finish-arrival')).text(), '12:00:00');
    assert.equal((await page.data('rows')).length, 10);
    await tap('#split-kilometers');
    assert.equal((await page.data('rows')).length, 43);
    assert.equal(await (await get('#halfway-time')).text(), '10:00:00');

    await mini.pageScrollTo(100000);
    await page.waitFor(500);
    const scrollTop = await page.scrollTop();
    assert.ok(scrollTop > 1000);
    assert.equal(await lastText('.km'), '42.195');
    assert.equal(await lastText('.elapsed'), '04:00:00');
    const size = await page.size();
    assert.ok(size.width <= info.windowWidth, 'no horizontal overflow');
    await screenshot('last-row');
    steps.push({ name: 'page-scroll', scrollTop, documentSize: size });
    await mini.pageScrollTo(0);
    await tap('#split-key');
    assert.equal((await page.data('rows')).length, 10);
    assert.equal(await lastText('.km'), '42.195');
    assert.equal(await lastText('.elapsed'), '04:00:00');
    steps.push({ name: 'key-and-kilometer-tables-agree-on-finish', duration: '04:00:00', arrival: '12:00:00' });
    assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
    const result = { passed: true, environment, steps, exceptions,
      pending: ['manual keyboard input', 'actual picker popup confirm/cancel/reopen', 'iPhone', 'Android', 'phone keyboard and lifecycle', 'packaged size'] };
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({ passed: false, environment, steps, exceptions, failure: error.message }, null, 2) + '\n');
    await mini.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally { await mini.disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
