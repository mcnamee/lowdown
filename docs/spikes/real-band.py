import numpy as np,subprocess,json,os,sys,functools
R=44100;B='/home/user/sfzinstruments/karoryfer.black-and-blue-basses/Samples/';V='/home/user/sfzinstruments/virtuosity_drums/Samples/'
N='c db d eb e f gb g ab a bb b'.split()
def raw(f):
    assert os.path.exists(f),f
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','1','-ar',str(R),'-'],capture_output=True).stdout,np.float32).astype(float)
def filt(x,lo=0,hi=1e9,soft=.25):
    n=len(x)+R//10;X=np.fft.rfft(x,n);f=np.fft.rfftfreq(n,1/R)+1e-6
    g=1/np.sqrt(1+(lo/f)**4)/np.sqrt(1+(f/hi)**4);return np.fft.irfft(X*g,n)[:len(x)]
def f0(x):
    x=x[int(.25*R):int(.75*R)];x=x-x.mean();n=1<<17;c=np.fft.irfft(abs(np.fft.rfft(x,n))**2)[:R//30];lo=R//260;m=c[lo:].max()
    k=next(i for i in range(lo,len(c)-1) if c[i]>.9*m and c[i]>=c[i-1] and c[i]>=c[i+1]);a,b,d=c[k-1:k+2];return R/(k+.5*(a-d)/(a-2*b+d))
def onset(x): return max(0,int(np.argmax(abs(x)>.15*abs(x).max()))-int(.004*R))
@functools.lru_cache(None)
def note(kind,m,rr):
    n=f'{N[m%12]}{m//12}'
    f={'fingers':f'darkblack/reg/darkblack_{n}_mf_rr{rr}.wav','pick':f'babyblue/reg/babyblue_{n}_f_rr{rr}.wav','ghost':f'darkblack/ghost/darkblack_{n}_ghost_f_rr1.wav'}[kind]
    x=raw(B+f);x=x[onset(x):]
    if kind!='ghost':
        r=440*2**((m-69)/12)/f0(x);x=np.interp(np.arange(int(len(x)/r)-2)*r,np.arange(len(x)),x);x=x/np.sqrt((x[:R//2]**2).mean())*.11
    else: x=x/abs(x).max()*.3
    return x
def fade(n,a,b): # samples in, out
    e=np.ones(n);e[:a]=np.linspace(0,1,a);e[-b:]*=np.linspace(1,0,b)**2;return e
def bass(o,at,n,st,kind,rr):
    if n['muted']:
        x=note('ghost',n['midi'],1)[:int(.09*R)];put(o,at,x*fade(len(x),20,int(.05*R)));return
    sl=[m for m in n['moves'] if m['how']=='slide'];ham=[m for m in n['moves'] if m['how']=='hammer']
    end=n['length']*st*.97;cur=n['midi'];t0=0;parts=[(0,cur,sl,0)]
    for h in ham:parts.append((h['after']*st,h['midi'],[],1))
    for i,(t,m,sls,isham) in enumerate(parts):
        stop=parts[i+1][0]+.006 if i+1<len(parts) else end+.045
        L=int((stop-t)*R);x=note(kind,m,rr);tt=np.arange(L)/R;semi=np.zeros(L)
        for s in sls:
            a=s['after']*st;d=min(.07,a*.6);prev=semi[0] if not len(semi) else semi.max() if semi.max()>0 else 0
            semi=np.where(tt>a-d,np.clip((tt-(a-d))/d,0,1)*(s['midi']-m),semi)
        pos=np.cumsum(2**(semi/12))+(int(.03*R) if isham else 0);y=np.interp(pos,np.arange(len(x)),x)
        y*=fade(L,int(.004*R) if isham else 30,int(.006*R) if i+1<len(parts) else int(.05*R));put(o,at+t,y*(.85 if isham else 1))
def put(o,at,x,g=1):
    i=int(at*R);x=x[:max(0,len(o)-i)];o[i:i+len(x)]+=x*g
@functools.lru_cache(None)
def drum(d,rr):
    r=1+rr%2
    if d=='kick': p=[('kickmic',f'kick/kickmic_kick_snoff_vl4_rr{r}',1),('oh',f'kick/oh_kick_snoff_vl4_rr{r}',.5),('mid',f'kick/mid_kick_snoff_vl4_rr{r}',.5)];L=.35;pk=.6
    if d in('snare','ghost'):
        v=(28,32)[rr%2] if d=='snare' else (4,6)[rr%2];p=[('snaremic',f'snare/snaremic_snare_center_vl{v}',1),('oh',f'snare/oh_snare_center_vl{v}',.7),('mid',f'snare/mid_snare_center_vl{v}',.4)];L=.45;pk=.55 if d=='snare' else .08
    if d in('hat','hatsoft','open'):
        k='open' if d=='open' else 'closed';v=2 if d=='hatsoft' else 3;p=[('oh',f'hh/oh_hh_{k}_vl{v}_rr{1+rr%3}',1),('mid',f'hh/mid_hh_{k}_vl{v}_rr{1+rr%3}',.5)];L=.5 if d=='open' else .25;pk={'hat':.17,'hatsoft':.09,'open':.18}[d]
    xs=[raw(f'{V}{m}/{f}.flac')*g for m,f,g in p];n=min(map(len,xs));x=sum(q[:n] for q in xs);x=x[onset(x):][:int(L*R)]
    if d in('hat','hatsoft','open'): x=filt(x,300)
    return x/abs(x).max()*pk*fade(len(x),10,int(L*R*.5))
def render(l,kind):
    st=15/l['tempo'];sw=l.get('swing',50)/50-1;T=lambda s:(s+(sw if int(s)%2 else 0))*st
    z=.1+16*st;W=128;tot=z+W*st+2.2;o=np.zeros(int(tot*R));d=np.zeros_like(o);[put(d,.1+q*4*st,drum('hat',q),1.3) for q in range(4)];c=dict(h=0,s=0,k=0,b=0)
    for r in range(8//l['bars']):
        for k,D in enumerate(l['drums']):
            for name,row in D.items():
                for s,ch in enumerate(row):
                    if ch in'. ':continue
                    n={'kick':'kick','snare':'ghost' if ch in'og' else 'snare','ghost':'ghost','open':'open','hat':'open' if ch in'oO' else 'hat' if s%4==0 else 'hatsoft' if s%2 else 'hat'}[name]
                    c['h']+=1;put(d,z+T((r*l['bars']+k)*16+s),drum(n,c['h']))
        for n in l['notes']:
            s=(r*l['bars']*16)+n['slot'];c['b']+=1;bass(o,z+T(s)+l.get('late',0)/1000,n,st,kind,1+c['b']%2)
    e=z+W*st;put(d,e,drum('kick',0));f=l['notes'][0];bass(o,e,dict(midi=f['midi'],length=1.4/st,moves=[],muted=False),st,kind,1)
    o=filt(o,40);mid=filt(o,250,3500);dr=2.2 if kind=='fingers' else 1.4;o=o*.8+dr*.12*np.tanh(mid*9)          # adds the overtones a phone speaker can play
    env=np.sqrt(filt(o**2,0,12).clip(1e-7));o*=np.minimum(1,(.13/env))**.45                                      # evens out the level
    x=o*1.5+d*.8;return np.tanh(x*1.05/ max(1,abs(x).max()/1.4))/1.0,o
def save(x,f):
    x=x/abs(x).max()*.93;subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(R),'-ac','1','-i','-','-b:a','160k',f],input=x.astype(np.float32).tobytes(),check=True)
if __name__=='__main__':
    ls=json.load(open(sys.argv[1]));out=sys.argv[2];os.makedirs(out,exist_ok=True)
    for i,l in enumerate(ls,1):
        for kind in sys.argv[3].split(','):
            x,o=render(l,kind);P=abs(np.fft.rfft(o))**2;f=np.fft.rfftfreq(len(o),1/R);n=f"{l.get('no',i)}-{l['name'].lower().replace(' ','-')}-{kind}.mp3";save(x,f'{out}/{n}');print(n,'bass over 200 Hz %d%%'%(100*P[f>200].sum()/P.sum()),'nan' if np.isnan(x).any() else 'ok',round(len(x)/R,1),'s')
