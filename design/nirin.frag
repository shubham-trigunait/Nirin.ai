precision highp float;
uniform vec2 R; uniform vec2 J;
// Signed-distance model of Nirin. Units: the head is about 1.7 tall.
float ell(vec3 p, vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
float tor(vec3 p,vec2 t){ return length(vec2(length(p.xz)-t.x,p.y))-t.y; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
vec2 U(vec2 a,vec2 b){ return a.x<b.x?a:b; }
vec3 hp(vec3 p){ p.y+=.55; p.xy*=rot(-.07); p.y-=.55; p.xz*=rot(.10); return p; }
float headS(vec3 q){ float d=ell(q-vec3(0,.06,0),vec3(.76,.84,.73)); d=smin(d,ell(q-vec3(0,-.30,.12),vec3(.56,.48,.54)),.25); return d; }
float smile(vec3 q){ vec3 m=q-vec3(0,-.19,.0); float a=atan(m.x,-m.y); a=clamp(a,-.78,.78); vec2 c=vec2(sin(a),-cos(a))*.215; float z=.735-.25*c.x*c.x; return length(vec3(m.xy-c,(m.z-z+.03)*.8))-.0205; }
vec2 map(vec3 p){
  vec3 q=hp(p); vec3 s=vec3(abs(q.x),q.yz);
  float face=headS(q); face=smin(face,ell(q-vec3(0,-.13,.755),vec3(.055,.05,.06)),.09);
  vec2 r=vec2(face,1.);
  // hair: a rounded bob with the face opened out of it, and a side-swept fringe
  float h=ell(q-vec3(0,.16,-.10),vec3(.945,.975,.91));
  h=smin(h,ell(q-vec3(0,-.34,-.16),vec3(.955,.60,.79)),.35);
  h=smax(h,-(q.y+.80),.18);
  float open=ell(q-vec3(.0,-.20,.95),vec3(.655,.80,.95));
  h=smax(h,-open,.12);
  float fr=ell(q-vec3(0,.10,.02),vec3(.865,.93,.835));
  float cut=q.y-.30-.34*q.x-.42*max(q.x-.22,0.)*-3.4; // higher on one side, falling on the other
  fr=smax(fr,-cut,.07); fr=smax(fr,-(q.z+.05),.1);
  h=smin(h,fr,.07);
  float st=atan(q.x-.18,abs(q.z)+.35)*1.; h+=(.0065*sin(st*19.)+.003*sin(st*43.+1.))*smoothstep(1.12,.70,q.y);
  r=U(r,vec2(h,2.));
  r=U(r,vec2(ell(s-vec3(.285,.02,.655),vec3(.088,.114,.06)),3.));
  r=U(r,vec2(min(length(q-vec3(-.255,.062,.722)),length(q-vec3(.315,.062,.706)))-.024,4.));
  r=U(r,vec2(smile(q),5.));
  r=U(r,vec2(cap(p,vec3(0,-.6,-.06),vec3(0,-1.2,-.08),.255),1.));
  float body=ell(p-vec3(0,-1.98,-.10),vec3(1.24,.90,.66)); body=smin(body,ell(p-vec3(0,-1.35,-.08),vec3(.5,.3,.4)),.35);
  r=U(r,vec2(body,7.));
  vec3 c=p-vec3(0,-1.13,-.05); c.yz*=rot(-.22); r=U(r,vec2(tor(c,vec2(.375,.092)),8.));
  return r;
}
vec3 N(vec3 p){ vec2 e=vec2(.0012,0); return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x)); }
float shadow(vec3 o,vec3 d){ float r=1.,t=.04; for(int i=0;i<48;i++){ float h=map(o+d*t).x; r=min(r,7.*h/t); t+=clamp(h,.02,.16); if(r<.002||t>4.)break; } r=clamp(r,0.,1.); return r*r*(3.-2.*r); }
float ao(vec3 p,vec3 n){ float o=0.,w=1.; for(int i=0;i<6;i++){ float h=.02+.11*float(i); o+=(h-map(p+n*h).x)*w; w*=.72; } return clamp(1.-1.15*o,0.,1.); }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 shade(vec2 f){
  vec2 uv=(2.*(f)-R)/R.y;
  vec3 ro=vec3(0,-.20,7.2), rd=normalize(vec3(uv*vec2(.222)+vec2(0,-.012),-1.));
  vec3 bg=mix(lin(vec3(.985,.80,.865)),lin(vec3(.90,.62,.80)),clamp(length(uv-vec2(-.25,.35))*.55,0.,1.));
  float t=5.; vec2 h=vec2(1.); bool hit=false;
  for(int i=0;i<160;i++){ h=map(ro+rd*t); if(h.x<.0006){hit=true;break;} t+=h.x*.75; if(t>11.)break; }
  if(!hit) return bg;
  vec3 p=ro+rd*t,n=N(p),v=-rd,q=hp(p);
  vec3 al; float gl=40.,sp=.25,sss=0.;
  if(h.y<1.5){ al=lin(vec3(.985,.775,.665)); float bl=smoothstep(.24,.03,length((vec3(abs(q.x),q.y,0)-vec3(.43,-.20,0))*vec3(1,1.25,1)))*step(0.,q.z)*step(-.7,q.y); al=mix(al,lin(vec3(.98,.56,.64)),bl*.62); sss=1.; sp=.16; gl=24.; }
  else if(h.y<2.5){ al=mix(lin(vec3(.27,.14,.50)),lin(vec3(.43,.25,.69)),smoothstep(-.6,1.,q.y)); sp=.38; gl=30.; }
  else if(h.y<3.5){ al=lin(vec3(.15,.09,.24)); sp=1.3; gl=160.; }
  else if(h.y<4.5){ return vec3(1.); }
  else if(h.y<5.5){ al=lin(vec3(.56,.17,.28)); sp=.3; }
  else if(h.y<6.5){ al=lin(vec3(.33,.19,.55)); }
  else if(h.y<7.5){ al=lin(vec3(.47,.29,.74)); sp=.14; gl=16.; }
  else { al=lin(vec3(1.,.95,.87)); sp=.15; gl=20.; }
  vec3 L=normalize(vec3(-.55,.85,.95)),F=normalize(vec3(.9,.15,.7)),B=normalize(vec3(.75,.55,-.75));
  float sh=shadow(p+n*.012,L),a=ao(p,n);
  float wrap=sss*.22; float d=max((dot(n,L)+wrap)/(1.+wrap),0.);
  vec3 c=al*(d*mix(sss*.10,1.,sh)*vec3(1.42,1.30,1.20));
  c+=al*max(dot(n,F),0.)*a*vec3(.42,.30,.46);
  c+=al*(.5+.5*n.y)*a*vec3(.52,.47,.60)+al*(.5-.5*n.y)*a*vec3(.34,.20,.27);
  c+=sss*al*vec3(.20,.05,.04)*(1.-sh)*d;
  vec3 H=normalize(L+v); c+=sp*pow(max(dot(n,H),0.),gl)*sh*vec3(1.,.96,.92);
  float fr=pow(1.-max(dot(n,v),0.),3.5); c+=fr*a*(.30+.9*max(dot(n,B),0.))*vec3(1.,.66,.84)*.75;
  return c;
}
void main(){ vec3 c=shade(gl_FragCoord.xy+J); c=c*(1.+c*.06)/(1.+c*.30); gl_FragColor=vec4(pow(clamp(c*1.08,0.,1.),vec3(1./2.2)),1.); }
