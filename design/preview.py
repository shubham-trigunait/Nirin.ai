"""The picture people see when a link to Nirin is shared: python3 preview.py (from this folder)."""
import base64,glob
from playwright.sync_api import sync_playwright
b=lambda p,t:f"data:{t};base64,"+base64.b64encode(open(p,'rb').read()).decode()
font=[f for f in glob.glob('../node_modules/@fontsource-variable/hanken-grotesk/files/*latin-wght-normal.woff2') if 'ext' not in f][0]
im=lambda n:b(f'../public/topics/{n}.webp','image/webp')
tiles=''.join(f'<img src="{im(n)}" style="left:{x}px;top:{y}px">' for n,x,y in (('shipping',650,-36),('science',930,-96),('product',650,244),('psychology',930,184),('marketing',650,500),('design',930,464)))
html=f"""<style>@font-face{{font-family:H;src:url({b(font,'font/woff2')});font-weight:100 900}}*{{margin:0;box-sizing:border-box}}body{{width:1200px;height:630px;background:#fdfeff;font-family:H;color:#12314f;position:relative;overflow:hidden}}
.t img{{position:absolute;width:260px;height:260px;border-radius:60px;box-shadow:0 0 0 5px #fff,0 0 0 6px rgb(40 105 160/.14),0 22px 34px -18px rgb(25 80 130/.5)}}
.w{{position:absolute;left:64px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center}} .n{{display:flex;align-items:center;gap:22px;font-size:50px;font-weight:750;letter-spacing:-.02em;margin-bottom:30px}} .n img{{width:112px;border-radius:50%;box-shadow:0 0 0 6px #fff,0 14px 26px -10px rgb(25 80 130/.55)}}
h1{{font-size:118px;line-height:.95;font-weight:800;letter-spacing:-.04em}} p{{font-size:37px;line-height:1.28;margin-top:28px;font-weight:500}}</style>
<div class=t>{tiles}</div><div class=w><div class=n><img src="{b('../public/nirin.webp','image/webp')}">Nirin</div><h1>Scroll<br>better</h1><p>Short videos and articles picked for your job and interests</p></div>"""
with sync_playwright() as p:
    g=p.chromium.launch().new_page(viewport=dict(width=1200,height=630)); g.set_content(html); g.evaluate("document.fonts.ready"); g.wait_for_timeout(300); g.screenshot(path='../public/preview.jpg',type='jpeg',quality=88)
