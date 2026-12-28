"""Check the 24-frame samples from qa/encode.mjs 135 24 --stream."""
from PIL import Image
import subprocess as sp, json, numpy as np
from scipy import signal
def run(*args):
    return sp.check_output(args)
baseline=np.asarray(Image.open('work/k142.png').convert('RGB').resize((640,360),Image.Resampling.LANCZOS),dtype=float)
ref=np.fromfile('work/reference.f32',dtype='<f4')
assert len(ref)==24*800
assert Image.open('work/capture.png').size==(3840,2160)
for ext in ('mp4','webm'):
    name='work/test.'+ext
    info=json.loads(run('ffprobe','-v','error','-show_entries','stream=codec_name,width,height,sample_rate,channels,r_frame_rate,field_order,color_space:format=duration:packet=codec_type,pts_time','-of','json',name))
    v,a=info['streams']
    assert (v['width'],v['height'],v['r_frame_rate'])==(3840,2160,'60/1')
    assert v.get('field_order','progressive')=='progressive'
    assert v['color_space']=='bt709' and a['sample_rate']=='48000' and a['channels']==2
    assert abs(float(info['format']['duration'])-.4)<1e-6
    ts=np.array([float(x['pts_time']) for x in info['packets'] if x['codec_type']=='video'])
    assert len(ts)==24 and (np.diff(ts)>0).all()
    err=np.max(np.abs(ts-np.arange(24)/60.))
    assert err<=.00051
    a0=np.frombuffer(run('ffmpeg','-v','error','-i',name,'-vn','-ar','48000','-f','f32le','-'),dtype='<f4').reshape(-1,2)
    assert a0.shape==(len(ref),2) and np.max(np.abs(a0))<1. and np.std(a0[:,0]-a0[:,1])>.001
    corr=signal.correlate(a0[:,0],ref,mode='full')
    lag=int(corr.argmax())-len(ref)+1
    assert lag==0
    frames=np.frombuffer(run('ffmpeg','-v','error','-i',name,'-an','-vf','scale=640:360:flags=lanczos','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-'),dtype='uint8').reshape(-1,360,640,3)
    assert len(frames)==24 and len({f.tobytes() for f in frames})==24
    delta=np.mean(abs(np.diff(frames.astype(float),axis=0)),axis=(1,2,3))
    assert int(delta.argmax())==6
    img=frames[7]
    mae=np.mean(np.abs(baseline-img))
    assert mae<6 and mae*5<min(np.mean(abs(baseline-q)) for q in [img[::-1],img[:,::-1]])
    print(ext,'24 distinct frames, cut 141/142, max timestamp residual %.4f ms, RGB MAE %.3f/255, lag %d samples, %d stereo pairs'%(1000*err,mae,lag,len(a0)))
