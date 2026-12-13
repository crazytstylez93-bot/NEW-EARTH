import re,sys
old=open('old.html').read().split('\n')
head='\n'.join(old[:137])
p1=open('parts/p1.js').read()
rest='\n'.join(old[202:])
s=head+'\n'+p1+'\n'+rest
def rep(a,b,cnt=1):
    global s
    n=s.count(a)
    assert n==cnt,(n,a[:80])
    s=s.replace(a,b)
import importlib.util
for f in ['patch1.py','patch2.py','patch3.py','patch4.py']:
    try: src=open(f).read()
    except: continue
    exec(src)
open('index.html','w').write(s)
print(len(s))
