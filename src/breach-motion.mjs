import * as T from 'three';

// Model metres. The beak points down -Z, the peduncle along +Z.
// A station is a fraction of the adult's total length, measured from the rostrum.
export const LENGTH = 3.16, N = 32, CENTER = 13, SHOULDER = 10, CAUDAL = 30;
export const BOAT = 11, G = 9.81, TAU = Math.PI * 2;
export const zAt = s => (s - CENTER / N) * LENGTH;
export const clamp = x => Math.max(0, Math.min(1, x));
export function smooth(a, b, x) {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
}
const { sin, cos, hypot, atan2, abs } = Math;
const v3 = (x, y, z) => new T.Vector3(x, y, z);
const angles = (pitch, yaw, roll) => new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'));
const individuals = [
  { apex: 1056, x: 39.6, z: -35.4, half: .858, speed: 9.86, vx: .93, size: 1, phase: .17, bank: .155 },
  { apex: 1082, x: 35.0, z: -55.0, half: .809, speed: 9.23, vx: -.72, size: 2.88 / LENGTH, phase: 1.81, bank: -.205 },
];

// The body curves around station 13, close to the longitudinal centre of mass.
// Bone transforms are absolute in body space. Bind is a straight axial skeleton.
export const bind = Array.from({ length: N + 1 }, (_, i) => v3(0, 0, zAt(i / N)));
export function finBase(fluke, sign) {
  return N + 1 + (fluke ? 4 : 0) + (sign > 0 ? 2 : 0);
}
for (const fluke of [false, true]) for (const sign of [-1, 1]) {
  const z = zAt((fluke ? CAUDAL : SHOULDER) / N);
  bind.push(fluke ? v3(.035 * sign, -.04, z) : v3(.210 * sign, -.119, z));
  bind.push(fluke ? v3(.213 * sign, -.044, z + .032) : v3(.339 * sign, -.204, z + .18));
}

// Use these same interpolation weights for skinning and moving water emitters.
export function weights(s, fin = -1, blend = 0, tip = 0) {
  const part = clamp(s) * N, j = Math.min(N - 1, Math.floor(part)), u = part - j;
  const k = Math.max(0, fin);
  return [[j, j + 1, k, k + 1], [(1 - u) * (1 - blend), u * (1 - blend), blend * (1 - tip), blend * tip]];
}

// Integrate the change from cruising to sprint speed analytically. The deck
// moves at -11 m/s in the water frame. In flight horizontal velocity is constant.
function horizontal(a, u) {
  const beta = Math.sign(u), s = Math.max(0, abs(u) - (a.half - .08)), d = .705;
  const q = Math.min(1, s / d);
  const extra = d * q ** 3 * (1 - .5 * q) + Math.max(0, s - d);
  const ramp = q * q * (3 - 2 * q);
  const cruise = 2.65 + (a.speed - 9.86) * .5;
  const bend = a.vx * .78 * (sin(extra * .67 + a.phase) - sin(a.phase));
  return {
    x: a.x + a.vx * (u - beta * extra) + beta * bend,
    z: a.z + (BOAT - a.speed) * u + beta * cruise * extra,
    vx: a.vx * (1 - ramp + .78 * .67 * cos(extra * .67 + a.phase) * ramp),
    vz: BOAT - a.speed + cruise * ramp,
  };
}

// Join the parabola to a dive/upstroke with a continuous acceleration and
// velocity. Outside the breach the swimmer trims to its own cruising depth.
function vertical(a, apexY, u) {
  const leave = a.half + .037, w = abs(u) - leave;
  if (w <= 0) return [apexY - .5 * G * u * u, -G * u];
  const duration = u < 0 ? .95 : 1.025;
  const k = clamp(w / duration), v0 = G * leave;
  const d = k * k * k * (10 - 15 * k + 6 * k * k);
  const dd = 30 * k * k * ((1 - k) ** 2) / duration;
  const descent = k => duration * (v0 * (k - k ** 3 + .5 * k ** 4)
    + G * duration * (.5 * k * k - .75 * k ** 4 + .4 * k ** 5));
  const y = apexY - G * .5 * leave * leave;
  const cruise = -26.64 + .50 * sin(1.62 * u + a.phase) + .24 * sin(2.7 * u - .36);
  const cruiseRate = .81 * cos(1.62 * u + a.phase) + .648 * cos(2.7 * u - .36);
  const trim = cruise - (y - descent(1));
  return [y - descent(k) + trim * d,
    Math.sign(u) * (-(v0 + G * duration * k) * (1 - k * k * (3 - 2 * k)) + trim * dd) + d * cruiseRate];
}

function vertebrae(index, u, phase, effort, arch, bank) {
  const q = [], p = [], ds = LENGTH / N;
  const hydrodynamic = 1 - arch;
  for (let j = 0; j <= N; ++j) {
    // Hold the cranium and rostrum rigid. The wave travels caudally, with
    // most curvature behind the dorsal fin and flexion at the fluke joint.
    const s = Math.max(.21875, j / N);
    const tail = smooth(.42, 1.01, s);
    const fore = 1 - smooth(.22, .43, s);
    const excursion = .024 * fore + .108 * smooth(.325, .795, s) + .585 * (tail ** 1.3);
    const wave = sin(phase - 5.42 * (s - .38));
    const flick = smooth(.86, .982, s) * cos(phase - 2.92);
    const extension = arch * (.388 * tail - .107 * fore)
      + (.050 + hydrodynamic * .048) * tail * sin(3.7 * u + index);
    const pitch = extension + effort * (excursion * wave - .237 * flick);
    const yaw = tail * (.039 * sin(phase * .49 - 2.2 * s) - .23 * bank);
    const twist = tail * ((.96 * arch - .39) * bank + effort * .079 * cos(phase - 1.9));
    q.push(angles(pitch, yaw, twist));
  }
  p[CENTER] = v3(0, 0, 0);
  for (const sign of [-1, 1]) {
    for (let j = CENTER + sign; j >= 0 && j <= N; j += sign) {
      const prev = j - sign;
      const tangent = v3(0, 0, sign * ds).applyQuaternion(q[prev].clone().slerp(q[j], .5));
      p[j] = tangent.add(p[prev]);
    }
  }
  for (const fluke of [false, true]) for (const sign of [-1, 1]) {
    const joint = fluke ? CAUDAL : SHOULDER;
    const b = finBase(fluke, sign);
    const clip = (sign * .062 * sin(phase * .46 + sign * .32) + .18 * bank);
    const fold = .123 * arch + .065 * sin(phase * .69) - .05;
    const flap = effort * sin(phase - 3.65);
    const proximal = fluke
      ? angles(-.149 * effort * cos(phase - 3.22), .011 * sign, sign * (.117 * flap - .041))
      : angles(.067 * sin(phase * .56) + .085 * arch, -sign * fold, clip - sign * (.047 * arch + .059));
    const distal = fluke
      ? angles(.063 * flap, 0, sign * (.191 * flap - .034))
      : angles(.02, -.036 * sign, .6 * clip + sign * .061 * sin(phase * .58 - .58));
    p[b] = bind[b].clone().sub(bind[joint]).applyQuaternion(q[joint]).add(p[joint]);
    q[b] = q[joint].clone().multiply(proximal);
    p[b + 1] = bind[b + 1].clone().sub(bind[b]).applyQuaternion(q[b]).add(p[b]);
    q[b + 1] = q[b].clone().multiply(distal);
  }
  return { p, q };
}

export function surfacePoint(pose, s, x, y, fin = -1, blend = 0, tip = 0) {
  const { bones, rotation, size } = pose;
  const [indices, w] = weights(s, fin, blend, tip);
  const sum = v3(), p = v3();
  for (let j = 0; j < 4; ++j) {
    if (!w[j]) continue;
    const i = indices[j];
    p.set(x, y, zAt(s)).sub(bind[i]).applyQuaternion(bones.q[i]).add(bones.p[i]);
    sum.addScaledVector(p, w[j]);
  }
  return sum.multiplyScalar(size).applyQuaternion(rotation).add(pose);
}

export function swimmer(index, seaHeight, times) {
  const a = individuals[index];
  const apex = times[a.apex];
  const launch = horizontal(a, -a.half);
  const apexY = seaHeight(launch.x, launch.z, apex - a.half) + .5 * G * a.half * a.half;
  function pose(t) {
    const u = t - apex;
    const {x, z, vx, vz} = horizontal(a, u);
    const [y, vy] = vertical(a, apexY, u);
    const yaw = -atan2(vx, BOAT - vz), pitch = atan2(vy, hypot(vx, BOAT - vz));
    const phase = TAU * ((1.57 + index * .18) * u + .737 * Math.tanh(.91 * u)) + a.phase;
    const drive = 1 - smooth(-a.half - .002, -a.half + .243, u);
    const returnStroke = smooth(a.half - .031, a.half + .51, u);
    const boost = 1 - smooth(.87, 1.57, abs(u));
    const effort = (.057 + drive * (.58 + .55 * boost) + returnStroke * (.6 + .27 * boost)) * (1 - index * .096);
    const arch = smooth(-a.half, -.19, u) * (1 - smooth(.18, a.half, u));
    const roll = a.bank * (.33 + 1.18 * arch) + .074 * sin(2.28 * u + a.phase)
      + .064 * (drive + returnStroke) * cos(phase * .55);
    const rotation = angles(pitch, yaw, roll);
    const bones = vertebrae(index, u, phase, effort, arch, roll);
    const result = {
      x, y, z, vx, vy, vz, pitch, yaw, roll, effort, phase, size: a.size, length: a.size * LENGTH,
      speed: hypot(vx, vy, BOAT - vz), rotation, bones, t, u,
    };
    result.nose = surfacePoint(result, 0, 0, -.086);
    result.tail = surfacePoint(result, .965, 0, -.041);
    result.flukes = [-1, 1].map(sign => surfacePoint(result, .991, sign * .424, -.052, finBase(true, sign), 1, 1));
    return result;
  }
  return { pose, index, apex, frame: a.apex, half: a.half, size: a.size };
}

export function dolphinPose(index, t, seaHeight, times) {
  return swimmer(index, seaHeight, times).pose(t);
}

export function crossing(swimmer, seaHeight, enter, sample) {
  const { apex, half, pose } = swimmer;
  let lo = apex + (enter ? half - .47 : -half - .57);
  let hi = apex + (enter ? half + .57 : -half + .47);
  const signed = t => {
    const p = sample(pose(t));
    return (p.y - seaHeight(p.x, p.z, t)) * (enter ? -1 : 1);
  };
  // A second short wave may briefly wash back over the tail. Use the
  // crossing closest to the main jump if an endpoint is already submerged.
  if (signed(lo) > 0 || signed(hi) < 0) {
    lo = enter ? apex : apex - 2;
    hi = enter ? apex + 2 : apex;
  }
  for (let i = 0; i < 20; ++i) {
    const mid = (lo + hi) * .5;
    if (signed(mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * .5;
}

export function frameAt(times, t) {
  let lo = 0, hi = times.length - 1;
  while (hi > lo + 1) {
    const i = (lo + hi) >> 1;
    if (times[i] > t) hi = i;
    else lo = i;
  }
  return lo + clamp((t - times[lo]) / (times[hi] - times[lo]));
}
