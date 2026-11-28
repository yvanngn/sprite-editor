// ===== Cœur de Trotteur : modèles de squelettes, attribution des pixels, rendu (sans DOM) =====
const TEMPLATES = {
  cheval: {
    nom: "Cheval (profil)", sample: "cheval", pad:.06,
    bones: [
      {id:"avD_h",p:"corps",a:"epB",b:"genB",below:1,nom:"Avant 2 haut"},{id:"avD_b",p:"avD_h",a:"genB",b:"sabB",nom:"Avant 2 bas"},
      {id:"arG_h",p:"corps",a:"hanA",b:"jarA",below:1,nom:"Arrière 1 haut"},{id:"arG_b",p:"arG_h",a:"jarA",b:"sabC",nom:"Arrière 1 bas"},
      {id:"avG_h",p:"corps",a:"epA",b:"genA",below:1,nom:"Avant 1 haut"},{id:"avG_b",p:"avG_h",a:"genA",b:"sabA",nom:"Avant 1 bas"},
      {id:"arD_h",p:"corps",a:"hanB",b:"jarB",below:1,nom:"Arrière 2 haut"},{id:"arD_b",p:"arD_h",a:"jarB",b:"sabD",nom:"Arrière 2 bas"},
      {id:"queue",p:"corps",a:"queueA",b:"queueB",nom:"Queue"},
      {id:"corps",p:null,a:"garrot",b:"croupe",w:.55,nom:"Corps"},
      {id:"cou",p:"corps",a:"garrot",b:"nuque",nom:"Cou"},
      {id:"tete",p:"cou",a:"nuque",b:"museau",nom:"Tête"},
    ],
    size:[197,144],
    joints:{garrot:[75,70],croupe:[172,70],nuque:[35,22],museau:[5,52],queueA:[185,55],queueB:[195,92],
      epA:[63,86],genA:[46,106],sabA:[73,133],epB:[86,88],genB:[90,116],sabB:[93,142],
      hanA:[138,88],jarA:[129,116],sabC:[112,141],hanB:[170,86],jarB:[176,119],sabD:[193,140]},
    anims:{
      trot:{nom:"Trot",ips:10,frames:8,params:{foulee:[18,6,30,"Enjambée"],levee:[7,0,15,"Levée des sabots"],tete:[4,0,10,"Tête"]},
        f(t,P){
          // Un cycle : chaque diagonale est en appui la moitié du temps. Pendant l'appui, le sabot reste au sol et glisse vers l'arrière ;
          // hors appui, il revient vers l'avant en décrivant un arc. Le corps se place assez bas pour que les sabots d'appui touchent le sol.
          const J=TEMPLATES.cheval.joints,GY=J.sabB[1],p=t/(2*Math.PI),S=P.foulee,L=P.levee;
          const pat=CHEVAL_PATTES.map(q=>{const ph=(((p+q.phase)%1)+1)%1;let x,y,appui;
            // centre : position moyenne du sabot par rapport au repos (les pattes arrière sont déjà très tendues au repos)
            if(ph<.5){const u=ph/.5;x=q.centre+S*(u-.5);y=0;appui=true;}
            else{const v=(ph-.5)/.5;x=q.centre+S*(.5-v);y=-L*Math.sin(Math.PI*v);appui=false;}
            return {...q,hx:J[q.sabot][0]+x,hy:GY+y,appui};});
          let oy=-1e9;
          for(const q of pat)if(q.appui){const dx=q.hx-J[q.pivot][0],R=legLen(q)*KAPPA;oy=Math.max(oy,GY-Math.sqrt(Math.max(0,R*R-dx*dx))-J[q.pivot][1]);}
          oy=Math.ceil(oy); // entier : frameAt arrondit le décalage, on arrondit donc vers le bas de la portée pour garder le sabot au sol
          const a={};
          for(const q of pat){const s=solveLeg(J,q,oy,q.hx,q.hy);a[q.nom+"_h"]=s.h;a[q.nom+"_b"]=s.b;}
          a.cou=Math.sin(2*t)*P.tete*.6;a.tete=-Math.sin(2*t)*P.tete*.4;a.queue=Math.sin(2*t+1)*P.tete*1.5;
          return {off:[0,oy],ang:a};}},
          pas:{nom:"Pas",ips:8,frames:8,params:{foulee:[14,5,30,"Foulée"],genoux:[30,0,60,"Genoux"],rebond:[1,0,3,"Rebond"],tete:[6,0,12,"Tête"]},
        f(t,P){const a={},Q=Math.PI/2,leg=(u,l,ph,ar)=>{const s=Math.max(0,Math.cos(t+ph));a[u]=Math.sin(t+ph)*P.foulee;a[l]=ar?s*P.genoux*.6:-s*P.genoux;};
          leg("arG_h","arG_b",0,1);leg("avG_h","avG_b",Q,0);leg("arD_h","arD_b",2*Q,1);leg("avD_h","avD_b",3*Q,0);
          a.cou=Math.sin(2*t)*P.tete*.7;a.tete=-Math.sin(2*t)*P.tete*.3;a.queue=Math.sin(t)*3;
          return {off:[0,-P.rebond*Math.abs(Math.sin(2*t))],ang:a};}},
    },
  },
  humain: {
    nom: "Humain (profil)", sample: "humain", pad:.25,
    bones: [
      {id:"brasAr_h",p:"corps",a:"epaule",b:"coudeAr",w:2.5,nom:"Bras arrière haut"},{id:"brasAr_b",p:"brasAr_h",a:"coudeAr",b:"mainAr",w:2.5,nom:"Bras arrière bas"},
      {id:"jambeAr_h",p:"corps",a:"hancheAr",b:"genouAr",below:1,nom:"Jambe arrière haut"},{id:"jambeAr_b",p:"jambeAr_h",a:"genouAr",b:"piedAr",nom:"Jambe arrière bas"},
      {id:"jambeAv_h",p:"corps",a:"hancheAv",b:"genouAv",below:1,nom:"Jambe avant haut"},{id:"jambeAv_b",p:"jambeAv_h",a:"genouAv",b:"piedAv",nom:"Jambe avant bas"},
      {id:"corps",p:null,a:"hanche",b:"cou",w:.6,nom:"Corps"},
      {id:"tete",p:"corps",a:"cou",b:"sommet",w:.8,nom:"Tête"},
      {id:"brasAv_h",p:"corps",a:"epaule",b:"coudeAv",w:1.3,nom:"Bras avant haut"},{id:"brasAv_b",p:"brasAv_h",a:"coudeAv",b:"mainAv",w:1.3,nom:"Bras avant bas"},
    ],
    size:[22,46],
    joints:{hanche:[11,31],cou:[11,18],sommet:[11,3],epaule:[13,22],coudeAr:[14,28],mainAr:[14,33],coudeAv:[13,28],mainAv:[13,34],
      hancheAr:[12,33],genouAr:[12,39],piedAr:[11,45],hancheAv:[10,33],genouAv:[9,39],piedAv:[8,45]},
    anims:{
      marche:{nom:"Marche",ips:9,frames:8,params:{foulee:[24,5,45,"Foulée"],genoux:[35,0,70,"Genoux"],bras:[12,0,45,"Bras"],rebond:[1,0,3,"Rebond"]},
        f(t,P){const a={},leg=(u,l,ph)=>{a[u]=Math.sin(t+ph)*P.foulee;a[l]=-Math.max(0,Math.cos(t+ph))*P.genoux;};
          leg("jambeAv_h","jambeAv_b",0);leg("jambeAr_h","jambeAr_b",Math.PI);
          a.brasAv_h=Math.sin(t+Math.PI)*P.bras;a.brasAv_b=Math.max(0,Math.sin(t+Math.PI))*P.bras*.5;
          a.brasAr_h=Math.sin(t)*P.bras;a.brasAr_b=Math.max(0,Math.sin(t))*P.bras*.5;
          a.tete=Math.sin(2*t)*1.5;return {off:[0,-P.rebond*Math.abs(Math.cos(t))],ang:a};}},
    },
  },
  humainObjet: {
    nom: "Humain + objet", sample: "humainObjet", pad:.6,
    bones: [
      {id:"jambeAr_h",p:"corps",a:"hancheAr",b:"genouAr",below:1,nom:"Jambe arrière haut"},{id:"jambeAr_b",p:"jambeAr_h",a:"genouAr",b:"piedAr",nom:"Jambe arrière bas"},
      {id:"jambeAv_h",p:"corps",a:"hancheAv",b:"genouAv",below:1,nom:"Jambe avant haut"},{id:"jambeAv_b",p:"jambeAv_h",a:"genouAv",b:"piedAv",nom:"Jambe avant bas"},
      {id:"corps",p:null,a:"hanche",b:"cou",w:.6,nom:"Corps"},
      {id:"tete",p:"corps",a:"cou",b:"sommet",w:.5,nom:"Tête"},
      {id:"objet",p:"brasObj_b",a:"mainObj",b:"boutObj",w:1.7,nom:"Objet"},
      {id:"brasObj_h",p:"corps",a:"epauleObj",b:"coudeObj",nom:"Bras qui tient"},{id:"brasObj_b",p:"brasObj_h",a:"coudeObj",b:"mainObj",nom:"Main qui tient"},
      {id:"bras_h",p:"corps",a:"epaule",b:"coude",w:1.4,nom:"Bras libre haut"},{id:"bras_b",p:"bras_h",a:"coude",b:"main",w:1.2,nom:"Bras libre bas"},
    ],
    size:[39,64],
    joints:{hanche:[14,45],cou:[13,26],sommet:[13,6],epaule:[12,30],coude:[8,38],main:[5,45],
      epauleObj:[16,30],coudeObj:[20,27],mainObj:[19,22],boutObj:[34,4],
      hancheAr:[16,47],genouAr:[18,54],piedAr:[22,62],hancheAv:[12,47],genouAv:[8,54],piedAv:[3,61]},
    anims:{
      marche:{nom:"Marche avec l'objet",ips:9,frames:8,params:{foulee:[18,5,40,"Foulée"],genoux:[30,0,60,"Genoux"],bras:[20,0,40,"Bras libre"],rebond:[1,0,3,"Rebond"]},
        f(t,P){const a={},leg=(u,l,ph)=>{a[u]=Math.sin(t+ph)*P.foulee;a[l]=-Math.max(0,Math.cos(t+ph))*P.genoux;};
          leg("jambeAv_h","jambeAv_b",Math.PI);leg("jambeAr_h","jambeAr_b",0);
          a.bras_h=Math.sin(t)*P.bras;a.bras_b=Math.max(0,Math.sin(t))*P.bras*.4;
          a.brasObj_h=Math.sin(2*t)*3;a.objet=Math.sin(2*t+.5)*3;a.tete=Math.sin(2*t)*1.5;
          return {off:[0,-P.rebond*Math.abs(Math.cos(t))],ang:a};}},
      frappe:{nom:"Coup d'outil",ips:12,frames:8,params:{levee:[30,0,60,"Élan"],coup:[150,60,190,"Coup"],penche:[12,0,25,"Buste"]},
        f(t,P){const u=t/(2*Math.PI);let k; // 0 → élan → frappe → retour
          if(u<.35)k=-(u/.35)*P.levee/P.coup; else if(u<.55)k=-P.levee/P.coup+((u-.35)/.2)*(1+P.levee/P.coup); else k=1-(u-.55)/.45;
          const e=Math.max(0,k);
          return {off:[0,Math.round(e*1.5)],ang:{brasObj_h:-k*P.coup*.75,brasObj_b:-k*P.coup*.25,objet:-k*15,corps:-e*P.penche,tete:e*P.penche*.5,
            bras_h:-e*P.coup*.55,bras_b:-e*20,jambeAv_h:e*8,jambeAr_h:-e*6}};}},
    },
  },
};

// Cheval : quatre pattes (pivot haut, genou, sabot). Diagonales en phase : avG+arD et avD+arG (déphasées d'une demi-période)
const CHEVAL_PATTES=[
  {nom:"avG",pivot:"epA",genou:"genA",sabot:"sabA",phase:0,centre:-12},
  {nom:"arD",pivot:"hanB",genou:"jarB",sabot:"sabD",phase:0,centre:3},
  {nom:"avD",pivot:"epB",genou:"genB",sabot:"sabB",phase:.5,centre:-12},
  {nom:"arG",pivot:"hanA",genou:"jarA",sabot:"sabC",phase:.5,centre:3},
];
const KAPPA=.97; // une patte d'appui reste très légèrement fléchie
const dist2=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const ang2=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
function legLen(q){const J=TEMPLATES.cheval.joints;return dist2(J[q.pivot],J[q.genou])+dist2(J[q.genou],J[q.sabot]);}
// Cinématique inverse à deux os : rotations (en degrés) de l'os haut et de l'os bas pour poser le sabot en (hx,hy)
function solveLeg(J,q,oy,hx,hy){
  const P=[J[q.pivot][0],J[q.pivot][1]+oy],H=[hx,hy],G0=J[q.genou],S0=J[q.sabot];
  const L1=dist2(J[q.pivot],G0),L2=dist2(G0,S0);
  const d=Math.min(dist2(P,H),(L1+L2)*.999);
  const base=ang2(P,H),cosA=(L1*L1+d*d-L2*L2)/(2*L1*d),al=Math.acos(Math.max(-1,Math.min(1,cosA)));
  const phiRest=ang2(J[q.pivot],G0);
  // deux solutions (genou en avant ou en arrière) : on garde celle qui est la plus proche du repos
  const c=[base+al,base-al].sort((u,v)=>Math.abs(wrapA(u-phiRest))-Math.abs(wrapA(v-phiRest)))[0];
  const K=[P[0]+L1*Math.cos(c),P[1]+L1*Math.sin(c)];
  const d1=wrapA(c-phiRest), d2=wrapA((ang2(K,H)-ang2(G0,S0))-d1);
  return {h:d1*180/Math.PI,b:d2*180/Math.PI};
}

const M = {
  mul:(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]],
  rot:(deg,[x,y])=>{const r=deg*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return[c,s,-s,c,x-c*x+s*y,y-s*x-c*y];},
  inv:m=>{const d=m[0]*m[3]-m[1]*m[2];return[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];},
  ap:(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]],
};

function opaqueBox(W,H,d){let x0=W,y0=H,x1=0,y1=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>=20){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);}return[x0,y0,x1,y1];}
// Squelette du modèle recalé sur la silhouette de l'image
function fitRig(tpl,W,H,d,exact){
  if(exact)return JSON.parse(JSON.stringify(tpl.joints));
  const [x0,y0,x1,y1]=opaqueBox(W,H,d),sx=(x1-x0)/tpl.size[0],sy=(y1-y0)/tpl.size[1],r={};
  for(const k in tpl.joints)r[k]=[Math.round(x0+tpl.joints[k][0]*sx),Math.round(y0+tpl.joints[k][1]*sy)];return r;}

function segDist(px,py,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy||1;let t=((px-a[0])*dx+(py-a[1])*dy)/L;t=Math.max(0,Math.min(1,t));return Math.hypot(a[0]+t*dx-px,a[1]+t*dy-py);}
function computeSkin(bones,W,H,d,joints,paint){
  const BI={};bones.forEach((b,i)=>BI[b.id]=i);const owner=new Int8Array(W*H).fill(-1),root=bones.findIndex(b=>!b.p);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(d[i*4+3]<20)continue;
    if(paint&&paint[i]>=0){owner[i]=paint[i];continue;}
    let best=1e9,bi=root;
    bones.forEach((b,k)=>{const A=joints[b.a],B=joints[b.b];if(b.below&&y<A[1]-2)return;
      const dd=segDist(x+.5,y+.5,A,B)*(b.w||1);if(dd<best){best=dd;bi=k;}});
    owner[i]=bi;}
  // îlots de moins de 8 pixels (débris) : rendus au morceau voisin le plus présent
  const seen=new Uint8Array(W*H);
  for(let s0=0;s0<W*H;s0++){if(seen[s0]||owner[s0]<0||(paint&&paint[s0]>=0))continue;const k=owner[s0],comp=[s0],nb={};seen[s0]=1;
    for(let q=0;q<comp.length;q++){const p=comp[q],x=p%W,y=(p/W)|0;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;const n=Y*W+X,o=owner[n];if(o<0)continue;
        if(o===k){if(!seen[n]){seen[n]=1;comp.push(n);}}else nb[o]=(nb[o]||0)+1;}}
    if(comp.length<8){let best=-1,bc=0;for(const o in nb)if(nb[o]>bc){bc=nb[o];best=+o;}if(best>=0)for(const p of comp)owner[p]=best;}}
  return owner;}

// Zone élargie de chaque os (2 pixels autour) : sert de sous-couche qui bouche les fentes aux raccords
function dilate(bones,W,H,d,owner,R){
  return bones.map((b,k)=>{const m=new Uint8Array(W*H);
    const kin=new Set([k]);bones.forEach((c,j)=>{if(c.id===b.p||c.p===b.id)kin.add(j);}); // seulement le parent et les enfants (pas l'autre jambe)
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(owner[y*W+x]!==k)continue;
      for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const X=x+i,Y=y+j;if(X<0||Y<0||X>=W||Y>=H||d[(Y*W+X)*4+3]<20||!kin.has(owner[Y*W+X]))continue;m[Y*W+X]=1;}}
    return m;});}

function frameAt(anim,i,n,P){const t=i/n*Math.PI*2,f=anim.f(t,P);f.off=[Math.round(f.off[0]),Math.round(f.off[1])];
  for(const k in f.ang)f.ang[k]=Math.round(f.ang[k]*10)/10;return f;}

function renderFrame(ctx,f,PAD){
  const {bones,W,H,d,joints,owner,dil}=ctx,OW=W+PAD*2,OH=H+PAD*2,o=new Uint8ClampedArray(OW*OH*4),world={},BI={};
  bones.forEach((b,i)=>BI[b.id]=i);
  const done=new Set();
  const solve=b=>{if(done.has(b.id))return;let m=M.rot(f.ang[b.id]||0,joints[b.a]);
    if(b.p){solve(bones[BI[b.p]]);m=M.mul(world[b.p],m);}else m=M.mul([1,0,0,1,f.off[0]+PAD,f.off[1]+PAD],m);world[b.id]=m;done.add(b.id);};
  bones.forEach(solve);
  const draw=(k,accept,onlyEmpty)=>{const b=bones[k],m=world[b.id],im=M.inv(m),c=[];
    for(const [x,y] of [[0,0],[W,0],[0,H],[W,H]])c.push(M.ap(m,x,y));
    const X0=Math.max(0,Math.floor(Math.min(...c.map(p=>p[0])))),X1=Math.min(OW,Math.ceil(Math.max(...c.map(p=>p[0]))));
    const Y0=Math.max(0,Math.floor(Math.min(...c.map(p=>p[1])))),Y1=Math.min(OH,Math.ceil(Math.max(...c.map(p=>p[1]))));
    for(let Y=Y0;Y<Y1;Y++)for(let X=X0;X<X1;X++){const q=(Y*OW+X)*4;if(onlyEmpty&&o[q+3])continue;
      const [sx,sy]=M.ap(im,X+.5,Y+.5),ix=Math.floor(sx),iy=Math.floor(sy);
      if(ix<0||iy<0||ix>=W||iy>=H)continue;const i=iy*W+ix;if(d[i*4+3]<20||!accept(i))continue;
      o[q]=d[i*4];o[q+1]=d[i*4+1];o[q+2]=d[i*4+2];o[q+3]=d[i*4+3];}};
  // 1) passe principale, dans l'ordre de dessin
  bones.forEach((b,k)=>draw(k,i=>owner[i]===k,false));
  // 2) sous-couche : chaque morceau élargi ne remplit que les trous laissés aux raccords
  bones.forEach((b,k)=>draw(k,i=>dil[k][i]===1,true));
  // 3) derniers trous d'un pixel entourés de matière
  const src=o.slice();
  for(let Y=1;Y<OH-1;Y++)for(let X=1;X<OW-1;X++){const q=(Y*OW+X)*4;if(src[q+3])continue;
    const nb=[q-4,q+4,q-OW*4,q+OW*4].filter(n=>src[n+3]);if(nb.length>=3){const n=nb[0];o[q]=src[n];o[q+1]=src[n+1];o[q+2]=src[n+2];o[q+3]=src[n+3];}}
  return {data:o,w:OW,h:OH,world};}

if(typeof module!=="undefined")module.exports={TEMPLATES,M,fitRig,computeSkin,dilate,frameAt,renderFrame};
