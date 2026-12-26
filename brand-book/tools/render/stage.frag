#version 300 es
// A small path tracer for the stage pictures. One lamp, a black satin floor, the round red carpet, pleated velvet and real haze.
precision highp float; precision highp int;
uniform sampler2D prev; uniform vec2 res; uniform int frame, pass; uniform vec3 camPos, camAt; uniform float fov;
uniform vec3 lampPos, lampAt; uniform float lampCos, lampPow, haze, wash; uniform int props, seats, curtain; uniform vec3 drape; uniform float exposure, gap;
out vec4 o; uint seed;
uint hash(){ seed=seed*747796405u+2891336453u; uint w=((seed>>((seed>>28u)+4u))^seed)*277803737u; return (w>>22u)^w; }
float rnd(){ return float(hash())/4294967296.0; }
float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float caps(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
float cyl(vec3 p,float r,float h,float e){ vec2 d=vec2(length(p.xz)-r+e,abs(p.y)-h+e); return min(max(d.x,d.y),0.)+length(max(d,0.))-e; }
float rbox(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float fold(float x,float y){ float s=x+.05*sin(y*.9+x*1.7); return .62*sin(s*7.2+1.1*sin(s*1.7))+.26*sin(s*15.1+2.*sin(s*.8))+.1*sin(s*31.+y*.4); }
float mapD(vec3 p,out int id){ float d=1e5; id=0; float t;
  if(curtain>0){ t=(p.z+4.2-.17*fold(p.x,p.y))*.5; if(t<d){d=t;id=1;} }
  if(curtain>1){ float e=gap-abs(p.x); t=max((abs(p.z-1.7-.16*fold(p.x*1.15+3.,p.y))-.03)*.5,e); if(t<d){d=t;id=2;} }
  if(props>0){ vec3 q=p-vec3(0.,0.012,0.1); t=cyl(q-vec3(0,.014,0),.15,.014,.008); t=min(t,caps(q,vec3(0,.02,0),vec3(0,1.36,0),.011)); t=min(t,caps(q,vec3(0,.84,0),vec3(0,.93,0),.019));
    vec3 a=vec3(0,1.36,0),dir=normalize(vec3(-.12,.55,.62)); t=min(t,caps(q,a,a+dir*.05,.016)); if(t<d){d=t;id=3;}
    t=caps(q,a+dir*.03,a+dir*.19,.0165); if(t<d){d=t;id=4;} t=length(q-(a+dir*.235))-.034; if(t<d){d=t;id=5;} }
  if(props>1){ vec3 q=p-vec3(.72,0.012,-.12); t=cyl(q-vec3(0,.70,0),.17,.02,.012); if(t<d){d=t;id=6;}
    vec3 l=vec3(abs(q.x),q.y,abs(q.z)); t=caps(l,vec3(.10,.69,.10),vec3(.155,0.,.155),.013); vec3 l2=l; t=min(t,caps(l2,vec3(-.2,.27,.133),vec3(.133,.27,.133),.008)); if(t<d){d=t;id=6;} }
  if(seats>0){ for(int r=0;r<2;r++){ float z=5.35+float(r)*.95; float x=p.x+float(r)*.3; float c=clamp(round(x/.6),-8.,8.); vec3 q=vec3(x-c*.6,p.y-.62+float(r)*.1,p.z-z); t=rbox(q-vec3(0,0,-.02*q.y),vec3(.245,.42,.045),.045); if(t<d){d=t;id=7;} } }
  return d; }
bool march(vec3 ro,vec3 rd,float mx,out float t,out int id){ t=.002; for(int i=0;i<150;i++){ vec3 p=ro+rd*t; float d=mapD(p,id); if(d<.0006*max(1.,t*.6)) return true; t+=d; if(t>mx) break; } id=0; return false; }
vec3 nrm(vec3 p){ int k; vec2 e=vec2(.0009,0); return normalize(vec3(mapD(p+e.xyy,k)-mapD(p-e.xyy,k),mapD(p+e.yxy,k)-mapD(p-e.yxy,k),mapD(p+e.yyx,k)-mapD(p-e.yyx,k))); }
struct Hit{ float t; vec3 n,alb,f0; float rough; vec3 sheen; };
bool trace(vec3 ro,vec3 rd,out Hit h){ float t=1e5; int id=0; h.sheen=vec3(0);
  float tf=rd.y<0.?-ro.y/rd.y:1e5; float R=1.6; float tc=rd.y<0.?(.012-ro.y)/rd.y:1e5; vec3 pc=ro+rd*tc; bool onC=tc>.001&&length(pc.xz)<R;
  float mx=min(onC?tc:1e5,tf>.001?tf:1e5); mx=min(mx,24.); float tm; int m; bool hit=march(ro,rd,mx,tm,m);
  if(hit&&tm<mx){ h.t=tm; vec3 p=ro+rd*tm; h.n=nrm(p); if(dot(h.n,rd)>0.)h.n=-h.n; h.f0=vec3(.04); h.rough=.6;
    if(m==1){ h.alb=vec3(.045,.042,.043); h.f0=vec3(0); h.rough=1.; h.sheen=vec3(.05); } else if(m==2){ h.alb=drape; h.f0=vec3(0); h.rough=1.; h.sheen=drape*1.4; }
    else if(m==3){ h.alb=vec3(.02); h.f0=vec3(.5,.49,.48); h.rough=.3; } else if(m==4){ h.alb=vec3(.022); h.rough=.38; }
    else if(m==5){ float g=step(.45,fract(p.x*260.))*step(.45,fract((p.y+p.z)*190.)); h.alb=vec3(.05)+.1*g; h.f0=vec3(.42); h.rough=.42; }
    else if(m==6){ float w=noise(vec3(p.x*90.,p.y*7.,p.z*9.)); h.alb=mix(vec3(.30,.17,.085),vec3(.43,.27,.15),w); h.rough=.42; } else { h.alb=vec3(.012); h.f0=vec3(.02); h.rough=.7; } return true; }
  if(onC){ h.t=tc; vec3 q=pc*vec3(210.,1.,210.); float f=noise(q)*.6+noise(q*2.3)*.4; vec2 g=vec2(noise(q+7.),noise(q+19.))-.5; h.n=normalize(vec3(g.x*.7,1.,g.y*.7)); float edge=smoothstep(R,R-.02,length(pc.xz));
    h.alb=vec3(.47,.0035,.016)*(.62+.55*f)*mix(.6,1.,edge)*(.93+.12*noise(pc*3.1)); h.f0=vec3(0); h.rough=1.; h.sheen=vec3(.05,.0,.004); return true; }
  if(tf<24.&&tf>.001){ h.t=tf; vec3 p=ro+rd*tf; float bx=p.x/.145; float b=floor(bx),fx=fract(bx); float zz=p.z+h1(vec3(b,1.,2.))*2.4; float bz=floor(zz/2.4),fz=fract(zz/2.4); float tone=h1(vec3(b,bz,5.));
    float seam=smoothstep(0.,.014,min(fx,1.-fx))*smoothstep(0.,.0012,min(fz,1.-fz)); float gr=noise(vec3(p.x*120.,0.,p.z*5.+tone*40.));
    h.alb=vec3(.017,.0165,.0165)*(.7+.6*tone)*(.75+.5*gr)*seam; h.f0=vec3(.045)*seam; h.rough=.13+.09*gr+.08*tone+.10*noise(p*vec3(1.3,1.,1.3)); h.n=normalize(vec3((tone-.5)*.012+(gr-.5)*.012,1.,(h1(vec3(bz,b,9.))-.5)*.006)); return true; }
  return false; }
float cone(vec3 p){ vec3 a=normalize(lampAt-lampPos),v=normalize(p-lampPos); float c=dot(a,v); return smoothstep(lampCos,lampCos+.0022,c)*(.82+.18*smoothstep(lampCos,1.,c)); }
vec3 lampS(){ float r=sqrt(rnd())*.07,a=rnd()*6.2832; return lampPos+vec3(cos(a)*r,0.,sin(a)*r); }
bool vis(vec3 p,vec3 q){ vec3 d=q-p; float l=length(d),t; int id; return !march(p,d/l,l-.02,t,id); }
const vec3 LC=vec3(1.,.93,.84);
vec3 brdf(Hit h,vec3 v,vec3 l){ float nl=max(dot(h.n,l),0.),nv=max(dot(h.n,v),.02); if(nl<=0.)return vec3(0); vec3 hv=normalize(v+l); float nh=max(dot(h.n,hv),0.),vh=max(dot(v,hv),0.),a=h.rough*h.rough,a2=a*a,d=nh*nh*(a2-1.)+1.;
  vec3 F=h.f0+(1.-h.f0)*pow(1.-vh,5.)*step(.001,h.f0.x); float D=a2/(3.1416*d*d),k=a*.5; float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k))*.25; return (h.alb/3.1416*(1.-F)+min(D*G,40.)*F+h.sheen*pow(1.-nv,3.)*.6)*nl; }
vec3 direct(vec3 p,Hit h,vec3 v){ vec3 c=vec3(0),q=lampS(),d=q-p; float l2=dot(d,d); vec3 l=d/sqrt(l2); float k=cone(p); vec3 s=p+h.n*.004; if(k>0.&&dot(h.n,l)>0.&&vis(s,q)) c+=LC*lampPow*k/l2*brdf(h,v,l);
  if(wash>0.){ for(int i=0;i<2;i++){ float sx=i==0?-1.:1.; q=vec3(sx*(3.4+rnd()*.8),5.6,-2.9+rnd()*.7); d=q-p; l2=dot(d,d); l=d/sqrt(l2); if(dot(h.n,l)>0.&&vis(s,q)) c+=vec3(1.,.95,.9)*wash/l2*brdf(h,v,l); } } return c; }
float dens(vec3 p){ return haze*(.55+.75*noise(p*vec3(1.1,.7,1.1)+3.)*(.6+.8*noise(p*3.3+9.))); }
vec3 vol(vec3 ro,vec3 rd,float mx){ vec3 a=normalize(lampAt-lampPos); // sample where the ray passes nearest the lamp axis
  float t0=0.,t1=mx; vec3 w=ro-lampPos; float A=dot(rd,a),B=dot(w,a),c2=lampCos*lampCos; float qa=A*A-c2,qb=2.*(A*B-c2*dot(rd,w)),qc=B*B-c2*dot(w,w),D=qb*qb-4.*qa*qc; if(D<=0.)return vec3(0); D=sqrt(D); float x0=(-qb-D)/(2.*qa),x1=(-qb+D)/(2.*qa); if(x0>x1){float z=x0;x0=x1;x1=z;}
  if(qa<0.){t0=max(0.,x0);t1=min(mx,x1);} else return vec3(0); if(t1<=t0)return vec3(0); vec3 s=vec3(0); const int N=3; for(int i=0;i<N;i++){ float t=mix(t0,t1,(float(i)+rnd())/float(N)); vec3 p=ro+rd*t; float k=cone(p); if(k<=0.)continue; vec3 d=lampS()-p; float l2=dot(d,d); vec3 l=d/sqrt(l2); if(!vis(p,p+d))continue; float g=.35,ct=dot(rd,l); float ph=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*ct,1.5)); s+=LC*lampPow*k/l2*ph*dens(p); } return s*(t1-t0)/float(N); }
vec3 path(vec3 ro,vec3 rd){ vec3 L=vec3(0),T=vec3(1); for(int b=0;b<4;b++){ Hit h; bool ok=trace(ro,rd,h); if(b<2) L+=T*vol(ro,rd,ok?h.t:20.); if(!ok)break; vec3 p=ro+rd*h.t,v=-rd; L+=min(T*direct(p,h,v),vec3(b==0?12.:1.2));
    float fr=h.f0.x>0.?h.f0.x+(1.-h.f0.x)*pow(1.-max(dot(h.n,v),0.),5.):0.; float ps=h.f0.x>0.?clamp(fr,.15,.85):0.; ro=p+h.n*.004; float u=rnd(),a=rnd()*6.2832;
    if(rnd()<ps){ float r2=h.rough*h.rough; float ct=sqrt((1.-u)/(1.+(r2*r2-1.)*u)),st=sqrt(1.-ct*ct); vec3 t1=normalize(cross(h.n,abs(h.n.y)<.9?vec3(0,1,0):vec3(1,0,0))),t2=cross(h.n,t1); vec3 m=t1*cos(a)*st+t2*sin(a)*st+h.n*ct; rd=reflect(rd,m); if(dot(rd,h.n)<=0.)break; T*=fr/ps*(h.f0/max(h.f0.x,1e-4)); }
    else { float r=sqrt(u); vec3 t1=normalize(cross(h.n,abs(h.n.y)<.9?vec3(0,1,0):vec3(1,0,0))),t2=cross(h.n,t1); rd=normalize(t1*cos(a)*r+t2*sin(a)*r+h.n*sqrt(1.-u)); T*=h.alb/(1.-ps); }
    if(max(T.x,max(T.y,T.z))<.003)break; } return L; }
void main(){ ivec2 px=ivec2(gl_FragCoord.xy); seed=uint(px.x)*1973u+uint(px.y)*9277u+uint(frame+pass*4096)*26699u+1u; hash(); hash(); vec3 f=normalize(camAt-camPos),r=normalize(cross(f,abs(f.y)>.99?vec3(0,0,-1):vec3(0,1,0))),u=cross(r,f); vec3 c=vec3(0);
  vec2 uv=(gl_FragCoord.xy+vec2(rnd()+rnd()-1.,rnd()+rnd()-1.)*.75-.5*res)/res.y*2.*tan(fov*.5); c=path(camPos,normalize(f+r*uv.x+u*uv.y)); if(any(isnan(c))||any(isinf(c)))c=vec3(0); c=min(c,vec3(2.5)); vec4 q=texelFetch(prev,px,0); o=q+vec4(c,1.); }
