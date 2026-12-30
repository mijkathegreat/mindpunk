// ============================================================
// NEON GRID — 03_cars: машины: трафик, коп-машины, блокпосты, физика vehStep, трамплины, прочность
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// CARS
// ============================================================
// ---------- КРАСКА КУЗОВА (п.4 «машина матовая, как пластик») ----------
// Общая городская куб-карта плоская: кузов читался матовым. Для машин — своя
// «студийная»: яркая полоса горизонта даёт классическую светлую полосу вдоль
// бортов, солнечный блоб — блик на капоте/крыше. Ночью карта меняется на тёмную
// с цветными огнями — неон скользит по кузову цветными бликами. Обмен envMap
// между однотипными куб-текстурами шейдер не перекомпилирует (тот же ключ).
function cubeFace(fn){ const c=document.createElement('canvas'); c.width=c.height=64; fn(c.getContext('2d')); return c; }
const carEnvDay=new THREE.CubeTexture([
  cubeFace(x=>{ const g=x.createLinearGradient(0,0,0,64); g.addColorStop(0,'#4f7fbd'); g.addColorStop(0.38,'#9cc0e6'); g.addColorStop(0.455,'#f4f6f8');
      g.addColorStop(0.505,'#f4f6f8'); g.addColorStop(0.53,'#3a3c40'); g.addColorStop(0.62,'#24262a'); g.addColorStop(1,'#121315'); x.fillStyle=g; x.fillRect(0,0,64,64); }),
  cubeFace(x=>{ const g=x.createLinearGradient(0,0,0,64); g.addColorStop(0,'#5a8ac4'); g.addColorStop(0.38,'#a6c9ea'); g.addColorStop(0.455,'#ffffff');
      g.addColorStop(0.505,'#ffffff'); g.addColorStop(0.53,'#3e4044'); g.addColorStop(0.62,'#26282c'); g.addColorStop(1,'#131316'); x.fillStyle=g; x.fillRect(0,0,64,64);
    const h=x.createRadialGradient(40,19,1,40,19,20); h.addColorStop(0,'rgba(255,255,250,1)'); h.addColorStop(0.25,'rgba(255,250,235,0.6)'); h.addColorStop(1,'rgba(255,250,235,0)'); x.fillStyle=h; x.fillRect(0,0,64,64); }),
  cubeFace(x=>{ x.fillStyle='#eef4fb'; x.fillRect(0,0,64,64); }),
  cubeFace(x=>{ x.fillStyle='#1b1c1f'; x.fillRect(0,0,64,64); }),
  cubeFace(x=>{ const g=x.createLinearGradient(0,0,0,64); g.addColorStop(0,'#4f7fbd'); g.addColorStop(0.38,'#9cc0e6'); g.addColorStop(0.455,'#f4f6f8');
      g.addColorStop(0.505,'#f4f6f8'); g.addColorStop(0.53,'#3a3c40'); g.addColorStop(0.62,'#24262a'); g.addColorStop(1,'#121315'); x.fillStyle=g; x.fillRect(0,0,64,64); }),
  cubeFace(x=>{ const g=x.createLinearGradient(0,0,0,64); g.addColorStop(0,'#4f7fbd'); g.addColorStop(0.38,'#9cc0e6'); g.addColorStop(0.455,'#f4f6f8');
      g.addColorStop(0.505,'#f4f6f8'); g.addColorStop(0.53,'#3a3c40'); g.addColorStop(0.62,'#24262a'); g.addColorStop(1,'#121315'); x.fillStyle=g; x.fillRect(0,0,64,64); }),
]);
carEnvDay.needsUpdate=true;
const carEnvNight=(function(){
  const side=x=>{ const g=x.createLinearGradient(0,0,0,64); g.addColorStop(0,'#05070e'); g.addColorStop(0.40,'#0c1222'); g.addColorStop(0.50,'#3a2c20');
      g.addColorStop(0.56,'#1a1512'); g.addColorStop(1,'#08080a'); x.fillStyle=g; x.fillRect(0,0,64,64);
    const cols=['#39d8ff','#ff3aa8','#ffb060','#8fff6a','#c09aff'];
    for(let i=0;i<12;i++){ const px=R(4,60), py=R(18,36), r=R(2.5,7), col=CH(cols);
      const h=x.createRadialGradient(px,py,0,px,py,r); h.addColorStop(0,col); h.addColorStop(1,'rgba(0,0,0,0)'); x.fillStyle=h; x.fillRect(px-r,py-r,r*2,r*2); } };
  const t=new THREE.CubeTexture([cubeFace(x=>side(x)),cubeFace(x=>side(x)),cubeFace(x=>{x.fillStyle='#04050a';x.fillRect(0,0,64,64);}),
    cubeFace(x=>{x.fillStyle='#07070a';x.fillRect(0,0,64,64);}),cubeFace(x=>side(x)),cubeFace(x=>side(x))]);
  t.needsUpdate=true; return t;
})();
const carEnvMats=[]; let carEnvNightOn=false;
function useCarEnv(m,i){ m.envMap=carEnvDay; m.userData.envI=i; envMats.push(m); carEnvMats.push(m); return m; }
function carEnvFrame(glE){ const night=glE>0.55; if(night===carEnvNightOn) return; carEnvNightOn=night;
  for(const m of carEnvMats){ m.envMap=night?carEnvNight:carEnvDay; } }   // ФБ78-4: без needsUpdate — swap куб->куб одной кодировки не меняет ключ программ, envMap-униформа перечитывается каждый кадр (needsUpdate бампал version и выпиливал программы из кэша -> рекомпиляция следующих стыков)
// FB40-FIX3: «текстур нет, кузова однотонные» — краска-канвас ПОВЕРХ белого (map
// умножается на цвет материала): швы дверей/капота по четвертям face-UV, линия
// плеча, металлическая крошка, затемнение к низу — рисунок виден, а не «плоский
// цвет». detailTex для других потребителей (stdMat/фасады/мебель) НЕ тронут.
const carPaintTex=(function(){ const S=256; const [c,x]=cv(S);   // FB40-FIX3-MARKER-FIXED
  x.fillStyle='#ffffff'; x.fillRect(0,0,S,S);
  for(let i=0;i<S*S/5;i++){ const v=255-RI(0,14); x.fillStyle='rgba('+v+','+v+','+v+',0.45)';
    x.fillRect(RI(0,S-1),RI(0,S-1),1,1); }
  x.fillStyle='rgba(18,20,24,0.35)';
  for(const sx of [64,128,192]) x.fillRect(sx-1,0,2,S);
  x.fillStyle='rgba(255,255,255,0.55)'; x.fillRect(0,96,S,3);
  x.fillStyle='rgba(18,20,24,0.22)'; x.fillRect(0,99,S,2);
  const g=x.createLinearGradient(0,168,0,256); g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,'rgba(8,8,10,0.30)');
  x.fillStyle=g; x.fillRect(0,168,S,88);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=ANISO; return t; })();
const archMat=new THREE.MeshStandardMaterial({color:0x191c20,roughness:0.65,metalness:0.35,side:THREE.DoubleSide});   // FB40-REF1: подкрылок-полутруба виден изнутри проёма   // FB40-FIX3: ниши колеса/подкрылки/решётка
// ---- KITBACK (возврат силуэта): кузов — запечённый из Kenney Car Kit 3.1 (CC0).
// Атлас colormap.png ОДИН на весь кит; flipY=false — UV glTF с левого верхнего
// угла; альбедо sRGB. Пул красок работает на ЛЮБОЙ геометрии: цвет умножается на
// атлас (белые ячейки красятся, тёмное стекло остаётся тёмным) — paintCar/сейв
// paintHex не тронуты; grungeNrm остаётся (рельеф поверх UV ячеек атласа).
const carMapTex=(function(){ const t=new THREE.TextureLoader().load(CARMAP);
  t.flipY=false; t.encoding=THREE.sRGBEncoding; t.anisotropy=ANISO; return t; })();
// Стекло модельных кузовов: glassMat (metalness 0.85) под ясным небом зеркалит
// его в белое пятно на лобовом — у модельных кузовов свой, мягче
// KITBACK4: стекло МАТОВОЕ (rough 0.55/metal 0.05): прежний металлик 0.35/0.3
// зеркалил ясное небо — боковые стёкла читались голубой плитой, а не стеклом
const carGlassMat=useCarEnv(new THREE.MeshStandardMaterial({color:0x10161d,roughness:0.55,metalness:0.05}),1.0);
const CAR_COLORS=[0xc0392b,0x2980b9,0xe8e8e8,0x1e1e24,0xf1c40f,0x27ae60,0x8e44ad,0xd35400,0x7f8c8d];
// Лак (clearcoat) — ТОЛЬКО на спорт-купе СТО (coupeMat): фидбек «только на нашу машину,
// которая спортивная». Остальные кузова (трафик/паркованные/такси/коп/шоу-кар/«Феникс»)
// — обычный MeshStandardMaterial; лак на всех был перебором, пользователь уточнил.
const carBodyMats=CAR_COLORS.map(c=>useCarEnv(new THREE.MeshStandardMaterial({color:c,roughness:0.16,metalness:0.72,map:carMapTex,normalMap:grungeNrm,normalScale:new THREE.Vector2(0.3,0.3)}),1.3));   // KITBACK: атлас кита (белые ячейки красятся пулом), grungeNrm как рельеф
// V5: микро-вариация краски (пыль/отпечатки) — тон не меняет, merge-геометрия кузовов с UV
// ЖЁЛТОЕ ТАКСИ (~14% трафика, деко): материал кузова через useCarEnv — тот же путь, что у
// краски/вмятин (bodyFlag матчится paintCar/carBodyMesh); общая крышная табличка —
// canvas «TAXI», MeshBasic toneMapped:false (свет не добавляет)
const taxiMat=useCarEnv(new THREE.MeshStandardMaterial({color:0xf2c40f,roughness:0.16,metalness:0.72,map:carMapTex,normalMap:grungeNrm,normalScale:new THREE.Vector2(0.3,0.3)}),1.3);   // KITBACK: как пул красок (атлас кита)
taxiMat.userData.bodyFlag=true;
const taxiSignGeo=new THREE.BoxGeometry(0.5,0.16,0.22);
const taxiSignMat=(function(){ const [tx,tc]=cvw(256,80);
  tc.fillStyle='#f5f1e4'; tc.fillRect(0,0,256,80);
  tc.fillStyle='#17181c'; tc.font='bold 54px Arial'; tc.textAlign='center'; tc.textBaseline='middle';
  tc.fillText('TAXI',128,42);
  return new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(tx),toneMapped:false}); })();
const wheelMat=new THREE.MeshStandardMaterial({color:0x141414,roughness:0.9,normalMap:grungeNrm,normalScale:new THREE.Vector2(0.6,0.6)});   // ФБ24.3: резина-нормаль; волна 2: реальная карта asphalt_02 (0.6 — щадяще для узкой шины)
// FB40-FIX3: стекло ЧИТАЕТСЯ как стекло: тонировка посветлее + низкая шероховатость
// (чёрный 0x10141a при metalness 0.85 был «непрозрачным чёрным ящиком» — жалоба судьи)
const glassMat=useEnv(new THREE.MeshStandardMaterial({color:0x2e3a46,roughness:0.10,metalness:0.55}),1.15);
const headMat2=new THREE.MeshStandardMaterial({color:0xfff2cc,emissive:0x000000,roughness:0.4});
const tailMat2=new THREE.MeshStandardMaterial({color:0x661111,emissive:0x000000,roughness:0.5});
const headGlowMat=new THREE.PointsMaterial({map:glowT,color:0xfff0c0,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,size:4.5,sizeAttenuation:false,opacity:0,fog:false});
const tailGlowMat=new THREE.PointsMaterial({map:glowT,color:0xff2211,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,size:3.5,sizeAttenuation:false,opacity:0,fog:false});

function slabSlope(len,th,wd,cx,cy,cz,angDeg){   // наклонная плита (лобовое/заднее стекло): box, повёрнутый вокруг z
  const g=new THREE.BoxGeometry(len,th,wd).toNonIndexed();
  g.rotateZ(angDeg*Math.PI/180); g.translate(cx,cy,cz); return g;
}
// FB40-REF1: процедурный силуэт — НЕ «ящик на плите»: юбка борта с ВЫРЕЗАМИ арок
// (сегменты юбки + тёмный подкрылок-полутруба + кромка арки), горизонтальная линия
// остекления, наклонные лобовое/заднее стекло, тонкая крыша-плита в цвет кузова со
// стойками, капот/багажник ниже линии салона (перепад), бамперы — отдельные тёмные
// блоки вровень торцам. Салон остеклённый: боковые окна тёмным стеклом (cabin-меш).
// FB40-REF1: силуэт «остеклённый салон», не ящик на плите
// FB40-REF2: силуэт без ящика-на-плите и без ниш-арок
function carGeos(truck){
  const body=[],cabin=[],lf=[],lr=[],trim=[];
  const L = truck?6.6:4.5;
  const bl = L-0.2;
  const wx=L*0.32, archR=0.50;
  const tS=0.07, zc=0.89;                       // боковина: толщина и центр z (наружка 0.925)
  const panBot=0.30, sillTop=0.44, yCol=0.62, beltTop=0.98;
  const cx0=-1.15,cx1=0.95,gy0=beltTop,gy1=1.34,deckTop=0.90;   // FB40-REF2-C: зона дверей+deck наверх
  // FB40-REF2: юбка = НИЗ (0.44..0.62) + ВЕРХ (0.62..0.98) сегментами МЕЖДУ колёсами:
  // над проёмами полоса пояса ПРЕРЫВАЕТСЯ (арка-вырез в силуэте, не ниша)
  body.push(mkBox(bl,sillTop-panBot,1.56,0,(panBot+sillTop)/2,0,1,1,false));
  const sideSegs=[[wx+archR,bl/2],[-wx+archR,wx-archR],[-bl/2,-wx-archR]];
  for(const sz of [1,-1]){
    for(const seg of sideSegs){
      body.push(mkBox(seg[1]-seg[0],yCol-sillTop,tS,(seg[0]+seg[1])/2,(sillTop+yCol)/2,zc*sz,1,1,false));
      if(truck) body.push(mkBox(seg[1]-seg[0],beltTop-yCol,tS,(seg[0]+seg[1])/2,(yCol+beltTop)/2,zc*sz,1,1,false));
    }
    if(!truck){   // FB40-REF2-C: пояс только на дверях; над капотом/багажником бок до deck
      body.push(mkBox(2*(wx-archR),beltTop-yCol,tS,0,(yCol+beltTop)/2,zc*sz,1,1,false));   // FB40-REF2-E: до краёв выреза арки
      for(const hs of [[wx+archR,bl/2],[-bl/2,-wx+archR]])
        body.push(mkBox(hs[1]-hs[0],deckTop-yCol,tS,(hs[0]+hs[1])/2,(yCol+deckTop)/2,zc*sz,1,1,false));
    }
    for(const sx of [1,-1]){                    // арко-обрамление выреза: колонны+перемычка
      const x0=wx*sx;
      for(const dx of [-0.46,0.46]) body.push(mkBox(0.24,beltTop-yCol,tS,x0+dx,(yCol+beltTop)/2,zc*sz,1,1,false));   // FB40-REF2-C: шире — без щелей
      body.push(mkBox(0.68,beltTop-0.78,tS,x0,(0.78+beltTop)/2,zc*sz,1,1,false));
    }
  }
  // передний/задний торцы
  body.push(mkBox(0.07,beltTop-sillTop,1.78,bl/2-0.035,(sillTop+beltTop)/2,0,1,1,false));
  body.push(mkBox(0.07,beltTop-sillTop,1.78,-bl/2+0.035,(sillTop+beltTop)/2,0,1,1,false));
  if(!truck){
    // седан: deck капот/багажник НИЖЕ линии борта (перепад 12 см виден в силуэте)
    body.push(mkBox(bl/2-cx1,0.04,1.78,(cx1+bl/2)/2,deckTop-0.02,0,1,1,false));   // капот
    body.push(mkBox(cx0+bl/2,0.04,1.78,(cx0-bl/2)/2,deckTop-0.02,0,1,1,false));   // багажник
    // остеклённый салон В ПЛОСКОСТИ борта: стекло утоплено 0.035, стойки вровень боковине
    for(const sz of [1,-1]){   // FB40-REF2-B: остекление НА ДВА ОКНА с B-стойкой (не тёмная плита)
      cabin.push(mkBox(1.01,gy1-gy0,0.05,cx0+0.505,(gy0+gy1)/2,0.865*sz,1,1,false));
      cabin.push(mkBox(1.01,gy1-gy0,0.05,cx1-0.505,(gy0+gy1)/2,0.865*sz,1,1,false));
    }
    cabin.push(slabSlope(0.492,0.05,1.66,cx1-0.11,1.12,0,116.6));                // лобовое ~30° от deck
    cabin.push(slabSlope(0.492,0.05,1.66,cx0-0.11,1.12,0,116.6));                // заднее стекло
    body.push(mkBox(0.24,0.08,1.78,cx1-0.12,0.94,0,1,1,false));                  // FB40-REF2-B: cowl deck→лобовое (щели нет)
    body.push(mkBox(cx1-cx0+0.24,0.06,1.85,(cx0+cx1)/2-0.10,gy1+0.03,0,1,1,false));   // FB40-REF2-B: крыша-плита, свес сокращён
    for(const px of [cx0,cx1]) for(const sz of [1,-1]) body.push(mkBox(0.07,gy1-gy0,0.07,px,(gy0+gy1)/2,0.89*sz,1,1,false));   // стойки вровень
    const fX0=bl/2, rX0=bl/2;
    lf.push(mkBox(0.1,0.14,0.36,fX0-0.048,0.79,0.55,1,1,false), mkBox(0.1,0.14,0.36,fX0-0.048,0.79,-0.55,1,1,false));
    lr.push(mkBox(0.1,0.16,0.34,-rX0+0.048,0.79,0.60,1,1,false), mkBox(0.1,0.16,0.34,-rX0+0.048,0.79,-0.60,1,1,false));
    trim.push(mkBox(0.06,0.14,1.20,fX0-0.02,0.60,0,1,1,false));
    trim.push(mkBox(0.16,0.24,1.90,fX0-0.07,0.42,0,1,1,false));
    trim.push(mkBox(0.16,0.24,1.90,-rX0+0.07,0.42,0,1,1,false));
  } else {
    // грузовик — фургон ОДНИМ ОБЪЁМОМ: крыша cargo и кабины на одной линии
    const roofTop=1.86, cabGlass0=1.10;
    for(const sz of [1,-1]){
      body.push(mkBox(1.2+bl/2,roofTop-beltTop,tS,(-bl/2+1.2)/2,(beltTop+roofTop)/2,zc*sz,1,1,false));      // борт отсека
      body.push(mkBox(bl/2-1.2,cabGlass0-beltTop,tS,(1.2+bl/2)/2,(beltTop+cabGlass0)/2,zc*sz,1,1,false));   // низ борта кабины
      cabin.push(mkBox(1.25,roofTop-cabGlass0,0.05,1.975,(cabGlass0+roofTop)/2,0.865*sz,1,1,false));       // боковое окно кабины
      for(const px of [1.35,2.60]) body.push(mkBox(0.07,roofTop-cabGlass0,0.07,px,(cabGlass0+roofTop)/2,0.89*sz,1,1,false));   // стойки кабины
    }
    body.push(mkBox(0.07,roofTop-beltTop,1.78,1.2-0.035,(beltTop+roofTop)/2,0,1,1,false));   // передняя стенка отсека
    body.push(mkBox(0.07,roofTop-beltTop,1.78,-bl/2+0.035,(beltTop+roofTop)/2,0,1,1,false)); // задняя стенка отсека
    body.push(mkBox(bl-0.05,0.06,1.85,-0.025,roofTop+0.03,0,1,1,false));                     // единая крыша фургона
    body.push(mkBox(bl/2-1.2,0.05,1.78,(1.2+bl/2)/2,0.975,0,1,1,false));                      // пол кабины
    cabin.push(slabSlope(0.834,0.05,1.66,3.08,1.455,0,103.8));                                // лобовое ~30°
    body.push(mkBox(0.20,0.06,1.78,3.08,1.02,0,1,1,false));                                    // FB40-REF2-B: торпедо у лобового
    const fX0=bl/2, rX0=bl/2;
    lf.push(mkBox(0.1,0.14,0.36,fX0-0.048,0.79,0.55,1,1,false), mkBox(0.1,0.14,0.36,fX0-0.048,0.79,-0.55,1,1,false));
    lr.push(mkBox(0.1,0.16,0.34,-rX0+0.048,0.79,0.60,1,1,false), mkBox(0.1,0.16,0.34,-rX0+0.048,0.79,-0.60,1,1,false));
    trim.push(mkBox(0.06,0.14,1.20,fX0-0.02,0.60,0,1,1,false));
    trim.push(mkBox(0.16,0.24,1.90,fX0-0.07,0.42,0,1,1,false));
    trim.push(mkBox(0.16,0.24,1.90,-rX0+0.07,0.42,0,1,1,false));
  }
  // арка-вырез: тёмный подкрылок-полутруба + заглушка ШИРЕ проёма и ГЛУБЖЕ (кромки не
  // видны — за колесом тёмная колёсная арка, не ниша-стенка) + кромка-полуторус
  for(const sz of [1,-1]) for(const sx of [1,-1]){
    const x0=wx*sx;
    const ft=new THREE.CylinderGeometry(0.44,0.44,0.24,10,1,true,0,Math.PI);
    ft.rotateX(Math.PI/2); ft.rotateZ(Math.PI/2); ft.translate(x0,0.36,0.80*sz); trim.push(ft);
    trim.push(mkBox(1.10,0.50,0.04,x0,0.55,0.70*sz,1,1,false));
    const lip=new THREE.TorusGeometry(0.46,0.05,6,12,Math.PI); lip.translate(x0,0.36,0.90*sz); trim.push(lip);
  }
  return {L, body:mergeGeos(body), cabin:mergeGeos(cabin),
          lightsF:mergeGeos(lf), lightsR:mergeGeos(lr), trim:mergeGeos(trim)};
}
const carGeoS=carGeos(false);
// wheels: tire + rim (shared geos, rims spin on moving cars)
const wheelTireGeo=new THREE.TorusGeometry(0.27,0.09,8,16);
const wheelRimGeo=(function(){
  const parts=[new THREE.TorusGeometry(0.19,0.045,6,14),
               (new THREE.CylinderGeometry(0.065,0.065,0.22,8)).rotateX(Math.PI/2)];
  for(let k=0;k<5;k++){ const sp=new THREE.BoxGeometry(0.045,0.12,0.20); sp.translate(0,0.115,0); sp.rotateZ(k*Math.PI*2/5); parts.push(sp); }
  return mergeGeos(parts);
})();
const rimMat=useEnv(new THREE.MeshStandardMaterial({color:0xc8ccd4,roughness:0.25,metalness:0.9}),0.7);
const charredMat=new THREE.MeshStandardMaterial({color:0x1a1b1d,roughness:0.95});
// headlight beams (visible at night); световое пятно на земле рисуют
// настоящие прожекторы headLights — фейковые прямоугольники выпилены
// ФБ53b: FrontSide вместо DoubleSide — открытый конус с Additive+depthWrite:false при
// DoubleSide красит каждый пиксель своего силуэта дважды (передняя и задняя полусферы
// проходят depth-тест); FrontSide + удвоение opacity-множителя в 14_main:206 даёт ту же
// яркость за один аддитивный прогон (приём ФБ53 для маяков/spotCone/конусов фонарей).
const beamMat=new THREE.MeshBasicMaterial({color:0xffe9b0,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide});
const beamGeo=(function(){ const g=new THREE.CylinderGeometry(0.35,1.8,7,8,1,true); g.rotateZ(Math.PI/2); return g; })();
// Реестр beam-мешей фар: весь трафик + коп-машины (включая рантайм-спавны). 14_main
// переключает им visible по порогу ночи — днём конусов в рендере не будет
const allBeams=[];

const cars=[];
// ============================================================
// МАРШРУТЫ ТРАФИКА (фидбек «уезжали в край мира»): кинематический трафик ездит
// только по асфальтовой сети — город 0..NB0*P плюс кольцо. Кольцо x=468 тянется
// лесной дорогой на юг до 682 (тупик с барьером), горизонтальное кольцо
// восточнее x=468 стёрто (лес). У последнего перекрёстка машина ПОВОРАЧИВАЕТ
// на поперечную, в тупике РАЗВОРАЧИВАЕТСЯ по дуге. Телепорт «выехал за край —
// появился на другом краю карты» убран: город вокруг, а не конвейер.
// ============================================================
const NET_END=NB0*P;   // ФБ72-3: RING_TAIL(682) УДАЛЁН — асимметричное вертикальное плечо
// кольца гнало краевой трафик в огрызок в полях, где его ждали развороты и очереди
const laneMaxOf=(horiz,line)=> line>=NET_END-1 ? NET_END+7 : NET_END;   // ФБ72-3: плечи
// симметричны — кольцо замкнуто, краевой трафик поворачивает на углу, а не разворачивается в огрызке
// ФБ95-4: переезд застрявшего трафика на другой маршрут (фидбек «половина машины
// застряла на самой западной дороге. Сделай им маршруты по городу»): кинематическая
// полосовая модель умеет очереди и повороты на границах сети, но цепь машин может
// замирать целиком (голова очереди стоит без видимого правила торможения — пробы
// temp/fb95_diag3/4: red=0/brake=0, ahead ospd=0, 90+ с на одном месте). Стоячая
// машина вдали от игрока (>120 м, счётчик в ветке трафика js/14) переезжает на
// случайную полосу с t внутри маршрутной сети — кучи на окраинах не копятся.
function trafficRelocate(c){
  for(let i=0;i<8;i++){
    const horiz=Math.random()<0.5;
    const line=RI(0,NB0)*P;
    const dirIdx=Math.random()<0.5?1:-1;
    const lane=CH([1.9,3.9]);
    const t=R(10,laneMaxOf(horiz,line)-10);
    const dx=(horiz?t:line)-playerState.x, dz=(horiz?line:t)-playerState.z;
    if(dx*dx+dz*dz<14400) continue;   // <120 м — не переезжаем (куча у игрока видна и читаема как пробка)
    c.horiz=horiz; c.line=line; c.dirIdx=dirIdx; c.lane=lane; c.lane0=lane; c.t=t;
    c.g.rotation.y=horiz?(dirIdx>0?0:Math.PI):(dirIdx>0?-Math.PI/2:Math.PI/2);
    c.turn=null; c.wob=0; c.wobT=0; c.g.rotation.z=0;
    c.spd=c.spd0; c.vx=0; c.vz=0; c.vf=c.spd; c._idleT=0;
    return;
  }
  c._idleT=-1e9;   // 8 попыток не дали полосу дальше 120 м — больше не трогаем эту машину
}
function trafficTurn(c){
  const end=c.dirIdx>0? laneMaxOf(c.horiz,c.line):0;
  let cross=end;                       // поперечная линия = граница, к которой приехали
  if(cross>NET_END+1) cross=(end-NET_END<20)?NET_END:-1;   // плечо кольца: перекрёсток чуть позади
  if(cross>=0){
    const nh=!c.horiz, opts=[];
    for(const d of [1,-1]){
      const room=d>0? laneMaxOf(nh,cross)-c.line : c.line;   // запас хода на поперечной
      if(room>12) opts.push(d);
    }
    if(opts.length){ beginTurn(c,nh,cross,c.line,opts[RI(0,opts.length-1)]); return; }
  }
  beginTurn(c,c.horiz,c.line,c.t,-c.dirIdx);   // тупик сети (юг кольца) — разворот
}
// ФБ14-1 правостороннее движение: знак смещения полосы инвертирован — при dirIdx>0
function beginTurn(c,nh,nl,nt,nd){   // выезд на ПРАВУЮ полосу (восток=>+z, юг=>-x)
  const ex= nh? nt : nl+(nd>0? -c.lane : c.lane);
  const ez= nh? nl+(nd>0? c.lane : -c.lane) : nt;
  const y0=Math.atan2(c.horiz?c.dirIdx:0, c.horiz?0:c.dirIdx);
  const y1=Math.atan2(nh?nd:0, nh?0:nd);
  let dY=y1-y0; dY=Math.atan2(Math.sin(dY),Math.cos(dY));
  const fx=c.g.position.x, fz=c.g.position.z;
  const side=(c.horiz?c.dirIdx:0)*(ez-fz)-(c.horiz?0:c.dirIdx)*(ex-fx);
  const isU=Math.abs(Math.abs(dY)-Math.PI)<0.1;
  if(isU) dY= side>0? -Math.PI : Math.PI;   // разворот через ось: знак дуги по стороне выезда
  const R2=Math.abs(side)/2;
  const ccx=isU? fx-Math.cos(y0)*R2 : (c.horiz? ex : fx);   // центр дуги (разворот) / контрольная точка Безье (поворот)
  const ccz=isU? fz+Math.sin(y0)*R2 : (c.horiz? fz : ez);
  const len=isU? Math.PI*R2 : Math.hypot(ccx-fx,ccz-fz)+Math.hypot(ex-ccx,ez-ccz);
  c.turn={k:0,ut:isU,len,fx,fz,cx:ccx,cz:ccz,ex,ez,y0,dY};
  c.horiz=nh; c.line=nl; c.t=nt; c.dirIdx=nd;   // выходное состояние сразу: «паровозик» тормозит по новой полосе
  c.turnSpd=Math.max(3.2,c.spd0*0.62);          // в манёвр входят медленнее
}
function turnStep(c,dt){
  const t=c.turn;
  c.spd=LP(c.spd,c.turnSpd||5,CL(dt*3,0,1));
  t.k=Math.min(1,t.k+c.spd*dt/t.len);
  const s=t.k*t.k*(3-2*t.k);                    // ease-in-out по параметру дуги
  let px,pz,yw;
  if(t.ut){
    yw=t.y0+t.dY*s;
    const RR=Math.hypot(t.fx-t.cx,t.fz-t.cz);
    px=t.cx+Math.cos(yw)*RR; pz=t.cz-Math.sin(yw)*RR;   // окружность через обе полосы
  } else {
    const u=1-s;
    px=u*u*t.fx+2*s*u*t.cx+s*s*t.ex; pz=u*u*t.fz+2*s*u*t.cz+s*s*t.ez;   // кривая Безье по дуге перекрёстка
    const dx=2*u*(t.cx-t.fx)+2*s*(t.ex-t.cx), dz=2*u*(t.cz-t.fz)+2*s*(t.ez-t.cz);
    yw=(dx*dx+dz*dz>1e-6)?Math.atan2(dx,dz):t.y0+t.dY*s;                // heading — по касательной
  }
  c.g.position.set(px,0,pz);
  c.g.rotation.y=yw-Math.PI/2;
  if(t.k>=1) c.turn=null;
}
// ---- кузовная группа (bodyG), двери, силуэт водителя ----
// Кузовное (body/cabin/фары/ливрея) уезжает из корня группы в подгруппу bodyG:
// колёса остаются на «шасси», кузов кренится на подвеске (pitch от газа/тормоза,
// roll от руля). Двери — тонкие панели на переднем навесе: распахиваются при
// входе/выходе/угоне и закрываются сами (doorL_t/doorR_t 0..1, rotation только при смене).
// doorL — петля на локальной -z (левая), doorR — на +z (правая).
// какую дверь открыть — ту, к которой игрок БЛИЖЕ (фидбек «а не сразу обе»):
function carDoorSide(c){
  const hd=(c.yv!==undefined)?c.yv:(c.g.rotation.y||0)+Math.PI/2;
  const fx=Math.sin(hd), fz=Math.cos(hd);
  const dx=playerState.x-c.g.position.x, dz=playerState.z-c.g.position.z;
  // ПРАВЫЙ вектор кузова = (-fz,fx) [перед = локальный +x, правый борт = +z,
  // rotation.y=yv-PI/2]; (fz,-fx) — ЛЕВЫЙ. Прежняя проекция на левый со знаком
  // +1=дверьR открывала противоположную дверь (фидбек); dz*fx-dx*fz = dot(d,правый).
  return (dz*fx-dx*fz)>=0?1:-1;   // +1 — игрок у правой двери, -1 — у левой
}
const doorGeo=new THREE.BoxGeometry(1.15,0.58,0.06);
// KITBACK3: UV двери — константа в БЕЛОЙ ячейке атласа (центр 32-пиксельной
// ячейки (12,8) colormap.png); BoxGeometry UV 0..1 сэмпловал случайные ячейки
// = «шахматная» заплата на борту; дверь = чистый цвет пула красок
(function(){ const uv=doorGeo.attributes.uv; for(let i=0;i<uv.count;i++) uv.setXY(i,0.78125,0.53125); uv.needsUpdate=true; })();
function tuneCarBody(g,doorCx,bodyMat,doorZ){   // KITBACK: doorZ — полуширина борта (M.side из CARMETA), по умолчанию 0.93 как у юбки процедурного кузова
  const bg=new THREE.Group(); g.add(bg);
  for(let i=g.children.length-1;i>=0;i--){
    const ch=g.children[i];
    if(ch.isMesh) bg.add(ch);          // кузовное → в кузов; спрайты/не-меши остаются на шасси
  }
  const dz=doorZ||0.93;
  const doorL=new THREE.Group(), doorR=new THREE.Group();
  doorL.position.set(doorCx+0.575,0.70,-dz); doorR.position.set(doorCx+0.575,0.70,dz);   // FB40-REF1: двери на юбке, под линией остекления
  // KITBACK6: панели дверей СКРЫТЫ на модельных кузовах: дверь = paint×белая
  // ячейка атласа (чистый цвет пула), а борта = paint×цветная ячейка кита — на
  // цветной краске дверь читалась заплатой (скрин kitback_sedan_side). Группы
  // doorL/doorR остаются: анимация/логика игры (открытие при посадке) работает.
  const dL=new THREE.Mesh(doorGeo,bodyMat); dL.position.set(-0.575,0,-0.035); dL.visible=false; doorL.add(dL);
  const dR=new THREE.Mesh(doorGeo,bodyMat); dR.position.set(-0.575,0,0.035); dR.visible=false; doorR.add(dR);
  g.add(doorL,doorR);
  return {bg,doorL,doorR};
}
// ---------- ВИДИМЫЕ ПОВРЕЖДЕНИЯ КУЗОВА (п.4 «урон виден только по дыму») ----------
// Первый удар клонирует геометрию кузова (сегментированный бокс) и мнёт её по
// вершинам у места удара; капот/багажник задирается с накопленным уроном торца,
// с 34% на торце висит бампер, по стёклам — трещины-декали. СТО возвращает
// общую геометрию и снимает декали. Смещение вершины — функция её ИСХОДНОЙ
// позиции: дубли на рёбрах едут вместе, повторные удары не «расходятся».
const bumperMat=new THREE.MeshStandardMaterial({color:0x1c1e22,roughness:0.7,metalness:0.2});
const bumperGeo=new THREE.BoxGeometry(0.14,0.2,1.98);
const crackGeo=new THREE.PlaneGeometry(1,1);
const crackMat=(function(){ const [c,x]=cvw(128,128); x.clearRect(0,0,128,128);
  x.strokeStyle='rgba(236,246,255,0.85)'; x.lineWidth=1.7; x.lineCap='round';
  for(let i=0;i<9;i++){ let px=64,py=64,aa=i/9*Math.PI*2+R(-0.25,0.25); x.beginPath(); x.moveTo(px,py);
    for(let k=0;k<4;k++){ const len=R(7,19); px+=Math.cos(aa)*len; py+=Math.sin(aa)*len; aa+=R(-0.5,0.5); x.lineTo(px,py); } x.stroke(); }
  x.fillStyle='rgba(255,255,255,0.95)'; x.beginPath(); x.arc(64,64,5,0,7); x.fill();
  return new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,toneMapped:false,opacity:0.9});
})();
// Общие геометрии деталей кузова (двери/бампер/трещины) + общие геометрии самих машин
// (кузов/кабина/огни/колёса/beam-конусы/табличка такси) — пул на все машины. При разборке ОДНОЙ
// машины (parkLand, roadblockDespawn) диспозить их НЕЛЬЗЯ: буфер улетит у всех остальных (аудит-3)
const CAR_SHARED_GEO=new Set([doorGeo,bumperGeo,crackGeo,
  carGeoS.body,carGeoS.cabin,carGeoS.lightsF,carGeoS.lightsR,carGeoS.trim,
  wheelTireGeo,wheelRimGeo,beamGeo,taxiSignGeo]);
// ---------- KITBACK: запечённые low-poly кузова Kenney Car Kit 3.1 (CC0) ----------
// Геометрия ОБЩАЯ для всех машин (включая клоны паркованных/выбитых) — в
// CAR_SHARED_GEO: диспозить при разборке ОДНОЙ машины нельзя (инвариант выше).
// wp — позиции колёс [FL,FR,RL,RR] в игровых координатах (перед=+x, правый борт=+z),
// y=радиус колеса (низ по земле); roof/side — верх кузова/борт для мигалок/табличек/
// декалей (CARMETA из бейка build_assets.py).
const CAR_MODELS={};
for(const k in CARMETA){ const m=CARMETA[k];
  const geo=mGeo(k+'BodyPos',k+'BodyNrm',k+'BodyUv',k+'BodyIdx');
  geo.userData.modelBody=true;   // carDent: капот-задир/висящий бампер — отказ (один меш без групп)
  // части запекания: Glass — тёмные/сине-серые ячейки атласа, LightF/LightR — фары/
  // стопсы; у части моделей части могут отсутствовать (race без жёлтых фар) — не зовём
  const gl=AMODELS[k+'GlassPos']?mGeo(k+'GlassPos',k+'GlassNrm',null,k+'GlassIdx'):null;
  const lf=AMODELS[k+'LightFPos']?mGeo(k+'LightFPos',k+'LightFNrm',null,k+'LightFIdx'):null;
  const lr=AMODELS[k+'LightRPos']?mGeo(k+'LightRPos',k+'LightRNrm',null,k+'LightRIdx'):null;
  const pl=AMODELS[k+'PlatePos']?mGeo(k+'PlatePos',k+'PlateNrm',null,k+'PlateIdx'):null;   // ФБ48-10: рамка номера (статичная, без эмиссии)
  // FB42-5: пол кабины — тёмная плита под поясом (общая на модель, в CAR_SHARED_GEO)
  const fl=new THREE.BoxGeometry(m.L*0.72,0.05,m.W*0.8); fl.translate(0,0.42,0);
  CAR_SHARED_GEO.add(fl);
  CAR_MODELS[k]={geo, glassGEO:gl, lfGEO:lf, lrGEO:lr, plateGEO:pl, floorGEO:fl,
                 wp:m.wp, roof:m.roof, side:m.side, L:m.L, W:m.W, H:m.H,
                 sc:m.sc, wheel:m.wheel};   // FB45-4: были потеряны — колёса шли по fallback
  if(m.wr!==undefined){ CAR_MODELS[k].wr=m.wr; CAR_MODELS[k].ww=m.ww; }   // ФБ48-9: истинные колёса кита race (CARMETA.wr/ww); у прочих полей нет   // ФБ48-9: истинные колёса кита race (CARMETA.wr/ww); у прочих полей нет
  if(m.nt) CAR_MODELS[k].noTail=true;   // ФБ49-1: у болида нет стоп-сигнала — фолбэк-панель фонарей (FB43-4) не ставится
  CAR_SHARED_GEO.add(geo);
  if(gl) CAR_SHARED_GEO.add(gl); if(lf) CAR_SHARED_GEO.add(lf); if(lr) CAR_SHARED_GEO.add(lr); if(pl) CAR_SHARED_GEO.add(pl);
}
// кузов модели = 4 меши (Body-краска, Glass-стёкла, фары/стопы) — как у прежних
// merged-кузовов (body/cabin/lightsF/lightsR): paintCar/carBodyMesh/addCrack работают
// FB42-5: пол кабины (вид от первого лица: сквозь днище/проёмы был виден асфальт)
const floorMat=new THREE.MeshStandardMaterial({color:0x191d21,roughness:0.92,metalness:0.05});
const lampBlockGeo=new THREE.BoxGeometry(1,1,1);   // FB42-4: гаранты оптики
CAR_SHARED_GEO.add(lampBlockGeo);   // ФБ51: общая на все машины — roadblockDespawn/parkLand диспозили её «как уникальную» (пересыл буфера на каждый демонтаж)
// FB43-4: материалы оптики-гарантов: красный с тёплой эмиссией / светлый полосой
const tailLampMat=new THREE.MeshStandardMaterial({color:0xa01a22,emissive:0x7a1016,emissiveIntensity:0.9,roughness:0.35,metalness:0.2});
const headLampMat=new THREE.MeshStandardMaterial({color:0xdde3e8,emissive:0x9aa3aa,emissiveIntensity:0.5,roughness:0.3,metalness:0.4});
// FB44-4: тёмная панель фонарной планки (графит, матовый)
const tailPanelMat=new THREE.MeshStandardMaterial({color:0x08090c,roughness:0.5,metalness:0.4});
const plateMat=new THREE.MeshStandardMaterial({color:0xc9ccd2,roughness:0.45,metalness:0.35});   // ФБ48-10: рамка номера — светло-серая, БЕЗ эмиссии (была в LightF: ночью рамка светилась прожектором)
function carModelAdd(M,g,mat){
  const m=new THREE.Mesh(M.geo,mat); m.castShadow=true; g.add(m);   // ФБ53-4: castShadow остаётся ТОЛЬКО на кузове (конвенция фонаря castShadow=(i===0), 03:1506)
  if(M.glassGEO){ const gm=new THREE.Mesh(M.glassGEO,carGlassMat); g.add(gm); }   // ФБ53-4: стёкла тень НЕ лить — внутри силуэта кузова; depth-проход r128 игнорирует transparency (лила бы короб-тень поверх кузовной)
  if(M.lfGEO){ const lm=new THREE.Mesh(M.lfGEO,headMat2); g.add(lm); }   // ФБ53-4: оптика <1 дм — лишний depth-draw без визуального вклада
  if(M.lrGEO){ const lm=new THREE.Mesh(M.lrGEO,tailMat2); g.add(lm); }   // ФБ53-4
  if(M.plateGEO){ const pm=new THREE.Mesh(M.plateGEO,plateMat); g.add(pm); }   // ФБ48-10 / ФБ53-4: рамка в плоскости борта — тень НЕ лить
  if(M.floorGEO){ const fm=new THREE.Mesh(M.floorGEO,floorMat); g.add(fm); }   // FB42-5
  // FB42-4: у части моделей запечённой оптики НЕТ (fam-диагностика: hatchback
  // без красных ячеек — LightR=0; race без жёлтых — LightF=0, «машина без фар»).
  // Ставим стандартные блоки на торцах — внешность близка к киту.
  // FB43-4: панели-фонари (дизайн вместо кубиков): вертикальные стопы по углам
  // заднего торца (пояс -> низ заднего окна), светлые полосы на носу
  if(!M.lfGEO) for(const s of [-1,1]){ const lamp=new THREE.Mesh(lampBlockGeo,headLampMat);
    lamp.scale.set(0.06,0.13,0.46); lamp.position.set(M.L*0.5-0.04,0.5,s*(M.W*0.5-0.34)); g.add(lamp); }
  if(!M.lrGEO&&!M.noTail){   // ФБ49-1: noTail (болид) — фолбэк НЕ ставится: стоп-сигнала у него нет вовсе (красные кормовые ячейки ушли в Body)
    // FB45-4: планка ПО изгибу задней двери (fb44_tail2.py), нормаль НАЗАД:
    // rot.z = наклон_двери + π/2 (прежняя планка лежала «лицом вверх» — сзади
    // видна лишь тонкая грань, «оптики нет»). Дверь изогнута — ДВА сегмента:
    // нижний длинный (−2.24,0.405)->(−1.544,0.70), верхний (−1.544,0.70)->(−1.39,1.02)
    const seg1=new THREE.Mesh(lampBlockGeo,tailPanelMat);
    seg1.scale.set(0.08,0.756,M.W*0.78); seg1.rotation.z=0.399+Math.PI/2;
    seg1.position.set(-1.903,0.578,0); g.add(seg1);   // +0.03 наружу по нормали
    const seg2=new THREE.Mesh(lampBlockGeo,tailPanelMat);
    seg2.scale.set(0.08,0.355,M.W*0.6); seg2.rotation.z=0.451+Math.PI/2;
    seg2.position.set(-1.473,0.868,0); g.add(seg2);
    // фонари на концах нижнего сегмента (верхний/нижний), тот же наклон
    for(const pt of [[-1.721,0.656],[-2.085,0.502]]) for(const s of [-1,1]){
      const lamp=new THREE.Mesh(lampBlockGeo,tailLampMat);
      lamp.scale.set(0.1,0.34,0.16); lamp.rotation.z=0.399+Math.PI/2;
      lamp.position.set(pt[0],pt[1],s*(M.W*0.5-0.34)); g.add(lamp); }
  }
}
// пул форм трафика/парковки: модель по флагу типа
function carModelKey(truck,taxi){
  if(taxi) return 'taxi';
  return truck?CH(['truck','van']):CH(['sedan','sedan','suv','sedan_sports','hatchback_sports','van']);
}
// КОЛЁСА — процедурные (пользователь подтвердил раскладку/ориентацию): торус+диск
// на CARMETA.wp, y=радиус (низ по земле); арки приходят из вырезов китового кузова
// FB41-1: готовые колёса кита (AMODELS wheelCar/wheelTruck), uniform-скейл US —
// колесо КРУГЛОЕ (не эллипс от не uniform-скейла кузова) и крутится вокруг Z чисто.
// Арка кита в игре — эллипс (кузов масштабируется поосево), колесо меньше выреза:
// тёмный диск-заглушка на z=±0.72 закрывает просвет по кругу арки.
const AR=0.39;   // FB41-1b: радиус арки кита (замер temp/fb41_ar.py: гребень
                // вершин body 0.39 вокруг колёсного узла; колесо 0.3)
const wheelKitMat=useCarEnv(new THREE.MeshStandardMaterial({map:carMapTex,roughness:0.7,metalness:0.3}),0.6);
const WHEEL_GEO={};
function wheelGeo(k){ if(!WHEEL_GEO[k]){ const gg=WHEEL_GEO[k]=mGeo(k+'Pos',k+'Nrm',k+'Uv',k+'Idx'); CAR_SHARED_GEO.add(gg); }   // ФБ51: китовое колесо общего кэша — под гейтом реестра
  return WHEEL_GEO[k]; }
const wheelDiscGeo=new THREE.CircleGeometry(1,16);   // FB41-1b: юнит-круг, скейл по арке
CAR_SHARED_GEO.add(wheelDiscGeo);   // ФБ51: общий диск заглушек арок — тот же гейт реестра
// ФБ48-1 (фидбек «у китовых гигантские колёса, процедурные узкие»): колесо КРУГЛОЕ
// и нормального радиуса — p[1]*WHEEL_R (седан 0.40 м = процедурному 0.36*1.12), ОДИН
// масштаб на все оси (wheelScale). Было с ФБ42: масштаб ВЕКТОРОМ кузова × WHEEL_K —
// вдоль машины колесо тянулось sc[0]≈1.7..2.2 (эллипс 1.16×0.85 м у седана, 1.4 м у
// грузовика), по высоте 0.42-0.55. Толщина китового колеса осталась честной
// (0.35*1.34=0.47 м). Арка кита по-прежнему эллипс — просветы закрывает диск-заглушка.
const WHEEL_R=1.09;
function wheelScale(M,p){
  const wg0=wheelGeo(M.wheel||'wheelCar');
  if(!wg0.boundingBox) wg0.computeBoundingBox();
  const bb=wg0.boundingBox;
  const R=(M.wr!==undefined?M.wr:p[1]*WHEEL_R);   // ФБ48-9: race — истинный радиус колеса кита (CARMETA.wr); прочие как были
  return R/((bb.max.y-bb.min.y)/2);   // радиус геометрии -> радиус игры
}
// FB46-1: колея ОТ КРОМКИ КРЫЛА (фидбек «внешняя кромка крыла все равно шире»).
// fw — полуширина кузова по вершинам в колёсной полосе у осей (кромка крыла;
// замер fb46_diag: 0.888..1.0 — шире старого 0.87*side); hw — честная полуширина
// колеса В ИГРЕ: локальная X (толщина) после rotation.y становится Z, значит
// масштабирует sc[2] (s_wid), а НЕ sc[0] (FB45-4 брал s_len — перебор до 28%,
// колёса утопали). У болида race китовая колея (wp z) шире кузова — max() её
// хранит (открытые колёса). Кэш в M (геометрия общая на все машины класса).
function wheelTrack(M){
  if(M.fw===undefined){
    const wg0=wheelGeo(M.wheel||'wheelCar');
    if(!wg0.boundingBox) wg0.computeBoundingBox();
    const sc=M.sc||[1,1,1];
    M.hw=(M.ww!==undefined?M.ww/2:(wg0.boundingBox.max.x-wg0.boundingBox.min.x)/2*wheelScale(M,M.wp[0]));   // ФБ48-1: единый масштаб   // ФБ51: у CARMETA.ww — фактическая игровая полуширина (fwid-скейл), иначе race-шина вставала в борт
    let fw=0; const pos=M.geo.attributes.position.array;
    for(let i=0;i<pos.length;i+=3){
      const x=pos[i],y=pos[i+1],z=pos[i+2];
      if(y<0.05||y>0.95) continue;
      let near=false;
      for(const p of M.wp){ if(Math.abs(x-p[0])<0.55){near=true;break;} }
      if(!near) continue;
      const az=z<0?-z:z; if(az>fw) fw=az;
    }
    M.fw=fw;
  }
  return M;
}
function carWheelsFrom(M,g){
  const ws=[];
  const wg0=wheelGeo(M.wheel||'wheelCar');
  wheelTrack(M);
  const sc=M.sc||[1,1,1];
  const hw=M.hw;
  for(const p of M.wp){ const wg=new THREE.Group();
    // ФБ51: открытые колёса (wp z вне борта) — центр НА колее: силаэт-проба fb48_11
    // закладывала центр 0.833 (внутр. грань 0.633 > борт 0.583), старая формула тянула
    // центр внутрь на полуширину — шина лезла в бортовую панель («торчат через детали»).
    const tz=Math.abs(p[2])>M.fw?Math.abs(p[2]):Math.max(M.fw,Math.abs(p[2]))-hw;   // FB46-1: закрытые — внешняя грань ВРОВЕНЬ с крылом
    // ФБ48-1: колесо КРУГЛОЕ — единый масштаб wheelScale (радиус p[1]*WHEEL_R);
    // было: вектор кузова × WHEEL_K по осям — эллипс-гигант вдоль машины.
    // FB42-1: ЛЕВЫЕ (p[2]<0) разворачиваются на -π/2 — лицевой гранью НАРУЖУ
    // (наружная грань кита = -X; у правых +π/2 она смотрит в +Z=наружу)
    const wh=new THREE.Mesh(wg0,wheelKitMat); wh.castShadow=true;
    const wsc=wheelScale(M,p);   // ФБ48-9
    const fwid=(M.ww!==undefined?M.ww/((wg0.boundingBox.max.x-wg0.boundingBox.min.x)*wsc):1);   // ФБ48-9: ширина кит-типа по CARMETA.ww (race); прочие 1
    wh.scale.set(wsc*fwid,wsc,wsc);   // ФБ48-9: локальная X = толщина (после rotation.y станет Z)
    wh.rotation.y=(p[2]>0?Math.PI/2:-Math.PI/2);
    const dg=new THREE.Mesh(wheelDiscGeo,archMat);
    // FB42-2: диск = ПОЛНЫЙ эллипс арки, ГЛУБОКО за колесом (∓0.28 от центра):
    // через проём виден ровным тёмным ободком-нишей, а не серпом над шиной
    dg.scale.set(AR*sc[0]*0.98,AR*sc[1]*0.98,1);
    dg.position.set(0,0.02,(p[2]>0?-0.28:0.28)); if(p[2]<0) dg.rotation.y=Math.PI;
    dg.userData.lodHide=true;   // FB79-24A: флаг НА МЕШЕ (геометрия wheelDiscGeo общая — CAR_SHARED_GEO): carLod гасит только помеченные
    wg.add(wh,dg);
    wg.position.set(p[0],(M.wr!==undefined?M.wr:p[1]*WHEEL_R),(p[2]>0?tz:-tz)); g.add(wg); ws.push(wg); }   // ФБ48-9: центр на радиус-цели (race — wr)
  return ws; }
// FB42-6: процедурные колёса для сравнения (кнопка K): торус+ступица прежние,
// подогнаны к китовым (радиус 0.36*1.12=0.40), та же колея «вровень с фендером»
const PROC_K=1.12;
// ФБ48-1b: широкая процедурная шина — замкнутый профиль вращения (Lathe): беговая
// r=0.36, скруглённые плечи, ширина 0.36 (x PROC_K = 0.40 м; торус был 0.25 —
// «очень узкие»; китовое 0.47). Ось Z как у торуса. Диск прежний (wheelRimGeo),
// сидит в окне r<0.20 чуть утоплен в боковину — растянутый по оси диск выпирал
// из шины «звездой». Точка (x=радиус, y=ось); обход: наружная сторона вверх => нормали наружу.
const PROC_W=0.18;   // полуширина шины
const procTireGeo=(function(){
  const w=PROC_W, pts=[[0.20,-w+0.03],[0.30,-w],[0.345,-w+0.015],[0.36,-w+0.06],[0.36,w-0.06],
                       [0.345,w-0.015],[0.30,w],[0.20,w-0.03],[0.20,-w+0.03]];
  const g=new THREE.LatheGeometry(pts.map(function(p){ return new THREE.Vector2(p[0],p[1]); }),18);
  g.rotateX(Math.PI/2); return g;
})();
CAR_SHARED_GEO.add(procTireGeo);   // ФБ51: общая шина (дефолт WHEELS_PROC=true) — раньше сносилась при демонтаже блокпоста
function procWheelsFrom(M,g){
  const ws=[];
  wheelTrack(M);
  // ФБ48-10: целевой радиус — race ИСТИННЫЙ китовый (wr=0.553), прочие p[1]*WHEEL_R как были;
  // скейл и центр от радиуса (ФБ48-9 масштабировал от wp: у race выходило 0.603x0.90 с центром 0.199 —
  // «колёса гигантские, залезают на корпус» — и посадила ВСЕ процедурные колёса на пол);
  const Sr=(M.wr!==undefined?M.wr:M.wp[0][1]*WHEEL_R);
  const S=Sr/0.36;   // радиус геометрии 0.36 -> целевой
  const Sw=(M.ww!==undefined?(M.ww/2)/PROC_W:1);   // ФБ48-10: ширина по CARMETA.ww БЕЗ деления на Sr (было лишнее: 0.90 вместо 0.50)
  const th=PROC_W*Sw;   // ФБ48-1: полуширина шины (фактическая, с масштабом)
  for(const p of M.wp){ const wg=new THREE.Group();
    const tz=Math.abs(p[2])>M.fw?Math.abs(p[2]):Math.max(M.fw,Math.abs(p[2]))-th;   // FB46-1: та же колея, что у китовых   // ФБ51: открытые колёса — центр на колее (kit/proc паритет: центры совпадают, скачка при тумблере K нет)
    const tire=new THREE.Mesh(procTireGeo,wheelMat); tire.castShadow=true;   // ФБ48-1b: широкий профиль
    const rim=new THREE.Mesh(wheelRimGeo,rimMat);
    wg.add(tire,rim); wg.scale.set(S,S,Sw);   // ФБ48-9: радиусы X/Y, ширина Z (ось шины); у race Sw<1; прочие Sw=1
    wg.position.set(p[0],Sr,(p[2]>0?tz:-tz)); g.add(wg); ws.push(wg); }   // ФБ48-10: центр = радиус (колесо стоит на земле); было 0.36*Sr — посадка на пол
  return ws; }
// FB42-6: тумблер K — пересобрать колёса у всех модельных машин (паркованные
// слиты в merged, их не трогаем; велосипед — свой wf/wr, мимо)
let WHEELS_PROC=true;   // ФБ48-7-4: дефолт ПРОЦЕДУРНЫЕ (фидбек «процедурные лучше»); было false=кит, тумблер K переключает
function wheelsToggle(){
  WHEELS_PROC=!WHEELS_PROC;
  let n=0;
  for(const c of cars){ if(!c.wheels||c.wheels.length!==4||!c.wheelsM) continue;
    for(const wg of c.wheels) c.g.remove(wg);
    c.wheels=(WHEELS_PROC?procWheelsFrom:carWheelsFrom)(c.wheelsM,c.g); n++; }
  showMsg(WHEELS_PROC?'КОЛЁСА: ПРОЦЕДУРНЫЕ (машин: '+n+')':'КОЛЁСА: КИТ (машин: '+n+')',2); }
const _cv=new THREE.Vector3();
function carBodyMesh(c){   // кузовной меш в bodyG: по материалу краски, иначе самый объёмный без колёс/стёкол
  if(c._bodyM) return c._bodyM;
  let best=null,bv=-1; const bx=new THREE.Box3();
  for(const m of c.bodyG.children){ if(!m.isMesh||m.material===wheelMat||m.material===rimMat||m.material===glassMat||m.material===tailMat2||m.material===headMat2||m.material===c.lampMat) continue;   // ФБ53f: ламповый клон не кандидат в кузов
    if(carBodyMats.indexOf(m.material)>=0||m.material.userData.bodyFlag||m.material===copBodyMat||m.material===coupeMat){ c._bodyM=m; return m; }
    m.geometry.computeBoundingBox(); bx.copy(m.geometry.boundingBox);
    const v=(bx.max.x-bx.min.x)*(bx.max.y-bx.min.y)*(bx.max.z-bx.min.z); if(v>bv){ bv=v; best=m; } }
  c._bodyM=best; return best;
}
function dentGeo(D,px,py,pz,nx,ny,nz,depth,rad){
  const g=D.mesh.geometry, p=g.attributes.position, o=D.orig, n=p.count;
  for(let i=0;i<n;i++){ const ox=o[i*3],oy=o[i*3+1],oz=o[i*3+2];
    const dx=ox-px, dy=oy-py, dz=oz-pz, d=Math.sqrt(dx*dx+dy*dy+dz*dz);
    if(d>=rad) continue;
    const f=1-d/rad, k=depth*f*f;
    const h=Math.sin(ox*12.9+oy*78.2+oz*37.7+px*3.1);   // детерминированный «шум» складок
    p.setXYZ(i, p.getX(i)+nx*k-nz*h*k*0.3, p.getY(i)+ny*k+h*k*0.22, p.getZ(i)+nz*k+nx*h*k*0.3);
  }
  p.needsUpdate=true; g.computeVertexNormals();
}
function hoodPop(D,front,delta){   // приподнимаем верхние вершины торца (капот/багажник)
  const g=D.mesh.geometry, p=g.attributes.position, o=D.orig, bb=D.bb;
  const xTh=front?bb.max.x-1.45:bb.min.x+1.1, far=front?bb.max.x:bb.min.x;
  for(let i=0;i<p.count;i++){ const ox=o[i*3], oy=o[i*3+1];
    if(oy<bb.max.y-0.02) continue;
    const t=front?(ox-xTh)/(far-xTh):(xTh-ox)/(xTh-far); if(t<=0) continue;
    p.setY(i, p.getY(i)+delta*t);
  }
  p.needsUpdate=true; g.computeVertexNormals();
}
function addCrack(c,where,sgn,at){
  const gl=c.bodyG.children.find(m=>m.isMesh&&(m.material===glassMat||m.material===carGlassMat)); if(!gl) return null;   // KITBACK: у модельного кузова стекло — carGlassMat
  gl.geometry.computeBoundingBox(); const b=gl.geometry.boundingBox;
  const m=new THREE.Mesh(crackGeo,crackMat); m.userData.noHit=true; m.renderOrder=2;
  const hgt=(b.max.y-b.min.y)-0.08;
  if(where==='front'){ m.rotation.y=sgn>0?Math.PI/2:-Math.PI/2; m.scale.set(Math.min(1.5,(b.max.z-b.min.z)-0.25),hgt,1);
    m.position.set(sgn>0?b.max.x+0.012:b.min.x-0.012,(b.max.y+b.min.y)/2,CL(at||0,b.min.z+0.8,b.max.z-0.8)); }
  else { if(sgn<0) m.rotation.y=Math.PI; m.scale.set(Math.min(1.9,(b.max.x-b.min.x)-0.3),hgt,1);
    m.position.set(CL(at||0,b.min.x+1.0,b.max.x-1.0),(b.max.y+b.min.y)/2,sgn>0?b.max.z+0.012:b.min.z-0.012); }
  c.bodyG.add(m); return m;
}
// hx,hz — направление от центра машины к месту удара (мир); без него — по скорости
// (ехали вперёд → нос, назад → корма), стоя на месте — случайная сторона.
function carDent(c,d,hx,hz){
  const m=carBodyMesh(c); if(!m||c.dead||!m.geometry.attributes.position) return;
  let D=c._dmg;
  if(!D){ D=c._dmg={mesh:m,origGeo:m.geometry,orig:Float32Array.from(m.geometry.attributes.position.array),bb:new THREE.Box3(),f:0,r:0,rt:0,l:0,popF:0,popR:0,model:!!(m.geometry.userData&&m.geometry.userData.modelBody)};   // KITBACK/ФБ51: модельный кузов — один меш без vertex-групп; флаг на ГЕОМЕТРИИ (349/1401), Mesh.userData его не наследует — читать с m.geometry
    D.bb.set(_cv.set(D.orig[0],D.orig[1],D.orig[2]),_cv);
    for(let i=1;i<D.orig.length/3;i++) D.bb.expandByPoint(_cv.set(D.orig[i*3],D.orig[i*3+1],D.orig[i*3+2]));
    m.geometry=m.geometry.clone(); }   // своя копия — общую не трогаем
  const hd=(c.yv!==undefined)?c.yv:(c.g.rotation.y||0)+Math.PI/2, fx=Math.sin(hd), fz=Math.cos(hd);
  let lx=0,lz=0;
  if(hx||hz){ lx=hx*fx+hz*fz; lz=hz*fx-hx*fz; }   // вдоль кузова / на правый борт (правый = (-fz,fx))
  else { const sp=Math.hypot(c.vx||0,c.vz||0); if(sp>1.5){ lx=(c.vx*fx+c.vz*fz)/sp; lz=(c.vz*fx-c.vx*fz)/sp; } else { const a=R(0,6.283); lx=Math.cos(a); lz=Math.sin(a); } }
  const ln=Math.hypot(lx,lz)||1; lx/=ln; lz/=ln;
  const bb=D.bb, hw=Math.max(Math.abs(bb.min.x),Math.abs(bb.max.x)), hwz=Math.max(Math.abs(bb.min.z),Math.abs(bb.max.z)), cy=(bb.max.y+bb.min.y)/2;
  const k=CL(d/14,0.25,1.2);
  m.geometry.computeBoundingBox(); const box=m.geometry.boundingBox;   // текущая (уже помятая) поверхность
  if(Math.abs(lx)>=Math.abs(lz)){    // нос / корма
    const front=lx>0; D[front?'f':'r']+=d;
    const X=front?box.max.x:box.min.x;
    dentGeo(D,X,cy+R(-0.08,0.2),CL(lz/Math.max(0.3,Math.abs(lx)),-1,1)*hwz*0.7, front?-1:1,-0.35,0, 0.2*k, 1.3);
    const acc=D[front?'f':'r'], want=CL((acc-16)*0.007,0,front?0.36:0.2), prev=front?D.popF:D.popR;
    // KITBACK: модельный кузов — ОДИН меш без vertex-групп: капот/багажник-задир и
    // висящий бампер привязаны к вершинам merged-кузова старого типа — на модели
    // осознанно ОТКАЗАНЫ (вмятина-деформация вершин остаётся, dentGeo пересчитывает
    // нормали)
    if(!D.model&&want>prev+0.005){ hoodPop(D,front,want-prev); if(front) D.popF=want; else D.popR=want; }
    if(!D.model&&acc>34&&!(front?c._bumpF:c._bumpR)){ const b=new THREE.Mesh(bumperGeo,bumperMat); b.castShadow=true; b.userData.noHit=true;
      b.position.set(X+(front?0.07:-0.07),0.38,0); b.rotation.x=(Math.random()<0.5?1:-1)*0.24; c.bodyG.add(b); if(front) c._bumpF=b; else c._bumpR=b; }
    if(d>7&&Math.random()<0.45&&!(front?c._crW:c._crB)){ const cr=addCrack(c,'front',front?1:-1,0); if(cr){ if(front) c._crW=cr; else c._crB=cr; } }
  } else {    // бок
    const right=lz>0; D[right?'rt':'l']+=d;
    const px=CL(lx/Math.max(0.3,Math.abs(lz)),-1,1)*(hw-0.5);
    dentGeo(D,px,cy+R(-0.06,0.14),right?box.max.z:box.min.z, 0,-0.1,right?-1:1, 0.17*k, 1.05);
    if(d>5&&Math.random()<0.6&&!(right?c._crR:c._crL)){ const cr=addCrack(c,'side',right?1:-1,px); if(cr){ if(right) c._crR=cr; else c._crL=cr; } }
  }
}
function carRepairVisual(c){   // СТО: общая геометрия назад, бамперы и трещины снять
  const D=c._dmg; if(D){ D.mesh.geometry.dispose(); D.mesh.geometry=D.origGeo; delete c._dmg; }
  for(const k of ['_bumpF','_bumpR','_crW','_crB','_crR','_crL']){ const o=c[k]; if(o){ c.bodyG.remove(o); delete c[k]; } }
}
function spawnDriverFlee(car){   // водитель угоняемой тачки выпрыгивает и бежит (паника)
  const {g,parts}=makeHuman(); scene.add(g);
  let x=car.g.position.x+Math.cos(car.yv)*1.9, z=car.g.position.z-Math.sin(car.yv)*1.9;
  [x,z]=collide(x,z,0.4,0);
  g.position.set(x,0,z); g.rotation.y=car.yv+Math.PI/2;   // лицом от машины
  const per=12;
  const fp={g,parts,x0:x-3,x1:x+3,z0:z-3,z1:z+3,per,s:0,spd:R(1.1,1.5),phase:Math.random()*9,down:0,fall:0,vis:true,sh:true,
    px:x,pz:z,fleeT:3.4,fleeX:car.g.position.x,fleeZ:car.g.position.z};
  fp.g.userData.pedIdx=peds.length;   // рантайм-спавн после массовой простановки в 10 — ставим тег сами, иначе пули не найдут (аудит-3)
  peds.push(fp); return fp;   // возвращаем педа: угоняемый водитель кричит «моя тачка» (п.10)
}
function makeMovingCar(forceTruck){
  const truck=forceTruck!==undefined?!!forceTruck:Math.random()<0.22;   // forceTruck — инкассатор (п.8)
  const taxi=!forceTruck&&Math.random()<0.14;   // ~14% трафика — жёлтые такси (деко; фургон инкассатора — не такси)
  const M=CAR_MODELS[carModelKey(truck,taxi)];   // KITBACK: силуэт кита (запечённый кузов Kenney Car Kit)
  const g=new THREE.Group();
  const bm=taxi?taxiMat:CH(carBodyMats);
  carModelAdd(M,g,bm);
  const wheels=(WHEELS_PROC?procWheelsFrom:carWheelsFrom)(M,g);   // ФБ48-7-4: дефолт процедурные (procTireGeo+обод); кит (wheelCar/wheelTruck AMODELS) — тумблер K
  const hl0=M.L*0.5+0.3;
  const beams=[];   // ФБ53-2: лучи этой машины (гейт carLod)
  for(const zz of [0.55,-0.55]){
    const beam=new THREE.Mesh(beamGeo,beamMat); beam.position.set(hl0+3.5,0.7,zz); beam.userData.noHit=true;
    g.add(beam); allBeams.push(beam); beams.push(beam);   // ФБ53-2: refs на машине — carLod режет по дистанции
  }
  const {bg,doorL,doorR}=tuneCarBody(g,truck?0.412:-0.425,bm,M.side+0.03);   // KITBACK: двери по борту модели (CARMETA.side)
  if(taxi){ const sg=new THREE.Mesh(taxiSignGeo,taxiSignMat); sg.userData.noHit=true;
    sg.position.set(-0.15,M.roof+0.06,0); bg.add(sg); }   // KITBACK: крышная табличка садится на крышу модели (CARMETA.roof)
  // Силуэт водителя НЕ ставим: у модельного кузова стёкла плотные (carGlassMat) —
  // меш был бы невидим внутри кузова; c.drv=null (все использования под if(c.drv))
  scene.add(g);
  // lane data
  const horiz=Math.random()<0.5;
  const line=RI(0,NB0)*P;   // трафик — город и пригород: песок пустыни без машин
  const dirIdx=Math.random()<0.5?1:-1;
  const lane=CH([1.9,3.9]); // полосы ближе к центру: у обочины стоят припаркованные
  const spd=R(6.5,11);
  const t=R(10,laneMaxOf(horiz,line)-10);   // спавн внутри маршрутной сети
  g.rotation.y = horiz? (dirIdx>0?0:Math.PI) : (dirIdx>0?-Math.PI/2:Math.PI/2);
  // spd0 — базовая скорость трафика: торможение у светофоров/в заторе возвращается к ней
  cars.push({g,horiz,line,lane,dirIdx,spd,spd0:spd,t,L:M.L,truck,wheels,wheelsM:M,bodyG:bg,doorL,doorR,beams,drv:null});   // ФБ53-2
  carIdxRegister(cars[cars.length-1]);   // фургон-инкассатор/дом-тачка из сейва — тоже мишень пуль
}
// послезагрузочные тачки (фургон/купе/миссионная/блокпост/выбитая паркованная/байк из сейва)
// невидимы лучу пуль: smallTargets собирается ОДНИМ traverse при загрузке (10), тег carIdx
// ставится тем же проходом — аудит-2: пуля проходила сквозь них насквозь, dmgCar по стрельбе
// был недостижим (баланс «пистолет ~20 выстрелов по фургону» не работал).
function carIdxRegister(c){
  if(!smallTargetsReady) return;   // var из 03:676: в загрузочном цикле NCARS ещё undefined (без TDZ), после traverse — true
  c.g.userData.carIdx=cars.length-1;
  c.g.traverse(o=>{ if(o.isMesh&&!o.userData.noHit) smallTargets.push(o); });
}
function carTargetsDrop(g){   // зеркальная зачистка при утилизации машины: протухший меш в списке луча = невидимая стена для пуль
  if(!smallTargetsReady) return;
  g.traverse(o=>{ const si=smallTargets.indexOf(o); if(si>=0) smallTargets.splice(si,1); });
}
function carsRemoveStable(i){   // удаление без сдвига тегов: последний элемент переезжает на место i, его carIdx перетаскивается (splice сдвигал carIdx всех, кто после — стрельба попадала в чужую тачку)
  const last=cars.pop();
  if(i<cars.length){ cars[i]=last; if(last.g) last.g.userData.carIdx=i; }
}
const NCARS=52;   // трафика больше (карта 13x13); шоу-кар/стартер/миссионная — сверху NCARS
for(let i=0;i<NCARS;i++) makeMovingCar();

// ============================================================
// ПОЛИЦЕЙСКИЕ МАШИНЫ — недостающий столп «GTA-подобности»: пешая охрана порядка
// не догоняет тачку. 4 копских машины ездят в общем трафике (кинематика та же);
// при розыске ближайшие бросают полосу и переходят на vehStep-физику (погоня,
// развороты в дрифт, откат назад из затыка). 2★+ — огонь из окон (LOS по 4
// пробам, как у охраны), 3★ — таран сам собой (полный газ в упор). Мигалки —
// MESH-боксы, не свет: число источников не растёт. Патруль/погоня переключаются
// ресинхроном на полосу (тот же код, что у knock-режима — вынесен в функцию).
// ============================================================
const copCars=[];
let copChaseOn=false, copSelT=0;
const copBodyMat=useCarEnv(new THREE.MeshStandardMaterial({color:0xe9edf2,roughness:0.18,metalness:0.6,map:carMapTex,normalMap:detailNrm}),1.0);   // белый с env-блеском; KITBACK: атлас кита (полиция в ливрее модели)
const copStripeMat=useEnv(new THREE.MeshStandardMaterial({color:0x173e7c,roughness:0.4,metalness:0.35}),0.8); // синий кант
const copFlashR=new THREE.MeshBasicMaterial({color:0xff2038,toneMapped:false});
const copFlashB=new THREE.MeshBasicMaterial({color:0x2f6fff,toneMapped:false});
const copHaloR=new THREE.SpriteMaterial({map:glowT,color:0xff2038,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.95});
const copHaloB=new THREE.SpriteMaterial({map:glowT,color:0x2f6fff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.95});
// POLICE-декаль: белый текст с тёмной обводкой, alphaTest — чёткий вырез без сортировки
const policeTex=(function(){
  const [cv2,cx]=cvw(512,96);
  cx.fillStyle='#173e7c'; cx.fillRect(0,0,512,96);        // синий знак: белый текст
  cx.fillStyle='#f2f5f9'; cx.fillRect(0,0,10,96); cx.fillRect(502,0,10,96);  // светлые торцевые полосы
  cx.font='bold 64px Arial'; cx.textAlign='center'; cx.textBaseline='middle';
  cx.fillText('POLICE',256,52);
  return new THREE.CanvasTexture(cv2);
})();
const copTextMat=new THREE.MeshBasicMaterial({map:policeTex,toneMapped:false,side:THREE.DoubleSide});   // белый текст на белом кузове был невидим — делаем синий знак
const copBarGeo=new THREE.BoxGeometry(0.9,0.07,0.28);
const copBarMat=new THREE.MeshStandardMaterial({color:0x14161a,roughness:0.5,metalness:0.4});   // gunDark объявлен ниже по файлу — TDZ при постройке
const copLampGeo=new THREE.BoxGeometry(0.36,0.14,0.26);
// Геометрии ливреи — модульные константы: строятся ОДИН раз, общие для всех копов
// (в гейте CAR_SHARED_GEO — roadblockDespawn их не диспозит)
// FB40-FIX3: полосы ВЫШЕ арок (подкрылок до y≈0.81, ниша до 0.80) — y=0.95, чтобы
// ливрея не перекрещивалась с нишами/юбками; z=0.94 — наполовину утоплена в борт
// KITBACK: полосы по габариту запечённой police-модели (борт CARMETA.police.side);
// y=0.78 — над колёсной аркой (низ борта модели)
const copStripesGeo=mergeGeos([
  mkBox(3.5,0.22,0.06,0.1,0.78,CARMETA.police.side,1,1,false),
  mkBox(3.5,0.22,0.06,0.1,0.78,-CARMETA.police.side,1,1,false)]);
const copDecSideGeo=new THREE.PlaneGeometry(2.0,0.34);
const copDecHoodGeo=new THREE.PlaneGeometry(1.6,0.5);
const copDecRearGeo=new THREE.PlaneGeometry(1.5,0.3);
for(const gg of [copStripesGeo,copDecSideGeo,copDecHoodGeo,copDecRearGeo,copBarGeo,copLampGeo]) CAR_SHARED_GEO.add(gg);
function makeCopCar(){
  const M=CAR_MODELS.police;   // KITBACK: силуэт кита (police-модель)
  const g=new THREE.Group();
  carModelAdd(M,g,copBodyMat);
  // ливрея: синие полосы по бортам модели + POLICE (две стороны — перед текстуры
  // всегда читаем с наружной, rotateY(π) не зеркалит) и зад; капотная декаля снята
  // (у модели наклонный капот — плоскость висела бы в воздухе)
  const mS=new THREE.Mesh(copStripesGeo,copStripeMat); g.add(mS);
  const tSide=new THREE.Mesh(copDecSideGeo,copTextMat);
  tSide.position.set(0.15,0.78,M.side+0.02); g.add(tSide);
  const tSide2=new THREE.Mesh(copDecSideGeo,copTextMat);
  tSide2.rotation.y=Math.PI; tSide2.position.set(0.15,0.78,-(M.side+0.02)); g.add(tSide2);
  const tRear=new THREE.Mesh(copDecRearGeo,copTextMat);
  tRear.rotation.y=-Math.PI/2; tRear.position.set(-(M.L/2)-0.012,0.70,0); g.add(tRear);
  // световая панель НА крыше модели (roof из CARMETA): лампы + аддитивные гало —
  // видны и днём; мигалки переключаются visible-фазами (материалы константны)
  const barBase=new THREE.Mesh(copBarGeo,copBarMat); barBase.position.set(-0.1,M.roof-0.01,0); g.add(barBase);
  const barR=new THREE.Mesh(copLampGeo,copFlashR); barR.position.set(-0.1,M.roof+0.07,0.17);
  const barB=new THREE.Mesh(copLampGeo,copFlashB); barB.position.set(-0.1,M.roof+0.07,-0.17);
  barR.visible=barB.visible=false; g.add(barR,barB);
  const haloR=new THREE.Sprite(copHaloR); haloR.scale.setScalar(1.1); haloR.position.set(-0.1,M.roof+0.15,0.17);
  const haloB=new THREE.Sprite(copHaloB); haloB.scale.setScalar(1.1); haloB.position.set(-0.1,M.roof+0.15,-0.17);
  haloR.visible=haloB.visible=false; g.add(haloR,haloB);
  const wheels=(WHEELS_PROC?procWheelsFrom:carWheelsFrom)(M,g);
  const hl0=M.L*0.5+0.3;
  const beams=[];   // ФБ53-2: лучи этой машины (гейт carLod)
  for(const zz of [0.55,-0.55]){
    const beam=new THREE.Mesh(beamGeo,beamMat); beam.position.set(hl0+3.5,0.7,zz); beam.userData.noHit=true;
    g.add(beam); allBeams.push(beam); beams.push(beam);   // ФБ53-2: refs на машине — carLod режет по дистанции
  }
  scene.add(g);
  const horiz=Math.random()<0.5;
  const line=RI(0,NB0)*P;   // трафик — город и пригород: песок пустыни без машин
  const dirIdx=Math.random()<0.5?1:-1;
  const lane=CH([1.9,3.9]);
  const spd=R(7.5,10);
  const t=R(10,laneMaxOf(horiz,line)-10);   // спавн внутри маршрутной сети
  g.rotation.y = horiz? (dirIdx>0?0:Math.PI) : (dirIdx>0?-Math.PI/2:Math.PI/2);
  const {bg,doorL,doorR}=tuneCarBody(g,-0.425,copBodyMat,M.side+0.03);
  const c={g,horiz,line,lane,dirIdx,spd,spd0:spd,t,L:M.L,truck:false,wheels,wheelsM:M,bodyG:bg,doorL,doorR,beams,/*ФБ53-2*/cop:true,barR,barB,haloR,haloB,
    copPursuit:false,shootCd:0,stuckT:0,revT:0};
  cars.push(c); copCars.push(c);
  carIdxRegister(c);   // блокпост-копы создаются после загрузки — без регистрации пуля проходит насквозь
  return c;   // блокпостам нужен возврат: spawn берёт свежую машину
}
makeCopCar(); makeCopCar(); makeCopCar(); makeCopCar();

// «подвоз погони» (GTA-style, фидбек «при 2★ машин не видно»): коп-машина
// издалека честно ползла бы через полгорода, скользя вдоль стен. Дальше 130 м —
// телепорт за спину игроку на ближайшую дорогу; обе оси заблокированы (интерьер)
// — не телепортируем, пусть едет сама
// COP NO-GO (фидбек «копы вбегали в бокс СТО — и то и то плохо»): здание GUNS 24/7
// (бокс СТО ВНУТРИ, южный вход x 178-182) и клуб GOLD DUST (вход x 231-235) —
// укрытия игрока; преследователи внутрь НЕ заходят: пеший коп стапит у границы
// (шаг откатывается в 14), коп-машина границу воспринимает как стену (позиция
// откатывается в updateCopCars), подвоз (spawnPursuitBehind) внутрь не ставит.
// BlockedAt здесь не помощник: он смотрит на стены-коллайдеры, а комната внутри
// здания свободна. Зоны статичны — спец-кварталы уже исключены из патрулей (04).
const COP_NOGO=[{x0:166.4,z0:166.4,x1:195.6,z1:196},{x0:218.4,z0:166.4,x1:247.6,z1:196}];
function inCopNogo(x,z){ for(const r of COP_NOGO){ if(x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1) return true; } return false; }
function spawnPursuitBehind(c){
  const yaw=playerState.yaw;
  const fx=Math.sin(yaw), fz=Math.cos(yaw);   // вперёд по взгляду игрока
  // три варианта точки: прямо за спиной и два по диагонали — первый свободный
  const offs=[[-fx*90,-fz*90],[-fx*70-fz*45,-fz*70+fx*45],[-fx*70+fz*45,-fz*70-fx*45]];
  for(const [ox,oz] of offs){
    const bx=playerState.x+ox, bz=playerState.z+oz;
    const nearZ=Math.round(bz/P)*P, nearX=Math.round(bx/P)*P;
    let px2=bx, pz2=bz;
    if(Math.abs(bz-nearZ)<=Math.abs(bx-nearX)) pz2=CL(nearZ,MINZ+3,MAXZ-3); else px2=CL(nearX,MINX+3,MAXX-3);
    if(blockedAt(px2,pz2,1,false)){   // эта ось внутри чего-то — вторая ось
      if(Math.abs(bz-nearZ)<=Math.abs(bx-nearX)) px2=CL(nearX,MINX+3,MAXX-3); else pz2=CL(nearZ,MINZ+3,MAXZ-3);
      if(blockedAt(px2,pz2,1,false)) continue;   // вариант не подошёл — следующий офсет
    }
    if(inCopNogo(px2,pz2)) continue;   // фидбек: подвоз не ставит коп-машину ВНУТРИ укрытия (комната свободна — blockedAt её не видит)
    c.g.position.set(px2,0,pz2);
    c.spd=0;
    c.yv=Math.atan2(playerState.x-px2,playerState.z-pz2);
    c.g.rotation.order='YXZ'; c.g.rotation.y=c.yv-Math.PI/2;
    c.horiz=Math.abs(Math.sin(c.yv))>Math.abs(Math.cos(c.yv));
    return true;
  }
  return false;
}
function startPursuit(c){
  if(c.copPursuit||c.dead||c===driving) return;
  c.copPursuit=true; c.line=-999; c.turn=null;   // полоса фиктивная: трафик не тормозит «за ним» по паровозику
  c.g.rotation.order='YXZ';
  c.yv=(c.g.rotation.y||0)+Math.PI/2;   // из визуального heading — в динамический (как в knock-режиме)
  // ФИКС ГЕЙТА «ПОДВОЗ» (волна 2): коп, избранный в погоню, держал курс патруля —
  // 180° разворот дрифт-дугой 2-3 с, и машина УЕЗЖАЛА от игрока (лотерея dirIdx;
  // аудит-2 чинил это только ручной постановкой «лицом»). Дальше 50 м курс в погоню
  // сразу смотрит на игрока: на дистанции снап не виден, погоня детерминирована
  // (гарантия присутствия nd>110 и «подвоз за спину» опираются на то, что преследователь едет К игроку).
  const pdx=playerState.x-c.g.position.x, pdz=playerState.z-c.g.position.z;
  if(pdx*pdx+pdz*pdz>2500){ c.yv=Math.atan2(pdx,pdz); c.g.rotation.y=c.yv-Math.PI/2; }
  c.vx=Math.sin(c.yv)*c.spd; c.vz=Math.cos(c.yv)*c.spd;
  c.vf=c.spd; c.vl=0; c.steer=0; c.spinK=0;
  c.shootCd=1.2; c.stuckT=0; c.revT=0;
  if(!copChaseOn&&wanted>0){ copChaseOn=true; showMsg('ПОЛИЦИЯ ЗА ТОБОЙ — УХОДИ ОТ ПОГОНИ',3); }
}
function stopPursuit(c){
  if(!c.copPursuit) return;
  c.copPursuit=false;
  resyncCarToLane(c);
}
// pedIdx-инвариант: пули находят педа по g.userData.pedIdx (= индекс в peds; начальная
// простановка в 10, рантайм-спавны ставят сами). Splice без перенумерации сдвигает все
// последующие индексы — пуля попадёт «не в того» педа (аудит-3)
function pedRenumber(from){ for(let k=Math.max(0,from);k<peds.length;k++){ const q=peds[k]; if(q&&q.g&&q.g.userData) q.g.userData.pedIdx=k; } }
// ============================================================
// БЛОКПОСТЫ (3★): машина поперёк дороги на подступах + двое за ней. Прорыв:
// таран на скорости (машина уходит в knock и живёт как обычный патруль), объезд
// по тротуару/двору. Переносится вперёд раз в 25 с или когда игрок уехал на 150 м.
// ============================================================
const RB={car:null,peds:[],t:6};
function roadblockDespawn(){
  if(RB.car===driving){ driving.player=false; driving=null; carSpeed=0; player.g.visible=true; }   // игрока не должно «снести» вместе с машиной блокпоста: розыск сняли — машину удаляют, а он всё ещё «ведёт» невидимый остов (аудит-3)
  if(RB.car){ RB.car.player=false; RB.car.block=false;
    const i=cars.indexOf(RB.car); if(i>=0) carsRemoveStable(i);   // без сдвига carIdx остальных
    const j=copCars.indexOf(RB.car); if(j>=0) copCars.splice(j,1);
    RB.car.g.traverse(o=>{ if(o.isMesh&&o.material===beamMat){ const bi=allBeams.indexOf(o); if(bi>=0) allBeams.splice(bi,1); } });   // beam-меши удалённой машины — из реестра allBeams (иначе реестр растёт с каждым спавном блокпоста)
    carTargetsDrop(RB.car.g); scene.remove(RB.car.g);
    // диспозим УНИКАЛЬНЫЕ геометрии этой машины (клон кузова после вмятин): общие закрыты
    // гейтом CAR_SHARED_GEO — тот же паттерн, что у parkLand
    RB.car.g.traverse(o=>{ if(o.isMesh&&o.geometry&&!CAR_SHARED_GEO.has(o.geometry)) o.geometry.dispose(); });
    RB.car=null; }
  for(const p of RB.peds){ const i=peds.indexOf(p); if(i>=0){ peds.splice(i,1); pedRenumber(i); } scene.remove(p.g); }
  RB.peds.length=0;
}
function roadblockSpawn(){
  const ps=playerState;
  const fx=Math.sin(ps.yaw), fz=Math.cos(ps.yaw);
  const bx=ps.x+fx*105, bz=ps.z+fz*105;
  const nearZ=Math.round(bz/P)*P, nearX=Math.round(bx/P)*P;
  let px2=bx, pz2=bz, horiz;
  if(Math.abs(bz-nearZ)<=Math.abs(bx-nearX)){ pz2=CL(nearZ,MINZ+8,MAXZ-8); horiz=true; }
  else { px2=CL(nearX,MINX+8,MAXX-8); horiz=false; }
  if(Math.hypot(px2-ps.x,pz2-ps.z)<70) return false;   // снап привёл слишком близко
  const cop=makeCopCar();
  cop.g.position.set(px2,0,pz2);
  cop.player=true; cop.block=true; cop.copPursuit=false; cop.spd0=0; cop.spd=0;
  cop.horiz=horiz; cop.t=horiz?px2:pz2; cop.line=horiz?pz2:px2; cop.lane=0; cop.dirIdx=1;
  cop.g.rotation.y=horiz?Math.PI/2:0; cop.yv=horiz?Math.PI/2:0;   // ПОПЕРЁК дороги
  for(const sgn of [-1,1]){
    const {g,parts}=makeCop(); scene.add(g);
    const ox=horiz?sgn*3.2:sgn*1.7, oz=horiz?sgn*1.7:sgn*3.2;
    const x=px2+ox, z=pz2+oz;
    g.position.set(x,groundY(x,z,PLAT_H),z);
    g.rotation.y=Math.atan2(ps.x-x,ps.z-z);   // лицом к игроку
    const ped={g,parts,x0:x,x1:x,z0:z,z1:z,per:1,s:0,spd:1.3,phase:Math.random()*9,down:0,fall:0,cop:true,vis:true,sh:true,px:x,pz:z};
    ped.g.userData.pedIdx=peds.length;   // простановка как у spawnDriverFlee: рантайм-спавн (аудит-3)
    if(Math.random()<0.5) riotDress(ped,true);   // ФБ26: на блокпостах 3★ половина копов — щитовые (riotDress из 07 — рантайм-вызов после загрузки всех скриптов, как panicAt)
    peds.push(ped); RB.peds.push(ped);
  }
  RB.car=cop;
  return true;
}
function updateRoadblock(dt){
  if(wanted<3){ if(RB.car||RB.peds.length) roadblockDespawn(); return; }
  RB.t-=dt;
  if(!RB.car){
    if(RB.t<=0){ RB.t=roadblockSpawn()?25:3; }
    return;
  }
  if(RB.car.dead){ roadblockDespawn(); RB.t=14; return; }   // снесли/сожгли — новый через 14 с
  const d=Math.hypot(RB.car.g.position.x-playerState.x,RB.car.g.position.z-playerState.z);
  if(d>150){ roadblockDespawn(); RB.t=2; }                  // уехал мимо — переносят вперёд
}
function updateCopCars(dt,now){
  const ps=playerState;
  if(wanted===0&&copChaseOn) copChaseOn=false;
  // состав погони пересматриваем редко (0.5 с): 1★ — одна машина, 2★ — две, 3★ — три
  copSelT-=dt;
  if(copSelT<=0){
    copSelT=0.5;
    // Аудит-15/восполнение: патруль — 4 машины на всю игру (спавн 03:782), уничтоженные не восполняются:
    // после 4-го остова город оставался без коп-машин до конца сессии. Живых добираем до 4 (makeCopCar —
    // тот же полосовой спавн, что у трафика: по всему городу, обычно далеко от игрока); остовы остаются
    // на месте (как остовы трафика); машины блокпоста не считаем (!c.block) — их цикл в updateRoadblock
    let aliveN=0; for(const c of copCars){ if(!c.dead&&!c.block) aliveN++; }
    // Аудит-15/остов-вне-реестра: сгоревший коп УХОДИТ из реестра copCars — сам остов остаётся в сцене
    // и в cars (обугленный кузов, «остовы остаются на месте» не тронуто), реестр держит только
    // действующий патруль. Без съёма восполнение НАРАЩИВАЛО реестр +1 на каждую смерть (остов +
    // новенький), и johnny-гейт «коп-машины: 4 штуки в трафике» (copCars.length===4, johnny_test.py:534)
    // падал до конца сессии после ЛЮБОЙ смерти коп-машины: башня Арасаки жжёт машины в радиусе 48 м
    // (10_demo_save arasakaDetonate, ARB.carQ), погоня грызёт hp (03:1000 «коп врезался сам»).
    // Мигалки/гало гасим ЯВНО и copPursuit сбрасываем: после съёма пер-кадровый dead-цикл (ниже)
    // остов уже не видит, а тик может сработать раньше него в том же вызове updateCopCars.
    for(let i=copCars.length-1;i>=0;i--){ const w=copCars[i];
      if(w.dead){ w.copPursuit=false; w.barR.visible=w.barB.visible=w.haloR.visible=w.haloB.visible=false; copCars.splice(i,1); } }
    for(let k=aliveN;k<4;k++) makeCopCar();   // aliveN не пересчитываем: мёртвых он и не считал, после съёма остова счёт тот же
    const want=wanted>=3?3:(wanted>=2?2:(wanted>=1?1:0));
    const arr=[];
    for(const c of copCars){ if(c.dead||c===driving||c.block) continue;   // блокпост стоит, в погоню не забирают
      const dx=c.g.position.x-ps.x, dz=c.g.position.z-ps.z;
      arr.push([dx*dx+dz*dz,c]); }
    arr.sort((a,b)=>a[0]-b[0]);
    for(let i=0;i<arr.length;i++){
      const c=arr[i][1];
      if(i<want&&!c.copPursuit){
        if(arr[i][0]>16900) spawnPursuitBehind(c);   // дальше 130 м — подвоз за спину
        startPursuit(c);
      }
      else if(i>=want&&c.copPursuit){
        const dx=c.g.position.x-ps.x, dz=c.g.position.z-ps.z;
        if(dx*dx+dz*dz>22500) stopPursuit(c);   // лишнюю погоню распускаем далеко (150 м: 60 м рвало погоню на ходу)
      }
    }
    // гарантия присутствия (фидбек «иногда есть, иногда нет»): погоня идёт, но ВСЕ
    // преследователи дальше 110 м — привозим ближайшую патрульную за спину
    if(want>0){
      let nd=1e9;
      for(const c of copCars){ if(c.dead||c===driving||!c.copPursuit||c.block) continue;
        const ax=c.g.position.x-ps.x, az=c.g.position.z-ps.z;
        if(ax*ax+az*az<nd) nd=ax*ax+az*az; }
      if(nd>12100){
        for(const pr of arr){ const cc=pr[1];
          if(!cc.copPursuit&&!cc.dead&&cc!==driving){ spawnPursuitBehind(cc); startPursuit(cc); break; } }
      }
    }
  }
  for(const c of copCars){
    if(c.dead){ if(c.copPursuit){ c.copPursuit=false; } c.barR.visible=c.barB.visible=c.haloR.visible=c.haloB.visible=false; continue; }   // остов не гонится: carBurnOut/vehicleBoomCheck/arbBurnCar copPursuit НЕ сбрасывают — труп навсегда оставался «преследователем» (распуск не срабатывал даже при wanted=0; проба temp/probe_copcar_diag A+B)
    // мигалка: видимая только в погоне; фазы через visible — материалы константны
    const fl=c.copPursuit&&wanted>0&&c!==driving;
    const ph=((now*0.005|0)%2)===0;
    c.barR.visible=fl&&ph; c.barB.visible=fl&&!ph;
    c.haloR.visible=fl&&ph; c.haloB.visible=fl&&!ph;   // гало — чтобы мигалку читали издалека
    if(!c.copPursuit||c===driving) continue;
    const dx=ps.x-c.g.position.x, dz=ps.z-c.g.position.z;
    const dist=Math.hypot(dx,dz)||0.001;
    if(dist>170||wanted===0){ stopPursuit(c); continue; }   // оторвался — вернулись в патруль
    if(dist<30) wantedTimer=WANTED_HOLD;   // погоня «видит» тебя: таймер розыска не тает, пока
    // коп-машина рядом (радиус как у пеших копов, 14_main: cdist<30) — иначе на 14-й секунде
    // clearWanted гасил звёзды посреди погони и коп уже не стрелял (гейт wanted>=2)
    const wantYaw=Math.atan2(dx,dz);
    let ad=wantYaw-c.yv; ad=Math.atan2(Math.sin(ad),Math.cos(ad));
    let steer=CL(ad*2.4,-1,1), thr=dist>30?1.25:(dist>9?1.0:1.3);
    if(c.revT>0){ c.revT-=dt; thr=-1; steer=-steer; }   // затык в стене: сдаём назад с вывернутым рулём
    else {
      if(c.spd<1.6&&dist>9){ c.stuckT+=dt;   // 1.6: дрифт-дуга в клине «стена+киоск» осциллирует spd 0.1..0.8 — порог 0.7 вечно сбрасывал stuckT, реверс не включался, коп замерзал в углу (аудит-2, diag_pursuit)
        if(c.stuckT>2.2){ c.revT=1.1; c.stuckT=0; }
        if(c.stuckT>3.5&&dist>40){   // реверс не помог и игрок далеко — пере-подвоз
          spawnPursuitBehind(c); c.copPursuit=false; startPursuit(c); c.stuckT=0;
        }
      }
      else if(!driving&&dist<9){
        // ТОРМОЗ В УПОР вместо exec-тарана (гейт johnny «2★: коп-машина стреляет из
        // окон», FAIL bu:1/wanted=0; проба temp/probe_copcar_repro: dmglog 34+34+13.7+
        // 13.3 'car' + 5 'cop' за 6.5 с — АФК-игрока стёрли наездом ВЖИВУЮ). Погонка
        // в <9 м от ПЕШЕГО игрока жала газ насмерть (thr 1.3 строкой выше): наезд бьёт
        // 34 урона за 0.9 с, три прохода добивали — каскад ареста (dieByCops ->
        // clearWanted+телепорт) тёр только что выставленный розыск, и «огонь из окон»
        // оставался ненаблюдаемым (wanted=0, машина за 300 м). Теперь в упор машина
        // ТОРМОЗИТ и держит позицию: жмём тормоз только на ходу (spd>2.5 — иначе thr<0
        // уводит vehStep в реверс REV и коп БЕЖАЛ бы от игрока); на месте drag гасит
        // остаток (<3 — порог наезда в 14_main), коп встаёт в ~4-7 м и с 2★ бьёт из
        // окон (гейт dist<24 не тронут). Игрок за рулём — таран как был (SAT не тронут);
        // игрок ушёл >9 м — газ снова; «сокращает дистанцию» не сломан: тормоз включается
        // уже ВНУТРИ 9 м, dmin остаётся <9.
        c.stuckT=0; thr=c.spd>2.5?-1:0;
      }
      else c.stuckT=0;
      if(Math.abs(ad)>2.1&&c.spd>8) thr=0.2;   // разворот: газ прижимаем, разворачивает сам руль
    }
    const hb=Math.abs(ad)>1.3&&c.spd>9&&c.revT<=0;   // крутой разворот на скорости — в дрифт
    // фидбек «копы вбегали в бокс СТО»: граница COP_NOGO — стена для погони. Шагаем
    // и, если машина была СНАРУЖИ и вошла в зону, — откат позиции + обнуление скорости:
    // затык у границы (spd<1.6) штатно уводит реверсом (stuckT/revT выше по циклу).
    const ocx=c.g.position.x, ocz=c.g.position.z;
    const impC=vehStep(c,dt,thr,steer,hb);
    if(!inCopNogo(ocx,ocz)&&inCopNogo(c.g.position.x,c.g.position.z)){ c.g.position.x=ocx; c.g.position.z=ocz; c.spd=0; c.vx=0; c.vz=0; }
    if(impC>3) dmgCar(c,(impC-2)*1.3,undefined,undefined,false);   // коп врезался сам — его тачка не железная; false — 5-й аргумент byPlayer (аудит-2: false в 3-м слоте = координата hx, авторство оставалось «игроку»)
    c.horiz=Math.abs(Math.sin(c.yv))>Math.abs(Math.cos(c.yv));   // свежая ориентация для ходьба-блока и света фар
    // огонь из окон с 2★: LOS — сегментная проба segBlocked (дешевле, чем у охраны — цель одна и та же)
    c.shootCd-=dt;
    if(wanted>=2&&dist<24&&c.shootCd<=0){
      const fy=(c.g.position.y||0)+1.15;
      const los=!segBlocked(c.g.position.x,c.g.position.z,ps.x,ps.z,fy,true);
      if(los){ c.shootCd=R(1.1,2.0);
        shotAtPlayer(c.g.position.x,fy,c.g.position.z,5,0.62);   // окно движущейся машины — попадает реже пеших
      }
    }
  }
}

// driving (E to enter/exit the nearest car)
let driving=null, carSpeed=0, ePrev=false, ePulse=false;   // ФБ110-1: ePulse — защёлка «E нажали с прошлого кадра» (keydown ставит, кадр-потребитель снимает): нажатие между кадрами не теряется
let playerFallT=-1;
let fpOn=false;          // вид от первого лица (V): пешком и за рулём
let playerLightsOn=false;// свои фары (F в машине): ближний свет
const garage={pinned:false,paint:null,glow:-1,nitro:false,coupe:false};   // закреплённая тачка (coupe: пин был на купе) переживает Ctrl+L
// Интерьер салона: общий набор (приборка/руль/сиденья), присоединяется к машине
// ТОЛЬКО при виде от 1-го лица — 40 машин × интерьер никто не платит постояннно
const carInterior=(function(){
  // Салон v3 — посадка ПОД линию кузова. Плита кузова седана (верх 1.08) из кресла
  // видна сквозь лобовое как полка-торпедо и ПРЯЧЕТ всё ниже 1.08 — поэтому
  // интерьер стоит НА полке: тёмная накладка, экран-спидометр над ней, руль с
  // дугой над накладкой (низ уходит за полку, как в жизни). Фидбек-итерации:
  // «козырёк-плита поперёк кадра», «руль плавает над капотом», «спидометр на HUD».
  const g=new THREE.Group();
  const dark=new THREE.MeshStandardMaterial({color:0x15181d,roughness:0.6}),
        darker=new THREE.MeshStandardMaterial({color:0x0c0e11,roughness:0.5}),
        accent=new THREE.MeshStandardMaterial({color:0x14b0a4,emissive:0x063a36,emissiveIntensity:0.7,roughness:0.4});
  const box=(w,h,d,x,y,z,mat)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x,y,z); g.add(m); return m; };
  // накладка-торпедо НА полке кузова (низ чуть утоплен, верх 1.13) — тёмный остров на лаймовом капоте
  box(0.4,0.06,1.7,0.66,1.13,0,dark);   // остров приборки: верх 1.16, на 14 см ниже глаз
  box(0.3,0.3,1.7,0.68,1.0,0,darker);   // фасция: сплошной тёмный массив под островом — экран не «парит»
  box(0.02,0.02,1.6,0.5,1.163,0,accent);   // кромка по переднему торцу острова            // циановая кромка по торцу
  // экран-спидометр: стоит НА накладке, виден над дугой руля
  const screenCv=document.createElement('canvas'); screenCv.width=256; screenCv.height=112;
  const sctx=screenCv.getContext('2d');
  const stex=new THREE.CanvasTexture(screenCv);
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(0.28,0.13),
    new THREE.MeshBasicMaterial({map:stex,toneMapped:false}));
  screen.position.set(0.6,1.19,-0.3); screen.rotation.y=-Math.PI/2;   // стоит НА острове, ~11° ниже глаз
  g.add(screen); g.userData.sctx=sctx; g.userData.stex=stex;
  // руль: центр 0.94 — верх дуги 1.137 над накладкой, низ 0.74 уходит за полку
  // x=0.42: руль ЦЕЛИКОМ ЗА островом приборки (остров с x=0.46) — раньше дуга
  // (x до 0.526, верх y 1.196) уходила внутрь плиты острова (y 1.10..1.16):
  // «руль втыкается в салон» (фидбек). Водитель СЛЕВА (при курсе +X право=+Z).
  const pivot=new THREE.Object3D(); pivot.position.set(0.42,1.0,-0.35);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(0.17,0.026,10,22),darker); rim.rotation.y=Math.PI/2; pivot.add(rim);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.05,10),darker); hub.rotation.z=Math.PI/2; pivot.add(hub);
  const logo=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.052,10),accent); logo.rotation.z=Math.PI/2; pivot.add(logo);
  for(const ang of [0,2.094,4.19]){ const sp=new THREE.Mesh(new THREE.BoxGeometry(0.022,0.3,0.022),darker);
    sp.rotation.x=ang; pivot.add(sp); }
  g.add(pivot); g.userData.pivot=pivot;
  // зеркало заднего вида
  box(0.04,0.07,0.3,0.9,1.43,0,darker);
  // сиденья/консоль — ниже линии кузова, из кресла не видны (вывешиваются только в FP)
  const seat=new THREE.MeshStandardMaterial({color:0x232830,roughness:0.75});
  for(const sz of [0.35,-0.35]){
    const s1=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.16,0.5),seat); s1.position.set(-0.25,0.82,sz); g.add(s1);
    const s2=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.62,0.48),seat); s2.position.set(-0.5,1.12,sz); g.add(s2);
  }
  const cons=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.3,0.24),darker); cons.position.set(-0.12,0.78,0); g.add(cons);
  return g;
})();   // смерть игрока: таймер падения на бок (как у педов), -1 = жив
function nearestCar(px,pz,maxD,py){
  let best=null,bd=maxD*maxD;
  for(const c of cars){
    if(c.dead||raceHideCar(c)) continue;
    if(py!==undefined&&Math.abs((c.g.position.y||0)-py)>3) continue;   // ФБ14-13: тач ниже/выше на 3 м — не твоя
    const dx=c.g.position.x-px, dz=c.g.position.z-pz, d2=dx*dx+dz*dz;
    if(d2<bd){bd=d2;best=c;}
  }
  return best;
}
let jetpack=false, invertY=false;

// head/tail glow points (updated each frame)
const headGlowPos=new Float32Array((NCARS+64)*2*3), tailGlowPos=new Float32Array((NCARS+64)*2*3); // Аудит-15/запас-огней: +40 -> +64 — восполнение добавляет в cars.length +1 на сбитую коп-машину (остов + новенький), при малом запасе огни старших машин выпадают (урок этого комментария). Запас: копы, шоу-кар, байки, стартер, миссионная, инкассатор, своя тачка, гонщики (аудит: +6 после байков не хватало — огни старших машин выпадали)
const headGlowG=new THREE.BufferGeometry(); headGlowG.setAttribute('position',new THREE.BufferAttribute(headGlowPos,3));
const tailGlowG=new THREE.BufferGeometry(); tailGlowG.setAttribute('position',new THREE.BufferAttribute(tailGlowPos,3));
const headGlowP=new THREE.Points(headGlowG,headGlowMat); const tailGlowP=new THREE.Points(tailGlowG,tailGlowMat);
scene.add(headGlowP,tailGlowP);

// parked cars (merged per color); каждую можно взорвать — меш пересобирается
// без неё, а на месте остаётся обгорелый остов
const parkedCars=[];
const parkedMeshes={body:[],detail:{}};
var smallTargetsReady=false; // после первого scene.traverse можно пушить в smallTargets
const parkedDetailMats=[['tires',wheelMat],['glass',carGlassMat],['tail',tailMat2],['head',headMat2],['plate',plateMat],['disks',archMat]];   // KITBACK: стёкла модельных кузовов — carGlassMat; trim у процедурных кузовов больше нет   // ФБ50-4: + фары и рамка номера parked   // ФБ51: + заглушки арок — создавались, но в merged не попадали (просветы арок у parked)
function rebuildParkedMeshesNow(){   // ФБ52b: ядро пересборки — только через flush (см. флаг ниже)
  for(let c=0;c<CAR_COLORS.length;c++){
    const geos=[];
    for(const r of parkedCars) if(!r.dead&&!r.unmerged&&r.colorIdx===c) geos.push(...r.body);
    const old=parkedMeshes.body[c];
    if(old){
      scene.remove(old); old.geometry.dispose();
      if(smallTargetsReady){ const si=smallTargets.indexOf(old); if(si>=0) smallTargets.splice(si,1);
        // крупные меши (>1500v) живут в bigMeshes — без этого сплайса оставались бы призраками
        const bi=bigMeshes.indexOf(old); if(bi>=0) bigMeshes.splice(bi,1); }
      parkedMeshes.body[c]=null;
    }
    if(geos.length){
      const m=new THREE.Mesh(mergeGeos(geos),carBodyMats[c]);
      m.castShadow=true; m.receiveShadow=true; scene.add(m);
      if(smallTargetsReady) smallTargets.push(m);
      parkedMeshes.body[c]=m;
    }
  }
  for(const [key,mat] of parkedDetailMats){
    const geos=[];
    for(const r of parkedCars) if(!r.dead&&!r.unmerged) geos.push(...r[key]);
    const old=parkedMeshes.detail[key];
    if(old){
      scene.remove(old); old.geometry.dispose();
      if(smallTargetsReady){ const si=smallTargets.indexOf(old); if(si>=0) smallTargets.splice(si,1);
        const bi=bigMeshes.indexOf(old); if(bi>=0) bigMeshes.splice(bi,1); }   // те же призрак-сплайсы
    }
    if(geos.length){
      const m=new THREE.Mesh(mergeGeos(geos),mat); scene.add(m);
      if(smallTargetsReady) smallTargets.push(m);
      parkedMeshes.detail[key]=m;
    }
  }
}
// ФБ52b (workflow «Оптимизация FPS»): каждый выбой/честная посадка/взрыв паркованной
// пересобирал ВСЮ парковку (15 полных сканов + merge ~1000 геометрий + загрузка 15 мешей).
// Лавина (цепной взрыв = 2 пересборки синхронно; несколько parkedDyne в одном кадре)
// складывается в ОДНУ на кадр: вызовы raise флаг, frame() вызывает flush перед рендером.
let _parkDirty=false;
function rebuildParkedMeshes(){ _parkDirty=true; }   // объявление-хелпер поднимается hoisting'ом — ранние вызовы генерации валидны
function flushParkedMeshes(){ if(_parkDirty){ _parkDirty=false; rebuildParkedMeshesNow(); } }
function destroyParkedCar(rec){
  if(rec.dead) return;
  rec.dead=true;
  // остов лежит вдоль машины: машины припаркованы вдоль x (rotY 0 или PI),
  // поэтому габариты 4.4x0.8x1.9, а не наоборот
  const wreck=new THREE.Mesh(mkBox(4.4,0.8,1.9,rec.x,0.45,rec.z,1,1,false),charredMat);
  wreck.castShadow=true; scene.add(wreck);
  if(smallTargetsReady) smallTargets.push(wreck);
  rebuildParkedMeshes();
}
(function(){
  function addParked(x,z,rotY,truck){
    const M=CAR_MODELS[carModelKey(truck,false)];   // KITBACK: кузов кита, merged по цветам
    const rec={colorIdx:RI(0,CAR_COLORS.length-1), x, z, dead:false, truck:!!truck, rotY,
               body:[], tires:[], disks:[], glass:[], tail:[], head:[], plate:[]};   // ФБ50-4: оптика/рамка номера parked — раньше НЕ клались (дырки в кузове)
    function place(src,arr){ const gg=src.clone(); gg.rotateY(rotY); gg.translate(x,0,z); arr.push(gg); }
    place(M.geo, rec.body);
    if(M.glassGEO) place(M.glassGEO, rec.glass);
    if(M.lrGEO) place(M.lrGEO, rec.tail);
    if(M.lfGEO) place(M.lfGEO, rec.head);   // ФБ50-4: фары parked — ячейки LightF отсутствовали = дырки в оболочке кузова
    if(M.plateGEO) place(M.plateGEO, rec.plate);   // ФБ50-4: рамка номера (ФБ48-10) тоже отсутствовала — дырка на носу
    // FB41-1: колёса — kit-гео clone: rotateY(π/2+rotY) (толщина кита X -> в игру Z
    // с разворотом на курс), скейл вектором кузова FB41-1b; диски-заглушки третьим массивом
    const cy=Math.cos(rotY), sy=Math.sin(rotY);
    const wg0=wheelGeo(M.wheel||'wheelCar');
    const sc=M.sc||[1,1,1];   // FB41-1b: вектор кузова класса
    wheelTrack(M);   // FB46-1: колея от кромки крыла — общий хелпер с carWheelsFrom
    const hw=M.hw;
    for(const p of M.wp){
      // ФБ48-1: КРУГЛОЕ колесо единым масштабом (вровень с парковочными «живых»
      // машин), ЛЕВЫЕ флип (наружу), диск = полный эллипс арки глубоко
      const t=wg0.clone(); const wsK=wheelScale(M,p);
      t.scale(wsK,wsK,wsK);
      t.rotateY((p[2]>0?Math.PI/2:-Math.PI/2)+rotY);
      const pz=(p[2]>0?1:-1)*(Math.max(M.fw,Math.abs(p[2]))-hw);   // FB46-1: вровень с крылом
      t.translate(x+p[0]*cy+pz*sy, p[1]*WHEEL_R, z-p[0]*sy+pz*cy); rec.tires.push(t);
      const d=wheelDiscGeo.clone();
      d.scale(AR*sc[0]*0.98,AR*sc[1]*0.98,1); d.rotateY((p[2]>0?0:Math.PI)+rotY);
      const dz=(p[2]>0?-0.28:0.28);   // FB42-2: глубоко за колесом
      d.translate(x+p[0]*cy+pz*sy+dz*sy, p[1]*WHEEL_R+0.02, z-p[0]*sy+pz*cy+dz*cy);
      rec.disks.push(d);
    }
    // FB42-4/45: парковка — та же двухсегментная планка в merged tail
    if(!M.lrGEO){
      const sg1=mkBox(0.08,0.756,M.W*0.78,-1.903,0.578,0); sg1.rotateZ(0.399+Math.PI/2);
      sg1.rotateY(rotY); sg1.translate(x,0,z); rec.tail.push(sg1);
      const sg2=mkBox(0.08,0.355,M.W*0.6,-1.473,0.868,0); sg2.rotateZ(0.451+Math.PI/2);
      sg2.rotateY(rotY); sg2.translate(x,0,z); rec.tail.push(sg2);
      for(const pt of [[-1.721,0.656],[-2.085,0.502]]) for(const s of [-1,1]){
        const lb=mkBox(0.1,0.34,0.16,pt[0],pt[1],s*(M.W*0.5-0.34));
        lb.rotateZ(0.399+Math.PI/2); lb.rotateY(rotY); lb.translate(x,0,z); rec.tail.push(lb); }
    }
    const hx=truck?3.4:2.3;
    rec.col={x0:x-hx,z0:z-1.0,x1:x+hx,z1:z+1.0,h:1.6};
    colliderRects.push(rec.col);
    parkedCars.push(rec);
  }
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
    if(biomeOf(i,j)) continue;   // в природе (песок/поля/лес) машин не паркуют
    if(isRiverBlock(i,j)) continue;   // шаг 2b: вдоль среза реки не паркуемся (борта склеиваются с торцевыми стенами и перилами)
    const bx0=i*P+ROAD/2, bz0=j*P+ROAD/2, bx1=bx0+BLK, bz1=bz0+BLK;
    // park along horizontal road edges — вплотную к тротуару
    for(const zEdge of [bz0-1.0, bz1+1.0]){
      // раньше машин было слишком много — они мешали ехать и проходить; плотность срезана
      for(let x=bx0+5.5; x<bx1-6.5; x+=6.6){
        if(Math.random()<0.10){
          const truck=Math.random()<0.2, px=x+R(-1,1), hx=truck?3.4:2.3;
          // Шаг 2a: диагональный бульвар — в его полосу не паркуемся (обе полосы должны быть
          // сквозными для игрока; проба map_2a прогоняет машину на всю длину)
          if(bulvRectHit(px-hx,zEdge-1.0,px+hx,zEdge+1.0,0)) continue;
          addParked(px, zEdge, CH([0,Math.PI]), truck);
          // rotate car 90°? cars drive along x, parked facing along road: rotY 0 or PI only
        }
      }
    }
  }
  rebuildParkedMeshes();
})();

// Бронь места витринного шоу-кара (228,214.2): он стоит на той же бровке, где
// случайные парковки (10% вероятность) — сев в него нельзя мгновенно выбивать
// соседнюю машину. Убираем припаркованных, залезших в его слот.
for(const r of parkedCars){
  if(!r.dead && Math.abs(r.x-228)<5.5 && Math.abs(r.z-214.2)<2.2){ r.dead=true; r.col.open=true; }
}
rebuildParkedMeshes();

// Салатовая «спорт» у входа Mindbox — угоняемая витрина: полноценный объект
// cars (флаг showcar): трафик её не подхватывает, но сесть и уехать можно.
// Kawasaki Lime Green — кислотный жёлто-зелёный, чуть светящийся ночью.
const showCar=(function(){
  const M=CAR_MODELS.hatchback_sports;   // KITBACK: силуэт кита hatchback_sports
  const g=new THREE.Group();
  const limeMat=useCarEnv(new THREE.MeshStandardMaterial({color:0x73C90F,roughness:0.14,metalness:0.8,emissive:0x23400a,emissiveIntensity:0.28,normalMap:grungeNrm,normalScale:new THREE.Vector2(0.3,0.3)}),1.1);   // KITBACK: личный limeMat НО с атласом+нормалью (жалоба «на шоу-каре текстур нет»)   // FB45-livery: БЕЗ атласа — чистый цвет краски (ливрея кита = «блямба» на личных машинах)
  limeMat.userData.bodyFlag=true;   // СТО: кузов для перекраски (материал у шоу-кара личный, не из пула)
  carModelAdd(M,g,limeMat);
  const wheels=(WHEELS_PROC?procWheelsFrom:carWheelsFrom)(M,g);
  // ФБ49-2: КОНУСОВ У МАШИНЫ ИГРОКА БОЛЬШЕ НЕТ (фидбек «убери конусы у машины
  // игрока. Только нормальный свет»): аддитивные beam-меши убраны — свет только
  // реальным SpotLight (headLights[0], форс в 14_main) + эмиссия оптики. Эмбиентные
  // beam-конусы остались у трафика/копов (ночной гейт beamOn, 14_main).
  const {bg,doorL,doorR}=tuneCarBody(g,-0.425,limeMat,M.side+0.03);
  const X=228, Z=214.2;                    // у бордюра напротив входа (дорога 201–215)
  g.position.set(X,0,Z); g.rotation.y=0;   // мордой на +X
  scene.add(g);
  const c={g,L:M.L,wheels,wheelsM:M,bodyG:bg,doorL,doorR,horiz:true,line:Z,lane:0,dirIdx:1,spd:0,spd0:0,t:X,truck:false,player:true,showcar:true,hitRy:0,hitHl:M.L*0.5+0.3};
  cars.push(c);
  // ФБ53f: состояние фар привязано к МАШИНЕ — оптика шоукара получает свой ламповый
  // материал (headMat2 общий с трафиком: погасить одну машину без остальных нельзя);
  // гейт эмиссии и хед-свечек — в цикле свечек js/14 (playerLightsOn в машине,
  // car.lightsOn на брошенной).
  c.lampMat=headMat2.clone();
  c.lampMat.userData.tilePatched=false;   // ФБ95-6: клон копирует флаг, но не сам патч onBeforeCompile — наследованный tilePatched=true рисовал линзу фар ЧЁРНОЙ в tile-пассе (идиома 05:1158/04:4047); 15_tilelight перепатчит со следующего кадра
  g.traverse(o=>{ if(o.isMesh&&o.material===headMat2) o.material=c.lampMat; });
  return c;
})();

// Купе СТО: полноценный объект cars (showcar:true — трафик не подхватывает).
// Покупка — обмен с доплатой (stoCoupe); Ctrl+L при garage.coupe восстанавливает его в боксе.
const coupeMat=useCarEnv(new THREE.MeshPhysicalMaterial({color:0x2fd8c8,roughness:0.14,metalness:0.8,clearcoat:1,clearcoatRoughness:0.08,normalMap:grungeNrm,normalScale:new THREE.Vector2(0.3,0.3)}),1.1);   // KITBACK: атлас кита под лаком   // ЛАК (фидбек «только на нашу машину, которая спортивная»): спорт-купе СТО — единственная машина с clearcoat   // FB45-livery2: БЕЗ атласа — чистый бирюзовый лак
coupeMat.userData.bodyFlag=true;   // СТО: кузов для перекраски
function makeCoupeCar(){
  const M=CAR_MODELS.sedan_sports;   // KITBACK: силуэт кита sedan_sports
  const g=new THREE.Group();
  carModelAdd(M,g,coupeMat);
  // ФБ49-2: КОНУСОВ У МАШИНЫ ИГРОКА БОЛЬШЕ НЕТ (фидбек «убери конусы у машины
  // игрока. Только нормальный свет»): аддитивные beam-меши убраны — свет только
  // реальным SpotLight (headLights[0], форс в 14_main) + эмиссия оптики. Эмбиентные
  // beam-конусы остались у трафика/копов (ночной гейт beamOn, 14_main).
  const {bg,doorL,doorR}=tuneCarBody(g,-0.45,coupeMat,M.side+0.03);
  const wheels=(WHEELS_PROC?procWheelsFrom:carWheelsFrom)(M,g);
  const X=180.6, Z=182.4;                 // второй слот в боксе СТО (шоу-кар — у Mindbox)
  g.position.set(X,0,Z); g.rotation.y=0;
  scene.add(g);
  const c={g,L:M.L,wheels,wheelsM:M,bodyG:bg,doorL,doorR,horiz:true,line:Z,lane:0,dirIdx:1,spd:0,spd0:0,t:X,truck:false,
           player:true,showcar:true,sport:true,hitRy:0,hitHl:M.L*0.5+0.3,carHp:100,
           lightsOn:false};   // ФБ64: фары ВЫКЛ по умолчанию — never-driven lightsOn=undefined давал _lon=true (js/14:1183): emissive 2.0 + свечки + headCand + виртуальные = «яркое как лампа» в тёмном боксе
  cars.push(c);
  carIdxRegister(c);   // купе СТО покупают/восстанавливают после загрузки
  c.lampMat=headMat2.clone();   // ФБ53f: как у шоукара — свой ламповый материал под гейт lightsOn
  c.lampMat.userData.tilePatched=false;   // ФБ95-6: клон копирует флаг, но не сам патч onBeforeCompile — наследованный tilePatched=true рисовал линзу фар ЧЁРНОЙ в tile-пассе (идиома 05:1158/04:4047); 15_tilelight перепатчит со следующего кадра
  g.traverse(o=>{ if(o.isMesh&&o.material===headMat2) o.material=c.lampMat; });
  return c;
}

// ---------- ТРАМПЛИНЫ ----------
// Клин-призма (разгон вдоль локального +x). Коллизий НЕТ: кузов ползёт по склону
// скриптово (RAMPS-подход в vehStep), с кромки — баллистический полёт. Пешеход
// проходит сквозь клин — трамплин «для машин». Бонус за дальность при посадке.
function rampGeo(len,h,w){
  const hw=w/2, P=[];
  const tri=(a,b,c)=>{P.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]);};
  const A=[0,0,-hw],B=[0,0,hw],C=[len,h,hw],D=[len,h,-hw],E=[len,0,-hw],F=[len,0,hw];
  tri(A,B,C); tri(A,C,D);   // склон
  tri(E,F,C); tri(E,C,D);   // задняя стенка
  tri(A,E,D); tri(B,C,F);   // боковины
  tri(A,B,F); tri(A,F,E);   // низ
  const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P),3));
  return g;
}
const RAMPS=(function(){
  // {x,z} — низ склона; a — yaw запуска (forward=(sin a,cos a)); y0 — платформа или асфальт
  const list=[
    {x:588,z:152,a:Math.PI,   len:11,h:2.6,w:7},   // пустыня у шоссе: в разгон по песку на север
    {x:566,z:250,a:Math.PI/2, len:10,h:2.3,w:7},   // шоссе x=572: на восток, в пустоту
    {x:240,z:632,a:0,         len:10,h:2.3,w:7},   // поля: через пшеницу на юг (сдвинут от фермы: дом (4,12) на x 221-234)
    {x:560,z:604,a:Math.PI,   len:10,h:2.3,w:7},   // лес: поляна, под кроны на север
    // КАНЬОН (шаг 3a): три трамплина вдоль коридора S1..S4 — на юг (по ходу заезда
    // с дороги z=208); базы в кварталах -> y0=PLAT_H автоматически; зоны подхода и
    // посадки закрыты inRampClear (три прямоугольника добавлены в RAMP_CLEAR, 02_map)
    {x:599,z:221,a:0,         len:8, h:2.2,w:6},   // S1: первый прыжок вдоль коридора
    {x:598,z:344,a:0,         len:8, h:2.2,w:6},   // S3: второй прыжок (посадка в S4/на грунтовку z=364)
    {x:603,z:376,a:0,         len:9, h:2.4,w:7},   // S4: вылет через южный выезд на дорогу z=416
    // РАЗРУШЕННЫЙ МОСТ на шоссе x=572 у северного перевала (край карты закрыт
    // «по-настоящему»: за проломом сеть кончается). Подъезды — клинья без
    // трамплина (noLaunch), палубы — невидимые полки h=0 (ghost): у торца
    // «запуск» с h=0 даёт честное падение в пролом, а не прыжок. Плиты палуб,
    // опоры, обрушенный пролёт и барьеры рисует 02_map.
    {x:572,z:34, a:Math.PI, len:12,h:5.6,w:12,noLaunch:true},                  // южный подъезд: насыть-рампа
    {x:572,z:22, a:Math.PI, len:32,h:0,  y0:5.6,w:12,ghost:true,trim:false},   // южная палуба: северный торец — в пролом
    {x:572,z:-46,a:0,       len:12,h:0,  y0:5.6,w:12,ghost:true,trim:false},   // северный останец: южный торец — в пролом
    {x:572,z:-58,a:0,       len:12,h:5.6,w:12,noLaunch:true},                  // северный подъезд (за кромкой)
  ];
  const slope=(x)=>Math.atan2(x.h,x.len);
  for(const rp of list){
    rp.fx=Math.sin(rp.a); rp.fz=Math.cos(rp.a);
    const gi=Math.floor(rp.x/P), gj=Math.floor(rp.z/P);
    const gx0=gi*P+ROAD/2, gz0=gj*P+ROAD/2;
    if(rp.y0===undefined) rp.y0=(rp.x>gx0&&rp.x<gx0+BLK&&rp.z>gz0&&rp.z<gz0+BLK)?PLAT_H:0.02;  // платформа квартала или асфальт (мост задаёт свой y0)
    if(!rp.ghost){   // палубы моста — только физика: их рисует плита с толщиной (02_map)
      const g=rampGeo(rp.len,rp.h,rp.w); g.rotateY(rp.a-Math.PI/2); g.translate(rp.x,rp.y0,rp.z);   // локальный +x склона → forward=(sin a,cos a)
      rampBucket.push(g);
    }
    // жёлтые кромки по краям склона (angle = наклон склона); у моста их нет — это не трамплин
    if(rp.trim!==false){
    const ang=Math.atan2(rp.h,rp.len);
    for(const sz of [-1,1]){
      const st=new THREE.BoxGeometry(rp.len/Math.cos(ang),0.06,0.14);
      st.rotateZ(ang); st.rotateY(rp.a-Math.PI/2);
      // центр склона: половина вдоль forward, половина высоты
      const cx=rp.x+rp.fx*rp.len/2, cz=rp.z+rp.fz*rp.len/2;
      st.translate(cx+rp.fz*(rp.w/2-0.15)*sz, rp.y0+rp.h/2, cz-rp.fx*(rp.w/2-0.15)*sz);
      rampStripBucket.push(st);
    }
    }
  }
  return list;
})();

// слияние трамплинов здесь: RAMPS-IIFE выше уже наполнила бакеты (addMerged в
// секции материалов исполнялся РАНЬШЕ — бакеты были пусты, клин не строился)
addMerged(rampBucket, new THREE.MeshStandardMaterial({color:0x1c1f24,roughness:0.9,side:THREE.DoubleSide}), true);
addMerged(rampStripBucket, markYMat, false);   // жёлтые кромки склона — общий материал разметки

// насыпи-абутменты разрушенного моста по бокам палуб: под мостом не проехать —
// с боков земляные склоны. rampGeo объявлен ВЫШЕ в этом файле, материал гор —
// в 02_map (грузится раньше). Коллайдеры абутментов — в 02_map, у парапетов.
(function(){
  const ab=[];
  const E=(x,z,w)=>{ const g=rampGeo(6,5.6,w); g.rotateY(Math.PI); g.translate(x,0,z); ab.push(g); };
  const W=(x,z,w)=>{ const g=rampGeo(6,5.6,w); g.translate(x,0,z); ab.push(g); };
  E(584,6,32); E(584,-40,12); E(584,28,12);   // восточная сторона
  W(560,6,32); W(560,-40,12); W(560,28,12);   // западная сторона
  addMerged(ab, edgeHillMat, false);
})();

// Песок поверх второстепенных дорог пустыни (фидбек «дорог должно быть меньше»):
// остаются два шоссе — вертикальное x=572 и горизонтальное z=156, всё остальное
// дорожное полотно восточной пустоши уходит под песок. Трафик на линиях 0..NB0,
// так что по песку никто не «едет».
(function(){
  const X0=(NB0+1)*P-7;   // ФБ88: 513 — западная кромка пустынной сети (коридор i=10). Прежняя
  // формула NB0*P+ROAD/2-7 давала 468 — ось КОЛЬЦА: горизонтальные полосы песка встали на
  // восточную половину коридора кольца на всех пересечениях («трава/песок поверх дороги на
  // окраине»);комментарий 513 и был замыслом.
  const cov=[];
  const stripW=(x,z0,z1)=>cov.push(mkBox(14,0.06,z1-z0,x,0.03,(z0+z1)/2,1,1,false));     // вертикальное полотно
  const stripH=(z,x0,x1)=>cov.push(mkBox(x1-x0,0.06,14,(x0+x1)/2,0.03,z,1,1,false));     // горизонтальное
  for(let i=NB0+1;i<=N;i++){
    if(i===11) continue;                       // шоссе x=572 — асфальт
    stripW(i*P, MINZ-18, 156-7);               // до перекрёстка с шоссе z=156
    stripW(i*P, 156+7, NB0*P+7);               // после него, до леса
  }
  for(let j=0;j<=NB0;j++){
    if(j===3) continue;                        // шоссе z=156 — асфальт
    stripH(j*P, X0, 11*P-7);                   // западнее шоссе
    stripH(j*P, 11*P+7, MAXX+18);              // восточнее, до края карты
  }
  addMerged(cov, sandMat, false);
  // ГРУНТОВЫЕ ДОРОГИ полей и леса (фидбек «разнообразь дороги вне сити»):
  // асфальтовая сетка на всю карту выглядела городской. Тракт 12.8 м — кромки
  // старого асфальта видны по бокам (дорога «пережила» своё покрытие).
  // Асфальт остаётся: кольцо x=468/z=468, графская дорога z=520 (запад, поля),
  // шоссе x=572 (вся карта).
  const dirtF=new THREE.MeshStandardMaterial({color:0x8a6f4d,roughness:1});   // полевой грунт
  const dirtL=new THREE.MeshStandardMaterial({color:0x5d4a33,roughness:1});   // лесной (темнее)
  const DW=12.8;
  const covF=[],covL=[];
  const dW=(x,z0,z1,arr)=>arr.push(mkBox(DW,0.06,z1-z0,x,0.03,(z0+z1)/2,1,1,false));
  const dH=(z,x0,x1,arr)=>arr.push(mkBox(x1-x0,0.06,DW,(x0+x1)/2,0.03,z,1,1,false));
  for(let i=0;i<=8;i++) dW(i*P, NB0*P+7, MAXZ+18, covF);   // поля: вертикальные просёлки (у ферм сетка уместна)
  for(let j=11;j<=N;j++) dH(j*P, MINX-18, NB0*P-7, covF);  // поля: горизонтальные просёлки; z=520 — графская, асфальт
  // ЛЕС: сеткой «квадратами» лес не режут (фидбек). Большинство лесных дорог
  // СТЁРТО лесным грунтом (covL, вровень с лесными плитами 0.16 — лес читается
  // сплошным массивом). Остались: прямое шоссе x=572 и ДВЕ ИЗВИЛИСТЫЕ грунтовки
  // (covW, кромка на 5 мм выше леса — без z-fighting): сегменты 8.5 м с синус-
  // смещением ±3.6 м, каждый повёрнут по локальному тангенсу.
  const eW=(x,z0,z1)=>covL.push(mkBox(16,0.16,z1-z0,x,0.08,(z0+z1)/2,1,1,false));    // стирание 16 м: пик синуса дороги 3.6+4.5=8.1 > 7 — иначе асфальт выглядывал
  const eH=(z,x0,x1)=>covL.push(mkBox(x1-x0,0.16,16,(x0+x1)/2,0.08,z,1,1,false));
  for(let i=10;i<=13;i++){ if(i!==11) eW(i*P, NB0*P+7, MAXZ+18); }   // стереть: x=520,624,676
  for(let j=10;j<=13;j++) eH(j*P, NB0*P+7, MAXX+18);                 // стереть: z=520,572,624,676
  const covW=[];
  const WIND=(base,a0,a1,horiz,ph)=>{
    const A=3.6,F=0.058,STEPS=Math.ceil((a1-a0)/8);
    for(let k=0;k<STEPS;k++){
      const m0=a0+k*8,m1=m0+8,mc=(m0+m1)/2;
      const o0=base+A*Math.sin(m0*F+ph),o1=base+A*Math.sin(m1*F+ph),oc=base+A*Math.sin(mc*F+ph);
      const g=new THREE.BoxGeometry(horiz?8.6:9,0.17,horiz?9:8.6);
      g.rotateY(horiz? -Math.atan2(o1-o0,8) : Math.atan2(o1-o0,8));
      g.translate(horiz?mc:oc,0.08,horiz?oc:mc);
      covW.push(g);
    }
  };
  WIND(520, NB0*P+7, MAXZ+18, false, 0.8);   // извилистая вдоль леса (x≈520)
  WIND(520, NB0*P+7, MAXX+18, true, 2.1);    // поперёк (z≈520, лесной отрезок)
  WIND(624, NB0*P+7, MAXX+18, true, 4.2);    // вторая поперечная (z≈624)
  addMerged(covF, dirtF, false);
  addMerged(covL, forestFloorMat, false);    // стирание — материал лесных плит
  addMerged(covW, dirtL, false);
})();

// ---------- выбивание припаркованных машин ----------
// Паркованные слиты в merged-меши и коллайдеры — «стены». Чтобы авария с ними
// была живой, как с трафиком: при контакте машина ВРЕМЕННО вынимается из
// merged-меша (rec.unmerged), становится динамическим объектом cars и уходит
// в knock-полёт обычным vehStep; приземлившись — переставляет свои геометрии
// и коллайдер на новое место и вмердживается обратно. one-off rebuilds при ударе,
// в горячем цикле — только дистанционные проверки.
function knockParked(rec,dx,dz,J){ // dx,dz — направление удара «от игрока к паркованной»
  const g=new THREE.Group();
  // KITBACK8: схема rec модельного паркованного кузова (addParked): body/
  // glass/tail/tires/rims; cabin/trim от процедурных кузовов больше нет —
  // rec.cabin=undefined кидал TypeError на geos.length (фолбэк johnny)
  const parts=[[rec.body,carBodyMats[rec.colorIdx],true],[rec.glass,carGlassMat,false],[rec.tail,tailMat2,false],[rec.tires,wheelKitMat,true],[rec.disks,archMat,false],[rec.head,headMat2,false],[rec.plate,plateMat,false]]   // ФБ53-4: 3-й элемент — castShadow (кузов/шины легитимно, остальное в силуэте);   // ФБ50-4: выбитая parked возит фары и рамку с собой
  for(const [geos,mat,cs] of parts){   // ФБ53-4
    if(!geos.length) continue;
    // центр группы = центр машины; ориентацию «вокруг своей оси» снимает сам
    // rotation группы (=rec.rotY), поэтому локально геометрию разворачиваем обратно
    const merged=mergeGeos(geos.map(gg=>gg.clone().translate(-rec.x,0,-rec.z).rotateY(-(rec.rotY||0))));
    merged.userData.modelBody=true;   // кузов — китовая модель (один меш без vertex-групп): капот-задир/висящий бампер отключены, как у модельных машин
    const m=new THREE.Mesh(merged,mat); m.castShadow=!!cs; g.add(m);   // ФБ53-4: только кузов/шины
  }
  g.position.set(rec.x,0,rec.z); g.rotation.order='YXZ'; scene.add(g);
  rec.unmerged=true; rec.col.open=true;                 // выпала из меша; коллайдер не мешает полёту
  rebuildParkedMeshes();
  const {bg:kb,doorL:kdl,doorR:kdr}=tuneCarBody(g,rec.truck?1.275:-0.425,carBodyMats[rec.colorIdx]);
  const c={g,L:rec.truck?6.6:4.5,wheels:[],bodyG:kb,doorL:kdl,doorR:kdr,player:false,parkedDyne:true,rec,knockT:1.7,yv:(rec.rotY||0)+Math.PI/2};
  const vo=CL(J,4,15);
  c.vx=dx*vo; c.vz=dz*vo; c.vf=vo; c.vl=0; c.steer=0;
  c.spinK=CL((dx*Math.cos(c.yv)-dz*Math.sin(c.yv))*1.5,-3,3); // удар не по центру — вырванную машину закручивает
  // сигнализация: воет 2.6 с, над кузовом мигает красный «прожектор» (спрайт,
  // не свет — число источников не растёт), район пугается
  c.alarmT=2.6; alarmSound(); panicAt(rec.x,rec.z,18,'alarm');
  const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff4055,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.9}));
  spr.scale.setScalar(1.5); spr.position.y=1.7; g.add(spr); c.alarmSpr=spr;
  cars.push(c);
  carIdxRegister(c);   // выбитая паркованная — мишень пуль, пока летит
}
function parkLand(c){
  const i=cars.indexOf(c); if(i>=0) carsRemoveStable(i);   // без сдвига carIdx остальных
  const rec=c.rec;
  const dyaw=c.g.rotation.y-(rec.rotY||0);
  // Честная посадка: машина остаётся там, куда прилетела (раньше снап в
  // «ближайший слот» выглядел как телепорт обратно на парковку). Единственное
  // ограничение — не бросать её посреди полосы: кинематический трафик не
  // проверяет коллайдеры и ехал бы сквозь неё. Упала близко к оси дороги —
  // сдвигаем на обочинную ленту (±5.6 от оси j*P); вдоль дороги не трогаем.
  let lz=rec.z+(c.g.position.z-rec.z), lx=rec.x+(c.g.position.x-rec.x);
  let jP=0,bestC=1e9;
  for(let j=0;j<=N;j++){ const d=Math.abs(lz-j*P); if(d<bestC){bestC=d;jP=j*P;} }
  // FB79-3: не снапить в ±5.6 вслепую — пробуем оба знака через carFreeAt (идиома vehStep ~1953):
  // при занятости обоих знаков оставляем исходную lz (лучше, чем вогнать машину в parked-коллайдер)
  if(Math.abs(lz-jP)<4.6){
    const sgn=lz>=jP?1:-1;
    if(carFreeAt(lx,jP+sgn*5.6,c.yv,c.L,rec.truck,0,c.y||0)) lz=jP+sgn*5.6;
    else if(carFreeAt(lx,jP-sgn*5.6,c.yv,c.L,rec.truck,0,c.y||0)) lz=jP-sgn*5.6;
  }
  lx=CL(lx,MINX+3,MAXX-3); lz=CL(lz,MINZ+3,MAXZ-3);
  for(const key of ['body','glass','tail','tires','head','plate','disks'])   // KITBACK8: схема rec китового кузова   // ФБ50-4: при честной посадке переставляются и оптика/рамка   // ФБ51: + disks — иначе оставались на старом месте и при повторном выбивании уезжали на величину перелёта (оторванные «арки»)
    for(const gg of rec[key]){ // геометрии в мире переставляем: старый центр → поворот → новый центр
      gg.translate(-rec.x,0,-rec.z); gg.rotateY(dyaw); gg.translate(lx,0,lz);
    }
  rec.rotY=(rec.rotY||0)+dyaw; rec.x=lx; rec.z=lz;
  // AABB коллайдера из фактического угла стоянки (maшина может встать боком)
  const halfL=rec.truck?3.4:2.3, halfW=1.0;
  const cs=Math.abs(Math.cos(rec.rotY)), sn=Math.abs(Math.sin(rec.rotY));
  const hx=cs*halfL+sn*halfW, hz=sn*halfL+cs*halfW;
  rec.col.x0=rec.x-hx; rec.col.z0=rec.z-hz; rec.col.x1=rec.x+hx; rec.col.z1=rec.z+hz; rec.col.open=false;
  colInvalidate();   // коллайдер переставлен НА МЕСТЕ: ячейки пространственного хеша устаревают — нужна перестройка (аудит-3)
  rec.unmerged=false;
  if(c.alarmSpr){ c.alarmSpr.material.dispose(); c.alarmSpr=null; }   // сигнализация смолкла вместе с посадкой
  c.alarmT=0;
  carTargetsDrop(c.g);   // мешы выбранной паркованной — прочь из списка луча
  c.g.traverse(o=>{ if(o.isMesh&&o.material===beamMat){ const bi=allBeams.indexOf(o); if(bi>=0) allBeams.splice(bi,1); } });   // beam-меши — из реестра allBeams (инвариант roadblockDespawn)
  scene.remove(c.g); c.g.traverse(o=>{ if(o.isMesh&&o.geometry&&!CAR_SHARED_GEO.has(o.geometry)) o.geometry.dispose(); });   // общие геометрии (двери и пр.) — не диспозим: пул всех машин (аудит-3)
  rebuildParkedMeshes();
}

// ---------- выбивание фонарных столбов ----------
// Столбы стоят, влитые в 3 merged-бакета (экономия draw calls). При ударе столб
// вынимается из бакетов (one-off пересборка 3 мешей), собирается в Group и
// ложится на землю вокруг основания в направлении удара — анимацией ~1.3 с
// (физика не нужна: жёсткий столб, один удар, потом лежит). Сбитый фонарь
// гасит свою glow-точку, своё пятно на асфальте и выпадает из поиска
// «40 ближайших». Коллайдер снимается — по лежащему столбу можно ехать.
const fallingLamps=[];
function rebuildLampMeshes(){
  for(const [buck,mat,sh,which] of [[lampPoleBucket,poleMat,true,0],[lampTrimBucket,lampTrimMat,false,1],[lampGlassBucket,lampGlassMat,false,2]]){
    const old=which===0?lampPoleMesh:(which===1?lampTrimMesh:lampGlassMesh);
    if(old){ scene.remove(old); old.geometry.dispose(); }
    const m=addMerged(buck,mat,sh,false,true);   // ПЕРФ-P1: noStatic — результат присваивается (перестройка фонарей)
    // Аудит-7/фонари: addMerged (02_map:3450) регистрирует НОВЫЙ меш в window.__reflMax при тех же
    // условиях (radius>6, noReg=false), а ссылка на СТАРЫЙ остаётся в реестре навсегда — с каждым
    // сбитым/восстановленным фонарем утечка (меши не освобождаются, array растёт на 3 за пересборку).
    // Старую ссылку снимаем по indexOf; новый уже зарегистрирован самим addMerged (условия те же)
    if(old&&window.__reflMax){ const ri=window.__reflMax.indexOf(old); if(ri>=0) window.__reflMax.splice(ri,1); }
    if(which===0) lampPoleMesh=m; else if(which===1) lampTrimMesh=m; else lampGlassMesh=m;
  }
}
function rebuildLampPool(){
  const list=[];
  for(const [k,q] of lampPoolQuads.entries()) if(streetLamps[k]&&!streetLamps[k].dead) list.push(q);
  if(lampPoolMesh){ scene.remove(lampPoolMesh); lampPoolMesh.geometry.dispose(); lampPoolMesh=null; }
  if(list.length){
    const m=new THREE.Mesh(mergeGeos(list),lampPoolMat);
    m.userData.noHit=true; m.receiveShadow=false; scene.add(m); lampPoolMesh=m;
  }
}
function knockLamp(lp,dx,dz){ // dx,dz — «от машины к столбу»: в эту сторону он и падает
  lp.dead=true; lp.col.open=true; lp.regenAt=performance.now()+REGEN_DELAY*1000;
  for(const [buck,geo] of [[lampPoleBucket,lp.geos[0]],[lampTrimBucket,lp.geos[1]],[lampGlassBucket,lp.geos[2]]]){
    const bi=buck.indexOf(geo); if(bi>=0) buck.splice(bi,1);
  }
  rebuildLampMeshes();
  lampGlowArr[lp.glowIdx*3+1]=-100; lampGlowGeo.attributes.position.needsUpdate=true;
  rebuildLampPool();
  const g=new THREE.Group();
  const mats=[poleMat,lampTrimMat,lampGlassMat];
  for(let i=0;i<3;i++){
    const loc=lp.geos[i].clone().translate(-lp.x,-PLAT_H,-lp.z); // локально вокруг основания
    const m=new THREE.Mesh(loc,mats[i]); m.castShadow=(i===0); g.add(m);
  }
  g.position.set(lp.x,PLAT_H,lp.z); g.rotation.order='YXZ'; scene.add(g);
  lp.g=g;
  fallingLamps.push({lp,g,t:0,axis:new THREE.Vector3(-dz,0,dx),hit:false});
}
function updateFallingLamps(dt){
  for(let i=fallingLamps.length-1;i>=0;i--){
    const f=fallingLamps[i]; f.t+=dt;
    if(f.t>=1.35){ f.g.quaternion.setFromAxisAngle(f.axis,Math.PI/2); fallingLamps.splice(i,1); continue; }
    const u=Math.min(f.t/1.05,1);
    let a=(Math.PI/2)*(1-(1-u)*(1-u)*(1-u)); // ease-out: разгон и «упал»
    if(f.t>1.05) a=Math.PI/2+Math.sin((f.t-1.05)*9)*0.09*Math.exp(-(f.t-1.05)*2.5); // отдача при ударе об асфальт
    if(!f.hit&&f.t>0.95){ f.hit=true;
      const d=Math.hypot(f.lp.x-playerState.x,f.lp.z-playerState.z);
      if(d<22){ shake=Math.min(1,shake+0.25); thudSound(0.5); } }
    f.g.quaternion.setFromAxisAngle(f.axis,a);
  }
  // светофоры ложатся с той же анимацией, что и фонари
  for(let i=fallingTLs.length-1;i>=0;i--){
    const f=fallingTLs[i]; f.t+=dt;
    if(f.t>=1.35){ f.g.quaternion.setFromAxisAngle(f.axis,Math.PI/2); fallingTLs.splice(i,1); continue; }
    const u=Math.min(f.t/1.05,1);
    let a=(Math.PI/2)*(1-(1-u)*(1-u)*(1-u));
    if(f.t>1.05) a=Math.PI/2+Math.sin((f.t-1.05)*9)*0.09*Math.exp(-(f.t-1.05)*2.5);
    if(!f.hit&&f.t>0.95){ f.hit=true;
      const d=Math.hypot(f.tl.x-playerState.x,f.tl.z-playerState.z);
      if(d<22){ shake=Math.min(1,shake+0.25); thudSound(0.5); } }
    f.g.quaternion.setFromAxisAngle(f.axis,a);
  }
  // восстановление выбитых столбов через REGEN_DELAY секунд
  const nowP=performance.now();
  for(const lp of streetLamps){ if(lp.dead&&lp.regenAt&&nowP>=lp.regenAt) regenLamp(lp); }
  for(const tl of streetTLs){ if(tl.dead&&tl.regenAt&&nowP>=tl.regenAt) regenTL(tl); }
}

// ---------- выбивание и восстановление столбов ----------
// Сбитый фонарь/светофор через REGEN_DELAY секунд возвращается: геометрия ставится
// в бакеты обратно, меши пересобираются, коллайдер включается, упавшая Group исчезает.
const REGEN_DELAY=60; // сек
function regenLamp(lp){
  lp.dead=false; lp.col.open=false; lp.regenAt=0;
  if(lp.g){ scene.remove(lp.g); lp.g.traverse(o=>{ if(o.isMesh)o.geometry.dispose(); }); lp.g=null; }
  lampPoleBucket.push(lp.geos[0]); lampTrimBucket.push(lp.geos[1]); lampGlassBucket.push(lp.geos[2]);
  rebuildLampMeshes();
  lampGlowArr[lp.glowIdx*3+1]=PLAT_H+7.0; lampGlowGeo.attributes.position.needsUpdate=true;
  rebuildLampPool();
}
const fallingTLs=[];
function rebuildTLMeshes(){
  // Аудит-7/светофоры: та же утечка window.__reflMax, что у фонарей (02_map:3450 регистрирует новые
  // бакеты при radius>6): старые ссылки снимаем по indexOf, новый регистрирует addMerged сам
  const oldDark=tlDarkMesh;
  if(oldDark){ scene.remove(oldDark); oldDark.geometry.dispose(); }
  tlDarkMesh=addMerged(tlDarkBucket,darkTLMat,true,false,true);   // ПЕРФ-P1: noStatic — результат присваивается
  if(oldDark&&window.__reflMax){ const ri=window.__reflMax.indexOf(oldDark); if(ri>=0) window.__reflMax.splice(ri,1); }
  for(let k=0;k<6;k++){
    const old=tlLensMeshes[k]; if(old){ scene.remove(old); old.geometry.dispose(); }
    const m=addMerged(tlLensBuckets[k],tlLensMats[k],false,false,true);   // ПЕРФ-P1: noStatic — результат присваивается
    if(old&&window.__reflMax){ const ri=window.__reflMax.indexOf(old); if(ri>=0) window.__reflMax.splice(ri,1); }
    if(m){ m.visible=tlLensVis[k]; m.castShadow=false; }
    tlLensMeshes[k]=m;
  }
}
function knockTL(tl,dx,dz){ // dx,dz — «от машины к стойке»
  tl.dead=true; tl.col.open=true; tl.regenAt=performance.now()+REGEN_DELAY*1000;
  let bi=tlDarkBucket.indexOf(tl.pole); if(bi>=0)tlDarkBucket.splice(bi,1);
  bi=tlDarkBucket.indexOf(tl.head); if(bi>=0)tlDarkBucket.splice(bi,1);
  for(const [s,buck] of tl.lenses){ const j=buck.indexOf(s); if(j>=0)buck.splice(j,1); }
  rebuildTLMeshes();
  const g=new THREE.Group();
  for(const src of [tl.pole,tl.head]){ const m=new THREE.Mesh(src.clone().translate(-tl.x,0,-tl.z),darkTLMat); m.castShadow=true; g.add(m); }
  for(const [s,buck,mi] of tl.lenses){ const m=new THREE.Mesh(s.clone().translate(-tl.x,0,-tl.z),tlLensMats[mi]); g.add(m); } // лежащий светофор «горит»
  g.position.set(tl.x,0,tl.z); g.rotation.order='YXZ'; scene.add(g);
  tl.g=g;
  fallingTLs.push({tl,g,t:0,axis:new THREE.Vector3(-dz,0,dx),hit:false});
}
function regenTL(tl){
  tl.dead=false; tl.col.open=false; tl.regenAt=0;
  if(tl.g){ scene.remove(tl.g); tl.g.traverse(o=>{ if(o.isMesh)o.geometry.dispose(); }); tl.g=null; }
  tlDarkBucket.push(tl.pole); tlDarkBucket.push(tl.head);
  for(const [s,buck] of tl.lenses) buck.push(s);
  rebuildTLMeshes();
}

// ============================================================
// CAR PHYSICS (аркадная велосипедная модель)
// ============================================================
// Раньше машина ехала ровно вдоль вектора взгляда скалярной скоростью —
// «рельсы»: мгновенные повороты, разворот на месте, ноль инерции. Теперь
// кузов имеет свою-heading (c.yv), а скорость — вектор (c.vx,c.vz): руль —
// только A/D (мышь в машине крутит лишь камеру для обзора/прицела и сама
// догоняет кузов), скорость догоняет кузов через grip: резкий поворот на
// скорости выносит машину наружу (занос), Space — ручник (grip падает).
// ---------- уличная мебель: сбивание, полёт, возврат (п.2) ----------
// Лёгкий предмет машина сносит насквозь (машина почти не теряет ход), он
// летит по скорости удара, скачет и ложится; через REGEN_DELAY встаёт на место.
// Гидрант вместо себя оставляет фонтан. Матрицы инстансов пишутся только у
// летящих/вернувшихся, needsUpdate — раз в кадр по «грязному» типу.
const PROP_FLY=[], PROP_DEAD=[];
function knockProp(pr,dx,dz,rel,vx,vz){   // dx,dz — от машины к предмету
  pr.dead=true; if(pr.col) pr.col.open=true; pr.regenAt=performance.now()+REGEN_DELAY*1000;
  pr.vx=vx*0.7+dx*(2.2+rel*0.25); pr.vz=vz*0.7+dz*(2.2+rel*0.25); pr.vy=3.4+rel*0.5;
  pr.wx=R(-9,9); pr.wz=R(-9,9); pr.rx=0; pr.rz=0;
  PROP_FLY.push(pr); PROP_DEAD.push(pr);
  if(pr.k==='hydrant') hydrantFountain(pr.x,pr.z);
}
// фонтан из сбитого гидранта: до 3 одновременно, группы переиспользуются
const FOUNT={list:[],pool:[]};
(function(){
  const cg=new THREE.CylinderGeometry(0.5,0.09,4.4,7,1,true); cg.translate(0,2.2,0);
  const dg=new THREE.CircleGeometry(2.4,14); dg.rotateX(-Math.PI/2); dg.translate(0,0.03,0);
  FOUNT.geoC=cg; FOUNT.geoD=dg;
  FOUNT.mat=new THREE.MeshBasicMaterial({color:0xa8e4ff,transparent:true,opacity:0.34,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:true,side:THREE.DoubleSide});
  FOUNT.dmat=new THREE.MeshBasicMaterial({color:0x6fb8e0,transparent:true,opacity:0.3,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:true});
  FOUNT.spr=new THREE.SpriteMaterial({map:glowT,color:0xcfeeff,transparent:true,opacity:0.55,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
})();
function hydrantFountain(x,z){
  let f=FOUNT.pool.pop();
  if(!f){ if(FOUNT.list.length>=3) f=FOUNT.list.shift();
    else { const g=new THREE.Group();
      g.add(new THREE.Mesh(FOUNT.geoC,FOUNT.mat)); g.add(new THREE.Mesh(FOUNT.geoD,FOUNT.dmat));
      const sp=new THREE.Sprite(FOUNT.spr); sp.position.y=4.3; sp.scale.setScalar(2.2); g.add(sp);
      scene.add(g); f={g,t:0,ph:0}; } }
  f.t=22; f.ph=R(0,6); f.g.position.set(x,groundY(x,z,PLAT_H+0.5),z); f.g.visible=true; FOUNT.list.push(f);
}
function updateFountains(dt,now){
  for(let i=FOUNT.list.length-1;i>=0;i--){ const f=FOUNT.list[i]; f.t-=dt;
    if(f.t<=0){ f.g.visible=false; FOUNT.list.splice(i,1); FOUNT.pool.push(f); continue; }
    const k=Math.min(1,f.t/2.5);   // последние 2.5 с столб тончает
    f.g.scale.set(k,0.92+0.12*Math.sin(now*0.011+f.ph),k);
    f.g.rotation.z=0.05*Math.sin(now*0.007+f.ph); f.g.rotation.x=0.05*Math.cos(now*0.0063+f.ph);
  }
}
function updateStreetProps(dt,now){
  for(let i=PROP_FLY.length-1;i>=0;i--){ const pr=PROP_FLY[i];
    pr.vy-=20*dt; pr.x+=pr.vx*dt; pr.z+=pr.vz*dt; pr.y+=pr.vy*dt;
    pr.rx+=pr.wx*dt; pr.rz+=pr.wz*dt;
    const gy=groundY(pr.x,pr.z,pr.y+0.6)+0.1;
    if(pr.y<=gy&&pr.vy<0){
      if(Math.abs(pr.vy)>2.4){ pr.y=gy; pr.vy=-pr.vy*0.3; pr.vx*=0.55; pr.vz*=0.55; pr.wx*=0.5; pr.wz*=0.5; }
      else { pr.y=gy; pr.rx=Math.PI/2; pr.rz=R(-0.3,0.3); PROP_FLY.splice(i,1); }   // лёг на бок
    }
    propMatrix(pr);
  }
  for(let i=PROP_DEAD.length-1;i>=0;i--){ const pr=PROP_DEAD[i];
    if(now>=pr.regenAt){ pr.dead=false; if(pr.col) pr.col.open=false; pr.regenAt=0;
      pr.x=pr.ox; pr.z=pr.oz; pr.y=PLAT_H; pr.rx=0; pr.rz=0; PROP_DEAD.splice(i,1); propMatrix(pr); } }
  for(const k in _dirtyP){ if(_dirtyP[k]){ propInst[k].instanceMatrix.needsUpdate=true; _dirtyP[k]=0; } }
  updateFountains(dt,now);
}

// ============================================================
// МОТОЦИКЛ (п.11) — новая техника. Оси кузова как у машин (перед = локальный
// +x, rotation.y=yv−π/2): работает и vehStep, и SAT-коллизии (своя ширина
// 0.3), и коллайдеры. Модель: слитый остов (рама/бак) одним мешем из пула
// carBodyMats (красится в СТО), седло, глушитель, стоп, ПЕРЕДНЯЯ группа
// (вилка+руль+фара+колесо) рулится. Паркованные байки стоят в 5 известных
// точках (player=true — трафик их не подхватывает). Физика VEH_BIKE: резвый с
// места, низкая терминалка, цепкий руль; в повороте кузов ЗАВАЛИВАЕТСЯ ВНУТРЬ
// (rotation.x), наездник — модель игрока верхом (виден, открыт для пуль);
// FP (V) — камера в глазах наездника: руль/бак/переднее колесо в кадре, крен
// вместе с байком. Удар >5 — урон наезднику, >10 — ВЫБРОС (вперёд по ходу,
// оглушение 0.9 с, байк остаётся).
// ============================================================
const VEH_BIKE={ACC:30, ACC_S:40, BRK:34, REV:6, REV_MAX:6, DRAG:1.0,   // терминалка 30 м/с (108 км/ч), спорт 40 м/с; разгон вдвое резвее машины
           TURN0:3.3, TURNV:0.05, TURNMIN:0.7, GRIP:6.5, GRIP_HB:0.5, STEER_RATE:7.5};
const bikeSeatMat=new THREE.MeshStandardMaterial({color:0x15171c,roughness:0.7});
const bikeFrameG=(function(){ const spine=new THREE.BoxGeometry(0.95,0.1,0.1); spine.translate(-0.02,0.66,0);
  const tank=new THREE.BoxGeometry(0.52,0.24,0.3); tank.translate(0.12,0.82,0);
  const tube=new THREE.BoxGeometry(0.08,0.56,0.08); tube.rotateZ(-0.5); tube.translate(0.38,0.5,0);
  const swing=new THREE.BoxGeometry(0.72,0.07,0.07); swing.translate(-0.4,0.36,0);
  return mergeGeos([spine,tank,tube,swing]); })();
const bikeSeatG=(function(){ const s=new THREE.BoxGeometry(0.5,0.08,0.3); s.translate(-0.42,0.76,0); return s; })();
const bikeExhG=(function(){ const e=new THREE.CylinderGeometry(0.05,0.055,0.75,8).rotateZ(Math.PI/2); e.translate(-0.3,0.42,0.2); return e; })();
const bikeTailG=(function(){ const t=new THREE.BoxGeometry(0.05,0.07,0.16); t.translate(-0.72,0.7,0); return t; })();
const bikeForkG=(function(){ const out=[];   // две трубы от рулевой колонки (0,0,0) к передней оси (0.27,−0.615,0)
  for(const z of [-0.09,0.09]){ const f=new THREE.CylinderGeometry(0.025,0.025,0.78,6); f.rotateZ(0.414); f.translate(0.135,-0.3075,z); out.push(f); }
  return mergeGeos(out); })();
const bikeBarG=(function(){ const b=new THREE.CylinderGeometry(0.022,0.022,0.74,6).rotateX(Math.PI/2); b.translate(-0.06,0.12,0); return b; })();
const bikeLampG=(function(){ const l=new THREE.SphereGeometry(0.1,8,6); l.translate(0.1,0.04,0); return l; })();
function bikeFree(x,z){ colNear(x,z,0.6,_colA); for(const rc of _colA){ if(rc.open) continue; if(x>rc.x0-0.6&&x<rc.x1+0.6&&z>rc.z0-0.6&&z<rc.z1+0.6) return false; } return true; }
function makeBike(x,z,yv,ci){
  const g=new THREE.Group(); g.rotation.order='YXZ';
  const bm=carBodyMats[CL(ci|0,0,carBodyMats.length-1)];
  const frame=new THREE.Mesh(bikeFrameG,bm), seat=new THREE.Mesh(bikeSeatG,bikeSeatMat), exh=new THREE.Mesh(bikeExhG,rimMat), tail=new THREE.Mesh(bikeTailG,tailMat2);
  const steerG=new THREE.Group(); steerG.position.set(0.45,0.95,0);   // рулевая колонка
  const fork=new THREE.Mesh(bikeForkG,rimMat), bar=new THREE.Mesh(bikeBarG,bikeSeatMat), lamp=new THREE.Mesh(bikeLampG,headMat2);
  const wf=new THREE.Group(); wf.position.set(0.27,-0.65,0);
  const tf=new THREE.Mesh(wheelTireGeo,wheelMat); tf.scale.setScalar(0.84); const rf=new THREE.Mesh(wheelRimGeo,rimMat); rf.scale.setScalar(0.84);
  wf.add(tf,rf); steerG.add(fork,bar,lamp,wf);
  const wr=new THREE.Group(); wr.position.set(-0.73,0.30,0);
  const tr=new THREE.Mesh(wheelTireGeo,wheelMat); tr.scale.setScalar(0.84); const rr=new THREE.Mesh(wheelRimGeo,rimMat); rr.scale.setScalar(0.84);
  wr.add(tr,rr);
  const bg=new THREE.Group(); bg.add(frame,seat,exh,tail,steerG,wr); g.add(bg);   // bodyG: подвеска/крен как у машин
  for(const m of [frame,seat,exh,fork,bar,tf,tr]) m.castShadow=true;
  scene.add(g);
  const c={g,L:2.1,truck:false,bike:true,wheels:[wf,wr],steerG,bodyG:bg,doorL:null,doorR:null,drv:null,player:true,horiz:true,line:z,t:x,lane:0,dirIdx:1,
           spd:0,spd0:0,carHp:70,hitHl:1.3,hitRy:0};
  g.position.set(x,0,z); c.yv=yv; g.rotation.y=yv-Math.PI/2;
  cars.push(c); g.userData.carIdx=cars.length-1;
  carIdxRegister(c);   // байки из сейва — тоже мишень (загрузочные уходят в общий traverse)
  return c;
}
(function(){   // паркованные байки: [x,z,курс] — плаза Mindbox, двор СТО, у клуба, у больницы, аллея
  const spots=[[250.6,217.0,Math.PI/2],[188.6,193.2,Math.PI/2+0.3],[247.2,198.8,Math.PI/2],[284,199.2,Math.PI/2],[182,232,0]];
  const cols=[3,0,7,5,8];
  const freePt=(x,z)=>{ if(bikeFree(x,z)) return [x,z];   // точка занята — спираль до свободной
    for(let rad=1.5;rad<=9;rad+=1.5) for(let a=0;a<6.283;a+=0.7){ const px=x+Math.cos(a)*rad, pz=z+Math.sin(a)*rad; if(bikeFree(px,pz)) return [px,pz]; }
    return [x,z]; };
  spots.forEach((s,i)=>{ const p=freePt(s[0],s[1]); makeBike(p[0],p[1],s[2],cols[i%cols.length]); });
})();
// наездник: модель игрока — на седло (байк — её родитель: едет и кренится вместе)
function bikeMount(c){
  c.g.add(player.g); player.g.position.set(-0.25,-0.12,0); player.g.rotation.set(0,Math.PI/2,0);   // front модели = +z → вдоль +x кузова
  const P=player.parts;
  P.legL.rotation.x=P.legR.rotation.x=-1.25; P.legL.rotation.z=0.35; P.legR.rotation.z=-0.35;   // ноги вперёд, на подножки
  P.armL.rotation.x=P.armR.rotation.x=-1.05; P.armL.rotation.z=0.25; P.armR.rotation.z=-0.25;  // руки на руль
  player.g.visible=true;
}
function bikeDismount(c){   // обратно в сцену, поза ходьбы вернётся сама (кадр пишёт её каждый кадр)
  scene.add(player.g); player.g.rotation.set(0,playerState.yaw,0);
  player.parts.legL.rotation.z=0; player.parts.legR.rotation.z=0; player.parts.armL.rotation.z=0.05; player.parts.armR.rotation.z=-0.05;
}
function bikeEject(car){   // слетел: вперёд по ходу, подброс, оглушение; байк остаётся на месте
  const ps=playerState, fx=Math.sin(car.yv), fz=Math.cos(car.yv);
  bikeDismount(car);
  driving=null; carSpeed=0; car.vx*=0.3; car.vz*=0.3;
  ps.x=car.g.position.x+fx*2.2; ps.z=car.g.position.z+fz*2.2; ps.y=0.4; ps.vy=6; ps.stun=1.0; ps.spd=0;
  [ps.x,ps.z]=collide(ps.x,ps.z,0.38,0.5);
  player.g.position.set(ps.x,ps.y,ps.z); player.g.visible=true;
  damagePlayer(30,'crash'); shake=Math.min(1.4,shake+0.8); thudSound(1);
  showMsg('ТЫ СЛЕТЕЛ С МОТОЦИКЛА',2.5);
}
function bikeFP(car,ps){   // вид от 1-го лица: камера в глазах наездника (1.5 м вдоль «верха» байка — кренится вместе)
  player.g.visible=false;
  const fx=Math.sin(car.yv), fz=Math.cos(car.yv), lean=car.g.rotation.x, side=Math.sin(lean)*1.42;
  camPos.set(car.g.position.x+fx*0.1-fz*side, (car.y||0)+Math.cos(lean)*1.42, car.g.position.z+fz*0.1+fx*side);
  camera.position.copy(camPos);
  const pXf=Math.sin(ps.yaw)*Math.cos(ps.pitch), pYf=Math.sin(ps.pitch), pZf=Math.cos(ps.yaw)*Math.cos(ps.pitch);
  camera.lookAt(camera.position.x+pXf*10, camera.position.y+pYf*10, camera.position.z+pZf*10);
  camera.rotateZ(lean); camera.rotateX(-0.34);   // взгляд вниз: руль/вилка/фара — в нижней четверти кадра, горизонт — в верхней трети
}

const VEH={ACC:15, ACC_S:22, BRK:27, REV:8, REV_MAX:8.5, DRAG:0.55,   // линейное сопротивление → терминальная ~27 м/с, спринт ~38
           TURN0:2.3, TURNV:0.05, TURNMIN:0.55, GRIP:4.4, GRIP_HB:0.55, STEER_RATE:5.5}; // GRIP понижен — на обычном руле машина тоже слегка подрабатывает задом, на ручнике катит боком долго
const VEH_SPORT={ACC:16, ACC_S:22, BRK:30, REV:8.5, REV_MAX:9, DRAG:0.52,  // купе СТО: терминалка ~31/42, цепче и резче рулится
           TURN0:2.55, TURNV:0.042, TURNMIN:0.6, GRIP:5.2, GRIP_HB:0.5, STEER_RATE:6.0};
// сброс физики при посадке/старте гонки: машина берётся «стоячей»
function vehReset(c,yv){ c.yv=yv; c.vx=0; c.vz=0; c.vf=0; c.vl=0; c.steer=0; c.spd=0; c.g.rotation.order='YXZ'; c.g.rotation.x=0; c.g.rotation.z=0; c._mk=null; c._sm=0; }
// проходит ли «коробка на колёсах» (коробка ровно по кузову, как раньше)
// OBB машины для столкновений: центр/оси/полугабариты (фидбек «коллизии грубые»)
function carBox(c){
  const hd=(c.yv!==undefined)?c.yv:(c.g.rotation.y||0)+Math.PI/2;
  const fx=Math.sin(hd), fz=Math.cos(hd), rtX=-fz, rtZ=fx;
  return {cx:c.g.position.x, cz:c.g.position.z, fx:fx, fz:fz, rtX:rtX, rtZ:rtZ,
          hl:c.L/2-0.06, hw:(c.truck?1.12:(c.bike?0.3:0.9))-0.06};   // байк узкий (п.11)
}
// SAT двух OBB по 4 осям (вперёд/право каждого): возвращает минимальное
// выталкивание {nx,nz,ov} (нормаль ОТ B К A) или null — не пересекаются
function satCarBox(A,B){
  const axes=[[A.fx,A.fz],[A.rtX,A.rtZ],[B.fx,B.fz],[B.rtX,B.rtZ]];
  let best=1e9,bnx=0,bnz=0;
  for(const [ax,az] of axes){
    const ra=A.hl*Math.abs(A.fx*ax+A.fz*az)+A.hw*Math.abs(A.rtX*ax+A.rtZ*az);
    const rb=B.hl*Math.abs(B.fx*ax+B.fz*az)+B.hw*Math.abs(B.rtX*ax+B.rtZ*az);
    const d=(A.cx-B.cx)*ax+(A.cz-B.cz)*az;
    const ov=ra+rb-Math.abs(d);
    if(ov<=0) return null;
    if(ov<best){ best=ov; const s=d>=0?1:-1; bnx=ax*s; bnz=az*s; }
  }
  return {nx:bnx,nz:bnz,ov:best};
}
// вертикальный габарит транспорта: клиренс 2.7 м над его полом (y0 = c.y). Коллайдер мешает,
// только если его диапазон [hy..h] пересекает [y0+0.06 .. y0+2.7]: мостики-арки аллеи (4.8/7.2 м),
// пролёты и крыши-навесы больше не глухие стены (фидбек «мотик плохо проезжает» — байк у аллеи был
// заперт между двумя мостиками), а притолоки дверей (2.5–2.66) транспорт по-прежнему не берёт
const VEH_CLEAR=2.7, _cfA=[];
function carFreeAt(x,z,yv,L,isTruck,hw,y0){
  const hl=L/2-0.05, hw2=hw||(isTruck?1.12:0.9), fx=Math.sin(yv), fz=Math.cos(yv), rtX=-fz, rtZ=fx;
  const ya=(y0||0)+0.06, yb=(y0||0)+VEH_CLEAR;
  // 8 точек: углы + СЕРЕДИНЫ кромок (тонкая стена раньше просачивалась между
  // угловыми пробами, разнесёнными на 2.2 м кузова — фидбек «коллизии грубые»)
  for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]){
    const cx=x+fx*hl*sx+rtX*hw2*sz, cz=z+fz*hl*sx+rtZ*hw2*sz;
    // Задание Б: восток — EASTX-1 в полосе пустыни z -16..461 (песчаная полоса с месами),
    // вне полосы — прежняя MAXX-1 (фон за холмами)
    const bxE=(cz>-16&&cz<461)?EASTX-1:MAXX-1;
    if(cx<MINX+1||cx>bxE||cz<MINZ+1||cz>MAXZ-1) return false;
    colNear(cx,cz,0.08,_cfA);
    for(const rc of _cfA){ if(rc.open) continue;
      if(!(cx>rc.x0-0.08&&cx<rc.x1+0.08&&cz>rc.z0-0.08&&cz<rc.z1+0.08)) continue;
      const rh=rc.h!==undefined?rc.h:999;
      if(rh<=ya) continue;                                   // коллайдер целиком ниже пола (не бывает — но честно)
      if(rc.hy!==undefined&&rc.hy>=yb) continue;             // низ арки выше крыши — проезжаем
      return false; }
  }
  return true;
}
// outward-нормаль ближайшего пересекаемого прямоугольника для точки (для рикошета):
// берём мельчайшее «проникновение» к грани расширенного коллайдера (как в blocked с r=0.08)
function blockedNormal(x,z,y0){
  let bx=0,bz=0,best=1e9; const e=0.08, ya=(y0||0)+0.06, yb=(y0||0)+VEH_CLEAR;
  colNear(x,z,0.6,_colA);
  for(const rc of _colA){
    if(rc.open) continue;
    if(x<rc.x0-e||x>rc.x1+e||z<rc.z0-e||z>rc.z1+e) continue;
    const rh=rc.h!==undefined?rc.h:999;
    if(rh<=ya||(rc.hy!==undefined&&rc.hy>=yb)) continue;   // арка над крышей нормали не даёт (см. carFreeAt)
    const d0=x-(rc.x0-e), d1=(rc.x1+e)-x, d2=z-(rc.z0-e), d3=(rc.z1+e)-z;
    const m=Math.min(d0,d1,d2,d3);
    if(m<best){ best=m;
      if(m===d0){bx=-1;bz=0;} else if(m===d1){bx=1;bz=0;} else if(m===d2){bx=0;bz=-1;} else {bx=0;bz=1;}
    }
  }
  return (bx||bz)?[bx,bz]:null;
}
// один шаг физики одной машины: thr 0/1/2(спринт)/-1, steer∈[-1,1], hb — ручник.
// Возвращает силу удара (0..oldV) для тряски/звука. Интегрирует позицию и визуал.
// дистанционный LOD мелочи (ФБ15-2): >35 м — без дисков и водителя, >60 м — без дверей-
// пластинок (кузов под ними закрыт). 17 мешей машины → 10 у дальней; ближняя (игрока) — как была.
function carLod(c,d2){
  // ФБ53-2: дистанционная отсечка beam-конусов (находки GPU-workflow 03-2/07-1/13-1/14-2): ночной гейт
  // 14_main:211-212 переключает visible ТОЛЬКО на флипе порога день/ночь — дальние конусы платят двойную
  // аддитивную заливку (beamMat DoubleSide+depthWrite:false), а дневные рантайм-спавны (инкассатор/блокпост/
  // дом-тачка из сейва) платят впустую до ближайшего флипа. Дистанция считается здесь: carLod вызывают по
  // каждой видимой машине с готовым d2 (14:962) — новых пер-кадровых петель нет. Порог 100 м — конвенция
  // дистанции отрисовки педов (04:4036); семиметровый конус дальше не читается. Инварианты сохранены:
  // burned обратно НЕ включаем (гасят 09/10), pCar не трогаем (за ним блок 14:212), дневной/ночной флип
  // остаётся мастер-выключателем — писатели переживают друг друга (урок ФБ52 «дешевле не писать»: пишем
  // только при изменении; флип внутри кадра carLod перепишет для дальних позже в том же кадре — carLod
  // отвечают ПОСЛЕ 14:960/211). beamGateOn — let из 14:37: carLod исполняется только из frame(), TDZ нет.
  if(c.beams){ const bon=beamGateOn===true&&d2<10000;   // 100^2
    for(const b of c.beams){ if(b.userData.pCar) continue;
      const v=bon&&!b.userData.burned; if(b.visible!==v) b.visible=v; } }
  // ФБ53-1: дальний трафик прячем ЦЕЛИКОМ (находка: у машин нет дистанционного гейта — единственный
  // писатель видимости 14_main:960 дистанцию не смотрит, carLod гасил только диски/водителя/двери).
  // Кузов/стёкла/фары/стопы/рамка/пол + 4 колеса = 12–16 рисующих мешей и ~2.3–2.9 тыс. трис на машину
  // рисовались на любой дистанции. Порог 160 м — ВЫШЕ зоны подвоза преследователей к игроку (~130 м):
  // «мигалки то есть, то нет» не возвращается (урок NaN-стража). Копы/погоня/блокпосты, миссионная,
  // гонщики, шоу-кар/купе/свои/байк (player/showcar), инкассатор (van), вертолёт и driving — ИСКЛЮЧЕНЫ
  // (рантайм-фолбэки и события не прячем). ТОЛЬКО visible, НИКАКОГО dispose — геометрии общие,
  // CAR_SHARED_GEO (урок ФБ51-10). Огни дальних остаются в Points head/tailGlow (их пишет 14:1145-1147
  // после carLod каждый кадр — hideCarGlows отсюда не догнать; точечный буфер общий, 2 draw-вызова
  // всего — правка только косметическая и в 14). Осознанные побочки (из находки): дальние (>160 м)
  // снайперские попадания лучом не находятся; коллизия пешего игрока уже гейтится c.g.visible (14:1083).
  // При повторном появлении 14:960 восстановит visible; кэш c._lod не сбрасываем — уровень
  // пересчитается по новому d2 сам.
  if(d2>25600&&!c.player&&!c.mission&&!c.racer&&!c.showcar&&!c.van&&!c.cop&&!c.copPursuit&&!c.bike&&c.type!=='heli'&&c!==driving){ c.g.visible=false; return; }
  const lvl=d2>3600?2:(d2>1225?1:0);
  if(c._lod===lvl) return; c._lod=lvl;
  // FB79-24B: гасим диск-заглушку только по флагу lodHide (китовые колёса carWheelsFrom);
  // у процедурных children[1]=ступица-звезда — не прячем (баг №24: на 35+ м исчезала ступица)
  if(c.wheels) for(const wg of c.wheels){ const ch1=wg.children.length>1?wg.children[1]:null; if(ch1&&ch1.userData.lodHide) ch1.visible=lvl<1; }
  if(c.drv) c.drv.visible=lvl<1;
  if(c.doorL) c.doorL.visible=lvl<2; if(c.doorR) c.doorR.visible=lvl<2;
}
let MYCAR=null;   // «своя тачка» — последняя, из которой игрок вышел (маркер на миникарте/большой карте, ФБ15-9)
function resyncCarToLane(c){   // из динамического состояния — обратно в полосовое движение
  const nearZ=Math.round(c.g.position.z/P)*P, nearX=Math.round(c.g.position.x/P)*P;
  c.horiz=Math.abs(c.g.position.z-nearZ)<=Math.abs(c.g.position.x-nearX);
  c.dirIdx=((c.horiz?Math.sin(c.yv):Math.cos(c.yv))>=0)?1:-1;
  c.line=c.horiz?CL(nearZ,0,NB0*P):CL(nearX,0,NB0*P);   // сеть трафика: город+кольцо (дальше дорог для трафика нет)
  c.turn=null;                                          // сбитая в манёвре машина ресинхронится честно
  if(c.horiz){ c.t=CL(c.g.position.x,4,laneMaxOf(true,c.line)-4);
    c.g.position.set(c.t,0,c.line+(c.dirIdx>0?c.lane:-c.lane));
  } else { c.t=CL(c.g.position.z,4,laneMaxOf(false,c.line)-4);
    c.g.position.set(c.line+(c.dirIdx>0?-c.lane:c.lane),0,c.t);
  }
  c.spd=CL(Math.abs(c.vf),5,11);
  c.vx=0;c.vz=0;c.vf=0;c.vl=0;c.steer=0;c.spinK=0;
  c.g.rotation.x=0; c.g.rotation.z=0;
  // Аудит-22/yv: heading после ресинка — у сбитой/закрученной машины остаётся СТАРЫЙ yv, и хитбокс
  // повёрнут: carBox (SAT с трафиком/игроком, 03:1780) и ходовой блок пеших (14_main chd6, :1181)
  // читают yv, а визуал уже снапнут на полосу (14:1156) — кузов едет прямо, а короб повёрнут.
  // Ставим yv по направлению полосы (конвенция rotation.y=yv-PI/2, 03:2006; вперёд=(sin yv,cos yv):
  // horiz и dirIdx>0 => PI/2 (+x), вертикаль и dirIdx>0 => 0 (+z)); визуал снапим тоже — ресинк самодостаточен
  c.yv=c.horiz?(c.dirIdx>0?Math.PI/2:-Math.PI/2):(c.dirIdx>0?0:Math.PI);
  c.g.rotation.y=c.horiz?(c.dirIdx>0?0:Math.PI):(c.dirIdx>0?-Math.PI/2:Math.PI/2);
}
function vehStep(c,dt,thr,steer,hb){
  // NaN-страж: числовая аномалия выше по цепочке (столкновение/погоня/подвоз) не
  // должна навсегда «прятать» машину — rotation.x=NaN делает кузов невидимым
  // (фидбек «мигалок нет», «копы то есть, то нет»)
  if(!isFinite(c.steer)) c.steer=0;
  if(!isFinite(c.vx)) c.vx=0; if(!isFinite(c.vz)) c.vz=0;
  if(!isFinite(c.vf)) c.vf=0; if(!isFinite(c.vl)) c.vl=0;
  if(!isFinite(c.yv)) c.yv=0;
  if(!isFinite(c.spinK)) c.spinK=0;
  if(!isFinite(c.g.rotation.x)) c.g.rotation.x=0;
  if(!isFinite(c.g.rotation.z)) c.g.rotation.z=0;
  if(!isFinite(c.g.position.x)||!isFinite(c.g.position.z)){   // позиция тоже чинится: NaN-машина телепортируется к спавну, а не исчезает навсегда
    c.g.position.set(234,0,214); c.y=0; c.vy=0; c.airT=0;
  }
  const V=c.bike?VEH_BIKE:(c.sport?VEH_SPORT:VEH);   // байк / купе СТО — свои настройки шасси
  const wb=Math.max(1.8,c.L*0.66);            // база колёс (из геометрии кузова)
  let ch=Math.cos(c.yv), sh=Math.sin(c.yv);
  const oldV=Math.hypot(c.vx,c.vz), oldVf=c.vx*sh+c.vz*ch;
  let vf=oldVf, vl=c.vx*ch-c.vz*sh;           // скорость в осях кузова
  if(thr>0) vf+=(thr>2.2?V.ACC_S*1.3:(thr>1?V.ACC_S:V.ACC))*(c.carHp!==undefined&&c.carHp<15?0.55:1)*dt;   // нитро (СТО); разбитый мотор — тяга ×0.55
  else if(thr<0){ if(vf>0.5) vf-=V.BRK*dt; else vf-=V.REV*dt; }
  if(hb) vf-=Math.sign(vf)*6.5*dt; // на ручнике скорость гаснет умеренно — иначе занос «съедает» сам себя
  vf-=vf*V.DRAG*dt;
  if(vf<-V.REV_MAX) vf=-V.REV_MAX;
  // собрать мировую скорость ПОСЛЕ педали (иначе перепроецирование ниже затрёт тягу)
  c.vx=sh*vf+ch*vl; c.vz=ch*vf-sh*vl;
  // руль сглажен; скорость поворота ограничена — на скорости мгновенно не повернёшь
  c.steer=LP(c.steer||0,CL(steer,-1,1),CL(dt*V.STEER_RATE,0,1)); // ||0: knock-режим вызывает vehStep на машинах без vehReset
  const spd=Math.hypot(vf,vl);
  let dYaw=Math.tan(c.steer*0.62)*(vf/wb)*dt; // велосипедная модель: ω = v/L · tan(руль)
  // «доворота» на месте нет: руль крутит кузов только когда есть ход — как вживой
  // машине; стоячая машина от A/D не вертится, как танк (просил пользователь)
  const turnMax=CL(V.TURN0/(1+spd*V.TURNV),V.TURNMIN,V.TURN0)*dt;
  if(dYaw>turnMax)dYaw=turnMax; else if(dYaw<-turnMax)dYaw=-turnMax;
  c.yv+=dYaw;
  // угловой момент от аварии: кузов докручивается и без руля (затухает сам)
  if(c.spinK){ c.yv+=c.spinK*dt; c.spinK*=Math.exp(-2.2*dt); if(Math.abs(c.spinK)<0.05)c.spinK=0; }
  // перепроецируем ту же мировую скорость в ПОВЁРНУТЫЕ оси кузова: появился
  // боковой sl — это и есть занос; grip гасит его (на ручнике почти не гасит)
  ch=Math.cos(c.yv); sh=Math.sin(c.yv);
  vf=c.vx*sh+c.vz*ch; vl=c.vx*ch-c.vz*sh;
  vl*=Math.exp(-((hb?V.GRIP_HB:V.GRIP)*(RAIN.on?0.6:1))*dt);   // дождь: асфальт мокрый — занос срывается легче, тормозной путь длиннее (фидбек-план)
  c.vx=sh*vf+ch*vl; c.vz=ch*vf-sh*vl;
  // позиция со скольжением вдоль стен: угловой тест коробкой по кузову.
  // ПОДШАГИ (находка «туннелирование»): шаг кадра на скорости больше полосы проб тонкого
  // коллайдера (забор 0.2 м + расширение 0.08 с двух сторон = бан 0.36 м) — точечные пробы
  // carFreeAt перепрыгивают бан, и машина проскакивает насквозь (в лаг-режиме dt=0.05 шаг
  // достигал 2.6 м — проба temp/probe_carcol_pre T1). Дробим перемещение на шаги <=0.25 м;
  // потолок 8 подшагов — при dt=0.05 шаг <=0.33 м, всё равно меньше банд.
  const x0=c.g.position.x, z0=c.g.position.z;   // позиция ДО шага — её читает lox трамплина
  let impact=0;
  // «антизастревание»: если машина уже стоит вплотную/в коллайдере (села на такую)
  // и долбится без толку 0.8 с — даём короткий сквозной проход с выталкиванием,
  // иначе игрок намертво садится на подобранную у стены тачку.
  // Счётчики РАЗДЕЛЕНЫ (находка «escapeT»): bumpT копится только на жёстких ударах
  // (сбрасывается на свободном/скользящем ходе), escapeT — само окно прохода. Старый
  // единый счётчик осциллировал dt->0 (порог 0.8 недостижим — мёртвый код) и давал
  // бесплатный непроверенный кадр после КАЖДОГО удара (ветка escape без carFreeAt).
  if((c.escapeT||0)>0){ c.escapeT-=dt; const nx=x0+c.vx*dt, nz=z0+c.vz*dt; c.g.position.set(nx,0,nz); c.vx+=sh*34*dt; c.vz+=ch*34*dt; }
  else {
    const nsub=CL(Math.ceil(Math.hypot(c.vx,c.vz)*dt/0.25),1,8), sdt=dt/nsub;
    for(let si=0;si<nsub;si++){
      const sx0=c.g.position.x, sz0=c.g.position.z;
      const snx=sx0+c.vx*sdt, snz=sz0+c.vz*sdt;
      if(carFreeAt(snx,snz,c.yv,c.L,c.truck,c.bike?0.3:0,c.y||0)){ c.g.position.set(snx,0,snz); c.bumpT=0; }
      else if(carFreeAt(snx,sz0,c.yv,c.L,c.truck,c.bike?0.3:0,c.y||0)){ const ivz=Math.abs(c.vz||0); c.g.position.x=snx; c.vz*=0.2; c.vx*=0.9; impact=ivz+0.01; c.bumpT=0; }   // Аудит-9/удар-x: impact — скорость ДО гашения (*=0.2 ниже): чтение после гашения занижало тяжесть удара о стену в 5 раз
      else if(carFreeAt(sx0,snz,c.yv,c.L,c.truck,c.bike?0.3:0,c.y||0)){ const ivx=Math.abs(c.vx||0); c.g.position.z=snz; c.vx*=0.2; c.vz*=0.9; impact=ivx+0.01; c.bumpT=0; }   // Аудит-9/удар-z: impact — скорость ДО гашения (*=0.2 ниже)
      else {
        impact=oldV;
        // Жёсткий удар (не удалось проскользить ни по одной оси): раньше отбивали оба
        // компоненты — машина «шляпалась» обратно в препятствие и застревала в паркованных.
        // Теперь ищем outward-нормали зацепившихся углов и отражаем по их среднему:
        // касательная сохраняется (скользит вдоль препятствия), выдавливает наружу, закручивает.
        // Проб — 4 угла + СЕРЕДИНЫ кромок (урок carFreeAt: тонкая стена просачивалась между
        // угловыми пробами) и честный борт грузовика 1.12 (было 0.95 — боковая проба
        // не видела стену, которую блокирует carFreeAt — ют-проба T4).
        let nx=0,nz=0;
        const fx2=Math.sin(c.yv), fz2=Math.cos(c.yv), rtX2=-fz2, rtZ2=fx2, hl2=c.L/2-0.05, hw2=c.truck?1.12:(c.bike?0.3:0.95);
        for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]){
          const q=blockedNormal(sx0+fx2*hl2*sx+rtX2*hw2*sz, sz0+fz2*hl2*sx+rtZ2*hw2*sz, c.y||0);
          if(q){ nx+=q[0]; nz+=q[1]; }
        }
        if(nx||nz){
          const dd=Math.hypot(nx,nz); nx/=dd; nz/=dd;
          const vn=c.vx*nx+c.vz*nz;
          if(vn<0){ c.vx-=(1+0.45)*vn*nx; c.vz-=(1+0.45)*vn*nz; } // отражаем нормальную, касательная живёт
          c.spinK=CL((c.spinK||0)+(c.vx*nz-c.vz*nx)*0.10,-1.6,1.6);
          c.g.position.x+=nx*0.06; c.g.position.z+=nz*0.06;      // чуть выдавливает — не трёмся гранью
        } else { c.vx*=-0.5; c.vz*=-0.5; }                        // нормали нет (угол между двумя) — старый отскок
        c.bumpT=(c.bumpT||0)+dt;   // долбёжка считается: 0.8 с подряд — окно сквозного прохода
        // Аудит-9/bumpT: окно сквозного прохода — ТОЛЬКО машине, РЕАЛЬНО застрявшей в коллайдере (её
        // текущая позиция занята — она «села на другую машину»): у машины, прижавшейся носом к стене,
        // позиция свободна, и проход превращал стену в проходимость (фидбек: «с зажатой W у стены
        // машина сгорает от запуска в геометрию по ту сторону и проходит насквозь»)
        if(c.bumpT>0.8){ c.bumpT=0; if(!carFreeAt(c.g.position.x,c.g.position.z,c.yv,c.L,c.truck,c.bike?0.3:0,c.y||0)) c.escapeT=0.3; }
        break;                     // жёсткий удар — подшаги дальше не нужны (скорость уже отражена)
      }
    }
  }
  c.vf=vf; c.vl=vl; c.spd=vf;               // c.spd читают колёса и звук двигателя
  // ФБ12-2: детектор «застрял» — газ в пол (thr>0) при vf<1.2 дольше 1.5 с. В банде
  // стены скольжения (x/z-ветки carFreeAt) обнуляют bumpT каждый кадр — старый escapeT
  // (0.8 с жёстких ударов подряд) не копился, машина стояла мёртво на полном газу.
  // Даём окно сквозного прохода (escapeT толкает ПО КУРСУ — в банде это туннелирование;
  // страховка интерьера ниже выносит туннельную машину на вершину месы).
  if(thr>0&&vf<1.2){ c._stuckT=(c._stuckT||0)+dt; if(c._stuckT>1.5){ c._stuckT=0; if(!carFreeAt(c.g.position.x,c.g.position.z,c.yv,c.L,c.truck,c.bike?0.3:0,c.y||0)) c.escapeT=0.3; } }   // Аудит-9/stuckT: окно прохода — только застрявшим (текущая позиция занята); прижатие к стене с газу больше не фазит сквозь стену
  else c._stuckT=0;
  // визуал кузова: heading + крен в повороте (X) и приседание от газа/тормоза (Z);
  // порядок 'YXZ' — крен/приседание локальные, heading внешний
  c.g.rotation.y=c.yv-Math.PI/2;
  c.g.rotation.x=CL(c.steer*CL(vf,-25,25)/25*0.06,-0.07,0.07);
  if(c.bike) c.g.rotation.x=-CL(c.steer*CL(vf,-16,16)/16*0.55,-0.6,0.6);   // мотоцикл заваливается ВНУТРЬ поворота (до ~31°)
  c.g.rotation.z=CL((vf-oldVf)/dt*0.0018,-0.045,0.045);
  // Задание А — наклон кузова на рельефе (дюны/холмы): 4 пробы groundY вдоль осей кузова
  // (вперёд/назад и влево/вправо), сглаживание LP, кламп ±0.3 рад на компоненту. На плоскости
  // градиент нулевой — поведение прежнее. гейт: восточная полуплоскость x>455 — ВЕСЬ рельеф восточнее неё (TERR_RECTS
  // стартуют с x>=461, месы/серпантин x>=714); западнее границы groundY плоский, и 4
  // пробы groundY на каждой машине города (floorRects-скан) не бесплатны. Бывшая
  // z-клауза (z>455||z<467) снята — она тавтологична (независимая проверка, 2026-12-11). Оси: перед=локальный +x
  // =(sin yv,cos yv), право=локальный +z=(-cos yv,sin yv); rotation.z — кивок носа (плюс = нос
  // вверх), rotation.x — кат (плюс = правый борт вниз).
  if(!c.airT&&c.g.position.x>455){
    const fx3=Math.sin(c.yv), fz3=Math.cos(c.yv), dT=Math.max(1.2,c.L*0.35);
    const px3=c.g.position.x, pz3=c.g.position.z, py3=c.y||0;
    const gF=groundY(px3+fx3*dT,pz3+fz3*dT,py3), gB=groundY(px3-fx3*dT,pz3-fz3*dT,py3);
    const gR=groundY(px3-fz3*dT,pz3+fx3*dT,py3), gL=groundY(px3+fz3*dT,pz3-fx3*dT,py3);
    c._tP=LP(c._tP||0,CL((gF-gB)/(2*dT),-0.3,0.3),CL(dt*6,0,1));
    c._tR=LP(c._tR||0,CL((gL-gR)/(2*dT),-0.3,0.3),CL(dt*6,0,1));
  } else { c._tP=LP(c._tP||0,0,CL(dt*6,0,1)); c._tR=LP(c._tR||0,0,CL(dt*6,0,1)); }
  c.g.rotation.x=CL(c.g.rotation.x+(c._tR||0),-0.65,0.65);
  c.g.rotation.z=CL(c.g.rotation.z+(c._tP||0),-0.35,0.35);
  // подвеска (визуал): кузов кивает от разгона/торможения (нос вверх на газе,
  // клевок при торможении) и кренится в поворотах наружу; знак roll — локальная
  // +z это ПРАВО кузова, поворот влево (steer>0) давит правую сторону вниз
  if(c.bodyG){
    const acc=(vf-oldVf)/Math.max(dt,1e-3);
    c._sP=LP(c._sP||0,CL(acc*0.0062,-0.05,0.055),CL(dt*7,0,1));
    c._sR=LP(c._sR||0,CL(c.steer*vf*0.006,-0.075,0.075),CL(dt*5,0,1));
    c.bodyG.rotation.z=c._sP; c.bodyG.rotation.x=c._sR;
  }
  if(c.wheels&&c.wheels.length>2){ const sy=c.steer*0.42; c.wheels[0].rotation.y=sy; c.wheels[1].rotation.y=sy; }
  if(c.bike&&c.steerG) c.steerG.rotation.y=c.steer*0.45;   // байк: рулевая группа (вилка+руль+фара+колесо)
  // признаки заноса: скольжение задних колёс ≥2.2 м/с → ленточный след шины и дым.
  // След — лента от предыдущего положения колеса к новому (c._mk хранит его)
  if(Math.abs(vl)>2.2){
    const px=c.g.position.x, pz=c.g.position.z;
    const sh2=Math.sin(c.yv), ch2=Math.cos(c.yv);
    const rax=px-sh2*c.L*0.32, raz=pz-ch2*c.L*0.32;      // центр задней оси
    if(!c._mk) c._mk=[0,0,0,0];
    for(const sgn of [1,-1]){
      const wx=rax+ch2*(c.bike?0:0.95)*sgn, wz=raz-sh2*(c.bike?0:0.95)*sgn;    // внешние задние колёса (у байка — одно)
      const k=sgn>0?0:2;
      if(c._mk[k]&&Math.hypot(wx-c._mk[k],wz-c._mk[k+1])<2.5) skidQuad(c._mk[k],c._mk[k+1],wx,wz,ch2*0.105*sgn,-sh2*0.105*sgn);
      c._mk[k]=wx; c._mk[k+1]=wz;
    }
    c._sm=(c._sm||0)+Math.abs(vl)*dt*1.15;               // rate proportional to slide
    while(c._sm>=1){ c._sm-=1; spawnSmoke(rax+R(-0.7,0.7),raz+R(-0.7,0.7),-c.vx*0.25,-c.vz*0.25); }
  } else c._mk=null;                                     // перестала скользить — следующая лента с чистого листа
  // трамплины: полёт с баллистикой; посадка — пыль, глухой удар и бонус за дальность
  if(c.airT>0){
    c.vy-=22*dt; c.y+=c.vy*dt; c.airT+=dt;
    const gy=groundY(c.g.position.x,c.g.position.z,c.y+0.5);
    if(c.y<=gy){
      const dist=Math.hypot(c.g.position.x-c._jx,c.g.position.z-c._jz);
      if(dist>10&&driving===c&&!c._cliff){   // ФБ12-2: обрывный съезд — не «прыжок», бонус не платим
        const bonus=Math.min(200,Math.round(dist*2));
        money+=bonus; updateMoneyHUD(); coinSound();
        showMsg('ПРЫЖОК '+Math.round(dist)+' М — +$'+bonus,3);
      }
      if(c.vy<-10) dmgCar(c,Math.round(-c.vy*1.2),undefined,undefined,!!(c.player||driving===c));   // жёсткая посадка: автор — игрок только у своей тачки
      for(let k=0;k<3;k++) spawnSmoke(c.g.position.x+R(-1,1), c.g.position.z+R(-1,1), -c.vx*0.1, -c.vz*0.1);
      thudSound(0.5);
      c.y=gy; c.vy=0; c.airT=0; c._cliff=0;
    }
  } else {
    let ny=null;
    for(let ri=0;ri<RAMPS.length;ri++){ const rp=RAMPS[ri];
      // lox — проекция позиции ДО шага на ось склона (находка «окно трамплина»): на скорости
      // шаг кадра (до 2.6 м при dt=0.05) перепрыгивает окно запуска (len-0.35..len) — и полёт
      // молча срывался (кузов скатывался с горбы; проба T3 в лаг-режиме). Если старая позиция
      // ещё на склоне, а новая — за кромкой, запуск всё равно срабатывает. За кромкой высоту
      // не даём — её подберёт groundY (палуба моста) или баллистика запуска.
      const dx0=c.g.position.x-rp.x, dz0=c.g.position.z-rp.z;
      const lx=dx0*rp.fx+dz0*rp.fz, lz=dx0*rp.fz-dz0*rp.fx;
      const lox=(x0-rp.x)*rp.fx+(z0-rp.z)*rp.fz;
      const cross=lox>=0&&lox<rp.len&&lx>=rp.len;
      if(Math.abs(lz)<rp.w/2&&((lx>=0&&lx<rp.len)||cross)){
        ny=(lx<rp.len)? rp.y0+lx/rp.len*rp.h : null;
        const spdR=Math.abs(c.vf);
        if((lx>=rp.len-0.35||cross)&&spdR>7&&!rp.noLaunch){   // кромка: в полёт (подъезды моста — без: там палуба)
          c.vy=Math.min(12,spdR*(rp.h/rp.len)*1.35);
          c.airT=0.001; c.y=ny||rp.y0+rp.h;
          c._jx=c.g.position.x; c._jz=c.g.position.z;
          ny=null; break;
        }
      }
    }
    if(ny!==null) c.y=LP(c.y||0,ny,CL(dt*14,0,1));
  else {
    // ФБ12-2: обрыв — под кузовом провал > 3 м: БАЛЛИСТИКА с сохранением горизонтальной
    // скорости + outward-толчок 4 м/с к самой низкой groundY из 4 проб (+-2.2 м). LP-снижение
    // роняло машину СТРОГО ВВЕРХ: кузов садился в стенную банду 0.6 м месы, задние пробы
    // carFreeAt сидели в банде — все направления блокированы, скольжения обнуляли bumpT —
    // escapeT не копился, машина стояла на газу (фидбек «застрянет в стене смотровой»).
    // Гейт !c.airT — свежий запуск трамплина не трогаем.
    const gx=c.g.position.x, gz=c.g.position.z, gyc=groundY(gx,gz,(c.y||0)+0.5);
    if(!c.airT&&(c.y||0)-gyc>3.0){
      c.airT=0.001; c.vy=0; c._jx=gx; c._jz=gz; c._cliff=1;
      let bd=1e9, bx2=0, bz2=0;
      for(const pr2 of [[1,0],[-1,0],[0,1],[0,-1]]){
        const g2=groundY(gx+pr2[0]*2.2,gz+pr2[1]*2.2,(c.y||0)+0.5);
        if(g2<bd){ bd=g2; bx2=pr2[0]; bz2=pr2[1]; }
      }
      c.vx+=bx2*4; c.vz+=bz2*4;
    } else c.y=LP(c.y||0,gyc,CL(dt*12,0,1));   // земля под кузовом: плита тротуара/двора (0.16) поднимает кузов — раньше он всегда гасился в ноль и тонул в плите (фидбек). py=c.y+0.5: как при посадке после прыжка — мост/крыши не «подхватывают» с земли
  }
  }
  // ФБ12-2 (страховка): кузов ВНУТРИ footprint месы на НИЖНЕЙ высоте — туннелирование
  // через 0.6-метровую стену (escapeT/таран). Изнутри не выбраться: floorRect вершины
  // (гейт h<=py+0.6) не подхватывает снизу, серпантин-лента внутри footprint ВЫКЛЮЧЕНА
  // (terrainH=0) — выносим на вершину, там floorRect удержит.
  if((c.y||0)<12.5){
    for(const mr of [[716,196,780,260,15],[714,372,778,436,13],[792,232,852,292,12]]){
      if(c.g.position.x>mr[0]&&c.g.position.x<mr[2]&&c.g.position.z>mr[1]&&c.g.position.z<mr[3]&&(c.y||0)<mr[4]-2.5){ c.y=mr[4]; c.vy=0; c.airT=0; break; }
    }
  }
  c.g.position.y=c.y||0;
  return impact;
}

// ---------- следы шин и дым заноса ----------
// Оба — предвыделенные пулы фиксированного размера, один меш/points каждый:
// никакого аллоцирования в горячем цикле, ровно 2 draw call поверх города.
// След: кольцевой буфер квадов (по 2 треугольника на звено ленты), старые звенья
// перезаписываются новыми — «засыхание» следа бесплатное.
const SKID={n:420,i:0,dirty:false};
SKID.pos=new Float32Array(SKID.n*18);
(function(){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(SKID.pos,3));
  // стартовые квады вырождены в одну точку (нулевая площадь → не рендерятся)
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x0b0b0e,transparent:true,opacity:0.5,depthWrite:false,side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));
  m.frustumCulled=false; scene.add(m); SKID.mesh=m;
})();
function skidQuad(ax,az,bx,bz,ox,oz){ // квад ленты: old(A)→new(B), ox/oz — полуширина поперёк следа
  const i=SKID.i; SKID.i=(i+1)%SKID.n; const p=SKID.pos, o=i*18, Y=0.05;
  p[o]=ax+ox;p[o+1]=Y;p[o+2]=az+oz;   p[o+3]=ax-ox;p[o+4]=Y;p[o+5]=az-oz; p[o+6]=bx-ox;p[o+7]=Y;p[o+8]=bz-oz;
  p[o+9]=ax+ox;p[o+10]=Y;p[o+11]=az+oz; p[o+12]=bx-ox;p[o+13]=Y;p[o+14]=bz-oz; p[o+15]=bx+ox;p[o+16]=Y;p[o+17]=bz+oz;
  SKID.dirty=true;
}
// Дым: кольцевой пул точек со «свечением-картой», цвет гаснет экспонентой →
// серое облачко тает, альфа материала постоянна (per-vertex alpha в r128 points нет)
const SMOKE={n:170,i:0};
SMOKE.pos=new Float32Array(SMOKE.n*3); SMOKE.col=new Float32Array(SMOKE.n*3); SMOKE.vel=new Float32Array(SMOKE.n*3); SMOKE.life=new Float32Array(SMOKE.n);
SMOKE.inv=new Float32Array(SMOKE.n); SMOKE.inv.fill(1.8);   // FB46-4: темпgaшения цвета на частицу (длинноживые — медленнее)
(function(){
  for(let i=0;i<SMOKE.n;i++) SMOKE.pos[i*3+1]=-999;            // «мёртвые» частицы под землёй
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(SMOKE.pos,3));
  g.setAttribute('color',new THREE.BufferAttribute(SMOKE.col,3));
  const m=new THREE.Points(g,new THREE.PointsMaterial({size:1.35,map:glowT,vertexColors:true,transparent:true,opacity:0.38,depthWrite:false,sizeAttenuation:true}));
  m.frustumCulled=false; scene.add(m); SMOKE.geo=g;
})();
// ============================================================
// АВАРИИ ТРАФИКА (фидбек «город живой»): раз в 70-140 с две соседние
// кинематические машины «не поделили дорогу» — задняя догоняет переднюю:
// knock-физика обоим, дым, водители выпрыгивают и разбегаются
// (spawnDriverFlee), после knock обе ресинхронятся на полосы и разъезжаются.
// Только на виду (<150 м от игрока), вне сюжета и финального кадра —
// постановочным сценам сюжета случайные аварии не нужны.
// ============================================================
let accT=R(50,110);
function updateAccidents(dt,now){
  if(STORY.on||ENDCAM.on) return;
  accT-=dt;
  if(accT>0) return;
  accT=R(70,140);
  const ps=playerState;
  let rear=null, front=null;
  // Аудит-1b/отсев: NaN-отсев пары аварии — пара к аудиту-1 в 14_main (исключение вертолёта из препятствия
  // трафику): машина с NaN в позиции/курсе/t НЕ должна становиться парой аварии — сравнение с NaN всегда
  // false, и сломанная машина проскакивает гейт дистанции, затем авария пишет ей NaN-скорость
  // (fx=Math.sin(NaN yv)). isFinite(undefined)=false: t/line/lane/dirIdx обязательны (front.t=rear.t+5,
  // постановка по line), yv — только если есть (чистый кинематический трафик без yv), rotation.y — у всех
  const ok=(c)=>c&&!c.cop&&!c.dead&&!c.player&&!c.mission&&!c.racer&&!c.showcar&&!c.turn&&!c.copPursuit&&!c.van&&(c.knockT||0)<=0
    &&isFinite(c.g.position.x)&&isFinite(c.g.position.z)&&isFinite(c.t)
    &&isFinite(c.line)&&isFinite(c.lane)&&isFinite(c.dirIdx)
    &&(c.yv===undefined||isFinite(c.yv))&&isFinite(c.g.rotation.y);   // !c.van: спектакль не трогает инкассатора (drunkSpawn его тоже исключает)
  for(const c of cars){
    if(!ok(c)) continue;
    const dx=c.g.position.x-ps.x, dz=c.g.position.z-ps.z;
    if(!(dx*dx+dz*dz<=22500)) continue;   // Аудит-1b/гейт: 150 м — авария на виду; !(...<=...) отсекает и NaN (координаты ps/машины): сравнение с NaN false — сломанная машина проскакивала бы гейт
    rear=c; break;
  }
  if(!rear){ accT=R(8,20); return; }   // рядом едущих нет — скоро попробуем снова
  // «передняя» — любая другая машина, подставляем её в 5 м впереди по курсу
  // (машины на одной полоре в 4-9 м друг от друга — редкость, спектакль не случился бы)
  for(const f of cars){ if(f!==rear&&ok(f)){ front=f; break; } }
  if(!front){ accT=R(8,20); return; }
  front.horiz=rear.horiz; front.line=rear.line; front.lane=rear.lane; front.dirIdx=rear.dirIdx;
  front.t=rear.t+5;
  if(front.horiz) front.g.position.set(front.t,0,front.line+(front.dirIdx>0?front.lane:-front.lane));
  else front.g.position.set(front.line+(front.dirIdx>0?-front.lane:front.lane),0,front.t);
  front.g.rotation.y=front.horiz?(front.dirIdx>0?0:Math.PI):(front.dirIdx>0?-Math.PI/2:Math.PI/2);
  rear.yv=rear.yv!==undefined?rear.yv:(rear.g.rotation.y||0)+Math.PI/2;
  front.yv=front.yv!==undefined?front.yv:(front.g.rotation.y||0)+Math.PI/2;
  const fx=Math.sin(rear.yv), fz=Math.cos(rear.yv);
  rear.knockT=1.5; front.knockT=1.1;
  rear.vx=fx*2; rear.vz=fz*2; rear.vf=2; rear.spd=2;
  front.vx=fx*4.5; front.vz=fz*4.5; front.vf=4.5; front.spd=4.5;
  const mx=(rear.g.position.x+front.g.position.x)/2, mz=(rear.g.position.z+front.g.position.z)/2;
  spawnSmoke(mx,mz,0,0,true);
  spawnSmoke(mx+R(-1,1),mz+R(-1,1),0.5,0.5,false);
  const pd2=(ps.x-mx)*(ps.x-mx)+(ps.z-mz)*(ps.z-mz);
  if(pd2<3600) thudSound(1);
  spawnDriverFlee(rear); spawnDriverFlee(front);
}
function spawnSmoke(x,z,vx,vz,dark,y,lm){   // ФБ25: y — необязательная высота старта (труба паровоза); FB46-4: lm — множитель жизни (дым STARHAVEN)
  const i=SMOKE.i; SMOKE.i=(i+1)%SMOKE.n; const o=i*3;
  SMOKE.pos[o]=x; SMOKE.pos[o+1]=y||0.45; SMOKE.pos[o+2]=z;
  SMOKE.vel[o]=vx*0.3+R(-0.5,0.5); SMOKE.vel[o+1]=(dark?1.3:0.9)+R(0,0.7); SMOKE.vel[o+2]=vz*0.3+R(-0.5,0.5);
  SMOKE.life[i]=((dark?1.3:0.9)+R(0,0.6))*(lm||1);   // FB46-4: долгая жизнь — облако стоит, а не тает за секунду
  SMOKE.inv[i]=1.8/(lm||1);   // FB46-4: гашение цвета делится на lm — иначе за секунду цвет 0.72->0.12 и частица невидима
  const c=dark?0.24:0.72;   // чёрный масляный дым горящей тачки — видно издалека
  SMOKE.col[o]=SMOKE.col[o+1]=SMOKE.col[o+2]=c;
}
function updateSmoke(dt){
  let any=false;
  for(let i=0;i<SMOKE.n;i++){
    if(SMOKE.life[i]<=0) continue; any=true;
    SMOKE.life[i]-=dt; const o=i*3;
    SMOKE.pos[o]+=SMOKE.vel[o]*dt; SMOKE.pos[o+1]+=SMOKE.vel[o+1]*dt; SMOKE.pos[o+2]+=SMOKE.vel[o+2]*dt;
    const k=Math.exp(-SMOKE.inv[i]*dt); SMOKE.col[o]*=k; SMOKE.col[o+1]*=k; SMOKE.col[o+2]*=k;   // FB46-4: темп на частицу
    if(SMOKE.life[i]<=0) SMOKE.pos[o+1]=-999;
  }
  if(any){ SMOKE.geo.attributes.position.needsUpdate=true; SMOKE.geo.attributes.color.needsUpdate=true; }
  if(SKID.dirty){ SKID.mesh.geometry.attributes.position.needsUpdate=true; SKID.dirty=false; }
}
// =====================================================================
// ШАГ 3b: КЛАДБИЩЕ МАШИН — клетка (12,4): x 631..669, z 215..253.
// 16 остовов из существующей геометрии кузова (carGeoS.body/cabin): ржавые,
// без колёс, часть перевёрнута/в стопке; два — сгоревшие (charredMat).
// Просеки: север-юг x 648..654, восток-запад z 233..239. Коллайдеры _c3b
// (габарит +0.1 м). Строится ЗДЕСЬ, потому что carGeoS объявлена выше в этом
// файле (в 02 её ещё нет — TDZ).
// =====================================================================
(function(){
  const Y=PLAT_H;
  const huskRust=new THREE.MeshStandardMaterial({color:0x7c4526,roughness:0.95,metalness:0.12});
  const rustB=[],charB=[],tireB=[];
  // [x, z, yaw, перевёрнут, в стопке, сгорел, кабина]
  const HUSKS=[
    [634.5,219.5,0,0,0,0,1],[639.3,219.5,0,0,0,0,1],[644.1,219.5,0,0,0,0,0],
    [645.8,227.5,Math.PI/2,1,0,1,0],
    [657.0,219.5,0,0,0,0,1],[661.8,219.5,0,0,0,0,0],[666.4,219.5,0,0,0,0,1],
    [658.0,228.0,Math.PI/2,1,0,0,0],
    [634.5,243.0,0,0,0,0,1],[639.3,243.0,0,0,0,0,0],[644.1,243.0,0,0,0,0,1],
    [645.9,249.3,Math.PI/2,0,0,0,0],[645.9,249.3,Math.PI/2,0,1,0,1],
    [658.0,243.5,Math.PI/2,0,0,0,0],[663.5,248.5,Math.PI/2,0,0,0,1],
    [666.0,241.5,0,1,0,1,0]
  ];
  for(const h of HUSKS){
    const hx=h[0], hz=h[1], yaw=h[2], flip=h[3], stack=h[4], ch=h[5], cab=h[6];
    const dy=flip?1.20:(stack?0.50:-0.24);   // кузов в геометрии занимает y 0.36..1.08
    const ox=stack?0.12:0, oz=stack?0.10:0;
    const bg=carGeoS.body.clone();
    if(flip) bg.rotateZ(Math.PI);
    if(yaw) bg.rotateY(yaw);
    bg.translate(hx+ox,dy,hz+oz);
    (ch?charB:rustB).push(bg);
    if(cab&&!flip){ const cg=carGeoS.cabin.clone();
      if(yaw) cg.rotateY(yaw);
      cg.translate(hx+ox,dy,hz+oz);
      (ch?charB:rustB).push(cg); }
    // коллайдер: габарит (yaw 0: 4.3×1.85; yaw π/2 — меняется местами) + 0.1 м
    const hw=yaw?1.03:2.25, hd=yaw?2.25:1.03;
    colliderRects.push({x0:hx-hw,z0:hz-hd,x1:hx+hw,z1:hz+hd,h:stack?1.70:(cab?1.45:0.95),_c3b:1});
  }
  const mR=addMerged(rustB,huskRust,true,false,true);   // ПЕРФ-P1: noStatic — результат присваивается
  if(mR)mR.userData.m3b='husk';
  const mC=addMerged(charB,charredMat,true,false,true);   // ПЕРФ-P1: noStatic — результат присваивается
  if(mC)mC.userData.m3b='husk';
  // полускрытые шины в просеках
  for(const t of [[650.5,225.5],[651.0,241.0],[640.0,235.5],[660.5,236.0],[643.0,236.5]]){
    const tg=new THREE.TorusGeometry(0.34,0.13,6,12); tg.rotateX(Math.PI/2); tg.translate(t[0],Y+0.10,t[1]); tireB.push(tg);
  }
  addMerged(tireB,wheelMat,false);
  // вывеска «КЛАДБИЩЕ МАШИН» (две плоскости спина-к-спине — урок «зеркальные вывески»)
  const [cvS,cxS]=cvw(512,128);
  cxS.fillStyle='#151009'; cxS.fillRect(0,0,512,128);
  cxS.strokeStyle='#c9662a'; cxS.lineWidth=6; cxS.strokeRect(8,8,496,112);
  cxS.textAlign='center'; cxS.textBaseline='middle';
  cxS.font='900 54px Arial';
  let twS=cxS.measureText('КЛАДБИЩЕ МАШИН').width;
  if(twS>456) cxS.font='900 '+Math.floor(54*456/twS)+'px Arial';   // урок «ГОРОДСКАЯ БОЛЬНИЦА»
  cxS.fillStyle='#e07840'; cxS.fillText('КЛАДБИЩЕ МАШИН',256,66);
  const signTex=new THREE.CanvasTexture(cvS);
  const post=CYL(0.09,0.11,3.0,6); post.translate(633.0,Y+1.5,216.6);
  addMerged([post],new THREE.MeshStandardMaterial({color:0x5a5148,roughness:0.8}),false);
  colliderRects.push({x0:632.89,z0:216.49,x1:633.11,z1:216.71,h:3.16,_c3b:1});
  const sgA=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),rawColorMat(new THREE.MeshBasicMaterial({map:signTex}),'d3bGraveA'));
  sgA.position.set(633.0,2.75,216.58); sgA.rotation.y=Math.PI; scene.add(sgA);
  const sgB=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),rawColorMat(new THREE.MeshBasicMaterial({map:signTex}),'d3bGraveB'));
  sgB.position.set(633.0,2.75,216.62); scene.add(sgB);
  LM_MARKS.push({x:650,z:234,label:'КЛАДБИЩЕ',col:'#c9662a'});
})();
// PATCH-CARS-DEADCODE-2026-12-15: удалён мёртвый код (carGeoT/carGeoSport/carGeoCoupe/wheelPos/driverGeo/driverMat/wheelTireGeoP/wheelRimGeoP/rims/SMOKE.any), погашение мигалок мёртвой коп-машины, запас огней NCARS+40, allBeams-чистка, modelBody у выбитых паркованных.
