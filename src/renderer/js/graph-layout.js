// Where everything on the note graph stands (features/note-graph.js draws it). Each folder gets a
// part of the page as large as its notes need, and folders with links between them get neighboring
// parts. In its part, linked notes pull together and labels push each other away. Nothing here is
// random: the same notes always give the same map.
//
// A node: { id, folder, deg, r, w, fw } (its radius, and the widths of its label cut and in full);
// a link: { a, b, A, B, key }; a group is a folder with its notes in `list`.

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// A number between 0 and 1, always the same for the same words
export const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

export const radiusOf = (links) => (links ? Math.min(17, 4 + 3.4 * Math.sqrt(links)) : 4.5);

// Sizes at a zoom: distances grow with it, words and dots only a little
export const dotScale = (s) => clamp(Math.sqrt(s), 0.62, 1.8);
export const wordScale = (s) => clamp(s ** 0.3, 0.94, 1.3);
export const nameScale = (s) => clamp(s ** 0.4, 0.72, 1.45);

// Room kept around the notes of a folder, for the edge of its wash and for its name
const SIDE = 20;
const TOP = 47;
const FOOT = 20;
// The simulation's steps, fewer when there are so many notes that it would hold the page up
const STEPS = 420;
const WORK = 2e7;

// The room a note takes with its label
const roomOf = (n) => (Math.max(n.w, 2 * n.r) + 8) * (2 * n.r + 22);

// The zoom the whole map is seen at: 1 as long as the notes have room in the area, less when they
// need a larger one
export function fitScale(nodes, area) {
  const folders = new Set(nodes.map((n) => n.folder)).size;
  const need = nodes.reduce((sum, n) => sum + roomOf(n), 0) + folders * 6000;
  return clamp(Math.sqrt((area * 0.6) / need), 0.2, 1);
}

// The page shared out among the folders: rows of cells, in the order that costs least (cells too
// narrow or too flat, and linked folders far apart, cost)
function shareOut(groups, ties, box) {
  const total = groups.reduce((sum, g) => sum + g.size, 0);
  const cut = (order, count) => {
    const rows = [[]];
    let before = 0;
    order.forEach((g) => {
      const row = rows[rows.length - 1];
      const full = before + g.size / 2 > (total * rows.length) / count;
      if (row.length && rows.length < count && full) rows.push([g]);
      else row.push(g);
      before += g.size;
    });
    let y = box.y;
    let cost = 0;
    rows.forEach((row) => {
      const size = row.reduce((sum, g) => sum + g.size, 0);
      const h = (box.h * size) / total;
      let x = box.x;
      row.forEach((g) => {
        const w = (box.w * g.size) / size;
        g.cell = { x, y, w, h };
        x += w;
        cost += Math.log(w / h / 1.45) ** 2 * 0.7 + (w < 170 ? 3 : 0) + (h < 125 ? 3 : 0);
      });
      y += h;
    });
    const across = Math.hypot(box.w, box.h);
    ties.forEach(({ p, q, count: links }) => {
      const dx = p.cell.x + p.cell.w / 2 - q.cell.x - q.cell.w / 2;
      const dy = p.cell.y + p.cell.h / 2 - q.cell.y - q.cell.h / 2;
      cost += (Math.hypot(dx, dy) / across) * 1.6 * links;
    });
    return cost;
  };
  let best = null;
  const most = Math.min(groups.length, groups.length > 16 ? 7 : 4);
  for (let count = 1; count <= most; count++) {
    let order = [...groups];
    let cost = cut(order, count);
    // Two folders change places as long as that helps (many folders: a few rounds of it)
    for (let round = 0, better = true; better && round < (groups.length > 16 ? 2 : 20); round++) {
      better = false;
      for (let i = 0; i < order.length; i++) {
        for (let j = i + 1; j < order.length; j++) {
          const other = [...order];
          [other[i], other[j]] = [other[j], other[i]];
          const next = cut(other, count);
          if (next < cost - 1e-6) {
            order = other;
            cost = next;
            better = true;
          }
        }
      }
    }
    if (!best || cost < best.cost - 1e-6) best = { cost, count, order };
  }
  cut(best.order, best.count);
}

// nameWidth(folder id): how wide the folder's name is at zoom 1
export function layoutGraph(nodes, links, box, nameWidth) {
  const groups = [];
  const byFolder = new Map();
  nodes.forEach((n) => {
    let g = byFolder.get(n.folder);
    if (!g) {
      g = { id: n.folder, list: [] };
      byFolder.set(n.folder, g);
      groups.push(g);
    }
    n.g = g;
    g.list.push(n);
  });
  if (!groups.length) return groups;
  groups.forEach((g) => {
    g.nw = nameWidth(g.id);
    g.need = g.list.reduce((sum, n) => sum + roomOf(n), 0);
    g.size = (g.need + 7000) ** 0.85;
  });
  // Each pair of linked folders once, with how many links go between them
  const ties = new Map();
  links.forEach(({ A: { g: p }, B: { g: q } }) => {
    if (p === q) return;
    const key = [groups.indexOf(p), groups.indexOf(q)].sort().join();
    const tie = ties.get(key) || { p, q, count: 0 };
    tie.count++;
    ties.set(key, tie);
  });
  shareOut(groups, [...ties.values()], box);

  groups.forEach((g) => {
    const c = g.cell;
    g.x0 = c.x + SIDE;
    g.x1 = c.x + c.w - SIDE;
    g.y0 = c.y + TOP;
    g.y1 = c.y + c.h - FOOT;
    const wide = g.x1 - g.x0;
    const high = g.y1 - g.y0;
    const fill = g.need / Math.max(1, wide * high);
    // 1 for a folder with room to spare, 0 for a full one
    g.air = clamp(1 - (fill - 0.1) / 0.32, 0, 1);
    const tight = Math.min(1, 0.68 / fill);
    g.mx = (g.x0 + g.x1) / 2;
    g.my = (g.y0 + g.y1) / 2;
    g.mx += (box.x + box.w / 2 - g.mx) * 0.14 * g.air;
    g.my += (box.y + box.h / 2 - g.my) * 0.14 * g.air;
    const spread = 0.92 - 0.4 * g.air;
    [...g.list]
      .sort((a, b) => b.deg - a.deg || (a.id < b.id ? -1 : 1))
      .forEach((n, i) => {
        const far = Math.sqrt((i + 0.35) / g.list.length) * spread;
        const angle = i * 2.399963 + hash(String(g.id)) * 6.28;
        n.hw = (Math.max(n.w * tight, 2 * n.r) + 10 + g.air * 26) / 2;
        n.up = n.r + 3 + g.air * 9;
        n.dn = n.r + 20 + g.air * 9;
        n.edge = Math.min(Math.max(n.w / 2, n.r), wide / 2);
        n.x = g.mx + (Math.cos(angle) * far * wide) / 2;
        n.y = g.my + (Math.sin(angle) * far * high) / 2;
      });
  });
  settleNodes(nodes, links, groups);
  groups.forEach(placeName);
  return groups;
}

function settleNodes(nodes, links, groups) {
  const keep = (n) => {
    const g = n.g;
    n.x = clamp(n.x, g.x0 + n.edge, Math.max(g.x0 + n.edge, g.x1 - n.edge));
    n.y = clamp(n.y, g.y0 + n.r, Math.max(g.y0 + n.r, g.y1 - n.r - 18));
  };
  // No label over another note of its folder
  const apart = () =>
    groups.forEach(({ list }) => {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const dx = b.x - a.x;
          const dy = b.y + (b.dn - b.up) / 2 - (a.y + (a.dn - a.up) / 2);
          const ox = a.hw + b.hw - Math.abs(dx);
          const oy = (a.up + a.dn + b.up + b.dn) / 2 - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          if (ox < oy) {
            const push = ((dx || i - j) < 0 ? -ox : ox) / 2;
            a.x -= push;
            b.x += push;
          } else {
            const push = ((dy || i - j) < 0 ? -oy : oy) / 2;
            a.y -= push;
            b.y += push;
          }
        }
      }
    });
  // No link through a note that is not its own
  const clear = (strength) =>
    links.forEach(({ A: a, B: b }) =>
      nodes.forEach((n) => {
        if (n === a || n === b) return;
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const t = ((n.x - a.x) * ex + (n.y - a.y) * ey) / (ex * ex + ey * ey || 1);
        if (t < 0.04 || t > 0.96) return;
        let px = n.x - a.x - ex * t;
        let py = n.y - a.y - ey * t;
        let d = Math.hypot(px, py);
        const want = n.r + 13;
        if (d >= want) return;
        if (d < 0.5) {
          px = -ey;
          py = ex;
          d = Math.hypot(px, py) || 1;
        }
        const s = ((want - Math.min(d, want)) * strength) / d;
        n.x += px * s;
        n.y += py * s;
      })
    );
  const pairs = groups.reduce((sum, g) => sum + g.list.length ** 2, 0);
  const steps = Math.round(clamp(WORK / (pairs + links.length * nodes.length), 24, STEPS));
  for (let step = 0; step < steps; step++) {
    const heat = 1 - step / steps;
    nodes.forEach((n) => {
      n.vx = (n.g.mx - n.x) * 0.02;
      n.vy = (n.g.my - n.y) * 0.03;
    });
    groups.forEach(({ list, air }) => {
      const reach = 90 + 110 * air;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.1;
          if (d >= reach) continue;
          const f = ((1 - d / reach) * 7) / d;
          a.vx -= dx * f;
          a.vy -= dy * f;
          b.vx += dx * f;
          b.vy += dy * f;
        }
      }
    });
    links.forEach(({ A: a, B: b }) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.1;
      const pull = a.g === b.g ? (d - (80 + 45 * a.g.air)) * 0.07 : Math.min(3.2, d * 0.012);
      const f = pull / d;
      a.vx += dx * f;
      a.vy += dy * f;
      b.vx -= dx * f;
      b.vy -= dy * f;
    });
    nodes.forEach((n) => {
      const v = Math.hypot(n.vx, n.vy) || 1;
      const m = (Math.min(v, 12) * heat) / v;
      n.x += n.vx * m;
      n.y += n.vy * m;
    });
    clear(0.3 * heat + 0.05);
    apart();
    nodes.forEach(keep);
  }
  for (let i = 0; i < steps / 3.5; i++) {
    apart();
    nodes.forEach(keep);
  }
}

// A folder's name stands over its notes, as low as the notes under it let it
export function placeName(g) {
  const mean = g.list.reduce((sum, n) => sum + n.x, 0) / g.list.length;
  const left = g.cell.x + SIDE + g.nw / 2;
  const right = g.cell.x + g.cell.w - SIDE - g.nw / 2;
  g.nx = g.loose ? mean : clamp(mean, left, Math.max(left, right));
  const under = g.list.filter((n) => Math.abs(n.x - g.nx) < Math.max(n.w / 2, n.r) + g.nw / 2 + 6);
  g.ny = Math.min(...(under.length ? under : g.list).map((n) => n.y - n.r)) - 11;
}

// A label's rectangle from the middle of its note: under it, over it, or at a side
export function labelBox(n, side, s, full) {
  const w = (full ? n.fw : n.w) * wordScale(s) + 4;
  const h = 15 * wordScale(s);
  const r = n.r * dotScale(s);
  if (side === 'b') return [-w / 2, r + 4, w, h];
  if (side === 't') return [-w / 2, -r - 4 - h, w, h];
  return side === 'r' ? [r + 5, -h / 2, w, h] : [-r - 5 - w, -h / 2, w, h];
}

const meet = (a, b) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

// A link as a stroke with a small bow: its four points at a zoom
export function curveOf(l, s) {
  const ax = l.A.x * s;
  const ay = l.A.y * s;
  const dx = l.B.x * s - ax;
  const dy = l.B.y * s - ay;
  const nx = -dy * l.bow;
  const ny = dx * l.bow;
  return [
    [ax, ay],
    [ax + dx * 0.32 + nx, ay + dy * 0.32 + ny],
    [ax + dx * 0.68 + nx * l.lean, ay + dy * 0.68 + ny * l.lean],
    [ax + dx, ay + dy],
  ];
}

const onCurve = (c, t) => {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [0, 1].map((i) => c.reduce((sum, point, j) => sum + point[i] * k[j], 0));
};

const BOWS = [0.07, -0.07, 0.13, -0.13, 0.2, -0.2, 0.29, -0.29, 0.4, -0.4];

// The bow that keeps a stroke off the other notes and off the folders' names
export function bendLinks(links, nodes, groups) {
  // With very many links every one keeps the small bow
  const look = links.length * nodes.length < 5e4;
  links.forEach((l) => {
    const sign = hash(l.key) < 0.5 ? -1 : 1;
    l.lean = 0.7 + hash(l.key + 'x') * 0.5;
    l.bow = BOWS[0] * sign;
    if (!look) return;
    let best = null;
    BOWS.forEach((bow) => {
      l.bow = bow * sign;
      const curve = curveOf(l, 1);
      let cost = Math.abs(bow) * 7 + (bow < 0 ? 0.05 : 0);
      for (let t = 0.08; t < 0.93; t += 0.06) {
        const [x, y] = onCurve(curve, t);
        nodes.forEach((n) => {
          if (n === l.A || n === l.B) return;
          if (Math.hypot(x - n.x, y - n.y) < n.r + 6) cost += 3;
          else if (Math.abs(x - n.x) < n.w / 2 && y > n.y && y < n.y + n.r + 19) cost += 0.35;
        });
        groups.forEach((g) => {
          if (Math.abs(x - g.nx) < g.nw / 2 + 3 && y > g.ny - 20 && y < g.ny + 7) cost += 0.5;
        });
      }
      if (!best || cost < best.cost) best = { cost, bow: l.bow };
    });
    l.bow = best.bow;
  });
}

// Which labels are written and on which side, so that no two of them meet: a Map from a note's id
// to 'b', 't', 'r', 'l' or null. The most linked notes (the order of `ranked`) choose first; with
// some notes brought out (`first`, one of them `main`), those come before the rest.
export function placeLabels({ ranked, links, groups, s, base, first, main }) {
  const sides = new Map();
  const taken = groups.map((g) => {
    const f = nameScale(s);
    return [g.nx * s - (g.nw * f) / 2 - 2, g.ny * s - 20 * f, g.nw * f + 4, 27 * f];
  });
  // Seen from afar, a label may leave its folder's part but not the map
  const left = Math.min(...groups.map((g) => g.cell.x)) * s;
  const right = Math.max(...groups.map((g) => g.cell.x + g.cell.w)) * s;
  const strokes = [];
  (links.length > 300 ? [] : links).forEach((l) => {
    const curve = curveOf(l, s);
    for (let t = 0.1; t < 0.95; t += 0.1) strokes.push(onCurve(curve, t));
  });
  const order = first
    ? [...ranked].sort(
        (a, b) => (b.id === main) - (a.id === main) || first.has(b.id) - first.has(a.id)
      )
    : ranked;
  const k = dotScale(s);
  order.forEach((n) => {
    const quiet = first && !first.has(n.id);
    const isMain = n.id === main;
    const had = base?.get(n.id);
    if (quiet && !had) {
      sides.set(n.id, null);
      return;
    }
    let best = null;
    (quiet ? [had] : ['b', 't', 'r', 'l']).forEach((side, i) => {
      const r = labelBox(n, side, s, isMain);
      const box = [r[0] + n.x * s, r[1] + n.y * s, r[2], r[3]];
      let hits = taken.filter((other) => meet(box, other)).length;
      if (hits && !isMain) return;
      ranked.forEach((m) => {
        if (m === n) return;
        const q = m.r * k + 2;
        if (!meet(box, [m.x * s - q, m.y * s - q, 2 * q, 2 * q])) return;
        hits += first && !first.has(m.id) && !quiet ? 0.01 : 1;
      });
      // A label stays in its folder's part of the page; only a note moved by hand may leave it
      const c = n.g.cell;
      const outside =
        !n.moved &&
        (s >= 1
          ? box[0] < c.x * s + 16 ||
            box[0] + box[2] > (c.x + c.w) * s - 16 ||
            box[1] < c.y * s ||
            box[1] + box[3] > (c.y + c.h) * s - 16
          : box[0] < left || box[0] + box[2] > right);
      if ((hits >= 1 || outside) && !isMain) return;
      let cost = i * 0.6 - (side === had ? 0.9 : 0) + (outside ? 3 : 0) + hits * 40;
      if (!quiet) {
        strokes.forEach(([x, y]) => {
          if (x > box[0] && x < box[0] + box[2] && y > box[1] && y < box[1] + box[3]) cost += 0.45;
        });
      }
      if (!best || cost < best.cost) best = { cost, side, box };
    });
    sides.set(n.id, best?.side || null);
    if (best) taken.push(best.box);
  });
  return sides;
}

const f1 = (v) => v.toFixed(1);

// A closed soft line through points
const smooth = (points) =>
  points
    .map((p, i) => {
      const n = points.length;
      const next = points[(i + 1) % n];
      const last = points[(i + n - 1) % n];
      const after = points[(i + 2) % n];
      const c1 = [p[0] + (next[0] - last[0]) / 6, p[1] + (next[1] - last[1]) / 6];
      const c2 = [next[0] - (after[0] - p[0]) / 6, next[1] - (after[1] - p[1]) / 6];
      return `${i ? '' : `M${p.map(f1).join(' ')}`}C${[...c1, ...c2, ...next].map(f1).join(' ')}`;
    })
    .join('') + 'Z';

// The points around all the others
function hullOf(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const h = [];
    list.forEach((p) => {
      while (h.length > 1) {
        const [u, v] = h.slice(-2);
        if ((v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]) > 0) break;
        h.pop();
      }
      h.push(p);
    });
    h.pop();
    return h;
  };
  return [...half(points), ...half([...points].reverse())];
}

// The wash of a folder, as if laid with a brush: a soft edge around its notes, their labels and
// its name
export function washPath(g, pad, seed) {
  const points = [];
  const add = (x, y, w, h) =>
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ].forEach(([a, b]) => {
      for (let i = 0; i < 10; i++) {
        const t = (i * Math.PI) / 5;
        points.push([a + Math.cos(t) * pad, b + Math.sin(t) * pad]);
      }
    });
  g.list.forEach((n) => {
    add(n.x - n.r, n.y - n.r, 2 * n.r, 2 * n.r);
    if (!n.side) return;
    const [x, y, w, h] = labelBox(n, n.side, 1);
    add(n.x + x, n.y + y, w, h);
  });
  add(g.nx - g.nw / 2, g.ny - 17, g.nw, 20);
  const hull = hullOf(points);
  const m = hull.length;
  const sides = hull.map((p, i) =>
    Math.hypot(hull[(i + 1) % m][0] - p[0], hull[(i + 1) % m][1] - p[1])
  );
  const around = sides.reduce((a, b) => a + b, 0);
  const count = Math.max(14, Math.round(around / 24));
  const ring = [];
  let edge = 0;
  let done = 0;
  for (let i = 0; i < count; i++) {
    const want = (around * i) / count;
    while (edge < m - 1 && done + sides[edge] < want) done += sides[edge++];
    const p = hull[edge];
    const q = hull[(edge + 1) % m];
    const length = sides[edge] || 1;
    const t = sides[edge] ? (want - done) / length : 0;
    const a = (i / count) * Math.PI * 2;
    const wave = Math.sin(a * 3 + seed * 6.28) * 1.7 + Math.sin(a * 7 + seed * 17) * 1.3;
    ring.push([
      p[0] + (q[0] - p[0]) * t + ((q[1] - p[1]) / length) * wave,
      p[1] + (q[1] - p[1]) * t - ((q[0] - p[0]) / length) * wave,
    ]);
  }
  return smooth(ring);
}

// A dot filled in by hand
export function dotPath(r, seed) {
  return smooth(
    Array.from({ length: 8 }, (_, i) => {
      const t = (i / 8) * Math.PI * 2;
      const k = r * (1 + (hash(seed + i) - 0.5) * 0.11);
      return [Math.cos(t) * k, Math.sin(t) * k];
    })
  );
}

// The turn of a pen around a dot, which does not quite meet its start
export function ringPath(r) {
  return Array.from({ length: 27 }, (_, i) => {
    const t = -2 + (i / 26) * 6.75;
    const k = r + 5 + Math.sin(t * 2) * 0.7 + (i / 26) * 1.6;
    return `${i ? 'L' : 'M'}${f1(Math.cos(t) * k * 1.05)} ${f1(Math.sin(t) * k)}`;
  }).join('');
}
