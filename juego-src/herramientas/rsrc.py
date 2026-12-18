import struct, zlib, zstandard, io, sys
def uncompress(d):
    if d[:4]!=b'RSCC': return d
    mode,bs,total=struct.unpack_from('<III',d,4)
    nb=(total+bs-1)//bs
    sizes=struct.unpack_from('<%dI'%nb,d,16); p=16+4*nb; out=bytearray()
    for i,s in enumerate(sizes):
        blk=d[p:p+s]; p+=s
        want=min(bs,total-i*bs)
        if mode==2: out+=zstandard.ZstdDecompressor().decompress(blk,max_output_size=want)
        elif mode==1: out+=zlib.decompress(blk)
        elif mode==3: out+=zlib.decompress(blk,16+15)
        else: raise Exception('mode %d'%mode)
    return bytes(out)
class R:
    def __init__(s,b): s.b=b; s.p=0
    def u32(s): v,=struct.unpack_from('<I',s.b,s.p); s.p+=4; return v
    def i32(s): v,=struct.unpack_from('<i',s.b,s.p); s.p+=4; return v
    def u64(s): v,=struct.unpack_from('<Q',s.b,s.p); s.p+=8; return v
    def i64(s): v,=struct.unpack_from('<q',s.b,s.p); s.p+=8; return v
    def f32(s): v,=struct.unpack_from('<f',s.b,s.p); s.p+=4; return v
    def f64(s): v,=struct.unpack_from('<d',s.b,s.p); s.p+=8; return v
    def fs(s,n): v=struct.unpack_from('<%df'%n,s.b,s.p); s.p+=4*n; return v
    def ustr(s):
        n=s.u32();
        if n==0: return ''
        v=s.b[s.p:s.p+n]; s.p+=n; return v.rstrip(b'\0').decode('utf8','replace')
class Ref:
    def __init__(s,kind,idx,typ=None): s.kind=kind; s.idx=idx; s.typ=typ
    def __repr__(s): return f'<{s.kind}:{s.idx}:{s.typ}>'
def load(path):
    raw=open(path,'rb').read(); b=uncompress(raw); r=R(b)
    r.p=0 if raw[:4]==b'RSCC' else 4
    be,r64,vmaj,vmin,vfmt=[r.u32() for _ in range(5)]
    typ=r.ustr(); imp=r.u64(); flags=r.u32(); uid=r.u64()
    if flags & 8: r.ustr()   # script class
    r.p+=4*11
    strs=[r.ustr() for _ in range(r.u32())]
    ext=[]
    for _ in range(r.u32()):
        et=r.ustr(); ep=r.ustr(); 
        if flags & 2: r.u64()
        ext.append((et,ep))
    ints=[]
    for _ in range(r.u32()):
        ip=r.ustr(); off=r.u64(); ints.append((ip,off))
    real=r.f64 if r64 else r.f32
    def var():
        t=r.u32()
        if t==1: return None
        if t==2: return bool(r.u32())
        if t==3: return r.i32()
        if t==40: return r.i64()
        if t==4: return r.f32()
        if t==41: return r.f64()
        if t in (5,):  return r.ustr()
        if t==44: return r.ustr()
        if t==10: return (real(),real())
        if t==45: return (r.i32(),r.i32())
        if t==11: return tuple(real() for _ in range(4))
        if t==46: return tuple(r.i32() for _ in range(4))
        if t==12: return tuple(real() for _ in range(3))
        if t==47: return tuple(r.i32() for _ in range(3))
        if t==50: return tuple(real() for _ in range(4))
        if t==51: return tuple(r.i32() for _ in range(4))
        if t==13: return tuple(real() for _ in range(4))
        if t==14: return ('Q',)+tuple(real() for _ in range(4))
        if t==15: return ('AABB',)+tuple(real() for _ in range(6))
        if t==16: return ('B',)+tuple(real() for _ in range(9))
        if t==17: return ('T',)+tuple(real() for _ in range(12))
        if t==18: return ('T2',)+tuple(real() for _ in range(6))
        if t==52: return ('P',)+tuple(real() for _ in range(16))
        if t==20: return ('C',)+tuple(r.f32() for _ in range(4))
        if t==22:
            nn,ns=struct.unpack_from('<HH',r.b,r.p); r.p+=4; ns&=0x7fff
            def gs():
                i=r.u32()
                if i&0x80000000:
                    n=i&0x7fffffff; v=r.b[r.p:r.p+n]; r.p+=n; return v.rstrip(b'\0').decode()
                return strs[i]
            return ('NP',[gs() for _ in range(nn)],[gs() for _ in range(ns)])
        if t==23: return ('RID',r.u32())
        if t==24:
            ot=r.u32()
            if ot==0: return None
            if ot==2: return Ref('int',r.u32())
            if ot==3: return Ref('ext',r.u32())
            if ot==1: return Ref('extp',(r.ustr(),r.ustr()))
            raise Exception('objtype %d'%ot)
        if t==26:
            n=r.u32()&0x7fffffff; d={}
            for _ in range(n):
                k=var(); v=var()
                try: d[k]=v
                except TypeError: d[repr(k)]=v
            return d
        if t==30:
            n=r.u32()&0x7fffffff; return [var() for _ in range(n)]
        if t==31:
            n=r.u32(); v=r.b[r.p:r.p+n]; r.p+=n+((4-n%4)%4); return v
        if t==32:
            n=r.u32(); v=struct.unpack_from('<%di'%n,r.b,r.p); r.p+=4*n; return v
        if t==48:
            n=r.u32(); v=struct.unpack_from('<%dq'%n,r.b,r.p); r.p+=8*n; return v
        if t==33:
            n=r.u32(); v=struct.unpack_from('<%df'%n,r.b,r.p); r.p+=4*n; return v
        if t==49:
            n=r.u32(); v=struct.unpack_from('<%dd'%n,r.b,r.p); r.p+=8*n; return v
        if t==34:
            n=r.u32(); return [r.ustr() for _ in range(n)]
        if t in (35,37,53):
            k={35:3,37:2,53:4}[t]; n=r.u32(); v=struct.unpack_from('<%d%s'%(n*k,'d' if r64 else 'f'),r.b,r.p); r.p+=n*k*(8 if r64 else 4); return v
        if t==36:
            n=r.u32(); v=struct.unpack_from('<%df'%(n*4),r.b,r.p); r.p+=16*n; return v
        if t in (42,43): return None
        raise Exception('variant %d at %d'%(t,r.p))
    res=[]
    for ip,off in ints:
        r.p=off; rt=r.ustr(); n=r.u32(); props={}
        for _ in range(n):
            ni=r.u32(); props[strs[ni]]=var()
        res.append((ip,rt,props))
    return dict(type=typ,ver=(vmaj,vmin,vfmt),ext=ext,res=res)
if __name__=='__main__':
    d=load(sys.argv[1]); print(d['type'],d['ver'],len(d['ext']),len(d['res']))
    from collections import Counter
    print(Counter(rt for _,rt,_ in d['res']))
    for e in d['ext']: print(' ext',e)
