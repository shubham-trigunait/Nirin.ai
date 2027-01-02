"""Renders the landing page's pictures: python3 topics.py <size> <samples per side> <folder> [names]. Needs Chrome, for WebGL."""
import sys,base64,io,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
S,AA,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; only=sys.argv[4:]
#        scene, ground, deep, second
ALL=dict(product=(0,'#cfe6fa','#3f8fd8','#ffb25c'),marketing=(1,'#fbd9e3','#dd5f8d','#ffc766'),finance=(2,'#fbeac6','#dd9a35','#f4c04e'),shipping=(3,'#c9ecec','#1b95a0','#ff8a5c'),
 design=(4,'#fcdccc','#ef8356','#f2a3bb'),software=(5,'#d2eedd','#3fa67c','#ffc459'),psychology=(6,'#f8d8e6','#e07fa9','#e07fa9'),science=(7,'#dcdcfa','#7275da','#ffc766'),climate=(8,'#dcefd0','#6fae57','#ffc85a'),
 quick=(9,'#d6eafa','#3f8fd8','#ff9a62'),clean=(10,'#d6eafa','#3f8fd8','#3f8fd8'))
rgb=lambda h:[int(h[i:i+2],16)/255 for i in (1,3,5)]
js="""([src,S,jx,jy,C,D,W])=>{const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('webgl',{preserveDrawingBuffer:true});const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(o));return o};const p=g.createProgram();g.attachShader(p,sh(g.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));g.attachShader(p,sh(g.FRAGMENT_SHADER,src));g.linkProgram(p);g.useProgram(p);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);const a=g.getAttribLocation(p,'a');g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
const u=n=>g.getUniformLocation(p,n);g.uniform2f(u('R'),S,S);g.uniform2f(u('J'),jx,jy);g.uniform3f(u('C'),...C);g.uniform3f(u('D'),...D);g.uniform3f(u('W'),...W);g.enable(g.SCISSOR_TEST);for(let y=0;y<S;y+=64){g.scissor(0,y,S,64);g.drawArrays(g.TRIANGLES,0,3);g.finish();}const r=c.toDataURL('image/png');g.getExtension('WEBGL_lose_context').loseContext();return r}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); pg=b.new_page(); pg.set_default_timeout(0)
    for name,(n,*cols) in ALL.items():
        if only and name not in only: continue
        src=f'#define SCENE {n}\n'+open('topics.frag').read(); acc=0
        for i in range(AA):
            for k in range(AA): acc=acc+np.asarray(Image.open(io.BytesIO(base64.b64decode(pg.evaluate(js,[src,S,(i+.5)/AA-.5,(k+.5)/AA-.5,*map(rgb,cols)]).split(',')[1]))).convert('RGB'),float)
        Image.fromarray((acc/AA**2+.5).astype('uint8')).save(f'{out}/{name}.webp',quality=86,method=6); print(name,flush=True)
