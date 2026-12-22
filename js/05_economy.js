// ============================================================
// NEON GRID — 05_economy: деньги, клуб GOLD DUST, казино, магазин, СТО, миссия «Феникс»
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// ДЕНЬГИ · СТРИП-КЛУБ «GOLD DUST» (квартал 4,3, через дорогу от офиса):
// 1-й этаж — сцена с танцовщицами, бар и танцпол; антресоль (лестница у
// восточной стены) — казино: стол блэкджека, рулетка, автоматы.
// МАГАЗИН «GUNS 24/7» (квартал 3,3): покупка автомата и ракетницы.
// Убитые педы роняют наличку — подбеги и подбери.
// ============================================================
let money=20000;
const moneyEl=document.getElementById('money'), weapEl=document.getElementById('weap');
function updateMoneyHUD(){ moneyEl.textContent='$ '+String(money).replace(/\B(?=(\d{3})+(?!\d))/g,' '); }
updateMoneyHUD();
const WEAPONS=[
  {name:'ПИСТОЛЕТ', cd:0.13,  price:0,     owned:true,  desc:'надёжная классика'},
  {name:'АВТОМАТ',  cd:0.075, price:2500,  owned:false, spread:0.02, desc:'шквал свинца'},
  {name:'РАКЕТНИЦА',cd:1.4,   price:10000, owned:false, rocket:true, desc:'бах!'},
  {name:'БИТА',     cd:0.52,  price:350,   owned:false, melee:true, desc:'разговор по-соседски'},
  // новые слоты — ТОЛЬКО в конец (п.7): сюжет/сейв/клавиши держат индексы 0..3
  {name:'ДРОБОВИК', cd:0.78,  price:3200,  owned:false, pellets:7, spread:0.085, desc:'в упор — разрыв'},
  {name:'СНАЙПЕРКА',cd:1.15,  price:7500,  owned:false, scope:true, desc:'Z или ПКМ — прицел'},
  {name:'ГРАНАТЫ',  cd:0.95,  price:600,   owned:false, grenade:true, ammo:0, pack:10, desc:'10 шт · взрыв через 2 с'}
];
let worldHint=null;
const clubLights=[];
let clubDanceMat=null;
let clubMirror=null;   // ФБ29: зеркальный шар над танцполом — крутит updateCash
// клубная подсветка: materials и спрайты, яркость считается каждый кадр
const clubGlowMats=[]; let clubNeonMat=null, clubHaloMat=null, clubPoolMat=null;
const casinoSpot={x:230,z:172.5};
const shopSpot={x:181,z:172.6};
let casinoRoulette=null;   // диск рулетки (п.17): геометрия отцентрована в нуле, позиция — на меше; крутит updateCash

// ---------- танцовщица (ФБ15-15, «с нуля») ----------
// Фигура — ОДНА гладкая поверхность: профиль «песочных часов» (Эрмит по опорным точкам)
// × эллипс + грудь и ягодицы гауссовыми выпуклостями. Бельё — полосы ТОЙ ЖЕ поверхности
// с отступом 5 мм: сидит по фигуре (раньше топ был двумя полушариями — «палка с шарами»).
// Шея и покатые плечи — продолжение профиля; голова — эллипс с сужением к подбородку,
// миндалевидные глаза со стрелками, брови, губы; волосы — шапочка с открытым лицом +
// ниспадающая прядь до лопаток + прядки у лица; руки с локтями (parts.elbowL/R), ноги
// с икрой и шпилькой; корпус гнётся в талии (parts.chest — торс, голова, руки, волосы).
// Геометрии общие на всех танцовщиц (STRIP_GEO, строятся один раз), материалы — свои.
let STRIP_GEO=null;
const SPROF=[[0.795,0],[0.805,0.085],[0.84,0.15],[0.885,0.18],[0.93,0.187],[0.975,0.178],[1.03,0.152],[1.085,0.133],[1.135,0.132],[1.19,0.150],[1.245,0.168],[1.30,0.174],[1.355,0.170],[1.40,0.152],[1.435,0.118],[1.462,0.070],[1.482,0.050],[1.52,0.046]];
function sprofR(y){   // радиус профиля по высоте: кубический Эрмит со скользящими касательными (сглаженные «часы»)
  const n=SPROF.length; let i=0; while(i<n-2&&SPROF[i+1][0]<y) i++;
  const p0=SPROF[Math.max(0,i-1)], p1=SPROF[i], p2=SPROF[i+1], p3=SPROF[Math.min(n-1,i+2)];
  const h=p2[0]-p1[0], t=CL((y-p1[0])/h,0,1), t2=t*t, t3=t2*t;
  const m1=(p2[1]-p0[1])/(p2[0]-p0[0])*h, m2=(p3[1]-p1[1])/(p3[0]-p1[0])*h;
  return Math.max(0,(2*t3-3*t2+1)*p1[1]+(t3-2*t2+t)*m1+(-2*t3+3*t2)*p2[1]+(t3-t2)*m2);
}
const _sP=new THREE.Vector3(), _sN1=new THREE.Vector3(), _sN2=new THREE.Vector3(), _sN3=new THREE.Vector3(), _sN4=new THREE.Vector3(), _sN5=new THREE.Vector3();
function sBody(a,y,rs,out){   // точка поверхности корпуса: a — угол (0 = перед, +z), y — высота, rs — радиальный масштаб
  const r=sprofR(y)*rs, x=Math.sin(a)*r, c=Math.cos(a);
  let z=c*r*0.70;
  const dy=y-1.262;   // грудь: две выпуклости вперёд, между ними ложбинка
  if(c>0) z+=c*0.058*(Math.exp(-((x-0.08)*(x-0.08)/0.0022+dy*dy/0.0034))+Math.exp(-((x+0.08)*(x+0.08)/0.0022+dy*dy/0.0034)));
  const hy=y-0.925;   // ягодицы: две доли назад, ложбинка по центру
  if(c<0) z+=c*0.050*(Math.exp(-((x-0.075)*(x-0.075)/0.0050+hy*hy/0.0070))+Math.exp(-((x+0.075)*(x+0.075)/0.0050+hy*hy/0.0070)));
  out.set(x,y,z); return out;
}
function sSurf(fn,t0,t1,rows,cols,open){   // параметрическая поверхность fn(a01,t,out); вокруг замкнута (или open); нормали наружу (проверено: спереди +z)
  const pos=[], uv=[], idx=[], ncol=open?cols+1:cols;
  for(let i=0;i<=rows;i++){ const t=t0+(t1-t0)*i/rows; for(let j=0;j<ncol;j++){ fn(j/cols,t,_sP); pos.push(_sP.x,_sP.y,_sP.z); uv.push(j/cols,i/rows); } }
  for(let i=0;i<rows;i++) for(let j=0;j<cols;j++){ const a=i*ncol+j, b=i*ncol+(open?j+1:(j+1)%cols), c=(i+1)*ncol+j, d=(i+1)*ncol+(open?j+1:(j+1)%cols); idx.push(a,b,c, b,d,c); }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function stripGeos(){
  if(STRIP_GEO) return STRIP_GEO;
  const TAU=Math.PI*2, G={};
  const bodyN=(a,y,out)=>{   // наружная нормаль корпуса (численно, центральные разности)
    const e=0.012;
    sBody(a+e,y,1,_sN1); sBody(a-e,y,1,_sN2); _sN3.subVectors(_sN1,_sN2);
    sBody(a,Math.min(1.52,y+e),1,_sN1); sBody(a,Math.max(0.795,y-e),1,_sN2); _sN4.subVectors(_sN1,_sN2);
    out.crossVectors(_sN3,_sN4); return out.lengthSq()>1e-12?out.normalize():out.set(0,-1,0);
  };
  const cloth=(off,y0,y1)=>(a01,t,out)=>{ const a=a01*TAU, y=y0+(y1-y0)*t; sBody(a,y,1,out); bodyN(a,y,_sN5); out.addScaledVector(_sN5,off); };
  // корпус в двух кусках: бёдра (статично) и торс (pivot chest на талии, гнётся). Низ торса
  // на 2% шире — прячется ПОД трусики (их верх 0.985) и над бёдрами, стыка не видно
  const yT=y=>0.965+(1.52-0.965)*y;
  G.hips=sSurf((a01,t,out)=>sBody(a01*TAU,0.795+(0.985-0.795)*t,1,out),0,1,10,40,false);          // бёдра — ровно до верха трусик
  G.torso=sSurf((a01,t,out)=>sBody(a01*TAU,yT(t),0.955+0.03*SM(0.965,0.985,yT(t)),out),0,1,36,40,false); // низ торса уже и спрятан под трусики; над краем — на 1.5% уже бёдер (скрутка корпуса разворачивает эллипс и иначе торчит зубцами)
  G.panties=sSurf(cloth(0.005,0.795,0.985),0,1,10,40,false);
  const strap=sg=>{ const pts=[]; for(const [y,ph,dz] of [[1.335,1.03,0.014],[1.39,0.5,0.002],[1.442,0,0],[1.39,-0.62,0.002],[1.30,-1.2,0.002]]){ const r=sprofR(y)+0.004; pts.push(new THREE.Vector3(sg*Math.cos(ph)*r, y, Math.sin(ph)*r*0.70+dz)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),16,0.006,6,false); };   // бретель через плечо
  G.bra=mergeGeos([sSurf(cloth(0.005,1.195,1.335),0,1,8,40,false), strap(1), strap(-1)]);
  // голова (центр 1.60): эллипс, низ сужен к подбородку, челюсть подана вперёд
  const H=1.60, both=[-1,1];
  const head=sSurf((a01,t,out)=>{ const th=t*Math.PI, y=-Math.cos(th), rho=Math.sin(th), x=rho*Math.sin(a01*TAU), z=rho*Math.cos(a01*TAU), low=Math.max(0,-y);
    let X=x*0.082*(1-0.42*low*low), Y=y*0.108, Z=z*0.094*(1-0.10*low);
    if(y<-0.25&&z>0.2) Z+=0.014*(-y)*z;   // челюсть и подбородок — вперёд (не плоское лицо)
    if(y<-0.55) Y*=0.93;
    out.set(X,Y,Z); },0,1,22,30,false).translate(0,H,0);
  const eyes=[], iris=[], blk=[], gold=[], lips=[], hair=[], skinTop=[head,
    new THREE.BoxGeometry(0.014,0.034,0.012).rotateX(-0.25).translate(0,H,0.086),           // переносица (низ — вперёд)
    new THREE.SphereGeometry(0.010,8,6).scale(0.85,0.75,1.0).translate(0,-0.021+H,0.091)];  // кончик носа
  for(const sg of both){
    eyes.push(new THREE.SphereGeometry(0.0165,10,8).scale(1.0,0.56,0.38).rotateY(sg*0.35).translate(sg*0.034,0.012+H,0.0775));  // миндалевидные, утоплены (не «выпученные»)
    iris.push(new THREE.SphereGeometry(0.0078,8,6).scale(1,1,0.4).rotateY(sg*0.35).translate(sg*0.034,0.012+H,0.0822));
    blk.push(new THREE.SphereGeometry(0.0036,6,5).translate(sg*0.034,0.012+H,0.0842));
    blk.push(new THREE.TorusGeometry(0.017,0.0018,4,12,Math.PI).scale(1.0,0.56,1).rotateY(sg*0.35).translate(sg*0.034,0.012+H,0.0795));   // стрелка по верхнему веку
    hair.push(new THREE.BoxGeometry(0.030,0.0032,0.006).rotateY(sg*0.35).rotateZ(sg*0.10).translate(sg*0.035,0.036+H,0.0795));               // бровь
    gold.push(new THREE.SphereGeometry(0.006,6,5).translate(sg*0.084,-0.017+H,-0.004));                                                   // серьга
    skinTop.push(new THREE.SphereGeometry(0.0055,6,5).translate(sg*0.0085,-0.025+H,0.0925));                                              // крыло носа
    skinTop.push(new THREE.SphereGeometry(0.016,6,5).scale(0.45,1.0,0.8).translate(sg*0.081,H,-0.006));                                   // ухо
  }
  blk.push(new THREE.TorusGeometry(0.049,0.0065,8,20).rotateX(Math.PI/2).translate(0,-0.122+H,0));   // чокер
  lips.push(new THREE.SphereGeometry(0.02,10,6).scale(0.95,0.26,0.35).translate(0,-0.044+H,0.0805), new THREE.SphereGeometry(0.019,10,6).scale(0.85,0.36,0.40).translate(0,-0.052+H,0.081));
  // волосы: шапочка до линии лба + бока/затылок (лицо открыто) + прядь вниз по спине (сужается к плечам, край волной) + прядки у лица
  const lin=(pts,t)=>{ let i=0; while(i<pts.length-2&&pts[i+1][0]<t) i++; const u=CL((t-pts[i][0])/(pts[i+1][0]-pts[i][0]),0,1); return LP(pts[i][1],pts[i+1][1],u); };
  const fall=sSurf((a01,t,out)=>{ const w=LP(0.95,1.15,SM(0.3,0.7,t)), th=(0.5-a01)*2*w, yB=-0.33+0.09*Math.pow(th/w,2), y=LP(yB,0.05,t),   // у головы узко (за ушами), к лопаткам чуть шире, край дугой
      r=lin([[0,0.092],[0.4,0.105],[0.6,0.122],[0.8,0.112],[1,0.10]],t), cz=lin([[0,-0.006],[0.4,-0.025],[0.6,-0.045],[1,-0.035]],t);
    out.set(Math.sin(th)*r, y+H, cz-Math.cos(th)*r); },0,1,14,16,true);
  hair.push(new THREE.SphereGeometry(0.109,22,10,0,TAU,0,1.18).scale(0.94,1.0,0.99).translate(0,0.01+H,-0.008),
            new THREE.SphereGeometry(0.109,22,14,Math.PI/2+0.85,TAU-1.7,0.25,1.95).scale(0.94,1.0,0.99).translate(0,0.01+H,-0.008), fall);
  for(const sg of both) hair.push(new THREE.LatheGeometry([[0,-0.28],[0.006,-0.25],[0.009,-0.18],[0.012,-0.09],[0.013,-0.02],[0.012,0.02],[0,0.03]].map(p=>new THREE.Vector2(p[0],p[1])),8).rotateX(-0.12).translate(sg*0.088,0.03+H,0.025));
  // конечности: профили снизу вверх (LatheGeometry: так нормали наружу); шар в локте закрывает сгиб
  const lathe=(pts,seg)=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),seg);
  const sph=(r,sx,sy,sz,x,y,z)=>{ const s=new THREE.SphereGeometry(r,10,8); s.scale(sx,sy,sz); s.translate(x,y,z); return s; };
  G.torso=mergeGeos([G.torso,...skinTop]);
  G.hair=mergeGeos(hair); G.lips=mergeGeos(lips); G.blk=mergeGeos(blk); G.gold=mergeGeos(gold); G.eyeW=mergeGeos(eyes); G.iris=mergeGeos(iris);
  G.armU=mergeGeos([lathe([[0.035,-0.285],[0.036,-0.24],[0.040,-0.16],[0.047,-0.09],[0.052,-0.03],[0.045,0],[0,0]],16), sph(0.052,1,1.05,0.95,0,-0.008,0), sph(0.0375,1,1,1,0,-0.285,0)]);   // шар локтя 0.0375 чуть шире кромок 0.035/0.037: срез не зубчит, «браслета» нет
  G.armF=mergeGeos([lathe([[0.018,-0.262],[0.021,-0.25],[0.024,-0.20],[0.029,-0.13],[0.034,-0.06],[0.037,-0.02],[0.036,0],[0,0]],16), sph(0.045,0.62,1.55,0.36,0,-0.327,0.004)]);
  G.leg=lathe([[0.030,-0.88],[0.032,-0.83],[0.038,-0.78],[0.052,-0.71],[0.062,-0.64],[0.064,-0.58],[0.058,-0.52],[0.055,-0.47],[0.056,-0.44],[0.062,-0.36],[0.074,-0.26],[0.083,-0.16],[0.086,-0.08],[0.085,-0.02],[0.06,0.02],[0,0.02]],18);   // верх бедра тоньше и не касается самого широкого места бёдер — линия проёма чистая
  G.garter=(function(){ const g=new THREE.CylinderGeometry(0.0915,0.0875,0.06,18,1,true); g.translate(0,-0.13,0); return g; })();   // +5 мм над ногой (18 сегментов): меньше — полоски z-fight
  G.shoe=mergeGeos([new THREE.CylinderGeometry(0.007,0.004,0.085,6).translate(0,-0.885,-0.028), sph(0.04,0.9,0.7,1.0,0,-0.815,-0.02), sph(0.06,0.62,0.38,1.85,0,-0.90,0.085), sph(0.045,0.75,0.9,1.0,0,-0.875,0.01)]);
  // торс/голова/бельё-верх/волосы — дети pivot chest (на талии, CY): их геометрии строились
  // в системе корпуса — переводим в систему pivot (иначе двойной сдвиг: торс висел в воздухе)
  for(const k of ['torso','hair','bra','blk','gold','lips','eyeW','iris']) G[k].translate(0,-1.0,0);
  STRIP_GEO=G; return G;
}
function makeStripper(){
  const G=stripGeos();
  const skin=fabMat('skin',CH([0xf2c9a4,0xe8b08e,0xdba57f,0xc68b5c]));   // кожа — PBR-пул (низкая rough)
  const hairMt=new THREE.MeshStandardMaterial({color:CH([0x1c1512,0x4a2f1a,0xb08830,0xcc3355,0x14100e,0x7a3d1e]),roughness:0.55,side:THREE.DoubleSide});
  const bik=fabMat('cotton',CH([0xe8365d,0x18c8c0,0x8a4fd8,0xf2c230,0xff2288,0x22ccff]),0.55);   // наряд танцовщицы — ткань (был глянец)
  const gold=stdMat(0xffd24a,0.2,{metalness:0.9}), shoeM=stdMat(0x14141a,0.18,{metalness:0.25}), blk=stdMat(0x1a1a22,0.4);
  const lipM=stdMat(CH([0xd43a5e,0xc22a48,0xe0557a]),0.35), eyeW=stdMat(0xf6f3ef,0.3), irisM=stdMat(CH([0x3f6f4a,0x4a6f9a,0x5a3a22,0x2f5f8f]),0.25);
  const g=new THREE.Group(); g.userData.isPedRoot=true;
  const mk=(geo,mat,parent)=>{ const m=new THREE.Mesh(geo,mat); m.castShadow=true; (parent||g).add(m); return m; };
  const parts={};
  mk(G.hips,skin); mk(G.panties,bik);
  const chest=new THREE.Object3D(); chest.position.set(0,1.0,0); g.add(chest); parts.chest=chest;
  mk(G.torso,skin,chest); mk(G.hair,hairMt,chest); mk(G.bra,bik,chest);
  g.userData.lod=[mk(G.blk,blk,chest), mk(G.gold,gold,chest), mk(G.lips,lipM,chest), mk(G.eyeW,eyeW,chest), mk(G.iris,irisM,chest)];   // дальше 45 м — без мелочей лица
  for(const [sx,key,ek] of [[-1,'armL','elbowL'],[1,'armR','elbowR']]){
    const p=new THREE.Object3D(); p.position.set(sx*0.172,0.405,0); chest.add(p); parts[key]=p; mk(G.armU,skin,p);
    const e=new THREE.Object3D(); e.position.set(0,-0.285,0); p.add(e); parts[ek]=e; mk(G.armF,skin,e);
  }
  for(const [sx,key] of [[-1,'legL'],[1,'legR']]){
    const p=new THREE.Object3D(); p.position.set(sx*0.086,0.93,0); g.add(p); parts[key]=p;
    mk(G.leg,skin,p); mk(G.garter,bik,p); mk(G.shoe,shoeM,p);
  }
  return {g,parts};
}
// AUDIT: общий пересчёт UV для box() — у BoxGeometry UV 0..1 на грань, фото-плитка
// должна быть в метрах (тайл 2 м; урок wallTex/detailNrm в 01_core:379). Раньше блок
// дословно дублировался в buildClub и buildShop.
function boxUV(g,w,h,d){ const T=2.0, F=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  const uv=g.attributes.uv;
  for(let f=0;f<6;f++) for(let i=0;i<4;i++){ const k=f*4+i;
    uv.setXY(k, uv.getX(k)*F[f][0]/T, uv.getY(k)*F[f][1]/T); } }
(function buildClub(){
  const X0=219,X1=247,Z0=167,Z1=195,H=7.2,T=0.6,Y=PLAT_H;
  // Волна 4 (landmarks): фото-PBR тёмного крашеного бетона ribbed_concrete_wall
  // (Poly Haven CC0, ATEX rib*). Итерация 2: pc2 гладкий (std стены
  // 28->30 — фактура не читалась), рёбра панелей дают relief. Цвет пересчитан под умножение картой: итог ≈ прежний
  // картой: tint 0xff60e0 -> итог ~sRGB(86,24,57), близок к прежнему 0x2e1722
  // (84,36,73), но с рёбрами/рельефом вместо плоского пятна.
  const cMap=aTex(ATEX.ribDiff,true), cNrm=aTex(ATEX.ribNor,false), cRgh=aTex(ATEX.ribRough,false);
  const wallMat=new THREE.MeshStandardMaterial({color:0xff60e0,roughness:0.92,map:cMap,normalMap:cNrm,roughnessMap:cRgh,normalScale:new THREE.Vector2(1.0,1.0)});
  const darkMat =new THREE.MeshStandardMaterial({color:0x1a1220,roughness:0.85});
  const redMat  =new THREE.MeshStandardMaterial({color:0x7a2030,roughness:0.8});
  const chromeMat=useEnv(new THREE.MeshStandardMaterial({color:0xc8ccd4,roughness:0.15,metalness:0.9}),0.8);
  // П.16: box() больше НЕ создает меш — геометрия копится в бакеты по материалу (образец аллеи в 04):
  // позиция печётся в вершины (translate), в хвосте IIFE — mergeGeos+addMerged на бакет.
  // Все структурные боксы имели castShadow=true — merged-мешу тот же флаг (addMerged(...,true))
  const clubBuckets=new Map();
  const box=(w,h,d,mat,x,y,z)=>{ const g=new THREE.BoxGeometry(w,h,d); g.translate(x,y,z);
    boxUV(g,w,h,d);   // AUDIT: Волна 4 — UV в метрах (тайл 2 м); общий хелпер boxUV (дубль в buildShop устранён)
    let bk=clubBuckets.get(mat); if(!bk){ bk=[]; clubBuckets.set(mat,bk); } bk.push(g); };

  // стены (вход со стороны офиса, z=Z1) + кровля
  box(231-(X0-T),H,T,wallMat,((X0-T)+231)/2,Y+H/2,Z1+T/2);
  box((X1+T)-235,H,T,wallMat,(235+(X1+T))/2,Y+H/2,Z1+T/2);
  box(4,H-2.6,T,wallMat,233,Y+2.6+(H-2.6)/2,Z1+T/2);
  colliderRects.push({x0:X0-T,z0:Z1,x1:231,z1:Z1+T,h:Y+H});
  colliderRects.push({x0:235,z0:Z1,x1:X1+T,z1:Z1+T,h:Y+H});
  box(X1-X0+2*T,H,T,wallMat,(X0+X1)/2,Y+H/2,Z0-T/2);
  colliderRects.push({x0:X0-T,z0:Z0-T,x1:X1+T,z1:Z0,h:Y+H});
  box(T,H,Z1-Z0,wallMat,X0-T/2,Y+H/2,(Z0+Z1)/2);
  colliderRects.push({x0:X0-T,z0:Z0,x1:X0,z1:Z1,h:Y+H});
  box(T,H,Z1-Z0,wallMat,X1+T/2,Y+H/2,(Z0+Z1)/2);
  colliderRects.push({x0:X1,z0:Z0,x1:X1+T,z1:Z1,h:Y+H});
  box(X1-X0+2*T,0.3,Z1-Z0+2*T,darkMat,(X0+X1)/2,Y+H+0.15,(Z0+Z1)/2);
  floorRects.push({x0:X0-T,x1:X1+T,z0:Z0-T,z1:Z1+T,h:Y+H+0.3});

  // тёмный пол
  const fg=new THREE.PlaneGeometry(X1-X0,Z1-Z0); fg.rotateX(-Math.PI/2); fg.translate((X0+X1)/2,Y+0.02,(Z0+Z1)/2);
  const fl=new THREE.Mesh(fg,new THREE.MeshStandardMaterial({color:0x241019,roughness:0.85})); fl.receiveShadow=true; scene.add(fl);

  // сцена с пилоном
  const stage=CYL(4.2,4.4,0.55,20); stage.translate(233,Y+0.275,173);
  const stM=new THREE.Mesh(stage,darkMat); stM.castShadow=true; stM.receiveShadow=true; scene.add(stM);
  floorRects.push({x0:228.8,x1:237.2,z0:168.8,z1:177.2,h:Y+0.55});
  box(0.12,3.2,0.12,chromeMat,233,Y+0.55+1.6,173);
  colliderRects.push({x0:232.8,z0:172.8,x1:233.2,z1:173.2,h:Y+3.9});
  // два подиума у стен
  for(const px of [225,241]){
    const pod=CYL(1.5,1.7,0.4,14); pod.translate(px,Y+0.2,189);
    const pm=new THREE.Mesh(pod,darkMat); pm.castShadow=true; pm.receiveShadow=true; scene.add(pm);
    floorRects.push({x0:px-1.4,x1:px+1.4,z0:187.7,z1:190.3,h:Y+0.4});
    box(0.1,2.8,0.1,chromeMat,px,Y+0.4+1.4,189);
    colliderRects.push({x0:px-0.2,z0:188.8,x1:px+0.2,z1:189.2,h:Y+3.4});
  }
  // бар с бутылками
  box(12,1.1,1.4,darkMat,226,Y+0.55,169.2);
  box(12.3,0.08,1.7,chromeMat,226,Y+1.13,169.2);
  colliderRects.push({x0:220,z0:168.4,x1:232,z1:170,h:Y+1.3});
  // Бутылки мержатся по цвету (п.16): 3 цвета × 2 бутылки = 3 меша; тени как были — НЕ
  // (ручной меш, а не addMerged: тот насильно ставит receiveShadow=true, бутылкам нельзя)
  {
    const bCols=[0x33cc66,0xcc4444,0xddaa33], bBk=[[],[],[]];
    for(let i=0;i<6;i++){ const bt=CYL(0.07,0.07,0.34,6); bt.translate(221.5+i*1.8,Y+1.35,168.7); bBk[i%3].push(bt); }
    for(let k=0;k<3;k++){ const bc=bCols[k];
      scene.add(new THREE.Mesh(mergeGeos(bBk[k]),new THREE.MeshStandardMaterial({color:bc,emissive:bc,emissiveIntensity:0.5,roughness:0.2}))); }
  }
  // диваны
  for(const sx of [221,238.5]){   // восточный сдвинут с 245: ступени лестницы x 242.5..245.5 тонули в них
    for(const sz of [181,187]){
      box(1.1,0.45,2.8,redMat,sx,Y+0.22,sz);
      box(0.25,0.95,2.8,redMat,sx+(sx<233?-0.42:0.42),Y+0.7,sz);
      colliderRects.push({x0:sx-0.6,z0:sz-1.4,x1:sx+0.6,z1:sz+1.4,h:Y+1});
    }
  }
  // мигающий танцпол
  const dcTex=(function(){ const S=128; const [c,x]=cv(S);
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){ x.fillStyle=(i+j)%2?'#ffffff':'#666666'; x.fillRect(i*16,j*16,16,16); }
    return new THREE.CanvasTexture(c); })();
  clubDanceMat=new THREE.MeshBasicMaterial({map:dcTex});
  const df=new THREE.Mesh(new THREE.PlaneGeometry(7,7),clubDanceMat);
  df.rotation.x=-Math.PI/2; df.position.set(233,Y+0.035,185); df.receiveShadow=true; scene.add(df);

  // лестница на антресоль (у восточной стены) + антресоль
  const stepsG=[];
  for(let i=0;i<14;i++){
    const hstep=0.257*(i+1), zT=193-i*0.93, zB=193-(i+1)*0.93;
    stepsG.push(mkBox(3,hstep,0.93,244,Y+hstep/2,(zT+zB)/2,1,1,false));
    floorRects.push({x0:242.5,x1:245.5,z0:zB,z1:zT,h:Y+hstep});
  }
  const stairM=new THREE.Mesh(mergeGeos(stepsG),darkMat); stairM.castShadow=true; stairM.receiveShadow=true; scene.add(stairM);
  box(X1-X0,0.3,180-Z0,wallMat,(X0+X1)/2,Y+3.6,(Z0+180)/2);
  floorRects.push({x0:X0,x1:X1,z0:Z0,z1:180,h:Y+3.75});
  // перила антресоли (проём для лестницы x 241.5..247)
  box(22.5,1.0,0.15,darkMat,230.25,Y+4.25,180);
  box(22.5,0.08,0.2,chromeMat,230.25,Y+4.78,180);
  colliderRects.push({x0:X0,z0:179.8,x1:241.5,z1:180.2,h:Y+4.9,hy:Y+3.3});
  // колонны под антресолью
  for(const cx of [222,236]){
    box(0.4,3.45,0.4,chromeMat,cx,Y+1.72,178);
    colliderRects.push({x0:cx-0.25,z0:177.75,x1:cx+0.25,z1:178.25,h:Y+3.5});
  }
  // казино на антресоли: блэкджек, рулетка, автоматы
  const CY2=Y+3.75;
  box(2.8,0.12,1.8,new THREE.MeshStandardMaterial({color:0x1e6b3a,roughness:0.6}),230,CY2+0.95,172.5);
  for(const lx of [-1.2,1.2])for(const lz of [-0.7,0.7]) box(0.1,0.9,0.1,darkMat,230+lx,CY2+0.45,172.5+lz);
  colliderRects.push({x0:228.5,z0:171.5,x1:231.5,z1:173.5,h:CY2+1.1,hy:CY2-0.2});
  // Рулетка (п.17): translate БОЛЬШЕ НЕ печётся в вершины — наивный rotation.y у меша с
  // печёным translate заставил бы диск орбитить вокруг мирового начала; позиция — на меш
  const rw=CYL(1.3,1.3,0.12,20);
  casinoRoulette=new THREE.Mesh(rw,new THREE.MeshStandardMaterial({color:0x6b1f1f,roughness:0.5}));
  casinoRoulette.position.set(238,CY2+0.95,172.5); casinoRoulette.castShadow=true; scene.add(casinoRoulette);
  for(const lx of [-1,1]) box(0.12,0.9,0.12,darkMat,238+lx,CY2+0.45,172.5);
  colliderRects.push({x0:236.6,z0:171.2,x1:239.4,z1:173.8,h:CY2+1.1,hy:CY2-0.2});
  const slotScreenMat=new THREE.MeshBasicMaterial({color:0xff44aa});   // один материал на все экраны (п.16): иначе три разных материала -> три бакета вместо одного merged-меша
  for(let i=0;i<3;i++){
    const sx0=223+i*2.2;
    box(0.9,1.7,0.7,darkMat,sx0,CY2+0.85,168.2);
    box(0.6,0.5,0.06,slotScreenMat,sx0,CY2+1.15,168.6);
    colliderRects.push({x0:sx0-0.5,z0:167.8,x1:sx0+0.5,z1:168.6,h:CY2+1.8,hy:CY2-0.2});
  }
  // танцовщицы: детализированные модели, танцуют у пилонов (анимация в cycle)
  for(const [dx0,dz0,fy,fa] of [[233.9,173.3,Y+0.55,Math.atan2(-0.9,-0.3)],[225.6,188.9,Y+0.4,-0.5],[240.4,188.9,Y+0.4,0.5]]){
    const {g,parts}=makeStripper(); scene.add(g);
    g.position.set(dx0,fy,dz0); g.rotation.y=fa;
    peds.push({g,parts,x0:dx0,x1:dx0,z0:dz0,z1:dz0,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:fy,dance:true,faceA:fa,vis:true,sh:true});
  }
  { const {g,parts}=makeHuman(true); scene.add(g);
    g.position.set(226,PLAT_H,168.9); g.rotation.y=Math.PI;
    peds.push({g,parts,x0:226,x1:226,z0:168.9,z1:168.9,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:true}); }
  { const {g,parts}=makeHuman(true); scene.add(g);
    const suit=stdMat(0x14161c,0.85);
    const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=suit;
    for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=suit;
    g.scale.set(1.12,1.12,1.12); g.position.set(233.5,PLAT_H,192.8); g.rotation.y=Math.PI;
    peds.push({g,parts,x0:233.5,x1:233.5,z0:192.8,z1:192.8,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:true}); }
  // свет: ОДИН точечный источник на весь клуб. Он ВСЕГДА в сцене, а яркость
  // считается от расстояния до игрока: вкл/выкл света заставляло три.js заново
  // собирать шейдер всех материалов — это и был фриз на 350 мс при входе в клуб.
  // Число источников постоянно — шейдер собирается один раз, на старте.
  const cl1=new THREE.PointLight(0xff1f9f,0,40,1.4);
  cl1.position.set(233,Y+3.4,181); scene.add(cl1); clubLights.push(cl1);
  // «эмиссионный допинг»: пол и диваны светятся розовым сами (интерьер). Стенам —
  // ПОСТОЯННАЯ слабая эмиссия (без пульса: пульсировавший весь короб смотрелся
  // дёшево, но нулевая эмиссия делала клуб «чёрной дырой» темней соседей — фидбек);
  // остальной свет фасада — постеры/кромка/полосы ниже
  wallMat.emissive.setHex(0xff2fa0); wallMat.emissiveIntensity=0.05;
  fl.material.emissive.setHex(0xff1f9f); fl.material.emissiveIntensity=0; clubGlowMats.push(fl.material);
  redMat.emissive.setHex(0xff2fa0); redMat.emissiveIntensity=0; clubGlowMats.push(redMat);
  // неоновые полосы под потолком большого зала (MeshBasic: свет рисует себя сам,
  // тонмаппинг выключен — иначе ACES превращал «клубную розу» в грязь)
  clubNeonMat=new THREE.MeshBasicMaterial({color:0xff2fa0,toneMapped:false});
  // ФБ53NEON (GPU-workflow): было 9 отдельных мешей (п.16) — а пульс живёт НА clubNeonMat
  // (14_main clubNeonMat.color.setRGB): собираем весь статичный неон клуба (полосы зала,
  // фасадные полосы, кромка крыши, грили динамиков, кромка танцпола) в ОДИН merged-меш
  // на том же clubNeonMat: минус 8 вызовов отрисовки, когда клуб во фрустуме. Статичны и
  // без теней все — вид идентичен. Входы после mergeGeos не переиспользовать (контракт диспоза).
  const neonGeos=[];
  for(const nz of [182.5,186,189.5]) neonGeos.push(new THREE.BoxGeometry(20,0.14,0.34).translate(233,Y+6.45,nz));
  for(const nx of [222.4,243.6]) neonGeos.push(new THREE.BoxGeometry(0.34,0.14,6.6).translate(nx,Y+6.45,186));
  // фасадные неон-полосы (ревью: восточная/южная стены были голым листом) — один merged меш
  {
    const vg=[];
    for(const vz of [172,180,188]) vg.push(new THREE.BoxGeometry(0.06,4.4,0.3).translate(X1+T+0.02,Y+2.5,vz));   // лицо стены x=X1+T: в толще не видна
    for(const vx of [226,233,240]) vg.push(new THREE.BoxGeometry(0.3,4.4,0.06).translate(vx,Y+2.5,Z0-T-0.02));
    for(const g of vg) neonGeos.push(g);   // ФБ53NEON: фасадные неон-полосы — в общий неон-меш
    const pl=[];   // тёмный цоколь: фасад не «парит» над тротуаром
    pl.push(new THREE.BoxGeometry(X1-X0+0.1,0.55,0.1).translate((X0+X1)/2,Y+0.275,Z0-T-0.03));
    pl.push(new THREE.BoxGeometry(0.1,0.55,Z1-Z0+0.1).translate(X1+T+0.03,Y+0.275,(Z0+Z1)/2));
    const pm=new THREE.Mesh(mergeGeos(pl),darkMat); pm.receiveShadow=true; scene.add(pm);
    // неон-кромка по линии крыши (силуэт короба читается ночью)
    const rb=[];
    rb.push(new THREE.BoxGeometry(0.14,0.16,Z1-Z0+2*T).translate(X1+T-0.1,Y+H+0.46,(Z0+Z1)/2));
    rb.push(new THREE.BoxGeometry(0.14,0.16,Z1-Z0+2*T).translate(X0-T+0.1,Y+H+0.46,(Z0+Z1)/2));
    rb.push(new THREE.BoxGeometry(X1-X0+2*T,0.16,0.14).translate((X0+X1)/2,Y+H+0.46,Z1+T-0.1));
    rb.push(new THREE.BoxGeometry(X1-X0+2*T,0.16,0.14).translate((X0+X1)/2,Y+H+0.46,Z0-T+0.1));
    for(const g of rb) neonGeos.push(g);   // ФБ53NEON: неон-кромка крыши — в общий неон-меш
    // светящиеся постеры-афиши на восточном и южном фасадах (клуб без окон был
    // глухой стеной темней соседей): неон на тёмном, toneMapped:false
    const mkPoster=(tx,x,y,z,ry)=>{
      // ФБ53b: FrontSide — постеры прижаты к фасаду, задняя грань только зря растеризуется
      // (камера из-за стены не бывает); toneMapped:false — как обещает комментарий выше
      // (ACESFilmic глушил постеры на фоне toneMapped:false-неона, видовая несогласованность)
      const m=new THREE.Mesh(new THREE.PlaneGeometry(2.6,3.4),
        new THREE.MeshBasicMaterial({map:tx,side:THREE.FrontSide,toneMapped:false}));
      m.position.set(x,y,z); m.rotation.y=ry; scene.add(m);
      (window.__reflExtra=window.__reflExtra||[]).push(m);   // FB87
      return m;
    };
    const poster=(big,small,accent)=>{
      const c2=document.createElement('canvas'); c2.width=160; c2.height=208;
      const q=c2.getContext('2d');
      q.fillStyle='#150a13'; q.fillRect(0,0,160,208);
      q.strokeStyle=accent; q.lineWidth=6; q.strokeRect(8,8,144,192);
      q.fillStyle=accent; q.textAlign='center';
      q.font='900 34px Arial'; q.fillText(big,80,74);
      q.font='700 20px Arial'; q.fillStyle='#ffd9a0'; q.fillText(small,80,116);
      q.font='900 26px Arial'; q.fillStyle='#3ae0ff'; q.fillText('24/7',80,168);
      return new THREE.CanvasTexture(c2);
    };
    mkPoster(poster('GOLD','DUST',' #ff5aa0'.trim()),X1+T+0.06,Y+3.3,170, Math.PI/2);
    mkPoster(poster('DJ','LIVE','#3ae0ff'),        X1+T+0.06,Y+3.3,177, Math.PI/2);
    mkPoster(poster('ШОУ','СТРИП','#baff4a'),      X1+T+0.06,Y+3.3,184, Math.PI/2);
    mkPoster(poster('БАР','КАЗИНО','#ff9a2a'),     222,Y+3.3,Z0-T-0.06, Math.PI);
    mkPoster(poster('НЕОН','НОЧЬ','#ff5aa0'),      240,Y+3.3,Z0-T-0.06, Math.PI);
    // тёплое обрамление входа (север, к офису): двери клубов светятся
    const dr=[];
    dr.push(new THREE.BoxGeometry(0.12,3.4,0.16).translate(231,Y+1.9,Z1+T+0.02));
    dr.push(new THREE.BoxGeometry(0.12,3.4,0.16).translate(235,Y+1.9,Z1+T+0.02));
    dr.push(new THREE.BoxGeometry(4.24,0.12,0.16).translate(233,Y+3.6,Z1+T+0.02));
    const dm=new THREE.Mesh(mergeGeos(dr),new THREE.MeshBasicMaterial({color:0xffd9a0,toneMapped:false}));
    dm.castShadow=false; scene.add(dm);
    (window.__reflExtra=window.__reflExtra||[]).push(dm);   // FB87: контур входа клуба
  }
  // гало: сцена, бар, танцпол и ПЛАШКА НАД ВХОДОМ — чтобы клуб был видно с улицы
  clubHaloMat=new THREE.SpriteMaterial({map:glowT,color:0xff2fa8,transparent:true,opacity:0,
    blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
  for(const [hx,hy,hz,hs] of [[233,Y+4.6,185,12],[226,Y+2.0,169.6,5],[233,Y+1.7,173.3,4],[233,Y+5.3,197.6,10]]){
    const sp=new THREE.Sprite(clubHaloMat); sp.position.set(hx,hy,hz); sp.scale.setScalar(hs); scene.add(sp);
  }
  // розовая лужа света на асфальте перед входом: «свет из клуба» видно снаружи ночью
  {
    const pc=document.createElement('canvas'); pc.width=pc.height=128; const pctx=pc.getContext('2d');
    const pg=pctx.createRadialGradient(64,64,6,64,64,62);
    pg.addColorStop(0,'rgba(255,60,170,0.55)'); pg.addColorStop(0.45,'rgba(255,40,160,0.20)'); pg.addColorStop(1,'rgba(255,30,150,0)');
    pctx.fillStyle=pg; pctx.fillRect(0,0,128,128);
    clubPoolMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(pc),transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false});
    const pool=new THREE.Mesh(new THREE.PlaneGeometry(15,11),clubPoolMat); pool.rotateX(-Math.PI/2); pool.position.set(233,0.05,201.5);
    pool.userData.noHit=true; pool.receiveShadow=false; scene.add(pool);
  }
  // вывеска: прозрачный фон + двойная отрисовка неона + без тонмаппинга
  // ФБ53SIGN (GPU-workflow): канвас 1024x256 вместо 2048x512 — плоскость 9x2.2 с 15-30 м
  // даёт ~100 экранных px, было 4-15-кратное перепотребление (~5.6 МиБ VRAM с mips на
  // вывеску и двойная загрузка на старте). Пропорция 4:1 сохранена — иначе текст «сплющен
  // и обрезан по краям» (от того старый размер и защищал); шрифты/координаты/тени
  // масштабированы ровно вдвое. Прецедент читаемости: вывеска тюрьмы 1024x256 (04).
  const cCan=document.createElement('canvas'); cCan.width=1024; cCan.height=256;
  const sx2=cCan.getContext('2d');
  sx2.clearRect(0,0,1024,256);
  sx2.textAlign='center'; sx2.textBaseline='middle';
  sx2.shadowColor='#ff2ba0';
  sx2.fillStyle='#ffd9ee';
  sx2.font='bold 88px Arial';
  sx2.shadowBlur=22; sx2.fillText('GOLD DUST',512,90);
  sx2.shadowBlur=11; sx2.fillText('GOLD DUST',512,90);
  sx2.font='bold 46px Arial';
  sx2.shadowBlur=14; sx2.fillText('STRIP · CASINO',512,200);
  sx2.shadowBlur=6; sx2.fillText('STRIP · CASINO',512,200);
  const cTx=new THREE.CanvasTexture(cCan);
  cTx.anisotropy=ANISO;   // ФБ53SIGN: конвенция проекта (01_core ANISO=min(8,max)), вывески её обходили
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(9,2.2),new THREE.MeshBasicMaterial({map:cTx,transparent:true,toneMapped:false}));
  sign.position.set(233,Y+6.3,Z1+T+0.08); scene.add(sign);
  (window.__reflExtra=window.__reflExtra||[]).push(sign);   // FB87: вывеска GOLD DUST
  // ФБ29: «живее» клуб. СВЕТОВ НЕ добавлено: кромка пола и динамики на clubNeonMat
  // (уже пульсирует от баса в 14_main), бутылки/фляконы — слабая эмиссия.
  {
    // табуреты у бара (рядом коллайдер — сквозь них не ходить)
    const stP=[],stS=[];
    for(const sx0 of [222.5,225.5,228.5,231.5]){
      stP.push(CYL(0.05,0.07,0.62,8).translate(sx0,Y+0.31,170.8));
      stP.push(CYL(0.22,0.26,0.06,10).translate(sx0,Y+0.03,170.8));
      stS.push(CYL(0.3,0.3,0.1,12).translate(sx0,Y+0.66,170.8));
    }
    addMerged(stP,darkMat,false); addMerged(stS,redMat,true);
    colliderRects.push({x0:222,z0:170.4,x1:232,z1:171.2,h:Y+0.75});
    // журнальные столики у диванов + бутылки и бокалы
    const tbC=[];
    for(const [tx,tz] of [[223.6,183.6],[240.8,183.6]]){   // восточный столик западнее габарита лестницы (242.5)
      tbC.push(CYL(0.75,0.75,0.07,14).translate(tx,Y+0.52,tz));
      tbC.push(CYL(0.06,0.09,0.5,8).translate(tx,Y+0.26,tz));
      tbC.push(CYL(0.3,0.34,0.05,10).translate(tx,Y+0.03,tz));
    }
    addMerged(tbC,chromeMat,false);
    const btG=[],glG=[];
    for(const [tx,tz] of [[223.6,183.6],[240.8,183.6]]){   // восточный столик западнее габарита лестницы (242.5)
      btG.push(CYL(0.06,0.06,0.3,6).translate(tx+0.2,Y+0.71,tz-0.15));
      btG.push(CYL(0.06,0.06,0.3,6).translate(tx-0.25,Y+0.71,tz+0.2));
      glG.push(CYL(0.045,0.03,0.12,6).translate(tx+0.35,Y+0.62,tz+0.25));
      glG.push(CYL(0.045,0.03,0.12,6).translate(tx-0.1,Y+0.62,tz-0.3));
    }
    scene.add(new THREE.Mesh(mergeGeos(btG),new THREE.MeshStandardMaterial({color:0x33cc66,emissive:0x33cc66,emissiveIntensity:0.45,roughness:0.2})));
    scene.add(new THREE.Mesh(mergeGeos(glG),new THREE.MeshStandardMaterial({color:0xd8f0f8,roughness:0.1,transparent:true,opacity:0.6})));
    colliderRects.push({x0:222.7,z0:182.7,x1:224.5,z1:184.5,h:Y+0.6});
    colliderRects.push({x0:239.9,z0:182.7,x1:241.7,z1:184.5,h:Y+0.6});   // сдвинут следом за столиком
    // акустические стойки у южной кромки сцены (ВНЕ floorRect сцены 228.8..237.2 —
    // иначе под ними groundY=0.55 без видимой сцены и игрок «весит» в воздухе)
    const spB=[],spG=[];
    for(const sx0 of [228.2,237.8]){
      spB.push(mkBox(0.9,1.9,0.75,sx0,Y+0.95,177.8,1,1,false));
      spG.push(mkBox(0.62,0.62,0.04,sx0,Y+1.45,178.2,1,1,false));
      spG.push(mkBox(0.62,0.62,0.04,sx0,Y+0.7,178.2,1,1,false));
    }
    addMerged(spB,darkMat,true);
    for(const g of spG) neonGeos.push(g);   // ФБ53NEON: грили динамиков — в общий неон-меш
    colliderRects.push({x0:227.7,z0:177.4,x1:228.7,z1:178.2,h:Y+1.9});
    colliderRects.push({x0:237.3,z0:177.4,x1:238.3,z1:178.2,h:Y+1.9});
    // зеркальный шар: шток в потолок + гранёный шар (flatShading — иначе вращение не видно)
    const rodM=new THREE.Mesh(CYL(0.03,0.03,1.3,6),chromeMat); rodM.position.set(233,Y+6.75,185); scene.add(rodM);
    const mbM=useEnv(chromeMat.clone(),0.8); mbM.flatShading=true;
    clubMirror=new THREE.Mesh(new THREE.SphereGeometry(0.42,12,10),mbM);
    clubMirror.position.set(233,Y+5.85,185); clubMirror.castShadow=false; scene.add(clubMirror);
    // пульсирующая кромка танцпола (clubNeonMat — бас уже двигает яркость в 14_main)
    const feB=[mkBox(7.6,0.1,0.22,233,Y+0.05,181.3,1,1,false), mkBox(7.6,0.1,0.22,233,Y+0.05,188.7,1,1,false),
      mkBox(0.22,0.1,7.6,229.3,Y+0.05,185,1,1,false), mkBox(0.22,0.1,7.6,236.7,Y+0.05,185,1,1,false)];
    for(const g of feB) neonGeos.push(g);   // ФБ53NEON: кромка танцпола — в общий неон-меш
    // ФБ53NEON: все неон-геометрии клуба собраны — один меш на все (9 мешей -> 1);
    // mergeGeos диспозит входы сам, переиспользования входов нет (контракт 01_core)
    const neonM=new THREE.Mesh(mergeGeos(neonGeos),clubNeonMat); neonM.castShadow=false; neonM.receiveShadow=false; scene.add(neonM);
    // ковролин у входа (на плите 0.16; розовая лужа pool лежит выше ковра — аддитив)
    const carpM=new THREE.Mesh(mkBox(4.6,0.04,6.4,233,Y+0.02,198.4,1,1,false),
      new THREE.MeshStandardMaterial({color:0x5a1220,roughness:0.95}));
    carpM.receiveShadow=true; scene.add(carpM);
    // посетители: у бара, двое у дивана, один на антресоли к рулетке (idle)
    const JC=[0x8a4a6a,0x4a6a8a,0x6a8a5a,0x8a6a4a,0x5a5a8a];
    for(const [px,pz,ry,fy] of [[224.5,171.7,Math.PI,Y],[223.4,181.2,-Math.PI/2,Y],[224.4,182.0,Math.PI/2,Y],[236.2,171.8,Math.PI/2,CY2]]){
      const {g,parts}=makeHuman(true); scene.add(g);
      const jm=stdMat(CH(JC),0.85);
      const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=jm;
      g.position.set(px,fy,pz); g.rotation.y=ry;
      peds.push({g,parts,x0:px,x1:px,z0:pz,z1:pz,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:fy,idle:true,vis:true,sh:true});
    }
    // охрана у входа (двое, очки-не-очти: просто строгий костюм крупнее) + очередь
    for(const [px,pz,ry] of [[230.2,196.8,0],[235.8,196.8,0]]){
      const {g,parts}=makeHuman(true); scene.add(g);
      const suit=stdMat(0x14161c,0.85);
      const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=suit;
      for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=suit;
      g.scale.set(1.18,1.18,1.18); g.position.set(px,PLAT_H,pz); g.rotation.y=ry;
      peds.push({g,parts,x0:px,x1:px,z0:pz,z1:pz,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:true});
    }
    for(const [px,pz,ry] of [[232.4,198.2,Math.PI],[234.0,199.0,Math.PI]]){
      const {g,parts}=makeHuman(true); scene.add(g);
      const jm=stdMat(CH(JC),0.85);
      const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=jm;
      g.position.set(px,PLAT_H,pz); g.rotation.y=ry;
      peds.push({g,parts,x0:px,x1:px,z0:pz,z1:pz,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:true});
    }
  }
  // П.16: по одному merged-мешу на бакет (castShadow=true — все структурные боксы его имели; receiveShadow внутри addMerged)
  for(const [mat,bk] of clubBuckets) addMerged(bk,mat,true);
})();

(function buildShop(){
  const X0=167,X1=195,Z0=167,Z1=195,H=4.2,T=0.6,Y=PLAT_H;
  // Волна 4 (landmarks): фото-PBR промышленного бетона brushed_concrete (CC0, ATEX brc*);
  // цвет пересчитан под умножение картой: итог ≈ прежний 0x3a4048 (симуляция тона).
  const sMap=aTex(ATEX.brcDiff,true), sNrm=aTex(ATEX.brcNor,false), sRgh=aTex(ATEX.brcRough,false);
  const wallMat=new THREE.MeshStandardMaterial({color:0xbccce8,roughness:0.92,map:sMap,normalMap:sNrm,roughnessMap:sRgh,normalScale:new THREE.Vector2(0.8,0.8),emissive:new THREE.Color(0.014,0.016,0.020)});   // яркость фасада (прогон «яркость фасадов»): 0x96add4*карта brc давала теневую сторону lum 23.9 (чёрная дыра); 0xbccce8 + emissive sky-fill (0.014,0.016,0.020) — lum 53.0 при пороге 35.6, освещённая 129.6->139.2 (без выгорания)
  const darkMat=new THREE.MeshStandardMaterial({color:0x1a1e24,roughness:0.85});
  const metalM=new THREE.MeshStandardMaterial({color:0x70767e,roughness:0.4,metalness:0.6});
  const gunM=new THREE.MeshStandardMaterial({color:0x22252b,roughness:0.4,metalness:0.6});
  // П.16: как в клубе — box()-геометрия в бакеты по материалу, merge в хвосте IIFE
  const shopBuckets=new Map();
  const box=(w,h,d,mat,x,y,z)=>{ const g=new THREE.BoxGeometry(w,h,d); g.translate(x,y,z);
    boxUV(g,w,h,d);   // AUDIT: Волна 4 — UV в метрах (тайл 2 м); общий хелпер boxUV (дубль в buildClub устранён)
    let bk=shopBuckets.get(mat); if(!bk){ bk=[]; shopBuckets.set(mat,bk); } bk.push(g); };
  // стены (вход z=Z1, проём x 178..182) + кровля
  box(178-(X0-T),H,T,wallMat,((X0-T)+178)/2,Y+H/2,Z1+T/2);
  box((X1+T)-182,H,T,wallMat,(182+(X1+T))/2,Y+H/2,Z1+T/2);
  box(4,H-2.6,T,wallMat,180,Y+2.6+(H-2.6)/2,Z1+T/2);
  colliderRects.push({x0:X0-T,z0:Z1,x1:178,z1:Z1+T,h:Y+H});
  colliderRects.push({x0:182,z0:Z1,x1:X1+T,z1:Z1+T,h:Y+H});
  box(X1-X0+2*T,H,T,wallMat,(X0+X1)/2,Y+H/2,Z0-T/2);
  colliderRects.push({x0:X0-T,z0:Z0-T,x1:X1+T,z1:Z0,h:Y+H});
  box(T,H,Z1-Z0,wallMat,X0-T/2,Y+H/2,(Z0+Z1)/2);
  colliderRects.push({x0:X0-T,z0:Z0,x1:X0,z1:Z1,h:Y+H});
  box(T,H,Z1-Z0,wallMat,X1+T/2,Y+H/2,(Z0+Z1)/2);
  colliderRects.push({x0:X1,z0:Z0,x1:X1+T,z1:Z1,h:Y+H});
  box(X1-X0+2*T,0.3,Z1-Z0+2*T,darkMat,(X0+X1)/2,Y+H+0.15,(Z0+Z1)/2);
  floorRects.push({x0:X0-T,x1:X1+T,z0:Z0-T,z1:Z1+T,h:Y+H+0.3});
  // витрины/цоколь на юге и востоке (ревью: стены были голым тёмным листом).
  // УРОК: первый раз этот блок вставился в КЛУБ — у клуба и магазина идентичные
  // строки box(X1-X0+2*T,...)+floorRects (h:Y+H+0.3), различие только в КОММЕНТАРИИ
  // следующей строки («// тёмный пол» у клуба vs «// пол» здесь) — якорь обязан
  // включать такой уникальный хвост, иначе груз едет к соседу.
  {
    const gm=new THREE.MeshBasicMaterial({color:0xffdfae,toneMapped:false});   // «свет изнутри», без прозрачности
    const win=[], fr2=[];
    for(const wx of [171.5,175.5,185.5,189.5]){
      // панель на 2 см ПЕРЕД лицом рамы (рама 166.31..166.41): внутри рамы-бокса невидима (урок аллеи)
      win.push(new THREE.PlaneGeometry(2.4,1.5).rotateY(Math.PI).translate(wx,Y+1.75,Z0-T-0.11));
      fr2.push(new THREE.BoxGeometry(2.6,1.7,0.1).translate(wx,Y+1.75,Z0-T-0.05));
    }
    for(const wz of [172,180,188]){
      win.push(new THREE.PlaneGeometry(2.4,1.5).rotateY(Math.PI/2).translate(X1+T+0.11,Y+1.75,wz));
      fr2.push(new THREE.BoxGeometry(0.1,1.7,2.6).translate(X1+T+0.05,Y+1.75,wz));
    }
    const wm2=new THREE.Mesh(mergeGeos(win),gm); wm2.castShadow=false; scene.add(wm2);
    const fm2=new THREE.Mesh(mergeGeos(fr2),darkMat); fm2.castShadow=true; scene.add(fm2);
    const pl2=[];   // цоколь
    pl2.push(new THREE.BoxGeometry(X1-X0+0.1,0.5,0.1).translate((X0+X1)/2,Y+0.25,Z0-T-0.03));
    pl2.push(new THREE.BoxGeometry(0.1,0.5,Z1-Z0+0.1).translate(X1+T+0.03,Y+0.25,(Z0+Z1)/2));
    const pm2=new THREE.Mesh(mergeGeos(pl2),darkMat); pm2.receiveShadow=true; scene.add(pm2);
  }
  // пол
  const fg=new THREE.PlaneGeometry(X1-X0,Z1-Z0); fg.rotateX(-Math.PI/2); fg.translate((X0+X1)/2,Y+0.02,(Z0+Z1)/2);
  const fl=new THREE.Mesh(fg,new THREE.MeshStandardMaterial({color:0x2c3036,roughness:0.9})); fl.receiveShadow=true; scene.add(fl);
  // прилавок
  box(7,1.05,1.1,darkMat,181,Y+0.52,171);
  box(7.2,0.07,1.3,metalM,181,Y+1.08,171);
  colliderRects.push({x0:177.4,z0:170.4,x1:184.6,z1:171.6,h:Y+1.2});
  // стеллажи с оружием на задней стене
  for(let i=0;i<3;i++){
    const wx=171+i*4;
    box(2.4,0.1,0.5,darkMat,wx,Y+1.9,167.6);
    box(0.9,0.09,0.1,gunM,wx-0.4,Y+2.02,167.6);
    box(0.7,0.09,0.1,gunM,wx+0.5,Y+2.02,167.6);
    box(2.4,0.1,0.5,darkMat,wx,Y+2.7,167.6);
    box(0.8,0.09,0.1,gunM,wx,Y+2.82,167.6);
  }
  // продавец
  { const {g,parts}=makeHuman(true); scene.add(g);
    const un=stdMat(0x2e5c34,0.85);
    const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=un;
    for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=un;
    g.position.set(181,PLAT_H,170); g.rotation.y=0;
    peds.push({g,parts,x0:181,x1:181,z0:170,z1:170,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:true}); }
  // свет убран (см. комментарий в клубе): магазин освещён эмиссией вывески и витрины
  // ФБ53SIGN: канвас 1024x256 под пропорцию плоскости 8x1.8 (было 2048x512 — ~5.6 МиБ VRAM
  // при ~100 экраных px; шрифты/координаты/тени масштаб ровно вдвое, анизотропия — конвенция ANISO)
  const sCan=document.createElement('canvas'); sCan.width=1024; sCan.height=256;
  const sx2=sCan.getContext('2d');
  sx2.clearRect(0,0,1024,256);
  sx2.textAlign='center'; sx2.textBaseline='middle';
  sx2.shadowColor='#39ff70';
  sx2.fillStyle='#eaffea';
  sx2.font='bold 100px Arial';
  sx2.shadowBlur=22; sx2.fillText('GUNS 24/7',512,128);
  sx2.shadowBlur=11; sx2.fillText('GUNS 24/7',512,128);
  const sTx=new THREE.CanvasTexture(sCan);
  sTx.anisotropy=ANISO;   // ФБ53SIGN
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(8,1.8),new THREE.MeshBasicMaterial({map:sTx,transparent:true,toneMapped:false}));
  sign.position.set(181,Y+3.4,Z1+T+0.08); scene.add(sign);
  // П.16: по одному merged-мешу на бакет (castShadow=true как у всех структурных боксов)
  for(const [mat,bk] of shopBuckets) addMerged(bk,mat,true);
})();

// ---------- выпадающая наличка ----------
const cash=[];
const cashMat=(function(){ const S=64; const [c,x]=cv(S);
  x.fillStyle='#0c2a12'; x.beginPath(); x.arc(32,32,30,0,7); x.fill();
  x.strokeStyle='#39ff70'; x.lineWidth=3; x.beginPath(); x.arc(32,32,27,0,7); x.stroke();
  x.fillStyle='#39ff70'; x.font='bold 38px Arial'; x.textAlign='center'; x.textBaseline='middle'; x.fillText('$',32,34);
  return new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,side:THREE.DoubleSide}); })();
const cashGeo=new THREE.PlaneGeometry(0.55,0.55);   // ФБ52b (workflow «Оптимизация FPS»): общая геометрия купюр (образец stashGeo 06:16); ПРИ утилизации НЕ диспозить
// ФБ53CASH (GPU-workflow): было new Mesh на каждую купюру = вызов отрисовки + слот
// прозрачной сортировки на живую купюру (пик: 16 пачек инкассатора сразу (07:619) плюс
// трупы killPed; ev-пачки лежат по 80 с) -> ОДИН InstancedMesh-пул (приём propInst 02).
// Контракт js/07 не тронут: записи живут в cash[], cash[length-1] после dropCash — свежая
// (07:619 навешивает .ev), обход q.ev (07:630) считает по записям. Общие cashGeo/cashMat
// ПРИ утилизации НЕ диспозить (урок CAR_SHARED_GEO). Фаза покачания — В записи: в пуле
// индекс после swap-remove плывёт (была привязана к индексу массива). noHit — по уроку
// propInst (02:4475): инстанс-пул без флага каждый выстрел платил бы рейкастом по слотам
// (раньше динамические купюры в smallTargets не попадали — список строится на старте
// (10:587) до первой купюры; noHit сохраняет то же поведение и для пула).
const CASH_CAP=96;   // запас поверх пачки события + трупов; при переполнении вытесняем старейшую
const cashInst=new THREE.InstancedMesh(cashGeo,cashMat,CASH_CAP);
cashInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
cashInst.frustumCulled=false; cashInst.castShadow=false; cashInst.receiveShadow=false; cashInst.userData.noHit=true;
cashInst.count=0;
scene.add(cashInst);
let cashSeq=0;
const _cashM4=new THREE.Matrix4(),_cashQ=new THREE.Quaternion(),_cashE=new THREE.Euler(0,0,0,'YXZ'),_cashPv=new THREE.Vector3(),_cashS1=new THREE.Vector3(1,1,1);
function cashRemoveAt(i){ const last=cash.pop(); if(i<cash.length) cash[i]=last; }   // ФБ53CASH: swap-remove, слот = индекс массива
function dropCash(x,z,val,y){
  if(cash.length>=CASH_CAP){   // переполнение: вытесняем самую старую (обычно уже подобранная)
    let wi=0,wt=-1; for(let i=0;i<cash.length;i++){ if(cash[i].t>wt){ wt=cash[i].t; wi=i; } }
    cashRemoveAt(wi);
  }
  cash.push({x,z,y:(y!==undefined?y:PLAT_H)+0.55,ry:0,val,t:0,ph:(cashSeq++)*1.7});   // последняя запись = свежая (контракт 07:619)
}
function updateCash(dt,now){
  if(casinoRoulette) casinoRoulette.rotation.y+=dt*0.5;   // п.17: рулетка крутится на месте (геометрия отцентрована, позиция на меше)
  if(clubMirror) clubMirror.rotation.y+=dt*0.9;   // ФБ29: зеркальный шар над танцполом
  if(AMB.bar){ const k=Math.floor(now*0.004)%2; AMB.bar[0].visible=(k===0); AMB.bar[1].visible=(k!==0); }   // ФБ29: мигалка скорой поочерёдно
  for(let i=cash.length-1;i>=0;i--){
    const c=cash[i]; c.t+=dt; c.ry+=2.4*dt;
    c.y+=Math.sin(now*0.004+c.ph)*0.12*dt;   // ФБ53CASH: фаза в записи, не в индексе
    const dx=playerState.x-c.x, dz=playerState.z-c.z, dy=playerState.y-c.y;
    if(dx*dx+dz*dz<1.7 && Math.abs(dy)<2.2){
      money+=c.val; updateMoneyHUD(); coinSound();
      if(c.ev){ c.ev=false; if(EVENTS.loot){ EVENTS.loot.got++; EVENTS.loot.sum+=c.val; } }   // пачка из события: HUD считает
      cashRemoveAt(i); continue;   // ФБ53CASH: cashGeo/cashMat общие — не диспозить
    }
    if(c.t>(c.ev?80:30)) cashRemoveAt(i);   // куш из инкассатора лежит дольше; ФБ53CASH: общее не диспозить
  }
  cashInst.count=cash.length;
  if(cash.length){   // «дешевле не писать»: в пустоту матрицы и needsUpdate не трогаем (писатель матриц один — updateCash)
    for(let i=0;i<cash.length;i++){ const c=cash[i]; _cashPv.set(c.x,c.y,c.z); _cashE.set(0,c.ry,0); _cashQ.setFromEuler(_cashE); _cashM4.compose(_cashPv,_cashQ,_cashS1); cashInst.setMatrixAt(i,_cashM4); }
    cashInst.instanceMatrix.needsUpdate=true;
  }
}

// ---------- единая точка убийства педа: деньги + розыск ----------
function killPed(p,pw,byPlayer){   // byPlayer=false — убил НЕ игрок (волна ядерки, Арасака): без пачки денег, счётчика убийств и розыска
  // Адам Смэшер — босс: киберброня не даёт «умереть с одного выстрела». pw>=8 —
  // взрыв/сбитая машина (60 урона), pw=7 (выстрел) — урон по оружию. hitCd не даёт
  // машине, едущей по телу, плавить hp каждый кадр. Снос башни выставляет hp=0 —
  // броня обходится, Адам гибнет вместе со зданием.
  if(p.boss){
    if(p.dead||p.down>0) return;
    if(p.hitCd>0&&p.hp>0&&byPlayer!==false) return;   // AUDIT: hitCd — кулдаун только для ударов игрока/машины; убийство не игроком (снос башни на Адама, волна обломков) проходит всегда
    if(byPlayer!==false) p.hitCd=0.4;   // AUDIT: на чужом ударе кулдаун не ставим — иначе он проглотит следующий выстрел игрока в ближайшие 0.4 с
    if(p.hp>0){
      p.hp-=pw>=8?60:(curWeapon===1?10:16);
      drawAdamBar(); adamHitSound();
      if(p.hp>0){ if(!p.warned){ p.warned=true; showMsg('У СМАШЕРА КИБЕРБРОНЯ'); } return; }
      showMsg('АДАМ СМАШЕР ПОВЕРЖЕН');
    }
  }
  p.down=1e9; p.fall=0;   // ФБ20 (фидбек «адам смешер/коп/пед после смерти не должен возрождаться»): down=1e9 ВСЕМ — труп остаётся лежать, никто не встаёт (охрана/курьер/зачищенная банда и так не вставали; down-тик в frame просто увядает)
  const dxp=p.g.position.x-playerState.x, dzp=p.g.position.z-playerState.z, dd=Math.hypot(dxp,dzp)||1;
  p.kb={x:dxp/dd*pw, y:2.5, z:dzp/dd*pw};
  if(!p.boss) spawnBlood(p.g.position, dxp, dzp, 7);   // ФБ14-7: кровь летит в сторону выстрела (Адам — киборг, не кровавит)
  if(byPlayer!==false) dropCash(p.g.position.x, p.g.position.z, p.cop?100:(p.boss?RI(150,260):RI(15,60)), p.g.position.y);   // чужие смерти не разбрасывают деньги
  // курьер грохнут — кейс с картой падает у тела: прохождение не ломается (фидбек)
  if(p.courier&&STORY.on&&STORY.state==='ch3'&&!STORY.caseDrop){
    spawnCaseDrop(p.g.position.x,p.g.position.z);
    STORY.courier=null;
    showMsg('КЕЙС УПАЛ — ПОДБЕРИ У ТЕЛА КУРЬЕРА',3.5);
  }
  // сюжет: с первой «смерти» Адама выпадает ключ Микоши (один раз, только в story-режиме)
  if(p.boss&&STORY.on&&!STORY.det&&!STORY.detDropped&&!arasaka.dead){
    storyDropDet(p.g.position.x, p.g.position.y, p.g.position.z); STORY.detDropped=true;
  }
  // банда во дворе зачищена: легли ВСЕ трое одновременно → двор «под тобой»,
  // они больше не встают (down=1e9 как у охраны), награда один раз (флаг cleared)
  if(p.gang&&p.home&&!p.home.cleared){
    let all=true; for(const m of p.home.members) if(m.down<=0) all=false;
    if(all){ p.home.cleared=true;
      for(const m of p.home.members) m.down=1e9;
      if(byPlayer!==false){   // двор, вынесенный волной, помечается зачищенным БЕЗ награды и подсказки
      const rw=400+RI(0,4)*50; money+=rw; updateMoneyHUD(); coinSound();
      showMsg('ДВОР ЗАЧИЩЕН — БАНДА БОЛЬШЕ НЕ ВЕРНЁТСЯ · +$'+rw,4);
      if(!STASH.hinted){ STASH.hinted=true;
        showMsg('СЛУХ: ТАЙНИКИ НА КРЫШАХ СВЕТЯТ ЯНТАРНЫМ — '+stashes.length+' ШТУК ПО ГОРОДУ',5);
      }
      }
    }
  }
  if(p.umb){ umbrellaDetach(p.umb); p.umb=null; }   // зонт не лежит на трупе
  if(!STORY.on&&byPlayer!==false){ if(p.cop) copKills++; else pedKills++; recomputeWanted(); updateWantedHUD(); }   // звёзды только за СВОИ убийства: у волны/Арасаки авторство не игрока (clearWanted при детонации был ДО очереди — 97 жертв поднимали 2★ и копы забивали подходящих к руинам)
  if(p.cop&&p.recyclable) p.corpseT=performance.now()+(wanted>=2?10000:18000);   // ФБ21/26 (фидбек «перестрелял копов — поток ослабевает»): труп 18 с, при 2★+ 10 с — ПОСЛЕ recomputeWanted, иначе первый килл бойни жил по старому wanted. Down-тик в frame (14_main) зовёт respawnCop. Блокпостные копы (без recyclable) — не ресайклятся
  // во время миссии звёзды не начисляются вообще (фидбек): бойня у башни не должна
  // загораживать HUD и натравливать копов посреди финала
  // ФБ20: перезарядки брони больше нет — смерть Адама постоянная (down=1e9); hp-полоска гаснет сама: adamBarFrame прячет её при down>0
}

// --- ПАНИКА РАЙОНА (план «геймплей»): выстрел/взрыв/сигнализация — активные
//     педы в радиусе разбегаются от точки. Отдельный флаг fleeT поверх ИИ:
//     ветка периметра пропускается, бег напрямую с collide-скольжением;
//     копы/банды/охрана/курьер/босс не пугаются (свои ветки) ---
function panicAt(x,z,rad,why){   // why — повод ('shot'/'boom'/'alarm'…): ближайший гражданский кричит (п.10)
  for(let i=0;i<activePeds.length;i++){
    const p=activePeds[i];
    if(p.cop||p.gang||p.guard||p.courier||p.boss||p.ev||p.px===undefined||p.down>0) continue;   // p.ev — актёр события (своё ИИ)
    const dx=p.g.position.x-x, dz=p.g.position.z-z;
    if(dx*dx+dz*dz>rad*rad) continue;
    p.fleeT=(why==='shot'||why==='boom')?R(3.8,5.4):R(2.8,4.2); p.fleeX=x; p.fleeZ=z;   // ФБ26: стрельба/взрыв гонят дольше (спринт ~3.4 м/с — 13-18 м от эпицентра)
  }
  critterPanic(x,z,rad);   // зверушки (крысы/коты/голуби) боятся вместе с районом
  if(why) sayNear(x,z,rad,why);
}

// ---------- звуки денег / покупок / взрывов ----------
function coinSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  for(const [f,d0] of [[880,0],[1310,0.07]]){
    const o=actx.createOscillator(), g=actx.createGain();
    o.type='square'; o.frequency.value=f;
    g.gain.setValueAtTime(0.06,t0+d0); g.gain.exponentialRampToValueAtTime(0.001,t0+d0+0.09);
    o.connect(g); g.connect(actx.destination); o.start(t0+d0); o.stop(t0+d0+0.1);
  }
}catch(e){} }
function buySound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  for(const [f,d0] of [[520,0],[660,0.09],[880,0.18]]){
    const o=actx.createOscillator(), g=actx.createGain();
    o.type='triangle'; o.frequency.value=f;
    g.gain.setValueAtTime(0.08,t0+d0); g.gain.exponentialRampToValueAtTime(0.001,t0+d0+0.12);
    o.connect(g); g.connect(actx.destination); o.start(t0+d0); o.stop(t0+d0+0.14);
  }
}catch(e){} }
function boomSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime, len=Math.floor(actx.sampleRate*0.7);
  const buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.6);
  const src=actx.createBufferSource(); src.buffer=buf;
  const f=actx.createBiquadFilter(); f.type='lowpass';
  f.frequency.setValueAtTime(900,t0); f.frequency.exponentialRampToValueAtTime(80,t0+0.6);
  const g=actx.createGain(); g.gain.setValueAtTime(0.55,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.7);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
}catch(e){} }
function thudSound(k){ try{ // глухой удар кузова о стену/столб: короткий низкий шум + подскок тона
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime, len=Math.floor(actx.sampleRate*0.22);
  const buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.4);
  const src=actx.createBufferSource(); src.buffer=buf;
  const f=actx.createBiquadFilter(); f.type='lowpass';
  f.frequency.setValueAtTime(420,t0); f.frequency.exponentialRampToValueAtTime(110,t0+0.2);
  const g=actx.createGain(); g.gain.setValueAtTime(0.4*k,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.22);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
  const o=actx.createOscillator(), og=actx.createGain(); o.type='sine';
  o.frequency.setValueAtTime(90,t0); o.frequency.exponentialRampToValueAtTime(45,t0+0.15);
  og.gain.setValueAtTime(0.35*k,t0); og.gain.exponentialRampToValueAtTime(0.001,t0+0.16);
  o.connect(og); og.connect(actx.destination); o.start(t0); o.stop(t0+0.17);
}catch(e){} }
function rocketSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime, len=Math.floor(actx.sampleRate*0.3);
  const buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2);
  const src=actx.createBufferSource(); src.buffer=buf;
  const f=actx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=700;
  const g=actx.createGain(); g.gain.setValueAtTime(0.25,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.3);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
}catch(e){} }

// ---------- петлевые звуки: двигатель, вертолёт, джетпак, лифт ----------
// Создаются лениво по первому жесту пользователя (клик/клавиша) — политика
// автоплея браузеров; громкости каждый кадр тянет updateLoops().
let loops=null;
let AUDIO_PAUSE=false;   // BMAP (большая карта) ставит ВЕСЬ звук на паузу: пока true, ни один звук не имеет права resume() — dingSound от navSet будил приостановленный контекст (аудит-3)
function initAudio(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  if(actx.state==='suspended'&&!AUDIO_PAUSE) actx.resume();
  if(loops) return;
  const a=actx, master=a.createGain(); master.gain.value=1; master.connect(a.destination);
  const nb=a.createBuffer(1,Math.floor(a.sampleRate*1.2),a.sampleRate);
  const nd=nb.getChannelData(0); for(let i=0;i<nd.length;i++) nd[i]=Math.random()*2-1;
  const noise=(type,freq,q)=>{ const s=a.createBufferSource(); s.buffer=nb; s.loop=true;
    const f=a.createBiquadFilter(); f.type=type; f.frequency.value=freq; if(q)f.Q.value=q;
    const g=a.createGain(); g.gain.value=0; s.connect(f); f.connect(g); g.connect(master); s.start();
    return {f,g}; };
  const osc=(type,freq,dest)=>{ const o=a.createOscillator(); o.type=type; o.frequency.value=freq;
    const g=a.createGain(); g.gain.value=0; o.connect(g); g.connect(dest||master); o.start(); return {o,g}; };
  // двигатель v3 («звук поприятней, зудит»): прежняя схема (пила+пила+квадрат В ЛОБ в мастер)
  // звенела верними гармониками + rasp выше 3 кГц. Теперь: общий ТОН-ФИЛЬТР (lowpass) на
  // моторную шину — темпеёт с оборотами (холостые глуше, отсечка ярко но не режет), саб-октава
  // синуса e0 даёт «тело»/вес (баланс вниз — меньше писка), e3 square->triangle (мягче).
  const engTone=a.createBiquadFilter(); engTone.type='lowpass'; engTone.frequency.value=650; engTone.Q.value=0.5; engTone.connect(master);
  const e0=osc('sine',35,engTone), e1=osc('sawtooth',70,engTone), e2=osc('sawtooth',142,engTone), e3=osc('triangle',213,engTone);
  const roll=noise('lowpass',260);
  const rasp=noise('bandpass',900,0.7);   // шипение впуска/выпуска — приприжено (Q шире, центр ниже в updateLoops): прежние 1400/Q1.1 + разгон до 3.4 кГц = «зудящий» писк
  const nitroO=osc('sawtooth',1800);   // ДВ v2: турбинный свист нитро (нарастает медленно)
  const ilfo=osc('sine',7.5);          // ДВ v2: «подсадка» холостых — глубина в e1.g.gain
  const ilfoG=a.createGain(); ilfoG.gain.value=0;
  ilfo.g.gain.value=1; ilfo.g.disconnect(); ilfo.g.connect(ilfoG); ilfoG.connect(e1.g.gain);
  // вертолёт: шлепок лопастей (частотный шум с «порханием») + свист турбины
  const rot=noise('bandpass',950,0.8), turb=osc('sawtooth',52);
  const wh1=osc('sawtooth',2050), wh2=osc('sawtooth',3260);
  // вибрато свистит турбине
  const wob=osc('sine',6);
  const vibG=a.createGain(); vibG.gain.value=0; wob.g.gain.value=1;
  wob.g.disconnect(); wob.g.connect(vibG); vibG.connect(wh1.o.frequency); vibG.connect(wh2.o.frequency);
  // «порхание» лопастей: квадратная волна модулирует громкость шума винта
  const chop=a.createOscillator(); chop.type='square'; chop.frequency.value=13;
  const chopG=a.createGain(); chopG.gain.value=0; chop.connect(chopG); chopG.connect(rot.g.gain); chop.start();
  const jet=noise('bandpass',950,0.8);
  // визг шин в заносе: шумовой «скрип», громкость по боковой скорости кузова
  const skid=noise('bandpass',2200,4);
  const el1=osc('triangle',118), el2=noise('lowpass',190);
  const horn1=osc('square',392), horn2=osc('square',494);   // гудок: два расстроенных квадрата
  // чужие моторы (фидбек «от чужих тачек нет звука»): ОДИН голос на ближайшую
  // едущую машину — узлов константно, громкость 10-20% от своего двигателя
  const trafTone=a.createBiquadFilter(); trafTone.type='lowpass'; trafTone.frequency.value=750; trafTone.Q.value=0.5; trafTone.connect(master);
  const t1=osc('sawtooth',72,trafTone), t2=osc('square',145,trafTone);
  loops={e0,engTone,trafTone,e1,e2,e3,roll,rasp,nitroO,ilfoG,rot,chopG,turb,wh1,wh2,vibG,jet,skid,el1,el2,horn1,horn2,t1,t2};
}catch(e){} }
function _lp(p,v,tc){ try{ p.setTargetAtTime(v,actx.currentTime,tc); }catch(e){} }
let loopsIdle=false;   // ФБ52: последний кадр был «всё нули» — см. гейт в начале updateLoops
function updateLoops(){
  if(!loops||!actx||actx.state!=='running') return;
  const heli=driving&&driving.type==='heli', car=driving&&!heli;
  const sv=Math.abs(carSpeed);
  // Двигатель v2 (фидбек «звук у ракеты охуенный — и для машин лучше»): тон следует
  // НЕ только скорости, а ГАЗУ и псевдо-«передачам» — внутри передачи (9 м/с) обороты
  // растут, на переключении падают (ощущение переключения; газ на месте поднимает обороты
  // (блип); нитро добавляет нарастающий турбинный свист; на холостых — «подсадка».
  const gas=car&&(keys['KeyW']||keys['ArrowUp'])?1:0;
  const nitroOn=car&&car.nitro&&(keys['ShiftLeft']||keys['ShiftRight'])&&gas;
  const gear=Math.min(4,Math.floor(sv/9)), gph=(sv%9)/9;
  const ef=55+gph*90+gear*28+gas*60+(nitroOn?40:0)+sv*1.5;
  // ФБ52 (workflow «Оптимизация FPS»): в полной тишине (пешком, ни вертолёта/
  // джетпака/лифта/гудка, рядом нет едущей машины) ВСЕ ~30 целей кадра — те же нули, что
  // писались вчера: ~1800 бессмысленных setTargetAtTime/с. Цели (jetOn/elOn/чужой мотор)
  // подняты сюда — это и гейт пробуждения, и они же записываются ниже без изменений.
  // В холостом кадре громкости всех голосов 0 => частоты не слышны, их пропуск безопасен.
  const jetOn=!driving&&jetpack&&keys['Space'];   // ФБ52: поднят из середины функции
  const elOn=(ELEV.moving()&&ELEV.playerIn())||(AELEV.moving()&&AELEV.playerIn());   // ФБ52: поднят из середины функции
  const psx=playerState.x, psz=playerState.z;   // ФБ52: скан чужого мотора поднят из хвоста функции
  let tcar=null, td=1e9;
  for(const c of cars){
    if(c.dead||c.player) continue;
    const s2=Math.abs(c.spd||0); if(s2<2.5) continue;
    const dx=c.g.position.x-psx, dz=c.g.position.z-psz, d2=dx*dx+dz*dz;
    if(d2<td){ td=d2; tcar=s2; }
  }
  const tv=(tcar!==null&&td<1225)?CL(1-Math.sqrt(td)/35,0,1):0;
  const tf=62+(tcar||0)*6.2;
  const idleAll=!car&&!heli&&!jetOn&&!elOn&&!hornOn&&tv===0;
  if(idleAll&&loopsIdle) return;   // ФБ52: второй подряд нулевой кадр — не пишем ничего
  // мотор v3: тон-фильтр темпеёт с оборотами (холостые ~420 Гц глухие, отсечка ~940 Гц —
  // ярко но не режет); саб-октава e0 = вес; rasp приприжен (центр до ~1.7 кГц вместо 3.4)
  _lp(loops.engTone.frequency,300+ef*2.2,0.06);
  _lp(loops.e0.o.frequency,ef*0.5,0.05);
  _lp(loops.e1.o.frequency,ef,0.05); _lp(loops.e2.o.frequency,ef*2.03,0.05); _lp(loops.e3.o.frequency,ef*3.02,0.05);
  _lp(loops.e0.g.gain,car?CL(0.024+gas*0.01+sv*0.002,0,0.075):0,0.06);
  _lp(loops.e1.g.gain,car?CL(0.042+gas*0.02+sv*0.0032+(nitroOn?0.012:0),0,0.16):0,0.06);
  _lp(loops.e2.g.gain,car?CL(0.026+gas*0.012+sv*0.0022,0,0.11):0,0.06);
  _lp(loops.e3.g.gain,car?CL(0.010+gas*0.005+sv*0.0011,0,0.055):0,0.06);
  _lp(loops.ilfoG.gain,car&&sv<2.5?0.013:0,0.3);   // подсадка холостых
  _lp(loops.nitroO.o.frequency,1500+sv*46,0.22);   // турбина накручивается НЕ мгновенно
  _lp(loops.nitroO.g.gain,nitroOn?0.02:0,0.18);
  _lp(loops.rasp.f.frequency,600+sv*32+gas*240,0.1);
  _lp(loops.rasp.g.gain,car?CL(0.011+sv*0.0024+gas*0.006,0,0.075):0,0.1);
  _lp(loops.roll.f.frequency,200+sv*55,0.1);
  _lp(loops.roll.g.gain,car?CL(sv*0.006,0,0.11):0,0.1);
  // занос: порог ~2.2 м/с боковой — обычный проезд поворота не визжит
  const drift=car?Math.abs(car.vl||0):0;
  _lp(loops.skid.f.frequency,1800+drift*90,0.08);
  _lp(loops.skid.g.gain,car?CL((drift-2.2)*0.016,0,0.08):0,0.06);
  // несущий винт: шлепки лопастей + тихий гул и вибрирующий свист турбины
  _lp(loops.rot.g.gain,heli?0.1:0,0.15);
  _lp(loops.chopG.gain,heli?0.11:0,0.15);
  _lp(loops.turb.g.gain,heli?0.026:0,0.15);
  _lp(loops.wh1.g.gain,heli?0.013:0,0.25);
  _lp(loops.wh2.g.gain,heli?0.008:0,0.25);
  _lp(loops.vibG.gain,heli?24:0,0.25);
  // джетпак: идёт тяга — шипит
  _lp(loops.jet.g.gain,jetOn?0.12:0,0.05);   // ФБ52: jetOn считается в начале функции
  // лифт: гул редуктора, только пока кабина везёт тебя (общий на оба лифта — новые узлы не нужны)
  _lp(loops.el1.g.gain,elOn?0.04:0,0.12);   // ФБ52: elOn считается в начале функции
  _lp(loops.el2.g.gain,elOn?0.028:0,0.12);
  // гудок: держишь H (или кнопку) — сигналит
  _lp(loops.horn1.g.gain,hornOn?0.085:0,0.012);
  _lp(loops.horn2.g.gain,hornOn?0.06:0,0.012);
  // чужой мотор (ФБ52: скан и цели tcar/tv/tf подняты в начало функции — там же гейт)
  _lp(loops.t1.o.frequency,tf,0.08); _lp(loops.t2.o.frequency,tf*2.02,0.08);
  _lp(loops.t1.g.gain,tv*0.028,0.1);
  _lp(loops.t2.g.gain,tv*0.012,0.1);
  loopsIdle=idleAll;   // ФБ52: запомнить, был ли кадр холостым
}
let hornOn=false;
function hornSet(on){   // гудок — только в машине; ближних педов «пугаем» (замер на месте)
  if(on===hornOn) return;
  hornOn=on;
  if(!on||!driving||driving.type==='heli') return;
  const cx=driving.g.position.x, cz=driving.g.position.z;
  critterPanic(cx,cz,16); sayNear(cx,cz,12,'horn');   // голуби разлетаются, кто-то возмущается (п.10)
  for(const p of activePeds){
    if(p.down>0||p.cop||p.guard||p.gang) continue;
    const dx=p.g.position.x-cx, dz=p.g.position.z-cz;
    if(dx*dx+dz*dz<56) p.scare=0.5;
  }
}
function dingSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  if(actx.state==='suspended'&&!AUDIO_PAUSE) actx.resume();
  const t0=actx.currentTime;
  for(const [f,d0] of [[988,0],[784,0.22]]){
    const o=actx.createOscillator(), g=actx.createGain();
    o.type='sine'; o.frequency.value=f;
    g.gain.setValueAtTime(0.0001,t0+d0); g.gain.exponentialRampToValueAtTime(0.08,t0+d0+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001,t0+d0+0.8);
    o.connect(g); g.connect(actx.destination); o.start(t0+d0); o.stop(t0+d0+0.85);
  }
}catch(e){} }

// ---------- казино: блэкджек ----------
const casino={open:false,deck:[],p:[],d:[],bet:50,phase:'bet',msg:''};
const casinoEl=document.getElementById('casino'), shopEl=document.getElementById('shop');
shopEl.addEventListener('click',e=>{   // мышь/тап: покупка по строке (фидбек тача: слоты 4-6 клавишами кейпада недостижимы)
  const t=e.target&&e.target.closest('[data-i]'); if(t) buyWeapon(+t.dataset.i);
});
function cNewDeck(){
  const r='A23456789TJQK', su='♠♥♦♣', d=[];
  for(let n=0;n<4;n++)for(const s of su)for(const rr of r)d.push(rr+s);
  for(let i=d.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const t=d[i]; d[i]=d[j]; d[j]=t; }
  return d;
}
function cVal(h){
  let v=0,a=0;
  for(const c of h){ if(c[0]==='A'){v+=11;a++;} else if('TJQK'.indexOf(c[0])>=0)v+=10; else v+=+c[0]; }
  while(v>21&&a>0){v-=10;a--;}
  return v;
}
function cardHtml(c){ const red='♥♦'.indexOf(c[1])>=0;
  return '<span class="cd'+(red?' red':'')+'">'+(c[0]==='T'?'10':c[0])+c[1]+'</span>'; }
function casinoRender(){
  const hideD=casino.phase==='play';
  const dHtml=casino.d.map((c,i)=> (hideD&&i===1)?'<span class="cd hid">?</span>':cardHtml(c)).join('');
  casinoEl.innerHTML='<h2>♠ Блэкджек ♥</h2>'+
    '<div class="prow">ДИЛЕР: '+(dHtml||'<span style="color:#7f8f9f">—</span>')+
    (casino.d.length&&casino.phase!=='play'?' <b>('+cVal(casino.d)+')</b>':'')+'</div>'+
    '<div class="prow">ТЫ: '+(casino.p.map(cardHtml).join('')||'<span style="color:#7f8f9f">—</span>')+
    (casino.p.length?' <b>('+cVal(casino.p)+')</b>':'')+'</div>'+
    '<div class="prow">СТАВКА: <b class="pbtn">$'+casino.bet+'</b> &nbsp;·&nbsp; КАШЕЛЁК: <b style="color:#39ff70">$'+money+'</b></div>'+
    '<div class="pmsg">'+casino.msg+'</div>'+
    '<div class="pkeys">'+(casino.phase==='bet'
      ?'▲/▼ — СТАВКА (Shift = ×500) · ENTER — РАЗДАТЬ · Q — УЙТИ'
      :'1 — ЕЩЁ · 2 — ХВАТИТ · 3 — УДВОИТЬ · Q — УЙТИ')+'</div>';
}
function openCasino(){
  casino.open=true; casino.deck=cNewDeck(); casino.p=[]; casino.d=[];
  casino.phase='bet'; casino.prevBet=0; casino.msg='Сделай ставку и жми ENTER';
  if(casino.bet>money) casino.bet=Math.max(10,money);
  casinoEl.style.display='block'; casinoRender();
  if(document.exitPointerLock) document.exitPointerLock();
  return true;
}
function closeCasino(){ casino.open=false; casino.prevBet=0; casinoEl.style.display='none'; }
function casinoDeal(){
  if(money<casino.bet||money<10){ casino.msg='Иди заработай, игрок!'; casinoRender(); return; }
  if(casino.deck.length<20) casino.deck=cNewDeck();
  money-=casino.bet; updateMoneyHUD();
  casino.p=[casino.deck.pop(),casino.deck.pop()]; casino.d=[casino.deck.pop(),casino.deck.pop()];
  if(cVal(casino.p)===21){
    casino.phase='done'; const win=Math.floor(casino.bet*2.5);
    money+=win; updateMoneyHUD(); casino.msg='БЛЕКДЖЕК! Выигрыш $'+win;
  } else { casino.phase='play'; casino.msg='1 — ещё карту, 2 — остановиться, 3 — удвоить'; }
  casinoRender();
}
function casinoHit(){
  casino.p.push(casino.deck.pop());
  if(cVal(casino.p)>21){ casino.phase='done'; casino.msg='ПЕРЕБОР! Ставка сгорела'; }
  casinoRender();
}
function casinoStand(){
  while(cVal(casino.d)<17) casino.d.push(casino.deck.pop());
  const pv=cVal(casino.p), dv=cVal(casino.d);
  casino.phase='done';
  if(dv>21||pv>dv){ money+=casino.bet*2; updateMoneyHUD(); casino.msg='ТЫ ВЫИГРАЛ! +$'+casino.bet; }
  else if(pv===dv){ money+=casino.bet; updateMoneyHUD(); casino.msg='ПУШ — ставка возвращена'; }
  else casino.msg='Дилер выиграл... (+$'+casino.bet+' в кассу)';
  casinoRender();
}
function casinoDouble(){
  if(money<casino.bet){ casino.msg='Не хватает на удвоение!'; casinoRender(); return; }
  casino.prevBet=casino.bet;
  money-=casino.bet; casino.bet*=2; updateMoneyHUD();
  casino.p.push(casino.deck.pop());
  if(cVal(casino.p)>21){ casino.phase='done'; casino.msg='ПЕРЕБОР! Ставка сгорела'; casinoRender(); return; }
  casinoStand();
}
function casinoKey(e){
  if(e.code==='KeyQ'||e.code==='Escape'){ closeCasino(); return; }
  if(casino.phase==='bet'){
    const st=e.shiftKey?500:50;
    if(e.code==='ArrowUp') casino.bet=Math.min(Math.max(money,10),casino.bet+st);
    if(e.code==='ArrowDown') casino.bet=Math.max(10,casino.bet-st);
    if(e.code==='Enter'||e.code==='Space') casinoDeal();
  } else if(casino.phase==='play'){
    if(e.code==='Digit1'||e.code==='Numpad1') casinoHit();
    else if(e.code==='Digit2'||e.code==='Numpad2') casinoStand();
    else if(e.code==='Digit3'||e.code==='Numpad3') casinoDouble();
  } else if(e.code==='Enter'||e.code==='Space'){
    casino.phase='bet'; casino.p=[]; casino.d=[];
    if(casino.prevBet){ casino.bet=casino.prevBet; casino.prevBet=0; } // после удвоения вернуть исходную ставку
    if(casino.bet>money) casino.bet=Math.max(10,money);
    casino.msg='Сделай ставку и жми ENTER';
  }
  casinoRender();
}
function casinoInteract(){
  if(casino.open||shop.open||busted) return false;
  const p=playerState;
  if(Math.abs(p.x-casinoSpot.x)<2.6 && Math.abs(p.z-casinoSpot.z)<3 && p.y>PLAT_H+3) return openCasino();
  return false;
}

// ---------- магазин оружия ----------
const shop={open:false,msg:''};
function shopRender(){
  let rows='';
  for(let i=1;i<WEAPONS.length;i++){
    const W=WEAPONS[i];
    rows+='<div class="prow" data-i="'+i+'" style="cursor:pointer">['+(i)+'] <b>'+W.name+'</b> — $'+W.price+(W.pack?' / '+W.pack+' шт':'')+' <span style="color:#9fb0c4">('+W.desc+')</span>'+
      (W.grenade?(W.ammo>0?' <b style="color:#ffd24a">×'+W.ammo+'</b>':''):(W.owned?' <b style="color:#39ff70">— КУПЛЕНО</b>':''))+'</div>';
  }
  shopEl.innerHTML='<h2>Guns 24/7</h2>'+rows+
    '<div class="prow">КАШЕЛЁК: <b style="color:#39ff70">$'+money+'</b></div>'+
    '<div class="pmsg">'+(shop.msg||'&nbsp;')+'</div>'+
    '<div class="pkeys">1 — АВТОМАТ · 2 — РАКЕТНИЦА · 3 — БИТА · 4 — ДРОБОВИК · 5 — СНАЙПЕРКА · 6 — ГРАНАТЫ (10 ШТ) · Q — ВЫЙТИ</div>';
}
function openShop(){
  shop.open=true; shop.msg='';
  shopEl.style.display='block'; shopRender();
  if(document.exitPointerLock) document.exitPointerLock();
  return true;
}
function closeShop(){ shop.open=false; shopEl.style.display='none'; }
function buyWeapon(i){
  const W=WEAPONS[i]; if(!W||!W.price) return;
  if(W.grenade){   // гранаты — расходник: каждая покупка +pack шт, в слоте живёт счётчик
    if(money<W.price){ shop.msg='Не хватает $'+(W.price-money)+'!'; }
    else { money-=W.price; W.owned=true; W.ammo=(W.ammo||0)+W.pack; updateMoneyHUD(); selectWeapon(i);
      shop.msg='ГРАНАТЫ ×'+W.ammo+' — жги, но не под ногами.'; buySound(); }
    shopRender(); return;
  }
  if(W.owned){ shop.msg='Уже куплено — жми Q или 1-6 для смены.'; }
  else if(money<W.price){ shop.msg='Не хватает $'+(W.price-money)+'!'; }
  else { money-=W.price; W.owned=true; updateMoneyHUD(); selectWeapon(i);
    shop.msg=W.name+' — твой! Патроны бесконечные.'; buySound(); }
  shopRender();
}
function shopKey(e){
  if(e.code==='KeyQ'||e.code==='Escape'){ closeShop(); return; }
  if(e.code==='Digit1'||e.code==='Numpad1') buyWeapon(1);
  if(e.code==='Digit2'||e.code==='Numpad2') buyWeapon(2);
  if(e.code==='Digit3'||e.code==='Numpad3') buyWeapon(3);
  if(e.code==='Digit4'||e.code==='Numpad4') buyWeapon(4);
  if(e.code==='Digit5'||e.code==='Numpad5') buyWeapon(5);
  if(e.code==='Digit6'||e.code==='Numpad6') buyWeapon(6);
}
function shopInteract(){
  if(casino.open||shop.open||busted) return false;
  const p=playerState;
  if(Math.abs(p.x-shopSpot.x)<3.2 && Math.abs(p.z-shopSpot.z)<2.8 && p.y<PLAT_H+2) return openShop();
  return false;
}

// ---------- СТО «ПОД ДНИЩЕМ»: покраска кузова и неон за деньги ----------
// Двор у магазина (квартал 3,3), въезд с южной дороги через проход x≈178 —
// проверено пробами коллизий (r=1.1, машина проходит). Работает с машиной, в
// которой сидишь. Перекраска КЛОНИРУЕТ общий материал кузова (carBodyMats —
// пул на цвет! иначе перекрасятся все машины этого цвета) и заводит клон в
// envMats — пульс день/ночь продолжает действовать. Неон — аддитивная плоскость,
// ребёнок группы машины: едет вместе с ней без доп. логики, свет не тратим.
const sto={open:false,msg:''};
const stoBayR={x0:175,x1:190.5,z0:179,z1:196.5};    // двор с боксом
const stoLaneR={x0:174.5,x1:182.5,z0:196.5,z1:214}; // въездная полоса с дороги
const STO_COLORS=[[0xd0111b,'красный'],[0x14161a,'чёрный'],[0xe8e6df,'белый'],[0xffd24a,'жёлтый'],[0x39ff70,'кислота'],[0x2fd8c8,'бирюза'],[0xff6ad5,'розовый'],[0x4a86ff,'синий']];
const STO_GLOWS=[[0x39ff70,'кислота'],[0x2fd8c8,'бирюза'],[0xff6ad5,'розовый'],[0x4a86ff,'синий'],[0xffd24a,'золото']];
const stoEl=document.createElement('div'); stoEl.id='sto'; stoEl.className='panel'; document.body.appendChild(stoEl);
stoEl.addEventListener('click',e=>{   // мышь/тап: выбор по квадратам — клавиши дублируют
  const d=e.target&&e.target.dataset; if(!d) return;
  if(d.p!==undefined) stoPaint(+d.p);
  else if(d.g!==undefined){ +d.g>=0?stoGlowPick(+d.g):stoGlowOff(); }
  else if(d.h!==undefined) stoHide();
  else if(d.n!==undefined) stoNitro();
  else if(d.rp!==undefined) stoRepair();
  else if(d.cp!==undefined) stoCoupe();
  else if(d.gg!==undefined) stoGarage();
});
function inStoBay(x,z){
  return (x>stoBayR.x0&&x<stoBayR.x1&&z>stoBayR.z0&&z<stoBayR.z1)||
         (x>stoLaneR.x0&&x<stoLaneR.x1&&z>stoLaneR.z0&&z<stoLaneR.z1);
}
function stoRender(){
  const hx=c=>c.toString(16).padStart(6,'0');
  let sw1='';
  for(let i=0;i<STO_COLORS.length;i++) sw1+='<div class="sw" data-p="'+i+'" title="'+STO_COLORS[i][1]+'" style="background:#'+hx(STO_COLORS[i][0])+'"></div>';
  let sw2='';
  for(let i=0;i<STO_GLOWS.length;i++){
    const act=driving&&driving.glowIdx===i;
    sw2+='<div class="sw'+(act?' on':'')+'" data-g="'+i+'" title="'+STO_GLOWS[i][1]+'" style="background:#'+hx(STO_GLOWS[i][0])+'"></div>';
  }
  const gc=(driving&&driving.glowIdx>=0)?STO_GLOWS[driving.glowIdx]:null;
  const hideBtn=wanted>0?'<div class="sw goff" data-h="1" style="width:auto;padding:0 12px;border-radius:6px">СДЕЛАТЬ</div>':'<span style="color:#7f8c9c">чисто — нечего скрывать</span>';
  stoEl.innerHTML='<h2>СТО «ПОД ДНИЩЕМ»</h2>'+
    '<div class="prow">ПОКРАСКА — $150 · квадрат или клавиши 1-8:</div>'+
    '<div class="srow">'+sw1+'</div>'+
    '<div class="prow">НЕОН ПОД ДНИЩЕМ — $250 / смена $100 · квадрат или E (цикл): '+(gc?'<b style="color:#'+hx(gc[0])+'">'+gc[1]+'</b>':'выключен')+'</div>'+
    '<div class="srow">'+sw2+'<div class="sw goff" data-g="-1">ВЫКЛ</div></div>'+
    '<div class="prow">СКРЫТЬСЯ ОТ КОПОВ — $300 · случайная перекраска + сброс розыска (копы не должны видеть бокс):</div>'+
    '<div class="srow">'+hideBtn+'</div>'+
    '<div class="prow">НИТРО — $1200 · Shift становится ×1.3 злее и терминалка выше: <div class="sw goff" data-n="1" style="width:auto;padding:0 12px;border-radius:6px">'+(driving&&driving.nitro?'УСТАНОВЛЕНО':'КУПИТЬ (0)')+'</div></div>'+
    '<div class="prow">РЕМОНТ — $300 · гасит пожар, кузов и тяга на 100%: <div class="sw goff" data-rp="1" style="width:auto;padding:0 12px;border-radius:6px">'+((driving&&(driving.carHp===undefined||driving.carHp>=100)&&driving.fireT===undefined)?'КУЗОВ ЦЕЛ':'ЧИНИТЬ (R)')+'</div></div>'+
    '<div class="prow">КУПЕ — $6500 · обмен с доплатой: ниже, цепче, терминалка выше, нитро/неон переезжают: <div class="sw goff" data-cp="1" style="width:auto;padding:0 12px;border-radius:6px">'+(driving&&driving.sport?'УЖЕ КУПЕ':'ОБМЕНЯТЬ (C)')+'</div></div>'+
    '<div class="prow">ГАРАЖ — ЗАКРЕПИТЬ ТАЧКУ (бесплатно): покраска/неон/нитро переживут Ctrl+L: <div class="sw goff" data-gg="1" style="width:auto;padding:0 12px;border-radius:6px">ЗАКРЕПИТЬ (G)</div></div>'+
    '<div class="prow">КАШЕЛЁК: <b style="color:#39ff70">$'+money+'</b></div>'+
    '<div class="pmsg">'+(sto.msg||'&nbsp;')+'</div>'+
    '<div class="pkeys">1-8 — ЦВЕТ · 9 — СКРЫТЬСЯ · 0 — НИТРО · R — РЕМОНТ · C — КУПЕ · G — ГАРАЖ · E — НЕОН · Q — ВЫЙТИ · мышь/тап — по квадратам</div>';
}
function stoOpen(){
  sto.open=true; sto.msg='';
  stoEl.style.display='block'; stoRender();
  if(document.exitPointerLock) document.exitPointerLock();
  return true;
}
function stoClose(){ sto.open=false; sto.lastClose=performance.now(); stoEl.style.display='none'; }
function paintCar(car,hex){   // клон материала кузова + перекраска (общий пул не трогаем). Матчим: пул, уже склонированный paintMat (повторная покраска той же тачки молча ничего не делала, а $150 списывала), ливреи копа/купе (аудит-3)
  car.g.traverse(o=>{
    if(o.isMesh&&(carBodyMats.indexOf(o.material)>=0||o.material===car.paintMat||o.material===copBodyMat||o.material===coupeMat||o.material.userData.bodyFlag)){
      if(!car.paintMat){
        car.paintMat=o.material.clone();
        car.paintMat.userData.tilePatched=false;   // клон копирует флаг tilePatched, но не сам патч onBeforeCompile — сброс: 15_tilelight перепатчит кузов на следующем кадре (иначе tile-пасс теряет кузов перекрашенной тачки)
        car.paintMat.userData.envI=o.material.userData.envI;
        car.paintMat.envMapIntensity=o.material.envMapIntensity;
        envMats.push(car.paintMat); carEnvMats.push(car.paintMat);   // ночная карта огней — тоже
      }
      car.paintMat.color.setHex(hex); car.paintHex=hex;   // спек для HOME-гаража (сейв)
      if(car.paintMat.emissiveIntensity>0) car.paintMat.emissive.setHex(hex).multiplyScalar(0.22); // светящийся кузов (шоу-кар) перекрашивается целиком
      o.material=car.paintMat;
    }
  });
}
function copSeesPlayer(){   // «перекраска не поможет, если коп смотрит на бокс»: ближайший активный коп
  for(let i=0;i<activePeds.length;i++){
    const p=activePeds[i];
    if(!p.cop||p.down>0) continue;
    const dx=p.g.position.x-playerState.x, dz=p.g.position.z-playerState.z;
    if(dx*dx+dz*dz<2025) return true;   // 45 м
  }
  return false;
}
function stoHide(){
  if(!driving){ sto.msg='Сядь в машину — красим её.'; stoRender(); return; }
  if(wanted===0){ sto.msg='За тобой ничего не числится. Обычная покраска — квадраты выше.'; stoRender(); return; }
  if(copSeesPlayer()){ sto.msg='Копы смотрят на бокс — уезжай и возвращайся!'; stoRender(); return; }
  if(money<300){ sto.msg='Не хватает $'+(300-money)+'!'; stoRender(); return; }
  money-=300; updateMoneyHUD();
  paintCar(driving,STO_COLORS[RI(0,STO_COLORS.length-1)][0]);
  clearWanted();
  sto.msg='Кузов в другом цвете — приметы не совпали, розыск сброшен.'; buySound(); stoRender();
}
function stoNitro(){   // нитро-кит: Shift ×1.3 и выше терминалка (см. vehStep/ввод)
  if(!driving){ sto.msg='Сядь в машину — ставим на неё.'; stoRender(); return; }
  if(driving.nitro){ sto.msg='Нитро уже стоит. Shift — теперь злее.'; stoRender(); return; }
  if(money<1200){ sto.msg='Не хватает $'+(1200-money)+' на нитро!'; stoRender(); return; }
  money-=1200; updateMoneyHUD(); driving.nitro=true;
  sto.msg='НИТРО УСТАНОВЛЕНО: держи Shift — разгон ×1.3, потолок скорости выше.'; buySound(); stoRender();
}
function stoGarage(){  // закрепить тачку: покраска/неон/нитро восстановятся при Ctrl+L
  if(!driving){ sto.msg='Сядь в машину — закрепляем её.'; stoRender(); return; }
  garage.pinned=true;
  garage.coupe=!!driving.sport;
  garage.paint=driving.paintMat?driving.paintMat.color.getHex():(driving===showCar?0x73C90F:null);
  garage.glow=driving.glowIdx>=0?driving.glowIdx:-1;
  garage.nitro=!!driving.nitro;
  sto.msg=garage.coupe?'ЗАКРЕПЛЕНО: купе вернётся в бокс СТО после Ctrl+L.':'ЗАКРЕПЛЕНО В ГАРАЖЕ: после Ctrl+L та же покраска/неон/нитро вернутся на салатовую у Mindbox.'; buySound(); stoRender();
}
function stoPaint(i){
  const c=STO_COLORS[i]; if(!c) return;
  if(!driving){ sto.msg='Сядь в машину — красим её.'; stoRender(); return; }   // панель пережила тачку (смерть/арест): без гейта paintCar(null) кинет TypeError (аудит-3)
  if(money<150){ sto.msg='Не хватает $'+(150-money)+' на покраску!'; stoRender(); return; }
  money-=150; updateMoneyHUD();
  paintCar(driving,c[0]);
  sto.msg='Покрашено: '+c[1]+'.'; buySound(); stoRender();
}
let underglowTex=null;
function makeUnderglowTex(){   // ТОЛЬКО рассеянное свечение (фидбек: яркий залитый
  const [c,x]=cvw(128,128);    // прямоугольник плохо и нереалистично). Сами фигуры рисуем
  x.fillStyle='rgba(255,255,255,0.55)';                                         // ЗА холстом —
  x.shadowColor='rgba(255,255,255,0.95)'; x.shadowBlur=30; x.shadowOffsetX=140; // на текстуру
  x.fillRect(-124,24,96,80); x.fillRect(-118,30,84,68); x.fillRect(-110,38,68,52); // падает лишь мягкая тень
  return new THREE.CanvasTexture(c);
}
function stoGlowApply(car,idx){
  const [hex]=STO_GLOWS[idx]; car.glowIdx=idx;   // спек для HOME-гаража (сейв)
  if(!car.glowMesh){
    const g=new THREE.PlaneGeometry(1,1); g.rotateX(-Math.PI/2);
    if(!underglowTex) underglowTex=makeUnderglowTex();
    car.glowMesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:underglowTex,color:hex,transparent:true,
      opacity:0.75,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
    car.glowMesh.position.y=0.06;
    const w=(car.L||4.2)+2.4, d=(car.L||4.2)*0.5+0.5;    // свечение по бокам и чуть за бамперы; длинный хвост вылезал над крышей с задней камеры
    car.glowMesh.scale.set(w,1,d);
    car.g.add(car.glowMesh);
  } else car.glowMesh.material.color.setHex(hex);
}
function stoGlow(){
  const car=driving; if(!car) return;
  if(!car.glowMesh){
    if(money<250){ sto.msg='Не хватает $'+(250-money)+' на неон!'; stoRender(); return; }
    money-=250; updateMoneyHUD(); stoGlowApply(car,0);
    sto.msg='Неон под днищем: '+STO_GLOWS[0][1]+'.'; buySound();
  } else if(car.glowIdx<STO_GLOWS.length-1){
    if(money<100){ sto.msg='Не хватает $'+(100-money)+' на смену цвета!'; stoRender(); return; }
    money-=100; updateMoneyHUD(); stoGlowApply(car,car.glowIdx+1);
    sto.msg='Цвет неона: '+STO_GLOWS[car.glowIdx][1]+'.'; buySound();
  } else {
    stoGlowOff(); return;
  }
  stoRender();
}
function stoGlowPick(i){   // прямой выбор цвета неона квадратом
  const car=driving; if(!car) return;
  if(car.glowIdx===i){ stoGlowOff(); return; }   // клик по активному — выключить
  if(!car.glowMesh){
    if(money<250){ sto.msg='Не хватает $'+(250-money)+' на неон!'; stoRender(); return; }
    money-=250; updateMoneyHUD(); stoGlowApply(car,i);
    sto.msg='Неон под днищем: '+STO_GLOWS[i][1]+'.'; buySound();
  } else {
    if(money<100){ sto.msg='Не хватает $'+(100-money)+' на смену цвета!'; stoRender(); return; }
    money-=100; updateMoneyHUD(); stoGlowApply(car,i);
    sto.msg='Цвет неона: '+STO_GLOWS[i][1]+'.'; buySound();
  }
  stoRender();
}
function stoGlowOff(){
  const car=driving; if(!car||!car.glowMesh) return;
  car.g.remove(car.glowMesh); car.glowMesh.geometry.dispose(); car.glowMesh.material.dispose();
  car.glowMesh=null; car.glowIdx=-1;
  sto.msg='Неон выключен.'; stoRender();
}
function stoCoupe(){   // обмен с доплатой: текущая тачка → спорт-купе $6500
  if(!driving){ sto.msg='Сядь в машину — меняем её на купе.'; stoRender(); return; }
  if(driving.sport){ sto.msg='Это уже купе. Летит.'; stoRender(); return; }
  if(driving.mission){ sto.msg='Миссионную тачку на обмен не примем.'; stoRender(); return; }
  if(driving.cop){ sto.msg='Копскую на обмен не берём — приметы.'; stoRender(); return; }
  if(driving===race.starter){ sto.msg='Стартёр гонки не наш — не меняем.'; stoRender(); return; }
  // ФБ48-2: шоу-кар Mindbox ОБМЕНЯЕТСЯ на купе как раньше (гейт «на обмен не
  // выходит» снят по фидбеку «было можно, верни»); garage.coupe закрепит купе
  if(money<6500){ sto.msg='Не хватает $'+(6500-money)+' на купе!'; stoRender(); return; }
  money-=6500; updateMoneyHUD();
  const old=driving;
  if(old.bike) bikeDismount(old);   // байк: модель игрока — ребёнок кузова; без dismount она уедет в утиль вместе с old.g и герой исчезнет при выходе из купе (идиома 09_player.js:485)
  const nc=makeCoupeCar();
  nc.g.position.copy(old.g.position); nc.g.rotation.y=old.g.rotation.y;
  nc.horiz=old.horiz; nc.t=old.t; nc.line=old.line; nc.lane=old.lane; nc.dirIdx=old.dirIdx; nc.yv=old.yv;
  nc.nitro=!!old.nitro;                       // нитро переезжает с тачкой
  if(old.glowIdx>=0) stoGlowApply(nc,old.glowIdx);   // неон тоже
  nc.carHp=100;
  const i=cars.indexOf(old);
  const j=cars.lastIndexOf(nc);   // купе уже в cars (push в makeCoupeCar): второй слот означал ДВОЙНУЮ физику одной тачке каждый кадр (аудит-2)
  if(i>=0){ if(j>=0&&j!==i) cars.splice(j,1); cars[i]=nc; nc.g.userData.carIdx=i; }
  else if(j<0) cars.push(nc);
  carTargetsDrop(old.g);                      // утилизированная — прочь из списка луча
  scene.remove(old.g);                        // старая уехала в утиль — обмен
  driving=nc; nc.player=true;
  vehReset(nc,nc.yv); playerState.yaw=nc.yv; player.g.visible=false;
  sto.msg='КУПЕ ТВОЁ: ниже, цепче, терминалка выше. СТО: неон/краска по вкусу.';
  buySound(); stoRender();
}
// ============================================================
// ФБ38: пост-проход лавок — лендмарки (клуб/магазин) строятся в 05 ПОСЛЕ
// уличного цикла мебели в 02, поэтому tallFree при расстановке их стен ещё не
// видел: часть лавок врезалась в фасады («у стрипухи»). Врезавшиеся сдвигаем
// по шагам 0.5..1.5 м в сторону, где footprint свободен от высоких коллайдеров,
// и переписываем матрицу инстанса (propMatrix — 02).
// ============================================================
(function fb38BenchPostpass(){
  for(const pr of streetProps){
    if(pr.k!=='bench'||!pr.col) continue;
    const c0=pr.col, hwx=(c0.x1-c0.x0)/2, hwd=(c0.z1-c0.z0)/2;
    let hit=false;
    for(const rc of colliderRects){ if(rc===c0||rc.open||rc.h<PLAT_H+1.0) continue;
      if(c0.x0<rc.x1-0.02&&c0.x1>rc.x0+0.02&&c0.z0<rc.z1-0.02&&c0.z1>rc.z0+0.02){ hit=true; break; } }
    if(!hit) continue;
    let moved=false;
    for(const d of [[-1,0],[1,0],[0,-1],[0,1]]){
      for(let bt=0.5;bt<=1.5001;bt+=0.5){
        const nx=pr.x+d[0]*bt, nz=pr.z+d[1]*bt;
        const bx0=nx-hwx,bx1=nx+hwx,bz0=nz-hwd,bz1=nz+hwd;
        let bad=false;
        for(const rc of colliderRects){ if(rc.open||rc.h<PLAT_H+1.0) continue;
          if(bx0<rc.x1-0.02&&bx1>rc.x0+0.02&&bz0<rc.z1-0.02&&bz1>rc.z0+0.02){ bad=true; break; } }
        if(bad) continue;
        pr.x=nx; pr.z=nz;
        c0.x0=bx0; c0.x1=bx1; c0.z0=bz0; c0.z1=bz1;
        propMatrix(pr); moved=true; break;
      }
      if(moved) break;
    }
  }
})();
