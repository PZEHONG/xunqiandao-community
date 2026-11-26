const SIZE = 1000;
const CENTER = SIZE / 2;
const UNITS_PER_MM = 22.5;
const radians = (degrees: number) => degrees * Math.PI / 180;
export const contractTitleSpread = 260;

// The 42 mm layouts reference sections 6.1.4, 6.2.1 and 6.2.2 of DB11/T 918—2021.
const reference = {
  diameter: 42,
  border: 1.2,
  star: 14,
  starOffset: 0.5,
  titleHeight: 7,
  titleClearance: 0.75,
  titleSpread: 270,
  contractStarOffset: 1.5,
  subtitleHeight: 6.5,
  subtitleTop: 6.5,
  serialHeight: 1.2,
  serialWidth: 1,
  serialSpacing: 2,
  serialClearance: 1,
};

const innerRadius = reference.diameter / 2 - reference.border;
const roundToHundredths = (value: number) => Number(value.toFixed(2));
const textGap = 0.4 * UNITS_PER_MM;
const securityLineHalfHeight = 9 + 2.5;
const starBottomRatio = Math.cos(Math.PI / 5) / 2;

export const stampFonts = {
  song: '"Songti SC","SimSun","Noto Serif CJK SC",serif',
  hei: '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif',
  kai: '"Kaiti SC","KaiTi","STKaiti",serif',
  arial: 'Arial,"Liberation Sans",sans-serif',
};

export const defaultStamp = {
  title: '示例实习服务有限公司', subtitle: '', serial: '',
  titleSize: reference.titleHeight, subtitleSize: reference.subtitleHeight, serialSize: reference.serialHeight,
  titleSpread: reference.titleSpread,
  titleRadius: roundToHundredths(innerRadius - reference.titleClearance - reference.titleHeight / 2),
  subtitleSpacing: 0.35, subtitleY: reference.subtitleTop,
  serialSpacing: reference.serialSpacing,
  serialRadius: roundToHundredths(innerRadius - reference.serialClearance - reference.serialHeight / 2),
  titleFont: 'song' as keyof typeof stampFonts,
  subtitleFont: 'song' as keyof typeof stampFonts,
  serialFont: 'arial' as keyof typeof stampFonts,
  color: '#c91e27', border: reference.border, star: reference.star, opacity: 100, wear: 0,
  line: 'off' as 'off' | 'wave' | 'zigzag', lineLength: 190, lineOffset: 0,
};

export type StampSettings = typeof defaultStamp;

type InkBounds = { left: number; right: number; top: number; bottom: number };

type ArcText = {
  value: string;
  height: number;
  font: keyof typeof stampFonts;
  radius: number;
} & ({ bottom?: false; spread: number } | { bottom: true; spacing: number });

function setTextHeight(context: CanvasRenderingContext2D, size: number, font: keyof typeof stampFonts, sample: string) {
  const height = size * UNITS_PER_MM;
  context.font = height + 'px ' + stampFonts[font];
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = context.measureText(sample);
  const scale = ascent + descent > 0 ? height / (ascent + descent) : 1;
  return { scale, baseline: (ascent - descent) / 2 };
}

function drawArc(context: CanvasRenderingContext2D, text: ArcText, innerEdge: number, angleLimit: number) {
  const characters = Array.from(text.value.trim());
  const bounds: InkBounds[] = [];
  if (!characters.length) return { bounds, halfAngle: 0 };
  const { scale, baseline } = setTextHeight(context, text.height, text.font, text.bottom ? '0' : '国');
  const glyphs = characters.map(character => {
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right,
      actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = context.measureText(character);
    const width = left + right;
    const digit = text.bottom && /^[0-9]$/.test(character);
    const y = text.bottom ? (ascent - descent) / 2 : baseline;
    const heightScale = digit && ascent + descent > 0 ? text.height * UNITS_PER_MM / (ascent + descent) : scale;
    const top = (y - ascent) * heightScale;
    const bottom = (y + descent) * heightScale;
    return { character, width, x: (left - right) / 2, y, heightScale, top, bottom,
      targetWidth: digit ? reference.serialWidth * UNITS_PER_MM : width };
  });
  const halfWidth = Math.max(...glyphs.map(glyph => glyph.targetWidth / 2));
  const radialExtent = Math.max(...glyphs.map(glyph => Math.max(-glyph.top, glyph.bottom)));
  const edge = innerEdge - UNITS_PER_MM * (text.bottom ? reference.serialClearance : 0.5);
  // The corners of a rotated glyph also need to clear the inner edge of the ring.
  const radius = Math.min(text.radius * UNITS_PER_MM, Math.sqrt(edge ** 2 - halfWidth ** 2) - radialExtent);
  const innerGlyphRadius = radius - radialExtent;
  const angularPadding = Math.atan2(halfWidth, innerGlyphRadius);
  const intervals = characters.length - 1;
  const requestedHalfAngle = text.bottom ? intervals * text.spacing * UNITS_PER_MM / (2 * radius) : radians(text.spread / 2);
  const halfSpread = Math.min(requestedHalfAngle, Math.max(0, angleLimit - angularPadding));
  const increment = intervals ? 2 * halfSpread / intervals : 0;
  const availableWidth = intervals ? 2 * innerGlyphRadius * Math.sin(increment / 2) * 0.94 : Infinity;
  let outermostAngle = 0;

  for (const [index, glyph] of glyphs.entries()) {
    if (glyph.width <= 0 || glyph.bottom <= glyph.top) continue;
    const offset = increment * (index - intervals / 2);
    const angle = text.bottom ? Math.PI - offset : offset;
    const rotation = text.bottom ? -offset : offset;
    const x = CENTER + radius * Math.sin(angle);
    const y = CENTER - radius * Math.cos(angle);
    const width = Math.min(glyph.targetWidth, availableWidth);
    const cosine = Math.cos(rotation);
    const sine = Math.sin(rotation);
    const corners = [glyph.top, glyph.bottom].flatMap(dy => [-width / 2, width / 2].map(dx => ({
      x: x + dx * cosine - dy * sine,
      y: y + dx * sine + dy * cosine,
    })));
    bounds.push({ left: Math.min(...corners.map(corner => corner.x)), right: Math.max(...corners.map(corner => corner.x)),
      top: Math.min(...corners.map(corner => corner.y)), bottom: Math.max(...corners.map(corner => corner.y)) });
    outermostAngle = Math.max(outermostAngle, Math.abs(offset) + Math.atan2(width / 2, innerGlyphRadius));
    context.save();
    context.translate(x, y);
    context.rotate(rotation);
    context.scale(width / glyph.width, glyph.heightScale);
    context.fillText(glyph.character, glyph.x, glyph.y);
    context.restore();
  }
  return { bounds, halfAngle: outermostAngle };
}

function horizontalRoom(top: number, bottom: number, innerEdge: number, obstacles: InkBounds[]) {
  const radialDistance = Math.max(Math.abs(top - CENTER), Math.abs(bottom - CENTER));
  const halfChord = Math.sqrt(Math.max(0, (innerEdge - textGap) ** 2 - radialDistance ** 2));
  return 2 * obstacles.reduce((halfWidth, bounds) => {
    if (bounds.bottom + textGap <= top || bounds.top - textGap >= bottom) return halfWidth;
    return Math.min(halfWidth, Math.max(0, bounds.left - CENTER - textGap, CENTER - bounds.right - textGap));
  }, halfChord);
}

function drawSubtitle(context: CanvasRenderingContext2D, stamp: StampSettings, starBottom: number,
  bottomLimit: number, innerEdge: number, obstacles: InkBounds[]) {
  const characters = Array.from(stamp.subtitle.trim());
  if (!characters.length) return starBottom;
  const desiredHeight = stamp.subtitleSize * UNITS_PER_MM;
  const top = Math.max(starBottom + textGap, Math.min(CENTER + stamp.subtitleY * UNITS_PER_MM, bottomLimit - desiredHeight));
  const bottom = Math.min(top + desiredHeight, bottomLimit);
  const availableWidth = horizontalRoom(top, bottom, innerEdge, obstacles);
  if (bottom <= top || availableWidth <= 0) return starBottom;

  context.font = desiredHeight + 'px ' + stampFonts[stamp.subtitleFont];
  const spacing = stamp.subtitleSpacing * UNITS_PER_MM;
  const metrics = characters.map(character => context.measureText(character));
  const widths = metrics.map(glyph => Math.max(glyph.width, glyph.actualBoundingBoxLeft + glyph.actualBoundingBoxRight));
  const ascent = Math.max(...metrics.map(glyph => glyph.actualBoundingBoxAscent));
  const descent = Math.max(...metrics.map(glyph => glyph.actualBoundingBoxDescent));
  const totalWidth = widths.reduce((sum, width) => sum + width, 0) + (characters.length - 1) * spacing;
  if (ascent + descent <= 0 || totalWidth <= 0) return starBottom;
  let x = -totalWidth / 2;
  context.save();
  context.translate(CENTER, top);
  context.scale(Math.min(1, availableWidth / totalWidth), (bottom - top) / (ascent + descent));
  characters.forEach((character, index) => {
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = metrics[index];
    context.fillText(character, x + (widths[index] + left - right) / 2, ascent);
    x += widths[index] + spacing;
  });
  context.restore();
  return bottom;
}

function drawStar(context: CanvasRenderingContext2D, diameter: number, offset: number) {
  if (!diameter) return;
  context.beginPath();
  for (let point = 0; point < 10; point++) {
    const angle = -Math.PI / 2 + point * Math.PI / 5;
    const innerRatio = Math.sin(Math.PI / 10) / Math.sin(3 * Math.PI / 10);
    const distance = diameter * UNITS_PER_MM / 2 * (point % 2 ? innerRatio : 1);
    const x = CENTER + Math.cos(angle) * distance;
    const y = CENTER - offset * UNITS_PER_MM + Math.sin(angle) * distance;
    if (point === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
}

function drawSecurityLine(context: CanvasRenderingContext2D, stamp: StampSettings, top: number,
  bottom: number, innerEdge: number, obstacles: InkBounds[]) {
  if (stamp.line === 'off') return;
  const center = Math.min(Math.max(757 + stamp.lineOffset, top + textGap + securityLineHalfHeight), bottom - securityLineHalfHeight);
  const length = Math.min(stamp.lineLength, horizontalRoom(center - securityLineHalfHeight, center + securityLineHalfHeight, innerEdge, obstacles) - 5);
  if (length <= 0) return;
  context.lineWidth = 5;
  context.beginPath();
  for (let point = 0; point <= 160; point++) {
    const progress = point / 160;
    const angle = progress * Math.PI * 10;
    const wave = stamp.line === 'wave' ? Math.sin(angle) : Math.asin(Math.sin(angle)) * 2 / Math.PI;
    const x = CENTER + (progress - 0.5) * length;
    const y = center + wave * 9;
    if (point === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
}

function distress(context: CanvasRenderingContext2D, strength: number) {
  if (!strength) return;
  let seed = 187192;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  context.globalCompositeOperation = 'destination-out';
  for (let index = 0; index < strength * 86; index++) {
    const x = random() * SIZE;
    const y = random() * SIZE;
    const radius = 1.2 + random() ** 4 * (3 + strength / 8);
    context.globalAlpha = 0.25 + random() * 0.7;
    context.beginPath();
    context.ellipse(x, y, radius * 1.4, radius, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
}

export function renderStamp(canvas: HTMLCanvasElement, stamp: StampSettings, transparent = true) {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器无法绘制印章。');
  context.save();
  context.fillStyle = stamp.color;
  context.strokeStyle = stamp.color;
  context.globalAlpha = stamp.opacity / 100;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  if (stamp.border) {
    context.lineWidth = stamp.border * UNITS_PER_MM;
    context.beginPath();
    const radius = (reference.diameter - stamp.border) * UNITS_PER_MM / 2;
    context.arc(CENTER, CENTER, radius, 0, Math.PI * 2);
    context.stroke();
  }
  const innerEdge = (reference.diameter / 2 - stamp.border) * UNITS_PER_MM;
  const hasSubtitle = Boolean(stamp.subtitle.trim());
  const starOffset = hasSubtitle ? reference.contractStarOffset : reference.starOffset;
  drawStar(context, stamp.star, starOffset);
  const starBottom = stamp.star ? CENTER + (stamp.star * starBottomRatio - starOffset) * UNITS_PER_MM : CENTER;
  const serial = drawArc(context, { value: stamp.serial, height: stamp.serialSize, font: stamp.serialFont,
    radius: stamp.serialRadius, spacing: stamp.serialSpacing, bottom: true }, innerEdge, radians(55));
  const titleLimit = serial.halfAngle ? Math.PI - serial.halfAngle - radians(2) : Math.PI;
  const title = drawArc(context, { value: stamp.title, height: stamp.titleSize, font: stamp.titleFont,
    radius: stamp.titleRadius, spread: hasSubtitle ? Math.min(contractTitleSpread, stamp.titleSpread) : stamp.titleSpread }, innerEdge, titleLimit);
  const obstacles = [...title.bounds, ...serial.bounds];
  const serialTop = serial.bounds.reduce((top, glyph) => {
    // Keep the row above the centre digits. The side digits limit its width separately.
    const centerZone = reference.serialSpacing * UNITS_PER_MM;
    return glyph.left <= CENTER + centerZone && glyph.right >= CENTER - centerZone ? Math.min(top, glyph.top) : top;
  }, CENTER + innerEdge);
  const lineBottom = serialTop - textGap;
  const lineSpace = stamp.line === 'off' ? 0 : 2 * securityLineHalfHeight + textGap;
  const subtitleBottom = drawSubtitle(context, stamp, starBottom, lineBottom - lineSpace, innerEdge, obstacles);
  drawSecurityLine(context, stamp, subtitleBottom, lineBottom, innerEdge, obstacles);
  distress(context, stamp.wear);
  context.restore();
  if (!transparent) {
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, SIZE, SIZE);
    context.globalCompositeOperation = 'source-over';
  }
  return canvas;
}

export function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成图片，请重试。')), 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
