import json,numpy as np
from scipy import ndimage as nd
d=json.load(open('/home/claude/godot_mod/colisiones.json'))
S=0.04; X0,X1,Z0,Z1=-68,68,-12,12
nx,nz=int((X1-X0)/S),int((Z1-Z0)/S)
xs=X0+(np.arange(nx)+.5)*S; zs=Z0+(np.arange(nz)+.5)*S
MU={'mueble','maquina','madera','tambor','saco','cajon'}
def disco(r):
    n=int(np.ceil(r/S)); a=np.arange(-n,n+1)*S; g=np.hypot(*np.meshgrid(a,a)); return g<=r
fila=[]
for nom,y in [('fondo',1.33),('plataforma',6.70),('principal',11.83),('A',14.93),('B',18.03),('C',21.13),('botes',24.23),('puente',27.33),('castillo',14.73)]:
    occ=np.zeros((nx,nz),bool); mue=np.zeros((nx,nz),bool); piso=np.zeros((nx,nz),bool)
    def rel(b): return slice(max(0,int(round((b[0]-X0)/S))),max(0,int(round((b[1]-X0)/S)))),slice(max(0,int(round((b[4]-Z0)/S))),max(0,int(round((b[5]-Z0)/S))))
    for w in d['walls']+d['railings']:
        b=w['b']
        if b[3]>y+0.36 and b[2]<y+1.6:
            occ[rel(b)]=True
            if w.get('k') in MU or 'r' in w: mue[rel(b)]=True
    for w in d['walls_rot']:
        o=w['obb']; c=np.array(o['c']);h=o['h']
        if c[1]+h[1]<y+.36 or c[1]-h[1]>y+1.6: continue
        gx,gz=np.meshgrid(xs-c[0],zs-c[2],indexing='ij')
        m=(abs(gx*o['ax'][0]+gz*o['ax'][2])<=h[0]+.01)&(abs(gx*o['az'][0]+gz*o['az'][2])<=h[2]+.01); occ|=m
    for f in d['floors']:
        if abs(f['y']-y)<0.2: piso[rel([*f['b'][:2],0,0,*f['b'][2:]])]=True
    # espacio que ocupa el cuerpo (r .34) y espacio libre real
    D=nd.distance_transform_edt(~occ)*S
    centro=(D>=0.34)&piso
    cuerpo=nd.distance_transform_edt(~centro)*S<=0.36     # todo lo que el cuerpo puede cubrir
    hueco=(~occ)&piso&~cuerpo                              # libre pero no entra el cuerpo
    hueco=nd.binary_opening(hueco,disco(0.05))
    lab,n=nd.label(hueco)
    cerca=nd.binary_dilation(mue,disco(0.08))
    for i,sl in enumerate(nd.find_objects(lab),1):
        m=lab[sl]==i
        if m.sum()*S*S<0.10 or not (m&cerca[sl]).any(): continue
        fila.append((nom,'ranura',round(m.sum()*S*S,2),[round(X0+sl[0].start*S,1),round(X0+sl[0].stop*S,1),round(Z0+sl[1].start*S,1),round(Z0+sl[1].stop*S,1)]))
    lab,n=nd.label(centro)
    if n:
        tam=nd.sum(centro,lab,range(1,n+1)); 
        for i,sl in enumerate(nd.find_objects(lab),1):
            if tam[i-1]==tam.max() or tam[i-1]*S*S<0.02 or tam[i-1]*S*S>12: continue
            m=lab[sl]==i
            if not (nd.binary_dilation(np.pad(m,12),disco(0.4))[12:-12,12:-12]&mue[sl]).any() and not nd.binary_dilation(mue,disco(.45))[sl][m].any(): continue
            fila.append((nom,'BOLSILLO',round(tam[i-1]*S*S,2),[round(X0+sl[0].start*S,1),round(X0+sl[0].stop*S,1),round(Z0+sl[1].start*S,1),round(Z0+sl[1].stop*S,1)]))
for f in fila: print(*f)
print(len(fila))
