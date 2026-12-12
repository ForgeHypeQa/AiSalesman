"""Bundle demo/ into one self-contained HTML file with every image inlined.
Usage: python3 tools/build_single_file.py demo "dist/Power Ladies Demo.html"
"""
import base64,os,re,json,sys,zipfile
src,out=sys.argv[1],sys.argv[2]
html=open(f'{src}/index.html',encoding='utf-8').read()
css=''.join(open(f'{src}/css/{f}',encoding='utf-8').read()+'\n' for f in ['base.css','app.css'])
order=re.findall(r'<script src="(js/[^"]+)"></script>',html)
js='\n'.join(open(f'{src}/{f}',encoding='utf-8').read() for f in order)
assert '</script' not in js
mime={'.jpg':'image/jpeg','.webp':'image/webp'}
assets={}
for d,_,fs in os.walk(f'{src}/assets'):
    for f in sorted(fs):
        p=os.path.join(d,f); rel=os.path.relpath(p,src).replace(os.sep,'/')
        assets[rel]='data:'+mime[os.path.splitext(f)[1]]+';base64,'+base64.b64encode(open(p,'rb').read()).decode()
head=html[:html.index('<link')]
page=head+'<style>\n'+css+'</style>\n</head>\n<body>\n<div id="root"></div>\n<dialog id="modal"></dialog>\n<div hidden id="toast" role="status"></div>\n<script>window.INLINE_ASSETS='+json.dumps(assets)+';</script>\n<script>\n'+js+'\n</script>\n</body>\n</html>\n'
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
open(out,'w',encoding='utf-8').write(page)
print(len(assets),'images',round(len(page)/1e6,2),'MB')
