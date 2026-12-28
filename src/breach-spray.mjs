import * as T from 'three';
import { BOAT, G, TAU, finBase, smooth, surfacePoint } from './breach-motion.mjs';

const { hypot, abs, exp, sin, cos, min, max } = Math;
const AIR = 0, BUBBLE = 1, FROTH = 2, MIST = 3;

function stream(seed) {
  let word = seed >>> 0;
  return () => {
    word ^= word << 13;
    word ^= word >>> 17;
    word ^= word << 5;
    return (word >>> 0) / 4294967296;
  };
}

// The projected ellipsoids have scene-space centres and velocities. Their
// analytic normals keep millimetre glints stable without a per-drop mesh.
function sprayBatch(root, uniforms, capacity) {
  const geometry = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(2, 2);
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setIndex(quad.index);
  const field = (key, size) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(key, a);
    return a;
  };
  const centres = field('sprayCentre', 3), velocities = field('sprayVelocity', 3), samples = field('sprayShape', 4);
  const material = new T.ShaderMaterial({
    name: 'Bow • spray and entrained air', transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 sprayCentre;
      attribute vec3 sprayVelocity;
      attribute vec4 sprayShape;
      varying vec4 dropShape;
      varying vec2 dropUv;
      varying vec2 dropAxis;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(sprayCentre,1.);
        vec2 speed = (modelViewMatrix * vec4(sprayVelocity,0.)).xy;
        vec2 axis = length(speed) > .00001 ? normalize(speed) : vec2(0.,1.);
        float r = sprayShape.x;
        float stretch = min(r * 3.8, .0024 * length(speed));
        if(sprayShape.z > 2.5) stretch *= .76;
        else if(sprayShape.z > 1.5) stretch = .37*r;
        else if(sprayShape.z > .5) stretch = min(stretch,.26*r);
        mvPosition.xy += position.y * (r+stretch) * axis + position.x*r*vec2(axis.y,-axis.x);
        dropAxis = axis;
        dropShape = sprayShape;
        dropUv = position.xy;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 tideSun;
      uniform float tideLight;
      varying vec4 dropShape;
      varying vec2 dropUv;
      varying vec2 dropAxis;
      void main() {
        #include <logdepthbuf_fragment>
        float r2 = dot(dropUv,dropUv);
        float edge = clamp(fwidth(r2)*.76,.023,.47);
        if (r2 >= 1.) discard;
        float a = dropShape.y * (1.-smoothstep(1.-edge,1.,r2));
        float daylight = .48 + .52*tideLight;
        float kind = dropShape.z;
        float tint = dropShape.w;
        vec3 c;
        if (kind > 2.5) {
          c = daylight * vec3(.623,.775,.808);
          a *= (1.-r2)*(1.-r2);
        } else if (kind > 1.5) {
          c = daylight * vec3(.648,.793,.828) + vec3(.0,.12,.101)*tint;
          a *= 1. - r2*r2;
        } else {
          vec2 xy = dropAxis * dropUv.y + vec2(dropAxis.y,-dropAxis.x) * dropUv.x;
          vec3 n = vec3(xy, sqrt(max(0.,1.-r2)));
          vec3 src = (viewMatrix * vec4(tideSun,0.)).xyz;
          float glint = pow(max(0.,dot(reflect(vec3(0.,0.,-1.),n),src)),28.);
          float rim = pow(r2,1.13);
          float dome = clamp(.5 + .5*n.y,0.,1.);
          if (kind > .5) {
            c = mix(vec3(.019,.153,.197),vec3(.447,.828,.831),rim);
            c += vec3(.012,.182,.176)*tint + vec3(.55,.7,.78)*pow(dome,8.);
            a *= .18 + .74 * rim;
          } else {
            c = daylight * mix(vec3(.127,.314,.369),vec3(.822,.889,.886),.37*rim+.52*dome);
            c += (.18+2.33*tideLight) * vec3(1.,.752,.398)*glint;
            c += vec3(.086,.128,.137)*tint;
            a *= .49+.47*rim;
          }
        }
        gl_FragColor = vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Bow • droplets, entrainment, mist';
  mesh.frustumCulled = false;
  mesh.renderOrder = 14;
  root.add(mesh);
  let count = 0;
  function add(loc, radius, opacity, kind, tint) {
    if (opacity < .005) return;
    centres.setXYZ(count, loc.x, loc.y, loc.z);
    velocities.setXYZ(count, loc.vx, loc.vy, loc.vz);
    samples.setXYZW(count, radius, opacity, kind, tint);
    ++count;
  }
  function finish() {
    mesh.visible = count > 0;
    geometry.instanceCount = count;
    if (count) for (const attr of [centres, velocities, samples]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count * attr.itemSize);
      attr.needsUpdate = true;
    }
    count = 0;
  }
  return { add, finish };
}

// Exact flight under gravity and linear drag toward local wind. Only the Z
// displacement is transformed back to the deck frame, never the drop stretch.
function advect(p, age, out) {
  const h = exp(-p.drag * age), integral = (1 - h) / p.drag;
  out.x = p.x + p.windX * age + (p.vx - p.windX) * integral;
  out.y = p.y + p.terminal * age + (p.vy - p.terminal) * integral;
  out.z = p.z + (BOAT + p.windZ) * age + (p.vz - p.windZ) * integral;
  out.vx = p.windX + (p.vx - p.windX) * h;
  out.vy = p.terminal + (p.vy - p.terminal) * h;
  out.vz = p.windZ + (p.vz - p.windZ) * h;
  return out;
}

function ligament(p, age, sheet, v) {
  const life = min(p.life, p.strand);
  if (age > life || !p.strand) return;
  const layers = 7, sides = 6;
  const fade = smooth(0, .021, age) * (1 - smooth(.52 * life, life, age));
  for (let k = 0; k <= layers; ++k) {
    const u = k / layers, tau = age - min(.11, age) * (1 - u);
    advect(p, tau, v);
    const h = max(.0001, hypot(v.vx, v.vz)), len = hypot(h, v.vy);
    const tx = v.vz / h, tz = -v.vx / h;
    const bx = tz * v.vy / len, by = h / len, bz = -tx * v.vy / len;
    const waist = .72 + .28 * cos(12 * u + p.tint * TAU - age * 21);
    const r = p.radius * waist * (1.92 - 1.45 * u) * (1 - .58 * age / life);
    for (let j = 0; j < sides; ++j) {
      const a = TAU * j / sides, cs = cos(a), sn = sin(a);
      sheet.point(v.x + r * (tx * cs + bx * sn), v.y + r * by * sn,
        v.z + BOAT * (age - tau) + r * (tz * cs + bz * sn),
        .52 * fade, .418 + .206 * u, .38 * (1 - u), u);
    }
    if (k) sheet.link(sides);
  }
}

// Resolve first splashback once at construction time. This avoids drops
// reappearing behind a second wave, including when the playhead runs backward.
function firstLanding(p, height, tmp) {
  let lo = 0, hi = p.life;
  const underwater = age => {
    advect(p, age, tmp);
    return tmp.y < height(tmp.x, tmp.z, p.t + age);
  };
  if (!underwater(hi)) return false;
  for (let j = 0; j < 9; ++j) {
    const mid = .5 * (lo + hi);
    if (underwater(mid)) hi = mid;
    else lo = mid;
  }
  p.life = .5 * (lo + hi);
  advect(p, p.life, tmp);
  return true;
}

function headAndFins(p, j, sign, offset) {
  if (j === 0) return surfacePoint(p, .185, .159 * sign, -.116);
  if (j === 1) return surfacePoint(p, .37 + offset * .086, .094 * sign, -.24);
  if (j === 2) return surfacePoint(p, .722 + offset * .076, .066 * sign, -.138);
  if (j === 3) return surfacePoint(p, .594,.001,.529);
  if (j === 4) return surfacePoint(p, .454, .44 * sign, -.295, finBase(false, sign), 1, 1);
  if (j === 5) return surfacePoint(p, .99, .423 * sign, -.051, finBase(true, sign), 1, 1);
  if (j === 6) return surfacePoint(p, .977, .252 * sign, -.044, finBase(true, sign), 1, .835);
  return p.tail;
}

function populate(e, height, sample, particles) {
  const { path, start, end, enter } = e;
  const rng = stream(129830619 + 163017 * path.index + (enter ? 71667 : 0));
  const rand = (a, b) => a + (b - a) * rng();
  const temp = {};
  function emit(kind, t, origin, vx, vy, vz, radius, opacity, life, strand = 0, child = false) {
    const inAir = kind === AIR || kind === MIST;
    const drag = kind === AIR ? .215 + .0025 / max(.00083, radius)
      : kind === MIST ? rand(5, 9.3) : rand(2.73, 5.83);
    const p = {
      kind, t, x: origin.x, y: origin.y, z: origin.z, vx, vy, vz, drag, radius, opacity, life,
      windX: inAir ? rand(.87, 2.31) : rand(.065, .226),
      windZ: inAir ? rand(-.65, 1.2) : rand(-.31, -.117),
      terminal: inAir ? -G / drag : rand(.166, .353),
      strand, tint: rng(),
    };
    if (inAir) {
      const splash = firstLanding(p, height, temp);
      if (splash && !child && radius > .0067 && kind === AIR && temp.vy < -.9 && rng() < .49) {
        const landing = {x: temp.x, y: temp.y + .012, z: temp.z};
        const push = min(1.89, -temp.vy * rand(.157, .385));
        emit(AIR, t + p.life, landing, rand(-.81, .828), push, rand(-.9, .73), radius * .412, .61, .51, 0, true);
        emit(FROTH, t + p.life, landing, .17, 0, .08, radius * 2.7, .437, rand(.32, 1.11));
      }
    }
    if (p.life > .013) particles.push(p);
  }

  // Each group of contiguous jets fans out from one point on the moving
  // waterline. Most water remains in low sheets and short, heavy beads.
  for (let j = 0; j < 42; ++j) {
    const t = rand(start + .018, end);
    const hit = sample(e, t), a = j * 2.399963 + rand(-.31, .31) + e.seed;
    const dx = cos(a), dz = sin(a), strength = .43 + .54 * hit.strength;
    const radial = rand(.78, 2.99) * strength;
    const vertical = rand(1.19, enter ? 5.48 : 5.86) * strength;
    const x = hit.x + (hit.rx + .021) * dx, z = hit.z + (hit.rz + .029) * dz;
    const jet = { x, y: height(x, z, t) + .014, z };
    const vx = .22 * hit.vx + radial * dx, vz = .149 * hit.vz + radial * dz;
    if (j % 2 === 0 && hit.strength > .39) {
      emit(AIR, t, jet, vx, vertical, vz, rand(.0077, .0152), .874, 1.37, rand(.108, .193));
    }
    for (let k = 0; k < 12; ++k) {
      const scatter = k < 6 ? .26 : .77;
      const sx = vx + rand(-scatter, scatter), sz = vz + rand(-scatter, scatter);
      const sy = max(.42, vertical * rand(.58, 1.19) + rand(-.31, .49));
      const point = { x: jet.x + rand(-.027, .027), y: jet.y + rand(.001,.057), z: jet.z + rand(-.027,.027) };
      emit(AIR, t + rng() * .012, point, sx, sy, sz, .00161 + .00833 * rng() ** 2.12, rand(.441, .903), 1.55);
    }
    for (let k = 0; k < 4; ++k) {
      emit(MIST, t, jet, vx + rand(-1.1, 1.1), vertical * rand(.71, 1.42), vz + rand(-.92, .86),
        rand(.036, .132), rand(.037, .116), rand(.32, .82));
    }
    for (let k = 0; k < 6; ++k) {
      emit(FROTH, t, jet, dx * rand(.36, 3.13), 0, dz * rand(.33, 3.26),
        .005 + .034 * rng() ** 1.78, rand(.32, .79), rand(.83, 2.48));
    }
    for (let k = 0; k < (enter ? 11 : 6); ++k) {
      const origin = { x: x + rand(-.066, .066), y: jet.y - rand(.07, .43), z: z + rand(-.081, .081) };
      emit(BUBBLE, t, origin, dx * rand(.58, 1.73), -rand(.38, enter ? 5.7 : 1.93),
        dz * rand(.31, 1.07) - rand(.85, 3.21), .0022 + .0141 * rng() ** 2.22, rand(.38, .82), rand(.88, 2.83));
    }
  }

  // Water leaves the actual articulated edges, inheriting part of the
  // instantaneous local velocity. During entry the same points trail air.
  for (let k = 0; k < 68; ++k) {
    const t = start + (end - start + (enter ? .558 : .442)) * k / 67;
    const a = path.pose(t), b = path.pose(t + .004);
    for (let j = 0; j < 8; ++j) {
      const sign = rng() > .5 ? 1 : -1, offset = rand(-1, 1);
      const s = headAndFins(a, j, sign, offset);
      const sy = height(s.x, s.z, t);
      if (enter ? s.y > sy - .031 : s.y < sy + .018) continue;
      if (rng() > (j < 3 ? .47 : .84) * (1 - smooth(end + .132, end + .55, t))) continue;
      const next = headAndFins(b, j, sign, offset);
      const inherit = enter ? rand(.11, .31) : rand(.748, .985);
      const vx = (next.x - s.x) * 250 * inherit, vy = (next.y - s.y) * 250 * inherit;
      const vz = ((next.z - s.z) * 250 - BOAT) * inherit;
      if (enter) {
        for (let i = 0; i < 2; ++i) {
          emit(BUBBLE, t, s, vx + rand(-.65,.65), vy + rand(-.55,.39), vz + rand(-.47,.47),
            rand(.002,.0096), rand(.42, .76), rand(.77, 1.95));
        }
      } else {
        emit(AIR, t, s, vx + sign * rand(.06,.73), vy - rand(.16,1.38), vz + rand(.08,1.04),
          rand(.0023,.0076), rand(.573, .917), 2.04, j > 3 && rng() < .164 ? rand(.062,.119) : 0);
      }
    }
  }
  // Sparse air already carried by the agitated bow wave along the flukes.
  // No bubbles are emitted from a submerged blowhole.
  if (!enter) for (let i = 0; i < 112; ++i) {
    const t = rand(start - .625, end - .024), p = path.pose(t);
    const tip = p.flukes[i % 2];
    const origin = {x: tip.x + rand(-.051, .051), y: tip.y + rand(-.059, .052), z: tip.z + rand(-.02, .058)};
    emit(BUBBLE, t, origin, rand(-.85, .85), rand(-1.14, .73), rand(-2.19, -.86),
      rand(.0023, .0076), rand(.22, .53), rand(.348, .857));
  }
}

export function makeSpray(root, events, height, uniforms, sample) {
  const particles = [];
  for (const e of events) populate(e, height, sample, particles);
  particles.sort((a,b) => a.t - b.t);
  const batch = sprayBatch(root, uniforms, particles.length), v = {}, tube = {};
  const until = particles.reduce((limit,p) => max(limit, p.t + p.life), 0);
  return function update(t, sheet) {
    if (t >= particles[0].t && t <= until) {
      for (const p of particles) {
        const age = t - p.t;
        if (age < 0) break;
        if (age >= p.life) continue;
        const q = age / p.life;
        advect(p, age, v);
        let radius = p.radius, alpha = p.opacity;
        if (p.kind === BUBBLE) {
          const depth = height(v.x,v.z,t) - v.y;
          if (depth < 0) continue;
          alpha *= smooth(0, .036, depth) * (1 - smooth(.53, 1, q));
          radius *= 1 + .22 * q;
        } else if (p.kind === FROTH) {
          v.y = height(v.x,v.z,t) + .006;
          v.vy = 0;
          radius *= .82 + .28 * q;
          alpha *= 1 - smooth(.122, 1, q);
        } else if (p.kind === MIST) {
          radius *= .72 + .85 * q;
          alpha *= 1 - smooth(.21, 1, q);
        } else {
          ligament(p, age, sheet, tube);
          alpha *= 1 - smooth(.959, 1, q);
        }
        batch.add(v, radius, alpha * smooth(0, .016, age), p.kind, p.tint);
      }
    }
    batch.finish();
  };
}
