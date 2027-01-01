import sys,base64,io,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
S=int(sys.argv[1]); AA=int(sys.argv[2]); out=sys.argv[3]
html="<canvas id=c></canvas>"
js="""([src,S,jx,jy])=>{const c=document.getElementById('c');if(!window.g){c.width=c.height=S;const g=window.g=c.getContext('webgl',{preserveDrawingBuffer:true});const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(o));return o};const p=window.p=g.createProgram();g.attachShader(p,sh(g.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));g.attachShader(p,sh(g.FRAGMENT_SHADER,src));g.linkProgram(p);g.useProgram(p);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.bindAttribLocation(p,0,'a');g.vertexAttribPointer(g.getAttribLocation(p,'a'),2,g.FLOAT,false,0,0);}
g.viewport(0,0,S,S);g.uniform2f(g.getUniformLocation(p,'R'),S,S);g.uniform2f(g.getUniformLocation(p,'J'),jx,jy);g.enable(g.SCISSOR_TEST);for(let y=0;y<S;y+=64){g.scissor(0,y,S,64);g.drawArrays(g.TRIANGLES,0,3);g.finish();}return c.toDataURL('image/png')}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(); pg.set_default_timeout(0); pg.set_content(html); acc=0
    for i in range(AA):
        for k in range(AA):
            u=pg.evaluate(js,[open('nirin.frag').read(),S,(i+.5)/AA-.5,(k+.5)/AA-.5]); acc=acc+np.asarray(Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'),float)
Image.fromarray((acc/AA**2+.5).astype('uint8')).save(out)
