// Keep the card within the canvas limit, including 1000 km routes.
const MAX_ROWS_PER_COLUMN = 40;
const BAND_WIDTH = 200; // 25 mm at 8 pixels per millimeter
const BAND_HEIGHT = 1424; // 170 mm around the wrist plus an 8 mm overlap
const BAND_SEAM_Y = 1360;
const BAND_LEAD_IN = 72;
const BAND_TABLE_TOP = 254;
const BAND_ROWS_PER_STRIP = 23;
const BAND_GAP = 24;
const bandBlue = '#173e6b';
const bandTint = '#e3edf7';
const ink = '#172e40';
const muted = '#435c70';
const accent = '#075880';
const rule = '#cfdee8';
const tint = '#edf5fa';

function imageRows(result, interval = 5) {
  if (result.customSplits || result.distanceKm <= 10) return result.rows;
  const finish = result.rows[result.rows.length - 1];
  const rows = result.rows.filter(row => row !== finish && Number(row.km) % interval === 0);
  if (result.halfway) {
    const next = rows.findIndex(row => Number(row.km) > Number(result.halfway.km));
    rows.splice(next === -1 ? rows.length : next, 0, result.halfway);
  }
  return [...rows, finish];
}

function createLayout(width, height, pad) {
  const rectangles = [];
  const labels = [];
  return {
    image: { width, height, rectangles, labels },
    rect(x, y, w, h, color) {
      rectangles.push({ x, y, width: w, height: h, color });
    },
    label(text, x, y, options = {}) {
      const { color = ink, size = 18, bold = false, align = 'left', maxWidth = width - pad * 2, family = 'sans-serif' } = options;
      labels.push({ text, x, y, color, size, bold, align, maxWidth, family });
    }
  };
}

function createCard(result, rows, finish, startText) {
  const hasStart = Boolean(finish.finishTime);
  const columns = Math.max(rows.length > 8 ? 2 : 1, Math.ceil(rows.length / MAX_ROWS_PER_COLUMN));
  const rowsPerColumn = Math.ceil(rows.length / columns);
  const pad = 32;
  const gap = 16;
  const width = Math.max(640, pad * 2 + columns * 242 + (columns - 1) * gap);
  const columnWidth = (width - pad * 2 - (columns - 1) * gap) / columns;
  const tableTop = hasStart ? 276 : 224;
  const headerHeight = 30;
  const rowHeight = 25;
  const height = tableTop + headerHeight + rowsPerColumn * rowHeight + pad;
  const { image, rect, label } = createLayout(width, height, pad);

  rect(0, 0, width, height, '#ffffff');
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
  const splitTitle = result.customSplits ? '自定义检查点' : result.distanceKm > 10 ? '关键分段' : '分段';
  label(splitTitle, pad, tableTop - 14, { bold: true });

  for (let column = 0; column < columns; column++) {
    const x = pad + column * (columnWidth + gap);
    const left = x + 7;
    const right = x + columnWidth - 7;
    const elapsedX = hasStart ? x + columnWidth * 0.44 : right;
    const elapsedAlign = hasStart ? 'center' : 'right';
    const kmWidth = columnWidth * (hasStart ? 0.23 : 0.34);
    const elapsedWidth = columnWidth * (hasStart ? 0.29 : 0.56);
    const arrivalWidth = columnWidth * 0.37;
    rect(x, tableTop, columnWidth, headerHeight, tint);
    label('公里', left, tableTop + headerHeight / 2, { color: muted, size: 16, maxWidth: kmWidth });
    label('累计用时', elapsedX, tableTop + headerHeight / 2, {
      color: muted, size: 16, align: elapsedAlign, maxWidth: elapsedWidth
    });
    if (hasStart) {
      label('到达时刻', right, tableTop + headerHeight / 2, {
        color: muted, size: 16, align: 'right', maxWidth: arrivalWidth
      });
    }

    const run = rows.slice(column * rowsPerColumn, (column + 1) * rowsPerColumn);
    for (const [index, row] of run.entries()) {
      const top = tableTop + headerHeight + index * rowHeight;
      const y = top + rowHeight / 2;
      const bold = row === finish || row.km === result.halfway?.km;
      const color = bold ? accent : ink;
      if (bold) rect(x, top, columnWidth, rowHeight, tint);
      rect(x, top + rowHeight - 1, columnWidth, 1, rule);
      label(row.km, left, y, { color, bold, maxWidth: kmWidth });
      label(row.time, elapsedX, y, { color, bold, align: elapsedAlign, maxWidth: elapsedWidth });
      if (hasStart) {
        label(row.finishTime, right, y, { color, bold, align: 'right', maxWidth: arrivalWidth });
      }
    }
  }
  return image;
}

function bandTime(time) {
  return time.replace(/^0/, '');
}

function createBand(result, rows, finish) {
  const stripCount = Math.ceil(rows.length / BAND_ROWS_PER_STRIP);
  const width = stripCount * BAND_WIDTH + (stripCount - 1) * BAND_GAP;
  const pad = 12;
  const { image, rect, label } = createLayout(width, BAND_HEIGHT, pad);
  const title = result.halfway ? '全马配速计划' : `${result.distanceKm} km 配速计划`;
  rect(0, 0, width, BAND_HEIGHT, '#ffffff');

  for (let index = 0; index < stripCount; index++) {
    const x = index * (BAND_WIDTH + BAND_GAP);
    const center = x + BAND_WIDTH / 2;
    const left = x + pad;
    const right = x + BAND_WIDTH - pad;
    const textWidth = BAND_WIDTH - 2 * pad;
    const start = index * BAND_ROWS_PER_STRIP;
    const stripRows = rows.slice(start, start + BAND_ROWS_PER_STRIP);
    const rowHeight = Math.min(62, Math.floor((BAND_SEAM_Y - BAND_TABLE_TOP - 48) / stripRows.length));
    const heading = stripCount === 1 ? title : `${result.distanceKm} km · ${index + 1}/${stripCount}`;
    const summary = { align: 'center', color: '#ffffff', maxWidth: textWidth };

    rect(x, BAND_LEAD_IN, BAND_WIDTH, 215 - BAND_LEAD_IN, bandBlue);
    label(heading, center, 96, { ...summary, size: 19 });
    label(bandTime(finish.time), center, 143, { ...summary, size: 34, bold: true, family: 'monospace' });
    label(`均配 ${result.paceText} / km`, center, 184, { ...summary, size: 20 });
    rect(x, 215, BAND_WIDTH, BAND_TABLE_TOP - 215, bandTint);
    label('公里', left, 234, { size: 19, maxWidth: 62 });
    label('累计用时', right, 234, { size: 19, align: 'right', maxWidth: 112 });

    for (const [rowIndex, row] of stripRows.entries()) {
      const top = BAND_TABLE_TOP + rowIndex * rowHeight;
      const y = top + rowHeight / 2;
      const point = row === finish ? '终点' : row.km === result.halfway?.km ? '半程' : row.km;
      const highlight = point === '半程' || point === '终点';
      if (highlight || rowIndex % 2 === 0) rect(x, top, BAND_WIDTH, rowHeight, highlight ? bandTint : '#f2f5f8');
      label(point, left, y, { size: point.length > 5 ? 17 : 23, bold: highlight, maxWidth: 62 });
      label(bandTime(row.time), right, y, { size: 26, bold: true, family: 'monospace', align: 'right', maxWidth: 112 });
    }

    for (let dash = 7; dash < BAND_WIDTH - 2; dash += 12) {
      rect(x + dash, BAND_SEAM_Y, Math.min(6, BAND_WIDTH - dash - 2), 1, rule);
    }
    rect(x, 0, BAND_WIDTH, 1, rule);
    rect(x, BAND_HEIGHT - 1, BAND_WIDTH, 1, rule);
    rect(x, 0, 1, BAND_HEIGHT, rule);
    rect(x + BAND_WIDTH - 1, 0, 1, BAND_HEIGHT, rule);
  }
  return image;
}

function createPaceImage(result, { kind, startText = '' }) {
  if (!result?.ok || !result.rows.length) return null;
  const finish = result.rows[result.rows.length - 1];
  if (kind === 'card') return createCard(result, imageRows(result), finish, startText);
  const interval = result.distanceKm <= 42.195 ? 2 : 5;
  return createBand(result, imageRows(result, interval), finish);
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
    context.font = `${label.bold ? 'bold ' : ''}${label.size}px ${label.family}`;
    context.textAlign = label.align;
    context.fillText(label.text, label.x, label.y, label.maxWidth);
  }
}

module.exports = { createPaceImage, drawPaceImage };
