// Node-only orthographic geometry inspection. Stdout is a base64 PNG, with
// simple diagnostic lighting, independent of the ocean and browser shaders.
import * as T from 'three';
import { deflateSync } from 'node:zlib';
import { swimmer } from '../src/breach-motion.mjs';
import { makeAnimal } from '../src/breach-skin.mjs';
import { times } from '../src/clock.mjs';

const [f = 1056, id = 0, x = 1, y = .32, z = -.29, gate = 3.75, ax = 0, ay = 0,
  az = .24, width = 1280, height = 625, local = 0] = process.argv.slice(2).map(Number);
const scene = new T.Group(), sea = () => -21.35;
const pose = swimmer(id, sea, times).pose(times[f]);
makeAnimal(scene, id, sea)(pose, { light: .6 });
scene.updateMatrixWorld(true);
const vec = (...a) => new T.Vector3(...a);
const target = vec(ax, ay, az), normal = vec(x, y, z).normalize();
const right = vec(0, 1, 0).cross(normal).normalize(), up = normal.clone().cross(right).normalize();
const light = vec(-.48, .85, .35).normalize();
const size = width * height, scale = width / gate;
const depth = new Float32Array(size).fill(-1e5);
const rgba = Buffer.alloc(size * 4);
const k = new T.Vector3(), n = new T.Vector3(), s = new T.Vector3();
const val = v => Math.max(0, Math.min(255, Math.round(255 * v ** (1 / 2.2))));
for (let j = 0; j < size; ++j) {
  const t = Math.floor(j / width) / height;
  rgba[j * 4] = 31 - 22 * t;
  rgba[j * 4 + 1] = 58 - 32 * t;
  rgba[j * 4 + 2] = 70 - 30 * t;
  rgba[j * 4 + 3] = 255;
}
scene.traverse(mesh => {
  if (!mesh.isSkinnedMesh) return;
  const { geometry: g } = mesh;
  const { position, normal: norms, skinIndex: idx, skinWeight: weights, color } = g.attributes;
  const eyes = mesh.material.name.includes('cornea');
  const v = [];
  for (let i = 0; i < position.count; ++i) {
    mesh.getVertexPosition(i, s);
    n.setScalar(0);
    for (let j = 0; j < 4; ++j) {
      const w = weights.array[4 * i + j];
      if (w) n.addScaledVector(k.fromBufferAttribute(norms, i).applyQuaternion(pose.bones.q[idx.array[4 * i + j]]), w);
    }
    if (!local) { s.applyQuaternion(pose.rotation); n.applyQuaternion(pose.rotation); }
    s.sub(target);
    v.push([width * .5 + scale * right.dot(s), height * .5 - scale * up.dot(s), normal.dot(s),
      right.dot(n), up.dot(n), normal.dot(n), color.getX(i), color.getY(i), color.getZ(i)]);
  }
  for (let j = 0; j < g.index.count; j += 3) {
    const a = v[g.index.array[j]], b = v[g.index.array[j + 1]], c = v[g.index.array[j + 2]];
    const dx = b[0] - a[0], dy = b[1] - a[1], ex = c[0] - a[0], ey = c[1] - a[1];
    const det = dx * ey - ex * dy;
    if (det > -1e-9) continue;
    const left = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    const top = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
    const rightX = Math.min(width - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const bottom = Math.min(height - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    for (let py = top; py <= bottom; ++py) for (let px = left; px <= rightX; ++px) {
      const u = ((px - a[0]) * ey - (py - a[1]) * ex) / det;
      const w = (dx * (py - a[1]) - dy * (px - a[0])) / det;
      const t = 1 - u - w;
      if (t < 0 || w < 0 || u < 0) continue;
      const off = px + width * py;
      const interp = q => t * a[q] + u * b[q] + w * c[q];
      const z = interp(2);
      if (depth[off] >= z) continue;
      depth[off] = z;
      n.set(interp(3), interp(4), interp(5)).normalize();
      const illum = .31 + .21 * (1 + n.y) + .64 * Math.max(0, n.dot(light));
      const glint = Math.max(0, 2 * n.z * n.dot(light) - light.z);
      const sheen = (eyes ? .72 : .38) * glint ** (eyes ? 380 : 95)
        + .03 * Math.max(0, n.y + .35) ** 2 + .2 * (1 - Math.max(0, n.z)) ** 4;
      for (let m = 0; m < 3; ++m) rgba[off * 4 + m] = val(interp(6 + m) * illum + sheen);
    }
  }
});
function number(v) {
  const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); return b;
}
function chunk(type, data) {
  const block = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const b of block) {
    crc ^= b;
    for (let j = 0; j < 8; ++j) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return Buffer.concat([number(data.length), block, number(~crc)]);
}
const scan = Buffer.alloc(height * (4 * width + 1));
for (let row = 0; row < height; ++row) rgba.copy(scan, row * (4 * width + 1) + 1, row * width * 4, (row + 1) * width * 4);
const bytes = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',Buffer.concat([number(width), number(height), Buffer.from([8,6,0,0,0])])),
  chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
process.stdout.write(bytes.toString('base64'));
