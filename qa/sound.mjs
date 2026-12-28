// Audio-only tests. The stand-in inputs are never imported by the player.
// node qa/sound.mjs [--sim] [--repeat] [--detail]
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const rate = 48000, step = 800;
const sat = x => Math.max(0, Math.min(1, x));
const bump = (f, x, w) => Math.exp(-(((f - x) / w) ** 2));
const baseEvents = { contact: 351, edgeOut: 622, edgeIn: 674, release: [879, 881], land: [977, 984] };
const defaultDolphins = { breach: [1021.7, 1047.3], apex: [1056, 1082], entry: [1090.2, 1116.5] };
const cuts = [0, 142, 288, 422, 597, 729, 869, 1013, 1270];

function testCar(f, id) {
  const event = baseEvents;
  const z = 21 + f * 0.343 - id * (1 + 4 * bump(f, 160, 50) - 3 * bump(f, 351, 40));
  const x = 60 * bump(f, 645, 355) + (id ? 1.36 : -1.36);
  const speed = 27 + Math.sin(f * 0.021) * 4.8 + 3.6 * bump(f, 877, 55);
  const brake = 0.55 * bump(f, 383, 34) + 0.67 * bump(f, 601, 46) + 0.81 * bump(f, 768, 23);
  const air = f >= event.release[id] && f < event.land[id];
  const up = f >= 122 + id * 31 && f < 582 || f >= 840 + id * 15;
  const shift = Math.max(...[122 + id * 31, 582, 840 + id * 15].map(j => bump(f, j, 2.2)));
  const rpm = (3900 + 1570 * (!up) + 240 * (speed - 27) + 216 * id) * (air ? 0.97 : 1);
  const slip = 0.12 * bump(f, 339, 21) + 0.14 * bump(f, 663, 12)
    + 0.058 * bump(f, 788, 36) + 0.11 * bump(f, event.land[id], 9);
  const wheels = [0, 1, 2, 3].map(j => {
    const support = +(f < event.release[id] - (j < 2 ? 7 : 0) || f >= event.land[id] + (j < 2 ? 0 : 3))
      * +!(id && j === 3 && f >= event.edgeOut && f < event.edgeIn);
    return {
      x: x + (j % 2 ? 0.83 : -0.83), y: air ? 1.21 : 0.35, z: z + (j < 2 ? 1.37 : -1.37),
      omega: speed / 0.35, spin: f * 1.13, slip: slip * 0.56, angle: slip, support,
      load: support * (3200 + 9250 * bump(f, event.land[id] + 3, 1.6)),
      water: 0.00033 + 0.012 * bump(f, 331 + id * 3 + (j < 2 ? 0 : 6), 22),
      compression: support * 0.08, steer: 0
    };
  });
  return {
    x, y: air ? 1 : 0, z, yaw: 0, ayaw: 0.05, vx: 0, vz: speed,
    vy: air ? 3.9 - 7.92 * (f - event.release[id]) / (event.land[id] - event.release[id]) : 0,
    ax: 0, az: 4 * Math.cos(f * 0.021), speed, throttle: air ? 0.025 : sat(0.73 - brake + 0.14 * Math.sin(f * 0.032)),
    brake, shift, rpm, gear: 2 + up, wheels
  };
}

// Exercise near/far transitions and instantaneous camera cuts, including
// the large detached move at the bow. Real car states can be supplied.
export function testInputs(sim = {}) {
  const { frames = Array.from({ length: 1500 }, (_, f) => ({
    t: f / 80, cars: [testCar(f, 0), testCar(f, 1)]
  })), events = baseEvents } = sim;
  const cameras = frames.map(({ cars }, f) => {
    const shot = cuts.filter(c => f >= c).length;
    const mid = (cars[0].x + cars[1].x) / 2, z = (cars[0].z + cars[1].z) / 2;
    const far = sat((f - 1081) / 188) ** 2;
    let eye = [mid, 0.68, z + 12 - 6 * (f % 150) / 150], forward = [0, 0, -1];
    if (shot === 2) eye = [cars[0].x - 2.5, 0.63, z + 4 - 0.053 * (f - 142)];
    if (shot === 3 || shot === 6) { eye = [mid, 1.78, z - 8]; forward = [0, 0, 1]; }
    if (shot === 4) eye = [mid + 3, 0.95, z + 10];
    if (shot === 5) eye = [cars[1].x + 2.1, 0.41, cars[1].z - 1.15];
    if (shot === 8) eye = [38 + 680 * far, -20 + 513 * far, -25 - far * 494];
    return { eye, forward, up: [0, 1, 0], shot };
  });
  return { frames, events, cameras, dolphins: defaultDolphins };
}

const db = x => 20 * Math.log10(Math.max(1e-12, x));
export function stats({ left, right }, f0 = 0, f1 = 1500) {
  let a = 0, b = 0, c = 0, peak = 0, abs = 0, jump = 0, bias = 0, where = 0;
  const i0 = Math.floor(f0 * step), i1 = Math.floor(f1 * step), n = i1 - i0;
  for (let i = i0; i < i1; ++i) {
    const l = left[i], r = right[i];
    a += l * l; b += r * r; c += l * r; bias += l + r;
    abs = Math.max(Math.abs(l), Math.abs(r));
    if (abs > peak) { peak = abs; where = i / step; }
    if (i) jump = Math.max(jump, Math.abs(l - left[i - 1]), Math.abs(r - right[i - 1]));
  }
  return {
    rms: db(Math.sqrt((a + b) / (n * 2))), peak: db(peak), bias: bias / (2 * n),
    balance: db(Math.sqrt(b / a)), corr: c / Math.sqrt(a * b), jump, where
  };
}

// Two standard K-weighting sections for a 48 kHz offline loudness check.
function kWeight(x) {
  const biquad = (a, b0, b1, b2, a1, a2) => {
    const y = new Float64Array(a.length);
    let v1 = 0, v2 = 0;
    for (let i = 0; i < a.length; ++i) {
      y[i] = b0 * a[i] + v1;
      v1 = b1 * a[i] - a1 * y[i] + v2;
      v2 = b2 * a[i] - a2 * y[i];
    }
    return y;
  };
  const y = biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585);
  return biquad(y, 1, -2, 1, -1.99004745483398, 0.99007225036621);
}

export function loudness(audio) {
  const a = kWeight(audio.left), b = kWeight(audio.right);
  const values = [];
  const len = rate * 0.4;
  for (let i = 0; i <= a.length - len; i += len / 4) {
    let e = 0;
    for (let j = i; j < i + len; ++j) e += a[j] ** 2 + b[j] ** 2;
    values.push(e / len);
  }
  const average = xs => xs.reduce((p, c) => p + c, 0) / xs.length;
  const absolute = values.filter(v => v > 10 ** (-6.9309));
  const gate = 0.1 * average(absolute);
  return 10 * Math.log10(average(absolute.filter(v => v > gate))) - 0.691;
}

// Use 4x windowed-sinc interpolation to catch between-sample overs.
export function intersample({ left, right }) {
  let peak = 0;
  for (let i = 0; i < 4; ++i) {
    const filter = Float64Array.from({ length: 24 }, (_, j) => {
      const x = (j - 11 - i * 0.25) * Math.PI;
      return x ? Math.sin(x) / x * (0.5 + 0.5 * Math.cos(x / 12)) : 1;
    });
    for (const data of [left, right]) {
      for (let j = 0; j < data.length - filter.length; ++j) {
        let v = 0;
        for (let k = 0; k < filter.length; ++k) v += data[j + k] * filter[k];
        peak = Math.max(Math.abs(v), peak);
      }
    }
  }
  return db(peak);
}

async function run() {
  const { synthesize } = await import('../src/sound.mjs');
  let sim = {};
  if (process.argv.includes('--sim')) {
    const { simulate } = await import('../src/sim.mjs');
    const { times } = await import('../src/clock.mjs');
    sim = simulate(times);
  }
  const { frames, events, cameras, dolphins } = testInputs(sim);
  const render = () => synthesize(frames, events, cameras, dolphins);
  const t = performance.now(), x = render();
  console.log('cold render (s)', (performance.now() - t) / 1000);
  for (const channel of [x.left, x.right]) {
    assert(channel instanceof Float32Array && channel.length === 1200000);
    assert(channel.every(v => Number.isFinite(v) && Math.abs(v) < 1));
  }
  if (process.argv.includes('--repeat')) {
    const y = render();
    assert.deepStrictEqual(x, y);
    console.log('bit-exact repeat');
  }
  const s = stats(x), tp = intersample(x), lufs = loudness(x);
  console.log('film', s, 'true peak estimate', tp, 'LUFS-I', lufs);
  if (process.argv.includes('--detail')) {
    const ranges = cuts.map((v, i) => ['shot ' + (i + 1), v, cuts[i + 1] || 1500]);
    ranges.push(['dry', 293, 307], ['wash', 324, 338], ['brush', events.contact, events.contact + 2],
      ['edge', events.edgeOut + 5, events.edgeIn - 3], ['return', events.edgeIn, events.edgeIn + 6],
      ['flight', events.release[1] + 16, events.land[0] - 8],
      ['gold', events.land[0], events.land[0] + 5], ['purple', events.land[1], events.land[1] + 5],
      ['first entry', dolphins.entry[0], dolphins.entry[0] + 7],
      ['second entry', dolphins.entry[1], dolphins.entry[1] + 7], ['crane', 1210, 1260]);
    console.table(ranges.map(([name, a, b]) => ({
      name, ...Object.fromEntries(Object.entries(stats(x, a, b)).map(([k, v]) => [k, +v.toFixed(3)]))
    })));
  }
  assert(tp < -0.65 && lufs > -24 && lufs < -13);
  assert(Math.abs(s.bias) < 1e-4 && Math.abs(s.corr) < 0.98);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await run();
