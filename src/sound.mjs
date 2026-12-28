// Offline, original non-musical effects. Every pressure pulse, impact and
// turbulent field is synthesized here or in motor.mjs. No source recordings.
import { mode, noise, renderMotor } from './motor.mjs';

const SR = 48000, STEP = SR / 60;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const frame = (array, f) => array[clamp(Math.round(f), 0, array.length - 1)];
const smooth = (a, b, x) => {
  const y = clamp((x - a) / (b - a));
  return y * y * (3 - 2 * y);
};
const windowed = (f, start, peak, end) =>
  f < peak ? smooth(start, peak, f) : 1 - smooth(peak, end, f);

function listeners(cameras) {
  return cameras.map(({ eye, forward: d, up: u, shot }) => ({
    eye, shot, rx: d[1] * u[2] - d[2] * u[1],
    ry: d[2] * u[0] - d[0] * u[2], rz: d[0] * u[1] - d[1] * u[0]
  }));
}

function locate(cam, x, y, z) {
  const dx = x - cam.eye[0], dy = y - cam.eye[1], dz = z - cam.eye[2];
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz + 0.1);
  const side = (dx * cam.rx + dy * cam.ry + dz * cam.rz) / dist;
  const pan = side * (1.95 - 0.98 * Math.abs(side));
  const gain = Math.pow(6.8 / (5.6 + dist), 0.72) / (1 + dist * 0.002);
  return { dist, pan, gain, dx, dz };
}

function powertrain(mix, id) {
  const { frames, cams, events } = mix;
  const path = frames.map(({ cars }, f) => {
    const c = cars[id], sx = Math.sin(c.yaw), sz = Math.cos(c.yaw);
    const a = locate(cams[f], c.x - sx * 1.91, c.y + 0.49, c.z - sz * 1.91);
    const b = locate(cams[f], c.x - sx * 0.38, c.y + 0.89, c.z - sz * 0.38);
    const toRear = (b.dx * sx + b.dz * sz) / b.dist;
    const take = events.release[id], land = events.land[id];
    const lift = Number.isFinite(take) && Number.isFinite(land)
      ? smooth(take, take + 20, f) * (1 - smooth(land - 9, land + 5, f)) : 0;
    a.gain *= (0.85 + 0.21 * toRear) * (1 - 0.54 * lift);
    b.gain *= (0.67 - 0.14 * toRear) * (1 - 0.49 * lift);
    return { a, b };
  });
  const doppler = new Float32Array(path.length);
  // Differentiate distance only within this shot. A cut cannot masquerade
  // as motion. Suppress extreme apparent speeds during the crane pullback.
  for (let f = 0; f < path.length; ++f) {
    let x = f, y = f;
    while (f - x < 3 && cams[x - 1]?.shot === cams[f].shot) --x;
    while (y - f < 3 && cams[y + 1]?.shot === cams[f].shot) ++y;
    const v = (path[y].b.dist - path[x].b.dist) * 60 / Math.max(1, y - x);
    const factor = 343 / (343 + clamp(v, -34, 38) * (1 - smooth(50, 185, path[f].b.dist)));
    doppler[f] = f ? 0.63 * doppler[f - 1] + 0.37 * factor : factor;
  }
  const { exhaust, induction } = renderMotor(id, frames, doppler);
  project(mix, path, 'a', exhaust);
  project(mix, path, 'b', induction);
  glass(mix, path, id, exhaust, induction);
}

// Interaural delay, head shadow, distance-dependent air loss. The source
// itself runs continuously through angle changes and editorial cuts.
function project({ left, right }, path, key, x) {
  let pan = path[0][key].pan, level = path[0][key].gain;
  let tone = 0.7, l = 0, r = 0;
  for (let f = 0, i = 0; f < path.length; ++f) {
    const a = path[f][key];
    const g = level + 0.49 * (a.gain - level);
    const p = pan + 0.56 * (a.pan - pan);
    const dp = (p - pan) / STEP, dg = (g - level) / STEP;
    const dt = (0.79 / (1 + a.dist * 0.021) - tone) * (0.38 / STEP);
    for (const end = i + STEP; i < end; ++i) {
      const delay = Math.abs(pan) * 22.6;
      const n = delay | 0, j = i - n;
      const far = j > 0 ? x[j] + (delay - n) * (x[j - 1] - x[j]) : x[i];
      const near = x[i];
      l += tone * (1 - 0.51 * Math.max(0, pan)) * ((pan > 0 ? far : near) - l);
      r += tone * (1 + 0.51 * Math.min(0, pan)) * ((pan < 0 ? far : near) - r);
      left[i] += l * level * (1 - 0.49 * pan);
      right[i] += r * level * (1 + 0.49 * pan);
      pan += dp; level += dg; tone += dt;
    }
  }
}

// First return from the glazed windbreak. Intersect a ray to the image
// source with the actual aperture and use only the excess path for delay.
function glass({ left, right, cams, frames }, path, id, exhaust, induction) {
  let gainL = 0, gainR = 0, delay = 0, ring = 0;
  for (let f = 0; f < cams.length; ++f) {
    const c = frames[f].cars[id], cam = cams[f], [cx, cy, cz] = cam.eye;
    const mz = 504 - c.z;
    const t = (252 - cz) / (mz - cz);
    const hit = cx + (c.x - cx) * t, h = cy + (c.y + 0.75 - cy) * t;
    const active = c.z < 252 && cz < 252 && t > 0 && t < 1;
    let l = 0, r = 0, next = delay;
    if (active && hit > 23 && hit < 48.72 && h > 0 && h < 4.2) {
      const p = locate(cam, c.x, c.y + 0.75, mz);
      const a = 0.52 * p.gain * smooth(23, 25, hit) * smooth(48.72, 46.72, hit)
        * smooth(0, 0.65, h) * smooth(4.2, 3.2, h) * smooth(85, 53, p.dist);
      l = (1 - p.pan * 0.64) * a; r = (1 + p.pan * 0.64) * a;
      next = 4 + Math.max(0, p.dist - path[f].b.dist) * SR / 343;
      if (!gainL || cam.shot !== cams[f - 1]?.shot) delay = next;
    }
    if (!l && !gainL) continue;
    const dl = (l - gainL) / STEP, dr = (r - gainR) / STEP;
    const dd = clamp((next - delay) / STEP, -0.22, 0.22);
    for (let i = f * STEP, end = i + STEP; i < end; ++i) {
      const k = i - delay, j = Math.floor(k);
      if (j > 0) {
        const a = exhaust[j] + 0.81 * induction[j], b = exhaust[j + 1] + 0.81 * induction[j + 1];
        ring += 0.44 * (a + (b - a) * (k - j) - ring);
        left[i] += ring * gainL;
        right[i] += ring * gainR;
      }
      gainL += dl; gainR += dr; delay += dd;
    }
    gainL = l; gainR = r;
  }
}

function tyreControls({ cams, frames }, id, index) {
  const radius = (index < 2 ? 0.335 : 0.355) + id * 0.005;
  return frames.map(({ cars }, f) => {
    const c = cars[id], w = c.wheels[index];
    const { pan, gain, dist } = locate(cams[f], w.x, w.y - radius * 0.91, w.z);
    const supported = w.load > 0 && w.support > 0;
    const normal = supported ? Math.sqrt(clamp(w.load / 3560, 0, 2.65) * clamp(w.support * 1.45)) : 0;
    const rolling = Math.abs(w.omega * radius);
    const velocity = clamp((c.speed * 0.76 + rolling * 0.24) / 31, 0, 1.68);
    const wet = 1 - Math.exp(-Math.max(0, w.water) * 2150);
    const deep = Math.max(smooth(0.00098, 0.0069, w.water), clamp(w.hydro || 0));
    const slip = Math.hypot(w.angle * 6.9, w.slip * 4.8);
    const scrub = smooth(0.09, 0.93, slip) * (1 - 0.78 * deep);
    const amp = gain * normal * velocity * (1 + 1.1 * smooth(4.5, 0.65, dist));
    const roll = amp * (0.13 + 0.049 * velocity) * (1 - 0.61 * deep);
    const spray = amp * wet * (0.053 + 0.182 * deep + 0.013 * velocity);
    const rub = amp * (scrub * 0.29 + c.brake * 0.081);
    const pitch = 0.087 + 0.011 * (index % 3) + 0.018 * id + 0.038 * scrub
      + 0.035 * clamp(slip * 0.59) + 0.031 * c.brake;
    const seam = w.z / 4.65 + Math.floor(w.x / 0.179) * 0.376;
    return { pan, roll, spray, rub, pitch, supported, seam, deep };
  });
}

// One independent contact patch per wheel. Mask the *excitation*, so that
// a wheel can go completely silent without cutting off a splash in flight.
function tyre(mix, id, index) {
  const { left, right } = mix;
  const targets = tyreControls(mix, id, index);
  const rand = noise(0x7f8904a7 ^ Math.imul(1 + id * 4 + index, 0x905476c7));
  let low = 0, mid = 0, high = 0, fizz = 0, texture = 0, grain = 0;
  let l = 0, b = 0, chatter = 0, roll = 0, spray = 0, rub = 0;
  let pan = targets[0].pan, freq = targets[0].pitch, drop = 0, click = 0;
  for (let f = 0, i = 0; f < targets.length; ++f) {
    const t = targets[f], u = targets[f + 1] || t;
    const dp = 0.63 * (t.pan - pan) / STEP;
    const dx = (t.pitch - freq) / STEP;
    const dr = (t.roll - roll) / STEP, ds = (t.spray - spray) / STEP, du = (t.rub - rub) / STEP;
    const edges = Math.floor(u.seam) - Math.floor(t.seam);
    const hit = edges === 1 ? i + Math.floor(STEP * (Math.ceil(t.seam) - t.seam) / (u.seam - t.seam)) : -1;
    if (!t.supported) roll = spray = rub = grain = drop = click = 0;
    for (const end = i + STEP; i < end; ++i) {
      const a = rand(), q = rand();
      if (i === hit) click += 0.39 + 0.16 * q;
      high += 0.57 * (a - high);
      mid += 0.093 * (high - mid);
      low += 0.014 * (mid - low);
      texture += 0.0022 * (q - texture);
      grain += 0.026 * (a - grain);
      fizz += 0.31 * (q - fizz);
      chatter += 0.0014 * (a - chatter);
      if (q > 0.996 - 0.012 * t.deep) drop += 0.74 + a * 0.4;
      drop *= 0.954; click *= 0.983;
      const k = freq * (1 + 1.35 * chatter + 0.18 * grain);
      l += k * b;
      b += k * (q - l - 0.131 * b);
      if (t.supported) {
        const rough = roll * (0.73 * (mid - low) + 0.6 * low + (q + 0.6) * click);
        const jet = spray * (0.38 * (high - mid) + 0.82 * (mid + fizz * drop) +
          t.deep * (2.5 * low + 0.58 * grain));
        const slip = rub * (0.117 * b + 0.21 * (fizz - mid)) * (0.77 + texture * 9);
        const sound = (rough + jet) * (0.98 + 6.7 * texture + 0.95 * grain) + slip;
        left[i] += sound * (1 - pan * 0.67);
        right[i] += sound * (1 + pan * 0.67);
        roll += dr; spray += ds; rub += du;
      }
      pan += dp; freq += dx;
    }
  }
}

// Frequency (Hz), decay constant (seconds), relative pressure. These are
// short, inharmonic material responses, excited by the collision history.
const CARBON = [
  [97, 0.042, 0.32], [189, 0.024, 0.34], [392, 0.016, 0.35],
  [729, 0.022, 0.26], [1273, 0.011, 0.28], [2131, 0.012, 0.19], [3827, 0.008, 0.13]
];
const METAL = [
  [311, 0.033, 0.24], [638, 0.018, 0.22], [1233, 0.026, 0.29],
  [1871, 0.022, 0.19], [3103, 0.014, 0.15], [5017, 0.009, 0.08]
];
const RUBBER = [
  [58, 0.059, 0.47], [89, 0.044, 0.31], [157, 0.029, 0.35],
  [303, 0.017, 0.31], [442, 0.013, 0.21], [751, 0.009, 0.19], [1957, 0.004, 0.13]
];
const HULL = [
  [34, 0.159, 0.42], [53, 0.112, 0.44], [81, 0.083, 0.27],
  [122, 0.061, 0.24], [208, 0.028, 0.13]
];

function strike({ left, right }, f, pan, strength, modes, ratio, seed) {
  const start = Math.round(f * STEP);
  const l = strength * (1 - 0.64 * pan), r = strength * (1 + 0.64 * pan);
  const rand = noise(seed);
  const n = Math.min(left.length - start, Math.ceil(modes[0][1] * 5.7 * SR / ratio));
  if (n <= 0 || start < 0) return;
  const ir = new Float32Array(n);
  // A slightly different response for every surface, wheel and latch.
  for (const [hz, decay, amplitude] of modes) {
    const w = 2 * Math.PI * hz * ratio * (1 + 0.038 * rand()) / SR;
    const a = Math.exp(-ratio / (SR * decay));
    const c = 2 * a * Math.cos(w), d = a * a;
    let x = amplitude * Math.sin(w) * (1 + 0.16 * rand()), y = 0;
    for (let i = 0; i < n; ++i) {
      ir[i] += x;
      const next = c * x - d * y;
      y = x; x = next;
    }
  }
  let attack = 0, burst = modes === HULL ? 0.018 : modes === METAL ? 0.55 : 0.34;
  let crack = 0;
  const speed = modes === HULL ? 0.0036 : modes === RUBBER ? 0.052 : 0.13;
  for (let i = 0; i < n; ++i) {
    attack += speed * (1 - attack);
    crack += 0.72 * (rand() - crack);
    burst *= 0.9915;
    const v = attack * (ir[i] + burst * crack);
    left[start + i] += l * v;
    right[start + i] += r * v;
  }
}

function rattle(mix, f, pan, level, seed) {
  const rand = noise(seed);
  for (let j = 0; j < 6; ++j) {
    f += 0.48 + (0.28 + j * 0.18) * (1 + rand());
    strike(mix, f, pan + rand() * 0.13, level * (1 + 0.29 * rand()),
      j % 3 ? METAL : CARBON, 1.18 + 0.33 * rand(), seed + j);
    level *= 0.78;
  }
}

// A turbulent crest: a pressure front followed by a ragged curtain of
// spray, then discrete entrained bubbles and the lighter droplet trail.
// The pan of the front can sweep across the stereo field as it passes.
function water(mix, f, pan, strength, seconds, size, seed, sweep = 0) {
  const { left, right } = mix;
  const start = Math.round(f * STEP), len = Math.round(SR * seconds);
  const n = Math.min(len, left.length - start);
  if (start < 0 || n <= 0) return;
  const rand = noise(seed);
  for (let side = -1; side <= 1; side += 2) {
    const a = side < 0 ? left : right, b = side < 0 ? right : left;
    let lo = 0, mid = 0, hi = 0, slow = 0, gust = 0, coat = 0;
    let pulse = 0, mist = 0, body = 1, foam = 1, beads = 1;
    const j = 0.027 / size, k = 0.139 / size;
    const fast = Math.exp(-12.7 / len), medium = Math.exp(-5.2 / len), tail = Math.exp(-3.81 / len);
    let attack = 0, delay = 0;
    for (let i = 0; i < n; ++i) {
      const x = rand(), y = rand();
      gust += 0.00079 * (y - gust);
      hi += 0.54 * (x - hi);
      mid += k * (hi - mid);
      lo += j * (mid - lo);
      slow += 0.0024 * (lo - slow);
      coat += 0.25 * (y - coat);
      if (y > 1 - 0.034 * foam) pulse += 0.82 + 0.74 * x;
      pulse *= 0.956;
      mist += 0.015 * (pulse - mist);
      attack += 48 / len * (1 - attack);
      delay += 14 / len * (1 - delay);
      body *= fast; foam *= medium; beads *= tail;
      const adv = clamp(pan + sweep * delay, -1, 1);
      const front = (4.2 * (lo - slow) + 0.85 * mid) * body;
      const grit = (0.71 * (mid - lo) + 0.30 * (hi - mid) + 0.35 * coat * mist) * foam;
      const fizz = coat * (0.23 * pulse + 0.09) * delay * beads;
      const v = strength * attack * (front + grit + fizz) *
        clamp(0.95 + 12 * gust + 0.45 * mist, 0.45, 2.25) * Math.min(1, (n - i) / 300);
      a[start + i] += v * (1 + side * adv * 0.72);
      b[start + i] += v * 0.19 * (1 - side * adv * 0.72);
    }
  }
  // Short resonances with radii spanning a few millimetres to centimetres.
  // Frequency rises as air cavities pinch off. Larger cavities die first.
  const count = Math.floor(seconds * 195);
  for (let j = 0; j < count; ++j) {
    const age = (1 + rand()) * 0.46;
    const r = (1 + rand()) * 0.5;
    const hz = (188 + 3390 * r ** 2) * (0.76 + 0.62 * age) / Math.sqrt(size);
    const w = hz * Math.PI * 2 / SR;
    const startAt = Math.floor(len * (0.025 + age ** 1.5));
    const end = Math.min(n - startAt, Math.floor((0.011 + 0.026 * r) * SR));
    const p = clamp(pan + sweep * age + rand() * 0.33, -1, 1);
    const gain = strength * (0.036 + 0.027 * rand()) * (1 - age) * (1 - age * 0.65);
    const g = Math.exp(-6.9 / end);
    let decay = gain, phase = 0;
    for (let t = 0; t < end; ++t) {
      phase += w * (1 + 0.15 * t / end);
      const value = Math.sin(phase) * decay * Math.min(1, t / 9);
      left[start + startAt + t] += value * (1 - p * 0.78);
      right[start + startAt + t] += value * (1 + p * 0.78);
      decay *= g;
    }
  }
}

function contact(mix) {
  const { events: { contact: f }, frames, cams, left, right } = mix;
  if (!Number.isFinite(f)) return;
  const [a, b] = frame(frames, f).cars;
  const point = locate(frame(cams, f), (a.x + b.x) / 2, 0.66, (a.z + b.z) / 2);
  const [u, v] = frame(frames, f - 1).cars;
  const yaw = 0.5 * (u.yaw + v.yaw), nx = Math.cos(yaw), nz = -Math.sin(yaw);
  const closing = Math.abs((u.vx - v.vx) * nx + (u.vz - v.vz) * nz);
  const pt = point.pan, force = clamp(0.79 + 0.23 * closing, 0.8, 1.38) * (0.63 + 0.57 * point.gain);
  strike(mix, f, pt, force * 0.94, CARBON, 1.01, 0x72e338);
  strike(mix, f + 0.092, pt, force * 0.62, METAL, 0.81, 0x7a0013);
  strike(mix, f, pt, force * 0.39, RUBBER, 1.15, 0x34bdd1);
  rattle(mix, f + 0.74, pt - 0.18, force * 0.15, 0x2e1811);
  rattle(mix, f + 0.39, pt + 0.15, force * 0.13, 0x172161);
  water(mix, f + 0.22, pt, 0.37 * force, 0.38, 0.68, 0x486473, -0.15);
  // Only drive the rough contact while the flanks are still together.
  // The two rigid material responses above ring out after separation.
  let duration = 0.65;
  const gap = (b.x - a.x) * nx + (b.z - a.z) * nz;
  for (let j = 1; j <= 3; ++j) {
    const [c, d] = frame(frames, f + j).cars;
    if ((d.x - c.x) * nx + (d.z - c.z) * nz > gap + 0.006) break;
    duration = j + 0.28;
  }
  const n = Math.round(duration * STEP), rand = noise(0x1741fac);
  const tear = mode(1573, 3.15), zing = mode(3237, 2.18);
  let grit = 0, pulse = 0;
  for (let j = 0, i = Math.round(f * STEP); j < n; ++j, ++i) {
    const x = rand(), y = rand();
    if (x > 0.888) pulse += 0.42 + 0.41 * y;
    pulse *= 0.923;
    grit += 0.42 * (x - grit);
    const z = grit * pulse;
    const v = force * (0.29 * z + 1.12 * tear(z) + 0.87 * zing(z) + 0.11 * y)
      * Math.min(1, j / 29, (n - j) / 79);
    left[i] += v * (1 - pt * 0.64);
    right[i] += v * (1 + pt * 0.64);
  }
}

function suspension(mix) {
  const { frames, cams, events } = mix;
  const { edgeOut, edgeIn } = events;
  const rim = f => frame(frames, f).cars[1].wheels[3];
  const patch = (f, w) => locate(frame(cams, f), w.x, w.y - 0.27, w.z);
  if (Number.isFinite(edgeOut)) {
    const p = patch(edgeOut, rim(edgeOut));
    strike(mix, edgeOut, p.pan, p.gain * 0.22, RUBBER, 1.79, 0x69270151);
    // End of downward travel, rather than a fictitious road noise.
    let drop = edgeOut;
    for (let j = 1; j < 29 && edgeOut + j < (edgeIn ?? frames.length); ++j) {
      if (rim(edgeOut + j).compression < rim(drop).compression) drop = edgeOut + j;
    }
    const delta = rim(edgeOut).compression - rim(drop).compression;
    if (delta > 0.011) rattle(mix, drop, p.pan, clamp(delta * 2.3, 0.06, 0.18), 0x834363);
  }
  if (Number.isFinite(edgeIn)) {
    const w = rim(edgeIn), p = patch(edgeIn, w);
    let peak = 0;
    for (let j = 0; j < 11; ++j) peak = Math.max(peak, rim(edgeIn + j).load);
    const hit = (0.34 + 0.26 * p.gain) * clamp(Math.sqrt(peak / 5100), 0.66, 1.46);
    strike(mix, edgeIn, p.pan, hit, RUBBER, 1.23, 0x379161);
    strike(mix, edgeIn + 0.58, p.pan, hit * 0.52, CARBON, 0.69, 0x358310);
    rattle(mix, edgeIn + 1.1, p.pan, hit * 0.27, 0x630117);
    const wet = clamp(rim(edgeIn + 2).water * 2100);
    if (wet > 0) water(mix, edgeIn + 0.23, p.pan, hit * 0.39 * wet, 0.39, 0.72, 0x612559);
  }
  for (const id of [0, 1]) {
    const take = events.release[id], land = events.land[id];
    if (!Number.isFinite(land) || !Number.isFinite(take)) continue;
    const car = f => frame(frames, f).cars[id];
    const seed = 0x7100351 + 13569 * id;
    // Pick up the lip of the tender hatch at each axle. The small mechanical
    // report stops when the last supported patch leaves the slope.
    for (const axle of [0, 2]) {
      let j = Math.ceil(take) - 1;
      while (j > take - 22 && !car(j).wheels.slice(axle, axle + 2).some(w => w.load > 0)) --j;
      if (j <= take - 22) continue;
      const w = car(j).wheels[axle], p = patch(j, w);
      strike(mix, j, p.pan, 0.092 + 0.054 * p.gain, RUBBER, 1.67 + id * 0.22, seed + axle);
    }
    const c = car(land), projection = locate(frame(cams, land), c.x, c.y + 0.55, c.z);
    const velocity = Math.max(0, -car(land - 2).vy, -car(land - 1).vy);
    const energy = clamp(0.49 + 0.19 * velocity, 0.59, 1.48) * (0.69 + 0.43 * projection.gain);
    // Resolve the first supported axle and any later arriving axle
    // separately, and time the body response from the peak normal load.
    let maxLoad = 0, peakAt = land, first = true;
    const contacts = [];
    for (let j = 0; j < 23; ++j) {
      const wheels = car(land + j).wheels;
      const total = wheels.reduce((v, w) => v + w.load, 0);
      if (total > maxLoad) { maxLoad = total; peakAt = land + j; }
      for (const a of [0, 2]) {
        if (contacts.some(t => t.axle === a)) continue;
        if (wheels[a].load + wheels[a + 1].load > 0) contacts.push({ axle: a, f: land + j });
      }
    }
    for (const { axle, f } of contacts) {
      const w = car(f).wheels;
      const wet = clamp((w[axle].water + w[axle + 1].water) * 1120);
      const when = first ? land : f;
      const gain = energy * (first ? 0.86 : 0.47);
      const pan = projection.pan;
      strike(mix, when, pan, gain, RUBBER, (id ? 0.87 : 1.06) + 0.033 * axle, seed + axle + 9);
      if (wet > 0) water(mix, when + 0.05, pan, gain * wet * 0.36, 0.47, 0.73, seed + axle + 28);
      first = false;
    }
    const force = energy * clamp(Math.sqrt(maxLoad / 47500), 0.48, 1.16);
    strike(mix, peakAt, projection.pan, force * 0.38, CARBON, id ? 0.57 : 0.75, seed + 971);
    strike(mix, land + 0.56, projection.pan, energy * 0.34, HULL, id ? 1.22 : 1.46, seed + 291);
    rattle(mix, peakAt + 0.21, projection.pan, force * 0.22, seed + 3419);
  }
}

function breaker(mix) {
  const { frames, cams } = mix;
  // Trigger from the leading deep film, with the crest striking the side
  // first. Later hull responses follow the passing wash in the third shot.
  let front = -1, peak = 0;
  for (let f = 288; f < 390; ++f) {
    const { cars } = frames[f];
    const depth = Math.max(...cars.flatMap(c => c.wheels.map(w => w.water)));
    if (front < 0 && depth >= 0.0022) front = f;
    peak = Math.max(peak, depth);
  }
  if (front < 0) return;
  const c = cams[front], side = clamp(c.rx + 0.12, -1, 1);
  const size = clamp(Math.sqrt(peak / 0.009), 0.46, 1.17);
  const f = Math.max(289, front - 19);
  water(mix, f - 4.7, 0.67 * side, 0.46 * size, 2.42, 1.95, 0x517bad4, -0.41 * side);
  strike(mix, f, 0.42 * side, 0.45 * size, HULL, 0.91, 0x7013ab);
  water(mix, front - 2.2, 0.53 * side, 0.43 * size, 1.27, 0.81, 0x4ab08c, -0.87 * side);
  strike(mix, 370, -0.12 * side, 0.32 * size, HULL, 1.16, 0x160718);
  water(mix, 370, -0.28 * side, 0.23 * size, 0.95, 1.32, 0x77941b);
  strike(mix, 385, 0.15 * side, 0.22 * size, HULL, 1.63, 0x681237);
}

function animals(mix, dolphins) {
  const { cams, left, right } = mix;
  for (const id of [0, 1]) {
    const breach = dolphins.breach[id], entry = dolphins.entry[id], apex = dolphins.apex[id];
    if (![breach, entry, apex].every(Number.isFinite)) continue;
    // Only event times are available to this worker. Use the brief's bow
    // positions to localize the two animals and retain a close splash stem.
    const point = f => locate(frame(cams, f), id ? 35 : 39.6, -22.65, id ? -55 : -35.4);
    const out = point(breach), back = point(entry);
    const level = (id ? 0.94 : 1.04) * clamp(Math.sqrt((apex - breach) / 33), 0.79, 1.21);
    const seed = 0x76171819 + id * 1717;
    const rise = level * (0.65 + 0.6 * out.gain);
    water(mix, breach - 2.3, out.pan, 0.42 * rise, 0.82, 1.16, seed);
    water(mix, breach + 4.2, out.pan, 0.29 * rise, 0.98, 0.57, seed + 0x461, 0.094);
    // The blowhole clears the surface just behind the beak. A short,
    // airy, wet chuff with a noisy inhalation, without a pitched call.
    const rand = noise(seed + 0x716), air = mode(id ? 1160 : 933, 0.92);
    const start = Math.round((breach + (id ? 2.6 : 2.2)) * STEP);
    const n = Math.floor((id ? 0.27 : 0.345) * SR);
    let low = 0, high = 0, gust = 0;
    for (let j = 0; j < n; ++j) {
      const x = rand();
      low += 0.071 * (x - low); high += 0.46 * (x - high);
      gust += 0.0011 * (x - gust);
      const t = j / n;
      const env = windowed(t, 0, 0.119, 0.64) + 0.31 * windowed(t, 0.44, 0.69, 1);
      const v = (air(x) * 0.51 + (high - low) * 0.21) * rise * env * (1.05 + 6 * gust);
      left[start + j] += v * (1 - out.pan * 0.71);
      right[start + j] += v * (1 + out.pan * 0.71);
    }
    const strikeLevel = level * (0.76 + 0.32 * back.gain);
    const tail = (entry - apex) * (id ? 0.19 : 0.23);
    water(mix, entry, back.pan, strikeLevel * 0.81, 0.86, id ? 0.97 : 1.25, seed + 14);
    water(mix, entry + tail, back.pan, strikeLevel * 0.48, 1.34, 0.73, seed + 781, id ? 0.17 : -0.13);
  }
}

function atmosphere(mix) {
  const { frames, cams, left, right } = mix;
  const controls = cams.map((c, f) => {
    const bow = c.shot === 8 ? 1 : 0;
    const nearSea = bow * smooth(210, -14, c.eye[1]);
    const exposed = bow * smooth(2, 320, c.eye[1]);
    const cars = frames[f].cars;
    const velocity = clamp((cars[0].speed + cars[1].speed) / 63, 0.35, 1.36);
    const rush = 0.088 + 0.081 * velocity + 0.075 * exposed;
    return {
      rush, sea: 0.104 + 0.63 * nearSea + 0.26 * exposed,
      swell: 0.15 + 0.48 * nearSea + 0.35 * exposed,
      air: 0.16 * (1 - bow) * velocity + 0.046 * exposed
    };
  });
  for (const side of [-1, 1]) {
    const a = side < 0 ? left : right, b = side < 0 ? right : left;
    const rand = noise(side < 0 ? 0x574372 : 0x183bfd7);
    let gust = 0, buff = 0, curl = 0, wind = 0, spray = 0, swell = 0;
    let hiss = 0, air = 0, mid = 0, lap = 0, eddy = 0, wave = 0;
    let { rush, sea, swell: body, air: velocity } = controls[0];
    for (let f = -14; f < frames.length; ++f) {
      const t = controls[Math.max(0, f)];
      const dw = 0.44 * (t.rush - rush) / STEP, ds = 0.47 * (t.sea - sea) / STEP;
      const dl = 0.42 * (t.swell - body) / STEP, dv = 0.54 * (t.air - velocity) / STEP;
      for (let i = f * STEP, end = i + STEP; i < end; ++i) {
        const u = rand(), v = rand(), w = rand();
        gust += 0.00017 * (v - gust);
        curl += 0.000075 * (w - curl);
        eddy += 0.0008 * (u - eddy);
        wave += 0.000013 * (v - wave);
        buff += 0.0063 * (v - buff);
        wind += 0.032 * (buff - wind);
        mid += 0.056 * (u - mid);
        air += 0.19 * (v - air);
        hiss += 0.49 * (u - hiss);
        lap += 0.088 * (w - lap);
        swell += 0.014 * (w - swell);
        spray += 0.36 * (w - spray);
        const breeze = rush * ((1.15 * wind + 0.61 * mid + 0.096 * hiss) *
          clamp(1 + 48 * gust + 9 * eddy, 0.28, 2.11));
        const p = clamp(0.91 + 48 * curl + 129 * wave, 0.18, 1.86);
        const foam = ((lap - swell) * 0.53 + (spray - lap) * 0.21) * sea * p;
        const surge = (swell * 1.39 + 0.25 * buff) * body * (0.47 + 0.56 * p);
        const pass = velocity * ((air - buff) * 0.24 + mid * 0.45) * (1 + 11 * eddy);
        if (i >= 0) {
          a[i] += breeze + foam + surge + pass;
          b[i] += breeze * 0.18 + surge * 0.42;
        }
        rush += dw; sea += ds; body += dl; velocity += dv;
      }
    }
  }
  // Close eddies at the bow and the spreading wake become the foreground
  // as the crane rises. Distinct durations prevent a recurring wave loop.
  const start = cams.findIndex(c => c.shot === 8);
  if (start >= 0) {
    water(mix, start - 1, -0.69, 0.29, 1.83, 1.34, 0x42816, 0.48);
    water(mix, start + 48, 0.65, 0.23, 1.69, 1.07, 0x77411, -0.21);
    water(mix, start + 122, -0.31, 0.26, 2.34, 1.97, 0x95d716, 0.64);
    water(mix, start + 171, 0.38, 0.13, 1.53, 2.24, 0x671357, -0.34);
  }
}

function master({ left, right }) {
  const n = left.length;
  // Short asymmetric deck returns, lightly damped and fed across the
  // channels. Work in place with a bounded, decaying feedback fraction.
  let a = 0, b = 0, dcA = 0, dcB = 0, energy = 0;
  for (let i = 0; i < n; ++i) {
    if (i >= 1437) {
      a += 0.32 * (0.126 * left[i - 269] + 0.088 * right[i - 757] - 0.064 * left[i - 1437] - a);
      b += 0.32 * (0.109 * right[i - 327] + 0.096 * left[i - 841] - 0.077 * right[i - 1259] - b);
    }
    const l = left[i] + a, r = right[i] + b;
    dcA += 0.00289 * (l - dcA); dcB += 0.00289 * (r - dcB);
    left[i] = l - dcA; right[i] = r - dcB;
    energy += left[i] ** 2 + right[i] ** 2;
  }
  if (!(energy > 0 && Number.isFinite(energy))) {
    throw new Error('Invalid motion data for audio synthesis.');
  }
  const gain = 0.121 / Math.sqrt(energy / (2 * n));
  // Stereo-linked, lightly compressed with a slow recovery. An offline
  // short-lookahead limiter preserves the sample index of every transient.
  const width = 64, count = Math.ceil(n / width);
  const headroom = new Float32Array(count).fill(1);
  let env = 0.014;
  for (let i = 0; i < n; ++i) {
    const l = left[i] * gain, r = right[i] * gain, power = (l * l + r * r) * 0.5;
    env += (power - env) * (power > env ? 0.00107 : 0.000115);
    const g = 1 / Math.sqrt(1 + 5.6 * Math.max(0, env - 0.026));
    const declick = Math.min(1, i / 78, (n - i - 1) / 78);
    left[i] = l * g * declick;
    right[i] = r * g * declick;
    const p = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (p > 0.84) headroom[i >> 6] = Math.min(headroom[i >> 6], 0.84 / p);
  }
  for (let k = count - 2; k >= 0; --k) headroom[k] = Math.min(headroom[k], headroom[k + 1] + 0.135);
  for (let k = 1; k < count; ++k) headroom[k] = Math.min(headroom[k], headroom[k - 1] + 0.021);
  let g = headroom[0];
  for (let k = 0, i = 0; k < count; ++k) {
    const next = Math.min(headroom[k], headroom[k + 1] ?? 1);
    const d = (next - g) / width;
    for (const end = Math.min(n, i + width); i < end; ++i) {
      left[i] *= g; right[i] *= g;
      g += d;
    }
    g = next;
  }
  return { left, right };
}

// Render once in the worker. The exact same samples are used for seeking,
// slow preview and muxing. All synchronization is in 800-sample film frames.
export function synthesize(frames, events, cameras, dolphins) {
  if (frames.length !== 1500 || cameras.length !== 1500) {
    throw new RangeError('Audio synthesis requires 1,500 frames.');
  }
  const mix = {
    frames, events, cams: listeners(cameras),
    left: new Float32Array(1200000), right: new Float32Array(1200000)
  };
  for (const id of [0, 1]) {
    powertrain(mix, id);
    for (let w = 0; w < 4; ++w) tyre(mix, id, w);
  }
  atmosphere(mix);
  breaker(mix);
  contact(mix);
  suspension(mix);
  animals(mix, dolphins);
  return master(mix);
}
