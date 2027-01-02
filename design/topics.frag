precision highp float;
uniform vec2 R; uniform vec2 J; uniform vec3 C; uniform vec3 D; uniform vec3 W;
// One small ceramic object per topic, in the same light as Nirin. SCENE picks it. C: ground, D: deep colour, W: second colour.
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
float cap2(vec3 p,vec3 a,vec3 b,float r,float s){ vec3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(r,s,h); }
float cyl(vec3 p,float r,float h,float e){ vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h)+e; return min(max(d.x,d.y),0.)+length(max(d,0.))-e; } // upright
float cone(vec3 p,float h,float a,float b,float e){ vec2 q=vec2(length(p.xz),p.y); float r=mix(a,b,clamp((q.y+h)/(2.*h),0.,1.)); vec2 d=vec2((q.x-r)*.9,abs(q.y)-h)+e; return min(max(d.x,d.y),0.)+length(max(d,0.))-e; }
float tor(vec3 p,vec2 t){ return length(vec2(length(p.xz)-t.x,p.y))-t.y; }
float ell(vec3 p,vec3 r){ float k0=length(p/r),k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
vec2 U(vec2 a,vec2 b){ return a.x<b.x?a:b; }
vec2 map(vec3 p){
  vec2 r=vec2(1e3,0.);
#if SCENE==0
  // blocks, the top one being put in place
  p.yz*=rot(-.42); p.xz*=rot(.62); p.y+=.12;
  r=U(r,vec2(box(p-vec3(-.43,-.52,0),vec3(.40,.36,.40),.1),2.)); r=U(r,vec2(box(p-vec3(.43,-.52,0),vec3(.40,.36,.40),.1),1.));
  r=U(r,vec2(box(p-vec3(-.43,.24,0),vec3(.40,.36,.40),.1),3.));
  vec3 q=p-vec3(.52,.50,.05); q.xy*=rot(.28); r=U(r,vec2(box(q,vec3(.40,.36,.40),.1),4.));
#elif SCENE==1
  // megaphone
  p.xz*=rot(-.62); p.xy*=rot(-.20); vec3 q=p; q.x+=.06; q=vec3(q.y,q.x,q.z);
  float o=cone(q,.60,.24,.74,.05); o=max(o,-cone(q-vec3(0,.16,0),.60,.12,.72,.02)); r=U(r,vec2(o,1.)); r=U(r,vec2(tor(q-vec3(0,.60,0),vec2(.72,.075)),2.));
  r=U(r,vec2(cyl(q-vec3(0,-.78,0),.30,.24,.08),2.)); r=U(r,vec2(length(q-vec3(0,.18,0))-.20,4.));
  r=U(r,vec2(cap(p,vec3(-.42,-.30,0),vec3(-.52,-.86,0),.13),3.));
#elif SCENE==2
  // coins
  p.yz*=rot(-.45); p.y+=.10; 
  for(int k=0;k<3;k++){ float i=float(k); vec3 b=p-vec3(-.72+.72*i,-.78,.10*abs(i-1.)-.05); float n=i<.5?2.:i<1.5?4.:6.; float y=clamp(floor(b.y/.225+.5),0.,n-1.); vec3 c=b-vec3(.03*sin(y*2.3+i),y*.225,.02*cos(y*3.)); float d=cyl(c,.33,.10,.035); d=max(d,-cyl(c-vec3(0,.10,0),.24,.02,.01)); r=U(r,vec2(d*.9,i<.5?1.:i<1.5?3.:4.)); }
#elif SCENE==3
  // container ship
  p.yz*=rot(-.38); p.xz*=rot(.58); p.y+=.10; p*=.92;
  float w=.34*(1.-smoothstep(.55,1.28,p.x)*.9), l=-.62+.16*smoothstep(.6,1.25,p.x);
  float h=box(p-vec3(.02,-.55,0),vec3(1.24,.24,.36),.06); h=smax(h,abs(p.z)-w-.10*(p.y+.55),.05); r=U(r,vec2(h,p.y<-.60?4.:2.));
  for(int k=0;k<4;k++){ float i=float(k); for(int j=0;j<2;j++){ float s=float(j)*2.-1.; for(int m=0;m<3;m++){ float y=float(m); if(k==3&&m==2) continue; vec3 c=vec3(-.42+.37*i,-.20+.245*y,.17*s); float t=mod(i*2.+y*3.+float(j),4.); r=U(r,vec2(box(p-c,vec3(.172,.112,.155),.022),t<.5?1.:t<1.5?3.:t<2.5?4.:5.)); } } }
  r=U(r,vec2(box(p-vec3(-.88,.10,0),vec3(.17,.44,.30),.05),1.)); r=U(r,vec2(box(p-vec3(-.88,.38,0),vec3(.185,.06,.31),.03),5.)); r=U(r,vec2(cyl(p-vec3(-1.02,.66,0),.07,.14,.02),4.));
  h=0.*l;
#elif SCENE==4
  // pencil and the line it drew
  vec3 q=p-vec3(.10,.16,0); q.xz*=rot(.3); q.xy*=rot(-.62); q.xz*=rot(.4);
  float a=atan(q.x,q.z),g=length(q.xz); float hx=g*cos(mod(a+.5236,1.0472)-.5236);
  float b=max(hx-.20,abs(q.y-.15)-.68); r=U(r,vec2(b-.02,2.)); r=U(r,vec2(cyl(q-vec3(0,.93,0),.222,.10,.02),5.)); r=U(r,vec2(cyl(q-vec3(0,1.10,0),.215,.13,.08),4.));
  r=U(r,vec2(cone(q-vec3(0,-.72,0),.20,.075,.215,.01),1.)); r=U(r,vec2(cone(q-vec3(0,-.96,0),.07,.012,.08,.008),5.));
  float x=clamp(p.x,-.95,.0); float s=length(vec3(p.x-x,p.y+.84-.10*sin(x*9.),p.z))-.065; r=U(r,vec2(s*.7,3.));
#elif SCENE==5
  // < / >
  p.xz*=rot(.45); p.yz*=rot(-.18); vec3 s=vec3(abs(p.x),p.y,p.z); 
  float d=min(cap(s,vec3(.56,.48,0),vec3(1.0,0,0),.155),cap(s,vec3(1.0,0,0),vec3(.56,-.48,0),.155)); r=U(r,vec2(d,p.x<0.?1.:3.)); r=U(r,vec2(cap(p,vec3(.20,.66,0),vec3(-.20,-.66,0),.155),4.));
#elif SCENE==6
  // two speech bubbles
  p.xz*=rot(.28); vec3 q=p-vec3(-.28,.26,-.14); float d=box(q,vec3(.68,.47,.24),.235); d=smin(d,cap2(q,vec3(-.28,-.3,0),vec3(-.52,-.70,0),.17,.03),.1); r=U(r,vec2(d,2.));
  for(int k=0;k<3;k++) r=U(r,vec2(length(q-vec3(-.28+.28*float(k),.05,.235))-.088,1.));
  q=p-vec3(.38,-.38,.26); d=box(q,vec3(.56,.38,.22),.215); d=smin(d,cap2(q,vec3(.24,-.24,0),vec3(.44,-.56,0),.15,.03),.1); r=U(r,vec2(d,1.));
  vec3 m=q-vec3(0,.06,.21); float a=clamp(atan(m.x,-m.y),-.95,.95); r=U(r,vec2(length(m-vec3(.19*sin(a),-.19*cos(a),0))-.034,4.)); r=U(r,vec2(length(vec3(abs(q.x)-.15,q.y-.09,q.z-.21))-.048,5.));
#elif SCENE==7
  // ringed planet and a moon
  float d=length(p)-.66; float b=sin(p.y*9.+p.x*1.6+.6); r=U(r,vec2(d,b>.45?3.:2.));
  vec3 q=p; q.xy*=rot(.36); q.yz*=rot(-.36); float g=length(q.xz); float k=max(abs(q.y)-.022,max(g-1.16,.86-g)); r=U(r,vec2(k-.02,1.)); r=U(r,vec2(length(p-vec3(.86,.72,.1))-.15,4.));
#elif SCENE==8
  // wind turbines on a hill
  p*=1.1; p.y-=.06;
  r=U(r,vec2(ell(p-vec3(0,-.86,0),vec3(1.02,.16,.62)),3.)); r=U(r,vec2(ell(p-vec3(-.50,-.84,.24),vec3(.46,.16,.34)),2.));
  for(int k=0;k<2;k++){ float z=float(k); vec3 q=p-(k==0?vec3(.22,.34,0):vec3(-.60,-.10,.3)); float s=k==0?1.:.58; q/=s; q.xz*=rot(.3); float d=cap2(q,vec3(0,-1.25,-.1),vec3(0,0,-.1),.075,.045); d=min(d,length(q-vec3(0,0,-.02))-.10); vec3 b=q; b.xy*=rot(.35+z*.5); float a=atan(b.x,b.y); a=mod(a+1.0472,2.0944)-1.0472; float l=length(b.xy); vec3 e=vec3(sin(a)*l,cos(a)*l,b.z-.05); d=min(d,ell(e-vec3(.02,.38,0),vec3(.085,.40,.035))); r=U(r,vec2(d*s,1.)); }
  r=U(r,vec2(length(p-vec3(-.72,.66,-.3))-.22,4.));
#elif SCENE==9
  // stopwatch
  p.xz*=rot(.42); p.yz*=rot(-.12); vec3 q=vec3(p.x,p.z,p.y+.14); r=U(r,vec2(cyl(q,.80,.20,.11),2.)); r=U(r,vec2(cyl(q-vec3(0,.19,0),.64,.03,.015),1.));
  r=U(r,vec2(cyl(p-vec3(0,.80,0),.10,.16,.03),3.)); r=U(r,vec2(cyl(p-vec3(0,.98,0),.20,.09,.04),4.)); vec3 k=p; k.y+=.14; k.xy*=rot(-.72); r=U(r,vec2(cyl(k-vec3(0,.90,0),.10,.10,.03),4.));
  vec3 f=p-vec3(0,-.14,.245); r=U(r,vec2(cap(f,vec3(0),vec3(.27,.34,0),.045),4.)); r=U(r,vec2(length(f)-.085,5.)); float a=atan(f.x,f.y),n=floor(a/1.5708+.5)*1.5708; r=U(r,vec2(length(vec3(f.xy-.50*vec2(sin(n),cos(n)),f.z+.01))-.045,5.));
#elif SCENE==10
  // shield with a tick
  p.xz*=rot(.40); p.yz*=rot(-.08); vec2 u=vec2(abs(p.x),p.y-.04); float a=max(length(u-vec2(-.42,.15))-1.20,u.y-.62-.10*cos(u.x*3.4)); a=smax(a,u.x-.72,.08); float d=length(max(vec2(a+.12,abs(p.z)-.12),0.))+min(max(a+.12,abs(p.z)-.12),0.)-.12; r=U(r,vec2(d*.9,2.));
  float i=length(max(vec2(a+.24,abs(p.z-.10)-.13),0.))+min(max(a+.24,abs(p.z-.10)-.13),0.)-.04; r=U(r,vec2(i*.9,1.));
  vec3 t=p-vec3(0,-.02,.30); r=U(r,vec2(min(cap(t,vec3(-.28,.02,0),vec3(-.07,-.20,0),.075),cap(t,vec3(-.07,-.20,0),vec3(.32,.26,0),.075)),4.));
#endif
  return r;
}
vec3 N(vec3 p){ vec2 e=vec2(.0015,0); return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x)); }
float shadow(vec3 o,vec3 d){ float r=1.,t=.04; for(int i=0;i<44;i++){ float h=map(o+d*t).x; r=min(r,7.*h/t); t+=clamp(h,.02,.16); if(r<.002||t>4.)break; } r=clamp(r,0.,1.); return r*r*(3.-2.*r); }
float ao(vec3 p,vec3 n){ float o=0.,w=1.; for(int i=0;i<6;i++){ float h=.02+.09*float(i); o+=(h-map(p+n*h).x)*w; w*=.72; } return clamp(1.-.95*o,0.,1.); }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec4 shade(vec2 f){
  vec2 uv=(2.*f-R)/R.y; vec3 ro=vec3(0,0,8.),rd=normalize(vec3(uv*.1875,-1.));
  float t=6.; vec2 h; bool hit=false;
  for(int i=0;i<200;i++){ h=map(ro+rd*t); if(h.x<.0008){hit=true;break;} t+=h.x*.7; if(t>10.5)break; }
  if(!hit){ vec2 g=vec2(uv.x/.72,(uv.y+.86)/.085); return vec4(C*(1.-.26*exp(-dot(g,g)*1.3)*D.x*0.-.20*exp(-dot(g,g)*1.3)),0.); }
  vec3 p=ro+rd*t,n=N(p),v=-rd,al; float sp=.5,gl=60.;
  if(h.y<1.5) al=lin(vec3(.97,.98,1.)); else if(h.y<2.5) al=lin(D); else if(h.y<3.5) al=lin(mix(D,vec3(1),.52)); else if(h.y<4.5) al=lin(W); else { al=lin(vec3(.10,.22,.36)); sp=.9; }
  vec3 L=normalize(vec3(-.55,.85,.95)),F=normalize(vec3(.9,.15,.7)),B=normalize(vec3(.75,.55,-.75));
  float sh=shadow(p+n*.012,L),a=ao(p,n),d=max(dot(n,L),0.);
  vec3 c=al*d*sh*vec3(1.30,1.26,1.22)+al*max(dot(n,F),0.)*a*vec3(.34,.38,.44)+al*(.5+.5*n.y)*a*vec3(.50,.54,.60)+al*(.5-.5*n.y)*a*(.16+.26*lin(C));
  c+=sp*pow(max(dot(n,normalize(L+v)),0.),gl)*sh; c+=pow(1.-max(dot(n,v),0.),3.5)*a*(.22+.8*max(dot(n,B),0.))*.6;
  return vec4(c,1.);
}
void main(){ vec4 s=shade(gl_FragCoord.xy+J); vec3 c=s.rgb; if(s.a>.5){ c=c*(1.+c*.06)/(1.+c*.28); c=pow(clamp(c*1.06,0.,1.),vec3(1./2.2)); } gl_FragColor=vec4(c,1.); }
