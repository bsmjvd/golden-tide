// Optional desktop GL inspection. This draws the isolated FX with neutral
// occlusion masks only. No browser, shared renderer, director camera, project
// art or external data. Emits a JPEG to stdout in base64, writes no files.
// node qa/spray-view.mjs 355 chase 1152
import {spawnSync} from 'node:child_process';
import * as T from 'three';
import {simulate,edge,ramp,water,edgeHeight,vessel} from '../src/sim.mjs';
import {times} from '../src/clock.mjs';
import {makeSpray} from '../src/spray.mjs';

const f=Number(process.argv[2]??354),view=process.argv[3]??'chase',width=Number(process.argv[4]??1024);
const data=simulate(times),root=new T.Group(),spray=makeSpray(root,{...data,edge,ramp,water,edgeHeight,vessel});
const light=Number(process.env.SPRAY_LIGHT??(f>902&&f<1070?.06:.82));
const frame=data.frames[f],cars=frame.cars;
const sun=new T.Vector3(.004,.118,-1).normalize();
spray.update({f,...frame,light,night:1-light,sun,seaLevel:-22.65});
const [a,b]=cars,x=(a.x+b.x)/2,z=(a.z+b.z)/2;
const yaw=(a.yaw+b.yaw)*.5,c=Math.cos(yaw),s=Math.sin(yaw);
const w=b.wheels[3];
const views={
  chase:[[x-9*s,1.69,z-9*c],[x,.55,z],32],
  front:[[x+8*s,.46,z+8*c],[x,.61,z],31],
  quarter:[[a.x-2.95,1.12,a.z-4.2],[a.x,.31,a.z-1.61],35],
  edge:[[w.x+2.21,.39,w.z-.44],[w.x,.28,w.z],35],
  close:[[w.x+1.3,.33,w.z-.18],[w.x,.33,w.z],41],
  side:[[x+12*c,1.84,z-12*s],[x,.55,z-2],41],
  high:[[x-4,12,z-9],[x,.27,z],48],
  wash:[[15,1.83,163],[35,.14,183],38],
  hull:[[6,4.1,147],[53,1,180],28],
  ocean:[[93,8.1,153],[54,-8,179],43],
  lip:[[28,2.66,174],[52,1.64,180],31],
  top:[[37,31,166],[37,.1,179],48],
  jump:[[x+7*s,.42,z+7*c],[x,.4,z],44],
};
const [eye,target,fov]=views[view];
const camera=new T.PerspectiveCamera(fov,16/9,.035,19500);
camera.position.fromArray(eye);
camera.lookAt(...target);
camera.updateMatrixWorld();

const verts=[];
function mask(g,color,position,angle=0) {
  const pos=g.attributes.position,n=g.attributes.normal;
  const p=new T.Vector3(),v=new T.Vector3(),y=new T.Vector3(0,1,0);
  for(let i=0;i<(g.index?.count??pos.count);i++) {
    const j=g.index?.array[i]??i;
    p.fromBufferAttribute(pos,j).applyAxisAngle(y,angle);
    v.fromBufferAttribute(n,j).applyAxisAngle(y,angle);
    verts.push(p.x+position[0],p.y+position[1],p.z+position[2],v.x,v.y,v.z,...color);
  }
}
function panel(a,b,c,d,n,rgb) {
  for(const p of [a,b,c,b,d,c]) verts.push(...p,...n,...rgb);
}
const deck=[.155,.079,.034],skin=[.10,.16,.195];
for(let z=1;z<640;z+=1) {
  const e=edge(z),q=edge(z+1);
  panel([-e,0,z],[e,0,z],[-q,0,z+1],[q,0,z+1],[0,1,0],deck);
  panel([e,0,z],[e,-24,z],[q,0,z+1],[q,-24,z+1],[1,0,0],skin);
}
panel([-900,-22.65,-900],[900,-22.65,-900],[-900,-22.65,900],[900,-22.65,900],[0,1,0],[.016,.062,.096]);
if(!process.env.SPRAY_SOLO) cars.forEach((car,i)=>{
  const color=i?[.142,.04,.252]:[.88,.43,.063];
  mask(new T.BoxGeometry(1.92,.54,4.61),color,[car.x,.426+car.y,car.z],car.yaw);
  mask(new T.BoxGeometry(1.57,.49,2.38),[.032,.047,.065],[car.x,.934+car.y,car.z],car.yaw);
  for(const [j,w] of car.wheels.entries()) {
    const r=j<2?.335:.355;
    mask(new T.CylinderGeometry(r,r,.32,38).rotateZ(Math.PI/2),[.015,.018,.021],[w.x,w.y,w.z],car.yaw+w.steer);
  }
});
const pack=arr=>Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength).toString('base64');
const uniforms=root.children[0].material.uniforms;
const input={
  width,light,view:camera.matrixWorldInverse.elements,projection:camera.projectionMatrix.elements,eye,
  sun:sun.toArray(),carA:uniforms.carA.value.toArray(),carB:uniforms.carB.value.toArray(),
  braking:uniforms.braking.value.toArray(),cells:pack(uniforms.cells.value.image.data),
  verts:pack(new Float32Array(verts)),exposure:Number(process.env.SPRAY_EXPOSURE??1),
  meshes:root.children.filter(m=>m.visible).map(m=>{
    const g=m.geometry,inst=g.isInstancedBufferGeometry;
    const rows=inst?g.instanceCount:g.attributes.position.data.updateRanges[0].count/12;
    const columns=inst?g.index.count:g.drawRange.count;
    return {vs:m.material.vertexShader,fs:m.material.fragmentShader,
      rows,inst:!!inst,ix:pack(g.index.array.subarray(0,columns)),
      data:pack((inst?g.attributes.origin:g.attributes.position).data.array.subarray(0,rows*12)),
      positions:inst?pack(g.attributes.position.array):null};
  })
};

const python=String.raw`
import sys,json,base64,io
import numpy as np
import moderngl as gl
from PIL import Image
doc=json.load(sys.stdin)
decode=base64.b64decode
c=gl.create_standalone_context()
w=doc['width'];h=round(w*9/16)
target=c.simple_framebuffer((w,h),components=4,dtype='f2',samples=4)
target.use()
target.clear(.115,.213,.32,1)
c.enable(gl.DEPTH_TEST)
c.depth_func='<='
vs="""#version 330
#define varying out
#define attribute in
#define texture2D texture
uniform mat4 modelMatrix,viewMatrix,projectionMatrix,modelViewMatrix;
uniform vec3 cameraPosition;
in vec3 position;
in vec3 normal;
in vec2 uv;
"""
fs="""#version 330
#define varying in
#define texture2D texture
out vec4 fragColor;
#define gl_FragColor fragColor
"""
def uniforms(p):
    values=dict(viewMatrix=doc['view'],modelViewMatrix=doc['view'],modelMatrix=np.eye(4).flatten(),
      projectionMatrix=doc['projection'],cameraPosition=doc['eye'],daylight=doc['light'],sunDir=doc['sun'],
      carA=doc['carA'],carB=doc['carB'],braking=doc['braking'])
    for name,data in values.items():
        if name in p:p[name].write(np.array(data,dtype='f4').tobytes())
mask=c.program(vertex_shader=vs+"""
in vec3 rgb;
out vec3 col;
out vec3 pos;
out vec3 n;
void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
             pos=position;col=rgb;n=normal; }
""",fragment_shader=fs+"""
in vec3 col,pos,n;
uniform float daylight;
uniform vec3 sunDir;
void main(){
  float key=daylight*max(0.,dot(sunDir,n));
  float seam=(abs(pos.y)<.001)?smoothstep(.456,.5,abs(fract(pos.x*4.32)-.5)):0.;
  vec3 ambient=mix(vec3(.101,.168,.266),vec3(.66,.7,.77),daylight);
  fragColor=vec4(col*(ambient*(.61+.4*n.y)+key*vec3(1.,.62,.31))*(1.-.35*seam),1.);
}
""")
uniforms(mask)
c.vertex_array(mask,[(c.buffer(decode(doc['verts'])),'3f 3f 3f','position','normal','rgb')]).render()
c.enable(gl.BLEND)
c.blend_func=gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA
target.depth_mask=False
tex=c.texture((256,256),4,decode(doc['cells']))
tex.build_mipmaps()
tex.filter=gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR
tex.use(0)
for m in doc['meshes']:
    p=c.program(vertex_shader=vs+m['vs'],fragment_shader=fs+m['fs'])
    uniforms(p)
    idx=c.buffer(decode(m['ix']));data=c.buffer(decode(m['data']))
    if m['inst']:
        layout=[(c.buffer(decode(m['positions'])),'3f','position'),(data,'4f 4f 4f /i','origin','tip','params')]
    else:
        layout=[(data,'3f 3f 2f 4f','position','normal','uv','liquid')]
    va=c.vertex_array(p,layout,index_buffer=idx,index_element_size=2)
    va.render(instances=m['rows'] if m['inst'] else 1)
out=c.simple_framebuffer((w,h),components=4,dtype='f2')
c.copy_framebuffer(out,target)
rgb=np.frombuffer(out.read(components=3,dtype='f4'),np.float32).reshape(h,w,3)[::-1]
rgb=np.maximum(0,rgb*doc['exposure'])
rgb=rgb*(rgb*2.51+.03)/(rgb*(2.43*rgb+.59)+.14)
image=Image.fromarray(np.uint8(np.clip(rgb,0.,1.)**(1/2.2)*255))
data=io.BytesIO()
image.save(data,format='JPEG',quality=95,subsampling=0)
sys.stdout.buffer.write(base64.b64encode(data.getvalue()))
`;
const out=spawnSync('python',['-c',python],{input:JSON.stringify(input),maxBuffer:64*1024*1024});
if(out.status!==0) throw new Error(String(out.stderr??out.error));
process.stdout.write(out.stdout);
