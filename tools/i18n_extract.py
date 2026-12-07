import re,sys,json,glob,collections
files=['index.html']+[f for f in sorted(glob.glob('*.js')) if f not in('schluessel.js',)]
frag=collections.Counter();src={}
def lits(s):
    # string literals '...' "..." `...`
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`",s):
        yield m.group(1) or m.group(2) or m.group(3) or ''
def split(t):
    t=t.replace("\\'","'").replace('\\"','"').replace('\\n',' ')
    t=re.sub(r'\$\{[^}]*\}','\x00',t)
    for part in re.split(r'<[^>]*>|\x00',t):
        p=re.sub(r'&amp;','&',part);p=re.sub(r'&nbsp;',' ',p)
        p=p.strip(' \t·:;,–-—()[]|/+=*"\'<>.!?…0123456789%°→←↑↓▶◀✔✘≈')
        yield p
for f in files:
    s=open(f,encoding='utf8').read()
    if f=='index.html':
        body=re.sub(r'<style.*?</style>|<script.*?</script>','',s,flags=re.S)
        cand=[x for x in re.split(r'<[^>]*>',body)]
        cand+=re.findall(r'(?:title|placeholder|aria-label)="([^"]*)"',body)
    else:
        cand=list(lits(s))
    for c in cand:
        for p in split(c):
            if len(p)<3 or not re.search(r'[a-zäöü]{3}',p): continue
            if re.fullmatch(r'[A-Za-z0-9_\-./#:=,\[\]{}()|&?%+*^$\\ ]+',p) and not re.search(r' ',p) : # identifier-like single token
                # keep capitalised words (German nouns) only
                if not re.fullmatch(r'[A-ZÄÖÜ][a-zäöüß]+',p): continue
            if re.search(r'^(https?:|rgba?\(|#[0-9a-f]{3,6}$|var\(--|M-?\d|[a-z]+\.[a-z]+\()',p): continue
            if re.search(r'[{};=]|=>|\bfunction\b|\bconst\b|px\b|stroke|font-|class=|data-|\.js\b|\.json\b',p): continue
            frag[p]+=1;src.setdefault(p,f)
out=sorted(frag.items(),key=lambda x:(-len(x[0])))
json.dump([[k,src[k]] for k,_ in out],open('/home/claude/i18n/frags.json','w'),ensure_ascii=False,indent=0)
print(len(out),sum(len(k) for k,_ in out))
by=collections.Counter(src[k] for k,_ in out);print(by.most_common())
