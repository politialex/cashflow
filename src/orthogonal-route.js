// Orthogonal visibility grid: terminals plus tracks outside each rectangle.
const same = (a, b) => a.x === b.x && a.y === b.y;
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const axis = (a, b) => a.x === b.x ? 2 : 1;
const vector = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
const ordered = (a, b) => a.length - b.length || a.turns - b.turns;

function clear(a, b, rects) {
  return !rects.some(({ left, right, top, bottom }) =>
    Math.min(a.x, b.x) <= right && Math.max(a.x, b.x) >= left
    && Math.min(a.y, b.y) <= bottom && Math.max(a.y, b.y) >= top);
}

function compact(points) {
  const result = [];
  for (const point of points) {
    if (result.length && same(result.at(-1), point)) continue;
    if (result.length >= 2 && axis(result.at(-2), result.at(-1)) === axis(result.at(-1), point)) result.pop();
    result.push(point);
  }
  return result;
}

function terminal(port, rects, ownRect) {
  const [dx, dy] = vector[port.side];
  // Small exits keep the attachment on the face even on a tightly spaced board.
  for (const gap of [2, .5, .125]) {
    const exit = { x: port.point.x + dx * gap, y: port.point.y + dy * gap };
    if (clear(port.point, exit, rects.filter((r) => r !== ownRect))) {
      return { ...port, exit, gap, axis: dx ? 1 : 2 };
    }
  }
  return null;
}

function measure(points, from, to) {
  return { points, from, to, length: points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0), turns: points.length - 2 };
}

// First test the direct corridor and its two elbow orders (no grid for common cases).
function direct(starts, ends, rects) {
  let best;
  let lower = Infinity;
  for (const from of starts) for (const to of ends) {
    const a = from.exit;
    const b = to.exit;
    lower = Math.min(lower, distance(a, b) + from.gap + to.gap);
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    for (const between of [
      [{ x: b.x, y: a.y }], [{ x: a.x, y: b.y }],
      [{ x: midX, y: a.y }, { x: midX, y: b.y }],
      [{ x: a.x, y: midY }, { x: b.x, y: midY }],
    ]) {
      const corridor = [a, ...between, b].filter((p, i, ps) => !i || !same(p, ps[i - 1]));
      if (corridor.slice(1).some((p, i) => !clear(corridor[i], p, rects))) continue;
      const candidate = measure(compact([from.point, ...corridor, to.point]), from, to);
      if (!best || ordered(candidate, best) < 0) best = candidate;
    }
  }
  // All zero/one-turn optima were considered above.
  return { best, optimal: best && best.length === lower && best.turns <= 2 };
}

class Queue {
  items = [];
  push(entry) {
    let i = this.items.length;
    this.items.push(entry);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (ordered(this.items[parent], entry) <= 0) break;
      this.items[i] = this.items[parent];
      i = parent;
    }
    this.items[i] = entry;
  }
  pop() {
    const first = this.items[0];
    const last = this.items.pop();
    if (!this.items.length) return first;
    let i = 0;
    while (i * 2 + 1 < this.items.length) {
      let child = i * 2 + 1;
      if (child + 1 < this.items.length && ordered(this.items[child + 1], this.items[child]) < 0) child++;
      if (ordered(this.items[child], last) >= 0) break;
      this.items[i] = this.items[child];
      i = child;
    }
    this.items[i] = last;
    return first;
  }
}

function search(starts, ends, rects, incumbent) {
  const tracks = (values) => [...new Set(values)].sort((a, b) => a - b);
  const exits = [...starts, ...ends].map(({ exit }) => exit);
  const xs = tracks([...exits.map(p => p.x), ...rects.flatMap(r => [r.left - 2, r.right + 2])]);
  const ys = tracks([...exits.map(p => p.y), ...rects.flatMap(r => [r.top - 2, r.bottom + 2])]);
  const width = xs.length;
  const cell = ({ x, y }) => ys.indexOf(y) * width + xs.indexOf(x);
  const scores = new Map();
  const goals = new Map();
  const queue = new Queue();
  const key = (entry) => entry.cell * 3 + entry.axis;
  const enqueue = (entry) => {
    const previous = scores.get(key(entry));
    if (previous && ordered(previous, entry) <= 0) return;
    scores.set(key(entry), entry);
    queue.push(entry);
  };
  for (const from of starts) enqueue({ cell: cell(from.exit), point: from.exit, axis: from.axis, length: from.gap, turns: 0, from });
  for (const to of ends) goals.set(cell(to.exit), [...(goals.get(cell(to.exit)) ?? []), to]);
  let best = incumbent;
  while (queue.items.length) {
    const entry = queue.pop();
    if (scores.get(key(entry)) !== entry) continue;
    if (best && entry.length >= best.length) break;
    for (const to of goals.get(entry.cell) ?? []) {
      const score = { length: entry.length + to.gap, turns: entry.turns + Number(entry.axis !== to.axis) };
      if (best && ordered(score, best) >= 0) continue;
      const points = [to.point];
      for (let cursor = entry; cursor; cursor = cursor.previous) points.push(cursor.point);
      points.push(entry.from.point);
      best = { ...score, points: compact(points.reverse()), from: entry.from, to };
    }
    if (best && entry.length + Math.min(...ends.map(to => distance(entry.point, to.exit) + to.gap)) > best.length) continue;
    const x = entry.cell % width;
    const y = Math.floor(entry.cell / width);
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || nx >= width || ny < 0 || ny >= ys.length) continue;
      const point = { x: xs[nx], y: ys[ny] };
      if (!clear(entry.point, point, rects)) continue;
      const nextAxis = axis(entry.point, point);
      enqueue({ cell: ny * width + nx, point, axis: nextAxis, length: entry.length + distance(entry.point, point),
        turns: entry.turns + Number(entry.axis !== nextAxis), from: entry.from, previous: entry });
    }
  }
  return best;
}

export function shortestRoute(fromPorts, toPorts, rects, fromRect, toRect) {
  const starts = fromPorts.map(p => terminal(p, rects, fromRect)).filter(Boolean);
  const ends = toPorts.map(p => terminal(p, rects, toRect)).filter(Boolean);
  if (!starts.length || !ends.length) return null;
  const { best, optimal } = direct(starts, ends, rects);
  return optimal ? best : search(starts, ends, rects, best);
}

function toward(a, b, step) {
  const fraction = distance(a, b) ? step / distance(a, b) : 0;
  return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
}

function roundedPath(points, rects) {
  const xy = ({ x, y }) => x + ' ' + y;
  let path = 'M ' + xy(points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [prev, bend, next] = points.slice(i - 1, i + 2);
    let radius = Math.min(9, distance(prev, bend) / 2, distance(next, bend) / 2);
    // A quadratic stays inside this box. Reduce its radius near a card.
    while (!clear(toward(bend, prev, radius), toward(bend, next, radius), rects) && radius > 1e-5) radius /= 2;
    const before = toward(bend, prev, radius);
    const after = toward(bend, next, radius);
    path += ' L ' + xy(before) + ' Q ' + xy(bend) + ' ' + xy(after);
  }
  return path + ' L ' + xy(points.at(-1));
}

export function renderRoute(route, rects) {
  const { points, length } = route;
  const tip = points.at(-1);
  const prev = points.at(-2);
  const gap = distance(tip, prev);
  const head = Math.min(7, gap / 2);
  const base = toward(tip, prev, head);
  const width = Math.min(3, head / 2);
  const ux = (tip.x - prev.x) / gap;
  const uy = (tip.y - prev.y) / gap;
  const arrowPoints = [[base.x - uy * width, base.y + ux * width], [tip.x, tip.y],
    [base.x + uy * width, base.y - ux * width]].map(p => p.join(',')).join(' ');
  let remaining = length / 2;
  let labelPoint = tip;
  for (let i = 1; i < points.length; i++) {
    const step = distance(points[i - 1], points[i]);
    if (step >= remaining) {
      labelPoint = toward(points[i - 1], points[i], remaining);
      break;
    }
    remaining -= step;
  }
  const stroke = [...points.slice(0, -1)];
  if (!same(stroke.at(-1), base)) stroke.push(base);
  return { labelPoint, arrowPoints, hitPath: roundedPath(points, rects), strokePath: roundedPath(stroke, rects) };
}
