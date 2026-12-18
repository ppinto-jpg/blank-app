import struct, sys, os
def read_dir(path):
    f=open(path,'rb')
    magic,fmt,ma,mi,pa,flags,base,diro=struct.unpack('<IIIIIIQQ',f.read(40))
    if flags & 2: base += 0  # relative to pck start (pck at 0)
    f.seek(diro)
    n,=struct.unpack('<I',f.read(4))
    ents=[]
    for i in range(n):
        l,=struct.unpack('<I',f.read(4)); p=f.read(l).rstrip(b'\0').decode()
        off,size=struct.unpack('<QQ',f.read(16)); md5=f.read(16); fl,=struct.unpack('<I',f.read(4))
        ents.append((p,base+off,size,fl))
    return (fmt,ma,mi,pa,flags,base,diro),ents
if __name__=='__main__':
    h,e=read_dir(sys.argv[1]); print(h, len(e))
    out=sys.argv[2] if len(sys.argv)>2 else None
    f=open(sys.argv[1],'rb')
    for p,o,s,fl in e:
        if out:
            dst=os.path.join(out,p.replace('res://',''))
            os.makedirs(os.path.dirname(dst),exist_ok=True)
            f.seek(o); open(dst,'wb').write(f.read(s))
    for p,o,s,fl in sorted(e,key=lambda x:-x[2])[:15]: print(s,fl,p)
    print([p for p,o,s,fl in e if p.endswith(('.gd','.gdc','.tscn','.scn','.remap','.godot','.cfg','.binary'))][:80])
