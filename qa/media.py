import subprocess as sp,json,numpy as np
from scipy import signal
from PIL import Image
src=np.fromfile('work/reference.f32',dtype='<f4')
for ext in ('mp4','webm'):
 name='work/test.'+ext
 def probe(what):
  return json.loads(sp.check_output(['ffprobe','-v','error','-show_entries',what,'-of','json',name]))
 meta=probe('stream=codec_name,width,height,channels,r_frame_rate,sample_rate,duration,nb_frames,pix_fmt,start_time,color_range,color_space,field_order:format=duration')
 print(ext,meta)
 frames=probe('packet=codec_type,pts_time,duration_time')['packets']
 for kind in ['video','audio']:
  ts=[(float(p['pts_time']),p.get('duration_time')) for p in frames if p['codec_type']==kind];print(kind,len(ts),ts[:3],ts[-2:])
 a=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',name,'-vn','-filter:a','pan=mono|c0=c0','-ar','48000','-f','f32le','-']),dtype='<f4')
 z=signal.correlate(a,src,mode='full');n=z.argmax()-(len(src)-1)
 print('sample no.',len(a),'lag',n,'rho',z.max()/np.linalg.norm(src)/np.linalg.norm(a),'peak',np.max(abs(a)))
 sp.run(['ffmpeg','-v','error','-y','-i',name,'-vf','select=eq(n\\,5)+eq(n\\,6),scale=960:540','-fps_mode','passthrough','-frames:v','2','work/'+ext+'-%d.png'],check=True)
