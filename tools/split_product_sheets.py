"""Split the 2x2 AI-styled sheets into one image per product and sort images into folders.
Usage: python3 tools/split_product_sheets.py workdir demo/assets  (images land in demo/assets/images)
"""
import os,shutil,sys
from PIL import Image
raw,dst=sys.argv[1]+'/raw',sys.argv[2]
for d in ['brand','banners','products','shop-photos']: os.makedirs(f'{dst}/images/{d}',exist_ok=True)
shutil.copy(f'{raw}/1000476192.jpg',f'{dst}/images/brand/power-ladies-logo.jpg')
shutil.copy(f'{raw}/campaign.webp',f'{dst}/images/banners/saree-edit.webp')
shutil.copy(f'{raw}/wraps.webp',f'{dst}/images/banners/winter-layers.webp')
sheets=['originals','classic','originals','classic','classic','originals','classic','originals']
ks=[0,0,1,1,2,2,3,3]
for s in ['sarees','occasion','winter','prints','heritage','everyday']:
    for k in range(4): sheets.append(s); ks.append(k)
for i,(s,k) in enumerate(zip(sheets,ks)):
    im=Image.open(f'{raw}/{s}.webp'); w,h=im.size; hw,hh=w//2,h//2
    x=hw if k%2 else 0; y=hh if k>1 else 0
    im.crop((x,y,x+hw,y+hh)).save(f'{dst}/images/products/A{101+i}.webp',quality=90,method=4)
for f in sorted(os.listdir(raw)):
    if f.startswith('1000476') and f!='1000476192.jpg': shutil.copy(f'{raw}/{f}',f'{dst}/images/shop-photos/{f}')
def sheet(files,cols,tw,th,out,label=True):
    rows=(len(files)+cols-1)//cols
    S=Image.new('RGB',(cols*(tw+6),rows*(th+20)),'white'); d=ImageDraw.Draw(S)
    for j,f in enumerate(files):
        im=Image.open(f).convert('RGB'); im.thumbnail((tw,th))
        x,y=(j%cols)*(tw+6),(j//cols)*(th+20); S.paste(im,(x,y+16)); d.text((x+2,y+2),os.path.basename(f)[:22],fill='red')
    S.save(out,quality=85)
print('done')
