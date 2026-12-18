import sys,glob,struct,os
sys.path.insert(0,'/home/claude/tools'); import rsrc
def crc_table():
    t=[]
    for i in range(256):
        r=i<<24
        for _ in range(8): r=((r<<1)^0x04c11db7)&0xffffffff if r&0x80000000 else (r<<1)&0xffffffff
        t.append(r)
    return t
T=crc_table()
def crc(b):
    c=0
    for x in b: c=((c<<8)&0xffffffff)^T[((c>>24)^x)&0xff]
    return c
def page(packets,gran,seq,flags,serial=0x4f42540c):
    lac=[]; body=b''
    for p in packets:
        n=len(p)
        while n>=255: lac.append(255); n-=255
        lac.append(n); body+=p
    h=struct.pack('<4sBBqIII B','OggS'.encode(),0,flags,gran,serial,seq,0,len(lac))+bytes(lac)
    c=crc(h+body); h=h[:22]+struct.pack('<I',c)+h[26:]
    return h+body
def segs(p): return len(p)//255+1
def convert(src,dst):
    d=rsrc.load(src); ps=[p for ip,rt,p in d['res'] if rt=='OggPacketSequence'][0]
    pages=ps['packet_data']; gr=ps['granule_positions']; out=b''; seq=0
    for i,(pk,g) in enumerate(zip(pages,gr)):
        chunk=[];ns=0; groups=[]
        for p in pk:
            if ns+segs(p)>255 and chunk: groups.append(chunk); chunk=[]; ns=0
            chunk.append(p); ns+=segs(p)
        groups.append(chunk)
        for k,cg in enumerate(groups):
            fl=(2 if seq==0 else 0)|(4 if i==len(pages)-1 and k==len(groups)-1 else 0)
            out+=page(cg,g,seq,fl); seq+=1
    open(dst,'wb').write(out)
if __name__=='__main__':
    os.makedirs(sys.argv[2],exist_ok=True)
    for f in glob.glob(sys.argv[1]+'/*.oggvorbisstr'):
        name=os.path.basename(f).split('.ogg-')[0]
        convert(f,os.path.join(sys.argv[2],name+'.ogg'))
