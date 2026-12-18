import struct, sys, zstandard
T = """EMPTY ANNOTATION IDENTIFIER LITERAL
LESS LESS_EQUAL GREATER GREATER_EQUAL EQUAL_EQUAL BANG_EQUAL
AND OR NOT AMPERSAND_AMPERSAND PIPE_PIPE BANG
AMPERSAND PIPE TILDE CARET LESS_LESS GREATER_GREATER
PLUS MINUS STAR STAR_STAR SLASH PERCENT
EQUAL PLUS_EQUAL MINUS_EQUAL STAR_EQUAL STAR_STAR_EQUAL SLASH_EQUAL PERCENT_EQUAL LESS_LESS_EQUAL GREATER_GREATER_EQUAL AMPERSAND_EQUAL PIPE_EQUAL CARET_EQUAL
IF ELIF ELSE FOR WHILE BREAK CONTINUE PASS RETURN MATCH WHEN
AS ASSERT AWAIT BREAKPOINT CLASS CLASS_NAME CONST ENUM EXTENDS FUNC IN IS NAMESPACE PRELOAD SELF SIGNAL STATIC SUPER TRAIT VAR VOID YIELD
BRACKET_OPEN BRACKET_CLOSE BRACE_OPEN BRACE_CLOSE PARENTHESIS_OPEN PARENTHESIS_CLOSE COMMA SEMICOLON PERIOD PERIOD_PERIOD PERIOD_PERIOD_PERIOD COLON DOLLAR FORWARD_ARROW UNDERSCORE
NEWLINE INDENT DEDENT
CONST_PI CONST_TAU CONST_INF CONST_NAN
VCS_CONFLICT_MARKER BACKTICK QUESTION_MARK ERROR EOF""".split()
SYM = dict(LESS='<',LESS_EQUAL='<=',GREATER='>',GREATER_EQUAL='>=',EQUAL_EQUAL='==',BANG_EQUAL='!=',
 AND='and',OR='or',NOT='not',AMPERSAND_AMPERSAND='&&',PIPE_PIPE='||',BANG='!',AMPERSAND='&',PIPE='|',TILDE='~',CARET='^',
 LESS_LESS='<<',GREATER_GREATER='>>',PLUS='+',MINUS='-',STAR='*',STAR_STAR='**',SLASH='/',PERCENT='%',EQUAL='=',
 PLUS_EQUAL='+=',MINUS_EQUAL='-=',STAR_EQUAL='*=',STAR_STAR_EQUAL='**=',SLASH_EQUAL='/=',PERCENT_EQUAL='%=',
 LESS_LESS_EQUAL='<<=',GREATER_GREATER_EQUAL='>>=',AMPERSAND_EQUAL='&=',PIPE_EQUAL='|=',CARET_EQUAL='^=',
 BRACKET_OPEN='[',BRACKET_CLOSE=']',BRACE_OPEN='{',BRACE_CLOSE='}',PARENTHESIS_OPEN='(',PARENTHESIS_CLOSE=')',
 COMMA=',',SEMICOLON=';',PERIOD='.',PERIOD_PERIOD='..',PERIOD_PERIOD_PERIOD='...',COLON=':',DOLLAR='$',FORWARD_ARROW='->',UNDERSCORE='_',
 CONST_PI='PI',CONST_TAU='TAU',CONST_INF='INF',CONST_NAN='NAN',QUESTION_MARK='?',CONST='const',VOID='void',IN='in')
def variant(b,p):
    h,=struct.unpack_from('<I',b,p); t=h&0xff; f64=h&(1<<16); p+=4
    if t==0: return None,p
    if t==1: return bool(struct.unpack_from('<I',b,p)[0]),p+4
    if t==2:
        if f64: return struct.unpack_from('<q',b,p)[0],p+8
        return struct.unpack_from('<i',b,p)[0],p+4
    if t==3:
        if f64: return struct.unpack_from('<d',b,p)[0],p+8
        return struct.unpack_from('<f',b,p)[0],p+4
    if t in (4,21):
        n,=struct.unpack_from('<I',b,p); p+=4; s=b[p:p+n].decode('utf8'); p+=n+((4-n%4)%4)
        return (s if t==4 else ('&',s)),p
    if t==22:
        n,=struct.unpack_from('<I',b,p); p+=4
        if n & 0x80000000:
            sn=n&0x7fffffff; subn,flags=struct.unpack_from('<II',b,p); p+=8
            parts=[]
            for i in range(sn+subn):
                v,p=variant(b,p) if False else (None,p)
                l,=struct.unpack_from('<I',b,p); p+=4; parts.append(b[p:p+l].decode()); p+=l+((4-l%4)%4)
            return ('^','/'.join(parts[:sn])+(':'+':'.join(parts[sn:]) if subn else '')),p
    raise Exception('variant type %d at %d'%(t,p))
def decode(path):
    d=open(path,'rb').read()
    ver,dsz=struct.unpack_from('<II',d,4)
    b = zstandard.ZstdDecompressor().decompress(d[12:],max_output_size=dsz) if dsz else d[12:]
    p=0
    ni,nc,nl,nt=struct.unpack_from('<IIII',b,p); p+=16
    ids=[]
    for i in range(ni):
        n,=struct.unpack_from('<I',b,p); p+=4
        raw=bytes(x^0xb6 for x in b[p:p+4*n]); ids.append(''.join(chr(c) for c in struct.unpack('<%dI'%n,raw))); p+=4*n
    consts=[]
    for i in range(nc):
        v,p=variant(b,p); consts.append(v)
    lines={}
    for i in range(nl):
        ti,ln=struct.unpack_from('<II',b,p); p+=8; lines[ti]=ln
    cols={}
    for i in range(nl):
        ti,c=struct.unpack_from('<II',b,p); p+=8; cols[ti]=c
    toks=[]
    for i in range(nt):
        if b[p]&0x80:
            t,=struct.unpack_from('<I',b,p); t&=~0x80; p+=4
        else: t=b[p]; p+=1
        ln,=struct.unpack_from('<I',b,p); p+=4
        typ=T[t&0x7f]; arg=t>>8
        toks.append((typ, ids[arg] if typ in('IDENTIFIER','ANNOTATION') else consts[arg] if typ=='LITERAL' else None))
    return toks,(lines,cols)
def lit(v):
    if isinstance(v,str): return '"'+v.replace('\\','\\\\').replace('"','\\"').replace('\n','\\n').replace('\t','\\t')+'"'
    if isinstance(v,tuple): return v[0]+'"'+v[1]+'"'
    if isinstance(v,bool): return 'true' if v else 'false'
    if v is None: return 'null'
    if isinstance(v,float):
        r=repr(round(v,6)) if abs(v)<1e15 else repr(v)
        return r
    return str(v)
def render(toks,lc=None):
    lines,cols=lc
    out=[]; ind=0; line=[]
    def flush():
        if line: out.append('\t'*ind+''.join(line).strip())
    i=0
    for k,(typ,a) in enumerate(toks):
        if k in lines and k>0:
            flush(); line.clear()
        if k in cols: ind=max(0,(cols[k]-1)//4)
        if typ=='NEWLINE': flush(); line.clear(); continue
        if typ=='INDENT': ind+=1; continue
        if typ=='DEDENT': ind-=1; continue
        if typ=='EOF': break
        if typ=='IDENTIFIER': s=a
        elif typ=='ANNOTATION': s=a
        elif typ=='LITERAL': s=lit(a)
        elif typ in SYM: s=SYM[typ]
        else: s=typ.lower()
        if typ in ('PERIOD','PARENTHESIS_CLOSE','BRACKET_CLOSE','COMMA','COLON') or (line and line[-1] in ('(','[','.','$','!','-u')):
            if typ=='COLON' and False: pass
            line.append(s)
        elif typ in ('PARENTHESIS_OPEN','BRACKET_OPEN') and line and (line[-1][-1:].isalnum() or line[-1][-1:] in ')]_"'):
            line.append(s)
        else:
            line.append((' ' if line else '')+s)
        if typ in('COMMA','COLON'): line.append(' ')
    flush()
    return '\n'.join(out).replace('  ',' ')
if __name__=='__main__':
    toks,lc=decode(sys.argv[1]); print(render(toks,lc))
