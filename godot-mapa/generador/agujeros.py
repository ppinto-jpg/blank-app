# por cada nivel: lugares a los que se llega caminando y donde no hay nada que frene la caída hasta salir del mapa
import json,numpy as np
from scipy import ndimage as nd
d=json.load(open('/home/claude/godot_mod/colisiones.json')); S=0.05;X0,X1,Z0,Z1=-82,82,-16,16
nx,nz=round((X1-X0)/S),round((Z1-Z0)/S)
def R(a,b,c,e): return slice(max(0,round((a-X0)/S)),max(0,round((b-X0)/S))),slice(max(0,round((c-Z0)/S)),max(0,round((e-Z0)/S)))
xs=X0+(np.arange(nx)+.5)*S; zs=Z0+(np.arange(nz)+.5)*S; gx,gz=np.meshgrid(xs,zs,indexing='ij')
S3=[]
for f in d['floors']: S3.append((R(*f['b']),f['y']-max(.08,f.get('t',.12)),f['y']))
for w in d['walls']: b=w['b']; S3.append((R(b[0],b[1],b[4],b[5]),b[2],b[3]))
rot=[]
for w in d['walls_rot']:
    o=w['obb'];c=o['c'];h=o['h'];ax,az=o['ax'],o['az']
    rot.append(((abs((gx-c[0])*ax[0]+(gz-c[2])*ax[2])<=h[0]+.03)&(abs((gx-c[0])*az[0]+(gz-c[2])*az[2])<=h[2]+.03),c[1]-h[1],c[1]+h[1]))
for r in d['ramps']:
    a,b=np.array(r['a']),np.array(r['b']); w=r['w']; x=sorted([a[0],b[0]]);z=sorted([a[2],b[2]])
    if abs(a[0]-b[0])<.01: x=[a[0]-w,a[0]+w]
    else: z=[a[2]-w,a[2]+w]
    S3.append((R(x[0],x[1],z[0],z[1]),min(a[1],b[1]),max(a[1],b[1])))
for nom,y in [('fondo',1.33),('plataforma',6.7),('principal',11.83),('A',14.93),('B',18.03),('C',21.13),('botes',24.23),('puente',27.33),('castillo',14.73)]:
    libre=np.ones((nx,nz),bool); hay=np.zeros((nx,nz),bool); piso=np.zeros((nx,nz),bool)
    for r,a,b in S3:
        if b>y+.4 and a<y+1.5: libre[r]=False
        if a<y+.3: hay[r]=True
        if abs(b-y)<.12: piso[r]=True
    for m,a,b in rot:
        if b>y+.4 and a<y+1.5: libre&=~m
        if a<y+.3: hay|=m
    lab,n=nd.label(libre&(piso|~hay)); lp=set(np.unique(lab[libre&piso]))-{0}
    mal=libre&~hay&np.isin(lab,list(lp)); mal=nd.binary_opening(mal,np.ones((4,4)))
    l2,n=nd.label(mal)
    for i,s in enumerate(nd.find_objects(l2),1):
        a=(l2[s]==i).sum()*S*S
        if a>.03: print(nom,round(a,2),[round(X0+s[0].start*S,2),round(X0+s[0].stop*S,2),round(Z0+s[1].start*S,2),round(Z0+s[1].stop*S,2)])
