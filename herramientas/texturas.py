# Texturas CC0 de Poly Haven -> capas: a = normal.xy + aspereza, b = luminancia relativa / mascara
import numpy as np,sys
from PIL import Image
src,out=sys.argv[1:3];N=1024
L=['green_metal_rust','metal_plate','painted_concrete','plywood','rust_coarse_01','rusty_metal_02','denim_fabric_04','fabric_leather_02','painted_plaster_wall']
for i,n in enumerate(L):
    o=lambda s,m='RGB':np.asarray(Image.open(f'{src}/{n}_{s}.jpg').convert(m).resize((N,N),Image.LANCZOS)).astype(np.float32)/255
    d,no,r=o('d'),o('n'),o('r','L');lin=d**2.2@np.array([.2126,.7152,.0722],np.float32)
    try: lin=lin*(0.4+0.6*o('a','L'))
    except FileNotFoundError: pass
    b=np.clip(np.sqrt(lin/lin.mean())*.5,0,1)
    if n=='rusty_metal_02': s=d.max(2)-d.min(2);b=np.clip((s-np.percentile(s,20))/(np.percentile(s,97)-np.percentile(s,20)),0,1)
    Image.fromarray((np.dstack([no[...,0],no[...,1],r])*255+.5).astype(np.uint8)).save(f'{out}/capa{i}_a.webp',quality=86,method=6)
    Image.fromarray((b*255+.5).astype(np.uint8)).convert('RGB').save(f'{out}/capa{i}_b.webp',quality=82,method=6);print(n,r.mean().round(2),b.mean().round(2))
