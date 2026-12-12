"""Pull the base64 images out of the original single-file portal.
Usage: python3 tools/extract_embedded_images.py original.html workdir
"""
import re,sys,base64,os,io
from PIL import Image
src,out=sys.argv[1],sys.argv[2]
s=open(src,encoding='utf-8',errors='replace').read()
m=re.search(r'const media=\{(.*?)\};\n',s,re.S)
pairs=re.findall(r'"([^"]+)":\s*"data:(image/[a-z]+);base64,([A-Za-z0-9+/=]+)"',m.group(1))
print(len(pairs))
os.makedirs(out+'/raw',exist_ok=True)
for name,mime,b in pairs:
    data=base64.b64decode(b)
    open(f'{out}/raw/{name}','wb').write(data)
    im=Image.open(io.BytesIO(data)); print(name,im.size,im.mode,len(data)//1024,'KB')
