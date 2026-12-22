// Marks drawn as if with a pen, at any width and in any color (--pen): the page paints them behind
// the words with paint(), one drawing for each row of a text that wraps. The same width always
// gives the same drawing, so nothing trembles while the page is painted again.
/* global registerPaint */

// A small uneven number between -1 and 1 for a place on a drawing
function wobble(seed, i) {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

// A pen line from side to side around the height y, rising and falling a little
function penLine(ctx, width, y, sway, from = 1.5, to = width - 1.5) {
  const seed = Math.round(width);
  const steps = Math.max(1, Math.round((to - from) / 70));
  const step = (to - from) / steps;
  let x = from;
  let at = y + wobble(seed, 0) * sway * 0.6;
  ctx.beginPath();
  ctx.moveTo(x, at);
  for (let i = 1; i <= steps; i++) {
    const next = y + wobble(seed, i) * sway * 0.6;
    const bend = i % 2 ? -sway : sway;
    ctx.bezierCurveTo(
      x + step * 0.35,
      at + bend,
      x + step * 0.7,
      next + bend * 0.7,
      x + step,
      next
    );
    x += step;
    at = next;
  }
}

class Pen {
  static get inputProperties() {
    return ['--pen', '--pen-width'];
  }

  start(ctx, props, width = 2) {
    ctx.strokeStyle = props.get('--pen').toString();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = parseFloat(props.get('--pen-width')) || width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }
}

// Under the words
registerPaint(
  'pen-under',
  class extends Pen {
    paint(ctx, { width, height }, props) {
      this.start(ctx, props);
      penLine(ctx, width, height - 2.2, 0.9);
      ctx.stroke();
    }
  }
);

// Through the words
registerPaint(
  'pen-strike',
  class extends Pen {
    paint(ctx, { width, height }, props) {
      this.start(ctx, props);
      penLine(ctx, width, height * 0.54, 1.4, 1, width - 1);
      ctx.stroke();
    }
  }
);

// Around the words: a turn of the pen that does not quite meet its start
registerPaint(
  'pen-ring',
  class extends Pen {
    paint(ctx, { width: w, height: h }, props) {
      this.start(ctx, props);
      const e = 1.6;
      const r = w - e;
      const b = h - e;
      ctx.beginPath();
      ctx.moveTo(w * 0.66, e + h * 0.05);
      ctx.bezierCurveTo(w * 0.32, e - 1, e + 0.5, h * 0.12, e, h * 0.52);
      ctx.bezierCurveTo(e, h * 0.9, w * 0.3, b, w * 0.56, b);
      ctx.bezierCurveTo(w * 0.86, b, r, h * 0.82, r, h * 0.5);
      ctx.bezierCurveTo(r, h * 0.2, w * 0.8, h * 0.1, w * 0.5, h * 0.13);
      ctx.stroke();
    }
  }
);

// Gone over with a highlighter: a band with uneven edges
registerPaint(
  'pen-marker',
  class extends Pen {
    paint(ctx, { width: w, height: h }, props) {
      this.start(ctx, props);
      const seed = Math.round(w);
      const steps = Math.max(2, Math.round(w / 45));
      const top = (i) => 1.6 + wobble(seed, i) * 1.3;
      const foot = (i) => h - 1.6 + wobble(seed, i + 40) * 1.3;
      ctx.beginPath();
      ctx.moveTo(1.5, top(0) + 1.5);
      for (let i = 1; i <= steps; i++) ctx.lineTo((w - 3) * (i / steps) + 1.5, top(i));
      ctx.quadraticCurveTo(w + 0.5, h * 0.4, w - 2.5, foot(steps));
      for (let i = steps - 1; i >= 0; i--) ctx.lineTo((w - 3) * (i / steps) + 1.5, foot(i));
      ctx.quadraticCurveTo(-0.5, h * 0.6, 1.5, top(0) + 1.5);
      ctx.fill();
    }
  }
);

// A line across the page, with a loop past its middle
registerPaint(
  'pen-rule',
  class extends Pen {
    paint(ctx, { width: w, height: h }, props) {
      this.start(ctx, props);
      const y = h * 0.62;
      const x = Math.round(w * 0.5);
      ctx.beginPath();
      ctx.moveTo(2, y);
      ctx.bezierCurveTo(w * 0.16, y - 3, w * 0.32, y + 1.5, x - 24, y);
      ctx.bezierCurveTo(x - 4, y, x + 8, y - 4, x + 6, y - 9);
      ctx.bezierCurveTo(x + 4, y - 13, x - 5, y - 10, x - 3, y - 5);
      ctx.bezierCurveTo(x - 1, y + 1, x + 12, y, x + 28, y);
      ctx.bezierCurveTo(w * 0.7, y - 1.5, w * 0.86, y + 1.5, w - 2, y - 0.8);
      ctx.stroke();
    }
  }
);

// Down the left side, beside a quote
registerPaint(
  'pen-bar',
  class extends Pen {
    paint(ctx, { height: h }, props) {
      this.start(ctx, props, 3);
      ctx.beginPath();
      ctx.moveTo(3, 2);
      ctx.bezierCurveTo(1.6, h * 0.3, 5, h * 0.65, 2.8, h - 2);
      ctx.stroke();
    }
  }
);

// A brace down the left side, its point toward what is written beside it
registerPaint(
  'pen-brace',
  class extends Pen {
    paint(ctx, { height: h }, props) {
      this.start(ctx, props, 2.2);
      const m = h / 2;
      ctx.beginPath();
      ctx.moveTo(3, 5);
      ctx.bezierCurveTo(9, 5, 8, 13, 8, m * 0.5);
      ctx.bezierCurveTo(8, m * 0.85, 7, m - 2, 14, m);
      ctx.bezierCurveTo(7, m + 2, 8, m * 1.2, 8, m * 1.5);
      ctx.bezierCurveTo(8, h - 12, 9, h - 5, 3, h - 5);
      ctx.stroke();
    }
  }
);
