// Cabin fabrication tools. Dimensions in metres. Each finish has just one fixed
// and one articulated draw, including all of the different thread/paint colours.
import * as T from 'three';

export const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const TAU = 2 * Math.PI, D = .355, sides = [-1, 1];
export const clamp = T.MathUtils.clamp;
export const mix = (a, b, u) => a + (b - a) * u;
export const spow = (x, n) => Math.sign(x) * Math.abs(x) ** n;
export const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const vec = p => p.isVector3 ? p : V(...p);
const quat = q => q.isQuaternion ? q : new T.Quaternion().setFromEuler(new T.Euler(...q));
const one = V(1, 1, 1);

// Non-colour normal data. Both patterns are periodic over the same physical
// repeat so that a change of upholstery doesn't change the apparent scale.
let surfaceMaps;
function textiles() {
  if (surfaceMaps) return surfaceMaps;
  const n = 128;
  function bake(sample) {
    const h = new Float32Array(n * n), rgba = new Uint8Array(4 * n * n);
    let seed = 117;
    const noise = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296) - .5;
    for (let j = 0; j < n; ++j) for (let i = 0; i < n; ++i) h[i + j * n] = sample(i, j, noise());
    const read = (i, j) => h[((i+n)%n) + ((j+n)%n) * n];
    for (let j = 0; j < n; ++j) for (let i = 0; i < n; ++i) {
      const a = read(i-1, j) - read(i+1, j), b = read(i, j-1) - read(i, j+1);
      const s = 127 / Math.hypot(a, b, 1), k = (i+j*n)*4;
      rgba[k] = 128+a*s; rgba[k+1] = 128+b*s; rgba[k+2] = 128+s; rgba[k+3] = 255;
    }
    const map = new T.DataTexture(rgba, n, n);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.minFilter = T.LinearMipMapLinearFilter; map.magFilter = T.LinearFilter;
    map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
    return map;
  }
  return surfaceMaps = {
    nap: bake((i,j,n) => .26*n + .035*Math.sin((i+j*2)*TAU/5.12)),
    twill: bake((i,j,n) => {
      const x = (i+j)/8, y = (i-j)/8;
      const weft = ((Math.floor(x)-Math.floor(y)) & 3) < 2;
      return .024*n + .23 * Math.cos((weft ? x : y)*TAU) + .055*Math.cos((weft ? y : x)*TAU*.5);
    }),
    perforated: bake((i,j,n) => .13*n - .82*Math.exp(-.29*(((i+((j>>4)&1)*8)%16-8)**2+(j%16-8)**2))),
    webbing: bake((i,j,n) => .11*n + .1*Math.cos(i*TAU/3.2 + .55*Math.cos(j*TAU/4)) + .056*Math.sin(j*TAU/8))
  };
}

export function finishes(index) {
  const violet = index === 1, maps = textiles();
  const common = {vertexColors:true, side:T.DoubleSide};
  function finish(name, roughness, metalness = 0, normalMap = null, coat = 0) {
    const options = {name, ...common, metalness, roughness, normalMap};
    const material = coat > 0 ?
      new T.MeshPhysicalMaterial({...options, clearcoat:coat, clearcoatRoughness:.14}) :
      new T.MeshStandardMaterial(options);
    return color => ({material, color:new T.Color(color)});
  }
  const skin = finish('Cabin / suede', .81, .015, maps.nap);
  const leather = finish('Cabin / saddle', .49, .06, maps.nap);
  const pad = finish('Cabin / perforated nappa', .54, .03, maps.perforated);
  const cloth = finish('Cabin / woven aramid', .68, .035, maps.webbing);
  const dark = finish('Cabin / elastomer', .57);
  const carbon = finish('Cabin / twill composite', .31, .32, maps.twill, .19);
  const alloy = finish('Cabin / milled alloy', .255, .79);
  const gloss = finish('Cabin / lacquer', .211, .38, null, .64);
  const mirror = finish('Cabin / optical coat', .087, .91, null, .33);
  const unlit = new T.MeshBasicMaterial({...common, name:'Cabin / dial backlights'});
  const lit = (h, value = 1) => ({material:unlit, color:new T.Color(h).multiplyScalar(value)});
  return {
    violet, skin, leather, pad, cloth, carbon, dark, alloy, gloss, mirror, lit,
    shadow:dark(0x090b11), rubber:dark(0x15181f), suede:skin(violet ? 0x241e2c : 0x25262b),
    hide:leather(violet ? 0x412638 : 0x21242b), insert:pad(violet ? 0x683d50 : 0x303138),
    weave:carbon(violet ? 0x2b213b : 0x222731), silver:alloy(violet ? 0xe8e0d0 : 0xbec6ca),
    steel:alloy(0x616978), gun:alloy(0x34373f), trim:alloy(violet ? 0xe0b27d : 0xeeb74a),
    edge:cloth(violet ? 0xe3bd90 : 0xffb629), pearl:cloth(0xe2e5e8),
    backlight:lit(violet ? 0xffba64 : 0xffae31, 2.25), ice:lit(0xe0f4ff, 1.85),
    mark:gloss(violet ? 0x7c2aa0 : 0xffb817), red:gloss(0xe32215),
    suit:cloth(violet ? 0x54257e : 0x222631), suitDark:cloth(violet ? 0x231737 : 0x15161b),
    accent:cloth(violet ? 0xa866d2 : 0xffb315), band:cloth(violet ? 0xe3d8bd : 0xe89b1b),
    belt:cloth(violet ? 0x24202b : 0x333337)
  };
}

// Catmull-Rom splines are only used to shape parts at construction time.
export function path(points, closed = false) {
  const p = points.map(vec);
  if (p.length === 2) return u => p[0].clone().lerp(p[1], u);
  const line = new T.CatmullRomCurve3(p, closed);
  return u => line.getPoint(u);
}
export function profile(rows, t) {
  let i = 1;
  while (i < rows.length - 1 && t > rows[i][0]) ++i;
  const r = rows[i-1], s = rows[i], a = clamp((t-r[0])/(s[0]-r[0]), 0, 1);
  return r.map((v, j) => mix(v, s[j], a));
}

// Curves, padded surfaces and hardware all use the same indexed grid builder.
// The skin callback can blend adjacent joints across a continuous textile panel.
class Part {
  constructor(job, matrix = new T.Matrix4(), skin = null) {
    this.job = job; this.matrix = matrix; this.skin = skin;
  }
  at(p, q = [0,0,0], scale = one) {
    const m = new T.Matrix4().compose(vec(p), quat(q), vec(scale));
    return new Part(this.job, this.matrix.clone().multiply(m), this.skin);
  }
  bone(bone) {
    return new Part(this.job, this.matrix, typeof bone === 'function' ? bone : bone.userData.cabinJoint);
  }
  grid(ink, nu, nv, fn, {wrap=false, loop=false, uv=null, tone=null, normal=null} = {}) {
    const bank = this.skin === null ? this.job.rigid : this.job.flex;
    let geo = bank.get(ink.material);
    if (!geo) {
      geo = {p:[], n:[], c:[], uv:[], ix:[], j:[], w:[]};
      bank.set(ink.material, geo);
    }
    const offset = geo.p.length/3, stride = nu+1, points = [];
    const up = V(), across = V(), temp = V();
    for(let j=0; j<=nv; ++j) for(let i=0; i<=nu; ++i) {
      const u = i/nu, v = j/nv, p = vec(fn(u,v,i,j));
      const c = tone ? tone(u,v,p,ink.color) : ink.color;
      geo.c.push(c.r, c.g, c.b);
      if (uv) {
        const mapUV = typeof uv === 'function' ? uv(u,v,p) : [u*uv[0], v*uv[1]];
        geo.uv.push(mapUV[0], mapUV[1]);
      } else geo.uv.push(u, v);
      p.applyMatrix4(this.matrix);
      points.push(p); geo.p.push(p.x,p.y,p.z);
      if (this.skin !== null) {
        const joint = typeof this.skin === 'function' ? this.skin(p) : this.skin;
        if (Array.isArray(joint)) {
          geo.j.push(joint[0].userData.cabinJoint, joint[1].userData.cabinJoint, 0, 0);
          geo.w.push(1-joint[2], joint[2], 0, 0);
        } else {
          geo.j.push(joint, 0, 0, 0); geo.w.push(1, 0, 0, 0);
        }
      }
      if (i<nu && j<nv) {
        const k = offset+i+j*stride;
        geo.ix.push(k,k+1,k+stride, k+stride,k+1,k+stride+1);
      }
    }
    for(let j=0; j<=nv; ++j) for(let i=0; i<=nu; ++i) {
      const k = j*stride+i;
      if (normal) {
        temp.copy(vec(normal(i/nu,j/nv,i,j))).transformDirection(this.matrix);
      } else {
        const a = (i>0 ? i-1 : wrap ? nu-1 : 0), b = (i<nu ? i+1 : wrap ? 1 : nu);
        const l = (j>0 ? j-1 : loop ? nv-1 : 0), h = (j<nv ? j+1 : loop ? 1 : nv);
        across.subVectors(points[b+j*stride], points[a+j*stride]);
        up.subVectors(points[i+h*stride], points[i+l*stride]);
        if (across.lengthSq()<1e-21) {
          const next = j===nv ? l : h;
          across.subVectors(points[b+next*stride], points[a+next*stride]);
        }
        if (up.lengthSq()<1e-21) {
          const next = i===nu ? a : b;
          up.subVectors(points[next+h*stride], points[next+l*stride]);
        }
        temp.crossVectors(across,up).normalize();
        if (!temp.lengthSq()) temp.copy(Y);
      }
      geo.n.push(temp.x, temp.y, temp.z);
    }
  }
  blob(ink, pos, r, sides = 16, rings = 10, e = 1) {
    const [x,y,z] = pos;
    this.grid(ink, sides, rings, (u,v) => {
      const b=(v-.5)*Math.PI, w=spow(Math.cos(b),e);
      return [x+r[0]*w*spow(Math.sin(TAU*u),e), y+r[1]*spow(Math.sin(b),e),
              z+r[2]*w*spow(Math.cos(TAU*u),e)];
    }, {wrap:true, uv:[180*Math.min(r[0],r[2]),100*r[1]]});
  }
  // Radiused rectangular section with a small edge roll along the Z axis.
  box(ink, pos, size, radius = 0, res = 3, bevel = 0) {
    const [x,y,z] = pos, w=size[0]/2, h=size[1]/2, d=size[2]/2;
    const r = Math.min(radius,w*.999,h*.999), b = Math.min(r*.96,bevel,d*.99);
    const outline = [];
    for (let k=0; k<4; ++k) {
      const x0 = (k===0 || k===3 ? 1 : -1)*(w-r), y0 = (k<2 ? 1 : -1)*(h-r);
      for(let j=0; j<=(r ? res : 0); ++j) {
        const a = Math.PI/2*(k+j/res);
        outline.push([x0,y0,Math.cos(a),Math.sin(a)]);
      }
    }
    outline.push(outline[0]);
    const n = outline.length-1;
    const rect = (i,s,t) => {
      const [a,c,u,v] = outline[i];
      return [x+a+u*s, y+c+v*s, z+t];
    };
    const rows = b ? [[r-b,-d],[r-b*.293,-d+b*.293],[r,-d+b],[r,d-b],[r-b*.293,d-b*.293],[r-b,d]] : [[r,-d],[r,d]];
    this.grid(ink,n,rows.length-1,(u,v,i,j) => rect(i,...rows[j]),{wrap:true,uv:[(w+h)*115,d*60]});
    for (const s of sides) {
      this.grid(ink,n,1, (u,v,i) => v===0 ? [x,y,z+s*d] : rect(i,r-b,s*d),
        {normal:()=>[0,0,-1],uv:(u,v,p)=>[p.x*30,p.y*30]});
    }
  }
  // A turned part. Profile rows contain [axial Z, radial distance].
  lathe(ink, pos, rows, n = 24, aspect = 1) {
    const [x,y,z] = pos;
    this.grid(ink,n,rows.length-1,(u,v,i,j) => {
      const [d,r] = rows[j];
      return [x+r*Math.sin(u*TAU),y+r*aspect*Math.cos(u*TAU),z+d];
    }, {wrap:true});
  }
  disk(ink, pos, radius, depth, n = 24, aspect = 1) {
    const d=depth*.5, b=Math.min(.0018,d*.6,radius*.17);
    this.lathe(ink,pos,[[-d,0],[-d,radius-b],[-d+b,radius],[d-b,radius],[d,radius-b],[d,0]],n,aspect);
  }
  torus(ink, pos, r, thickness, n=32, res=7, aspect=1) {
    const [x,y,z] = pos;
    this.grid(ink,res,n,(u,v) => {
      const a = v*TAU, b = u*TAU, rr = r + thickness*Math.cos(b);
      return [x+Math.sin(a)*rr,y+Math.cos(a)*rr*aspect,z+thickness*Math.sin(b)];
    },{wrap:true,loop:true,uv:[thickness*190,r*190]});
  }
  // Sweep a filament using transported rather than Frenet normals, so a seam
  // remains continuous on straight runs and across changes of curvature.
  tube(ink, points, radius, steps = 12, n = 7, {closed=false, axis=null, aspect=1} = {}) {
    const sample = typeof points === 'function' ? points : path(points,closed);
    const center = [], right = [], up = [], arc = [0];
    for(let i=0; i<=steps; ++i) center.push(vec(sample(i/steps)));
    let basis = axis && vec(axis).clone();
    for(let i=0; i<=steps; ++i) {
      const lo = i ? i-1 : closed ? steps-1 : 0, hi = i<steps ? i+1 : closed ? 1 : steps;
      const tangent = V().subVectors(center[hi],center[lo]).normalize();
      if (!basis || Math.abs(tangent.dot(basis))>.997) basis = (Math.abs(tangent.y)<.9 ? Y : Z).clone();
      const vertical = V().crossVectors(tangent,basis).normalize();
      basis = V().crossVectors(vertical,tangent).normalize();
      up.push(vertical); right.push(basis);
      if (i) arc.push(arc[i-1]+center[i].distanceTo(center[i-1]));
    }
    if (closed) { up[steps]=up[0]; right[steps]=right[0]; }
    const r = typeof radius === 'function' ? radius : () => radius;
    this.grid(ink,n,steps,(u,v,i,j) => center[j].clone()
      .addScaledVector(right[j],r(v)*Math.cos(u*TAU))
      .addScaledVector(up[j],r(v)*aspect*Math.sin(u*TAU)),
      {wrap:true,loop:closed,uv:(u,v)=>[u*190*r(v),v*arc[steps]*30]});
  }
  seam(ink, points, radius = .0013, n=22) {
    this.tube(ink,points,radius,n,5);
  }
  stitch(ink, points, count, r = .00065, duty=.62) {
    const sample = typeof points === 'function' ? points : path(points);
    for(let i=0; i<count; ++i) this.tube(ink,[sample(i/count),sample((i+duty)/count)],r,1,4);
  }
  pin(ink, p, radius, from, to, n=10) {
    this.at(p,new T.Quaternion().setFromUnitVectors(Z,vec(to).clone().sub(vec(from)).normalize()))
      .disk(ink,[0,0,0],radius,vec(to).distanceTo(vec(from)),n);
  }
}

export function fabrication(parent,index) {
  const root = new T.Group();
  root.name = index ? 'Utopia / cabin' : 'Jesko / cabin';
  parent.add(root);
  const job = {rigid:new Map(), flex:new Map()};
  const bones = [];
  function joint(name) {
    const bone = new T.Bone();
    bone.name = name; bone.userData.cabinJoint = bones.length;
    bones.push(bone); root.add(bone); return bone;
  }
  function finish() {
    const skeleton = new T.Skeleton(bones, bones.map(()=>new T.Matrix4()));
    for (const bank of [job.rigid,job.flex]) {
      for (const [material,data] of bank) {
        const geo = new T.BufferGeometry();
        const attr = (key,src,n) => geo.setAttribute(key, new T.Float32BufferAttribute(src,n));
        attr('position',data.p,3); attr('normal',data.n,3); attr('uv',data.uv,2); attr('color',data.c,3);
        geo.setIndex(data.ix);
        let obj;
        if (bank===job.flex) {
          geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(data.j,4)); attr('skinWeight',data.w,4);
          obj = new T.SkinnedMesh(geo,material);
          obj.bind(skeleton,new T.Matrix4());
          // Conservative local envelope for all poses, including full lock.
          obj.boundingSphere = new T.Sphere(V(.30,.61,.064),1.005);
          obj.boundingBox = new T.Box3(V(-.15,.155,-.69),V(.742,1.13,.94));
        } else obj = new T.Mesh(geo,material);
        obj.name = material.name + (bank===job.flex ? ' / articulated' : ' / fixed');
        obj.receiveShadow = true; root.add(obj);
      }
      bank.clear();
    }
  }
  return {root, part:new Part(job), joint, finish, m:finishes(index)};
}
