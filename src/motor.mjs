// Original, synthetic vehicle acoustics. All dimensions, firing strengths,
// temperatures and transmission details are sound-design estimates.
const SR = 48000;
const STEP = SR / 60;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function noise(seed) {
  let z = seed | 0;
  return () => {
    z ^= z << 13;
    z ^= z >>> 17;
    z ^= z << 5;
    return z / 2147483648;
  };
}

// Constant peak-gain, damped second-order mode. Used below 6 kHz.
export function mode(hz, q) {
  const g = 2 * Math.sin(Math.PI * hz / SR), r = 1 / q;
  let b = 0, l = 0;
  return x => {
    l += g * b;
    b += g * (x - l - r * b);
    return b * r;
  };
}

// Source controls change on the edit clock. Pulse timing comes from actual
// shaft speed. Camera velocity is supplied separately and never spans a cut.
function controls(id, frames, doppler) {
  const car = f => frames[clamp(f, 0, frames.length - 1)].cars[id];
  const ctl = [];
  for (let f = 0; f < frames.length; ++f) {
    const c = car(f);
    const rpm = clamp(c.rpm, 540, 13000);
    const acceleration = c.az * Math.cos(c.yaw) + c.ax * Math.sin(c.yaw);
    const throttle = clamp(c.throttle);
    const load = throttle * (1 - 0.85 * clamp(c.brake)) *
      (0.83 + 0.17 * clamp((acceleration + 2) / 6));
    // A gear can engage between output samples. Keep a short lash impulse
    // even if the supplied clutch envelope is narrower than a frame.
    const change = c.gear !== car(f - 1).gear;
    const shift = Math.max(clamp(c.shift), change ? 0.5 : 0);
    const gear = clamp(c.gear, 1, 9);
    const airborne = !c.wheels.some(w => w.support > 0 && w.load > 0);
    ctl.push({
      rpm: rpm * doppler[f], load, shift, change, gear,
      lift: clamp((car(f - 3).throttle - throttle) * 1.5 + shift * 0.68),
      drive: clamp(c.brake * 0.52 + load * 0.9 + Math.abs(acceleration) * 0.045),
      airborne: +airborne
    });
  }
  return ctl;
}

// Two interleaved cylinder banks. Each cylinder has a fixed runner error
// (seconds) plus a small, changing combustion delay and pressure variation.
// The alternating flat-plane eight has a much shorter pressure front.
const BANKS = [
  {
    strength: [1.23, 0.89, 1.08, 0.76, 0.95, 1.08, 0.83, 1.17],
    runner: [0, 0.00013, -0.00016, 0.000091, 0.00022, -0.00007, 0.00005, -0.00020],
    pipes: [172, 197], rise: 0.756, fall: 0.980, intake: 0.974,
    pressure: [119, 312, 742, 1511, 2840], plenum: [219, 591, 1358],
    offset: 0x4ca180b7
  },
  {
    strength: [0.94, 1.12, 1.09, 1.04, 0.82, 1.00, 0.98, 0.91, 1.14, 0.93, 1.02, 1.05],
    runner: [0.00004, -0.00008, -0.00004, 0.00011, -0.00005, 0.00009,
      -0.00010, -0.00003, 0.000076, 0.000056, -0.000088, 0.00002],
    pipes: [241, 218], rise: 0.875, fall: 0.984, intake: 0.982,
    pressure: [104, 256, 544, 1121, 2218], plenum: [315, 807, 1653],
    offset: 0xab97fe51
  }
];

export function renderMotor(id, frames, doppler) {
  const count = frames.length * STEP;
  const exhaust = new Float32Array(count), induction = new Float32Array(count);
  const p = BANKS[id], cylinders = p.strength.length;
  const c = controls(id, frames, doppler);
  const rand = noise(p.offset), cycle = noise(p.offset ^ 0x67a3f602);
  const left = new Float32Array(p.pipes[0]);
  const right = new Float32Array(p.pipes[1]);
  const [bass, throat, bark, rasp, crack] = p.pressure.map((f, j) =>
    mode(f, [1.38, 1.25, 1.06, 1.1, 1.35][j]));
  const [box, snarl, reed] = p.plenum.map((f, j) => mode(f, [1.6, 1.52, 1.73][j]));
  const vent = mode(id ? 2420 : 1840, 0.88), lash = mode(id ? 492 : 367, 4);
  let phase = id ? 0.23 : 0.73, next = 1, cylinder = id ? 7 : 2;
  let posA = 0, posB = 0, fastA = 0, fastB = 0, slowA = 0, slowB = 0;
  let inlet = 0, inletDC = 0, dcA = 0, dcB = 0, wallA = 0, wallB = 0;
  let flow = 0, blast = 0, pop = 0, save = 0, clack = 0, pressure = 0;
  let boost = c[0].load * 0.73, purge = 0, swirl = 0, turbulence = 0;
  let wobble = 0, torque = 0, flutter = 0, cam = 0, air = 0, air2 = 0;
  let meshLow = 0, meshBand = 0, rotorLow = 0, rotorBand = 0;
  let rpm = c[0].rpm, load = c[0].load, cut = c[0].shift;
  let lift = 0, drive = 0, flight = 0;
  // Run the cylinders before sample zero, since both vehicles are at speed.
  for (let f = -8; f < frames.length; ++f) {
    const a = c[Math.max(f, 0)], b = c[clamp(f + 1, 0, c.length - 1)];
    const dr = (b.rpm - a.rpm) / STEP, dl = (b.load - a.load) / STEP;
    const ds = (b.shift - a.shift) / STEP, dv = (b.lift - a.lift) / STEP;
    const dd = (b.drive - a.drive) / STEP, df = (b.airborne - a.airborne) / STEP;
    rpm = a.rpm; load = a.load; cut = a.shift; lift = a.lift; drive = a.drive; flight = a.airborne;
    if (a.change && f >= 0) clack += 0.8 + 0.5 * drive;
    const teeth = (id ? 17 : 19) + a.gear;
    for (let i = f * STEP, end = i + STEP; i < end; ++i) {
      const u = rand(), v = rand(), w = rand();
      const pull = load * (1 - 0.944 * cut);
      const speed = Math.min(rpm / (id ? 6700 : 8400), 1.15);
      const target = pull * (0.25 + 0.9 * speed);
      boost += (target - boost) * (target > boost ? 0.000148 : 0.000093);
      const bleed = Math.max(0, boost - 0.94 * pull - 0.045);
      purge += (bleed - purge) * (bleed > purge ? 0.0022 : 0.00035);

      // A crank phase accumulator, with low-rate torsional noise. Gas packets
      // excite physical modes. No audible sine wave is used as engine sound.
      wobble += 0.00054 * (u - wobble);
      const rate = rpm * (cylinders / (120 * SR)) * (1 + 0.17 * wobble + torque);
      phase += rate;
      if (phase >= next) {
        phase -= 1;
        const x = cycle(), y = cycle();
        const k = cylinder;
        cylinder = (k + 1) % cylinders;
        next = 1 + p.runner[cylinder] * SR * rate + y * (id ? 0.009 : 0.017);
        torque = x * (id ? 0.0038 : 0.0075);
        const miss = cycle() < 1.76 * cut - 1;
        const burn = miss ? 0.075 : 0.29 + 0.73 * pull + 0.16 * boost + speed * 0.095;
        const force = p.strength[k] * burn * (1 + x * (id ? 0.13 : 0.19));
        if (k & 1) { slowA += force; fastA += force; }
        else { slowB += force; fastB += force; }
        inlet += (k & 1 ? 0.79 : 1.06) * (0.34 + pull * 0.85) * (1 + 0.13 * y);
        blast += force * (1 + 0.25 * y);
        cam += (0.4 + force) * x;
        // Brief stochastic afterfire requires stored charge from a real
        // lift/cut. A long, steady coast cannot generate a string of pops.
        save = Math.min(1.2, 0.985 * save + lift * (0.007 + 0.052 * boost) * speed);
        if (save > 0.075 && cycle() < -1 + 0.073 * save && pull < 0.32) {
          pop += (id ? 0.71 : 1.02) * (0.58 + save) * (1 + 0.24 * x);
          save *= 0.18;
        }
      }
      slowA *= p.fall; slowB *= p.fall; fastA *= p.rise; fastB *= p.rise;
      inlet *= p.intake;
      blast *= id ? 0.955 : 0.949;
      pop *= 0.9923; cam *= 0.917; clack *= 0.9971;
      turbulence += 0.36 * (u - turbulence);
      flow += 0.19 * (v - flow);
      const roar = (0.055 + 0.22 * pull + 0.10 * boost) * (id ? 0.78 : 1);
      const gasA = slowA - fastA + turbulence * (roar * slowA + 0.37 * pop);
      const gasB = slowB - fastB + flow * (roar * slowB + 0.45 * pop);
      dcA += 0.0048 * (gasA - dcA); dcB += 0.0048 * (gasB - dcB);
      // Negative pressure reflection at an open pipe with wall losses and a
      // little cross-talk through the collector. Differing lengths keep the
      // banks audible as well as the combined firing order.
      wallA += 0.28 * (left[posA] - wallA); wallB += 0.33 * (right[posB] - wallB);
      const bankA = gasA - dcA - 0.39 * wallA - 0.096 * wallB;
      const bankB = gasB - dcB - 0.435 * wallB - 0.061 * wallA;
      left[posA] = bankA; right[posB] = bankB;
      if (++posA === left.length) posA = 0;
      if (++posB === right.length) posB = 0;
      const collector = bankA + (id ? 0.79 : 0.64) * bankB + pop * (0.57 + flow);
      const hot = collector / (1 + Math.abs(collector) * (id ? 0.51 : 0.84));
      const jet = hot + roar * blast * (0.15 * u + 0.38 * flow) + 0.23 * pop * w;
      pressure += (id ? 0.39 : 0.55) * (jet - pressure);
      const body = 1.61 * bass(collector) + 0.67 * throat(hot);
      const heat = bark(hot) * (id ? 0.44 : 0.51) + rasp(pressure) * (0.34 + 0.25 * pull)
        + crack(jet) * (0.12 + pull * (id ? 0.132 : 0.256));
      const tail = (body + pressure * 0.4 + heat) * (1 - 0.18 * flight);

      // Plenum pressure, timing-gear chatter and two continuously moving
      // noise resonances for gear mesh and turbo spool. A diaphragm valve
      // flutter-modulates the compressed air dumped on throttle lift.
      inletDC += 0.006 * (inlet - inletDC);
      air += 0.48 * (w - air);
      air2 += 0.086 * (air - air2);
      const puff = inlet - inletDC + (air - air2) * (0.105 + 0.21 * inlet) * (0.35 + pull);
      const g = Math.min(0.59, rpm * teeth * 0.00000218166);
      meshLow += g * meshBand;
      meshBand += g * (v - meshLow - 0.083 * meshBand);
      const h = 0.181 + (id ? 0.30 : 0.381) * boost + 0.059 * speed;
      rotorLow += h * rotorBand;
      rotorBand += h * (u - rotorLow - 0.055 * rotorBand);
      swirl += 0.0029 * (v - swirl);
      flutter += (0.000159 + 0.000247 * purge) * (1 + swirl);
      if (flutter >= 1) flutter -= 1;
      const dump = purge * (1.2 - Math.abs(2 * flutter - 1) + 1.6 * swirl);
      const airValve = vent(air - air2) * (0.94 * dump + 0.099 * boost) + dump * air2 * 0.51;
      const whir = meshBand * (0.004 + 0.010 * drive) + rotorBand * (0.0041 * boost + 0.013 * purge);
      const valve = 0.050 * cam * (air - air2) + 0.92 * lash(clack * (0.39 + u)) + 0.064 * clack * v;
      const intake = 0.51 * box(puff) + 0.41 * snarl(puff) + 0.29 * reed(puff)
        + 0.20 * puff + airValve + whir + valve;
      if (i >= 0) {
        exhaust[i] = tail;
        induction[i] = intake;
      }
      rpm += dr; load += dl; cut += ds; lift += dv; drive += dd; flight += df;
    }
  }
  return { exhaust, induction };
}
