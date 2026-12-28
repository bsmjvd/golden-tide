import * as T from 'three';
import { BOAT, LENGTH, N, TAU, bind, finBase, smooth, weights, zAt } from './breach-motion.mjs';

const { cos, sin, exp, sqrt, abs, max, min } = Math;
const bell = x => exp(-x * x);
const col = n => new T.Color(n);

// Monotone cubic Hermite sections keep the lip, melon and peduncle from
// overshooting their control sections. Each column has its own derivative.
function sections(rows) {
  const last = rows.length - 1;
  const slope = (i, c) => (rows[i + 1][c] - rows[i][c]) / (rows[i + 1][0] - rows[i][0]);
  const derivatives = rows.map((r, i) => r.map((_, c) => {
    const l = slope(max(i - 1, 0), c), h = slope(min(i, last - 1), c);
    if (l * h <= 0) return 0;
    return 2 * h * l / (h + l);
  }));
  return x => {
    let i = 0;
    while (i < last - 1 && rows[i + 1][0] < x) ++i;
    const a = rows[i], b = rows[i + 1], dx = b[0] - a[0];
    const t = max(0, min(1, (x - a[0]) / dx)), blend = t * t * (3 - 2 * t);
    const out = [];
    for (let c = 1; c < a.length; ++c) {
      out.push(a[c] + (b[c] - a[c]) * blend
        + dx * t * (t - 1) * ((t - 1) * derivatives[i][c] + t * derivatives[i + 1][c]));
    }
    return out;
  };
}

// Station, transverse radius, ventral surface, dorsal surface. The lower
// mandible extends beyond the upper jaw. The melon rises behind a distinct
// saddle, while the nearly round trunk compresses vertically at the flukes.
const anatomy = [
  [0, .0003, -.0862, -.0858], [.0018, .018, -.099, -.079],
  [.004, .029, -.106, -.075], [.007, .037, -.11, -.073],
  [.009, .042, -.113, -.057], [.016, .051, -.119, -.041],
  [.039, .059, -.128, -.029], [.061, .066, -.136, -.020],
  [.081, .078, -.146, -.013], [.092, .092, -.151, -.016],
  [.100, .111, -.157, .001], [.109, .132, -.164, .068],
  [.121, .151, -.172, .118], [.137, .173, -.183, .152],
  [.154, .188, -.191, .171], [.174, .198, -.199, .182],
  [.191, .205, -.204, .185], [.21, .211, -.21, .192],
  [.253, .226, -.227, .217], [.323, .248, -.253, .255],
  [.401, .26, -.264, .269], [.46, .257, -.26, .261],
  [.53, .239, -.242, .24], [.59, .217, -.218, .222],
  [.655, .185, -.19, .191], [.72, .153, -.16, .151],
  [.788, .114, -.134, .116], [.85, .080, -.119, .093],
  [.887, .061, -.106, .07], [.912, .05, -.092, .04],
  [.931, .044, -.076, -.003], [.947, .04, -.063, -.018],
  [.96, .027, -.053, -.029], [.965, .0002, -.0412, -.0408],
];
const section = sections(anatomy);
const commissure = sections([
  [.006, -.074], [.015, -.071], [.048, -.074], [.082, -.083],
  [.112, -.085], [.145, -.065], [.161, -.051], [.168, -.049],
]);
const eyeZ = .183, eyeY = -.038;
function radius(s, y, w, bottom, top) {
  const v = 2 * (y - bottom) / (top - bottom) - 1;
  let x = w * max(0, 1 - v * v) ** (.475 + .18 * smooth(.69, .90, s));
  x *= 1 + .052 * v * bell((s - .155) / .128) - .05 * v * smooth(.28, .62, s);
  if (s < .18) {
    const d = y - commissure(s)[0];
    const t = smooth(.006, .014, s) * (1 - smooth(.161, .171, s));
    x += t * (.0021 * bell((d - .009) / .006) + .0025 * bell((d + .01) / .009) - .0044 * bell(d / .0043));
  }
  if (s > .14 && s < .226) {
    const e = (s - eyeZ) * LENGTH;
    x += (.0038 * bell((y - eyeY - .025) / .012) - .0048 * bell((y - eyeY) / .019)) * bell(e / .043);
  }
  return max(0, x);
}
function sideX(s, y) {
  return radius(s, y, ...section(s));
}
export function tissue(s) {
  const [radius, bottom, top] = section(s);
  return { radius, centre: (top + bottom) * .5, height: (top - bottom) * .5 };
}

// All surfaces are assembled into two indexed batches per animal. A shared
// skeleton drives the moist skin and both optically smoother corneas.
class Surface {
  xyz = []; rgb = []; tags = []; bone = []; influence = []; tris = [];
  junctions = [];
  point(x, y, s, color, tag = 1, fin = -1, blend = 0, tip = 0) {
    const [ids, ws] = weights(s, fin, blend, tip);
    this.xyz.push(x, y, zAt(s));
    this.rgb.push(color.r, color.g, color.b);
    this.tags.push(tag);
    this.bone.push(...ids);
    this.influence.push(...ws);
  }
  foil(x, y, s, c, id, colors, fin = -1, blend = 0, tip = 0) {
    // Blend colour and surface tangents over the muscular insertions. A hard
    // normal discontinuity would make these look like separately mounted fins.
    if (s < .946) {
      const { radius: w, centre: cy, height: h } = tissue(s);
      const n = (y - cy) / h, k = x / w;
      const d = (Math.hypot(k, n) - 1) * min(w, h);
      const amount = 1 - smooth(.004, s > .8 ? .031 : .046, d);
      if (amount > 0) {
        const offset = u => {
          const p = tissue(u);
          return (x / p.radius) ** 2 + ((y - p.centre) / p.height) ** 2;
        };
        const nz = (offset(s + .00025) - offset(s - .00025)) / (.0005 * LENGTH);
        const normal = new T.Vector3(2 * k / w, 2 * n / h, nz).normalize();
        this.junctions.push([this.xyz.length / 3, normal, amount]);
        c.lerp(pigment(colors, id, s, max(-1, min(1, n)), y, Math.sign(x)), amount);
      }
    }
    this.point(x, y, s, c, .7, fin, blend, tip);
  }
  loft(steps, sides, draw, reverse = false, caps = true) {
    const start = this.xyz.length / 3;
    const tri = (a, b, c) => reverse ? this.tris.push(a, c, b) : this.tris.push(a, b, c);
    for (let i = 0; i <= steps; ++i) {
      for (let j = 0; j < sides; ++j) {
        draw(i / steps, TAU * j / sides, i);
        if (!i) continue;
        const a = start + (i - 1) * sides + j;
        const b = start + (i - 1) * sides + (j + 1) % sides;
        tri(a, b, a + sides);
        tri(b, b + sides, a + sides);
      }
    }
    if (caps) {
      const end = start + steps * sides;
      for (let j = 1; j < sides - 1; ++j) {
        tri(start, start + j + 1, start + j);
        tri(end, end + j, end + j + 1);
      }
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('coatRegion', new T.Float32BufferAttribute(this.tags, 1));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.influence, 4));
    g.setIndex(this.tris);
    g.computeVertexNormals();
    const temp = new T.Vector3(), normals = g.attributes.normal;
    for (const [i, normal, amount] of this.junctions) {
      temp.fromBufferAttribute(normals, i);
      temp.lerp(normal, amount * smooth(-.59, .15, temp.dot(normal))).normalize();
      normals.setXYZ(i, temp.x, temp.y, temp.z);
    }
    return g;
  }
}

function palette(id) {
  return {
    cape: col(id ? 0x56626a : 0x405360), side: col(id ? 0x97a4a7 : 0x81969e),
    belly: col(id ? 0xede3d5 : 0xdee0d9), fin: col(id ? 0x515c62 : 0x3e505c),
    lip: col(0x382e31), seam: col(0x19191c), beak: col(id ? 0x535957 : 0x485153),
    mask: col(id ? 0x4a5457 : 0x3b494e), brow: col(0x657175), rose: col(0xa68c82),
    fluke: col(id ? 0x37444d : 0x303f49), iris: col(0x443022), pupil: col(0x090a0b),
  };
}

function pigment(colors, id, s, n, y, sign) {
  const variation = .039 * sin(s * 28 + id * 2 + sign * .62) * smooth(.17, .51, s);
  const bank = -.411 + .143 * bell((s - .152) / .1) + .217 * bell((s - .704) / .166)
    - .075 * bell((s - .334) / .058) + variation;
  const neck = smooth(.06, .18, s);
  const underside = 1 - smooth(bank - .281, bank + .203, n);
  const cape = .236 + .122 * cos(s * 13.1) + .28 * bell((s - .49) / .109)
    - variation + .063 * sin(s * 21.5);
  const c = colors.side.clone().lerp(colors.belly, underside);
  c.lerp(colors.cape, .42 * smooth(-.174, .823, n) + .58 * smooth(cape - .2, cape + .25, n));
  // Pale lateral blaze below the caudal saddle, dark flipper stripe and a
  // small natural pigmentation patch around each eye.
  c.lerp(colors.belly, .168 * bell((s - .576) / .161) * bell((n + .04 - .87 * (s - .56)) / .156));
  c.lerp(colors.mask, .656 * bell((s - .242) / .076) * bell((y + .037 + .75 * (s - .177)) / .026));
  c.lerp(colors.mask, .63 * bell((s - eyeZ) / .024) * bell((y - eyeY) / .037));
  if (s < .178) {
    const d = y - commissure(s)[0];
    const jaw = colors.belly.clone().lerp(colors.beak, smooth(-.006, .007, d));
    jaw.lerp(colors.rose, .26 * bell((d + .009) / .012));
    c.lerp(jaw, (1 - neck) * (1 - smooth(.003, .06, y)));
    c.lerp(colors.lip, (.705 - .38 * neck) * bell(d / .0056) * (1 - smooth(.162, .169, s)));
  }
  const fold = .125 * bell((s - .095) / .009) * smooth(-.021, 0, y);
  const peduncle = .29 * smooth(.81, .954, s);
  return c.multiplyScalar(1 - fold).lerp(colors.fluke, peduncle);
}

function body(skin, id, colors) {
  const rings = [];
  for (let j = 0; j < anatomy.length - 1; ++j) {
    const a = anatomy[j][0], b = anatomy[j + 1][0];
    const count = max(4, Math.ceil((b - a) / (a < .215 ? .0025 : .0056)));
    for (let i = 0; i < count; ++i) rings.push(a + (b - a) * i / count);
  }
  rings.push(.965);
  const profiles = rings.map(s => section(s));
  skin.loft(rings.length - 1, 108, (u, angle, j) => {
    const s = rings[j], [w, bottom, top] = profiles[j], n = sin(angle);
    let y = bottom + (top - bottom) * (1 + n) * .5;
    const sign = Math.sign(cos(angle)), x = sign * radius(s, y, w, bottom, top);
    const keel = bell((s - .83) / .078) * n ** 11;
    y += .011 * keel;
    // Shallow paired throat furrows and a raised muscular shoulder at the
    // junction with the leading edge of each pectoral.
    y += .0026 * bell((s - .139) / .044) * bell((abs(x) - .058) / .007) * smooth(.7, .95, -n);
    const shoulder = .009 * bell((s - .318) / .049) * bell((n + .399) / .22);
    skin.point(x + sign * shoulder, y, s, pigment(colors, id, s, n, y, sign));
  });
}

function face(skin, eyes, colors, sign) {
  // The paired commissures follow the beak rather than floating in a plane.
  let lo = .004, hi = .009;
  for (let i = 0; i < 22; ++i) {
    const m = .5 * (lo + hi);
    if (section(m)[2] < commissure(m)[0]) lo = m;
    else hi = m;
  }
  const rim = s => sideX(s, commissure(s)[0]);
  skin.loft(149, 14, (u, a) => {
    const s = lo + (.168 - lo) * u * u;
    const fade = .05 + .95 * (1 - smooth(.93, 1, u));
    const y = commissure(s)[0] + .00295 * sin(a) * fade;
    const slope = (rim(s + .000005) - rim(s - .000005)) / (.00001 * LENGTH);
    const dr = (.00254 * cos(a) + .00193) * fade / Math.hypot(1, slope);
    const x = u ? rim(s) + dr : 0;
    const c = colors.seam.clone().lerp(colors.lip, .57 - .419 * cos(a));
    skin.point(sign * x, y, s - dr * slope / LENGTH, c, 0);
  }, sign < 0);
  // Almond-shaped limbus, raised wet eyelid, and a gently convex dark cornea.
  const lens = (mesh, a, r, depth, c) => {
    const s = eyeZ + .0207 * cos(a) * r / LENGTH;
    const y = eyeY + .0122 * sin(a) * r * (.78 + .22 * abs(sin(a))) + .0013 * r * cos(a);
    mesh.point(sign * (sideX(s, y) + depth), y, s, c, 0);
  };
  eyes.loft(22, 56, (u, a) => {
    const r = .004 + .996 * u;
    const pupil = .486 + .119 * cos(2 * a) + .019 * sin(7 * a);
    const c = colors.pupil.clone().lerp(colors.iris, smooth(pupil, pupil + .09, r) * (1 - smooth(.71, .9, r)));
    c.multiplyScalar(.957 + .118 * cos(29 * a + 2 * u) + .064 * sin(37 * a));
    lens(eyes, a, r, .0054 + .007 * (1 - u * u), c);
  }, sign < 0, false);
  skin.loft(12, 56, (u, a) => {
    const r = .92 + .96 * u;
    const depth = .0045 * (1 - u) + (.0041 + .0013 * sin(a)) * bell((r - 1.14) / .179) - .0019 * u;
    const c = colors.mask.clone().lerp(colors.brow, smooth(.07, .39, u) * (.78 - .2 * sin(a)));
    c.lerp(colors.seam, .93 * (1 - smooth(.05, .212, u)));
    lens(skin, a, r, depth, c);
  }, sign < 0, false);
  skin.loft(4, 16, (u, a) => {
    const s = .222 + (.00084 * u + .00001) * cos(a), y = -.028 + u * .00145 * sin(a);
    skin.point(sign * (sideX(s, y) + .0009), y, s, colors.seam, 0);
  }, sign < 0, false);
}

function blowhole(skin, colors) {
  // One crescent-shaped nasal opening on top of the head.
  skin.loft(44, 18, (u, a) => {
    const q = 2 * u - 1, x = .0325 * q, r = .021 + .979 * sin(Math.PI * u) ** .53;
    const s = .183 + (.0125 * q * q + .0071 * cos(a) * r) / LENGTH;
    const [w, bottom, top] = section(s);
    const crest = bottom + (top - bottom) * (.5 + .5 * sqrt(1 - (x / w) ** 2));
    const y = crest + (.0018 + .0037 * sin(a) - .0021 * bell(cos(a) / .26)) * r;
    const c = colors.cape.clone().lerp(colors.seam, .98 * bell(cos(a) / .296));
    skin.point(x, y, s, c, 0);
  }, true);
}

// Falcate hydrofoils. First two coordinates after span are leading and
// trailing edge stations. The remaining coordinates are half-thickness and
// vertical offset. The chord distribution rounds only the leading edge.
const dorsal = sections([
  [0, .363, .662, .078, .149], [.18, .395, .633, .061, .222],
  [.32, .439, .596, .042, .276], [.48, .477, .583, .032, .332],
  [.62, .503, .582, .026, .389], [.78, .529, .586, .019, .453],
  [.92, .56, .598, .011, .507], [.979, .582, .599, .0061, .527],
  [1, .594, .595, .0007, .531],
]);
const pectoral = sections([
  [0, .244, .388, .054, -.099], [.17, .259, .371, .049, -.135],
  [.31, .277, .366, .039, -.161], [.51, .313, .383, .029, -.208],
  [.73, .36, .412, .02, -.253], [.882, .405, .44, .012, -.281],
  [.976, .441, .455, .0051, -.296], [1, .454, .455, .00051, -.296],
]);
const fluke = sections([
  [0, .894, .961, .039, -.039], [.063, .894, .973, .04, -.038],
  [.133, .897, .979, .038, -.036], [.29, .904, .978, .033, -.036],
  [.512, .917, .975, .026, -.039], [.711, .935, .979, .019, -.043],
  [.889, .963, .992, .011, -.048], [.981, .989, 1, .0045, -.051],
  [1, .996, .997, .00045, -.052],
]);
function appendages(skin, colors, id) {
  const foil = (a, chord) => sin(a) * (1.165 - .685 * chord);
  skin.loft(68, 56, (r, a) => {
    const [lead, trail, thick, y] = dorsal(r), chord = .5 - .5 * cos(a);
    const notch = id ? .006 * bell((r - .691) / .021)
      : .0036 * bell((r - .806) / .011) + .0024 * bell((r - .775) / .009);
    const s = lead + (trail - notch - lead) * chord;
    const x = thick * foil(a, chord) + (id ? -.014 : .012) * r * r;
    const c = colors.cape.clone().lerp(colors.fin, smooth(.149, .35, y));
    c.multiplyScalar(1 - .177 * smooth(.61, .985, chord) - .08 * r);
    skin.foil(x, y, s, c, id, colors);
  }, true);
  for (const sign of [-1, 1]) for (const tail of [false, true]) {
    const plan = tail ? fluke : pectoral;
    skin.loft(62, 48, (r, a) => {
      const [lead, trail, thick, cy] = plan(r), chord = .5 - .5 * cos(a);
      const s = lead + (trail - lead) * chord;
      const x = tail ? .425 * r : .145 + .296 * r;
      const camber = .004 * sin(Math.PI * chord) * sin(Math.PI * r);
      const y = cy + thick * foil(a, chord) + camber;
      const underside = smooth(-.22, .46, -sin(a));
      const c = (tail ? colors.fluke : colors.fin).clone();
      c.lerp(colors.side, underside * (tail ? .35 : .49) * (1 - smooth(.35, .919, chord)));
      c.multiplyScalar(1 + .144 * bell((chord - .12) / .183) - .15 * chord);
      const blend = tail ? smooth(.01, .34, r) : smooth(0, .32, r);
      const tip = smooth(.33, .79, r);
      skin.foil(sign * x, y, s, c, id, colors, finBase(tail, sign), blend, tip);
    }, sign < 0);
  }
}

function wetSkin(id, uniforms) {
  const mat = new T.MeshPhysicalMaterial({
    name: 'Tursiops • wet epidermis', vertexColors: true, metalness: 0, roughness: .337,
    clearcoat: .59, clearcoatRoughness: .147, ior: 1.383, specularIntensity: .88,
  });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    const shared = `
      varying vec4 cetaceanRest;
      varying vec3 cetaceanDeck;
    `;
    shader.vertexShader = shared + `
      attribute float coatRegion;
      uniform mat4 cetaceanToDeck;
    ` + shader.vertexShader.replace('#include <project_vertex>', `
      cetaceanRest = vec4(position, coatRegion);
      cetaceanDeck = (cetaceanToDeck * vec4(transformed, 1.)).xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader = shared + `
      uniform vec4 cetaceanTangent;
      uniform vec3 cetaceanEnv;
      uniform float cetaceanMark;
      float cetaceanHash(vec3 p) {
        p = fract(p * vec3(.1031,.103,.0973));
        p += dot(p,p.yxz + 33.33);
        return fract((p.x+p.y)*p.z);
      }
      float cetaceanNoise(vec3 p) {
        vec3 n = floor(p), t = fract(p);
        t *= t*(3.-2.*t);
        vec2 x = vec2(0.,1.);
        return mix(mix(mix(cetaceanHash(n),cetaceanHash(n+x.yxx),t.x),
                       mix(cetaceanHash(n+x.xyx),cetaceanHash(n+x.yyx),t.x),t.y),
                   mix(mix(cetaceanHash(n+x.xxy),cetaceanHash(n+x.yxy),t.x),
                       mix(cetaceanHash(n+x.xyy),cetaceanHash(n+x.yyy),t.x),t.y),t.z);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 coatP = cetaceanRest.xyz;
      float waterDepth = dot(cetaceanTangent, vec4(cetaceanDeck,1.));
      float wet = smoothstep(-.031,.075,waterDepth);
      float coat = cetaceanRest.w;
      float cloud = cetaceanNoise(coatP * vec3(27.,37.,16.) + vec3(cetaceanMark*8.11));
      float grain = cetaceanNoise(coatP * vec3(193.,309.,88.));
      float pigmentation = (.085 * (cloud-.5) + .043 * (grain-.5)) * coat;
      diffuseColor.rgb *= 1.0 + pigmentation;
      // Fine parallel healed tooth rakes. Kept in bind space so they travel
      // with the skin through the full axial wave.
      vec2 scratchP = coatP.zy - vec2(.284 + cetaceanMark*.419,.096 - cetaceanMark*.048);
      float rake = scratchP.y + .398*scratchP.x + .78*scratchP.x*scratchP.x + (cloud-.5)*.002;
      float lineWidth = .001 + .6 * fwidth(rake);
      float rakeLines = min(abs(rake-.0117),min(abs(rake+.0125),abs(rake)));
      float heal = (1.-smoothstep(0.,lineWidth,rakeLines)) * (.001 / lineWidth)
        * (1.-smoothstep(.037,.104,abs(scratchP.x+.7*scratchP.y))) * smoothstep(.91,1.,coat);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.46,.507,.509),.34*heal);
      vec2 seaP = vec2(cetaceanDeck.x,cetaceanDeck.z - cetaceanEnv.z);
      float drift = cetaceanEnv.x;
      vec2 rayP = seaP*vec2(8.8,6.7) + cetaceanDeck.y*vec2(2.14,1.72);
      vec2 focusing = rayP + .89*sin(rayP.yx*1.67 + drift*vec2(1.73,-1.17));
      float lobe = sin(focusing.x+drift) + .86*sin(focusing.y-.37*drift);
      float refracted = .58*exp(-15.*lobe*lobe) + .42*pow(abs(sin(focusing.x-.7*focusing.y)),19.);
      totalEmissiveRadiance += (vec3(.014,.049,.057) + vec3(.173,.338,.318)*refracted)
        * wet * (.35 + .77*cetaceanEnv.y) * sqrt(max(diffuseColor.rgb,vec3(0.)));
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .085*(grain-.5) + .101*wet + .188*(1.-coat), .16,.72);
    `);
  };
  mat.customProgramCacheKey = () => 'gt-tursiops-skin-v1';
  return mat;
}

export function makeAnimal(root, id, seaHeight) {
  const group = new T.Group();
  group.name = id ? 'Tursiops • younger individual' : 'Tursiops • adult';
  const skin = new Surface(), eyes = new Surface(), colors = palette(id);
  body(skin, id, colors);
  face(skin, eyes, colors, -1);
  face(skin, eyes, colors, 1);
  blowhole(skin, colors);
  appendages(skin, colors, id);
  const bones = bind.map((origin, j) => {
    const b = new T.Bone();
    b.name = j <= N ? 'vertebra ' + j : (j <= N + 4 ? 'pectoral ' : 'fluke ') + j;
    b.position.copy(origin);
    group.add(b);
    return b;
  });
  group.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  const uniforms = {
    cetaceanToDeck: { value: group.matrix },
    cetaceanTangent: { value: new T.Vector4() },
    cetaceanEnv: { value: new T.Vector3() },
    cetaceanMark: { value: id },
  };
  const cornea = new T.MeshPhysicalMaterial({
    name: 'Tursiops • cornea', vertexColors: true, roughness: .088, ior: 1.384,
    clearcoat: .7, clearcoatRoughness: .053, specularIntensity: .77,
  });
  for (const [surface, material] of [[skin, wetSkin(id, uniforms)], [eyes, cornea]]) {
    const mesh = new T.SkinnedMesh(surface.geometry(), material);
    mesh.name = material.name;
    mesh.bind(skeleton, new T.Matrix4());
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0, .21), 2.12);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  root.add(group);
  return function update(pose, state) {
    const {x, y, z, t, rotation, size} = pose;
    group.position.set(x, y, z);
    group.quaternion.copy(rotation);
    group.scale.setScalar(size);
    group.updateMatrix();
    for (let j = 0; j < bones.length; ++j) {
      bones[j].position.copy(pose.bones.p[j]);
      bones[j].quaternion.copy(pose.bones.q[j]);
    }
    const sy = seaHeight(x, z, t);
    const dx = (seaHeight(x + .56, z, t) - seaHeight(x - .56, z, t)) / 1.12;
    const dz = (seaHeight(x, z + .79, t) - seaHeight(x, z - .79, t)) / 1.58;
    uniforms.cetaceanTangent.value.set(dx, -1, dz, sy - dx * x - dz * z);
    uniforms.cetaceanEnv.value.set(t, state.light ?? .4, BOAT * t);
  };
}
