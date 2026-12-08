// Keep every exported checkpoint within the canvas limit, including 1000 km routes.
const MAX_ROWS_PER_COLUMN = 40;
const ink = '#172e40';
const muted = '#435c70';
const accent = '#075880';
const rule = '#cfdee8';
const tint = '#edf5fa';

function imageRows(result) {
  if (result.distanceKm <= 10) return result.rows;
  const finish = result.rows[result.rows.length - 1];
  const rows = result.rows.filter(row => row !== finish && Number(row.km) % 5 === 0);
  if (result.halfway) {
    const next = rows.findIndex(row => Number(row.km) > Number(result.halfway.km));
    rows.splice(next === -1 ? rows.length : next, 0, result.halfway);
  }
  return [...rows, finish];
}

function createPaceImage(result, { kind, startText = '' }) {
  if (!result?.ok || !result.rows.length) return null;
  const card = kind === 'card';
  const finish = result.rows[result.rows.length - 1];
  const hasStart = Boolean(finish.finishTime);
  const rows = imageRows(result);
  const columns = Math.max(rows.length > (card ? 8 : 5) ? 2 : 1, Math.ceil(rows.length / MAX_ROWS_PER_COLUMN));
  const rowsPerColumn = Math.ceil(rows.length / columns);
  const pad = card ? 32 : 16;
  const gap = card ? 16 : 12;
  const width = Math.max(card ? 640 : 216, pad * 2 + columns * (card ? 242 : 202) + (columns - 1) * gap);
  const columnWidth = (width - pad * 2 - (columns - 1) * gap) / columns;
  const tableTop = card ? (hasStart ? 276 : 224) : 64;
  const headerHeight = 30;
  const rowHeight = card ? 25 : 27;
  const height = tableTop + headerHeight + rowsPerColumn * rowHeight + pad;
  const rectangles = [];
  const labels = [];

  function rect(x, y, w, h, color) {
    rectangles.push({ x, y, width: w, height: h, color });
  }

  function label(text, x, y, options = {}) {
    const { color = ink, size = 18, bold = false, align = 'left', maxWidth = width - pad * 2 } = options;
    labels.push({ text, x, y, color, size, bold, align, maxWidth });
  }

  rect(0, 0, width, height, '#ffffff');
  if (card) {
    rect(0, 0, width, tableTop - 34, tint);
    rect(0, 0, width, 6, accent);
    label('配速卡片', pad, 38, { color: accent, size: 20, bold: true });
    label(`${result.distanceKm} 公里`, pad, 81, { size: 38, bold: true });
    const metrics = [
      ['平均配速', `${result.paceText} / 公里`], ['完赛用时', finish.time]
    ];
    if (hasStart) metrics.push(['起跑时刻', startText], ['预计完赛', finish.finishTime]);
    const metricWidth = (width - 2 * pad - gap) / 2;
    for (const [index, [title, value]] of metrics.entries()) {
      const x = pad + (index % 2) * (metricWidth + gap);
      const y = 126 + Math.floor(index / 2) * 62;
      label(title, x, y, { color: muted, size: 17, maxWidth: metricWidth });
      label(value, x, y + 29, { size: index < 2 ? 30 : 25, bold: true, maxWidth: metricWidth });
    }
    label(result.distanceKm > 10 ? '关键分段' : '分段', pad, tableTop - 14, { bold: true });
  } else {
    label(`配速手环 · ${result.distanceKm} km`, pad, 34, { size: 22, bold: true });
  }

  for (let column = 0; column < columns; column++) {
    const x = pad + column * (columnWidth + gap);
    const left = x + 7;
    const right = x + columnWidth - 7;
    const showBoth = card && hasStart;
    const elapsedX = showBoth ? x + columnWidth * 0.44 : right;
    const elapsedAlign = showBoth ? 'center' : 'right';
    const kmWidth = columnWidth * (showBoth ? 0.23 : 0.34);
    const elapsedWidth = columnWidth * (showBoth ? 0.29 : 0.56);
    const arrivalWidth = columnWidth * (showBoth ? 0.37 : 0.56);
    rect(x, tableTop, columnWidth, headerHeight, tint);
    label('公里', left, tableTop + headerHeight / 2, { color: muted, size: 16, maxWidth: kmWidth });
    if (card || !hasStart) {
      label('累计用时', elapsedX, tableTop + headerHeight / 2, {
        color: muted, size: 16, align: elapsedAlign, maxWidth: elapsedWidth
      });
    }
    if (hasStart) {
      label('到达时刻', right, tableTop + headerHeight / 2, {
        color: muted, size: 16, align: 'right', maxWidth: arrivalWidth
      });
    }

    const run = rows.slice(column * rowsPerColumn, (column + 1) * rowsPerColumn);
    for (const [index, row] of run.entries()) {
      const top = tableTop + headerHeight + index * rowHeight;
      const y = top + rowHeight / 2;
      const bold = row === finish || row === result.halfway;
      const color = bold ? accent : ink;
      if (bold) rect(x, top, columnWidth, rowHeight, tint);
      rect(x, top + rowHeight - 1, columnWidth, 1, rule);
      label(row.km, left, y, { color, bold, maxWidth: kmWidth });
      if (card || !hasStart) {
        label(row.time, elapsedX, y, { color, bold, align: elapsedAlign, maxWidth: elapsedWidth });
      }
      if (hasStart) {
        label(row.finishTime, right, y, { color, bold, align: 'right', maxWidth: arrivalWidth });
      }
    }
  }

  return { width, height, rectangles, labels };
}

function drawPaceImage(canvas, image) {
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  for (const rect of image.rectangles) {
    context.fillStyle = rect.color;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
  context.textBaseline = 'middle';
  for (const label of image.labels) {
    context.fillStyle = label.color;
    context.font = `${label.bold ? 'bold ' : ''}${label.size}px sans-serif`;
    context.textAlign = label.align;
    context.fillText(label.text, label.x, label.y, label.maxWidth);
  }
}

module.exports = { createPaceImage, drawPaceImage };
