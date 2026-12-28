import * as T from 'three';
import { BOAT, G, TAU, clamp, smooth, crossing, surfacePoint } from './breach-motion.mjs';
import { tissue } from './breach-skin.mjs';
import { makeSpray } from './breach-spray.mjs';

const { cos, sin, sqrt, exp, min, max, abs } = Math;
const mix = (a, b, x) => a + (b - a) * x;

// Intersect a series of real moving body sections with the sea. The sheet
// follows the animal as each section cuts the surface, and is subsequently
// advected in the sea frame, independent of the speed of the ship.
function impact(path, enter, first, height) {
  const stages = [0, .051, .096, .125, .162, .218, .264, .327, .405, .484, .563, .648, .731, .824, .882, .926, .953, .965];
  const trace = stages.map(s => {
    const section = tissue(s);
    const at = p => surfacePoint(p, s, 0, section.centre);
    const t = s ? crossing(path, height, enter, at) : first;
    const p = path.pose(t), m = at(p), a = at(path.pose(t - .006)), b = at(path.pose(t + .006));
    const normalSpeed = abs((b.y - height(b.x, b.z, t + .006)) - (a.y - height(a.x, a.z, t - .006))) / .012;
    const power = min(1.45, normalSpeed / 8.2);
    const width = section.radius * path.size;
    const tail = smooth(.853, .936, s) * (1 - smooth(.939, .971, s));
    const rx = max(.032, width + .286 * tail * path.size);
    const rz = max(.05, path.size * section.height / max(.42, abs(sin(p.pitch))));
    const strength = min(1.35, power * (.218 + width * 3.31 + tail * .52));
    return {
      t, x: m.x, y: m.y, z: m.z, rx, rz, strength, s,
      vx: (b.x - a.x) / .012, vy: (b.y - a.y) / .012, vz: (b.z - a.z) / .012 - BOAT,
    };
  });
  const heart = trace[7];
  trace.sort((a, b) => a.t - b.t);
  const tail = max(trace.at(-1).t, ...[0, 1].map(i => crossing(path, height, enter, p => p.flukes[i])));
  return { path, enter, trace, start: first, end: tail, heart, seed: 3.29 * path.index + (enter ? 4.814 : .655) };
}
export function sampleContact(e, t) {
  const q = e.trace;
  let j = 1;
  while (j < q.length - 1 && q[j].t < t) ++j;
  const a = q[j - 1], b = q[j], u = clamp((t - a.t) / max(.00001, b.t - a.t));
  const p = {};
  for (const key of Object.keys(a)) p[key] = mix(a[key], b[key], u);
  return p;
}

// A bounded streaming buffer holds the refractive sheets, the thin torn
// ligaments and the pressure wavelets. No simulation history is retained.
function fluidSurface(root, uniforms) {
  const capacity = 34000;
  const position = new T.BufferAttribute(new Float32Array(3 * capacity), 3).setUsage(T.DynamicDrawUsage);
  const flow = new T.BufferAttribute(new Float32Array(4 * capacity), 4).setUsage(T.DynamicDrawUsage);
  const index = new T.BufferAttribute(new Uint16Array(6 * capacity), 1).setUsage(T.DynamicDrawUsage);
  const g = new T.BufferGeometry();
  g.setAttribute('position', position);
  g.setAttribute('waterFilm', flow);
  g.setIndex(index);
  const mat = new T.ShaderMaterial({
    name: 'Bow • broken water', uniforms, transparent: true, side: T.DoubleSide, depthWrite: false,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 waterFilm;
      varying vec3 waterP;
      varying vec4 filmData;
      void main() {
        waterP = (modelMatrix * vec4(position,1.)).xyz;
        filmData = waterFilm;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 tideSun;
      uniform float tideLight;
      varying vec3 waterP;
      varying vec4 filmData;
      void main() {
        #include <logdepthbuf_fragment>
        if(filmData.x < .006) discard;
        vec3 viewRay = normalize(cameraPosition - waterP);
        vec3 n = normalize(cross(dFdx(waterP),dFdy(waterP)));
        n *= sign(dot(viewRay,n));
        float fresnel = pow(1. - clamp(dot(n,viewRay),0.,1.),3.7);
        float spec = max(0.,dot(reflect(-viewRay,n), tideSun));
        float bright = .45 + .55*tideLight;
        vec3 glaze = mix(vec3(.014,.109,.141),vec3(.38,.582,.623),.17 + .83*fresnel);
        vec3 foam = vec3(.708,.829,.852) * (.73 + .27*abs(n.y));
        vec3 c = bright * mix(glaze,foam,clamp(filmData.y,0.,1.));
        c += vec3(.006,.188,.162)*filmData.z*(1.0-.7*tideLight);
        c += vec3(1.,.627,.289)*(.12 + tideLight*1.9) * (pow(spec,79.) + .32*pow(spec,21.));
        c += vec3(.098,.135,.151) * filmData.w;
        gl_FragColor = vec4(c,clamp(filmData.x*(.86+.21*fresnel),0.,.94));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.forceSinglePass = true;
  const mesh = new T.Mesh(g, mat);
  mesh.name = 'Waterline • crown, ligaments, pressure rings';
  mesh.frustumCulled = false;
  mesh.renderOrder = 13;
  root.add(mesh);
  let verts = 0, indices = 0;
  function point(x, y, z, opacity, froth, glow, edge = 0) {
    position.setXYZ(verts, x, y, z);
    flow.setXYZW(verts++, opacity, froth, glow, edge);
  }
  function link(count) {
    const start = verts - 2 * count;
    for (let i = 0; i < count; ++i) {
      const a = start + i, b = start + (i + 1) % count;
      index.array[indices++] = a;
      index.array[indices++] = b;
      index.array[indices++] = a + count;
      index.array[indices++] = b;
      index.array[indices++] = b + count;
      index.array[indices++] = a + count;
    }
  }
  function finish() {
    if (verts > capacity) throw new Error('Breach fluid buffer exhausted');
    g.setDrawRange(0, indices);
    mesh.visible = indices > 0;
    if (indices) {
      for (const [attr, n] of [[position, verts * 3], [flow, verts * 4], [index, indices]]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, n);
        attr.needsUpdate = true;
      }
    }
    verts = indices = 0;
  }
  return {point, link, finish};
}

function crown(e, t, sheet, height) {
  const elapsed = t - e.start, spent = t - e.end;
  if (elapsed <= 0 || spent > .52) return;
  const n = 136, layers = 8, phase = e.seed, wet = 1 - smooth(.105, .508, spent);
  // Older parcels travel higher and fan farther from the body. The varying
  // launch speeds and local collapse prevent a fixed conical silhouette.
  for (let k = 0; k <= layers; ++k) {
    const f = k / layers, delay = min(.196, elapsed) * f;
    const hit = sampleContact(e, t - delay);
    const age = max(0, t - hit.t), lag = max(0, spent);
    const strength = .28 + .72 * hit.strength;
    const energy = min(1, strength * 1.24) * wet;
    const cx = hit.x + (.3 + .22 * hit.vx) * age;
    const cz = hit.z + BOAT * age + .17 * hit.vz * (1 - exp(-3.1 * age)) / 3.1;
    for (let j = 0; j < n; ++j) {
      const a = TAU * j / n, dx = cos(a), dz = sin(a);
      const side = .5 + .5 * sin(5 * a + phase - elapsed * 4.41);
      const scallop = .5 + .5 * sin(15 * a + 1.13 * phase + 1.7 * sin(7 * a - phase) + 1.44 * f);
      const teeth = .5 + .5 * cos(31 * a + phase + 3.16 * f);
      const irregular = .42 * side + .39 * scallop + .19 * teeth;
      const launch = (e.enter ? 3.41 : 3.93) * (.47 + .93 * irregular) * (.57 + .43 * strength);
      const rise = max(0, launch * age - .5 * G * age * age);
      const breakup = smooth(.45, 1, f) * smooth(.0, .154, elapsed);
      const drift = (1.13 + .69 * irregular) * (f * delay + .81 * lag);
      const span = .022 + drift + .061 * scallop * f * (1 - f);
      const x = cx + dx * (hit.rx * (1.03 + .13 * sin(4 * a + phase)) + span);
      const z = cz + dz * (hit.rz * (1.1 + .08 * sin(3 * a - phase)) + span);
      const y = height(x,z,t) - .026 + f * .031 + rise * (.42 + .62 * f) * (1 - .7 * smooth(.09, .39, lag))
        + .034 * energy * sin(Math.PI * f) - .039 * lag;
      const rim = smooth(.66, .99, f);
      const gaps = 1 - breakup * (1 - smooth(.22, .42 + .24 * f, irregular));
      const alpha = (.56 - .225 * f + .47 * rim) * gaps * wet * smooth(0, .032, elapsed);
      sheet.point(x, y, z, alpha, .132 + .69 * rim + .28 * irregular, energy * (1 - f), rim);
    }
    if (k) sheet.link(n);
  }
}

function pressureRings(e, t, sheet, height) {
  const c = e.heart;
  const baseAge = t - c.t;
  if (baseAge < -.04 || baseAge > 2.94) return;
  const n = 96, layers = 5;
  for (let i = 0; i < 3; ++i) {
    const age = baseAge + .037 - i * .197;
    if (age < 0 || age > 2.44) continue;
    const phase = e.seed + i * .973, energy = min(1, c.strength) * smooth(0, .122, age)
      * (1 - smooth(.67, 2.44, age)) * (1 - i * .234);
    const radius = .238 + 1.87 * (sqrt(age + .104) - .322);
    const crest = .104 * energy * exp(-1.31 * age);
    const cx = c.x + .142 * baseAge;
    const cz = c.z + BOAT * baseAge - .195 * baseAge;
    const width = .048 + .081 * sqrt(age + .048);
    for (let k = 0; k <= layers; ++k) {
      const v = k / layers, lift = sin(v * Math.PI), r = radius + width * (v - .5) * 2;
      for (let j = 0; j < n; ++j) {
        const a = TAU * j / n;
        const bend = sin(3 * a + phase) + .59 * sin(6 * a - phase - 1.13 * age) + .33 * cos(11 * a + phase);
        const lace = .46 + .25 * cos(9 * a + phase + 2.37 * age) + .175 * sin(17 * a - phase) + .11 * cos(34 * a + phase);
        const x = cx + r * cos(a) * (1 + .041 * bend);
        const z = cz + r * sin(a) * (1.17 + .066 * bend);
        const y = height(x,z,t) + .0045 + crest * lift * lift * (.51 + .69 * lace);
        const amount = energy * (.24 + .535 * smooth(.06, .67, lace)) * lift;
        sheet.point(x, y, z, amount, .08 + .73 * lace * lift, .83 * energy * lift, .52 * lift);
      }
      if (k) sheet.link(n);
    }
  }
}

export function makeBreachWater(root, paths, contacts, seaHeight) {
  const splashes = paths.flatMap((path, i) => [false, true].map((enter, j) => impact(path, enter, contacts[i][j], seaHeight)));
  const uniforms = {
    tideSun: { value: new T.Vector3(0, .118, -.993) },
    tideLight: { value: .51 },
  };
  const sheet = fluidSurface(root, uniforms);
  const particles = makeSpray(root, splashes, seaHeight, uniforms, sampleContact);
  function update(state) {
    const { t } = state;
    if (state.sun) uniforms.tideSun.value.copy(state.sun);
    uniforms.tideLight.value = state.light ?? .51;
    for (const e of splashes) {
      crown(e, t, sheet, seaHeight);
      pressureRings(e, t, sheet, seaHeight);
    }
    particles(t, sheet);
    sheet.finish();
  }
  return { update };
}
