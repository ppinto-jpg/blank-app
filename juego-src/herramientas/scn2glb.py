import sys, struct, json, numpy as np
sys.path.insert(0,'/home/claude/tools'); import rsrc
F_VERT,F_NORM,F_TANG,F_COL,F_UV,F_UV2=0,1,2,3,4,5
F_BONES,F_WEIGHTS,F_INDEX=10,11,12
F_COMPRESS=29; F_8W=27
def bit(f,b): return (f>>b)&1
def octa(u):
    f=u.astype(np.float32)/65535.0*2-1
    n=np.stack([f[:,0],f[:,1],1-np.abs(f[:,0])-np.abs(f[:,1])],1)
    t=np.clip(-n[:,2],0,1)
    n[:,0]+=np.where(n[:,0]>=0,-t,t); n[:,1]+=np.where(n[:,1]>=0,-t,t)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
def decode_surface(s):
    f=s['format']; n=s['vertex_count']; vd=np.frombuffer(s['vertex_data'],np.uint8)
    comp=bit(f,F_COMPRESS); out={}
    aabb=np.array(s['aabb'][1:7],np.float32)
    if comp:
        pos=vd[:n*8].view(np.uint16).reshape(n,4)
        out['POSITION']=aabb[:3]+pos[:,:3].astype(np.float32)/65535.0*aabb[3:]
        off=n*8
        if bit(f,F_NORM):
            nm=vd[off:off+n*4].view(np.uint16).reshape(n,2); out['NORMAL']=octa(nm)
    else:
        out['POSITION']=vd[:n*12].view(np.float32).reshape(n,3).copy()
        off=n*12
        if bit(f,F_NORM):
            stride=8 if bit(f,F_TANG) else 4
            blk=vd[off:off+n*stride].reshape(n,stride)
            out['NORMAL']=octa(blk[:,:4].copy().view(np.uint16).reshape(n,2))
    ad=np.frombuffer(s.get('attribute_data',b''),np.uint8)
    if len(ad):
        stride=len(ad)//n; blk=ad.reshape(n,stride); o=0
        if bit(f,F_COL):
            out['COLOR_0']=blk[:,o:o+4].copy(); o+=4
        us=s.get('uv_scale',(0,0,0,0)) or (0,0,0,0)
        for b,name,sc in ((F_UV,'TEXCOORD_0',us[0:2]),(F_UV2,'TEXCOORD_1',us[2:4])):
            if bit(f,b):
                if comp:
                    u=blk[:,o:o+4].copy().view(np.uint16).reshape(n,2).astype(np.float32)/65535.0; o+=4
                    if sc[0]!=0 or sc[1]!=0: u=(u-0.5)*2*np.array(sc,np.float32)
                else:
                    u=blk[:,o:o+8].copy().view(np.float32).reshape(n,2); o+=8
                out[name]=u
    sd=np.frombuffer(s.get('skin_data',b''),np.uint8)
    if len(sd):
        blk=sd.reshape(n,len(sd)//n)
        out['JOINTS_0']=blk[:,0:8].copy().view(np.uint16).reshape(n,4)
        w=blk[:,8:16].copy().view(np.uint16).reshape(n,4).astype(np.float32)/65535.0
        w/=np.maximum(w.sum(1,keepdims=True),1e-9); out['WEIGHTS_0']=w
    idx=np.frombuffer(s['index_data'], np.uint16 if n<=65535 else np.uint32).astype(np.uint32)
    idx=idx[:s['index_count']].reshape(-1,3)[:,[0,2,1]].reshape(-1)
    return out, idx
def tmat(t):  # ('T', 12) -> 4x4 column-major list
    b=t[1:10]; o=t[10:13]
    M=np.eye(4); M[0,:3]=b[0:3]; M[1,:3]=b[3:6]; M[2,:3]=b[6:9]; M[:3,3]=o
    return M
class GLB:
    def __init__(s): s.bin=bytearray(); s.j=dict(asset={'version':'2.0','generator':'scn2glb'},scenes=[{'nodes':[]}],scene=0,nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[],buffers=[])
    def view(s,data,target=None):
        while len(s.bin)%4: s.bin.append(0)
        bv={'buffer':0,'byteOffset':len(s.bin),'byteLength':len(data)}
        if target: bv['target']=target
        s.bin+=data; s.j['bufferViews'].append(bv); return len(s.j['bufferViews'])-1
    def acc(s,arr,ctype,typ,norm=False,target=34962,minmax=False):
        arr=np.ascontiguousarray(arr)
        a={'bufferView':s.view(arr.tobytes(),target),'componentType':ctype,'count':int(arr.shape[0]),'type':typ}
        if norm: a['normalized']=True
        if minmax: a['min']=arr.min(0).tolist() if arr.ndim>1 else [float(arr.min())]; a['max']=arr.max(0).tolist() if arr.ndim>1 else [float(arr.max())]
        s.j['accessors'].append(a); return len(s.j['accessors'])-1
    def save(s,path):
        s.j['buffers']=[{'byteLength':len(s.bin)}]
        js=json.dumps(s.j,separators=(',',':')).encode()
        while len(js)%4: js+=b' '
        while len(s.bin)%4: s.bin.append(0)
        out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(s.bin))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(s.bin),0x004E4942)+bytes(s.bin)
        open(path,'wb').write(out)
DOBLE=set()
def convert(src,dst,skip_anims=False,only=None):
    d=rsrc.load(src); res=d['res']
    bypath={ip:i for i,(ip,rt,p) in enumerate(res)}
    def getres(ref): return res[ref.idx-1] if ref.idx-1<len(res) and False else None
    # internal refs are 1-based? resolve by index
    def R(ref):
        return res[ref.idx]
    g=GLB(); matidx={}
    def material(ref):
        if ref is None: return None
        key=ref.idx
        if key in matidx: return matidx[key]
        ip,rt,p=R(ref); m={'name':p.get('resource_name',''),'pbrMetallicRoughness':{}}
        c=p.get('albedo_color'); 
        if c: m['pbrMetallicRoughness']['baseColorFactor']=list(c[1:5])
        m['pbrMetallicRoughness']['metallicFactor']=float(p.get('metallic',0.0))
        m['pbrMetallicRoughness']['roughnessFactor']=float(p.get('roughness',1.0))
        if p.get('transparency',0) in (1,4) : m['alphaMode']='BLEND'
        if p.get('cull_mode',0)==2: m['doubleSided']=True
        if p.get('emission_enabled'):
            e=p.get('emission',('C',0,0,0,1)); k=float(p.get('emission_energy_multiplier',1.0))
            m['emissiveFactor']=[min(1,e[1]),min(1,e[2]),min(1,e[3])]
            m.setdefault('extensions',{})['KHR_materials_emissive_strength']={'emissiveStrength':k}
            g.j.setdefault('extensionsUsed',[]).append('KHR_materials_emissive_strength') if 'KHR_materials_emissive_strength' not in g.j.get('extensionsUsed',[]) else None
        m['extras']={'vertex_color':bool(p.get('vertex_color_use_as_albedo'))}
        g.j['materials'].append(m); matidx[key]=len(g.j['materials'])-1; return matidx[key]
    meshidx={}
    def mesh(ref):
        if ref.idx in meshidx: return meshidx[ref.idx]
        ip,rt,p=R(ref); prims=[]
        for s in p['_surfaces']:
            attrs,idx=decode_surface(s); a={}
            if DOBLE and 'TEXCOORD_1' in attrs:
                # Duplicar con la cara opuesta los triángulos de estos tipos (forro del casco: venía mirando hacia adentro).
                t=idx.reshape(-1,3); ty=np.round(attrs['TEXCOORD_1'][t[:,0],0]).astype(int)
                P_=attrs['POSITION']; g_=np.cross(P_[t[:,1]]-P_[t[:,0]],P_[t[:,2]]-P_[t[:,0]]); g_/=np.linalg.norm(g_,axis=1,keepdims=True)+1e-12
                sel=t[np.isin(ty,list(DOBLE)) & (np.abs(g_[:,1])<0.6)]
                if len(sel):
                    n0=len(attrs['POSITION']); u=np.unique(sel); remap=np.full(n0,-1,np.int64); remap[u]=np.arange(len(u))+n0
                    for k in list(attrs.keys()):
                        extra=attrs[k][u].copy()
                        if k=='NORMAL': extra=-extra
                        attrs[k]=np.concatenate([attrs[k],extra])
                    nuevos=remap[sel][:,[0,2,1]].reshape(-1)
                    idx=np.concatenate([idx,nuevos.astype(np.uint32)])
            a['POSITION']=g.acc(attrs['POSITION'].astype(np.float32),5126,'VEC3',minmax=True)
            if 'NORMAL' in attrs: a['NORMAL']=g.acc(attrs['NORMAL'].astype(np.float32),5126,'VEC3')
            if 'COLOR_0' in attrs: a['COLOR_0']=g.acc(attrs['COLOR_0'],5121,'VEC4',norm=True)
            for k in ('TEXCOORD_0','TEXCOORD_1'):
                if k in attrs: a[k]=g.acc(attrs[k].astype(np.float32),5126,'VEC2')
            if 'JOINTS_0' in attrs:
                a['JOINTS_0']=g.acc(attrs['JOINTS_0'].astype(np.uint16),5123,'VEC4'); a['WEIGHTS_0']=g.acc(attrs['WEIGHTS_0'].astype(np.float32),5126,'VEC4')
            pr={'attributes':a,'indices':g.acc(idx.astype(np.uint32 if idx.max()>65535 else np.uint16),5125 if idx.max()>65535 else 5123,'SCALAR',target=34963),'mode':4}
            mi=material(s.get('material'))
            if mi is not None: pr['material']=mi
            prims.append(pr)
        g.j['meshes'].append({'name':p.get('resource_name',''),'primitives':prims}); meshidx[ref.idx]=len(g.j['meshes'])-1
        return meshidx[ref.idx]
    ps=[p for ip,rt,p in res if rt=='PackedScene'][-1]['_bundled']
    names=ps['names']; V=ps['variants']; nodes=ps['nodes']; i=0; gnodes=[]; skel_info={}
    for ni in range(ps['node_count']):
        parent,owner,typ,name,inst=nodes[i:i+5]; i+=5
        np_=nodes[i]; i+=1; props={}
        for k in range(np_): props[names[nodes[i]]]=V[nodes[i+1]]; i+=2
        ng=nodes[i]; i+=1+ng
        tname=names[typ] if 0<=typ<len(names) else '?'
        nd={'name':names[name&0xFFFFFF]}
        if 'transform' in props:
            M=tmat(props['transform']); nd['matrix']=M.T.reshape(-1).tolist()
        gi=len(g.j['nodes']); g.j['nodes'].append(nd); gnodes.append(gi)
        if parent<0 or parent>=0x7fffffff: g.j['scenes'][0]['nodes'].append(gi)
        else:
            pg=g.j['nodes'][gnodes[parent&0xFFFFFF]]; pg.setdefault('children',[]).append(gi)
        if tname=='MeshInstance3D' and 'mesh' in props and (only is None or nd['name'] in only):
            nd['mesh']=mesh(props['mesh'])
            if 'skin' in props: nd['_skin']=props['skin']
        if tname=='Skeleton3D':
            bones={}
            for k,v in props.items():
                if k.startswith('bones/'):
                    _,bi,key=k.split('/'); bones.setdefault(int(bi),{})[key]=v
            joints=[]
            for bi in sorted(bones):
                b=bones[bi]; jn={'name':b['name']}
                pos=b.get('position'); rot=b.get('rotation'); sc=b.get('scale')
                if pos is None:
                    M=tmat(b['rest']); jn['matrix']=M.T.reshape(-1).tolist()
                else:
                    jn['translation']=list(pos); jn['rotation']=list(rot[1:5]) if rot[0]=='Q' else list(rot); jn['scale']=list(sc)
                jg=len(g.j['nodes']); g.j['nodes'].append(jn); joints.append(jg)
            for bi in sorted(bones):
                par=bones[bi].get('parent',-1)
                tgt=g.j['nodes'][joints[par]] if par>=0 else nd
                tgt.setdefault('children',[]).append(joints[bi])
            skel_info={'joints':joints,'names':[bones[b]['name'] for b in sorted(bones)],'path':nd['name']}
    # skins
    for nd in g.j['nodes']:
        if '_skin' in nd:
            ip,rt,p=R(nd.pop('_skin')); n=p['bind_count']
            jl=[]; ibm=[]
            for b in range(n):
                nm=p.get(f'bind/{b}/name'); bone=p.get(f'bind/{b}/bone',-1)
                jl.append(skel_info['joints'][skel_info['names'].index(nm)] if nm else skel_info['joints'][bone])
                ibm.append(tmat(p[f'bind/{b}/pose']).T.reshape(-1))
            sk={'joints':jl,'inverseBindMatrices':g.acc(np.array(ibm,np.float32),5126,'MAT4',target=None)}
            g.j.setdefault('skins',[]).append(sk); nd['skin']=len(g.j['skins'])-1
    # animations
    if not skip_anims and skel_info:
        for ip,rt,p in res:
            if rt!='Animation': continue
            chans=[];samps=[]; t=0
            while f'tracks/{t}/type' in p:
                ty=p[f'tracks/{t}/type']; path=p[f'tracks/{t}/path']; keys=np.array(p[f'tracks/{t}/keys'],np.float32); t+=1
                if ty not in ('position_3d','rotation_3d','scale_3d') or not path[2]: continue
                bn=path[2][0]
                if bn not in skel_info['names']: continue
                st={'position_3d':5,'rotation_3d':6,'scale_3d':5}[ty]
                k=keys.reshape(-1,st); times=k[:,0].copy(); vals=k[:,2:].copy()
                si=len(samps); samps.append({'input':g.acc(times,5126,'SCALAR',target=None,minmax=True),'output':g.acc(vals,5126,'VEC4' if st==6 else 'VEC3',target=None),'interpolation':'LINEAR'})
                chans.append({'sampler':si,'target':{'node':skel_info['joints'][skel_info['names'].index(bn)],'path':{'position_3d':'translation','rotation_3d':'rotation','scale_3d':'scale'}[ty]}})
            if chans: g.j.setdefault('animations',[]).append({'name':p.get('resource_name',''),'channels':chans,'samplers':samps})
    for k in ('materials','meshes'):
        if not g.j[k]: del g.j[k]
    g.save(dst); return g
if __name__=='__main__':
    if len(sys.argv)>3: DOBLE=set(int(x) for x in sys.argv[3].split(','))
    convert(sys.argv[1],sys.argv[2])
