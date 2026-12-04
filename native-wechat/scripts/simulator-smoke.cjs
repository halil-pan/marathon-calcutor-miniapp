// Local simulator only. Official SDK, no Page.setData/callMethod or wx mocks.
// Picker change/cancel below are event-level checks, not manual popup acceptance.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const automator = require('miniprogram-automator');

(async () => {
  const output = path.resolve(process.argv[2] || 'native-wechat/.local/smoke');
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
    const initial = await page.data();
    assert.equal(initial.distanceIndex, 3);
    assert.deepEqual(initial.targetValue, [4, 13, 10]);
    assert.deepEqual(initial.startValue, [8, 0, 0]);
    steps.push({ name: 'initial-state', target: initial.targetText, start: initial.startText });
    await screenshot('home');

    await select('#distance-picker', 4);
    const input = await get('#custom-distance');
    await input.input('12.345');
    await page.waitFor(500);
    assert.equal(await input.value(), '12.345');
    assert.equal(await page.data('customDistance'), '12.345');
    steps.push({ name: 'SDK-input-persists-500ms', value: await input.value(), scope: 'official SDK input; not manual keyboard' });
    await select('#target-picker', [1, 23, 45]);
    await select('#start-picker', [23, 59, 58]);
    assert.deepEqual(await page.data('targetValue'), [1, 23, 45]);
    assert.deepEqual(await page.data('startValue'), [23, 59, 58]);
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
    await screenshot('inputs');
    await (await get('.keyboard-button')).tap();

    await mini.pageScrollTo(100000);
    await page.waitFor(500);
    const scrollTop = await page.scrollTop();
    assert.ok(scrollTop > 1000);
    const size = await page.size();
    assert.ok(size.width <= info.windowWidth, 'no horizontal overflow');
    await screenshot('last-row');
    steps.push({ name: 'page-scroll', scrollTop, documentSize: size });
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
