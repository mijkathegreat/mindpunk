// ============================================================
// NEON GRID — 06_jobs: тайники, курьерские заказы, такси, уличные гонки
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// ТАЙНИКИ НА КРЫШАХ (10 рукотворных точек; y = groundY — верх любого здания).
// Подсказка-миникарта открывается после ПЕРВОЙ зачистки двора банды (фидбек).
// До того — их можно найти только глазами: янтарный куб + гало.
// ============================================================
const STASH_PTS=[[214,192],[336,241],[286,177],[172,230],[26,436],[392,13],[306,130],[130,64],[410,350],[80,180]];   // [0] не [232,246]: roofSnap возвращает ЦЕНТР ближайшей крыши — на офисе это точка вертолёта (тайник под ним); теперь ближайшая крыша — клуба. [1] — пол пентхауса Arasaka (у плиты нет floorRect: тайник тонул в корпусе)
const stashes=[];
// ФБ105-7: сундук с крышкой и слитками золота вместо светящегося кирпича (emissive-коробка)
const stashWoodMat=new THREE.MeshStandardMaterial({color:0x6b4a2a,roughness:0.82});
const stashGoldMat=new THREE.MeshStandardMaterial({color:0xffc93c,roughness:0.28,metalness:0.9,emissive:0x442f00,emissiveIntensity:0.6});
const stashBodyGeo=new THREE.BoxGeometry(0.62,0.34,0.46);
const stashLidGeo=new THREE.BoxGeometry(0.64,0.1,0.48);
const stashIngotGeo=new THREE.BoxGeometry(0.16,0.07,0.09);
const STASH={hinted:false,got:0};
(function stashBuild(){
  // точка могла попасть в двор между домами деления квартала — снапим к центру
  // ближайшей НАСТОЯЩЕЙ крыши (floorRect h>=6), без дублей на одном здании
  const taken=[];
  function isRoofTop(cx,cz,h){   // над этим центром нет пола выше — иначе это межэтаж, а не крыша
    for(const fr2 of floorRects){
      if(fr2.h<=h) continue;
      if(cx<=fr2.x0||cx>=fr2.x1||cz<=fr2.z0||cz>=fr2.z1) continue;
      let holed=false;
      if(fr2.holes) for(const o of fr2.holes){ if(cx>o.x0&&cx<o.x1&&cz>o.z0&&cz<o.z1) holed=true; }
      if(!holed) return false;
    }
    return true;
  }
  function roofSnap(x,z){
    let best=null,bd=1e9;
    for(const fr of floorRects){
      if(fr.h<6) continue;
      const w=fr.x1-fr.x0, d=fr.z1-fr.z0;
      if(w<6||d<6) continue;
      if(x<fr.x0-9||x>fr.x1+9||z<fr.z0-9||z>fr.z1+9) continue;
      const cx=(fr.x0+fr.x1)/2, cz=(fr.z0+fr.z1)/2;
      for(const t of taken){ if(Math.abs(t[0]-cx)<2&&Math.abs(t[1]-cz)<2) return null; }   // эта крыша уже занята
      if(!isRoofTop(cx,cz,fr.h)) continue;
      const dd=Math.hypot(cx-x,cz-z);
      if(dd<bd){bd=dd;best=[cx,cz,fr.h];}
    }
    return best;
  }
  for(const [sx,sz] of STASH_PTS){
    const snap=roofSnap(sx,sz);
    if(!snap) continue;
    const [cx,cz,y]=snap; taken.push([cx,cz]);
    const grp=new THREE.Group();
    const body=new THREE.Mesh(stashBodyGeo,stashWoodMat); body.position.set(0,0.17,0);
    const lid=new THREE.Mesh(stashLidGeo,stashWoodMat); lid.position.set(0,0.38,-0.06); lid.rotation.x=-0.35;   // приоткрытая крышка
    grp.add(body,lid);
    for(let gi2=0;gi2<3;gi2++){ const ig=new THREE.Mesh(stashIngotGeo,stashGoldMat);
      ig.position.set(-0.14+gi2*0.14,0.36+gi2*0.015,0.06-gi2*0.05); ig.rotation.y=gi2*0.5; grp.add(ig); }
    grp.position.set(cx,y,cz); grp.castShadow=false;
    const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffb24a,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.32}));
    spr.scale.setScalar(0.9); spr.position.set(cx,y+0.62,cz);   // маяк мягче прежнего блоба 1.6 («уродские ... без глитча»)
    scene.add(grp,spr);
    stashes.push({x:cx,z:cz,y,crate:grp,spr,opened:false});
  }
})();
function stashInteract(){   // E-цепочка на ногах: вскрыть тайник под ногами
  const ps=playerState;
  for(const st of stashes){
    if(st.opened) continue;
    if(Math.abs(ps.x-st.x)>2.6||Math.abs(ps.z-st.z)>2.6) continue;
    if(Math.abs(ps.y-st.y)>2.5) continue;   // надо стоять НА той крыше
    st.opened=true; STASH.got++;
    st.crate.visible=false; st.spr.visible=false;
    const got=180+RI(0,240);
    money+=got; updateMoneyHUD(); coinSound();
    showMsg('ТАЙНИК ВСКРЫТ · +$'+got+' · осталось на крышах: '+(stashes.length-STASH.got),4);
    return true;
  }
  return false;
}

function stoRepair(){
  if(!driving){ sto.msg='Сядь в машину — чиним её.'; stoRender(); return; }
  if((driving.carHp===undefined?100:driving.carHp)>=100&&driving.fireT===undefined){ sto.msg='Кузов целый — нечего чинить.'; stoRender(); return; }
  if(money<300){ sto.msg='Не хватает $'+(300-money)+' на ремонт!'; stoRender(); return; }
  money-=300; updateMoneyHUD();
  driving.carHp=100; delete driving.fireT; delete driving.fireByPlayer; driving._smT=0;
  carRepairVisual(driving);   // вмятины, бамперы, трещины — прочь
  if(driving.fireSpr){ driving.g.remove(driving.fireSpr); driving.fireSpr=undefined; }   // пламя — группа с общими материалами: только снять (аудит-2: .material.dispose() из спрайтовой эпохи — у Group нет material, TypeError рвал хвост stoRepair)
  sto.msg='ОТРЕМОНТИРОВАНА: кузов выправлен, мотор как новый.'; buySound(); stoRender();
}
function stoKey(e){
  if(e.code==='KeyQ'||e.code==='Escape'){ stoClose(); return; }
  if(e.code==='KeyE'||e.code==='Enter'||e.code==='NumpadEnter') stoGlow();
  if(e.code==='Digit9'||e.code==='Numpad9'){ stoHide(); return; }
  if(e.code==='Digit0'||e.code==='Numpad0'){ stoNitro(); return; }
  if(e.code==='KeyR'){ stoRepair(); return; }
  if(e.code==='KeyC'){ stoCoupe(); return; }
  if(e.code==='KeyG'){ stoGarage(); return; }
  const m=/^(Digit|Numpad)([1-8])$/.exec(e.code);
  if(m) stoPaint(+m[2]-1);
}
function stoInteract(){
  if(sto.open||casino.open||shop.open||busted) return false;
  if(!driving||driving.type==='heli') return false;
  return inStoBay(playerState.x,playerState.z)?stoOpen():false;
}
(function stoBayBuild(){   // бокс во дворе + въездная разметка + вывеска у дороги
  const gm=new THREE.MeshBasicMaterial({color:0x2fd8c8,toneMapped:false});
  const geos=[];
  const strip=(w,h,d,x,y,z)=>{ const g=new THREE.BoxGeometry(w,h,d); g.translate(x,y,z); geos.push(g); };
  strip(8.2,0.05,0.22,183.4,0.21,180.8);   // границы бокса (двор — плита 0.16)
  strip(8.2,0.05,0.22,183.4,0.21,187.2);
  strip(0.22,0.05,6.8,179.7,0.21,184);
  strip(0.22,0.05,6.8,187.1,0.21,184);
  strip(0.2,0.04,17,176.4,0.035,203.5);    // въездная полоса — уже асфальт (y=0)
  strip(0.2,0.04,17,179.8,0.035,203.5);
  scene.add(new THREE.Mesh(mergeGeos(geos),gm));
  const sign=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.55,0.1),
    new THREE.MeshBasicMaterial({color:0x39ff70,toneMapped:false}));
  // AUDIT-STO-SIGN: столбы вывески СТО стояли В ПОЛОСЕ авеню z=208 (z=213.05 — проезжая
  // часть [201,215]; та же ошибка, что уже исправлена у стартовых столбиков гонки ниже).
  // Вывеска со столбами перенесена на тротуар перед аллеей «КИССИНТЕН»: плита квартала (3,4)
  // начинается с z=215, основание столбов на PLAT_H (образец — стартовые столбики, CYL отцентрован).
  // Сдвиг по x на 1 м к западу: вывеска «КИССИНТЕН» аллеи занимает x 178.9-185.1 при z=216.6 —
  // пересечения нет. Парковка бровки (z=214, кузов до ~215.03) и угловые фонари (x 163.5/200.5) не задеты.
  sign.position.set(177,4.6,216.2); scene.add(sign);
  const pg=new THREE.BoxGeometry(0.09,4.6,0.09); pg.translate(176,PLAT_H+2.3,216.15);
  const pg2=new THREE.BoxGeometry(0.09,4.6,0.09); pg2.translate(178,PLAT_H+2.3,216.15);
  scene.add(new THREE.Mesh(mergeGeos([pg,pg2]),new THREE.MeshBasicMaterial({color:0x14161a})));
})();
// ---------- миссия «Феникс»: угнать особую тачку и пригнать к клубу ----------
const missionEl=document.getElementById('mission');
const promptEl=document.getElementById('prompt');
const objEl=document.getElementById('objhud');
const missionSpot={x:226,z:171.6};                    // у бара, где стоит бармен
const missionZone={x0:225,x1:241,z0:196.5,z1:203.5};  // зона сдачи у входа клуба
const mission={open:false,state:'idle',car:null,blip:{x:0,z:0},cdUntil:0};
let promptKey='', objKey='__init';
const missionZoneMesh=(function(){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(missionZone.x1-missionZone.x0,missionZone.z1-missionZone.z0),
    new THREE.MeshBasicMaterial({color:0xffd24a,transparent:true,opacity:0.16,depthWrite:false}));
  m.rotation.x=-Math.PI/2;
  m.position.set((missionZone.x0+missionZone.x1)/2,0.035,(missionZone.z0+missionZone.z1)/2);
  m.visible=false; scene.add(m); return m;
})();
// Синглтоны «Феникс»: краску и маяк-столб НЕ аллоцировать на каждый вызов — замена старой
// машины (missionKey) снимает группу со сцены без dispose: всё общее диспозить нельзя
// (инвариант CAR_SHARED_GEO, 03:212). paintCar этот материал не матчит (нет bodyFlag) — клон не появляется.
const PHOENIX_MAT=new THREE.MeshStandardMaterial({color:0xd8b23a,metalness:0.7,roughness:0.24,emissive:0x3a2600,emissiveIntensity:0.6,normalMap:grungeNrm,normalScale:new THREE.Vector2(0.3,0.3)});   // FB45-livery: БЕЗ атласа — чистый цвет краски (ливрея кита = «блямба» на личных машинах)
const PHOENIX_BEACON_GEO=new THREE.CylinderGeometry(0.4,0.4,26,8,1,true);
const PHOENIX_BEACON_MAT=new THREE.MeshBasicMaterial({color:0xffd24a,transparent:true,opacity:0.56,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide}); // ФБ53-GPU: полая трубка при depthWrite:false и DoubleSide бленлит обе стенки в один пиксель (2x фрагментов); FrontSide(внешняя грань)+двойной opacity = та же аддитивная плотность вдвое дешевле. toneMapped здесь (в отличие от курьера/такси) не меняет счёт: тонмаппинг — до умножения на альфу
function spawnMissionCar(x,z){
  const M=CAR_MODELS.race;   // KITBACK: «Феникс» на форме race-кузова кита
  const g=new THREE.Group();
  const spMat=PHOENIX_MAT;
  carModelAdd(M,g,spMat);
  const wheels=(WHEELS_PROC?procWheelsFrom:carWheelsFrom)(M,g);   // FB51C: дефолт-гейт процедурных колёс (был прямой вызов кита в обход WHEELS_PROC)
  // ФБ49-2: КОНУСОВ У МАШИНЫ ИГРОКА БОЛЬШЕ НЕТ («Феникс» — машина игрока):
  // аддитивные beam-меши убраны — свет только реальным SpotLight (headLights[0],
  // форс в 14_main) + эмиссия оптики.
  // световой столб-маяк: тачку видно издалека (геометрия/материал — общие синглтоны)
  const beacon=new THREE.Mesh(PHOENIX_BEACON_GEO,PHOENIX_BEACON_MAT);
  beacon.position.y=14; beacon.userData.beacon=true; g.add(beacon);
  g.position.set(x,0,z);
  scene.add(g);
  const {bg,doorL,doorR}=tuneCarBody(g,-0.425,spMat,M.side+0.03);
  const c={g,horiz:true,line:z,lane:0,dirIdx:1,spd:0,t:x,L:M.L,truck:false,wheels,wheelsM:M,bodyG:bg,doorL,doorR,player:true,mission:true,hitRy:0,hitHl:M.L*0.5+0.3,beacon};
  vehReset(c,Math.PI/2); // смотрит вдоль +X (как у трафика с rotY=0) — готово к vehStep
  cars.push(c);
  carIdxRegister(c);   // миссионная «Феникс» — тоже мишень (хоть и берём только целой)
  return c;
}
function missionRender(){
  let txt='';
  if(mission.state==='idle'){
    txt='<div class="pmsg">«Дело есть, гостчик. На востоке брошена тачка — <b>«Феникс»</b>, золотая, особая. Угони её и пригони к входу клуба целой. Сигнализация поднимет весь район — копы будут злые. Награда — <b style="color:#ffd94a">$5000</b>. По рукам?»</div>'+
        '<div class="pkeys">E — СОГЛАСИТЬСЯ · Q — ОТКАЗАТЬСЯ</div>';
  } else {
    txt='<div class="pmsg">Метка на миникарте (M — весь город). Тачку — целой, иначе бармен расстроится.</div><div class="pkeys">Q — ЗАКРЫТЬ</div>';
  }
  missionEl.innerHTML='<h2>Бармен · Дело</h2>'+txt;
}
function openMission(){ mission.open=true; missionEl.style.display='block'; missionRender(); if(document.exitPointerLock) document.exitPointerLock(); return true; }
function closeMission(){ mission.open=false; missionEl.style.display='none'; }
function missionInteract(){
  if(mission.open||casino.open||shop.open||busted) return false;
  // во время сюжета «Феникс» у бармена недоступен: бармен не может одновременно
  // ждать кассету/ракетницу и предлагать угон — два квеста из одной точки путали
  if(STORY.on) return false;
  const p=playerState;
  if(Math.abs(p.x-missionSpot.x)<2.6 && Math.abs(p.z-missionSpot.z)<2.8 && p.y<PLAT_H+2){
    if(performance.now()<mission.cdUntil){ showMsg('БАРМЕН: «ПОКА ЗАБУДЬ — ШУХЕР НЕ УЛЁГСЯ»',3); return true; }
    return openMission();
  }
  return false;
}
function missionKey(e){
  if(e.code==='KeyQ'||e.code==='Escape'){ closeMission(); return; }
  if((e.code==='KeyE'||e.code==='Enter') && mission.state==='idle' && performance.now()>=mission.cdUntil){
    // старый «Феникс» (уже сданный) убираем — он всегда один
    if(mission.car&&!mission.car.dead&&driving!==mission.car){
      carTargetsDrop(mission.car.g);
      if(mission.car._dmg){ mission.car._dmg.mesh.geometry.dispose(); delete mission.car._dmg; }   // клон от вмятин — единственная уникальная геометрия машины; общие (carGeoS/маяк/краска) не диспозим
      if(mission.car.glowMesh){ mission.car.g.remove(mission.car.glowMesh); mission.car.glowMesh.geometry.dispose(); mission.car.glowMesh.material.dispose(); mission.car.glowMesh=null; }   // FB79-D: неон старого «Феникса» не диспозился (glowMesh создаёт stoGlowApply, 05 — геометрия/материал уникальны для машины); underglowTex ОБЩИЙ — не диспозим; зеркало stoGlowOff (05)
      scene.remove(mission.car.g);
      const ci=cars.indexOf(mission.car); if(ci>=0) carsRemoveStable(ci);   // без сдвига carIdx остальных
    }
    const pts=[[60,52],[416,52],[52,416],[416,416],[260,3]];
    const pt=pts[RI(0,pts.length-1)];
    mission.car=spawnMissionCar(pt[0],pt[1]);
    mission.state='goto';
    closeMission();
    showMsg('МИССИЯ: УГОНИ «ФЕНИКС» — ЗОЛОТАЯ МЕТКА НА КАРТЕ',5);
  }
}
// ============================================================
// КУРЬЕРСКИЕ ЗАКАЗЫ MINDBOX — сайд-джоба в лор: ты сам становишься курьером
// цифровых личностей (коробка «едет до клиента», внутри — человек целиком).
// Пикап у южного тротуара Mindbox → циановая метка на карте → доставка по
// таймеру. Серия без провалов растит премию (+$150 за ступень), таймаут
// обнуляет. Во время сюжета недоступен (бармен не предлагает два дела сразу).
// Коробка — НЕ ребёнок player (секция executes раньше PLAYER: TDZ на const),
// она в scene и каждый кадр встаёт над головой.
// ============================================================
const CRUN={open:false,active:false,tLeft:0,streak:0,cdUntil:0,drop:null,pay:0,hudT:0,
  pick:{x:234.5,z:217.6}};
const CRUN_DROPS=[[233,156],[156,181],[183.5,198],[294,209],[94,208],[26,416],[416,26],[52,416],[416,416]];   // все точки — у улиц (двор СТО и центры дворов банд были за стенами — фидбек.playtest); клуб/магазин точки были ВНУТРИ зданий (клуб 219-247×167-195, магазин 167-195×167-195) — вынесены на дороги: (233,156) к северу от клуба, (156,181) к западу от магазина
const crunEl=document.getElementById('crun'), crunhudEl=document.getElementById('crunhud');
const crunBox=(function(){
  const m=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.26,0.34),
    new THREE.MeshStandardMaterial({color:0x2fd8c8,emissive:0x0a4a44,emissiveIntensity:0.9,roughness:0.4,metalness:0.2}));
  m.visible=false; m.userData.noHit=true; scene.add(m); return m;
})();
const crunBeacon=(function(){   // циановый столб над точкой сдачи: виден издалека
  const m=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,10,8,1,true),
    new THREE.MeshBasicMaterial({color:0x2fd8c8,transparent:true,opacity:0.44,
      blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,toneMapped:false})); // ФБ53-GPU: FrontSide+двойной opacity — см. PHOENIX_BEACON_MAT
  m.visible=false; scene.add(m); return m;
})();
function crunNearPick(){
  const p=playerState;
  return !STORY.on&&!CRUN.active&&Math.abs(p.x-CRUN.pick.x)<3&&Math.abs(p.z-CRUN.pick.z)<3&&p.y<PLAT_H+2;
}
function crunInteract(){
  if(CRUN.open||CRUN.active||casino.open||shop.open||sto.open||mission.open||busted) return false;
  if(performance.now()<CRUN.cdUntil) return false;
  return crunNearPick()?crunOpen():false;
}
function crunRender(){
  crunEl.innerHTML='<h2>Mindbox · Курьерская стойка</h2>'+
    '<div class="pmsg">«Свободная пара рук? Коробка едет до клиента. Что внутри — не спрашивают: '+
    '<b>цифровая личность, целиком</b>. Пропустишь таймер — клиент уйдёт к конкурентам».</div>'+
    '<div class="prow">СЕРИЯ: <b>'+CRUN.streak+'</b> · премия за серию: <b>+$'+(CRUN.streak*150)+'</b></div>'+
    '<div class="pkeys">E — ВЗЯТЬ ЗАКАЗ · Q — ОТКАЗАТЬСЯ</div>';
}
function crunOpen(){ CRUN.open=true; crunEl.style.display='block'; crunRender();
  if(document.exitPointerLock) document.exitPointerLock(); return true; }
function crunClose(){ CRUN.open=false; crunEl.style.display='none'; }
function crunAccept(){
  const d=CRUN_DROPS[RI(0,CRUN_DROPS.length-1)];
  CRUN.drop={x:d[0],z:d[1]};
  const dist=Math.hypot(d[0]-playerState.x,d[1]-playerState.z);
  CRUN.pay=400+Math.round(dist*1.6);
  CRUN.tLeft=dist/7.5+24;   // темп езды по городу с поворотами ~9-11 м/с + запас на светофоры
  CRUN.active=true; CRUN.hudT=0;
  crunBox.visible=true;
  crunBeacon.position.set(d[0],5,d[1]); crunBeacon.visible=true;
  crunClose();
  showMsg('ЗАКАЗ ПРИНЯТ — ЦИАНОВАЯ МЕТКА НА КАРТЕ',4);
}
function crunFail(){
  CRUN.active=false; CRUN.drop=null; CRUN.streak=0;
  crunBox.visible=false; crunBeacon.visible=false;
  CRUN.cdUntil=performance.now()+6000;
  showMsg('ЗАКАЗ СГОРЕЛ — КЛИЕНТ УШЁЛ. СЕРИЯ ОБНУЛЕНА',4);
}
function crunDeliver(){
  CRUN.active=false; CRUN.drop=null;
  crunBox.visible=false; crunBeacon.visible=false;
  const bonus=CRUN.streak*150, got=CRUN.pay+bonus;
  money+=got; updateMoneyHUD(); coinSound();
  CRUN.streak++; CRUN.cdUntil=performance.now()+5000;
  showMsg('ДОСТАВЛЕНО · +$'+got+(bonus?' · СЕРИЯ ×'+CRUN.streak:''),4);
}
function crunKey(e){
  if(e.code==='KeyQ'||e.code==='Escape'){ crunClose(); return; }
  if(e.code==='KeyE'||e.code==='Enter'||e.code==='NumpadEnter') crunAccept();
}
function updateCrun(dt,now){
  if(!CRUN.active){ crunhudEl.style.display='none'; return; }
  if(busted){ crunFail(); return; }   // арест — коробка изымается
  // коробка «едет» над головой курьера (scene-child: follow игрока)
  crunBox.position.set(playerState.x,playerState.y+2.15+Math.sin(now*0.004)*0.05,playerState.z);
  crunBox.rotation.y=now*0.001;
  // пульс маяка — по эталону storyBeacon (13:518): база + синус; материал у каждого маяка свой
  crunBeacon.material.opacity=0.22+0.06*Math.sin(now*0.004);
  CRUN.tLeft-=dt;
  if(CRUN.tLeft<=0){ crunFail(); return; }
  const d=Math.hypot(CRUN.drop.x-playerState.x,CRUN.drop.z-playerState.z);
  if(d<5){ crunDeliver(); return; }
  const mm=Math.floor(CRUN.tLeft/60), ss=Math.floor(CRUN.tLeft%60);
  crunhudEl.style.display='block';
  // innerHTML ~8 Гц по образцу race.hudT: таймер меняется раз в секунду — парсить HTML каждый кадр незачем
  CRUN.hudT-=dt;
  if(CRUN.hudT<=0){ CRUN.hudT=0.13;
    crunhudEl.innerHTML='ЗАКАЗ · ДОСТАВЬ КОРОБКУ → <b>$'+(CRUN.pay+CRUN.streak*150)+'</b> · '+
      '<b style="color:'+(CRUN.tLeft<10?'#ff5a5a':'#4dffc3')+'">'+mm+':'+(ss<10?'0':'')+ss+'</b>'+
      (CRUN.streak?' · СЕРИЯ '+CRUN.streak:'');
  }
}

// ============================================================
// ТАКСИ «ЖЁЛТЫЙ ФОНАРЬ» — стойка у клуба (226,197): подъезжаешь на машине,
// E — пассажир сам подходит, везёшь к точке (янтарный маячок + метка).
// Оплата 250+1.5·дист, серия до ×5. Таймер; арест/смерть/выход из машины — срыв.
// ============================================================
const TAXI={state:'idle',pass:null,walkT:0,drop:null,pay:0,tLeft:0,streak:0,cd:0,hudT:0,pickT:0};
const TAXI_STAND={x:226,z:197};
const TAXI_DROPS=[[300,209],[181,199],[294,209],[52,416],[416,416],[332,252],[52,234],[416,104],[130,414]];
const taxihudEl=document.getElementById('taxihud');
const TAXI_BEACON=(function(){   // янтарный столб над точкой высадки — как у курьера, другой цвет
  const m=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,10,8,1,true),
    new THREE.MeshBasicMaterial({color:0xffb24a,transparent:true,opacity:0.48,
      blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,toneMapped:false})); // ФБ53-GPU: FrontSide+двойной opacity — см. PHOENIX_BEACON_MAT
  m.visible=false; scene.add(m); return m;
})();
function taxiInteract(){
  if(TAXI.state!=='idle'||TAXI.cd>0||STORY.on) return false;
  if(!driving||driving.type==='heli') return false;
  if(Math.hypot(playerState.x-TAXI_STAND.x,playerState.z-TAXI_STAND.z)>8) return false;
  const {g,parts}=makeHuman(); scene.add(g);
  g.position.set(TAXI_STAND.x,PLAT_H,TAXI_STAND.z+2.2);
  TAXI.pass={g,parts};
  const d=TAXI_DROPS[RI(0,TAXI_DROPS.length-1)];
  TAXI.drop={x:d[0],z:d[1]};
  TAXI.state='pickup'; TAXI.hudT=0; TAXI.pickT=0;
  showMsg('ТАКСИ: ПАССАЖИР НА СТОЙКЕ — СТОЯНИ, ОН ПОДОЙДЁТ',3.5);
  return true;
}
function taxiFail(why){
  if(TAXI.state==='idle') return;   // смерть без активного заказа (dieByCops) не срывает стойку
  TAXI.state='leaving'; TAXI.walkT=2.2; TAXI.drop=null; TAXI.streak=0; TAXI.cd=6;
  if(TAXI.pass&&TAXI.pass.g){ TAXI.pass.g.visible=true; TAXI.pass.g.position.set(playerState.x+2,groundY(playerState.x+2,playerState.z,PLAT_H),playerState.z+2); }
  TAXI_BEACON.visible=false;
  showMsg('ПОЕЗДКА СОРВАНА — '+why+'. СЕРИЯ ОБНУЛЕНА',4);
}
function taxiDeliver(){
  const bonus=TAXI.streak*100, got=TAXI.pay+bonus;
  money+=got; updateMoneyHUD(); coinSound();
  TAXI.streak=Math.min(5,TAXI.streak+1); TAXI.cd=5;
  TAXI.state='leaving'; TAXI.walkT=2.5;
  if(TAXI.pass&&TAXI.pass.g){ TAXI.pass.g.visible=true; TAXI.pass.g.position.set(TAXI.drop.x+1.4,groundY(TAXI.drop.x+1.4,TAXI.drop.z+1.4,PLAT_H),TAXI.drop.z+1.4); }
  TAXI.drop=null; TAXI_BEACON.visible=false;
  showMsg('ВЫСАДКА · +$'+got+(bonus?' · СЕРИЯ ×'+TAXI.streak:''),4);
}
function updateTaxi(dt,now){
  if(TAXI.cd>0&&TAXI.state==='idle') TAXI.cd-=dt;
  if(TAXI.state==='pickup'){
    if(!driving||busted){ taxiFail(busted?'арест':'машина брошена у стойки'); return; }
    const p=TAXI.pass;
    const cx=driving.g.position.x, cz=driving.g.position.z;
    const dx=cx-p.g.position.x, dz=cz-p.g.position.z, d=Math.hypot(dx,dz);
    // срыв, если пассажир не догоняет: уехал далеко или ждал слишком долго — иначе заказ висит вечно
    // и блокирует стойку (taxiInteract требует state==='idle'). Пешком пассажир идёт 1.7 м/с.
    TAXI.pickT+=dt;
    if(d>16||TAXI.pickT>40){ taxiFail(d>16?'пассажир не догнал машину':'пассажир устал ждать'); return; }
    if(d<3.4){   // пассажир сел: точка и таймер
      TAXI.state='ride'; TAXI.hudT=0;
      p.g.visible=false;
      const dDrop=Math.hypot(TAXI.drop.x-cx,TAXI.drop.z-cz);
      TAXI.pay=250+Math.round(dDrop*1.5);
      TAXI.tLeft=dDrop/8.5+20;
      TAXI_BEACON.position.set(TAXI.drop.x,5,TAXI.drop.z); TAXI_BEACON.visible=true;
      showMsg('ПАССАЖИР В МАШИНЕ — ЯНТАРНАЯ МЕТКА НА КАРТЕ',3.5);
      return;   // посадка: HUD «пассажир идёт» в ветке ходьбы больше не показывается
    } else {
      const sp=1.7*dt;
      const cc=collide(p.g.position.x+dx/d*sp, p.g.position.z+dz/d*sp, 0.32, PLAT_H);
      p.g.position.set(cc[0],PLAT_H,cc[1]);
      p.g.rotation.y=Math.atan2(dx,dz);
    }
    taxihudEl.style.display='block';
    // innerHTML ~8 Гц по образцу race.hudT (строка константна — пишем изредка)
    TAXI.hudT-=dt;
    if(TAXI.hudT<=0){ TAXI.hudT=0.13; taxihudEl.innerHTML='ТАКСИ · ПАССАЖИР ИДЁТ К МАШИНЕ…'; }
  } else if(TAXI.state==='ride'){
    if(!driving||busted){ taxiFail(busted?'арест':'пассажир выставлен из брошенной тачки'); return; }
    TAXI.tLeft-=dt;
    if(TAXI.tLeft<=0){ taxiFail('пассажир больше не готов платить'); return; }
    // пульс маяка — по эталону storyBeacon (13:518): база + синус
    TAXI_BEACON.material.opacity=0.24+0.06*Math.sin(now*0.004);
    const d=Math.hypot(TAXI.drop.x-driving.g.position.x,TAXI.drop.z-driving.g.position.z);
    if(d<6&&Math.abs(driving.vf||0)<2){ taxiDeliver(); return; }
    const mm=Math.floor(TAXI.tLeft/60), ss=Math.floor(TAXI.tLeft%60);
    taxihudEl.style.display='block';
    // innerHTML ~8 Гц по образцу race.hudT: таймер меняется раз в секунду
    TAXI.hudT-=dt;
    if(TAXI.hudT<=0){ TAXI.hudT=0.13;
      taxihudEl.innerHTML='ТАКСИ · ДО ВЫСАДКИ → <b>$'+(TAXI.pay+TAXI.streak*100)+'</b> · '+
        '<b style="color:'+(TAXI.tLeft<10?'#ff5a5a':'#ffcb5a')+'">'+mm+':'+(ss<10?'0':'')+ss+'</b>'+
        (TAXI.streak?' · СЕРИЯ '+TAXI.streak:'');
    }
  } else if(TAXI.state==='leaving'){
    TAXI.walkT-=dt;
    if(TAXI.pass&&TAXI.pass.g){ TAXI.pass.g.position.x+=Math.sin(TAXI.pass.g.rotation.y)*1.2*dt; TAXI.pass.g.position.z+=Math.cos(TAXI.pass.g.rotation.y)*1.2*dt; }
    if(TAXI.walkT<=0){
      if(TAXI.pass&&TAXI.pass.g) scene.remove(TAXI.pass.g);
      TAXI.pass=null; TAXI.state='idle';
    }
    taxihudEl.style.display='none';
  } else taxihudEl.style.display='none';
}

// ============================================================
// STREET RACING (STREET RACE: START (94,208), 1 LAP AROUND BLOCKS, BET $100)
// ============================================================
// Circuit: rectangle x∈[104,312], z∈[104,208] — long straights along main avenues,
// checkpoints at corners (intersections at multiples of P). Rivals are three cars
// on the same physics as the player's with simple AI (braking before corners, rubber band).
// Regular traffic within the bbox is «taken off the street» for the duration of the race — the race is run on a clear track.
const RACE={BET:100, PRIZES:[600,200,100,0], COOLDOWN:20000,
  cps:[[312,208],[312,104],[104,104],[104,208]],          // order: B→C→D→A (A is the finish)
  start:{x:94,z:208},
  bbox:{x0:70,x1:340,z0:84,z1:228}};
const race={state:'idle', t:0, cd:0, cp:0, cdUntil:0, doneT:0, hudT:0, distP:0,
  rivals:[], starter:null, pc:null, pfin:0, result:''};
const raceActive=()=>race.state==='count'||race.state==='race';
function raceNear(x,z){ return Math.abs(x-RACE.start.x)<9&&Math.abs(z-RACE.start.z)<12; }
// traffic hidden during the race (also the «race taxi» — only when no one is in it):
// the player's own car is never hidden (can race in any car)
function raceHideCar(c){
  if(c===driving) return false;
  if(c.cop) return false;   // аудит-17a: копов гонкой не прячем — невидимый коп, который стреляет из окна и таранит, несправедлив; гонка убирает обычный трафик, но не погоню и не кордоны
  if(c.parkedDyne) return false; // летящую паркованную не прячем — иначе она не приземлится (parkLand в её ветке)
  if(c===race.starter) return true;
  if(!raceActive()) return false;
  const b=RACE.bbox, p=c.g.position;
  return p.x>b.x0&&p.x<b.x1&&p.z>b.z0&&p.z<b.z1;
}
function raceCarBoom(c){ if(raceActive()&&c===race.pc) endRace('<b>STREET RACING</b> — burned car — bet lost'); }
function cancelRace(msg){ if(raceActive()) endRace('<b>STREET RACING</b> — '+(msg||'race unfinished — bet lost')); }

// race car: visual identical to traffic, but lives in its own array (rivals)
// or as an additional element of `cars` (starter: hidden, but enterable for the loop)
function makeRacer(colorIdx){
  const M=CAR_MODELS.race;   // KITBACK: соперники на форме race-кузова кита
  const g=new THREE.Group();
  carModelAdd(M,g,carBodyMats[colorIdx]);
  const wheels=(WHEELS_PROC?procWheelsFrom:carWheelsFrom)(M,g);   // FB51C: дефолт-гейт процедурных колёс (был прямой вызов кита в обход WHEELS_PROC)
  const {bg,doorL,doorR}=tuneCarBody(g,-0.425,carBodyMats[colorIdx],M.side+0.03);
  g.visible=false; scene.add(g);
  return {g,L:M.L,wheels,wheelsM:M,bodyG:bg,doorL,doorR,racer:true,truck:false};   // FB51C: wheelsM — стартовый болид состоит в cars, без поля тумблер K его молча пропускал
}
race.rivals=[makeRacer(1),makeRacer(4),makeRacer(7)]; // blue, yellow, orange (CAR_COLORS[7]=0xd35400; purple is index 6)
(function(){
  const st=makeRacer(3); // «race taxi» — for those who came to the start on foot
  st.horiz=true; st.line=208; st.lane=3.6; st.dirIdx=1; st.spd=0; st.spd0=9; st.t=94;
  cars.push(st); race.starter=st;
})();

// rings-checkpoints: active green, passed ones faded; and start point (plate+banner)
const cpOnMat=new THREE.MeshBasicMaterial({color:0x3dffb0,toneMapped:false,transparent:true,opacity:0.85,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
const cpOffMat=new THREE.MeshBasicMaterial({color:0x1e6f52,toneMapped:false,transparent:true,opacity:0.35,depthWrite:false,side:THREE.DoubleSide});
const cpRings=RACE.cps.map(([cx,cz],i)=>{
  const g=new THREE.TorusGeometry(4.2,0.3,8,26);
  // ring perpendicular to entry direction: B,D entered along X, C,A along Z
  if(i===0||i===2) g.rotateY(Math.PI/2);
  const m=new THREE.Mesh(g,cpOffMat);
  m.position.set(cx,2.1,cz); m.visible=false; scene.add(m);
  return m;
});
// Полупрозрачные стрелки на подходах к поворотам B/C/D: когда кольцо не видно
// издалека, у направления нет подсказки — билборд-стрелка показывает поворот.
// Все повороты на кольце «правые», поэтому канва рисуется стрелкой вправо
// (именно так её видит подъезжающий водитель), спрайт виден с любой стороны
// Большие стрелки над дорогой: та же форма, что у шевронов, но экструдированная
// вертикальной «светящейся панелью». В отличие от спрайтов-билбордов они НИКОГДА
// не врут с направлением: ориентация зафиксирована в мировых координатах и указывает
// реальное направление поворота с любой точки обзора (билборд доворачивается к камере,
// и нарисованное «вправо» с другого ракурса оказывось «влево» — на этом и ловили).
const raceArrows=(function(){
  const P=[[1,0],[0,-1],[-1,0]], T=[[0,-1],[-1,0],[0,1]];
  const geos=[];
  for(let i=0;i<3;i++){
    const sh=new THREE.Shape();
    sh.moveTo(-4.2,-1.4); sh.lineTo(1.1,-1.4); sh.lineTo(1.1,-2.8); sh.lineTo(4.8,0);
    sh.lineTo(1.1,2.8); sh.lineTo(1.1,1.4); sh.lineTo(-4.2,1.4); sh.closePath();
    const g=new THREE.ExtrudeGeometry(sh,{depth:0.7,bevelEnabled:false}); // non-indexed — mergeGeos принимает как есть
    g.rotateZ(Math.atan2(-T[i][1],T[i][0])); // local +X → мировое направление поворота
    g.rotateX(-Math.PI/2);                   // плашмя; экструзия (local +Z) становится вертикальной панелью
    const cx=RACE.cps[i][0], cz=RACE.cps[i][1];
    g.translate(cx-P[i][0]*20,0.5,cz-P[i][1]*20);
    geos.push(g);
  }
  const m=new THREE.Mesh(mergeGeos(geos),new THREE.MeshBasicMaterial({color:0x45ffc0,toneMapped:false,transparent:true,opacity:0.55,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
  m.visible=false; scene.add(m); return m;
})();
// Шевроны, «нарисованные» на асфальте: большой поворотной стрелкой перед углом
// и «ты на верной дороге» после угла. Один статичный merged-меш, показывается
// только во время гонки — направление читается даже когда кольцо далеко.
const raceChevrons=(function(){
  const P=[[1,0],[0,-1],[-1,0]], T=[[0,-1],[-1,0],[0,1]];
  const geos=[];
  for(let i=0;i<3;i++){
    const cx=RACE.cps[i][0], cz=RACE.cps[i][1];
    const spots=[[cx-P[i][0]*22,cz-P[i][1]*22,T[i][0],T[i][1]],   // стрелка «поворачивай HERE» на подходе
                 [cx+T[i][0]*16,cz+T[i][1]*16,T[i][0],T[i][1]]];  // подтверждение после угла
    for(const [sx,sz,ddx,ddz] of spots){
      const sh=new THREE.Shape();
      sh.moveTo(-3.2,-1.1); sh.lineTo(0.8,-1.1); sh.lineTo(0.8,-2.2); sh.lineTo(3.6,0);
      sh.lineTo(0.8,2.2); sh.lineTo(0.8,1.1); sh.lineTo(-3.2,1.1); sh.closePath();
      const g=new THREE.ShapeGeometry(sh).toNonIndexed();
      // local +X → world dir (ddx,ddz): rotateZ(atan2(-dz,dx)) затем укладка плашмя
      g.rotateZ(Math.atan2(-ddz,ddx)); g.rotateX(-Math.PI/2);
      g.translate(sx,0.055,sz); geos.push(g);
    }
  }
  const m=new THREE.Mesh(mergeGeos(geos),new THREE.MeshBasicMaterial({color:0x3dffb0,toneMapped:false,transparent:true,opacity:0.5,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2}));
  m.visible=false; scene.add(m); return m;
})();
function raceCpShow(){
  for(let i=0;i<cpRings.length;i++){
    cpRings[i].visible=true;
    cpRings[i].material=(i===race.cp&&race.cp<4)?cpOnMat:cpOffMat;
  }
}
(function(){
  const pad=new THREE.Mesh(new THREE.RingGeometry(2.6,3.4,24).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0x39c8ff,toneMapped:false,transparent:true,opacity:0.5,depthWrite:false,side:THREE.DoubleSide}));
  pad.position.set(94,0.06,208); scene.add(pad);
  const c=document.createElement('canvas'); c.width=512; c.height=96;
  const x=c.getContext('2d');
  x.font='bold 46px Arial'; x.textAlign='center'; x.textBaseline='middle';
  x.shadowColor='#2fd8c8'; x.shadowBlur=18; x.fillStyle='#eafff9';
  x.fillText('STREET RACE',256,32);
  x.shadowBlur=8; x.font='bold 24px Arial'; x.fillStyle='#4dffc3';
  x.fillText('$100 — 1ST PLACE $600 · 1 LAP',256,70);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),toneMapped:false,transparent:true,depthWrite:false,fog:false}));
  sp.scale.set(9,1.7); sp.position.set(94,3.6,208); scene.add(sp);
  // two dark posts flanking the start — the plate geometry is merged in one mesh
  const posts=[];
  // столбы стояли на проезжей части: полоса авеню z=208 — [201,215] (ROAD=14), а столбы были на z=203/213 —
  // ровно там, по чему едет гонка. Перенесены на тротуар: |z-208|=8.5 — плиты кварталов (1,3) z 163-201
  // и (1,4) z 215-253, основание на PLAT_H (CYL отцентрован: y=PLAT_H+1.3 ставит низ на уровень плиты).
  for(const dz of [8.5,-8.5]){ const p=CYL(0.08,0.11,2.6,6); p.translate(94,PLAT_H+1.3,208+dz); posts.push(p); }
  const pm=new THREE.Mesh(mergeGeos(posts),charredMat); pm.castShadow=true; scene.add(pm);
})();

const raceHudEl=document.getElementById('race');
function raceBeep(hi){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  if(actx.state==='suspended'&&!AUDIO_PAUSE) actx.resume();
  const t0=actx.currentTime,o=actx.createOscillator(),g=actx.createGain();
  o.type='square'; o.frequency.value=hi?1180:640;
  g.gain.setValueAtTime(0.08,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+(hi?0.3:0.12));
  o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0+(hi?0.31:0.13));
}catch(e){} }

function startRace(){
  // pole position is for the player (in whatever car they arrived); the starter car is for «on foot»
  if(!driving){ race.pc=race.starter; race.starter.player=true; driving=race.starter; player.g.visible=false; }
  else race.pc=driving;
  const all=[race.pc].concat(race.rivals);
  const slots=[[96,211.6],[96,204.4],[89,211.6],[89,204.4]];
  for(let i=0;i<4;i++){
    const c=all[i];
    c.g.visible=true;
    c.g.position.set(slots[i][0],0,slots[i][1]);
    vehReset(c,Math.PI/2); // facing +X along the avenue
    c.cp=0; c.cpt=0; c.distNext=999;
    if(c.wheels&&c.wheels.length>2){ c.wheels[0].rotation.y=0; c.wheels[1].rotation.y=0; }
  }
  money-=RACE.BET; updateMoneyHUD();
  playerState.yaw=Math.PI/2; // camera looks along the start
  race.state='count'; race.cd=3.6; race.t=0; race.cp=0; race.pfin=0; race.distP=0; race.result=''; race.hudT=0;
  raceCpShow(); raceHudEl.style.display='block'; raceChevrons.visible=true; raceArrows.visible=true;
  showMsg('STREET RACING: BET $'+RACE.BET+' — 1ST PLACE $600, LAP AROUND BLOCKS B·C·D·A',4);
}
function endRace(resultHtml){
  race.state='done'; race.doneT=7; race.result=resultHtml; race.hudT=0;
  for(const m of cpRings) m.visible=false;
  raceArrows.visible=false;
  raceChevrons.visible=false;
  // traffic «returns to the street» by itself: raceHideCar stops reacting to bbox
}
// таблица зачётов (игрок + соперники, отсортированная) — общая для finishRace и HUD
function raceStandings(){
  const ent=[{me:true,cp:race.cp,dist:race.distP,fin:race.pfin}];
  for(const r of race.rivals) ent.push({me:false,cp:r.cp,dist:r.distNext,fin:r.cpt});
  ent.sort((a,b)=>{ if(a.cp>=4&&b.cp>=4) return a.fin-b.fin;
    if(a.cp>=4) return -1; if(b.cp>=4) return 1;
    if(b.cp!==a.cp) return b.cp-a.cp; return a.dist-b.dist; });
  return ent;
}
function finishRace(){
  const ent=raceStandings();
  const rank=ent.findIndex(e=>e.me)+1, pr=RACE.PRIZES[rank-1];
  let txt;
  if(rank===1){ money+=pr; updateMoneyHUD(); coinSound();
    txt='<div class="cdnum" style="font-size:26px">1ST PLACE!</div><b>+$'+pr+'</b>'; }
  else if(pr>0){ money+=pr; updateMoneyHUD(); buySound(); txt='<b>'+rank+'th place</b> · refund <b>+$'+pr+'</b>'; }
  else txt='<b>4th place</b> — the bet went to the starter';
  endRace('<b>STREET RACING</b> — '+txt+' · time '+race.t.toFixed(1)+' s');
}

function spinWheels(c,dt){ const sp=c.spd/0.36*dt; for(const w of c.wheels) w.rotation.z-=sp; }
function raceUpdate(dt,now){
  if(race.state==='done'){
    race.doneT-=dt;
    if(race.doneT<=0){
      race.state='idle'; race.cdUntil=now+RACE.COOLDOWN;
      for(const r of race.rivals) r.g.visible=false;
      raceHudEl.style.display='none';
    } else {
      // innerHTML ~8 Гц по образцу race.hudT (результат не меняется на всё время done)
      race.hudT-=dt;
      if(race.hudT<=0){ race.hudT=0.13; raceHudEl.innerHTML=race.result; }
    }
    for(const r of race.rivals){ if(!r.g.visible) continue; vehStep(r,dt,r.vf>5?-1:0,0,false); spinWheels(r,dt); }
    return;
  }
  if(!raceActive()) return;
  if(race.state==='count'){
    const prev=Math.ceil(race.cd); race.cd-=dt; const cur=Math.ceil(race.cd);
    if(cur!==prev){ if(cur>0) raceBeep(false); else raceBeep(true); }
    if(race.cd<=0) race.state='race';
    // innerHTML ~8 Гц по образцу race.hudT: цифра отсчёта меняется раз в секунду
    race.hudT-=dt;
    if(race.hudT<=0){ race.hudT=0.13;
      raceHudEl.innerHTML='<div class="cdnum">'+Math.max(1,Math.ceil(race.cd))+'</div><div style="margin-top:4px">1 lap · CP B·C·D·A · bet $100</div>';
    }
    for(const r of race.rivals){ vehStep(r,dt,0,0,false); spinWheels(r,dt); }
    return;
  }
  race.t+=dt;
  if(race.t>150){ cancelRace('time expired — bet lost'); return; }
  // аудит-17b: игрока больше нет в гоночной машине — слетел с байка (bikeEject гасит driving в null), умер,
  // вышел: чекпоинты считаются по кузову race.pc, а игрок пешком — гонка не может продолжаться
  // (до фикса висела до таймаута 150 с). Выход по E уже отсекается в 14_main; этот гейт ловит остальные способы.
  if(driving!==race.pc){ cancelRace(race.pc&&race.pc.bike?'fell off the bike mid-race — bet lost':'left the car mid-race — bet lost'); return; }
  // ----- rival AI: brake before corner, straight 29 m/s, rubber band for tightness -----
  for(const r of race.rivals){
    if(r.cp>=4){ vehStep(r,dt,r.vf>5?-1:0,0,false); spinWheels(r,dt); continue; }
    // застрял (врезался, завалился) — аркадный рестарт на последнем чекпоинте,
    // иначе один кривой поворот выводит гонку из игры навсегда
    if(r.vf<2){ r.stuckT=(r.stuckT||0)+dt;
      if(r.stuckT>3.5){
        const back=r.cp===0?[RACE.start.x+2,RACE.start.z+3.6]:RACE.cps[r.cp-1];
        const nxt=RACE.cps[Math.min(r.cp,3)];
        r.g.position.set(back[0],0,back[1]);
        vehReset(r,Math.atan2(nxt[0]-back[0],nxt[1]-back[1]));
        r.vx=Math.sin(r.yv)*8; r.vz=Math.cos(r.yv)*8; r.stuckT=0;
      } } else r.stuckT=0;
    const cx=RACE.cps[r.cp][0], cz=RACE.cps[r.cp][1];
    const dx=cx-r.g.position.x, dz=cz-r.g.position.z, dist=Math.hypot(dx,dz);
    r.distNext=dist;
    if(dist<7.5){ r.cp++; r.cpt=race.t; if(r.cp>=4){ vehStep(r,dt,-1,0,false); spinWheels(r,dt); continue; } }
    const kp=race.cp-race.distP/180, kr=r.cp-dist/180;
    const rb=1+CL((kp-kr)*0.05,-0.10,0.16);
    // скорость в поворот начинается тормозить заранее: плавная дуга вместо лобового
    const vmax=(dist<40?12+dist*0.425:29)*rb;
    const err=Math.atan2(Math.sin(Math.atan2(dx,dz)-r.yv),Math.cos(Math.atan2(dx,dz)-r.yv));
    let thr=r.vf<vmax-1?1:(r.vf>vmax+1.5?-1:0);
    for(const o of race.rivals){ if(o===r) continue; // someone is blocking ahead — ease off
      const odx=o.g.position.x-r.g.position.x, odz=o.g.position.z-r.g.position.z;
      const ahead=odx*Math.sin(r.yv)+odz*Math.cos(r.yv);
      const lat=Math.abs(odx*Math.cos(r.yv)-odz*Math.sin(r.yv));
      if(ahead>0&&ahead<7&&lat<2.2){ thr=-1; break; }
    }
    vehStep(r,dt,thr,CL(err*2.2,-1,1),false);
    spinWheels(r,dt);
  }
  // ----- player's checkpoints -----
  if(race.pc&&race.cp<4){
    const cx=RACE.cps[race.cp][0], cz=RACE.cps[race.cp][1];
    race.distP=Math.hypot(race.pc.g.position.x-cx,race.pc.g.position.z-cz);
    if(race.distP<7.5){ race.cp++; raceBeep(false); showMsg('CHECKPOINT '+race.cp+'/4',1.2); raceCpShow();
      if(race.cp>=4){ race.pfin=race.t; finishRace(); return; } }
  } else if(race.pc) race.distP=0;
  // ----- contacts: rival-player car. In racing, contact is a tool: push aside, exchange momentum -----
  if(driving){
    for(const r of race.rivals){
      const dx=r.g.position.x-driving.g.position.x, dz=r.g.position.z-driving.g.position.z;
      const d2=dx*dx+dz*dz;
      if(d2<9.5&&d2>0.01){
        const d=Math.sqrt(d2), nX=dx/d, nZ=dz/d, ov=3.1-d;
        driving.g.position.x-=nX*ov*0.5; driving.g.position.z-=nZ*ov*0.5;
        r.g.position.x+=nX*ov*0.5; r.g.position.z+=nZ*ov*0.5;
        const rel=(r.vx-driving.vx)*nX+(r.vz-driving.vz)*nZ;
        if(rel<-1.2){
          const J=-1.35*rel;                    // гоночные контакты ажурнее уличных: обе машины отскакивают
          driving.vx-=nX*J*0.7; driving.vz-=nZ*J*0.7;
          r.vx+=nX*J*0.9; r.vz+=nZ*J*0.9;
          const crv=(r.vx-driving.vx)*nZ-(r.vz-driving.vz)*nX;
          driving.spinK=CL((driving.spinK||0)+crv*0.1,-2,2); r.spinK=CL((r.spinK||0)-crv*0.15,-2.4,2.4);
          shake=Math.min(1.3,shake+Math.abs(rel)*0.05); thudSound(CL(Math.abs(rel)/10,0.4,1));
        }
      }
    }
  } else { // pedestrian on the track — push out, rivals won't run over you
    for(const r of race.rivals){
      const dx=playerState.x-r.g.position.x, dz=playerState.z-r.g.position.z, d2=dx*dx+dz*dz;
      if(d2<6.2&&d2>0.01){ const n=1/Math.sqrt(d2);
        playerState.x=r.g.position.x+dx*n*3.2; playerState.z=r.g.position.z+dz*n*3.2; }
    }
  }
  // ----- HUD 8 times/sec: rank, CP, time, speed -----
  race.hudT-=dt;
  if(race.hudT<=0){ race.hudT=0.13;
    const rank=raceStandings().findIndex(e=>e.me)+1;
    const kmh=Math.round(Math.abs((race.pc&&race.pc.vf)||0)*3.6);
    raceHudEl.innerHTML='<b>STREET RACING</b> · CP '+race.cp+'/4 · rank <b>'+rank+'</b>/4 · '+race.t.toFixed(1)+' s · <b>'+kmh+' km/h</b>'+
      '<div style="font-size:11px;opacity:.8">Shift — sprint · Space — handbrake (drift)</div>';
  }
}
function raceInteract(){
  if(race.state!=='idle') return false;
  const p=playerState;
  if(!raceNear(p.x,p.z)) return false;
  if(performance.now()<race.cdUntil){ showMsg('STARTER: «I\'M WIPING THE TRACK»',3); return true; }
  if(money<RACE.BET){ showMsg('STREET RACING: BET $'+RACE.BET+', NOT ENOUGH MONEY',3); return true; }
  startRace(); return true;
}
