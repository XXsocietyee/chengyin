/* 真实地图 2/3：把 scene.py 的城画出来。一条光线一条光线地算，墙是准的，灯是真的一盏盏在照。
   cc -O3 -ffast-math -march=native render.c -o render -lpthread -lm
   render <场景.bin> <出.raw> 宽 高 每像素几条 线程 目标x 目标y 高度 俯角 朝向(北0东90) 竖视角 天气(0雨 1月夜停灯 2大雪停电 3白天，给刻版画用) [裁剪 x0 y0 w h]
   光分五层存（天光 路灯 霓虹店面 泛光 窗和车），调光、换主题不用重算。 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
typedef float f3 __attribute__((ext_vector_type(3)));
#define NL 5
typedef struct {f3 v[NL];} Rad;
enum {OLD,HOUSE,OFFICE,TOWER,ROOFBOX,CAR,SIGN,DECK,BOAT,TRUSS,TANK,SCREEN,COPPER,STONE,UMB};
enum {GND,ASP,WAT,GRN,WHT,YEL,PRO,LAN};
typedef struct {float z0,z1,ty,fl,e0,en,sd,r,g,b,cx,cy,ax,ay,p0,p1;} Prism;
typedef struct {float x0,y0,x1,y1,u,L,pr,fl;} Edge;
typedef struct {float x,y,z,rad,r,g,b,k;} Light;
typedef struct {float x,y,z,r;} Ball;
static float X0,Y0,X1,Y1;static int GW,GH;static uint8_t*mat;static Prism*P;static Edge*E;static Light*L;static Ball*Q;static int32_t*SD;static int nP,nE,nL,nQ,WX;
#define CS 8.f
static int CW,CH;static int*ce,*cei,*cp,*cpi,*cb,*cbi,*cl,*cli,*cw_,*cwi;static float*cz;
#define WR 130.f
static inline float cl1(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline float ss(float a,float b,float x){x=cl1((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static inline float dt(f3 a,f3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline f3 nz(f3 a){return a/sqrtf(dt(a,a)+1e-12f);}
static inline f3 F3(float a,float b,float c){return (f3){a,b,c};}
static inline uint32_t hu(uint32_t a){a^=a>>16;a*=0x7feb352dU;a^=a>>15;a*=0x846ca68bU;a^=a>>16;return a;}
static inline float h3(int a,int b,int c){return (hu((uint32_t)a*73856093U^hu((uint32_t)b*19349663U^hu((uint32_t)c*83492791U)))>>8)/16777216.f;}
static float ns(float x,float y,int s){int i=floorf(x),j=floorf(y);float a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);return (h3(i,j,s)*(1-a)+h3(i+1,j,s)*a)*(1-b)+(h3(i,j+1,s)*(1-a)+h3(i+1,j+1,s)*a)*b;}
static float fbm(float x,float y,int s){return ns(x,y,s)*.5f+ns(x*2.03f,y*2.03f,s+1)*.27f+ns(x*4.1f,y*4.1f,s+2)*.15f+ns(x*8.3f,y*8.3f,s+3)*.08f;}
typedef struct {uint32_t s;} Rng;static inline float rf(Rng*r){r->s^=r->s<<13;r->s^=r->s>>17;r->s^=r->s<<5;return (r->s>>8)/16777216.f;}
typedef struct {float t;int k,id,e;float u;f3 n;} Hit; /* k:0 没有 1 地 2 墙 3 顶 4 树 */
/* 钢桁架：两跨，上弦拱起；返回这一点是不是钢 */
static int truss(float u,float z,float len){float h=len/2,s=fmodf(u,h)/h,top=5.f+7.5f*powf(sinf(M_PI*cl1(s,.02f,.98f)),.7f);if(z>top||z<0)return 0;if(z>top-.7f||z<1.1f)return 1;float c=h/10,a=fmodf(u,c)/c;int i=u/c;if(a<.09f||a>.95f)return 1;float d=(i&1)?a:1-a;return fabsf(z/top-d)<.07f;}
static int inP(const Prism*p,float x,float y,float*dm){int r=0;float m=1e9;const Edge*e=E+(int)p->e0;for(int i=0;i<(int)p->en;i++,e++){if((e->y0>y)!=(e->y1>y)&&x<(e->x1-e->x0)*(y-e->y0)/(e->y1-e->y0)+e->x0)r^=1;if(dm){float dx=e->x1-e->x0,dy=e->y1-e->y0,t=cl1(((x-e->x0)*dx+(y-e->y0)*dy)/(e->L*e->L+1e-9f),0,1),a=x-e->x0-dx*t,b=y-e->y0-dy*t;a=a*a+b*b;if(a<m)m=a;}}if(dm)*dm=sqrtf(m);return r;}
static int trace(f3 o,f3 d,float tmax,Hit*h,int any){
  h->k=0;h->t=tmax;float tn=0;if(d.z<-1e-6f){float tz=-o.z/d.z;if(tz<h->t&&tz>1e-3f){h->t=tz;h->k=1;h->n=F3(0,0,1);}if(o.z>290)tn=(290-o.z)/d.z;}else if(o.z>290)return 0;
  float ix=1/(fabsf(d.x)<1e-7f?1e-7f:d.x),iy=1/(fabsf(d.y)<1e-7f?1e-7f:d.y);
  {float a=(X0-o.x)*ix,b=(X1-o.x)*ix,c=(Y0-o.y)*iy,e=(Y1-o.y)*iy;float lo=fmaxf(fminf(a,b),fminf(c,e)),hi=fminf(fmaxf(a,b),fmaxf(c,e));if(lo>tn)tn=lo;if(hi<tn||tn>h->t)return h->k!=0;}
  float px=o.x+d.x*(tn+1e-3f)-X0,py=o.y+d.y*(tn+1e-3f)-Y0;int cx=px/CS,cy=py/CS,sx=d.x>0?1:-1,sy=d.y>0?1:-1;
  float tx=((cx+(sx>0))*CS+X0-o.x)*ix,ty=((cy+(sy>0))*CS+Y0-o.y)*iy,dx=CS*fabsf(ix),dy=CS*fabsf(iy),t0=tn;
  while(cx>=0&&cy>=0&&cx<CW&&cy<CH){
    float t1=fminf(tx,ty);int c=cy*CW+cx;float za=o.z+d.z*t0,zb=o.z+d.z*t1;
    if(fminf(za,zb)<=cz[c]){
      for(int i=ce[c];i<ce[c+1];i++){const Edge*e=E+cei[i];float ex=e->x1-e->x0,ey=e->y1-e->y0,det=ex*d.y-ey*d.x;if(fabsf(det)<1e-9f)continue;float qx=o.x-e->x0,qy=o.y-e->y0,s=(qx*d.y-qy*d.x)/det,t=(qx*ey-qy*ex)/det;if(s<0||s>1||t<1e-3f||t>=h->t)continue;
        const Prism*p=P+(int)e->pr;float z=o.z+d.z*t;if(z<p->z0||z>p->z1)continue;if((int)p->ty==TRUSS&&(e->L<2||!truss(s*e->L,z,e->L)))continue;h->t=t;h->k=2;h->id=(int)e->pr;h->e=cei[i];h->u=e->u+s*e->L;h->n=F3(ey/e->L,-ex/e->L,0);if(any)return 1;}
      for(int i=cp[c];i<cp[c+1];i++){const Prism*p=P+cpi[i];if((int)p->ty==TRUSS)continue;float zt=d.z<0?p->z1:p->z0;if(d.z>0&&p->z0<=0)continue;float t=(zt-o.z)/d.z;if(t<1e-3f||t>=h->t||t<t0-1e-2f||t>t1+1e-2f)continue;if(inP(p,o.x+d.x*t,o.y+d.y*t,0)){h->t=t;h->k=3;h->id=cpi[i];h->n=F3(0,0,d.z<0?1:-1);if(any)return 1;}}
      for(int i=cb[c];i<cb[c+1];i++){const Ball*b=Q+cbi[i];f3 q=o-F3(b->x,b->y,b->z);float B=dt(q,d),C=dt(q,q)-b->r*b->r,D=B*B-C;if(D<0)continue;float t=-B-sqrtf(D);if(t<1e-3f||t>=h->t)continue;f3 p=o+d*t;if(h3(floorf(p.x*2.3f),floorf(p.y*2.3f),floorf(p.z*2.3f))<.3f)continue;h->t=t;h->k=4;h->id=cbi[i];h->n=(p-F3(b->x,b->y,b->z))/b->r;if(any)return 1;}
    }
    if(t1>=h->t)break;t0=t1;if(tx<ty){tx+=dx;cx+=sx;}else{ty+=dy;cy+=sy;}
  }
  return h->k!=0;
}
static const f3 WCOL[4]={{1,.60,.28},{1,.78,.52},{1,.90,.76},{.74,.88,1}};
static const f3 SHC[6]={{1,.70,.40},{1,.84,.62},{.84,.93,1},{1,.60,.30},{1,.90,.78},{1,.42,.30}};
static const f3 NEO[8]={{1,.08,.14},{1,.14,.42},{.10,.5,1},{.06,.85,.95},{1,.42,.07},{.6,.18,1},{.12,1,.5},{1,.76,.18}};
typedef struct {f3 al,n;Rad em;float wet,sg,F0;int leaf;float an;int wat;} Surf;
static f3 tint(const Prism*p){return F3(p->r,p->g,p->b);}
static void wall(const Hit*h,f3 p,Surf*s){
  const Prism*b=P+h->id;const Edge*e=E+h->e;int sd=SD[h->id],ty=b->ty;float z=p.z-b->z0,H=b->z1-b->z0,u=h->u;s->al=tint(b);
  if(ty==ROOFBOX){float g=fmodf(z*4,1)<.5?.8f:1;s->al*=g;return;} if(ty==TANK)return;if(ty==COPPER||ty==STONE){float k=.35f+.9f*expf(-z/3.2f);float rb=fmodf(u,1.1f)<.16f?.6f:1;s->al*=rb;s->em.v[3]=(ty==STONE?F3(1,.62,.25):F3(.30,1,.62)*.55f+F3(1,.6,.22)*.35f)*k*.95f*rb;if((int)b->fl==5)s->al=F3(.45,.10,.08),s->em.v[3]*=F3(1,.35,.25);if((int)b->fl==9&&z>1.2f&&z<H-1.2f){float q=fabsf(h->u-e->u-e->L/2),r=sqrtf(q*q+(z-H/2)*(z-H/2))*2.1f/(H*.40f);q*=2.1f/(H*.40f);if(r<2.1f){s->al=r>1.8f||(q<.16f&&z>H/2)||(fabsf(z-H/2)<.16f*H*.19f&&h->u>e->u+e->L/2&&q<1.3f)?F3(.03,.025,.025):F3(.85,.82,.74);}if(r<2.1f)s->em.v[3]=r>1.8f?F3(.2,.12,.05):F3(1,.93,.74)*2.6f*((q<.14f&&z>H/2)||(fabsf(z-H/2)<.14f&&h->u>e->u+e->L/2&&q<1.3f)?.1f:1);}return;}
  if(ty==UMB){s->em.v[2]=tint(b)*.02f;return;}
  if(ty==DECK){s->al=F3(.24,.24,.24);return;}
  if(ty==TRUSS){s->al=F3(.45,.44,.46);s->em.v[3]=F3(1.f,.16f,.28f)*(.35f+.5f*expf(-z/6));return;}
  if(ty==SIGN){float q=fmodf(u,1.8f),w=e->L>1?fabsf((h->u-e->u)/e->L-.5f):0;int k=floorf(z/1.35f),m=floorf(q*5),n=floorf(z*5);float bd=(w>.42f||z<.16f||z>H-.16f)?1:0,gl=h3(k+m*7,n,sd)<.55f&&w<.34f&&fmodf(z,1.35f)<1.1f;s->em.v[2]=tint(b)*(bd?5.f:.9f)+(gl?F3(1,.93,.86)*4.6f:F3(0,0,0));if(sd&1)s->em.v[2]=tint(b)*(gl?6.5f:bd?6.f:.28f);s->al*=.2f;return;}
  if(ty==SCREEN){float v=z/H,a=ns(u*.18f+sd%99,v*2.2f,sd);f3 c=tint(b),d=NEO[(sd>>4)&7];s->em.v[2]=(c*(1-a)+d*a)*(2.2f+2.4f*ns(u*.7f,z*.7f,sd))+F3(1,1,1)*(fabsf(v-.5f)<.16f&&h3(floorf(u*1.1f),floorf(z*1.6f),sd)<.6f?1.6f:0);return;}
  if(ty==CAR){int f=b->fl;float hw=e->L;int ei=h->e-(int)b->e0;s->F0=.06f;if(f==2){s->al=F3(.02,.02,.025);return;}if(hw<2.2f){float a=fabsf((h->u-e->u)/e->L-.5f);if(a>.26f&&z>.12f){if(ei==1)s->em.v[4]=F3(1,.95,.86)*16;else s->em.v[4]=F3(1,.03,.02)*7;}}return;}
  if(ty==BOAT){if((int)b->fl==1){s->al=F3(.4,.4,.42);if(z>1.5f)s->em.v[2]=F3(1,.8,.5)*2.f;}else{int k=floorf(u/1.7f);s->em.v[2]=(fmodf(u,1.7f)<1.2f&&z>.6f&&z<2.0f)?F3(1,.78,.48)*(1.2f+1.8f*h3(k,1,sd)):tint(b)*(z>2.2f?3.2f:.2f);}return;}
  /* 楼 */
  float fh=ty==OLD?4.3f:ty==HOUSE?3.1f:3.5f,bw=ty==OLD?3.3f:ty==HOUSE?3.4f:ty==TOWER?3.0f:3.1f;fh=H/fmaxf(1,roundf(H/fh));int nb=fmaxf(1,roundf(e->L/bw));bw=e->L/nb;float uu=h->u-e->u;int fi=floorf(z/fh),bi=floorf(uu/bw);float fz=z/fh-fi,fu=uu/bw-bi;int eid=h->e;
  int fl=(int)e->fl,shop=fl&1;float g=.86f+.28f*ns(u*.35f,z*.35f,sd);g*=.72f+.28f*ss(0,.4f*H+2,z);s->al*=g;
  float ww=ty==OLD?.46f:ty==HOUSE?.44f:ty==TOWER?.90f:((sd>>3)&3)==0?.92f:.62f,wh=ty==OLD?.60f:ty==HOUSE?.46f:ty==TOWER?.72f:.52f;
  int win=fabsf(fu-.5f)<ww/2&&fabsf(fz-.52f)<wh/2;int gf=shop&&z<4.6f&&H>5;
  if(ty!=TOWER&&!win){float c=fabsf(fz)<.07f?1.18f:1;s->al*=c;}
  if(gf){float su=6.f+(sd%5);int si=floorf(u/su);float fs=u/su-si;float r=h3(si,sd,11),r2=h3(si,sd,12);if(r<.84f){f3 c=SHC[(int)(r2*5.99f)];
      if(z<3.3f){int mull=fmodf(u,1.6f)<.12f||fs<.05f||fs>.95f||z<.25f;float inn=.55f+.45f*ss(.4f,3.1f,z)*(.7f+.6f*h3(floorf(u*1.3f),floorf(z*1.2f),sd+si));s->em.v[2]=mull?c*.12f:c*(1.1f+2.6f*h3(si,sd,13))*inn;s->F0=.05f;}
      else if(z<4.5f&&fs>.06f&&fs<.94f){f3 k=NEO[(int)(h3(si,sd,14)*7.99f)];int gl=h3(floorf(u*4.2f),floorf(z*4.2f),sd+si)<.56f&&fmodf(u,1.25f)<1.0f&&z>3.55f&&z<4.3f&&fabsf(fs-.5f)<.36f;int inv=h3(si,sd,15)<.45f;s->em.v[2]=inv?k*1.8f+(gl?F3(1,1,1)*3.4f:F3(0,0,0)):k*(gl?6.f:.1f);}
    }else{s->al*=.5f;}
    return;}
  if(win){
    s->al=F3(.03,.035,.045);s->F0=.06f;float pl=ty==OLD?.20f:ty==HOUSE?.26f:ty==TOWER?.42f:.26f,fr=h3(fi,sd,3);if(ty==OFFICE||ty==TOWER)pl=fr<.2f?.85f:fr<.5f?.35f:.10f;
    int cell=ty==TOWER||ww>.8f?bi/3+eid*7:bi+eid*31;float r=h3(cell,fi,sd);
    if(r<pl){float r2=h3(cell,fi,sd+5),r3=h3(cell,fi,sd+6);f3 c=WCOL[ty==HOUSE?(r2<.6f?0:r2<.85f?1:3):ty==OLD?(r2<.55f?0:r2<.85f?1:2):(r2<.2f?0:r2<.5f?1:r2<.8f?2:3)];float in=.35f+2.3f*r3*r3,v=(fz-.52f)/wh+.5f;in*=.45f+.75f*v;if(ty!=TOWER){float cu=h3(cell,fi,sd+7);if(cu<.4f)in*=fabsf(fu-.5f)>ww*.22f?.35f:1.1f;float mu=fabsf(fu-.5f);if(mu<.022f||fabsf(v-.62f)<.035f)in*=.3f;}in*=.8f+.4f*h3(floorf(uu*2.2f),floorf(z*2.2f),sd);s->em.v[4]=c*in;}
  }
  if(ty==OLD&&(int)b->fl){ /* 泛光：灯在地面和檐口往上打 */
    float m=.60f*H,zz=z<m?z:z-m,k=(z<m?.95f:1.15f)*expf(-zz/(z<m?9.f:7.f))+.10f;float pil=ss(.30f,.5f,fabsf(fu-.5f));k*=.42f+.95f*pil;if(fabsf(z-m)<.45f||z>H-.7f)k=1.5f;if((int)b->fl==2)k*=.32f;f3 gold=(int)b->fl==1&&(sd%7==0)?F3(1,.80,.55):F3(1,.60,.23);
    if(!win)s->em.v[3]=gold*(k*1.5f)*(s->al/.42f);else s->em.v[3]=gold*k*.10f;}
  else if(ty==OFFICE&&(sd%9)==0&&z>H-.55f)s->em.v[2]=NEO[(sd>>5)%8]*3.f;
  else if(ty==TOWER){if(fz<.10f&&(sd%3))s->em.v[2]=((sd>>4)&1?F3(1,.84,.6):F3(.35,.6,1))*1.6f;if(z>H-5)s->em.v[2]=((sd>>4)&1?F3(1,.8,.5):F3(.2,.5,1))*3.f;}
}
static f3 mark_n(const Prism*b,const Hit*h,f3 p){if((int)b->fl==7){f3 d=F3(p.x-b->cx,p.y-b->cy,fmaxf(0,(p.z-b->p0)*1.05f));return nz(d);}float dx=p.x-b->cx,dy=p.y-b->cy,a=dx*b->ax+dy*b->ay,c=-dx*b->ay+dy*b->ax;f3 n;const Edge*e=E+(int)b->e0;float ex=(e->x1-e->x0)/e->L,ey=(e->y1-e->y0)/e->L;a=dx*ex+dy*ey;c=dx*ey-dy*ex;if(fabsf(a)>fabsf(c))n=F3(ex*(a>0?1:-1),ey*(a>0?1:-1),0);else n=F3(ey*(c>0?1:-1),-ex*(c>0?1:-1),0);n.z=tanf(b->p1);return nz(n);}
static void surf_(const Hit*h,f3 p,Surf*s);
static void surf(const Hit*h,f3 p,Surf*s){surf_(h,p,s);if((h->k==2||h->k==3)&&P[h->id].p1>0){const Prism*b=P+h->id;s->n=mark_n(b,h,p);if(h->k==3){Hit g=*h;g.k=2;Surf q=*s;s->em.v[3]=((int)b->fl==7?F3(1,.62,.25):F3(.26,.80,.50))*.34f;}else s->em.v[3]*=.6f;s->em.v[3]*=.25f+.85f*cl1(s->n.x*.5f+s->n.y*.45f+s->n.z*.35f,0,1);float r=(int)b->fl==7?atan2f(p.y-b->cy,p.x-b->cx)*12/3.14159f:0;if((int)b->fl==7&&fabsf(r-roundf(r))<.09f){s->al*=.5f;s->em.v[3]*=.5f;}}}
static void surf_(const Hit*h,f3 p,Surf*s){
  memset(s,0,sizeof *s);s->an=1;s->n=h->n;s->F0=.03f;s->sg=.3f;
  if(h->k==1){int i=(p.y-Y0)*4,j=(p.x-X0)*4;int m=(i<0||j<0||i>=GH||j>=GW)?GND:mat[i*(size_t)GW+j];float n=fbm(p.x*.22f,p.y*.22f,5),f=ns(p.x*2.7f,p.y*2.7f,8),pu=ss(.36f,.80f,fbm(p.x*.13f,p.y*.13f,21)*.8f+.2f*ns(p.x*1.3f,p.y*1.3f,22));
    s->wet=WX==0?1:0;s->an=2.6f;
    if(m==WAT){float e=.028f;f3 q=F3(0,0,1);float a=p.x,b=p.y;for(int k=0;k<4;k++){float w=.09f*(1<<k),A=(.030f-.004f*k);q.x+=(ns(a*w+3,b*w*1.6f,40+k)-.5f)*A*2.4f;q.y+=(ns(a*w,b*w*1.6f+9,50+k)-.5f)*A*2.4f;}s->n=nz(q);s->al=F3(.004,.007,.010);{float q=fbm(p.x*.012f,p.y*.006f,61),r=fbm(p.x*.12f+q*3,p.y*.05f,62);s->F0=.040f+.045f*q*r*2;}s->sg=.052f;s->an=9.5f;s->wat=1;s->wet=1.0f;return;}
    if(m==ASP||m==WHT||m==YEL){s->al=F3(.030,.030,.034)*(.6f+.6f*n+.22f*f);float tr=fbm(p.x*.8f,p.y*.05f,3);s->al*=.9f+.2f*tr;if(m==WHT)s->al=F3(.26,.26,.26)*(.45f+.7f*n);if(m==YEL)s->al=F3(.42,.27,.05)*(.6f+.5f*n);s->sg=.105f-.055f*pu;s->F0=.075f+.11f*pu;s->an=4.2f;}
    else if(m==GRN){s->al=F3(.035,.055,.022)*(.6f+.9f*n);s->wet*=.12f;s->sg=.4f;}
    else if(m==PRO){float a=fabsf(fmodf(fabsf(p.x),2.4f)-1.2f)<.06f||fabsf(fmodf(fabsf(p.y),2.4f)-1.2f)<.06f?.7f:1;s->al=F3(.17,.16,.15)*(.75f+.5f*n)*a;s->al*=.55f;s->sg=.11f-.05f*pu;s->F0=.07f+.07f*pu;s->an=3.6f;}
    else if(m==LAN){s->al=F3(.10,.098,.095)*(.6f+.7f*n+.2f*f);s->al*=.7f;s->sg=.12f-.05f*pu;s->F0=.06f+.07f*pu;s->an=3.4f;}
    else{s->al=F3(.105,.10,.098)*(.55f+.8f*n+.2f*f);s->al*=.65f;s->sg=.13f-.06f*pu;s->F0=.055f+.07f*pu;s->an=3.2f;}
    if(WX==0)s->al*=.8f;
  }else if(h->k==2)wall(h,p,s);
  else if(h->k==3){const Prism*b=P+h->id;int ty=b->ty,sd=SD[h->id];float dm;inP(b,p.x,p.y,&dm);float n=fbm(p.x*.3f,p.y*.3f,sd&1023),f=ns(p.x*3,p.y*3,9);
    if(ty<=TOWER){f3 c;float r=(sd%97)/97.f;c=r<.42f?F3(.27,.27,.28):r<.66f?F3(.17,.175,.185):r<.86f?F3(.29,.245,.215):F3(.13,.20,.175);
      if(ty==HOUSE){float a=(p.x-b->cx)*-b->ay+(p.y-b->cy)*b->ax,l=(p.x-b->cx)*b->ax+(p.y-b->cy)*b->ay;c=r<.6f?F3(.17,.10,.08):F3(.10,.10,.11);float w=fmodf(fabsf(l),.6f)<.18f?.65f:1;c*=w;float sl=a>0?.55f:-.55f;s->n=nz(F3(-b->ay*sl,b->ax*sl,1));if(fabsf(a)<.22f)c*=1.5f;}
      else{c*=WX==0?.5f+.9f*n+.15f*f:.82f+.22f*n+.10f*f;float al_=p.x*b->ax+p.y*b->ay,ac_=(p.y-b->cy)*b->ax-(p.x-b->cx)*b->ay;float pt=WX==0?ss(.52f,.6f,fbm(p.x*.17f,p.y*.17f,77)):.55f*ss(.3f,.8f,ns(ac_*1.6f,al_*.10f,sd&255));s->wet=WX==0?.7f:0;s->sg=.12f;s->F0=.03f+.06f*pt;c*=1-.45f*pt;if(fmodf(fabsf(p.x*b->ax+p.y*b->ay),5.5f)<.12f)c*=.7f;if(dm<.42f)c=F3(.52,.50,.49);else if(dm<1.5f)c*=.55f+.3f*dm;}
      s->al=c;if(ty==OLD&&(int)b->fl==1&&dm<.42f)s->em.v[3]=F3(1,.6,.24)*.5f;}
    else if(ty==DECK){s->al=F3(.055,.055,.06);s->wet=WX==0;s->sg=.14f;s->F0=.05f;}
    else if(ty==CAR){s->al=(int)b->fl==2?F3(b->r,b->g,b->b)*.9f:tint(b);s->F0=.06f;s->wet=.8f;s->sg=.1f;}
    else if(ty==COPPER){s->al=F3(.10,.24,.17);s->em.v[3]=F3(.16,.42,.26)*.35f;}else if(ty==STONE){s->al=F3(.4,.35,.28);s->em.v[3]=F3(1,.6,.24)*.16f;}else if(ty==UMB){s->al=tint(b);s->wet=.5f;s->sg=.12f;s->F0=.05f;}
    else if(ty==SIGN||ty==SCREEN){s->al=F3(.1,.1,.1);}
    else if(ty==BOAT){s->al=F3(.3,.3,.32);if(dm<.3f)s->em.v[2]=tint(b)*3.f;}
    else{s->al=tint(b)*(.6f+.7f*f);float q=fmodf(fabsf(p.x*1.7f),1)-.5f,w=fmodf(fabsf(p.y*1.7f),1)-.5f;if(ty==ROOFBOX&&q*q+w*w<.1f)s->al*=.35f;s->wet=WX==0?.4f:0;s->sg=.2f;}
    if(h->n.z<0)s->al*=.6f;
  }else{const Ball*b=Q+h->id;s->leaf=1;float r=h3(floorf(p.x*3.1f),floorf(p.y*3.1f),floorf(p.z*3.1f)),v=h3(h->id/9,2,3);s->al=(v<.72f?F3(.040,.052,.024):F3(.078,.056,.026))*(.4f+1.1f*r);s->n=nz(h->n+F3(r-.5f,h3(floorf(p.y*3.1f),floorf(p.x*3.1f),7)-.5f,.2f));}
}
static void snow(const Hit*h,f3 p,Surf*s){
  if(WX==1){for(int i=2;i<4;i++)s->em.v[i]=F3(0,0,0);int q=h->k==2||h->k==3?(int)P[h->id].ty:-1;if(q==SIGN||q==SCREEN)s->al=F3(.08,.085,.10);if(q==STONE){s->al*=1.7f;if((int)P[h->id].fl==9&&s->al.x>1.2f)s->em.v[4]=F3(1.f,.80f,.46f)*4.2f;}if(q==COPPER)s->al*=1.5f;}
  if(WX!=2)return;s->em.v[2]=s->em.v[3]=F3(0,0,0);if(h->k==2){float r=h3(h->id,floorf(p.z/3.4f),floorf(h->u/3.2f));if(r>.045f)s->em.v[4]=F3(0,0,0);else s->em.v[4]*=F3(1,.62,.30);}
  int ty=h->k==2||h->k==3?(int)P[h->id].ty:-1;if(ty==SIGN||ty==SCREEN)s->al=F3(.10,.11,.12);
  if(h->k==1&&s->wat){float wx=p.x*.030f+fbm(p.x*.02f,p.y*.02f,4)*2,wy=p.y*.022f+fbm(p.x*.02f,p.y*.02f,6)*2,b1=9,b2=9;int wi=floorf(wx),wj=floorf(wy);for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){float q=wi+a+h3(wi+a,wj+b,71)-wx,w=wj+b+h3(wi+a,wj+b,72)-wy,e=q*q+w*w;if(e<b1){b2=b1;b1=e;}else if(e<b2)b2=e;}float gap=sqrtf(b2)-sqrtf(b1),c=ss(.10f,.14f,gap)*(h3(floorf(p.x*.004f+3),floorf(p.y*.004f),7)*.0f+(h3(floorf(p.x*.004f+3),1,1)>=0&&fbm((wi+.5f)*.17f,(wj+.5f)*.15f,75)>.42f?1.f:0.f));s->al=s->al*(1-c)+F3(.62,.68,.76)*(c*(.75f+.4f*ns(p.x*.8f,p.y*.8f,74)));s->F0*=1-c;if(c>.5f){s->wat=0;s->wet=0;s->n=F3(0,0,1);}return;}
  float up=h->k==4?ss(-.1f,.5f,s->n.z):h->k==2?0:ss(.4f,.7f,s->n.z);float d=fbm(p.x*.16f,p.y*.16f,81),c=.93f;f3 w=F3(.80,.84,.90)*(.80f+.30f*d);
  if(h->k==1){int i=(p.y-Y0)*4,j=(p.x-X0)*4,m=(i<0||j<0||i>=GH||j>=GW)?0:mat[i*(size_t)GW+j];if(m==ASP||m==WHT||m==YEL){c=.62f+.36f*ss(.35f,.6f,d);}else if(m==GRN)c=.88f;float e=.028f;s->n=nz(F3((fbm(p.x*.3f+e*8,p.y*.3f,83)-fbm(p.x*.3f-e*8,p.y*.3f,83))*1.1f,(fbm(p.x*.3f,p.y*.3f+e*8,83)-fbm(p.x*.3f,p.y*.3f-e*8,83))*1.1f,1));}
  else if(h->k==3&&ty<=TOWER){s->n=nz(s->n*F3(.6,.6,1)+F3((ns(p.x*.7f+1,p.y*.7f,84)-.5f)*.35f,(ns(p.x*.7f,p.y*.7f+5,85)-.5f)*.35f,0));c=.96f;}
  else if(h->k==2){float fz=fmodf(p.z,3.5f);c=fz<.35f?.55f:.12f*ns(h->u*.6f,p.z*.6f,86);up=1;}
  c*=up;s->al=s->al*(1-c)+w*c;s->wet=0;s->F0=.03f;s->leaf=s->leaf&&c<.3f;}
static f3 SUN={.62f,-.36f,.70f};
static f3 sky(f3 d){if(WX==1){float h=cl1(d.z,0,1);return F3(.010,.016,.032)*(1.5f-.7f*h);}if(WX==2){float h=cl1(d.z,0,1);return F3(.030,.040,.060)*(.7f+.5f*h);}if(WX==3)return F3(.55,.60,.68);float h=ss(0,.6f,d.z),e=powf(cl1(d.x*.80f-d.y*.10f+d.z*.42f,0,1),3);return F3(.115,.092,.128)*e*1.15f+F3(.030,.030,.040)*(1-h)+F3(.020,.034,.066)*(.35f+.65f*h);}
static void direct(f3 p,f3 V,const Surf*s,Rad*o,Rng*r){
  if(WX){f3 I=WX==1?F3(.30,.40,.62):WX==2?F3(.050,.056,.070):F3(3.1,2.95,2.7);float sp=WX==1?.012f:WX==2?.30f:.02f;f3 l=nz(nz(SUN)+F3(rf(r)-.5f,rf(r)-.5f,rf(r)-.5f)*sp*2);float nl=dt(s->n,l);if(s->leaf)nl=nl*.6f+.4f;if(nl>0){Hit h;if(!trace(p+s->n*.08f,l,900,&h,1)||!h.k){o->v[0]+=s->al*I*(nl/3.14159f);if(s->wat){f3 hv=nz(l+V);float t2=(1-hv.z*hv.z)/(hv.z*hv.z);float g=.16f*.16f;o->v[0]+=I*(.05f*expf(-t2/g)/(3.14159f*g*4*fmaxf(.25f,V.z)));}}}}
  if(WX==3)return;
  int cx=(p.x-X0)/CS,cy=(p.y-Y0)/CS;if(cx<0||cy<0||cx>=CW||cy>=CH)return;int c=cy*CW+cx;f3 n=s->n,q=p+n*.06f;int*st=s->wat?cw_:cl,*ix=s->wat?cwi:cli;
  for(int i=st[c];i<st[c+1];i++){const Light*l=L+ix[i];f3 d=F3(l->x,l->y,l->z)-p;float d2=dt(d,d),rad=s->wat?WR:l->rad;if(d2>rad*rad)continue;float D=sqrtf(d2);d/=D;float nl=dt(n,d);if(s->leaf)nl=nl*.45f+.55f;if(nl<=0)continue;
    float w=1-(d2*d2)/(rad*rad*rad*rad),at=w*w/(d2+2.f);int kd=l->k;if(WX&&(kd==2||kd==3))continue;int lp=kd==1||kd==4,k=kd==4?1:kd==1?(WX?2:1):kd==2?2:4;if(lp&&!s->wat)at*=ss(-.02f,.42f,d.z);float df=nl*at*(1/3.14159f),sp=0;
    if(s->wet>0){f3 hv=nz(d+V);float hz=dt(hv,n);if(hz>.2f){float c2=hz*hz,sg=s->sg*s->sg*s->an;f3 vx=nz(F3(V.x,V.y,0));float ha=(hv.x*vx.x+hv.y*vx.y)/hz-(n.x*vx.x+n.y*vx.y)/n.z,hc=(-hv.x*vx.y+hv.y*vx.x)/hz-(-n.x*vx.y+n.y*vx.x)/n.z,t2=s->an>1?(ha*ha/(s->an*s->an)+hc*hc):(1-c2)/c2;t2*=s->an;float fr=s->F0+(1-s->F0)*powf(1-cl1(dt(hv,V),0,1),5);sp=(s->wat?3.4f:s->wet)*at*fr*expf(-t2/sg)/(3.14159f*sg*c2*c2*4*fmaxf(.25f,dt(n,V)));}}
    f3 I=F3(l->r,l->g,l->b);float mx=(fmaxf(I.x,I.y))*(df*.1f+sp);if(mx<.0006f)continue;float pr=cl1(mx/.012f,.12f,1);if(pr<1&&rf(r)>pr)continue;
    Hit h;f3 j=F3(rf(r)-.5f,rf(r)-.5f,rf(r)-.5f)*(lp?.7f:1.6f);f3 to=F3(l->x,l->y,l->z)+j-q;float tl=sqrtf(dt(to,to));if(trace(q,to/tl,tl-.35f,&h,1)&&h.k)continue;
    o->v[k]+=(s->al*df+F3(sp,sp,sp))*I/pr;}
}
static void add(Rad*a,const Rad*b,f3 k){for(int i=0;i<NL;i++)a->v[i]+=b->v[i]*k;}
static f3 cosd(f3 n,Rng*r){float a=6.2831853f*rf(r),z=2*rf(r)-1,q=sqrtf(1-z*z);return nz(n*1.001f+F3(q*cosf(a),q*sinf(a),z));}
static void shade(f3 o,f3 d,int dep,Rad*out,Rng*r,Hit*H){
  Hit h;if(!trace(o,d,1e5f,&h,0)){out->v[0]+=sky(d);if(H)*H=h;return;}if(H)*H=h;f3 p=o+d*h.t;Surf s;surf(&h,p,&s);if(WX)snow(&h,p,&s);f3 V=-d;if(!s.leaf&&dt(s.n,V)<0&&h.k!=1&&h.k!=3)s.n=-s.n;
  for(int i=0;i<NL;i++)out->v[i]+=s.em.v[i];direct(p,V,&s,out,r);if(dep>=2)  {out->v[0]+=s.al*sky(F3(0,0,1))*.4f;return;}
  f3 q=p+h.n*(h.n.z<0?.05f:.04f);if(h.k==2&&dt(h.n,V)<0)q=p-h.n*.04f;
  {Rad g;memset(&g,0,sizeof g);f3 e=cosd(s.n,r);if(dep==0||rf(r)<.5f){shade(q,e,dep+1,&g,r,0);for(int i=0;i<NL;i++){float m=fmaxf(g.v[i].x,fmaxf(g.v[i].y,g.v[i].z));if(m>5)g.v[i]*=5/m;}add(out,&g,s.al*(dep==0?1.f:2.f));}}
  float F=s.F0*(s.wet>0?1:.7f);if(dep==0&&(s.wet>0||h.k==2)&&s.F0>.031f){float a=6.2831853f*rf(r),t=(s.wet>0?s.sg:.02f)*sqrtf(-logf(1-rf(r)*.98f))*.8f;f3 up=fabsf(s.n.z)<.9f?F3(0,0,1):F3(1,0,0),tx=nz((f3){up.y*s.n.z-up.z*s.n.y,up.z*s.n.x-up.x*s.n.z,up.x*s.n.y-up.y*s.n.x}),ty={s.n.y*tx.z-s.n.z*tx.y,s.n.z*tx.x-s.n.x*tx.z,s.n.x*tx.y-s.n.y*tx.x};f3 m;if(s.an>1){f3 vx=nz(F3(V.x,V.y,0));float ca=t*cosf(a)*sqrtf(s.an),cb=t*sinf(a)/sqrtf(s.an);m=nz(s.n+F3(vx.x*ca-vx.y*cb,vx.y*ca+vx.x*cb,0));}else m=nz(s.n+tx*(t*cosf(a))+ty*(t*sinf(a)));float vm=dt(V,m);f3 R=m*(2*vm)-V;if(vm>0&&dt(R,h.n)>0){float fr=F+(1-F)*powf(1-vm,5);fr*=s.wat?.62f:s.wet>0?2.6f*s.wet:1;Rad g;memset(&g,0,sizeof g);shade(q,R,1+(rf(r)<.6f),&g,r,0);for(int i=0;i<NL;i++){float mm=fmaxf(g.v[i].x,fmaxf(g.v[i].y,g.v[i].z));if(mm>9)g.v[i]*=9/mm;}add(out,&g,F3(fr,fr,fr));}}
}
static int W,Hh,SPP,TH,cx0,cy0,cw,chh;static f3 eye,fw,rt,upv;static float tv;static __fp16*img;static atomic_int row;
static f3 rayd(float x,float y){float a=(2*x/W-1)*tv*W/Hh,b=(1-2*y/Hh)*tv;return nz(fw+rt*a+upv*b);}
#define CHN 18
static void*work(void*_){int y;
#ifdef __APPLE__
  pthread_set_qos_class_self_np(QOS_CLASS_BACKGROUND,0); /* 让别人先用机器 */
#endif
while((y=atomic_fetch_add(&row,1))<chh){Rng r={hu(y*7919+13)|1};for(int x=0;x<cw;x++){Rad s;memset(&s,0,sizeof s);float dp=0,gm=0,rm=0;for(int k=0;k<SPP;k++){float jx=(k%2+rf(&r))/2,jy=((k/2)%2+rf(&r))/2;if(SPP==1)jx=jy=.5f;f3 d=rayd(cx0+x+jx,cy0+y+jy);Hit h;Rad c;memset(&c,0,sizeof c);shade(eye,d,0,&c,&r,&h);if(WX==3&&h.k){f3 p=eye+d*h.t;Surf q;surf(&h,p,&q);int m=0;if(h.k==1){int i=(p.y-Y0)*4,j=(p.x-X0)*4;m=(i<0||j<0||i>=GH||j>=GW)?0:mat[i*(size_t)GW+j];}int ty=h.k==2||h.k==3?(int)P[h.id].ty:-1;c.v[1]=F3(h.k==1?m:h.k==4?20:30+ty,h.k,h.k==2?h.u:0);c.v[2]=h.n*.5f+.5f;c.v[3]=F3(h.k==1?0:h.k==4?h3(h.id/9,1,1):.1f+.9f*h3(h.id,5,5),p.z,fmaxf(q.em.v[4].x,0)>0||(h.k==2&&q.al.x<.04f));{const Prism*b=h.k==2||h.k==3?P+h.id:0;if(b)c.v[3].x=.1f+.9f*h3(SD[h.id]&0xffff,5,5);if(b)c.v[2]=q.n*.5f+.5f;c.v[4]=F3(p.x,p.y,b?atan2f(b->ay,b->ax):0);if(b&&b->p1>0)c.v[1].y=3;}{float wq=c.v[3].z;if(k){c.v[1]=c.v[3]=c.v[4]=F3(0,0,0);}else{c.v[1]*=SPP;c.v[3]*=SPP;c.v[4]*=SPP;}c.v[3].z=wq;}}for(int i=0;i<NL;i++){float m=fmaxf(c.v[i].x,fmaxf(c.v[i].y,c.v[i].z));if(m>14&&WX!=3)c.v[i]*=14/m;s.v[i]+=c.v[i];}dp+=h.t>9e4f?9e3f:h.t;if(h.k==1||(h.k==3&&(int)P[h.id].ty==CAR)){gm++;f3 p=eye+d*h.t;int i=(p.y-Y0)*4,j=(p.x-X0)*4;if(h.k==3||(i>=0&&j>=0&&i<GH&&j<GW&&(mat[i*(size_t)GW+j]==ASP||mat[i*(size_t)GW+j]==WHT||mat[i*(size_t)GW+j]==YEL)))rm++;}}
      __fp16*o=img+((size_t)y*cw+x)*CHN;float q=1.f/SPP;for(int i=0;i<NL;i++){o[i*3]=s.v[i].x*q;o[i*3+1]=s.v[i].y*q;o[i*3+2]=s.v[i].z*q;}o[15]=dp*q;o[16]=gm*q;o[17]=rm*q;}}return 0;}
static void*rd(FILE*f,int*n,size_t sz,int q){int m;fread(&m,4,1,f);*n=m;void*p=malloc(m*sz+16);fread(p,sz,m,f);return p;}
/* 把东西分进格子：先数，再填 */
#define BIN(st,ix,N,BOX,TEST) {st=calloc(CW*CH+1,4);for(int pass=0;pass<2;pass++){if(pass){int a=0;for(int c=0;c<=CW*CH;c++){int b=st[c];st[c]=a;a+=b;}ix=malloc(4*(size_t)a+4);}for(int i=0;i<N;i++){float ax,ay,bx,by;BOX;int x0=cl1((ax-X0)/CS,0,CW-1),x1=cl1((bx-X0)/CS,0,CW-1),y0=cl1((ay-Y0)/CS,0,CH-1),y1=cl1((by-Y0)/CS,0,CH-1);for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){int c=y*CW+x;if(!(TEST))continue;if(pass)ix[st[c]++]=i;else st[c]++;}}if(pass){for(int c=CW*CH;c>0;c--)st[c]=st[c-1];st[0]=0;}}}
int main(int c,char**v){
  FILE*f=fopen(v[1],"rb");float b[4];fread(b,4,4,f);X0=b[0];Y0=b[1];X1=b[2];Y1=b[3];fread(&GW,4,1,f);fread(&GH,4,1,f);mat=malloc((size_t)GW*GH);fread(mat,1,(size_t)GW*GH,f);P=rd(f,&nP,sizeof(Prism),0);E=rd(f,&nE,sizeof(Edge),0);L=rd(f,&nL,sizeof(Light),0);Q=rd(f,&nQ,sizeof(Ball),0);SD=malloc(4*nP);fread(SD,4,nP,f);fclose(f);
  W=atoi(v[3]);Hh=atoi(v[4]);SPP=atoi(v[5]);TH=atoi(v[6]);float gx=atof(v[7]),gy=atof(v[8]),hz=atof(v[9]),pi=atof(v[10])*M_PI/180,az=atof(v[11])*M_PI/180;tv=tanf(atof(v[12])*M_PI/360);WX=atoi(v[13]);cx0=cy0=0;cw=W;chh=Hh;if(c>17){cx0=atoi(v[14]);cy0=atoi(v[15]);cw=atoi(v[16]);chh=atoi(v[17]);}
  fw=F3(sinf(az)*cosf(pi),cosf(az)*cosf(pi),-sinf(pi));eye=F3(gx,gy,0)-fw*(hz/sinf(pi));rt=F3(cosf(az),-sinf(az),0);upv=F3(sinf(az)*sinf(pi),cosf(az)*sinf(pi),cosf(pi));
  if(WX==3)for(int i=0;i<nP;i++){int t=P[i].ty;if(t==CAR||t==UMB||t==SIGN||t==SCREEN||(t==ROOFBOX&&((SD[i]&7)!=0||P[i].z1-P[i].z0>5)))P[i].z0=P[i].z1=-9;}
  for(int i=0;i<nL;i++){int k=L[i].k;if(WX==2?k==4:k==5){L[i]=L[--nL];i--;}else if(k==5)L[i].k=4;}
  CW=ceilf((X1-X0)/CS);CH=ceilf((Y1-Y0)/CS);
  BIN(ce,cei,nE,{Edge*e=E+i;ax=fminf(e->x0,e->x1)-.01f;bx=fmaxf(e->x0,e->x1)+.01f;ay=fminf(e->y0,e->y1)-.01f;by=fmaxf(e->y0,e->y1)+.01f;},({Edge*e=E+i;float mx=X0+(x+.5f)*CS,my=Y0+(y+.5f)*CS;fabsf((mx-e->x0)*(e->y1-e->y0)-(my-e->y0)*(e->x1-e->x0))/(e->L+1e-6f)<CS*.72f;}))
  BIN(cp,cpi,nP,{Prism*p=P+i;ax=ay=1e9;bx=by=-1e9;for(int k=0;k<(int)p->en;k++){Edge*e=E+(int)p->e0+k;ax=fminf(ax,e->x0);bx=fmaxf(bx,e->x0);ay=fminf(ay,e->y0);by=fmaxf(by,e->y0);}},1)
  BIN(cb,cbi,nQ,{Ball*q=Q+i;ax=q->x-q->r;bx=q->x+q->r;ay=q->y-q->r;by=q->y+q->r;},1)
  BIN(cl,cli,nL,{Light*l=L+i;ax=l->x-l->rad;bx=l->x+l->rad;ay=l->y-l->rad;by=l->y+l->rad;},({float mx=X0+(x+.5f)*CS-L[i].x,my=Y0+(y+.5f)*CS-L[i].y;sqrtf(mx*mx+my*my)<L[i].rad+CS*.71f;}))
  BIN(cw_,cwi,nL,{Light*l=L+i;float q=(int)l->k==3?0:WR;ax=l->x-q;bx=l->x+q;ay=l->y-q;by=l->y+q;},({int i0=(y+.5f)*CS*4,j0=(x+.5f)*CS*4;i0<GH&&j0<GW&&(int)L[i].k!=3&&(mat[i0*(size_t)GW+j0]==WAT||mat[(size_t)(i0-14>0?i0-14:0)*GW+j0]==WAT||mat[(size_t)(i0+14<GH?i0+14:i0)*GW+j0]==WAT||mat[i0*(size_t)GW+(j0>14?j0-14:0)]==WAT||mat[i0*(size_t)GW+(j0+14<GW?j0+14:j0)]==WAT);}))
  cz=calloc(CW*CH,4);for(int i=0;i<CW*CH;i++){for(int k=cp[i];k<cp[i+1];k++)cz[i]=fmaxf(cz[i],P[cpi[k]].z1);for(int k=cb[i];k<cb[i+1];k++)cz[i]=fmaxf(cz[i],Q[cbi[k]].z+Q[cbi[k]].r);cz[i]+=.01f;}
  img=malloc((size_t)cw*chh*CHN*2);pthread_t t[32];for(int i=0;i<TH;i++)pthread_create(t+i,0,work,0);for(int i=0;i<TH;i++)pthread_join(t[i],0);
  f=fopen(v[2],"wb");fwrite(img,2,(size_t)cw*chh*CHN,f);fclose(f);
  /* 每盏灯在图上的位置和看不看得见：手机上一盏盏点亮、车灯走动都靠它 */
  char nmz[600];snprintf(nmz,600,"%s.lamps",v[2]);f=fopen(nmz,"wb");for(int i=0;i<nL;i++){f3 d=F3(L[i].x,L[i].y,L[i].z)-eye;float z=dt(d,fw),D=sqrtf(dt(d,d));Hit h;float o[8]={(dt(d,rt)/z/(tv*W/Hh)+1)*W/2,(1-dt(d,upv)/z/tv)*Hh/2,!(trace(eye,d/D,D-.6f,&h,1)&&h.k),L[i].k,L[i].r,L[i].g,L[i].b,D};fwrite(o,4,8,f);}fclose(f);
  snprintf(nmz,600,"%s.cam",v[2]);f=fopen(nmz,"w");fprintf(f,"{\"W\":%d,\"H\":%d,\"eye\":[%f,%f,%f],\"fw\":[%f,%f,%f],\"rt\":[%f,%f,%f],\"up\":[%f,%f,%f],\"tv\":%f}",W,Hh,eye.x,eye.y,eye.z,fw.x,fw.y,fw.z,rt.x,rt.y,rt.z,upv.x,upv.y,upv.z,tv);fclose(f);return 0;}
