// ===== Marche de profil « héros » : une seule image (en pleine foulée) → tout le cycle =====
// Pas de rotation : chaque morceau est décalé rangée par rangée (pixels intacts), le pied reste rigide.
// Haut du corps et tête sont recopiés de l'image de départ : aucune image ne peut se retrouver à l'envers.
const MARCHE_PARTS={corps:0,bras:1,mainLoin:2,jambeAv:3,jambeAr:4};
const lum=(r,g,b)=>.3*r+.59*g+.11*b;
const isSkin=(r,g,b)=>r>135&&r-g>22&&r-g<95&&g-b>8&&g>80&&b>55;

function blobs(W,H,test){const seen=new Uint8Array(W*H),out=[];
  for(let s=0;s<W*H;s++){if(seen[s]||!test(s))continue;const c=[s];seen[s]=1;
    for(let q=0;q<c.length;q++){const x=c[q]%W,y=(c[q]/W)|0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const X=x+i,Y=y+j,n=Y*W+X;if(X<0||Y<0||X>=W||Y>=H||seen[n]||!test(n))continue;seen[n]=1;c.push(n);}}
    out.push(c);}
  return out;}
const centre=(W,c)=>[c.reduce((s,p)=>s+p%W,0)/c.length+.5,c.reduce((s,p)=>s+((p/W)|0),0)/c.length+.5];

// Placement automatique des 6 points d'après la silhouette (personnage tourné vers la gauche)
function fitMarche(W,H,d){
  const [x0,y0,x1,y1]=opaqueBox(W,H,d),h=y1-y0,on=i=>d[i*4+3]>=20,R=v=>Math.round(v);
  const hipY=R(y1-h*.23),footH=Math.max(2,R(h*.085));
  // pieds : les deux amas des dernières rangées
  const feet=blobs(W,H,i=>on(i)&&((i/W)|0)>=y1-footH).filter(c=>c.length>2).sort((a,b)=>b.length-a.length).slice(0,2).map(c=>centre(W,c)).sort((a,b)=>a[0]-b[0]);
  const w=x1-x0;
  const fa=feet.length===2?feet[0][0]:x0+w*.25,fb=feet.length===2?feet[1][0]:x0+w*.75;
  // mains : taches couleur peau à hauteur des hanches
  const hands=blobs(W,H,i=>{const y=(i/W)|0;return on(i)&&y>=y0+h*.6&&y<y0+h*.85&&isSkin(d[i*4],d[i*4+1],d[i*4+2]);}).filter(c=>c.length>=3).map(c=>centre(W,c)).sort((a,b)=>a[0]-b[0]);
  const mid=(fa+fb)/2,sh=[R(mid+1),R(y0+h*.6)];
  const near=hands.length?hands[hands.length-1]:[mid+w*.22,y0+h*.76];
  const far=hands.length>1?hands[0]:[x0+1.5,near[1]-1];
  return {cou:[R(mid),R(y0+h*.57)],hanche:[R(mid),hipY],epaule:sh,main:[R(near[0]),R(near[1])+1],mainLoin:[R(far[0]),R(far[1])],
    piedAv:[R(fa),y1-1],piedAr:[R(fb),y1-1]};}

// Attribution des pixels aux 5 morceaux
function skinMarche(bones,W,H,d,J,paint){
  const owner=new Int8Array(W*H).fill(-1),[,y0,,y1]=opaqueBox(W,H,d),h=y1-y0,hipY=J.hanche[1],rHand=Math.max(2,h*.06);
  const cx=(J.piedAv[0]+J.piedAr[0])/2;
  for(let i=0;i<W*H;i++)if(d[i*4+3]>=20)owner[i]=((i/W)|0)>=hipY?((i%W)+.5<cx?3:4):0;
  // les mains : la tache de peau la plus proche du point, avec son contour (à défaut, un rond autour du point)
  const skins=blobs(W,H,i=>{const y=(i/W)|0;return d[i*4+3]>=20&&y>=y0+h*.58&&y<y0+h*.87&&isSkin(d[i*4],d[i*4+1],d[i*4+2]);}).filter(c=>c.length>=2);
  const hand=(pt,k)=>{let best=null,bd=rHand+2;for(const c of skins){const m=centre(W,c),q=Math.hypot(m[0]-pt[0],m[1]+.5-pt[1]);if(q<bd){bd=q;best=c;}}
    if(!best){for(let i=0;i<W*H;i++)if(owner[i]>=0&&Math.hypot((i%W)+.5-pt[0],((i/W)|0)+.5-pt[1])<=rHand)owner[i]=k;return;}
    const core=best.filter(i=>Math.hypot((i%W)+.5-pt[0],((i/W)|0)+.5-pt[1])<=rHand+1.5);
    for(const i of core)owner[i]=k;
    for(const i of core){const x=i%W,y=(i/W)|0;for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const X=x+a,Y=y+b,n=Y*W+X;
      if(X<0||Y<0||X>=W||Y>=H||d[n*4+3]<20||lum(d[n*4],d[n*4+1],d[n*4+2])>=62)continue;owner[n]=k;}}};
  hand(J.mainLoin,2);hand(J.main,1);
  if(paint)for(let i=0;i<W*H;i++)if(owner[i]>=0&&paint[i]>=0)owner[i]=paint[i];
  return owner;}

// Cycle : position de la jambe proche (-1 devant, +1 derrière) ; la jambe éloignée est à l'opposé
const CYCLE_U=[-1,-.5,0,.5,1,.5,0,-.5];
function poseMarche(i,n){
  if(i>=n)return {debout:true,un:0,uf:0,ln:0,lf:0,bob:0};
  const k=Math.round(i*8/n)%8,u=CYCLE_U[k],lift=[0,.5,1,.5];
  return {un:u,uf:-u,ln:k>4?lift[k-4]:0,lf:k>0&&k<4?lift[k]:0,bob:[0,.5,1,.5][k%4]};}

function renderMarche(ctx,i,n,P,PAD){
  const {W,H,d,joints:J,owner}=ctx,OW=W+PAD*2,OH=H+PAD*2,out=new Uint8ClampedArray(OW*OH*4),p=poseMarche(i,n);
  const bob=Math.round(p.bob*P.rebond),hipY=J.hanche[1],[x0,y0,x1,y1]=opaqueBox(W,H,d),footH=Math.max(2,Math.round((y1-y0)*.085)),footTop=y1-footH;
  const rgb=k=>[d[k*4],d[k*4+1],d[k*4+2]];
  const pal=[],seenC=new Set();let outline=null;
  for(let k=0;k<W*H;k++){if(d[k*4+3]<20)continue;const c=rgb(k),key=c.join();if(!seenC.has(key)){seenC.add(key);pal.push(c);if(!outline||lum(...c)<lum(...outline))outline=c;}}
  const nearest=(r,g,b)=>{let best=pal[0],bd=1e9;for(const c of pal){const q=(c[0]-r)**2*.3+(c[1]-g)**2*.59+(c[2]-b)**2*.11;if(q<bd){bd=q;best=c;}}return best;};
  const put=(X,Y,c,onlyEmpty)=>{if(X<0||Y<0||X>=OW||Y>=OH)return;const q=(Y*OW+X)*4;if(onlyEmpty&&out[q+3])return;out[q]=c[0];out[q+1]=c[1];out[q+2]=c[2];out[q+3]=255;};
  // clarté de chaque jambe (hors contour) : la jambe proche reste claire, l'éloignée sombre, quelle que soit sa place
  const light=part=>{let s=0,c=0;for(let k=0;k<W*H;k++){if(owner[k]!==part||((k/W)|0)<hipY+2)continue;const l=lum(...rgb(k));if(l>45){s+=l;c++;}}return c?s/c:90;};
  const LA=light(3),LB=light(4),LN=Math.max(LA,LB),LF=Math.min(Math.min(LA,LB),LN*(1-P.ombre/100));
  const tone=(c,k)=>{if(Math.abs(k-1)<.04||lum(...c)<=45)return c;return nearest(c[0]*k,c[1]*k,c[2]*k);};
  const cx=(J.piedAv[0]+J.piedAr[0])/2;

  const leg=(u,lift,near)=>{
    // forme prise sur la jambe avant ou arrière de l'image selon la position voulue
    const front=u<0||(u===0&&lift>0),part=front?3:4,foot=front?J.piedAv:J.piedAr;
    const tx=u<0?cx+(J.piedAv[0]-cx)*-u:cx+(J.piedAr[0]-cx)*u;
    const dxFoot=tx+(lift?lift*P.levee*.8:0)-foot[0],dyFoot=-Math.round(lift*P.levee);
    const k=(near?LN:LF)/(front?LA:LB);
    const top=hipY-bob,bottom=y1-1+dyFoot,srcBottom=y1-1;
    const nf=footH,thighOut=Math.max(1,bottom-nf+1-top),thighSrc=srcBottom-nf+1-hipY;
    for(let Y=top;Y<=bottom;Y++){
      let sy,dx;
      if(Y>bottom-nf){sy=srcBottom-(bottom-Y);dx=Math.round(dxFoot);}
      else{const t=(Y-top+.5)/thighOut;sy=hipY+Math.min(thighSrc-1,Math.floor(t*thighSrc));dx=Math.round(dxFoot*t);}
      for(let x=0;x<W;x++){const s=sy*W+x;if(sy<0||sy>=H||owner[s]!==part)continue;put(x+dx+PAD,Y+PAD,tone(rgb(s),k));}}
  };
  // 1) jambe éloignée, puis jambe proche
  const stride=!p.debout&&Math.abs(p.un)===1&&bob===0;
  if(stride&&p.un<0){ // image de départ : jambes d'origine
    for(const part of [4,3])for(let s=0;s<W*H;s++)if(owner[s]===part)put(s%W+PAD,((s/W)|0)+PAD,rgb(s));
  }else if(stride){ // foulée opposée : même silhouette, ombres échangées
    for(const [part,k] of [[3,LF/LA],[4,LN/LB]])for(let s=0;s<W*H;s++)if(owner[s]===part)put(s%W+PAD,((s/W)|0)+PAD,tone(rgb(s),k));
  }else{leg(p.uf,p.lf,false);leg(p.un,p.ln,true);}

  // 2) main éloignée : devant quand le bras proche est derrière, et inversement
  const swing=p.debout?0:p.un; // -1 : image de départ (bras proche derrière) ; +1 : bras proche devant
  const farK=swing<0?-swing:0,backK=swing>0?swing:0;
  const farHand=(dx,k)=>{for(let s=0;s<W*H;s++)if(owner[s]===2)put(s%W+dx+PAD,((s/W)|0)-bob+PAD,tone(rgb(s),k));};
  if(farK>.4)farHand(Math.round((1-farK)*(J.epaule[0]-J.mainLoin[0])*.5),1);
  if(backK>.4&&P.bras>0)farHand(Math.round(J.main[0]-J.mainLoin[0]-(1-backK)*(J.main[0]-J.epaule[0])),.82);

  // 3) buste et tête : recopiés ; le trou laissé par le bras est rebouché avec le vêtement voisin
  const body=new Int32Array(W*H).fill(-1);
  for(let s=0;s<W*H;s++)if(owner[s]===0)body[s]=s;
  // entrejambe : première rangée, en partant du bas, où les deux jambes se rejoignent
  const cxi=Math.floor((J.piedAv[0]+J.piedAr[0])/2);let crotch=y1-1;while(crotch>hipY&&d[(crotch*W+cxi)*4+3]<20)crotch--;
  // tout ce qui est au-dessus (gilet, manteau, sac) reste en place et passe devant le haut des jambes
  if(!(stride&&p.un<0))for(let s=0;s<Math.min(H,crotch)*W;s++)if(owner[s]===3||owner[s]===4)body[s]=s;
  // derrière les mains qui dépassaient, le dos et le devant sont refermés en ligne droite
  const solid=(x,y)=>{const o=owner[y*W+x];return o===0||o===3||o===4;};
  const edgeAt=(y,dir)=>{if(y<0||y>=H)return null;for(let k=0;k<W;k++){const x=dir>0?W-1-k:k;if(d[(y*W+x)*4+3]>=20&&solid(x,y))return x;}return null;};
  for(const [part,dir] of [[1,1],[2,-1]]){let a=H,b=-1;for(let s=0;s<W*H;s++)if(owner[s]===part){const y=(s/W)|0;a=Math.min(a,y);b=Math.max(b,y);}
    if(b<0)continue;a=Math.max(0,a-1);b=Math.min(H-1,b+1);
    const ea=edgeAt(a,dir),eb=edgeAt(b,dir);if(ea===null||eb===null)continue;
    for(let y=a;y<=b&&y<crotch;y++){const e=Math.round(ea+(eb-ea)*(y-a)/Math.max(1,b-a));
      // la main éloignée entraîne avec elle le bout de manche qui dépasse devant
      if(part===2&&!(stride&&p.un<0))for(let x=0;x<e;x++)body[y*W+x]=-1;
      // on remplit tout l'espace entre le bord reconstitué et l'endroit le plus éloigné qu'occupait la main
      let far=null;for(let x=0;x<W;x++)if(owner[y*W+x]===part&&(far===null||(e-x)*dir>(e-far)*dir))far=x;
      if(far===null||(e-far)*dir<0)continue;
      for(let k=0;k<=(e-far)*dir;k++){const x=e-dir*k;if(x<0||x>=W)break;const s=y*W+x;if(body[s]>=0)continue;
        let src=-1;for(let r=1;r<W&&src<0;r++)for(const X of [x-dir*r,x+dir*r]){if(X<0||X>=W)continue;const q=y*W+X;if(solid(X,y)&&d[q*4+3]>=20&&lum(...rgb(q))>35){src=q;break;}}
        if(src>=0)body[s]=k?src:-2;}}}
  // sous la taille, rien ne dépasse de la largeur du buste (sinon l'évasement de la foulée fait des pointes)
  const waistL=edgeAt(hipY-1,-1),waistR=edgeAt(hipY-1,1);
  if(!(stride&&p.un<0)&&waistL!==null&&waistR!==null)for(let y=hipY;y<crotch;y++)for(let x=0;x<W;x++)if(x<waistL||x>waistR)body[y*W+x]=-1;
  for(let s=0;s<W*H;s++)if(body[s]===-2&&!(stride&&p.un<0))put(s%W+PAD,((s/W)|0)-bob+PAD,outline);
  for(let s=0;s<W*H;s++)if(body[s]>=0)put(s%W+PAD,((s/W)|0)-bob+PAD,rgb(body[s]));

  // 4) main proche : déplacée d'un bloc (pixels intacts), de derrière à devant
  const rest=J.main[0]-J.epaule[0],amp=P.bras/100;
  const target=p.debout?rest*.2:swing<0?rest*-swing:rest*-swing*.8;
  const handDx=Math.round((target-rest)*(p.debout?1:amp));
  // le bras est redessiné de l'épaule à la main, aux couleurs de la manche, avec son contour
  if(!(stride&&p.un<0)&&P.bras>0){
    const A=[J.epaule[0]+Math.max(1,Math.round((x1-x0)*.08)),J.epaule[1]],B=[J.main[0]+handDx,J.main[1]-1.5],count=new Map();
    for(let q=0;q<W*H;q++){if(d[q*4+3]<20)continue;const x=(q%W)+.5,y=((q/W)|0)+.5,c=rgb(q),vx=J.main[0]-A[0],vy=J.main[1]-A[1],t=((x-A[0])*vx+(y-A[1])*vy)/(vx*vx+vy*vy||1);
      if(t<.1||t>.75||segDist(x,y,A,J.main)>2.2||lum(...c)<=45||isSkin(...c))continue;const k=c.join();count.set(k,(count.get(k)||0)+1);}
    const main=count.size?[...count].sort((a,b)=>b[1]-a[1])[0][0].split(",").map(Number):rgb(Math.floor(J.main[1]-3)*W+Math.floor(J.main[0]));
    const shade=nearest(main[0]*.78,main[1]*.78,main[2]*.78),edge=nearest(main[0]*.4,main[1]*.4,main[2]*.4),r=Math.max(1.1,(y1-y0)*.028),side=B[1]>A[1]?B[1]-A[1]:1;
    for(let Y=Math.floor(A[1]-1);Y<=B[1]+2;Y++)for(let X=Math.floor(Math.min(A[0],B[0])-r-2);X<=Math.max(A[0],B[0])+r+2;X++){
      const px=X+.5,py=Y+.5,dist=segDist(px,py,A,B);if(py<A[1]-.5||dist>r+1)continue;
      const axis=A[0]+(B[0]-A[0])*Math.max(0,Math.min(1,(py-A[1])/side));
      if(dist<=r)put(X+PAD,Y-bob+PAD,px>axis+.4?shade:main);else if(py>A[1]+2)put(X+PAD,Y-bob+PAD,edge);}}
  for(let s=0;s<W*H;s++)if(owner[s]===1)put(s%W+handDx+PAD,((s/W)|0)-bob+PAD,rgb(s));

  // 5) contour : les bords clairs mis à nu sont refermés, les pixels isolés retirés
  const src=out.slice(),A=(X,Y)=>X>=0&&Y>=0&&X<OW&&Y<OH&&src[(Y*OW+X)*4+3]>0;
  const moved=!(stride&&p.un<0);
  if(moved)for(let Y=0;Y<OH;Y++)for(let X=0;X<OW;X++){const q=(Y*OW+X)*4;
    if(!src[q+3]){const nb=[[1,0],[-1,0],[0,1],[0,-1]].filter(([i,j])=>A(X+i,Y+j));
      if(nb.length>=3){const [i,j]=nb[0];const n=((Y+j)*OW+X+i)*4;put(X,Y,[src[n],src[n+1],src[n+2]]);}continue;}
    if(Y<=J.epaule[1]+PAD-bob)continue; // la tête et le col restent tels quels
    const edge=!A(X+1,Y)||!A(X-1,Y)||!A(X,Y+1)||!A(X,Y-1);
    if(edge&&lum(src[q],src[q+1],src[q+2])>62)put(X,Y,outline);}
  // les petites pointes sombres qui dépassent (au-dessus des pieds) sont rabotées
  if(moved)for(let pass=0;pass<2;pass++){const cut=[],op=(X,Y)=>X>=0&&Y>=0&&X<OW&&Y<OH&&out[(Y*OW+X)*4+3]>0;
    for(let Y=J.epaule[1]+PAD;Y<footTop+PAD-bob;Y++)for(let X=0;X<OW;X++){const q=(Y*OW+X)*4;
      if(out[q+3]&&lum(out[q],out[q+1],out[q+2])<=62&&[[1,0],[-1,0],[0,1],[0,-1]].filter(([i,j])=>op(X+i,Y+j)).length<=1)cut.push(q);}
    for(const q of cut)out[q+3]=0;}
  if(moved)for(const c of blobs(OW,OH,i=>out[i*4+3]>0))if(c.length<4)for(const i of c)out[i*4+3]=0;
  const world={};ctx.bones.forEach(b=>world[b.id]=[1,0,0,1,PAD,PAD-(b.id.startsWith("jambe")?0:bob)]);
  return {data:out,w:OW,h:OH,world};}

TEMPLATES.marche={
  nom:"Personnage · marche (1 image)",sample:"marche",pad:.1,size:[22,48],
  bones:[
    {id:"corps",p:null,a:"hanche",b:"cou",nom:"Buste et tête"},
    {id:"bras",p:"corps",a:"epaule",b:"main",nom:"Bras proche"},
    {id:"mainLoin",p:"corps",a:"mainLoin",b:"mainLoin",nom:"Main éloignée"},
    {id:"jambeAv",p:"corps",a:"hanche",b:"piedAv",nom:"Jambe devant"},
    {id:"jambeAr",p:"corps",a:"hanche",b:"piedAr",nom:"Jambe derrière"},
  ],
  joints:{cou:[11,27],hanche:[11,37],epaule:[12,31],main:[18,37],mainLoin:[2,35],piedAv:[5,47],piedAr:[16,47]},
  fit:fitMarche,skin:skinMarche,render:renderMarche,
  anims:{
    marche:{nom:"Marche (comme le héros)",ips:7,frames:4,framesRange:[4,8,4],
      params:{levee:[2,0,5,"Pied levé"],rebond:[1,0,2,"Rebond"],bras:[100,0,150,"Bras %"],ombre:[18,0,40,"Ombre jambe loin"],debout:[1,0,1,"Pose debout"]}},
  },
};

// ---------- import d'une image Gemini : grille d'origine, fond, découpe des personnages ----------
// Taille d'un « gros pixel » le long d'un axe (null si l'image est déjà à sa taille d'origine)
function pixelPitch(W,H,d,axis){
  const n=axis?H:W,g=new Float64Array(n-1);
  for(let y=0;y<H-(axis?1:0);y++)for(let x=0;x<W-(axis?0:1);x++){const a=(y*W+x)*4,b=a+(axis?W:1)*4;
    g[axis?y:x]+=Math.abs(d[a]+d[a+1]+d[a+2]-d[b]-d[b+1]-d[b+2]);}
  const total=g.reduce((s,v)=>s+v,0)||1,all=[];let best=null;
  for(let p=3;p<14;p+=.0025){let re=0,im=0;for(let i=0;i<n-1;i++){const a=2*Math.PI*(i+.5)/p;re+=g[i]*Math.cos(a);im+=g[i]*Math.sin(a);}
    const c={m:Math.hypot(re,im),p,off:((Math.atan2(im,re)/(2*Math.PI)*p)%p+p)%p};c.score=c.m/total;all.push(c);if(!best||c.m>best.m)best=c;}
  // une grille parfaite répond aussi à la moitié ou au tiers de sa taille : on garde alors le plus grand pas
  for(const k of [3,2]){const near=all.filter(c=>Math.abs(c.p-best.p*k)<.02).sort((a,b)=>b.m-a.m)[0];if(near&&near.m>=best.m*.95){best=near;break;}}
  return best.score>.2?best:null;}
function downscale(W,H,d,px,py){
  const xs=[],ys=[];for(let x=px.off+px.p/2;x<W-1;x+=px.p)xs.push(x);for(let y=py.off+py.p/2;y<H-1;y+=py.p)ys.push(y);
  const o=new Uint8ClampedArray(xs.length*ys.length*4);
  ys.forEach((y,j)=>xs.forEach((x,i)=>{const c=[0,0,0,0];let n=0;
    for(let Y=Math.round(y-.8);Y<=Math.round(y+.8);Y++)for(let X=Math.round(x-.8);X<=Math.round(x+.8);X++){if(X<0||Y<0||X>=W||Y>=H)continue;for(let k=0;k<4;k++)c[k]+=d[(Y*W+X)*4+k];n++;}
    for(let k=0;k<4;k++)o[(j*xs.length+i)*4+k]=Math.round(c[k]/n);}));
  return {w:xs.length,h:ys.length,d:o};}
// Rend transparent le fond uni relié aux bords (et le magenta enfermé, entre les jambes)
function removeBg(W,H,d){
  const o=new Uint8ClampedArray(d),corner=[o[0],o[1],o[2]];if(o[3]<20)return o;
  const diff=i=>Math.abs(o[i*4]-corner[0])+Math.abs(o[i*4+1]-corner[1])+Math.abs(o[i*4+2]-corner[2]);
  const bg=new Uint8Array(W*H),q=[];
  const add=(i,t)=>{if(!bg[i]&&diff(i)<t){bg[i]=1;q.push(i);}};
  for(let x=0;x<W;x++){add(x,60);add((H-1)*W+x,60);}for(let y=0;y<H;y++){add(y*W,60);add(y*W+W-1,60);}
  for(let k=0;k<q.length;k++){const x=q[k]%W,y=(q[k]/W)|0;if(x)add(q[k]-1,60);if(x<W-1)add(q[k]+1,60);if(y)add(q[k]-W,60);if(y<H-1)add(q[k]+W,60);}
  const magenta=corner[0]>180&&corner[2]>180&&corner[1]<90;
  for(let i=0;i<W*H;i++){const r=o[i*4],g=o[i*4+1],b=o[i*4+2];if(bg[i]||(magenta&&((r>150&&b>150&&g<110)||(r-g>50&&b-g>40))))o[i*4+3]=0;}
  return o;}
// Découpe : un rectangle par personnage, rangée par rangée
function findSprites(W,H,d){
  const list=blobs(W,H,i=>d[i*4+3]>=20).map(c=>{let x0=W,y0=H,x1=0,y1=0;for(const p of c){const x=p%W,y=(p/W)|0;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);}return{x0,y0,x1,y1,pix:c};});
  // deux rangées qui se touchent : on coupe à l'endroit le plus étroit
  const split=s=>{const w=s.x1-s.x0,h=s.y1-s.y0;if(h<w*2.9)return[s];
    const count=new Int32Array(h);for(const p of s.pix)count[((p/W)|0)-s.y0]++;
    let cut=-1;for(let y=Math.round(h*.35);y<h*.65;y++)if(cut<0||count[y]<count[cut])cut=y;
    if(cut<0||count[cut]>w*.6)return[s];
    return [s.pix.filter(p=>((p/W)|0)<s.y0+cut),s.pix.filter(p=>((p/W)|0)>=s.y0+cut)].flatMap(pix=>{const r={x0:W,y0:H,x1:0,y1:0,pix};
      for(const p of pix){const x=p%W,y=(p/W)|0;r.x0=Math.min(r.x0,x);r.y0=Math.min(r.y0,y);r.x1=Math.max(r.x1,x+1);r.y1=Math.max(r.y1,y+1);}return split(r);});};
  const parts=list.flatMap(split),max=Math.max(0,...parts.map(s=>s.y1-s.y0)),big=parts.filter(s=>s.y1-s.y0>max*.5).sort((a,b)=>a.y0+a.y1-b.y0-b.y1),rows=[];
  for(const s of big){const r=rows[rows.length-1];if(r&&(s.y0+s.y1)/2<r[0].y1)r.push(s);else rows.push([s]);}
  return rows.map(r=>r.sort((a,b)=>a.x0-b.x0).map(s=>{const w=s.x1-s.x0,h=s.y1-s.y0,o=new Uint8ClampedArray(w*h*4);
    for(const p of s.pix){const q=((((p/W)|0)-s.y0)*w+(p%W)-s.x0)*4;for(let k=0;k<4;k++)o[q+k]=d[p*4+k];}return{w,h,d:o};}));}
function importSheet(W,H,d){
  const px=pixelPitch(W,H,d,0),py=pixelPitch(W,H,d,1);let img={w:W,h:H,d};
  if(px&&py&&Math.abs(px.p-py.p)<.6&&Math.max(W,H)>200)img=downscale(W,H,d,px,py);
  img.d=removeBg(img.w,img.h,img.d);
  return {pitch:img.w===W?1:px.p,rows:findSprites(img.w,img.h,img.d)};}

if(typeof module!=="undefined")module.exports={TEMPLATES,M,fitRig,computeSkin,dilate,frameAt,renderFrame,renderMarche,poseMarche,pixelPitch,downscale,removeBg,findSprites,importSheet,opaqueBox};
