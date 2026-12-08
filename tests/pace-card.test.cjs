const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate } = require('../miniprogram/utils/pace');
const { createPaceImage, drawPaceImage } = require('../miniprogram/utils/pace-card');

function texts(image) {
  return image.labels.map(label => label.text);
}

function assertFits(image) {
  assert.ok(image.width <= 1365);
  assert.ok(image.height <= 1365);
  for (const { x, y, width, height } of image.rectangles) {
    assert.ok(x >= 0 && y >= 0 && x + width <= image.width + 1e-8 && y + height <= image.height);
  }
  const labelsByBaseline = new Map();
  for (const { x, y, size, align, maxWidth } of image.labels) {
    const left = x - (align === 'right' ? maxWidth : align === 'center' ? maxWidth / 2 : 0);
    const right = left + maxWidth;
    assert.ok(left >= 0 && right <= image.width + 1e-8, `${align} text at ${x} must fit`);
    assert.ok(y - size / 2 >= 0 && y + size / 2 <= image.height);
    const neighbors = labelsByBaseline.get(y) || [];
    for (const block of neighbors) assert.ok(left >= block.right || right <= block.left, 'columns must stay separate');
    labelsByBaseline.set(y, [...neighbors, { left, right }]);
  }
}

test('card selects existing key rows and preserves full-marathon halfway and overnight times', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], startValue: [23, 0, 0] };
  const result = calculate(input);
  const card = createPaceImage(result, { kind: 'card', startText: '23:00:00' });
  assert.deepEqual(card, createPaceImage(calculate({ ...input, keySplits: true }), {
    kind: 'card', startText: '23:00:00'
  }));
  const labels = texts(card);
  for (const text of ['42.195 公里', '05:41 / 公里', '04:00:00', '23:00:00', '次日 03:00:00',
    '21.0975', result.halfway.time, result.halfway.finishTime]) {
    assert.ok(labels.includes(text), text);
  }
  assert.ok(!labels.includes('1'));
  assert.deepEqual(card.rectangles[0], { x: 0, y: 0, width: card.width, height: card.height, color: '#ffffff' });
  assertFits(card);
});

test('wristband uses only the matching time column and preserves the short course rows', () => {
  const result = calculate({ distance: 10, targetValue: [0, 45, 0] });
  const band = createPaceImage(result, { kind: 'band' });
  assertFits(band);
  assert.ok(!texts(band).includes('到达时刻'));
  assert.deepEqual(texts(band).filter(value => /^\d+$/.test(value)), result.rows.map(row => row.km));
  assert.deepEqual(texts(band).filter(value => value.includes(':')), result.rows.map(row => row.time));

  const full = calculate({ distance: 42.195, targetValue: [4, 0, 0], startValue: [22, 0, 0], keySplits: true });
  const arrivalBand = createPaceImage(full, { kind: 'band', startText: '22:00:00' });
  assertFits(arrivalBand);
  assert.ok(texts(arrivalBand).includes('到达时刻'));
  assert.ok(!texts(arrivalBand).includes('累计用时'));
  assert.deepEqual(texts(arrivalBand).filter(value => value.includes(':')), full.rows.map(row => row.finishTime));
});

test('both formats retain all 200 key rows for 1000 km inside the canvas limit', () => {
  const result = calculate({ distance: 1000, targetValue: [23, 59, 59], startValue: [23, 59, 59] });
  for (const kind of ['card', 'band']) {
    const image = createPaceImage(result, { kind, startText: '23:59:59' });
    assertFits(image);
    assert.deepEqual(texts(image).filter(value => /^\d+$/.test(value)),
      result.rows.filter(row => Number(row.km) % 5 === 0).map(row => row.km));
  }
});

test('drawing fills the canvas and uses system fonts, with no drawing plan for an error', () => {
  assert.equal(createPaceImage(calculate(), { kind: 'card' }), null);
  const result = calculate({ distance: 0.0001, targetValue: [23, 59, 59] });
  const image = createPaceImage(result, { kind: 'card' });
  const fonts = [];
  const context = {
    fillRect() {},
    fillText() { fonts.push(this.font); }
  };
  const canvas = { getContext(type) { assert.equal(type, '2d'); return context; } };
  drawPaceImage(canvas, image);
  assert.equal(canvas.width, image.width);
  assert.equal(canvas.height, image.height);
  assert.equal(fonts.length, image.labels.length);
  assert.ok(fonts.every(font => /^(bold )?\d+px sans-serif$/.test(font)));
});
