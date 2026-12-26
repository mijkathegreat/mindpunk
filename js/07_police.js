// ============================================================
// NEON GRID — 07_police: вертолёты, POLICE + WANTED, погоня
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// HELICOPTERS
// ============================================================
function makeHelicopter(body,accent){
  const g=new THREE.Group();
  const bodyMat=new THREE.MeshStandardMaterial({color:body,roughness:0.4,metalness:0.3});
  const accMat=new THREE.MeshStandardMaterial({color:accent,roughness:0.5,metalness:0.2});
  const glassM=new THREE.MeshStandardMaterial({color:0x10141a,roughness:0.15,metalness:0.8});
  const darkM=new THREE.MeshStandardMaterial({color:0x1a1d22,roughness:0.7});
  // ФБ53 (GPU): 14 мешей -> 6: статичные части смержены по материалам (аудит: каждый меш —
  // свой draw call, в тенепроходе днём умножается на 2-4-кадровую перерисовку теней).
  // fus/cock — отдельные (разные материалы); хвост+киль — accMat; скиды+ноги+мачта — darkM;
  // лопасти b1+b2 — крестовина ВНУТРИ rotor (рукоятку rotor и tailRotor tr не трогать:
  // 07:416 и 14:560-561,1522-1523 вращают их каждый кадр). Геометрии, как и раньше,
  // УНИКАЛЬНЫ на экземпляр (mergeGeos диспозит временные входы) — heliDispose честен;
  // в общие константы НЕ выносить: снятие 3★ диспозило бы их и сломало офисный вертолёт
  // и следующий эпизод (ловушка CAR_SHARED_GEO, урок ФБ51).
  const fus=new THREE.Mesh(new THREE.BoxGeometry(1.6,1.4,3.2),bodyMat); fus.position.set(0,0,0.3); g.add(fus);
  const cock=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.9,0.8),glassM); cock.position.set(0,0.3,2.0); g.add(cock);
  g.add(new THREE.Mesh(mergeGeos([
    new THREE.BoxGeometry(0.5,0.5,3.0).translate(0,0.3,-2.6),   // хвост
    new THREE.BoxGeometry(0.3,1.0,0.4).translate(0,0.8,-4.0)]), // киль
    accMat));
  g.add(new THREE.Mesh(mergeGeos([
    new THREE.BoxGeometry(0.15,0.15,3.4).translate(-1.0,-0.9,0.3), new THREE.BoxGeometry(0.15,0.15,3.4).translate(1.0,-0.9,0.3),   // скиды
    new THREE.BoxGeometry(0.12,0.7,0.12).translate(-1.0,-0.5,-1.4), new THREE.BoxGeometry(0.12,0.7,0.12).translate(-1.0,-0.5,1.4),
    new THREE.BoxGeometry(0.12,0.7,0.12).translate(1.0,-0.5,-1.4),  new THREE.BoxGeometry(0.12,0.7,0.12).translate(1.0,-0.5,1.4),   // ноги
    new THREE.CylinderGeometry(0.15,0.2,0.8,8).translate(0,0.9,0)]), // мачта
    darkM));
  const rotor=new THREE.Group();
  rotor.add(new THREE.Mesh(mergeGeos([new THREE.BoxGeometry(7,0.06,0.35),new THREE.BoxGeometry(0.35,0.06,7)]),darkM));   // крестовина лопастей
  rotor.position.y=1.3; g.add(rotor);
  const tr=new THREE.Mesh(new THREE.BoxGeometry(0.06,1.2,0.3),darkM); tr.position.set(0.28,0.8,-4.0); g.add(tr);
  // П.20: диск несущего винта — ОДИН аддитивный спрайт (образец: маяк фургона). Геометрия Sprite
  // в r128 ОБЩАЯ на все спрайты сцены — не диспозить. opacity ставит heliUpdate (полицейский);
  // офисный вертолёт не обновляется — диск невидим и не рисуется (visible=false)
  const disc=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xa8bcd4,transparent:true,opacity:0,
    blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
  disc.position.set(0,1.35,0); disc.scale.setScalar(7.5); disc.visible=false; disc.userData.noHit=true; g.add(disc);
  g.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.userData.noHit=true; } });
  return {g,rotor,tailRotor:tr,disc};
}
// ============================================================
// POLICE + WANTED
// ============================================================
// П.21: копы спавнятся пачками (34 на загрузке + блокпосты 03) — геометрия фуражки/поля/значка
// вынесена в константы модуля: одна геометрия на всех копов. Делимая — НЕ диспозить при удалении
// педов (roadblockDespawn 03 убирает педов без диспоза — константа именно поэтому безопасна)
const COP_CAP_GEO=new THREE.BoxGeometry(0.26,0.1,0.26);
const COP_BRIM_GEO=new THREE.BoxGeometry(0.26,0.04,0.12);
// ФБ53 (GPU): кепка+поля — один материал (capMat) и ДВА меша = 2 draw-вызова на копа до 45 м
// (PEDR их не инстансит — геометрия не каноничная). Смержены в ОДНУ COP_HEADGEAR_GEO с
// запечёнными смещениями. mergeGeos ДИСПОЗИТ входы (контракт) — подаём КЛОНЫ; результат —
// общая константа на всех копов, НЕ диспозить (урок П.21 и CAR_SHARED_GEO ФБ51).
const COP_HEADGEAR_GEO=mergeGeos([COP_CAP_GEO.clone().translate(0,1.78,0),COP_BRIM_GEO.clone().translate(0,1.73,0.16)]);
const COP_BADGE_GEO=new THREE.BoxGeometry(0.06,0.08,0.02);
// ФБ21: щит-коп (риот). Щит держит ФРОНТАЛЬНЫЕ попадания (3 шт.), сломан — обычный коп.
// Геометрия/материалы общие на всех риотов. ФБ26: комплект строится ВСЕМ копам (скрытые
// меши не рендерятся), перевод обычный<->щитовой — riotDress на лету: базово каждый 4-й
// пула (8 из 34), при розыске 2★+ до половины СВЕЖИХ ресайкл-копов — щитовые (эскалация).
const RIOT_HELM_GEO=new THREE.BoxGeometry(0.32,0.26,0.34);
const RIOT_VISOR_GEO=new THREE.BoxGeometry(0.26,0.1,0.04);
const RIOT_VEST_GEO=new THREE.BoxGeometry(0.56,0.52,0.4);
const RIOT_SHIELD_GEO=new THREE.BoxGeometry(0.5,0.95,0.05);
const riotHelmMat=stdMat(0x2a3038,0.5,{metalness:0.4});
const riotVisorMat=stdMat(0x0a0c10,0.2,{metalness:0.6});
const riotVestMat=stdMat(0x1c242e,0.8);
const riotShieldMat=new THREE.MeshStandardMaterial({color:0x9fc4d8,roughness:0.12,metalness:0.1,transparent:true,opacity:0.45});
riotShieldMat.userData.tileOver=true;   // ФБ104: тот же тег, что у glassMatOff — щит риот просвечиваем, в tile не должен становиться непрозрачной плитой
const RIOT_SHIELD_HP=3;
function makeCop(){   // ФБ26:riot-комплект строится ВСЕМ (скрытые меши не рендерятся); наряд — riotDress
  const g=new THREE.Group(); g.userData.isPedRoot=true;
  const skinMat=stdMat(CH(SKIN),0.9);
  const shirtMat=fabMat('knit',0x1a2a4a);   // униформа: рубашка — трикотаж (тинт = синий кант)
  const pantsMat=fabMat('denim',0x141c28);   // штаны — деним (тёмный)
  const capMat=stdMat(0x141c28,0.8);
  const parts={};
  const torso=new THREE.Mesh(torsoGeo,shirtMat); torso.position.y=0.92; g.add(torso);
  const head=new THREE.Mesh(headGeo,skinMat); head.position.y=1.68; g.add(head);
  const cap=new THREE.Mesh(COP_HEADGEAR_GEO,capMat); g.add(cap);   // ФБ53: ОДИН меш кепка+поля (смещения запечены в геометрию)
  const badge=new THREE.Mesh(COP_BADGE_GEO,stdMat(0xffcc33,0.3,{metalness:0.8})); badge.position.set(0,1.35,0.14); g.add(badge);
  {   // ФБ26: шлем/визор/брест/щит — спрятаны (шлем вместо кепки, брест на груди, полупрозрачный щит перед грудью, front модели +z)
    const helmet=new THREE.Mesh(RIOT_HELM_GEO,riotHelmMat); helmet.position.set(0,1.8,0); helmet.visible=false; g.add(helmet);
    const visor=new THREE.Mesh(RIOT_VISOR_GEO,riotVisorMat); visor.position.set(0,1.74,0.16); visor.visible=false; g.add(visor);
    const vest=new THREE.Mesh(RIOT_VEST_GEO,riotVestMat); vest.position.set(0,1.08,0); vest.visible=false; g.add(vest);
    const shield=new THREE.Mesh(RIOT_SHIELD_GEO,riotShieldMat); shield.position.set(0,1.12,0.32); shield.visible=false; g.add(shield);
    parts.helm=helmet; parts.visor=visor; parts.vest=vest; parts.shield=shield; shield.userData.noShadow=true;   // щита в LOD НЕТ: сломанный щит должен остаться скрытым при подходе, а рейкаст щита с дистанции корректен (пуля в щит = блок)
  }
  const mk=(geo,mat,x,y)=>{ const piv=new THREE.Object3D(); piv.position.set(x,y,0); const m=new THREE.Mesh(geo,mat); piv.add(m); g.add(piv); return piv; };
  parts.legL=mk(legGeo,pantsMat,-0.11,0.9);
  parts.legR=mk(legGeo,pantsMat,0.11,0.9);
  parts.armL=mk(armGeo,shirtMat,-0.31,1.46);
  parts.armR=mk(armGeo,shirtMat,0.31,1.46);
  for(const c of g.children) c.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  parts.shield.castShadow=false;   // ФБ21: полупрозрачный щит не отбрасывает сплошную тень
  g.userData.lod=[cap,badge,parts.armL,parts.armR];   // ФБ53: cap — кепка+поля одним мешем; riotDress меняет [0]/[1] на шлем/визор (кепка и значок ВЫПАДАЮТ из списка — не воскреснут)
  return {g,parts};
}
// ФБ26: перевод копа «обычный <-> щит-коп» одним вызовом (наряд + записи LOD + свежий щит).
// p._lod=undefined — кэш LOD сброшен: следующая setPedVisible пересчитает видимость мелочи
// по новым записям списка (список LOD сменён, а цикл перерисовки видимости срабатывает
// только на смене состояния — иначе дальний коп ходил бы не в том наряде до пересечения 45 м).
function riotDress(p,on){
  const L=p.g.userData.lod;
  if(on){
    if(p.__lod0===undefined){ p.__lod0=L[0]; p.__lod1=L[1]; }   // ФБ53: список теперь [кепка+поля, значок, ...] — берём первые два, их вернёт снятие
    L[0]=p.parts.helm; L[1]=p.parts.visor;
    p.__lod0.visible=false; p.__lod1.visible=false;   // кепка+поля И значок заменены в списке шлемом/визором — setPedVisible больше не воскресает значок над брестжилетом (баг, найденный аудитом ФБ53: раньше значок жил в L[2], оставаясь в списке)
    p.parts.helm.visible=!p._lod; p.parts.visor.visible=!p._lod;
    p.parts.vest.visible=true; p.parts.shield.visible=true;
    p.shieldHp=RIOT_SHIELD_HP; p.riotShieldDown=false;
  } else {
    if(p.__lod0!==undefined){ L[0]=p.__lod0; L[1]=p.__lod1;   // ФБ53: вернуть кепку+поля и значок в список (были на L[0]/L[1])
      p.__lod0.visible=!p._lod; p.__lod1.visible=!p._lod; }
    p.parts.helm.visible=false; p.parts.visor.visible=false; p.parts.vest.visible=false; p.parts.shield.visible=false;
  }
  p.riot=on; p._lod=undefined;
}
(function(){ // spawn cops around the city
  const NCOPS=34;
  for(let k=0;k<NCOPS;k++){
    const rect=blocksForPeds[RI(0,blocksForPeds.length-1)];
    const riot=(k%4===3);   // ФБ21: каждый 4-й — щит-коп (8 из 34)
    const {g,parts}=makeCop(); scene.add(g);
    const x0=rect.x0+2,x1=rect.x1-2,z0=rect.z0+2,z1=rect.z1-2;
    const per=2*((x1-x0)+(z1-z0));
    const rec={g,parts,x0,x1,z0,z1,per,s:Math.random()*per,spd:R(0.9,1.5),phase:Math.random()*9,down:0,fall:0,cop:true,vis:true,sh:true,recyclable:true};
    riotDress(rec,riot);
    peds.push(rec);
  }
})();
// ---- ФБ21: РЕСАЙКЛ КОПОВ (фидбек «копов надо как-то ресайклить — через время труп
// исчезает и позволяет заспавнить нового копа») ----
// Труп копа лежит 18 с (10 с при розыске 2★+ — corpseT ставит killPed), потом слот пула
// «переселяется»: новый коп на периметре случайного блока дальше 158 м от игрока
// (появление не в кадре: коп в погоне рисуется до 140 м). Актёры событий (p.ev) не
// телепортируются. ФБ26: ресайкл агрессивнее — поток копов не иссякает после бойни.
function respawnCop(p){
  p.corpseT=0;
  if(p.ev){ p.corpseT=performance.now()+10000; return; }
  const ps=playerState;
  for(let tr=0;tr<30;tr++){
    const rect=blocksForPeds[RI(0,blocksForPeds.length-1)];
    const x0=rect.x0+2,x1=rect.x1-2,z0=rect.z0+2,z1=rect.z1-2;
    if(Math.hypot((x0+x1)/2-ps.x,(z0+z1)/2-ps.z)<158) continue;   // ФБ26: было 110 — погоня рисуется до 140 м, периметр блока бывает на 27 м ближе центра (158-27=131 — не в кадре)
    p.x0=x0;p.x1=x1;p.z0=z0;p.z1=z1;p.per=2*((x1-x0)+(z1-z0));
    p.s=Math.random()*p.per;
    p.down=0;p.fall=0;p.kb=null;p.fleeT=0;p.scare=0;p.fireCd=0;
    p.__revT=0;p.__jamT=0;p.__jamX=undefined;p.__jamZ=undefined;
    p.g.rotation.x=0;p.g.rotation.z=0;
    riotDress(p, wanted>=2?Math.random()<(wanted>=3?0.5:0.4):Math.random()<0.24);   // ФБ26: эскалация — при 2★/3★ до 40-50% свежих копов щитовые, в мирное время базовые ~24%
    pedPathTo(p,p.s);   // позиция из нового периметра — без кадра «встал на месте трупа»
    p.g.position.x=p.px; p.g.position.z=p.pz; p.g.position.y=p.y||PLAT_H;
    return;
  }
  p.corpseT=performance.now()+2500;   // ФБ26: игрок посреди города — все блоки ближе: подождать меньше (было 10 с)
}
// Щитриот держит ФРОНТАЛЬНЫЕ попадания (пули/дробь/бита): щит смотрит туда, куда смотрит
// коп (front модели +z, rotation.y=atan2(dx,dz) в ветке погони). Сбоку/сзади — обычный
// килл. 3 попадания — щит сломан (visible=false; рейкаст его всё ещё находит, но блок выключен).
const _vRiotB=new THREE.Vector3();
function riotBlock(p,hx,hy,hz){
  if(!p.riot||p.riotShieldDown) return false;
  const dx=playerState.x-p.g.position.x, dz=playerState.z-p.g.position.z;
  const d=Math.hypot(dx,dz)||1, ry=p.g.rotation.y;
  if((dx/d)*Math.sin(ry)+(dz/d)*Math.cos(ry)<0.25) return false;   // удар не в щит
  p.shieldHp--;
  addSparks(_vRiotB.set(hx,hy,hz),null,0xcabfa8,7);
  thudSound();
  if(p.shieldHp<=0){ p.riotShieldDown=true; if(p.parts.shield) p.parts.shield.visible=false; }
  return true;
}
// ---- Зонтики в дождь (фидбек-план «люди под дождём не изменились»): пул 40,
// вешаются на ближайших видимых идущих педов, убираются когда дождь кончился,
// пед лёг/умер или ушёл дальше 60 м. ----
// Переработаны (фидбек «посимпатичнее»): старый зонт — однотонная полусфера на прямой
// палке («кастрюля»). Теперь: сплюснутый купол (scale y 0.74), 8 двухцветных
// чередующихся секторов ВЕРТИНЫМИ ЦВЕТАМИ в геометрии (canvas-текстура рискованна:
// ориентация v-оси у SphereGeometry — лотерея, а atan2(phi) детерминирован),
// волнистый кант из 8 «лостышков», DoubleSide (старый односторонний купол снизу
// был НЕ виден — смотрел сквозь), ручка-рогатка J-образная + финиал на макушке,
// лёгкий наклон зонта. 4 меша на зонт; геометрия общая на 4 расцветки.
const UMB={pool:[],used:[],t:0};
const UMB_COLS=[[0xd94a5a,0xf4ead8],[0x3a86c8,0xf4ead8],[0xe8c832,0xd94a5a],[0x6a4ac8,0xf4ead8]];
const UMB_STICK=new THREE.CylinderGeometry(0.02,0.02,1.0,5);
const UMB_HOOK=new THREE.TorusGeometry(0.075,0.016,6,12,Math.PI);
const UMB_TIP=new THREE.SphereGeometry(0.03,6,5);
const UMB_METAL=stdMat(0x4a5058,0.4);    // рогатка/финиал — металл (stdMat-пул; посветлее: тёмный на тёмном фоне не читался)
const UMB_CANOPY_H=0.62*0.74;            // высота купола: радиус 0.62, сплюснут по y
function umbCanopyGeo(a,b){
  const g=new THREE.SphereGeometry(0.62,24,10,0,Math.PI*2,0,Math.PI/2);
  g.scale(1,0.74,1);
  const pos=g.attributes.position, col=new Float32Array(pos.count*3);
  const ca=new THREE.Color(a), cb=new THREE.Color(b);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i), phi=Math.atan2(z,x);
    const c=(Math.floor((phi+Math.PI)/(Math.PI*2)*8)%2)?cb:ca;   // 8 секторов, цвета чередуются
    col[i*3]=c.r; col[i*3+1]=c.g; col[i*3+2]=c.b;
    const t=CL(y/UMB_CANOPY_H,0,1);
    if(t<0.4) pos.setY(i, y+0.06*Math.cos(phi*8)*(1-t/0.4)*(1-t/0.4));   // волнистый кант: 8 лопастей, к макушке гаснет
  }
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  g.computeVertexNormals();
  return g;
}
(function umbrellaBuild(){
  const geos=UMB_COLS.map(c=>umbCanopyGeo(c[0],c[1]));
  const canopyMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.72,metalness:0.04,side:THREE.DoubleSide});
  // Смещение В РУКУ (фидбек «ручки то ли нет, то ли она торчит через позвоночник»):
  // стержень в локальном нуле педа шёл СКВОЗЬ торс/голову, а рогатка тонула в
  // силуэте ног. Теперь: x=0.22 — стержень проходит через кисть (плечо ±0.245/±0.20,
  // радиус рукава 0.055 — кисть «держит»), z=0.03 чуть вперёд (перед педа = +z);
  // стержень 0.88..1.88 — кулак НА стержне, рогатка под кулаком вне силуэта;
  // купол над головой (ось 0.22, радиус 0.62 — голова x до 0.16 под навесом).
  for(let k=0;k<40;k++){
    const g=new THREE.Group();
    const dome=new THREE.Mesh(geos[k%4],canopyMat); dome.position.set(0.22,1.84,0.03); dome.castShadow=false;
    const stick=new THREE.Mesh(UMB_STICK,UMB_METAL); stick.position.set(0.22,1.38,0.03);
    const hook=new THREE.Mesh(UMB_HOOK,UMB_METAL); hook.position.set(0.295,0.88,0.03); hook.rotation.z=Math.PI;
    const tip=new THREE.Mesh(UMB_TIP,UMB_METAL); tip.position.set(0.22,1.84+UMB_CANOPY_H+0.02,0.03);
    g.add(dome,stick,hook,tip);
    g.rotation.z=R(-0.07,0.07);   // лёгкий наклон — не парадный устав
    g.visible=false; scene.add(g);
    UMB.pool.push(g);
  }
})();
function umbrellaDetach(u){ if(u.parent) u.parent.remove(u); u.visible=false; const i=UMB.used.indexOf(u); if(i>=0) UMB.used.splice(i,1); const p=u.userData.ped; if(p) p.umb=null; u.userData.ped=null; UMB.pool.push(u); }   // сброс p.umb/userData.ped: иначе пед «держит» зонт вечно и нового не получает — дождь кончился и пошёл заново (аудит-3)
function updateUmbrellas(dt){
  UMB.t-=dt;
  if(UMB.t>0) return;
  UMB.t=0.4;
  // освобождаем: дождь кончился / пед мёртв / далеко / не виден
  for(let i=UMB.used.length-1;i>=0;i--){
    const u=UMB.used[i], p=u.userData.ped;
    // ФБ111-2: пед ЗАШЁЛ под перекрытие — зонт отбирается (та же rainCovered, по которой дождь не роняет капли)
    const far=!p||p.down>0||p.seated||p.idle||!RAIN.on||Math.hypot(p.g.position.x-playerState.x,p.g.position.z-playerState.z)>60
      ||rainCovered(p.g.position.x,p.g.position.y+0.3,p.g.position.z)>=0;
    if(far) umbrellaDetach(u);
  }
  if(!RAIN.on) return;
  // выдаём из пула ближайшим идущим без зонта
  for(const p of activePeds){
    if(UMB.pool.length===0) break;
    if(p.cop||p.gang||p.guard||p.courier||p.boss||p.seated||p.idle||p.down>0||p.umb) continue;
    const dx=p.g.position.x-playerState.x, dz=p.g.position.z-playerState.z;
    const d2=dx*dx+dz*dz;
    if(d2>3600||!pedVisible(p.g.position.x,p.g.position.z,PLAT_H,d2)) continue;
    // ФБ111-2: под крышей (интерьер, козырёк, путепровод) дождя нет — зонт не выдаём. Дорогостоящую проверку
    // держим ПОСЛЕ дистанции/видимости: кандидатов — десятки, не весь activePeds.
    if(rainCovered(p.g.position.x,p.g.position.y+0.3,p.g.position.z)>=0) continue;
    const u=UMB.pool.pop();
    u.userData.ped=p; p.umb=u;
    u.position.set(0,0,0); u.rotation.y=0;   // зонт — РЕБЁНОК педа: поворот наследуется; старая строка удваивала его (2×yaw) — с асимметричным смещением зонт уезжал не на ту сторону
    p.g.add(u); u.visible=true;
    UMB.used.push(u);
  }
}

let wanted=0, pedKills=0, copKills=0, policeHeli=null, hitFlash=0, wantedTimer=0, copCarHits=0;   // copCarHits — попадания игрока по коп-МАШИНЕ (ФБ48-6)
// П.21: геометрии/материалы вертолёта УНИКАЛЬНЫ (makeHelicopter создаёт новые на каждый вызов) —
// при снятии диспозим всё обходом. Исключение: геометрия Sprite в r128 общая на весь движок
// (диспоз сломал бы все спрайты сцены) — у спрайтов диспозим только материал
function heliDispose(g){ if(!g) return; g.traverse(o=>{
  if(o.isMesh&&o.geometry) o.geometry.dispose();
  if(o.material){ if(Array.isArray(o.material)) for(const m of o.material) m.dispose(); else o.material.dispose(); } }); }
const WANTED_HOLD=14;  // столько секунд копы должны тебя не видеть, чтобы снять звёзды
let sayWant=0;   // прошлый уровень розыска: на подъёме ближайший коп кричит «стоять» (п.10)
function recomputeWanted(){
  if(copKills>=10) wanted=3;
  else if(copKills>=1 || pedKills>=10 || copCarHits>=1) wanted=2;   // ФБ48-6: обстрел коп-машины — как убийство копа
  else if(pedKills>=1) wanted=1;
  else wanted=0;
  if(wanted>sayWant){ sayWant=wanted; let bp=null,bd=2500;
    for(const p of activePeds){ if(!p.cop||p.down>0) continue; const dx=p.g.position.x-playerState.x, dz=p.g.position.z-playerState.z, d2=dx*dx+dz*dz; if(d2<bd){bd=d2; bp=p;} }
    if(bp) say(bp,CH(SAY_LINES.cop)); }
  if(wanted>0) wantedTimer=WANTED_HOLD;
  if(wanted>=3 && !policeHeli){ const h=makeHelicopter(0x2244aa,0xffffff); h.g.position.set(playerState.x,playerState.y+26,playerState.z); scene.add(h.g); policeHeli={g:h.g,rotor:h.rotor,tailRotor:h.tailRotor,disc:h.disc,bx:playerState.x,bz:playerState.z}; }
  if(wanted<3 && policeHeli){ scene.remove(policeHeli.g); heliDispose(policeHeli.g); policeHeli=null; }   // П.21: сняли — геометрии уникальны, диспозим
}
function clearWanted(){ wanted=0; pedKills=0; copKills=0; copCarHits=0; sayWant=0; if(policeHeli){ scene.remove(policeHeli.g); heliDispose(policeHeli.g); policeHeli=null; } heliSpotHide(); updateWantedHUD(); }   // ФБ48-6: copCarHits=0 при снятии розыска; П.21: диспоз вертолёта
// --- прожектор полицейского вертолёта: реальный свет — headLights[1] (фары машин в
//     этот момент ей не нужны: код фар выше по кадру, наш вызов позже — перебивает).
//     Свойства света меняем на «дальний» и ВОССТАНАВЛИВАЕМ при отпускании — число
//     светов константо, перекомпиляции нет. Конус и пятно на земле — аддитивные меши,
//     юнит-геометрии масштабируются по длине луча (без аллокаций в кадре).
//     ФБ16-8: луч ОБРЫВАЕТСЯ геометрией (beamBlock) — сквозь стены/потолки не светит ---
let spotCone=null, spotDisc=null;
const _spotDir=new THREE.Vector3(), _spotQ=new THREE.Quaternion(), _spotUp=new THREE.Vector3(0,1,0);
function heliSpot(hx,hy,hz,tx,ty,tz,k,hit,lk){
  if(k===undefined) k=1;
  // ФБ16-8 (вместо ФБ15-8): hit — точка обрыва луча из beamBlock (конус режется в ней,
  // пятно ложится на горизонтальную поверхность и гаснет на вертикальной); lk — коэффициент
  // реального света (0, когда луч перекрыт: SpotLight БЕЗ теней светил бы сквозь стены).
  if(lk===undefined) lk=1;
  if(!policeHeli) return;
  if(!spotCone){
    // ФБ53 (GPU, прожектор): openEnded-цилиндр с DoubleSide = ДВА аддитивных слоя на каждый
    // пиксель под конусом (стенки полой трубы две, ни одна не пишет глубину). BackSide — ровно
    // ОДИН слой и снаружи, и изнутри трубы (back-face = внутренняя стенка видна всегда).
    // Компенсация: базовая яркость x2 (0.085->0.17; аддитивный бленд линеен — картинка та же).
    // FrontSide был бы ошибкой: внутри снопа (вертолёт над головой) конус исчез бы.
    spotCone=new THREE.Mesh(new THREE.CylinderGeometry(1,0.16,1,10,1,true),
      new THREE.MeshBasicMaterial({color:0xcfe4ff,transparent:true,opacity:0.17,
        blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.BackSide,fog:false}));
    spotCone.visible=false; scene.add(spotCone);
    spotDisc=new THREE.Mesh(new THREE.CircleGeometry(1,14).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:0xbfe0ff,transparent:true,opacity:0.2,
        blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
    spotDisc.visible=false; scene.add(spotDisc);
  }
  // ФБ16-8: конец луча = точка обрыва (hit) или цель; dead = обрыв в позиции вертолёта
  const dead=!!(hit&&hit.dead);
  const ex=dead?hx:(hit?hit.x:tx), ey=dead?hy:(hit?hit.y:ty), ez=dead?hz:(hit?hit.z:tz);
  _spotDir.set(ex-hx,ey-hy,ez-hz);
  const dist=_spotDir.length()||1; _spotDir.divideScalar(dist);
  const vis=!dead&&dist>=0.6;
  spotCone.visible=vis; spotDisc.visible=vis&&(!hit||hit.horiz);
  spotCone.material.opacity=0.17*k; spotDisc.material.opacity=0.2*k;   // ФБ53: компенсация одного слоя (было 0.085 при DoubleSide=2 слоя)
  if(vis){
    spotCone.position.set((hx+ex)/2,(hy+ey)/2,(hz+ez)/2);
    spotCone.scale.set(dist*0.161,dist,dist*0.161);
    _spotQ.setFromUnitVectors(_spotUp,_spotDir); spotCone.quaternion.copy(_spotQ);
    if(spotDisc.visible){ spotDisc.position.set(ex,ey+0.04,ez);
      const r=dist*0.161*0.92; spotDisc.scale.set(r,1,r); }
  }
  const l=headLights[1];
  if(lk>0.02){   // ФБ16-8: свет ставит вертолёт; владение — флаг lightOwn
    l.position.set(hx,hy,hz); l.target.position.set(ex,ey,ez);
    l.angle=0.16; l.penumbra=0.42; l.distance=140; l.decay=1.0; l.intensity=5.2*k*lk;
    if(policeHeli) policeHeli.lightOwn=true;
  } else if(policeHeli&&policeHeli.lightOwn){
    // УРОК ФБ16-8: при lk~0 нельзя просто «пропустить» — интенсивность прошлых кадров
    // застревает и случайный прожектор продолжает светить СКВОЗЬ потолок; гасим ОДИН
    // раз и снимаем владение (цикл фар выше по кадру сам поставит свои значения)
    l.intensity=0; policeHeli.lightOwn=false;
  }
}
function heliSpotHide(){
  // ФБ52 (workflow «Оптимизация FPS»): без вертолёта вызывается каждый кадр (14:1493).
  // Если свет уже возвращён (intensity 0, конусы спрятаны) — все записи ниже идентичны
  // текущему состоянию. Ночью цикл фар (14:302-311) переставит intensity сам — на его
  // записи гейт не наткнётся (пройдём дальше и по-прежнему перехватим владение).
  const l0=headLights[1];
  if(l0.intensity===0&&(!spotCone||!spotCone.visible)){ if(policeHeli) policeHeli.lightOwn=false; return; }
  if(spotCone){ spotCone.visible=false; spotDisc.visible=false; }
  const l=headLights[1];   // вернуть параметры фар (интенсивность поставит их цикл)
  l.angle=0.5; l.penumbra=0.55; l.distance=34; l.decay=1.4; l.intensity=0;
  if(policeHeli) policeHeli.lightOwn=false;   // ФБ16-8: владение снято
}
// --- ВЕРТОЛЁТ: три состояния (фидбек «от вертолёта нельзя скрыться — должен иногда улетать»).
//     track  — висит над игроком, луч на нём (как раньше); под крышей дольше 3.5 с — теряет;
//     search — висит над последней виденной точкой, луч шарит кругом; увидел (не под крышей,
//              в 230 м) — снова track; 12–18 с без контакта — улетает;
//     away   — уходит на 160–260 м и висит там 18–30 с, ЛУЧ ПОГАШЕН; вернувшись — search.
//     Даже при непрерывном контакте раз в 40–65 с отлетает «на круг». Звёзды при этом
//     снимает прежний таймер (копы 14 с не видят) — вертолёт больше не всевидящий глаз.
//     «Видит» = игрок не под крышей: floorRect над головой (офис/дом/плита Арасаки), солидный
//     коллайдер над головой (Микоши) или бокс СТО (его крыша — не floorRect). Тик 0.25 с.
let _roofT=0, _roofed=false;
const STO_ROOF={x0:179.7,z0:180.8,x1:187.1,z1:187.2};
function playerRoofed(now){
  if(now-_roofT<250) return _roofed; _roofT=now;
  const p=playerState; let r=false;
  if(p.x>STO_ROOF.x0&&p.x<STO_ROOF.x1&&p.z>STO_ROOF.z0&&p.z<STO_ROOF.z1&&p.y<PLAT_H+3) r=true;
  if(!r) for(const f of floorRects){ if(p.x>f.x0&&p.x<f.x1&&p.z>f.z0&&p.z<f.z1&&f.h>p.y+1.2&&f.h<p.y+70){ r=true; break; } }
  if(!r&&blockedAt(p.x,p.z,p.y+1.9,true)) r=true;
  _roofed=r; return r;
}
// ФБ16-8 «нормальная остановка света»: луч ОБРЫВАЕТСЯ геометрией — первый преградивший
// сегмент «вертолёт -> точка приземления» сверху вниз. Пробы вдоль отрезка (N=8, шаг ~2 м):
// (a) горизонтальные плиты floorRect (кровли/перекрытия, с holes); (b) солидный объём на
// конце интервала (дом = коллайдер на весь footprint) — кромка бинпоиском по t;
// (c) тонкая стена, перепрыгнутая пробой (забор 0.5 м) — segBlocked слэб-методом интервала.
// Стекло пропускает свет (sg=true). Возвращает {x,y,z,horiz[,dead]} или null (луч чист).
// horiz — поверхность горизонтальная (пятно ляжет); dead — сам вертолёт в геометрии.
const _beamC=[];   // ФБ52b: скретч кандидатов floorRects для луча
function beamBlock(hx,hy,hz,bx,by,bz){
  const N=8, span=Math.max(hy-by,0.001);
  if(blockedAt(hx,hy,hz,true)) return {dead:true,x:hx,y:hy,z:hz,horiz:false};
  floorSeg(hx,hz,bx,bz,_beamC);   // ФБ52b (workflow «Оптимизация FPS»): раньше 8 полных сканов floorRects на кадр (8×сотни проверок); теперь один сбор кандидатов сегмента + 8 сканов по горсти
  for(let i=1;i<=N;i++){
    const t0=(i-1)/N, t1=i/N;
    const x0=hx+(bx-hx)*t0, z0=hz+(bz-hz)*t0, y0=hy+(by-hy)*t0;
    const x1=hx+(bx-hx)*t1, z1=hz+(bz-hz)*t1, y1=hy+(by-hy)*t1;
    if(y1<=by+0.02) break;
    for(const f of _beamC){   // ФБ52b: кандидаты сегмента (надмножество — все накрывающие отрезок плиты в нём)
      if(f.h<y1||f.h>=y0) continue;
      const tf=(hy-f.h)/span;
      if(tf<t0-1e-6||tf>t1+1e-6) continue;
      const xf=hx+(bx-hx)*tf, zf=hz+(bz-hz)*tf;
      if(xf<=f.x0||xf>=f.x1||zf<=f.z0||zf>=f.z1) continue;
      let holed=false; if(f.holes) for(const o of f.holes){ if(xf>o.x0&&xf<o.x1&&zf>o.z0&&zf<o.z1){holed=true;break;} }
      if(holed) continue;
      const tc=Math.max(t0,Math.min(t1,tf));
      return {x:hx+(bx-hx)*tc, y:f.h, z:hz+(bz-hz)*tc, horiz:true};
    }
    if(blockedAt(x1,z1,y1,true)){
      let lo=t0, hi=t1;
      for(let s=0;s<5;s++){ const tm=(lo+hi)/2;
        if(blockedAt(hx+(bx-hx)*tm, hz+(bz-hz)*tm, hy+(by-hy)*tm, true)) hi=tm; else lo=tm; }
      const px=hx+(bx-hx)*hi, py=hy+(by-hy)*hi, pz=hz+(bz-hz)*hi;
      const gy=groundY(px,pz,py+0.6);
      return {x:px,y:py,z:pz,horiz:Math.abs(gy-py)<0.8};
    }
    if(segBlocked(x0,z0,x1,z1,(y0+y1)/2,true)){
      const tm=(t0+t1)/2;
      return {x:hx+(bx-hx)*tm, y:hy+(by-hy)*tm, z:hz+(bz-hz)*tm, horiz:false};
    }
  }
  return null;
}
function heliGoAway(h,msg){ const a=R(0,6.283), r=R(160,260);
  h.ax=CL(h.g.position.x+Math.cos(a)*r,MINX+40,MAXX-40); h.az=CL(h.g.position.z+Math.sin(a)*r,MINZ+40,MAXZ-40);
  h.state='away'; h.awayT=R(18,30); showMsg(msg,3); }
function heliUpdate(dt,now){
  const h=policeHeli, ps=playerState;
  if(!h.state){ h.state='track'; h.sx=ps.x; h.sz=ps.z; h.sy=ps.y; h.lostT=0; h.trackT=0; h.trackMax=R(40,65); h.searchT=0; h.awayT=0; h.ax=ps.x; h.az=ps.z; }
  const roofed=playerRoofed(now), inRange=Math.hypot(ps.x-h.g.position.x,ps.z-h.g.position.z)<230;
  const seen=!roofed&&(h.state==='track'||inRange);
  if(seen){ h.sx=ps.x; h.sz=ps.z; h.sy=ps.y; }   // последняя виденная точка
  if(h.state==='track'){
    h.lostT=seen?0:h.lostT+dt; h.trackT+=dt;
    if(h.lostT>3.5){ h.state='search'; h.searchT=R(12,18); showMsg('ВЕРТОЛЁТ ПОТЕРЯЛ ТЕБЯ ИЗ ВИДУ',2.5); }
    else if(h.trackT>h.trackMax) heliGoAway(h,'ВЕРТОЛЁТ ОТЛЕТЕЛ — ОКНО, ЧТОБЫ УЙТИ С МЕСТА');
  } else if(h.state==='search'){
    if(seen){ h.state='track'; h.trackT=0; h.trackMax=R(40,65); h.lostT=0; }
    else { h.searchT-=dt; if(h.searchT<=0) heliGoAway(h,'ВЕРТОЛЁТ УЛЕТЕЛ — ПОКА НЕ ИЩЕТ'); }
  } else { h.awayT-=dt; if(h.awayT<=0){ h.state='search'; h.searchT=R(14,20); } }
  let tx,ty,tz, beam=true;
  if(h.state==='track'){ tx=ps.x; ty=ps.y+16; tz=ps.z; }
  else if(h.state==='search'){ tx=h.sx; ty=h.sy+16; tz=h.sz; }
  else { tx=h.ax; tz=h.az; ty=Math.max(groundY(tx,tz,0),0)+70; beam=false; }
  const k=1-Math.exp(-(h.state==='away'?0.55:1.2)*dt);
  h.g.position.x+=(tx-h.g.position.x)*k; h.g.position.y+=(ty-h.g.position.y)*k; h.g.position.z+=(tz-h.g.position.z)*k;
  h.g.rotation.y=Math.atan2(tx-h.g.position.x,tz-h.g.position.z);
  h.rotor.rotation.y+=26*dt; h.tailRotor.rotation.x+=32*dt;
  // П.20: диск винта — opacity от дистанции камеры (проявляется на 35-95 м); при нуле visible=false
  if(h.disc){ const cd=camera.position.distanceTo(h.g.position), op=CL((cd-35)/60,0,0.4);
    h.disc.material.opacity=op; h.disc.visible=op>0.001; }
  // прожектор: track — шарит вокруг игрока (ленивый дрейф), search — круг вокруг последней точки.
  // Свет — headLights[1] занята фарами (их код выше по кадру, наш вызов ниже — перебивает)
  const rad=h.state==='track'?3:11;
  const gx=tx+Math.sin(now*0.0011)*rad, gz=tz+Math.cos(now*0.0009)*rad;
  h.bx+=(gx-h.bx)*(1-Math.exp(-1.5*dt)); h.bz+=(gz-h.bz)*(1-Math.exp(-1.5*dt));
  const bgy=groundY(h.bx,h.bz,ps.y);
  const hx=h.g.position.x, hy=h.g.position.y-0.6, hz=h.g.position.z;
  // ФБ16-8 «нормальная остановка света»: луч ОБРЫВАЕТСЯ геометрией (beamBlock) — конус
  // встаёт в первое пересечение (кровля/перекрытие/стена), пятно ложится на горизонталь
  // и гаснет на вертикали. Реальный SpotLight без теней — при перекрытии гаснет отдельно
  // (lk, быстрый фейд); при lk~0 headLights[1] не трогаем (фары машин выживают).
  // roofed остался гейтом СВЕТА: если игрока накрыло — свет не включаем, даже когда
  // луч уехал в чистое место (визуал луча roofed больше НЕ гасит — его режет beamBlock).
  // УРОК ФБ16-8: двор СТО НЕ открыт — накрыт кровлей магазина (плита 4.66, js/05
  // buildShop): луч честно обрывается в ней, «лежать во дворе» не может.
  // ФБ52: в away beam=false — want и lkWant от hit не зависят, луч не рисуется;
  // каскад (8 сканов floorRects + до ~20 colNear + groundY) нужен только пока гаснет
  // конус фейда (spotK>0.02 — тот же порог, что у heliSpotHide ниже)
  const hit=(beam||h.spotK>0.02)?beamBlock(hx,hy,hz,h.bx,bgy+0.05,h.bz):null;
  const want=(beam&&!(hit&&hit.dead))?1:0;
  if(h.spotK===undefined){ h.spotK=want; h.spotLk=want; }
  h.spotK+=(want-h.spotK)*(1-Math.exp(-10*dt));
  if(h.spotK<0.02&&want===0){ heliSpotHide(); return; }
  const lkWant=(beam&&!roofed&&!hit)?1:0;
  h.spotLk+=(lkWant-h.spotLk)*(1-Math.exp(-14*dt));
  heliSpot(hx,hy,hz, h.bx,bgy+0.05,h.bz, h.spotK, hit, h.spotLk);
  // стрельба вертолёта убрана (фидбек «пусть светит но не стреляет»): 9 урона каждые 0.7 с
  // без шанса укрыться — spotlight и так давит
}
const wantedEl=document.getElementById('wanted'), hitEl=document.getElementById('hit');
function updateWantedHUD(){
  wantedEl.textContent = wanted>0 ? '★'.repeat(wanted) : '';
  wantedEl.style.color = wanted>=3?'#ff4444':wanted>=2?'#ffaa22':'#ffee44';
}
// office helicopter (green-white, player's, on the roof)
const officeHeli=(function(){ const h=makeHelicopter(0x2ecc71,0xffffff); h.g.position.set(234,OFFICE_ROOF+0.95,234); h.g.rotation.y=Math.PI; scene.add(h.g); return {g:h.g,rotor:h.rotor,tailRotor:h.tailRotor,type:'heli',player:false}; })();

// office interior lights (turn on in the evening) + Mindbox sign on the 8th floor
// Точечные источники в three.js попадают в шейдер ВООБЩЕ ВСЕХ материалов, а не
// только тех, что рядом — 4 лишних lights стоят дорого на каждом пикселе экрана.
// Держим их видимыми только когда игрок у офиса/внутри (вне — lights меньше).
const officeLights=[];
// 1 лампа на этаже игрока вместо 3: point-light'ы стоят дорого на каждом пикселе,
// а в лифте/офисе их было 3+кабина=4 — это и была просадка FPS
for(let i=0;i<1;i++){ const l=new THREE.PointLight(0xffe0b0,0,20,1.4); l.position.set(234,2.6,234); scene.add(l); officeLights.push(l); }
(function(){
  // Холст 1024×256 — ровно под пропорцию плоскости 5.6×1.4 (4:1). Был квадрат
  // 512×512: нейрон растягивало по горизонтали вчетверо и резало по краям планки.
  const CW=1024, CH2=256;
  const c=document.createElement('canvas'); c.width=CW; c.height=CH2;
  const x=c.getContext('2d');
  // доска рисуется прямо в холст, поэтому материал НЕ прозрачный: никаких артефактов
  // сортировки прозрачных пикселей (те самые мерцающие глитчи краёв букв)
  const bg=x.createLinearGradient(0,0,0,CH2);
  bg.addColorStop(0,'#1a2127'); bg.addColorStop(0.5,'#0d1116'); bg.addColorStop(1,'#1a2127');
  x.fillStyle=bg; x.fillRect(0,0,CW,CH2);
  x.strokeStyle='#2c3d47'; x.lineWidth=12; x.strokeRect(10,10,CW-20,CH2-20);
  x.textAlign='center'; x.textBaseline='middle';
  x.fillStyle='#39ff70'; x.shadowColor='#39ff70';
  x.font='bold 128px Arial';
  x.shadowBlur=34; x.fillText('Mindbox',CW/2,CH2/2+8);        // внешний неон
  x.shadowBlur=10; x.fillText('Mindbox',CW/2,CH2/2+8);        // ядро — ярче и плотней
  const t=new THREE.CanvasTexture(c);
  // планка-основание: целиком ПЕРЕД наружной гранью фасада (z=219.4). Старая стояла
  // в теле стены и перечёркивала стеклянные створки витража — стёкла торчали
  // прямо из вывески и мерцали на границе с ней
  const plate=new THREE.Mesh(new THREE.BoxGeometry(6.4,1.5,0.35), new THREE.MeshStandardMaterial({color:0x101418,roughness:0.5,metalness:0.5}));
  plate.position.set(234,3.4,219.25); scene.add(plate);
  // плоскость вывески — с лицевой стороны планки; face-only (не DoubleSide),
  // чтобы изнутри здания её не было видно сквозь стены; тонмаппинг выключен,
  // иначе ACES глушил неон до грязно-салатового
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(5.6,1.4), new THREE.MeshBasicMaterial({map:t,toneMapped:false}));
  sign.position.set(234,3.4,219.06); sign.rotation.y=Math.PI;
  scene.add(sign);
  (window.__reflExtra=window.__reflExtra||[]).push(sign);   // FB93: вывеска вне сабсета
  // probe не отражалась — прямые scene.add мимо реестра (класс ФБ87l); идиома push 04/05
})();


// ============================================================
// СЛУЧАЙНЫЕ СОБЫТИЯ (п.8 «в городе случаются только ДТП»): раз в ~55–95 с
// рядом с игроком (70–170 м) — одно из трёх, по кругу:
//  ИНКАССАТОР — бронированный фургон (hp 160, пули ×0.5) едет по дорогам сети;
//    подорвал/дожёг — деньги веером ($2–4 тыс) и 3 звезды; при hp<80 встаёт,
//    водитель сбегает. Метка на карте.
//  ПЕРЕСТРЕЛКА — 3 копа и 3 «бандита» (актёры из пула педов, флаг p.ev) через
//    перекрёсток палят трассерами; попадание = нокдаун (down), БЕЗ денег и
//    звёзд игроку; район паникует. Игрок может вмешаться на любой стороне —
//    тогда всё как обычно (killPed). Конец: таймер или одна сторона легла.
//  ПЬЯНЫЙ ЗА РУЛЁМ — машина трафика 22–30 с мечется по полосам (и встречной),
//    газует/отпускает, прёт на красный, пугает педов; столкновения — штатные.
// Гейты: сюжет/финальный кадр/фото/гонка — не начинается, идущее снимается.
// ============================================================
// СЛУЧАЙНЫЕ СОБЫТИЯ (п.8). Фидбек-15 «слишком быстро кончаются» + «не понял, как
// закончить квест с инкассатором»: у события свой HUD (#evhud: что идёт, дистанция,
// задача, кузов); ИНКАССАТОР едет ПО ДОРОГЕ ИГРОКА с тремя «остановками сбора выручки»
// (первая — у игрока, 12 с; дальше каждые 45 м пути по 10 с). Финалы: пожар/взрыв (3 звезды)
// или ВСКРЫТИЕ остановленного фургона — подойти и ДЕРЖАТЬ E 2.2 с (2 звезды), затем
// фаза «хватай куш» (16 меченых пачек, 75 с). ПЕРЕСТРЕЛКА — три волны с подкреплениями
// (~60–90 с). ПЬЯНЫЙ — 45–70 с. Гейты: STORY/ENDCAM/PHOTO/гонка.
// ============================================================
const EVENTS={t:R(35,55), kind:null, next:0, mk:null, van:null, shoot:null, drunk:null, until:0, scT:0, loot:null, crack:0, crackSnd:0, hud:''};
const EV_COL={van:'#ff9f1a', shoot:'#ff5a5a', drunk:'#39ff70'};
const evEl=document.createElement('div'); evEl.id='evhud'; document.body.appendChild(evEl);
// фидбек тача «панель торчит поперёк экрана, не скрыть»: панель у ВЕРХНЕГО края (top:132→10),
// кнопка-уголок на панели сворачивает её в чип «ИКБ ▸» на том же месте (и обратно). Чипы z50 —
// НАД тач-зонами (панель сама pointer-events:none и камеру не ест)
const evMinEl=document.createElement('div'); evMinEl.id='evhudMin'; document.body.appendChild(evMinEl);
const evBtnEl=document.createElement('b'); evBtnEl.id='evhudBtn'; evBtnEl.textContent='—'; document.body.appendChild(evBtnEl);
evMinEl.style.cssText='position:fixed;left:50%;top:10px;transform:translateX(-50%);padding:4px 12px;border-radius:10px;background:rgba(22,13,4,.88);border:2px solid #ff9f1a;color:#ffe2b0;font:700 11px Arial,sans-serif;letter-spacing:.5px;display:none;pointer-events:auto;z-index:50;cursor:pointer;text-shadow:0 1px 4px #000';
evBtnEl.style.cssText='position:fixed;top:13px;height:24px;padding:0 9px;border-radius:8px;border:1px solid rgba(255,159,26,.55);background:rgba(22,13,4,.9);color:#ffe2b0;font:700 13px/22px Arial,sans-serif;text-align:center;pointer-events:auto;cursor:pointer;display:none;z-index:50';
const evTag=()=>EVENTS.kind==='van'?'ИНКАССАТОР':(EVENTS.kind==='shoot'?'ПЕРЕСТРЕЛКА':(EVENTS.kind==='drunk'?'ПЬЯНЫЙ':'ЗАДАНИЕ'));
// П.18: координаты кнопки «—» — getBoundingClientRect только при смене состояния «панель показана/
// скрыта» (в т.ч. сворачивание чипа) и на resize; сборка строк evHud в тиках ограничена
// аккумулятором (~0.12 с) — rect оттуда не читается
let evShownPrev=false;
function evBtnPlace(){ if(!(EVENTS.hud&&!EVENTS.hudMin)) return;
  const r=evEl.getBoundingClientRect(); evBtnEl.style.left=Math.round(r.right+8)+'px'; }   /* «—» прижата к правому краю панели */
function evHudShow(){ const min=EVENTS.hudMin&&EVENTS.hud;
  evEl.style.display=(EVENTS.hud&&!min)?'block':'none';
  evBtnEl.style.display=(EVENTS.hud&&!min)?'block':'none';
  evMinEl.style.display=min?'block':'none';
  if(min) evMinEl.textContent=evTag()+' \u25b8';
  const show=!!(EVENTS.hud&&!min);
  if(show&&!evShownPrev) evBtnPlace();   // панель только что появилась — кнопке нужны свежие координаты
  evShownPrev=show; }
const evTog=()=>{ if(!EVENTS.hud) return; EVENTS.hudMin=!EVENTS.hudMin; evHudShow(); };
evMinEl.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation(); evTog(); },{passive:false});
evMinEl.addEventListener('click',()=>evTog());
evBtnEl.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation(); evTog(); },{passive:false});
evBtnEl.addEventListener('click',()=>evTog());
addEventListener('resize',()=>{ if(evShownPrev) evBtnPlace(); });   // П.18: на resize — перемерить кнопку (rect не из тиков)
evEl.style.cssText='position:fixed;left:50%;top:10px;transform:translateX(-50%);min-width:320px;max-width:92vw;padding:7px 30px 9px 16px;border-radius:12px;background:rgba(22,13,4,.88);border:2px solid #ff9f1a;color:#ffe2b0;font:700 12px/1.5 Arial,sans-serif;letter-spacing:.5px;text-align:center;display:none;pointer-events:none;z-index:6;text-shadow:0 1px 4px #000';
let _evHudAcc=0;   // П.18: аккумулятор вызовов evHud в vanTick/shootTick/drunkTick (~0.12 с): строка+innerHTML не каждый кадр
function evHud(html,color){   // DOM — только по смене текста
  if(EVENTS.hud===html) return; EVENTS.hud=html; evEl.innerHTML=html;
  if(color) evEl.style.borderColor=color; evHudShow();
}
function evBar(pct,col){ return '<div style="background:#3a2a10;height:7px;border-radius:4px;overflow:hidden;margin-top:5px"><div style="height:100%;width:'+CL(pct,0,100).toFixed(0)+'%;background:'+col+'"></div></div>'; }
function updateEvents(dt,now){
  updateEvMuzzle(dt);   // П.19: затухание вспышек — ДО гейтов: спрайт не должен замерять visible на сюжете/фото/гонке
  if(STORY.on||ENDCAM.on||PHOTO.on||raceActive()){ if(EVENTS.kind) eventStop(); EVENTS.t=Math.max(EVENTS.t,20); evHud(''); return; }
  if(!EVENTS.kind){ EVENTS.t-=dt; if(EVENTS.t<=0){ if(!eventStart()) EVENTS.t=10; } return; }
  if(EVENTS.kind==='van') vanTick(dt,now); else if(EVENTS.kind==='shoot') shootTick(dt,now); else drunkTick(dt,now);
}
function eventStart(){
  for(let k=0;k<3;k++){
    const kind=['van','shoot','drunk'][(EVENTS.next+k)%3];
    const on=(kind==='van'&&vanSpawn())||(kind==='shoot'&&shootSpawn())||(kind==='drunk'&&drunkSpawn());
    if(on){ EVENTS.next=(EVENTS.next+k+1)%3; EVENTS.kind=kind; return true; }
  }
  return false;
}
function eventStop(){
  if(EVENTS.kind==='shoot'&&EVENTS.shoot){
    for(const q of EVENTS.shoot.actors){ if(q.ev){ q.ev=null; if(!q.cop){ q.fleeT=3.5; q.fleeX=EVENTS.mk.x; q.fleeZ=EVENTS.mk.z; } q.parts.armR.rotation.x=0; } }
    EVENTS.shoot=null;
  }
  if(EVENTS.kind==='drunk'&&EVENTS.drunk){ EVENTS.drunk.drunkT=0; EVENTS.drunk.lane=EVENTS.drunk.lane0; EVENTS.drunk.g.rotation.z=0; EVENTS.drunk=null; }
  if(EVENTS.kind==='van'&&EVENTS.van){ const c=EVENTS.van; if(!c.dead){ carTargetsDrop(c.g); const ci=cars.indexOf(c); if(ci>=0) carsRemoveStable(ci); scene.remove(c.g); c.dead=true; c.g.visible=false; } if(c.vanBeacon) c.vanBeacon.visible=false; EVENTS.van=null; }   // ушёл по маршруту: из трафика прочь (вскрытый/сгоревший остов стоит дальше); AUDIT: dispose vanBeacon УБРАН — материал стал ОБЩИМ пулом, диспоз здесь гасил бы его для всех следующих фургонов
  EVENTS.kind=null; EVENTS.mk=null; EVENTS.loot=null; EVENTS.crack=0; EVENTS.t=R(55,95); evHud('');
}
// --- ИНКАССАТОР ---
let vanMat=null, vanTex0=null, vanPlateMat=null, vanBeaconMat=null;   // AUDIT: vanBeaconMat — маячок фургона: ОДИН материал на все vanSpawn (было: new SpriteMaterial на каждый вызов, диспоз только в живой ветке eventStop — остовы текли утечкой)
// П.21: пластина «КОЛЛЕКТОР» — ОДИНАКОВАЯ геометрия на обе стороны фургона (было по new на каждый
// vanSpawn). Записана в CAR_SHARED_GEO (03): фургон — машина из makeMovingCar, при снятии обход
// диспоза пропускает общие геометрии (03:539/1121) — без записи пластина умирала бы для всех фургонов
const VAN_PLATE_GEO=new THREE.PlaneGeometry(2.4,0.5);
CAR_SHARED_GEO.add(VAN_PLATE_GEO);
function vanSpawn(){
  const ps=playerState; const horiz=Math.random()<0.5;
  const line=horiz?Math.round(ps.z/P)*P:Math.round(ps.x/P)*P;   // дорога ИГРОКА: подъедет не дальше квартала
  if(line<0||line>NB0*P) return false;
  const maxT=laneMaxOf(horiz,line), along=horiz?ps.x:ps.z, side=Math.random()<0.5?1:-1;
  let t=CL(along+side*R(95,150),14,maxT-14);
  if(Math.abs(t-along)<70) t=CL(along-side*R(95,150),14,maxT-14);
  if(Math.abs(t-along)<60) return false;
  makeMovingCar(true); const c=cars[cars.length-1];
  c.van=true; c.carHp=110;   // 160 было неубиваемым (пистолетом 40 выстрелов) — 110 при броне ниже (пули ×0.7 в dmgCar)
  c.horiz=horiz; c.line=line; c.t=t; c.dirIdx=t>along?-1:1; c.lane=1.9; c.spd=7.5; c.spd0=7.5; c.turn=null;   // маршрут: дорога игрока, едет К нему (аудит: строка-комментарий съела настройку — фургон ездил по случайной дороге)
  c.vanStops=3; c.vanStopT=0; c.vanT0=t; c.vanPass=Math.abs(t-along)+12;   // первая остановка: у игрока (≤34 м) или сразу за его проекцией
  if(!vanMat){ vanMat=useCarEnv(new THREE.MeshStandardMaterial({color:0x3a4150,roughness:0.3,metalness:0.85}),0.9);
    const [cvv,cxv]=cvw(256,64); cxv.fillStyle='#1a2440'; cxv.fillRect(0,0,256,64); cxv.font='900 38px Arial'; cxv.textAlign='center'; cxv.textBaseline='middle';
    cxv.fillStyle='#ffd24a'; cxv.fillText('КОЛЛЕКТОР',128,34);
    vanTex0=new THREE.CanvasTexture(cvv); vanTex0.encoding=THREE.sRGBEncoding;
    vanPlateMat=new THREE.MeshBasicMaterial({map:vanTex0,toneMapped:false}); }
  const bm=carBodyMesh(c); if(bm) bm.material=vanMat;
  for(const s of [1,-1]){ const pl=new THREE.Mesh(VAN_PLATE_GEO,vanPlateMat); pl.position.set(-0.4,0.9,s*0.94); if(s<0) pl.rotation.y=Math.PI; pl.userData.noHit=true; c.bodyG.add(pl); }
  if(!vanBeaconMat) vanBeaconMat=new THREE.SpriteMaterial({map:glowT,color:0xffc020,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,opacity:0.9});   // AUDIT: ленивый пул как vanPlateMat (:588-592) — материал маячка один на все фургоны
  const bc=new THREE.Sprite(vanBeaconMat);
  bc.scale.setScalar(1.3); bc.position.set(1.6,2.05,0); bc.userData.beacon=true; c.g.add(bc); c.vanBeacon=bc;
  EVENTS.van=c; EVENTS.mk={x:c.g.position.x,z:c.g.position.z}; EVENTS.until=performance.now()+180000; EVENTS.loot=null; EVENTS.crack=0;
  showMsg('ИНКАССАТОР ВЫЕХАЛ ПО ТВОЕЙ ДОРОГЕ — ГРОХНИ ФУРГОН ИЛИ ВСКРОЙ НА ОСТАНОВКЕ',4); return true;
}
function vanHold(c,flee){   // встал насмерть: водитель убегает (yv нужен бегущему)
  c._vanFled=true; c.spd0=0; c.vanStops=0; c.vanStopT=1e9; c.yv=(c.g.rotation.y||0)+Math.PI/2;
  if(flee) spawnDriverFlee(c);
}
function vanOpen(how){   // финал: 'boom' (пожар/взрыв, 3 звезды) | 'crack' (E, 2 звезды) — деньги веером, фаза сбора
  const c=EVENTS.van, p=c.g.position; let tot=0;
  if(how!=='boom'){ vanHold(c,false); c.dead=true; c.spd=0; c.spd0=0; }   // вскрыт: остов стоит на месте, в трафик не вернуть
  for(let i=0;i<16;i++){ const a=R(0,6.283), r=R(0.8,5), v=RI(120,260); dropCash(p.x+Math.cos(a)*r,p.z+Math.sin(a)*r,v,R(0.1,0.7)); cash[cash.length-1].ev=true; tot+=v; }   // пачки низко: выше ~1.8 м стоя не собрать (порог |dy|<2.2)
  if(how==='boom') copKills+=10; else copKills=Math.max(copKills,1);
  recomputeWanted(); updateWantedHUD(); coinSound();
  const msg=how==='boom'?'ИНКАССАТОР ВСКРЫТ ВЗРЫВОМ: $'+tot+' — ХВАТАЙ И СВАЛИВАЙ (3 ЗВЕЗДЫ)':'ФУРГОН ВСКРЫТ: $'+tot+' — ХВАТАЙ И СВАЛИВАЙ (2 ЗВЕЗДЫ)';
  EVENTS.loot={got:0,sum:0,total:16,until:performance.now()+75000, msg:msg, msgUntil:performance.now()+4000}; EVENTS.mk={x:p.x,z:p.z}; EVENTS.crack=0;
  if(c.vanBeacon) c.vanBeacon.visible=false;
  showMsg(msg,4.5);   // «ПОЛИЦИЯ ЗА ТОБОЙ» выходит кадром позже (флаг copChaseOn в цикле машин) — фаза сбора 4 с держит своё
}
function vanTick(dt,now){
  const c=EVENTS.van, ps=playerState;
  if(EVENTS.loot){   // фаза сбора: пачки мечены ev, updateCash (05) считает подборы
    const L=EVENTS.loot; let left=0; for(const q of cash) if(q.ev) left++;
    if(now<L.msgUntil&&prison.msgText!==L.msg) showMsg(L.msg,(L.msgUntil-now)/1000+0.5);
    if(now>L.until||left===0){ const sum=L.sum; eventStop(); showMsg('СОБЫТИЕ ЗАВЕРШЕНО · ИЗ ИНКАССАТОРА +$'+sum,3.5); return; }
    if((_evHudAcc+=dt)>=0.12){ _evHudAcc=0; evHud('ХВАТАЙ КУШ · '+L.got+'/'+L.total+' · +$'+L.sum+' · '+Math.ceil((L.until-now)/1000)+' С'+evBar(L.got/L.total*100,'#ffd24a'),'#ffd24a'); }   // П.18: троттлинг ~0.12 с
    return;
  }
  if(c.dead){ vanOpen('boom'); return; }
  const p=c.g.position; EVENTS.mk.x=p.x; EVENTS.mk.z=p.z;
  if(c.vanBeacon) c.vanBeacon.visible=((now*0.006|0)%2)===0;
  const d=Math.hypot(p.x-ps.x,p.z-ps.z);
  if(c.carHp<80&&!c._vanFled){ vanHold(c,true); showMsg('ФУРГОН ВСТАЛ — ВОДИТЕЛЬ СБЕЖАЛ: ДЕРЖИ E — ВСКРЫТЬ, ИЛИ ДОЖГИ',3); }
  if(c.vanStopT>0&&c.vanStopT<1e8){ c.vanStopT-=dt; c.spd0=0;   // стоит на «остановке сбора»
    if(c.vanStopT<=0){ c.vanStops--; c.vanT0=c.t; if(c.vanStops>0){ c.spd0=7.5; showMsg('ИНКАССАТОР ЗАБРАЛ ВЫРУЧКУ И ЕДЕТ ДАЛЬШЕ',2.5); } } }
  else if(c.vanStops>0&&!c._vanFled){
    if(c.vanStops===3&&(d<=34||Math.abs(c.t-c.vanT0)>=c.vanPass)){ c.vanStopT=12; c.spd0=0; showMsg('ИНКАССАТОР ОСТАНОВИЛСЯ ЗА ВЫРУЧКОЙ (12 С): ГРОХНИ ИЛИ ДЕРЖИ E — ВСКРЫТЬ',3.5); }
    else if(c.vanStops<3&&Math.abs(c.t-c.vanT0)>=45){ c.vanStopT=10; c.spd0=0; showMsg('ИНКАССАТОР ОСТАНОВИЛСЯ ЗА ВЫРУЧКОЙ (10 С)',2.5); }
  }
  if(EVENTS.crack>0){   // вскрытие: eventInteract начинает по E, здесь копим, пока E держат и не отошли
    if(!(keys['KeyE']&&d<=6&&c.spd<=0.6)){ EVENTS.crack=0; showMsg('ВСКРЫТИЕ ПРЕРВАНО',1.5); }
    else { EVENTS.crack+=dt; if(now>EVENTS.crackSnd){ EVENTS.crackSnd=now+420; thudSound(); }
      if(EVENTS.crack>=2.2){ EVENTS.crack=0; vanOpen('crack'); return; } }
  }
  const hp=Math.round(c.carHp/1.6); let head, hint;
  if(EVENTS.crack>0){ head='ВСКРЫТИЕ ФУРГОНА · '+Math.round(EVENTS.crack/2.2*100)+'%'; hint='ДЕРЖИ E И НЕ ОТХОДИ'; }
  else if(c._vanFled){ head='ФУРГОН ОСТАНОВЛЕН · '+Math.round(d)+' М'; hint='ДЕРЖИ E — ВСКРЫТЬ (2 ЗВЕЗДЫ) · ИЛИ ДОЖГИ ДО ВЗРЫВА (3 ЗВЕЗДЫ)'; }
  else if(c.vanStopT>0&&c.vanStopT<1e8){ head='ИНКАССАТОР ЗАБИРАЕТ ВЫРУЧКУ · '+Math.ceil(c.vanStopT)+' С · '+Math.round(d)+' М'; hint='ДЕРЖИ E — ВСКРЫТЬ (2 ЗВЕЗДЫ) · ИЛИ ГРОХНИ (3 ЗВЕЗДЫ)'; }
  else { head='ИНКАССАТОР · '+Math.round(d)+' М · ОСТАНОВОК: '+c.vanStops; hint=c.vanStops===3?'ЕДЕТ К ТЕБЕ — ОСТАНОВИТСЯ РЯДОМ: ГРОХНИ ИЛИ ВСКРОЙ':(c.vanStops>0?'ДОГОНИ — ИЛИ ДОЖДИ ОСТАНОВКИ':'ФУРГОН ВСТАЛ — ГРОХНИ ИЛИ ДЕРЖИ E — ВСКРЫТЬ'); }   // AUDIT: после последней остановки spd0=0 — фургон замирает и остановок больше НЕ будет, «ДОЖДИ ОСТАНОВКИ» было ложью
  if((_evHudAcc+=dt)>=0.12){ _evHudAcc=0; evHud(head+'<br>'+hint+evBar(hp,hp>50?'#39ff70':(hp>25?'#ffd94a':'#ff5a5a')),'#ff9f1a'); }   // П.18: троттлинг ~0.12 с
  if(now>EVENTS.until||d>340){ eventStop(); showMsg('ИНКАССАТОР УШЁЛ ПО МАРШРУТУ',2.5); }
}
function eventInteract(){   // E-цепочка (14): фургон события — не машина для посадки
  if(EVENTS.kind!=='van'||!EVENTS.van||driving||EVENTS.loot) return false;
  const c=EVENTS.van, ps=playerState; if(c.dead) return false;
  const d=Math.hypot(c.g.position.x-ps.x,c.g.position.z-ps.z);
  if(d>6||Math.abs(ps.y-c.g.position.y)>2.5) return false;
  if(c.spd>0.6){ showMsg('НА ХОДУ НЕ ВСКРЫТЬ — ОСТАНОВИ ФУРГОН',2); return true; }
  if(!c._vanFled) vanHold(c,true);
  EVENTS.crack=0.0001; showMsg('ДЕРЖИ E — ВСКРЫВАЕМ ФУРГОН',2); return true;
}
function eventCap(){   // подпись E (11): у остановленного фургона — ВСКРЫТЬ
  if(EVENTS.kind!=='van'||!EVENTS.van||EVENTS.loot||driving||EVENTS.van.dead) return null;
  const c=EVENTS.van, ps=playerState, d=Math.hypot(c.g.position.x-ps.x,c.g.position.z-ps.z);
  if(d>5.5) return null; return c.spd<=0.6?'ВСКРЫТЬ':'ФУРГОН';
}
// --- ПЕРЕСТРЕЛКА ---
function shootPick(nCops,nGang){   // актёры из пула: без ролей и не на глазах у игрока (≥50 м)
  const ps=playerState, cops=[], gang=[];
  for(const p of peds){ if(p.ev||p.down>0||p.dead||p.seated||p.idle||p.dance||p.guard||p.gang||p.courier||p.boss||p.riot) continue;   // ФБ21: щит-копы не актёры перестрелки (щит и ev-hp запутались бы)
    const dx=p.g.position.x-ps.x, dz=p.g.position.z-ps.z; if(dx*dx+dz*dz<2500) continue;
    if(p.cop&&cops.length<nCops) cops.push(p); else if(!p.cop&&p.px!==undefined&&gang.length<nGang) gang.push(p);
    if(cops.length>=nCops&&gang.length>=nGang) break; }
  return {cops:cops,gang:gang};
}
function shootPlace(list,cx,cz,side,fx,fz){
  for(let k=0;k<list.length;k++){ const p=list[k];
    p.ev={side:side,out:false,cd:R(0.6,2.2),fx:fx,fz:fz,hp:2,hurt:false}; p.down=0; p.fall=0; p.kb=null; p.fleeT=0; p.scare=0;
    p.g.position.set(cx+(side==='c'?(k-1)*1.7:0),PLAT_H,cz+(side==='g'?(k-1)*1.7:0)); p.g.rotation.x=0; }
}
function shootSpawn(){
  const ps=playerState; let bx=0,bz=0,ok=false;
  for(let tr=0;tr<16&&!ok;tr++){ const i=RI(1,NB0-1), j=RI(1,NB0-1); bx=i*P; bz=j*P; const d=Math.hypot(bx-ps.x,bz-ps.z); if(d>=70&&d<=150) ok=true; }
  if(!ok) return false;
  const A=shootPick(3,3); if(A.cops.length<3||A.gang.length<3) return false;
  const gc={x:bx+9.5,z:bz+9.5}, cc={x:bx-9.5,z:bz-9.5};   // противоположные углы перекрёстка (тротуар)
  shootPlace(A.gang,gc.x,gc.z,'g',cc.x,cc.z); shootPlace(A.cops,cc.x,cc.z,'c',gc.x,gc.z);
  EVENTS.shoot={cops:A.cops,gang:A.gang,actors:A.cops.concat(A.gang),until:performance.now()+95000,wave:1,reinfT:0,gc:gc,cc:cc};
  EVENTS.mk={x:bx,z:bz};
  panicAt(bx,bz,46);
  showMsg('ПЕРЕСТРЕЛКА НА ПЕРЕКРЁСТКЕ: БАНДА ПРОТИВ КОПОВ — НЕ ЛЕЗЬ ИЛИ ПОМОГАЙ',4); return true;
}
function shootTick(dt,now){
  const S=EVENTS.shoot; if(!S){ eventStop(); return; }
  const alive=list=>{ for(const q of list){ if(q.ev&&q.down>0&&!q.ev.hurt) q.ev.out=true; }   // лёг не от нашей «царапины» (и от игрока) — выбыл
    for(const q of list) if(q.ev&&!q.ev.out) return true; return false; };
  const cw=alive(S.cops), gw=alive(S.gang);
  if(now>S.until){ showMsg('ПЕРЕСТРЕЛКА ОТСОХЛА',3); eventStop(); return; }
  if(cw&&gw) S.reinfT=0;
  else {
    if(S.wave>=3){ showMsg(cw&&!gw?'КОПЫ ВЗЯЛИ БАНДУ':(gw&&!cw?'БАНДА РАЗБИЛА ПАТРУЛЬ':'ПЕРЕСТРЕЛКА ОТСОХЛА'),3); eventStop(); return; }
    if(S.reinfT<=0) S.reinfT=2.5;   // пауза — и подкрепление проигравшей стороне
    else { S.reinfT-=dt; if(S.reinfT<=0){ S.reinfT=0; S.wave++;
      const A=shootPick(cw?0:3, gw?0:3);   // свежие бойцы только той стороне, что легла
      if(A.cops.length){ shootPlace(A.cops,S.cc.x,S.cc.z,'c',S.gc.x,S.gc.z); for(const q of A.cops){ S.cops.push(q); S.actors.push(q); } }
      if(A.gang.length){ shootPlace(A.gang,S.gc.x,S.gc.z,'g',S.cc.x,S.cc.z); for(const q of A.gang){ S.gang.push(q); S.actors.push(q); } }
      showMsg((A.cops.length&&A.gang.length)?'ПОДКРЕПЛЕНИЕ У ОБЕИХ СТОРОН':((A.cops.length?'ПОДКРЕПЛЕНИЕ КОПОВ':'ПОДКРЕПЛЕНИЕ БАНДЫ')+' — ВОЛНА '+S.wave+'/3'),3);
      panicAt(EVENTS.mk.x,EVENTS.mk.z,30);
      if(!A.cops.length&&!A.gang.length) S.wave=3;   // пул пуст — больше волн нет
    } }
  }
  if(now>EVENTS.scT){ EVENTS.scT=now+2500; panicAt(EVENTS.mk.x,EVENTS.mk.z,44,'shot'); }   // фидбек: зеваки убегают — не задеть случайно (копы агрятся за убийство)
  const ps=playerState, d=Math.hypot(EVENTS.mk.x-ps.x,EVENTS.mk.z-ps.z);
  if((_evHudAcc+=dt)>=0.12){ _evHudAcc=0; evHud('ПЕРЕСТРЕЛКА · ВОЛНА '+Math.min(S.wave,3)+'/3 · '+Math.round(d)+' М<br>'+(cw&&gw?'НЕ ЛЕЗЬ ИЛИ ПОМОГАЙ':'ПОДКРЕПЛЕНИЕ НА ПОДХОДЕ'),'#ff5a5a'); }   // П.18: троттлинг ~0.12 с
}
const _evA=new THREE.Vector3(), _evB=new THREE.Vector3();
// П.19: вспышки у рук стрелков перестрелки — пул 6 аддитивных спрайтов glowT (образец: маяк
// фургона). НЕ свет: число источников константно. Вспышка живёт ~0.08 с, пул переиспользуется по
// кругу. Имя EVMUZZLE (не MUZZLE): MUZZLE/muzzleFlash уже заняты в 10_demo_save — область общая!
const EVMUZZLE={pool:[],i:0};
(function(){ for(let k=0;k<6;k++){
  const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffd9a0,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false}));
  spr.scale.setScalar(0.55); spr.visible=false; spr.userData.noHit=true; scene.add(spr);
  EVMUZZLE.pool.push({spr,life:0}); } })();
function evMuzzleFlash(x,y,z){ const f=EVMUZZLE.pool[EVMUZZLE.i]; EVMUZZLE.i=(EVMUZZLE.i+1)%EVMUZZLE.pool.length;
  f.spr.material.opacity=1; f.spr.position.set(x,y,z); f.spr.visible=true; f.life=0.08; }
function updateEvMuzzle(dt){ for(const f of EVMUZZLE.pool){ if(f.life<=0) continue;
  f.life-=dt; if(f.life<=0) f.spr.visible=false; else f.spr.material.opacity=f.life/0.08; } }
function eventPedAI(p,dt){   // вызов из ветки педов frame(): актёр события живёт здесь, пока p.ev
  const e=p.ev; if(!e) return;
  if(e.hurt&&p.down<=0) e.hurt=false;   // встал после первого попадания — снова в бою
  p.g.rotation.y=Math.atan2(e.fx-p.g.position.x, e.fz-p.g.position.z);
  if(e.out) return;
  e.cd-=dt; if(e.cd>0) return;
  e.cd=R(0.9,2.0);
  const S=EVENTS.shoot; if(!S) return;
  const foes=e.side==='c'?S.gang:S.cops; let foe=null, n=0;
  for(const q of foes){ if(q.ev&&!q.ev.out&&q.down<=0){ n++; if(Math.random()<1/n) foe=q; } }   // «резервуар» — без аллокаций
  if(!foe) return;
  // LOS-гейт: стреляем только если прямая видна (иначе трассер и hit-бросок шли бок о бок
  // со столбом/стеной — проба D4). sg=true — стекло не мешает (семантика LOS остальных NPC)
  if(segBlocked(p.g.position.x,p.g.position.z,foe.g.position.x,foe.g.position.z,p.g.position.y+1.42,true)) return;
  addTracer(_evA.set(p.g.position.x,p.g.position.y+1.42,p.g.position.z), _evB.set(foe.g.position.x+R(-0.7,0.7),foe.g.position.y+R(0.9,1.5),foe.g.position.z+R(-0.7,0.7)));
  // П.19: вспышка у руки стрелка — 0.35 м в сторону цели (без аллокаций: направление из e.fx/fz)
  { const mdx=e.fx-p.g.position.x, mdz=e.fz-p.g.position.z, ml=Math.hypot(mdx,mdz)||1;
    evMuzzleFlash(p.g.position.x+mdx/ml*0.35, p.g.position.y+1.42, p.g.position.z+mdz/ml*0.35); }
  p.parts.armR.rotation.x=-1.45;
  distantShot();
  if(Math.random()<0.10){ foe.ev.hp--; foe.fall=0; foe.kb={x:R(-1.2,1.2),y:2.2,z:R(-1.2,1.2)};
    if(foe.ev.hp>0){ foe.ev.hurt=true; foe.down=R(0.8,1.4); }   // первая «царапина» — короткий нокдаун
    else { foe.ev.out=true; foe.down=R(7,11); } }
}
function distantShot(){ try{   // тихий «щелчок» далёкой перестрелки
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime, len=Math.floor(actx.sampleRate*0.06), buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.5);
  const src=actx.createBufferSource(); src.buffer=buf;
  const f=actx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=900; f.Q.value=0.7;
  const g=actx.createGain(); g.gain.setValueAtTime(0.14,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.06);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
}catch(e){} }
// --- ПЬЯНЫЙ ЗА РУЛЁМ (сама езда — в кинематической ветке цикла машин, 14_main) ---
function drunkSpawn(){
  const ps=playerState; let best=null;
  for(const c of cars){ if(c.dead||c.player||c.cop||c.mission||c.racer||c.van||c.parkedDyne||(c.knockT||0)>0||c.turn) continue;
    const dx=c.g.position.x-ps.x, dz=c.g.position.z-ps.z, d2=dx*dx+dz*dz; if(d2<3600||d2>22500) continue;
    best=c; if(Math.random()<0.4) break; }
  if(!best) return false;
  best.drunkT=R(45,70); best.drunkPh=R(0,6); best.lane0=best.lane; EVENTS.drunk=best; EVENTS.mk={x:best.g.position.x,z:best.g.position.z};
  showMsg('ПЬЯНЫЙ ЗА РУЛЁМ — ОСТОРОЖНО НА ДОРОГЕ',3.5); return true;
}
function drunkTick(dt,now){
  const c=EVENTS.drunk; if(!c||c.dead||c.drunkT<=0){ eventStop(); return; }
  if(c.player){ eventStop(); return; }   // игрок угнал пьяную машину: drunkT больше не тикает — событие гасим
  EVENTS.mk.x=c.g.position.x; EVENTS.mk.z=c.g.position.z;
  if(now>EVENTS.scT){ EVENTS.scT=now+1500; panicAt(c.g.position.x,c.g.position.z,11); }
  const d=Math.hypot(c.g.position.x-playerState.x,c.g.position.z-playerState.z);
  if(d>220){ eventStop(); return; }
  if((_evHudAcc+=dt)>=0.12){ _evHudAcc=0; evHud('ПЬЯНЫЙ ЗА РУЛЁМ · '+Math.round(d)+' М · '+Math.ceil(c.drunkT)+' С<br>ОСТОРОЖНО НА ДОРОГЕ','#39ff70'); }   // П.18: троттлинг ~0.12 с
}
