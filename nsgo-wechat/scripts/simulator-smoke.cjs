// Run against a local WeChat simulator opened with `cli auto --auto-port 9421`.
// Uses the official miniprogram-automator SDK and its advertised CDP commands.
// No preview, upload, remote debugging, state injection or application mocks.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const automator = require('miniprogram-automator');

const output = path.resolve(process.argv[2] || '.nsgo/evidence');
const flatten = n => [n, ...(n.c || []).flatMap(flatten)];
const text = n => (n.t?.r || []).map(r => r[0]).join('');

(async () => {
  await fs.mkdir(output, { recursive: true });
  const mini = await automator.connect({ wsEndpoint: process.env.WECHAT_WS || 'ws://127.0.0.1:9421' });
  const steps = [];
  let environment;
  try {
    const page = await mini.reLaunch('/pages/index/index');
    assert.equal(page.path, 'pages/index/index');
    const cdp = mini.CDP();
    const send = (domain, method, args) => cdp.sendCommand(domain, method, args);
    const data = async () => {
      const d = await page.data();
      const nodes = [d.root, ...(d.ov || [])].filter(Boolean).flatMap(flatten);
      return { nodes, texts: nodes.filter(n => n.t).map(text), overlays: (d.ov || []).length };
    };
    const wait = async (name, predicate) => {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        const state = await data();
        if (predicate(state)) return state;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw new Error('Timed out: ' + name);
    };
    const find = async selector => {
      const found = await send('DOM', 'performSearch', { query: selector, includeUserAgentShadowDOM: true });
      try {
        assert.equal(found.resultCount, 1, 'selector must be unique: ' + selector);
        return (await send('DOM', 'getSearchResults', { searchId: found.searchId, fromIndex: 0, toIndex: 1 })).nodeIds[0];
      } finally {
        await send('DOM', 'discardSearchResults', { searchId: found.searchId });
      }
    };
    const tap = async label => send('MDPElement', 'tap', { nodeId: await find('[aria-label="' + label + '"][aria-role="button"]') });
    // CDP's form event updates Go state without editing WeChat's native field.
    // Use Orca's verified native value action for this part of the smoke test.
    const orca = process.env.ORCA_CLI_COMMAND || '/Applications/Orca.app/Contents/Resources/bin/orca';
    const native = (...args) => {
      const result = JSON.parse(execFileSync(orca, ['computer', ...args, '--app', 'com.github.Electron', '--json', '--no-screenshot'], { encoding: 'utf8' }));
      assert.ok(result.ok, JSON.stringify(result.error));
      return result.result;
    };
    const window = JSON.parse(execFileSync(orca, ['computer', 'list-windows', '--app', 'com.github.Electron', '--json'], { encoding: 'utf8' }))
      .result.windows.find(w => w.title === '马拉松配速计算器 · 可行性验证');
    assert.ok(window, 'NSGo simulator window must be open');
    const input = async (label, value) => {
      const lines = native('get-app-state', '--window-id', String(window.id)).snapshot.treeText.split('\n');
      const at = lines.findIndex(line => line.includes('container ' + label));
      assert.ok(at >= 0, 'native field must be visible to accessibility: ' + label);
      const indices = [];
      for (const line of lines.slice(at + 1)) {
        const match = line.match(/(\d+) text field/);
        if (!match) break;
        indices.push(match[1]);
      }
      assert.ok(indices.length);
      const result = native('set-value', '--window-id', String(window.id), '--element-index', indices.at(-1), '--value', value);
      assert.equal(result.action.verification.state, 'verified', 'native value must be read back');
      await wait(label, s => s.nodes.some(n => n.k === 'input' && n.ax?.l === label && n.v === value));
      // A successful event/first read is insufficient: v0.4.0 can restore the
      // initial native value on a subsequent render while Go keeps the edit.
      await page.waitFor(500);
      const settled = native('get-app-state', '--window-id', String(window.id)).snapshot.treeText.split('\n');
      const after = settled.findIndex(line => line.includes('container ' + label));
      let actual;
      for (const line of settled.slice(after + 1)) {
        if (!line.includes('text field')) break;
        actual = line.match(/Value: (.*)$/)?.[1];
      }
      const state = await data();
      steps.push({ name: 'native-input-persistence', label, expected: value, actual,
        echo: state.texts.find(t => t.startsWith('当前输入：')) });
      assert.equal(actual, value, label + ': native input reverted after rendering');
    };
    const screenshot = async name => {
      // Let the simulator's native compositor finish after the setData commit.
      await page.waitFor(500);
      await mini.screenshot({ path: path.join(output, name) });
    };
    const record = async name => {
      const state = await data();
      steps.push({ name, overlays: state.overlays,
        echo: state.texts.find(t => t.startsWith('当前输入：')),
        inputs: state.nodes.filter(n => n.k === 'input').map(n => ({ label: n.ax?.l, value: n.v })) });
    };

    await wait('initial Chinese page', s => s.texts.includes('马拉松配速计算器'));
    const info = await mini.systemInfo();
    const toolPackage = JSON.parse(await fs.readFile('/Applications/wechatwebdevtools.app/Contents/Resources/app.asar.unpacked/package.json', 'utf8'));
    environment = { toolVersion: toolPackage.version, sdk: info.SDKVersion, platform: info.platform,
      model: info.model, width: info.windowWidth, height: info.windowHeight, physicalDevice: false };
    await record('initial');
    await screenshot('simulator-home.png');
    await tap('选择距离');
    await tap('10 公里');
    const pending = await wait('pending distance', s => s.texts.includes('● 10 公里'));
    assert.ok(pending.texts.some(t => t.startsWith('当前输入：全马')));
    assert.equal(pending.nodes.filter(n => n.k === 'input').length, 0, 'modal must hide native inputs');
    await screenshot('simulator-dialog.png');
    await tap('取消');
    await wait('cancel', s => !s.overlays && s.texts.some(t => t.startsWith('当前输入：全马')));
    await record('cancel-preserves-distance');
    await tap('选择距离');
    await tap('自定义');
    await tap('确定');
    await wait('confirm custom', s => !s.overlays && s.texts.some(t => t.startsWith('当前输入：自定义：')));
    await input('自定义距离（公里）', '12.345');
    for (const [label, value] of [['目标时', '01'], ['目标分', '23'], ['目标秒', '45'], ['开始时', '23'], ['开始分', '59'], ['开始秒', '58']]) {
      await input(label, value);
    }
    await wait('all edited values echoed', s => s.texts.includes('当前输入：自定义：12.345 公里；目标 01:23:45；开始 23:59:58'));
    await tap('收起键盘');
    await record('custom-and-time-edits');
    await screenshot('simulator-inputs.png');
    const scrollId = await find('scroll-view');
    await send('MDPElement', 'scroll', { nodeId: scrollId, y: 10000 });
    const scroll = await send('MDPElement', 'getLayout', { nodeId: scrollId });
    assert.ok(scroll.scrollTop > 1000, 'native list must actually scroll');
    await screenshot('simulator-last-row.png');
    steps.push({ name: 'native-scroll-to-bottom', ...scroll });
    const result = { environment, steps, passed: true, scope: 'WeChat simulator only; sample splits; no phone or upload acceptance' };
    await fs.writeFile(path.join(output, 'simulator-results.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    const result = { environment, steps, passed: false, failure: error.message,
      scope: 'WeChat simulator only; no phone or upload acceptance' };
    await mini.screenshot({ path: path.join(output, 'simulator-failure.png') }).catch(() => {});
    await fs.writeFile(path.join(output, 'simulator-results.json'), JSON.stringify(result, null, 2) + '\n');
    console.error(JSON.stringify(result, null, 2));
    throw error;
  } finally {
    await mini.disconnect();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
