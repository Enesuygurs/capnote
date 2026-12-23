// Folder colors: one family of tones that go together. Every color has the same lightness and
// colorfulness in OKLCH (a color space where equal numbers look equally light and vivid), so
// they differ only in hue; the hues go around the wheel in even steps from the default accent's
// amber. A new folder takes the hue farthest from the colors the folders already have, so
// folders made one after another stay easy to tell apart.

const LIGHTNESS = 0.7;
const CHROMA = 0.14;
const STEPS = 16;
const START_HUE = 70; // the default accent (#f59e0b) in OKLCH

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

// OKLCH to linear sRGB (Björn Ottosson's OKLab)
function oklchToLinear(l, c, hue) {
  const h = (hue * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
    -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
    -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
  ];
}

// A hue at the palette's lightness, as vivid as the screen can show up to CHROMA
function toneHex(hue) {
  let c = CHROMA;
  let rgb = oklchToLinear(LIGHTNESS, c, hue);
  while (rgb.some((v) => v < 0 || v > 1) && c > 0) {
    c -= 0.005;
    rgb = oklchToLinear(LIGHTNESS, c, hue);
  }
  return (
    '#' +
    rgb
      .map((v) => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255))
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

const HEX = /^#[0-9a-f]{6}$/i;
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// A #rrggbb color in OKLab: [lightness, a, b]
function labOf(hex) {
  const [r, g, b] = channels(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363083432 * g + 0.0514702862 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

// The hue of a #rrggbb color, or null for a gray one (or one that is not a color)
export function hueOf(hex) {
  const value = String(hex || '').trim();
  if (!HEX.test(value)) return null;
  const [, a, b] = labOf(value);
  if (Math.hypot(a, b) < 0.03) return null;
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}

// Two #rrggbb colors one takes for the same
export function sameColor(x, y) {
  const a = labOf(x);
  const b = labOf(y);
  return Math.hypot(...a.map((v, i) => v - b[i])) < 0.04;
}

// "#53A3F2", "53a3f2" or "5af" (with an opacity or not) as #RRGGBB, else null
export function readHex(text) {
  const m = /^#?([0-9a-f]{3,8})$/i.exec(String(text || '').trim());
  if (!m || m[1].length === 5 || m[1].length === 7) return null;
  const long = m[1].length > 4 ? m[1] : [...m[1]].map((c) => c + c).join('');
  return `#${long.slice(0, 6).toUpperCase()}`;
}

const hexOf = (rgb) =>
  `#${rgb
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`.toUpperCase();

// A color made dark enough for white words on it
export function inkOf(hex) {
  const rgb = channels(hex);
  let ink = rgb;
  for (let k = 1; k > 0; k -= 0.04) {
    ink = rgb.map((v) => v * k);
    const [r, g, b] = ink.map(toLinear);
    if (1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.7) break;
  }
  return hexOf(ink);
}

// A #rrggbb color as hue (0-360), saturation and value (0-1), and back
export function hsvOf(hex) {
  const [r, g, b] = channels(hex);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  let h = 0;
  if (d) h = v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: v ? d / v : 0, v };
}

export function hsvHex({ h, s, v }) {
  return hexOf(
    [5, 3, 1].map((n) => {
      const k = (n + h / 60) % 6;
      return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    })
  );
}

export const FOLDER_PALETTE = Array.from({ length: STEPS }, (_, i) =>
  toneHex(START_HUE + (360 / STEPS) * i)
);

const hueGap = (x, y) => {
  const d = Math.abs(x - y) % 360;
  return d > 180 ? 360 - d : d;
};

// The palette color for a new folder, given the colors the folders have now: the one whose hue is
// farthest from theirs (the first in the palette's order on a tie; the least used once all are).
// palette: the colors to choose from, all of them unless given
export function nextFolderColor(usedColors = [], palette = FOLDER_PALETTE) {
  const used = usedColors.map((c) => String(c || '').toUpperCase());
  const hues = used.map(hueOf).filter((h) => h !== null);
  let best = palette[0];
  let bestScore = [-1, -Infinity];
  palette.forEach((color) => {
    const hue = hueOf(color);
    const gap = hues.length ? Math.min(...hues.map((h) => hueGap(h, hue))) : 180;
    const uses = used.filter((c) => c === color).length;
    // Round the gap to the palette's step, so a slightly shifted hand-picked color does not
    // decide alone; then fewer uses first
    const score = [Math.round(gap / (360 / STEPS / 2)), -uses];
    if (score[0] > bestScore[0] || (score[0] === bestScore[0] && score[1] > bestScore[1])) {
      best = color;
      bestScore = score;
    }
  });
  return best;
}
