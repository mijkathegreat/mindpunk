"use strict";
// ФБ87 — ЧЕСТНЫЕ ОТРАЖЕНИЯ: reflection-probe куб из proxy-сцены (клоны светящегося сабсета
// главной сцены: клуб/вывески/аллея/фонари/звёзды/небо; МАКС-добор: статичные чанки города +
// точки фар/стопов + света hemi/sun/moon). Уровни: 0 НЕТ (побитово текущее поведение) /
// 1 НИЗК (road+walk) / 2 СРЕД (+лужи, зеркало клуба, светофоры/конусы в сабсете) / 3 МАКС (+машины, стёкла).
// pave×4 env-своп ОТКАЗАНО: замер probe_refl fwd wet L2 +1.6 мс/кадр (пиксельный env на мощёной
// площади) — pave остаётся без env как до ФБ87, мокрый sheen им даёт tile specW (wet-флаг alpha).
// Куб 64/128/256 px граней, рендер 1 ГРАНЬ ЗА КАДР round-robin (полное обновление <=6 кадров),
// только пока (уровень>0 && (AIRF.wet>0.01 || уровень==3)) — в сухую на НИЗК/СРЕД цена нулевая.
// Хук: обёртка renderFrame ПОСЛЕ tile-обёртки (15:769) — цепочка 16->15->orig, грань рендерится
// до пасса A tile и до renderFrame forward. Вручную frame() не дёргается (инвариант 14_main:1812).
// Меню: строка data-act="refl" (11_ui_input) + клавиша KeyY; сейв: поле refl (10) + pending
// (14_main:2047, сейв применяется до загрузки 16) — потребление в конце этого файла.
const REFL={level:0, active:false, cube:null, size:0, scene:null, faces:null, face:0, cullR:160, culls:[],
  px:1e9, pz:1e9, py:1e9, built:-1, written:new Map(), cones:null, lens:null, syncs:null, curSize:0};
const REFL_NAMES=['НЕТ','НИЗК','СРЕД','МАКС'];
const REFL_SIZE=[0,128,128,256];   // FB87n: НИЗК/СРЕД подняты до 128 — грань 64 px = текстель 1.4°, вывеска в 2-3 текстелях плавала ступеньками во все стороны при смещении probe; 128 вдвое мельче текстель, сабсет маленький — цена только fill
// ФБ97: разрешение куба под ULTRA — МАКС 512 px/грань (зеркальные лужи: 256 при 90° fov давал мыльную
// мазню вывесок в отражении), СРЕД 256. Цена — fill грани round-robin (1 грань/кадр), на дискретке копейки.
function reflSize(l){ if(l===3) return 512; if(l===2) return 256; return REFL_SIZE[l]; }   // ФБ98-1: разрешение куба фикс (зеркальные лужи), гейт ULTRA снят
const REFL_K=[0,0.7,0.85,1.0];   // вес probe в env-члене specW по уровню
const reflMatClones=new Map();
const reflPos=new THREE.Vector3();

// Куб хранит LINEAR: тонмап главной сцены не должен протекать в probe — клоны материалов
// с toneMapped=false; skyMat остаётся ОБЩИМ (его uniform-ы sandAmt/uCloud анимируются в 13/14).
function reflCloneMat(m){
  let c=reflMatClones.get(m);
  if(c) return c;
  c=m.clone(); c.toneMapped=false;
  reflMatClones.set(m,c);
  return c;
}
function reflAdd(o,sharedMat){
  if(!o) return null;
  const c=o.clone();
  // FB94-30: tile сажает FX-объекты (transparent/additive/Points/Sprite) и конусы/beam
  // на слои 1/2 (15_tilelight:167,172 o.layers.set(kind)), а Object3D.copy в r128
  // копирует layers.mask — клон наследует маску, и камера-грань probe (дефолтный
  // слой 0) её не видит: при tile, включённом ДО отражений, огни и часть вывесок
  // пропадают из них. REFL.scene рисуется только камерами граней (слой 0) — сброс.
  c.layers.set(0);
  c.material=sharedMat?sharedMat:reflCloneMat(o.material);
  // Points с sizeAttenuation:false живут в ЭКРАННЫХ пикселях: на грани probe 64-256 px
  // 5-пиксельный фонарь стал бы гигантским блобом в отражениях — масштабируем размер
  // отношением к 1080 (в кубе свет = геометрия, а не экранная приманка).
  if(!sharedMat&&c.isPoints&&c.material.sizeAttenuation===false)
    c.material.size=Math.max(0.6,o.material.size*REFL.curSize/1080);
  REFL.scene.add(c);
  return c;
}
// Proxy-сцена пересобирается при смене уровня (клоны делят геометрию/материалы — память мала)
function reflBuild(lvl){
  if(!REFL.scene) REFL.scene=new THREE.Scene();
  for(let i=REFL.scene.children.length-1;i>=0;i--) REFL.scene.remove(REFL.scene.children[i]);
  reflMatClones.clear();
  REFL.curSize=reflSize(lvl);   // ФБ97: разрешение под ULTRA
  REFL.cones=null; REFL.lens=null; REFL.syncs=[]; REFL.culls=[];
  scene.traverse(o=>{
    if(o===skyMesh){ reflAdd(o,skyMat); return; }
    if(o===window.__stars){ reflAdd(o); return; }
    if(o===sunSprite||o===moonSprite){ REFL.syncs.push({a:reflAdd(o), b:o}); return; }
    const m=o.material;
    if(m===clubNeonMat||m===clubHaloMat||m===clubPoolMat||m===lampGlowMat) reflAdd(o);
  });
  for(const o of (window.__reflExtra||[])) reflAdd(o);
  if(lvl>=2){
    REFL.lens=[];
    for(const m of tlLensMeshes) REFL.lens.push(reflAdd(m));
    REFL.cones=[];
    for(const m of (LAMPCONE.list||[])) REFL.cones.push(reflAdd(m));
  }
  if(lvl>=3){
    for(const m of (window.__reflMax||[])){ const cc=reflAdd(m);
      // FB93: запись отсечки — сфера чанка (геометрия мировая, mesh на нуле)
      if(cc&&cc.geometry){ if(!cc.geometry.boundingSphere) cc.geometry.computeBoundingSphere();
        const bs=cc.geometry.boundingSphere;
        REFL.culls.push({o:cc, x:bs.center.x+cc.position.x, y:bs.center.y+cc.position.y,
          z:bs.center.z+cc.position.z, r:bs.radius}); } }
    reflAdd(headGlowP); reflAdd(tailGlowP);   // общая геометрия Points — позиции фар синкаются сами
    // света для статичных чанков (standard-материалы без света = чёрные): клоны hemi/sun/moon
    const lh=hemi.clone(); REFL.scene.add(lh); REFL.syncs.push({a:lh, b:hemi});
    // Target клона не входит в REFL.scene: без него его matrixWorld остаётся
    // на нуле/старой позиции, и направленный свет светит не туда. Добавляем цель
    // рядом с клоном — renderer обновит её вместе с proxy-сценой.
    const ls=sun.clone(); ls.castShadow=false; REFL.scene.add(ls,ls.target); REFL.syncs.push({a:ls, b:sun});
    const lm=moon.clone(); REFL.scene.add(lm,lm.target); REFL.syncs.push({a:lm, b:moon});
  }
}
// Динамика синкается раз за обновление куба (раз в <=6 кадров): конусы фонарей, фаза светофоров,
// спрайты светил, параметры hemi/sun/moon. Пульс clubNeonMat и геометрия glow-точек — общие, сами.
function reflSync(){
  if(REFL.cones) for(let i=0;i<REFL.cones.length;i++){
    const a=REFL.cones[i], b=LAMPCONE.list&&LAMPCONE.list[i];
    if(!a||!b) continue;
    a.position.copy(b.position); a.quaternion.copy(b.quaternion); a.scale.copy(b.scale); a.visible=b.visible;
  }
  if(REFL.lens) for(let i=0;i<REFL.lens.length;i++){
    const a=REFL.lens[i], b=tlLensMeshes[i];
    if(a&&b) a.visible=b.visible;
  }
  for(const s of (REFL.syncs||[])){
    const a=s.a, b=s.b;
    if(!a||!b) continue;
    if(a.isSprite){ a.position.copy(b.position); a.scale.copy(b.scale); a.material.opacity=b.material.opacity; }
    else if(a.isHemisphereLight){ a.color.copy(b.color); a.groundColor.copy(b.groundColor); a.intensity=b.intensity; }
    else if(a.isDirectionalLight){
      a.color.copy(b.color); a.intensity=b.intensity; a.position.copy(b.position);
      if(b.target&&a.target){ a.target.position.copy(b.target.position); a.target.updateMatrixWorld(); }
      a.updateMatrixWorld();
    }
  }
}
function reflEnsureCube(size){
  if(REFL.size===size&&REFL.cube) return;
  if(REFL.cube) REFL.cube.dispose();
  REFL.size=size;
  const hf=renderer.capabilities.isWebGL2;
  REFL.cube=new THREE.WebGLCubeRenderTarget(size,{format:THREE.RGBAFormat,
    type:hf?THREE.HalfFloatType:THREE.UnsignedByteType, generateMipmaps:false,
    minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter});
  REFL.faces=[];
  const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const ups=[[0,-1,0],[0,-1,0],[0,0,1],[0,0,-1],[0,-1,0],[0,-1,0]];   // FB87f: GL-спека куб-карты (r128 CubeCamera: боковые up (0,-1,0), py (0,0,1), ny (0,0,-1)) — иначе грани повёрнуты внутри себя
  for(let i=0;i<6;i++){
    const c=new THREE.PerspectiveCamera(90,1,0.5,3000);
    c.up.set(ups[i][0],ups[i][1],ups[i][2]);
    c.position.copy(reflPos);
    c.lookAt(reflPos.x+dirs[i][0], reflPos.y+dirs[i][1], reflPos.z+dirs[i][2]);
    REFL.faces.push(c);
  }
}
// Присваивание envMap с треканем: null<->cube меняет ключ программ (USE_ENVMAP) — needsUpdate
// только на таком переходе; cube->cube (ФБ78-4) рекомпиляции не стоит.
function reflWrite(mat,obj){
  if(!mat) return;
  const prev=REFL.written.has(mat)?REFL.written.get(mat):undefined;
  if(prev===obj) return;
  const wasNull=(prev===null||prev===undefined);
  REFL.written.set(mat,obj);
  mat.envMap=obj;
  if((obj===null)!==wasNull) mat.needsUpdate=true;
}
function reflSwaps(wet,nightK){   // ФБ108-1: nightK — канон мокрого неба день/ночь (порог как u.tEnv 15_tile:947)
  const wetOn=wet>0.01, lvl=REFL.level;
  const skyCanon=(nightK>0.55)?cityEnvNight:cityEnv;
  const probe=(REFL.active&&REFL.cube)?REFL.cube.texture:null;
  const roadW=(lvl>=1&&wetOn)?probe:skyCanon;
  reflWrite(roadMat,roadW);
  reflWrite(walkMat,roadW);
  // FB87q: откат ФБ87o — трава/лесная подстилка всегда без env-свопа («трава у жоры
  // все ещё как каток — убери отражение с травы»); null возвращает канон, probe не зависнет.
  reflWrite(grassMat,null); reflWrite(forestFloorMat,null);
  // pave×4 НЕ получают env-своп (замер probe_refl: fwd wet L2 +1.6 мс/кадр — пиксельный env
  // на мощёной площади не окупает): как до ФБ87 pave без env, мокрый sheen им даёт tile specW.
  const pudCanon=skyCanon;   // ФБ98-1: канвас фейкового неона PUDDLE_NIGHT снят с пути луж («без ультры в лужах вот этот фейковый неон и мыло») — канон = зеркало неба
  PUDDLE.mat.roughness=0.02; PUDDLE.mat.color.setHex(0x46525b);   // ФБ98-1: зеркальные лужи БЕЗ гейта ULTRA (фикс, не фича): тёмный F0 + низкая roughness всегда (диагностика fb97_diag: молочная мазня = F0 0xdfe8f0 почти-белый металл)
  reflWrite(PUDDLE.mat,(lvl>=2&&wetOn)?probe:pudCanon);
  if(clubMirror) reflWrite(clubMirror.material,skyCanon);   // FB87h: probe из-под земли зеркальному шару врал бы — канон
  const carCanon=carEnvNightOn?carEnvNight:carEnvDay;
  for(const m of carEnvMats) reflWrite(m,carCanon);   // FB87h: кузову probe-зеркало под землёй врало бы горизонтом — канон как до ФБ87
  // ФБ89 п.3: на МАКС стёклам офиса — НАСТОЯЩИЙ probe («сделай на них самих тоже
  // отражения если это теперь недорого»): swap cube->cube без рекомпиляции (ФБ78-4);
  // ниже МАКС — канон cityEnv как до ФБ89.
  reflWrite(glassMatOff,(lvl>=3&&probe)?probe:skyCanon);
}
function reflFrame(nightK){
  const lvl=REFL.level, wet=AIRF.wet;
  const U97=window.__ULTRA;   // ФБ97
  const active=lvl>0&&(wet>0.01||lvl===3||(U97&&U97.on&&U97.probe));   // ФБ97: ULTRA.probe — probe всегда ВКЛ (стёкла/кузова/вода хотят его и в сухую)
  REFL.active=active;
  const u=(typeof TILE!=='undefined'&&TILE.comp)?TILE.comp.uniforms:null;
  if(u){ u.uReflK.value=active?REFL_K[lvl]:0; u.tRefl.value=(active&&REFL.cube)?REFL.cube.texture:null; }
  if(!active){ reflSwaps(wet,nightK); return; }
  if(REFL.built!==lvl){ reflBuild(lvl); REFL.built=lvl; }
  reflEnsureCube(reflSize(lvl));   // ФБ97: разрешение под ULTRA
  // FB87h: непрерывное следование (снап сетки 8 м = ступеньки отражения при беге) и ЗЕРКАЛЬНАЯ
  // точка глаза ниже y=0 (y=-2): луч из неё по отражённом R проходит через пиксель земли в истинную
  // точку зеркала — точное плоское зеркало для горизонтальных мокрых поверхностей (параллакс на
  // высоте глаза обрезал верх дома в отражении: «дом короче»). Вертикальным целям куб из-под земли
  // врёт горизонтом — они на каноне (reflSwaps ниже).
  // FB87h3: зеркальная точка КАМЕРЫ (глаза), не игрока — планарная точность верна для любой
  // позиции глаза; probe по игроку давал параллакс (камера сзади) и колонна неона гасла.
  // FB87i: low-pass позиции probe — камера при беге/повороте движется скачками (орбита xz +
  // покачивание y), грани round-robin «догоняют» скачок рассинхроном = подёргивание отражения.
  // lerped-цель (tau ~0.08 с) делает скачок на обновлении грани малым; по y гасится кач камеры.
  const tx=camera.position.x, tz=camera.position.z, ty=-camera.position.y;
  if(REFL.py===1e9){ REFL.px=tx; REFL.pz=tz; REFL.py=ty; }
  // FB87p: позиция probe = ТОЧНОЕ ЗЕРКАЛО (snap), low-pass убран: планарное зеркало точно
  // только когда probe в зеркальной точке камеры; лаг lerp (xz 0.25 / y 0.06) = параллакс-
  // ошибка, читаемая как вертикальное дрожание при повороте/движении (ФБ87p). Скачки прежих
  // раундов лежали в round-robin рассинхроне граней, закрытом полным кубом в движении (ФБ87k);
  // сглаживание было поверх ним и само стало ошибкой.
  REFL.px=tx; REFL.pz=tz; REFL.py=ty;
  // FB87l: позиции граней КАЖДЫЙ активный кадр: eps-гейт 0.02 м при медленном повороте
  // замораживал probe и затем скачковал — микро-ступени (боковое смещение probe читается
  // как дрожание по вертикали). 6 Vector3.copy за кадр — копейки.
  reflPos.set(REFL.px,REFL.py,REFL.pz);
  if(REFL.faces) for(const c of REFL.faces) c.position.copy(reflPos);
  // FB93: отсечка дальних чанков от probe (cullR, 0=выкл): запись только при смене видимости
  if(REFL.culls.length&&REFL.cullR>0) for(const e of REFL.culls){
    const dx=e.x-reflPos.x, dy=e.y-reflPos.y, dz=e.z-reflPos.z;
    const vis=(Math.sqrt(dx*dx+dy*dy+dz*dz)-e.r)<REFL.cullR;
    if(e.o.visible!==vis) e.o.visible=vis;
  }
  // FB87l: синк анимируемых свойств клонов с оригиналами (окна домов/пульс неона/плафоны:
  // клон замораживал emissiveIntensity/color на момент строительства сабсета — днём в
  // отражении окна светились ночным значением).
  reflSync();
  // FB87m: синк анимируемых свойств РАЗ В СЕКУНДУ (60 активных кадров): каждый кадр —
  // сверх-траты (вопрос юзера); день/ночь и пульс меняются за секунды, лаг 1 с невидим.
  if((REFL.msync=(REFL.msync||0)+1)%60===1){    REFL.syncTick=true;   // FB87r: тик синка = тик полного куба
    for(const e of reflMatClones){ const o=e[0], c=e[1];
      c.color.copy(o.color); if(o.emissive)c.emissive.copy(o.emissive);
      // FB87p: ночная компенсация whiteout: куб хранит LINEAR (r128 не применяет toneMapping
      // при рендере в RT — эмпирика fb87s withTM==noTM), а «выжженно-белые» окна прямой видимости
      // создаёт ACES+bloom ПОСЛЕ куба; strik с весом ~0.33 до whiteout не доходит и сохраняет
      // тон эмиссии («в отражении окна цветнее»). x3 ночью доводит strik до интенсивности
      // прямого окна (whiteout ACES); днём коэффициент 1 (окна не горят). MeshBasic (неон/вывески)
      // без emissive не тронут.
      if(o.emissiveIntensity!==undefined)c.emissiveIntensity=o.emissiveIntensity*(nightK>0.5?3:1);
      // FB94-12: opacity и material.visible огней анимируются у оригинала КАЖДЫЙ кадр
      // (lampGlowMat 14_main:260-261, clubHaloMat/clubPoolMat 14:523-525), а клон
      // получал только цвет — огни в отражениях застывали на значении момента
      // включения (дневной opacity=0/visible=false лип вечным). Копия на тике
      // синка (лаг 1 с — конвенция ФБ87m); писателей у клонов больше нет.
      c.opacity=o.opacity; c.visible=o.visible; }
  }
    REFL.tick=(REFL.tick||0)+1;
  // FB87k: В ДВИЖЕНИИ — весь куб каждый кадр (6 граней из одного положения probe: stale-граней
  // нет вообще, рассинхрон = источник подёргивания уходит); В ПОКОЕ — 2 грани (содержимое скакать
  // нечему). Дельта цели за кадр > 4 мм = движение камеры/probe.
  const dm=Math.abs(tx-(REFL.ltx===undefined?tx:REFL.ltx))+Math.abs(ty-(REFL.lty===undefined?ty:REFL.lty))+Math.abs(tz-(REFL.ltz===undefined?tz:REFL.ltz));
  REFL.ltx=tx; REFL.lty=ty; REFL.ltz=tz;
  // ФБ108-1c: поворот — тоже «движение»: dm-гейт смотрел только на ПОЗИЮ, поворот на месте
  // (стоять рядом и двигать камерой) = «покой» -> 1 грань за кадр, грани РАЗНОЙ свежести
  // сметаются отражённым вектором = вертикальное дрожание отражения при повороте (класс
  // ФБ87k/p, но поворот в гейт так и не попал). Кватернион: 1-dot ≈ θ²/2; порог 1e-6 ≈ 0.05°/кадр,
  // в покое без ввода ровно 0, медленный обзор превышает его на порядки.
  const _q108=camera.quaternion;
  let rot108=0;
  if(REFL.lqw!==undefined){ const d108=Math.abs(_q108.x*REFL.lqx+_q108.y*REFL.lqy+_q108.z*REFL.lqz+_q108.w*REFL.lqw); rot108=1-d108; }
  REFL.lqx=_q108.x; REFL.lqy=_q108.y; REFL.lqz=_q108.z; REFL.lqw=_q108.w;
  // P3-PERF: каденция граней настраиваема: в движении 6 (как было — round-robin давал дрожание, ФБ87k/p), в покое 1 вместо 2 (содержимому куба скакать нечему): -0.4 мс/кадр
  const nf=REFL.syncTick?6:((dm>0.004||rot108>1e-6)?(REFL.nfMove||6):(REFL.nfRest||1));   // ФБ108-1c: поворот в гейте движения   // FB87r: на тике синка весь куб: round-robin nf=2 держал грани в разных синк-эпохах до 3 кадров — поворот сметал ступеньки пульса между гранями = дрожание (K×3 ФБ87p умножил заметку)
  for(let q=0;q<nf;q++){
    const f=REFL.face; REFL.face=(REFL.face+1)%6;
    renderer.setRenderTarget(REFL.cube,f);
    renderer.render(REFL.scene,REFL.faces[f]);
    renderer.setRenderTarget(null);
  }
  REFL.syncTick=false;
  reflSwaps(wet,nightK);
}
function reflSet(n){
  n=Math.max(0,Math.min(3,n|0));
  if(n===REFL.level) return;
  REFL.level=n;
  if(REFL.built!==n) REFL.built=-1;   // ФБ103-2: было `lvl` (НЕ существует в этой области) — ReferenceError на КАЖДОМ reflSet: REFL.level менялся, built не сбрасывался, а исключение убегало из menuAct ДО menuRender (подпись меню «ОТРАЖЕНИЯ» залипала на НЕТ). Сборка уровня из прогрева РЕЖИМЫ сохраняется —
  // первый Y не пересобирает proxy (одноразовый hitch уходил игроку в полёт)
  if(n>0&&typeof showMsg==='function') showMsg('ОТРАЖЕНИЯ: '+REFL_NAMES[n],1.8);
}
window.reflSet=reflSet;
window.__BUILD=window.__BUILD||'—';   // ФБ96-6: штамп ставит boot-скрипт city.html (единый источник правды); здесь только чтение для консоли
console.log('NEON GRID build: '+window.__BUILD);
// window-прокси: 10_demo_save/11_ui_input грузятся ДО 16 — их ссылки на REFL должны переживать
// гонку загрузки (johnny жмёт клавиши до конца boot: cdp_shot.wait_ready проверяет только 01/04)
window.REFL=REFL;
window.REFL_NAMES=REFL_NAMES;
window.addEventListener('keydown',e=>{ if(e.code!=='KeyY'||e.repeat) return; reflSet((REFL.level+1)%4); });
// сейв применяется в 14_main ДО загрузки этого файла — уровень приезжает через __reflPending
if(typeof window.__reflPending==='number'&&window.__reflPending>=0) reflSet(window.__reflPending);
if(typeof window.__ultraPending==='number'&&window.__ultraPending>=0&&window.__ULTRA){ window.__ULTRA.on=window.__ultraPending?1:0; if(typeof applyQuality==='function') applyQuality(); }   // ФБ97: ULTRA из сейва
// Хук ПОСЛЕ tile-обёртки renderFrame (15:769-772): цепочка 16->15->orig
const _rf16=renderFrame;
renderFrame=function(nightK){ reflFrame(nightK); return _rf16(nightK); };
// ФБ101: старт прогрева после ПОСЛЕДНЕГО файла — compile-волна js/14 идёт уже после tilePrePatch
// (одна волна компиляции вместо двух) и ярлык ПРОГРЕВ в лоадере стоит после всех файловых (бар не откатывается).
window.__bootReady=1;   // ФБ108-3: ПОСЛЕДНИЙ файл обоих контуров — render-gate js/01 открывается
prewarmStart();