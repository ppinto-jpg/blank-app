import numpy as np, wave, os
R=22050; out='/home/claude/godot_mod/sonidos_extra'
rng=np.random.default_rng(7)
def guardar(n,x):
    x=x/ (np.max(np.abs(x))+1e-9)*0.9
    with wave.open(f'{out}/{n}.wav','wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x*32767).astype('<i2').tobytes())
def t(d): return np.arange(int(R*d))/R
def lp(x,a):  # one-pole lowpass
    y=np.empty_like(x); s=0.0
    for i,v in enumerate(x): s+=a*(v-s); y[i]=s
    return y
def hp(x,a): return x-lp(x,a)
for k in range(1,4):
    d=0.9; tt=t(d); x=np.zeros_like(tt)
    x+=hp(rng.standard_normal(tt.size),0.3)*np.exp(-tt*18)*0.8
    for j in range(40):  # tintineo de pedazos
        t0=rng.uniform(0.02,0.75); f=rng.uniform(2500,7500); i0=int(t0*R); L=int(0.06*R)
        seg=np.sin(2*np.pi*f*np.arange(L)/R)*np.exp(-np.arange(L)/R*rng.uniform(40,90))*rng.uniform(0.15,0.45)*np.exp(-t0*2)
        x[i0:i0+L]+=seg[:max(0,min(L,x.size-i0))]
    guardar(f'vidrio_{k}',x)
tt=t(0.35); x=hp(rng.standard_normal(tt.size),0.5)*np.exp(-tt*30)+np.sin(2*np.pi*3200*tt)*np.exp(-tt*25)*0.4
guardar('grieta',x)
# chorro: ruido filtrado con burbujeo, bucle de 2 s con fundido cruzado
d=2.2; tt=t(d); n=rng.standard_normal(tt.size)
x=lp(n,0.25)-lp(n,0.03); x*=1+0.35*np.sin(2*np.pi*7*tt)*rng.uniform(0.5,1,tt.size)
for j in range(60):
    t0=rng.uniform(0,d-0.05); f=rng.uniform(300,900); L=int(0.03*R); i0=int(t0*R)
    x[i0:i0+L]+=np.sin(2*np.pi*np.linspace(f,f*1.6,L)*np.arange(L)/R)*np.hanning(L)*0.5
c=int(0.2*R); a=x[:c]*np.linspace(0,1,c); x=x[c:].copy(); x[-c:]=x[-c:]*np.linspace(1,0,c)+a
guardar('chorro',x)
# casco perforado: golpe metálico grave con resonancias
tt=t(1.6); x=np.zeros_like(tt)
for f,a,dec in [(68,1.0,3),(141,0.7,4),(233,0.5,5),(397,0.35,7),(611,0.25,9),(1290,0.15,14)]:
    x+=np.sin(2*np.pi*f*tt+rng.uniform(0,6))*a*np.exp(-tt*dec)
x+=lp(rng.standard_normal(tt.size),0.2)*np.exp(-tt*12)*1.2
guardar('casco',x)
# madera que se rompe
tt=t(0.7); x=np.zeros_like(tt)
for j in range(14):
    t0=rng.uniform(0,0.35); i0=int(t0*R); L=int(0.08*R)
    seg=lp(rng.standard_normal(L),0.35)*np.exp(-np.arange(L)/R*45)
    x[i0:i0+L]+=seg[:max(0,min(L,x.size-i0))]*rng.uniform(0.4,1)
x+=np.sin(2*np.pi*180*tt)*np.exp(-tt*20)*0.5
guardar('madera',x)
# martillazo sobre tablón
tt=t(0.4); x=np.sin(2*np.pi*240*tt)*np.exp(-tt*28)+np.sin(2*np.pi*510*tt)*np.exp(-tt*35)*0.5+lp(rng.standard_normal(tt.size),0.5)*np.exp(-tt*60)*0.8
guardar('martillo',x)
# bomba de achique: motor en bucle
d=2.0; tt=t(d); x=np.zeros_like(tt)
for f,a in [(50,1),(100,0.6),(150,0.35),(300,0.15)]: x+=np.sin(2*np.pi*f*tt)*a
x*=1+0.2*np.sin(2*np.pi*12.5*tt); x+=lp(rng.standard_normal(tt.size),0.1)*0.4
guardar('bomba',x)
print(os.listdir(out))
