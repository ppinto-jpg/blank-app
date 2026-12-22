# HDRI -> cielo sin sol para el horno (cielo.bin), el fondo (webp + exposicion) y la direccion del sol.
import numpy as np,sys,json
from PIL import Image
def leer(f):
    b=open(f,'rb').read();i=b.index(b'\n\n')+2;j=b.index(b'\n',i);_,h,_,w=b[i:j].split();h=int(h);w=int(w);p=j+1;o=np.zeros((h,w,4),np.uint8);a=np.frombuffer(b,np.uint8)
    for y in range(h):
        p+=4
        for c in range(4):
            x=0
            while x<w:
                n=int(a[p]);p+=1
                if n>128: o[y,x:x+n-128,c]=a[p];p+=1;x+=n-128
                else: o[y,x:x+n,c]=a[p:p+n];p+=n;x+=n
    e=o[...,3:4].astype(np.float32);return np.where(e>0,o[...,:3]*np.exp2(e-136),0).astype(np.float32)
src,out=sys.argv[1:3];im=leer(src);h,w,_=im.shape;L=im@[.2126,.7152,.0722]
el=(0.5-(np.arange(h)+.5)/h)*np.pi;W=np.cos(el)[:,None]*(np.pi/h)*(2*np.pi/w)
y,x=np.unravel_index(L.argmax(),L.shape);print('sol px',x,y,'elev',np.degrees(el[y]),'max',L.max())
az=(np.arange(w)+.5)/w*2*np.pi;d=np.sin(el)[:,None]*np.sin(el[y])+np.cos(el)[:,None]*np.cos(el[y])*np.cos(az-az[x]);sol=d>np.cos(np.radians(4))
an=(d>np.cos(np.radians(7)))&~sol;tope=np.percentile(L[an],70);print('sol E',(im*W[...,None])[sol].sum(0),'tope',tope)
k=np.minimum(1,tope/np.maximum(L,1e-6));im2=np.where(sol[...,None],im*k[...,None],im)
up=np.maximum(np.sin(el),0)[:,None]
E=(im2*(W*up)[...,None]).sum((0,1));esc=3.2/(E@[.2126,.7152,.0722]);im2*=esc;print('E cielo',E*esc,'max',im2.max())
# rotar para que el sol quede en azimut de la luz (dir -.353,.504 en xz); u=0.5+atan2(z,x)/2pi
u=0.5+np.arctan2(.504,-.353)/(2*np.pi);im2=np.roll(im2,int(round(u*w))-x,1)
low=np.asarray([np.asarray(Image.fromarray(im2[...,c]).resize((512,256),Image.BOX)) for c in range(3)]).transpose(1,2,0).astype(np.float32);low.tofile(out+'/cielo.bin')
m=12.0;enc=np.clip(im2/m,0,1)**(1/3);Image.fromarray((enc*255+np.random.rand(*enc.shape)).clip(0,255).astype(np.uint8)).crop((0,0,w,h//2+h//32)).save(out+'/cielo.webp',quality=93,method=6)
e=el[y];n=np.array([.353,0,.504]);n=np.array([-.353,.504])/np.hypot(.353,.504);s=[float(n[0]*np.cos(e)),float(np.sin(e)),float(n[1]*np.cos(e))]
json.dump({'max':m,'sol':s},open(out+'/cielo.json','w'));print(m,s)
