// ============================================================
// NEON GRID — 04_city_life: пешеходы+банды, дача, больница, аллея, тюрьма
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// PEDESTRIANS
// ============================================================
const SKIN=[0xb9835a,0x96603a,0x6e4326];   // 3 насыщенных тани (пул кожи = 3 общих материала): светлые тона выцветали в прямом солнце до бело-бежевых пятен на лице (фидбек раунда 2)
const SHIRTS=[0xc0392b,0x2e86c1,0xf0f0e8,0x27ae60,0x8e44ad,0xe5b042,0xdd5296,0x3a3a3a,0x1a8f8f,0xe67e22,0x16a085];
const PANTS=[0x2c3e50,0x22252a,0x566573,0x6e4b2a,0x1e2b3a,0x7f8c8d,0x3e2723];
const HAIRS=[0x1c1512,0x3d2b1e,0x5a3b22,0x8a8a8a,0x222];
// ФБ48-6: ЛИЦА педов (фидбек «у людей нет лиц и странная текстура кожи»):
// нарисованные альфа-плоскости перед головой — 4 варианта (нейтральный рот /
// улыбка / рот открыт / борода), выбор случайный на педа. Материал ОБЩИЙ на все
// варианты, alphaTest (без прозрачности — сортировка не нужна), тень не бросаем.
// Плоскость вне PEDR (не каноничная геометрия) — рендерится обычным мешем педа.
const faceGeo=new THREE.PlaneGeometry(0.19,0.165);   // ФБ89 п.5: было 0.15x0.13 —
// лицо вдвое уже головы r=0.14 («лица не пропорционально маленькие»); нарисованные
// фичи canvas 128 масштабируются с плоскостью, пропорции сохранены
const FACE_MATS=(function(){
  const out=[];
  for(let v=0;v<4;v++){
    const [c,x]=cvw(128,128);
    x.clearRect(0,0,128,128);
    x.strokeStyle='#241a12'; x.lineWidth=6; x.lineCap='round';   // брови
    x.beginPath(); x.moveTo(30,42); x.quadraticCurveTo(46,34,62,42); x.stroke();
    x.beginPath(); x.moveTo(66,42); x.quadraticCurveTo(82,34,98,42); x.stroke();
    for(const ex of [46,82]){   // глаза: белок + радужка
      x.fillStyle='#f4f2ee'; x.beginPath(); x.ellipse(ex,56,11,7,0,0,7); x.fill();
      x.fillStyle='#2a1f18'; x.beginPath(); x.arc(ex,56,4.5,0,7); x.fill();
    }
    x.strokeStyle='rgba(90,60,40,0.45)'; x.lineWidth=4;   // нос — тень
    x.beginPath(); x.moveTo(64,60); x.lineTo(62,74); x.stroke();
    if(v===3){   // борода: низ лица — тёмный, рот поверх
      x.fillStyle='#33241a'; x.beginPath(); x.ellipse(64,94,22,15,0,0,7); x.fill();
      x.strokeStyle='#8a5a44'; x.lineWidth=5; x.beginPath(); x.moveTo(52,92); x.quadraticCurveTo(64,97,76,92); x.stroke();
    } else if(v===1){   // улыбка
      x.strokeStyle='#5a3a2c'; x.lineWidth=5; x.beginPath(); x.arc(64,84,13,0.15*Math.PI,0.85*Math.PI); x.stroke();
    } else if(v===2){   // рот открыт
      x.fillStyle='#4a2a22'; x.beginPath(); x.ellipse(64,90,9,6,0,0,7); x.fill();
    } else {   // нейтрально
      x.strokeStyle='#5a3a2c'; x.lineWidth=5; x.beginPath(); x.moveTo(52,89); x.lineTo(76,89); x.stroke();
    }
    const tx=new THREE.CanvasTexture(c); tx.encoding=THREE.sRGBEncoding;
    const fm=new THREE.MeshStandardMaterial({map:tx,alphaTest:0.4,roughness:0.9,metalness:0});
    fm.userData.pedrKind='face'+v;   // ФБ70: бакеты по variant-материалу (pedrKind читает userData)
    out.push(fm);
  }
  return out; })();
function limb(len,r){ return new THREE.CylinderGeometry(r*0.85,r,len,6).clone().translate(0,-len/2,0); }
const legGeo=limb(0.9,0.075), torsoGeo=new THREE.CylinderGeometry(0.24,0.16,0.56,8).translate(0,0.28,0), headGeo=new THREE.SphereGeometry(0.14,8,6);
// рука с ПЛЕЧОМ: сверху шарик, сливающийся с торсом. Раньше рука (голый цилиндр) висела
// щелью от плеча — pivot стоял в 0.31 при радиусе торса 0.24/0.195 (фидбек «руки на расстоянии от плечей»)
const armGeo=(function(){ const l=limb(0.6,0.055).toNonIndexed(), sh=new THREE.SphereGeometry(0.062,6,5).translate(0,-0.012,0).toNonIndexed(); return mergeGeos([l,sh]); })();
const ARM_X=[0.245,0.20];   // pivot руки: мужчины / женщины (верх торса 0.24 / 0.195)
// общие геометрии «женских» деталей: раньше new на каждый пед (память/время загрузки)
// Раунд2: сфера волос УБРАНА с лица: смещение вверх+назад и чуть меньший радиус —
// пересечение со сферой головы = линия роста волос (лоб), лицо всегда skin (была
// «белая полоса»: оболочка волос накрывала лицо, шов пересечения = маска, светлый
// тинт 0x8a8a8a рендерился белой маской на лице; геометрия — одна на всех педов)
const hairGeo=(function(){ const h=new THREE.SphereGeometry(0.15,8,6); h.scale(1.0,0.87,1.0); h.translate(0,0.05,-0.03); return h; })();
const breastGeo=new THREE.SphereGeometry(0.08,8,6), hairLongGeo=new THREE.BoxGeometry(0.24,0.45,0.10), bikiniBottomGeo=new THREE.CylinderGeometry(0.175,0.16,0.14,8);
// женский корпус: без «расширения к верху» — плечи не шире бёдер
const torsoGeoF=new THREE.CylinderGeometry(0.195,0.215,0.56,8).translate(0,0.28,0);

// Материалы People: один объект на (цвет, roughness) вместо нового на каждую
// часть каждого человека. Иначе ~13000 уникальных материалов = на каждый меш
// загрузка юнифоров материала в шейдер, и это главный тормоз в толпе.
const stdMatPool=new Map();
function stdMat(color,rough,opts){
  const key=color+'|'+rough+'|'+(opts?JSON.stringify(opts):'');
  let m=stdMatPool.get(key);
  if(!m){ m=new THREE.MeshStandardMaterial(Object.assign({color,roughness:rough,map:detailTex,normalMap:detailNrm},opts||{})); stdMatPool.set(key,m); }   // ФБ21: нормали мелочей (opts ПОСЛЕ базы — свой map/normalMap вызовчика по-прежнему побеждает)
  // V5: detailTex (js/01) — микро-вариация ткани/кожи; тон цвета не меняет
  return m;
}

// Волна «ткани педов»: ОБЩИЙ PBR-пул одежды/кожи/волос makeHuman (2600 педов — только
// общие ссылки: пул ключуется (kind,color,rough); цвет куртки/рубашки — множитель .color,
// как у stdMat. aTex (02_map) грузит data-URI из ATEX (js/00): альбедо sRGB, nor/rough
// linear (ФБ23). UV примитивов педов 0..1 — repeat по виду даёт тайл ~0.5-0.7 м,
// фактура читается вблизи; дальний LOD (setPedVisible) материалы не трогает.
const FAB_KIND={   // ФБ38: normalScale усилен — фактура читается и на 3-5 м
  denim:{u:ATEX.fdnDiff,v:ATEX.fdnNor,w:ATEX.fdnRough,r:2.5,rough:0.9,ns:1.6},
  cotton:{u:ATEX.fctDiff,v:ATEX.fctNor,w:ATEX.fctRough,r:2.5,rough:0.85,ns:1.5},
  knit:{u:ATEX.fkntDiff,v:ATEX.fkntNor,w:ATEX.fkntRough,r:2.5,rough:0.92,ns:1.6},
  skin:{u:ATEX.sknDiff,v:ATEX.sknNor,w:ATEX.sknRough,r:2,rough:1.0,ns:0.55},   // ФБ48-6: repeat 3->2, normalScale 0.8->0.55 — pores на маленькой голове читались «чешуёй» (фидбек «странная текстура кожи»)
  hair:{u:ATEX.hfrDiff,v:ATEX.hfrNor,w:ATEX.hfrRough,r:3,rough:0.8,ns:1.2}};
const FAB_TEX={};
function fabTex(kind){
  let t=FAB_TEX[kind];
  if(!t){ const K=FAB_KIND[kind];
    t={d:aTex(K.u,true),n:aTex(K.v,false),g:aTex(K.w,false)};
    for(const x of [t.d,t.n,t.g]) x.repeat.set(K.r,K.r);
    FAB_TEX[kind]=t; }
  return t; }
const fabMatPool=new Map();
function fabMat(kind,color,rough){
  const K=FAB_KIND[kind], key=kind+'|'+color+'|'+(rough||0);
  let m=fabMatPool.get(key);
  if(!m){
    // ФБ89 п.5: кожа БЕЗ albedo/normal/roughness-карт — мраморный sknDiff repeat 2
    // на маленькой голове читался ПЯТНАМИ («кожа пятнистая»); плоская PBR-кожа
    // roughness 0.62, цвет = множитель .color как у всего пула fabMat
    if(kind==='skin'){ m=new THREE.MeshStandardMaterial({color,roughness:rough||0.62}); }
    else { const t=fabTex(kind);
      m=new THREE.MeshStandardMaterial({color,roughness:rough||K.rough,
        map:t.d,normalMap:t.n,roughnessMap:t.g,
        normalScale:new THREE.Vector2(K.ns,K.ns)}); }
    m.userData.pedrKind='fab:'+kind;   // AUDIT-A: вид ткани для бакетов PEDR
    fabMatPool.set(key,m); }
  return m; }
// ============================================================
// ФБ39: ШМОТКИ — процедурные узоры одежды. Плетение ткани на игровой дистанции
// (4-6 м) субпиксельно и не читается («педы как были»); узор (полоска/клетка/
// точки/молния куртки/колор-блок) читается. Маски яркости ~0.55..1: тинт .color крашит
// светлые зоны в цвет, тёмные дают тон (как у stdMat-пула). Пул ОБЩИЙ на педов.
// ============================================================
const CLOTH_TEX={};
const CLOTH_DRAW={
  solid(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256);
    for(let i=0;i<500;i++){ x.fillStyle='rgba(0,0,0,'+R(0.02,0.07).toFixed(2)+')'; x.fillRect(R(0,256),R(0,256),2,2); } },
  vstripe(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256); x.fillStyle='rgba(0,0,0,0.38)';
    for(let i=0;i<4;i++) x.fillRect(i*64+32,0,32,256); },
  hstripe(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256); x.fillStyle='rgba(0,0,0,0.38)';
    for(let i=0;i<4;i++) x.fillRect(0,i*64+32,256,32); },
  check(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256); x.fillStyle='rgba(0,0,0,0.30)';
    for(let i=0;i<4;i++) for(let j=0;j<4;j++) if((i+j)%2) x.fillRect(i*64,j*64,64,64); },
  dots(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256); x.fillStyle='rgba(0,0,0,0.35)';
    for(let i=0;i<4;i++) for(let j=0;j<4;j++){ x.beginPath(); x.arc(i*64+32,j*64+32,10,0,7); x.fill(); } },
  block(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,150); x.fillStyle='rgba(0,0,0,0.42)'; x.fillRect(0,150,256,106);
    x.fillStyle='rgba(0,0,0,0.55)'; x.fillRect(0,146,256,5); },
  jacket(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256);
    x.fillStyle='rgba(0,0,0,0.45)'; x.fillRect(0,0,256,18);            // воротник
    x.fillStyle='rgba(0,0,0,0.55)'; x.fillRect(124,18,8,238);          // молния
    x.strokeStyle='rgba(0,0,0,0.45)'; x.lineWidth=4;
    x.strokeRect(40,150,48,36); x.strokeRect(168,150,48,36); },        // карманы
  tee(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256);
    x.fillStyle='rgba(0,0,0,0.45)'; x.beginPath(); x.ellipse(128,8,42,14,0,0,7); x.fill();   // воротник
    x.fillStyle='rgba(0,0,0,0.35)'; x.fillRect(0,236,256,6);            // подгиб
    x.fillStyle='rgba(0,0,0,0.25)'; x.fillRect(24,0,4,256); x.fillRect(228,0,4,256); },       // швы рукавов
  denim(x){ x.fillStyle='#fff'; x.fillRect(0,0,256,256);
    for(let i=0;i<700;i++){ x.fillStyle='rgba(0,0,0,'+R(0.03,0.08).toFixed(2)+')'; x.fillRect(R(0,256),R(0,256),2,2); }
    x.strokeStyle='rgba(0,0,0,0.5)'; x.lineWidth=3; x.setLineDash([6,4]);
    x.beginPath(); x.moveTo(128,0); x.lineTo(128,256); x.stroke();      // средний шов
    x.beginPath(); x.moveTo(20,180); x.quadraticCurveTo(60,210,100,180); x.stroke();          // карман
    x.beginPath(); x.moveTo(156,180); x.quadraticCurveTo(196,210,236,180); x.stroke();
    x.setLineDash([]); },
};
function clothTex(kind){ let tx=CLOTH_TEX[kind];
  if(!tx){ const c=document.createElement('canvas'); c.width=c.height=256;
    CLOTH_DRAW[kind](c.getContext('2d'));
    tx=new THREE.CanvasTexture(c); tx.wrapS=tx.wrapT=THREE.RepeatWrapping; CLOTH_TEX[kind]=tx; }
  return tx; }
const clothPool=new Map();
function clothMat(kind,color,rough){ const key=kind+'|'+color+'|'+(rough||0);
  let m=clothPool.get(key);
  if(!m){ const fn=fabTex('cotton');
    m=new THREE.MeshStandardMaterial({color,roughness:rough||0.88,map:clothTex(kind),
      normalMap:fn.n,normalScale:new THREE.Vector2(0.5,0.5)});
    m.userData.pedrKind='cloth:'+kind;   // AUDIT-A: узор ФБ39 для бакетов PEDR
    clothPool.set(key,m); }
  return m; }
const CLOTH_PAT_SHIRT=['solid','solid','solid','vstripe','hstripe','check','dots','block','jacket','jacket','tee','tee'];
const CLOTH_PAT_PANTS=['solid','solid','solid','denim','denim','check','hstripe'];

function makeHuman(male,forceF,forceBik){
  const g=new THREE.Group(); g.userData.isPedRoot=true;
  const skinC=CH(SKIN), shirt=CH(SHIRTS), pants=CH(PANTS), hair=CH(HAIRS);
  // волна тканей: PBR-виды. Рубашка — хлопок/трикотаж (куртка), штаны — деним/трикотаж;
  // выбор вида СЛУЧАЙНЫЙ на педа (разнообразие), материал — общий пул fabMat (тинт=.color).
  const skinMat=fabMat('skin',skinC);
  // ФБ39: шмотки — узор одежды вместо плетения ткани (читается на дистанции)
  const shirtMat=clothMat(CH(CLOTH_PAT_SHIRT),shirt);
  const pantsMat=clothMat(CH(CLOTH_PAT_PANTS),pants);
  const hairMat=fabMat('hair',hair);
  const parts={}, extraLod=[];
  const female=male?false:(forceF===true||Math.random()<0.5);
  const bikini=female?(forceBik===true||Math.random()<0.25):false;
  const bikiniMat=bikini?stdMat(CH([0xff3355,0x00ccbb,0xffcc00,0x9933ff]),0.5):null;
  const torso=new THREE.Mesh(female?torsoGeoF:torsoGeo,bikini?skinMat:shirtMat); torso.position.y=0.92; g.add(torso);
  if(female){
    for(const sx of [-1,1]){ const b=new THREE.Mesh(breastGeo,bikini?bikiniMat:shirtMat); b.position.set(sx*0.11,1.36,0.20); g.add(b); extraLod.push(b); }
    const hl=new THREE.Mesh(hairLongGeo,hairMat); hl.position.set(0,1.50,-0.13); g.add(hl); extraLod.push(hl);
    if(bikini){ const bb=new THREE.Mesh(bikiniBottomGeo,bikiniMat); bb.position.set(0,0.93,0); g.add(bb); }
  }
  const head=new THREE.Mesh(headGeo,skinMat); head.position.y=1.68; g.add(head);
  const hairM=new THREE.Mesh(hairGeo,hairMat);
  hairM.position.y=1.68; g.add(hairM);
  const mk=(geo,mat,x,y)=>{ const piv=new THREE.Object3D(); piv.position.set(x,y,0);
    const m=new THREE.Mesh(geo,mat); piv.add(m); g.add(piv); return piv; };
  parts.legL=mk(legGeo,bikini?skinMat:pantsMat,-0.11,0.9);
  parts.legR=mk(legGeo,bikini?skinMat:pantsMat, 0.11,0.9);
  const ax=ARM_X[female?1:0];
  parts.armL=mk(armGeo,bikini?skinMat:shirtMat,-ax,1.455);   // плечо прижато к торсу (см. armGeo)
  parts.armR=mk(armGeo,bikini?skinMat:shirtMat, ax,1.455);
  for(const c of g.children) c.traverse(o=>{if(o.isMesh){o.castShadow=true;}});
  // ФБ48-6: лицо — после цикла теней (тень не бросает), вариант случайный на педа
  const face=new THREE.Mesh(faceGeo,FACE_MATS[RI(0,FACE_MATS.length-1)]);   // ФБ51: length-1 — RI включительно до b, индекс 4/4 = undefined (белый MeshBasic-прямоугольник у каждого пятого педа)
  face.position.set(0,1.70,0.147); face.userData.noHit=true; face.userData.noShadow=true; g.add(face);   // ФБ53-1: noShadow — авторский замысел «тень не бросаем» (18): без флага setPedShadow (08:676) писал castShadow и лицу — близкие педы платили за лицо ещё и теневым проходом
  g.userData.lod=[face,hairM,parts.armL,parts.armR,...extraLod];   // дальним (>45 м) не рисуем мелочь (см. setPedVisible); у женщин — ещё грудь и длинные волосы. ФБ53-1b: лицо — в LOD: оно вне PEDR (не каноничная геометрия, GEOS его не содержит, PEDR видимость ему не трогает) и без этого гейта рисовалось +1 обычным мешем у каждого педа до 100 м (~300+ вызовов/кадр на толпе); на 45 м плоскость 0.15 м — ~2-4 px, как руки (обоснование 08:681-683)
  // ФБ38: разброс фигур по педам — рост/ширина ±6-8% + ширина торса: толпа на
  // игровой дистанции читается РАЗНОЙ (силуэт был единым — «педы как были»);
  // анимация (пивоты parts) и LOD не тронуты — scale живёт на корне группы.
  const jw=R(0.88,1.12), jh=R(0.92,1.08);
  g.scale.set(jw,jh,jw);
  torso.scale.x*=R(0.85,1.15); torso.scale.z*=R(0.85,1.15);
  const hs=R(0.93,1.07); head.scale.set(hs,hs,hs); hairM.scale.set(hs,hs,hs);   // ФБ38-д: размер головы
  return {g,parts};
}

const peds=[];
let SPEC=null;         // спецперсонаж (лысый в очках) — он стреляет в игрока
const activePeds=[];   // педы в радиусе видимости — пересчитываются каждый кадр
const pedrExtra=[];   // видимые seated/idle/down, которые не попадают в activePeds; порядок — pedIdx
const blocksForPeds=[];
for(const pr of platRects){
  if(pr.x0===215&&pr.z0===163) continue; // квартал клуба
  if(pr.x0===163&&pr.z0===163) continue; // квартал магазина
  if(pr.x0===7&&pr.z0===215) continue;   // шаг 1b: ШКОЛА (0,4) — двор под оградой с калиткой; педы за забором не ходят
  if(biomeOf((pr.x0-ROAD/2)/P,(pr.z0-ROAD/2)/P)) continue;   // природа без пешеходов: пустыня/поля/лес пустые
  blocksForPeds.push(pr);
}
const MAXPEDS=3000;   // пригород добавил пешеходных кварталов — плотность старого города сохранена
(function(){
  for(let k=0;k<MAXPEDS;k++){
    const rect=blocksForPeds[RI(0,blocksForPeds.length-1)];
    const {g,parts}=makeHuman(); scene.add(g);
    const x0=rect.x0+2,x1=rect.x1-2,z0=rect.z0+2,z1=rect.z1-2;
    const per=2*((x1-x0)+(z1-z0));
    peds.push({g,parts,x0,x1,z0,z1,per,s:Math.random()*per,spd:R(0.9,1.5),phase:Math.random()*9,down:0,fall:0,vis:true,sh:true});
  }
})();
// медик в больнице (5,3): за стойкой регистратуры, лицом ко входу
(function(){
  const {g,parts}=makeHuman(true); scene.add(g);
  const coat=fabMat('cotton',0xe8eef2);   // халат медика — хлопок
  const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=coat;
  for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=coat;
  g.position.set(292.4,PLAT_H,177.8); g.rotation.y=-Math.PI/2;
  for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  peds.push({g,parts,x0:292.4,x1:292.4,z0:177.8,z1:177.8,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:false,noSh:true});
})();
// office staff: workers at desks + people walking around the office
(function(){
  // на этаж подняли на 0.15 — теперь y сотрудника = верхушка плиты (walkable-пол), как и в groundY
  const F8=OFFICE_LVL[7]+0.15; // 8-й этаж — единственный с людьми
  const seats=[[224.5,225],[230,225],[239,225],[224.5,232],[230,232],[239,232],[224.5,239],[239,239]].map(([sx,sz])=>[sx,sz,F8]);
  for(const [sx,sz,fy] of seats){
    const {g,parts}=makeHuman(); scene.add(g);
    g.position.set(sx,fy-0.40,sz-0.60);
    g.rotation.y=0; g.rotation.x=0.12;
    parts.legL.rotation.x=-1.35; parts.legR.rotation.x=-1.35;
    parts.armL.rotation.x=-1.1; parts.armR.rotation.x=-1.1;
    // сидячие статичны — тень не двигается, не тратим shadow-pass на их перерисовку
    for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
    peds.push({g,parts,x0:sx,x1:sx,z0:sz,z1:sz,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:fy,seated:true,vis:true,sh:false,noSh:true});
  }
  // маршруты staff не должны срезать угол шахты лифта (x/z 244..248) — там теперь стены и провал
  // маршруты staff не заходят за перегородку кухни (стена на z=243.15)
  const rects=[[222,242,222,242,F8],[225,240,225,240,F8]];
  for(const [ax0,ax1,az0,az1,fy] of rects){
    const {g,parts}=makeHuman(); scene.add(g);
    const per=2*((ax1-ax0)+(az1-az0));
    peds.push({g,parts,x0:ax0,x1:ax1,z0:az0,z1:az1,per,s:Math.random()*per,spd:R(0.8,1.3),phase:Math.random()*9,down:0,fall:0,y:fy,vis:true,sh:true});
  }
  // 1-й этаж: администратор ресепшена + охрана у турникетов
  {
    { const {g,parts}=makeHuman(); scene.add(g);
      g.position.set(228,PLAT_H,227.2); g.rotation.y=Math.PI;
      for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
      peds.push({g,parts,x0:228,x1:228,z0:227.2,z1:227.2,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:false,noSh:true}); }
    for(const [gx,gz] of [[230.6,224],[237.4,224]]){
      const {g,parts}=makeHuman(true); scene.add(g);
      const suit=fabMat('knit',0x14161c);   // костюм охраны — тёмный трикотаж
      const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=suit;
      for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=suit;
      g.scale.set(1.1,1.1,1.1); g.position.set(gx,PLAT_H,gz); g.rotation.y=Math.PI;
      for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
      peds.push({g,parts,x0:gx,x1:gx,z0:gz,z1:gz,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:false,noSh:true}); }
  }
  // спецперсонаж: всегда мужик, лысый, в очках, выше всех на 20%, менее атлетичный, бегает вдвое быстрей
  {
    const specRect=rects[0];
    const {g,parts}=makeHuman(true); // male=true: без груди, без длинных волос
    // лысина: убрать волосы (hairM — child с SphereGeometry 0.15)
    for(let i=g.children.length-1;i>=0;i--){
      const ch=g.children[i];
      if(ch.isMesh && ch.geometry && ch.geometry.parameters && ch.geometry.parameters.radius===0.15){
        g.remove(ch);
      }
    }
    // выше всех на 20% + менее атлетичный (тоньше, без широких плеч)
    g.scale.set(0.88,1.20,0.88);
    // очки: два кольца (торуса) + мостик, на уровне глаз (y≈1.68*1.20, z≈0.13)
    const glassMat=stdMat(0x111111,0.3,{metalness:0.6});
    const lensGeo=new THREE.TorusGeometry(0.045,0.008,6,12);
    const lL=new THREE.Mesh(lensGeo,glassMat); lL.position.set(-0.055,1.68,0.19); g.add(lL);
    const lR=new THREE.Mesh(lensGeo,glassMat); lR.position.set(0.055,1.68,0.19); g.add(lR);
    const bridge=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.008,0.008),glassMat); bridge.position.set(0,1.685,0.19); g.add(bridge);
    // дужки от линз к ушам (удлинённые, чтобы доходить до головы)
    const armGeoR=new THREE.BoxGeometry(0.008,0.008,0.16);
    const armL=new THREE.Mesh(armGeoR,glassMat); armL.position.set(-0.098,1.68,0.11); g.add(armL);
    const armRr=new THREE.Mesh(armGeoR,glassMat); armRr.position.set(0.098,1.68,0.11); g.add(armRr);
    // фирменный образ босса: серая водолазка + синие джинсы + айфон в руке
    const turtleneckMat=fabMat('knit',0x8c8c8c); // серая водолазка — трикотаж
    const jeansMat=fabMat('denim',0x2a4d8f); // синие джинсы — деним
    const torsoMesh=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo);
    if(torsoMesh) torsoMesh.material=turtleneckMat;
    for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=turtleneckMat; // длинные рукава
    for(const lp of [parts.legL,parts.legR]) if(lp.children[0]) lp.children[0].material=jeansMat;
    // воротник-водолазка на шее
    const collar=new THREE.Mesh(new THREE.CylinderGeometry(0.10,0.125,0.18,8),turtleneckMat);
    collar.position.y=1.52; g.add(collar);
    // айфон в правой руке (child руки — двигается при ходьбе)
    const phone=new THREE.Group();
    const phoneBody=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.14,0.014),new THREE.MeshStandardMaterial({color:0x0a0a0c,roughness:0.3,metalness:0.7}));
    const phoneScreen=new THREE.Mesh(new THREE.BoxGeometry(0.058,0.12,0.003),new THREE.MeshStandardMaterial({color:0x1b2a3a,emissive:0x3a5a7a,emissiveIntensity:0.7,roughness:0.2}));
    phoneScreen.position.z=0.009; phone.add(phoneBody,phoneScreen);
    phone.position.set(0.02,-0.58,0.07); phone.rotation.x=-0.5; parts.armR.add(phone);
    for(const c of g.children) c.traverse(o=>{if(o.isMesh){o.castShadow=true;}});
    scene.add(g);
    const per=2*((specRect[1]-specRect[0])+(specRect[3]-specRect[2]));
    SPEC={g,parts,x0:specRect[0],x1:specRect[1],z0:specRect[2],z1:specRect[3],per,s:Math.random()*per,spd:R(1.6,2.6),phase:Math.random()*9,down:0,fall:0,y:specRect[4],vis:true,sh:true,muzzle:phone};
    peds.push(SPEC);
  }
})();
// ============================================================
// ДАЧА ЖОРЫ (квартал (5,4), правее офиса на линии к Arasaka): домик, пруд с утками, Жора (седой)
// ============================================================
const ducks=[];        // утки в пруду
let dachaWater=null;   // ссылка на материал воды пруда — мерцание в главном цикле
const dachaGlow=[];    // материалы, светящиеся ночью (окна дачи)
const POND_C=[278,234], POND_R=3.6;   // пруд дачи: центр и радиус — кувшинки и светлячки привязаны к ним (синхронно с buildDacha)
const FIREFLY=[];      // светлячки у пруда: создаются в buildDacha, дрейф и opacity — updateFireflies
function triPrism(w,h,d){ // треугольная призма (крыша-шатёр)
  const hw=w/2,hd=d/2;
  const A=[-hw,0,hd],B=[hw,0,hd],C=[0,h,hd],D=[-hw,0,-hd],E=[hw,0,-hd],F=[0,h,-hd];
  const pos=[],T=(a,b,c)=>pos.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]);
  T(A,B,C);T(F,E,D);T(A,C,F);T(A,F,D);T(B,C,F);T(B,F,E);T(A,D,E);T(A,E,B);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
  g.computeVertexNormals(); return g;
}
// Утки: общие геометрии + материалы из пула stdMat (раньше на каждую утку 6 гео + 4
// материала = 30 гео + 20 материалов на 5 уток; образец ratBodyG/catHeadG). Тело+хвост
// слины в одну гео (mergeGeos диспозит входы — константы создаются ОДИН раз, мешами
// утки делят их между собой). Визуал идентичен: те же параметры сфер/кона, те же
// трансформации (запечены в вершины вместо position), те же цвета/roughness.
const duckBodyMat=stdMat(0x8a6a48,0.7), duckHeadMat=stdMat(0x3a6b3a,0.55),   // коричневое тело / зелёная голова (кряква)
      duckBeakMat=stdMat(0xe5a030,0.6), duckEyeMat=stdMat(0x0a0a0a,0.3);
const duckBodyG=(function(){
  const b=new THREE.SphereGeometry(0.22,8,6); b.scale(1.25,0.85,1.0); b.translate(0,0.1,0);
  const t=new THREE.ConeGeometry(0.06,0.16,5); t.rotateX(-Math.PI/2); t.rotateZ(0.6); t.translate(0,0.2,-0.24);
  return mergeGeos([b,t]);
})();
const duckHeadG=(function(){ const h=new THREE.SphereGeometry(0.13,8,6); h.translate(0,0.26,0.2); return h; })();
const duckBeakG=(function(){ const k=new THREE.SphereGeometry(0.05,8,6); k.scale(1.1,0.42,2.1); k.translate(0,0.245,0.35); return k; })();   // плоский широкий клюв-лопатка
const duckEyeG=mergeGeos([   // оба глаза в одной гео со запечёнными смещениями (образец ratEyeG)
  (function(){ const e=new THREE.SphereGeometry(0.022,6,5); e.translate(-0.10,0.285,0.26); return e; })(),
  (function(){ const e=new THREE.SphereGeometry(0.022,6,5); e.translate(0.10,0.285,0.26); return e; })()]);
function makeDuck(){
  const g=new THREE.Group();
  g.add(new THREE.Mesh(duckBodyG,duckBodyMat));
  g.add(new THREE.Mesh(duckHeadG,duckHeadMat));
  g.add(new THREE.Mesh(duckBeakG,duckBeakMat));
  g.add(new THREE.Mesh(duckEyeG,duckEyeMat));
  for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  return {g};
}
function buildDacha(){
  const wpMap=aTex(ATEX.wpDiff,true), wpNrm=aTex(ATEX.wpNor,false), wpRgh=aTex(ATEX.wpRough,false);
  const wpHM=aTex(ATEX.wpDiff,true), wpHN=aTex(ATEX.wpNor,false), wpHR=aTex(ATEX.wpRough,false);
  wpHM.repeat.set(4,2); wpHN.repeat.set(4,2); wpHR.repeat.set(4,2);
  // УРОК волны 7: Texture.clone() до загрузки image оставляет clone.image undefined
  // навсегда (sampler чёрный) — тайл-варианты только СВЕЖИМ aTex(), не clone().
  const woodMat=new THREE.MeshStandardMaterial({color:new THREE.Color(3.0,3.3,3.6),roughness:0.9,side:THREE.DoubleSide,map:wpHM,normalMap:wpHN,roughnessMap:wpHR,normalScale:new THREE.Vector2(0.7,0.7)});   // волна 7: было плоское 0x8b6f47; доски wood_planks CC0
  const roofMat=new THREE.MeshStandardMaterial({color:0x4a3a2a,roughness:0.8,side:THREE.DoubleSide});
  const doorMat=new THREE.MeshStandardMaterial({color:0x5a4a3a,roughness:0.85});
  const windowMat=new THREE.MeshStandardMaterial({color:0x2a3a4a,roughness:0.3,metalness:0.4,emissive:0xffdca0,emissiveIntensity:0});
  dachaGlow.push(windowMat);
  const waterMat=new THREE.MeshStandardMaterial({color:0x2f6d9e,roughness:0.06,metalness:0.5,transparent:true,opacity:0.82});
  dachaWater=waterMat;
  (window.__waterMats=window.__waterMats||[]).push(waterMat);   // ФБ95-7: реестр воды для TILE_WET (15) — пруд дачи
  const stoneMat2=new THREE.MeshStandardMaterial({color:0x8b8b84,roughness:0.85});
  const reedMat=new THREE.MeshStandardMaterial({color:0x4a7a3a,roughness:1});
  const fenceMat=new THREE.MeshStandardMaterial({color:new THREE.Color(1.5,1.4,1.3),roughness:0.9,map:wpMap,normalMap:wpNrm,roughnessMap:wpRgh,normalScale:new THREE.Vector2(0.7,0.7)});   // волна 7: доски вместо канваса wallTex
  const pathMat=new THREE.MeshStandardMaterial({color:0x9a8a6a,roughness:0.95});
  const box=(w,h,d,mat,x,y,z,rot)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x,y,z); if(rot)m.rotation.y=rot; m.castShadow=true; m.receiveShadow=true; scene.add(m); return m; };

  // ---------- домик ----------
  // Участок перенесён в квартал (5,4): порядок линии по z=234 «Mindbox (4,4) — дача
  // Жоры (5,4) — Arasaka (6,4)» (офис, справа пруд Жоры, ещё правей башня). DZ=234 —
  // домик ровно на оси линии; от офиса к башне по ней идёт через ворота двора (ось),
  // пруд (вброд) и в обход домика северным или южным проулком двора.
  const DX=294, DZ=234, W=6, D=5, H=3, GABLE=1.8, OV=0.5;
  box(W,H,D,woodMat,DX,PLAT_H+H/2,DZ);                       // корпус
  const roof=new THREE.Mesh(triPrism(W+2*OV,GABLE+0.15,D+2*OV),roofMat);
  roof.position.set(DX,PLAT_H+H,DZ); roof.castShadow=true; roof.receiveShadow=true; scene.add(roof);
  box(0.6,1.7,0.6,stoneMat2,DX+1.6,PLAT_H+H+0.9,DZ-1.1);    // труба
  box(1.1,2.1,0.14,doorMat,DX-1.5,PLAT_H+1.05,DZ+D/2);      // дверь
  const win=(x,y,z,rot)=>box(1.0,1.0,0.1,windowMat,x,y,z,rot);
  win(DX+1.6,PLAT_H+1.6,DZ+D/2,0); win(DX-2.6,PLAT_H+1.6,DZ+D/2,0);
  win(DX+W/2,PLAT_H+1.6,DZ,Math.PI/2); win(DX-W/2,PLAT_H+1.6,DZ,Math.PI/2);
  box(3,0.2,1.6,pathMat,DX-1.5,PLAT_H+0.1,DZ+D/2+0.8);      // крыльцо
  for(const px of [DX-2.7,DX-0.3]){ const post=new THREE.Mesh(CYL(0.08,0.08,2.4,6),fenceMat);
    post.position.set(px,PLAT_H+1.2,DZ+D/2+1.5); post.castShadow=true; scene.add(post); }
  box(1.6,0.06,11,pathMat,DX-1.5,PLAT_H+0.03,DZ+D/2+6.5);   // дорожка к улице
  colliderRects.push({x0:DX-W/2-0.3,z0:DZ-D/2-0.3,x1:DX+W/2+0.3,z1:DZ+D/2+0.3,h:PLAT_H+H+GABLE});

  // ---------- пруд с утками ----------
  const PX=POND_C[0], PZ=POND_C[1], PR=POND_R;   // на оси линии, западнее домика: от офиса первым встречает пруд
  const water=new THREE.Mesh(new THREE.CylinderGeometry(PR,PR,0.1,24),waterMat);
  water.position.set(PX,PLAT_H+0.06,PZ); water.receiveShadow=true; scene.add(water);
  const edge=new THREE.Mesh(new THREE.TorusGeometry(PR,0.25,6,26),stoneMat2);
  edge.rotateX(Math.PI/2); edge.position.set(PX,PLAT_H+0.05,PZ); edge.castShadow=true; scene.add(edge);
  for(let i=0;i<9;i++){ const a=i/9*Math.PI*2+0.3, rr=PR*0.86;
    const reed=new THREE.Mesh(CYL(0.03,0.05,0.9,5),reedMat);
    reed.position.set(PX+Math.cos(a)*rr,PLAT_H+0.45,PZ+Math.sin(a)*rr); reed.castShadow=true; scene.add(reed); }
  // пруд без коллайдера — можно войти в воду (взброд к уткам)
  for(let i=0;i<5;i++){
    const duck=makeDuck(), a=Math.random()*Math.PI*2, rr=Math.random()*PR*0.55;
    duck.g.position.set(PX+Math.cos(a)*rr,PLAT_H+0.12,PZ+Math.sin(a)*rr);
    duck.center=[PX,PZ]; duck.rad=rr+0.3; duck.ang=a; duck.spd=(Math.random()<0.5?1:-1)*R(0.18,0.4); duck.phase=Math.random()*9;
    scene.add(duck.g); ducks.push(duck);
  }

  // Кувшинки: 5-8 плоских цилиндров, merged в ЛОКАЛЬНЫЙ бакет (leafBMat — та же
  // листва, что у клумб аллеи); merge сразу — пока бакет ещё локальный (урок
  // антенны аллеи: parapetBucket слили в 02 ДО загрузки 04 — пуши туда терялись).
  // На поверхности воды (верх воды PLAT_H+0.11), по краю пруда — утки гребут между ними.
  const pondLeafB=[];
  for(let i=0,nl=RI(5,8);i<nl;i++){
    const a=Math.random()*Math.PI*2, rr=PR*R(0.5,0.8), pr2=R(0.16,0.3);
    const pad=new THREE.CylinderGeometry(pr2,pr2,0.03,8);
    pad.translate(PX+Math.cos(a)*rr,PLAT_H+0.125,PZ+Math.sin(a)*rr);
    pondLeafB.push(pad);
  }
  addMerged(pondLeafB,leafBMat,false);
  // Светлячки: 6-10 аддитивных glow-спрайтов на glowT, дрейф по синусам вокруг пруда —
  // НОВЫХ светов НЕ добавлено (инвариант: число источников константно); opacity по glE
  // и сама анимация — в updateFireflies (хук в updateCritters, вызывается каждый кадр).
  for(let i=0,nf=RI(6,10);i<nf;i++){
    const m=new THREE.SpriteMaterial({map:glowT,color:0xd9ff8a,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,opacity:0});
    const spr=new THREE.Sprite(m); spr.scale.setScalar(R(0.13,0.22)); spr.visible=false; scene.add(spr);
    FIREFLY.push({spr,m,ang:Math.random()*Math.PI*2,rad:PR*R(0.45,0.95),
      spin:(Math.random()<0.5?1:-1)*R(0.08,0.2),ph:Math.random()*9,ph2:Math.random()*9,y0:PLAT_H+R(0.45,0.95)});
  }

  // ---------- деревья ----------
  for(const [tx,tz] of [[271,219],[271,250],[301,222]]){
    const ts=R(1.1,1.6);
    const trunk=new THREE.Mesh(CYL(0.18*ts,0.32*ts,1.8*ts,6),trunkMat);
    trunk.position.set(tx,PLAT_H+0.9*ts,tz); trunk.castShadow=true; scene.add(trunk);
    const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(1.4*ts,0),[leafAMat,leafBMat,leafCMat][RI(0,2)]);
    leaf.scale.set(1,1.15,1); leaf.position.set(tx+R(-0.2,0.2),PLAT_H+2.0*ts,tz+R(-0.2,0.2)); leaf.castShadow=true; scene.add(leaf);
  }

  // ---------- забор: север/юг закрыты, запад — ворота ровно на оси линии (к офису),
  //             восток (к башне) открыт вовсе — двор «насквозь» для линии офис→башня ----------
  const fenceH=1.0;
  const uvScale=(m,su,sv)=>{ const uv=m.geometry.attributes.uv; for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*su,uv.getY(i)*sv); uv.needsUpdate=true; };
  const rail=(x0,x1,z)=>uvScale(box(x1-x0,fenceH*0.16,0.08,fenceMat,(x0+x1)/2,PLAT_H+fenceH*0.5,z),(x1-x0)/1.5,0.12);
  const railZ=(z0,z1,x)=>uvScale(box(0.08,fenceH*0.16,z1-z0,fenceMat,x,PLAT_H+fenceH*0.5,(z0+z1)/2),(z1-z0)/1.5,0.12);
  const post=(x,z)=>{ const p=new THREE.Mesh(CYL(0.06,0.06,fenceH,5),fenceMat);
    p.position.set(x,PLAT_H+fenceH/2,z); p.castShadow=true; scene.add(p); };
  for(const z of [217,251]){ rail(269,303,z); for(let x=269;x<=303;x+=3.3) post(x,z); }
  for(const [z0,z1] of [[217,230],[238,251]]){ railZ(z0,z1,269); for(let z=z0;z<=z1;z+=3.3) post(269,z); }
  // тот же фикс, что у HOME: старый h=PLAT_H+fenceH+0.2=1.36 (порог 1.06) — прыжок из
  // двора (апекс 1.10) не покрывал всю толщину зоны 1.36 м за окно 0.145 с, но при
  // re-активации коллайдера игрок в дальней половине выталкивался на ближайшую грань
  // НАРУЖУ — детерминированный pop-through (проба probe_walk3). Порог PLAT_H+1.05=1.21 выше апекса.
  colliderRects.push({x0:268.6,z0:250.7,x1:303.4,z1:251.3,h:PLAT_H+1.35});
  colliderRects.push({x0:268.6,z0:216.7,x1:303.4,z1:217.3,h:PLAT_H+1.35});
  colliderRects.push({x0:268.6,z0:216.7,x1:269.4,z1:230.7,h:PLAT_H+1.35});
  colliderRects.push({x0:268.6,z0:238.3,x1:269.4,z1:251.3,h:PLAT_H+1.35});

  // ---------- Жора (седой) ----------
  const {g,parts}=makeHuman(true);
  const greyMat=stdMat(0x9c9c9c,0.9);
  const hairM=g.children.find(c=>c.isMesh&&c.geometry&&c.geometry.parameters&&c.geometry.parameters.radius===0.15);
  if(hairM) hairM.material=greyMat;
  const beard=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.16,0.09),greyMat);
  beard.position.set(0,1.56,0.11); g.add(beard);
  const shirtMat=stdMat(0xc8c0a0,0.9);
  const torsoMesh=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo);
  if(torsoMesh) torsoMesh.material=shirtMat;
  for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=shirtMat;
  const pantsMat=stdMat(0x3a3a3a,0.9);
  for(const lp of [parts.legL,parts.legR]) if(lp.children[0]) lp.children[0].material=pantsMat;
  for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  scene.add(g);
  const zx0=284, zx1=290, zz0=230, zz1=238;   // патруль Жоры — между прудом и домиком, на оси линии
  const zper=2*((zx1-zx0)+(zz1-zz0));
  peds.push({g,parts,x0:zx0,x1:zx1,z0:zz0,z1:zz1,per:zper,s:Math.random()*zper,spd:R(0.7,1.0),phase:Math.random()*9,down:0,fall:0,vis:true,sh:true});
}
buildDacha();
// Светлячки: дрейф по синусам вокруг пруда + мерцание; opacity по glE — днём гаснут
// в ноль и прячутся (урок дневного гейта аддитивных систем: r128 рендерит при
// opacity=0, пока material.visible). glE пересчитывается из uniform неба — та же
// формула, что glE в frame (14_main:125); uniform-значения ставятся на 14_main:86-87, ДО
// вызова updateCritters (14_main:1337), где сидит хук. Новых источников света нет.
function updateFireflies(now){
  if(!FIREFLY.length) return;
  const glE=CL(1-skyMat.uniforms.dayAmt.value+skyMat.uniforms.sunsetAmt.value*0.25,0,1);
  for(const f of FIREFLY){
    const a=f.ang+now*0.00021*f.spin;
    f.spr.position.set(POND_C[0]+Math.cos(a)*f.rad+Math.sin(now*0.0011+f.ph)*0.35,
      f.y0+Math.sin(now*0.0017+f.ph2)*0.22,
      POND_C[1]+Math.sin(a)*f.rad+Math.cos(now*0.0009+f.ph)*0.35);
    f.m.opacity=glE*(0.34+0.26*Math.sin(now*0.0031+f.ph));
    f.spr.visible=f.m.opacity>0.02;
  }
}
// ============================================================
// БОЛЬНИЦА (квартал 5,3 — восточнее клуба): белое здание с красным крестом,
// холл с койками и медиком. СМЕРТЬ (взрыв/босс) оживляет здесь со штрафом $150;
// ТЮРЬМА остаётся только за АРЕСТ копами. Рукотворное здание (фидбек: не офис).
// ============================================================
const HOSP={x:276.5,z:177};
const AMB={bar:null};   // ФБ29: мигалка скорой — два меши; поочерёдность крутит updateCash (05)
(function buildHospital(){
  const X0=273,X1=299,Z0=169,Z1=185, H=7.2, W=0.5, Y=PLAT_H;
  // Волна 4 (landmarks): фото-PBR белёной крашеной штукатурки painted_plaster_wall
  // (Poly Haven CC0, запечено в ATEX ppw*, js/00_assets.js). mkBox world-UV (метры):
  // repeat 0.5 -> тайл 2 м. Раньше был плоский 0xdde3e8 + канвас-detailTex (ФБ21).
  const ppwMap=aTex(ATEX.ppwDiff,true), ppwNrm=aTex(ATEX.ppwNor,false), ppwRgh=aTex(ATEX.ppwRough,false);
  ppwMap.repeat.set(0.5,0.5); ppwNrm.repeat.set(0.5,0.5); ppwRgh.repeat.set(0.5,0.5);
  const whiteMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.92,map:ppwMap,normalMap:ppwNrm,roughnessMap:ppwRgh,normalScale:new THREE.Vector2(0.7,0.7)});   // волна 4: было 0xdde3e8+detailTex; ФБ21: mkBox world-UV
  const trimMat=new THREE.MeshStandardMaterial({color:0x8f979f,roughness:0.85,map:ppwMap,normalMap:ppwNrm,roughnessMap:ppwRgh,normalScale:new THREE.Vector2(0.6,0.6)});   // волна 4: цоколь/полосы — та же штукатурка
  const bedMat=new THREE.MeshStandardMaterial({color:0xf2f5f8,roughness:0.6});
  const crossMat=new THREE.MeshBasicMaterial({color:0xe01220,toneMapped:false,side:THREE.DoubleSide});   // «сырой» красный: не гаснет ни ночью, ни в тумане (фидбек «крест не вижу»)
crossMat.color.setRGB(0.7454,0.0060,0.0145);   // ФБ105-1: r128 кладёт hex КАК ЕСТЬ (linear); форвард sRGB-энкодит -> дизайн-красный становился розоватым (242,74,99). LINEAR-эквивалент дизайн-красного sRGB: энкод (форвард + tile noTEnc ФБ105-1) возвращает ровно 0xe01220
  const EG0=175, EG1=179;   // проём входа в западной стене (ось z=177)
  // стены: север/юг/восток целиком, запад — два сегмента с проёмом
  const walls=mergeGeos([
    mkBox(X1-X0+W,H,W,(X0+X1)/2,Y+H/2,Z0-W/2,1,1,false),
    mkBox(X1-X0+W,H,W,(X0+X1)/2,Y+H/2,Z1+W/2,1,1,false),
    mkBox(W,H,Z1-Z0+W,X1+W/2,Y+H/2,(Z0+Z1)/2,1,1,false),
    mkBox(W,H,EG0-Z0,X0-W/2,Y+H/2,(Z0+EG0)/2,1,1,false),
    mkBox(W,H,Z1-EG1,X0-W/2,Y+H/2,(EG1+Z1)/2,1,1,false)]);
  const mWalls=new THREE.Mesh(walls,whiteMat); mWalls.castShadow=true; mWalls.receiveShadow=true; scene.add(mWalls);
  // тёмный цоколь + полоса по верху — ПОЛОСАМИ по периметру (±0.3 наружу):
  // сплошные боксы на весь габарит заливали зал серой плитой 0.7 м — в ней тонули
  // койки и зелёный пол (ревью графики: интерьер выглядел пустым)
  const trim=mergeGeos([
    mkBox(X1-X0+0.6,0.7,W+0.3,(X0+X1)/2,Y+0.35,Z0-W/2,1,1,false),
    mkBox(X1-X0+0.6,0.7,W+0.3,(X0+X1)/2,Y+0.35,Z1+W/2,1,1,false),
    mkBox(W+0.3,0.7,Z1-Z0,X0-W/2,Y+0.35,(Z0+Z1)/2,1,1,false),
    mkBox(W+0.3,0.7,Z1-Z0,X1+W/2,Y+0.35,(Z0+Z1)/2,1,1,false),
    mkBox(X1-X0+0.6,0.4,W+0.3,(X0+X1)/2,Y+H-0.2,Z0-W/2,1,1,false),
    mkBox(X1-X0+0.6,0.4,W+0.3,(X0+X1)/2,Y+H-0.2,Z1+W/2,1,1,false),
    mkBox(W+0.3,0.4,Z1-Z0,X0-W/2,Y+H-0.2,(Z0+Z1)/2,1,1,false),
    mkBox(W+0.3,0.4,Z1-Z0,X1+W/2,Y+H-0.2,(Z0+Z1)/2,1,1,false)]);
  const mTrim=new THREE.Mesh(trim,trimMat); mTrim.receiveShadow=true; scene.add(mTrim);
  // плоская кровля + парапет: на крышу можно подняться джетпаком
  const roofG=mergeGeos([
    mkBox(X1-X0+0.7,0.14,Z1-Z0+0.7,(X0+X1)/2,Y+H+0.07,(Z0+Z1)/2,1,1,false),
    mkBox(X1-X0+0.7,0.8,0.22,(X0+X1)/2,Y+H+0.47,Z0-0.24,1,1,false),
    mkBox(X1-X0+0.7,0.8,0.22,(X0+X1)/2,Y+H+0.47,Z1+0.24,1,1,false),
    mkBox(0.22,0.8,Z1-Z0+0.7,X0-0.24,Y+H+0.47,(Z0+Z1)/2,1,1,false),
    mkBox(0.22,0.8,Z1-Z0+0.7,X1+0.24,Y+H+0.47,(Z0+Z1)/2,1,1,false)]);
  const mRoof=new THREE.Mesh(roofG,trimMat); mRoof.castShadow=true; mRoof.receiveShadow=true; scene.add(mRoof);
  floorRects.push({x0:X0-0.35,z0:Z0-0.35,x1:X1+0.35,z1:Z1+0.35,h:Y+H+0.14});
  colliderRects.push(
    {x0:X0-W,z0:Z0-W,x1:X1+W,z1:Z0,h:Y+H},   // коллайдеры — В ОБЪЁМЕ видимых стен (они СНАРУЖИ footprint: север 168.5..169.0), а не внутри: игрок больше не встаёт в полуметре от видимой стены и не просаживается в объём стены снаружи (проба: стоп 169.88 при грани 169.0)
    {x0:X0-W,z0:Z1,x1:X1+W,z1:Z1+W,h:Y+H},
    {x0:X1,z0:Z0-W,x1:X1+W,z1:Z1+W,h:Y+H},
    {x0:X0-W,z0:Z0,x1:X0,z1:EG0,h:Y+H},
    {x0:X0-W,z0:EG1,x1:X0,z1:Z1,h:Y+H});
  drawBuild.push([X0,Z0,X1-X0,Z1-Z0]);
  // КРЕСТ — большой и плоский (пластина к западу/востоку), на крыше и над входом:
  // раньше был тонкий столбик 2.6 м — с земли не читался (фидбек)
  // Объёмный крест (глубина 1.0 по x — прежняя пластина 0.42 с севера/юга была
  // невидимой палкой). РАВНОСТОРОННИЙ «плюс» (фидбек: не христианский): руки 3.6,
  // толщина 0.6, узел в центре — обе перекладины 3.6×0.6 с общей серединой 2.55.
  const cross=mergeGeos([
    mkBox(1.0,3.6,0.6,286,Y+H+2.72,177,1,1,false),     // вертикальная: 0.92..4.52 над кровлей
    mkBox(1.0,0.6,3.6,286,Y+H+2.72,177,1,1,false),     // горизонтальная: та же середина
    mkBox(1.7,0.75,1.7,286,Y+H+0.55,177,1,1,false)]);  // пьедестал: НИЗ 0.175 — выше плиты кровли (0.14): на 5 мм торчащее ниже потолка донце читалось из зала красным пятном
  const mCross=new THREE.Mesh(cross,crossMat); mCross.castShadow=false; scene.add(mCross);
  const cross2=mergeGeos([
    mkBox(0.3,1.4,0.42,X0-0.42,Y+5.9,171.5,1,1,false),    // «плюс» 1.4×1.4: вертикаль 5.2..6.6
    mkBox(0.3,0.42,1.4,X0-0.42,Y+5.9,171.5,1,1,false)]);  // горизонталь с той же серединой
  const mCross2=new THREE.Mesh(cross2,crossMat); scene.add(mCross2);
  // вывеска над входом + козырёк на двух стойках
  const [cvH,cxH]=cvw(640,96);
  cxH.fillStyle='#10151b'; cxH.fillRect(0,0,640,96);
  cxH.textAlign='center'; cxH.textBaseline='middle';
  // замер в браузере: «ГОРОДСКАЯ БОЛЬНИЦА» 900-го кегля = 579px при 42 — в 512 не влезала
  cxH.font='900 42px Arial';
  cxH.fillStyle='#f2f5f8'; cxH.fillText('ГОРОДСКАЯ БОЛЬНИЦА',320,48);
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(7.4,1.4),
    rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvH),side:THREE.DoubleSide}),'hospitalSign'));
  sign.position.set(X0-0.55,Y+3.9,177); sign.rotation.y=-Math.PI/2; scene.add(sign);   // 0.05 перед стеной: была УТОПЛЕНА в стену (виден огрызок «СКАЯ БОЛ»)
  const canopy=mergeGeos([
    mkBox(3.6,0.16,6.2,X0-1.6,Y+2.9,177,1,1,false),
    CYL(0.09,0.11,2.9,6).clone().translate(X0-3.0,Y+1.45,174.4),
    CYL(0.09,0.11,2.9,6).clone().translate(X0-3.0,Y+1.45,179.6)]);
  const mCan=new THREE.Mesh(canopy,trimMat); mCan.castShadow=true; scene.add(mCan);
  // ФБ89 п.2: больница лежит ПРЯМО в scene (мимо addMerged) — в window.__reflMax не
  // попадала и probe уровня МАКС её не видел («больница так и не отражается»).
  // Регистрация в proxy-подмножество: reflBuild (lvl>=3) добавит клоны.
  (window.__reflMax=window.__reflMax||[]).push(mWalls,mTrim,mRoof,mCross,mCross2,sign,mCan);
  // интерьер: стойка регистратуры и три койки вдоль северной стены. Койки раньше
  // были белыми на белом полу — зал читался ПУСТЫМ (ревью графики): теперь рама
  // стальная, матрас белый, одеяла цветные; пол — палево-зелёный линолеум
  {
    // Волна 4: линолеум зала — та же крашеная штукатурка зелёным tint (было плоское
    // 0x9db8a6). PlaneGeometry UV 0..1 — масштабируем в метры сами (тайл 2 м).
    const flG=new THREE.PlaneGeometry(X1-X0-0.4,Z1-Z0-0.4);
    { const uv=flG.attributes.uv; for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*(X1-X0-0.4)/2,uv.getY(i)*(Z1-Z0-0.4)/2); }
    // ФБ48-6-fix3: НЕ ppwMap.clone() — aTex это TextureLoader().load(), image грузится
    // АСИНХРОННО; клон, снятый сразу после load(), получал image=null и пол рендерился
    // ЧЁРНЫМ (инспекция: floorMap.img=NOIMG, wallMap=512x512 loaded). Свежий aTex от
    // того же data-URI грузится сам — repeat у пола свой (1,1) при UV в метрах/2.
    const flMap=aTex(ATEX.ppwDiff,true); flMap.repeat.set(1,1);
    const flNrm=aTex(ATEX.ppwNor,false); flNrm.repeat.set(1,1);
    const fl2=new THREE.Mesh(flG,
      new THREE.MeshStandardMaterial({color:0x9db8a6,roughness:0.8,map:flMap,normalMap:flNrm,normalScale:new THREE.Vector2(0.5,0.5)}));
    fl2.rotation.x=-Math.PI/2; fl2.position.set((X0+X1)/2,Y+0.03,(Z0+Z1)/2); fl2.receiveShadow=true; scene.add(fl2);
    const winH=[];   // светлые «окна» на южной стене — зал не пещера
    for(const wx of [277.5,283.5,289.5]) winH.push(new THREE.PlaneGeometry(2.6,1.3).translate(wx,Y+4.4,Z0+0.02));   // панель на грани внутренней стороны: стена СНАРУЖИ footprint (168.5..169.0) — Z0+W/2+0.02 вешала панель в 0.27 м от неё в воздухе
    const mwH=new THREE.Mesh(mergeGeos(winH),new THREE.MeshBasicMaterial({color:0xcfe2ee,toneMapped:false})); mwH.castShadow=false; scene.add(mwH);
    // ФБ109-4: потолочные световые планки — как в офисе (officeLightMat js/02: raw basic, тень не
    // даёт). Свет под ними: tile — виртуальные point пула композита (15_tilelight), forward —
    // лампа officeLights[0] (14_main). Низ планок Y+7.05 — под плитой кровли (7.2).
    const lh=[]; for(const lz of [173,181]) lh.push(mkBox(20,0.06,0.6,286,Y+H-0.12,lz,2,2,false));
    const mLh=new THREE.Mesh(mergeGeos(lh),officeLightMat); scene.add(mLh);
  }
  const furn=mergeGeos([
    mkBox(2.6,1.0,0.7,292,Y+0.5,177,1,1,false),                    // стойка
    mkBox(2.8,0.06,0.9,292,Y+1.03,177,1,1,false)]);
  const mFurn=new THREE.Mesh(furn,trimMat); mFurn.receiveShadow=true; scene.add(mFurn);
  // Кардиомонитор на стойке регистратуры (зал респавна после смерти ничего «живого»
  // не имел): экран- canvas 96x64 (POT, как экраны автоматов аллеи) с линией ЭКГ,
  // MeshBasicMaterial toneMapped:false через rawColorMat (образец автоматов аллеи);
  // тусклое аддитивное гало оборудования. Статично, СВЕТОВ не добавлено, коллайдера
  // нет (декор на стойке). Экран смотрит на запад (-x) — в зал/вход, где и медик.
  const [cvE,cxE]=cvw(96,64);
  cxE.fillStyle='#04140a'; cxE.fillRect(0,0,96,64);
  cxE.strokeStyle='#123a20'; cxE.lineWidth=1;   // тусклая сетка
  for(let gx=12;gx<96;gx+=12){ cxE.beginPath(); cxE.moveTo(gx,0); cxE.lineTo(gx,64); cxE.stroke(); }
  for(let gy=12;gy<64;gy+=12){ cxE.beginPath(); cxE.moveTo(0,gy); cxE.lineTo(96,gy); cxE.stroke(); }
  cxE.strokeStyle='#3dff7a'; cxE.lineWidth=2; cxE.lineJoin='round';   // ЭКГ: база + два комплекса QRS
  cxE.beginPath(); cxE.moveTo(0,36);
  for(const q of [18,54]){
    cxE.lineTo(q-6,36); cxE.lineTo(q-3,31); cxE.lineTo(q,36);
    cxE.lineTo(q+3,36); cxE.lineTo(q+5,10); cxE.lineTo(q+8,56); cxE.lineTo(q+11,36);
    cxE.lineTo(q+15,29); cxE.lineTo(q+19,36);
  }
  cxE.lineTo(96,36); cxE.stroke();
  cxE.fillStyle='#3dff7a'; cxE.font='700 10px Arial'; cxE.fillText('72',78,14);   // частота пульса
  const monB=[];
  monB.push(mkBox(0.34,0.26,0.3,291.2,Y+1.19,177,1,1,false));   // корпус на столешнице (верх Y+1.06)
  addMerged(monB,trimMat,false);
  const scrE=new THREE.Mesh(new THREE.PlaneGeometry(0.28,0.2),
    rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvE)}),'hospEcg'));
  scrE.position.set(291.0,Y+1.2,177); scrE.rotation.y=-Math.PI/2; scene.add(scrE);   // лицом в зал (-x)
  const haloE=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0x54ff9a,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.14}));
  haloE.scale.set(1.1,1.1,1); haloE.position.set(290.88,Y+1.2,177); scene.add(haloE);   // тусклое гало
  const frameMat=new THREE.MeshStandardMaterial({color:0x6a7480,roughness:0.5,metalness:0.5});
  const blA=new THREE.MeshStandardMaterial({color:0x4a8a9a,roughness:0.9});
  const blB=new THREE.MeshStandardMaterial({color:0x9a4a6a,roughness:0.9});
  const bedsF=[],bedsM=[],blanks=[[],[]];
  for(const [k,bx2] of [[0,277.5],[1,283.5],[2,289.5]]){
    bedsF.push(mkBox(1.0,0.34,2.2,bx2,Y+0.17,171.6,1,1,false));
    bedsM.push(mkBox(0.88,0.14,2.02,bx2,Y+0.41,171.6,1,1,false));
    blanks[k%2].push(mkBox(0.9,0.05,1.25,bx2,Y+0.51,171.85,1,1,false));
  }
  const mBF=new THREE.Mesh(mergeGeos(bedsF),frameMat); mBF.castShadow=true; scene.add(mBF);
  const mBM=new THREE.Mesh(mergeGeos(bedsM),bedMat); mBM.castShadow=true; mBM.receiveShadow=true; scene.add(mBM);
  const mB0=new THREE.Mesh(mergeGeos(blanks[0]),blA); mB0.castShadow=true; scene.add(mB0);
  const mB1=new THREE.Mesh(mergeGeos(blanks[1]),blB); mB1.castShadow=true; scene.add(mB1);
  // ФБ48-6: ПАЦИЕНТ на средней койке (фидбек «положи в больнице кого-то на койку»):
  // лёжа на спине, голова у северной стенки, лицо (та же альфа-плоскость) смотрит
  // вверх, ноги под одеялом. Декор — коллайдера нет (как у самих коек).
  {
    const bx2=283.5, top=Y+0.48;   // верх матраса
    const skinP=fabMat('skin',CH(SKIN)), gownP=stdMat(0xeef2f5,0.9), hairP=fabMat('hair',CH(HAIRS));
    const pB=[mkBox(0.44,0.09,0.30,bx2,top+0.045,170.75,1,1,false),           // подушка
              mkBox(0.44,0.20,0.66,bx2,top+0.10,171.35,1,1,false),            // торс — больничная рубашка
              mkBox(0.10,0.09,0.50,bx2-0.27,top+0.055,171.45,1,1,false),      // руки вдоль тела
              mkBox(0.10,0.09,0.50,bx2+0.27,top+0.055,171.45,1,1,false)];
    addMerged(pB,gownP,false);
    const ph=new THREE.Mesh(headGeo,skinP); ph.position.set(bx2,top+0.19,170.62); scene.add(ph);
    const phh=new THREE.Mesh(hairGeo,hairP); phh.position.set(bx2,top+0.19,170.62); phh.scale.setScalar(1.04); scene.add(phh);
    const pf=new THREE.Mesh(faceGeo,FACE_MATS[RI(0,FACE_MATS.length-1)]);   // ФБ51: length-1 (пациент) — см. выше
    pf.position.set(bx2,top+0.325,170.62); pf.rotation.x=-Math.PI/2; scene.add(pf);   // лицо ВВЕРХ (текстурный верх — на север, от тела)
    const pbl=new THREE.Mesh(mergeGeos([mkBox(0.88,0.13,1.05,bx2,top+0.065,172.05,1,1,false)]),
      new THREE.MeshStandardMaterial({color:0x7fa8c8,roughness:0.9}));   // одеяло: ноги
    pbl.castShadow=true; scene.add(pbl);
  }
  // ФБ29: «живее» зал и крыльцо. СВЕТОВ НЕ добавлено: панели/постеры эмиссивные
  // (toneMapped:false), мигалка скорой — MeshBasic. Образец idle-педа — медик выше.
  {
    // стойки капельниц (запад от койки) и прикроватные тумбы с флаконом (восток)
    const ivB=[], ivBagB=[], tbB=[], flaskB=[];
    for(const bx2 of [277.5,283.5,289.5]){
      const ix=bx2-0.78;
      ivB.push(CYL(0.03,0.03,1.5,6).translate(ix,Y+0.75,170.9));
      ivB.push(CYL(0.02,0.02,0.42,6).rotateZ(Math.PI/2).translate(ix,Y+1.48,170.9));
      ivB.push(mkBox(0.32,0.04,0.32,ix,Y+0.02,170.9,1,1,false));
      ivBagB.push(mkBox(0.12,0.2,0.05,ix+0.19,Y+1.36,170.9,1,1,false));
      const tx=bx2+0.8;
      tbB.push(mkBox(0.5,0.06,0.5,tx,Y+0.55,171.6,1,1,false));
      for(const [ox,oz] of [[-0.2,-0.2],[0.2,-0.2],[-0.2,0.2],[0.2,0.2]]) tbB.push(mkBox(0.04,0.55,0.04,tx+ox,Y+0.27,171.6+oz,1,1,false));
      flaskB.push(CYL(0.05,0.05,0.16,6).translate(tx+0.12,Y+0.66,171.5));
    }
    addMerged(ivB,frameMat,true); addMerged(tbB,trimMat,true);
    scene.add(new THREE.Mesh(mergeGeos(ivBagB),new THREE.MeshStandardMaterial({color:0xcfe8f2,roughness:0.3,transparent:true,opacity:0.85})));
    scene.add(new THREE.Mesh(mergeGeos(flaskB),new THREE.MeshStandardMaterial({color:0x7ec8e8,emissive:0x7ec8e8,emissiveIntensity:0.35,roughness:0.2})));
    // каталка у восточной стены: рама + матрас + свёрнутое одеяло + колёса
    const gnB=[],gnM=[],gnW=[];
    gnB.push(mkBox(0.7,0.08,1.9,296,Y+0.62,173,1,1,false));
    for(const [ox,oz] of [[-0.28,-0.8],[0.28,-0.8],[-0.28,0.8],[0.28,0.8]]){
      gnB.push(mkBox(0.05,0.6,0.05,296+ox,Y+0.3,173+oz,1,1,false));
      gnW.push(CYL(0.09,0.09,0.05,8).rotateZ(Math.PI/2).translate(296+ox,Y+0.09,173+oz));
    }
    gnM.push(mkBox(0.62,0.1,1.8,296,Y+0.71,173,1,1,false));
    gnM.push(mkBox(0.5,0.08,0.5,296,Y+0.78,172.4,1,1,false));
    addMerged(gnB,frameMat,true); addMerged(gnM,bedMat,true);
    const mWheels=new THREE.Mesh(mergeGeos(gnW),new THREE.MeshStandardMaterial({color:0x14171c,roughness:0.7}));
    mWheels.castShadow=true; scene.add(mWheels);
    // часы на северной стене (циферблат 10:10 — как на башне вокзала, но больничные)
    const [cvC,cxC]=cvw(128,128);
    cxC.fillStyle='#f2f5f8'; cxC.beginPath(); cxC.arc(64,64,60,0,7); cxC.fill();
    cxC.strokeStyle='#20262c'; cxC.lineWidth=4; cxC.stroke(); cxC.lineWidth=3;
    for(let k=0;k<12;k++){ const a=k*Math.PI/6; cxC.beginPath(); cxC.moveTo(64+Math.cos(a)*50,64+Math.sin(a)*50); cxC.lineTo(64+Math.cos(a)*56,64+Math.sin(a)*56); cxC.stroke(); }
    cxC.lineWidth=5; cxC.beginPath(); cxC.moveTo(64,64); cxC.lineTo(64+Math.cos(-2.1)*30,64+Math.sin(-2.1)*30); cxC.stroke();
    cxC.lineWidth=4; cxC.beginPath(); cxC.moveTo(64,64); cxC.lineTo(64+Math.cos(-0.5)*44,64+Math.sin(-0.5)*44); cxC.stroke();
    const mClock=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.9),
      rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvC),transparent:true}),'hospClock'));
    mClock.position.set(286,Y+4.6,169.06); scene.add(mClock);
    // постеры на восточной стене (AUDIT: внутренняя грань 299.0 = X1 — стена СНАРУЖИ footprint 299.0..299.5; было «298.5») + световые панели потолка
    const mkPh=(big,small,accent,z0)=>{ const [c2,x2]=cvw(160,208);
      x2.fillStyle='#eef2f5'; x2.fillRect(0,0,160,208);
      x2.strokeStyle=accent; x2.lineWidth=6; x2.strokeRect(8,8,144,192);
      x2.fillStyle=accent; x2.textAlign='center'; x2.font='900 26px Arial'; x2.fillText(big,80,70);
      x2.font='700 22px Arial'; x2.fillStyle='#303a44'; x2.fillText(small,80,110);
      x2.fillStyle=accent; x2.fillRect(64,140,32,10); x2.fillRect(75,129,10,32);
      const m=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.95),
        rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c2),side:THREE.DoubleSide}),'hospPo'+z0));
      m.position.set(298.98,Y+3.2,z0); m.rotation.y=-Math.PI/2; scene.add(m); };   // AUDIT: было 298.44 — постеры висели в 0.56 м от стены; 298.98 = 0.02 перед гранью 299.0 (прецедент: окна Z0+0.02)
    mkPh('ЗДОРОВЬЕ','БЕРЕГИ','#d0111b',174);
    mkPh('СДАЙ КРОВЬ','СПАСИБО','#2a6ad8',180);
    const panG=[]; for(const px of [279,286,293]) panG.push(new THREE.PlaneGeometry(2.4,1.2).rotateX(Math.PI/2).translate(px,Y+7.14,177));
    const mPan=new THREE.Mesh(mergeGeos(panG),new THREE.MeshBasicMaterial({color:0xeaf6ff,toneMapped:false,side:THREE.DoubleSide}));
    scene.add(mPan);
    // урна + горшки (два внутри у входа, два снаружи вдоль фасада)
    const binM=new THREE.Mesh(CYL(0.26,0.22,0.7,10).translate(290.6,Y+0.35,178.8),trimMat);
    binM.castShadow=true; scene.add(binM);
    const potG=[],folG=[];
    for(const [px,pz] of [[271.6,173.0],[271.6,181.0]]){   // ФБ48-6: растения — только СНАРУЖИ вдоль фасада (внутри у входа «кринж», фидбек); два горшка с листвой убраны
      potG.push(CYL(0.34,0.28,0.42,10).translate(px,Y+0.21,pz));
      folG.push(new THREE.IcosahedronGeometry(0.42,1).translate(px,Y+0.78,pz));
    }
    addMerged(potG,trimMat,true);
    const mFol=new THREE.Mesh(mergeGeos(folG),new THREE.MeshStandardMaterial({color:0x3a7a4a,roughness:0.9}));
    mFol.castShadow=true; scene.add(mFol);
    // лампа под козырьком + тёплое гало (статичное, днём аддитивное тает)
    const panE=new THREE.Mesh(new THREE.PlaneGeometry(1.4,0.6).rotateX(Math.PI/2),
      new THREE.MeshBasicMaterial({color:0xfff2d0,toneMapped:false,side:THREE.DoubleSide}));
    panE.position.set(271.4,Y+2.8,177); scene.add(panE);
    const porSpr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffe9c0,transparent:true,opacity:0.3,blending:THREE.AdditiveBlending,depthWrite:false}));
    porSpr.scale.setScalar(3.2); porSpr.position.set(271.4,Y+2.6,177); scene.add(porSpr);
    // СКОРАЯ у крыльца (вдоль фасада, севернее козырька): кузов+капот, стёкла,
    // бамперы, колёса, красные полосы, надпись на западном боку, мигалка в AMB.bar
    const amB=[mkBox(2.2,2.3,4.0,271.0,Y+1.35,167.6,1,1,false), mkBox(2.2,1.0,0.9,271.0,Y+0.7,170.05,1,1,false)];
    const amGg=[mkBox(1.9,0.6,0.06,271.0,Y+1.95,169.63,1,1,false)];
    const amDg=[mkBox(2.24,0.35,0.18,271.0,Y+0.35,170.55,1,1,false), mkBox(2.24,0.35,0.18,271.0,Y+0.35,165.55,1,1,false)];
    const amWg=[]; for(const [wx,wz] of [[270.0,166.5],[272.0,166.5],[270.0,169.3],[272.0,169.3]])
      amWg.push(CYL(0.32,0.32,0.16,10).rotateZ(Math.PI/2).translate(wx,Y+0.32,wz));
    addMerged(amB,new THREE.MeshStandardMaterial({color:0xf2f5f8,roughness:0.4}),true);
    addMerged(amGg,new THREE.MeshStandardMaterial({color:0x1a2a33,roughness:0.15,metalness:0.4}),false);
    addMerged(amDg,new THREE.MeshStandardMaterial({color:0x22262c,roughness:0.6}),true);
    const mAmW=new THREE.Mesh(mergeGeos(amWg),new THREE.MeshStandardMaterial({color:0x14171c,roughness:0.7}));
    mAmW.castShadow=true; scene.add(mAmW);
    const mSt=new THREE.Mesh(mergeGeos([mkBox(0.05,0.4,3.8,269.88,Y+1.15,167.6,1,1,false),
      mkBox(0.05,0.4,3.8,272.12,Y+1.15,167.6,1,1,false)]),crossMat);
    scene.add(mSt);
    const [cvA,cxA]=cvw(512,128);
    cxA.fillStyle='#f2f5f8'; cxA.fillRect(0,0,512,128);
    cxA.fillStyle='#d0111b'; cxA.fillRect(14,59,32,10); cxA.fillRect(25,48,10,32);
    cxA.textAlign='left'; cxA.textBaseline='middle'; cxA.font='900 46px Arial'; cxA.fillText('СКОРАЯ ПОМОЩЬ',60,66);
    const mAmS=new THREE.Mesh(new THREE.PlaneGeometry(3.4,0.85),
      rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvA),side:THREE.DoubleSide}),'ambSgn'));
    mAmS.position.set(269.84,Y+1.5,167.6); mAmS.rotation.y=-Math.PI/2; scene.add(mAmS);
    const barR=new THREE.Mesh(mkBox(0.55,0.18,0.32,270.7,Y+2.59,167.6,1,1,false),new THREE.MeshBasicMaterial({color:0xff2020,toneMapped:false}));
    const barB=new THREE.Mesh(mkBox(0.55,0.18,0.32,271.3,Y+2.59,167.6,1,1,false),new THREE.MeshBasicMaterial({color:0x2050ff,toneMapped:false}));
    scene.add(barR); scene.add(barB); AMB.bar=[barR,barB];
    colliderRects.push({x0:269.7,z0:165.4,x1:272.3,z1:170.6,h:Y+2.6});
    // пациенты: ожидающий у регистратуры и посетитель у койки (idle, без ИИ)
    for(const [px,pz,ry] of [[291.5,176.0,0],[283.5,173.8,Math.PI]]){
      const {g,parts}=makeHuman(true); scene.add(g);
      const jm=stdMat(CH([0x8a6a4a,0x4a6a8a,0x6a8a5a]),0.85);
      const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=jm;
      g.position.set(px,PLAT_H,pz); g.rotation.y=ry;
      peds.push({g,parts,x0:px,x1:px,z0:pz,z1:pz,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:true});
    }
  }
})();

// ============================================================
// НЕОНОВАЯ АЛЛЕЯ «КИССИНТЕН» (квартал 3,4): узкий каньон между двумя слэбами.
// Рукотворная планировка (фидбек: ручная работа добавляет интереса), наполнение —
// вывески/гирлянды/арки. Свет НЕ добавляется: пятна на асфальте — аддитивные
// плоскости, вывески — toneMapped:false. Две вывески мигают кадрами (visible).
// ============================================================
let alleyBlink1=null, alleyBlink2=null;
// СВОЙ ДОМ (участок (0,7), фидбек «2 да (только свой дом с гаражом)»):
// владение, припаркованная «своя» тачка (переживает смерть/арест/загрузку),
// ворота гаража. Покупка/сон/ворота — homeInteract (в E-цепи), возврат тачки —
// homeReturnCar из dieByCops (смерть И арест) и из applySave.
const HOME={owned:false,gx:30.2,gz:384,car:null,doorOpen:false,doorT:0,doorPanel:null,col:null,signSale:null,signOwn:null,
  btns:[[33.0,381.75],[32.5,385.9]]};   // кнопки ворот: снаружи (южный пилон) / внутри (северный)
function inHomeGarage(x,z){ return Math.abs(x-HOME.gx)<2.7&&Math.abs(z-HOME.gz)<2.7; }
function homeGarageNear(x,z,r){ return Math.hypot(x-33.4,z-HOME.gz)<r; }   // расстояние до ворот гаража (снаружи)
function homeReturnCar(){   // своя тачка пережила смерть/арест/перезагрузку — ждёт в боксе
  const c=HOME.car;
  if(!c) return;
  if(c.dead){ HOME.car=null; return; }
  c.g.position.set(HOME.gx,0,HOME.gz); c.g.rotation.set(0,Math.PI/2,0); c.yv=Math.PI/2;
  c.player=true; c.spd=0; c.spd0=Math.max(c.spd0||8,6); c.vx=0; c.vz=0; c.vf=0; c.vl=0;
  c.knockT=0; c.turn=null; c.horiz=false; c.line=HOME.gx; c.t=HOME.gz; c.dirIdx=1; c.lane=0;
  MYCAR=c;   // своя тачка ждёт дома — маркер на картах туда
}
// ============================================================
// УЧАСТОК «СВОЙ ДОМ С ГАРАЖОМ» (0,7): газон-плита стоит в 02 (isHome-ветка).
// Домик 7x6 (дверь на юг, кровать — сон до утра hp 100), гараж-бокс с
// воротами на восток (E — открыть/закрыть, авто-закрытие), забор с проездом
// (381.2..386.8) и калиткой (x 14..20). Табличка «ПРОДАЁТСЯ $4000» -> «ДОМ».
// Крыша/гараж/забор — ЛОКАЛЬНЫЕ бакеты (cottageRoofA/т.п. слиты в 02 — урок).
// ============================================================
(function buildHome(){
  const Y=PLAT_H, X0=7, X1=45, Z0=371, Z1=409, HX=18, HZ2=383.5, GX=30.2, GZ=384;
  const wallB=[], fenceB=[], roofB=[];
  // --- забор (2 доски + столбики), коллайдеры с проёмами
  function fence(x,z,len,horiz){
    fenceB.push(mkBox(horiz?len:0.1,0.09,horiz?0.1:len,x,Y+0.55,z,1,1,false));
    fenceB.push(mkBox(horiz?len:0.1,0.09,horiz?0.1:len,x,Y+0.85,z,1,1,false));
    const n=Math.max(1,Math.round(len/2.1));
    for(let k=0;k<=n;k++){ const px2=horiz?x-len/2+k*(len/n):x, pz2=horiz?z:z-len/2+k*(len/n);
      fenceB.push(mkBox(horiz?0.12:0.14,1.05,horiz?0.14:0.12,px2,Y+0.52,pz2,1,1,false)); }
  }
  fence((X0+3+X1-2)/2,Z0+1,X1-2-(X0+3),true);      // север
  fence((X0+3+X0+14)/2,Z1-1,X0+14-(X0+3),true);    // юг до калитки
  fence((X0+20+X1-2)/2,Z1-1,X1-2-(X0+20),true);    // юг после калитки
  fence(X0+1,(Z0+1+Z1-1)/2,Z1-1-(Z0+1),false);     // запад
  fence(X1-1,(Z0+1+381.2)/2,381.2-(Z0+1),false);   // восток до проезда
  fence(X1-1,(386.8+Z1-1)/2,Z1-1-386.8,false);     // восток после проезда
  // коллайдер забора на 0.3 м выше визуала (стойки 1.05): старый h=Y+1.05 давал порог
  // перелёта Y+0.75=0.91 — бегущий прыжок с газона (апекс 0.16+0.94=1.10) перелетал забор
  // с клиппингом ног и побегом из двора (проба probe_walk3). Порог Y+1.05=1.21 выше апекса.
  colliderRects.push({x0:X0+2.9,z0:Z0+0.9,x1:X1-1.9,z1:Z0+1.1,h:Y+1.35});
  colliderRects.push({x0:X0+2.9,z0:Z1-1.1,x1:X0+14.1,z1:Z1-0.9,h:Y+1.35});
  colliderRects.push({x0:X0+19.9,z0:Z1-1.1,x1:X1-1.9,z1:Z1-0.9,h:Y+1.35});
  colliderRects.push({x0:X0+0.9,z0:Z0+0.9,x1:X0+1.1,z1:Z1-0.9,h:Y+1.35});
  colliderRects.push({x0:X1-1.1,z0:Z0+0.9,x1:X1-0.9,z1:381.2,h:Y+1.35});
  colliderRects.push({x0:X1-1.1,z0:386.8,x1:X1-0.9,z1:Z1-0.9,h:Y+1.35});
  // --- домик 7x6: дверь на юг (проём x 17.45..18.55), кровать + стол, двускатная крыша
  wallB.push(mkBox(7,3.1,0.35,HX,Y+1.55,380.65,1,1,false));
  wallB.push(mkBox(2.95,3.1,0.35,15.975,Y+1.55,386.35,1,1,false));
  wallB.push(mkBox(2.95,3.1,0.35,20.025,Y+1.55,386.35,1,1,false));
  wallB.push(mkBox(0.35,3.1,6,14.675,Y+1.55,HZ2,1,1,false));
  wallB.push(mkBox(0.35,3.1,6,21.325,Y+1.55,HZ2,1,1,false));
  wallB.push(mkBox(1.2,0.5,2.1,16.2,Y+0.25,383.2,1,1,false));   // кровать
  wallB.push(mkBox(1.0,0.75,0.9,20.4,Y+0.375,382.6,1,1,false)); // стол
  colliderRects.push({x0:14.5,z0:380.5,x1:21.5,z1:380.85,h:Y+3.1});
  colliderRects.push({x0:14.5,z0:386.15,x1:17.45,z1:386.5,h:Y+3.1});
  colliderRects.push({x0:18.55,z0:386.15,x1:21.5,z1:386.5,h:Y+3.1});
  colliderRects.push({x0:14.5,z0:380.5,x1:14.85,z1:386.5,h:Y+3.1});
  colliderRects.push({x0:21.15,z0:380.5,x1:21.5,z1:386.5,h:Y+3.1});
  colliderRects.push({x0:15.5,z0:382.1,x1:16.9,z1:384.3,h:Y+0.6});   // кровать
  colliderRects.push({x0:19.9,z0:382.1,x1:20.9,z1:383.1,h:Y+0.75});  // стол
  // ПОТОЛОК изнутри (фидбек «изнутри нет крыши»): gableGeo односторонний
  // (скаты и фронтоны смотрят наружу) — изнутри дома скат вырезается бэкфейсом,
  // вместо потолка небо. Плита в wallB (plaster), верх Y+3.08: НЕ вровень с
  // верхом стен (3.1) и с плитой кровли гаража (2.74) — копланарные грани
  // одного бакета = z-fight (урок FB-9). Ходьба по крыше остаётся на floorRect.
  wallB.push(mkBox(6.5,0.12,5.6,HX,Y+3.02,HZ2,1,1,false));
  // притолока над дверью: проём был во всю высоту стены — изнутри сквозь него
  // виднелось небо. Низ 2.2 (проход 2.04 м), верх 3.06 — тоже не вровень ни с чем.
  wallB.push(mkBox(1.5,0.86,0.35,18,Y+2.63,386.35,1,1,false));
  colliderRects.push({x0:17.45,z0:386.15,x1:18.55,z1:386.5,h:Y+3.1,hy:Y+2.2});
  roofB.push(gableGeo(6.6,7.6,1.9).rotateY(Math.PI/2).translate(HX,Y+3.1,HZ2));
  floorRects.push({x0:14.5,z0:380.5,x1:21.5,z1:386.5,h:Y+5.0, g:{ax:'z',c:383.5,y0:Y+3.1,y1:Y+5.0,hw:3.0}});   // ФБ50-5: крыша дома — скат от карниза (Y+3.1) к гребню (Y+5.0, конёк вдоль x после rotateY), а не плоскость
  drawBuild.push([14.5,380.5,7,6]);
  // --- гараж-бокс 5.4x5.4, ворота на восток (проём 3.4, h 2.3), плоская крыша
  wallB.push(mkBox(5.4,2.6,0.3,GX,Y+1.3,381.45,1,1,false));
  wallB.push(mkBox(5.4,2.6,0.3,GX,Y+1.3,386.55,1,1,false));
  wallB.push(mkBox(0.3,2.6,5.4,27.65,Y+1.3,GZ,1,1,false));
  wallB.push(mkBox(0.3,2.6,0.9,32.75,Y+1.3,381.75,1,1,false));
  wallB.push(mkBox(0.3,2.6,0.9,32.75,Y+1.3,386.25,1,1,false));
  wallB.push(mkBox(0.3,0.3,3.4,32.75,Y+2.45,GZ,1,1,false));   // перемычка над воротами
  colliderRects.push({x0:27.5,z0:381.3,x1:32.9,z1:381.6,h:Y+2.6});
  colliderRects.push({x0:27.5,z0:386.4,x1:32.9,z1:386.7,h:Y+2.6});
  colliderRects.push({x0:27.5,z0:381.3,x1:27.8,z1:386.7,h:Y+2.6});
  colliderRects.push({x0:32.6,z0:381.3,x1:32.9,z1:382.3,h:Y+2.6});
  colliderRects.push({x0:32.6,z0:385.7,x1:32.9,z1:386.7,h:Y+2.6});
  HOME.col={x0:32.6,z0:382.3,x1:32.9,z1:385.7,h:Y+2.3};
  colliderRects.push(HOME.col);
  wallB.push(mkBox(5.7,0.14,5.7,GX,Y+2.67,GZ,1,1,false));     // плита кровли гаража
  floorRects.push({x0:27.5,z0:381.3,x1:32.9,z1:386.7,h:Y+2.74});
  drawBuild.push([27.5,381.3,5.4,5.4]);
  // ворота — ОТДЕЛЬНЫЙ меш (едут вверх по HOME.doorT, 14_main updateHome)
  HOME.doorPanel=new THREE.Mesh(new THREE.BoxGeometry(0.14,2.3,3.3),walkMat);
  HOME.doorPanel.position.set(32.75,Y+1.15,GZ); scene.add(HOME.doorPanel);
  // --- таблички у ворот: «ПРОДАЁТСЯ» (видна до покупки) / «ДОМ» (после)
  // --- табличка (фидбек «надпись корявая»): канвас 512x128 (POT — 640x128
  // resizing THREE молча мылит текст), кегль автоподгоном по measureText
  // (урок «ГОРОДСКАЯ БОЛЬНИЦА»: 900-я кириллица ~0.62em/символ — старые
  // 256x64/34px резали «ДОМ · ЧАСТНАЯ СОБСТВЕННОСТЬ» (~620px) с обеих сторон).
  // «А · Б» -> две строки (крупно/мельче). Планка висела в воздухе над проездом
  // — два столбика-опоры в fenceB (без коллайдеров, как столбы забора).
  function signTex(txt,col2){ const [cv2,cx2]=cvw(512,128); cx2.fillStyle='#0a0c10'; cx2.fillRect(0,0,512,128);
    cx2.textAlign='center'; cx2.textBaseline='middle';
    const fit=(t,fs)=>{ cx2.font='900 '+fs+'px Arial'; const w=cx2.measureText(t).width;
      return w>456?Math.max(18,Math.floor(fs*456/w)):fs; };
    cx2.fillStyle=col2;
    const parts=txt.split(' · ');
    if(parts.length===2){ const f1=fit(parts[0],58), f2=fit(parts[1],32);
      cx2.font='900 '+f1+'px Arial'; cx2.fillText(parts[0],256,44);
      cx2.font='900 '+f2+'px Arial'; cx2.fillText(parts[1],256,94); }
    else { const f1=fit(txt,54); cx2.font='900 '+f1+'px Arial'; cx2.fillText(txt,256,64); }
    return new THREE.CanvasTexture(cv2); }
  function sign(txt,col2,vis){ const m=new THREE.Mesh(new THREE.PlaneGeometry(2.6,0.65),
    rawColorMat(new THREE.MeshBasicMaterial({map:signTex(txt,col2),side:THREE.DoubleSide}),'homeSign'+txt));
    m.position.set(34.4,Y+1.72,GZ); m.rotation.y=Math.PI/2; m.visible=vis; scene.add(m);
    (window.__reflExtra=window.__reflExtra||[]).push(m);   // FB87
    return m; }
  HOME.signSale=sign('ПРОДАЁТСЯ $4000','#ffd24a',true);
  HOME.signOwn=sign('ДОМ · ЧАСТНАЯ СОБСТВЕННОСТЬ','#3ae0ff',false);
  for(const sz of [382.75,385.25]) fenceB.push(mkBox(0.14,1.6,0.14,34.4,Y+0.8,sz,1,1,false));
  // --- КНОПКИ ВОРОТ (фидбек «гараж после парковки не закрыть»): авто-закрытие
  // молчит, пока в боксе стоит своя тачка, а E-зона ворот умела только открыть.
  // Тумблер на восточной грани южного пилона (снаружи) и на западной грани
  // северного (внутри). Своя пара мини-бакетов: тёмное тело + красная LED-шляпка
  // (MeshBasic toneMapped:false — видна ночью, светов не добавляет).
  const btnB=[], btnLedB=[];
  const garageBtn=(fx,cz,face)=>{   // fx: грань пилона по x, face: +1 наружу / -1 внутрь
    btnB.push(mkBox(0.12,0.3,0.22,fx+face*0.1,Y+1.35,cz,1,1,false));
    btnLedB.push(mkBox(0.05,0.14,0.1,fx+face*0.19,Y+1.35,cz,1,1,false));
  };
  garageBtn(32.9,381.75,1);   // снаружи
  garageBtn(32.6,385.9,-1);   // изнутри
  // --- PORCH-свет над дверью: эмиссивный бокс на грани притолка (яркость по glE —
  // механизм dachaGlow, 14_main:128, там ничего не меняем) + аддитивный glow-спрайт
  // на glowT (opacity по glE — в updateHome). Ничего не перекрывает: висит на стене
  // над проёмом (проезд двери ниже hy Y+2.2), далеко от проезда ворот (z 381.2..386.8)
  // и калитки (x 21..27 у южного забора).
  const porchMat=new THREE.MeshStandardMaterial({color:0x35322c,roughness:0.6,emissive:0xffd9a0,emissiveIntensity:0});
  dachaGlow.push(porchMat);
  scene.add(new THREE.Mesh(mkBox(0.16,0.2,0.1,18,Y+2.63,386.585,1,1,false),porchMat));
  HOME.porchSpr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffd9a0,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,opacity:0}));
  HOME.porchSpr.scale.set(0.9,0.9,1); HOME.porchSpr.position.set(18,Y+2.63,386.78);
  HOME.porchSpr.visible=false; scene.add(HOME.porchSpr);
  // --- Почтовый ящик (у калитки, восточнее её проёма) + клумба (вдоль дорожки
  // к крыльцу): деревяшки в ЛОКАЛЬНЫЙ бакет homeDecoB + addMerged (по образцу
  // fenceB — тот же trunkMat), кустики в homeBushB на leafBMat (образец клумб
  // аллеи). Коллайдеров нет — как у столбиков забора/таблички. Проверено: ящик
  // (28.3,406.9) восточнее проёма калитки (21..27) и южнее гаража; клумба
  // (21.8,390.8) в 1.9 м в стороне от дорожки калитка->дверь; проезд ворот
  // (x 32.9..44 при z=384) и калитка не тронуты.
  const homeDecoB=[];
  homeDecoB.push(mkBox(0.09,0.85,0.09,28.3,Y+0.425,406.9,1,1,false));    // столбик ящика
  homeDecoB.push(mkBox(0.42,0.3,0.32,28.3,Y+1.0,406.9,1,1,false));       // ящик на столбике
  homeDecoB.push(mkBox(1.6,0.32,0.9,21.8,Y+0.16,390.8,1,1,false));       // клумба-ящик
  addMerged(homeDecoB,trunkMat,false);
  const homeBushB=[];
  for(const [bx3,bz3,br3] of [[21.35,390.62,0.3],[21.8,390.98,0.36],[22.28,390.68,0.28]]){
    const bush=new THREE.IcosahedronGeometry(br3,0); bush.translate(bx3,Y+0.5,bz3); homeBushB.push(bush);
  }
  addMerged(homeBushB,leafBMat,true);
  const hwM=aTex(ATEX.wpDiff,true), hwN=aTex(ATEX.wpNor,false), hwR=aTex(ATEX.wpRough,false);   // волна 7: крашеные доски своего дома (mkBox world-UV — тайл 1 м)
  const homeWallMat=new THREE.MeshStandardMaterial({color:new THREE.Color(2.8,3.4,4.4),roughness:0.9,map:hwM,normalMap:hwN,roughnessMap:hwR,normalScale:new THREE.Vector2(0.6,0.6)});
  scene.add(new THREE.Mesh(mergeGeos(wallB),homeWallMat));
  scene.add(new THREE.Mesh(mergeGeos(fenceB),homeWallMat));   // волна 7: забор дома — крашеное дерево вместо коры trunkMat
  addMerged(roofB,new THREE.MeshStandardMaterial({color:0x93452f,roughness:0.95,flatShading:true}),true);
  addMerged(btnB,new THREE.MeshStandardMaterial({color:0x23262e,roughness:0.6}),false);
  addMerged(btnLedB,rawColorMat(new THREE.MeshBasicMaterial({color:0xff4030,toneMapped:false}),'homeBtnLed'),false);
})();

// --- интеракции дома (E-цепь) ---
function homeInteract(){
  const p=playerState;
  // кнопки ворот: ЧИСТЫЙ тумблер (открыть И закрыть). Ветка ПЕРВАЯ — её точки
  // (пилоны) попадают и в широкую E-зону ворот, которая при открытом состоянии
  // ничего не делала: с припаркованной тачкой ворота были не закрываемы вовсе.
  for(const [bx2,bz2] of HOME.btns){
    if(Math.hypot(p.x-bx2,p.z-bz2)<1.5&&p.y<PLAT_H+2.4){
      if(!HOME.owned){ showMsg('ЧАСТНЫЙ ГАРАЖ — ДОМ ПОКА ЧУЖОЙ',2); return true; }
      HOME.doorOpen=!HOME.doorOpen;   // col.open ставит порог doorT в updateHome (ниже)
      showMsg(HOME.doorOpen?'ВОРОТА ОТКРЫТЫ':'ВОРОТА ЗАКРЫТЫ',2); return true;
    }
  }
  if(HOME.owned&&Math.hypot(p.x-16.2,p.z-383.2)<1.9&&p.y<PLAT_H+2.8){   // кровать
    if(STORY.on){ showMsg('ДО СНА — ДЕЛО. СЮЖЕТ ЖДЁТ',2.5); return true; }
    // фидбек «время не проматывается — сделай на 8 ч вперёд»: было «на 6:29» (днём часы шли НАЗАД)
    startTime-=DAY_SECONDS*1000/3; hp=100; updateHpHUD();   // сутки/3 = 8 часов вперёд
    showMsg('ВЫСПАЛСЯ · +8 ЧАСОВ · HP 100',3); return true;
  }
  if(!HOME.owned&&Math.hypot(p.x-34.4,p.z-HOME.gz)<3.2){                // табличка
    if(money<4000){ showMsg('ДОМ $4000 — НЕ ХВАТАЕТ',2.5); return true; }
    money-=4000; updateMoneyHUD(); HOME.owned=true; homeOwnedVisual(); buySound();
    showMsg('ДОМ ВАШ! СОН — E У КРОВАТИ, ГАРАЖ — E У ВОРОТ',4); return true;
  }
  if(HOME.owned&&Math.abs(p.x-31.8)<3.6&&Math.abs(p.z-HOME.gz)<3.4&&p.y<PLAT_H+2.6&&!HOME.doorOpen){
    HOME.doorOpen=true; showMsg('ВОРОТА ОТКРЫТЫ',2); return true;   // col.open — порог doorT в updateHome
  }
  if(!HOME.owned&&Math.abs(p.x-31.8)<3.6&&Math.abs(p.z-HOME.gz)<3.4&&p.y<PLAT_H+2.6){
    showMsg('ЧАСТНЫЙ ГАРАЖ — ДОМ ПОКА ЧУЖОЙ (ТАБЛИЧКА У ВОРОТ)',2.5); return true;
  }
  return false;
}
function homeOwnedVisual(){
  if(HOME.signSale) HOME.signSale.visible=false;
  if(HOME.signOwn) HOME.signOwn.visible=true;
}
function updateHome(dt,now){
  // Porch-свет: спрайт не покрыт механизмом dachaGlow (тот крутит только
  // emissiveIntensity, 14_main:128) — opacity по glE пересчитываем здесь из
  // uniform неба (та же формула, что glE в frame; uniform-значения поставлены выше
  // по кадру). Днём opacity падает в ноль — прячем (дневной гейт аддитивных).
  if(HOME.porchSpr){
    const glE=CL(1-skyMat.uniforms.dayAmt.value+skyMat.uniforms.sunsetAmt.value*0.25,0,1);
    HOME.porchSpr.material.opacity=glE*0.4;
    HOME.porchSpr.visible=HOME.porchSpr.material.opacity>0.02;
  }
  if(!HOME.owned||!HOME.doorPanel) return;
  // фидбек «гараж автозакрывается, хер заедешь»: ворота закрывались, как только игрок отходил
  // на 8 м (то есть сразу — пока идёшь к тачке), а из машины не открывались вовсе.
  // Теперь: подъезд на машине/байке открывает ворота сам; закрываются — только когда игрок
  // (пешком или в машине) дальше 16 м, у бокса никого и ворота простояли открытыми ≥6 с.
  if(HOME.doorOpen!==HOME._wasOpen){ HOME._wasOpen=HOME.doorOpen; if(HOME.doorOpen) HOME.openedAt=now; else HOME.closedAt=now; }
  if(!HOME.doorOpen){
    const v=(driving&&driving.type!=='heli')?driving:null;
    if(v&&homeGarageNear(v.g.position.x,v.g.position.z,13)&&now-(HOME.closedAt||0)>1200){ HOME.doorOpen=true; showMsg('ВОРОТА ОТКРЫТЫ',1.5); }   // col.open — порог doorT в updateHome
  }
  const tgt=HOME.doorOpen?1:0;
  if(HOME.doorT!==tgt){ HOME.doorT=CL(HOME.doorT+(tgt?1:-1)*dt*1.7,0,1);
    HOME.doorPanel.position.y=PLAT_H+1.15+HOME.doorT*2.1; }
  // col.open — по порогу НИЗА панели (паттерн doorAmt>0.55 у дверей ELEV, значение
  // физическое): низ = PLAT_H+doorT*2.1; при doorT>0.83 он выше 1.9 м — под панелью
  // проходит человек. До фикса col.open дёргался мгновенно за doorOpen: при открытии
  // игрок клиппировал сквозь ещё низкую панель, при ручном закрытии коллайдер оставался
  // открытым (проба probe_walk5). Теперь это ЕДИНСТВЕННЫЙ источник col.open — updateHome
  // исполняется каждым кадром после E-цепочки и перетирает разовые присваивания.
  HOME.col.open=HOME.doorT>0.83;
  if(HOME.doorOpen&&HOME.doorT>0.95&&now-(HOME.openedAt||0)>6000){
    const occ=nearestCar(HOME.gx,HOME.gz,4.4);
    const px=driving?driving.g.position.x:playerState.x, pz=driving?driving.g.position.z:playerState.z;
    if(!occ&&!homeGarageNear(px,pz,16)){ HOME.doorOpen=false; }   // col закроется порогом doorT (ниже)
  }
}

// ФБ28: КПП станции «ЮЖНАЯ» — состояние ворот/шлагбаума/калитки и маяка будки.
// Заполняется stationFence (lmBuild) при загрузке; анимирует updateStGuard (frame,
// вызов рядом с updateHome в 14_main): ворота гистерезис 12/15 м, калитка 5/7 м,
// коллайдеры проёмов переключаются полем .open (паттерн HOME.col).
let STG=null;
function updateStGuard(dt,now){
  if(!STG) return;
  const px=driving?driving.g.position.x:playerState.x, pz=driving?driving.g.position.z:playerState.z;
  const dg=Math.hypot(px-336,pz-512.6);
  if(dg<12) STG.wantG=1; else if(dg>15) STG.wantG=0;
  STG.openK=LP(STG.openK,STG.wantG,CL(dt*2.2,0,1));
  STG.pivW.rotation.y=1.5*STG.openK; STG.pivE.rotation.y=-1.5*STG.openK;
  STG.armPiv.rotation.z=-1.35*STG.openK;   // стрела шлагбаума поднимается ВМЕСТЕ с воротами
  STG.colG.open=STG.openK>0.4; STG.colA.open=STG.openK>0.25;
  const dk=Math.hypot(px-323.9,pz-512.6);
  if(dk<5) STG.wantK=1; else if(dk>7) STG.wantK=0;
  STG.kalK=LP(STG.kalK,STG.wantK,CL(dt*2.6,0,1));
  STG.pivKal.rotation.y=1.8*STG.kalK;
  STG.colKal.open=STG.kalK>0.4;
  // ночь: тёплый свет в ленточных окнах будки + пульс маяка (формула glE как у
  // porch-спрайта updateHome: dayAmt/sunsetAmt из uniform неба)
  const glE=CL(1-skyMat.uniforms.dayAmt.value+skyMat.uniforms.sunsetAmt.value*0.25,0,1);
  STG.glassMat.emissiveIntensity=glE*0.55;
  STG.beaconSpr.material.opacity=(0.2+0.34*(0.5+0.5*Math.sin(now*0.006)))*CL(glE*2.2,0.3,1);
}

// состояние мини-игры «ГРУША» (БАР... нет — БОКС-клуб, западный зал): качание,
// раунды, попадания. Живёт тут же, у груши в зале (фидбек «4 да»).
const PEAR={on:false,phase:R(0,6),amp:0.05,lastPh:-1,swings:0,hits:0,need:6,cdUntil:0,pivot:null,kick:0,hitThis:false};
(function buildAlley(){
  const AX0=166, AX1=198, AZ0=218, AZ1=250;   // слэбы: запад 166-179, восток 185-198, каньон 6 м
  const Y=PLAT_H, WH=3.5;                      // 1-е этажи — НАСТОЯЩИЕ помещения (фидбек «за фасадами ничего»)
  const bandM=new THREE.MeshStandardMaterial({color:0x1a2026,roughness:0.75});
  const FX=179.34, EX=184.66;                  // лица стен в каньоне (вывески — чуть ПЕРЕД стеной)
  const HALL_W0=170.9, HALL_W1=178.7, HALL_E0=185.3, HALL_E1=193.1, HZ0=219.2, HZ1=248.8;
  const VEN=[   // три зала на сторону: [z0,z1,дверь,окно0,окно1]
    [HZ0,229.5,224.5,225.9,229.1],
    [229.5,239.5,234.5,236.2,239.1],
    [239.5,HZ1,244.3,245.9,248.4]
  ];
  // Слэб как у makeBuilding, но полый внизу: задняя масса (на всю высоту) +
  // верхние этажи над залом; фактура — общий пул facadeMats (тайл 7.2×14.4)
  const roofTopW=Y+RI(4,8)*3.6+0.12, roofTopE=Y+RI(4,8)*3.6+0.12;
  const slabW=[], slabE=[];
  const roofAlleyB=[];   // ЛОКАЛЬНЫЙ бакет крыш: parapetBucket слит в 02_map ДО аллеи — пуши туда ТЕРЯЛИСЬ (урок leafB/bushB)
  function slabPart(arr,x0,x1,z0,z1,y0,y1){
    const g=mkBox(x1-x0,y1-y0,z1-z0,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,7.2,14.4,true); uvShift(g); arr.push(g);
  }
  slabPart(slabW,AX0,HALL_W0,AZ0,AZ1,Y,roofTopW);
  slabPart(slabW,HALL_W0,179.3,AZ0,AZ1,Y+WH+0.3,roofTopW);   // ровно над залом: перекрытие задней массы давало z-файт («окна мерцают, окна на крыше»)
  addMerged(slabW,facadeMats[RI(0,3)],true);
  slabPart(slabE,HALL_E1,AX1,AZ0,AZ1,Y,roofTopE);
  slabPart(slabE,184.7,HALL_E1,AZ0,AZ1,Y+WH+0.3,roofTopE);   // зеркально: 184.7..193.1, без наложения на массу 193.1..AX1
  addMerged(slabE,facadeMats[RI(0,3)],true);
  for(const [rt,x0,x1] of [[roofTopW,AX0,179.3],[roofTopE,184.7,AX1]]){
    roofAlleyB.push(mkBox(x1-x0+0.2,1.0,0.45,(x0+x1)/2,rt+0.5,AZ0-0.22,3.6,3.6,false));
    roofAlleyB.push(mkBox(x1-x0+0.2,1.0,0.45,(x0+x1)/2,rt+0.5,AZ1+0.22,3.6,3.6,false));
    roofAlleyB.push(mkBox(0.45,1.0,AZ1-AZ0,x0-0.22,rt+0.5,(AZ0+AZ1)/2,3.6,3.6,false));
    roofAlleyB.push(mkBox(0.45,1.0,AZ1-AZ0,x1+0.22,rt+0.5,(AZ0+AZ1)/2,3.6,3.6,false));
    roofAlleyB.push(mkBox(x1-x0+0.24,0.12,AZ1-AZ0+0.24,(x0+x1)/2,rt+0.06,(AZ0+AZ1)/2,3.6,3.6,false));   // плита кровли закрывает фасадный верх
    floorRects.push({x0:x0,z0:AZ0,x1:x1,z1:AZ1,h:rt});
    drawBuild.push([x0,AZ0,x1-x0,AZ1-AZ0]);
  }
  addMerged(roofAlleyB,roofMat,true);
  const westRoof=roofTopW, eastRoof=roofTopE;
  colliderRects.push({x0:AX0,z0:AZ0,x1:HALL_W0,z1:AZ1,h:roofTopW});
  colliderRects.push({x0:HALL_E1,z0:AZ0,x1:AX1,z1:AZ1,h:roofTopE});
  colliderRects.push({x0:AX0,z0:AZ0,x1:179.3,z1:AZ1,h:roofTopW,hy:Y+WH+0.3});
  colliderRects.push({x0:184.7,z0:AZ0,x1:AX1,z1:AZ1,h:roofTopE,hy:Y+WH+0.3});
  // ---- передние стены залов: простенки/перемычки/подоконные тумбы + проёмы ----
  const wallW=[], wallE=[];
  function frontWall(arr,wx,wx1){
    const cx=(wx+wx1)/2;
    for(const [vz0,vz1,zd,w0,w1] of VEN){
      const seg=(a,b2,y0,y1)=>{ if(b2-a>0.05) arr.push(mkBox(0.6,y1-y0,b2-a,cx,Y+(y0+y1)/2,(a+b2)/2,1,1,false)); };
      seg(vz0,zd-1.0,0,WH);  seg(zd-1.0,zd+1.0,2.5,WH);  seg(zd+1.0,w0,0,WH);
      seg(w0,w1,0,0.75);     seg(w0,w1,2.9,WH);          seg(w1,vz1,0,WH);
      colliderRects.push({x0:wx,z0:vz0,x1:wx1,z1:zd-1.0,h:Y+WH});
      colliderRects.push({x0:wx,z0:zd-1.0,x1:wx1,z1:zd+1.0,h:Y+WH,hy:Y+2.5});
      colliderRects.push({x0:wx,z0:zd+1.0,x1:wx1,z1:w0,h:Y+WH});
      colliderRects.push({x0:wx,z0:w0,x1:wx1,z1:w1,h:Y+0.75});        // тумба: в окно — только прыжком
      colliderRects.push({x0:wx,z0:w0,x1:wx1,z1:w1,h:Y+WH,hy:Y+2.9});
    }
    arr.push(mkBox(0.6,WH,HZ0-AZ0,cx,Y+WH/2,(AZ0+HZ0)/2,1,1,false));
    arr.push(mkBox(0.6,WH,AZ1-HZ1,cx,Y+WH/2,(HZ1+AZ1)/2,1,1,false));
    colliderRects.push({x0:wx,z0:AZ0,x1:wx1,z1:HZ0,h:Y+WH});
    colliderRects.push({x0:wx,z0:HZ1,x1:wx1,z1:AZ1,h:Y+WH});
  }
  frontWall(wallW,178.7,179.3);
  frontWall(wallE,184.7,185.3);
  // потолки залов + межзальные перегородки
  wallW.push(mkBox(HALL_W1-HALL_W0,0.3,HZ1-HZ0,(HALL_W0+HALL_W1)/2,Y+WH+0.15,(HZ0+HZ1)/2,1,1,false));
  wallE.push(mkBox(HALL_E1-HALL_E0,0.3,HZ1-HZ0,(HALL_E0+HALL_E1)/2,Y+WH+0.15,(HZ0+HZ1)/2,1,1,false));
  for(const pz of [229.5,239.5]) for(const [a,b2] of [[HALL_W0,HALL_W1],[HALL_E0,HALL_E1]]){
    (a<HALL_E0?wallW:wallE).push(mkBox(b2-a,WH,0.22,(a+b2)/2,Y+WH/2,pz,1,1,false));
    colliderRects.push({x0:a,z0:pz-0.15,x1:b2,z1:pz+0.15,h:Y+WH});
  }
  scene.add(new THREE.Mesh(mergeGeos(wallW.concat(wallE)),bandM));
  // ---- настоящие витрины: разбиваемое стекло (общая с офисом glassPanes-система:
  //      выстрел → breakGlass → коллайдер open → в зал можно залезть через окно) ----
  function pane(faceX,w0,w1){
    const m=new THREE.Mesh(new THREE.BoxGeometry(0.06,2.15,w1-w0), glassMatOff);
    m.position.set(faceX,Y+1.825,(w0+w1)/2);
    m.userData.glassPane=glassPanes.length;
    scene.add(m);
    const col={x0:faceX-0.25,z0:w0,x1:faceX+0.25,z1:w1,h:Y+2.9,hy:Y+0.75,open:false,glass:true};
    colliderRects.push(col);
    glassPanes.push({mesh:m,col:col});
  }
  for(const [,,zd,w0,w1] of VEN){ pane(179.0,w0,w1); pane(185.0,w0,w1); }
  // ---- арки-мосты: тело с hy (проход снизу), пол на верхней грани ----
  const archDark=new THREE.MeshStandardMaterial({color:0x22262e,roughness:0.8,metalness:0.3});
  const bridges=[];
  function bridge(z,hy,hh){
    bridges.push(mkBox(10.4,0.5,3.0,182,hy+0.25,z,1,1,false));
    bridges.push(CYL(0.18,0.24,hy,6).clone().translate(179.4,hy/2,z-1.3));
    bridges.push(CYL(0.18,0.24,hy,6).clone().translate(184.6,hy/2,z+1.3));
    colliderRects.push({x0:176.8,z0:z-1.5,x1:187.2,z1:z+1.5,h:hh,hy:hy});
    floorRects.push({x0:176.8,z0:z-1.5,x1:187.2,z1:z+1.5,h:hh});
    for(const [ccx,ccz] of [[179.4,z-1.3],[179.4,z+1.3],[184.6,z-1.3],[184.6,z+1.3]])
      colliderRects.push({x0:ccx-0.26,z0:ccz-0.26,x1:ccx+0.26,z1:ccz+0.26,h:hy});   // габарит колонны 0.52, НЕ плита на весь пролёт (фидбек «бар/кофе не зайти»)
  }
  bridge(227.8,4.8,5.3);   // сдвинут с 224: колонны стояли РОВНО в устьях дверей
  bridge(240.2,7.2,7.7);   // БАР/КОФЕ (223.5-225.5) и клипили ЛОМБАРД/АРКАДА — «в бар не зайти»
  const mArch=new THREE.Mesh(mergeGeos(bridges),archDark); mArch.castShadow=true; mArch.receiveShadow=true; scene.add(mArch);
  const neonCyan=rawColorMat(new THREE.MeshBasicMaterial({color:0x3ae0ff}),'alleyCyan');
  const neonMag=rawColorMat(new THREE.MeshBasicMaterial({color:0xff5aa0}),'alleyMag');
  const neonLim=rawColorMat(new THREE.MeshBasicMaterial({color:0xbaff4a}),'alleyLime');
  const neonOrg=rawColorMat(new THREE.MeshBasicMaterial({color:0xff9a2a}),'alleyOrg');
  const strips=[];
  function strip(x,y,z,len,rotZ){
    const g=new THREE.BoxGeometry(len,0.085,0.06); if(rotZ)g.rotateY(rotZ); g.translate(x,y,z); return g;
  }
  strips.push(strip(182,4.62,229.36,10.4,0));
  strips.push(strip(182,4.62,226.24,10.4,0));
  strips.push(strip(179.05,4.0,227.8,3.0,Math.PI/2));
  strips.push(strip(184.95,4.0,227.8,3.0,Math.PI/2));
  const mStrCyan=new THREE.Mesh(mergeGeos(strips),neonCyan); scene.add(mStrCyan);
  const s1=new THREE.Mesh(new THREE.BoxGeometry(10.4,0.085,0.06),neonMag);
  s1.position.set(182,7.02,241.76); scene.add(s1); alleyBlink1=s1;
  const s2=new THREE.Mesh(new THREE.BoxGeometry(10.4,0.085,0.06),neonLim);
  s2.position.set(182,7.02,238.64); scene.add(s2); alleyBlink2=s2;
  // ================= ЗАЛЫ: настоящие помещения с обстановкой =================
  const warm=rawColorMat(new THREE.MeshBasicMaterial({color:0xffd9a0}),'alleyWarm');
  const white=rawColorMat(new THREE.MeshBasicMaterial({color:0xe8ecf2}),'alleyWhite');
  const redL=rawColorMat(new THREE.MeshBasicMaterial({color:0xff4a3a}),'alleyRedL');
  const woodM=new THREE.MeshStandardMaterial({color:0x4a3626,roughness:0.85});
  const inM=new THREE.MeshStandardMaterial({color:0x242b34,roughness:0.9});
  const roomG=[], roomFurn=[], roomWarm=[], ropesG=[], lanternG=[], glassDeco=[], bushB=[];
  function pend(x,z){   // подвесной светильник: шнур, абажур, светящееся дно
    roomFurn.push(CYL(0.02,0.02,0.5,5).clone().translate(x,Y+3.05,z));
    roomFurn.push(mkBox(0.5,0.14,0.5,x,Y+2.76,z,1,1,false));
    roomWarm.push(mkBox(0.36,0.05,0.36,x,Y+2.67,z,1,1,false));
  }
  function rtable(x,z){
    roomFurn.push(CYL(0.5,0.5,0.05,10).clone().translate(x,Y+0.74,z));
    roomFurn.push(CYL(0.05,0.08,0.74,6).clone().translate(x,Y+0.37,z));
    for(const oz of [-0.8,0.8]) roomFurn.push(CYL(0.2,0.22,0.48,8).clone().translate(x+0.75,Y+0.24,z+oz));
  }
  function vsign(text,x,y,z,east,colCss){   // интерьерный неон на стене зала
    const [cv2,cx2]=cvw(256,64);
    cx2.fillStyle='#0a0c10'; cx2.fillRect(0,0,256,64);
    cx2.font='900 40px Arial'; cx2.textAlign='center'; cx2.textBaseline='middle'; cx2.fillStyle=colCss; cx2.fillText(text,128,34);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(1.7,0.42), rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv2),side:THREE.DoubleSide}),'alleyVin'+text));
    m.position.set(x,y,z); m.rotation.y=east?Math.PI/2:-Math.PI/2;
    scene.add(m);
  }
  // --- БАР (запад, 219.2-229.5): стойка, полки с бутылками, столики ---
  roomG.push(mkBox(7.4,0.05,9.9,174.6,Y+0.03,224.3,1,1,false));
  roomFurn.push(mkBox(1.0,1.0,4.6,171.7,Y+0.5,223.8,1,1,false));
  roomFurn.push(mkBox(1.24,0.07,4.8,171.7,Y+1.04,223.8,1,1,false));
  for(let k=0;k<2;k++) roomG.push(mkBox(0.3,0.05,4.2,171.12,Y+1.55+k*0.5,223.8,1,1,false));
  for(let k=0;k<10;k++){ const b=mkBox(0.09,0.26,0.09,171.16,Y+1.72+(k%2)*0.5,221.9+Math.floor(k/2)*0.5,1,1,false);
    (k%3===0?roomWarm:roomG).push(b); }
  rtable(174.9,221.2); rtable(175.6,226.8);
  pend(175.2,221.6); pend(175.8,226.6);
  vsign('БАР',171.06,Y+2.55,227.5,true,'#ff5aa0');
  // --- БОКС-КЛУБ (запад, 229.5-239.5): ринг с канатами, груша, скамья ---
  roomG.push(mkBox(3.4,0.5,3.4,174.5,Y+0.25,234.3,1,1,false));
  roomG.push(mkBox(3.2,0.07,3.2,174.5,Y+0.53,234.3,1,1,false));
  floorRects.push({x0:172.8,z0:232.6,x1:176.2,z1:236.0,h:Y+0.565});
  for(const [px2,pz2] of [[172.9,232.6],[172.9,236.0],[176.1,232.6],[176.1,236.0]])
    roomG.push(CYL(0.055,0.07,1.25,6).clone().translate(px2,Y+1.16,pz2));
  for(const ry of [Y+0.9,Y+1.2,Y+1.5]){
    ropesG.push(mkBox(0.05,0.05,3.3,172.9,ry,234.3,1,1,false));
    ropesG.push(mkBox(0.05,0.05,3.3,176.1,ry,234.3,1,1,false));
    ropesG.push(mkBox(3.3,0.05,0.05,174.5,ry,232.7,1,1,false));
    ropesG.push(mkBox(3.3,0.05,0.05,174.5,ry,235.9,1,1,false));
  }
  // коллайдеры ринга: столбы/канаты были только геометрией — игрок шёл сквозь них
  // (проба probe_walk4). Периметр по четырём сторонам, h=Y+1.6 (верхний канат Y+1.5,
  // макушки столбов Y+1.78): порог перелёта Y+1.3=1.46 выше апекса прыжка (0.16+0.94)
  // — перепрыгнуть нельзя. На востоке «дверца» z 233.4..235.2 — напротив входа в зал
  // (zd=234.5): через неё зашагиваешь на помост (его floorRect оставлен ходовым).
  colliderRects.push({x0:172.8,z0:232.5,x1:173.0,z1:236.1,h:Y+1.6});   // запад
  colliderRects.push({x0:172.8,z0:235.85,x1:176.2,z1:236.1,h:Y+1.6});  // юг
  colliderRects.push({x0:172.8,z0:232.5,x1:176.2,z1:232.75,h:Y+1.6});  // север
  colliderRects.push({x0:176.0,z0:232.5,x1:176.2,z1:233.4,h:Y+1.6});   // юго-восток (дверца)
  colliderRects.push({x0:176.0,z0:235.2,x1:176.2,z1:236.1,h:Y+1.6});   // северо-восток (дверца)
  // ГРУША — динамическая группа (мерж не качнёшь): всегда чуть покачивается,
  // в мини-игре — с полной амплитудой. Цепь+меш: пивот под потолком зала.
  PEAR.pivot=new THREE.Group(); PEAR.pivot.position.set(176.9,Y+3.25,231.3); scene.add(PEAR.pivot);
  const pChain=new THREE.Mesh(CYL(0.02,0.02,0.5,5),woodM); pChain.position.set(0,-0.25,0); PEAR.pivot.add(pChain);
  const pBag=new THREE.Mesh(CYL(0.17,0.21,1.15,8),woodM); pBag.position.set(0,-0.93,0); pBag.castShadow=true; PEAR.pivot.add(pBag);
  roomFurn.push(mkBox(0.5,0.42,2.0,178.1,Y+0.21,237.2,1,1,false));
  for(let k=0;k<4;k++) roomG.push(mkBox(0.34,0.14,0.14,178.2,Y+0.09,230.6+k*0.42,1,1,false));
  pend(174.5,231.6); pend(174.5,237.0);
  vsign('БОКС',171.06,Y+2.55,234.5,true,'#ff5aa0');
  // --- ЛОМБАРД (запад, 239.5-248.8): витрины-шкафчики, полки с товаром ---
  roomG.push(mkBox(0.95,0.9,2.4,173.6,Y+0.45,243.8,1,1,false));
  glassDeco.push(new THREE.BoxGeometry(0.99,0.05,2.44).translate(173.6,Y+0.93,243.8));
  roomG.push(mkBox(0.95,0.9,1.6,173.6,Y+0.45,246.6,1,1,false));
  glassDeco.push(new THREE.BoxGeometry(0.99,0.05,1.64).translate(173.6,Y+0.93,246.6));
  for(let k=0;k<3;k++) roomG.push(mkBox(0.28,0.05,5.6,171.12,Y+1.2+k*0.55,244.0,1,1,false));
  for(let k=0;k<10;k++){ const b=mkBox(0.12,0.2,0.12,171.14,Y+1.36+((k%2)*0.55),242.1+Math.floor(k/2)*0.62,1,1,false);
    (k%3===0?roomWarm:roomG).push(b); }
  pend(174.3,242.0); pend(174.3,246.9);
  vsign('ЛОМБАРД',171.06,Y+2.55,242.0,true,'#3ae0ff');
  // --- КОФЕЙНЯ (восток, 219.2-229.5): диваны, гирлянда, кофемашина ---
  for(const sz of [220.4,221.9]){
    roomFurn.push(mkBox(0.85,0.45,1.35,186.6,Y+0.28,sz,1,1,false));
    roomFurn.push(mkBox(0.18,0.8,1.35,186.12,Y+0.62,sz,1,1,false));
  }
  roomFurn.push(mkBox(0.55,0.4,0.55,187.8,Y+0.2,221.15,1,1,false));
  roomFurn.push(mkBox(0.55,0.4,0.55,187.8,Y+0.2,226.6,1,1,false));
  for(const pz of [219.9,226.9]){
    roomFurn.push(mkBox(0.5,0.42,0.5,185.85,Y+0.21,pz,1,1,false));
    const bush=new THREE.IcosahedronGeometry(0.34,0); bush.translate(185.85,Y+0.74,pz); bushB.push(bush);
  }
  roomFurn.push(mkBox(0.85,1.0,2.4,192.3,Y+0.5,226.2,1,1,false));
  roomFurn.push(mkBox(0.45,0.55,0.5,192.3,Y+1.28,225.4,1,1,false));
  roomWarm.push(mkBox(0.12,0.14,0.12,192.3,Y+1.3,226.6,1,1,false));
  roomG.push(mkBox(0.02,0.02,9.4,189.4,Y+3.2,224.3,1,1,false));
  for(let k=0;k<5;k++){ roomG.push(mkBox(0.02,0.18,0.02,189.4,Y+3.1,220.3+k*1.9,1,1,false));
    roomWarm.push(mkBox(0.1,0.12,0.1,189.4,Y+2.94,220.3+k*1.9,1,1,false)); }
  pend(189.3,227.9);
  vsign('КОФЕ',193.04,Y+2.55,221.6,false,'#ffb0d8');
  // --- РАМЕННАЯ (восток, 229.5-239.5): стойка со стульями, красные фонари ---
  roomFurn.push(mkBox(0.9,1.0,7.6,192.55,Y+0.5,234.5,1,1,false));
  roomFurn.push(mkBox(1.05,0.06,7.8,192.55,Y+1.03,234.5,1,1,false));
  for(let k=0;k<6;k++) roomFurn.push(CYL(0.2,0.22,0.5,8).clone().translate(191.8,Y+0.25,231.3+k*1.25));
  for(let k=0;k<3;k++){ roomFurn.push(CYL(0.02,0.02,0.45,5).clone().translate(191.9,Y+3.0,231.6+k*1.55));
    lanternG.push((function(){ const g2=new THREE.SphereGeometry(0.15,8,6).toNonIndexed(); g2.translate(191.9,Y+2.62,231.6+k*1.55); return g2; })());
    roomG.push(CYL(0.14,0.16,0.16,8).clone().translate(192.4,Y+1.15,231.6+k*1.55)); }
  vsign('РАМЕН',193.04,Y+2.45,237.2,false,'#ff9a2a');
  // --- АРКАДА (восток, 239.5-248.8): автоматы с экранами, призовой прилавок ---
  const [cvG,cxG]=cvw(96,64);
  for(let k=0;k<4;k++){ cxG.fillStyle='#12141c'; cxG.fillRect(0,0,96,64);
    cxG.fillStyle=['#3ae0ff','#ff5aa0','#baff4a','#ff9a2a'][k]; cxG.fillRect(8+k*6,8+k*10,50-k*6,30);
    cxG.fillStyle='#ffd9a0'; cxG.fillRect(8,48,80,8); }
  const scrT=new THREE.CanvasTexture(cvG);
  const scrM=rawColorMat(new THREE.MeshBasicMaterial({map:scrT}),'alleyArc');
  for(let k=0;k<5;k++){
    roomG.push(mkBox(0.8,1.75,0.95,192.55,Y+0.875,240.6+k*1.6,1,1,false));
    const sg=new THREE.PlaneGeometry(0.62,0.42); sg.rotateX(-0.22); sg.rotateY(-Math.PI/2);
    sg.translate(192.1,Y+1.42,240.6+k*1.6);
    scene.add(new THREE.Mesh(sg,scrM));
    roomWarm.push(mkBox(0.16,0.2,0.5,192.12,Y+0.72,240.6+k*1.6,1,1,false));
  }
  roomG.push(mkBox(1.0,1.0,1.6,186.9,Y+0.5,246.9,1,1,false));
  glassDeco.push(new THREE.BoxGeometry(1.04,0.05,1.64).translate(186.9,Y+1.03,246.9));
  const mStrip2=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.06,9.3),neonMag);
  mStrip2.position.set(189.2,Y+3.42,244.1); scene.add(mStrip2);
  pend(189.2,241.6);
  vsign('АРКАДА',193.04,Y+2.55,244.2,false,'#baff4a');
  addMerged(roomG,inM,true);
  addMerged(roomFurn,woodM,true);
  addMerged(roomWarm,warm,false);
  addMerged(ropesG,white,false);
  addMerged(lanternG,redL,false);
  scene.add(new THREE.Mesh(mergeGeos(glassDeco),glassMatOff));   // AUDIT: гарды .length убраны — glassDeco (1189/1191/1239) и bushB (1206) наполняются БЕЗУСЛОВНО, ветка false была недостижима
  addMerged(bushB,leafBMat,true);
  // ---- наличники дверей, навесы над окнами, таблички, тёплое гало витрин ----
  const awnC=[0xd94a5a,0x3a86c8,0xe8c832,0x6a4ac8];
  const VNAME=[['БАР','КОФЕ'],['БОКС','РАМЕН'],['ЛОМБАРД','АРКАДА']];
  let wi2=0;
  for(let vi=0;vi<3;vi++) for(const [faceX,east] of [[179.3,false],[184.7,true]]){
    const out=v=>east?v:-v;
    const [vz0,vz1,zd,w0,w1]=VEN[vi];
    const fr=[];
    for(const zOff of [-1.18,1.18]){ const g=new THREE.BoxGeometry(0.09,2.4,0.08); g.translate(faceX+out(0.14),Y+1.25,zd+zOff); fr.push(g); }
    const top=new THREE.BoxGeometry(0.09,0.09,2.45); top.translate(faceX+out(0.14),Y+2.46,zd); fr.push(top);
    scene.add(new THREE.Mesh(mergeGeos(fr), wi2%2?neonMag:neonCyan));
    const aw=new THREE.Mesh(new THREE.BoxGeometry(1.15,0.07,(w1-w0)+0.4), new THREE.MeshStandardMaterial({color:awnC[(wi2+1)%4],roughness:0.85}));
    aw.position.set(faceX+out(0.55),Y+3.1,(w0+w1)/2); aw.rotation.z=east?-0.18:0.18; aw.castShadow=true; scene.add(aw);
    const [cvS2,cxS2]=cvw(256,48);
    cxS2.fillStyle='#0a0c10'; cxS2.fillRect(0,0,256,48);
    cxS2.font='900 30px Arial'; cxS2.textAlign='center'; cxS2.fillStyle=['#ffd9a0','#9adfff','#ffb0d8','#c9f6a0'][wi2%4];
    cxS2.fillText(VNAME[vi][east?1:0],128,36);
    const tag=new THREE.Mesh(new THREE.PlaneGeometry(2.0,0.38),
      rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvS2),side:THREE.DoubleSide}),'alleyTag'+wi2));
    tag.position.set(faceX+out(0.05),Y+2.95,zd); tag.rotation.y=east?-Math.PI/2:Math.PI/2; scene.add(tag);
    const wglow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffc890,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.38}));
    wglow.scale.set(3.0,2.3,1); wglow.position.set(faceX+out(0.8),Y+1.6,(w0+w1)/2); scene.add(wglow);
    wi2++;
  }

  // (фейковые витрины убраны: первые этажи теперь настоящие залы с проёмами и стеклом)
  // ---- мебель: столики с табуретами, скамьи, кашпо ----
  const furn=[], furnW=new THREE.MeshStandardMaterial({color:0x5a4a38,roughness:0.85});
  function table(x,z){
    furn.push(CYL(0.52,0.52,0.06,10).clone().translate(x,Y+0.72,z));
    furn.push(CYL(0.06,0.09,0.72,6).clone().translate(x,Y+0.36,z));
    for(const [ox,oz] of [[0.85,0],[0.85,1.0],[0.85,-1.0]]){
      furn.push(CYL(0.22,0.24,0.5,8).clone().translate(x+ox,Y+0.25,z+oz));
    }
  }
  table(184.3,227.0); table(184.4,231.6); table(180.2,241.3);
  for(const [bx2,bz2] of [[179.8,221.5],[184.2,241.5]]){
    furn.push(mkBox(0.55,0.4,2.2,bx2,Y+0.2,bz2,1,1,false));
  }
  for(const [px2,pz2] of [[179.75,230.2],[184.25,239.8],[179.75,247.6],[184.25,219.4]]){
    furn.push(mkBox(0.5,0.42,1.1,px2,Y+0.21,pz2,1,1,false));   // кашпо
    const bush=new THREE.IcosahedronGeometry(0.34,0); bush.translate(px2,Y+0.72,pz2); bushB.push(bush);
  }
  const mFurn=new THREE.Mesh(mergeGeos(furn),furnW); mFurn.castShadow=true; mFurn.receiveShadow=true; scene.add(mFurn);
  // ---- ларёк уличной еды у южного конца: прилавок, полосатый навес, меню ----
  const stall=[];
  stall.push(mkBox(3.4,0.95,0.8,182,Y+0.48,248.4,1,1,false));
  stall.push(mkBox(3.6,0.08,1.0,182,Y+0.99,248.4,1,1,false));
  for(const px2 of [180.6,183.4]) stall.push(CYL(0.05,0.06,2.3,6).clone().translate(px2,Y+1.15,249.1));
  const mStall=new THREE.Mesh(mergeGeos(stall),furnW); mStall.castShadow=true; scene.add(mStall);
  // тент ларька: ОДИН наклонный козырёк в полоску (шесть отдельных пластин читались
  // «сломанными жалюзи» — фидбек «геометрия кривая»); наклон к посетителю (−z ниже)
  const [cvA,cxA]=cvw(128,32);
  for(let k=0;k<8;k++){ cxA.fillStyle=k%2?'#efe8dc':'#d94a5a'; cxA.fillRect(k*16,0,16,32); }
  const mAw=new THREE.Mesh(new THREE.BoxGeometry(3.7,0.07,1.5),
    new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(cvA),roughness:0.85}));
  mAw.position.set(182,Y+2.35,248.85); mAw.rotation.x=-0.3; mAw.castShadow=true; scene.add(mAw);
  const [cvM,cxM]=cvw(256,96);
  cxM.fillStyle='#0a0c10'; cxM.fillRect(0,0,256,96);
  cxM.font='900 40px Arial'; cxM.textAlign='center'; cxM.fillStyle='#ffd9a0'; cxM.fillText('ХОТ-ДОГ',128,40);
  cxM.font='700 26px Arial'; cxM.fillStyle='#3ae0ff'; cxM.fillText('24 ЧАСА',128,76);
  const menu=new THREE.Mesh(new THREE.PlaneGeometry(1.7,0.65), rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvM),side:THREE.DoubleSide}),'alleyMenu'));
  menu.position.set(182,Y+2.0,248.0); menu.rotation.y=Math.PI; scene.add(menu);   // лицом в каньон: при дефолте посетитель видел зеркало
  // ---- вывески-«иероглифы» с ЯРКИМИ пятнами на плитах (0.3) + гало-спрайты ----
  const SIGN_COLORS=[0x3ae0ff,0xff5aa0,0xff9a2a,0xbaff4a,0xb07aff,0x3ae0ff,0xff5aa0,0xff9a2a];
  function glyphTex(colCss){
    const [cv2,cx2]=cvw(64,256);
    cx2.fillStyle='#0a0c10'; cx2.fillRect(0,0,64,256);
    cx2.strokeStyle=colCss; cx2.lineWidth=7; cx2.lineCap='square';
    for(let gy=0;gy<4;gy++){
      const ox=10, oy=gy*64+10, n=RI(3,5);
      for(let k=0;k<n;k++){
        const x1=ox+RI(0,44), y1=oy+RI(0,44);
        cx2.beginPath(); cx2.moveTo(x1,y1); cx2.lineTo(x1+RI(-20,20),y1+RI(-16,16)); cx2.stroke();
      }
    }
    return new THREE.CanvasTexture(cv2);
  }
  const poolMats={};
  function sign(x,y,z,facingEast,ci,hgt){
    const col=SIGN_COLORS[ci%SIGN_COLORS.length];
    const css='#'+col.toString(16).padStart(6,'0');
    const m=new THREE.Mesh(new THREE.PlaneGeometry(1.15,hgt||4.4),
      rawColorMat(new THREE.MeshBasicMaterial({map:glyphTex(css),transparent:true,side:THREE.DoubleSide}),'alleySign'+ci));
    m.position.set(x,y,z); m.rotation.y=facingEast?Math.PI/2:-Math.PI/2;   // лицом в каньон
    scene.add(m);
    if(!poolMats[ci%SIGN_COLORS.length]){
      const [cvP,cxP]=cvw(64,64);
      const grd=cxP.createRadialGradient(32,32,4,32,32,30);
      grd.addColorStop(0,'rgba(255,255,255,0.95)'); grd.addColorStop(1,'rgba(255,255,255,0)');
      cxP.fillStyle=grd; cxP.fillRect(0,0,64,64);
      poolMats[ci%SIGN_COLORS.length]=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvP),color:col,transparent:true,
        opacity:0.34,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});   // ярче: «бликов не видно»
    }
    const pool=new THREE.Mesh(new THREE.PlaneGeometry(3.4,4.6),poolMats[ci%SIGN_COLORS.length]);
    pool.rotation.x=-Math.PI/2; pool.position.set(facingEast?x+1.7:x-1.7,0.19,z); scene.add(pool);
    // гало за вывеской — читается издалека
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:col,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.32}));
    halo.scale.set(3.4,5.2,1); halo.position.set(facingEast?x+0.35:x-0.35,y,z); scene.add(halo);
    (window.__reflExtra=window.__reflExtra||[]).push(m,pool,halo);   // FB87: вывеска+пул+гало аллеи
    return m;
  }
  sign(FX,3.4,219.5,true,0);
  sign(FX,5.6,227,true,1,3.6);
  sign(FX,3.6,234.5,true,2);
  sign(FX,5.2,242,true,3,3.8);
  sign(EX,4.8,221,false,4);
  sign(EX,3.4,229.5,false,5,3.6);
  sign(EX,5.4,237,false,6);
  sign(EX,3.8,246,false,7,3.8);
  // цокольные неоновые линии по низу обоих слэбов — «бегущая» подсветка квартала
  const base1=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.1,30),neonCyan);
  base1.position.set(179.36,Y+0.28,234); scene.add(base1);
  const base2=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.1,30),neonLim);
  base2.position.set(184.64,Y+0.28,234); scene.add(base2);
  // ---- горизонтальные вывески ----
  function hsign(text,x,y,z,rotY,colCss,w,h){
    const [cv2,cx2]=cvw(512,72);
    cx2.fillStyle='#0a0c10'; cx2.fillRect(0,0,512,72);
    cx2.font='900 44px Arial'; cx2.textAlign='center'; cx2.textBaseline='middle';
    cx2.fillStyle=colCss; cx2.fillText(text,256,38);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv2),side:THREE.DoubleSide,transparent:true}),'alleyH'));
    m.position.set(x,y,z); m.rotation.y=rotY; scene.add(m);
    // спинка: с противоположной стороны тёмная панель, а не зеркальный текст
    const bk=new THREE.BoxGeometry(w+0.08,h+0.08,0.06);
    bk.translate(x-Math.sin(rotY)*0.05,y,z-Math.cos(rotY)*0.05);
    scene.add(new THREE.Mesh(bk,bandM));
    (window.__reflExtra=window.__reflExtra||[]).push(m);   // FB87
    return m;
  }
  hsign('КИССИНТЕН',182,4.4,216.6,Math.PI,'#3ae0ff',6.2,0.9);
  hsign('РАМЕН 24',185.7,6.0,248.5,-Math.PI/2,'#ff9a2a',4.4,0.8);
  hsign('БОКС-КЛУБ',178.3,6.2,232,Math.PI/2,'#ff5aa0',4.4,0.8);
  // ---- гирлянды: 4 троса с фонариками ----
  const wireMat=new THREE.MeshStandardMaterial({color:0x15171b,roughness:0.9});
  const lampG=rawColorMat(new THREE.MeshBasicMaterial({color:0xffd9a0}),'alleyLamps');
  const wires=[], lamps=[];
  function garland(z,h){
    wires.push(new THREE.BoxGeometry(7.6,0.03,0.03).translate(182,h,z));
    for(let k=0;k<3;k++){
      const lx=179.4+k*2.6;
      wires.push(new THREE.BoxGeometry(0.02,0.5,0.02).translate(lx,h-0.25,z));
      lamps.push(new THREE.BoxGeometry(0.14,0.2,0.14).translate(lx,h-0.6,z));
    }
  }
  garland(221.5,6.3); garland(228,6.1); garland(235,5.5); garland(240,6.4);
  const mWire=new THREE.Mesh(mergeGeos(wires),wireMat); scene.add(mWire);
  const mLamp=new THREE.Mesh(mergeGeos(lamps),lampG); scene.add(mLamp);
  // ---- антенна с маячком + крышный билборд ----
  // ЛОКАЛЬНЫЕ бакеты: parapetBucket/redLightBucket слиты в 02_map ДО загрузки 04 — пуши туда
  // молча терялись (урок roofAlleyB выше, аудит-3): антенна и маяк аллеи были невидимы
  const alleyRoofB=[], alleyBlinkB=[];
  const ant=CYL(0.05,0.13,4.2,5); ant.translate(172,westRoof+2.1,226); alleyRoofB.push(ant);
  const bl=new THREE.SphereGeometry(0.2,6,4).toNonIndexed(); bl.translate(172,westRoof+4.3,226); alleyBlinkB.push(bl);
  const [cvB2,cxB2]=cvw(640,160);
  cxB2.fillStyle='#0a0c10'; cxB2.fillRect(0,0,640,160);
  cxB2.font='900 80px Arial'; cxB2.textAlign='center'; cxB2.fillStyle='#3ae0ff'; cxB2.fillText('КИССИНТЕН',320,74);   // замер: 88px=621px — впритык к 640, 80px=565px с полями
  cxB2.font='700 44px Arial'; cxB2.fillStyle='#ff5aa0'; cxB2.fillText('НЕОН 24/7',320,132);
  const bb=new THREE.Mesh(new THREE.PlaneGeometry(9,2.9),
    rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvB2),side:THREE.DoubleSide}),'alleyBill'));
  bb.position.set(192,eastRoof+1.9,234); bb.rotation.y=-Math.PI/2; scene.add(bb);   // лицом к каньону (-x): при +PI/2 из аллеи текст зеркалился
  for(const dz of [-3.4,3.4]){ const p=CYL(0.14,0.18,3.0,6); p.translate(192,eastRoof+1.0,234+dz); alleyRoofB.push(p); }
  addMerged(alleyRoofB,roofMat,true); addMerged(alleyBlinkB,antennaBlinkMat,false);   // merge сразу — пока бакеты ещё локальные (те же материалы, что у городских парапетов/маяков)
  // ---- посетители: 3 сидячих за столиками + 2 у стоек ----
  function patron(x,z,rotY,seatTop){
    const {g,parts}=makeHuman(); scene.add(g);
    g.position.set(x,seatTop-0.9,z);
    g.rotation.y=rotY; g.rotation.x=0.12;
    parts.legL.rotation.x=-1.35; parts.legR.rotation.x=-1.35;
    parts.armL.rotation.x=-1.1; parts.armR.rotation.x=-1.1;
    for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
    peds.push({g,parts,x0:x,x1:x,z0:z,z1:z,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:seatTop-0.9,seated:true,vis:true,sh:false,noSh:true});
  }
  patron(185.95,227.0,-Math.PI/2,Y+0.5);    // каньон: за столиком у восточной стены
  patron(172.6,222.4,-Math.PI/2,Y+0.78);    // БАР: у стойки, лицом к бармену
  patron(172.6,225.2,-Math.PI/2,Y+0.78);    // БАР: второй у стойки
  patron(191.75,233.6,Math.PI/2,Y+0.5);     // РАМЕННАЯ: на стуле лицом к стойке
  function loiterer(x,z,rotY){
    const {g,parts}=makeHuman(); scene.add(g);
    g.position.set(x,Y,z); g.rotation.y=rotY;
    for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
    peds.push({g,parts,x0:x,x1:x,z0:z,z1:z,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:false,noSh:true});
  }
  loiterer(181.2,247.2,Math.PI);   // у ларька, спиной к прилавку
  loiterer(191.2,241.6,Math.PI/2); // АРКАДА: у автомата, лицом к экрану
})();


// ============================================================
// ТЮРЬМА (квартал 6,6 — юго-восток города): бетонный двор с вышками,
// карцер с камерами, ворота с замком и треснувшая секция западной стены.
// Если игрока убивают копы — он оживает в камере. Побег: выломать решётку
// камеры (E), затем прострелить треснувшую стену ЛИБО сбить замок с ворот.
// ============================================================
const prison={cellT:0,gateT:0,gateOpening:false,hint:null,msgText:'',msgUntil:0};
function showMsg(t,dur){ prison.msgText=t; prison.msgUntil=performance.now()+(dur||2.6)*1000; }

// --- ГРУША: удар E в пике качания; 6 раундов, серия 4+ платит ---
function pearNear(p){ return Math.abs(p.x-176.9)<2.6&&Math.abs(p.z-231.3)<2.6&&p.y<PLAT_H+2.8; }
function pearInteract(){   // в E-цепи: без игры — старт, в игре — удар
  const p=playerState;
  if(!pearNear(p)) return false;
  const now=performance.now();
  if(PEAR.on){ pearHit(); return true; }
  if(now<PEAR.cdUntil){ showMsg('РУКИ ЕЩЁ НЕ ОТОШЛИ — ЗАЙДИ ПОЗЖЕ',2); return true; }
  PEAR.on=true; PEAR.phase=0; PEAR.lastPh=-1; PEAR.amp=0.5; PEAR.hits=0; PEAR.swings=0; PEAR.hitThis=false;
  showMsg('ГРУША: БЕЙ E В ПИКЕ КАЧАНИЯ — 6 РАУНДОВ',3);
  return true;
}
function pearHit(){
  const P=PEAR; if(!P.on||P.hitThis) return;
  const ph=((P.phase%(Math.PI*2))+Math.PI*2)%(Math.PI*2);
  const d=Math.abs(Math.atan2(Math.sin(ph-Math.PI/2),Math.cos(ph-Math.PI/2)));
  if(d<0.42){ P.hits++; P.hitThis=true; P.kick=1; thudSound(0.75); showMsg('ХЛОП! '+P.hits+'/'+P.need,1); }
  else { P.hitThis=true; showMsg('МИМО — ПОПЫТКА ТРАЧЕНА',1); }   // AUDIT: промах ТРАТИТ попытку раунда (hitThis = «попытка израсходована: ХЛОП или МИМО») — спам E больше не даёт гарантированное попадание в пике
}
function updatePear(dt,now){
  const P=PEAR; if(!P.pivot) return;
  if(!P.on){ P.amp=0.05; P.phase+=dt*1.3; }
  else {
    P.phase+=dt*4.4;
    const ph=P.phase%(Math.PI*2);
    if(P.lastPh>=0&&ph<P.lastPh){        // обёртка периода = раунд кончился
      P.swings++; P.hitThis=false;
      if(P.swings>=P.need){
        if(P.hits>=4){ const pay=P.hits*20; money+=pay; updateMoneyHUD(); showMsg('ГРУША: '+P.hits+'/'+P.need+' — +$'+pay,3); }
        else showMsg('ГРУША: '+P.hits+'/'+P.need+' — РАЗМИНКА БЕЗ ДЕНЕГ',3);
        P.on=false; P.cdUntil=now+20000; P.amp=0.05;
      }
    }
    P.lastPh=ph;
  }
  P.kick=Math.max(0,P.kick-dt*3);
  P.pivot.rotation.z=Math.sin(P.phase)*P.amp+P.kick*0.55*Math.sin(P.phase*3);
}
const msgEl=document.getElementById('msg');
const hpEl=document.getElementById('hp');
let hp=100, lastDmgT=-1e9, busted=false;
function updateHpHUD(){
  hpEl.style.width=CL(hp,0,100)+'%';
  hpEl.style.background = hp>50?'#39ff70':(hp>25?'#ffd94a':'#ff4444');
}
updateHpHUD();
(function buildPrison(){
  const X0=320,X1=356,Z0=320,Z1=356, WH=4.6, WT=0.6, Y=PLAT_H;
  const cwM=aTex(ATEX.cwDiff,true), cwN=aTex(ATEX.cwNor,false), cwR=aTex(ATEX.cwRough,false);   // волна 7: серый бетон периметра (concrete_wall_008 CC0, reuse ATEX.cw)
  cwM.repeat.set(8,2); cwN.repeat.set(8,2); cwR.repeat.set(8,2);
  const wallMat=new THREE.MeshStandardMaterial({color:new THREE.Color(1.7,1.9,2.5),roughness:0.95,map:cwM,normalMap:cwN,roughnessMap:cwR,normalScale:new THREE.Vector2(0.7,0.7)});   // волна 7: было 0x7d7f7a+канвас wallTex
  const darkMat=new THREE.MeshStandardMaterial({color:0x4a4c48,roughness:0.9});
  const metalMat=new THREE.MeshStandardMaterial({color:0x70767e,roughness:0.45,metalness:0.65});
  const box=(w,h,d,mat,x,y,z)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; scene.add(m); return m; };

  // --- периметр ---
  box(X1-X0+WT*2,WH,WT,wallMat,(X0+X1)/2,Y+WH/2,Z0-WT/2);                          // север
  colliderRects.push({x0:X0-WT,z0:Z0-WT,x1:X1+WT,z1:Z0,h:Y+WH});
  box(334.7-(X0-WT),WH,WT,wallMat,((X0-WT)+334.7)/2,Y+WH/2,Z1+WT/2);               // юг — слева от ворот
  box((X1+WT)-341.3,WH,WT,wallMat,(341.3+(X1+WT))/2,Y+WH/2,Z1+WT/2);               // юг — справа
  colliderRects.push({x0:X0-WT,z0:Z1,x1:334.7,z1:Z1+WT,h:Y+WH});
  colliderRects.push({x0:341.3,z0:Z1,x1:X1+WT,z1:Z1+WT,h:Y+WH});
  box(WT,WH,Z1-Z0+WT*2,wallMat,X1+WT/2,Y+WH/2,(Z0+Z1)/2);                          // восток
  colliderRects.push({x0:X1,z0:Z0,x1:X1+WT,z1:Z1+WT,h:Y+WH});
  box(WT,WH,338-(Z0-WT),wallMat,X0-WT/2,Y+WH/2,((Z0-WT)+338)/2);                   // запад до пролома
  box(WT,WH,(Z1+WT)-344,wallMat,X0-WT/2,Y+WH/2,(344+(Z1+WT))/2);                   // запад после пролома
  colliderRects.push({x0:X0-WT,z0:Z0-WT,x1:X0,z1:338,h:Y+WH});
  colliderRects.push({x0:X0-WT,z0:344,x1:X0,z1:Z1+WT,h:Y+WH});
  // проломная секция: отдельный меш с трещинами, пробивается выстрелами
  const [wc,wx]=cv(128);
  noiseFill(wx,128,128,[116,114,108],20);
  wx.strokeStyle='rgba(22,20,17,.9)'; wx.lineWidth=2;
  for(let i=0;i<10;i++){ let px=R(8,118),py=R(6,54); wx.beginPath(); wx.moveTo(px,py);
    for(let k=0;k<5;k++){ px+=R(-20,20); py+=R(7,17); wx.lineTo(px,py); } wx.stroke(); }
  const weakTex=new THREE.CanvasTexture(wc); weakTex.wrapS=weakTex.wrapT=THREE.RepeatWrapping; weakTex.repeat.set(2.2,1.6);
  const weakMesh=box(WT,WH,344-338,new THREE.MeshStandardMaterial({map:weakTex,roughness:0.95}),X0-WT/2,Y+WH/2,(338+344)/2);
  const weakCol={x0:X0-WT,z0:338,x1:X0,z1:344,h:Y+WH};
  colliderRects.push(weakCol);
  prison.weak={hp:10,mesh:weakMesh,col:weakCol};
  weakMesh.userData.prisonWeak=prison.weak;

  // --- вышки по углам ---
  for(const [tx,tz] of [[X0,Z0],[X1,Z0],[X0,Z1],[X1,Z1]]){
    box(1.9,WH+1.7,1.9,darkMat,tx,Y+(WH+1.7)/2,tz);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(1.7,1.2,4),darkMat);
    roof.position.set(tx,Y+WH+1.7+0.6,tz); roof.castShadow=true; scene.add(roof);
    colliderRects.push({x0:tx-1.15,z0:tz-1.15,x1:tx+1.15,z1:tz+1.15,h:Y+WH+1.7});
  }

  // --- карцер: 3 камеры вдоль северной стены, решётки смотрят во двор ---
  const CZ1=Z0+6.0, BX0=X0+2.4, BX1=X1-2.4;
  for(const dx of [332.8,341.2]){                                                  // перегородки
    box(0.3,2.8,CZ1-Z0,wallMat,dx,Y+1.4,(Z0+CZ1)/2);   // от Z0, а не Z0+WT: северная стена СНАРУЖИ footprint (319.4..320.0, внутренняя грань 320.0) — старая глубина оставляла щель 0.6 м у стены (коллайдер всегда был 320..326)
    colliderRects.push({x0:dx-0.15,z0:Z0,x1:dx+0.15,z1:CZ1,h:Y+2.8});
  }
  const barsG=[];
  for(let bx=BX0+0.2;bx<BX1-0.15;bx+=0.42){
    if(bx>336.2&&bx<337.8) continue;                                               // проём двери средней камеры
    barsG.push(CYL(0.05,0.05,2.8,6).clone().translate(bx,Y+1.4,CZ1));
  }
  barsG.push(mkBox(BX1-BX0,0.1,0.1,(BX0+BX1)/2,Y+0.3,CZ1,1,1,false));
  barsG.push(mkBox(BX1-BX0,0.1,0.1,(BX0+BX1)/2,Y+2.6,CZ1,1,1,false));
  const bars=new THREE.Mesh(mergeGeos(barsG),metalMat); bars.castShadow=true; scene.add(bars);
  colliderRects.push({x0:BX0,z0:CZ1-0.15,x1:336.3,z1:CZ1+0.15,h:Y+2.8});
  colliderRects.push({x0:337.7,z0:CZ1-0.15,x1:BX1,z1:CZ1+0.15,h:Y+2.8});
  // решётка двери средней камеры — выламывается на E
  const doorG=[];
  for(let bx=336.45;bx<=337.6;bx+=0.29) doorG.push(CYL(0.05,0.05,2.8,6).clone().translate(bx,Y+1.4,CZ1));
  doorG.push(mkBox(1.3,0.1,0.1,337,Y+0.3,CZ1,1,1,false));
  doorG.push(mkBox(1.3,0.1,0.1,337,Y+2.6,CZ1,1,1,false));
  const cellDoor=new THREE.Mesh(mergeGeos(doorG),metalMat); cellDoor.castShadow=true; scene.add(cellDoor);
  prison.cellDoor=cellDoor; prison.cellDoorY=0;
  prison.cellCol={x0:336.3,z0:CZ1-0.15,x1:337.7,z1:CZ1+0.15,h:Y+2.8,open:false};
  colliderRects.push(prison.cellCol);
  prison.cell={x:337,zIn:Z0+WT+0.3,zOut:CZ1+1.2};
  // плита-кровля карцера
  box(BX1-BX0,0.25,CZ1-Z0,darkMat,(BX0+BX1)/2,Y+2.95,(Z0+CZ1)/2);
  floorRects.push({x0:BX0,x1:BX1,z0:Z0,z1:CZ1,h:Y+3.07});

  // --- ворота (юг) + замок, торчащий во двор ---
  const gateG=[];
  for(let gx=334.9;gx<=341.2;gx+=0.55) gateG.push(CYL(0.06,0.06,4.2,6).clone().translate(gx,Y+2.1,Z1));
  gateG.push(mkBox(6.6,0.12,0.12,338,Y+0.5,Z1,1,1,false));
  gateG.push(mkBox(6.6,0.12,0.12,338,Y+3.6,Z1,1,1,false));
  const gateMesh=new THREE.Mesh(mergeGeos(gateG),metalMat); gateMesh.castShadow=true; scene.add(gateMesh);
  prison.gateMesh=gateMesh;
  prison.gateCol={x0:334.6,z0:Z1-0.2,x1:341.4,z1:Z1+0.2,h:Y+4.4,open:false};
  colliderRects.push(prison.gateCol);
  const lock=box(0.3,0.4,0.34,stdMat(0xd8b23a,0.35,{metalness:0.85}),338,Y+1.6,Z1-0.4);
  prison.lock={hp:3,mesh:lock};
  lock.userData.prisonLock=prison.lock;

  // --- портал над воротами: бетонная перемычка между сегментами южной стены ---
  // (раньше табличка висела в воздухе — под ней не было ничего, пролом над
  // проёмом ворот пустовал). На перемычку посажена тёмная подложка-табличка.
  box(341.8-334.2,2.1,WT,wallMat,338,Y+WH+1.05,Z1+WT/2);
  const plate=box(7.3,1.9,0.14,new THREE.MeshStandardMaterial({color:0x22262b,roughness:0.6,metalness:0.35}),
    338,Y+WH+1.05,Z1+WT+0.07);
  // четыре стяжных болта по углам подложки
  for(const [bxp,byp] of [[334.75,Y+WH+0.4],[341.25,Y+WH+0.4],[334.75,Y+WH+1.7],[341.25,Y+WH+1.7]]){
    const bolt=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.12,8).rotateX(Math.PI/2),metalMat);
    bolt.position.set(bxp,byp,Z1+WT+0.15); scene.add(bolt);
  }
  // --- табличка «ТЮРЬМА №1» (широкий канвас — текст не режется) ---
  const sCan2=document.createElement('canvas'); sCan2.width=1024; sCan2.height=256;
  const sx2=sCan2.getContext('2d');
  sx2.clearRect(0,0,1024,256);
  sx2.textAlign='center'; sx2.textBaseline='middle';
  sx2.fillStyle='#e8ecf2';
  sx2.font='bold 148px Arial';
  sx2.fillText('ТЮРЬМА №1',512,92);
  sx2.font='bold 72px Arial';
  sx2.fillText('СТРОГО РЕЖИМ',512,204);
  const pTx=new THREE.CanvasTexture(sCan2);
  pTx.anisotropy=ANISO;   // ФБ53b: сырой max (16x) -> общий ANISO=min(8,max) как у вывесок клуба (ФБ53 в 05): выше 8x глаз не различает, а фильтрационная стоимость и VRAM-мипы растут
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(7.2,1.8),new THREE.MeshBasicMaterial({map:pTx,transparent:true,toneMapped:false}));
  sign.position.set(338,Y+WH+1.05,Z1+WT+0.18); scene.add(sign);
  (window.__reflExtra=window.__reflExtra||[]).push(sign);   // FB87: вывеска тюрьмы
})();
function resetPrison(){
  // решётка камеры снова заперта
  prison.cellCol.open=false; prison.cellT=0; prison.cellDoor.position.y=prison.cellDoorY;
  // проломная стена и замок ворот восстанавливаются
  const w=prison.weak;
  if(w){ w.hp=10; w.col.open=false; if(!w.mesh.parent) scene.add(w.mesh);
    if(smallTargets.indexOf(w.mesh)<0) smallTargets.push(w.mesh); }   // И в мишени: сцена — не мишень, traverse собирает только при загрузке
  const l=prison.lock;
  if(l){ l.hp=3; if(!l.mesh.parent) scene.add(l.mesh);
    if(smallTargets.indexOf(l.mesh)<0) smallTargets.push(l.mesh); }
  // ворота закрываются
  prison.gateOpening=false; prison.gateT=0; prison.gateCol.open=false; prison.gateMesh.position.x=0;
}
function prisonInteract(){
  if(busted) return false;
  const p=playerState;
  if(!prison.cellCol.open && Math.abs(p.x-prison.cell.x)<1.8 && p.z>prison.cell.zIn && p.z<prison.cell.zOut && p.y<PLAT_H+2){
    prison.cellCol.open=true; zapSound(false);
    showMsg('РЕШЁТКА ВЫЛОМАНА · ПРОСТРЕЛИ ТРЕСНУВШУЮ СТЕНУ ИЛИ СБЕЙ ЗАМОК С ВОРОТ',4.5);
    return true;
  }
  return false;
}
function damagePlayer(d,killer){
  if(busted) return;
  hp-=d; lastDmgT=performance.now(); hitFlash=1;
  if(hp<=0){ hp=0; updateHpHUD(); dieByCops(killer); }
  else updateHpHUD();
}
function bustedSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime, o=actx.createOscillator(), g=actx.createGain();
  o.type='square'; o.frequency.setValueAtTime(200,t0); o.frequency.exponentialRampToValueAtTime(55,t0+0.85);
  g.gain.setValueAtTime(0.12,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.9);
  o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0+1);
}catch(e){} }
function dieByCops(killer){
  busted=true;
  playerFallT=0;   // фидбек: игрок тоже падает на бок, а не стоит под фейдом
  const msgs={cop:'ВАС ЗАМЕЛИ КОПЫ',boss:'БОСС ВЫКЛЮЧИЛ ТЕБЯ',boom:'ПОДОРВАЛСЯ НА РАКЕТЕ',car:'ТЕБЯ СБИЛА ТАЧКА',crash:'АВАРИЯ — НЕ СПРАВИЛСЯ',boar:'КАБАН ЗАДЕЛ ТЕБЯ',train:'ПАРОВОЗИК СБИЛ ТЕБЯ'};   // ФБ25: killer='train'   // car/crash не было — сбитая тачка показывала «ВАС ЗАМЕЛИ КОПЫ» (аудит-3)
  document.getElementById('wasted').textContent = msgs[killer]||msgs.cop;
  closeCasino(); closeShop(); closeMission(); stoClose(); crunClose();   // панели СТО/курьера переживали смерть: клавиши 1-8 доходили до stoPaint при driving=null (аудит-3)
  document.getElementById('wasted').style.opacity=1;
  document.getElementById('fade').style.opacity=1;
  bustedSound();
  setTimeout(()=>{
    if(driving){ if(driving.bike) bikeDismount(driving);   // на байке модель игрока — РЕБЁНОК кузова: без dismount она остаётся на байке и уезжает («воскрес в больнице, а персонажа не видно»)
      driving.player=false; driving=null; carSpeed=0; }
    cancelRace();
    taxiFail('вас задержали');
    player.g.visible=true;
    // колбаса «выпадает» при смерти: без сброса респаун в тюрьме (за пределами
    // офиса) мгновенно засчитал бы кражу и дал +$100 из ниоткуда
    if(kitchen.sausageTaken){ kitchen.sausageTaken=false; sausageG.visible=false; }
    playerFallT=-1; player.g.rotation.x=0;   // встали: падение сброшено
    const ps=playerState;
    if(killer==='cop'){   // АРЕСТ копами — тюрьма как была (камера, решётка, стена)
      ps.x=prison.cell.x; ps.z=prison.cell.zIn+1.2; ps.y=PLAT_H; ps.vy=0; ps.yaw=0; ps.spd=0; ps.pitch=0.16;
      camPos.set(ps.x,2,ps.z-6); camera.position.copy(camPos);
      clearWanted();
      resetPrison();
      showMsg('ТЮРЬМА · E — ВЫЛОМАТЬ РЕШЁТКУ',5);
    } else {              // смерть (взрыв/босс) — больница: отлежаться за $150
      ps.x=HOSP.x; ps.z=HOSP.z; ps.y=PLAT_H; ps.vy=0; ps.yaw=Math.PI/2; ps.spd=0; ps.pitch=0.16;
      camPos.set(ps.x-6,2,ps.z); camera.position.copy(camPos);
      money=Math.max(0,money-150); updateMoneyHUD();
      clearWanted();
      showMsg('БОЛЬНИЦА · ЛЕЧЕНИЕ -$150',5);
    }
    hp=100; updateHpHUD();
    homeReturnCar();   // своя тачка пережила смерть/арест — ждёт в боксе дома
    hitFlash=0; hitEl.style.opacity=0; shake=0;
    busted=false;
    document.getElementById('fade').style.opacity=0;
    setTimeout(()=>{ document.getElementById('wasted').style.opacity=0; },900);
  },1600);
}
function updatePrison(dt,now){
  if(prison.cellCol.open && prison.cellT<1){
    prison.cellT=Math.min(1,prison.cellT+dt/1.1);
    prison.cellDoor.position.y=-prison.cellT*2.95; // решётка уходит в пол
  }
  if(prison.gateOpening && prison.gateT<1){
    prison.gateT=Math.min(1,prison.gateT+dt/2.2);
    prison.gateMesh.position.x=prison.gateT*6.4;   // ворота уезжают в стену
    if(prison.gateT>0.45) prison.gateCol.open=true;
  }
  // регенерация здоровья вне боя
  if(!busted && hp>0 && hp<100 && now-lastDmgT>6000){ hp=Math.min(100,hp+3.5*dt); updateHpHUD(); }
  const ps=playerState;
  prison.hint = (!prison.cellCol.open && !driving && Math.abs(ps.x-prison.cell.x)<1.8 &&
                 ps.z>prison.cell.zIn && ps.z<prison.cell.zOut && ps.y<PLAT_H+2)
    ? 'E — ВЫЛОМАТЬ РЕШЁТКУ' : null;
  worldHint=null;
  if(!driving && !casino.open && !shop.open){
    const p=playerState;
    if(Math.abs(p.x-casinoSpot.x)<2.6 && Math.abs(p.z-casinoSpot.z)<3 && p.y>PLAT_H+3) worldHint='E — СЫГРАТЬ В БЛЕКДЖЕК';
    else if(Math.abs(p.x-shopSpot.x)<3.2 && Math.abs(p.z-shopSpot.z)<2.8 && p.y<PLAT_H+2) worldHint='E — МАГАЗИН ОРУЖИЯ';
    else if(p.y>OFFICE_LVL[7]&&p.y<OFFICE_LVL[7]+3){
      // кухня на 8-м этаже: подсказки у тарелки и холодильника
      if(cookies.length&&Math.hypot(p.x-227.4,p.z-247)<2.0) worldHint='E — СЪЕСТЬ ПЕЧЕНЬКУ';
      else if(!kitchen.sausageTaken&&Math.hypot(p.x-238,p.z-247)<2.4) worldHint='E — ВЗЯТЬ КОЛБАСУ';
    }
  }
  if(casino.open && Math.hypot(ps.x-casinoSpot.x,ps.z-casinoSpot.z)>4.5) closeCasino();
  if(shop.open && Math.hypot(ps.x-shopSpot.x,ps.z-shopSpot.z)>4.5) closeShop();
  if(now<prison.msgUntil){ msgEl.textContent=prison.msgText; msgEl.style.opacity=1; }
  else if(prison.hint||worldHint){ msgEl.textContent=worldHint||prison.hint; msgEl.style.opacity=1; }
  else msgEl.style.opacity=0;
}

// ============================================================
// ЗВЕРУШКИ (фидбек «немножко зверушек — котов и крыс»): у зелёных помоек живут
// крысы — тело-брусок, конус-голова, носик, глаза, хвостик; ЛАП НЕТ — слайдят,
// так и задумано. Коты презентабельные: уши, зелёные глаза, морда, хвост из
// двух сегментов, лапы с походкой, сидят и умываются. Паника района (выстрел/
// взрыв/сигнализация — panicAt) разгоняет и зверушек. Culling 55 м: дальние
// невидимы и не считаются — обычно рядом 1-2 помойки и пара котов.
// ============================================================
const ratFurMat=stdMat(0x8d8b86,0.95), ratPinkMat=stdMat(0xc9808a,0.8), ratEyeMat=stdMat(0x111114,0.5);
const ratBodyG=(function(){
  const a=[mkBox(0.34,0.15,0.17,-0.04,0.075,0,1,1,false)];                       // тело-брусок
  const h=new THREE.ConeGeometry(0.08,0.2,6); h.rotateZ(-Math.PI/2); h.translate(0.22,0.085,0); a.push(h);   // конус-голова, вперёд +x
  return mergeGeos(a);
})();
const ratEyeG=mergeGeos([
  (function(){ const e=new THREE.SphereGeometry(0.02,6,5); e.translate(0.27,0.115,0.055); return e; })(),
  (function(){ const e=new THREE.SphereGeometry(0.02,6,5); e.translate(0.27,0.115,-0.055); return e; })()]);
const ratNoseG=(function(){ const n=new THREE.SphereGeometry(0.022,6,5); n.translate(0.315,0.075,0); return n; })();
const ratTailG=(function(){ const t=new THREE.BoxGeometry(0.3,0.022,0.022); t.translate(-0.17,0.06,0); return t; })();
function makeRat(hx,hz){
  const g=new THREE.Group();
  g.add(new THREE.Mesh(ratBodyG,ratFurMat));
  g.add(new THREE.Mesh(ratEyeG,ratEyeMat));
  g.add(new THREE.Mesh(ratNoseG,ratPinkMat));
  const tail=new THREE.Group(); tail.position.set(-0.2,0.06,0);
  tail.add(new THREE.Mesh(ratTailG,ratPinkMat)); g.add(tail);
  g.position.set(hx,0,hz); scene.add(g);
  return {g,tail,hx,hz,head:R(0,6.28),st:'idle',t:R(0.5,2.5),flee:0,ph:R(0,6.28)};
}

// --- ПОМОЙКИ + РАССЕЛЕНИЕ (после геометрий крыс: TDZ-урок 03_cars/RAMPS) ---
const DUMP_SITES=[   // [x,z,ry,на-плите]: ВСЕ на тротуарах/во дворах, ни одной на проезжей
  // (фидбек «помойки не должны быть на дороге»): 212->216.8 стояла на z-полосе
  // дороги 201-215 у СТО — перенесена в устье аллеи; флаги трёх городских сверены
  // с groundY=0.16 — с false бак врастал в плиту тротуара по пояс.
  [28.5,450,0,true],[394.5,34,0,true],[132.5,384,0,true],[288.5,280,0,true],[236.5,332,0,true],[340.5,432,0,true],
  [181.5,216.8,Math.PI/2,true],[180.6,238,Math.PI/2,true],
  [301.5,187.5,0,true],[245,195.8,0,true],[251.5,220,Math.PI/2,true]
];
const dumpBucket=[];
// ВОЛНА 5: крашеный металл с подтеками (green_metal_rust, Poly Haven CC0) на помойки.
// Альбедо уже крашеное зелёное — цвет-множитель нейтральный (белый), иначе старый
// тёмно-зелёный умножился бы с альбедо в почти-черноту.
// ВОЛНА 9 (судья: «помойки — прежние зелёные боксы»): альбедо gmr — плоская тёмная
// зелень без читаемого рельефа. База = metal_plate_02 (mp2 из ATEX: швы плит, ржавые
// пятна, царапины) с зелёным линейным множителем + metalness/env — крашеная сталь с
// рельефом, а не цветной бокс. Коллайдеры/footprint/расселение крыс НЕ тронуты.
const dumpMat=useEnv(new THREE.MeshStandardMaterial({color:new THREE.Color(1.4,1.9,1.2),roughness:0.5,metalness:0.35,map:mp2Map,normalMap:mp2Nrm,roughnessMap:mp2Rgh,normalScale:new THREE.Vector2(1.0,1.0)}),0.5);   // волна 9 доводка: множитель светлее — швы плит читаются и в тени
const RATS=[], CATS=[];
for(const [dx,dz,ry,plate] of DUMP_SITES){
  const y=plate?PLAT_H:0;
  const body=DUMP_GEO.clone(); body.rotateY(ry); body.translate(dx,y,dz); dumpBucket.push(body);   // волна 5: запечённая Quaternius-помойка (низ y=0, h 1.25 м); проём+крышка — в модели
  const w=Math.abs(Math.cos(ry))*0.75+Math.abs(Math.sin(ry))*0.40, d=Math.abs(Math.cos(ry))*0.40+Math.abs(Math.sin(ry))*0.75;   // волна 5: полуоси footprint запечённой помойки
  colliderRects.push({x0:dx-w,z0:dz-d,x1:dx+w,z1:dz+d,h:y+1.15});
  const nR=RI(2,3);
  for(let k=0;k<nR;k++){
    // Спавн-бокс ±2.4/±2.0 накрывал сам бак (footprint w×d — ~14% точек): крысы
    // рождались ВНУТРИ помойки. Выталкиваем из footprint+0.25 по оси меньшего
    // проникновения — иначе крыса застревает в баке.
    let sx=dx+R(-2.4,2.4), sz=dz+R(-2.0,2.0);
    const ex=w+0.25, ez=d+0.25;
    if(Math.abs(sx-dx)<ex&&Math.abs(sz-dz)<ez){
      if(ex-Math.abs(sx-dx)<ez-Math.abs(sz-dz)) sx=dx+(sx<dx?-1:1)*ex;
      else sz=dz+(sz<dz?-1:1)*ez;
    }
    RATS.push(makeRat(sx,sz));
  }
}
addMerged(dumpBucket,dumpMat,true);

// --- КРЫСА: merged тело+голова, отдельно глаза/нос/хвост (4 меша на особь) ---


// --- КОТ (ФБ15-14 «на поросёнка похож»): голова — круглый череп, сужающийся к подбородку,
// короткая двойная подушка усов (НЕ рыло-коробка), розовый треугольный нос ПОСЕРЕДИНЕ лица,
// большие миндалевидные глаза со зрачками-щелями, плоские треугольные уши с розовой
// серединой, усы. Геометрии головы общие на всех котов (8 шт), масть — материал.
const CAT_COL=[0xd88a3a,0x2e2e33,0x9a9aa2,0xded8d0];
const catEyeMat=stdMat(0xa8f070,0.4);
const catPupMat=stdMat(0x121416,0.3), catPinkMat=stdMat(0xe09a9c,0.6), catWhiskMat=stdMat(0xf2eee4,0.6);
const catHeadG=(function(){
  const s=new THREE.SphereGeometry(1,14,10), a=s.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=a.getX(i), y=a.getY(i), z=a.getZ(i), low=Math.max(0,-y);
    const sx=Math.sign(x)*Math.pow(Math.abs(x),0.85), sy=Math.sign(y)*Math.pow(Math.abs(y),0.85), sz=Math.sign(z)*Math.pow(Math.abs(z),0.85);
    let X=sx*0.097*(x>0.3?0.93:1), Y=sy*0.088, Z=sz*0.1085*(1-0.3*low);   // суперэллипсоид: верх широкий (как череп кошки), низ (подбородок) уже
    if(x>0.4){   // щеки-подушки усов и подбородок — выпуклости на лице
      const dy=Y+0.038, d1=Z-0.028, d2=Z+0.028, dy2=Y+0.072;
      X+=0.010*(Math.exp(-(dy*dy/0.0007+d1*d1/0.0005))+Math.exp(-(dy*dy/0.0007+d2*d2/0.0005)))+0.008*Math.exp(-(dy2*dy2/0.00035+Z*Z/0.00045));
    }
    a.setXYZ(i,X,Y,Z);
  }
  s.computeVertexNormals();
  // уши: трёхгранные пирамидки, плоской гранью вперёд (rotateY(π/6) ставит грань к +x), тонкие, наклонены наружу
  const ears=[];
  for(const sg of [-1,1]){ const e=new THREE.ConeGeometry(0.05,0.1,3); e.rotateY(Math.PI/6); e.scale(0.5,1,1.05); e.rotateX(sg*0.15); e.translate(-0.025,0.10,sg*0.058); ears.push(e); }
  return mergeGeos([s,...ears]);
})();
const catEyeG=(function(){ const l=[]; for(const sg of [-1,1]){ const e=new THREE.SphereGeometry(0.024,8,6); e.scale(0.4,1.0,1.3); e.rotateY(sg*0.42); e.translate(0.079,0.03,sg*0.046); l.push(e); } return mergeGeos(l); })();   // крупные, анфас
const catPupG=(function(){ const l=[]; for(const sg of [-1,1]){ const p=new THREE.BoxGeometry(0.003,0.03,0.009); p.rotateY(sg*0.42); p.translate(0.0885,0.03,sg*0.046); l.push(p); } return mergeGeos(l); })();
const catNoseG=(function(){ const n=new THREE.ConeGeometry(0.019,0.012,3); n.rotateZ(Math.PI/2); n.rotateX(Math.PI/2); n.translate(0.0936,-0.03,0); return n; })();   // треугольник вершиной вниз, гранью вперёд, на морде
const catMuzG=(function(){ const m=new THREE.SphereGeometry(0.05,10,8); m.scale(0.22,0.62,1.05); m.translate(0.083,-0.038,0); return m; })();   // светлая морда-«подушка» (материал — осветлённая масть)
const catEarInG=(function(){ const l=[]; for(const sg of [-1,1]){ const e=new THREE.ConeGeometry(0.03,0.06,3); e.rotateY(Math.PI/6); e.scale(0.5,1,1.05); e.rotateX(sg*0.15); e.translate(-0.016,0.112,sg*0.058); l.push(e); } return mergeGeos(l); })();
// ФБ53-5 (урок уток 338-342): нос и внутренности ушей — ОДИН материал catPinkMat, обе формы
// запечены в вершины (мешам головы трансформации не ставятся, 1893) → сливаем ОДИН раз в общую
// на всех котов catPinkG: голова кота 7 мешей → 6 (минус 1 draw call на видимого кота; котов 8,
// катлинг 55 м; коты тень не кидают — двойного тенепрохода нет). Визуал идентичен: тот же
// материал, те же конусы, трансформы идентичны (единичные). mergeGeos диспозит входы (контракт
// 01_core:704) — catNoseG/catEarInG более нигде не используются (grep по js/); имена остаются
// только метками исходных форм. Дальнейшее слияние (7→4) требует vertexColors/смены roughness –
// это уже СМЕНА ВИЗУАЛА, сознательно не делаем (у fur/muz ещё и персональные материалы на кота).
const catPinkG=mergeGeos([catNoseG,catEarInG]);
const catWhiskG=(function(){ const l=[]; for(const sg of [-1,1]) for(const f of [-0.28,0,0.28]){ const w=new THREE.BoxGeometry(0.003,0.003,0.11); w.rotateY(sg*0.6); w.rotateX(sg*f); w.translate(0.09,-0.042,sg*0.08); l.push(w); } return mergeGeos(l); })();   // веером вперёд-в стороны
function makeCat(cx,cz,ci){
  const fur=stdMat(CAT_COL[ci%4],0.9), muz=stdMat(new THREE.Color(CAT_COL[ci%4]).lerp(new THREE.Color(0xfff4e0),0.55).getHex(),0.9);
  const g=new THREE.Group(), P={};
  // геометрия тела ЦЕНТРАМИ (высоту держит position.y): раньше cy=0.36 в геометрии
  // складывался с position.y=0.36 из updateCritters/catLegs — тело улетало на 0.72,
  // отрываясь от лап и головы («кота развалило по геометрии»)
  const body=new THREE.Mesh(mkBox(0.52,0.26,0.27,0,0,0,1,1,false),fur); g.add(body); body.position.y=0.36; P.body=body;
  const headG=new THREE.Group(); headG.position.set(0.33,0.5,0); g.add(headG); P.head=headG;   // перед = +x
  for(const [geo,mat] of [[catHeadG,fur],[catMuzG,muz],[catEyeG,catEyeMat],[catPupG,catPupMat],[catPinkG,catPinkMat],[catWhiskG,catWhiskMat]]) headG.add(new THREE.Mesh(geo,mat));
  P.legs=[];
  for(const [lx,lz] of [[0.18,0.096],[0.18,-0.096],[-0.18,0.096],[-0.18,-0.096]]){   // 0.1+0.0375 > 0.135: грань лапы торчала из бока корпуса тонкой светлой полоской
    const leg=new THREE.Mesh(mkBox(0.075,0.3,0.075,0,-0.15,0,1,1,false),fur);   // пивот у бедра
    leg.position.set(lx,0.3,lz); g.add(leg); P.legs.push(leg);
  }
  const tail1=new THREE.Group(); tail1.position.set(-0.26,0.44,0); g.add(tail1); P.tail=tail1;
  tail1.add(new THREE.Mesh(mkBox(0.2,0.05,0.05,-0.1,0.04,0,1,1,false),fur));
  const tail2=new THREE.Group(); tail2.position.set(-0.2,0.08,0); tail1.add(tail2);
  const t2=new THREE.Mesh(mkBox(0.16,0.045,0.045,-0.07,0.05,0,1,1,false),fur); t2.rotation.z=0.06; tail2.add(t2);   // ФБ14-4: излом 0.5 убран — хвост прямой
  g.position.set(cx,0,cz); scene.add(g);
  return {g,P,st:'sit',t:R(2,6),ph:R(0,6.28),head:R(0,6.28),tx:cx,tz:cz,flee:0};
}
// места: аллея (2), плаза Mindbox, у клуба, двор ДАЧИ ЖОРЫ (фидбек «кота не
// найти»: был за домом на 290,238 — переставлен на открытое 288,236.5 между
// воротами и прудом, гуляет до 4 м), больница, дворы банд (2)
CATS.push(makeCat(182.2,218,0), makeCat(183.4,240,1), makeCat(238.5,212.5,2), makeCat(243,196,3),
          makeCat(288,236.5,0), makeCat(279,188,1), makeCat(285,276,2), makeCat(130,384,3));

function critterPanic(x,z,rad){   // взрыв/выстрел/сигнализация — зверушки врассыпную
  for(const r of RATS){ const dx=r.g.position.x-x, dz=r.g.position.z-z;
    if(dx*dx+dz*dz<rad*rad){ r.flee=2.4; r.head=Math.atan2(dx,dz); } }
  for(const c of CATS){ const dx=c.g.position.x-x, dz=c.g.position.z-z;
    if(dx*dx+dz*dz<rad*rad){ c.flee=R(1.8,2.6); c.head=Math.atan2(dx,dz); } }
  for(const pg of PIGEONS){ if(pg.st==='fly') continue; const dx=pg.g.position.x-x, dz=pg.g.position.z-z;
    if(dx*dx+dz*dz<rad*rad) pigeonTakeoff(pg,x,z); }   // голуби снимаются всей стаей (п.10)
  // Шаг 4c: лесные звери разбегаются от точки паники (олени — бег 8-9 м/с, кабаны — 7.5)
  for(const d of DEER){ const dx=d.g.position.x-x, dz=d.g.position.z-z;
    if(dx*dx+dz*dz<rad*rad){ d.fleeT=Math.max(d.fleeT,R(2.5,4)); d.fleeV=Math.max(d.fleeV||0,R(8,9)); d.panic=true; d.fx=x; d.fz=z; d.st='flee'; d.head=Math.atan2(dx,dz); } }
  for(const b2 of BOARS){ if(b2.down>0) continue; const dx=b2.g.position.x-x, dz=b2.g.position.z-z;
    if(dx*dx+dz*dz<rad*rad){ b2.fleeT=Math.max(b2.fleeT,R(2,3.5)); b2.st='flee'; b2.head=Math.atan2(dx,dz); } }
}

function updateCritters(dt,now){
  const ps=playerState;
  // --- крысы: слайдят, хвост виляет; страх — от игрока <4 м и от panicAt ---
  for(const r of RATS){
    const dx=ps.x-r.g.position.x, dz=ps.z-r.g.position.z, d2=dx*dx+dz*dz;
    if(d2>3025){ r.g.visible=false; continue; }   // 55 м
    r.g.visible=true;
    if(r.flee>0) r.flee-=dt;
    else if(d2<16){ r.flee=1.4+R(0,0.8); r.head=Math.atan2(-dx,-dz); }   // dx,dz=игрок−крыса: БЕЖАТЬ ОТ игрока (было НА игрока — знак; в critterPanic dx уже «от точки» — там верно)
    if(r.flee>0){ r.st='run'; r.t=r.flee; }
    else { r.t-=dt;
      if(r.t<=0){ r.st=(r.st==='idle')?'run':'idle'; r.t=r.st==='idle'?R(1,3):R(0.4,1.1); if(r.st==='run') r.head+=R(-1.4,1.4); } }
    const spd=r.st==='run'?(r.flee>0?2.6:1.3):0;
    if(spd>0){
      let nx=r.g.position.x+Math.sin(r.head)*spd*dt, nz=r.g.position.z+Math.cos(r.head)*spd*dt;
      const hx=nx-r.hx, hz=nz-r.hz;
      if(hx*hx+hz*hz>13){ r.head=Math.atan2(r.hx-nx,r.hz-nz); }   // не дальше ~3.6 м от помойки
      // Помойка — коллайдер (h=1.31): без blocked-гейта крыса «слайдит» СКВОЗЬ бак
      // (проба: minZ 183.9 при южной грани 188.1). Занято — поворот на 1.6..3.0 рад;
      // если крыса УЖЕ внутри препятствия (спавн/толчок) — выходим насквозь, иначе замёрзла бы.
      else if(!blocked(nx,nz,0.15)){ r.g.position.x=nx; r.g.position.z=nz; }
      else if(blocked(r.g.position.x,r.g.position.z,0.15)){ r.g.position.x=nx; r.g.position.z=nz; }
      else r.head+=1.6+R(0,1.4);
    }
    r.g.position.y=groundY(r.g.position.x,r.g.position.z,ps.y+2);
    r.g.rotation.y=r.head-Math.PI/2;
    r.tail.rotation.y=Math.sin(now*0.02+r.ph)*(r.st==='run'?0.7:0.35);
  }
  // --- коты: сидят (умываются, смотрят по сторонам) / гуляют / бегут от страха ---
  for(const c of CATS){
    const dx=ps.x-c.g.position.x, dz=ps.z-c.g.position.z, d2=dx*dx+dz*dz;
    if(d2>3025){ c.g.visible=false; continue; }
    c.g.visible=true;
    const P=c.P;
    if(c.flee>0){ c.flee-=dt;
      const spd=3.2, nx=c.g.position.x+Math.sin(c.head)*spd*dt, nz=c.g.position.z+Math.cos(c.head)*spd*dt;
      if(!blocked(nx,nz,0.25)){ c.g.position.x=nx; c.g.position.z=nz; } else c.head+=2.2;
      catLegs(P,now,13);   // боб задаёт catLegs (0.36+|sin|·0.02) — перезапись константой убивала его при беге
      P.tail.rotation.z=0.06;   // ФБ14-4: выпрямлен
    } else {
      if(d2<9){ c.flee=R(1.4,2.2); c.head=Math.atan2(-dx,-dz); }   // игрок ближе 3 м — бежать ОТ (dx,dz=игрок−кот; было НА игрока)
      else if(c.st==='sit'){
        c.t-=dt; if(c.t<=0){ c.st='stroll';
          for(let i=0;i<6;i++){ c.tx=c.g.position.x+R(-4,4); c.tz=c.g.position.z+R(-4,4); if(!blocked(c.tx,c.tz,0.3)) break; }
          c.head=Math.atan2(c.tx-c.g.position.x,c.tz-c.g.position.z); }
        P.body.position.y=0.3;                                   // сидит — ниже
        for(const l of P.legs) l.rotation.x=0;
        P.head.rotation.y=Math.sin(now*0.0012+c.ph)*0.6;         // смотрит по сторонам
        P.tail.rotation.y=Math.sin(now*0.0018+c.ph)*0.4;
        P.tail.rotation.z=0.1;                                   // ФБ14-4: была «труба» 0.55 — хвост выпрямлен
      } else {   // stroll
        const ddx=c.tx-c.g.position.x, ddz=c.tz-c.g.position.z, dd=ddx*ddx+ddz*ddz;
        if(dd<0.16){ c.st='sit'; c.t=R(3,8); P.head.rotation.y=0; }
        else {
          const spd=1.05, nx=c.g.position.x+Math.sin(c.head)*spd*dt, nz=c.g.position.z+Math.cos(c.head)*spd*dt;
          if(!blocked(nx,nz,0.25)){ c.g.position.x=nx; c.g.position.z=nz; } else { c.st='sit'; c.t=R(2,5); }
          catLegs(P,now,6);   // боб — из catLegs (как во flee-ветке)
          P.tail.rotation.z=0.06;   // ФБ14-4: выпрямлен
          P.head.rotation.y=0;
        }
      }
      c.g.rotation.y=c.st==='stroll'||c.flee>0 ? c.head-Math.PI/2 : c.g.rotation.y;
      if(c.st==='sit') c.g.rotation.y=c.g.rotation.y;   // сидя не вертится
    }
    c.g.position.y=groundY(c.g.position.x,c.g.position.z,ps.y+2);
  }
  updatePigeons(dt,now);
  updateFireflies(now);   // светлячки у пруда дачи (определение — сразу после buildDacha)
}
function catLegs(P,now,rate){
  const s=Math.sin(now*0.001*rate);
  P.legs[0].rotation.x=s*0.6; P.legs[1].rotation.x=-s*0.6;
  P.legs[2].rotation.x=-s*0.6; P.legs[3].rotation.x=s*0.6;
  P.body.position.y=0.36+Math.abs(s)*0.02;
}

// ============================================================
// ГОЛУБИ (п.10 «живой город»): 8 стай по 5 птиц — плазы Mindbox, аллея,
// клуб, больница, дача и два ближайших парка. Клюют и ходят вокруг якоря;
// снимаются всей стаей от игрока <3 м (машина <7 м) и от critterPanic
// (выстрел/взрыв/сигнализация/гудок): разбег по дуге со взмахами, 4–7 с полёта,
// возврат к якорю и посадка. Модель: тело+голова+хвост одним мешем, клюв и два
// крыла — 4 меша на птицу; дальше 75 м птица не считается и не рисуется.
// ============================================================
const PIGEONS=[];
const pigBodyMat=stdMat(0x8a8f99,0.9), pigWingMat=stdMat(0x5c6068,0.9), pigBeakMat=stdMat(0xd98a2b,0.6);
const pigBodyG=(function(){ const s=new THREE.SphereGeometry(0.11,7,5); s.scale(1.35,0.85,1.0); s.translate(0,0.17,0);   // перед = +x (как у крыс/котов)
  const h=new THREE.SphereGeometry(0.07,7,5); h.translate(0.14,0.29,0);
  const t=new THREE.BoxGeometry(0.17,0.02,0.1); t.translate(-0.2,0.17,0);
  return mergeGeos([s,h,t]); })();
const pigBeakG=(function(){ const b=new THREE.ConeGeometry(0.022,0.07,5); b.rotateZ(-Math.PI/2); b.translate(0.23,0.28,0); return b; })();
const pigWingGL=(function(){ const w=new THREE.BoxGeometry(0.17,0.014,0.24); w.translate(-0.01,0,-0.12); return w; })();
const pigWingGR=(function(){ const w=new THREE.BoxGeometry(0.17,0.014,0.24); w.translate(-0.01,0,0.12); return w; })();
function makePigeon(ax,az){
  // меши НЕ строятся: g — только трансформы птицы, рисуют 4 InstancedMesh (pigInst/pigSync,
  // ФБ15-2: 4 меша × 40 птиц = до 160 draw calls). Дети — те же body/beak/wl/wr Object3D
  const g=new THREE.Group();
  const body=new THREE.Object3D(), beak=new THREE.Object3D(), wl=new THREE.Object3D(), wr=new THREE.Object3D();
  wl.position.set(0.02,0.24,0); wr.position.set(0.02,0.24,0);
  g.add(body,beak,wl,wr);
  g.position.set(ax+R(-1.5,1.5),PLAT_H,az+R(-1.5,1.5));
  PIGEONS.push({g,body,wl,wr,ax,az,st:'ground',head:R(0,6.283),t:R(0.5,3),ph:R(0,6),peck:0,fly:0,fy:0,ph2:R(0,6),land:[0,0]});
}
function pigFree(x,z,r){   // свободна ли точка (на загрузке 04 blocked() из 11 ещё не существует — через colNear из 02)
  colNear(x,z,r,_colA);
  for(const rc of _colA){ if(rc.open) continue; if(x>rc.x0-r&&x<rc.x1+r&&z>rc.z0-r&&z<rc.z1+r) return false; }
  return true;
}
function pigAnchor(x,z){   // якорь стаи: если точка занята (ларёк/фонтан/стена) — спираль до свободной
  if(pigFree(x,z,0.6)) return [x,z];
  for(let rad=1.5;rad<=9;rad+=1.5) for(let a=0;a<6.283;a+=0.8){ const px=x+Math.cos(a)*rad, pz=z+Math.sin(a)*rad; if(pigFree(px,pz,0.9)) return [px,pz]; }
  return [x,z];
}
(function(){
  const spots=[[226,218.3],[244,218.3],[182,228],[233,198.6],[276,198.6],[284,238]];
  const parks=drawParks.map(p=>[p[0]+p[2]/2+6,p[1]+p[3]/2+6,Math.hypot(p[0]+p[2]/2-234,p[1]+p[3]/2-234)]).sort((a,b)=>a[2]-b[2]).slice(0,2);
  for(const p of parks) spots.push([p[0],p[1]]);
  for(const sp of spots){ const an=pigAnchor(sp[0],sp[1]); for(let k=0;k<5;k++) makePigeon(an[0],an[1]); }
})();
// рендер стаи: 4 InstancedMesh, матрицы пишет pigSync в конце updatePigeons
const pigInst=(function(){
  const mk=(geo,mat)=>{ const m=new THREE.InstancedMesh(geo,mat,PIGEONS.length); m.frustumCulled=false; m.userData.noHit=true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  return {body:mk(pigBodyG,pigBodyMat), beak:mk(pigBeakG,pigBeakMat), wl:mk(pigWingGL,pigWingMat), wr:mk(pigWingGR,pigWingMat)};
})();
const _pigM=new THREE.Matrix4(), _pigL=new THREE.Matrix4(), _pigQ=new THREE.Quaternion(), _pigE=new THREE.Euler(), _pigS=new THREE.Vector3(1,1,1), _pigP=new THREE.Vector3(), _pigZ=new THREE.Matrix4().makeScale(0,0,0);
function pigSync(){
  const I=pigInst;
  // ФБ96-2: swap-remove по слотам: скрытые птицы не пишутся вовсе (раньше scale-0 матрица
  // и загрузка full-capacity четырёх InstancedMesh каждый кадр); count + updateRange =
  // число живых (идиома ФБ53-2: r128 сбрасывает updateRange.count=-1 после загрузки).
  let s=0;
  for(let i=0;i<PIGEONS.length;i++){ const pg=PIGEONS[i];
    if(!pg.g.visible) continue;
    pg.g.updateMatrix();   // rotation (Euler) -> quaternion обновляется автоматически (onChange)
    I.beak.setMatrixAt(s,pg.g.matrix);
    I.body.setMatrixAt(s,_pigM.multiplyMatrices(pg.g.matrix,_pigL.makeRotationZ(pg.body.rotation.z)));
    _pigP.copy(pg.wl.position); _pigQ.setFromEuler(_pigE.set(pg.wl.rotation.x,0,0));
    I.wl.setMatrixAt(s,_pigM.multiplyMatrices(pg.g.matrix,_pigL.compose(_pigP,_pigQ,_pigS)));
    _pigP.copy(pg.wr.position); _pigQ.setFromEuler(_pigE.set(pg.wr.rotation.x,0,0));
    I.wr.setMatrixAt(s,_pigM.multiplyMatrices(pg.g.matrix,_pigL.compose(_pigP,_pigQ,_pigS)));
    s++;
  }
  I.body.count=s; I.beak.count=s; I.wl.count=s; I.wr.count=s;
  const ur=s*16;
  I.body.instanceMatrix.updateRange.count=ur; I.beak.instanceMatrix.updateRange.count=ur;
  I.wl.instanceMatrix.updateRange.count=ur; I.wr.instanceMatrix.updateRange.count=ur;
  I.body.instanceMatrix.needsUpdate=true; I.beak.instanceMatrix.needsUpdate=true; I.wl.instanceMatrix.needsUpdate=true; I.wr.instanceMatrix.needsUpdate=true;
}
function pigeonTakeoff(pg,x,z){   // x,z — источник страха: прочь от него
  pg.st='fly'; pg.t=0; pg.fly=R(2.5,4); pg.fy=R(3.5,6.5);
  pg.head=Math.atan2(pg.g.position.x-x,pg.g.position.z-z)+R(-0.9,0.9);
  for(let k=0;k<6;k++){ const a=k*1.047+pg.ph2, lx=pg.ax+Math.sin(a)*2.5, lz=pg.az+Math.cos(a)*2.5;   // точка посадки — не в стене
    if(!blocked(lx,lz,0.2)||k===5){ pg.land[0]=lx; pg.land[1]=lz; break; } }
}
function updatePigeons(dt,now){
  const ps=playerState, car=(driving&&!driving.dead)?driving:null;
  for(const pg of PIGEONS){
    const dx=ps.x-pg.g.position.x, dz=ps.z-pg.g.position.z, d2=dx*dx+dz*dz;
    if(d2>5625){   // 75 м: не считается и не рисуется; летящая «долетает» мгновенно
      pg.g.visible=false;
      if(pg.st==='fly'){ pg.st='ground'; pg.g.rotation.set(0,0,0); pg.g.position.set(pg.ax,PLAT_H,pg.az); }
      continue;
    }
    pg.g.visible=true;
    if(pg.st==='ground'){
      if(d2<(car?49:9)){ pigeonTakeoff(pg,ps.x,ps.z); }
      else {
        pg.t-=dt;
        if(pg.t<=0){ pg.peck=pg.peck>0?0:1; pg.t=pg.peck?R(0.6,1.6):R(0.8,2.2); if(!pg.peck) pg.head+=R(-1.6,1.6); }
        if(!pg.peck){ const spd=0.55, nx=pg.g.position.x+Math.sin(pg.head)*spd*dt, nz=pg.g.position.z+Math.cos(pg.head)*spd*dt;
          const hx=nx-pg.ax, hz=nz-pg.az;
          if(hx*hx+hz*hz>25||blocked(nx,nz,0.12)) pg.head=Math.atan2(pg.ax-nx,pg.az-nz)+R(-0.6,0.6);   // край участка или стена — разворот
          else { pg.g.position.x=nx; pg.g.position.z=nz; } }
        if(!pg.placed){ pg.placed=true; if(blocked(pg.g.position.x,pg.g.position.z,0.15)){ pg.g.position.x=pg.ax; pg.g.position.z=pg.az; } }   // старт в стене — к якорю
        pg.g.position.y=groundY(pg.g.position.x,pg.g.position.z,ps.y+2);
        pg.g.rotation.set(0,pg.head-Math.PI/2,0);
        pg.body.rotation.z=pg.peck?-0.55*(0.6+0.4*Math.sin(now*0.02+pg.ph)):0;   // клюёт
        pg.wl.rotation.x=0; pg.wr.rotation.x=0;
      }
    } else {   // полёт: подъём → крейсер → возврат к точке посадки
      pg.t+=dt;
      const back=pg.t>pg.fly;
      let dd=99;
      if(back){ const pdx=pg.land[0]-ps.x, pdz=pg.land[1]-ps.z;
        if(pdx*pdx+pdz*pdz<16){ const ax=pg.ax-ps.x, az=pg.az-ps.z, al=Math.hypot(ax,az)||1; pg.land[0]=pg.ax+ax/al*5; pg.land[1]=pg.az+az/al*5;
          if(blocked(pg.land[0],pg.land[1],0.2)){ pg.land[0]=pg.ax; pg.land[1]=pg.az; } }   // игрок у точки посадки — садимся с другой стороны
        const ddx=pg.land[0]-pg.g.position.x, ddz=pg.land[1]-pg.g.position.z; dd=Math.hypot(ddx,ddz)||0.01;
        pg.head=Math.atan2(ddx,ddz);
        if(dd<1.2){ pg.st='ground'; pg.t=R(0.5,2); pg.g.rotation.x=0; pg.wl.rotation.x=0; pg.wr.rotation.x=0; pg.boost=0; continue; } }
      const spd=back?9:8.5;
      if(((pg.t*4)|0)!==(((pg.t-dt)*4)|0)) pg.blk=blocked(pg.g.position.x+Math.sin(pg.head)*3.5,pg.g.position.z+Math.cos(pg.head)*3.5,0.2);   // стена впереди? (4 раза/с)
      if(pg.blk&&!back) pg.head+=1.1;   // крейсер: отворот от стены; возврат: прямо, но выше
      pg.g.position.x+=Math.sin(pg.head)*spd*dt; pg.g.position.z+=Math.cos(pg.head)*spd*dt;
      const lift=back?CL(dd/7,0.15,1):CL(pg.t/1.2,0,1);   // у земли — снижается
      pg.boost=CL((pg.boost||0)+((pg.blk&&back)?dt*5:-dt*3),0,1);
      pg.g.position.y=groundY(pg.g.position.x,pg.g.position.z,ps.y+3)+lift*pg.fy+pg.boost*9;
      pg.g.rotation.set(back?0.12:-0.18, pg.head-Math.PI/2, 0);
      const f=Math.sin(now*0.024+pg.ph)*0.95; pg.wl.rotation.x=f; pg.wr.rotation.x=-f;
    }
  }
  pigSync();
}

// ============================================================
// РЕПЛИКИ НАД ПЕДАМИ (п.10): пул из 8 спрайтов-«пузырей» постоянного
// экранного размера (sizeAttenuation=false), текст рисуется на канвасе при
// назначении. say(p,текст) — над конкретным педом; sayNear(x,z,r,почему) —
// одна реплика ближайшего «гражданского» + общий кулдаун 0.7 с (без спама от
// автоматных очередей). Триггеры: выстрел/взрыв/сигнализация/гудок (panicAt с
// «почему»), угон (водитель), подъём розыска (коп), двор банды, фоновая
// болтовня раз в 9–16 с.
// ============================================================
const SAY_LINES={
  shot:['БЕГИ!','СТРЕЛЯЮТ!','ПОЛИЦИЯ!','А-А-А!','Ложись!','Псих какой-то!'],
  boom:['БЕГИ!!!','ЧТО ЭТО БЫЛО?!','Граната!','ОГОНЬ!'],
  alarm:['Сигнализация!','Чужая тачка!','Угон!','Опять эта машина!'],
  horn:['Куда сигналишь?!','Сам дурак!','Есть уши?!','Дай пройти!'],
  drunk:['Пьяный за рулём!','Псих!','Берегись!'],
  jack:['МОЯ ТАЧКА!','ПОМОГИТЕ!','Верни тачку!','А-А-А!'],
  cop:['СТОЯТЬ! ПОЛИЦИЯ!','Стоять — стрелять буду!','Отойди от машины!'],
  gang:['Чужак!','Мочи его!','Со двора!'],
  amb:['Дела неважные…','Опять этот неон…','Слышал про Mindbox?','Кофе бы…','Куда все бегут?','Ноги гудят.','Дождь будет.','Не трогай меня.','Какой-то день…']
};
const SAY={pool:[],cd:0,amb:7,n:0};
(function(){
  for(let i=0;i<8;i++){
    const cvl=document.createElement('canvas'); cvl.width=256; cvl.height=72;
    const tex=new THREE.CanvasTexture(cvl); tex.encoding=THREE.sRGBEncoding; tex.minFilter=THREE.LinearFilter;
    const m=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,fog:false,opacity:0,sizeAttenuation:false});
    const sp=new THREE.Sprite(m); sp.scale.set(0.5,0.14,1); sp.visible=false; sp.renderOrder=30; scene.add(sp);
    SAY.pool.push({sp,ctx:cvl.getContext('2d'),tex,p:null,t:0});
  }
})();
function say(p,txt,dur){
  if(!p||!p.g) return;
  let L=null; for(const l of SAY.pool){ if(!l.p){ L=l; break; } }   // свободный, иначе — самый «старый»
  if(!L){ L=SAY.pool[0]; for(const l of SAY.pool) if(l.t<L.t) L=l; }
  const x=L.ctx; x.clearRect(0,0,256,72);
  let fs=27; x.font='700 '+fs+'px Arial'; let tw=x.measureText(txt).width;
  if(tw>214){ fs=Math.max(15,Math.floor(fs*214/tw)); x.font='700 '+fs+'px Arial'; tw=x.measureText(txt).width; }
  const bw=Math.min(248,tw+28), b0=(256-bw)/2;
  x.fillStyle='rgba(8,10,16,0.84)'; x.beginPath();
  x.moveTo(b0+12,5); x.lineTo(b0+bw-12,5); x.quadraticCurveTo(b0+bw,5,b0+bw,17); x.lineTo(b0+bw,45); x.quadraticCurveTo(b0+bw,57,b0+bw-12,57);
  x.lineTo(136,57); x.lineTo(128,70); x.lineTo(120,57); x.lineTo(b0+12,57); x.quadraticCurveTo(b0,57,b0,45); x.lineTo(b0,17); x.quadraticCurveTo(b0,5,b0+12,5);
  x.closePath(); x.fill();
  x.fillStyle='#f2f4f8'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(txt,128,32);
  L.tex.needsUpdate=true; L.p=p; L.t=dur||2.4; L.txt=txt; L.sp.visible=true; L.sp.material.opacity=1; SAY.n++;
}
function sayNear(x,z,rad,why){
  if(SAY.cd>0) return null;
  let best=null, bd=rad*rad;
  for(const p of activePeds){ if(p.cop||p.gang||p.guard||p.courier||p.boss||p.seated||p.idle||p.dance||p.px===undefined||p.down>0) continue;
    const dx=p.g.position.x-x, dz=p.g.position.z-z, d2=dx*dx+dz*dz; if(d2<bd){ bd=d2; best=p; } }
  if(!best) return null;
  SAY.cd=0.7; say(best,CH(SAY_LINES[why]||SAY_LINES.amb)); return best;
}
function updateSay(dt){
  if(SAY.cd>0) SAY.cd-=dt;
  for(const L of SAY.pool){ if(!L.p) continue;
    L.t-=dt;
    if(L.t<=0||L.p.dead){ L.p=null; L.sp.visible=false; continue; }
    if(!L.p.g.visible){ L.sp.visible=false; continue; }
    L.sp.visible=true;
    L.sp.position.set(L.p.g.position.x, L.p.g.position.y+(L.p.down>0?0.45:2.08), L.p.g.position.z);
    L.sp.material.opacity=Math.min(1,L.t/0.4);
  }
}

// ============================================================
// ШАГ 1b — «РАЙОНЫ: ПЯТЬ ОРИЕНТИРОВ» + ПАРК «ДВОЙНОЙ»
// По одному крупному ориентиру на район в СВОБОДНЫХ кварталах (флаги и обоснование
// выбора — в genCity, 02_map): ДОКИ (8,8) · ШКОЛА (0,4) · ВОКЗАЛ (4,7) · РЫНОК (3,1) ·
// ПАРК (1,5)+(1,6) через аллею z=312. Всё — merged-геометрия в ЛОКАЛЬНЫХ бакетах +
// addMerged (глобальные бакеты 02 слиты ДО загрузки 04 — пуши в них терялись, урок
// антенны аллеи). НОВЫХ источников света НЕТ (число константно; фонари парка —
// статично в реестре streetLamps, 02). Коллизии честные: у твёрдого — colliderRects;
// пруд/рельсы/навесы/кровли — без коллайдеров. Проверка — temp/probe_map_1b.py.
// ============================================================
(function lmBuild(){
  const Y=PLAT_H;
  const lmPathMat=new THREE.MeshStandardMaterial({color:0x9a8a6a,roughness:0.95});   // грунтовая дорожка (как у дачи)
  // --- табличка (образец DUST DINER, 02): канвас 512x128, кегль автоподгоном по measureText
  // (урок «ГОРОДСКАЯ БОЛЬНИЦА»/«ДОМ»), rawColorMat MeshBasic — свет не тратит, noHit.
  function lmSign(text,x,y,z,yaw,wM,hM,col,bg){
    const [cvS,cxS]=cvw(512,128);
    cxS.fillStyle=bg||'#0c0f14'; cxS.fillRect(0,0,512,128);
    let fs=64; cxS.font='700 '+fs+'px Arial';
    while(cxS.measureText(text).width>456&&fs>16){ fs-=2; cxS.font='700 '+fs+'px Arial'; }
    cxS.fillStyle=col||'#e8eef4'; cxS.textAlign='center'; cxS.textBaseline='middle';
    cxS.fillText(text,256,66);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(wM,hM),
      rawColorMat(new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cvS),side:THREE.DoubleSide}),'lmSign'+text));
    m.position.set(x,y,z); m.rotation.y=yaw; m.userData.noHit=true; scene.add(m); return m;
  }
  // --- скамейка: сиденье+спинка+ноги в локальный бакет; коллайдер по AABB (любой yaw)
  function lmBench(bk,x,z,yaw){
    const c=Math.cos(yaw), s=Math.sin(yaw);
    const put=(w,h,d,ox,oy,oz)=>{ const g=new THREE.BoxGeometry(w,h,d).toNonIndexed();
      g.rotateY(yaw); g.translate(x+ox*c+oz*s, Y+oy, z-ox*s+oz*c); bk.push(g); };
    put(1.7,0.08,0.46, 0,0.45,0);        // сиденье
    put(1.7,0.50,0.08, 0,0.72,-0.21);    // спинка (локальный -z)
    put(0.10,0.45,0.42, -0.75,0.22,0);   // ноги
    put(0.10,0.45,0.42,  0.75,0.22,0);
    const hx=0.85*Math.abs(c)+0.25*Math.abs(s), hz=0.85*Math.abs(s)+0.25*Math.abs(c);
    colliderRects.push({x0:x-hx,z0:z-hz,x1:x+hx,z1:z+hz,h:Y+0.75});
  }
  // --- дерево (образец addTree, 02, но в ЛОКАЛЬНЫЕ бакеты): ствол + икосаэдр-крона, 3 оттенка
  function lmTree(bk,x,z,s){
    bk.trunk.push(CYL(0.16*s,0.3*s,1.8*s,6).translate(x,Y+0.9*s,z));
    const f=new THREE.IcosahedronGeometry(1.35*s,0); f.scale(1,1.15,1);
    f.translate(x+R(-0.2,0.2), Y+2.0*s+R(0,0.5), z+R(-0.2,0.2));
    CH([bk.a,bk.b,bk.c]).push(f);
  }
  const newTrees=()=>({trunk:[],a:[],b:[],c:[]});
  function mergeTrees(bk){
    addMerged(bk.trunk,trunkMat,true);
    addMerged(bk.a,leafAMat,false); addMerged(bk.b,leafBMat,false); addMerged(bk.c,leafCMat,false);
  }

  // ================= ДОКИ «ВОСТОЧНЫЕ ДОКИ» (8,8) =================
  // Три низких корпуса с воротами на юг + 9 штабелей контейнеров (проезды между штабелями
  // 4.0 м, между рядами 4.6 м, боковые въезды к корпусам 4.5/4.1 м — ВСЕ >= 4 м) +
  // портальный кран (балка над проездом на y=13, коллайдеры только у опор).
  // Коллайдеры: корпуса/штабеля/опоры.
  (function dock(){
    const wallB=[], roofB=[], gateB=[], gateF=[], craneB=[];
    const CON_COL=[0xa3402f,0x2f5d8a,0x3a7d44,0xc96a1f,0x6a7076];   // ржавый/синий/зелёный/оранжевый/серый
    const contB=CON_COL.map(()=>[]);
    const WH=[[427.5,436.5,5.0],[437.7,446.7,5.8],[447.9,456.9,5.0]];   // [x0,x1,h] — корпуса z 427..433.5
    for(const [wx0,wx1,wh] of WH){
      const cx=(wx0+wx1)/2;
      wallB.push(mkBox(wx1-wx0,wh,6.5,cx,Y+wh/2,430.25,7.2,14.4,true));   // бетонные стены (промфасад)
      roofB.push(mkBox(wx1-wx0+0.4,0.25,6.9,cx,Y+wh+0.12,430.25,1,1,false));   // плита кровли
      for(const [pw,pd,px2,pz2] of [[wx1-wx0+0.4,0.18,cx,433.6],[wx1-wx0+0.4,0.18,cx,426.9],[0.18,6.9,wx0-0.11,430.25],[0.18,6.9,wx1+0.11,430.25]])
        roofB.push(mkBox(pw,0.45,pd,px2,Y+wh+0.45,pz2,1,1,false));   // парапет
      for(const gx of [cx-2.8,cx,cx+2.8]){   // ворота: тёмное полотно + лента-перемычка (южный фасад)
        gateB.push(mkBox(2.6,2.8,0.12,gx,Y+1.4,433.56,1,1,false));
        gateF.push(mkBox(3.0,0.28,0.18,gx,Y+2.95,433.6,1,1,false));
      }
      colliderRects.push({x0:wx0,z0:427,x1:wx1,z1:433.5,h:Y+wh});
      floorRects.push({x0:wx0,z0:427,x1:wx1,z1:433.5,h:Y+wh+0.25});
      drawBuild.push([wx0,427,wx1-wx0,6.5]);
    }
    // штабеля контейнеров: 3 ряда × 3 штабеля; ПОПЕРЁЧНЫЕ проезды между штабелями РОВНО 4.0 м
    // (x 430.4..434.4 и 440.3..444.3 — фидбек-план «проходы для машины >=4 м»), между рядами 4.6 м
    const ROWZ=[440.5,447.5,454.5], STACKX=[427.45,437.35,447.25];
    for(const cz of ROWZ)for(const cx of STACKX){
      const n=RI(1,3), ci=RI(0,4);
      for(let l=0;l<n;l++) contB[(ci+l)%5].push(mkBox(5.9,2.6,2.4,cx,Y+l*2.6+1.3,cz,1,1,false));
      colliderRects.push({x0:cx-2.95,z0:cz-1.2,x1:cx+2.95,z1:cz+1.2,h:Y+n*2.6});
    }
    // портальный кран: опоры вдоль фасадов корпусов (z 433.9..434.7 — НЕ в проездах), балка y 13..14.2
    const craneMat=new THREE.MeshStandardMaterial({color:0xd9a13b,roughness:0.55,metalness:0.35});
    for(const lx of [428.6,454.6]){
      craneB.push(mkBox(0.8,13,0.8,lx,Y+6.5,434.3,1,1,false), mkBox(1.4,0.5,1.4,lx,Y+0.25,434.3,1,1,false));
      colliderRects.push({x0:lx-0.4,z0:433.9,x1:lx+0.4,z1:434.7,h:Y+13});
    }
    craneB.push(mkBox(32,1.2,1.2,442,Y+13.6,434.3,1,1,false));   // балка x 426..458
    craneB.push(mkBox(1.6,0.9,1.6,440,Y+12.6,434.3,1,1,false));   // тележка
    for(const cx2 of [439.4,440.6]) craneB.push(CYL(0.03,0.03,3.4,4).translate(cx2,Y+10.5,434.3));   // канаты
    craneB.push(mkBox(6,0.35,2.4,440,Y+8.65,434.3,1,1,false));   // спредер (низ 8.6 > макс. штабель 7.96)
    addMerged(craneB,craneMat,true);
    const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.22,8,6),antennaBlinkMat);
    beacon.position.set(442,Y+14.4,434.3); beacon.userData.noHit=true; scene.add(beacon);   // общий материал — света нет
    lmSign('ВОСТОЧНЫЕ ДОКИ',442.2,Y+4.2,426.85,Math.PI,8.6,1.6,'#d9a13b');   // северный фасад W2 — к дороге z=416
    CON_COL.forEach((c,k)=>addMerged(contB[k],new THREE.MeshStandardMaterial({color:c,roughness:0.8,metalness:0.25}),true));
    addMerged(wallB,facadeMats[0],true);
    addMerged(roofB,roofIndMat,true);
    addMerged(gateB,shopDarkMat,false);
    addMerged(gateF,shopBandMat,false);
    LM_MARKS.push({x:442,z:441,label:'ДОКИ',col:'#d9a13b'});
  })();

  // ================= ШКОЛА (0,4) =================
  // 2-3-этажный корпус: главный зал 3 этажа (штукатурка) + спортзал 2 этажа (кирпич),
  // большой двор под оградой с калиткой (порог коллайдера Y+1.05=1.21 выше апекса
  // прыжка 1.10 — урок buildHome), спортивная площадка, скамейки, дорожка, деревья.
  (function school(){
    const wallSt=[], wallBr=[], roofB=[], doorB=[], canB=[], fencePost=[], fenceRail=[], woodB=[], markB=[], pathB=[];
    const treeB=newTrees();
    // главный зал: x 12..34, z 219..226.5, 3 этажа (10.8)
    wallSt.push(mkBox(22,10.8,7.5,23,Y+5.4,222.75,7.2,14.4,true));
    roofB.push(mkBox(22.4,0.25,7.9,23,Y+10.92,222.75,1,1,false));
    for(const [pw,pd,px2,pz2] of [[22.4,0.18,23,226.6],[22.4,0.18,23,218.9],[0.18,7.9,11.9,222.75],[0.18,7.9,34.1,222.75]])
      roofB.push(mkBox(pw,0.5,pd,px2,Y+11.3,pz2,1,1,false));   // парапет
    colliderRects.push({x0:12,z0:219,x1:34,z1:226.5,h:Y+10.8});
    floorRects.push({x0:12,z0:219,x1:34,z1:226.5,h:Y+11.21});   // пол = верх плиты кровли (10.92+0.125+0.16)
    drawBuild.push([12,219,22,7.5]);
    // спортзал-пристройка: x 34.5..41, z 219..233, 2 этажа (7.2)
    wallBr.push(mkBox(6.5,7.2,14,37.75,Y+3.6,226,7.2,14.4,true));
    roofB.push(mkBox(6.9,0.25,14.4,37.75,Y+7.32,226,1,1,false));
    colliderRects.push({x0:34.5,z0:219,x1:41,z1:233,h:Y+7.2});
    floorRects.push({x0:34.5,z0:219,x1:41,z1:233,h:Y+7.45});   // пол = верх плиты кровли спортзала
    drawBuild.push([34.5,219,6.5,14]);
    // вход (южный фасад зала): дверь + навес + ступень
    doorB.push(mkBox(2.4,2.6,0.14,23,Y+1.3,226.58,1,1,false));
    canB.push(mkBox(4.4,0.22,1.7,23,Y+2.95,227.3,1,1,false), mkBox(3.6,0.14,1.1,23,Y+0.07,227.2,1,1,false));
    // ограда по edge+0.5 (столбики + двойная перекладина), калитка x 24..27 на юге
    function fenceRun(x,z,len,horiz){
      fenceRail.push(mkBox(horiz?len:0.09,0.09,horiz?0.09:len,x,Y+0.55,z,1,1,false));
      fenceRail.push(mkBox(horiz?len:0.09,0.09,horiz?0.09:len,x,Y+0.95,z,1,1,false));
      const n=Math.max(1,Math.round(len/2.4));
      for(let k=0;k<=n;k++){ const px2=horiz?x-len/2+k*(len/n):x, pz2=horiz?z:z-len/2+k*(len/n);
        fencePost.push(mkBox(0.14,1.15,0.14,px2,Y+0.57,pz2,1,1,false)); }
    }
    fenceRun(26,215.5,37,true);       // север x 7.5..44.5
    fenceRun(7.5,234,37,false);       // запад z 215.5..252.5
    fenceRun(44.5,234,37,false);      // восток
    fenceRun(15.75,252.5,16.5,true);  // юг до калитки x 7.5..24
    fenceRun(35.75,252.5,17.5,true);  // юг после калитки x 27..44.5
    // коллайдеры забора: порог Y+1.05=1.21 выше апекса прыжка 0.16+0.94=1.10 (урок buildHome)
    colliderRects.push({x0:7.4,z0:215.4,x1:44.6,z1:215.6,h:Y+1.35});
    colliderRects.push({x0:7.4,z0:215.4,x1:7.6,z1:252.6,h:Y+1.35});
    colliderRects.push({x0:44.4,z0:215.4,x1:44.6,z1:252.6,h:Y+1.35});
    colliderRects.push({x0:7.4,z0:252.4,x1:24.0,z1:252.6,h:Y+1.35});
    colliderRects.push({x0:27.0,z0:252.4,x1:44.6,z1:252.6,h:Y+1.35});
    fencePost.push(mkBox(0.2,2.6,0.2,24,Y+1.3,252.5,1,1,false), mkBox(0.2,2.6,0.2,27,Y+1.3,252.5,1,1,false));   // столбы калитки
    // спортивная площадка: ворота ×2 + центральный круг
    for(const gx of [16,36]){
      markB.push(CYL(0.06,0.06,1.5,6).translate(gx-1.6,Y+0.75,238), CYL(0.06,0.06,1.5,6).translate(gx+1.6,Y+0.75,238));
      markB.push(mkBox(3.3,0.12,0.12,gx,Y+1.5,238,1,1,false));
    }
    const ring=new THREE.RingGeometry(2.6,2.9,28).toNonIndexed(); ring.rotateX(-Math.PI/2); ring.translate(26,Y+0.03,238);
    markB.push(ring);
    // скамейки вдоль ограды + дорожка от калитки к входу + деревья по углам двора
    lmBench(woodB,9.6,232,Math.PI/2); lmBench(woodB,9.6,238,Math.PI/2); lmBench(woodB,9.6,244,Math.PI/2);
    lmBench(woodB,38.6,244,-Math.PI/2);
    pathB.push(mkBox(2.4,0.06,25.5,25.5,Y+0.03,239.75,1,1,false));
    for(const [tx,tz] of [[10.5,248],[39.5,247],[10.5,229],[40.5,237]]) lmTree(treeB,tx,tz,R(0.9,1.4));
    lmSign('ШКОЛА №9',23,Y+4.3,226.66,0,6,1.2,'#cfe4f2');       // фасад над входом
    lmSign('ШКОЛА №9',25.5,Y+2.05,252.62,0,3.4,0.85,'#cfe4f2'); // калитка — к дороге z=260
    addMerged(wallSt,facadeMats[3],true);
    addMerged(wallBr,facadeMats[2],true);
    addMerged(roofB,roofIndMat,true);
    addMerged(doorB,shopDarkMat,false);
    addMerged(canB,shopBandMat,false);
    addMerged(fencePost,poleMat,true);
    addMerged(fenceRail,propWoodMat,false);
    addMerged(markB,markWMat,false);
    addMerged(woodB,propWoodMat,true);
    addMerged(pathB,lmPathMat,false);
    mergeTrees(treeB);
    LM_MARKS.push({x:26,z:236,label:'ШКОЛА',col:'#cfe4f2'});
  })();

  // ================= СКВЕР «СТАРЫЙ ВОКЗАЛ» (4,7) — ФБ27 =================
  // Здание с часовой башней переехало к настоящей железной дороге — станция «ЮЖНАЯ»
  // (квартал (6,9), билдер southStation ниже; короткие декоративные рельсы УДАЛЕНЫ).
  // Квартал (4,7) остаётся исключённым из застройки genCity — теперь это сквер.
  (function oldStationPark(){
    const woodB=[], treeB=newTrees();
    for(const [tx,tz] of [[219.5,375.5],[234,374.5],[248.5,375.5],[219.5,404.5],[248.5,404.5],[221,390],[247,390]])
      lmTree(treeB,tx,tz,R(1,1.3));
    lmBench(woodB,229,392,Math.PI/2); lmBench(woodB,239,392,Math.PI/2); lmBench(woodB,234,399,0);
    addMerged(woodB,propWoodMat,true);
    mergeTrees(treeB);
    LM_MARKS.push({x:234,z:392,label:'СКВЕР',col:'#7da05a'});
  })();

  // ================= ВОКЗАЛ «ЮЖНАЯ» (6,9) — ФБ27 =================
  // Здание с часовой башней у настоящей железной дороги: зал x 322..350, z 486..501
  // (сразу за платформой), башня на северном торце (x 333..339, z 480..486.6, врезана
  // в зал — копланарных граней нет), навес над платформой x 313.9..320.1, z 483..515
  // (стойки на кромке плиты x=319.6; поезд 2.6 м проходит под кромкой 4.8 м свободно),
  // вход с западной стены — к перрону. Квартал (6,9) исключён из застройки genCity
  // (02, isStation2). Отметка ВОКЗАЛ на картах — у платформы (317.5,500).
  (function southStation(){
    const wallB=[], wallT=[], roofB=[], canB=[], postB=[], finB=[], doorB=[], canE=[], woodB=[], faceB=[], handB=[];
    const treeB=newTrees();
    const PT=0.52;   // верх платформенной плиты (floorRect) — стойки навеса стоят на ней
    const stRoof=new THREE.MeshStandardMaterial({color:0x4d5866,roughness:0.9,flatShading:true});   // сланец старого города
    const canMat=new THREE.MeshStandardMaterial({color:0x3a3f46,roughness:0.6,metalness:0.4});
    const clockFaceMat=new THREE.MeshStandardMaterial({color:0xf2ead8,roughness:0.5});
    // главный зал: 28(x)×15(z), 2 этажа (7.2), кирпич, двускатная кровля коньком вдоль x
    wallB.push(mkBox(28,7.2,15,336,Y+3.6,493.5,7.2,14.4,true));
    const rg=gableGeo(15,28,2.8); rg.rotateY(Math.PI/2); rg.translate(336,Y+7.2,493.5); roofB.push(rg);
    colliderRects.push({x0:322,z0:486,x1:350,z1:501,h:Y+7.2});   // floorRect нет: кровля двускатная, ходить сверху негде
    drawBuild.push([322,486,28,15]);
    // часовая башня: shaft 16 м + циферблатный ярус + карниз + пирамида + шпиль
    wallT.push(mkBox(6,16,6.6,336,Y+8,483.3,7.2,14.4,true));
    wallT.push(mkBox(6.6,3.6,7.2,336,Y+17.8,483.3,7.2,14.4,true));
    wallT.push(mkBox(7,0.3,7.6,336,Y+19.75,483.3,1,1,false));   // карниз
    const py=new THREE.ConeGeometry(4.7,3,4).toNonIndexed(); py.rotateY(Math.PI/4); py.translate(336,Y+21.25,483.3); roofB.push(py);
    colliderRects.push({x0:333,z0:480,x1:339,z1:486.6,h:Y+19.6});   // floorRect нет: верх занят пирамидой/шпилем
    drawBuild.push([333,480,6,6.6]);
    finB.push(CYL(0.05,0.12,1.3,6).translate(336,Y+23.3,483.3));
    const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.18,8,6),antennaBlinkMat);
    beacon.position.set(336,Y+24,483.3); beacon.userData.noHit=true; scene.add(beacon);
    // циферблаты ×4 стороны: белый диск + тёмный ободок + стрелки 10:10 (да/нет стороны — зеркальный угол)
    for(const [fx,fz,side] of [[336,486.62,0],[336,479.98,1],[339.32,483.3,2],[332.68,483.3,3]]){
      const xFace=side>=2, hA=(side%2===0?60:-60)*Math.PI/180, mA=-hA;
      const d=new THREE.CylinderGeometry(1.5,1.5,0.06,20).toNonIndexed();
      if(xFace) d.rotateZ(Math.PI/2); else d.rotateX(Math.PI/2);
      d.translate(fx,Y+17.8,fz); faceB.push(d);
      const rim=new THREE.TorusGeometry(1.5,0.1,6,24).toNonIndexed();
      if(xFace) rim.rotateY(Math.PI/2);
      rim.translate(fx,Y+17.8,fz); handB.push(rim);
      const nx=xFace?(side===2?0.07:-0.07):0, nz=xFace?0:(side===0?0.07:-0.07);
      const mkHand=(w,h,ang)=>{ const g=new THREE.BoxGeometry(xFace?0.05:w,h,xFace?w:0.05).toNonIndexed();
        g.translate(0,h/2-0.1,0); if(xFace) g.rotateX(ang); else g.rotateZ(ang);
        g.translate(fx+nx,Y+17.8,fz+nz); handB.push(g); };
      mkHand(0.09,0.95,hA); mkHand(0.07,1.25,mA);
    }
    // навес над платформой: кровля + кромки вдоль длинных сторон; стойки на кромке плиты
    canB.push(mkBox(6.2,0.45,32,317,PT+4.52,499,1,1,false));
    canB.push(mkBox(0.14,0.55,32.4,313.97,PT+4.5,499,1,1,false), mkBox(0.14,0.55,32.4,320.23,PT+4.5,499,1,1,false));
    for(const pz of [487.5,492.5,497.5,502.5,507.5,512]){
      postB.push(CYL(0.13,0.16,4.3,8).translate(319.6,PT+2.15,pz));
      colliderRects.push({x0:319.4,z0:pz-0.2,x1:319.8,z1:pz+0.2,h:PT+4.3});
    }
    // вход с западной стены (к перрону): дверь + навесик + ступень + вывеска
    doorB.push(mkBox(0.14,2.8,2.4,321.93,Y+1.4,493.5,1,1,false));
    canE.push(mkBox(1.8,0.25,4,321.1,Y+3.3,493.5,1,1,false), mkBox(1.2,0.12,3.4,321.4,Y+0.06,493.5,1,1,false));
    lmSign('ВОКЗАЛ ЮЖНАЯ',321.8,Y+4.9,493.5,-Math.PI/2,7.5,1.4,'#e0b070');   // лицом на запад (к путям/платформе)
    // двор: скамейки против восточной стены + деревья по углам
    lmBench(woodB,352.5,493,-Math.PI/2); lmBench(woodB,352.5,498.5,-Math.PI/2);
    lmTree(treeB,324.5,483.5,R(1,1.3)); lmTree(treeB,347.5,483.5,R(1,1.3));
    lmTree(treeB,324.5,503.5,R(1,1.3)); lmTree(treeB,347.5,503.5,R(1,1.3));
    addMerged(wallB,facadeMats[2],true);
    addMerged(wallT,facadeMats[1],true);
    addMerged(roofB,stRoof,true);
    addMerged(canB,canMat,true);
    addMerged(postB,poleMat,true);
    addMerged(finB,markWMat,false);
    addMerged(doorB,shopDarkMat,false);
    addMerged(canE,shopBandMat,false);
    addMerged(woodB,propWoodMat,true);
    addMerged(faceB,clockFaceMat,false);
    addMerged(handB,shopDarkMat,false);
    mergeTrees(treeB);
    LM_MARKS.push({x:317.5,z:500,label:'ВОКЗАЛ',col:'#e0b070'});
  })();

  // ================= ФБ28: КПП станции «ЮЖНАЯ» — забор квартала (6,9) =================
  // Забор: север/восток/юг. ЗАПАД открыт к перрону: там пути x=312 и платформенная
  // плита x 315.3..319.7 (южная линия забора стартует с x=320.0 — НЕ наплывает на плиту).
  // Юг — парадная сторона (за кварталом дорога z 513..527): автоматические двойные
  // ворота + шлагбаум + будка КПП с часовым; рядом — калитка пешком. Анимация и
  // коллайдеры проёмов — updateStGuard (глобальная, вызов в frame рядом с updateHome).
  (function stationFence(){
    const Y=PLAT_H, FZ=512.6;   // линия южного забора (квартал x 319..357, z 475..513)
    const postMat=stdMat(0x9aa2aa,0.85), railMat=stdMat(0x4a525c,0.6);
    const gateMat=stdMat(0x59636d,0.5,{metalness:0.4}), doorMat=stdMat(0x39414a,0.6);
    const boothMat=stdMat(0xb4bac2,0.8), roofBoM=stdMat(0x3a4048,0.7);
    const armRMat=stdMat(0xd83a3a,0.5), armWMat=stdMat(0xf2f2f2,0.5);
    const glassMat=new THREE.MeshStandardMaterial({color:0x18242e,roughness:0.15,metalness:0.35,emissive:0xffe9c0,emissiveIntensity:0});
    const postB=[], railB=[], gpostB=[];
    // столбы: север (16, x 319.4..356.6), восток (15, z 477.88..512.6 — угловой с северным
    // НЕ дублируем), юг — между проёмами; столбы проёмов толще (0.22) и выше (1.75)
    for(let k=0;k<=15;k++) postB.push(mkBox(0.12,1.5,0.12,319.4+k*2.48,Y+0.75,475.4,1,1,false));
    for(let k=0;k<=14;k++) postB.push(mkBox(0.12,1.5,0.12,356.6,Y+0.75,477.88+k*2.48,1,1,false));
    for(const px of [320.0,327.7,330.4,341.5,344.0,346.5,349.0,351.5,354.1]) postB.push(mkBox(0.12,1.5,0.12,px,Y+0.75,FZ,1,1,false));
    for(const px of [322.6,325.2,333.0,339.0]) gpostB.push(mkBox(0.22,1.75,0.22,px,Y+0.875,FZ,1,1,false));
    // ограды (две перекладины): север/восток сплошные, юг — три сегмента между проёмами
    const rail=(x0,z0,x1,z1)=>{ const len=Math.hypot(x1-x0,z1-z0), hor=Math.abs(x1-x0)>=Math.abs(z1-z0);
      for(const ry of [Y+0.5,Y+1.05]) railB.push(mkBox(hor?len:0.07,0.09,hor?0.07:len,(x0+x1)/2,ry,(z0+z1)/2,1,1,false)); };
    rail(319.4,475.4,356.6,475.4); rail(356.6,475.4,356.6,FZ);
    rail(320.0,FZ,322.6,FZ); rail(325.2,FZ,333.0,FZ); rail(339.0,FZ,356.6,FZ);
    addMerged(postB,postMat,true); addMerged(gpostB,postMat,true); addMerged(railB,railMat,true);
    // коллайдеры забора: порог Y+1.5=1.66 выше прыжка (апекс 0.16+0.94=1.10 — урок fence дома)
    colliderRects.push(
      {x0:319.4,z0:475.28,x1:356.72,z1:475.52,h:Y+1.5},
      {x0:356.48,z0:475.4,x1:356.72,z1:512.72,h:Y+1.5},
      {x0:320.0,z0:512.48,x1:322.6,z1:512.72,h:Y+1.5},
      {x0:325.2,z0:512.48,x1:333.0,z1:512.72,h:Y+1.5},
      {x0:339.0,z0:512.48,x1:356.6,z1:512.72,h:Y+1.5});
    // ворота: двойные створки на петлях по краям проёма 333..339 (створка = рама + 5 стоек;
    // геометрия печётся ОТ петли, pivot стоит в петле — rotation.y качает створку внутрь двора)
    const mkPanel=(dir)=>{ const b=[];
      b.push(mkBox(2.9,0.07,0.07,dir*1.45,1.31,0,1,1,false));
      b.push(mkBox(2.9,0.07,0.07,dir*1.45,0.12,0,1,1,false));
      for(const px2 of [0.12,0.83,1.54,2.25,2.86]) b.push(mkBox(0.05,1.35,0.05,dir*px2,0.7,0,1,1,false));
      const m=new THREE.Mesh(mergeGeos(b),gateMat); m.castShadow=true; m.receiveShadow=true; return m; };
    const pivW=new THREE.Object3D(); pivW.position.set(333.05,Y,FZ); pivW.add(mkPanel(1)); scene.add(pivW);
    const pivE=new THREE.Object3D(); pivE.position.set(338.95,Y,FZ); pivE.add(mkPanel(-1)); scene.add(pivE);
    // калитка: одиночное полотно на петлях у западного столба проёма
    const kb=[mkBox(2.45,0.06,0.06,1.225,1.22,0,1,1,false),mkBox(2.45,0.06,0.06,1.225,0.14,0,1,1,false)];
    for(const px2 of [0.1,0.7,1.3,1.9,2.38]) kb.push(mkBox(0.045,1.28,0.045,px2,0.64,0,1,1,false));
    const pivKal=new THREE.Object3D(); pivKal.position.set(322.68,Y,FZ);
    const kalM=new THREE.Mesh(mergeGeos(kb),gateMat); kalM.castShadow=true; pivKal.add(kalM); scene.add(pivKal);
    // шлагбаум: столб восточнее ворот; стрела — 7 сегментов (красн/бел) + противовес,
    // pivot у столба, rotation.z поднимает стрелу (отрицательный — кончик вверх)
    const bm=new THREE.Mesh(mkBox(0.18,1.35,0.18,339.9,Y+0.675,511.9,1,1,false),postMat); bm.castShadow=true; scene.add(bm);
    const armPiv=new THREE.Object3D(); armPiv.position.set(339.9,Y+1.28,511.9); scene.add(armPiv);
    const armRb=[],armWb=[];
    for(let k=0;k<7;k++){ const g=mkBox(0.98,0.1,0.1,-0.49-k*0.98,0,0,1,1,false); (k%2?armWb:armRb).push(g); }
    const armRm=new THREE.Mesh(mergeGeos(armRb),armRMat); armRm.castShadow=true; armPiv.add(armRm);
    const armWm=new THREE.Mesh(mergeGeos(armWb),armWMat); armWm.castShadow=true; armPiv.add(armWm);
    const cwm=new THREE.Mesh(mkBox(0.55,0.18,0.18,0.38,0,0,1,1,false),doorMat); cwm.castShadow=true; armPiv.add(cwm);
    // будка КПП (внутри забора, восточнее ворот): стены + ленточные окна + основание + кровля
    const boothB=[],glassB=[],roofB=[];
    boothB.push(mkBox(2.4,2.5,0.12,341.4,Y+1.25,509.66,1,1,false));
    boothB.push(mkBox(2.4,2.5,0.12,341.4,Y+1.25,511.54,1,1,false));
    boothB.push(mkBox(0.12,2.5,1.76,340.26,Y+1.25,510.6,1,1,false));
    boothB.push(mkBox(0.12,2.5,1.76,342.54,Y+1.25,510.6,1,1,false));
    boothB.push(mkBox(2.5,0.25,2.1,341.4,Y+0.125,510.6,1,1,false));
    glassB.push(mkBox(1.5,0.75,0.06,341.4,Y+1.95,509.6,1,1,false));
    glassB.push(mkBox(1.5,0.75,0.06,341.4,Y+1.95,511.6,1,1,false));
    glassB.push(mkBox(0.06,0.75,1.5,340.2,Y+1.95,510.6,1,1,false));
    glassB.push(mkBox(0.06,0.75,1.5,342.6,Y+1.95,510.6,1,1,false));
    roofB.push(mkBox(2.8,0.14,2.4,341.4,Y+2.57,510.6,1,1,false));
    addMerged(boothB,boothMat,true); addMerged(glassB,glassMat,false); addMerged(roofB,roofBoM,true);
    const doorM=new THREE.Mesh(mkBox(0.06,1.5,0.85,340.17,Y+0.75,510.6,1,1,false),doorMat); doorM.castShadow=true; scene.add(doorM);
    colliderRects.push({x0:340.1,z0:509.5,x1:342.7,z1:511.7,h:Y+2.6});
    // таблички будки: южная грань (подход с дороги) + северная (двор)
    const mkSignTex=(txt)=>{ const [c2,x2]=cvw(256,64); x2.fillStyle='#10151b'; x2.fillRect(0,0,256,64);
      x2.fillStyle='#e0b070'; x2.textAlign='center'; x2.textBaseline='middle'; x2.font='700 24px Arial';
      x2.fillText(txt,128,34); return new THREE.CanvasTexture(c2); };
    const sS=new THREE.Mesh(new THREE.PlaneGeometry(2.0,0.5),rawColorMat(new THREE.MeshBasicMaterial({map:mkSignTex('КПП «ЮЖНАЯ»'),side:THREE.DoubleSide}),'stSignS'));
    sS.position.set(341.4,Y+1.15,511.67); scene.add(sS);
    const sN=new THREE.Mesh(new THREE.PlaneGeometry(2.0,0.5),rawColorMat(new THREE.MeshBasicMaterial({map:mkSignTex('СТАНЦИЯ «ЮЖНАЯ»'),side:THREE.DoubleSide}),'stSignN'));
    sN.position.set(341.4,Y+1.15,509.53); sN.rotation.y=Math.PI; scene.add(sN);
    // маяк на кровле будки: красный, пульс opacity в updateStGuard (днём слабее)
    const bPost=new THREE.Mesh(CYL(0.035,0.035,0.3,6).translate(341.4,Y+2.79,510.6),doorMat); bPost.castShadow=true; scene.add(bPost);
    const bBulb=new THREE.Mesh(new THREE.SphereGeometry(0.11,8,6),new THREE.MeshBasicMaterial({color:0xff3030,toneMapped:false}));
    bBulb.position.set(341.4,Y+2.98,510.6); bBulb.userData.noHit=true; scene.add(bBulb);
    const beaconSpr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff4040,transparent:true,opacity:0.4,blending:THREE.AdditiveBlending,depthWrite:false}));
    beaconSpr.scale.setScalar(1.15); beaconSpr.position.set(341.4,Y+2.98,510.6); scene.add(beaconSpr);
    // часовой: между калиткой и воротами, лицом к подходу (юг, +z)
    { const {g,parts}=makeHuman(true); scene.add(g);
      const uni=stdMat(0x2a3a5a,0.85);
      const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=uni;
      for(const ap of [parts.armL,parts.armR]) if(ap.children[0]) ap.children[0].material=uni;
      g.position.set(331.4,PLAT_H,510.4); g.rotation.y=0;
      peds.push({g,parts,x0:331.4,x1:331.4,z0:510.4,z1:510.4,per:1,s:0,spd:0,phase:R(0,9),down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:true}); }
    // состояние КПП: коллайдеры проёмов ЖИВУТ в STG — updateStGuard переключает .open
    STG={openK:0,wantG:0,kalK:0,wantK:0,pivW,pivE,pivKal,armPiv,beaconSpr,glassMat,
      colG:{x0:333.0,z0:512.45,x1:339.0,z1:512.75,h:Y+1.45,open:false},
      colA:{x0:333.0,z0:511.72,x1:339.9,z1:512.08,h:Y+1.5,open:false},
      colKal:{x0:322.6,z0:512.45,x1:325.2,z1:512.75,h:Y+1.4,open:false}};
    colliderRects.push(STG.colG,STG.colA,STG.colKal);
  })();

  // ================= РЫНОК «НЕОН-РЯД» (3,1) — ФБ30: полная переделка =================
  // Было: 3 ряда глухих «будок» под общей плитой-сараем на 16 тонких стойках
  // (фидбек «скворечники/будки снеси» — с воздуха две голые серые плиты, с юга
  // глухой навес и стена-задник; рынок не читался вообще).
  // Стало: ОТКРЫТЫЙ рынок — брусчатая аллея x 178..186 с гирляндами на столбах,
  // два ряда палаток на каркасах (4 столба + односкатный тент из полосатой ткани
  // awnMats + свес-фронтон), прилавок/стеллаж/товар по роду (фрукты, рыба на льду,
  // рулоны тканей, железо, антиквариат), вывески-планшеты (canvas, MeshBasic —
  // света не тратят), фудкорт на севере (гриль-стойка + 3 зонта-гриба со столами
  // и скамьями), неоновая арка «РЫНОК · НЕОН-РЯД» на южном входе, фонари по углам
  // и лампочки гирлянд — lampGlassMat (ночная эмиссия без новых источников),
  // 13 idle-педов (6 продавцов за прилавками, 4 покупателя, 2 болтающих на аллее,
  // продавец у гриля). Коллайдеры честные: прилавки, стеллажи, столы+скамьи,
  // колонны арки, столбы гирлянд, фонари, кадушки, урны, поддоны, гриль-стойка.
  (function market(){
    const Y=PLAT_H;
    const pwB=[], postB=[], tentB=[[],[],[]], lampB=[], neonB=[], lampNB=[[],[],[]];   // ФБ30.2: лампNB — гирляндные лампы в neonMats (ярче ночью, цветные днём)
    const frB=[[],[],[]], fishB=[], iceB=[], tissB=[[],[]], brassB=[], antiqB=[], sackB=[], grillB=[], urnB=[];
    const treeB=newTrees();
    const mktWalk=new THREE.MeshStandardMaterial({color:0x1a1712,roughness:1,map:detailTex,normalMap:detailNrm});   // ФБ30.2: 0x5a4c3a на экране кремовая — tone mapping поднимает тёмные цвета ~6x (урок ФБ25.2); рецепт balMat
    const urnMat=stdMat(0x2a2d33,0.85);
    const FRUITS=[stdMat(0xd0453a,0.6),stdMat(0xe8a33d,0.6),stdMat(0x3aa05a,0.6)];
    const FISH=stdMat(0xc7d3da,0.35), ICE=stdMat(0xdfeaf2,0.5);
    const SACK=stdMat(0xc9b488,0.95), TISS=[stdMat(0x3a7ad0,0.85),stdMat(0xd04a8a,0.85)];
    const BRASS=stdMat(0x8a6a2a,0.4), ANTIQ=stdMat(0xd9c9a0,0.6);
    const GRILLM=stdMat(0x22252a,0.8);
    // --- аллея: полоса брусчатки по центру плиты (пол рынка — плита квартала) ---
    addMerged([mkBox(8,0.04,34,182,Y+0.02,78,1,1,false)],mktWalk,false);
    // --- палатки: ряд A (side=-1, лицом на восток) и ряд B (side=+1, на запад) ---
    const sph=new THREE.SphereGeometry(0.1,8,6);
    const sack=new THREE.SphereGeometry(0.34,8,6); sack.scale(1,0.62,1);
    const fishG=new THREE.SphereGeometry(0.16,8,6); fishG.scale(1,0.45,2.1);
    const KINDS=['fruit','fish','cloth','iron','fruit','antiq'];
    const SIGNS=[['ФРУКТЫ · ОВОЩИ','#d0453a'],['РЫБА · ИКРА','#3a7ad0'],['ТКАНИ · КОВРЫ','#d04a8a'],
                 ['ЖЕЛЕЗЯКА','#e0a03a'],['ФРУКТЫ · ОВОЩИ','#3aa05a'],['АНТИКВАРИАТ','#c9a05a']];
    function stall(side,zi){
      const zc=[68,75.5,83][zi], ki=side<0?zi:zi+3;
      const xc=182+side*10.2;                      // 171.8 / 192.2
      const fx=xc-side*1.1, bx=xc+side*1.15;       // прилавок к аллее, стеллаж назад
      for(const dz of [-2.0,2.0]) for(const dx of [-1.6,1.6])
        postB.push(CYL(0.055,0.07,3.0,7).translate(xc+dx,Y+1.5,zc+dz));
      // тент: односкатный, наклон ВНИЗ к аллее (rotateZ(side*0.11)) + свес-фронтон
      const tg=new THREE.BoxGeometry(3.9,0.07,4.7); tg.rotateZ(side*0.11); tg.translate(xc,Y+2.85,zc);
      tentB[ki%3].push(tg);
      const fg=new THREE.BoxGeometry(0.06,0.5,4.7); fg.translate(xc-side*1.93,Y+2.39,zc);
      tentB[ki%3].push(fg);
      // прилавок + коллайдер
      pwB.push(mkBox(0.9,0.95,3.2,fx,Y+0.475,zc,1,1,false));
      colliderRects.push({x0:fx-0.45,z0:zc-1.6,x1:fx+0.45,z1:zc+1.6,h:Y+0.95});
      // стеллаж: 2 стойки + 2 полки + коллайдер
      for(const dz of [-1.55,1.55]) pwB.push(mkBox(0.08,2.1,0.08,bx,Y+1.05,zc+dz,1,1,false));
      pwB.push(mkBox(0.6,0.06,3.3,bx,Y+0.95,zc,1,1,false), mkBox(0.6,0.06,3.3,bx,Y+1.55,zc,1,1,false));
      colliderRects.push({x0:bx-0.34,z0:zc-1.7,x1:bx+0.34,z1:zc+1.7,h:Y+2.1});
      // --- товар по роду палатки ---
      if(KINDS[ki]==='fruit'){
        for(const dz of [-0.9,0.9]){
          pwB.push(mkBox(0.55,0.28,0.55,fx,Y+1.09,zc+dz,1,1,false));
          for(let f=0;f<3;f++) frB[ki%3].push(sph.clone().translate(fx+[-0.14,0.02,0.16][f],Y+1.29,zc+dz+[-0.12,0.1,-0.02][f]));
        }
        sackB.push(sack.clone().translate(fx,Y+0.21,zc-2.3));
      } else if(KINDS[ki]==='fish'){
        iceB.push(mkBox(1.5,0.12,2.6,fx,Y+1.01,zc,1,1,false));   // плита «льда»
        for(const [ox,oz] of [[-0.3,-0.9],[0.2,0.1],[-0.1,0.95]]) fishB.push(fishG.clone().translate(fx+ox,Y+1.13,zc+oz));
        pwB.push(CYL(0.3,0.24,0.4,8).translate(fx,Y+1.15,zc+1.9)); // корзина
      } else if(KINDS[ki]==='cloth'){
        for(const [oy,oz] of [[1.06,-1.0],[1.06,0.2],[1.62,-0.6]]){
          const rg=CYL(0.13,0.13,1.2,8); rg.rotateX(Math.PI/2); rg.translate(bx,Y+oy,zc+oz);
          tissB[ki%2].push(rg);
        }
        for(const dz of [-0.8,0.8]) tissB[ki%2].push(mkBox(0.05,0.85,0.7,bx+side*0.32,Y+0.6,zc+dz,1,1,false));
      } else if(KINDS[ki]==='iron'){
        for(const [oy,oz] of [[1.02,-1.1],[1.02,-0.4],[1.58,0.5]]) pwB.push(mkBox(0.42,0.3,0.42,bx,Y+oy,zc+oz,1,1,false));
        pwB.push(CYL(0.18,0.14,0.3,8).translate(fx,Y+1.1,zc-0.8));
        const pipe=CYL(0.07,0.07,1.3,8); pipe.rotateZ(1.35); pipe.translate(fx,Y+1.25,zc+0.7); pwB.push(pipe);
      } else { // antiq
        brassB.push(CYL(0.05,0.07,0.5,8).translate(fx,Y+1.2,zc-0.7));
        antiqB.push(sph.clone().scale(1.4,1.4,1.4).translate(fx,Y+1.52,zc-0.7)); // плафон лампы
        pwB.push(mkBox(0.4,0.26,0.4,fx,Y+1.08,zc+0.6,1,1,false), mkBox(0.32,0.1,0.24,fx,Y+1.0,zc+1.3,1,1,false));
      }
      // ящик у входа (с северного торца палатки)
      pwB.push(mkBox(0.55,0.55,0.55,xc+side*0.2,Y+0.275,zc+2.55,1,1,false));
      // вывеска-планшет на передней кромке тента
      const [c2,x2]=cvw(512,128); x2.fillStyle='#10151b'; x2.fillRect(0,0,512,128);
      x2.fillStyle=SIGNS[ki][1]; x2.fillRect(0,0,512,14); x2.fillRect(0,114,512,14);
      x2.fillStyle='#eef2f6'; x2.textAlign='center'; x2.textBaseline='middle';
      let fs=54; x2.font='700 '+fs+'px Arial';
      while(x2.measureText(SIGNS[ki][0]).width>470&&fs>16){ fs-=2; x2.font='700 '+fs+'px Arial'; }
      x2.fillText(SIGNS[ki][0],256,66);
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(2.9,0.72),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c2)}),'mktS'+ki));
      sm.position.set(xc-side*2.02,Y+2.22,zc); sm.rotation.y=side<0?Math.PI/2:-Math.PI/2;   // ФБ30.2: крупнее, ниже, за свес — иначе читалась как тёмная полоска
      sm.userData.noHit=true; scene.add(sm);
    }
    for(const zi of [0,1,2]){ stall(-1,zi); stall(1,zi); }
    // --- фудкорт на севере: гриль-стойка + 3 зонта-гриба со столами и скамьями ---
    pwB.push(mkBox(2.2,0.95,0.7,181.5,Y+0.475,62.2,1,1,false));
    grillB.push(mkBox(1.1,0.12,0.5,181.5,Y+1.05,62.2,1,1,false), CYL(0.08,0.1,1.1,8).translate(182.6,Y+1.6,62.2));
    colliderRects.push({x0:180.4,z0:61.85,x1:182.6,z1:62.55,h:Y+0.95});
    { const [c3,x3]=cvw(256,64); x3.fillStyle='#1a120c'; x3.fillRect(0,0,256,64);
      x3.fillStyle='#ffb14a'; x3.textAlign='center'; x3.textBaseline='middle'; x3.font='700 30px Arial';
      x3.fillText('ГОРЯЧИЙ ГРИЛЬ',128,34);
      const gm=new THREE.Mesh(new THREE.PlaneGeometry(1.9,0.475),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c3)}),'mktGrill'));
      gm.position.set(181.5,Y+1.62,62.58); gm.userData.noHit=true; scene.add(gm); }
    for(const [sx,sz,sk] of [[172.5,64.8,0],[182,64.8,1],[191.5,64.8,2]]){
      postB.push(CYL(0.07,0.09,2.6,7).translate(sx,Y+1.3,sz));
      const cg=new THREE.ConeGeometry(1.5,0.55,8); cg.translate(sx,Y+2.72,sz); tentB[sk].push(cg);
      pwB.push(mkBox(1.5,0.08,0.9,sx,Y+0.75,sz,1,1,false), CYL(0.06,0.08,0.7,7).translate(sx,Y+0.37,sz));
      colliderRects.push({x0:sx-0.75,z0:sz-0.45,x1:sx+0.75,z1:sz+0.45,h:Y+0.79});
      for(const sd of [-1,1]){
        pwB.push(mkBox(1.4,0.05,0.3,sx,Y+0.42,sz+sd*0.62,1,1,false),
                 mkBox(0.08,0.4,0.26,sx-0.55,Y+0.21,sz+sd*0.62,1,1,false),
                 mkBox(0.08,0.4,0.26,sx+0.55,Y+0.21,sz+sd*0.62,1,1,false));
        colliderRects.push({x0:sx-0.7,z0:sz+sd*0.62-0.15,x1:sx+0.7,z1:sz+sd*0.62+0.15,h:Y+0.45});
      }
    }
    // --- южный вход: неоновая арка (колонны + перекладина + вывеска + рамка) ---
    for(const px of [176.5,187.5]){
      postB.push(CYL(0.16,0.21,5.2,8).translate(px,Y+2.6,92));
      colliderRects.push({x0:px-0.26,z0:91.74,x1:px+0.26,z1:92.26,h:Y+5.2});
    }
    postB.push(mkBox(13.4,0.5,0.9,182,Y+5.45,92,1,1,false));
    lmSign('РЫНОК · НЕОН-РЯД',182,Y+5.35,92.55,0,9,1.5,'#ff6ec7');
    neonB.push(mkBox(9.4,0.09,0.09,182,Y+6.12,92.62,1,1,false), mkBox(9.4,0.09,0.09,182,Y+4.58,92.62,1,1,false),
               mkBox(0.09,1.8,0.09,177.35,Y+5.35,92.62,1,1,false), mkBox(0.09,1.8,0.09,186.65,Y+5.35,92.62,1,1,false));
    neonB.push(CYL(0.06,0.06,4.8,6).translate(167.5,Y+2.4,94.2), CYL(0.06,0.06,4.8,6).translate(196.5,Y+2.4,94.2));
    // --- гирлянды над аллеей: столбы + провод + 8 лампочек с провисом ---
    for(const gz of [68.5,76,83.5]){
      for(const gx of [175.9,188.1]){
        postB.push(CYL(0.05,0.065,3.6,6).translate(gx,Y+1.8,gz));
        colliderRects.push({x0:gx-0.12,z0:gz-0.12,x1:gx+0.12,z1:gz+0.12,h:Y+3.6});
      }
      postB.push(mkBox(12.8,0.025,0.025,182,Y+3.6,gz,1,1,false));
      for(let i=0;i<8;i++) lampNB[i%3].push(new THREE.SphereGeometry(0.075,8,6).translate(176.6+i*1.543,Y+3.52-0.26*Math.sin(Math.PI*i/7),gz));
    }
    // --- фонари по углам (голова — lampGlassMat: ночью светится без источников) ---
    for(const [fx2,fz2] of [[167.5,63.5],[196.5,63.5],[167.5,92.5],[196.5,92.5]]){
      postB.push(CYL(0.07,0.1,4.0,7).translate(fx2,Y+2.0,fz2));
      lampB.push(mkBox(0.3,0.22,0.3,fx2,Y+4.12,fz2,1,1,false));
      colliderRects.push({x0:fx2-0.17,z0:fz2-0.17,x1:fx2+0.17,z1:fz2+0.17,h:Y+4.0});
    }
    // --- кадушки с деревьями у входа, деревья вдоль кромок, скамейки, урны ---
    for(const [plx,plz] of [[170.5,90.5],[193.5,90.5]]){
      pwB.push(mkBox(1.3,0.55,1.3,plx,Y+0.275,plz,1,1,false));
      colliderRects.push({x0:plx-0.65,z0:plz-0.65,x1:plx+0.65,z1:plz+0.65,h:Y+0.55});
      lmTree(treeB,plx,plz,0.7);
    }
    for(const [tx2,tz2] of [[167.2,70],[167.2,80],[196.8,70],[196.8,80]]) lmTree(treeB,tx2,tz2,1.0);
    lmBench(pwB,174,90.5,Math.PI); lmBench(pwB,190,90.5,Math.PI);
    for(const [ux,uz] of [[174.9,89.8],[189.1,89.8]]){
      urnB.push(CYL(0.2,0.24,0.55,8).translate(ux,Y+0.275,uz));
      colliderRects.push({x0:ux-0.26,z0:uz-0.26,x1:ux+0.26,z1:uz+0.26,h:Y+0.55});
    }
    // --- поддон с мешками у ряда A, мешки у ряда B ---
    pwB.push(mkBox(1.3,0.12,1.1,168.9,Y+0.06,87.2,1,1,false));
    sackB.push(sack.clone().translate(168.6,Y+0.42,87.0), sack.clone().translate(169.2,Y+0.4,87.5));
    colliderRects.push({x0:168.25,z0:86.65,x1:169.55,z1:87.75,h:Y+0.6});
    sackB.push(sack.clone().translate(195.4,Y+0.21,75.4), sack.clone().translate(195.0,Y+0.21,75.9));
    colliderRects.push({x0:194.6,z0:74.9,x1:196.0,z1:76.4,h:Y+0.45});
    // --- 13 idle-педов: продавцы за прилавками, покупатели, болтающие, гриль ---
    function loiterer(x,z,rotY){
      const {g,parts}=makeHuman(); scene.add(g);
      g.position.set(x,Y,z); g.rotation.y=rotY;
      for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
      peds.push({g,parts,x0:x,x1:x,z0:z,z1:z,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:PLAT_H,idle:true,vis:true,sh:false,noSh:true});
    }
    loiterer(171.9,67.4,Math.PI/2); loiterer(171.9,75.5,Math.PI/2); loiterer(171.9,83.6,Math.PI/2);    // продавцы A
    loiterer(192.1,68.6,-Math.PI/2); loiterer(192.1,76.1,-Math.PI/2); loiterer(192.1,83.4,-Math.PI/2); // продавцы B
    loiterer(175.3,68.9,-Math.PI/2); loiterer(188.7,74.8,Math.PI/2);                                   // покупатели
    loiterer(175.3,82.7,-Math.PI/2); loiterer(188.7,83.9,Math.PI/2);
    loiterer(181.2,77.4,0.93); loiterer(182.8,78.6,-2.21);                                             // болтающие на аллее
    loiterer(181.5,61.4,0);                                                                            // продавец у гриля, лицом на юг
    // --- сборка ---
    addMerged(postB,poleMat,true);
    tentB.forEach((a,k)=>addMerged(a,awnMats[k],false));
    addMerged(pwB,propWoodMat,true);
    addMerged(lampB,lampGlassMat,false);
    lampNB.forEach((a,k)=>addMerged(a,neonMats[1+k],false));   // ФБ30.2: гирлянды в neonMats
    addMerged(neonB,neonMats[0],false);
    frB.forEach((a,k)=>addMerged(a,FRUITS[k],false));
    addMerged(fishB,FISH,false); addMerged(iceB,ICE,false);
    tissB.forEach((a,k)=>addMerged(a,TISS[k],false));
    addMerged(brassB,BRASS,false); addMerged(antiqB,ANTIQ,false);
    addMerged(sackB,SACK,false); addMerged(grillB,GRILLM,false); addMerged(urnB,urnMat,false);
    mergeTrees(treeB);
    drawBuild.push([165,61,34,34]);
    LM_MARKS.push({x:182,z:78,label:'РЫНОК',col:'#ff6ec7'});
  })();

  // ================= STARHAVEN — КОСМОПОРТ (дальний восток карты, пустынная полоса x 700..800) — ФБ33 =================
  // ПОВТОРНЫЙ ПЕРЕНОС сайта ФБ32 (OX=+218, OZ=-52): плато x745..778 × z8..95 (terrainH-гейт
  // 02), терминал — свод-труба r11.5 (x747..770 × z60..88) с ПОЛНЫМИ торцевыми стенами
  // (дефект ФБ32 high-1: торцы z60/z88 были открыты — «стена воздуха»): запад/восток — полный
  // круг r11.5 во фронтальной плоскости с ЦЕЛИКОМ ВНУТРЕННЕЙ дыркой (вырожденной триангуляции
  // r128 нет — кромки дырок НЕ на хорде), север/юг — полный круг в x-y (нижняя половина скрыта
  // плитой). Двери — раздвижные створки x=746.85 (НЕ копланарны фасаду), разъезд ±1.9,
  // коллайдер порога .open=doorT>0.95 (=геометрическому просвету), else-автозакрытие через 6 с
  // (фикс doorBugs #1/#3: у ФБ32 else-ветки не было — двери открывались навсегда).
  // ПОДХОД: шоссе z=156 → грунтовка v676 → h104 (до x=712) → L-след (712,104)→(729,104)→
  // (729,75) (шевроны+фонари; FLAT-зоны 02 [706,64,752,112]/[656,97,706,152] — дюны 0) →
  // КПП (729,75) (будка+шлагбаум, авто-подъём/E) → рампа RAMPS (731..746 × z70..80, 0.02→2.0,
  // noLaunch) → ступень ~0.12 м на кромке плато x=745 (паттерн старого сайта ФБ32) → двери (747,75).
  // МАРШРУТ ДВЕРЬ→РАКЕТА — ПЛОСКИЙ (ревью-фикс high-1: подиум-пьедестал ФБ32 h4.2+парапет 5.1
  // был НЕДОСТИГИМ пешком — апекс прыжка 2.94<3.9 — УДАЛЁН): ковровая полоса холла к северным
  // воротам (765,60; дырка x761.5..768.5 × y2.0..5.5 + вывеска «К РАКЕТЕ ↑») → коридор
  // x762..768 (шевроны z56..36, фонари (761,44)/(769,44) base Y=2.0) → ОТКРЫТАЯ площадка-
  // декал (759,22) БЕЗ коллайдеров/floorRect; ракета rk=(759,2.0,22), база RKB=2.0 — перепад
  // маршрута НУЛЕВОЙ. «STARHAVEN-1» — на столбах у площадки (751,29).
  // «УЛЕТЕТЬ» (ФБ33, вариант (б)): E-посадка у ракеты (r3.5, p.y>1.7, st idle|dwell,
  // !driving) → STH.ride=true + player.g.visible=false; STH.carry(ps)-хук (14_main после
  // ELEV/AELEV.carry) синкает игрока с ракетой ДО камеры того же кадра; всадник пропускает
  // away (110 с) при tt>=4; высадка в dwell ps=(762,26,2.1) у площадки (5.0 м от ракеты >
  // r3.5 — без мгновенного ре-бординга; groundY 2.0 — без падения). Автоцикл для зрителей НЕ
  // тронут. КАМЕРА в полёте — внешний погонный вид (марш дистанции на высоте не встречает
  // коллайдеров → dist=4.4 м за ps — СНАРУЖИ корпуса r≈3.0..3.4).
  // Цикл взлёта — updateStarhaven; двери/шлагбаум — updateStarhavenGate; касса/лифт/терраса/
  // ракета — E-ветка starhavenInteract; подписи — eCap (11). СВЕТОВ НЕ ДОБАВЛЯЕМ: неон
  // MeshBasic (rawColorMat), прожекторные конусы (glE считается локально — формула 13:357),
  // маячки-спрайты, головы lampGlassMat.
  (function starhaven(){
    const Y=2.0, RKB=Y;   // ФБ33: база ракеты НА плато (пьедестал ФБ32 удалён — перепад нулевой)
    const concB=[], markB=[], postB=[], lampB=[], neonB=[], steelB=[], propB=[], litB=[],
          pkB=[], whlB=[], glsB=[];   // ФБ35: асфальт парковки; ФБ36: колёса/лобовые тачек (merge в конце секции)
    const rtB=[], rtN=[];   // ФБ33: разметка маршрута (шевроны/порог) и неон маршрута — сливаются в конце секции терминала
    const sthConc=new THREE.MeshStandardMaterial({color:0x35383e,roughness:0.92,map:detailTex,normalMap:detailNrm});
    const sthSteel=new THREE.MeshStandardMaterial({color:0x26292e,roughness:0.55,metalness:0.55});
    const sthWhite=new THREE.MeshStandardMaterial({color:0xe8ecef,roughness:0.35,metalness:0.2});
    const sthRed=new THREE.MeshStandardMaterial({color:0xb03028,roughness:0.5});
    const sthDark=new THREE.MeshStandardMaterial({color:0x15171a,roughness:0.7});
    const sthGlass=new THREE.MeshStandardMaterial({color:0x9fc4cf,roughness:0.15,metalness:0.4,transparent:true,opacity:0.34,emissive:0x123039,emissiveIntensity:0.55,side:THREE.DoubleSide});
    const sthDoorGlass=new THREE.MeshStandardMaterial({color:0xaad4e2,roughness:0.12,metalness:0.4,transparent:true,opacity:0.5,emissive:0x2a7a94,emissiveIntensity:0.8,side:THREE.DoubleSide});   // ФБ33: створки — СВОЙ материал (фикс doorBugs #4: копланарность с фасадом делала состояние неразличимым)
    const sthWall=new THREE.MeshStandardMaterial({color:0x7d858c,roughness:0.8,metalness:0.15,side:THREE.DoubleSide});   // ФБ48-4c: двусторонняя — торцы видны и изнутри зала   // ФБ34: торцы терминала — СПЛОШНАЯ стена (фидбек «в стене нет выреза»: стекло 0.34 делало вход нечитаемым)
    // ФБ48-5 (фидбек «К РАКЕТЕ зеркалит из зала»): таблички порта — плоскости DoubleSide,
    // с тыла текст зеркален. sthSignBoth ставит вторую плоскость тем же материалом лицом
    // НАЗАД (на 0.01 м позади): с обеих сторон читается прямо.
    function sthSignBoth(sm){
      const bk=new THREE.Mesh(sm.geometry,sm.material);
      bk.position.copy(sm.position); bk.quaternion.copy(sm.quaternion);
      bk.rotateY(Math.PI); bk.translateZ(0.01); bk.userData.noHit=true;
      sm.userData.noHit=true; scene.add(sm); scene.add(bk); return sm;
    }
    const sthScreen=new THREE.MeshStandardMaterial({color:0x0c2028,emissive:0x1a5a70,emissiveIntensity:0.85});
    // --- ФБ33 след-подход: L-тропа от торца h104 (712,104): восточное колено z=104 x712..729,
    // северное колено x=729 z75..104; КПП (729,75); рампа x731..746 × z70..80. Грунт плоский —
    // FLAT-зоны 02 (дюны гасятся, RAMPS-скан groundY жив). Шевроны — плоские меши БЕЗ коллайдеров.
    for(let i=0;i<5;i++) markB.push(mkBox(1.6,0.03,0.16,714+i*3,0.095,104,1,1,false));
    for(let i=0;i<7;i++) markB.push(mkBox(0.16,0.03,1.6,729,0.095,79+i*3.5,1,1,false));
    concB.push(mkBox(3.6,0.08,4.6,746.1,Y+0.04,75,1,1,false));   // площадка перед дверью
    markB.push(mkBox(1.2,0.03,0.16,745.2,Y+0.095,75,1,1,false), mkBox(1.2,0.03,0.16,746.6,Y+0.095,75,1,1,false));
    // --- плато-плита ФБ33 33x87 (x745..778 × z8..95), борта 2.0 (закрывают стык дюн) ---
    concB.push(mkBox(33,2.0,87,761.5,1.0,51.5,1,1,false));
    // парапет по кромкам (разрыв ЗАПАДА у рампы z 70..80 — въезд с грунтовки)
    concB.push(mkBox(33,0.8,0.3,761.5,Y+0.4,94.8,1,1,false), mkBox(33,0.8,0.3,761.5,Y+0.4,8.2,1,1,false),
               mkBox(0.3,0.8,87,777.8,Y+0.4,51.5,1,1,false),
               mkBox(0.3,0.8,62,745.2,Y+0.4,39,1,1,false), mkBox(0.3,0.8,15,745.2,Y+0.4,87.5,1,1,false));
    // коллайдеры бортов (снаружи, h=2.0 — сверху не блокируют)
    colliderRects.push({x0:745,z0:94.2,x1:778,z1:95.2,h:Y},{x0:745,z0:7.8,x1:778,z1:8.2,h:Y},
      {x0:777.2,z0:8,x1:778.2,z1:95,h:Y},
      {x0:744.8,z0:8,x1:745.8,z1:70,h:Y},{x0:744.8,z0:80,x1:745.8,z1:95,h:Y});
    // коллайдеры парапета: внешняя грань = бортовая — collide выталкивает ВНУТРЬ
    colliderRects.push({x0:745,z0:94,x1:778,z1:95.5,h:Y+0.8},{x0:745,z0:7.5,x1:778,z1:8.8,h:Y+0.8},
      {x0:777.4,z0:8,x1:778.2,z1:95,h:Y+0.8},
      {x0:744.8,z0:8,x1:745.6,z1:70,h:Y+0.8},{x0:744.8,z0:80,x1:745.6,z1:95,h:Y+0.8});
    // --- рампа ФБ33: физика RAMPS.push (после 03-IIFE — fx/fz/y0 вручную), клин рисуем сами.
    // СТАРАЯ рампа ФБ32 {x:513,z:127} УДАЛЕНА вместе с переписью сайта (assert в probe_fb33).
    const pr={x:731,z:75,a:Math.PI/2,len:15,h:2.0,w:10,noLaunch:true,trim:false};   // клин x731..746 × z70..80
    pr.fx=Math.sin(pr.a); pr.fz=Math.cos(pr.a); pr.y0=0.02;
    RAMPS.push(pr);
    const pg=rampGeo(pr.len,pr.h,pr.w); pg.rotateY(pr.a-Math.PI/2); pg.translate(pr.x,pr.y0,pr.z);
    concB.push(pg);
    const pAng=Math.atan2(pr.h,pr.len);
    for(const sz of [-1,1]){
      const st=new THREE.BoxGeometry(pr.len/Math.cos(pAng),0.06,0.14);
      st.rotateZ(pAng); st.rotateY(pr.a-Math.PI/2);
      st.translate(pr.x+pr.fx*pr.len/2+pr.fz*(pr.w/2-0.15)*sz, pr.y0+pr.h/2, pr.z-pr.fx*(pr.w/2-0.15)*sz);
      markB.push(st);
    }
    // --- фонари следа ФБ33: ОСНОВАНИЕ y=0 (грунт, FLAT-зоны ensures дюна 0.000), НЕ платошное Y
    for(const [fx3,fz3] of [[716,100.5],[724,107.5],[730.5,71.3],[730.5,78.7]]){
      postB.push(CYL(0.07,0.1,4.6,7).translate(fx3,2.3,fz3));
      lampB.push(mkBox(0.3,0.22,0.3,fx3,4.72,fz3,1,1,false));
      colliderRects.push({x0:fx3-0.17,z0:fz3-0.17,x1:fx3+0.17,z1:fz3+0.17,h:4.6});
    }
    // --- фонари коридора «К РАКЕТЕ» ФБ33: НА плато, основание Y=2.0; коллайдеры ±0.17 —
    // ВНЕ маршрута x=765 (761.17<762; 768.83>768)
    for(const [fx4,fz4] of [[761,44],[769,44]]){
      postB.push(CYL(0.07,0.1,4.6,7).translate(fx4,Y+2.3,fz4));
      lampB.push(mkBox(0.3,0.22,0.3,fx4,Y+4.72,fz4,1,1,false));
      colliderRects.push({x0:fx4-0.17,z0:fz4-0.17,x1:fx4+0.17,z1:fz4+0.17,h:Y+4.6});
    }
    // --- указатели ФБ33 «STARHAVEN · КОСМОПОРТ ↑»: (664,2.6,146.5) на обочине шоссе z=156
    // перед съездом на v676 + (713,2.6,94) у торца h104; столбы в FLAT-зонах (terrainH=0),
    // БЕЗ коллайдеров (как у ФБ31/32)
    { const [c9,x9]=cvw(1024,256); x9.fillStyle='#0c1520'; x9.fillRect(0,0,1024,256);
      x9.strokeStyle='#3ad0ff'; x9.lineWidth=10; x9.strokeRect(12,12,1000,232);
      x9.fillStyle='#3ad0ff'; x9.textAlign='center'; x9.textBaseline='middle';
      x9.font='700 118px Arial'; x9.fillText('STARHAVEN',512,108);
      x9.font='700 62px Arial'; x9.fillText('КОСМОПОРТ  ↑',512,204);
      const smTex=rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c9),side:THREE.DoubleSide}),'sthSign');
      const sm1=new THREE.Mesh(new THREE.PlaneGeometry(5.6,1.4),smTex);
      sm1.position.set(664,2.6,146.5); sm1.rotation.y=-Math.PI/2; sthSignBoth(sm1);   // ФБ36: нормаль на запад (водитель едет на восток); π/2 зеркалил
      postB.push(CYL(0.09,0.12,2.6,7).translate(664,1.3,143.9), CYL(0.09,0.12,2.6,7).translate(664,1.3,149.1));
      const sm2=new THREE.Mesh(new THREE.PlaneGeometry(5.6,1.4),smTex);
      sm2.position.set(726,2.6,110); sm2.rotation.y=-Math.PI/2; sthSignBoth(sm2);   // ФБ36: нормаль на запад; СДВИНУТ с (713,94) — FOOTPRINT попал ВНУТРЬ забора парковки ФБ35
      postB.push(CYL(0.09,0.12,2.6,7).translate(726,1.3,107.4), CYL(0.09,0.12,2.6,7).translate(726,1.3,112.6));
    }
    addMerged(concB,sthConc,true);
    addMerged(markB,markYMat,false);
    addMerged(postB,poleMat,true);
    addMerged(lampB,lampGlassMat,false);
    drawBuild.push([745,8,33,87]);
    LM_MARKS.push({x:761,z:51,label:'КОСМОПОРТ',col:'#3ad0ff'});
    // ================= ТЕРМИНАЛ ФБ33: свод-труба r11.5, ось z (x747..770 × z60..88) =================
    const sthFloor=new THREE.MeshStandardMaterial({color:0x39352c,roughness:1,map:detailTex,normalMap:detailNrm});   // ФБ32 D: тёмный пол зала — читался не пустым ангаром
    const palmLeafB=[], cB1=[], pB1=[];
    cB1.push(mkBox(23,0.04,28,758.5,Y+0.02,74,1,1,false));   // тёмный пол зала
    for(const az5 of [62,68,74,80,86])
      steelB.push(new THREE.TorusGeometry(11.5,0.28,6,26,Math.PI).translate(759.0,Y,az5));   // ФБ34-B: дуги +0.5 по x — торцы прячутся ЗА сплошной стеной (были тёмными шипами во фронтальном виде)
    steelB.push(mkBox(0.3,0.3,28,758.5,Y+11.7,74,1,1,false),
                mkBox(0.26,0.26,28,750.1,Y+7.8,74,1,1,false), mkBox(0.26,0.26,28,766.9,Y+7.8,74,1,1,false));
    { const arch=new THREE.Mesh(new THREE.CylinderGeometry(11.5,11.5,28,20,1,true,Math.PI/2,Math.PI).rotateX(Math.PI/2),sthGlass);
      arch.position.set(758.5,Y,74); scene.add(arch); }
    // ФБ51: ПОТОЛОК зала — floorRect ради indoor-гейтов (rainCovered/indoorsK/SPLASH,
    // гром): без него дождь лил сквозь крышу зала (тот же приём, что у потолка офиса).
    // Ходьба по верху свода — как по кровле офиса (проходная кровля принята проектом).
    floorRects.push({x0:747,z0:60,x1:770,z1:88,h:Y+11.5,_sthRoof:1});
    // --- ФБ33 ФИКС СТЕН (дефект high-1: торцы ФБ32 были открыты — проход блокировали
    // НЕВИДИМЫЕ коллайдеры): запад/восток/север/юг — ПОЛНЫЙ круг r11.5 (центр y=2.0 — нижняя
    // половина скрыта плитой/terrain), дырки ЦЕЛИКОМ ВНУТРЬ круга (углы дырок 4.10/10.595 <
    // 11.5 — вырожденной триангуляции r128 нет: у ФБ32 нижняя кромка дырки совпадала с хордой
    // полудиска). Дырка закручена ПО ЧАСОВОЙ (контур — против) — конвенция r128.
    // Запад — дырка двери (мир z73.2..76.8 × y2.0..5.0); север — дырка ворот в коридор
    // (мир x761.5..768.5 × y2.0..5.5); восток/юг — сплошные.
    { const faceShape=new THREE.Shape();
      faceShape.absarc(0,0,11.5,0,Math.PI*2,false);
      const holeP=new THREE.Path();
      holeP.moveTo(-0.8,0); holeP.lineTo(-0.8,3.0); holeP.lineTo(2.8,3.0); holeP.lineTo(2.8,0); holeP.closePath();
      faceShape.holes.push(holeP);
      const faceW=new THREE.Mesh(new THREE.ShapeGeometry(faceShape,32),sthWall);
      faceW.position.set(747,Y,74); faceW.rotation.y=-Math.PI/2; scene.add(faceW);
      const faceEShape=new THREE.Shape(); faceEShape.absarc(0,0,11.5,0,Math.PI*2,false);   // восток — БЕЗ проёма
      const faceE=new THREE.Mesh(new THREE.ShapeGeometry(faceEShape,32),sthWall);
      faceE.position.set(770,Y,74); faceE.rotation.y=Math.PI/2; scene.add(faceE);
      const faceNShape=new THREE.Shape(); faceNShape.absarc(0,0,11.5,0,Math.PI*2,false);
      const holeG=new THREE.Path();
      // ФБ48-4: торец развёрнут на π (нормаль наружу, на север) — локальный x зеркалится,
      // поэтому проём в -10..-3 (мир x761.5..768.5 без изменений)
      holeG.moveTo(-3.0,0); holeG.lineTo(-3.0,3.5); holeG.lineTo(-10.0,3.5); holeG.lineTo(-10.0,0); holeG.closePath();
      faceNShape.holes.push(holeG);
      const faceN=new THREE.Mesh(new THREE.ShapeGeometry(faceNShape,32),sthWall);
      faceN.position.set(758.5,Y,60); faceN.rotation.y=Math.PI; scene.add(faceN);   // ФБ48-4: без поворота нормаль смотрела внутрь — стена была невидима снаружи
      const faceSShape=new THREE.Shape(); faceSShape.absarc(0,0,11.5,0,Math.PI*2,false);   // юг — сплошной
      const faceS=new THREE.Mesh(new THREE.ShapeGeometry(faceSShape,32),sthWall);
      faceS.position.set(758.5,Y,88); scene.add(faceS);
      steelB.push(mkBox(3.2,0.25,5,746.4,Y+3.5,75,1,1,false), mkBox(3.2,0.25,5,770.6,Y+3.5,75,1,1,false));
      pB1.push(CYL(0.07,0.08,5.4,7).translate(771.2,Y+2.7,72.4), CYL(0.07,0.08,5.4,7).translate(771.2,Y+2.7,77.6));
      colliderRects.push({x0:770.9,z0:72.1,x1:771.5,z1:72.7,h:Y+5.4},{x0:770.9,z0:77.3,x1:771.5,z1:77.9,h:Y+5.4});
    }
    // ФБ33 ДВЕРИ (фиксы doorBugs): створки x=746.85 (0.15 м ПЕРЕД фасадом — нет копланарности/
    // z-fight), свой материал sthDoorGlass, стальные рамы-пилоны, неоновая полоса над проёмом,
    // порог-полоса. Разъезд ±1.9 (полный просвет при t>=0.9474=(75.0-73.2)/1.9); коллайдер
    // порога .open=doorT>0.95 (было >0.83 — открывался при ещё перекрытых стёклах).
    const sthDoorL=new THREE.Mesh(new THREE.BoxGeometry(0.12,3.0,1.8),sthDoorGlass);
    sthDoorL.position.set(746.85,Y+1.5,74.1); sthDoorL.userData.noHit=true; scene.add(sthDoorL);
    const sthDoorR=new THREE.Mesh(new THREE.BoxGeometry(0.12,3.0,1.8),sthDoorGlass);
    sthDoorR.position.set(746.85,Y+1.5,75.9); sthDoorR.userData.noHit=true; scene.add(sthDoorR);
    const sthDoorCol={x0:746.5,z0:73.2,x1:747.5,z1:76.8,h:Y+3.0,glass:true,open:false};
    colliderRects.push(sthDoorCol);
    steelB.push(mkBox(0.5,3.6,0.4,746.9,Y+1.8,72.8,1,1,false), mkBox(0.5,3.6,0.4,746.9,Y+1.8,77.2,1,1,false), mkBox(0.5,0.5,4.8,746.9,Y+3.25,75,1,1,false));   // ФБ34: портал проёма (колонны+перемычка)
    rtN.push(mkBox(0.12,3.1,0.12,746.7,Y+1.65,73.12,1,1,false), mkBox(0.12,3.1,0.12,746.7,Y+1.65,76.88,1,1,false));   // ФБ34: неон-кромки проёма
    rtN.push(mkBox(0.1,0.12,3.9,746.8,Y+5.25,75,1,1,false));   // неоновая полоса над проёмом
    rtB.push(mkBox(0.5,0.03,3.6,746.85,Y+0.095,75,1,1,false));   // порог-полоса
    // коллайдеры стен ФБ33 (СДВИГ ОРИГИНАЛОВ ФБ32 — НЕ УБИРАТЬ: иначе игрок проходит СКВОЗЬ
    // стекло; север РАЗРЕЗАЕТСЯ на два сегмента + перекладину hy=5.5 над воротами — верх дырки
    // поднят до 5.5, перекладина согласована с ней)
    colliderRects.push({x0:746.5,z0:60,x1:747.5,z1:73.2,h:Y+11.5,glass:true},
      {x0:746.5,z0:76.8,x1:747.5,z1:88,h:Y+11.5,glass:true},
      {x0:746.5,z0:73.2,x1:747.5,z1:76.8,h:Y+11.5,hy:Y+3.0,glass:true},
      {x0:769.5,z0:60,x1:770.5,z1:88,h:Y+11.5,glass:true},
      {x0:747,z0:59.4,x1:761.5,z1:60.6,h:Y+11.5,glass:true},
      {x0:768.5,z0:59.4,x1:770,z1:60.6,h:Y+11.5,glass:true},
      {x0:761.5,z0:59.4,x1:768.5,z1:60.6,h:Y+11.5,hy:Y+3.5,glass:true},
      {x0:747,z0:87.4,x1:770,z1:88.6,h:Y+11.5,glass:true});
    // неон ФБ33: вывеска «STARHAVEN · КОСМОПОРТ» НАД ДВЕРЬЮ (уровень козырька, НЕ y11.5)
    // + контурные дуги на торцах + конёк + козырёк над входом
    { const [c5,x5]=cvw(1024,256); x5.fillStyle='#050a10'; x5.fillRect(0,0,1024,256);
      x5.fillStyle='#3ad0ff'; x5.textAlign='center'; x5.textBaseline='middle';
      let fs5=96; x5.font='700 '+fs5+'px Arial';
      while(x5.measureText('STARHAVEN · КОСМОПОРТ').width>980&&fs5>40){ fs5-=2; x5.font='700 '+fs5+'px Arial'; }
      x5.fillText('STARHAVEN · КОСМОПОРТ',512,132);   // авто-кегль (фиксированные 96px резали края — образец ПОСАДКА 04:3095)
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(9,2.2),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c5),side:THREE.DoubleSide}),'sthNeon'));
      sm.position.set(746.55,Y+5.4,75); sm.rotation.y=-Math.PI/2; sthSignBoth(sm); }   // ФБ34: вывеска ВЫШЕ козырька и УЖЕ (краила арку и вход)
    neonB.push(new THREE.TorusGeometry(11.9,0.1,6,26,Math.PI).translate(758.5,Y,60),
               new THREE.TorusGeometry(11.9,0.1,6,26,Math.PI).translate(758.5,Y,88),
               mkBox(0.1,0.1,28,758.5,Y+11.9,74,1,1,false));
    steelB.push(mkBox(4.4,0.22,6.4,745.0,Y+3.9,75,1,1,false));   // козырёк над входом
    // --- ФБ33 МАРШРУТ ДВЕРЬ→РАКЕТА (плоский): ковровая полоса холла (тёмная плита + неоновые
    // кромки + шевроны) от двери (747,75) к северным воротам (765,60); вывеска «К РАКЕТЕ ↑»
    // изнутри над воротами; шевроны коридора (765, z56..36). Всё — БЕЗ коллайдеров.
    { const rugSeg=(x0,z0,x1,z1,w2,off,y2,bk)=>{ const dx=x1-x0, dz=z1-z0, L=Math.hypot(dx,dz)||1;
        const g=new THREE.BoxGeometry(L,0.03,w2); g.rotateY(Math.atan2(-dz,dx));
        g.translate((x0+x1)/2-dz/L*off, y2, (z0+z1)/2+dx/L*off); bk.push(g); };
      const pts=[[748,75],[756,74],[760.5,66.5],[765,61.5],[765,59.5]];
      for(let i=0;i<pts.length-1;i++){
        rugSeg(pts[i][0],pts[i][1],pts[i+1][0],pts[i+1][1],2.6,0,Y+0.035,cB1);          // ковёр (тёмная плита)
        rugSeg(pts[i][0],pts[i][1],pts[i+1][0],pts[i+1][1],0.08,1.34,Y+0.05,rtN);        // неоновые кромки
        rugSeg(pts[i][0],pts[i][1],pts[i+1][0],pts[i+1][1],0.08,-1.34,Y+0.05,rtN);
      }
      for(const [cx5,cz5] of [[752,74.5],[758,68],[763,62.5],[765,60.3]])
        rtB.push(mkBox(1.6,0.03,0.16,cx5,Y+0.06,cz5,1,1,false));   // шевроны холла
      for(const cz6 of [56,50,44,40,36])
        rtB.push(mkBox(0.16,0.03,1.6,765,Y+0.095,cz6,1,1,false));   // шевроны коридора (плато Y=2.0)
      for(const cz7 of [26,28,30])
        rtB.push(mkBox(1.4,0.03,0.16,763,Y+0.06,cz7,1,1,false));   // ФБ36-C: дорожка к воротам на оси x763
      rtN.push(mkBox(0.1,0.12,4.6,761.6,Y+0.06,28.2,1,1,false), mkBox(0.1,0.12,4.6,764.4,Y+0.06,28.2,1,1,false));   // ФБ35: неон-кромки дорожки посадки
    }
    { const [c12,x12]=cvw(512,128); x12.fillStyle='#050a10'; x12.fillRect(0,0,512,128);
      x12.strokeStyle='#3ad0ff'; x12.lineWidth=8; x12.strokeRect(8,8,496,112);
      x12.fillStyle='#3ad0ff'; x12.textAlign='center'; x12.textBaseline='middle';
      x12.font='700 60px Arial'; x12.fillText('К РАКЕТЕ  ↑',256,66);
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c12),side:THREE.DoubleSide}),'sthToRocket'));
      sm.position.set(765,Y+3.9,60.7); sthSignBoth(sm); }   // ФБ33: изнутри над воротами, лицом на подход
    // интерьер
    for(const sx of [751,755.5,760]){
      propB.push(mkBox(3.6,1.15,1.2,sx,Y+0.575,62.5,1,1,false));   // D: дерево — стойки у северной юбки
      const sc=new THREE.BoxGeometry(1.2,0.8,0.08); sc.rotateX(-0.4); sc.translate(sx,Y+1.85,61.9);
      litB.push(sc);
    }
    steelB.push(mkBox(4,1.15,1,751.5,Y+0.575,76.2,1,1,false));   // касса ФБ33 у западной двери
    { const [c6,x6]=cvw(512,128); x6.fillStyle='#050a10'; x6.fillRect(0,0,512,128);
      x6.fillStyle='#ffb14a'; x6.textAlign='center'; x6.textBaseline='middle';
      let fs2=34; x6.font='700 '+fs2+'px Arial';
      while(x6.measureText('КАССА · СМОТРОВАЯ $2000').width>460&&fs2>14){ fs2-=2; x6.font='700 '+fs2+'px Arial'; }
      x6.fillText('КАССА · СМОТРОВАЯ $2000',256,66);
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c6),side:THREE.DoubleSide}),'sthCash'));
      sm.position.set(751.5,Y+2.35,76.2); sm.rotation.y=-Math.PI/2; sthSignBoth(sm); }
    { const [c7,x7]=cvw(1024,512);
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(7,3.5),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c7),side:THREE.DoubleSide}),'sthBoard'));
      sm.position.set(758.5,Y+6.5,74.5); sm.rotation.y=-Math.PI/2; sthSignBoth(sm);
      steelB.push(CYL(0.06,0.06,4,6).translate(759.3,Y+8.5,71.8), CYL(0.06,0.06,4,6).translate(759.3,Y+8.5,77.2));
      window.__sthBoard={cv:c7,ctx:x7,mesh:sm}; }
    function sbBench(bk,x,z,yaw){
      const c=Math.cos(yaw), s=Math.sin(yaw);
      const put=(w,h,d,ox,oy,oz)=>{ const g=new THREE.BoxGeometry(w,h,d).toNonIndexed();
        g.rotateY(yaw); g.translate(x+ox*c+oz*s, Y+oy, z-ox*s+oz*c); bk.push(g); };
      put(1.8,0.08,0.5,0,0.45,0); put(1.8,0.5,0.08,0,0.72,-0.22);
      put(0.1,0.45,0.45,-0.8,0.22,0); put(0.1,0.45,0.45,0.8,0.22,0);
      const hx=0.9*Math.abs(c)+0.25*Math.abs(s), hz=0.9*Math.abs(s)+0.25*Math.abs(c);
      colliderRects.push({x0:x-hx,z0:z-hz,x1:x+hx,z1:z+hz,h:Y+0.78});
    }
    sbBench(propB,751,81,0); sbBench(propB,755.5,81,0); sbBench(propB,760,81,0);   // D: дерево вместо тёмной стали
    sbBench(propB,751,84.5,0); sbBench(propB,755.5,84.5,0);
    for(const [ax2,az2] of [[767.8,63.8],[767.8,66.6]]){
      steelB.push(mkBox(0.9,2.1,0.7,ax2,Y+1.05,az2,1,1,false));
      const scr=new THREE.BoxGeometry(0.62,0.9,0.06); scr.rotateX(-0.25); scr.translate(ax2,Y+1.5,az2-0.4);
      litB.push(scr);
      colliderRects.push({x0:ax2-0.45,z0:az2-0.4,x1:ax2+0.45,z1:az2+0.4,h:Y+2.1});
    }
    for(const [px3,pz3] of [[748.6,61.6],[768.4,86.4]]){
      propB.push(CYL(0.55,0.65,0.7,8).translate(px3,Y+0.35,pz3), CYL(0.09,0.14,3.8,7).translate(px3,Y+2.6,pz3));
      for(let i=0;i<6;i++){
        const lf=new THREE.BoxGeometry(0.16,0.04,1.7); lf.rotateX(-0.55); lf.rotateY(i*Math.PI/3);
        lf.translate(px3,Y+4.55,pz3); palmLeafB.push(lf);
      }
      colliderRects.push({x0:px3-0.6,z0:pz3-0.6,x1:px3+0.6,z1:pz3+0.6,h:Y+0.7});
    }
    for(const [tx3,tz3] of [[768.9,79.8],[768.9,81.5],[768.9,83.2]]){
      steelB.push(CYL(0.07,0.09,1.05,7).translate(tx3,Y+0.52,tz3));
      for(let i=0;i<3;i++){
        const bl=new THREE.BoxGeometry(0.5,0.06,0.12); bl.rotateY(i*Math.PI/3);
        bl.translate(tx3,Y+1.02,tz3); steelB.push(bl);
      }
      colliderRects.push({x0:tx3-0.14,z0:tz3-0.14,x1:tx3+0.14,z1:tz3+0.14,h:Y+1.05});
    }
    addMerged(steelB,sthSteel,true);
    addMerged(litB,sthScreen,false);
    addMerged(palmLeafB,leafAMat,false);
    addMerged(propB,propWoodMat,true);
    addMerged(neonB,neonMats[0],false);   // D: циан (был розовый [1])
    addMerged(cB1,sthConc,true);
    addMerged(pB1,poleMat,true);
    addMerged(rtB,markYMat,false);   // ФБ33: разметка маршрута
    addMerged(rtN,neonMats[0],false);   // ФБ33: неон маршрута
    // ================= СТАРТОВЫЙ КОМПЛЕКС + ПЕРРОН =================
    const st2=[], pr2=[], mk2=[], lt2=[];
    const STH={radars:[],spots:[],beacons:[],rocket:null,armPiv:null,fire:null,spotsMat:null,
      cash:{x:751.5,z:74.6},lift:{x:759,z:40.5},deck:{x:759,z:34},bought:false,ride:null,
      rocketAt:{x:759,z:22},
      doorL:sthDoorL,doorR:sthDoorR,doorCol:sthDoorCol,doorT:0,doorOpen:false,
      boarding:false,boardT:0,boardFrom:null,   // ФБ34: анимация загрузки у вышки
      gate:{open:false,k:0,arm:null,col:null,openedAt:0,manual:false}};   // AUDIT: manual — РУЧНОЙ режим шлагбаума (переключает E-тумблер)
    window.STHAVEN=STH;
    // --- ФБ33 СТАРТОВАЯ ПЛОЩАДКА-ДЕКАЛ (ревью-фикс high-1: подиум-пьедестал ФБ32 20x20 h2.2 +
    // парапет h5.1 + коллайдеры h4.2 УДАЛЕНЫ — пешеходная доступность с doors требовала плоского
    // маршрута; апекс прыжка 2.94 < 3.9). Декал mkBox(18,0.12,18) БЕЗ коллайдеров и БЕЗ
    // floorRect — groundY везде 2.0 (плато-terrainH); + декал огневой траншеи. Перепад НУЛЕВОЙ.
    st2.push(mkBox(18,0.12,18,759,Y+0.06,22,1,1,false));
    st2.push(mkBox(3.2,0.05,8.5,759,Y+0.145,22,1,1,false));   // огневая траншея (декал под ракетой)
    // FB46-3: floorRect стартовой площадки — физический пол = верх декали (2.12): без
    // него игрок ТОНУЛ на 12 см в декаде («застрять в текстурах»). Pre-scan floorRects
    // (h>1.16) ловит её ДО terrain-short-circuit; гейты indoorsK/roofOpenSky (f.h>ps.y+1.5)
    // её НЕ триггерят (2.12 < 2.12+1.5) — дождь на площадке работает.
    floorRects.push({x0:750,z0:13,x1:768,z1:31,h:Y+0.12});
    mk2.push(mkBox(22,0.03,0.3,759,Y+0.045,10.8,1,1,false), mkBox(22,0.03,0.3,759,Y+0.045,33.2,1,1,false));
    // --- «STARHAVEN-1» ФБ33 на столбах у юго-западного угла площадки (751,29) ---
    { const [c13,x13]=cvw(512,128); x13.fillStyle='#050a10'; x13.fillRect(0,0,512,128);
      x13.strokeStyle='#ffb14a'; x13.lineWidth=8; x13.strokeRect(8,8,496,112);
      x13.fillStyle='#ffb14a'; x13.textAlign='center'; x13.textBaseline='middle';
      x13.font='700 72px Arial'; x13.fillText('STARHAVEN-1',256,66);
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(5.6,1.4),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c13),side:THREE.DoubleSide}),'sthPad1'));
      sm.position.set(746.4,Y+2.6,24); sm.rotation.y=Math.PI/2; sthSignBoth(sm);
      pr2.push(CYL(0.09,0.12,2.6,7).translate(746.4,Y+1.3,21.8), CYL(0.09,0.12,2.6,7).translate(746.4,Y+1.3,26.2)); }   // ФБ34: знак с площадки на западную кромку, лицом на восток
    // --- башня обслуживания ФБ33 (759,34) ---
    for(const [cx4,cz4] of [[757.4,32.4],[760.6,32.4],[757.4,35.6],[760.6,35.6]])
      pr2.push(CYL(0.18,0.22,34,8).translate(cx4,Y+17,cz4));
    for(let hy2=6;hy2<=34;hy2+=4) st2.push(mkBox(4.2,0.3,4.2,759,Y+hy2,34,1,1,false));
    for(const [cx4,cz4] of [[757.4,32.4],[760.6,32.4],[757.4,35.6],[760.6,35.6]])
      colliderRects.push({x0:cx4-0.24,z0:cz4-0.24,x1:cx4+0.24,z1:cz4+0.24,h:Y+34});
    { const arm=new THREE.Group(); arm.position.set(759,Y+14,34); scene.add(arm);
      // ФБ32: рукав — ДЕТИ группы (вся ферма вращается с armPiv вокруг башни; покой
      // rotation.y=π/2 задаёт updateStarhaven — рукав смотрит НА ракету (−z от башни))
      const a1=new THREE.Mesh(new THREE.BoxGeometry(11,0.25,0.3),sthSteel); a1.position.set(5.5,0.32,0); arm.add(a1);
      const a2=new THREE.Mesh(new THREE.BoxGeometry(11,0.25,0.3),sthSteel); a2.position.set(5.5,-0.32,0); arm.add(a2);
      for(const az4 of [-0.32,0.32]) for(const ax4 of [2.5,6,9.5]){
        const vb=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.64,0.14),sthSteel); vb.position.set(ax4,az4,0); arm.add(vb); }
      const pad=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.1,1.6),sthSteel); pad.position.set(10.7,-0.4,0); arm.add(pad);
      STH.armPiv=arm; }
    // терраса на башне ФБ33 (верх 20.4) + перила 3 стороны (юг — вход из лифта)
    st2.push(mkBox(8,0.4,8,759,20.2,34,1,1,false));
    floorRects.push({x0:755,z0:30,x1:763,z1:38,h:20.4});
    st2.push(mkBox(8,1.1,0.15,759,21,30.2,1,1,false), mkBox(8,1.1,0.15,759,21,37.8,1,1,false),
             mkBox(0.15,1.1,8,755.2,21,34,1,1,false));
    colliderRects.push({x0:755,z0:29.9,x1:763,z1:30.5,h:21.5,hy:20.4},
      {x0:755,z0:37.5,x1:763,z1:38.1,h:21.5,hy:20.4},
      {x0:754.9,z0:30.5,x1:755.5,z1:37.5,h:21.5,hy:20.4});
    for(const [cx4,cz4] of [[757.8,39.8],[760.2,39.8],[757.8,42.2],[760.2,42.2]])
      pr2.push(CYL(0.07,0.08,3.4,7).translate(cx4,Y+1.7,cz4));
    st2.push(mkBox(3,0.15,3,759,Y+3.45,41,1,1,false));
    // --- ракета ФБ33 (759,22) — база НА плато (RKB=2.0; пьедестал удалён) ---
    { const rocket=new THREE.Group(); rocket.position.set(759,RKB,22); scene.add(rocket);
      const bm=new THREE.Mesh(new THREE.CylinderGeometry(3.0,3.4,26,16),sthWhite); bm.position.y=13; bm.castShadow=true; rocket.add(bm);
      const nm=new THREE.Mesh(new THREE.ConeGeometry(3.0,9,16),sthWhite); nm.position.y=30.5; nm.castShadow=true; rocket.add(nm);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(3.02,0.14,6,24),neonMats[2]); ring.rotation.x=Math.PI/2; ring.position.y=26.1; rocket.add(ring);
      const tk=new THREE.Mesh(new THREE.CylinderGeometry(3.45,3.45,1.3,16),sthDark); tk.position.y=6.5; rocket.add(tk);
      for(const s of [-1,1]){
        const br=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.3,18,10),sthWhite); br.position.set(s*4.5,9.5,0); br.castShadow=true; rocket.add(br);
        const bc=new THREE.Mesh(new THREE.ConeGeometry(1.1,3,10),sthRed); bc.position.set(s*4.5,20,0); rocket.add(bc);
        const bf=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.7,1.2,8),sthDark); bf.position.set(s*4.5,-0.66,0); rocket.add(bf);   // FB46-5: -6 см — верхняя крышка совпадала по высоте с верхом плиты (z-fight)
      }
      const nz=new THREE.Mesh(new THREE.CylinderGeometry(1.7,2.3,2.4,12),sthDark); nz.position.y=-1.26; rocket.add(nz);   // FB46-5: -6 см (крышка на верху плиты)
      { const [c8,x8]=cvw(256,1024); x8.fillStyle='#e8ecef'; x8.fillRect(0,0,256,1024);
        x8.fillStyle='#b03028'; x8.fillRect(64,0,128,1024);
        x8.save(); x8.translate(128,512); x8.rotate(-Math.PI/2);
        x8.fillStyle='#0c1520'; x8.textAlign='center'; x8.textBaseline='middle';
        x8.font='700 92px Arial'; x8.fillText('STARHAVEN',0,0); x8.restore();
        const lg=new THREE.Mesh(new THREE.PlaneGeometry(2,8),
          rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c8)}),'sthLogo'));
        lg.position.set(-3.46,13,0); lg.rotation.y=-Math.PI/2; lg.userData.noHit=true; rocket.add(lg); }
      const bulb=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff4040,transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false}));
      bulb.scale.setScalar(1.4); bulb.position.set(0,35.4,0); rocket.add(bulb); STH.beacons.push(bulb);
      const fire=new THREE.Group(); fire.position.y=-2.4; rocket.add(fire);
      const f1=new THREE.Mesh(new THREE.ConeGeometry(1.5,6,10,1,true),new THREE.MeshBasicMaterial({color:0xff5000,toneMapped:false,transparent:true,opacity:0.92,depthWrite:false}));
      f1.rotation.x=Math.PI; f1.position.y=-3; fire.add(f1);
      const f2=new THREE.Mesh(new THREE.ConeGeometry(0.9,4.2,10,1,true),new THREE.MeshBasicMaterial({color:0xffc23a,toneMapped:false,transparent:true,opacity:0.9,depthWrite:false}));
      f2.rotation.x=Math.PI; f2.position.y=-2.2; fire.add(f2);
      fire.visible=false; STH.fire=fire;
      // FB46-4: НАСТОЯЩИЙ источник света из попы (фидбек «нормальный источник света —
      // из попы летящей ракеты»). Свет ВСЕГДА в сцене (число светов константно — иначе
      // recompilляция шейдеров на каждом видимости); в покое intensity=0, позиция
      // синхронизируется каждый кадр в updateStarhaven.
      const eng=new THREE.PointLight(0xff8a3a,0,85,1.7);
      eng.position.set(759,RKB-2.6,22); scene.add(eng); STH.eng=eng;
      const pool=new THREE.Mesh(new THREE.CircleGeometry(11,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xff8a3a,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
      pool.position.set(759,Y+0.12,22); pool.userData.noHit=true; scene.add(pool); STH.pool=pool;   // ФБ35: зарево под ракетой на burn/landing
      STH.rocket=rocket;
      // FB46-3: коллайдеры ракеты (фидбек «застрять в текстурах»): БЕЗ них в корпус можно
      // было ВОЙТИ, и камера третьего лица зарывалась в белый борт. Корпус + два бустера.
      // Посадка: гейт boardB глушит физику — ps пишет boardTween; всадник: carry-хук
      // синкает ps каждый кадр; высадка (762,26) — ВНЕ rects корпуса (z25.5+r).
      const rkR=[{x0:755.5,z0:18.5,x1:762.5,z1:25.5,h:Y+26},   // ФБ51: ссылки — гейт «ракета на площадке» в updateStarhaven
        {x0:753.1,z0:20.6,x1:755.9,z1:23.4,h:Y+19},
        {x0:762.1,z0:20.6,x1:764.9,z1:23.4,h:Y+19}];
      for(const rkc of rkR) colliderRects.push(rkc); STH.rkCol=rkR; }
    // --- прожектора площадки: FB46-4 конусы УБРАНЫ (фидбек «дурацкие конусы») —
    // мачты+головы остались декором; свет у ракеты даёт ЕЁ ХВОСТ (STH.eng) ---
    for(const [sxp,szp] of [[748.6,11.6],[769.4,11.6],[748.6,32.4],[769.4,32.4]]){
      pr2.push(CYL(0.09,0.12,4.6,7).translate(sxp,Y+2.3,szp));   // ФБ35: мачты прожекторов
      lt2.push(mkBox(0.7,0.5,0.5,sxp,Y+4.7,szp,1,1,false));   // ФБ35: головы прожекторов (эмиссия)
    }
    // --- пассажирский шаттл ФБ33 (771,36) ---
    { const sh=new THREE.Group(); sh.position.set(771,Y,36); scene.add(sh);
      const add=(mesh,x,y,z)=>{ mesh.position.set(x,y,z); mesh.castShadow=true; sh.add(mesh); return mesh; };
      add(new THREE.Mesh(new THREE.BoxGeometry(7,2,2.4),sthWhite),0,1.5,0);
      const nose=new THREE.Mesh(new THREE.ConeGeometry(1.2,2.2,10),sthWhite); nose.rotation.z=-Math.PI/2; add(nose,4.6,1.5,0);
      add(new THREE.Mesh(new THREE.BoxGeometry(1.4,0.2,2.4),sthWhite),-3.9,1.5,0);
      add(new THREE.Mesh(new THREE.BoxGeometry(1.5,1.7,0.12),sthRed),-2.8,3.1,0);
      for(const s of [-1,1]){
        const wl=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.14,1.5),sthWhite); wl.rotation.z=-s*0.1; add(wl,-0.4,1.25,s*1.7);
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.42,0.9,8).rotateZ(Math.PI/2),sthDark),-4.2,1.2,s*0.7);
      }
      add(new THREE.Mesh(new THREE.BoxGeometry(5,0.3,2.44),sthDark),1.2,2.15,0);
      for(const wx of [-2.5,0,2.5]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.14,1,7),sthSteel),wx,0.5,0);
      for(const [wx,wz] of [[-2.5,-1.05],[2.5,-1.05],[-2.5,1.05],[2.5,1.05]])
        add(new THREE.Mesh(new THREE.BoxGeometry(0.5,0.1,0.4),sthDark),wx,0.05,wz);
      const ramp2=new THREE.BoxGeometry(0.9,0.08,3.6).toNonIndexed(); ramp2.rotateX(-0.55); ramp2.translate(769,Y+0.9,39.3); st2.push(ramp2);
      colliderRects.push({x0:766.5,z0:33.5,x1:775.5,z1:38.5,h:Y+3.4});   // ЕДИНСТВЕННОЕ сужение коридора: до x<=766.12 при r=0.38 (4.5 м — проходимо)
      mk2.push(mkBox(0.3,0.03,3,767.4,Y+0.045,31.5,1,1,false), mkBox(0.3,0.03,3,767.4,Y+0.045,40.5,1,1,false)); }
    // --- заправочный truck ФБ33 (сдвиг), погрузчик (773,44) — ВОСТОЧНЕЕ коридора x762..768,
    // контейнеры, баки ГИДРАЗИН (771,58)/(774.5,58) + знак С БАКАМИ (столб x>768.5) ---
    { pr2.push(CYL(1.1,1.1,4.6,10).rotateZ(Math.PI/2).translate(772,Y+1.35,54));
      st2.push(mkBox(1.2,1.2,1.4,774.9,Y+1.2,54,1,1,false));
      for(const [wx,wz] of [[770.2,52.8],[773.8,52.8],[770.2,55.2],[773.8,55.2]])
        pr2.push(CYL(0.42,0.42,0.3,10).rotateX(Math.PI/2).translate(wx,Y+0.42,wz));
      colliderRects.push({x0:769.4,z0:52.4,x1:776,z1:55.6,h:Y+2.3}); }
    { st2.push(mkBox(1.4,0.9,1,773,Y+0.75,44,1,1,false), mkBox(0.12,0.08,1.4,771.6,Y+0.4,43.6,1,1,false),
               mkBox(0.12,0.08,1.4,771.6,Y+0.4,44.4,1,1,false), mkBox(1.2,1,1.2,772.6,Y+0.9,44,1,1,false));
      colliderRects.push({x0:771,z0:43,x1:775,z1:45,h:Y+1.5}); }
    { const CONT=[stdMat(0xb03028,0.7),stdMat(0x2a5aa0,0.7),stdMat(0x2a7a4a,0.7),stdMat(0xb08a2a,0.7)];
      const spots2=[[771.8,64.5,Y+1.25],[774,64.5,Y+1.25],[776.2,64.5,Y+1.25],[774,64.5,Y+3.75]];
      for(let i2=0;i2<4;i2++){
        const cm=new THREE.Mesh(new THREE.BoxGeometry(2.6,2.5,2.4),CONT[i2]);
        cm.position.set(spots2[i2][0],spots2[i2][2],spots2[i2][1]); cm.castShadow=true; scene.add(cm);
      }
      colliderRects.push({x0:770.5,z0:63.3,x1:777.5,z1:65.7,h:Y+5.1}); }
    for(const bx5 of [771,774.5]){
      st2.push(mkBox(0.5,0.5,1.3,bx5-1.6,Y+0.25,58,1,1,false), mkBox(0.5,0.5,1.3,bx5+1.6,Y+0.25,58,1,1,false));
      const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.3,6,12).rotateZ(Math.PI/2),sthWhite);
      tank.position.set(bx5,Y+1.75,58); tank.castShadow=true; scene.add(tank);
      colliderRects.push({x0:bx5-1.6,z0:56.4,x1:bx5+1.6,z1:59.6,h:Y+3});
    }
    { pr2.push(CYL(0.08,0.1,2.6,7).translate(774,Y+1.3,60.5));
      const [c10,x10]=cvw(512,128); x10.fillStyle='#101010'; x10.fillRect(0,0,512,128);
      x10.strokeStyle='#ffb14a'; x10.lineWidth=8; x10.strokeRect(10,10,492,108);
      x10.fillStyle='#ffb14a'; x10.textAlign='center'; x10.textBaseline='middle';
      x10.font='700 36px Arial'; x10.fillText('ГИДРАЗИН · ОГНЕОПАСНО',256,66);
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(3.4,0.85),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c10),side:THREE.DoubleSide}),'sthHyd'));
      sm.position.set(774,Y+2.9,60.5); sthSignBoth(sm); }
    // --- радары ---
    function makeRadar(rx,rz){
      const g=new THREE.Group(); g.position.set(rx,Y,rz); scene.add(g);
      const post=new THREE.Mesh(CYL(0.22,0.3,3.2,8),sthSteel); post.position.y=1.6; post.castShadow=true; g.add(post);
      const piv=new THREE.Group(); piv.position.y=3.5; g.add(piv);
      const dish=new THREE.Mesh(new THREE.ConeGeometry(2.4,1.1,14,1,true),sthSteel); dish.rotation.x=0.55; dish.castShadow=true; piv.add(dish);
      STH.radars.push(piv);
      colliderRects.push({x0:rx-0.5,z0:rz-0.5,x1:rx+0.5,z1:rz+0.5,h:Y+3.6});
    }
    makeRadar(772,12); makeRadar(776,91.5);   // ФБ34-C: первый радар С площадки — тарелка r2.4 в углу читалась «купол-мусором» подrocket-подходом
    // --- флагшток ФБ33 (746.8,38) ---
    { pr2.push(CYL(0.07,0.1,12,7).translate(746.8,Y+6,38));
      colliderRects.push({x0:746.6,z0:37.8,x1:747.2,z1:38.2,h:Y+12});
      const [c11,x11]=cvw(256,160); x11.fillStyle='#0c2036'; x11.fillRect(0,0,256,160);
      x11.fillStyle='#3ad0ff'; x11.beginPath(); x11.moveTo(50,40); x11.lineTo(180,80); x11.lineTo(50,120); x11.closePath(); x11.fill();
      const fl=new THREE.Mesh(new THREE.PlaneGeometry(2.6,1.6),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c11),side:THREE.DoubleSide}),'sthFlag'));
      fl.position.set(746.8,Y+10.9,38.85); fl.userData.noHit=true; scene.add(fl); }
    // --- ангар ФБ33 (753,49) r7 — восточная стена <=760.4 (вне коридора x762..768); фасадом
    // (разрез) на юг z41, задником на север z57
      // ФБ48-4: оболочка и задник — ДВУСТОРОННЯЯ копия стали (односторонняя изнутри не
      // рисовалась: «ангар изнутри невидимый»). Тор/дуги и балки — обычный sthSteel.
      const sthSteel2=sthSteel.clone(); sthSteel2.side=THREE.DoubleSide;
      sthSteel2.emissive.setHex(0x2a2f36); sthSteel2.emissiveIntensity=0.55;   // ФБ48-4b: внутренние грани смотрят вниз (только groundColor hemi) — внутри читался пустотой
    { const shell=new THREE.Mesh(new THREE.CylinderGeometry(7,7,16,16,1,true,Math.PI/2,Math.PI).rotateX(Math.PI/2),sthSteel2);
      shell.position.set(753,Y,49); shell.castShadow=true; scene.add(shell);
      const rim=new THREE.Mesh(new THREE.TorusGeometry(7.2,0.3,6,26,Math.PI),sthSteel); rim.position.set(753,Y,41); scene.add(rim);
      const back=new THREE.Mesh(new THREE.CircleGeometry(7,18,0,Math.PI).rotateY(Math.PI),sthSteel2); back.position.set(753,Y,57); scene.add(back);
      for(let i2=0;i2<6;i2++){
        const ang2=Math.PI*(0.15+0.7*i2/5);
        const beam=new THREE.Mesh(CYL(0.14,0.14,6,6),sthSteel);
        beam.position.set(753+Math.cos(ang2)*2.5,Y+3,49); beam.castShadow=true; scene.add(beam);
      }
      for(const ry2 of [Y+2,Y+4,Y+6]){
        const rr=new THREE.Mesh(new THREE.TorusGeometry(2.4,0.08,6,18).rotateX(Math.PI/2),sthSteel);
        rr.position.set(753,ry2,49); scene.add(rr);
      }
      colliderRects.push({x0:745.6,z0:41,x1:747.2,z1:57,h:Y+8},{x0:758.8,z0:41,x1:760.4,z1:57,h:Y+8},
        {x0:746,z0:53.8,x1:760,z1:57,h:Y+8});
      const bea=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff4040,transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false}));
      bea.scale.setScalar(1.2); bea.position.set(753,Y+8.6,49); scene.add(bea); STH.beacons.push(bea); }
    // --- ФБ35 ПАРКОВКА за шлагбаумом (западнее будки КПП, x706..720 × z78..98 — внутри FLAT-зоны
    // [706,64,752,112], грунт 0): асфальт-декал, забор h1.3 с ДВУМЯ проходами (север — на след
    // h104, восток — к КПП), парковочная разметка, 5 припаркованных тачек с коллайдерами,
    // фонарь, вывеска «ПАРКОВКА» лицом на след.
    { pkB.push(mkBox(14,0.08,20,713,0.04,88,1,1,false));
      const F=[[713,78,14,0.25],[706.1,88,0.25,20],[719.9,81,0.25,6],[719.9,94,0.25,8],[713,98,14,0.25]];   // ФБ36: северный проход заперт — въезд парковки ОДИН (восток), за шлагбаумом №2
      for(const [fx5,fz5,fw5,fd5] of F){
        colliderRects.push({x0:fx5-fw5/2,z0:fz5-fd5/2,x1:fx5+fw5/2,z1:fz5+fd5/2,h:1.3});
        const along=fw5>fd5, len=along?fw5:fd5, n4=Math.max(2,Math.round(len/2.3));   // ФБ36: столбы+две планки
        for(let i4=0;i4<=n4;i4++){ const o4=-len/2+i4*(len/n4);
          st2.push(mkBox(0.12,1.25,0.12,fx5+(along?o4:0),0.625,fz5+(along?0:o4),1,1,false)); }
        st2.push(mkBox(along?len:0.07,0.07,along?0.07:len,fx5,0.55,fz5,1,1,false),
                 mkBox(along?len:0.07,0.07,along?0.07:len,fx5,1.05,fz5,1,1,false));
      }
      for(const [mx5,mz5] of [[709.5,82.5],[714,82.5],[718.5,82.5],[709.5,93.5],[714,93.5]])
        mk2.push(mkBox(0.12,0.03,5,mx5-2.2,0.095,mz5,1,1,false), mkBox(0.12,0.03,5,mx5+2.2,0.095,mz5,1,1,false));
      const CARC=[0xb03028,0x2a5aa0,0x2a7a4a,0xb08a2a,0x777d85];
      for(let i3=0;i3<5;i3++){
        const [cx5,cz5]=[[709.5,82.5],[714,82.5],[718.5,82.5],[709.5,93.5],[714,93.5]][i3];
        const body=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.1,4.2),stdMat(CARC[i3],0.5));
        body.position.set(cx5,0.85,cz5); body.castShadow=true; scene.add(body);
        const cab=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.6,2.0),stdMat(0x22262b,0.4));
        cab.position.set(cx5,1.7,cz5); cab.castShadow=true; scene.add(cab);
        whlB.push(mkBox(0.22,0.55,0.75,cx5-0.95,0.28,cz5-1.45,1,1,false), mkBox(0.22,0.55,0.75,cx5+0.95,0.28,cz5-1.45,1,1,false),
                 mkBox(0.22,0.55,0.75,cx5-0.95,0.28,cz5+1.45,1,1,false), mkBox(0.22,0.55,0.75,cx5+0.95,0.28,cz5+1.45,1,1,false));   // ФБ36: колёса
        glsB.push(mkBox(1.5,0.5,0.12,cx5,1.62,cz5+1.02,1,1,false));   // ФБ36: лобовое
        colliderRects.push({x0:cx5-0.95,z0:cz5-2.15,x1:cx5+0.95,z1:cz5+2.15,h:1.5});
      }
      pr2.push(CYL(0.09,0.12,4.6,7).translate(713,2.3,88));
      lt2.push(mkBox(0.3,0.22,0.3,713,4.72,88,1,1,false));
      const [c15,x15]=cvw(512,128); x15.fillStyle='#0c1520'; x15.fillRect(0,0,512,128);
      x15.strokeStyle='#ffb14a'; x15.lineWidth=8; x15.strokeRect(8,8,496,112);
      x15.fillStyle='#ffb14a'; x15.textAlign='center'; x15.textBaseline='middle';
      x15.font='700 64px Arial'; x15.fillText('ПАРКОВКА',256,66);
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(3.6,0.9),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c15),side:THREE.DoubleSide}),'sthPark'));
      sm.position.set(713,2.4,97.6); sm.rotation.y=0; sthSignBoth(sm);   // ФБ36: нормаль +z на след (прибытие); π смотрела в интерьер и зеркалила
      pr2.push(CYL(0.09,0.12,2.4,7).translate(711.2,1.2,97.6), CYL(0.09,0.12,2.4,7).translate(714.8,1.2,97.6)); }
    // --- КПП ФБ33 у подножия рампы (729,75) — ЯВНАЯ Y-ПЕРЕБАЗИРОВКА на грунт 0: FLAT-зона
    // [706,64,752,112] ensures дюна 0.000. Будка западнее следа (722.5,81.5); шлагбаум ПОПЕРЁК
    // следа z=76 (pivot 725.5,1.25,76, bar +x 9.5 — пересекает след x=729 и въезд на
    // рампу x731..735; подъём rotation.z=+k*1.35). ФИКС 04b: в первом патче bar лёг ВДОЛЬ
    // следа (−z при pivot x=729) — не перекрывал проезд.
    // Коллайдер шлагбаума .open — в updateStarhavenGate.
    st2.push(mkBox(2.6,2.5,2.6,722.5,1.25,81.5,1,1,false));
    lt2.push(mkBox(1.6,0.8,0.06,722.5,1.6,80.1,1,1,false));
    st2.push(mkBox(3,0.15,3,722.5,2.6,81.5,1,1,false));
    pr2.push(CYL(0.09,0.11,2.6,7).translate(725.5,1.3,76));
    const boomG=new THREE.Group(); boomG.position.set(725.5,1.25,76); scene.add(boomG);
    { const bar=new THREE.Mesh(new THREE.BoxGeometry(9.5,0.14,0.14),sthRed); bar.position.set(4.75,0,0); boomG.add(bar); }
    const sthBoomCol={x0:725.3,z0:75.85,x1:735.2,z1:76.15,h:1.6,open:false};   // ФИКС 04b: поперёк следа
    colliderRects.push(sthBoomCol);
    STH.gate={open:false,k:0,arm:boomG,col:sthBoomCol,openedAt:0,manual:false};   // AUDIT: manual — в РУЧНОМ режиме авто-логика шлагбаум не трогает
    pr2.push(CYL(0.09,0.11,2.6,7).translate(721.6,1.3,83.6));   // ФБ36: шлагбаум №2 — пилон восточного прохода
    const boom2G=new THREE.Group(); boom2G.position.set(721.6,1.25,83.6); scene.add(boom2G);
    { const bar2=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.14,6.6),sthRed); bar2.position.set(0,0,3.3); boom2G.add(bar2); }
    const sthBoom2Col={x0:721.45,z0:83.9,x1:721.75,z1:90.1,h:1.6,open:false};
    colliderRects.push(sthBoom2Col);
    STH.gate.arm2=boom2G; STH.gate.col2=sthBoom2Col;   // ФБ36: №2 поднимается вместе с №1 (один гейт)
    // --- 9 idle-педов плато ФБ33 (инженеры — НА плато вокруг площадки, y=2.0) ---
    function sthPed(x,z,rotY,torso){
      const {g,parts}=makeHuman(); scene.add(g);
      g.position.set(x,Y,z); g.rotation.y=rotY;
      if(torso){ const tm=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo); if(tm)tm.material=stdMat(torso,0.85); }
      for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=false;});
      peds.push({g,parts,x0:x,x1:x,z0:z,z1:z,per:1,s:0,spd:0,phase:Math.random()*9,down:0,fall:0,y:Y,idle:true,vis:true,sh:false,noSh:true});
    }
    // ФБ35: ворота посадочного узла у вышки (759,30.5) — колонны+перемычка+вывеска «ПОСАДКА»
    { st2.push(mkBox(0.35,3.2,0.35,760.9,Y+1.6,30.5,1,1,false), mkBox(0.35,3.2,0.35,765.1,Y+1.6,30.5,1,1,false),
               mkBox(4.55,0.35,0.4,763,Y+3.35,30.5,1,1,false));   // ФБ36-C: ворота на оси коридора (x763) — башня обслуживания (759,34) перекрывала вывеску с подхода
      colliderRects.push({x0:760.7,z0:30.3,x1:761.1,z1:30.7,h:Y+3.2},{x0:764.9,z0:30.3,x1:765.3,z1:30.7,h:Y+3.2});
      const [c14,x14]=cvw(512,128); x14.fillStyle='#050a10'; x14.fillRect(0,0,512,128);
      x14.strokeStyle='#3ad0ff'; x14.lineWidth=8; x14.strokeRect(8,8,496,112);
      x14.fillStyle='#3ad0ff'; x14.textAlign='center'; x14.textBaseline='middle';
      let fs14=52; x14.font='700 '+fs14+'px Arial';
      while(x14.measureText('ПОСАДКА · STARHAVEN-1').width>470&&fs14>18){ fs14-=2; x14.font='700 '+fs14+'px Arial'; }
      x14.fillText('ПОСАДКА · STARHAVEN-1',256,66);   // ФБ36: авто-кегль (фиксированные 52px резали края)
      const sm=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),
        rawColorMat(new THREE.MeshBasicMaterial({map:texPot(c14),side:THREE.DoubleSide}),'sthBoard2'));
      sm.position.set(763,Y+4.2,30.8); sthSignBoth(sm); }   // ФБ36-B: плоскость на СЕВЕРЕ колонн (з30.8) — подход с коридора видит её ПЕРЕД колоннами (камера на большем z)
      // ФБ35-B: БЕЗ rotation.y=π — плоскость с нормалью +z уже смотрит на север (подход с коридора); π зеркалил текст
    sthPed(748.5,73.8,Math.PI/2); sthPed(748.5,76.2,Math.PI/2);   // очередь у западной двери
    sthPed(751.5,73.2,0); sthPed(751.5,76.8,Math.PI);   // касса: покупатель и продавец
    sthPed(754.2,36.6,1.2,0xd2711a); sthPed(756.4,38.2,-2.2,0xd2711a);   // ФБ34: инженеры у вышки (были в 3.6 м от оси ракеты — «стоят под ней»)
    sthPed(755,38,Math.PI);   // охрана у ангара
    sthPed(770,47,0); sthPed(770,56,0);   // перрон у шаттла/баков (ВНЕ коридора x762..768)
    addMerged(st2,sthSteel,true);
    addMerged(pr2,poleMat,true);
    addMerged(mk2,markYMat,false);
    addMerged(lt2,sthScreen,false);
    addMerged(pkB,sthConc,true);   // ФБ35: асфальт парковки
    addMerged(whlB,stdMat(0x14161a,0.7),true);   // ФБ36: колёса парковочных тачек
    addMerged(glsB,stdMat(0x27384a,0.15),true);   // ФБ36: лобовые
    // ================= ЛОГИКА: цикл взлёта + E-ветка =================
    STH.st='idle'; STH.t=0; STH.arm=0; STH.smkT=0; STH.smkA=0; STH.roar=null; STH.boardKey='';   // FB46: smkA — дым набора высоты
    sthRedraw('idle');   // idle-табло рисуется сразу: без этого канвас чёрный до первого авто-запуска (40 с)
    function sthRedraw(key){
      STH.boardKey=key;
      const bb=window.__sthBoard; if(!bb) return;
      const x7=bb.ctx, blink=Math.floor(performance.now()*0.002)%2===0;
      x7.fillStyle='#050b12'; x7.fillRect(0,0,1024,512);
      x7.strokeStyle='#3ad0ff'; x7.lineWidth=8; x7.strokeRect(8,8,1008,496);
      x7.fillStyle='#3ad0ff'; x7.textAlign='center'; x7.textBaseline='middle';
      x7.font='700 64px Arial'; x7.fillText('STARHAVEN · ОТПРАВЛЕНИЯ',512,80);
      const rows=[['ОРИОН-7 — ОРБИТА','—'],['ОРИОН-8 — ПРИЁМ','—'],['ЗЕТА-КРЫЛО — ГРУЗ','ПО ГРАФИКУ']];
      if(STH.st==='count') rows[0][1]='ЗАПУСК ЧЕРЕЗ '+Math.ceil((10000-(performance.now()-STH.t))/1000)+' С';
      else if(STH.st==='burn') rows[0][1]=blink?'СТАРТ':'· · ·';
      else if(STH.st==='away') rows[0][1]='ВОЗВРАТ ЧЕРЕЗ '+Math.max(0,Math.ceil(110-(performance.now()-STH.t)/1000))+' С';   // ФБ36: отсчёт до возврата; ФБ76: возврат восстановлен (ФБ75 ошибочно убрал) — точка исчезновения/появления поднята до 520 м
      else if(STH.st==='landing') rows[0][1]='ПОСАДКА ЧЕРЕЗ '+Math.max(0,Math.ceil(20-(performance.now()-STH.t)/1000))+' С';   // ФБ36: отсчёт до посадки; ФБ76: 14->20 с
      else if(STH.st==='dwell') rows[0][1]='К РУЛЕЖНОЙ';
      for(let i=0;i<3;i++){
        x7.textAlign='left'; x7.fillStyle='#eef2f6'; x7.font='700 44px Arial';   // ФБ36-B: 52px не влезал рядом с отсчётом
        x7.fillText(rows[i][0],60,190+i*110);
        x7.textAlign='right'; x7.font='700 40px Arial';
        x7.fillStyle=(i===0&&(STH.st==='burn'||STH.st==='landing'))?'#ffb14a':'#cfe4f2';
        x7.fillText(rows[i][1],964,190+i*110);
      }
      bb.mesh.material.map.needsUpdate=true;
    }
    function sthRoar(vol){
      if(!actx) return;
      if(!STH.roar){
        const sr=actx.sampleRate, buf=actx.createBuffer(1,(sr*2)|0,sr), d=buf.getChannelData(0);
        let last=0;
        for(let i=0;i<d.length;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*9; }
        const src=actx.createBufferSource(); src.buffer=buf; src.loop=true;
        const lp=actx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=130;
        const gn=actx.createGain(); gn.gain.value=0.0001;
        src.connect(lp); lp.connect(gn); gn.connect(actx.destination); src.start();
        STH.roar=gn;
      }
      const g=STH.roar.gain, t0=actx.currentTime;
      g.cancelScheduledValues(t0); g.setTargetAtTime(Math.max(0.0001,vol),t0,0.25);
    }
    // ФБ33: кабина-перенос — ps всадника синкается с ракетой ДО камеры того же кадра
    // (хук 14_main сразу после ELEV.carry/AELEV.carry; камера 14_main:822-859 использует ps).
    // player.g скрывается (прецедент 09:471/487); гейт 14_main не возвращает его видимым в полёте.
    STH.carry=function(ps){ ps.x=STH.rocketAt.x; ps.y=STH.rocket.position.y+2.5; ps.z=STH.rocketAt.z; ps.vy=0; player.g.visible=false; };
    // ФБ117: ОБЛАКО плейма STARHAVEN — выделенный облак «огромных клубов» ОТДЕЛЬНО от
    // городского пула SMOKE (170 точек, размер 1.35: на burn он насыщался и был
    // мелким для масштаба запуска). Свой Points с ShaderMaterial: per-particle размер/
    // альфа/оттенок, рост + плавучесть + drag; ОДИН draw call; CPU 420 частиц/кадр —
    // микросекунды; цена кадра — fillrate мягких спрайтов с depthTest (gl_PointSize
    // зажат 640 px — потолок fill). Туман ВРУЧНУЮ: чанки three для ShaderMaterial не
    // обновляются(renderer'ом), а scene.fog (FogExp2) меняется погодой — цвет/плотность
    // синкаются каждый тик. Видимость.points — гейт «есть живые» (r128 блендит и при
    // альфа=0 — урок ФБ53).
    const PLM={n:640,i:0,acc:0,alive:0};   // ФБ118: пул 260->420 — под удвоенную плотность и крупные клубы; ФБ119: 420->640 — общий эмиттер (ракета + пожары + взрывы + ядерка)
    PLM.pos=new Float32Array(PLM.n*3); PLM.vel=new Float32Array(PLM.n*3);
    PLM.size=new Float32Array(PLM.n); PLM.grow=new Float32Array(PLM.n);
    PLM.age=new Float32Array(PLM.n); PLM.max=new Float32Array(PLM.n); PLM.al=new Float32Array(PLM.n);
    PLM.tint=new Float32Array(PLM.n*3);
    (function(){
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.BufferAttribute(PLM.pos,3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSize',new THREE.BufferAttribute(PLM.size,1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aAlpha',new THREE.BufferAttribute(PLM.al,1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aTint',new THREE.BufferAttribute(PLM.tint,3).setUsage(THREE.DynamicDrawUsage));
      const m=new THREE.ShaderMaterial({
        uniforms:{uMap:{value:glowT},uScale:{value:600},uFogColor:{value:new THREE.Color(0x0a121e)},uFogD:{value:0.003}},
        vertexShader:[
          'attribute float aSize;attribute float aAlpha;attribute vec3 aTint;',
          'varying float vA;varying float vD;varying vec3 vT;',
          'uniform float uScale;',
          'void main(){',
          ' vA=aAlpha; vT=aTint;',
          ' vec4 mv=modelViewMatrix*vec4(position,1.0);',
          ' vD=-mv.z;',
          ' gl_PointSize=min(aSize*(uScale/-mv.z),640.0);',
          ' gl_Position=projectionMatrix*mv;}'
        ].join('\n'),
        fragmentShader:[
          'uniform sampler2D uMap;uniform vec3 uFogColor;uniform float uFogD;',
          'varying float vA;varying float vD;varying vec3 vT;',
          'void main(){',
          ' vec4 tx=texture2D(uMap,gl_PointCoord);',
          ' float a=tx.a*vA;',
          ' if(a<0.012) discard;',
          ' float f=1.0-exp(-uFogD*uFogD*vD*vD);',
          ' gl_FragColor=vec4(mix(vT,uFogColor,f),a*(1.0-f*0.65));}'
        ].join('\n'),
        transparent:true,depthWrite:false});
      const pts=new THREE.Points(g,m); pts.frustumCulled=false; pts.visible=true;   // ФБ117-3: visible С СОЗДАНИЯ — tileCollect режет скрытые поддеревья (ФБ68-2) и до первого спавна облако не классифицировалось (оставалось на layer 0 и пропадало в tile); мёртвые частицы отбрасывает фрагментный шейдер (discard a<0.012)
      scene.add(pts); PLM.geo=g; PLM.mat=m; PLM.pts=pts;
    })();
    // ФБ119: plume — ОБЩИЙ эмиттер объёмного дыма (ракета STARHAVEN + пожары машин + взрывы + ядерка Арасаки).
    // plumePuff = plumeSpawn с явным ЦВЕТОМ rgb и пик. альфой a0 (ракета зовёт plumeSpawn напрямую: у неё оттенок серым t0..t1).
    // Снаружи блока доступен только через window.STHAVEN.plume (STH.plm — сам пул, для проб).
    PLM.a0=new Float32Array(PLM.n); PLM.a0.fill(0.85);   // пик альфы на частицу (ракета — прежние 0.85)
    PLM.base=new Float32Array(PLM.n*3); PLM.lit=new Uint8Array(PLM.n); PLM.hold=new Uint8Array(PLM.n);   // ФБ119b: base — конечный цвет клубa из огня, lit=1 — клуб рождается в пламени; ФБ119c: hold=1 — клуб держит плотность до 55% жизни (пожар/взрыв), ракета — прежний тающий профиль
    function plumePuff(x,y,z,vx,vy,vz,s0,g0,life,r,g,b,a0,lit){
      plumeSpawn(x,y,z,vx,vy,vz,s0,g0,life,0.5,0.5);
      const i=(PLM.i+PLM.n-1)%PLM.n, o=i*3;   // только что записанный слот (plumeSpawn уже сдвинул кольцо)
      PLM.tint[o]=r; PLM.tint[o+1]=g; PLM.tint[o+2]=b; PLM.a0[i]=a0; PLM.lit[i]=lit?1:0; PLM.hold[i]=1;
      // ФБ119b: клуб из огня первые ~0.7 с подсвечен пламенем (тёплый), затем темнеет до базового цвета — иначе чёрный дым ночью невидим
      if(lit){ PLM.base[o]=r; PLM.base[o+1]=g; PLM.base[o+2]=b; PLM.tint[o]=0.80; PLM.tint[o+1]=0.34; PLM.tint[o+2]=0.10; }
    }
    STH.plume=plumePuff;
    STH.plm=PLM;   // ФБ117: хук для проб (блочный PLM снаружи не виден)
    function plumeSpawn(x,y,z,vx,vy,vz,s0,g0,life,t0,t1){
      const i=PLM.i; PLM.i=(i+1)%PLM.n; const o=i*3;
      PLM.pos[o]=x; PLM.pos[o+1]=y; PLM.pos[o+2]=z;
      PLM.vel[o]=vx; PLM.vel[o+1]=vy; PLM.vel[o+2]=vz;
      PLM.size[i]=s0; PLM.grow[i]=g0; PLM.age[i]=0; PLM.max[i]=life; PLM.al[i]=0; PLM.a0[i]=0.85; PLM.lit[i]=0; PLM.hold[i]=0;
      const tn=R(t0,t1); PLM.tint[o]=tn; PLM.tint[o+1]=tn; PLM.tint[o+2]=tn*0.97+0.03;
    }
    function plumeTick(dt){
      if(scene.fog){ PLM.mat.uniforms.uFogColor.value.copy(scene.fog.color); PLM.mat.uniforms.uFogD.value=scene.fog.density; }
      PLM.mat.uniforms.uScale.value=renderer.domElement.height*0.5/Math.tan(camera.fov*0.5*Math.PI/180);
      let any=0;
      for(let i=0;i<PLM.n;i++){
        if(PLM.max[i]<=0) continue;
        PLM.age[i]+=dt;
        if(PLM.age[i]>=PLM.max[i]){ PLM.max[i]=0; PLM.al[i]=0; PLM.pos[i*3+1]=-999; continue; }
        const o=i*3;
        const dr=1-1.05*dt;
        PLM.vel[o]*=dr; PLM.vel[o+2]*=dr; PLM.vel[o+1]=PLM.vel[o+1]*(1-0.5*dt)+1.15*dt;   // drag + плавучесть
        PLM.pos[o]+=PLM.vel[o]*dt; PLM.pos[o+1]+=PLM.vel[o+1]*dt; PLM.pos[o+2]+=PLM.vel[o+2]*dt;
        PLM.size[i]+=PLM.grow[i]*dt;
        const kk=PLM.age[i]/PLM.max[i];
        if(PLM.lit[i]){ const k0=Math.min(1,PLM.age[i]/0.7);   // ФБ119b: остывание огненного клубa к базовому цвету
          PLM.tint[o]=PLM.base[o]+(0.80-PLM.base[o])*(1-k0); PLM.tint[o+1]=PLM.base[o+1]+(0.34-PLM.base[o+1])*(1-k0); PLM.tint[o+2]=PLM.base[o+2]+(0.10-PLM.base[o+2])*(1-k0); }
        PLM.al[i]=PLM.a0[i]*Math.min(1,PLM.age[i]/0.45)*(PLM.hold[i]?(kk<0.55?1.0:Math.pow(1.0-(kk-0.55)/0.45,1.2)):Math.pow(1-kk,1.15));   // ФБ117-4: пик альфы — glowT мягкий (radial); ФБ119c: клубы пожара/взрыва не тают сразу — плато до 55% жизни, ракета — прежний профиль
        any++;
      }
      PLM.alive=any;   // ФБ117-3: гейт видимости НЕ ставим — см. комментарий у создания (tileCollect-прунинг до первого кадра со спавном); мёртвый пул отбрасывается discard
      if(any){ PLM.geo.attributes.position.needsUpdate=true; PLM.geo.attributes.aSize.needsUpdate=true; PLM.geo.attributes.aAlpha.needsUpdate=true; PLM.geo.attributes.aTint.needsUpdate=true; }
    }
    function updateStarhaven(dt,now){
      const gE=CL(1-skyMat.uniforms.dayAmt.value+skyMat.uniforms.sunsetAmt.value*0.25,0,1);   // glE — локальная frame, тут своя формула (13:357)
      for(const rv of STH.radars) rv.rotation.y+=dt*0.8;
      // FB46-4: конусы прожекторов убраны — spotsMat больше нет
      STH.pool.material.opacity=(STH.st==='burn')?0.18:((STH.st==='landing')?0.15:0);
      STH.pool.visible=(STH.st==='burn'||STH.st==='landing');   // ФБ53-3: в idle/count/away/dwell (~88% цикла) писался только opacity=0, а transparent-меш (AdditiveBlending, depthWrite:false — без early-Z) рисовался каждый кадр. При opacity=0 аддитивный вклад тождественно пуст — сокрытие пиксель-в-пиксель тот же кадр; урок FB46-4 про КОНСТАНТНОСТЬ СВЕТОВ тут не действует (это про PointLight STH.eng — он как был всегда в сцене), сокрытие обычного меша шейдеры не рекомпилирует
      const bop=0.25+0.5*Math.max(0,Math.sin(now*0.004));
      for(const bc of STH.beacons) bc.material.opacity=bop;
      const p3=playerState, rk=STH.rocket, d=Math.hypot(p3.x-759,p3.z-22);   // ФБ33: площадка (759,22)
      // ФБ53-4: табло отправления (758.5,Y+6.5,74.5) — канва 1024×512; каждый тик отсчёта = полная
      // догрузка текстуры (~2.1 МБ): r128 не умеет частичных догрузок CanvasTexture (updateRange
      // только с r131). Секундную детализацию отсчётов ФБ36 СОХРАНЯЕМ, но тикаем только когда игрок
      // у зала касс: радиус 30 м от табло покрывает зал 747..770×60..88 с запасом, а площадка
      // (759,22) в ~52 м — табло за стеной и вне фрустума, перерисовка там — чистый CPU-тред-уэйт.
      // Переходные sthRedraw (idle/count/burn/away/landing/dwell) — редкие и одиночные — не гейтим:
      // после выхода из-под гейта тик сам увидит несовпадение boardKey и перерисует актуальный кадр.
      const bdx=p3.x-758.5, bdz=p3.z-74.5, boardNear=bdx*bdx+bdz*bdz<900;
      // ФБ51: корпус/бустеры гейтом «ракета стоит на площадке»: в полёте (~110 с) и
      // весь спуск до последних метров центр площадки НЕ перегорожен невидимым коробом
      // (площадка — цель пешего маршрута «дверь -> ракета»); стена включается к моменту
      // физического приземления, а не за 14 с до него
      { const onPad=rk.position.y<RKB+2.5; for(const rkc of STH.rkCol) rkc.open=!onPad; }
      // FB46-4: хвостовой свет — позиция за ракетой каждый кадр; интенсивность по фазам
      STH.eng.position.set(759,rk.position.y-2.6,22);
      STH.eng.intensity=0;
      plumeTick(dt);
      if(STH.st==='idle'){
        if(!STH.t) STH.t=now;
        if(now-STH.t>40000&&!STH.ride&&!STH.boarding){ STH.st='count'; STH.t=now; sthRedraw('count'); }
      } else if(STH.st==='count'){
        STH.arm=Math.min(1,STH.arm+dt/3);
        STH.armPiv.rotation.y=Math.PI/2-1.25*STH.arm;   // ФБ33: покой рукава — НА ракету (−z от башни), отвод +π/2
        const sec=Math.ceil((10000-(now-STH.t))/1000);
        if(boardNear&&'count'+sec!==STH.boardKey) sthRedraw('count'+sec);   // ФБ53-4b: тик только когда табло может быть в кадре
        if(now-STH.t>10000){ STH.st='burn'; STH.t=now; STH.fire.visible=true; sthRedraw('burn'); }
      } else if(STH.st==='burn'){
        const tt=(now-STH.t)/1000;
        rk.position.y=RKB+0.5*4.6*tt*tt;
        STH.fire.scale.set(1.5,1.5*(0.9+0.3*Math.sin(now*0.05)),1.5);   // D: факел крупнее — с земли не читался
        STH.smkT-=dt;
        if(STH.smkT<=0){ STH.smkT=0.11;   // ФБ117: тонкий дым города — реже (пул 170 освободился под трафик): облака несёт PLUME
          const a1=R(0,6.283), r1=2.2+R(0,2.2);
          spawnSmoke(759+Math.cos(a1)*r1,22+Math.sin(a1)*r1,Math.cos(a1)*6,Math.sin(a1)*6,false,2.3,1.7);
          spawnSmoke(759+R(-1.6,1.6),22+R(-1.6,1.6),R(-0.8,0.8),R(-0.8,0.8),false,rk.position.y+1.5,1.7); }
        PLM.acc-=dt;   // ФБ117: ОБЛАКО плейма — наземное кольцо + хвост, пока ракета низка
        if(PLM.acc<=0){ PLM.acc=0.03;
          const pa=R(0,6.283), pr=2.5+R(0,3.0);
          plumeSpawn(759+Math.cos(pa)*pr,2.2+R(0,1.2),22+Math.sin(pa)*pr,Math.cos(pa)*R(3,6),R(1.2,2.6),Math.sin(pa)*R(3,6),R(3.6,5.4),R(2.6,3.8),R(3.2,5.0),0.55,0.85);
          if(rk.position.y<45){ const pb=R(0,6.283);
            plumeSpawn(759+Math.cos(pb)*1.6,rk.position.y-1.5,22+Math.sin(pb)*1.6,R(-0.6,0.6),R(1.5,3.0),R(-0.6,0.6),R(3.0,4.6),R(2.3,3.2),R(2.8,4.2),0.6,0.9); } }
        STH.eng.intensity=CL(tt/1.1,0,1)*(3.1+0.5*Math.sin(now*0.031)+0.28*Math.sin(now*0.073));   // FB46-4: хвост
        sthRoar(CL(1-d/240,0,1)*0.5);
        shake=Math.min(1.1,shake+dt*1.3*CL(1-d/180,0,1));
        if(now-STH.t>9000){ STH.st='away'; STH.t=now; sthRedraw('away'); }   // FB46: факел НЕ гасим на переходе — шлейф подъёма
      } else if(STH.st==='away'){
        const tt=(now-STH.t)/1000;
        if(tt<4){ rk.position.y+=dt*35*(1-tt/4);
          // FB46-4: набор высоты — факел, дым из хвоста, затухающий свет
          STH.fire.scale.set(1.3,1.3*(0.9+0.3*Math.sin(now*0.05)),1.3);
          STH.eng.intensity=(1-tt/4)*(3.0+0.4*Math.sin(now*0.03));
          STH.smkA-=dt;
          if(STH.smkA<=0){ STH.smkA=0.11;   // ФБ117: тонкий дым — реже; облако несёт PLUME
            spawnSmoke(759+R(-1.5,1.5),22+R(-1.5,1.5),R(-0.7,0.7),R(-0.7,0.7),false,rk.position.y-1,1.5); }
          PLM.acc-=dt;
          if(PLM.acc<=0&&rk.position.y<80){ PLM.acc=0.06;
            const pa=R(0,6.283), pr=2.5+R(0,3.0);
            plumeSpawn(759+Math.cos(pa)*pr,2.2+R(0,1.2),22+Math.sin(pa)*pr,Math.cos(pa)*R(2,4),R(1.0,2.2),Math.sin(pa)*R(2,4),R(3.8,5.6),R(2.3,3.4),R(3.5,5.5),0.55,0.85); }
        }
        else if(rk.position.y<520){   // ФБ76: набор высоты ПРОДОЛЖАЕТСЯ до точки исчезновения (было: скрытие на tt>=4 при ≈258 м — «исчезала слишком низко от земли»)
          rk.position.y+=dt*22;
          STH.fire.scale.set(1.3,1.3*(0.9+0.3*Math.sin(now*0.05)),1.3);
          STH.eng.intensity=CL(1-(tt-4)/14,0,1)*(3.0+0.4*Math.sin(now*0.03));   // факел гаснет к точке (14 с набора)
          STH.smkA-=dt;
          if(STH.smkA<=0){ STH.smkA=0.11;
            spawnSmoke(759+R(-1.5,1.5),22+R(-1.5,1.5),R(-0.7,0.7),R(-0.7,0.7),false,rk.position.y-1,1.5); }
          PLM.acc-=dt;
          if(PLM.acc<=0&&rk.position.y<80){ PLM.acc=0.06;
            const pa=R(0,6.283), pr=2.5+R(0,3.0);
            plumeSpawn(759+Math.cos(pa)*pr,2.2+R(0,1.2),22+Math.sin(pa)*pr,Math.cos(pa)*R(2,4),R(1.0,2.2),Math.sin(pa)*R(2,4),R(3.8,5.6),R(2.3,3.4),R(3.5,5.5),0.55,0.85); }
        }
        // ФБ76: точка исчезновения/возврата = 520 м (было: скрытие ≈258 м, появление перед посадкой 260 м — «появлялась там же»):
        // всадник заходит на посадку при достижении точки; зритель скрывается на точке и возвращается по истечении away
        if(!STH.ride&&rk.visible&&rk.position.y>=520) rk.visible=false;
        sthRoar(0.0001);
        { const secA=Math.ceil((110000-(now-STH.t))/1000); if(boardNear&&'away'+secA!==STH.boardKey) sthRedraw('away'+secA); }   // ФБ36: тик отсчёта. ФБ53-4c: гейт по близости к табло
        // ФБ33: ВСАДНИК пропускает away (110 с) — заход на посадку при достижении точки (ФБ76: было tt>=4 при ≈258 м; телепорт на 260 дал бы видимый райд-камерой прыжок)
        if(STH.ride&&rk.position.y>=520){ STH.st='landing'; STH.t=now; rk.visible=true; STH.fire.visible=true; sthRedraw('landing'); }
        else if(now-STH.t>110000){   // ФБ76: зрительский возврат ВОЗВРАЩЁН (ФБ75 ошибочно убрал — юзер: «должна возвращаться, как и раньше»):
          // появляется на точке 520 м и садится (landing 20 с)
          STH.st='landing'; STH.t=now; rk.visible=true; rk.position.y=520; STH.fire.visible=true; sthRedraw('landing'); }
      } else if(STH.st==='landing'){
        const k=Math.min(1,(now-STH.t)/20000);   // ФБ76: 14->20 с — со 520 м скорость снижения та же, что была с 260 м за 14 с
        // ФБ113: посадка с ТОРМОЖЕНИЕМ. Было 520+(RKB-520)*k*k — квадрат времени = спуск РАЗГОНЯЕТСЯ, скорость
        // касания 2*518/20 = 52 м/с (~190 км/ч): «врезается в землю». Теперь экспонента торможения: сверху быстро
        // (60 м/с), у земли плавно гасится — v(k)=2.3*518/20*(1-k)^1.3: на высоте 2 м — 2.5 м/с, касание ~0.
        rk.position.y=RKB+(520-RKB)*Math.pow(1-k,2.3);
        const fs113=1.1+0.8*k;   // ФБ113: ретро-тяга нарастает к земле — пламя длиннее и шире на торможении
        STH.fire.scale.set(fs113,fs113*(0.7+0.25*Math.sin(now*0.045)),fs113);
        STH.smkT-=dt;
        if(STH.smkT<=0){ STH.smkT=0.11;   // ФБ117: тонкий дым города — реже; облако несёт PLUME
          const a2=R(0,6.283), r2=2.2+R(0,2.2);
          spawnSmoke(759+Math.cos(a2)*r2,22+Math.sin(a2)*r2,Math.cos(a2)*5,Math.sin(a2)*5,false,2.3,1.7);
          spawnSmoke(759+R(-1.6,1.6),22+R(-1.6,1.6),R(-0.8,0.8),R(-0.8,0.8),false,rk.position.y+1,1.7); }
        PLM.acc-=dt;   // ФБ117: ОБЛАКО плейма — ретро-кольцо у земли + хвост под ракетой
        if(PLM.acc<=0&&rk.position.y<50){ PLM.acc=0.035;
          const pa=R(0,6.283), pr=2.5+R(0,3.0);
          plumeSpawn(759+Math.cos(pa)*pr,2.2+R(0,1.2),22+Math.sin(pa)*pr,Math.cos(pa)*R(3,6),R(1.2,2.6),Math.sin(pa)*R(3,6),R(3.6,5.4),R(2.6,3.8),R(3.2,5.0),0.55,0.85);
          if(rk.position.y<60){ const pb=R(0,6.283);
            plumeSpawn(759+Math.cos(pb)*1.6,rk.position.y+1,22+Math.sin(pb)*1.6,R(-0.6,0.6),R(0.5,1.5),R(-0.6,0.6),R(3.0,4.6),R(2.3,3.2),R(2.8,4.2),0.6,0.9); } }
        STH.eng.intensity=2.6+0.4*Math.sin(now*0.027);   // FB46-4: хвост на посадке
        sthRoar(CL(1-d/240,0,1)*0.42);
        shake=Math.min(1.1,shake+dt*1.1*CL(1-d/180,0,1));
        { const secL=Math.ceil((20000-(now-STH.t))/1000); if(boardNear&&'land'+secL!==STH.boardKey) sthRedraw('land'+secL); }   // ФБ76: 20 с   // ФБ36: тик отсчёта посадки. ФБ53-4d: гейт по близости к табло
        if(k>=1){ rk.position.y=RKB; STH.st='dwell'; STH.t=now; STH.fire.visible=false; sthRedraw('dwell');
          // ФБ33: ВЫСАДКА всадника — на плато у площадки (5.0 м от ракеты > r3.5 — без
          // мгновенного ре-бординга; groundY 2.0 — БЕЗ падения с высоты)
          if(STH.ride){ const p=playerState; p.x=762; p.y=2.1; p.z=26; p.vy=0;
            STH.ride=null; player.g.visible=true; window.__rideCam=null; showMsg('ПОСАДКА ЗАВЕРШЕНА',3); } }
      } else if(STH.st==='dwell'){
        STH.arm=Math.max(0,STH.arm-dt/3);
        STH.armPiv.rotation.y=Math.PI/2-1.25*STH.arm;
        sthRoar(0.0001);
        if(now-STH.t>15000){ STH.st='idle'; STH.t=now; sthRedraw('idle'); }
      }
    }
    // ФБ34: ЗАГРУЗКА у вышки обслуживания: 0..0.9 с подход к подножию рукава,
    // 0.9..3.4 с подъём по портал-рукаву к ракетe (ps пишет tween; 14_main зовёт
    // ПОСЛЕ физики игрока — гейт boardB гасит ввод/гравитацию). Рукав — в покое НА ракету.
    STH.boardTween=function(ps,dt){
      const c=STH; c.boardT+=dt; const t=c.boardT;
      c.armPiv.rotation.y=Math.PI/2;
      if(t<0.9){ const k=CL(t/0.9,0,1);
        ps.x=LP(c.boardFrom.x,759,k); ps.z=LP(c.boardFrom.z,31.8,k); ps.y=2.0; ps.vy=0;
      } else if(t<3.4){ const k=CL((t-0.9)/2.5,0,1);
        ps.x=759; ps.z=LP(31.8,23.6,k); ps.y=LP(2.0,15.7,k); ps.vy=0;
      } else {
        c.boarding=false; c.ride=true; player.g.visible=false;
        c.st='count'; c.t=performance.now(); sthRedraw('count');
        showMsg('ЗАПУСК ЧЕРЕЗ 10 СЕКУНД · МЫШЬ — ОРБИТА/ВЗГЛЯД, КОЛЕСО — ДИСТАНЦИЯ',4);
      }
    };
    window.updateStarhaven=updateStarhaven;
    // --- ФБ33: ДВЕРИ терминала + ШЛАГБАУМ КПП (образец HOME: авто-open по дистанции,
    // авто-закрытие через 6 с когда никого нет; коллайдер .open=порог) ---
    function updateStarhavenGate(dt,now){
      const g=STH.gate; if(!g.arm) return;
      const v=(driving&&driving.type!=='heli')?driving:null;
      const gx=v?v.g.position.x:playerState.x, gz=v?v.g.position.z:playerState.z;
      const dg=Math.min(Math.hypot(gx-729,gz-75),Math.hypot(gx-722.5,gz-87));   // ФБ36: №2 у прохода парковки — авто-open и по нему
      if(!g.manual){   // AUDIT: РУЧНОЙ режим (E-тумблер в starhavenInteract) — авто-открытие/авто-закрытие НЕ перебивают ручное состояние; было: E-зона (3.2/2.6 м) внутри авто-open (6 м) — тумблер перекрывался авто-логикой на следующем же кадре
        if(!g.open){
          if(v&&dg<13) g.open=true;            // машины <13 м (прецедент HOME 04:844)
          else if(!v&&dg<6) g.open=true;       // пешеходы <6 м
        }
        if(g.open&&!g._was) g.openedAt=now;
        g._was=g.open;
        if(g.open&&g.k>0.95&&now-(g.openedAt||0)>6000){
          const near=(v&&dg<16)||(!v&&dg<8);
          if(!near) g.open=false;
        }
      }
      const tgt=g.open?1:0;
      if(g.k!==tgt){ g.k=CL(g.k+(tgt?1:-1)*dt*1.7,0,1); g.arm.rotation.z=g.k*1.35; }   // ФИКС 04b: bar по +x — подъём rotation.z
      if(g.arm2) g.arm2.rotation.x=-g.k*1.35;   // ФБ36: №2 (bar по +z) — подъём rotation.x
      g.col.open=g.k>0.4; if(g.col2) g.col2.open=g.k>0.4;
      // ДВЕРИ терминала ФБ33: авто-open МАШИНА <13 м / пешеход <4 м от (747,75);
      // авто-ЗАКРЫТИЕ через 6 с (ELSE-ветка — фикс doorBugs #1: у ФБ32 её не было,
      // двери открывались навсегда; мёртвый doorClosedAt УДАЛЁН); коллайдер порога
      // .open=(doorT>0.95) — порог РОВНО геометрическому просвету створок (разъезд ±1.9
      // при проёме 3.6: (75.0−73.2)/1.9=0.9474; было >0.83 — коллайдер открывался при
      // ещё перекрытых стёклах — фикс doorBugs #3).
      const p=playerState;
      let nearDoor=false;
      if(v){ const dd=Math.hypot(v.g.position.x-747,v.g.position.z-75); if(dd<13) nearDoor=true; }
      else if(Math.hypot(p.x-747,p.z-75)<4) nearDoor=true;
      if(nearDoor) STH.doorOpen=true;
      else if(STH.doorOpen&&STH.doorT>0.95&&now-(STH.doorOpenedAt||0)>6000) STH.doorOpen=false;
      if(STH.doorOpen&&!STH._dWas) STH.doorOpenedAt=now;
      STH._dWas=STH.doorOpen;
      const dtgt=STH.doorOpen?1:0;
      if(STH.doorT!==dtgt){ STH.doorT=CL(STH.doorT+(dtgt?1:-1)*dt*1.7,0,1);
        STH.doorL.position.z=74.1-STH.doorT*1.9;
        STH.doorR.position.z=75.9+STH.doorT*1.9; }
      STH.doorCol.open=STH.doorT>0.95;
    // ФБ36 подсказки (edge — один раз на визит): зона посадки и касса с билетом
        { const p7=playerState;
        const inPad=p7.y>1.7&&!STH.ride&&!STH.boarding&&(STH.st==='idle'||STH.st==='dwell')&&Math.hypot(p7.x-763,p7.z-30.5)<3.2;   // ФБ36-C: ось коридора
        if(inPad&&!STH._hPad) showMsg('E — СЕСТЬ В РАКЕТУ · ПОСАДКА У ВОРОТ',3);
        STH._hPad=inPad;
        const inCash=p7.y>1.7&&p7.y<6&&Math.hypot(p7.x-STH.cash.x,p7.z-STH.cash.z)<2.6;
        if(inCash&&STH.bought&&!STH._hCash) showMsg('БИЛЕТ ЕСТЬ · E — ЛИФТ НА ТЕРРАСУ ОБОЗРЕНИЯ',3);
        STH._hCash=inCash; }
    }
    window.updateStarhavenGate=updateStarhavenGate;
    // --- E-ветка: ракета (ФБ33 «УЛЕТЕТЬ»), касса (билет $2000), мгновенный лифт на
    // смотровую и вниз. ГЕЙТЫ по p.y>1.7 (фикс (д): пол плато 2.0 — гейт ФБ32 p.y>2.2
    // делал кассу недостижимой пешком; площадка плоская — 1.7 принимает пол 2.0) ---
    function starhavenInteract(){
      const p=playerState, c=STH;
      if(c.ride) return true;   // ФБ33: в полёте E «съеден» — ничего не происходит
      if(c.boarding) return true;   // ФБ34: идёт загрузка — E молчит
      if(Math.hypot(p.x-763,p.z-30.5)<3.2&&p.y>1.7&&p.y<6&&!driving&&(c.st==='idle'||c.st==='dwell')){   // ФБ36-C: узел на оси коридора   // ФБ51: верх p.y<6 — стоящий на террасе (20.4) игрок ловил посадку и boardTween ронял его на 18 м
        c.boarding=true; c.boardT=0; c.boardFrom={x:p.x,z:p.z};
        showMsg('ПОСАДКА · СЕРВИСНЫЙ ПОРТАЛ ВЫШКИ ОБСЛУЖИВАНИЯ',3);
        return true;
      }
      if(Math.hypot(p.x-c.cash.x,p.z-c.cash.z)<2.6&&p.y>1.7&&p.y<6){
        if(c.bought) showMsg('БИЛЕТ УЖЕ ЕСТЬ — ЛИФТ У БАШНИ ОБСЛУЖИВАНИЯ',3);
        else if(money>=2000){ money-=2000; c.bought=true; showMsg('БИЛЕТ НА СМОТРОВУЮ · ЛИФТ У БАШНИ ОБСЛУЖИВАНИЯ',4); }
        else showMsg('НУЖНО $2000 — СМОТРОВАЯ ТЕРРАСА',3);
        return true;
      }
      if(c.bought&&Math.hypot(p.x-c.lift.x,p.z-c.lift.z)<2.4&&p.y<6){
        p.x=759; p.z=36.4; p.y=20.5; p.vy=0;   // ФБ33: смотровая терраса (759,34)
        showMsg('СМОТРОВАЯ ТЕРРАСА — ЛУЧШИЙ ВИД НА СТАРТ',3);
        return true;
      }
      if(p.y>19.6&&p.y<22&&Math.hypot(p.x-c.deck.x,p.z-c.deck.z)<3.4){
        p.x=759; p.z=38; p.y=2.1; p.vy=0;
        return true;
      }
      if(Math.hypot(p.x-729,p.z-75)<3.2&&p.y<6){
        c.gate.manual=!c.gate.manual; showMsg(c.gate.manual?'ШЛАГБАУМ · РУЧНОЙ РЕЖИМ — АВТО ОТКЛЮЧЁН':'ШЛАГБАУМ · АВТОРЕЖИМ',2);   // AUDIT: было open=!open — тумблер мгновенно перебивался авто-open; E переключает РУЧНОЙ режим (гейт в updateStarhavenGate)
        return true;
      }
      if(Math.hypot(p.x-722.9,p.z-87)<2.6&&p.y<6){   // ФБ36: E у шлагбаума №2 — тот же гейт
        c.gate.manual=!c.gate.manual; showMsg(c.gate.manual?'ШЛАГБАУМ · РУЧНОЙ РЕЖИМ — АВТО ОТКЛЮЧЁН':'ШЛАГБАУМ · АВТОРЕЖИМ',2);   // AUDIT: тот же РУЧНОЙ режим, что и у шлагбаума №1
        return true;
      }
      return false;
    }
    window.starhavenInteract=starhavenInteract;
  })();

  // ================= ПАРК «ДВОЙНОЙ» (1,5)+(1,6) =================
  // Два смежных квартала; дорога z=312 между ними остаётся для трафика, но оформлена
  // озеленённой аллеей без разметки (патч разметки и фонари парка — в 02; дорогу НЕ сужаем).
  // Пруд БЕЗ коллайдера (как у дачи — можно войти в воду), утки в общий реестр ducks
  // (универсальный апдейт в 14_main), извилистые дорожки, 8 скамеек, 21 дерево, табличка.
  (function park(){
    const pathB=[], woodB=[], reedB=[], padB=[], postS=[];
    const treeB=newTrees();
    const POND=[75,336], PR=4.5;
    // дорожки: полилинии -> боксы вдоль сегментов (+1.2 м нахлёст на стыках), ширина 2.4
    function pathRun(pts){
      for(let k=0;k<pts.length-1;k++){
        const x0=pts[k][0], z0=pts[k][1], x1=pts[k+1][0], z1=pts[k+1][1];
        const dx=x1-x0, dz=z1-z0, L=Math.hypot(dx,dz);
        const g=mkBox(L+2.4,0.06,2.4,0,0,0,1,1,false);
        g.rotateY(Math.atan2(-dz,dx));
        g.translate((x0+x1)/2,Y+0.03,(z0+z1)/2);
        pathB.push(g);
      }
    }
    pathRun([[60,302.6],[96,302.6]]);                                   // (1,5): вдоль аллеи (входы к дорогам x=52/104)
    pathRun([[70,302.6],[73,296],[68,288],[72,280],[76,272],[76,268]]); // (1,5): извилистая к южной дороге
    pathRun([[86,302.6],[90,294],[88,286]]);                            // (1,5): восточное ответвление
    pathRun([[60,321.4],[96,321.4]]);                                   // (1,6): вдоль аллеи
    pathRun([[63,321.4],[66,326],[71,329.5],[75,330.8]]);               // (1,6): к пруду (смотровая точка)
    pathRun([[79,330.6],[84,327],[88,322],[92,326],[90,334],[84,340],[80,348],[78,356]]);   // (1,6): извилистая к северной дороге
    // скамейки: аллея (лицом к дороге), смотровая у пруда, вдоль извилистых — все сверены с дорожками
    lmBench(woodB,66,300,0); lmBench(woodB,84,300,0); lmBench(woodB,75.5,296,0); lmBench(woodB,69.5,280,0);
    lmBench(woodB,66,323.5,Math.PI); lmBench(woodB,84,323.5,Math.PI);
    lmBench(woodB,78,329,Math.PI/2); lmBench(woodB,90,327,-Math.PI/2);
    // деревья: две аллеи вдоль дороги (z=303.8/320.2 — свободны от колец педов 303/321) + разброс
    for(const tx of [63,69,75,81,87,93]){ lmTree(treeB,tx,303.8,R(1,1.5)); lmTree(treeB,tx,320.2,R(1,1.5)); }
    for(const [tx,tz] of [[64,272],[65.5,292],[74,286],[92.5,291]]) lmTree(treeB,tx,tz,R(1,1.4));
    for(const [tx,tz] of [[63,348],[70,352],[88,344],[90,350],[64,333]]) lmTree(treeB,tx,tz,R(1,1.4));
    // пруд: вода (цилиндр), каменный бортик, камыш, кувшинки, 3 утки — БЕЗ коллайдера (вброд)
    const waterMatP=new THREE.MeshStandardMaterial({color:0x2f6d9e,roughness:0.06,metalness:0.5,transparent:true,opacity:0.82});
    (window.__waterMats=window.__waterMats||[]).push(waterMatP);   // ФБ95-7: реестр воды для TILE_WET (15) — второй пруд
    const water=new THREE.Mesh(new THREE.CylinderGeometry(PR,PR,0.1,28),waterMatP);
    water.position.set(POND[0],Y+0.06,POND[1]); water.receiveShadow=true; scene.add(water);
    const stoneMatP=new THREE.MeshStandardMaterial({color:0x8b8b84,roughness:0.85});
    const edge=new THREE.Mesh(new THREE.TorusGeometry(PR,0.28,6,30),stoneMatP);
    edge.rotateX(Math.PI/2); edge.position.set(POND[0],Y+0.05,POND[1]); edge.castShadow=true; scene.add(edge);
    for(let i=0;i<9;i++){ const a=i/9*Math.PI*2+0.3, rr=PR*0.86;
      reedB.push(CYL(0.03,0.05,0.9,5).translate(POND[0]+Math.cos(a)*rr,Y+0.45,POND[1]+Math.sin(a)*rr)); }
    for(let i=0;i<6;i++){ const a=Math.random()*Math.PI*2, rr=PR*R(0.5,0.8), pr2=R(0.16,0.3);
      padB.push(new THREE.CylinderGeometry(pr2,pr2,0.03,8).toNonIndexed().translate(POND[0]+Math.cos(a)*rr,Y+0.15,POND[1]+Math.sin(a)*rr)); }   // Y+0.15 — выше уровня воды (верх 0.27), иначе z-fight плоскостей
    for(let i=0;i<3;i++){
      const duck=makeDuck(), a=Math.random()*Math.PI*2, rr=Math.random()*PR*0.5;
      duck.g.position.set(POND[0]+Math.cos(a)*rr,Y+0.12,POND[1]+Math.sin(a)*rr);
      duck.center=[POND[0],POND[1]]; duck.rad=rr+0.3; duck.ang=a; duck.spd=(Math.random()<0.5?1:-1)*R(0.18,0.4); duck.phase=Math.random()*9;
      scene.add(duck.g); ducks.push(duck);
    }
    // табличка «ПАРК» у западного входа в аллею (видна с аллеи/дороги); столбики ПО КРАЯМ щита (59.85/62.15)
    postS.push(CYL(0.06,0.06,1.5,6).translate(59.85,Y+0.75,304.35), CYL(0.06,0.06,1.5,6).translate(62.15,Y+0.75,304.35));
    addMerged(postS,poleMat,false);
    lmSign('ПАРК',61,Y+1.7,304.3,0,2.2,0.7,'#79c26a');
    addMerged(pathB,lmPathMat,false);
    addMerged(woodB,propWoodMat,true);
    addMerged(reedB,new THREE.MeshStandardMaterial({color:0x4a7a3a,roughness:1}),false);
    addMerged(padB,leafBMat,false);
    mergeTrees(treeB);
    LM_MARKS.push({x:85,z:345,label:'ПАРК',col:'#79c26a'});
  })();
})();

// ============================================================
// ШАГ 4c — ЛЕС: ЗВЕРИ (олени и кабаны). Тот же механизм, что секция «ЗВЕРУШКИ» выше:
// общие геометрии/материалы (пул stdMat), culling 55 м — дальние visible=false и не
// считаются, анимация только у ближних; паника района (panicAt -> critterPanic)
// разгоняет их. Олени: 3 стада x 3-4 особи — тело/шея/голова/рога/4 ноги с походкой
// (образец catLegs, но ось верная: для модели с передом +x шаг ноги — rotation.z,
// диагональные пары — рысь), пасутся и медленно бродят на поводке к якорю стада;
// игрок <8 м или паника — бегут 8-9 м/с и останавливаются на дистанции (время
// побега вышло Игрок >14 м, либо игрок >30 м). Кабаны: 5 особей — приземистые,
// горб, щетина, клыки; бродят по лесу; игрок <6 м (пешком) — шarcyют на него (бег
// 7 м/с), при контакте (1.5 м) урон 8 + отброс + подброс, затем отступают и
// остывают 4 с; машина >3 м/с может сбить кабана (падает, через 8 с встаёт).
// УРОН И РОЗЫСК НЕ НАЧИСЛЯЮТСЯ: killPed не зовётся никогда — это звери, а не педы
// (money/pedKills/copKills/wanted не трогаются; единственное следствие — сообщение
// 'boar' в dieByCops, если кабан добьёт игрока уроном). Спавн ТОЛЬКО в лесу
// (wildFree: внутренность кварталов (9..12), вдали от полос дорог (±8 от линий
// 468/520/572/624/676), ориентиров (inForestLM+1.5), озера (20 м), поляны
// трамплина, сторожки и коллайдеров/стволов). Новых источников света нет, аллокаций
// в кадре нет: всё состояние — поля записей. Хук updateWild — в 14_main рядом с
// updateCritters. Отладочные счётчики __w4c (образец __f4a/__f4b) читает проба
// temp/probe_map_4c.py.
// ============================================================
const DEER=[], BOARS=[];
const WILD_HERDS=[[494,598],[650,600],[596,650]];   // якоря стад оленей: внутренности кварталов (9,11)/(12,11)/(11,12)
const WILD_BOAR_SPOTS=[[495,545],[540,600],[602,507],[648,650],[545,650]];   // якоря кабанов: (9,10)/(10,11)/(11,9)/(12,12)/(10,12)
const __w4c={deer:0,boars:0,herds:0,sizes:[]};
window.__w4c=__w4c;
// --- ОЛЕНИ: тело/шея/голова/рога/4 ноги. Геометрии общие на все стада (~12 особей);
// геометрия ЦЕНТРАМИ (высоту держит position.y — урок «кота развалило по геометрии») ---
const deerFurMat=stdMat(0x8a5a33,0.9), deerLightMat=stdMat(0xd9c9a6,0.9);
const antlerMat=stdMat(0xcfc0a0,0.65), hoofMat=stdMat(0x241c14,0.6), wildEyeMat=stdMat(0x14100e,0.4);
const deerBodyG=mergeGeos([
  mkBox(0.92,0.46,0.42,0,0,0,1,1,false),            // корпус
  mkBox(0.3,0.5,0.38,0.4,0.04,0,1,1,false),         // грудная клетка
  mkBox(0.26,0.44,0.34,-0.42,0.02,0,1,1,false)      // круп
]);
const deerHeadG=(function(){   // голова с шеей (перед +x): наклонённая вперёд шея, череп, морда, уши — один меш
  const neck=new THREE.BoxGeometry(0.18,0.58,0.17).toNonIndexed(); neck.rotateZ(-0.45); neck.translate(0.1,0.22,0);
  return mergeGeos([neck, mkBox(0.3,0.22,0.19,0.26,0.5,0,1,1,false), mkBox(0.2,0.13,0.13,0.44,0.43,0,1,1,false),
    mkBox(0.05,0.13,0.08,0.16,0.62,0.1,1,1,false), mkBox(0.05,0.13,0.08,0.16,0.62,-0.1,1,1,false)]);
})();
const deerAntlerG=(function(){   // рога: две ветви (главный сучок + передняя отросток), общие на всех оленей
  const a=[];
  for(const sg of [-1,1]){
    const bm=CYL(0.013,0.026,0.36,5); bm.rotateZ(0.3); bm.rotateX(sg*0.45); bm.translate(0.17,0.8,sg*0.13); a.push(bm);
    const t1=CYL(0.009,0.017,0.18,4); t1.rotateZ(-0.55); t1.rotateX(sg*0.3); t1.translate(0.23,0.82,sg*0.1); a.push(t1);
  }
  return mergeGeos(a);
})();
const deerEyeG=(function(){ const l=[]; for(const sg of [-1,1]){ const e=new THREE.SphereGeometry(0.021,6,5); e.translate(0.32,0.53,sg*0.085); l.push(e); } return mergeGeos(l); })();
const deerLegG=mkBox(0.085,0.62,0.085,0,-0.31,0,1,1,false);   // пивот у бедра, нога висит вниз
const deerHoofG=mkBox(0.095,0.12,0.095,0,-0.68,0,1,1,false);
const deerTailG=mkBox(0.07,0.16,0.055,-0.03,0.02,0,1,1,false);
function makeDeer(x,z,hi){
  const g=new THREE.Group(), P={};
  g.scale.setScalar(0.88);   // пропорции: холка ~1.0 м, кончики рогов ~1.75 м
  const body=new THREE.Mesh(deerBodyG,deerFurMat); g.add(body); body.position.y=0.92; P.body=body;
  const head=new THREE.Group(); head.position.set(0.4,1.02,0); g.add(head); P.head=head;   // пивот у основания шеи
  head.add(new THREE.Mesh(deerHeadG,deerFurMat));
  head.add(new THREE.Mesh(deerAntlerG,antlerMat));
  head.add(new THREE.Mesh(deerEyeG,wildEyeMat));
  P.legs=[];
  for(const [lx,lz] of [[0.32,0.14],[0.32,-0.14],[-0.34,0.14],[-0.34,-0.14]]){
    const piv=new THREE.Group(); piv.position.set(lx,0.74,lz); g.add(piv);
    piv.add(new THREE.Mesh(deerLegG,deerFurMat));
    piv.add(new THREE.Mesh(deerHoofG,hoofMat));
    P.legs.push(piv);
  }
  const tail=new THREE.Group(); tail.position.set(-0.5,1.0,0); g.add(tail); P.tail=tail;
  tail.add(new THREE.Mesh(deerTailG,deerLightMat));
  g.position.set(x,0,z); scene.add(g);   // y=0 на загрузке — первый кадр updateWild снапает на groundY (как у котов/крыс)
  return {g,P,herd:hi,hx:WILD_HERDS[hi][0],hz:WILD_HERDS[hi][1],st:'graze',t:R(1,3),ph:R(0,6.28),
          head:R(0,6.28),tx:x,tz:z,fleeT:0,fleeV:0,panic:false,fx:x,fz:z};
}
// --- КАБАНЫ: приземистые (холка ~0.85 м), горб, щетина, клыки. 5 особей, геометрии общие ---
const boarFurMat=stdMat(0x4a4038,0.95), tuskMat=stdMat(0xe8e2d0,0.5);
const boarBodyG=mergeGeos([
  mkBox(0.88,0.46,0.5,0,0,0,1,1,false),             // корпус (приземистый)
  mkBox(0.34,0.34,0.46,0.34,0.08,0,1,1,false),      // плечевой горб
  mkBox(0.5,0.09,0.07,0.02,0.26,0,1,1,false)        // щетина-гребень вдоль спины
]);
const boarHeadG=mergeGeos([
  mkBox(0.34,0.3,0.26,0.14,0,0,1,1,false),          // голова (клин)
  mkBox(0.24,0.16,0.16,0.38,-0.07,0,1,1,false),     // пята-морда
  mkBox(0.06,0.12,0.09,0.04,0.19,0.1,1,1,false),    // уши
  mkBox(0.06,0.12,0.09,0.04,0.19,-0.1,1,1,false)
]);
const boarTuskG=(function(){   // клыки: конусы, загнутые вверх от уголков рта
  const a=[];
  for(const sg of [-1,1]){ const t=new THREE.ConeGeometry(0.02,0.1,5); t.rotateZ(-0.5); t.rotateX(sg*0.3); t.translate(0.42,-0.02,sg*0.09); a.push(t); }
  return mergeGeos(a);
})();
const boarEyeG=(function(){ const l=[]; for(const sg of [-1,1]){ const e=new THREE.SphereGeometry(0.017,6,5); e.translate(0.22,0.07,sg*0.12); l.push(e); } return mergeGeos(l); })();
const boarLegG=mkBox(0.11,0.4,0.11,0,-0.2,0,1,1,false);
const boarTailG=mkBox(0.05,0.14,0.05,-0.03,0,0,1,1,false);
function makeBoar(x,z){
  const g=new THREE.Group(), P={};
  const body=new THREE.Mesh(boarBodyG,boarFurMat); g.add(body); body.position.y=0.58; P.body=body;
  const head=new THREE.Group(); head.position.set(0.5,0.56,0); g.add(head); P.head=head;
  head.add(new THREE.Mesh(boarHeadG,boarFurMat));
  head.add(new THREE.Mesh(boarTuskG,tuskMat));
  head.add(new THREE.Mesh(boarEyeG,wildEyeMat));
  P.legs=[];
  for(const [lx,lz] of [[0.3,0.16],[0.3,-0.16],[-0.3,0.16],[-0.3,-0.16]]){
    const piv=new THREE.Group(); piv.position.set(lx,0.4,lz); g.add(piv);
    piv.add(new THREE.Mesh(boarLegG,boarFurMat));
    P.legs.push(piv);
  }
  const tail=new THREE.Group(); tail.position.set(-0.46,0.62,0); g.add(tail); P.tail=tail;
  tail.add(new THREE.Mesh(boarTailG,boarFurMat));
  g.position.set(x,0,z); scene.add(g);
  return {g,P,hx:x,hz:z,st:'walk',t:R(1,3),ph:R(0,6.28),head:R(0,6.28),tx:x,tz:z,
          fleeT:0,down:0,fall:0,riseT:0,immT:0};
}
// wildFree — свободна ли точка спавна/блуждания: ВНУТРИ леса (внутренности кварталов
// (9..12), вдали от полос дорог), вдали от ориентиров/озера/трамплина/сторожки и без
// коллайдеров (стволы/камни). На загрузке blocked() (11) ещё нет — через colNear (02),
// образец pigFree.
function wildFree(x,z,r){
  if(x<476||x>668||z<476||z>668) return false;
  if(Math.abs(x-468)<8||Math.abs(x-520)<8||Math.abs(x-572)<8||Math.abs(x-624)<8||Math.abs(x-676)<8) return false;
  if(Math.abs(z-468)<8||Math.abs(z-520)<8||Math.abs(z-572)<8||Math.abs(z-624)<8||Math.abs(z-676)<8) return false;
  if(inForestLM(x,z,1.5)) return false;
  if(inRampClear(x,z)) return false;
  const ldx=x-FOREST_LAKE.x, ldz=z-FOREST_LAKE.z;
  if(ldx*ldx+ldz*ldz<400) return false;   // озеро + камышовое кольцо
  if(x>536&&x<552&&z>537&&z<551) return false;   // сторожка лесника (10,10)
  colNear(x,z,r,_colA);
  for(const rc of _colA){ if(rc.open) continue; if(x>rc.x0-r&&x<rc.x1+r&&z>rc.z0-r&&z<rc.z1+r) return false; }
  return true;
}
(function(){   // расселение: 3 стада x RI(3,4) оленей + 5 кабанов; на занятой точке — повтор (24 попытки)
  for(let hi=0;hi<WILD_HERDS.length;hi++){
    const n=RI(3,4);
    __w4c.sizes.push(n);
    for(let k=0;k<n;k++){
      let sx=WILD_HERDS[hi][0], sz=WILD_HERDS[hi][1];
      for(let a=0;a<24;a++){ const px=WILD_HERDS[hi][0]+R(-4,4), pz=WILD_HERDS[hi][1]+R(-4,4);
        if(wildFree(px,pz,0.5)){ sx=px; sz=pz; break; } }
      DEER.push(makeDeer(sx,sz,hi));
    }
  }
  for(const sp of WILD_BOAR_SPOTS){
    let sx=sp[0], sz=sp[1];
    for(let a=0;a<24;a++){ const px=sp[0]+R(-4,4), pz=sp[1]+R(-4,4); if(wildFree(px,pz,0.5)){ sx=px; sz=pz; break; } }
    BOARS.push(makeBoar(sx,sz));
  }
  __w4c.deer=DEER.length; __w4c.boars=BOARS.length; __w4c.herds=WILD_HERDS.length;
})();
// Походка (образец catLegs): диагональные пары ног в фазе + боб корпуса. Ось — rotation.z:
// у модели с передом +x плоскость шага ноги — x-y (rotation.x качал бы ногу вбок,
// как у котов; оленям/кабанам дана верная ось).
function wildLegs(P,now,rate,amp,baseY){
  const s=Math.sin(now*0.001*rate);
  P.legs[0].rotation.z=s*amp; P.legs[1].rotation.z=-s*amp;
  P.legs[2].rotation.z=-s*amp; P.legs[3].rotation.z=s*amp;
  P.body.position.y=baseY+Math.abs(s)*0.025;
}
function wildMove(a,spd,r,dt){   // шаг по курсу; занято — поворот; уже внутри препятствия — выходим насквозь (образец крыс)
  const nx=a.g.position.x+Math.sin(a.head)*spd*dt, nz=a.g.position.z+Math.cos(a.head)*spd*dt;
  if(!blocked(nx,nz,r)){ a.g.position.x=nx; a.g.position.z=nz; return; }
  if(blocked(a.g.position.x,a.g.position.z,r)){ a.g.position.x=nx; a.g.position.z=nz; return; }
  a.head+=1.6+R(0,1.4);
}
// «Впереди стенка — не бег в стену» (образец паники педов, раздел 9): покадровый перетир
// курса в flee/charge/retreat сбивал поворот wildMove, и олень/кабан зажималось стволом
// (проба: run=0.00 м при fleeV 8.5). Прямой шаг в желанном направлении заблокирован —
// скользим перпендикуляром 0.5-0.9 с, пока он свободен; иначе — прямо. Аллокаций нет.
function wildSteer(a,want,dt){
  const px=a.g.position.x, pz=a.g.position.z;
  if(a.avoidT>0){
    a.avoidT-=dt;
    if(blocked(px+Math.sin(a.avoid)*0.6, pz+Math.cos(a.avoid)*0.6, 0.35)) a.avoidT=0;
    else { a.head=a.avoid; return; }
  }
  a.head=want;
  if(blocked(px+Math.sin(want)*0.6, pz+Math.cos(want)*0.6, 0.35)){
    const s1=want+1.5708, s2=want-1.5708;
    const f1=!blocked(px+Math.sin(s1)*0.6, pz+Math.cos(s1)*0.6, 0.35);
    const f2=!blocked(px+Math.sin(s2)*0.6, pz+Math.cos(s2)*0.6, 0.35);
    if(f1||f2){ a.avoid=(f1&&f2)?(Math.random()<0.5?s1:s2):(f1?s1:s2); a.avoidT=R(0.5,0.9); a.head=a.avoid; }
  }
}
function updateWild(dt,now){
  const ps=playerState;
  const pFree=!busted&&playerFallT<0;   // WASTED/арест: звери не преследуют игрока
  // --- ОЛЕНИ: пастбище / медленное блуждание на поводке / бег 8-9 м/с с остановкой на дистанции ---
  for(const d of DEER){
    const g=d.g, P=d.P;
    const dx=ps.x-g.position.x, dz=ps.z-g.position.z, d2=dx*dx+dz*dz;
    if(d2>3025){ g.visible=false; continue; }   // culling 55 м: дальние не рисуются и не считаются
    g.visible=true;
    if(d.fleeT>0){
      d.fleeT-=dt;
      // паника (critterPanic) приоритетнее игрока: бежать ОТ точки паники, а не ОТ игрока
      // (фидбек: иначе при игроке по другую сторону взрыва олень бежал К взрыву).
      wildSteer(d,d.panic?Math.atan2(g.position.x-d.fx,g.position.z-d.fz):Math.atan2(-dx,-dz),dt);   // ствол впереди — скользим перпендикуляром
      wildMove(d,d.fleeV,0.35,dt);
      wildLegs(P,now,16,0.75,0.92);
      P.head.rotation.z=LP(P.head.rotation.z,-0.45,CL(dt*5,0,1));   // голова втянута, шея вытянута
      P.head.rotation.y=0;
      // остановка на дистанции: паникующий — по истечении fleeT; от игрока — минимум побега вышел
      // И игрок дальше 14 м, либо игрок >30 м
      if(d.panic?d.fleeT<=0:((d.fleeT<=0&&d2>196)||d2>900)){ d.fleeT=0; d.panic=false; d.st='walk'; d.t=R(2,4);
        d.tx=d.hx+R(-3,3); d.tz=d.hz+R(-3,3);
        d.head=Math.atan2(d.tx-g.position.x,d.tz-g.position.z); }
    } else if(d.st==='graze'){
      d.t-=dt;
      P.head.rotation.z=LP(P.head.rotation.z,-0.8+Math.sin(now*0.004+d.ph)*0.14,CL(dt*3,0,1));   // пастбище: голова опущена, покачивается
      P.head.rotation.y=Math.sin(now*0.0016+d.ph)*0.5;
      P.tail.rotation.z=Math.sin(now*0.005+d.ph)*0.25;
      for(const l of P.legs) l.rotation.z=0;
      P.body.position.y=0.92;
      if(d.t<=0){ d.st='walk'; d.t=R(3,6);
        if(Math.hypot(g.position.x-d.hx,g.position.z-d.hz)>12){ d.tx=d.hx; d.tz=d.hz; }   // поводок: далеко от стада — возвращаться
        else { for(let i=0;i<6;i++){ d.tx=d.hx+R(-7,7); d.tz=d.hz+R(-7,7); if(wildFree(d.tx,d.tz,0.4)) break; } }
        d.head=Math.atan2(d.tx-g.position.x,d.tz-g.position.z); }
      if(pFree&&d2<64){ d.fleeT=R(2.5,4); d.fleeV=R(8,9); d.st='flee'; d.head=Math.atan2(-dx,-dz); }   // игрок <8 м — бег
    } else {   // walk — медленное блуждание
      d.t-=dt;
      if(Math.hypot(g.position.x-d.hx,g.position.z-d.hz)>14){ d.tx=d.hx; d.tz=d.hz; d.head=Math.atan2(d.tx-g.position.x,d.tz-g.position.z); }
      const ddx=d.tx-g.position.x, ddz=d.tz-g.position.z;
      if(ddx*ddx+ddz*ddz<0.3||d.t<=0){ d.st='graze'; d.t=R(2.5,6); }
      else {
        wildMove(d,1.05,0.3,dt);
        wildLegs(P,now,7,0.5,0.92);
        P.head.rotation.z=LP(P.head.rotation.z,-0.05,CL(dt*3,0,1));
        P.head.rotation.y=0;
      }
      if(pFree&&d2<64){ d.fleeT=R(2.5,4); d.fleeV=R(8,9); d.st='flee'; d.head=Math.atan2(-dx,-dz); }
    }
    g.rotation.y=d.head-Math.PI/2;
    g.position.y=groundY(g.position.x,g.position.z,ps.y+2);
  }
  // --- КАБАНЫ: блуждание / шarcyм (игрок <6 м пешком, бег 7 м/с) / отступ+охлаждение 4 с / сбит машиной ---
  for(const b of BOARS){
    const g=b.g, P=b.P;
    const dx=ps.x-g.position.x, dz=ps.z-g.position.z, d2=dx*dx+dz*dz;
    const vis=d2<=3025;
    g.visible=vis;
    if(b.down>0){   // сбит машиной: падает (rotation.x->1.5), через 8 с встаёт. killPed НЕ зовётся — без денег/розыска
      b.down-=dt;
      b.fall=CL(b.fall+dt/0.35,0,1);
      g.rotation.x=b.fall*1.5;
      if(vis) g.position.y=groundY(g.position.x,g.position.z,ps.y+2);
      if(b.down<=0){ b.down=0; b.fall=0; b.riseT=0.4; b.st='cool'; b.t=1.2; b.immT=now+2500; }
      continue;
    }
    if(b.riseT>0){   // подъём: rotation.x 1.5 -> 0 за 0.4 с
      b.riseT-=dt;
      g.rotation.x=CL(b.riseT/0.4,0,1)*1.5;
      if(b.riseT<=0) g.rotation.x=0;
      continue;
    }
    // Машина >3 м/с сбивает кабана (паркованные не в cars — ложных срабатываний нет).
    // Проверка НЕ зависит от culling: это физика, а не анимация (машина может сбить
    // кабана вне зоны отрисовки — невидимый, но честный контакт).
    if(b.immT<now){
      for(const c of cars){
        if(c.dead) continue;
        const s=(c.knockT||0)>0?9:Math.abs(c.spd||0); if(s<3) continue;
        const cdx=g.position.x-c.g.position.x, cdz=g.position.z-c.g.position.z;
        if(cdx*cdx+cdz*cdz>9) continue;   // 3 м — грубый отсев
        b.down=8; b.fall=0; g.rotation.x=0; thudSound(0.9);
        break;
      }
    }
    if(!vis) continue;
    if(b.fleeT>0){   // паника (critterPanic): бежать от точки
      b.fleeT-=dt;
      wildMove(b,7.5,0.4,dt);
      wildLegs(P,now,14,0.65,0.58);
      P.head.rotation.z=LP(P.head.rotation.z,-0.2,CL(dt*4,0,1));
      if(b.fleeT<=0){ b.st='cool'; b.t=1.5; }
    } else if(b.st==='charge'){
      wildSteer(b,Math.atan2(dx,dz),dt);   // НА игрока (dx,dz = игрок − кабан); ствол впереди — скользим перпендикуляром
      wildMove(b,7,0.4,dt);
      wildLegs(P,now,14,0.7,0.58);
      P.head.rotation.z=LP(P.head.rotation.z,0.12,CL(dt*4,0,1));   // голова задрана — агрессия
      if(pFree&&d2<2.25){   // контакт 1.5 м: урон 8 + отброс + подброс. killPed НЕ зовётся — зверь
        damagePlayer(8,'boar');
        thudSound(1.1);
        const dl=Math.sqrt(d2)||1;
        ps.x+=dx/dl*1.5; ps.z+=dz/dl*1.5; ps.y+=0.12; ps.vy=Math.max(ps.vy||0,3.8);
        ps.stun=2.0;   // ФБ14-11: кабан ВАЛИТ героя — лежит ~2 с (анимация в js/14)
        shake=Math.min(1.2,shake+0.3);
        const ph=collide(ps.x,ps.z,0.38,ps.y+1); ps.x=ph[0]; ps.z=ph[1];
        b.st='retreat'; b.t=1.2;   // затем отступают и остывают 4 с
      } else if(d2>36||!pFree){ b.st='walk'; b.t=R(1.5,3); }   // игрок убежал (>6 м) или мёртв — отстал
    } else if(b.st==='retreat'){
      b.t-=dt;
      wildSteer(b,Math.atan2(-dx,-dz),dt);   // отступать от игрока; ствол впереди — скользим перпендикуляром
      wildMove(b,4.5,0.4,dt);
      wildLegs(P,now,10,0.6,0.58);
      if(b.t<=0){ b.st='cool'; b.t=4; }   // остывает 4 с
    } else if(b.st==='cool'){
      b.t-=dt;
      P.head.rotation.z=-0.22+Math.sin(now*0.006+b.ph)*0.12;   // нюхает землю
      for(const l of P.legs) l.rotation.z=0;
      P.body.position.y=0.58;
      if(b.t<=0){ b.st='walk'; b.t=R(3,6);
        for(let i=0;i<6;i++){ b.tx=b.hx+R(-8,8); b.tz=b.hz+R(-8,8); if(wildFree(b.tx,b.tz,0.45)) break; }
        b.head=Math.atan2(b.tx-g.position.x,b.tz-g.position.z); }
      else if(pFree&&!driving&&d2<36&&b.immT<now) b.st='charge';   // игрок <6 м — шarcyм
    } else {   // walk — блуждание у якоря
      b.t-=dt;
      const ddx=b.tx-g.position.x, ddz=b.tz-g.position.z;
      if(ddx*ddx+ddz*ddz<0.3||b.t<=0){ b.st='cool'; b.t=R(1.5,4); }
      else {
        wildMove(b,1.15,0.4,dt);
        wildLegs(P,now,7,0.55,0.58);
        P.head.rotation.z=0.05+Math.sin(now*0.005+b.ph)*0.1;
        if(pFree&&!driving&&d2<36&&b.immT<now) b.st='charge';
      }
    }
    g.rotation.y=b.head-Math.PI/2;
    g.position.y=groundY(g.position.x,g.position.z,ps.y+2);
  }
}

// ============================================================
// PEDR — InstancedMesh для частей тела педов (оптимизация draw calls).
// Замер кадра 2026-12-11 (temp/prof_frame): педы — ГЛАВНАЯ статья ночью (~800 draw
// calls из 1626, ~2.4 мс кадра). Части тел щелятся по 9 ОБЩИМ геометциям
// (torsoGeo/torsoGeoF/headGeo/hairGeo/legGeo/armGeo/breastGeo/hairLongGeo/bikiniBottomGeo)
// -> InstancedMesh (9 геометрий x 2 корзины теней A/B по флагу p.sh <25м x бакеты
// видов ткани — AUDIT-A: см. комментарий внутри IIFE).
// КАК РАБОТАЕТ: каноничные меши педов прячутся (visible=false) КВАЖДЫЙ кадр — иначе
// LOD-петля setPedVisible (js/08) возвращает hairM/breasts/hairLong для близких педов.
// Рендер идёт инстансами (мировые матрицы composing'ом из ЖИВЫХ локальных трансформов
// g/pivot/mesh — без зависимости от matrixWorld). Рейкаст НЕ ломается: r128 Raycaster
// НЕ проверяет visible (обход $c: layers.test+raycast, рекуrsa по ВСЕМ детям) — пули
// по-прежнему попадают в скрытые оригинальные меши, findTag находит pedIdx. Тени:
// shadow-pass (M: if(!1===n.visible)return) скрытые меши не дает — двойных теней нет,
// тень несут только инстансы корзины A (castShadow). instanceColor (r128:
// USE_INSTANCING_COLOR при object.instanceColor!==null, привязка vertexAttribDivisor)
// = живой цвет mesh.material.color на записи — все материал-свапы (банды/охрана/курьер/
// SPEC/персонал clubs) подхватываются автоматически, отдельных материалов не нужно.
// ИСКЛЮЧЕНИЯ (не инстансим, меши НЕ прячем): Адам (boss — своя геометрия torso/limbs +
// chrome metalness), танцовщицы (dance — свои stripGeos), Джонни (не в пуле peds).
// УРОК (раунд PEDR): instanceColor в r128 работает «из коробки» обычным материалом —
// верифицировано в минике (vertex-префикс USE_COLOR только от material.vertexColors,
// fragment — от vertexColors||instancingColor; color_vertex множит instanceColor в vColor).
// ============================================================
const PEDR=(function(){
  const GEOS=[torsoGeo,torsoGeoF,headGeo,hairGeo,legGeo,armGeo,breastGeo,hairLongGeo,bikiniBottomGeo,faceGeo];
// ФБ70: лицо педа — слот 9: раньше ОБЫЧНЫЙ меш на каждого педа в графе (лиц в графе ~10-150
// вызовов/кадр в толпе); теперь инстанс-бакеты по variant-материалу (см. FACE_SLOT).
  const SLOT=new Map(); for(let i=0;i<GEOS.length;i++) SLOT.set(GEOS[i],i);
  const LODGEO=new Set([hairGeo,breastGeo,hairLongGeo,faceGeo]);
const FACE_SLOT=9;   // ФБ70: индекс faceGeo в GEOS — бакеты лица без тени и с own kind-маршрутом   // direct-дети из LOD-списка (>45м не рисуем)
  const CAP_A=320, CAP_B=800;   // A: педы <25м (тень); B: 25..100м. Ноги/руки x2 инстанса на педа
  // AUDIT-A (вариант A): БАКЕТЫ ПО ТИПУ ТКАНИ. Было: материал на слот с map:detailTex —
  // PBR-ткани fabMat (skin/hair) и узоры ФБ39 (clothMat) на толпе не рендерились
  // (instanceColor переносит только .color-тинт). Теперь каждый вид ткани
  // (fab:skin/fab:hair/cloth:<узор>/std) — свой InstancedMesh с материалов, склонированного
  // из источника пула (color->белый; тинт по-прежнему instanceColor — все свапы банд/
  // копов/курьеров подхватываются). Бакеты ЛЕНИВЫЕ (первый инстанс), пустые скрыты
  // (count=0 — draw calls не жгут). Маршрутизация — по ТЕКУЩЕМУ m.material каждый кадр.
  const BUCKETS=new Map();   // 'slot|basket|kind' -> InstancedMesh
  const SRCMAT=new Map();    // kind -> источник для клона (первый увиденный; color не важен — белится)
  const KINDM=new Map();     // material -> kind (объекты пула стабильны — кэш)
  function pedrKind(m){
    if(!m) return 'std';
    let k=KINDM.get(m);
    if(k===undefined){ k=(m.userData&&m.userData.pedrKind)||'std'; KINDM.set(m,k); }
    return k;
  }
  function getBUCK(slot,sh,kind,dbl){
    const key=slot+'|'+sh+'|'+kind;
    let im=BUCKETS.get(key);
    if(!im){
      const cap=(sh?CAP_B:CAP_A)*dbl;
      const bm=SRCMAT.get(kind).clone(); bm.color.setHex(0xffffff);   // тинт — instanceColor
      bm.userData.tilePatched=false;   // клон копирует флаг tilePatched, но не сам патч onBeforeCompile — сброс: 15_tilelight перепатчит бакет на следующем кадре (иначе тело части прохожих теряется в tile-пассе)
      im=new THREE.InstancedMesh(GEOS[slot],bm,cap);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cap*3),3);   // ПРЕД-аллокация
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.count=0; im.frustumCulled=false; im.castShadow=!sh&&slot!==FACE_SLOT;
      im.userData.noHit=true;   // noHit: в рейкаст-списки не попасть; пед ищется по скрытому оригиналу
      scene.add(im); BUCKETS.set(key,im);
    }
    return im;
  }
  let init=false;
  const stats={a:0,b:0,skip:0,of:0};
  const _mg=new THREE.Matrix4(), _me=new THREE.Matrix4(), _mp=new THREE.Matrix4(), _m=new THREE.Matrix4();
  const _s1=new THREE.Vector3(1,1,1), _col=new THREE.Color();
  // ленивый дескриптор: каноничные меши педов (direct-дети + pivot-дети ног/рук). Строится ОДИН раз
  // на педа (p._pedr); рантайм-спавны (driverFlee/кордон) получают его при первой встрече.
  function pedrBuild(p){
    const g=p.g, parts=p.parts, D={ok:false,direct:[],pivots:[]};
    for(const c of g.children){
      if(!c.isMesh) continue;
      const slot=SLOT.get(c.geometry); if(slot===undefined) continue;   // не-каноничное (очки/воротник/кепка/борода) — мимо
      D.direct.push({mesh:c,slot:slot,lod:LODGEO.has(c.geometry)}); D.ok=true;
    }
    const PK=['legL','legR','armL','armR'];
    for(let k=0;k<PK.length;k++){
      const piv=parts[PK[k]]; if(!piv) continue;
      const m=piv.children[0]; if(!m||!m.isMesh) continue;   // children[0] — каноничный меш (пушка/телефон — children[1+], остаются обычными)
      const slot=SLOT.get(m.geometry); if(slot===undefined) continue;
      D.pivots.push({piv:piv,mesh:m,slot:slot,lod:(k>=2)}); D.ok=true;   // k>=2 = armL/armR — LOD (прячутся >45м)
    }
    return D.ok?D:null;
  }
  function frame(){
    init=true;
    for(const im of BUCKETS.values()) im.count=0;
    stats.a=0; stats.b=0; stats.skip=0; stats.of=0;
    const px=playerState.x, pz=playerState.z;
    let _ai=0,_ei=0;   // activePeds и pedrExtra отсортированы по pedIdx — merge сохраняет исходный порядок педов
    while(_ai<activePeds.length||_ei<pedrExtra.length){
      const _a=activePeds[_ai],_e=pedrExtra[_ei];
      const p=(_ei>=pedrExtra.length||(_ai<activePeds.length&&_a.g.userData.pedIdx<=_e.g.userData.pedIdx))?activePeds[_ai++]:pedrExtra[_ei++];
      if(p.boss||p.dance) continue;              // Адам / танцовщицы — вне инстансинга (своя геометрия/ chrome)
      if(!p.g.visible||!p.g.parent) continue;    // не в сцене / скрыт (далеко >100м) — рендера нет
      if(p._pedr===undefined) p._pedr=pedrBuild(p);
      const D=p._pedr; if(!D){ stats.skip++; continue; }
      const sh=p.sh?0:1;                         // корзина теней: p.sh (порог 25м)
      const dx=p.g.position.x-px, dz=p.g.position.z-pz;
      const far=dx*dx+dz*dz>2025;                // LOD >45м — мелочь (волосы/грудь/руки) не инстансим
      _mg.compose(p.g.position,p.g.quaternion,p.g.scale);
      for(let k=0;k<D.direct.length;k++){
        const e=D.direct[k], m=e.mesh;
        if(e.lod&&far){ m.visible=false; continue; }   // LOD: спрятать, не инстансить
        _me.compose(m.position,m.quaternion,m.scale);
        _m.multiplyMatrices(_mg,_me);
        const kind=pedrKind(m.material);
        if(!SRCMAT.has(kind)) SRCMAT.set(kind,m.material);
        const dbl=(e.slot===4||e.slot===5)?2:1;   // ноги/руки — по 2 инстанса на педа
        const im=getBUCK(e.slot,sh,kind,dbl);
        if(im.count<im.instanceMatrix.count){ im.setMatrixAt(im.count,_m); _col.copy(m.material.color); im.setColorAt(im.count,_col); im.count++; m.visible=false; if(sh)stats.b++; else stats.a++; }
        else { m.visible=true; stats.of++; }   // ПЕРЕПОЛНЕНИЕ: не прятать — дорендеривается обычным мешем (fallback)
      }
      for(let k=0;k<D.pivots.length;k++){
        const e=D.pivots[k], m=e.mesh;
        if(e.lod&&far){ m.visible=false; continue; }
        _mp.compose(e.piv.position,e.piv.quaternion,_s1);   // pivot без масштаба; меш в нуле pivot'а
        _m.multiplyMatrices(_mg,_mp);
        const kind=pedrKind(m.material);
        if(!SRCMAT.has(kind)) SRCMAT.set(kind,m.material);
        const dbl=(e.slot===4||e.slot===5)?2:1;
        const im=getBUCK(e.slot,sh,kind,dbl);
        if(im.count<im.instanceMatrix.count){ im.setMatrixAt(im.count,_m); _col.copy(m.material.color); im.setColorAt(im.count,_col); im.count++; m.visible=false; if(sh)stats.b++; else stats.a++; }
        else { m.visible=true; stats.of++; }
      }
    }
    for(const im of BUCKETS.values()){
      im.visible=im.count>0;   // пустой бакет — спрятать: draw calls не жжёт
      if(im.count>0){ im.instanceMatrix.updateRange.count=im.count*16; im.instanceColor.updateRange.count=im.count*3; im.instanceMatrix.needsUpdate=true; im.instanceColor.needsUpdate=true; }   // ФБ53-2: r128 при updateRange.count=-1 грузит bufferSubData ВЕСЬ capacity-массив (WebGLAttributes 80-104), а живых им. count — десятки из 320/800/1600-слотовых буферов. Range ставим КАЖДЫЙ кадр перед needsUpdate: r128 сам сбрасывает count=-1 после загрузки — выставить один раз = молча потерять фикс (урок ФБ52-2 про чужие сбросы состояния). Единицы — элементы массива; записи идут с 0..count, offset=0 верен; переполненный фолбэк (4053) count не двигает — range <= capacity всегда
    }
  }
  return {frame:frame, stats:function(){return stats;}, meshes:function(){return Array.from(BUCKETS.values());}, inited:function(){return init;}};
})();

// =====================================================================
// ФБ25: ЖЕЛЕЗНАЯ ДОРОГА «ЮЖНАЯ» — честная ветка из города в поля. Путь по коридору
// дороги x=305..319 (плиты биомов начинаются с x=319 — коридор свободен; трафик
// кончается z=468, станция за южным кольцом — пересечений с машинами нет). Путь
// x=312, z 477..706; юг на z 700-756 замкнут грядой сопок (КРАЙ МИРА) — состав
// «приходит из-за сопок». Платформа z 486..514 (floorRect — ходьба), табличка
// «ЮЖНАЯ», скамейка, фонарь с lampGlassMat (светится ночью БЕЗ новых источников),
// буфер с коллайдером. Паровозик + крытый вагон + полувагон — кинематика: из-за
// сопок (z=712) -> торможение к платформе (стоп z=497) -> 9 с стоянки с пыхтением
// -> уезжает -> 14 с пауза. Пешехода сбивает ОВВ-проверкой (как чужая машина).
// Пых: spawnSmoke(...,y) — белые клубы из трубы; пых-звук: ленивый буфер шума
// -> bandpass -> гейновая огибающая (headless-безопасно: guard по actx).
// =====================================================================
(function(){
  const RX=312, Z0=477, Z1=706, STOP=497, FAR=712;
  // --- путь: балласт + шпалы + рельсы + настилы на переездах ---
  const balB=[], slpB=[], railB=[], crB=[];
  balB.push(mkBox(5.2,0.09,Z1-Z0+2,RX,0.045,(Z0+Z1)/2,1,1,false));
  for(let z=Z0+0.6; z<Z1-0.4; z+=0.75) slpB.push(mkBox(2.3,0.07,0.42,RX,0.125,z,1,1,false));
  for(const sx of [-0.9,0.9]) railB.push(mkBox(0.09,0.13,Z1-Z0+2,RX+sx,0.225,(Z0+Z1)/2,1,1,false));
  for(const cz of [520,572,624]) for(const sx of [-1.4,1.4]) crB.push(mkBox(0.5,0.05,4.6,RX+sx,0.185,cz,1,1,false));
  const balMat=new THREE.MeshStandardMaterial({color:0x121109,roughness:1,map:detailTex,normalMap:detailNrm});   // ФБ25.2: было 0x5f584e — линейная канва выжигала балласт в белое; таргет ~(110,105,95)
  const slpMat=new THREE.MeshStandardMaterial({color:0x0b0b06,roughness:1,normalMap:detailNrm});   // ФБ25.2: было 0x4a3a2a (шпалы выжигались до (212,191,168)); таргет ~(95,80,60)
  const railMat=useEnv(new THREE.MeshStandardMaterial({color:0x8a8f96,roughness:0.38,metalness:0.85}),0.45);
  addMerged(balB,balMat,false); addMerged(slpB,slpMat,false); addMerged(railB,railMat,false); addMerged(crB,slpMat,false);
  // --- платформа ---
  const platB=[];
  platB.push(mkBox(4.4,0.52,28,317.5,0.26,500,1,1,false));
  platB.push(mkBox(4.4,0.06,28,317.5,0.55,500,1,1,false));
  addMerged(platB,walkMat,false);
  floorRects.push({x0:315.3,z0:486,x1:319.7,z1:514,h:0.52});
  // табличка «ЮЖНАЯ»
  const [sc,sx2]=cvw(256,64); sx2.fillStyle='#14324a'; sx2.fillRect(0,0,256,64);
  sx2.strokeStyle='#c9d6e0'; sx2.lineWidth=4; sx2.strokeRect(3,3,250,58);
  sx2.fillStyle='#eef3f7'; sx2.font='bold 34px Arial'; sx2.textAlign='center'; sx2.textBaseline='middle';
  sx2.fillText('ЮЖНАЯ',128,34);
  const signM=new THREE.MeshStandardMaterial({map:texPot(sc),roughness:0.8,emissive:0x1a2c3e,emissiveIntensity:0.6});
  const signB=[mkBox(0.08,0.6,2.2,318.9,1.95,492,1,1,false)];   // ФБ27: плата была осевой (2.2 вдоль x) ПОПЕРЁК текстовой пластины — вместе выглядели крестом
  for(const pz of [490.6,493.4]) signB.push(CYL(0.05,0.05,1.75,6).clone().translate(318.9,0.52+0.87,pz));
  addMerged(signB,darkTLMat,false);
  const signMesh=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.5,0.02),signM);
  signMesh.position.set(318.86,1.95,492); signMesh.rotation.y=-Math.PI/2; scene.add(signMesh);   // лицом к путям
   // ФБ25.2: дубль к платформе УБРАН — бокс с текстурой на всех гранях зеркалил «ЮЖНАЯ»
  // скамейка (спинка к табличке)
  const benchB=[mkBox(1.9,0.07,0.45,318.6,0.95,505,1,1,false),
                mkBox(1.9,0.5,0.06,318.85,1.25,505.22,1,1,false)];
  for(const bz of [504.2,505.8]) benchB.push(mkBox(0.08,0.42,0.4,318.6,0.73,bz,1,1,false));
  addMerged(benchB,trunkMat,false);
  // фонарь: столб + кронштейн к путям + стекло lampGlassMat (ночью светится с glE)
  const lampB=[CYL(0.06,0.09,4.3,7).clone().translate(318.9,0.52+2.15,507),
               mkBox(0.07,0.07,1.5,318.9,3.1,506.3,1,1,false)];
  lampB.push(mkBox(0.24,0.3,0.5,318.9,2.92,505.6,1,1,false));
  addMerged(lampB,poleMat,false);
  const lampHead=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.16,0.4),lampGlassMat);
  lampHead.position.set(318.9,2.78,505.6); scene.add(lampHead);
  // --- буфер (тупик): балка + два загнутых рельса, коллайдер ---
  const bufB=[mkBox(2.4,0.55,0.4,RX,0.5,Z0+0.15,1,1,false)];
  for(const sx of [-0.9,0.9]){ const rs=mkBox(0.09,1.1,0.09,RX+sx,0.62,Z0+0.42,1,1,false); rs.rotateX(-0.5); bufB.push(rs); }
  addMerged(bufB,new THREE.MeshStandardMaterial({color:0x6a3a28,roughness:0.8,normalMap:detailNrm}),false);
  colliderRects.push({x0:309.6,z0:Z0-0.5,x1:314.4,z1:Z0+0.9,h:1.0});

  // --- ПАРОВОЗИК + ДВА ВАГОНА ---
  const TRN={g:new THREE.Group(), z:640, spd:6.5, st:'in', t:0, puffT:0, hitT:0, ch:null, wheels:[]};
  scene.add(TRN.g); window.TRN=TRN; window.updateTrain=updateTrain;   // updateTrain внутри IIFE — наружу только через window
  // ФБ30: коллайдер габарита состава — сквозь стоящий на станции (и медленно
  // ползущий) поезд можно было ПРОБЕЖАТЬ: сбивание срабатывало только на spd>1.5.
  // Зарегистрирован по ВСЕЙ полосе пути — членство в ячейках пространственного
  // хеша стабильно, z0/z1 двигаются вдоль пути каждый кадр без colInvalidate.
  // ФБ51: ОДИН rect-«полоса» не переживал штатных пересборок хеша (parkLand, руины
  // Арасаки, сам поезд): colEnsure бинит по ТЕКУЩИМ полям — после перезаписи полосой
  // габарита TRN_COL оседал в 1-2 ячейках, вне них colNear его не отдавал («сквозь
  // стоящий состав снова можно пройти»). Полоса нарезана сегментами по 24 м: членство
  // в ячейках стабильно (забит своей зоной), габарит кадра КЛИПАСЬЮ раскладывается по
  // сегментам, вне габарита сегменты .open=true (идеома створок дверей).
  const TRN_SEGS=[];
  for(let zs=STOP-9.7;zs<FAR+2.3;zs+=24){ const zB=Math.min(zs+24,FAR+2.3);
    const s={x0:RX-1.4,z0:zs,x1:RX+1.4,z1:zB,h:3.4,zA:zs,zB,open:true};
    colliderRects.push(s); TRN_SEGS.push(s); }
  TRN.col=TRN_SEGS;
  const darkM=new THREE.MeshStandardMaterial({color:0x26282c,roughness:0.7,metalness:0.3});
  const redM=new THREE.MeshStandardMaterial({color:0x7a2618,roughness:0.55,normalMap:detailNrm,normalScale:new THREE.Vector2(0.8,0.8)});
  const woodM=new THREE.MeshStandardMaterial({color:0x6b4a32,roughness:0.9,normalMap:detailNrm,normalScale:new THREE.Vector2(0.8,0.8)});
  const greenM=new THREE.MeshStandardMaterial({color:0x4a5a44,roughness:0.85,normalMap:detailNrm,normalScale:new THREE.Vector2(0.8,0.8)});
  const brassM=new THREE.MeshStandardMaterial({color:0x8a6a2a,roughness:0.4,metalness:0.7});
  const fireM=new THREE.MeshStandardMaterial({color:0x301408,emissive:0xff6a20,emissiveIntensity:1.2});
  const lampM=new THREE.MeshStandardMaterial({color:0x443a20,emissive:0xffe9b8,emissiveIntensity:1.4});
  const tireM=wheelMat;
  const bx=(w,h,d,x2,y2,z2,mat,parent,sh)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x2,y2,z2); if(sh) m.castShadow=true; parent.add(m); return m; };
  const cyl=(r1,r2,h2,seg,x2,y2,z2,mat,parent,rx)=>{ const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h2,seg),mat);
    if(rx) m.rotation.x=rx; m.position.set(x2,y2,z2); m.castShadow=true; parent.add(m); return m; };
  // колесо: геометрия rotateZ(PI/2) (ось вдоль X) — спин через mesh.rotation.x, не перетирая наклон
  function wheel(r,h2,seg,x2,y2,z2,mat,parent,push){ const g2=new THREE.CylinderGeometry(r,r,h2,seg); g2.rotateZ(Math.PI/2);
    const m=new THREE.Mesh(g2,mat); m.position.set(x2,y2,z2); m.castShadow=true; parent.add(m);
    if(push) TRN.wheels.push(m); return m; }
  // локомотив (перед — локальный +z; едет на север -> группа повёрнута на PI)
  const loco=new THREE.Group(); TRN.g.add(loco);
  bx(1.7,0.42,4.8,0,0.5,0,darkM,loco,true);
  cyl(0.62,0.62,2.7,14,0,1.28,0.8,darkM,loco,Math.PI/2);
  cyl(0.64,0.64,0.5,14,0,1.28,2.15,darkM,loco,Math.PI/2);
  cyl(0.5,0.5,0.06,14,0,1.28,2.42,darkM,loco,Math.PI/2);
  cyl(0.13,0.18,0.55,10,0,2.2,1.75,darkM,loco); cyl(0.2,0.2,0.1,10,0,2.5,1.75,brassM,loco);
  cyl(0.22,0.22,0.24,10,0,2.02,0.35,brassM,loco);
  bx(1.6,1.35,1.5,0,1.85,-1.45,redM,loco,true); bx(1.8,0.1,1.7,0,2.6,-1.45,redM,loco);
  bx(0.06,0.5,0.7,0.81,2.15,-1.45,darkM,loco); bx(0.06,0.5,0.7,-0.81,2.15,-1.45,darkM,loco);
  bx(0.7,0.5,0.9,0,0.95,-1.2,fireM,loco);
  cyl(0.1,0.1,0.16,8,0,1.95,2.3,lampM,loco);
  for(const s of [-1,1]){ const cw=bx(0.85,0.08,0.8,s*0.55,0.3,2.6,darkM,loco); cw.rotation.z=s*0.6; }
  for(const wz of [-1.15,0.1,1.2]) for(const s of [-1,1]){
    wheel(0.34,0.1,12,s*0.86,0.34,wz,tireM,loco,true);
    wheel(0.12,0.12,8,s*0.86,0.34,wz,redM,loco,false);
  }
  // крытый вагон (z -4.3) и полувагон (z -7.9)
  function wagon(z2,mat,open){
    const g2=new THREE.Group(); TRN.g.add(g2);
    if(open){ bx(1.7,0.16,3.0,0,0.9,z2,mat,g2,true);
      bx(0.1,0.55,3.0,0.8,1.25,z2,mat,g2); bx(0.1,0.55,3.0,-0.8,1.25,z2,mat,g2);
      bx(1.7,0.55,0.1,0,1.25,z2-1.45,mat,g2); bx(1.7,0.55,0.1,0,1.25,z2+1.45,mat,g2);
    } else { bx(1.7,1.45,3.0,0,1.2,z2,mat,g2,true);
      bx(1.85,0.1,3.2,0,1.98,z2,darkM,g2); }
    for(const wz of [z2-1.05,z2+1.05]) for(const s of [-1,1]){
      wheel(0.27,0.09,10,s*0.82,0.27,wz,tireM,g2,true);
      wheel(0.1,0.11,8,s*0.82,0.27,wz,redM,g2,false);
    }
    return g2;
  }
  wagon(-4.35,woodM,false); wagon(-7.9,greenM,true);
  bx(0.12,0.12,0.7,0,0.62,-2.9,darkM,TRN.g); bx(0.12,0.12,0.7,0,0.62,-6.2,darkM,TRN.g);

  // пых-звук: ленивый узел (буфер шума -> bandpass -> гейн-огибающая за пых)
  function chuff(k){
    if(!actx) return;
    if(!TRN.ch){ const sr=actx.sampleRate, buf=actx.createBuffer(1,(sr*0.35)|0,sr), d=buf.getChannelData(0);
      for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*Math.exp(-i/(sr*0.055));
      const src=actx.createBufferSource(); src.buffer=buf; src.loop=true;
      const bp=actx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=540; bp.Q.value=0.7;
      const gn=actx.createGain(); gn.gain.value=0;
      src.connect(bp); bp.connect(gn); gn.connect(actx.destination); src.start();
      TRN.ch=gn; }
    const g=TRN.ch.gain, t=actx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value,t);
    g.linearRampToValueAtTime(0.4*k,t+0.015); g.linearRampToValueAtTime(0.0001,t+0.24);
  }

  function updateTrain(dt,now){
    const ps=playerState;
    if(TRN.st==='in'){
      const rem=TRN.z-STOP, brake=TRN.spd*TRN.spd/(2*1.15);
      if(rem<=brake) TRN.spd=Math.max(0,TRN.spd-1.15*dt);   // ФБ25 фикс: разгон был и в тормозной зоне — съедал торможение (+0.05dt/кадр), поезд проскакивал станцию
      else TRN.spd=Math.min(11,TRN.spd+1.2*dt);
      TRN.z-=TRN.spd*dt;
      if(TRN.spd<=0.05&&rem<=0.8){ TRN.z=STOP; TRN.spd=0; TRN.st='dwell'; TRN.t=now; }
    } else if(TRN.st==='dwell'){
      if(now-TRN.t>9000){ TRN.st='out'; TRN.t=now; }
    } else if(TRN.st==='out'){
      TRN.spd=Math.min(11,TRN.spd+1.0*dt); TRN.z+=TRN.spd*dt;
      if(TRN.z>=FAR){ TRN.z=FAR; TRN.spd=0; TRN.st='wait'; TRN.t=now; }
    } else if(now-TRN.t>14000){ TRN.st='in'; }
    const south=TRN.st==='out';
    TRN.g.position.set(RX,0,TRN.z);
    TRN.g.rotation.y=south?0:Math.PI;
    // ФБ30: честный габарит по направлению. При 'in' группа повёрнута на PI —
    // паровозик на СЕВЕРЕ состава, вагоны тянутся на юг; старый диапазон
    // [z-9.7,z+2.3] был верен только для 'out' (сбивание «призраком» перед
    // носом, хвост состава не задевался). Он же пишется в коллайдер габарита.
    const tb0=TRN.z-(south?9.7:2.3), tb1=TRN.z+(south?2.3:9.7);
    // ФБ51: габарит клипается по сегментам пути — ячейки хеша не «уезжают» от поезда
    for(const s of TRN.col){ const z0=Math.max(tb0,s.zA), z1=Math.min(tb1,s.zB);
      if(z1>z0){ s.open=false; s.z0=z0; s.z1=z1; } else s.open=true; }
    const dw=TRN.spd*dt/0.32*(south?1:-1);
    for(const w of TRN.wheels) w.rotation.x+=dw;
    // пыхтение из трубы (+ ленивый звук)
    TRN.puffT-=dt;
    const moving=TRN.spd>0.3, dwell=TRN.st==='dwell';
    if(TRN.puffT<=0&&(moving||dwell)){
      TRN.puffT=moving?0.34:0.95;
      const fz=TRN.z+(south?1.75:-1.75);
      spawnSmoke(RX+R(-0.12,0.12),fz,R(-0.3,0.3),R(-0.3,0.3),false,2.55);
      const d=Math.hypot(ps.x-RX,ps.z-TRN.z);
      chuff(CL(1-d/70,0,1)*(dwell?0.45:1));
    }
    // сбивание пешехода (как чужая машина; платформа x>=315.2 не задевается).
    // ФБ27: отброс ПО ХОДУ поезда + подброс + тряска (был телепорт вбок ±2.4 — «рывком»)
    if(TRN.spd>1.5&&now>=TRN.hitT&&!driving&&playerFallT<0&&!STORY.dlgOn&&!ENDCAM.on&&!PHOTO.on){   // playerFallT<0: живой = -1 (урок ФБ25 — !playerFallT блокировал бы живого всегда)
      if(Math.abs(ps.x-RX)<1.4&&ps.z>tb0&&ps.z<tb1&&ps.y<3.1){   // ФБ51: верх габарита 3.4-0.3: летящий на джетпаке/вертолёте над составом не сбивается
        TRN.hitT=now+1200;
        damagePlayer(Math.min(48,14+TRN.spd*2.6),'train');
        const dirz=south?1:-1, kn=1.2+TRN.spd*0.3;
        ps.z+=dirz*kn; ps.x+=(ps.x<RX?-1:1)*1.1;
        ps.y+=0.14; ps.vy=Math.max(ps.vy||0,3.4+TRN.spd*0.12);
        shake=Math.min(1.2,shake+0.4);
        const ph=collide(ps.x,ps.z,0.38,ps.y+1); ps.x=ph[0]; ps.z=ph[1];
        thudSound();
      }
    }
    // ФБ27: состав не проезжает сквозь машины — выталкивает из габарита и мнёт кузов.
    // Трафик уходит в knockT (своя физика 1.6 с + ресинхрон), тачка игрока — толчок,
    // паркованная на переезде — knockParked (сама даст физику/сигнализацию).
    if(TRN.spd>0.5){
      const tlo=tb0-2.6, thi=tb1+2.6, dirz=south?1:-1;
      for(const c of cars){
        const cx=c.g.position.x, cz=c.g.position.z;
        if(c.dead||Math.abs(cx-RX)>3.6||cz<tlo||cz>thi) continue;
        const penX=3.6-Math.abs(cx-RX), penZ=Math.min(cz-tlo,thi-cz);
        if(now>=(c._trnT||0)){ c._trnT=now+900; dmgCar(c,Math.min(30,8+TRN.spd*2.2),cx,cz,false); thudSound(CL(TRN.spd/12,0.4,1)); }
        if(c===driving){   // тачка игрока: честный толчок, физика продолжается сама
          shake=Math.min(1.2,shake+0.35);
          if(penX<penZ){ c.g.position.x=RX+(cx<RX?-3.6:3.6); c.spd*=0.45; }
          else { c.g.position.z=(cz-tlo<thi-cz)?tlo-2.6:thi+2.6; c.spd*=0.3; }
        } else {
          if((c.knockT||0)<=0){   // кинематический трафик — сбит с полосы
            c.knockT=1.6; c.hitT=Math.max(c.hitT||0,0.5);
            const vo=CL(TRN.spd*1.1,4,13);
            c.vx=(cx<RX?-1:1)*vo*0.6; c.vz=dirz*vo; c.vf=vo; c.vl=0;
            c.spinK=CL((c.vx*Math.cos(c.yv)-c.vz*Math.sin(c.yv))*1.2,-3,3);
          }
          if(penX<penZ) c.g.position.x=RX+(cx<RX?-3.6:3.6);
          else c.g.position.z=(cz-tlo<thi-cz)?tlo-2.6:thi+2.6;
        }
      }
      for(const r of parkedCars){
        if(r.dead||r.unmerged) continue;
        if(Math.abs(r.x-RX)<3.4&&r.z>tlo&&r.z<thi) knockParked(r,(r.x<RX?-1:1)*0.8,dirz,9);
      }
    }
  }
})();
