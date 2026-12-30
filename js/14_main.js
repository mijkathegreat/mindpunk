// ============================================================
// NEON GRID — 14_main: ввод, E-цепочка, MAIN LOOP frame()
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// MAIN LOOP
// ============================================================
const DAY_SECONDS=60;
const DRIFT={score:0,t:0,key:''};   // дрифт-комбо (фидбек «5»)
let startTime=performance.now();   // let: эпилог сюжета сдвигает отсчёт, чтобы цикл продолжился с его рассвета
var TILE_ACTIVE=true;   // ФБ108-2: зеркало TILE.on (было false): при tile по умолчанию lampGate js/14:355 и LAMPCONE js/13:398 обязаны жить по тайлу с ПЕРВОГО кадра, иначе реальные лампы светли бы поверх виртуальных: зеркало TILE.on (было false): при tile по умолчанию lampGate js/14:355 и LAMPCONE js/13:398 обязаны жить по тайлу с ПЕРВОГО кадра, иначе реальные лампы светли бы поверх виртуальных   // ФБ66: TDZ-безопасное зеркало TILE.on — city.html грузит скрипты ПОЭТАПНО, rAF может тикнуть между js/14 и js/15, а TILE (const в 15) до своей оценки в TDZ (typeof НЕ спасает — TDZ-let бросает ReferenceError, урок ФБ53); var вне TDZ, пишет его T-тумблер js/15
let prevT=startTime;
let fWkE=0,fIvE=0;   // ФБ67: EMA работы frame() и EMA интервала кадров — CPU-bound детектор для лестницы качества (ветка drop)
const camPos=new THREE.Vector3(playerState.x,2,playerState.z-6);
const camAim=new THREE.Vector3(); let camAimOn=false;   // крышный кинематограф: скользящий прицел (без рывков)
camera.position.copy(camPos);
let tlPrev=-1;
// Небесные цвета и векторы камеры пересчитываются каждый кадр. Раньше на каждый кадр
// создавалось ~10 объектов (Color/Vector3) — мусор и GC-приудары. Теперь scratch-объекты.
const SKY_TOP_D=new THREE.Color().setRGB(0.085,0.27,0.70), SKY_TOP_N=new THREE.Color().setRGB(0.008,0.015,0.04);
const SKY_HOR_D=new THREE.Color().setRGB(0.60,0.76,1.0),  SKY_HOR_N=new THREE.Color().setRGB(0.05,0.07,0.135);
const SUN_D=new THREE.Color().setRGB(1,0.94,0.84),        SUN_S=new THREE.Color().setRGB(1,0.40,0.15);
const _cTop=new THREE.Color(), _cHor=new THREE.Color(), _cSun=new THREE.Color();
const _vSun=new THREE.Vector3(), _vDes=new THREE.Vector3(), _vTgt=new THREE.Vector3(), _vTgt2=new THREE.Vector3();
const _vCity=new THREE.Vector3(); // направление от камеры к центру города — для городского ореола неба
const _cFog=new THREE.Color(0.105,0.07,0.035); // тёплая примесь ночного тумана (натриевые фонари)
const dbgEl=document.getElementById('dbg'); let dbgOn=false;
// БОЛЬШАЯ КАРТА: при BMAP.on frame() НЕ рендерит мир — последний скомпозированный
// кадр остаётся на канвасе под оверлеем. renderer.setSize при resize обнуляет буфер
// -> флаг требует ОДИН ре-рендер на следующем кадре (resize-хендлер в 10 рендер не
// вызывает — свой слушатель здесь). Разовый рендер при ОТКРЫТИИ карты ставит
// bmapToggle (11, патчер «Карты и интерфейс»).
let bmapDirty=true;
addEventListener('resize',()=>{ bmapDirty=true; });
addEventListener('wheel',function(e){ const S=window.STHAVEN; if(S&&S.ride&&window.__rideCam){ window.__rideCam.dist=CL(window.__rideCam.dist+e.deltaY*0.03,8,90); } },{passive:true});   // ФБ35: колесо — дистанция камеры полёта
let beamGateOn=null;   // порог видимости лучей фар (п.37): null — состояние ещё не выставлено

// Видимость педов меряется в 3D. Раньше радиус был только горизонтальным, и пока
// игрок в лифте или на 8-м этаже «рядом» считались все пешеходы улицы под зданием:
// сотни мешей в shadow-проходе и в draw calls. hideExterior — тот же смысл для машин.
let hideExterior=false;
let roofOpenSky=false;   // игрок высоко и сверху открытое небо (крыша): улицу под ним НЕ прячем (frame() считает один раз за кадр)
function pedVisible(x,z,y,sd2){
  if(sd2>=10000) return false;   // 100 м (фидбек: ×2 к дистанции отрисовки)
  const dy=y-playerState.y;
  // в шахте — только своё «этаж» (педы, что ходят вокруг квартала офиса,
  // формально внутри габарита здания, но под шахтой их не видно совсем)
  const lim=hideExterior?3:14;
  if(dy>lim) return false;                              // пешеход выше игрока — не рисуем
  // Пешеход ниже игрока: с открытой крыши улицу НЕ гасим (фидбек «снайперка с крыши
  // Mindbox — пешеходов не видно»: крыша в 32 м, старые ворота ±14 гасили всю
  // улицу под игроком). Под потолком (этажи/лифт/пентхаус) — старое правило:
  // сотни мешей улицы падали бы в draw calls зря.
  if(dy<-lim&&!roofOpenSky) return false;               // чужой этаж ниже — не рисуем
  // hideExterior активен и в шахте Arasaka: там виден квартал башни (Адам), в офисной — квартал офиса
  if(hideExterior && !(x>219.5&&x<248.5&&z>219.5&&z<248.5) && !(x>319&&x<357&&z>215&&z<253)) return false;
  return true;
}

// ФБ69: куллинг педов вне кадра (фидбек «а нельзя не рисовать педов которые не в кадре? За углом или
// просто за спиной»). Два гейта: (1) фрустум камеры — сфера r=2 м, тело не отрезается на середине шага
// у кромки экрана; (2) окклюзия стенами — segBlocked (js/10) с честной высотой: забор h<1.4 не прячет
// пешехода, стекло (sg=true) не прячет, низкие rc.hy (под балконом) не прячут. Срезанный пед уходит в
// штатный setPedVisible(p,false): группа снимается с графа — PEDR-синк (гейт !p.g.parent в js/04), лица,
// волосы и shadow-проход пропускают его автоматически, js/04 не тронут. Мемоизация по кадру (_pcStamp
// инкремент в frame()); window.__pedCullOff — флаг A/B для проб (принудительно не куллить).
let _pcStamp=0, _pcFrS=-1;
const _pcFr=new THREE.Frustum(), _pcPm=new THREE.Matrix4(), _pcSp=new THREE.Sphere();
function pedCulled(p){
  if(window.__pedCullOff) return false;
  // AUDIT-28: фоторежим ставит орбиту в 14_main ПОСЛЕ цикла педов — куллинг по фрустуму/окклюзии игровой
  // камеры прятал педов, попавших в кадр фотокамеры (setPedVisible(p,false) снимает группу с графа).
  // В фоторежиме не куллим по камере: дистанционные гейты (pedVisible/sd2) остаются, а кадр рендерится
  // матрицами фотокамеры (AUDIT-4 в renderFrame).
  if(PHOTO.on) return false;
  if(p._pcS===_pcStamp) return p._pc;
  let c=false;
  if(_pcFrS!==_pcStamp){ _pcFrS=_pcStamp;
    // FB86-FRUSTUM: matrixWorldInverse отстаёт на кадр (композиция матриц в renderFrame ПОСЛЕ ped-цикла),
    // а position/quaternion уже свежие — во вращении фрустум смотрел на позу КАДР НАЗАД и куллил педов
    // в ТЕКУЩЕМ виде («пешеходы исчезают при повороте камеры»). Force-пересчёт здесь = фрустум по текущей позе.
    camera.updateMatrixWorld(true);
    _pcPm.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    _pcFr.setFromProjectionMatrix(_pcPm); }
  _pcSp.set(p.g.position,2.0);
  if(!_pcFr.intersectsSphere(_pcSp)) c=true;
  else{
    const dx=camera.position.x-p.g.position.x, dz=camera.position.z-p.g.position.z;
    // ближние педы по окклюзии НЕ куллим: пешеход в метре от камеры за тонкой колонной обязан быть виден
    // FB83-OC: тяжёлый рейкаст segBlocked кэшируем на педе (TTL 100 мс) — профиль показал ~6% CPU
    // на segBlocked+colNear каждый кадр; окклюзия меняется медленно, 100 мс stale невидимы.
    // FB86: ближний гейт окклюзии 3 м -> 30 м: педов БЛИЗКО камеры («на глазах») окклюзия не куллит —
    // орбит-поворот камеры меняет camera.position, луч ped->camera заметает углы и видимый пед пропадал;
    // дальние >30 м куллят как прежде (и segBlocked-вызовов меньше).
    if(dx*dx+dz*dz>900){ const nw=performance.now();
      // FB86: кэш ФБ83-OC инвалидируется при сдвиге камеры >3 м (орбит-поворот); при ходьбе <3 м за 100 мс — кэш жив
      const moved=(p._pcOx===undefined)||(Math.abs(camera.position.x-p._pcOx)>3||Math.abs(camera.position.z-p._pcOz)>3);
      if(p._pcOcT===undefined||nw-p._pcOcT>100||moved){ p._pcOcT=nw; p._pcOx=camera.position.x; p._pcOz=camera.position.z; p._pcOc=segBlocked(p.g.position.x,p.g.position.z,camera.position.x,camera.position.z,p.g.position.y+1.4,true); }
      if(p._pcOc) c=true; }
  }
  p._pcS=_pcStamp; p._pc=c; return c;
}
function pedVis(x,z,y,sd2,p){ return pedVisible(x,z,y,sd2) && !pedCulled(p); }
function pedVisP(p,x,z,y,sd2){ return pedVis(x,z,y,sd2,p); }   // ФБ69 фикс: вызовы несли p первым аргументом setPedVisible — обёртка прокидывает его в pedVis

// AUDIT: общий хелпер сбивания уличной мебели (фонари/светофорные стойки/пропсы) —
// раньше ТРИ почти идентичных блока дублировали проекционный гейт и схему
// spinK/shake/thud. Константы по типам (Rc/тормоз/пороги) передаются как есть —
// поведение каждого блока не изменено.
function knockStreetItem(car,list,rc,o){
  // ФБ52 (workflow «Оптимизация FPS»): sin/cos курса инвариантны списку — раньше
  // платились каждым живым элементом (три реестра на кадр за рулём = сотни триго)
  const hd7=(car.yv!==undefined)?car.yv:(car.g.rotation.y||0)+Math.PI/2;
  const fx7=Math.sin(hd7), fz7=Math.cos(hd7);
  for(const it of list){
    if(it.dead) continue;
    const px=it.x-car.g.position.x, pz=it.z-car.g.position.z;
    const Rc=rc, d2=px*px+pz*pz;   // контакт «бампер к основанию»
    // проекционный гейт (находка «фонарь-круг»): круг Rc меряется ОТ ЦЕНТРА машины — стоящая
    // тачка в 2.2 м сбоку сбивала столб через бок (проба T7: dead=true у фонаря в 2.2 м).
    // Сбиваем там, куда реально дотягивается кузов: вдоль курса ±(L/2+0.55), поперёк
    // ±(полуборт+0.6). Лобовое поведение сохранено: машина встаёт у коллайдера столба на
    // ~2.7 м от центра — это внутри продольной полудлины.
    const lx7=px*fx7+pz*fz7, lz7=pz*fx7-px*fz7;   // ФБ52: hd7/fx7/fz7 вынесены над циклом
    if(Math.abs(lx7)>car.L*0.5+0.55||Math.abs(lz7)>(car.truck?1.12:(car.bike?0.3:0.9))+0.6) continue;
    const d=Math.sqrt(d2), nx=px/d, nz=pz/d, rel=car.vx*nx+car.vz*nz;
    if(rel<o.relMin&&d>Rc-o.relD) continue;           // медленное касание — предмет остаётся стеной
    o.knock(it,nx,nz,rel,car.vx,car.vz);
    car.vx*=o.brake; car.vz*=o.brake;
    if(o.spin) car.spinK=CL((car.spinK||0)+(car.vx*nz-car.vz*nx)*0.10,-2.2,2.2);   // тяжёлый предмет: машина получает spin (у мебели spin не было — как в оригинале)
    car.g.position.x-=nx*o.push; car.g.position.z-=nz*o.push;
    shake=Math.min(1.2,shake+CL(rel*o.shK,o.shLo,o.shHi));
    if(rel>o.thMin) thudSound(CL(rel/o.thDiv,o.thLo,o.thHi));
    if(o.spkMin!==undefined&&rel>o.spkMin) addSparks(_vSun.set(car.g.position.x+nx*1.2,o.spkY,car.g.position.z+nz*1.2),null,0xffe08a,Math.min(14,3+(rel|0)));
    break;                              // один выбой за кадр — следующий контакт на следующем
  }
}
// Опции по типам — ВСЕ константы как в оригинальных трёх блоках:
const KNOCK_LAMP={knock:knockLamp,brake:0.62,push:0.3,relMin:1.2,relD:0.5,spin:true,shK:0.05,shLo:0.15,shHi:0.8,thMin:-1e9,thDiv:13,thLo:0.3,thHi:1,spkMin:2,spkY:1.4};
const KNOCK_TL={knock:knockTL,brake:0.6,push:0.3,relMin:1.2,relD:0.5,spin:true,shK:0.05,shLo:0.15,shHi:0.8,thMin:-1e9,thDiv:13,thLo:0.3,thHi:1,spkMin:2,spkY:1.2};
const KNOCK_PROP={knock:knockProp,brake:0.93,push:0.12,relMin:1.0,relD:0.35,spin:false,shK:0.02,shLo:0.05,shHi:0.3,thMin:3,thDiv:22,thLo:0.15,thHi:0.5};
// AUDIT: скрыть огни машины из потока точек (остов/raceHideCar/запасные слоты) —
// двустрочное обнуление headGlowPos/tailGlowPos дублировалось в трёх местах.
function hideCarGlows(ci){ for(let k=0;k<2;k++){ headGlowPos[(ci*2+k)*3+1]=-100; tailGlowPos[(ci*2+k)*3+1]=-100; } }

let hudClkMq=-1, hudClkHh=-1;   // ФБ52: гейт пересбора строки часов (fmtClock квантует минуты)
let _heliPrev=false;   // Аудит-23: состояние полицейского вертолёта предыдущего кадра (heliSpotHide — один раз на переход)
let qLowN=0, qHiN=0;   // ФБ53g: подряд окна fps для гистерезиса лестницы качества
window.__qLog=[];   // ФБ53g: лог шагов качества (фриз-корреляция)
const _laneB=new Map();   // ФБ52b: вёдра полос для «паровозика» (пересобирается в кадре)
const PEDG=16, _PEDGW=Math.ceil((MAXX-MINX+80)/PEDG), _PEDGH=Math.ceil((MAXZ-MINZ+80)/PEDG);
const _pedGrid=(function(){ const a=new Array(_PEDGW*_PEDGH); for(let i=0;i<a.length;i++)a[i]=[]; return a; })();   // ФБ52b: сетка видимых педов для дав machines
function _pedGIdx(x,z){ let gi=Math.floor((x-MINX+32)/PEDG), gj=Math.floor((z-MINZ+32)/PEDG); if(gi<0)gi=0; else if(gi>=_PEDGW)gi=_PEDGW-1; if(gj<0)gj=0; else if(gj>=_PEDGH)gj=_PEDGH-1; return gi*_PEDGH+gj; }
// ФБ120: НОЧНАЯ ТЕНЬ ОТ БЛИЖАЙШЕГО ФОНАРЯ («герой»). В сцену тень отбрасывало только солнце — ночью
// персонаж, машины и мебель стояли без теней. Герой — SpotLight-НОСИТЕЛЬ ТЕНЕВОЙ КАРТЫ, В СЦЕНУ НЕ
// ДОБАВЛЕН: число светов и теней в основных рендерах не меняется, ключи программ r128 те же (урок
// ФБ53d — ни рекомпиляций, ни потяжелевших шейдеров). Ночью он встаёт на ближайший к игроку фонарь;
// js/15 сам рисует его depth-карту (renderer.shadowMap.render([HERO],…)) и композит tile умножает
// вклад виртуального дубля этого фонаря на выборку из карты. Forward не тронут (там 20 реальных
// фонарей без теней). Замер ФБ103-4: один depth-пасс ~10% кадра на SwiftShader; spot = 1 грань.
// На тач-устройствах карта 512. userData.dis — ручной запрет (пробы). Хук: window.__HERO.
const HERO=new THREE.SpotLight(0xffd9a0,0,16,1.15,0.4,1.9);
HERO.castShadow=true;
HERO.shadow.mapSize.set((document.body&&document.body.classList.contains('touch'))?512:1024,(document.body&&document.body.classList.contains('touch'))?512:1024);
HERO.shadow.camera.near=1.2; HERO.shadow.camera.far=18;   // near 1.2 — плафон/кронштейн фонаря не отбрасывают тень на фасад (ФБ120-fix2: near 0.5 давал тёмную полусферу на стене); far = distance + запас
HERO.shadow.bias=-0.0004; HERO.shadow.normalBias=0.04;
HERO.shadow.autoUpdate=true;   // частоту задаёт js/15 (heroShadowPass) — сам three героя не видит
HERO.position.set(0,-200,0); HERO.target.position.set(0,-201,0);
window.__HERO=HERO;
window.NIGHTSHADOW={on:true};   // ФБ122: настройка «улучшенные тени ночью» (меню) — при ВЫКЛ герой-фонарь полностью гаснет: userData.on=false ниже + ранний выход heroShadowPass в js/15; по умолчанию ВКЛ
function frame(){
  const now=performance.now();
  _pcStamp++;   // ФБ69: штамп кадра для мемоизации pedCulled
  const dt=CL((now-prevT)/1000,0.001,0.05); const rawDt=now-prevT; prevT=now;
  if(rawDt>0&&rawDt<500) fIvE=fIvE?fIvE*0.9+rawDt*0.1:rawDt;   // ФБ67: EMA интервала (пропуск пауз вкладки >500 мс)
  // БОЛЬШАЯ КАРТА (M, фидбек «почти на весь экран, игру паузить»): весь апдейт
  // мира скипается — живёт только отрисовка карты поверх застывшего кадра
  if(BMAP.on){ bmapFrame(); if(bmapDirty){ bmapDirty=false; renderFrame(BLOOM.k); } ePulse=false; requestAnimationFrame(frame); return; }   // ФБ110-1: E, тапнутый под картой, не стреляет взаимодействием после её закрытия   // renderFrame каждый кадр НЕ зовём: кадр под картой застывает
  const moveKeys=(MMENU.open||mission.open||CRUN.open||casino.open||shop.open||sto.open)?{}:keys;
  // ----- FPS counter -----
  fpsN++;
  if(now-fpsT>=500){ const f=Math.round(fpsN*1000/(now-fpsT)); fpsEl.textContent=f+' FPS';
    fpsEl.style.color=f>=50?'#39ff70':(f>=30?'#ffd94a':'#ff5a5a'); fpsN=0; fpsT=now;
    if(dbgOn){ const ri=renderer.info;
      dbgEl.textContent='fps '+f+'   q'+qLevel+'   dpr '+(DPR_CAP*Q_STEPS[qLevel]).toFixed(2)+
        '\ndraw calls '+ri.render.calls+'   tri '+ri.render.triangles+
        '\npeds near '+activePeds.length+'   shadow 2048->'+sun.shadow.mapSize.x+
        '\ngeoms '+ri.memory.geometries+'   tex '+ri.memory.textures; }
    if(!WARM.on&&now>qHoldUntil&&!shooting){   // ФБ48-3: прогревочные кадры (медленные) адаптивное качество не роняют; ФБ73: на зажатом спуске качество НЕ тронуто — провал fps очереди/паники не платится реаллокацией холста+теней поперёк боя («дёргается экран»)
      // ФБ53g (фризы первой ночи): гистерезис — провал после ДВУХ подряд окон <40 (одиночный
      // провал ночью = туман/толпа, не деградация GPU), hold 7 с; подъём после ТРЁХ >=58,
      // hold 20 с (ФБ53h: таймеры вернули — 12/30 были слишком медленными). Раньше каскад шагов каждые 7 с на первой ночи сессии = серия реаллокаций
      // холста+теней = дикий фриз; вторая ночь молчала (q на дне), утро = шаг подъёма.
      if(f<40 && qLevel<Q_STEPS.length-1){ qLowN++; qHiN=0;
        if(qLowN>=2){ qLowN=0;
          // ФБ67: CPU-bound гейт лестницы — EMA работы frame() >= 0.72*EMA интервала кадров значит,
          // что узкое место НЕ разрешение (CPU/three.js-обходы/submission): понижение внутреннего
          // разрешения fps не поднимет, а каждый шаг = реаллокация холста+~9 RT (хич) и мыло без выгоды.
          if(fIvE>0&&fWkE>0.72*fIvE){ if(window.__qLog) window.__qLog.push({a:'cpubound',f:f,q:qLevel}); }
          else { qLevel++; applyQuality(); qHoldUntil=now+7000;   // ФБ53h: 7 с, как до ФБ53g
            if(window.__qLog) window.__qLog.push({a:'drop',f:f,q:qLevel}); } } }
      else if(f>=58 && qLevel>0){ qHiN++; qLowN=0;
        if(qHiN>=3){ qHiN=0; qLevel--; applyQuality(); qHoldUntil=now+20000;   // ФБ53h: 20 с, как до ФБ53g
          if(window.__qLog) window.__qLog.push({a:'rise',f:f,q:qLevel}); } }
      else { qLowN=0; qHiN=0; }
    }
  }
  // сюжетное время: пока STORY ведёт хронометраж (закат Джонни / луна / ночь / рассвет),
  // мир живёт от STORY.t — день можно заморозить или тянуть куда нужно драматургии
  let t;
  if(STORY.timeOn){ STORY.t=(STORY.t+dt*STORY.rate/DAY_SECONDS+1)%1; t=STORY.t; }
  else t=((now-startTime)/1000)%DAY_SECONDS/DAY_SECONDS;
  const ang=t*Math.PI*2;
  const sunDir=_vSun.set(Math.cos(ang), Math.sin(ang), Math.cos(ang)*0.35).normalize();
  const sy=window.__forceNight?-1:sunDir.y;
  const day=SM(-0.18,0.22,sy);
  const lightsOn=1-day;
  const sunsetAmt=(1-SM(0.0,0.3,Math.abs(sy)));

  // ----- sky & lights -----
  const top=_cTop.copy(SKY_TOP_D).lerp(SKY_TOP_N,1-day);
  const hor =_cHor.copy(SKY_HOR_D).lerp(SKY_HOR_N,1-day);
  const suncol=_cSun.copy(SUN_D).lerp(SUN_S,sunsetAmt);
  skyMat.uniforms.topColor.value.copy(top);
  skyMat.uniforms.horizonColor.value.copy(hor);
  skyMat.uniforms.sunDir.value.copy(sunDir);
  skyMat.uniforms.sunColor.value.copy(suncol);
  skyMat.uniforms.dayAmt.value=day;
  skyMat.uniforms.sunsetAmt.value=sunsetAmt;
  skyMat.uniforms.time.value=now*0.001; // дрейф облаков
  _vCity.set(CX-camera.position.x,0,CZ-camera.position.z);
  if(_vCity.lengthSq()>4) skyMat.uniforms.cityDir.value.copy(_vCity.normalize()); // в центре — оставляем прошлое направление
  // день/ночь для отражений: днём полная, ночью приглушённая (куб статичный — «дневной»)
  for(const m of envMats) m.envMapIntensity=(0.22+day*0.62)*m.userData.envI*(1+0.5*AIRF.wet);   // дождь: мокрый асфальт, неон отражается
  scene.fog.color.copy(hor).multiplyScalar(0.55);
  if(lightsOn>0.05) scene.fog.color.lerp(_cFog, lightsOn*0.30);
  scene.fog.density=0.0014-lightsOn*0.0004;   // ФБ12-4: ночь (было 0.0015) — неон/билборды с смотровой читаются; ФБ95-5: база 0.0022->0.0014, ночь 0.0015->0.0010 — фидбек «туман подзаебал, убирает красоту игры»: на 300 м fg 0.35->0.13, на 500 м 0.70->0.30
  skyMesh.position.copy(camera.position);

  sun.intensity=SM(-0.06,0.25,sy)*1.3; sun.color.copy(suncol);
  const sunCastNow=sy>0.04, sunCastChanged=sunCastNow!==sun.castShadow;
  sun.castShadow=sunCastNow;
  sun.position.set(playerState.x+sunDir.x*90, sunDir.y*90, playerState.z+sunDir.z*90);
  sun.target.position.set(playerState.x,0,playerState.z);
  moon.intensity=lightsOn*0.10;
  moon.position.set(playerState.x-sunDir.x*90, -sunDir.y*90+40, playerState.z-sunDir.z*90);
  hemi.intensity=0.055+day*0.55+THUNDER.flash*0.4;   // молния: мгновенный скачок общего света (без новых источников)
  hemi.color.setRGB(0.55,0.68,0.85);
  // ночная почвенная подсветка тёплая: город освещён натриевыми фонарями, а не «синькой»
  hemi.groundColor.setRGB(0.10+lightsOn*0.07,0.09+lightsOn*0.05,0.08+lightsOn*0.035);

  // sun & moon sprites
  sunSprite.position.copy(camera.position).addScaledVector(sunDir,800);
  sunSprite.material.opacity=CL(SM(-0.08,0.02,sy)*(1+sunsetAmt),0,1);
  sunHalo.position.copy(sunSprite.position);
  sunHalo.material.opacity=CL(SM(-0.08,0.02,sy)*(0.12+sunsetAmt*0.4),0,0.55);
  moonSprite.position.copy(camera.position).addScaledVector(sunDir,-800);
  moonSprite.material.opacity=CL(-sy*2.5,0,1);
  moonHalo.position.copy(moonSprite.position);
  moonHalo.material.opacity=CL(-sy*2.5,0,1)*0.30;
  window.__stars.opacity=CL(-sy*2.2,0,1)*0.9;

  // emissive night stuff — окна горят тусклее, чтобы ночь была темнее
  // (эмиссия фасадов поднята: новые окна в половине тёмные, яркость светящихся
  // должна вытягивать ночной силуэт города, а не тонуть в ACES)
  const gl=lightsOn;
  // окна начинают зажигаться уже на закате, а не после полной темноты
  const glE=CL(lightsOn+sunsetAmt*0.25,0,1);
  const gl2=glE*0.85;
  for(const m of facadeMats) m.emissiveIntensity=gl2*m.userData.li;
  for(const m of dachaGlow) m.emissiveIntensity=glE*0.95;
  screenMat.emissiveIntensity=0.45+0.13*Math.sin(now*0.0033)+0.05*Math.sin(now*0.017); // мониторы Mindbox «живые»
  if(dachaWater){ // живая вода пруда: медленное мерцание блика + холодное ночное свечение
    dachaWater.roughness=0.045+0.030*Math.sin(now*0.0013);
    dachaWater.emissive.setRGB(0.010*gl,0.030*gl,0.055*gl);
  }
  // внутри офиса окна фасада не должны гореть: гасим эмиссию, пока игрок в здании
  const inOffice=(playerState.x>219.5&&playerState.x<248.5&&playerState.z>219.5&&playerState.z<248.5);
  officeShellMat.emissiveIntensity=inOffice?0:glE*officeShellMat.userData.li;
  // витраж входа ночью чуть светится изнутри (после разбития стекла intensity не важна — меша нет в сцене)
  glassMatOff.emissiveIntensity=inOffice?0:glE*0.14;
  lampGlowMat.opacity=glE*(0.85+Math.sin(now*0.0011)*0.06);
  lampGlowMat.visible=glE>0.02;   // дневной гейт: r128 пропускает рендер только по material.visible, не по opacity=0
  lampGlassMat.emissiveIntensity=glE*2.4; // плафон новой модели светится вместе с точками-бликами
  updateLampCones(dt,glE,now);   // конусы света под 10 ближайшими фонарями (ночь)
  headGlowMat.opacity=glE*0.95; tailGlowMat.opacity=glE*0.85;
  headMat2.emissive.setRGB(glE*2.0,glE*1.8,glE*1.3);
  tailMat2.emissive.setRGB(glE*1.5,glE*0.03,glE*0.03);
  beamMat.opacity=glE*0.32;   // ФБ53b: x2 — beamMat переехал на FrontSide (один аддитивный слой вместо двух), компенсация точна: аддитивный бленд линеен
  // дневной гейт лучей фар: порог on=glE>0.04, visible переключается ТОЛЬКО при смене
  // порога (цикл по всем лучам каждый кадр не нужен). Сгоревшие (userData.burned —
  // проставляет 09/10) обратно не включаем. allBeams объявляет патчер «Машины» в 03.
  const beamOn=glE>0.04;
  if(beamOn!==beamGateOn&&typeof allBeams!=='undefined'){ beamGateOn=beamOn;
    for(const b of allBeams) if(!b.userData.pCar) b.visible=beamOn&&!b.userData.burned; }   // ФБ13: pCar ведёт блок ниже
  // ФБ49-2: ФБ13-гейт pBeamOn УБРАН — конусов у машин игрока больше нет (фидбек
  // «убери конусы у машины игрока. Только нормальный свет»): аддитивные beam-меши
  // остались только у трафика/копов (эмбиентный ночной гейт beamOn выше); свет фар
  // машины игрока — реальный SpotLight (форс headLights[0] ниже по кадру).
  neonFrame(glE,now);   // неон-контуры, витрины, таксофоны, мерцание вывесок (п.2/п.3)
  carEnvFrame(glE);   // краска машин: дневная карта ↔ ночная с огнями (п.4; glE объявлен выше по кадру)
  // гистерезис: заходим в <70 м, выходим из освещённой зоны только за 110 м
  const odx=playerState.x-234, odz=playerState.z-234, od2=odx*odx+odz*odz;
  if(officeLit){ if(od2>12100) officeLit=false; } else if(od2<4900) officeLit=true;
  const nearOffice=officeLit;
  // то же для башни Arasaka — новую лампу не заводим: тот же officeLights[0] переезжает
  // в шахту/холл/пентхаус (число светов в сцене постоянно — invariant 3)
  const adx=playerState.x-339, adz=playerState.z-234, ad2=adx*adx+adz*adz;
  if(arasakaLit){ if(ad2>12100||arasaka.dead) arasakaLit=false; } else if(ad2<4900&&!arasaka.dead) arasakaLit=true;
  const nearAras=arasakaLit;
  // 1 лампа — на этаже игрока (центр этажа); остальные этажи тёмные. В кабине
  // лифта лампа переезжает в шахту: свой источник в кабине был бы вторым светом
  // в шейдере, а это самый дорогой умножитель на каждый пиксель экрана
  if(nearOffice){
    if(ELEV.playerIn()) officeLights[0].position.set(ELEV.scx,ELEV.cabY()+2.35,ELEV.scz);
    else{
      let bi=0,bd=1e9; for(let i=0;i<OFFICE_LVL.length;i++){ const d=Math.abs(OFFICE_LVL[i]+1.8-playerState.y); if(d<bd){bd=d;bi=i;} }
      officeLights[0].position.set(234,OFFICE_LVL[bi]+2.6,234);
    }
  }
  if(nearAras){   // после офисной позиции — перезаписываем: игрок физически не может быть в двух башнях сразу
    if(AELEV.playerIn()) officeLights[0].position.set(AELEV.scx,AELEV.cabY()+2.35,AELEV.scz);
    else if(playerState.y>ARS.RFLOOR-2) officeLights[0].position.set(338,ARS.RFLOOR+2.6,240);   // пентхаус
    else if(playerState.y<-1.5&&playerState.x>ARS.MK0&&playerState.x<ARS.MK1&&playerState.z>ARS.MKZ0&&playerState.z<ARS.MKZ1)
      officeLights[0].position.set(340,ARS.MB+2.8,236);                                         // Микоши (-1)
    else officeLights[0].position.set(338,PLAT_H+2.6,234);                                      // холл
  }
  // ФБ109-4: больница — та же лампа (новых светов нет, число светов постоянно): гистерезис-
  // ПРЯМОУГОЛЬНИК зала (273..299 × 169..185); круг 70/110 м от центра зала накрыл бы вход офиса
  // (центры в 52 м). На крыше (y>PLAT_H+7) и вне зала — выкл. Позиция — ПОСЛЕ офиса/Arasaka:
  // игрок не может быть в двух зданиях сразу.
  {
    const hx4=playerState.x-286, hz4=playerState.z-177, hy4=playerState.y<PLAT_H+7;
    if(window.__hospLit){ if(!hy4||Math.abs(hx4)>21||Math.abs(hz4)>15) window.__hospLit=false; }
    else if(hy4&&Math.abs(hx4)<13.5&&Math.abs(hz4)<8.5) window.__hospLit=true;
    if(window.__hospLit) officeLights[0].position.set(286,PLAT_H+5.0,177);
  }
  // днём тоже горит: кровля теперь закрывает солнце
  for(const l of officeLights){ l.intensity=(nearOffice||nearAras||window.__hospLit)?((ELEV.playerIn()||AELEV.playerIn())?1.7:1)*(0.4+gl*0.7):0; }
  antennaBlinkMat.color.setRGB(1,0.1,0.2).multiplyScalar(CL(0.4+0.6*Math.abs(Math.sin(now*0.0022)),0.15,1)*Math.max(gl,0.2)+0.15);
  // неоновая аллея: две вывески мигают кадрами (visible, материалы константны)
  if(alleyBlink1) alleyBlink1.visible=((now*0.0037|0)%3)!==0;
  if(alleyBlink2) alleyBlink2.visible=((now*0.0031|0)%4)!==0;

  // уличные фонари реально светят ночью: источники переезжают к ближайшим фонарям
  lampLightT-=dt;
  if(lampLightT<=0){
    lampLightT=0.4;
    const PX=playerState.x, PZ=playerState.z, cand=[];
    // в режиме L ищем до 95 м (иначе 20 источников не заполнить), обычно 60 м
    const rad2=lampAllOn?9025:3600;
    for(let k=0;k<lampGlowPos.length;k+=3){
      if(lampGlowArr[k+1]<0) continue; // сбитый фонарь не светит
      const lx=lampGlowArr[k], lz=lampGlowArr[k+2];
      const d2=(lx-PX)*(lx-PX)+(lz-PZ)*(lz-PZ);
      if(d2<rad2) cand.push([d2,lx,lz]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const pool=lampAllOn?lampAllLights:lampRealLights;
    for(let k=0;k<pool.length;k++){
      // ФБ120: ближайший фонарь — «герой» ночной тени (HERO): ночь (glE>0.12) и не дальше 24 м. Герой —
      // не свет сцены (только носитель теневой карты для tile), реальный пул ламп не затрагивает.
      HERO.userData.on=!!(cand[0]&&cand[0][0]<576&&glE>0.12)&&!HERO.userData.dis&&window.NIGHTSHADOW.on;   // ФБ122: гейт настройки «ночные тени»
      if(HERO.userData.on){ HERO.userData.lx=cand[0][1]; HERO.userData.lz=cand[0][2]; HERO.position.set(cand[0][1],6.2,cand[0][2]); HERO.target.position.set(cand[0][1],0,cand[0][2]); }   // ФБ124: гистерезис fix4b убран (no-op — probe_fb121_lamp: 8 смен и с ним, и без); прямой переезд к ближайшему фонарю
      const l=pool[k], c=cand[k];
      if(c){ l.position.set(c[1],6.2,c[2]); l.userData.on=true; }
      else l.userData.on=false;
    }
  }
  for(const l of lampRealLights){
    const on=!lampAllOn&&!!l.userData.on&&glE>0.12; // в режиме L ближние уже среди 20
    l.intensity=on?glE*1.4:0;
  }
  // днём И в кабинах лифтов прячем доп. источники (бесполезны, а шейдер платит даже
  // с intensity=0): кабина закрыта со всех сторон, вклад уличных фонарей в её
  // поверхности нулевой, но каждый пиксель (весь экран — стены кабины) платит за
  // все 20 источников. На высоте НЕ прячем (фидбек): вид на ночной город с башен
  // должен оставаться — плафоны и световые пятна на асфальте независимы от этих
  // источников и горят всегда. Перекомпиляции кэшируются после первого прохода,
  // как и существующие две за игровой день на рассвете/закате
  const inCab=ELEV.playerIn()||AELEV.playerIn();
  // ФБ78-4: пул фонарей ВСЕГДА visible — число точечных ПОСТОЯННО 24/7 (доктрина ФБ53d: рекомпиляция = смена КЛЮЧА, не интенсивности). Гейт целиком в интенсивности: день/кабина/tile = 0.
  //lampAllVis больше не флипается: волна рекомпиляций стыков (17:00/6:00 экранного, ~31+31 программы) мертва структурно
  lampAllVis=true;
  const lampGate=lampAllOn&&glE>0.1&&!inCab&&!TILE_ACTIVE;   // tile по-прежнему не платит за пул в композите — виртуальные покрывают (js/15 poolN=0)
  for(const l of lampAllLights) l.intensity=(lampGate&&l.userData.on)?glE*1.4:0;
  // ФБ120: интенсивность героя — каждый кадр (glE плывёт); в кабинах лифта и на низком качестве (q>=3,
  // слабые телефоны) тень выключена ценой — на программы это не влияет (герой вне сцены)
  HERO.intensity=(HERO.userData.on&&glE>0.12&&!inCab&&qLevel<3)?glE*1.4:0;
  lampPoolMat.opacity=glE*0.78;
  lampPoolMat.visible=glE>0.02;   // дневной гейт тёплых пятен фонарей (см. lampGlowMat)
  if(rivPoolMat){ rivPoolMat.opacity=glE*0.78; rivPoolMat.visible=glE>0.02; }   // шаг 2b: пятна набережной — тот же гейт
  arasakaBannerMat.opacity=0.3+glE*0.7; // днём тлеет, ночью горит как неон

  // фары машин реально светят ночью: выбор ближайших машин редкий (без мусора
  // для GC), а позиция/направление прожектора — каждый кадр, чтобы свет
  // ехал вместе с машиной и поворачивал вместе с рулём
  headLightT-=dt;
  if(headLightT<=0){
    headLightT=0.3;
    const PX=playerState.x, PZ=playerState.z;
    headCand.length=0;
    for(const c of cars){
      if(c.dead||raceHideCar(c)) continue;
      // ФБ53i (фидбек «фары гаснут, а свет от них остаётся»): выбор прожектора НЕ смотрел на
      // car.lightsOn — ночная шоукара/купе с выключенными фарами попадала в headCand как
      // ближайшая машина и получала SpotLight «бесплатно» (лужа света перед кузовом оставалась).
      // Машина игрока (showcar-флаг) участвует в выборе только с включёнными фарами; в
      // машине и так форс lightCar — гейт по playerLightsOn для симметрии. Трафик/парковка
      // не тронуты: ночной свет чужих машин — дизайн города.
      if(c.showcar&&!(c===driving?playerLightsOn:(c.lightsOn!==false))) continue;
      const dx=c.g.position.x-PX, dz=c.g.position.z-PZ, d2=dx*dx+dz*dz;
      // ФБ105-4: СВОЯ машина (showcar/купе) держит приоритетный слот фар на ЛЮБОЙ дистанции —
      // гейт 65 м отрезал SpotLight своей машины: пешком отбегая от шоукара лужа фар гасла (фидбек)
      if(c.showcar){ headCand.push([-1,c]); continue; }
      if(d2<4225) headCand.push([d2,c]);
    }
    headCand.sort((a,b)=>a[0]-b[0]);
    for(let k=0;k<headLights.length;k++) headLights[k].userData.car=headCand[k]?headCand[k][1]:null;
  }
  for(const l of headLights){
    const c=l.userData.car, on=!!c&&glE>0.12;
    if(on){
      const ry=c.g.rotation.y, hl=c.L*0.5-0.15;
      const fx=Math.cos(ry), fz=-Math.sin(ry);
      l.position.set(c.g.position.x+fx*hl,0.82,c.g.position.z+fz*hl);
      l.target.position.set(c.g.position.x+fx*(hl+26),0.15,c.g.position.z+fz*(hl+26));
      l.intensity=glE*3.3;
    } else l.intensity=0;
  }
  // СВОИ ФАРЫ (F в машине): headLights[0] форсируется на машину игрока каждый кадр —
  // между тиками выбора (0.3 с) свет едет вместе с кузовом; одна уличная машина
  // временно теряет свет — честная плата, roofCine/heliSpot не трогаем
  // ФБ49-2: состояние фар живёт на МАШИНЕ (car.lightsOn): после выхода прожектор остаётся на
  // брошенной машине — «машина сохраняет фары при покидании» (в радиусе пула 65 м)
  const lightCar=(driving&&driving.type!=='heli')?(playerLightsOn?driving:null)
    :((MYCAR&&MYCAR.lightsOn&&!MYCAR.dead&&!MYCAR.bike)?MYCAR:null);   // ФБ49-2: в машине — по тумблеру F; пешком — брошенная машина со светом
  let forceCar=lightCar;
  if(forceCar&&!driving){   // брошенная — только в радиусе пула (65 м): иначе прожектор уедет за машиной по всему городу
    const ldx=forceCar.g.position.x-playerState.x, ldz=forceCar.g.position.z-playerState.z;
    if(ldx*ldx+ldz*ldz>4225) forceCar=null;
  }
  if(forceCar&&!headLights[0].userData.spot){   // НЕ roofCine: локальная const ниже по frame = TDZ -> фриз rAF-цепи по F в машине (см. урок FP-блоков); spot=true во время крышного кино

    const fyv=(forceCar.yv!==undefined)?forceCar.yv:(forceCar.g.rotation.y||0)+Math.PI/2;   // идиома carBox: у машины без vehReset yv нет
    const fx2=Math.sin(fyv), fz2=Math.cos(fyv);
    const l=headLights[0];
    l.position.set(forceCar.g.position.x+fx2*2,0.85,forceCar.g.position.z+fz2*2);
    l.target.position.set(forceCar.g.position.x+fx2*26,0.4,forceCar.g.position.z+fz2*26);
    l.angle=0.46; l.penumbra=0.5; l.distance=42; l.decay=1.3; l.intensity=1.5;
  } else {   // фикс «фары странно работают»: ветка F меняет параметры прожектора и
    // никогда не возвращала базовые (02: SpotLight(0xfff0d2,0,34,0.5,0.55,1.4)) —
    // после одного F headLights[0] уезжал на трафик с чужим углом/дистанцией
    const l0=headLights[0]; l0.angle=0.5; l0.penumbra=0.55; l0.distance=34; l0.decay=1.4;
    if(driving&&driving.type!=='heli') l0.intensity=0;   // FB45: F выключает фары ПОЛНОСТЬЮ (параметры сбрасывались, свет нет); обнуляем intensity только в машине — иначе else перетирает фары трафика, выставленные выше (строки 270-279)
  }

  // traffic lights cycle (56s)
  const tc=now/1000%56;
  const state= tc<26?0 : tc<30?1 : tc<52?2:3;
  if(state!==tlPrev){ tlPrev=state;
    // красная лампа другой оси горит всё время, пока её ось не в зелёной/жёлтой фазе
    tlLensVis[0]=state===0; tlLensVis[1]=state===1; tlLensVis[2]=state===2; tlLensVis[3]=state===3;
    tlLensVis[4]=state>=2; tlLensVis[5]=state<2;
    for(let k=0;k<6;k++){ const m=tlLensMeshes[k]; if(m) m.visible=tlLensVis[k]; }
  }

  // ----- player -----
  const ps=playerState;
  const yaw=ps.yaw;
  // шахта лифта выше первого этажа: вокруг сплошные стены, снаружи ничего не видно,
  // а рисовать приходится — камеры/педы улицы давали ~250 лишних мешей в кадр.
  // Кабина AELEV и пентхаус Арасаки — те же «сплошные стены», скрываем и их.
  hideExterior=(ps.x>243.4&&ps.x<248.6&&ps.z>243.4&&ps.z<248.6&&ps.y>PLAT_H+1.2&&ps.y<OFFICE_ROOF-1)
    ||AELEV.playerIn()||(ps.y>ARS.RFLOOR-1.2&&ps.x>ARS.CR0&&ps.x<ARS.CR1&&ps.z>ARS.CRZ0&&ps.z<ARS.CRZ1);
  // Открытое небо над головой (фидбек «снайперка с крыши»): игрок высоко и сверху
  // нет перекрытия (крыша, а не этаж) — улицу под ним рисуем (pedVisible).
  // Цикл по floorRects — ОДИН раз за кадр, не на педа.
  roofOpenSky=!hideExterior&&ps.y>PLAT_H+10;
  if(roofOpenSky){
    for(const f of floorRects){
      if(ps.x>=f.x0&&ps.x<=f.x1&&ps.z>=f.z0&&ps.z<=f.z1&&f.h>ps.y+1.5){ roofOpenSky=false; break; }
    }
  }
  // Погода в интерьерах (фидбек «дождь идёт через крышу»; пометка 19c «ок для демо»
  // ОТМЕНЕНА этим фидбеком): indoorT — цель 0/1, indoorsK — LP-сглаженная 0..1 (~1 с:
  // в дверных проёмах плавно). Скан floorRects ОДИН раз за кадр (образец roofOpenSky
  // выше, но БЕЗ гейта высоты — на 2-м этаже потолок тоже есть; holes ПРИНАМЕРЕННО не
  // проверяем: кабина в шахте с дырами всё равно интерьер; на крыше f.h≈ps.y -> улица).
  // Три места floorRects молчит — явные зоны: кабины лифтов, Арасака-холл («крышка»-
  // коллайдер hy=3.9 — не floorRect), пентхаус (пол 129.56; кровля короны topC+0.12=137.08
  // — floorRect, но ВЫШЕ зоны (ФБ115). Микоши покрывается сканом сам: плита холла (h=PLAT_H) — «потолок»
  // над уровнем -4.2. Двор за забором НЕ интерьер: забор — тонкий коллайдер, не плита.
  let indoorT=0;
  if(ELEV.playerIn()||AELEV.playerIn()) indoorT=1;
  else if(ps.y<PLAT_H+ARS.LOBBY_H&&ps.x>ARS.SL0&&ps.x<ARS.SL1&&ps.z>ARS.SLZ0&&ps.z<ARS.SLZ1) indoorT=1;
  else if(ps.y>ARS.RFLOOR-1.2&&ps.y<ARS.RFLOOR+3.64&&ps.x>ARS.CR0&&ps.x<ARS.CR1&&ps.z>ARS.CRZ0&&ps.z<ARS.CRZ1) indoorT=1;   // ФБ115: верхняя граница RFLOOR+3.64 (полоса rainCovered) — иначе игрок НА кровле короны (137.08) читался бы интерьером
  else { for(const f of floorRects){
    if(ps.x>=f.x0&&ps.x<=f.x1&&ps.z>=f.z0&&ps.z<=f.z1&&f.h>ps.y+1.5){ indoorT=1; break; } } }
  indoorsK+=(indoorT-indoorsK)*Math.min(1,dt*5);
  ELEV.update(dt);
  AELEV.update(dt);
  updateLoops();
  updateRock();            // рок «Сильверхенда» — зона башни + lookahead-планировщик нот
  updateRadio();           // радио «NEON FM» в машине (N)
  if(!WARM.on) updateStory(dt);   // сюжет «Стальной дождь»: прогрев не должен мутировать восстановленное состояние
  updateRain(dt);          // демо-дождь (тумблер R)
  updateSplash(dt);        // брызги дождя о землю (гейт RAIN.on — внутри)
  updateThunder(dt);       // гроза: вспышка молнии + гром (только в дождь)
  airFrame(dt,now,t,day,glE); // воздух (п.5): туман утра/после дождя, лужи, буря пустыни, пятна фар трафика
  // ФБ53_СВЕТ: спрайты светил (солнце/луна/ореолы, 01_core:306-333) анимировались
  // только по material.opacity и НИКОГДА не гасились через .visible: в r128 спрайт
  // с opacity=0 продолжает рендериться (гейт только по .visible — урок lampGlowMat
  // выше по кадру). Невидимая днём пара луны (и ночью пара солнца/ореола) платила
  // аддитивным смешиванием по пикселям неба: skyMesh пишет цвет, но НЕ пишет глубину
  // (01_core:233 depthWrite:false), спрайт на ±800 от камеры проходит depth-тест.
  // Гейт — ЗДЕСЬ, после airFrame: ветки погоды (13:327 пустыня / 13:338 лес) легально
  // домножают opacity солнца ПОСЛЕ базового блока 170-177, итог считаем по финалу.
  // Порог 0.002: штатный минимум видимого (дневной sunHalo 0.12, ночной moonHalo 0.30)
  // много выше. Флаг пишем ТОЛЬКО при смене (образец beamGateOn); состояние держим
  // на самом объекте (userData) — чужих писателей .visible у этих четырёх объектов
  // нет (grep js/*.js: .visible не пишется нигде), opacity пишется только до гейта.
  { const _fb53spr=[sunSprite,sunHalo,moonSprite,moonHalo];
    for(let _i=0;_i<4;_i++){ const _v=_fb53spr[_i].material.opacity>0.002;
      if(_v!==_fb53spr[_i].userData._fb53v){ _fb53spr[_i].userData._fb53v=_v; _fb53spr[_i].visible=_v; } } }
  updateRiverWater(now,glE);   // шаг 2b: река — вершинные волны + ночное мерцание (in-place буфер, без аллокаций)
  // пар из решёток: дневной гейт — днём не рисуем и НЕ апдейтим (пропуск буфер-загрузки)
  STEAM.mesh.visible=glE>0.15;
  if(glE>0.15) updateSteam(dt,now);
  updateAirTraffic(dt,now);// воздушный трафик: полосы в небе
  updateLegend(dt,now);    // «байка» после финала: силуэт на закате
  updatePrison(dt, now);
  updateCash(dt, now);
  updateRockets(dt);
  updateGrenades(dt);   // гранаты (п.7): полёт, отскоки, взрыв
  scoped=updateScope();  // прицел снайперки — каждый кадр (в машине/диалоге/фото гаснет сам)
  updateExplosions(dt);
  updateNarm(dt);          // отсчёт 3-2-1 с пре-инициализацией (до взрыва всё тяжёлое создаётся здесь)
  updateArasakaBoom(dt);   // снос Arasaka: физика осколков и огненный гриб (пока активен)
  updateShards(dt);
  updateBlood(dt);   // ФБ14-7: кровь с попаданий (пул в js/10)
  updateCookies(dt);
  // кража колбасы: взяли из холодильника и вышли за пределы офиса — деньги + надпись.
  // По footprint здания (те же границы, что inOffice у эмиссии фасада): сработает и
  // пешком, и на машине; езда в лифте вниз «выходом» не считается.
  if(kitchen.sausageTaken && !(ps.x>219.5&&ps.x<248.5&&ps.z>219.5&&ps.z<248.5)){
    kitchen.sausageTaken=false; sausageG.visible=false;
    money+=100; updateMoneyHUD(); coinSound();
    showMsg('ВЫ УСПЕШНО УКРАЛИ КОЛБАСУ ИЗ ОФИСА · +$100',4.5);
  }
  // ----- клуб: «блядский розовый», бьёт в глаза на входе -----
  // источник всегда в сцене (число света постоянно = нет пересборки шейдера),
  // яркость = близость игрока × пульс «баса»; цвета держим в пределах 0..1,
  // иначе 8-битный буфер клиппит неон в белое и розовый пропадает
  const cdx=ps.x-233, cdz=ps.z-181, cbd=Math.sqrt(cdx*cdx+cdz*cdz);
  const clubK=CL(1.15-cbd/26,0,1);
  const clubBeat=0.5+0.5*Math.sin(now*0.0062)*Math.sin(now*0.0017+1.3);
  // Аудит-2 (доктрина ФБ53d): visible-гейт clubLights менял число светов при первом отходе
  // от клуба дальше 42 м = волна рекомпиляции шейдеров (заморозка на секунды). Свет ВСЕГДА
  // visible; дальность гейтится интенсивностью — за 42 м (дальность лампы 40 м) ровно 0:
  // цена постоянная (посимвольный проход пикселя), вместо фризов число светов постоянно.
  clubLights[0].intensity=cbd<42?(0.30+clubK*4.0)*(0.5+clubBeat*0.7):0;
  const clubEm=(0.01+gl*0.035)+clubK*clubK*(0.16+clubBeat*0.22);
  for(const m of clubGlowMats) m.emissiveIntensity=clubEm;
  const nk=Math.min(1,(0.14+gl*0.26)*(0.5+clubBeat*0.9)+clubK*0.55);
  clubNeonMat.color.setRGB(nk,nk*0.19,nk*0.62);
  clubHaloMat.color.setRGB(nk,nk*0.14,nk*0.52);
  clubHaloMat.opacity=(0.10+gl*0.38)*(0.5+clubBeat*0.6)+clubK*0.30;
  if(clubPoolMat) clubPoolMat.opacity=glE*(0.22+clubBeat*0.28)+clubK*clubK*0.35; // лужа у входа: своя, независимая от пульса баса
  if(clubPoolMat){ const _ppv=clubPoolMat.opacity>0; if(clubPoolMat.visible!==_ppv)clubPoolMat.visible=_ppv; }   // ФБ53b: вдали/днём в стороне от клуба opacity ровно 0 — material.visible убирает объект из рендера (r128 при opacity=0 всё равно блендит); гало не тронуто: там opacity>=0.05 всегда, слабый дневной halo — осознанный дизайн
  clubDanceMat.color.setHSL(0.88+0.045*Math.sin(now*0.0013),0.9,CL(0.22+clubK*0.30+clubBeat*0.16,0.05,0.75));
  // enter / exit vehicle (E)
  const eNow=!!keys['KeyE']||ePulse;   // ФБ110-1: нажатие между кадрами держится защёлкой до сюда
  if(eNow&&!ePrev&&!STORY.dlgOn&&!ENDCAM.on&&!busted){   // WASTED/арест: интеракции запрещены (аудит-3)
    if(!driving){
      // E y dverey lifta: vyvoz kabiny na etazh igroka
      if(!starhavenInteract() && !eventInteract() && !ELEV.interact() && !AELEV.interact() && !prisonInteract() && !casinoInteract() && !shopInteract() && !stoInteract() && !storyInteract() && !missionInteract() && !crunInteract() && !raceInteract() && !stashInteract() && !kitchenInteract() && !pearInteract() && !homeInteract() && !fuelInteract()){
        const ncar=nearestCar(ps.x,ps.z,6,ps.y);   // ФБ14-13: кузов лишь в пределах ±3 м по высоте
        if(ncar){ driving=ncar; ncar.player=true; playerLightsOn=!!ncar.lightsOn;   // ФБ49-2: посадка грузит состояние фар ЭТОЙ машины (F пишет его в car.lightsOn — 10_demo_save)
          // Посадка не должна «доворачивать» машину к направлению взгляда:
          // кузов сохраняет своё heading (из визуального rotation), а взгляд
          // и камера подстраиваются под машину (пружина в driving-ветке)
          vehReset(ncar,(ncar.g.rotation.y||0)+Math.PI/2); ps.yaw=ncar.yv;
          if(ncar.drv){   // УГОН: водитель за рулём — выпрыгивает и бежит, звезда за угон
            if(ncar.drv.parent) ncar.drv.parent.remove(ncar.drv);
            ncar.drv=null; ncar.doorSide=carDoorSide(ncar); ncar.doorTimer=0.6;
            const fj=spawnDriverFlee(ncar); if(fj) say(fj,CH(SAY_LINES.jack));   // «моя тачка!» (п.10)
            pedKills++; recomputeWanted(); updateWantedHUD();
            showMsg('УГОН ПРИ СВИДЕТЕЛЯХ',3);
          } else { ncar.doorSide=carDoorSide(ncar); ncar.doorTimer=0.55; }   // пустая тачка: ближняя дверь распахнулась
          if(ncar.parkedDyne){ ncar.knockT=0; ncar.spinK=0; } // сели в летящую паркованную — едем на ней, встанет при выходе
          ncar.coastT=0;   // посадка гасит выбег
          carSpeed=0; if(ncar.bike) bikeMount(ncar); else player.g.visible=false;   // на байке наездник виден (п.11)
        }
        else if(!officeHeli.player){
          const hd=officeHeli.g.position.distanceTo(new THREE.Vector3(ps.x,ps.y,ps.z));
          if(hd<6){ driving=officeHeli; officeHeli.player=true; player.g.visible=false; }
        }
      }
    // Такси-стойка у клуба, сидя в машине: пассажир (а не выход)
    } else if(taxiInteract()){
      // всё внутри taxiInteract: пассажир спавнится и идёт к машине
    // Заправка в пустыне, сидя в машине: E — заправить кузов (а не выход), шаг 3b
    } else if(fuelInteract()){
      // всё внутри fuelInteract: бесплатный ремонт кузова до 100%
    // СТО у магазина, сидя в машине: панель тюнинга (а не выход)
    } else if(inStoBay(ps.x,ps.z)&&driving.type!=='heli'&&performance.now()-(sto.lastClose||0)>800){
      // 0.8 с после Q панель не переоткрываем: второй E — выход из машины, иначе из бокса не выйти
      stoOpen();
    // E у стартовой планшета, сидя в машине: старт гонки (а не выход)
    } else if(race.state==='idle'&&raceNear(ps.x,ps.z)&&driving.type!=='heli'&&performance.now()>=race.cdUntil&&money>=RACE.BET){
      startRace();
    } else if(HOME.owned&&!HOME.doorOpen&&driving.type!=='heli'&&homeGarageNear(ps.x,ps.z,7)){
      HOME.doorOpen=true; showMsg('ВОРОТА ОТКРЫТЫ',2);   // из машины гараж открывается, а не «выйти» (ФБ15-11); col.open — порог doorT в updateHome (04)
    } else if(driving.type==='heli'){
      const car=driving;
      const sx=Math.cos(yaw), sz=-Math.sin(yaw);
      ps.x=car.g.position.x+sx*3; ps.z=car.g.position.z+sz*3; ps.y=car.g.position.y; ps.vy=0;
      player.g.visible=true;
      car.player=false;
      driving=null;
    } else {
      const car=driving;
      if(raceActive()) cancelRace('left the car mid-race — bet lost');
      const fx=Math.sin(car.yv), fz=Math.cos(car.yv); // направление — по кузову, не по взгляду
      const sx=Math.cos(yaw), sz=-Math.sin(yaw);
      ps.x=car.g.position.x+sx*2.3; ps.z=car.g.position.z+sz*2.3; ps.y=car.g.position.y; ps.vy=0;   // выход на высоте машины (как у вертолёта выше): ps.y=0 — гейт floorRects в groundY (pr.h<=py+0.6) отсекал приподнятые полы, и на смотровой месы (h=15) игрок проваливался к подножию
      [ps.x,ps.z]=collide(ps.x,ps.z,0.38,0);
      if(car.bike) bikeDismount(car);
      player.g.visible=true;
      // сторона выхода = проекция s на ПРАВЫЙ вектор кузова (-fz,fx) (см. carDoorSide
      // в 03: прежняя формула была на ЛЕВЫЙ со знаком двери R — распахивалась
      // противоположная). При взгляде вперёд s=(cos yaw,-sin yaw)=ЛЕВЫЙ борт —
      // выходишь у водительской, и открывается теперь именно она.
      car.doorSide=((sz)*fx-(sx)*fz)>=0?1:-1;   // дверь на той стороне, куда вышли
      car.doorTimer=0.55;   // вышли — ближняя дверь распахнулась и закроется
      MYCAR=car;             // «своя тачка» для маркера на картах (ФБ15-9)
      if(HOME.owned&&inHomeGarage(car.g.position.x,car.g.position.z)&&HOME.car!==car){
        HOME.car=car; showMsg('ТАЧКА В ГАРАЖЕ — ТЕПЕРЬ ОНА СВОЯ (ПЕРЕЖИВЁТ И СМЕРТЬ)',3.5);
      }
      const horiz=Math.abs(fx)>Math.abs(fz);
      car.horiz=horiz; car.t=horiz?car.g.position.x:car.g.position.z;
      car.line=horiz?car.g.position.z:car.g.position.x; car.lane=0;
      // сбрасываем визуал физики: трафик едет ровно, крен/руль не должны «запомниться»
      car.g.rotation.x=0; car.g.rotation.z=0;
      for(const w of car.wheels) w.rotation.y=0; if(car.steerG) car.steerG.rotation.y=0;   // байк: руль прямо
      car.steer=0; car.vf=0; car.vl=0;
      // Выбег (фидбек «выпрыгнуть на ходу — машина мгновенно стоит, колёса
      // крутятся»): импульс СОХРАНЯЕМ — кузов катится по инерции (coast-ветка
      // цикла машин: vehStep без газа, drag гасит, колёса крутятся по живому
      // spd). Медленный выход (<2.5 м/с) — как раньше: мгновенная остановка.
      const exitSpd=Math.hypot(car.vx||0,car.vz||0);
      car.coastT=(exitSpd>2.5&&!car.parkedDyne)?CL(exitSpd*0.12,1.2,5):0;
      if(!car.coastT){ car.vx=0; car.vz=0; car.spd=0; }
      // миссионную тачку (и любую оставленную «свою») ИИ-трафик не подхватывает — стоит, где бросил;
      // шоу-кар после поездки просто возвращается в «припаркованное» состояние;
      // севшую в полёт паркованную ставим на землю (parkLand) в том месте, где вышли
      if(car.parkedDyne){ car.player=false; parkLand(car); }
      // Аудит-8: оставленная машина НЕ возвращается в трафик (раньше «уезжала сама», в т.ч.
      // из домашнего гаража) — остаётся «припаркованной»: player=true (кинематический трафик
      // её не подхватывает, аварии/полиция/LOD её исключают). Миссионная — как раньше:
      // player=false, но mission исключает её из трафика; байк/шоу-кар остаются «своими» (п.11)
      if(car.mission) car.player=false;
      if(car.copPursuit){ car.copPursuit=false; if(!car.coastT) resyncCarToLane(car); }   // угнали копскую — она не гонится сама за собой; в выбеге ресинк отложен до его конца (иначе снап на полосу рвал бы инерцию)
      driving=null; carSpeed=0;
    }
  }
  ePrev=eNow; ePulse=false;   // ФБ110-1: защёлка снята кадром-потребителем (ровно один фронт на нажатие)

  if(driving){
    if(driving.type==='heli'){
      const car=driving;
      if(moveKeys['KeyA']) ps.yaw+=1.7*dt;
      if(moveKeys['KeyD']) ps.yaw-=1.7*dt;
      let th=0;
      if(moveKeys['KeyW']) th+=1; if(moveKeys['KeyS']) th-=1;
      let upT=(moveKeys['Space']?1:0)-((moveKeys['ShiftLeft']||moveKeys['ShiftRight'])?1:0);
      if(moveKeys['KeyV']) upT=-2.5;
      const hx=Math.sin(ps.yaw), hz=Math.cos(ps.yaw);
      car.g.position.x += hx*th*13*dt;
      car.g.position.z += hz*th*13*dt;
      car.g.position.y += upT*11*dt - 2.5*dt;
      let heliMinY=0.8;
      for(const fr of floorRects){
        if(car.g.position.x>=fr.x0&&car.g.position.x<=fr.x1&&car.g.position.z>=fr.z0&&car.g.position.z<=fr.z1){
          if(fr.h+0.95>heliMinY)heliMinY=fr.h+0.95;
        }
      }
      car.g.position.y=CL(car.g.position.y,heliMinY,90);
      car.g.position.x = CL(car.g.position.x,MINX+2,MAXX-2);
      car.g.position.z = CL(car.g.position.z,MINZ+2,MAXZ-2);
      car.g.rotation.y = ps.yaw;
      car.g.rotation.x = CL(th*0.25,-0.35,0.35);
      car.g.rotation.z = 0;
      car.rotor.rotation.y += 26*dt;
      car.tailRotor.rotation.x += 32*dt;
      ps.x=car.g.position.x; ps.z=car.g.position.z; ps.y=car.g.position.y;
      player.g.position.set(ps.x,ps.y,ps.z);
      const pX=Math.sin(ps.yaw)*Math.cos(ps.pitch), pY=Math.sin(ps.pitch), pZ=Math.cos(ps.yaw)*Math.cos(ps.pitch);
      const desired=_vDes.set(car.g.position.x-pX*11, car.g.position.y+3.0, car.g.position.z-pZ*11);
      camPos.lerp(desired,1-Math.exp(-6*dt));
      camera.position.copy(camPos);
      camera.lookAt(car.g.position.x+pX*4, car.g.position.y+1.4, car.g.position.z+pZ*4);
      camera.fov=LP(camera.fov,74,CL(dt*5,0,1)); camera.updateProjectionMatrix();
      blob.material.opacity=0;
    } else {
    const car=driving;
    // В машине руль — ТОЛЬКО A/D: мышь мешает клавиатуре, поэтому она крутит
    // лишь камеру (обзор по сторонам, прицел), а кузов от взгляда не поворачивается.
    let steerT=0;
    if(moveKeys['KeyA']) steerT=1;
    if(moveKeys['KeyD']) steerT=-1;
    const sprint=moveKeys['ShiftLeft']||moveKeys['ShiftRight'];
    const inCount=race.state==='count'&&race.pc===car; // на «три-два-три» руки от руля
    let thr=0;
    if(!inCount){
      if(moveKeys['KeyW']) thr=sprint?(car.nitro?2.6:2):1;    // Shift — спринт; с нитро (СТО) — ×1.3
      if(moveKeys['KeyS']) thr=-1;            // S: тормоз на ходу, задний ход в стой
    }
    const hb=!!moveKeys['Space']&&!inCount;   // ручник: grip падает — занос/дрейф
    // Паркованные — не стены: при полноценном ударе вышибаются из merged-меша и
    // улетают как трафик (knockParked). Проверяем ДО vehStep, чтобы ветка
    // «упёрлась» не успела загнать машину в тупик у её коллайдера.
    // Контакт — честное пересечение AABB (бамперная геометрия), а не фиксированная
    // дистанция центров: паркованная под углом (rotY≠0/π) выступает за круг
    // «центр-центр» и оставалась стеной, а выбой — никогда.
    for(const rec of parkedCars){
      if(rec.dead||rec.unmerged) continue;
      const col=rec.col; if(!col||col.open) continue;
      const ax=Math.abs(Math.sin(car.yv)), az=Math.abs(Math.cos(car.yv)); // компоненты heading по осям
      const hLc=car.L*0.5+0.14, hWc=1.05+0.14; // +14 см — пересечение ловушится раньше blocked-ветки (её запас ~8 см)
      const phx=ax*hLc+az*hWc, phz=az*hLc+ax*hWc; // полуоси AABB машины игрока с учётом поворота
      const cxr=(col.x0+col.x1)*0.5, czr=(col.z0+col.z1)*0.5;
      const px=car.g.position.x-cxr, pz=car.g.position.z-czr;
      const penX=phx+(col.x1-col.x0)*0.5-Math.abs(px);
      const penZ=phz+(col.z1-col.z0)*0.5-Math.abs(pz);
      if(penX<0||penZ<0) continue;                 // коробки ещё не пересеклись
      const d=Math.hypot(px,pz)||1e-4;
      const nx=-px/d, nz=-pz/d;                     // направление «от игрока к паркованной»
      const rel=car.vx*nx+car.vz*nz;                // rel>0 — сближаемся
      if(rel<1.2&&Math.min(penX,penZ)<0.35) continue; // медленное касание-скольжение — остаётся стеной; но если
      // уже сели в упор (глубокое перекрытие) — выбиваем в любом случае, это и есть застревание
      const J=1.15*Math.max(rel,1.75); // тот же суперупругий импульс, что и с трафиком (пол вылета CL(...,4,15))
      // Направление «выноса» — не просто линия центров, а с приоритетом импульса
      // машины: боковой касательный удар уводит паркованную вдоль ряда (как в NFS),
      // а не швыряет в стену за ней
      const im=Math.hypot(car.vx,car.vz)||1;
      let kx=car.vx/im*1.2+nx*0.6, kz=car.vz/im*1.2+nz*0.6;
      const km=Math.hypot(kx,kz)||1; kx/=km; kz/=km;
      knockParked(rec,kx,kz,J);
      car.vx-=kx*J*0.72; car.vz-=kz*J*0.72;   // игрок отводится, но скорость сохраняется
      car.spinK=CL((car.spinK||0)-(car.vx*kz-car.vz*kx)*0.16,-2.2,2.2);
      car.g.position.x-=kx*0.4; car.g.position.z-=kz*0.4;
      shake=Math.min(1.4,shake+rel*0.06); thudSound(CL(rel/11,0.4,1.2));
      if(rel>2.5) addSparks(_vSun.set(car.g.position.x+kx*1.4,0.7,car.g.position.z+kz*1.4),null,0xffc24a,Math.min(16,4+(rel|0)));
      break;                              // один выбой за кадр — следующий контакт на следующем
    }
    // Фонарные столбы: у стоящего столба маленький коллайдер (об него можно
    // упереться), при полноценном ударе — выбивается и ложится (knockLamp).
    // AUDIT: общая рутина сбивания — knockStreetItem (константы типа — в KNOCK_LAMP)
    knockStreetItem(car,streetLamps,car.L*0.5+0.8,KNOCK_LAMP);
    // Светофорные стойки — тоже сбиваемые (тот же приём, что у фонарей; см. knockTL)
    knockStreetItem(car,streetTLs,car.L*0.5+0.75,KNOCK_TL);
    // Уличная мебель (п.2): лёгкие предметы машина сносит насквозь — гидрант, урна, скамейка…
    knockStreetItem(car,streetProps,car.L*0.5+0.55,KNOCK_PROP);
    const impact=vehStep(car,dt,thr,inCount?0:steerT,hb);
    carSpeed=car.vf; // звук двигателя/FOV читают carSpeed
    if(impact>2.5){ shake=Math.min(1.2,shake+impact*0.05); if(impact>6) thudSound(CL(impact/16,0.2,1)); }
    if(impact>3) dmgCar(car,(impact-2)*1.3);   // жёсткий контакт — кузов грызётся (ремонт в СТО)
    if(car.bike&&driving===car){   // наездник открыт: сильный удар — урон, очень сильный — выброс (п.11)
      if(impact>5) damagePlayer(Math.min(45,impact*3),'crash');
      if(impact>10) bikeEject(car);
    }
    ps.x=car.g.position.x; ps.z=car.g.position.z; ps.y=0;
    if(!car.bike) player.g.position.set(ps.x,ps.y,ps.z);   // на байке модель — ребёнок кузова (п.11)
    // Взгляд в машине «догоняет» кузов: отвернул мышь в сторону — обвёл обзором,
    // но камера и прицел возвращаются за машину. Контрруление — A/D, не мышью.
    let dy=car.yv-ps.yaw; dy=((dy+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
    ps.yaw+=dy*CL(dt*2.6,0,1);
    // камера строго за кузовом (по heading машины), смотрит вдоль взгляда:
    // при заносе видно боковое смещение, в поворот можно заглянуть
    const bX=Math.sin(car.yv), bZ=Math.cos(car.yv);
    const desired=_vDes.set(car.g.position.x-bX*(car.bike?5.4:8), (car.bike?2.2:2.8)+(car.y||0), car.g.position.z-bZ*(car.bike?5.4:8));   // байк: камера ближе и ниже; подъём = car.y ЦЕЛИКОМ (было *0.85: на серпантине camera.y оказывалась НИЖЕ точки взгляда и смотрела вверх)
    camPos.lerp(desired,1-Math.exp(-8*dt));
    camera.position.copy(camPos);
    if(shake>0){ camera.position.x+=(Math.random()-0.5)*shake*0.4; camera.position.y+=(Math.random()-0.5)*shake*0.4; camera.position.z+=(Math.random()-0.5)*shake*0.4; }
    const pX=Math.sin(ps.yaw)*Math.cos(ps.pitch), pY=Math.sin(ps.pitch), pZ=Math.cos(ps.yaw)*Math.cos(ps.pitch);
    camera.lookAt(car.g.position.x+pX*3, (car.y||0)+(car.bike?1.3:1.6), car.g.position.z+pZ*3);   // lookAt НА ВЫСОТЕ МАШИНЫ: абсолютный y (1.3/1.6) на серпантине (car.y до 15) валил взгляд ~50° вниз к подножию месы — «сумасшедший» вид при езде
    const carFovT=74+CL(Math.abs(car.vf),0,38)*0.45+(sprint?4:0)+(sprint&&car.nitro?3:0);
    camera.fov=LP(camera.fov,carFovT,CL(dt*5,0,1)); camera.updateProjectionMatrix();
    blob.material.opacity=0;
    // --- салон + вид от 1-го лица (V): камера в кресле водителя, руль с рулением ---
    if(fpOn&&!headLights[0].userData.spot&&!ENDCAM.on){   // spot=true во время крышного кино (roofCine — const ниже по frame: TDZ)
      if(car.bike) bikeFP(car,ps);   // мотоцикл: камера в глазах наездника, без салона (п.11)
      else {
      if(carInterior.parent!==car.g) car.g.add(carInterior);
      carInterior.userData.pivot.rotation.x=car.steer*1.8;
      {   // экран-спидометр: скорость/полоса — перерисовка только в FP.
        // canvas+upload только при смене целого км/ч или нитро (было: каждый кадр —
        // readback+upload текстуры 256x112 с синхронизацией драйвера)
        const sc=carInterior.userData.sctx, st2=carInterior.userData.stex;
        const kmh=Math.round(Math.abs(car.vf)*3.6), nitro=!!car.nitro;
        if(carInterior.userData.lastKmh!==kmh||carInterior.userData.lastNitro!==nitro){
          carInterior.userData.lastKmh=kmh; carInterior.userData.lastNitro=nitro;
          sc.fillStyle='#0a1218'; sc.fillRect(0,0,256,112);
          sc.strokeStyle='#2fd8c8'; sc.lineWidth=3; sc.strokeRect(3,3,250,106);
          sc.fillStyle='#c9f6ff'; sc.font='bold 52px Arial'; sc.textAlign='center'; sc.fillText(kmh,128,58);
          sc.font='bold 15px Arial'; sc.fillStyle='#5fa8b8'; sc.fillText('km/h',128,80);
          sc.fillStyle='#12303a'; sc.fillRect(22,90,212,10);
          sc.fillStyle=nitro?'#7dfcff':'#2fd8c8'; sc.fillRect(22,90,Math.min(1,kmh/190)*212,10);
          st2.needsUpdate=true;
        }
      }
      const fx=Math.sin(car.yv), fz=Math.cos(car.yv), rx=-fz, rz=fx;   // локальная +z в мире: ПРАВО кузова (водитель на -z)
      camPos.set(car.g.position.x+0.15*fx-0.35*rx, 1.30+(car.y||0), car.g.position.z+0.15*fz-0.35*rz);
      camera.position.copy(camPos);
      const pXf=Math.sin(ps.yaw)*Math.cos(ps.pitch), pYf=Math.sin(ps.pitch), pZf=Math.cos(ps.yaw)*Math.cos(ps.pitch);
      camera.lookAt(camera.position.x+pXf*10, camera.position.y+pYf*10, camera.position.z+pZf*10);   // FP: тангаж от линии глаз (camera.position.y уже содержит car.y), а не от абсолютных 1.30 — на высоте взгляд уходил в землю
      }
    } else { if(carInterior.parent) carInterior.parent.remove(carInterior); if(driving&&driving.bike) player.g.visible=true; }   // FP выключен: наездник снова виден
    }
  } else {
    // в диалоге сюжета игрок не ходит и не стреляет — только обзор мышью/свайпом
    const boardB=!!(window.STHAVEN&&window.STHAVEN.boarding);   // ФБ34: загрузка у вышки — ps пишет boardTween, ввод/физика молчат
    const sprint=!STORY.dlgOn&&!ENDCAM.on&&!boardB&&(moveKeys['ShiftLeft']||moveKeys['ShiftRight']);
    let mx=0,mz=0;
    if(!STORY.dlgOn&&!ENDCAM.on&&!busted&&!boardB){   // WASTED: лежишь, не ходишь
      if(moveKeys['KeyW']) mz+=1; if(moveKeys['KeyS']) mz-=1;
      if(moveKeys['KeyA']) mx+=1; if(moveKeys['KeyD']) mx-=1;
    }
    if((ps.stun||0)>0){ ps.stun-=dt; mx=0; mz=0; }   // оглушение после выброса с байка (п.11)
    const moving=(mx!==0||mz!==0);
    const fX=Math.sin(yaw), fZ=Math.cos(yaw);
    const rX=Math.cos(yaw), rZ=-Math.sin(yaw);
    let dirX=fX*mz + rX*mx, dirZ=fZ*mz + rZ*mx;
    const dl=Math.hypot(dirX,dirZ)||1; dirX/=dl; dirZ/=dl;
    const maxSpd=ps.swim?2.1:(sprint?7.4:3.4);   // плавание: гресть медленно (фикс «нельзя плавать»)
    const target=moving?maxSpd:0;
    ps.spd=LP(ps.spd,target,CL(dt*9,0,1));
    ps.vx=dirX*ps.spd; ps.vz=dirZ*ps.spd;
    ps.x+=ps.vx*dt; ps.z+=ps.vz*dt;
    const gy=groundY(ps.x,ps.z,ps.y);
    const wy=waterYAt(ps.x,ps.z);
    ps.swim=wy!==null&&gy<=wy+0.02&&ps.y<wy+0.25;   // палуба пирса/мост: gy выше воды — НЕ плавание   // ФБ50-2: над гладью в ПОЛЁТЕ (ps.y выше воды) — НЕ плавание: джетпак (!ps.swim) работает и над рекой/озёрами
    // ФБ14-9 «выход из воды рывком»: гейт floorRects (pr.h<=py+0.6) от плывущего
    // (ps.y≈-3.5) прячет набережную, gy схлопывался в 0/PLAT_H (под мостами riverGroundY
    // null) — delta 3.5+ > гейта 3.4 и срабатывал МГНОВЕННЫЙ снап. Теперь для решения
    // «вылезание» щупаем землю СВЕРХУ (gyC при py=3.2 видит берег), гейт 4.2 —
    // подъём по пандусам/ступеням набережной плавный (LP, не телепорт).
    // ФБ49-3: зонд земли СВЕРХУ (gyC) — и на непрерывающей подъём (riseT): на 2-м кадре
    // climb без swimPrev гаснет, и gyC=gy прячет ступени под гейтом pr.h<=py+0.6
    const gyC=(ps.swimPrev||ps.riseT>0)?groundY(ps.x,ps.z,Math.max(ps.y,3.2)):gy;
    // ФБ49-3: подъём ИЗ воды держится серией кадров (riseT): swimPrev гаснет на 2-м
    // кадре, и хвостовые метры прыгали снапом ветки ходьбы («выход — рывком»)
    const climb=(!ps.swim&&(ps.swimPrev||ps.riseT>0))&&gyC>ps.y+0.3&&gyC-ps.y<4.2;
    if(boardB){ /* ФБ34: ps пишет boardTween после физики — гравитация/земля молчат */ } else if(ps.swim){
      // Плавание: корпус у воды (голова над гладью), плавный вертикальный лерп.
      // Прыжок/джетпак в воде отключены. collide с приподнятым y=wy+3 — иначе
      // парапет набережной (h=0.21, гейт «y>=rh-0.3» в collide) запер бы плывущего
      // в реке; с высоким y низкие ограждения перешагиваются, а на берегу
      // waterYAt=null -> ps.swim=false -> подъём по лестнице (вылезание).
      ps.vy=0; ps.y=LP(ps.y,(wy===RIVER_WY?wy-1.35:wy-0.66),CL(dt*5,0,1)); ps.riseT=0;   // ФБ49-3: в воде счётчик подъёма гаснет   // ФБ50-3: река — корпус глубже (водолаз по грудь, голова над гладью); wy-0.66 давал «воду по колени»
    } else if(climb){
      ps.vy=0; ps.y=LP(ps.y,gyC,CL(dt*6,0,1));   // ФБ14-9: цель — земля, видимая сверху
      if(ps.y>gyC-0.06) ps.riseT=0; else ps.riseT=1.5;   // ФБ49-3: непрерывность подъёма; на цели гаснет
    } else {
      ps.riseT=Math.max(0,(ps.riseT||0)-dt);   // ФБ49-3: таймаут непрерывности подъёма
      if(ps.y<=gy+0.001){ ps.y=gy; ps.vy=0; if(moveKeys['Space']&&!STORY.dlgOn&&!ENDCAM.on&&!busted) ps.vy=jetpack?9:5.4; }
      else { if(jetpack&&moveKeys['Space']&&!STORY.dlgOn&&!ENDCAM.on&&!busted) ps.vy=CL(ps.vy+22*dt,-15,12); else ps.vy-=15.5*dt; }
      const yBeforeVertical=ps.y;
      ps.y+=ps.vy*dt;
      const verticalHit=verticalCollide(ps.x,ps.z,yBeforeVertical,ps.y,0.38,PLAYER_BODY_H);
      if(verticalHit!==null){ ps.y=verticalHit; ps.vy=0; }
      if(ps.y<gy){ ps.y=gy; ps.vy=0; }
    }
    ps.swimPrev=ps.swim;
    [ps.x,ps.z]=collide(ps.x,ps.z,0.38,ps.swim?wy+3:(climb?Math.max(ps.y,-0.05):ps.y));
    ELEV.carry(ps); AELEV.carry(ps);
    if(window.STHAVEN&&window.STHAVEN.ride) window.STHAVEN.carry(ps);   // ФБ33: всадник ракеты — ps синкается с ракетой ДО камеры того же кадра (player.g скрыт, гейт ниже)
    if(window.STHAVEN&&window.STHAVEN.boarding) window.STHAVEN.boardTween(ps,dt);   // ФБ34: подъём по сервисному порталу — ПОСЛЕ физики игрока
    player.g.position.set(ps.x,ps.y,ps.z);
    FLAME_U.uT.value=now*0.001;   // ФБ109-3: общий тик пламени (джетпак + ракеты)
    if(jetFlame.visible){ const fk3=1+0.10*Math.sin(now*0.041)+0.07*Math.sin(now*0.077+1.3)+0.05*Math.sin(now*0.0133); jetFlame.scale.set(1,Math.max(0.6,fk3),1); }   // ФБ109-3: мерцание длины языков
    jetFlame.visible = jetpack && moveKeys['Space'] && !ps.swim;   // в воде джетпак отключён (плавание)
    player.g.rotation.y=ps.yaw;
    if(playerFallT>=0){   // смерть: падение на бок/спину ровно как у педов (rotation.x 1.5 за 0.4 с)
      playerFallT+=dt;
      player.g.rotation.x=CL(playerFallT/0.4,0,1)*1.5;
      jetFlame.visible=false;
    } else if(ps.swim){
      // Анимация плавания (ФБ12-1 «плывёт под углом коряво»): корпус почти ГОРИЗОНТАЛЬНО
      // (крен -0.12 вместо -0.28), руки гребут вперёд-вниз поочерёдно (было -1.7 —
      // торчком, читалось как «тонущий»), туловище ниже (0.86 — голова над гладью)
      player.g.rotation.x=-0.12;
      const sph=now*0.011;
      player.parts.armL.rotation.x=-0.35+Math.sin(sph)*0.6;
      player.parts.armR.rotation.x=-0.35+Math.sin(sph+Math.PI)*0.6;
      player.parts.armL.rotation.z=0.3; player.parts.armR.rotation.z=-0.3;
      player.parts.legL.rotation.x=Math.sin(sph*1.4)*0.22;
      player.parts.legR.rotation.x=-Math.sin(sph*1.4)*0.22;
      player.g.children[0].position.y=0.86;
    } else if((ps.stun||0)>0){
      // ФБ14-11: кабан сбил (ps.stun=2.0) — кувалится на бок (1.35 рад за ~0.27 с),
      // лежит до конца оглушения; подъём — LP в ветке ходьбы ниже.
      player.g.rotation.x=Math.min(1.35,player.g.rotation.x+dt*5);
      player.parts.legL.rotation.x=0; player.parts.legR.rotation.x=0;
      player.parts.armL.rotation.x=0; player.parts.armR.rotation.x=0;
    } else {
      player.g.rotation.x=LP(player.g.rotation.x,0,CL(dt*7,0,1));   // ФБ14-11: плавный подъём после оглушения
      const sr=CL(ps.spd/3.4,0,1.1);
      ps.walkPhase+=dt*(3.2+6.5*CL(ps.spd/3.4,0,2.2));
      const amp=0.18+sr*0.85;
      const s=Math.sin(ps.walkPhase), c=Math.cos(ps.walkPhase);
      player.parts.legL.rotation.x=s*amp; player.parts.legR.rotation.x=-s*amp;
      player.parts.armL.rotation.x=-s*amp*0.85; player.parts.armR.rotation.x=s*amp*0.85;
      player.parts.armL.rotation.z=0.05+ (sprint&&moving?0.25:0.05);
      player.parts.armR.rotation.z=-0.05-(sprint&&moving?0.25:0.05);
      if(batSwingT>0){   // замах битой: дуга сверху вниз поверх походки (не суммируется)
        batSwingT-=dt;
        const q=1-batSwingT/0.3;
        player.parts.armL.rotation.x=-2.4+q*2.2; player.parts.armL.rotation.z=0.05+Math.sin(q*Math.PI)*0.5;
      }
      const bob= (Math.abs(Math.sin(ps.walkPhase))*0.035)*sr;
      player.g.children[0].position.y=0.94+bob;
    }
    const pX=Math.sin(yaw)*Math.cos(ps.pitch), pY=Math.sin(ps.pitch), pZ=Math.cos(yaw)*Math.cos(ps.pitch);
    // --- Кинематограф на разговоре с Джонни (крыша): обычная камера от плеча часто
    //     показывает его со спины. Джонни сидит ЛИЦОМ НА ВОСТОК (к Arasaka, rotation
    //     π/2, лицо=модельный +z — проверено контрольным кадром с востока: авиаторы
    //     анфас), солнце садится на западе → портрет снимаем С ВОСТОКА, из-за
    //     парапета: его лицо анфас и солнце в кадре над плечом. Игрок не прячется —
    //     поворачивается к Джонни, кадр чуть шире — дуэт. ДВА плана со склейкой
    //     по чётности реплики (talkI); нечётная — общий: оба силуэта + солнце.
    //     Переезд — мягкий LP, лёгкий дрейф, чтобы кадр дышал. camPos синхроним:
    //     после диалога обычный код стартует лерп от camPos — возврат без прыжка.
    //     Аллокаций нет — прицел в scratch _vDes ---
    const roofCine=(STORY.state==='talk'&&STORY.talker==='j'&&STORY.dlgOn&&
                    STORY.johnny&&STORY.johnny.parent&&!STORY.vanished);
    if(!roofCine&&headLights[0].userData.spot){ headLights[0].userData.spot=false; headLights[0].intensity=0; camAimOn=false; }   // сброс прицела: следующий разговор стартует с мягкого glide, а не с чужой точки
    if(roofCine){
      headLights[0].userData.spot=true;
      const RY=OFFICE_ROOF, front=(STORY.talkI%2===0);
      // игрок НЕ прячется (фидбек: «кринж»): разворачиваем его к Джонни — дуэт у
      // парапета, оба в кадре; портретная камера отъехала, чтобы оба читались
      player.g.rotation.y=Math.atan2(STORY.johnny.position.x-ps.x,STORY.johnny.position.z-ps.z);
      const gx=front?252.3:252.6, gy=RY+(front?1.7:2.3), gz=front?237.8:236.2;
      const ax=front?248.3:246.8, ay=RY+(front?1.47:0.8), az=front?234:233.2;
      // дрейф тише (0.35 давал неприятную дёрганность), лерп медленнее, и ПРИЦЕЛ
      // тоже скользит (жёсткий lookAt на смене плана = рывок всей картинки)
      const dr=Math.sin(now*0.00045)*0.15, kk=1-Math.exp(-1.3*dt);
      camPos.x=LP(camPos.x,gx,kk); camPos.y=LP(camPos.y,gy,kk); camPos.z=LP(camPos.z,gz,kk);
      if(!camAimOn){ camAim.set(ax,ay,az); camAimOn=true; }
      camAim.x=LP(camAim.x,ax,kk); camAim.y=LP(camAim.y,ay,kk); camAim.z=LP(camAim.z,az,kk);
      camera.position.copy(camPos);
      camera.lookAt(camAim.x+dr, camAim.y+Math.sin(now*0.0006)*0.05, camAim.z-dr*0.6);
      // лицо на портрете в контровом свете (солнце за спиной Джонни) — подсвечиваем
      // существующим headLights[0] (фары машин): число светов константо, шейдер не
      // перекомпилируется; на общем плане гасим. Этот код ПОСЛЕ цикла фар — перебивает его
      const hl=headLights[0];
      if(front){ hl.position.set(249.6,RY+2.1,234.0); hl.target.position.set(248.3,RY+1.45,234.0); hl.intensity=1.3; }
      else hl.intensity=0;
    } else if(ENDCAM.on){
      endCamTick(dt);   // финальный кадр: отлёт на рассвет над руинами
    } else if(window.STHAVEN&&window.STHAVEN.ride){
      // ФБ36: камера ЛЕТИТ ВМЕСТЕ С РАКЕТОЙ и даёт полную орбиту (фидбек «поднималась
      // вместе с ракетой, но позволяла вращение — смотреть с боков, сверху, снизу»):
      // y камеры = высота ракеты + смещение орбиты; pitch мыши = угол орбиты (вниз —
      // камера сверху, смотрит вниз; вверх — камера снизу, смотрит вверх); yaw — азимут;
      // колесо — дистанция (8..90); прицел — центр корпуса; автоорбита 0.06 рад/с.
      const rk=window.STHAVEN.rocket;
      const rc=window.__rideCam||(window.__rideCam={homeAng:0,yaw0:0,pitch0:0,dist:16,ang:0,el:0,orb:0,init:false});   // FB51C: orb — накопитель автоорбиты
      if(!rc.init){ rc.init=true; rc.homeAng=Math.atan2(camPos.x-rk.position.x,camPos.z-rk.position.z);
        rc.yaw0=playerState.yaw; rc.pitch0=playerState.pitch; rc.dist=16; rc.ang=rc.homeAng; rc.el=0; rc.orb=0; }
      const dYaw=CL(playerState.yaw-rc.yaw0,-2.6,2.6), dPitch=CL(playerState.pitch-rc.pitch0,-1.0,1.0);
      rc.orb+=dt*0.06;   // FB51C: автоорбита НАКАПЛИВАЕТСЯ: было dt*0.06 ВНУТРИ присваивания — каждый кадр ~0.001 рад поверх наведения, за весь полёт ~0.01 рад («почти не вращается»)
      rc.ang=rc.homeAng-dYaw+rc.orb;
      rc.el=LP(rc.el,-dPitch*1.05,CL(dt*6,0,1));            // pitch = угол орбиты (сглажен)
      const rh=Math.cos(rc.el)*rc.dist;                     // горизонтальный радиус орбиты
      const cx=rk.position.x+Math.sin(rc.ang)*rh, cz=rk.position.z+Math.cos(rc.ang)*rh;
      const cy=rk.position.y+3+Math.sin(rc.el)*rc.dist;     // КАМЕРА ПОДНИМАЕТСЯ ВМЕСТЕ С РАКЕТОЙ
      const kk=1-Math.exp(-2.4*dt);
      camPos.x=LP(camPos.x,cx,kk); camPos.z=LP(camPos.z,cz,kk);
      camPos.y=LP(camPos.y,Math.max(cy,groundY(cx,cz)+1.2),kk);
      camera.position.copy(camPos);
      if(shake>0){ camera.position.x+=(Math.random()-0.5)*shake*0.35; camera.position.y+=(Math.random()-0.5)*shake*0.35; camera.position.z+=(Math.random()-0.5)*shake*0.35; }
      const ty=rk.position.y+5;                             // прицел — центр корпуса
      if(!camAimOn){ camAim.set(rk.position.x,ty,rk.position.z); camAimOn=true; }
      const k2=1-Math.exp(-3.5*dt);
      camAim.x=LP(camAim.x,rk.position.x,k2); camAim.y=LP(camAim.y,ty,k2); camAim.z=LP(camAim.z,rk.position.z,k2);
      camera.lookAt(camAim.x,camAim.y,camAim.z);
    } else {
    // камера: дистанция пробами от головы к спине; в тесных помещениях (лифт,
    // камера тюрьмы) камера прижимается к плечу игрока, а не упирается в стену
    const tgt=_vTgt.set(ps.x+rX*0.45, ps.y+1.7, ps.z+rZ*0.45);
    // дистанция = как далеко от головы к спине можно уйти ДО ПЕРВОЙ стены
    // (марш наружу: раньше первый свободный сэмпл за тонкой стеной давал
    // dist=4.4 и камера оставалась за стеной, глядя на её заднюю сторону)
    let dist=0.8;
    for(let d=1.0; d<=4.4; d+=0.2){
      // кламп ОТНОСИТЕЛЬНО пола игрока, а не абсолютных 0.9: в Микоши (пол MB=-4.2,
      // стены h=MCEIL=-0.15, ядро h=MB+3.4) абсолютный кламп сажал пробник ВЫШЕ потолка —
      // blockedCam пропускал все низкие коллайдеры и камера маршировала 4.4 м сквозь ядро
      // и стены (проба probe_walk1). ps.y+0.5 держит пробник над полом игрока везде: на
      // улице 0.66 против старых 0.9 — разница видна только при взгляде вверх,
      // и камера в этом случае просто ближе к игроку (стены ниже камеры не должны сжимать).
      const cy=Math.max(tgt.y-pY*d,ps.y+0.5);
      if(blockedCam(tgt.x-pX*d, tgt.z-pZ*d, cy, 0.3)) break;
      dist=d;
    }
    // в тесноте — камера ближе и через правое плечо
    const closeK=CL((2.4-dist)/1.6,0,1);
    const sideK=0.45+closeK*0.55;
    const tgt2=_vTgt2.set(ps.x+rX*sideK, ps.y+1.7+closeK*0.35, ps.z+rZ*sideK);
    const desired=_vDes.set(tgt2.x-pX*dist, Math.max(tgt2.y-pY*dist, 1.0+ps.y), tgt2.z-pZ*dist);
    // в кабинах лифтов камера прилипает к цели только по ВЕРТИКАЛИ: на 30 м/с мягкое
    // слежение отставало на ~3 м НИЖЕ кабины — камера под полом в тёмной шахте.
    // По горизонтали сглаживание сохраняем: марш дистанции идёт шагами 0.2 м, и при
    // упоре камеры в стену кабины (игрок лицом к створкам) эти шаги без сглаживания
    // превращались в дёрганье всего вида (фидбек: «спиной к створкам — всё ок»)
    if(ELEV.playerIn()||AELEV.playerIn()){
      const kk=1-Math.exp(-11*dt);
      camPos.x=LP(camPos.x,desired.x,kk);
      camPos.z=LP(camPos.z,desired.z,kk);
      camPos.y=desired.y;
    } else camPos.lerp(desired,1-Math.exp(-11*dt));
    camera.position.copy(camPos);
    if(shake>0){ camera.position.x+=(Math.random()-0.5)*shake*0.45; camera.position.y+=(Math.random()-0.5)*shake*0.45; camera.position.z+=(Math.random()-0.5)*shake*0.45; }
    camera.lookAt(tgt2.x+pX*2, tgt2.y+pY*2, tgt2.z+pZ*2);
    if((fpOn||scoped)&&!headLights[0].userData.spot&&!ENDCAM.on){   // (+ прицел снайперки: камера в глаза, п.7)   // spot=true во время крышного кино (roofCine — const ниже по frame: TDZ)   // вид от 1-го лица: камера в глазах, модель скрыта
      camPos.set(ps.x, ps.y+1.62, ps.z); camera.position.copy(camPos);
      camera.lookAt(ps.x+pX*10, ps.y+1.62+pY*10, ps.z+pZ*10);
      player.g.visible=false;
    } else if(!driving&&!(window.STHAVEN&&window.STHAVEN.ride)&&!window.__poseCam){ player.g.visible=true; }
    if(!driving&&carInterior.parent) carInterior.parent.remove(carInterior);   // FB45: салон не остаётся в машине после выхода из FP   // ФБ33: в полёте модель НЕ возвращаем видимой (иначе каждый кадр после carry-хука)
    }
    const fovT=scoped?22:(sprint&&moving&&ps.spd>2?79:71);   // оптика снайперки (п.7)
    camera.fov=LP(camera.fov,fovT,CL(dt*5,0,1)); camera.updateProjectionMatrix();
    blob.position.set(ps.x, gy+0.02, ps.z);
    blob.material.opacity=0.4*day+0.15;
  }
  jetPackModel.visible=jetpack&&!driving&&!(window.STHAVEN&&window.STHAVEN.ride);   // hardware follows equipped state in both branches
  if(driving) jetFlame.visible=false;
  // flashlight
  const on=ps.flashOn?1:0;
  flash.intensity=LP(flash.intensity,on*2.2,CL(dt*8,0,1));
  if(!on&&flash.intensity<0.004)flash.intensity=0;   // ФБ53b: точный 0 при отпускании — visible-гейту (низ кадра) нужен ровно 0, LP к нулю асимптотична
  const fpX=Math.sin(yaw)*Math.cos(ps.pitch), fpY=Math.sin(ps.pitch), fpZ=Math.cos(yaw)*Math.cos(ps.pitch);
  flash.position.set(ps.x, ps.y+1.5, ps.z);
  flashTarget.position.set(ps.x+fpX*8, ps.y+1.5+fpY*8, ps.z+fpZ*8);

  // ----- cars -----
  // ФБ52b (workflow «Оптимизация FPS»): вёдра полос — раньше «паровозик» сканировал ВЕСЬ
  // cars ради впереди идущих СВОЕЙ полосы (~25-55 машин × ~55 = 2-3 тыс. сравн./кадр).
  // Ключ = фильтр оригинала (horiz/dirIdx/line): допуск ±1.5 по line на сетке P=52
  // эквивалентен точному совпадению (пьяные меняют lane, не line; line=-999 погонного
  // копа не участвует) — вывод независимого ревью-аудита. Поля o.dead/t/spd читаются
  // живо, как прежде; участие в ведре может устареть на один кадр у свежесвернувшего
  // (turn выставляется в этом же цикле) — только тормозной зазор на кадр, не поведение.
  _laneB.clear();
  for(const o of cars){
    if(o.dead||o===driving||o.line===undefined||o.horiz===undefined) continue;
    const _lk=(o.horiz?'h':'v')+'|'+((o.dirIdx||0)|0)+'|'+o.line;
    let _la=_laneB.get(_lk); if(!_la){_la=[];_laneB.set(_lk,_la);} _la.push(o);
  }
  for(let ci=0;ci<cars.length;ci++){
    const c=cars[ci];
    // двери: doorTimer>0 — распахнуты (вход/выход/угон), дальше закрываются сами.
    // Открывается ТОЛЬКО ближняя к игроку сторона (doorSide: 1 правая, -1 левая,
    // undefined — обе, совместимость со старыми состояниями)
    if(c.doorL){
      if(c.doorTimer>0) c.doorTimer-=dt;
      const tgt=c.doorTimer>0?1:0, ds=c.doorSide;
      const tl=(tgt&&(ds===undefined||ds===-1))?1:0, tr=(tgt&&(ds===undefined||ds===1))?1:0;   // ds=-1 — игрок слева, ds=1 — справа
      const cl=c.doorL_t||0, cr=c.doorR_t||0;
      const nl=CL(cl+(tl>cl?1:-1)*dt*4.2,0,1), nr=CL(cr+(tr>cr?1:-1)*dt*4.2,0,1);
      if(nl!==cl){ c.doorL_t=nl; c.doorL.rotation.y=-1.05*nl; }
      if(nr!==cr){ c.doorR_t=nr; c.doorR.rotation.y=1.05*nr; }
    }
    // прочность: <40% — дым из-под капота, пожар — вспышка + густой дым + обратный
    // отсчёт до взрыва. Дым только у машин с телом (bodyG): мерж-остовы не ломаются
    if(!c.dead&&c.bodyG){
      if(c.carHp===undefined) c.carHp=100;
      if(c.fireT!==undefined){
        c.fireT-=dt;
        if(c.fireSpr){ c.fireSpr.scale.setScalar(1.15+Math.random()*0.3);
          c.fireSpr.position.y=Math.max(0,groundY(c.g.position.x,c.g.position.z,c.g.position.y+2)+0.05-c.g.position.y); }   // диск-залив не проваливается под плиту двора
        if((c._smT=(c._smT||0)-dt)<=0){ c._smT=0.09;   // ФБ119c: мгновенный поджог (hp>40 -> 0 одним ударом) оставлял _smT undefined — NaN гасил дым всего пожара
          const fx2=Math.sin(c.yv||0), fz2=Math.cos(c.yv||0);
          const pl=window.STHAVEN;   // ФБ119: чёрный столб пожара — клубы ОБЩЕГО облака plume (ФБ117, js/04); плоский SMOKE остался запасным путём
          if(pl&&pl.plume){ const P=pl.plume, hx=c.g.position.x, hy=c.g.position.y, hz=c.g.position.z;   // ФБ119b: два клуба за тик (перед и середина капота), крупнее и медленнее — плотный столб; на низком качестве один
            P(hx+fx2*1.7+R(-0.4,0.4),hy+R(0.5,1.0),hz+fz2*1.7+R(-0.4,0.4),(c.vx||0)*0.2+R(-0.6,0.6),R(2.2,3.6),(c.vz||0)*0.2+R(-0.6,0.6),R(1.5,2.2),R(1.5,2.3),R(2.4,3.4),0.09,0.09,0.10,0.95,1);
            if(qLevel<3) P(hx+fx2*0.7+R(-0.5,0.5),hy+R(0.6,1.2),hz+fz2*0.7+R(-0.5,0.5),(c.vx||0)*0.2+R(-0.8,0.8),R(2.6,4.2),(c.vz||0)*0.2+R(-0.8,0.8),R(1.3,2.0),R(1.4,2.1),R(2.2,3.2),0.09,0.09,0.10,0.95,1); }
          else spawnSmoke(c.g.position.x+fx2*1.8, c.g.position.z+fz2*1.8, (c.vx||0)*0.2, (c.vz||0)*0.2, true);
        }
        if(c.fireT<=0) carBurnOut(c);
      } else if(c.carHp<40&&(c._smT=(c._smT||0.3)-dt)<=0){
        const dark=c.carHp<22;              // <22% — чёрный масляный: чаще и гуще
        c._smT=dark?0.11:0.22;
        if(c.fireSpr){ c.fireSpr.scale.setScalar(0.7+Math.random()*0.22);   // язычки предпожара
          c.fireSpr.position.y=Math.max(0,groundY(c.g.position.x,c.g.position.z,c.g.position.y+2)+0.05-c.g.position.y); }
        const fx2=Math.sin(c.yv||0), fz2=Math.cos(c.yv||0);
        const pl2=window.STHAVEN;   // ФБ119: дым из-под капота — мелкие клубы общего облака plume (<22% hp — чёрный масляный)
        if(pl2&&pl2.plume) pl2.plume(c.g.position.x+fx2*1.8,c.g.position.y+R(0.5,0.9),c.g.position.z+fz2*1.8,(c.vx||0)*0.15+R(-0.3,0.3),R(1.2,2.2),(c.vz||0)*0.15+R(-0.3,0.3),R(0.7,1.1),R(0.7,1.1),R(1.4,2.0),dark?0.16:0.50,dark?0.16:0.50,dark?0.17:0.52,0.6,0);
        else { spawnSmoke(c.g.position.x+fx2*1.8, c.g.position.z+fz2*1.8, (c.vx||0)*0.15, (c.vz||0)*0.15, dark);
          if(dark) spawnSmoke(c.g.position.x+fx2*1.2, c.g.position.z+fz2*1.2, (c.vx||0)*0.1, (c.vz||0)*0.1, true); }
      }
    }
    c.g.visible=!hideExterior&&!raceHideCar(c);   // в шахте лифта машины снаружи не видны вовсе
    if(c.type!=='heli'&&!c.airT&&(c.y||0)<=0.2) c.g.position.y=c.y=LP(c.y||0,groundY(c.g.position.x,c.g.position.z,(c.y||0)+0.5),CL(dt*12,0,1));   // плита под тачками БЕЗ vehStep в этом кадре (кинематика, припаркованные, тачка в боксе дома — он на плите); едущим через vehStep то же делает 03; прыжок/трамплин/мост не трогаем (y>0.2)
    if(c.g.visible) carLod(c,(c.g.position.x-ps.x)*(c.g.position.x-ps.x)+(c.g.position.z-ps.z)*(c.g.position.z-ps.z));   // LOD мелочи по дистанции (03)
    if(c.dead){
      // остов: убираем огни из потока точек
      hideCarGlows(ci);   // AUDIT: двустрочное обнуление — общий хелпер
      continue;
    }
    if(raceHideCar(c)){ // на время гонки машины трассы «убраны с улицы»: и свет их тоже
      hideCarGlows(ci);   // AUDIT: тот же хелпер (было продублировано)
      continue;
    }
    // Выбег после выхода (фидбек «должна катиться какое-то время»): машина
    // катится по инерции без газа — drag гасит скорость, колёса крутятся по
    // живому spd (vehStep сам пишет c.spd). Допрыг до остановки (|vf|<0.9 —
    // раньше окна), в воздухе ждём посадку. Ударили в выбеге — дальше
    // knock-ветка. По окончании — штатное состояние: трафик ресинкается на
    // полосу и едет дальше; миссионная/шоу-кар/байк/своя замирает там, куда
    // докатила инерция (spd=0 — призрачного вращения колёс у стоячей машины
    // больше нет: wspin ниже считается от живого spd).
    if((c.coastT||0)>0&&c!==driving){
      c.coastT-=dt;
      if((c.knockT||0)>0) c.coastT=0;
      else if(c.airT>0) c.coastT=Math.max(c.coastT,0.3);
      else{
        vehStep(c,dt,0,0,false);
        if(c.coastT<=0||Math.abs(c.vf||0)<0.9){
          c.coastT=0;
          if(!c.player&&!c.mission&&!c.showcar&&!c.bike&&!c.parkedDyne&&!c.copPursuit) resyncCarToLane(c);
          else { c.spd=0; c.vx=0; c.vz=0; c.vf=0; c.vl=0; c.spinK=0; }
        }
      }
    } else if((c.knockT||0)>0&&c!==driving){
      // Knock-режим: подбитая машина 1.6 с живёт своей физикой (газа/руля нет):
      // летит, крутится от spinK, grip гасит боковое, carFreeAt рикошетит о стены
      c.knockT-=dt;
      if(c.alarmT>0&&c.alarmSpr){ c.alarmT-=dt; c.alarmSpr.material.opacity=((performance.now()*0.012|0)%2)?0.9:0.05; }
      c.hitT=Math.max(0,(c.hitT||0)-dt);
      vehStep(c,dt,0,0,false);
      if(c.knockT<=0&&c.parkedDyne) parkLand(c); // выбитая паркованная приземлилась — вмердживается обратно
      else if(c.knockT<=0&&!c.mission&&!c.showcar&&!c.copPursuit){
        // Ресинхрон к полосовой модели — с прищелкиванием на ближайшую полосу:
        // раньше line оставался точкой падения, а кинематический трафик «знает» только
        // свою line — подбитые машины после аварии ехали через кварталы и дома.
        // lane не обнуляем: полоса и её сторона у машины сохраняются.
        resyncCarToLane(c);
      }
    } else if(!c.player&&!c.mission&&!c.copPursuit){
      c.hitT=Math.max(0,(c.hitT||0)-dt);
      // ФБ95-4: счётчик стояния — застрявшая вдали машина переезжает на другой маршрут
      if(c.spd<0.5&&!c.turn&&(c.coastT||0)<=0&&(c.knockT||0)<=0) c._idleT=(c._idleT||0)+dt; else c._idleT=0;
      if(c._idleT>14) trafficRelocate(c);
      if(c.turn){   // дуга поворота/разворота: позу и heading ведёт turnStep (03_cars)
        turnStep(c,dt);
        if(c.wob>0.012){ c.wobT+=dt; c.wob*=Math.exp(-3.6*dt); c.g.rotation.z=Math.sin(c.wobT*26)*c.wob; }
        else if(c.wob){ c.wob=0; c.g.rotation.z=0; }
      } else {
      // целевая скорость: база, иначе торможение светофором/затором (раньше
      // трафик знал только «ехать или гореть» и не умел останавливаться)
      let target=c.spd0;
      if(c.hitT>0) target*=0.45;
      if(c.drunkT>0){   // пьяный за рулём (п.8): газ гуляет, мечется по полосам (и встречной), красный не видит
        c.drunkT-=dt; c.drunkPh+=dt;
        target=c.spd0*(0.55+0.6*Math.abs(Math.sin(c.drunkPh*0.9)));
        c.lane=c.lane0+Math.sin(c.drunkPh*0.7)*2.4;
        c.g.rotation.z=Math.sin(c.drunkPh*5)*0.03;
        if(c.drunkT<=0){ c.lane=c.lane0; c.g.rotation.z=0; }
      }
      // светофор: красный/жёлтый своей оси → остановка за линией Стоп (шкафы на 8.1 м)
      const red=c.horiz?(state<2):(state>=2), yel=c.horiz?(state===3):(state===1);
      if((red||yel)&&!(c.drunkT>0)){
        const tNext=c.dirIdx>0?Math.ceil(c.t/P+1e-6)*P:Math.floor(c.t/P-1e-6)*P;
        const dist=(tNext-c.t)*c.dirIdx-7.5; // до точки остановки; уже проехал — не тормозим
        if(dist>-0.5&&dist<c.spd*c.spd/14+3) target=0;
      }
      // паровозик: не влетать в зад впереди идущей своей полосы (ФБ52b: только ведро своей полосы)
      const _lb=_laneB.get((c.horiz?'h':'v')+'|'+((c.dirIdx||0)|0)+'|'+c.line);
      if(_lb) for(const o of _lb){
        if(o===c||o.dead||o===driving) continue;
        if(o.horiz!==c.horiz||o.dirIdx!==c.dirIdx) continue;   // живые поля — как прежний фильтр (line равна по ключу)
        const gap=(o.t-c.t)*c.dirIdx;
        // ФБ88 п.2 («кучкуются на окраинах»): зонд показал пары-очереди подходы к
        // светофорам, кучек >2 нет — но очередь паровозика вставала ВПРИТЫК (мин. зазор
        // L+1.2 ~5.5 м) и на пустых окраинных прямых читалась «кучкой». Разведены зазоры
        // очереди: догон L+9, стоп L+2.4 (~6.7 м) — стоит трафик так же, выглядит очередью.
        if(gap>0&&gap<c.L+9){ target=Math.min(target,o.spd*0.94); if(gap<c.L+2.4) target=0; }
      }
      // машина игрока — тоже препятствие (её lane/line устарели, берём живые координаты)
      // Аудит-1: вертолёт исключён из препятствия трафику — у officeHeli нет yv/spd,
      // sin/cos(undefined)=NaN просачивается в target/spd/t трафика вертикальных полос:
      // машина на пути вертолёта получала координаты NaN (случайная авария на NaN роняет кадр)
      if(driving&&driving.type!=='heli'&&!driving.dead&&driving!==c){
        const dh=Math.abs(Math.sin(driving.yv))>Math.abs(Math.cos(driving.yv));
        if(dh===c.horiz){
          const pl=c.horiz?driving.g.position.z:driving.g.position.x;
          if(Math.abs(pl-c.line)<1.6){
            const pc=c.horiz?driving.g.position.x:driving.g.position.z;
            const dir=(c.horiz?Math.sin(driving.yv):Math.cos(driving.yv))>0?1:-1;
            const gap=(pc-c.t)*c.dirIdx;
            if(gap>0&&gap<c.L+5.5&&dir===c.dirIdx){ target=Math.min(target,driving.spd*0.9); if(gap<c.L+1.4) target=0; }
          }
        }
      }
      // тормоз резкий, разгон ленивый — так город «дышит»
      c.spd=LP(c.spd,target,dt*(target<c.spd?7:2));
      c.t+=c.spd*dt*(c.dirIdx>0?1:-1);
      // МАРШРУТЫ (фидбек «уезжали в край мира»): у границы сети — манёвр.
      // Телепорт «за краем → на другом краю карты» больше не существует.
      { const netEnd=laneMaxOf(c.horiz,c.line);
        if(c.dirIdx>0? c.t>=netEnd-2.5 : c.t<=2.5) trafficTurn(c); }
      if(!c.turn){ let x,z;
      if(c.horiz){ x=c.t; z=c.line + (c.dirIdx>0? c.lane: -c.lane); }   // ФБ14-1: полоса СПРАВА (восток=>+z)
      else { z=c.t; x=c.line + (c.dirIdx>0? -c.lane: c.lane); }         // юг=>-x
      c.g.position.set(x, c.y||0, z);   // высота кузова уже посчитана sync'ом плиты (выше): не штампуем 0 поверх
      c.g.rotation.y = c.horiz ? (c.dirIdx>0?0:Math.PI) : (c.dirIdx>0?-Math.PI/2:Math.PI/2);
      }   // !c.turn: не в манёвре
      // «тряска» после удара: кузов живой машины заметно тряхивает (затухает сам)
      if(c.wob>0.012){ c.wobT+=dt; c.wob*=Math.exp(-3.6*dt); c.g.rotation.z=Math.sin(c.wobT*26)*c.wob; }
      else if(c.wob){ c.wob=0; c.g.rotation.z=0; }
      }   // конец else: не в манёвре
    }
    const wspin=c.spd/0.36*dt; for(const w of c.wheels) w.rotation.z-=wspin;
    // подвеска трафика: кузов клюёт носом при торможении у светофора/в заторе.
    // Pursuit-копы и игрок на vehStep — у них свой блок; spd может быть undefined
    // у летящей паркованной — || 0
    if(c.bodyG&&driving!==c&&!c.copPursuit){
      const spdNow=c.spd||0, acc=(spdNow-(c._pspd===undefined?spdNow:c._pspd))/Math.max(dt,1e-3);
      c._pspd=spdNow;
      c._sP=LP(c._sP||0,CL(acc*0.0045,-0.04,0.05),CL(dt*6,0,1));
      c.bodyG.rotation.z=c._sP;
    }
    const hl=c.L*0.5+0.3;
    // block player from walking through moving cars (not while driving)
    if(!driving&&c.g.visible){
      // коллизия по габаритам кузова — короб ВДОЛЬ ФАКТИЧЕСКОГО курса машины, а не по флагу
      // полосы c.horiz (находка «ходьбовой блок»): у сбитой/погонной машины horiz устаревает,
      // и мировой короб такой машины пропускал игрока сквозь видимый бок (проба T6: игрок
      // стоял в осях кузова al=2.0<hl, la=0.79<hw — внутри). Для осевого трафика результат
      // идентичен старому world-коробу (хориз -> вдоль x, вертикаль -> вдоль z).
      const chd6=(c.yv!==undefined)?c.yv:(c.g.rotation.y||0)+Math.PI/2;
      const fx6=Math.sin(chd6), fz6=Math.cos(chd6), rtX6=-fz6, rtZ6=fx6;
      const hx6=c.L/2+0.15, hz6=1.05;   // полугабариты: вдоль кузова / поперёк
      const ddx6=ps.x-c.g.position.x, ddz6=ps.z-c.g.position.z;
      const al6=ddx6*fx6+ddz6*fz6, la6=ddx6*rtX6+ddz6*rtZ6;   // игрок в осях кузова
      const ox6=hx6-Math.abs(al6), oz6=hz6-Math.abs(la6);
      if(ox6>0&&oz6>0){
        if(ox6<oz6){ const s6=al6>=0?hx6:-hx6; ps.x=c.g.position.x+fx6*s6+rtX6*la6; ps.z=c.g.position.z+fz6*s6+rtZ6*la6; }
        else { const s6=la6>=0?hz6:-hz6; ps.x=c.g.position.x+fx6*al6+rtX6*s6; ps.z=c.g.position.z+fz6*al6+rtZ6*s6; }
        player.g.position.set(ps.x,ps.y,ps.z);
      }
    }
    // Столкновение машины игрока с этой машиной — в духе NFS: обе отскакивают
    // ДРУГ ОТ ДРУГА, пострадавшая улетает с вращением (knock-режим: свободная
    // физика 1.6 с), игрок теряет лишь часть скорости и уводится в сторону.
    if(driving&&driving.type!=='heli'&&c!==driving&&!c.racer&&c.g.visible){
      const dx0=driving.g.position.x-c.g.position.x, dz0=driving.g.position.z-c.g.position.z;
      const d20=dx0*dx0+dz0*dz0, Rs=(driving.L+c.L)*0.46+0.35;
      if(d20<Rs*Rs&&d20>1e-4){   // круг — только грубый отсев; точный контакт:
        // SAT двух прямоугольников (фидбек «коллизии грубые»): нормаль грани и
        // глубина проникновения вместо нормали «центр-центр» — углы больше не
        // «отталкивают сквозь воздух», а нос в борт бьёт по нормали борта
        const hit=satCarBox(carBox(driving),carBox(c));
        if(hit){
        const nx=hit.nx, nz=hit.nz, ov=hit.ov;
        driving.g.position.x+=nx*ov*0.5; driving.g.position.z+=nz*ov*0.5;
        c.g.position.x-=nx*ov*0.5; c.g.position.z-=nz*ov*0.5;
        // Аудит-16: у погонного копа horiz/dirIdx фиктивны (line=-999, курс любой — vehStep
        // гоняет куда угодно): относительную скорость берём из ЖИВЫХ c.vx/c.vz (пишет
        // vehStep/startPursuit); у кинематического трафика vx/vz нет или они нули — там
        // полосовая формула работает как прежде
        const _ovl=(c.vx||c.vz)?1:0;
        const ovx=_ovl?c.vx:(c.horiz?(c.dirIdx>0?c.spd:-c.spd):0);
        const ovz=_ovl?c.vz:(c.horiz?0:(c.dirIdx>0?c.spd:-c.spd));
        const rel=(driving.vx-ovx)*nx+(driving.vz-ovz)*nz; // <0 — сближаются
        if(rel<-1.2&&(c.knockT||0)<=0){
          const mo=c.truck?1.4:(c.mission?1.6:1);          // массы близки — чтобы «отлетали» обе
          const J=-1.15*rel;                               // суперупругий аркадный импульс (энергию добавляем — это NFS)
          const imp=-rel;
          driving.vx+=nx*J*0.72; driving.vz+=nz*J*0.72;   // игрок отводится, но не «в ноль»
          const vo=CL(J/mo,4,15);                          // жертва улетает красиво
          c.knockT=1.6; c.vx=-nx*vo; c.vz=-nz*vo; c.vf=Math.hypot(c.vx,c.vz); c.vl=0;
          // трафик/миссионная живут полосовой математикой без heading — даём его knock-физике
          c.yv=(c.g.rotation.y||0)+Math.PI/2; c.g.rotation.order='YXZ';
          c.wobT=0; c.wob=Math.min(0.3,imp*0.03);
          dmgCar(driving,imp*1.15,-nx,-nz); dmgCar(c,imp*1.6,nx,nz);   // жертва вылетает с большим уроном; удар — по нормали контакта
          const crv=(driving.vx-ovx)*nz-(driving.vz-ovz)*nx; // косой удар → момент: машины закручивает в разные стороны
          driving.spinK=CL((driving.spinK||0)+crv*0.16,-2.2,2.2);
          c.spinK=CL((c.spinK||0)-crv*0.34,-3.4,3.4);
          shake=Math.min(1.4,shake+imp*0.06); thudSound(CL(imp/11,0.4,1.2));
          if(imp>2.5) addSparks(_vSun.set(driving.g.position.x-nx*1.4,0.7,driving.g.position.z-nz*1.4),null,0xffc24a,Math.min(16,4+(imp|0)));
        }
        }
      }
    }
    const ry=c.g.rotation.y;
    const fx2=Math.cos(ry)*hl, fz2=-Math.sin(ry)*hl;
    const zx=Math.sin(ry), zz=Math.cos(ry);
    c.hitRy=ry; c.hitHl=hl;
    // ФБ53f (баг «выключил у шоукара фары и вылез — они всё равно светятся»): состояние
    // фар машины игрока привязано к МАШИНЕ — в машине гейт по playerLightsOn (тумблер F),
    // на брошенной по car.lightsOn (ФБ49-2); выключено -> эмиссия оптики (свой lampMat:
    // headMat2 общий с трафиком) и хед-свечки гаснут. Трафик/парковка не тронуты: ночная
    // эмиссия и свечки всех машин — дизайн города, их не гасим.
    const _lon=(c===driving)?playerLightsOn:(c.lightsOn!==false);
    if(c.showcar&&c.lampMat) c.lampMat.emissive.setRGB(_lon?glE*2.0:0,_lon?glE*1.8:0,_lon?glE*1.3:0);
    if(c.showcar&&!_lon){ hideCarGlows(ci); }
    else {
      for(let k=0;k<2;k++){
        const off=c.bike?(k===0?0.12:-0.12):(k===0?0.55:-0.55);   // у байка фара/стоп узкие (п.11)
        const gx=c.g.position.x+fx2+zx*off, gz=c.g.position.z+fz2+zz*off;
        headGlowPos[(ci*2+k)*3]=gx; headGlowPos[(ci*2+k)*3+1]=0.85; headGlowPos[(ci*2+k)*3+2]=gz;
        const bxp=c.g.position.x-fx2*0.98+zx*off*0.9, bzp=c.g.position.z-fz2*0.98+zz*off*0.9;
        tailGlowPos[(ci*2+k)*3]=bxp; tailGlowPos[(ci*2+k)*3+1]=0.9; tailGlowPos[(ci*2+k)*3+2]=bzp;
      }
    }
  }
  // Слоты за cars.length (неиспользуемый запас и удалённые тачки — блокпост/ресинк) глушим:
  // иначе аддитивные точки висят в мире последним записанным кадром, а при создании буфера — в нуле города (аудит-3)
  for(let gi=cars.length;gi<headGlowPos.length/6;gi++) hideCarGlows(gi);   // AUDIT: тот же хелпер — обнуление слотов дублировалось
  headGlowG.attributes.position.needsUpdate=true;
  tailGlowG.attributes.position.needsUpdate=true;
  // уличные гонки: ИИ соперников, чекпоинты, контакты, HUD — своей секцией
  // ЧУЖАЯ ТАЧКА СБИВАЕТ ПЕШЕГО ИГРОКА (фидбек «копская давит — урона нет и с ног
  // не сбивает»): едущая >3 м/с чужая машина (трафик/копы/соперники), чей корпус
  // задел игрока, бьёт, отбрасывает по ходу и подбрасывает. Кулон 0.9 с на машину
  // — контакт не превращается в поток урона.
  if(!driving&&playerFallT<0&&!PHOTO.on&&!ENDCAM.on&&!STORY.dlgOn){
    for(const c of cars){
      if(c.dead||c.player) continue;
      // Аудит-19: высота — игрок на джетпаке (выше крыши) машиной не сбивается: хитбокс
      // был только по xz, машина под летающим игроком «сбивала» его. Верх: крыша грузовика
      // 2.2 м + запас; низ: машина на эстакаде не достаёт до игрока под ней
      const _dy19=ps.y-(c.g.position.y||0);
      if(_dy19>2.5||_dy19<-0.4) continue;
      const s=Math.abs(c.spd||0); if(s<3) continue;
      if((c._pHitT||0)>now) continue;
      const dx=ps.x-c.g.position.x, dz=ps.z-c.g.position.z;
      if(dx*dx+dz*dz>42) continue;
      const hd=(c.yv!==undefined)?c.yv:(c.g.rotation.y||0)+Math.PI/2;
      const fx=Math.sin(hd), fz=Math.cos(hd);
      const lx=dx*fx+dz*fz, lz=dx*fz-dz*fx;   // в системе кузова: вперёд/право
      // хитбокс по ГАБАРИТУ типа (находка «хитбокс»): фикс. 2.7/1.55 — легковые; у грузовика
      // нос (L/2~3.3) был слепой зоной, а ходьбовый короб (L/2+0.15=3.45) ловил игрока РАНЬШЕ
      // хитбокса — «серфинг» на краю без урона (проба T5: hp=100, сдвиг 3.4 м).
      // Полудлина+0.5, полуширина+0.65 (контакт бампера); у грузовика 3.8/1.77 — удар
      // срабатывает раньше, чем короб успевает «унести» игрока.
      const hlx=c.L/2+0.5, hlw=(c.truck?1.12:(c.bike?0.3:0.9))+0.65;
      if(Math.abs(lx)<hlx&&Math.abs(lz)<hlw){
        c._pHitT=now+900;
        damagePlayer(Math.min(34,8+s*1.7),'car');
        thudSound(CL(s/14,0.4,1.2));
        const kn=1.1+s*0.09;
        ps.x+=fx*kn; ps.z+=fz*kn; ps.y+=0.12; ps.vy=Math.max(ps.vy||0,4.3);   // отброс + подброс: y приподнят — иначе снап земли следующего кадра обнулит vy до интеграции (подброс был мёртвым кодом, аудит-3)
        shake=Math.min(1.2,shake+0.35);
        const ph=collide(ps.x,ps.z,0.38,ps.y+1); ps.x=ph[0]; ps.z=ph[1];
      }
    }
  }
  raceUpdate(dt,now);
  updateCrun(dt,now);      // курьерские заказы Mindbox: таймер/доставка
  updateTaxi(dt,now);      // такси: пассажир/таймер/высадка
  updateUmbrellas(dt);     // зонтики в дождь: привязка/снятие
  updateCopCars(dt,now); updateRoadblock(dt);   // полицейские машины: патруль → погоня (vehStep), огонь с 2★
  updateAccidents(dt,now);   // аварии трафика: город живёт сам (фидбек «6 давай»)
  updateEvents(dt,now);   // случайные события (п.8): инкассатор / перестрелка / пьяный водитель
  updateSmoke(dt); // дым заноса доживает свой век (пул фиксированный, дёшево)
  updateFallingLamps(dt); // выбитые фонарные столбы допадают (анимация, не физика)
  updateStreetProps(dt,now); // сбитая уличная мебель летит/ложится/возвращается, фонтаны гидрантов

  // ----- pedestrians -----
  activePeds.length=0; pedrExtra.length=0;
  // ПЕРФ-P2: выборочная обработка дальних невидимых педов в хвосте цикла; индексный цикл
  // нужен, чтобы дать педу его индекс для фазы слайса. Счётчик кадров — _pcStamp: инкрементируется
  // без условий ровно один раз за frame() (начало frame()), ДО этой петли.
  for(let pi=0;pi<peds.length;pi++){ const p=peds[pi];
    if(p.dead){ setPedVisible(p,false); continue; }   // снесённый Адам: не ходит, не воскресает, убран из графа сцены
    if(p.down>0){
      p.down-=dt;
      p.fall=CL((p.fall||0)+dt/0.35,0,1);
      p.g.rotation.x=p.fall*1.5;
      if(p.kb){
        const fl=p.y||PLAT_H;
        p.g.position.x+=p.kb.x*dt; p.g.position.z+=p.kb.z*dt; p.g.position.y+=p.kb.y*dt;
        p.kb.y-=9.5*dt;
        const damp=Math.exp(-2.5*dt); p.kb.x*=damp; p.kb.z*=damp;
        if(p.g.position.y<fl){ p.g.position.y=fl; if(p.kb.y<0){ p.kb.y=-p.kb.y*0.35; p.kb.x*=0.6; p.kb.z*=0.6; } if(p.kb.y<1.2) p.kb.y=0; }
        if(p.kb.x===0&&p.kb.y===0&&p.kb.z===0) p.kb=null;
      }
      if(p.down<=0){ p.g.rotation.x=0; p.fall=0; }
      if(p.cop&&p.corpseT&&now>=p.corpseT) respawnCop(p);   // ФБ21/26: труп копа исчез — слот пула заселён новым (ресайкл 18 с, при 2★+ 10 с)
      if(p.g.visible&&p.g.parent) pedrExtra.push(p);   // down также вне activePeds
      continue;
    }
    if(p.seated){
      const sdx=p.g.position.x-ps.x, sdz=p.g.position.z-ps.z;
      const sd2=sdx*sdx+sdz*sdz;
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.g.position.y,sd2));
      if(p.g.visible&&p.g.parent) pedrExtra.push(p);
      if(!p.noSh && p.sh!==(sd2<625)) setPedShadow(p, sd2<625);
      if(sd2<1600){
        p.phase+=dt*7;
        p.parts.armL.rotation.x=-1.05+Math.sin(p.phase)*0.06;
        p.parts.armR.rotation.x=-1.05+Math.sin(p.phase+1.3)*0.06;
      }
      continue;
    }
    // танцовщицы: анимация танца на месте
    if(p.dance){
      const sdx=p.g.position.x-ps.x, sdz=p.g.position.z-ps.z, sd2=sdx*sdx+sdz*sdz;
      // через pedVisible: с крыши/этажей танцовщиц клуба не видно (был сырой sd2<10000 —
      // три танцовщицы рисовались под крышей Mindbox зря)
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.g.position.y,sd2));
      if(p.sh!==(sd2<625)) setPedShadow(p, sd2<625);
      if(sd2<2000){
        p.phase+=dt*5.4;
        const s=Math.sin(p.phase), c=Math.cos(p.phase*0.63);
        // руки над головой, локти согнуты (кисти за головой), разведены наружу; корпус «волнует»
        // грудью (pivot chest на талии), бёдра — в противофазе (ФБ15-15). Знак rotation.z: минус = наружу для левой
        p.parts.armL.rotation.x=-2.6+s*0.35; p.parts.armL.rotation.z=-0.30-s*0.30;
        p.parts.armR.rotation.x=-2.6-c*0.35; p.parts.armR.rotation.z= 0.30+c*0.30;
        const eL=p.parts.elbowL, eR=p.parts.elbowR;
        if(eL){ eL.rotation.x=-(0.9+Math.sin(p.phase+1.2)*0.4); eR.rotation.x=-(0.9+Math.cos(p.phase+1.2)*0.4); }
        p.parts.legL.rotation.x=0.05+s*0.10; p.parts.legR.rotation.x=-0.05-s*0.10;
        if(p.parts.chest){ const ch=p.parts.chest; ch.rotation.z=Math.sin(p.phase*0.8)*0.08; ch.rotation.y=Math.sin(p.phase*0.5)*0.12; ch.rotation.x=0.04+Math.sin(p.phase*0.8+1.2)*0.05; }   // скрутка и вбок — умеренно: сильнее торс вылезает из-под трусик зубцами (см. stripGeos)
        p.g.rotation.y=p.faceA+Math.sin(p.phase*0.41)*0.55;
        p.g.rotation.z=Math.sin(p.phase*0.41)*0.06;
        p.g.position.y=(p.y||PLAT_H)+Math.abs(Math.sin(p.phase*0.8))*0.05;
      }
      continue;
    }
    // статичные мужики (бармен, вышибала, продавец): живая стойка вместо манекена
    if(p.idle){
      const sdx=p.g.position.x-ps.x, sdz=p.g.position.z-ps.z, sd2=sdx*sdx+sdz*sdz;
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.g.position.y,sd2));
      if(p.g.visible&&p.g.parent) pedrExtra.push(p);
      if(!p.noSh && p.sh!==(sd2<625)) setPedShadow(p, sd2<625);
      if(sd2<1600){
        p.phase+=dt*1.7;
        const s=Math.sin(p.phase), c=Math.cos(p.phase*0.7);
        p.g.position.y=(p.y||PLAT_H)+Math.abs(Math.sin(p.phase*0.9))*0.012;
        p.g.rotation.z=s*0.018;
        p.parts.armL.rotation.x=-0.14+s*0.06; p.parts.armR.rotation.x=-0.14-c*0.06;
        p.parts.armL.rotation.z=0.10+s*0.03;  p.parts.armR.rotation.z=-0.10-s*0.03;
        p.parts.legL.rotation.x=0.02*s; p.parts.legR.rotation.x=-0.02*s;
      }
      continue;
    }
    if(p.ev){   // актёр случайного события (п.8, 07_police): перестрелка банды с копами
      eventPedAI(p,dt);
      const edx=ps.x-p.g.position.x, edz=ps.z-p.g.position.z, ed2=edx*edx+edz*edz;
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.g.position.y,ed2));
      if(p.sh!==(ed2<625)) setPedShadow(p, ed2<625);
      if(p.g.visible) activePeds.push(p);
      continue;
    }
    // cops chase the player when wanted
    if(p.cop && wanted>=1){
      const chaseR = wanted>=3?9999 : wanted>=2?230 : 90;   // фидбек «спавнятся слишком быстро»: стягиваются с меньшей территории
      const cdx=ps.x-p.g.position.x, cdz=ps.z-p.g.position.z;
      const cdist=Math.hypot(cdx,cdz);
      if(cdist<30) wantedTimer=WANTED_HOLD;   // коп видит тебя — таймер снятия розыска обновляется
      if(cdist<chaseR && cdist>0.5){
        const cspd=wanted>=2?5.5:4.2;
        const ocx=p.g.position.x, ocz=p.g.position.z;   // фидбек «копы вбегали в бокс СТО»: шаг в COP_NOGO откатывается — коп стапит у границы укрытия
        // Оббегание стен («копы умеют оббегать стену?»): идиома паники (fleeT
        // ниже по кадру) — прямой шаг упёрся (collide отодвинул) или упёрся в
        // укрытие, пробуем ±90° и берём что уводит дальше: коп обходит углы и
        // границы здания, а не прижимается ко лбу и не замирает.
        const run=cspd*dt, cfx=cdx/cdist, cfz=cdz/cdist;
        // Сдача назад (диагностика: коп, зажатый в щели между уличными пропами,
        // чередовал перпендикуляры и невыезжал) — идиома коп-машин (stuckT/revT):
        // ~1 с назад от игрока, потом новый выбор стороны.
        if((p.__revT||0)>0){
          p.__revT-=dt;
          const bx=ocx-cfx*cspd*0.8*dt, bz=ocz-cfz*cspd*0.8*dt;
          const by=groundY(bx,bz,p.g.position.y);
          const bb=collide(bx,bz,0.38,by);
          if(!inCopNogo(bb[0],bb[1])||inCopNogo(ocx,ocz)){ p.g.position.x=bb[0]; p.g.position.z=bb[1]; p.g.position.y=by; }
          p.g.rotation.y=Math.atan2(cdx,cdz);
          p.phase+=dt*cspd*3;
          const cs2=Math.sin(p.phase)*0.4;
          p.parts.legL.rotation.x=cs2; p.parts.legR.rotation.x=-cs2;
          setPedVisible(p, cdist<140);
          if(p.sh!==(cdist<25)) setPedShadow(p, cdist<25);
          if(p.g.visible) activePeds.push(p);
          continue;
        }
        const cgy=groundY(ocx+cfx*run, ocz+cfz*run, p.g.position.y);
        const cc0=collide(ocx+cfx*run, ocz+cfz*run, 0.38, cgy);
        let cnx=cc0[0], cnz=cc0[1];
        const cblk=Math.abs(cnx-(ocx+cfx*run))>0.02||Math.abs(cnz-(ocz+cfz*run))>0.02;
        const czone=inCopNogo(cnx,cnz)&&!inCopNogo(ocx,ocz);
        if(cblk||czone){
          const c1=collide(ocx+cfz*run, ocz-cfx*run, 0.38, cgy);
          const c2=collide(ocx-cfz*run, ocz+cfx*run, 0.38, cgy);
          const cd0=(cnx-ocx)*(cnx-ocx)+(cnz-ocz)*(cnz-ocz);
          let cd1=(c1[0]-ocx)*(c1[0]-ocx)+(c1[1]-ocz)*(c1[1]-ocz);
          let cd2=(c2[0]-ocx)*(c2[0]-ocx)+(c2[1]-ocz)*(c2[1]-ocz);
          if(inCopNogo(c1[0],c1[1])&&!inCopNogo(ocx,ocz)) cd1=-1;   // в укрытие не входим
          if(inCopNogo(c2[0],c2[1])&&!inCopNogo(ocx,ocz)) cd2=-1;
          if(cd1>cd0||cd2>cd0){ if(cd1>=cd2){ cnx=c1[0]; cnz=c1[1]; } else { cnx=c2[0]; cnz=c2[1]; } }
          else if(czone&&(cd1>=cd0||cd2>=cd0)){   // укрытие: вместо замерзания у границы скользим вдоль неё
            if(cd1>=cd2&&cd1>0){ cnx=c1[0]; cnz=c1[1]; } else if(cd2>0){ cnx=c2[0]; cnz=c2[1]; }
          }
        }
        if(inCopNogo(cnx,cnz)&&!inCopNogo(ocx,ocz)){ cnx=ocx; cnz=ocz; }
        // Зажатие по чИСТОМУ сдвигу за окно 0.5 с: осцилляция в щели даёт <1 м,
        // скольжение вдоль стены — ~2.7 м (не зажатие, реверс не нужен).
        p.__jamT=(p.__jamT||0)+dt;
        if(p.__jamT>=0.5){
          if(p.__jamX===undefined){ p.__jamX=cnx; p.__jamZ=cnz; }
          else{
            const net=Math.hypot(cnx-p.__jamX,cnz-p.__jamZ);
            if(net<1.0&&(cblk||czone)) p.__revT=1.0;
            p.__jamX=cnx; p.__jamZ=cnz;
          }
          p.__jamT=0;
        }
        p.g.position.x=cnx; p.g.position.z=cnz;
        p.g.position.y=groundY(cnx,cnz,p.g.position.y);
        p.g.rotation.y=Math.atan2(cdx,cdz);
        p.phase+=dt*cspd*4.5;
        const csw=Math.sin(p.phase)*0.7;
        p.parts.legL.rotation.x=csw; p.parts.legR.rotation.x=-csw;
        p.parts.armL.rotation.x=-csw*0.8; p.parts.armR.rotation.x=csw*0.8;
        // копы открывают огонь с 2 «звёзд» (с 3-х стреляют все)
        if(wanted>=2 && cdist<26){
          p.fireCd=(p.fireCd===undefined?R(0.4,1.4):p.fireCd)-dt;
          if(p.fireCd<=0){
            p.fireCd=R(1.5,2.6);
            const fy=p.g.position.y+1.45;
            const los=!segBlocked(p.g.position.x,p.g.position.z,ps.x,ps.z,fy,true);   // sg=true: стекло зрению не мешает
            if(los){
              shotAtPlayer(p.g.position.x,fy,p.g.position.z,5,0.5);   // фидбек «стреляют слишком круто»: реже и мажет чаще
            }
          }
        }
        setPedVisible(p, cdist<140);   // ×2 (фидбек)
        if(p.sh!==(cdist<25)) setPedShadow(p, cdist<25);
        if(p.g.visible) activePeds.push(p);
        continue;
      }
    }
    if(p.courier){   // курьер гл.3: линия к башне своей веткой (не периметр)
      courierAI(p,dt);
      const cdx=ps.x-p.g.position.x, cdz=ps.z-p.g.position.z, cd2=cdx*cdx+cdz*cdz;
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.g.position.y,cd2));
      if(p.sh!==(cd2<625)) setPedShadow(p, cd2<625);
      if(p.g.visible) activePeds.push(p);
      continue;
    }
    if(p.guard||p.gang){   // охрана холла и банды во дворах: своя ветка (не периметр), остальное — как у копов
      guardAI(p,dt);
      const gdx=ps.x-p.g.position.x, gdz=ps.z-p.g.position.z, gd2=gdx*gdx+gdz*gdz;
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.g.position.y,gd2));
      if(p.sh!==(gd2<625)) setPedShadow(p, gd2<625);
      if(p.g.visible) activePeds.push(p);
      continue;
    }
    if(p===ADAM&&!p.down){   // Смэшер живёт своей веткой: погоня/блуждание, не периметр
      adamAI(p,dt);
      const adx=ps.x-p.g.position.x, adz=ps.z-p.g.position.z, ad2=adx*adx+adz*adz;
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.g.position.y,ad2));
      if(p.sh!==(ad2<625)) setPedShadow(p, ad2<625);
      if(p.g.visible) activePeds.push(p);
      continue;
    }
    if(p.fleeT>0){   // паника: бежит ОТ точки страха напрямую (не по периметру), стены скользит
      p.fleeT-=dt;
      let fx2=p.g.position.x-p.fleeX, fz2=p.g.position.z-p.fleeZ;
      let fd=Math.hypot(fx2,fz2);
      if(fd<0.5){ fx2=p.g.position.x-ps.x; fz2=p.g.position.z-ps.z; fd=Math.hypot(fx2,fz2)||1; }   // стоял в эпицентре — прочь от игрока
      const fspd=Math.max(3.4,p.spd*2.4);   // ФБ26 «от выстрелов уходят, а не убегают»: паника — спринт (было 1.9× шага = 1.3-2.9 м/с)
      const run=fspd*dt, fx=fx2/fd, fz=fz2/fd;
      let nx2=p.g.position.x+fx*run, nz2=p.g.position.z+fz*run;
      const cc=collide(nx2,nz2,0.32,p.y||PLAT_H);
      let mx=cc[0], mz=cc[1], dirx=fx, dirz=fz;
      // стенка на пути: не «биться лбом» — скользим вбок (±90°), whichever уводит
      // дальше; оба боковых заблокированы — замер с поворотом лицом к опасности
      if(Math.abs(mx-nx2)>0.02||Math.abs(mz-nz2)>0.02){
        const c1=collide(p.g.position.x+fz*run, p.g.position.z-fx*run, 0.32, p.y||PLAT_H);
        const c2=collide(p.g.position.x-fz*run, p.g.position.z+fx*run, 0.32, p.y||PLAT_H);
        const gx=p.g.position.x, gz=p.g.position.z;
        const d0=(mx-gx)*(mx-gx)+(mz-gz)*(mz-gz);
        const d1=(c1[0]-gx)*(c1[0]-gx)+(c1[1]-gz)*(c1[1]-gz);
        const d2=(c2[0]-gx)*(c2[0]-gx)+(c2[1]-gz)*(c2[1]-gz);
        if(d1>d0||d2>d0){
          if(d1>=d2){ mx=c1[0]; mz=c1[1]; dirx=fz; dirz=-fx; }
          else { mx=c2[0]; mz=c2[1]; dirx=-fz; dirz=fx; }
        } else { mx=cc[0]; mz=cc[1]; dirx=-fx; dirz=-fz; }   // замер — на РАЗРЕШЁННОЙ точке: gx мог быть уже внутри препятствия (аудит-2: педы вечно висели внутри уличных пропов — collide ниже вернул бы их наружу, а возврат на gx отменял это)
      }
      p.g.position.x=mx; p.g.position.z=mz; p.g.position.y=p.y||PLAT_H;
      p.g.rotation.y=Math.atan2(dirx,dirz);
      const pdx2=p.g.position.x-ps.x, pdz2=p.g.position.z-ps.z, pd2=pdx2*pdx2+pdz2*pdz2;
      setPedVisible(p, pedVisP(p, p.g.position.x,p.g.position.z,p.y||PLAT_H,pd2));
      if(p.sh!==(pd2<625)) setPedShadow(p, pd2<625);
      if(pd2<6400){ p.phase+=dt*fspd*2.7; const sw=Math.sin(p.phase)*0.75;   // бег: частота шага от РЕАЛЬНОЙ скорости спринта (гейт ×2 под дистанцию рисования)
        p.parts.legL.rotation.x=sw; p.parts.legR.rotation.x=-sw;
        p.parts.armL.rotation.x=-sw*0.9; p.parts.armR.rotation.x=sw*0.9; }
      if(p.g.visible) activePeds.push(p);
      continue;
    }
    // ПЕРФ-P2: слайс хвоста «обычный ходячий» — дальний НЕВИДИМЫЙ пед полностью обрабатывается
    // один раз из 8 кадров. Порог — квадрат радиуса видимости pedVisible (строка 47 этого файла:
    // sd2>=10000 — дальше видимость гарантированно выключена; порог не меньше 10000 = 100 м).
    // p.px не определён (пед ещё ни разу не прошёл хвост) — НЕ слайсим, идём как раньше.
    // Пед в слайсе не меняет позицию/видимость/тень; видимый пед не слайсится вовсе.
    let fDiv=1;
    if(p.px!==undefined&&!p.g.visible){
      const fsx=p.px-ps.x, fsz=p.pz-ps.z, fd2=fsx*fsx+fsz*fsz;
      // ФБ96-1: лестница тика СКРЫТЫХ педов: <60 м full, 60-100 м 1/8, >100 м 1/16
      // (старый слайс ПЕРФ-P2 дробил 1/8 только >100 м; скрытые 45-100 м тикали full
      // при LOD-гейте видимости 45 м). Видимый пед не слайсится — гейт !p.g.visible выше.
      fDiv = fd2<3600?1 : (fd2<10000?8:16);
      if(fDiv>1 && ((_pcStamp+pi)%fDiv)!==0){ if(p.g.visible) activePeds.push(p); continue; }
    }
    const dtEff=fDiv>1?dt*fDiv:dt;   // кадр слайса: продвижение маршрута и таймер гудка идут с dt*8 (наработка за 8 кадров та же)
    if(p.scare>0) p.scare-=dtEff;   // гудок: пед замирает на месте (без новых веток ИИ)
    else p.s+=p.spd*dtEff;
    pedPathTo(p,p.s);
    const pdx2=p.px-ps.x, pdz2=p.pz-ps.z, pd2=pdx2*pdx2+pdz2*pdz2;
    setPedVisible(p, pedVisP(p, p.px,p.pz,p.y||PLAT_H,pd2));
    p.g.position.x=p.px; p.g.position.y=p.y||PLAT_H; p.g.position.z=p.pz;
    // heading along path — дальним поворот не считаем: 2500 atan2 в кадр ни к чему
    if(pd2<10000){   // поворот головы к игроку: ×2 (фидбек)
      let hx,hz;
      const d=p.s%p.per; const w=p.x1-p.x0, dd=p.z1-p.z0;
      if(d<w){hx=1;hz=0;} else if(d<w+dd){hx=0;hz=1;} else if(d<2*w+dd){hx=-1;hz=0;} else {hx=0;hz=-1;}
      p.g.rotation.y=Math.atan2(hx,hz);
    }
    if(p.scare>0&&driving) p.g.rotation.y=Math.atan2(driving.g.position.x-p.px,driving.g.position.z-p.pz);
    if(p.sh!==(pd2<625)) setPedShadow(p, pd2<625);
    // далеко не анимируем походку — на 40+ м всё равно не видно
    if(pd2<6400){   // анимация походки: ×2 (фидбек — иначе дальние педы застывают позами)
      p.phase+=dt* p.spd*4.5*(p.scare>0?0:1);
      const sw=Math.sin(p.phase)*0.55*(p.scare>0?0.35:1);
      p.parts.legL.rotation.x=sw; p.parts.legR.rotation.x=-sw;
      p.parts.armL.rotation.x=-sw*0.8-(p.scare>0?0.55:0); p.parts.armR.rotation.x=sw*0.8-(p.scare>0?0.55:0);
    }
    if(p.g.visible) activePeds.push(p);
  }
  PEDR.frame();   // инстанс-рендер частей педов — ПОСЛЕ цикла AI педов (трансформы финальны), до renderFrame

  // неон-подднищевник: 6 см над ПОВЕРХНОСТЬЮ под машиной (двор-плита 0.16, дорога 0 —
  // локального сдвига мало: физика держит кузов на нуле и неон уходил под плиту)
  for(const c of cars) if(c.glowMesh){
    const gy2=groundY(c.g.position.x,c.g.position.z,c.g.position.y+0.5);
    c.glowMesh.position.y=gy2-c.g.position.y+0.06;
  }

  // ----- утки в пруду Жоры ----------
  for(const d of ducks){
    d.ang+=d.spd*dt;
    d.g.position.x=d.center[0]+Math.cos(d.ang)*d.rad;
    d.g.position.z=d.center[1]+Math.sin(d.ang)*d.rad;
    d.g.position.y=PLAT_H+0.12+Math.sin((d.phase+=dt*2.2))*0.04;
    d.g.rotation.y=Math.atan2(-Math.sin(d.ang)*d.spd, Math.cos(d.ang)*d.spd);
  }

  // ----- спецперсонаж открывает огонь «звёздочками» -----
  specFight(dt);
  adamFight(dt); adamShotsUpdate(dt);
  if(ADAM) adamBarFrame(dt);   // полоска hp Смэшера: билборд + кулдаун ударов

  // ----- cars hit peds: только по активным (видимым) педам, а не по всем 3000 -----
  // ФБ52b (workflow «Оптимизация FPS»): сетка активных педов 16 м — раньше каждая
  // движущаяся машина (~25) проходила весь activePeds (~340 на перекрёстке) = до
  // ~10 тыс. бокс-проверок/кадр; теперь машина смотрит только свои 16-метровые ячейки
  // вокруг габарита. Сетка строится на кадре один раз (видимые педы уже собраны выше).
  for(let gix=0;gix<_pedGrid.length;gix++) _pedGrid[gix].length=0;
  for(let ai=0;ai<activePeds.length;ai++){ const p0=activePeds[ai]; _pedGrid[_pedGIdx(p0.g.position.x,p0.g.position.z)].push(p0); }
  for(let ci=0;ci<cars.length;ci++){
    const c=cars[ci];
    if(c.dead||raceHideCar(c)||Math.abs(c.spd||0)<=1) continue;   // остов не давит; у выбитой парковки spd нет вовсе (NaN не резался бы); скрытые гонкой машины — тоже (аудит-3)
    const hl=c.hitHl, fwX=Math.cos(c.hitRy), fwZ=-Math.sin(c.hitRy), rtX=Math.sin(c.hitRy), rtZ=Math.cos(c.hitRy);
    const ccx=c.g.position.x, ccz=c.g.position.z;
    const gx0=CL(Math.floor((ccx-hl-1-MINX+32)/PEDG),0,_PEDGW-1), gx1=CL(Math.floor((ccx+hl+1-MINX+32)/PEDG),0,_PEDGW-1);
    const gz0=CL(Math.floor((ccz-hl-1-MINZ+32)/PEDG),0,_PEDGH-1), gz1=CL(Math.floor((ccz+hl+1-MINZ+32)/PEDG),0,_PEDGH-1);
    for(let gix2=gx0;gix2<=gx1;gix2++)for(let giz=gz0;giz<=gz1;giz++){
      const _cell=_pedGrid[gix2*_PEDGH+giz];
    for(let ai=0;ai<_cell.length;ai++){
      const p=_cell[ai];
      const pdx=p.g.position.x-ccx, pdz=p.g.position.z-ccz;
      if(Math.abs(pdx)>hl+1||Math.abs(pdz)>hl+1) continue;
      const lx=pdx*fwX+pdz*fwZ, lz=pdx*rtX+pdz*rtZ;
      if(Math.abs(lx)<hl+0.3 && Math.abs(lz)<1.4){
        if(c.player){ killPed(p,Math.abs(c.spd)*0.9+3); carSpeed*=0.72; }
        else {
          p.down=8; p.fall=0; c.hitT=0.5;
          const d=Math.sqrt(pdx*pdx+pdz*pdz)||1, k=Math.abs(c.spd)*0.9+3;
          p.kb={x:pdx/d*k, y:2.5, z:pdz/d*k};
        }
      }
    }
    }   // ФБ52b: конец прохода по ячейкам сетки
  }

  // ----- вертолёт (которым управляет игрок) срезает пешеходов винтом ----------
  if(driving && driving.type==='heli'){
    const hx=driving.g.position.x, hz=driving.g.position.z, hy=driving.g.position.y;
    if(hy<4){ // низко — винт достаёт до людей
      for(let ai=0;ai<activePeds.length;ai++){
        const p=activePeds[ai];
        if(p.down>0) continue;
        const pdx=p.g.position.x-hx, pdz=p.g.position.z-hz;
        if(pdx*pdx+pdz*pdz<12.25){ // радиус винта ~3.5 м
          killPed(p,7);
          addSparks(p.g.position.clone().add(new THREE.Vector3(0,1.1,0)),null,0xffd27a,8);
        }
      }
    }
  }

  // ----- police helicopter + idle rotors + hit flash -----
  officeHeli.rotor.rotation.y += 26*dt;
  officeHeli.tailRotor.rotation.x += 32*dt;
  // ФБ53b (кросс-файловое отложенное): офисный вертолёт кидает тень только в полёте —
  // на стоянке 13 тенекастеров каждые 2-4 кадра прогонялись тенепроходом, а тень лежала
  // на собственной крыше (вклад почти нулевой); угон (driving=officeHeli ниже по кадру)
  // поднимает машину — тень обязана вернуться (урок рантайм-фолбэков). Критерий — отрыв
  // > 1.5 м от опоры (groundY знает и крышу, и плиты). Состояние на officeHeli,
  // traverse только при смене: castShadow — свойство меша, общие геометрии не трогаем.
  { const _gy0=groundY(officeHeli.g.position.x,officeHeli.g.position.z,officeHeli.g.position.y+2);
    const _fl=officeHeli.g.position.y>_gy0+1.5;
    if(officeHeli.shOn===undefined||_fl!==officeHeli.shOn){ officeHeli.shOn=_fl;
      officeHeli.g.traverse(o=>{ if(o.isMesh) o.castShadow=_fl; }); } }
  if(policeHeli) heliUpdate(dt,now);   // track / search / away — вертолёт теряет скрытого игрока и периодически улетает (07_police)
  // Аудит-23: heliSpotHide вызывается ПОСЛЕ цикла фар трафика (он выше по кадру) —
  // каждый кадровый вызов обнулял intensity второго прожектора (headLights[1]), который
  // цикл фар только что поставил: ночью второй прожектор фар был погашен всегда.
  // Вызов ОДИН раз на переход «был -> ушёл»: параметры вернулись, дальше цикл фар живёт.
  if(!policeHeli&&_heliPrev) heliSpotHide();
  _heliPrev=!!policeHeli;
  const hitPrev=hitFlash;
  hitFlash=CL(hitFlash-dt*3,0,1);
  shake=Math.max(0,shake-dt*2.2);
  if(hitPrev>0||hitFlash>0) hitEl.style.opacity=hitFlash*0.8;

  // ----- weapon -----
  fireCd-=dt;
  if(locked&&shooting&&!STORY.dlgOn&&!ENDCAM.on&&!busted&&fireCd<=0&&!casino.open&&!shop.open&&!mission.open){ fireCd=WEAPONS[curWeapon].cd; doShoot(); }   // WASTED/арест: стрельба запрещена (аудит-3)
  gunFlash.intensity=LP(gunFlash.intensity,0,CL(dt*(shooting?8:28),0,1));   // ФБ73: на очереди гашение медленнее зазора между выстрелами (75 мс) — свет ДЕРЖИТ, 13-Гц строб от 1-го лица гасится
  if(gunFlash.intensity<0.004)gunFlash.intensity=0;   // ФБ53b: точный 0 — гейт не сработает на бесконечной лерпе
  // дуловая вспышка-спрайт (MUZZLE — патчер «Игрок и оружие» в 10): тик таймера
  // и затухание opacity спрайтов дула (один и тот же горизонт ~50 мс, что у gunFlash)
  if(typeof MUZZLE!=='undefined'){
    if(MUZZLE.t>0){
      MUZZLE.t=Math.max(0,MUZZLE.t-dt);
      const mo=CL(MUZZLE.t/0.05,0,1)*0.9;
      const mspr=MUZZLE.spr||[];
      for(const sp2 of mspr) if(sp2&&sp2.material) sp2.material.opacity=mo;
    } else if(MUZZLE.spr){
      // ФБ53b (отложенное «MUZZLE не прячется», низкая цена но навсегда): спрайт с
      // opacity=0 r128 продолжает рендерить в прозрачной очереди — прячем пул по концу
      // затухания; КОНТРАКТ не нарушен: затухание живёт здесь (14), в 10 только установка,
      // следующий выстрел (muzzleFlash) сам вернёт visible=true
      for(const sp2 of MUZZLE.spr) if(sp2&&sp2.visible) sp2.visible=false;
    }
  }
  // трассеры/искры: жизненные циклы живут в пулах (updateFxPools — 10, пул ~12 Lines
  // + ~6 Points round-robin). Старый fallback-цикл по массивам tracers/sparks удалён:
  // в них никто не пушил (мёртвый код). AUDIT: typeof-гейт снят — updateFxPools это
  // function-объявление в 10_demo_save.js, к моменту исполнения 14_main существует всегда
  updateFxPools(dt);

  // HUD
  const dayHours=6+t*24;
  const hh=(dayHours)%24, mm2=(dayHours*60)%60;
  const mmq=(mm2/5)|0;   // ФБ52: fmtClock квантует минуты до 5-минут — строка меняется в 12 раз реже кадра
  if(mmq!==hudClkMq||hh!==hudClkHh){ hudClkMq=mmq; hudClkHh=hh;
    const clk=fmtClock(hh,mm2);
    if(clk!==hudClock){ hudClock=clk; clockEl.textContent=clk; hintSync(); }   // + подсказка после закрытия панелей
  }
  let ph='night';
  if(sy>0.25)ph='noon'; else if(sy>0.05&&sunDir.x>0)ph='morning'; else if(sy>0.05)ph='afternoon';
  else if(sy>-0.05)ph=(sunDir.x>0?'dawn':'dusk');   // AUDIT: старое условие sunsetAmt>0 ВСЕГДА истинно при |sy|<=0.05 (sunsetAmt=1-SM(0,0.3,|sy|), строка 92) — ветка 'dawn' была недостижима; различаем восход/закат по направлению солнца (sunDir.x>0 — тот же расщеп, что у morning/afternoon)
  if(ph!==hudPhase){ hudPhase=ph; phaseEl.textContent=ph; }

  // розыск: пока копы тебя не видят, таймер тает — звёзды гаснут
  if(wanted>0){
    wantedTimer-=dt;
    if(wantedTimer<=0){ clearWanted(); showMsg('РОЗЫСК СНЯТ — ТЕБЯ ПОТЕРЯЛИ',3.5); }
    const wop=(wantedTimer<4)?(Math.sin(now*0.014)>0?'1':'0.3'):'1';
    if(wantedEl.style.opacity!==wop) wantedEl.style.opacity=wop;   // ФБ52: паттерн objKey/promptKey — DOM-запись только при смене
  } else if(wantedEl.style.opacity!=='1') wantedEl.style.opacity='1';   // ФБ52: при wanted=0 запись была каждый кадр

  // миссия «Феникс»: прогресс, провал, сдача
  if(mission.state!=='idle'){
    if(mission.car.dead){
      mission.state='idle'; mission.cdUntil=performance.now()+25000;
      missionZoneMesh.visible=false;
      showMsg('МИССИЯ ПРОВАЛЕНА: «ФЕНИКС» СЖЁГ ДОТЛА',4);
    } else if(mission.state==='goto' && driving===mission.car){
      mission.state='deliver'; missionZoneMesh.visible=true;
      showMsg('КРАСИВО УГНАЛ. ВЕЗИ К ВХОДУ КЛУБА — МЕТКА НА КАРТЕ',5);
    } else if(mission.state==='deliver'){
      const mx=mission.car.g.position.x, mz=mission.car.g.position.z;
      if(mx>missionZone.x0&&mx<missionZone.x1&&mz>missionZone.z0&&mz<missionZone.z1){
        money+=5000; updateMoneyHUD(); buySound();
        showMsg('МИССИЯ ВЫПОЛНЕНА · +$5000 · «ФЕНИКС» ТЕПЕРЬ ТВОЙ',6);
        mission.state='idle'; mission.cdUntil=performance.now()+40000;
        missionZoneMesh.visible=false;
        if(mission.car.beacon) mission.car.beacon.visible=false;
      }
    }
    if(mission.state==='goto'){ mission.blip.x=mission.car.g.position.x; mission.blip.z=mission.car.g.position.z; }
    else if(mission.state==='deliver'){ mission.blip.x=233; mission.blip.z=200; }
  }

  // цель сюжета — маленькая строка в углу (фидбек: большая плашка по центру мешала);
  // в #prompt остаются только контекстные действия (бармен/гонка)
  const objTxt=storyObjective();
  if(objTxt!==objKey){ objKey=objTxt;
    objEl.style.display=objTxt?'block':'none';
    if(objTxt) objEl.textContent=objTxt;
  }
  // контекстная подсказка: бармен / старт уличных гонок (DOM только при смене состояния)
  const mNear=!mission.open&&!driving&&Math.abs(ps.x-missionSpot.x)<2.6&&Math.abs(ps.z-missionSpot.z)<2.8&&ps.y<PLAT_H+2;
  let pTxt='';
  if(mNear) pTxt=performance.now()<mission.cdUntil?'БАРМЕН: «ПОКА ЗАБУДЬ — ШУХЕР НЕ УЛЁГСЯ»':'E — ПОГОВОРИТЬ С БАРМЕНОМ';
  else if(race.state==='idle'&&raceNear(ps.x,ps.z)&&ps.y<PLAT_H+2){
    if(performance.now()<race.cdUntil) pTxt='СТАРТЕР: «УЖЕ ВЫТИРАЮ ТРАССУ»';
    else if(money<RACE.BET) pTxt='СТРИТ-РЕЙСИНГ: СТАВКА $'+RACE.BET+' — НЕ ХВАТАЕТ ДЕНЕГ';
    else pTxt=driving?'E — НАЧАТЬ СТРИТ-ГОНКУ (ТЫ В МАШИНЕ)':'E — СТРИТ-РЕЙСИНГ: СТАВКА $100 · 1-Е МЕСТО $600';
  }
  if(pTxt!==promptKey){ promptKey=pTxt;
    promptEl.style.display=pTxt?'block':'none';
    if(pTxt) promptEl.textContent=pTxt;
  }

  // HUD кузова (фидбек «дым неочевидный»): пока едешь — видно, насколько тачка
  // убита, ЗАДОЛГО до взрыва. DOM трогаем только при смене состояния
  (function(){
    const fire=driving&&driving.fireT!==undefined;
    const show=driving&&!driving.dead&&(fire||(driving.carHp!==undefined&&driving.carHp<60));
    const key=show?(fire?'F':(driving.carHp<22?'W':'D'))+Math.round(driving.carHp||0):'off';
    if(key===carhudKey) return; carhudKey=key;
    const el=document.getElementById('carhud');
    if(!show){ el.style.display='none'; return; }
    const hpv=Math.max(0,Math.round(driving.carHp||0));
    el.style.display='block';
    el.className=(fire||hpv<22)?'fire':'warn';
    document.getElementById('carfill').style.width=hpv+'%';
    document.getElementById('carlbl').textContent=fire?'ПОЖАР — ВАЛИ ИЗ ТАЧКИ!':(hpv<22?'ДВИГАТЕЛЬ ДЫМИТ — БРОСАЙ ТАЧКУ':'КУЗОВ: '+hpv+'%');
  })();

  // зверушки: крысы у помоек и коты (фидбек «немножко зверушек»)
  updateCritters(dt,now);
  updateWild(dt,now);   // шаг 4c: лесные звери — олени (стада) и кабаны (culling 55 м, светов нет, аллокаций в кадре нет)
  updateTumbleweeds(dt,now);   // шаг 3b: перекати-поле — ветер и отскоки от стен/машин
  updateDustDevils(dt,now);    // шаг 3b: пыльные вихри — один Points, светов нет
  updateTrain(dt,now);   // ФБ25: паровозик с двумя вагонами — приходит из-за сопок к платформе «ЮЖНАЯ»
  updateSay(dt);   // реплики над педами (п.10) + фоновая болтовня раз в 9–16 с
  SAY.amb-=dt; if(SAY.amb<=0){ SAY.amb=R(9,16); SAY.cd=0; sayNear(ps.x,ps.z,16,'amb'); }
  updatePear(dt,now);   // груша в БОКС-клубе: покачивание/мини-игра
  updateHome(dt,now);   // дом: анимация ворот гаража + авто-закрытие
  updateStGuard(dt,now);   // ФБ28: КПП станции «ЮЖНАЯ» — ворота/шлагбаум/калитка/маяк по приближению
  updateStarhaven(dt,now);   // ФБ31: STARHAVEN — цикл взлёта/посадки шаттла, табло, радары, маячки
  updateStarhavenGate(dt,now);   // ФБ32: STARHAVEN — двери терминала + шлагбаум КПП (авто-open/E-фолбэк)

  // ДРИФТ-ОЧКИ (фидбек «5 хрень но давай»): занос копит комбо, серия кончилась —
  // деньги (>=500 очков, $ за 25 очков). Рост по боковой скорости кузова |vl|.
  if(driving&&!driving.dead&&Math.abs(driving.vl||0)>2.6&&Math.abs(carSpeed)>7){
    DRIFT.score+=Math.abs(driving.vl)*dt*55; DRIFT.t=1.5;
  } else if(DRIFT.score>0){ DRIFT.t-=dt;
    if(DRIFT.t<=0){
      if(DRIFT.score>=300){ const pay=Math.round(DRIFT.score/20); money+=pay; updateMoneyHUD(); showMsg('ДРИФТ +$'+pay,2); }   // порог 300: типовой занос 2-3 с как раз платит
      DRIFT.score=0;
    }
  }
  (function(){ const s2=DRIFT.t>0?('ДРИФТ '+Math.round(DRIFT.score)):'';
    if(s2!==DRIFT.key){ DRIFT.key=s2; const de=document.getElementById('drifthud');
      de.textContent=s2; de.style.opacity=s2?0.92:0; } })();

  // minimap dynamic — рисуем ~20 раз/с; M открывает БОЛЬШУЮ карту с паузой (BMAP, 11_ui_input)
  if(now-mmNext>=45){ mmNext=now+45;
  updateStoryBeacon();   // столб цели в мире (тик 45 мс; жил внутри блока карты до рефакторинга)
  for(const gh of GANG_HOMES){   // первый подход к двору — предупреждение (раз на двор)
    if(gh.seen) continue;
    const gdx=ps.x-gh.x, gdz=ps.z-gh.z;
    if(gdx*gdx+gdz*gdz<900){ gh.seen=true; { let gp=null,gd=900; for(const m of gh.members){ if(!m||m.down>0) continue; const mdx=m.g.position.x-ps.x, mdz=m.g.position.z-ps.z, mdd=mdx*mdx+mdz*mdz; if(mdd<gd){gd=mdd; gp=m;} } if(gp) say(gp,CH(SAY_LINES.gang)); } showMsg('ВО ДВОРЕ БАНДА — ПРИБЛИЗИШЬСЯ, НАПАДУТ',3); }
  }
  navUpdate();   // навигатор: пересчёт маршрута тем же тиком, что и миникарта
  drawMapDynamic(mtx,MM,base,ps.x,ps.z,52,false);   // угловая: КРУПНЫЙ масштаб (радиус 52 м, было 80)
  }
  shadowTick++; renderer.shadowMap.needsUpdate=((sunCastNow&&sunCastChanged)||(shadowTick%shEvery===0));
  touchFrame();   // кластер-подсказка (виден и на ПК) + тач-режимы: DOM — только при смене
  // фото-режим: орбита (стрелки/FOV) и камера поверх всей остальной логики
  if(PHOTO.on){
    if(keys['ArrowLeft']) PHOTO.ang+=2.2*dt;
    if(keys['ArrowRight']) PHOTO.ang-=2.2*dt;
    if(keys['ArrowUp']) PHOTO.h=CL(PHOTO.h+4*dt,0.6,16);
    if(keys['ArrowDown']) PHOTO.h=CL(PHOTO.h-4*dt,0.6,16);
    if(keys['Minus']) PHOTO.fov=CL(PHOTO.fov-60*dt,20,100);
    if(keys['Equal']) PHOTO.fov=CL(PHOTO.fov+60*dt,20,100);
    const pt=driving?driving.g.position:player.g.position;
    camera.position.set(pt.x+Math.sin(PHOTO.ang)*PHOTO.dist, pt.y+1.2+PHOTO.h*0.5, pt.z+Math.cos(PHOTO.ang)*PHOTO.dist);
    camera.lookAt(pt.x,pt.y+1.1,pt.z);
    camera.fov=PHOTO.fov; camera.updateProjectionMatrix();
  }
  // ФБ53d (откат ФБ53b P1 — фризы «два раза в сутки: 17:05-17:10 и утром»): visible-гейт
  // делал число светов сессионно-переменным, и каждая новая комбинация (лампы на закате,
  // clubLights при подходе к клубу, gunFlash на первом выстреле, кадр передачи sun/moon с
  // НУЛЁМ directional) была волной рекомпиляции ВСЕХ материалов (проба temp/probe_fb53d_lags:
  // renderer.info.programs +30/+53/+3 на переходах; на GPU пользователя волна = дикий фриз).
  // До ФБ53b число светов было постоянным всю сессию — ноль рекомпиляций после загрузки.
  // Света снова ВСЕГДА visible; intensity=0 не входит в ключ программы, но входит в
  // посимвольный цикл пикселя — цена постоянная и малая, вместо фризов. гейт lampAllLights
  // (режим L) выше по кадру НЕ тронут: он редкий и конфигурация кэшируется на первом проходе.
  flushParkedMeshes();
  renderFrame(glE);   // единый вывод кадра: ночью/в сумерках — со свечением (BLOOM), днём — напрямую
  if(!WARM.on){ const wk=performance.now()-now; fWkE=fWkE?fWkE*0.9+wk*0.1:wk; requestAnimationFrame(frame); }   // ФБ67: EMA работы кадра (CPU-bound гейт) + ФБ48-3: в прогреве кадрами рулит warmStep (двойной цикл запрещён)
}
// ============================================================
// ДИНАМИЧЕСКИЙ СЛОЙ КАРТЫ — общий для угловой миникарты и большой карты (M):
// кроп статичной базы + машины/педы/копы/метки заданий. Зовут из frame() и
// bmapFrame() (11_ui_input). k=size/210 масштабирует маркеры и шрифты.
// ============================================================
function drawMapDynamic(g,size,src,cxm,czm,mapR,labels){
  const m2=size/2, k=size/MM, ps=playerState, yaw=ps.yaw, now=performance.now();
  g.clearRect(0,0,size,size);
  // фидбек «карта не круглая, а квадратная — и края отрезает»: угловая остаётся
  // радаром-кругом, БОЛЬШАЯ (labels) — полный квадрат 13×13 без клипа. Кроп считаем
  // в шкале ИСТОЧНИКА: раньше брался глобальный SC (шкала 210-канвы) по bbase 880 —
  // большая карта показывала центр города 4-кратным зумом, больница/дача/кольцо
  // оставались за кадром («больницу на карте не вижу»).
  const ss=src.width/((MAPX-MINX)+4), sM2=src.width/2;   // Задание Б: база карт по MAPX
  if(!labels){ g.save(); g.beginPath(); g.arc(m2,m2,m2-1,0,7); g.clip(); }
  g.fillStyle='#0b0f14'; g.fillRect(0,0,size,size);
  const scl=m2/mapR, sw=2*mapR*ss;
  g.drawImage(src,(cxm-mapR-(MINX+MAPX)/2)*ss+sM2,(czm-mapR-(MINZ+MAXZ)/2)*ss+sM2,sw,sw,0,0,size,size);   // Задание Б: MAPX
  const Wv=(v)=>(v-cxm)*scl+m2, Zv=(v)=>(v-czm)*scl+m2;
  // view cone
  const pxp=Wv(ps.x), pyp=Zv(ps.z);
  const cAng=Math.atan2(Math.cos(yaw),Math.sin(yaw)); // canvas-space heading (x right, z down)
  g.fillStyle='rgba(255,255,255,.13)';
  g.beginPath(); g.moveTo(pxp,pyp);
  g.arc(pxp,pyp,16*k,cAng-0.7,cAng+0.7); g.closePath(); g.fill();
  // Машины/педы/копы: каждый fillRect — это отдельный вызов в 2D-канвас, 2600 штук
  // давали самый дорогой кадр. Собираем все точки в один путь и заливаем один раз;
  // заодно отрезаем тех, кто попал за круг миникарты (на большой карте — не режем:
  // там квадрат всего города, углы обязаны жить).
  const rmax=labels?1e9:(m2-1.5*k)*(m2-1.5*k);
  g.fillStyle='rgba(240,240,255,.8)'; g.beginPath();
  for(const c of cars){ if(c.dead||raceHideCar(c)) continue;
    // AUDIT: выбитая (knockT>0), погоняющая (copPursuit: line=-999) и псевдо-тачка без
    // полосовой модели (t undefined — выбитая парковка) уехали от модели c.t/c.line —
    // точка висела в старом месте или улетала за карту; рисуем их по фактической позиции
    const noLane=c.knockT>0||c.copPursuit||c.t===undefined;
    const wx=noLane?c.g.position.x:(c.horiz?c.t:c.line), wz=noLane?c.g.position.z:(c.horiz?c.line:c.t);
    const gx=Wv(wx)-m2, gz=Zv(wz)-m2;
    if(gx*gx+gz*gz>rmax) continue; g.rect(gx+m2-1.2*k, gz+m2-1.2*k, 2.4*k,2.4*k); }
  g.fill();
  g.fillStyle='rgba(150,180,150,.6)'; g.beginPath();
  for(const p of peds){
    if(p.cop || p.seated || p.px===undefined) continue;
    const gx=Wv(p.px)-m2, gz=Zv(p.pz)-m2;
    if(gx*gx+gz*gz>rmax) continue; g.rect(gx+m2-0.8*k, gz+m2-0.8*k, 1.6*k,1.6*k);
  }
  g.fill();
  g.fillStyle='rgba(80,140,255,.9)'; g.beginPath();
  for(const p of peds){
    if(!p.cop || p.down>0) continue;
    const gx=Wv(p.g.position.x)-m2, gz=Zv(p.g.position.z)-m2;
    if(gx*gx+gz*gz>rmax) continue; g.rect(gx+m2-1*k, gz+m2-1*k, 2*k,2*k);
  }
  g.fill();
  // helicopters
  g.fillStyle='rgba(46,204,113,.95)';
  g.fillRect(Wv(officeHeli.g.position.x)-1.5*k, Zv(officeHeli.g.position.z)-1.5*k, 3*k,3*k);   // маркеры масштабируются k (как машины/педы/метки): на карте 880px (k≈4.19) 3-4px точка без масштаба не читалась
  if(policeHeli){ g.fillStyle='rgba(70,100,255,.95)';
    g.fillRect(Wv(policeHeli.g.position.x)-1.5*k, Zv(policeHeli.g.position.z)-1.5*k, 3*k,3*k); }
  // СВОЯ ТАЧКА (ФБ15-9): последняя, из которой вышли. В пределах карты — белый «бампер»
  // с оранжевым кантом по курсу машины; за пределами миникарты — стрелка на краю круга.
  const OWN=(HOME.car&&!HOME.car.dead)?HOME.car:MYCAR;   // своя = тачка, побывавшая в боксе дома (HOME.car), иначе последняя, из которой вышли
  if(OWN&&OWN!==driving){
    const mx=Wv(OWN.g.position.x), mz=Zv(OWN.g.position.z), gx=mx-m2, gz=mz-m2, rim=m2-5*k;
    const hd=Math.atan2(Math.cos(OWN.yv||0),Math.sin(OWN.yv||0));   // canvas: x→мир x, y→мир z
    if(gx*gx+gz*gz<=rim*rim){
      const k2=Math.min(k,2.4), wdt=8*k2, hgt=4.6*k2, ol=1.3*k2;
      g.save(); g.translate(Math.round(mx),Math.round(mz)); g.rotate(hd);
      g.fillStyle='#ff6b35'; g.fillRect(-wdt/2-ol,-hgt/2-ol,wdt+2*ol,hgt+2*ol);
      g.fillStyle='#ffffff'; g.fillRect(-wdt/2,-hgt/2,wdt,hgt);
      g.fillStyle='#ff6b35'; g.fillRect(wdt*0.12,-hgt*0.3,wdt*0.22,hgt*0.6);   // «стекло» — куда смотрит машина
      g.restore();
      if(labels){ const dd=Math.hypot(OWN.g.position.x-ps.x,OWN.g.position.z-ps.z);
        g.font='700 13px Arial'; g.textAlign='left'; g.fillStyle='#ffd9c2'; g.fillText('ТАЧКА · '+Math.round(dd)+' М',mx+4*k,mz-4*k); }   // фидбек: подписи НЕ масштабируются k — на 880px карте 9-11*k давали 38-46px
    } else if(!labels){
      const l=Math.hypot(gx,gz)||1, ax=m2+gx/l*(m2-6*k), az=m2+gz/l*(m2-6*k);
      g.save(); g.translate(ax,az); g.rotate(Math.atan2(gz,gx));
      g.fillStyle='#ff6b35'; g.beginPath(); g.moveTo(7*k,0); g.lineTo(-4.5*k,5*k); g.lineTo(-4.5*k,-5*k); g.closePath(); g.fill();
      g.fillStyle='#ffffff'; g.beginPath(); g.moveTo(4.2*k,0); g.lineTo(-2*k,2.6*k); g.lineTo(-2*k,-2.6*k); g.closePath(); g.fill();
      g.restore();
    }
  }
  // метка миссии: тачка / зона сдачи
  if(mission.state!=='idle'&&mission.blip){
    g.globalAlpha=Math.sin(now*0.008)>0?1:0.4;
    g.fillStyle='#ffd24a';
    g.beginPath(); g.arc(Wv(mission.blip.x),Zv(mission.blip.z),3.4*k,0,7); g.fill();
    g.globalAlpha=1;
  }
  // метка курьерского заказа: точка доставки пульсирует, стойка пикапа — квадрат
  if(CRUN.active&&CRUN.drop){
    g.globalAlpha=Math.sin(now*0.008)>0?1:0.4;
    g.fillStyle='#2fd8c8';
    g.beginPath(); g.arc(Wv(CRUN.drop.x),Zv(CRUN.drop.z),3.4*k,0,7); g.fill();
    g.globalAlpha=1;
  } else if(crunNearPick()){
    g.fillStyle='#2fd8c8';
    g.fillRect(Wv(CRUN.pick.x)-2*k,Zv(CRUN.pick.z)-2*k,4*k,4*k);
  }
  // тайники на крышах: тусклые янтарные точки после первой зачистки двора
  if(STASH.hinted){
    g.fillStyle='#ffb24a';
    for(const st of stashes){ if(!st.opened){ g.globalAlpha=0.55; g.fillRect(Wv(st.x)-1.5*k,Zv(st.z)-1.5*k,3*k,3*k); } }
    g.globalAlpha=1;
  }
  // такси: точка высадки пульсирует, стойка — янтарный квадрат
  if(TAXI.state==='ride'&&TAXI.drop){
    g.globalAlpha=Math.sin(now*0.008)>0?1:0.4;
    g.fillStyle='#ffb24a';
    g.beginPath(); g.arc(Wv(TAXI.drop.x),Zv(TAXI.drop.z),3.4*k,0,7); g.fill();
    g.globalAlpha=1;
  } else if(TAXI.state==='idle'&&TAXI.cd<=0&&!STORY.on){
    g.fillStyle='#ffb24a';
    g.fillRect(Wv(TAXI_STAND.x)-2*k,Zv(TAXI_STAND.z)-2*k,4*k,4*k);
  }
  // Гонка: контур трассы (кольцо старт→B→C→D→A→старт), следующий чекпоинт
  // пульсирует, соперники — красные точки. Контур нужен чтобы «где я на кольце»
  // читалось с первого взгляда, а не только мигающая точка следующей цели.
  if(raceActive()){
    const pts=[[RACE.start.x,RACE.start.z]].concat(RACE.cps).concat([[RACE.start.x,RACE.start.z]]);
    g.strokeStyle='rgba(47,216,200,.8)'; g.lineWidth=2*k; g.beginPath();
    g.moveTo(Wv(pts[0][0]),Zv(pts[0][1]));
    for(let i=1;i<pts.length;i++) g.lineTo(Wv(pts[i][0]),Zv(pts[i][1]));
    g.stroke();
    const tgt=race.cp<4?RACE.cps[race.cp]:RACE.start;
    g.globalAlpha=Math.sin(now*0.008)>0?1:0.4;
    g.fillStyle='#3dffb0';
    g.beginPath(); g.arc(Wv(tgt[0]),Zv(tgt[1]),3.4*k,0,7); g.fill();
    g.globalAlpha=1;
    g.fillStyle='rgba(255,90,90,.95)'; g.beginPath();
    for(const r of race.rivals){ if(!r.g.visible) continue;
      const gx=Wv(r.g.position.x), gz=Zv(r.g.position.z);
      g.rect(gx-1.5*k,gz-1.5*k,3*k,3*k); }
    g.fill();
  } else if(race.state==='idle'){
    // Планшет старта виден на карте всегда — но ТИХО (фидбек «слишком много
    // внимания к себе привлекает»): статичная точка без пульсации, подпись только
    // на большой карте и приглушённая. Во время гонки контур/чекпоинты как были.
    const dim=performance.now()<race.cdUntil?0.2:0.5;
    g.globalAlpha=dim; g.fillStyle='#39c8ff';
    g.beginPath(); g.arc(Wv(RACE.start.x),Zv(RACE.start.z),2.2*k,0,7); g.fill();
    if(labels){ g.font='700 13px Arial'; g.textAlign='center'; g.fillStyle='#7fb4d8';
      g.globalAlpha=dim*0.9; g.fillText('STREET RACE',Wv(RACE.start.x),Zv(RACE.start.z)-5*k); }
    g.globalAlpha=1;
  }
  // сюжетная точка: серебристо-голубой лупящийся ромб (цвет «голоса в голове»).
  // Ромб, а не точка — не спутать с жёлтой миссией, зелёным чекпоинтом и синим старом гонки.
  // За кругом миникарты просто обрежется клипом: где цель — видно, если она в кадре
  if(!STORY.finished){   // ромб с самого старта: где начинается сюжет
    const mk=storyObjectivePos();
    if(mk){
      const mx=Wv(mk.x), mz=Zv(mk.z), pr=(4.2+1.7*Math.sin(now*0.008))*k;
      window.__storyMkDraws=(window.__storyMkDraws||0)+1;   // дебаг-счётчик (F3-стиль)
      g.globalAlpha=Math.sin(now*0.008)>0?0.95:0.5;
      g.strokeStyle='#bff1ff'; g.lineWidth=2*k;
      g.beginPath(); g.moveTo(mx,mz-pr); g.lineTo(mx+pr,mz); g.lineTo(mx,mz+pr); g.lineTo(mx-pr,mz);
      g.closePath(); g.stroke();
      g.fillStyle='#bff1ff'; g.beginPath(); g.arc(mx,mz,1.7*k,0,7); g.fill();
      g.globalAlpha=1;
    }
  }
  // маяк цели и предупреждение дворов — только в frame-тике (аудит: дубль здесь срабатывал
  // дважды за тик, а с большой карты — на паузе мира)
  // дворы банд: тусклые красные точки — предупреждение, а не маркер цели
  g.fillStyle='#ff5a5a'; g.globalAlpha=0.55;
  for(const gh of GANG_HOMES){ if(gh.cleared) continue;   // зачищенный двор гаснет с миникарты
    g.beginPath(); g.arc(Wv(gh.x),Zv(gh.z),2*k,0,7); g.fill(); }
  g.globalAlpha=1;
  // СТО у магазина: зелёная точка — куда ехать за кузовом и неоном
  g.fillStyle='#39ff70'; g.globalAlpha=0.7;
  g.beginPath(); g.arc(Wv(183.5),Zv(184),2.2*k,0,7); g.fill(); g.globalAlpha=1;
  if(HOME.owned){   // свой дом: белая точка + подпись на большой карте
    g.fillStyle='#eef1f4'; g.fillRect(Wv(18)-2.2*k,Zv(384)-2.2*k,4.4*k,4.4*k);
    if(labels){ g.font='700 13px Arial'; g.textAlign='center'; g.fillStyle='#dfe6ec';
      g.globalAlpha=0.8; g.fillText('ДОМ',Wv(18),Zv(384)-5*k); g.globalAlpha=1; }
  }
  // ОРИЕНТИРЫ СЮЖЕТА (п.39): офис Mindbox (циан в цвет маяка цели #7fe0ff) и плита
  // Arasaka (красный) — подписи только на большой карте (паттерн STREET RACE/ДОМ).
  // Базы под подписями красит paintMapBase (патчер «Карты и интерфейс» в 11).
  if(labels){
    g.font='700 13px Arial'; g.textAlign='center'; g.globalAlpha=0.85;
    g.fillStyle='#7fe0ff'; g.fillText('MINDBOX',Wv(234),Zv(219.5)-4*k);
    if(!arasaka.dead){ g.fillStyle='#ff4a52'; g.fillText('ARASAKA',Wv(339.8),Zv(221.4)-4*k); }
    g.globalAlpha=1;
  }
  // СЛУЧАЙНЫЕ СОБЫТИЯ (п.8): пульсирующее кольцо-метка + подпись на большой карте
  if(EVENTS.kind&&EVENTS.mk){
    const ex=Wv(EVENTS.mk.x), ez=Zv(EVENTS.mk.z);
    g.strokeStyle=EV_COL[EVENTS.kind]; g.lineWidth=2*k; g.beginPath(); g.arc(ex,ez,(5.5+1.6*Math.sin(now*0.01))*k,0,7); g.stroke();
    if(labels){ g.font='700 13px Arial'; g.textAlign='center'; g.fillStyle=EV_COL[EVENTS.kind];
      g.fillText(EVENTS.kind==='van'?'ИНКАССАТОР':(EVENTS.kind==='shoot'?'ПЕРЕСТРЕЛКА':'ПЬЯНЫЙ ЗА РУЛЁМ'),ex,ez-9*k); }
  }
  // НАВИГАТОР (п.6): маршрут по дорогам + метка; на миникарте метка за кругом — стрелка на краю
  if(NAV.wp){
    g.strokeStyle='#e6b3ff'; g.lineWidth=Math.max(2,3*k); g.lineJoin='round'; g.lineCap='round';
    g.setLineDash(labels?[]:[5*k,4*k]);
    g.beginPath(); const np=NAV.pts;
    for(let i=0;i<np.length;i+=2){ if(i===0) g.moveTo(Wv(np[i]),Zv(np[i+1])); else g.lineTo(Wv(np[i]),Zv(np[i+1])); }
    g.stroke(); g.setLineDash([]);
    const wx=Wv(NAV.wp.x), wz=Zv(NAV.wp.z), pr=(4.6+1.4*Math.sin(now*0.008))*k;
    g.strokeStyle='#e6b3ff'; g.lineWidth=2*k; g.beginPath(); g.arc(wx,wz,pr,0,7); g.stroke();
    g.fillStyle='#e6b3ff'; g.beginPath(); g.arc(wx,wz,2*k,0,7); g.fill();
    if(labels){ g.font='700 13px Arial'; g.textAlign='center'; g.fillStyle='#e6b3ff'; g.fillText('МЕТКА · '+Math.round(NAV.dist)+' М',wx,wz-8*k); }
    else if(NAV.far){ const ex=m2+NAV.nx*(m2-9*k), ez=m2+NAV.nz*(m2-9*k), a=Math.atan2(NAV.nz,NAV.nx);
      g.beginPath(); g.moveTo(ex+Math.cos(a)*6.5*k,ez+Math.sin(a)*6.5*k);
      g.lineTo(ex+Math.cos(a+2.5)*5*k,ez+Math.sin(a+2.5)*5*k); g.lineTo(ex+Math.cos(a-2.5)*5*k,ez+Math.sin(a-2.5)*5*k); g.closePath(); g.fill(); }
  }
  // player marker
  g.fillStyle='#ffd94a';
  const fxp=Math.sin(yaw), fyp=Math.cos(yaw);
  g.beginPath();
  g.moveTo(pxp+fxp*6*k, pyp+fyp*6*k);
  g.lineTo(pxp-fyp*4.2*k-fxp*2.6*k, pyp+fxp*4.2*k-fyp*2.6*k);
  g.lineTo(pxp+fyp*4.2*k-fxp*2.6*k, pyp-fxp*4.2*k-fyp*2.6*k);
  g.closePath(); g.fill();
  g.strokeStyle='rgba(0,0,0,.5)'; g.stroke();
  if(labels){   // квадрату большой карты — рамка вместо круга-клипа
    g.strokeStyle='rgba(170,185,200,.4)'; g.lineWidth=2; g.strokeRect(1,1,size-2,size-2);
  } else g.restore();
}


// хук ошибок window.__errs — в самом начале js/01_core.js (первым файлом):
// падение при загрузке любого файла должно попадать в канал тестов

// --- загрузка сохранения: сработала, если Ctrl+L перезагрузил страницу с флагом.
//     Мир уже собран целиком (башни/педы/машины/дворы банд) — применяем только
//     состояние игрока и вызываем спавнеры сюжетного состояния ---
(function applySave(){
  let wantLoad=false;
  try{ if(localStorage.getItem('neongrid_load')==='1'){ localStorage.removeItem('neongrid_load'); wantLoad=true; } }catch(err){}
  if(!wantLoad) return;
  let d=null;
  try{ d=JSON.parse(localStorage.getItem('neongrid_save')||'null'); }catch(err){}
  if(!d||d.v!==1){ showMsg('СОХРАНЕНИЕ ПОВРЕЖДЕНО',3); return; }
  if(typeof d.hp!=='number'||!isFinite(d.hp)||d.hp<=0){ showMsg('СОХРАНЕНИЕ ПОВРЕЖДЕНО: НОЛЬ HP',3); return; }
  money=d.money; hp=d.hp;
  pedKills=d.pedKills||0; copKills=d.copKills||0; wantedTimer=d.wantedTimer||0;
  copCarHits=d.copCarHits||0;   // ФБ51C: розыск за обстрел коп-машины переживает Ctrl+S/Ctrl+L (замысел «как убийство копа» — тот через copKills грузился)
  window.__reflPending=(typeof d.refl==='number')?d.refl:-1;   // ФБ87: сейв применяется до загрузки 16_refl — уровень подождёт в __reflPending
  window.__ultraPending=(typeof d.ultra==='number')?d.ultra:-1;   // ФБ97: ULTRA из сейва подождёт в __ultraPending (потребляет 16_refl)
  (d.owned||[]).forEach((o,i)=>{ if(WEAPONS[i]) WEAPONS[i].owned=!!o; });
  if(typeof d.grenades==='number') WEAPONS[6].ammo=d.grenades;   // счётчик гранат — в сейве (п.7)
  selectWeapon(WEAPONS[d.curWeapon]&&WEAPONS[d.curWeapon].owned?d.curWeapon:0);
  if(d.garage&&d.garage.pinned){   // гараж: покраска/неон/нитро возвращаются на шоу-кар или купе
    garage.pinned=true; garage.paint=d.garage.paint; garage.glow=d.garage.glow; garage.nitro=!!d.garage.nitro;
    garage.coupe=!!d.garage.coupe;
    const gc=garage.coupe?makeCoupeCar():showCar;   // пин был на купе — купе встаёт в бокс СТО
    if(garage.paint!==null) paintCar(gc,garage.paint);
    if(garage.glow>=0) stoGlowApply(gc,garage.glow);
    gc.nitro=garage.nitro;
  }
  if(d.home){   // дом: владение + своя тачка (свежий седан в боксе + спек)
    HOME.owned=!!d.home.owned; homeOwnedVisual();
    if(d.home.car){
      let hc;   // свой байк возвращается байком (аудит: restore всегда делал седан)
      if(d.home.car.bike){ hc=makeBike(HOME.gx,HOME.gz,Math.PI/2,3); }
      else{
        // AUDIT-MP-21: идентичность своей тачки — раньше ЛЮБОЙ авто в домашнем гараже
        // после Ctrl+L становилось СЛУЧАЙНЫМ трафиком (makeMovingCar: 22% truck/14% taxi):
        // купе СТО за $6500 превращалось в случайную машину. Сейв теперь вёз sport/truck:
        // купе воссоздаётся купе, крупная тачка — truck/van-семейством (остальное — как прежде).
        if(d.home.car.sport) hc=makeCoupeCar();   // купе пушится в cars сам и регистрирует тег (carIdxRegister)
        else{ makeMovingCar(d.home.car.truck?true:undefined); hc=cars[cars.length-1]; }   // makeMovingCar пушит в cars без return
        hc.player=true; hc.spd=0; hc.spd0=8;
        hc.g.position.set(HOME.gx,0,HOME.gz); hc.g.rotation.set(0,Math.PI/2,0); hc.yv=Math.PI/2;
        hc.horiz=false; hc.line=HOME.gx; hc.t=HOME.gz; hc.dirIdx=1; hc.lane=0;
        if(hc.drv) hc.drv.visible=false;   // своя тачка стоит без водителя
      }
      hc.g.userData.carIdx=cars.length-1;
      if(d.home.car.paint) paintCar(hc,d.home.car.paint);
      if(d.home.car.glow>=0) stoGlowApply(hc,d.home.car.glow);
      hc.nitro=!!d.home.car.nitro;
      HOME.car=hc;
    }
  }
  // AUDIT-MP-21: вскрытые тайники — сейв вёз stash-массив 0/1; раньше открытость жила
  // только в сессии, и после Ctrl+L тайники СНОВА давали деньги (мир при загрузке свежий:
  // stashBuild пересоздаёт все ящики с opened=false). Визуал и счётчик восстанавливаются.
  if(Array.isArray(d.stash)) for(let si=0;si<stashes.length&&si<d.stash.length;si++){
    const stsh=stashes[si]; if(!d.stash[si]||stsh.opened) continue;
    stsh.opened=true; STASH.got++; stsh.crate.visible=false; stsh.spr.visible=false;
  }
  playerState.x=d.x; playerState.y=d.y; playerState.z=d.z; playerState.yaw=d.yaw;
  if(typeof d.pitch==='number') playerState.pitch=CL(d.pitch,-1.42,1.35);   // №32: pitch едет в сейве — обзор возвращается сохранённым, а не дефолтом 0.16 (кламп как в mousemove)
  playerState.vy=0; playerState.spd=0;
  // Фаза суток сохранена независимо от performance-источника старого документа.
  // Старые сейвы без dayT читаем по startT как прежде; у новых raw startT не участвует.
  const restoreNow=performance.now();
  if(typeof d.dayT==='number'&&isFinite(d.dayT)){
    const phase=((d.dayT%1)+1)%1;
    startTime=restoreNow-phase*DAY_SECONDS*1000;
  }else if(typeof d.startT==='number'&&isFinite(d.startT)) startTime=d.startT;
  else startTime=restoreNow;
  prevT=restoreNow;   // первый кадр после reload не получает чужой dt/rawDt
  if(d.rain&&!RAIN.on) rainToggle(); else if(!d.rain&&RAIN.on) rainToggle();
  if(typeof d.nshadow==='number') window.NIGHTSHADOW.on=!!d.nshadow;   // ФБ122: «ночные тени» из сейва
  if(d.story){
    const st=d.story, s0=st.state;
    if(st.finished||s0==='boom'||s0==='epilogue'||s0==='done'){
      STORY.finished=true; STORY.on=false; STORY.timeOn=false; STORY.state='done';
    } else {
      STORY.on=true; STORY.timeOn=st.timeOn!==false;
      STORY.state=s0; STORY.stateT=0;
      STORY.t=st.t; STORY.rate=st.rate||0;
      STORY.pass=!!st.pass; STORY.det=!!st.det; STORY.detDropped=!!st.detDropped;
      STORY.fuse=st.fuse||0;
      STORY.brief=st.brief||'';   // endTalk маршрутизирует по brief — спекся, но не восстанавливался (аудит-3)
      // сущности состояния: спавнеры заново (мир свежий — дублей нет)
      if(s0==='ch1') spawnCassette();
      else if(s0==='ch3'){
        if(st.caseDrop&&isFinite(st.caseDrop.x)&&isFinite(st.caseDrop.z)) spawnCaseDrop(st.caseDrop.x,st.caseDrop.z);
        else spawnCourier();
      }
      else if(s0==='assault'){ spawnLobbyGuards();
        if(st.adamDead&&ADAM){ ADAM.dead=true; scene.remove(ADAM.g); }   // №10: добитый Адам остаётся мёртвым, тело снято со сцены ( adamFinisher 12_story:688-695; зеркало сброса storyDebug 12_story:532-538)
        if(!STORY.det) johnnyHoloShow(327.8,PLAT_H,234.2,-Math.PI/2); }   // снова встречает у входа
      else if(s0==='fuse'){ if(STORY.fuse>0){ fuseMeshSpawn(); johnnyHoloShow(339.4,ARS.MB+0.15,232.6,Math.atan2(playerState.x-339.4,playerState.z-232.6)); } }   // зарядное у ядра: без него fuse шёл бы «незримо» (аудит-3)
      else if(s0==='sunset'||s0==='roof'||s0==='talk'||s0==='talkb'||s0==='moon'){
        buildJohnny();
        if(s0==='talk'||s0==='talkb') STORY.state='roof';   // диалог не восстанавливаем — поговорить можно заново
      }
      if(STORY.detDropped&&!STORY.det&&st.detPos) storyDropDet(st.detPos[0],st.detPos[1],st.detPos[2]);   // ключ, сброшенный Адамом, но не поднятый: меш терялся при загрузке — софтлок сюжета (аудит-3)
      // ch1b/ch2/ch2b — бармен ждёт, сущностей нет
    }
  }
  recomputeWanted(); if(wanted>0) wantedTimer=(d.wantedTimer>0?d.wantedTimer:WANTED_HOLD); updateWantedHUD(); updateMoneyHUD();   // №33: рекомпьют ставит WANTED_HOLD — восстанавливаем сохранённые секунды розыска
  camPos.set(playerState.x,playerState.y+1.6,playerState.z);
  camAimOn=false;
  showMsg('СОХРАНЕНИЕ ЗАГРУЖЕНО',3);
})();

// ============================================================
// FB41-3 ПРЕДНАГРЕВ ПЕРЕД ПЕРВОЙ НОЧЬЮ: фидбек «дико лагает перед первой
// ночью» — первый переход в ночь компилирует шейдеры ночного состояния
// (фонари/_envMap/звёзды/конусы). Прогреем оба состояния на старте (за баром
// загрузчика): compile() при денных настройках и при форснутых ночных, затем
// возврат. frame() не дёргаем (он сам вешает rAF — двойной цикл).
// ============================================================
// ФБ48-3 ПРОГРЕВ НА ЗАГРУЗКЕ — пункт «16/16» (фидбек «дико лагает весь первый
// день, сделай прогревы»): замер temp/probe_fps_day.py — число шейдерных программ
// растёт 150 -> 217 УЖЕ В ИГРЕ (пики на закате и ночью), а геометрии/текстуры
// дальних кварталов грузятся в GPU при первом появлении в кадре. compile() это не
// покрывает (только программы, без загрузки буферов). Теперь за экраном загрузки:
//  (1) прежний ФБ41-3 (compile день + форсированная ночь);
//  (2) ПРОКАТ СУТОК: 8 РЕАЛЬНЫХ кадров frame() со сдвинутым startTime (рассвет ->
//      день -> закат -> ночь -> предрассвет -> утро) — все состояния дня, включая
//      ночную подсветку, гоняются настоящим кодом кадра; WARM.on гасит самоподписку
//      frame() (двойной цикл запрещён) и адаптивное качество;
//  (3) ОБЗОРНЫЙ ПРОГОН: город целиком из верхней камеры в клочок 16x16 пикселей
//      (scissor) в день/закат/ночь — каждый меш рисуется хотя бы раз => все
//      геометрии/текстуры уходят в GPU, все программы компилируются ДО первого кадра.
// startTime в конце восстанавливается (прокат ровно по кругу — время суток то же),
// бюджет 9 с (потом — сразу в игру), экран загрузки гаснет по готовности.
const WARM={on:false};
function prewarmStart(){   // ФБ101: старт отложен на конец js/16 — одна волна компиляции (tilePrePatch уже отработал) и порядок бара лоадера
  const t0=performance.now(), base=startTime;
  // Прогрев симулирует сутки, но не должен менять реальную фазу перед первым
  // игровым кадром. basePhase — нормированная фаза до всех warmStep/tilePrewarm.
  const basePhase=STORY.timeOn?STORY.t:((((t0-base)/1000%DAY_SECONDS)+DAY_SECONDS)%DAY_SECONDS)/DAY_SECONDS;
  const baseStoryT=STORY.t, baseTimeOn=STORY.timeOn, baseStoryRate=STORY.rate;
  const baseStoryOn=STORY.on, baseStoryState=STORY.state;
  const lbl=document.getElementById('bootlbl'), fill=document.getElementById('bootfill');
  const bs=window.__bootSteps||17;   // №17: число ступеней — из лоадера city.html (__bootSteps=BOOT_FILES.length+1); фолбэк 17 = 16 файлов + прогрев
  const say=function(s,p){ if(window.__bootFail) return;   // ФБ87w: при ошибке лоадера ярлык не перетираем
    if(lbl) lbl.textContent=bs+'/'+bs+' · ПРОГРЕВ ГРАФИКИ · '+s; if(fill) fill.style.width=p+'%'; };
  try{
    if(renderer.compile) renderer.compile(scene,camera);
    carEnvFrame(1.0);
    for(const L of lampAllLights) if(L.intensity===0) L.intensity=0.8;
    if(window.__stars&&__stars.material) __stars.visible=true;
    if(renderer.compile) renderer.compile(scene,camera);
    for(const L of lampAllLights) if(L.intensity===0.8) L.intensity=0;
    carEnvFrame(0.0);
  }catch(e){ /* преднагрев не обязателен для игры */ }
  const ov=new THREE.PerspectiveCamera(72,16/9,1,1400);
  ov.position.set(CX,430,CZ+2); ov.lookAt(CX,0,CZ); ov.updateMatrixWorld();
  const vp=new THREE.Vector4(), sc=new THREE.Vector4();
  function overview(){   // весь город с высоты 430 м в клочок 16x16: пиксели не важны, важны draw calls
    renderer.getViewport(vp); renderer.getScissor(sc);
    const st=renderer.getScissorTest();
    renderer.setViewport(0,0,16,16); renderer.setScissor(0,0,16,16); renderer.setScissorTest(true);
    renderer.render(scene,ov);
    renderer.setScissorTest(st); renderer.setScissor(sc); renderer.setViewport(vp);
  }
  // смещения старта, мс: t = 0 / 0.2 / 0.45 / 0.517 (закат) / 0.6 (ночь) / 0.8 / 0.9 (предрассвет) / 1.0
  // ФБ101: обзор режется на 4 слайса по дальности от ov-камеры — один тик warmStep = один слайс:
  // ночной компил (~150 программ) не морозит main-thread и boot-UI одним 4-5-секундным блоком.
  const OVSLICES=4; const OVFARE=[470,520,570,1400];
  function ovSlice(s){
    renderer.getViewport(vp); renderer.getScissor(sc);
    const st=renderer.getScissorTest();
    renderer.setViewport(0,0,16,16); renderer.setScissor(0,0,16,16); renderer.setScissorTest(true);
    const f0=ov.far; ov.far=OVFARE[s]; ov.updateProjectionMatrix();
    renderer.render(scene,ov);
    ov.far=f0; ov.updateProjectionMatrix();
    renderer.setScissorTest(st); renderer.setScissor(sc); renderer.setViewport(vp);
  }
  const STAMPS=[0,12000,27000,31000,36000,48000,54000,60000];
  const OVPASS={12000:1,31000:1,36000:1};   // обзорный прогон: день / закат / ночь
  let k=0;   // ФБ101: индекс штампа; sl/sliceTick — тики слайсов обзорного прогона (на тике слайса k не движется)
  let sl=0, sliceTick=false;
  function finish(){
    // ФБ110-2b: оверлей молнии (lflashEl, mix-blend-mode:screen): первый показ слоя в холодном процессе GPU
    // стоит ~1 с остановки кадров (главный поток свободен; повторные вспышки чистые). За лоадером слой
    // полностью перекрыт экраном загрузки и отсекается композитором — показываем его на ~50 мс ПОСЛЕ
    // ухода экрана (opacity 0.02, невидим), если грозы нет. THUNDER.shown не трогаем: updateThunder сам
    // пишет стили при первой настоящей вспышке.
    setTimeout(function(){ try{ if(RAIN.on||THUNDER.shown) return; lflashEl.style.opacity='0.02'; lflashEl.style.display='block';
      setTimeout(function(){ if(!THUNDER.shown){ lflashEl.style.display='none'; lflashEl.style.opacity='0'; } },50); }catch(e110){} },800);
    // Tile-прогрев идёт ПОСЛЕ фаз суток, но ДО завершения загрузки: отдельный
    // двойной rAF из js/15 конкурировал с warmStep за GL-контекст и главный поток.
    // __bootReady уже открыт, поэтому render-gate не глушит tileFrame.
    if(typeof tilePrewarmNight==='function'&&!window.__tileWarmDone) tilePrewarmNight();
    const finishNow=performance.now();
    // warmStep менял startTime/STORY.t для симуляции суток: возвращаем исходную
    // фазу от момента finish, а не от начала прогрева — иначе загрузка «съедает» время.
    const storyChanged=STORY.on!==baseStoryOn||STORY.state!==baseStoryState||STORY.timeOn!==baseTimeOn;
    if(!storyChanged){ STORY.timeOn=baseTimeOn; STORY.t=baseStoryT; STORY.rate=baseStoryRate; }
    const finishPhase=STORY.timeOn?STORY.t:basePhase;
    startTime=finishNow-finishPhase*DAY_SECONDS*1000; prevT=finishNow;
    WARM.on=false; window.__warmDone=1; qHoldUntil=finishNow+4000;   // ФБ108-2: флаг конца лоадера — js/15 включает tile по умолчанию
    if(window.__bootDone) setTimeout(window.__bootDone,80);   // FB43: экран гаснет по готовности
    requestAnimationFrame(frame);
  }
  // ФБ71: ПОИ-позы прогрева (крыша/интерьер офиса, клуб): материалы, впервые рисуемые У ИГРОКА,
  // компилируются при загрузке, а не в полёте — проба probe_fb71_flight: +34 programs на крыше офиса,
  // +22 на клубе = «долгая задача» 3 с в DevTools юзера во время полёта на джетпаке.
  const POSES=[[234,234,33],[234,234,25],[250,180,0.2]];
  function warmStep(){
    try{
      if(k<STAMPS.length){
        const st=STAMPS[k];
        if(sl===0){
          startTime=base-st; WARM.on=true; frame(); WARM.on=false;   // один настоящий кадр этого времени суток
          if(OVPASS[st]){ sl=1; sliceTick=true; }   // ФБ101: обзор — серией тиков слайсов, не одним блоком
        } else {
          ovSlice(sl); sl++;   // ФБ101: один тик warmStep = один слайс обзорного прогона
          if(sl>=OVSLICES){ sl=0; } else sliceTick=true;
        }
        say('СУТКИ '+Math.round(st/600)+'% · '+ (k+1)+'/'+STAMPS.length, 90+Math.round((k+1)/STAMPS.length*10));
      } else if(k<STAMPS.length+POSES.length){
        const P0=POSES[k-STAMPS.length];
        const sx0=playerState.x, sy0=playerState.y, sz0=playerState.z, svy0=playerState.vy;
        playerState.x=P0[0]; playerState.y=P0[1]; playerState.z=P0[2]; playerState.vy=0;
        startTime=base; WARM.on=true; frame(); WARM.on=false;
        playerState.x=sx0; playerState.y=sy0; playerState.z=sz0; playerState.vy=svy0;
        say('ПОИ '+k+'/'+(STAMPS.length+POSES.length), 90+Math.round((k+1)/(STAMPS.length+POSES.length)*10));
      } else if(k===STAMPS.length+POSES.length){
        // ФБ71-3: FORCE-SWEEP — ОДИН обзорный кадр СО ВСЕМИ принудительно видимыми: программы
        // материалов, спрятанных игрок-дистанционными гейтами на спавне (интерьер/крыша офиса, клуб),
        // компилируются при загрузке, а не у игрока (полёт-проба: +34/+22 programs = фриз в полёте).
        // Светы НЕ трогаем: число светов = часть cacheKey программ. Камера обзорная (16x16), frame() не зовётся.
        const snap=[];
        scene.traverse(function(o){ if(o.isLight) return; snap.push([o,o.visible]); o.visible=true; });
        overview();
        for(let q=0;q<snap.length;q++) snap[q][0].visible=snap[q][1];
        say('FORCE-SWEEP', 95);
      } else if(k===STAMPS.length+POSES.length+1){
        // ФБ78-3: СТЫКИ СУТОК — два обзорных кадра с лампами и всеми объектами видимыми:
        // {20pt, без тени} (флип castShadow на стыках 17:50/6:09 экранного) и {20pt, с тенью}
        // (флип видимости пула фонарей glE 0.1 на рампах 17:09/5:30). Парс-тайм рендеры не
        // годились: машины/педы спавнятся ПОСЛЕ IIFE прегрева, и их материалы не получали
        // {20pt} (стык компилировал ровно их: +62 = 31x2, diff ключа numPointLights 7->27).
        // compile() тоже не годится: r128-compile не пушит туман — ключ fog/useFog разойдётся.
        renderer.setRenderTarget(null);
        const snap78=[];
        scene.traverse(function(o){ if(o.isLight) return; snap78.push([o,o.visible]); o.visible=true; });
        const cs78=sun.castShadow;   // ФБ78-4b: лампы НЕ трогаем — пул всегда visible (78-4), прятать после фазы нельзя: flip-блока больше нет, некому вернуть visible
        try{ sun.castShadow=false; renderer.setRenderTarget(null); overview(); }catch(e78a){ }   // ночной стык: {20pt, без тени}; null перед КАЖДЫМ обзором — чужая Linear-цель между фазами меняла outputEncoding ключа
        try{ sun.castShadow=true; renderer.setRenderTarget(null); overview(); }catch(e78b){ }    // дневной стык/закат: {20pt, с тенью}
        sun.castShadow=cs78;
        for(let q78=snap78.length-1;q78>=0;q78--) snap78[q78][0].visible=snap78[q78][1];
        lampAllVis=true;   // ФБ78-4b: пул остаётся visible — пост-фазовое прятанье ломало ночь (ptl падал до 7, стык компилировал заново)
      }
      else if(k===STAMPS.length+POSES.length+2){
        // ФБ78-8: ФАСАДЫ — ov смотрит сверху вниз (крыши), вертикальные стены с полным набором
        // PBR-карт (map+emissiveMap+normalMap+roughnessMap) впервые компилировались У ИГРОКА при
        // ходьбе (замер probe_fb78_lights: +29 physical 4-map, фриз 1.2 с на 14-й секунде).
        // 4 горизонтальных взгляда с высоты глаз, оба варианта тени (как СТЫКИ).
        renderer.setRenderTarget(null);
        const cs78b=sun.castShadow;
        renderer.getViewport(vp); renderer.getScissor(sc);
        const st78=renderer.getScissorTest();
        renderer.setViewport(0,0,16,16); renderer.setScissor(0,0,16,16); renderer.setScissorTest(true);
        const px78=playerState.x, pz78=playerState.z;
        for(let d78=0;d78<4;d78++){
          const a78=d78*Math.PI/2;
          ov.position.set(px78,2.2,pz78);
          ov.lookAt(px78+Math.sin(a78)*30, 2.2, pz78+Math.cos(a78)*30);
          ov.updateMatrixWorld();
          try{ sun.castShadow=false; renderer.render(scene,ov); }catch(e78c){}
          try{ sun.castShadow=true; renderer.render(scene,ov); }catch(e78d){}
        }
        sun.castShadow=cs78b;
        ov.position.set(CX,430,CZ+2); ov.lookAt(CX,0,CZ); ov.updateMatrixWorld();
        renderer.setScissorTest(st78); renderer.setScissor(sc); renderer.setViewport(vp);
        say('ФАСАДЫ', 97);
      }
      else if(k===STAMPS.length+POSES.length+3){
        // ФБ101: РЕЖИМЫ — латентные компилы пользовательских режимов уходят в boot (экран под
        // лоадером): дождевые линии (LineBasic additive, ленивый buildRain на первом R) и клоны
        // отражений (toneMapped=false) компилируются здесь, а не при первом нажатии R/Y.
        if(!RAIN.pts) buildRain();
        RAIN.pts.visible=true;
        renderer.setRenderTarget(null); overview();
        RAIN.pts.visible=false;   // RAIN.on=false — первый R лишь включит visible (звук — жест)
        // ФБ110-2: цель компиляции — САМ КУБ (Linear-выход): compile() с null-целью (экран, sRGB) собирал
        // НЕ ТЕ варианты программ (ключ содержит outputEncoding), и первое включение отражений в игре
        // пересобирало их (0.8-6 с, temp/probe_fb110_rain2.py). Уровень прогрева = сохранённый, если это
        // МАКС: его 29 программ иначе собирались на первом активном кадре. Ссылки в тихом лоадере стоят
        // единицы-десятки мс (в игре их ждёт очередь драйвера). После compile — одна грань НАСТОЯЩИМ
        // рендером из зеркальной точки камеры: программы + первые draw (состояния конвейера драйвера).
        if(typeof reflBuild==='function'&&REFL.built<2){ const wl=(REFL.level===3)?3:2;
          reflBuild(wl); REFL.built=wl; reflEnsureCube(reflSize(wl));
          try{ renderer.setRenderTarget(REFL.cube,0); renderer.compile(REFL.scene, REFL.faces[0]);
            reflPos.set(camera.position.x,-camera.position.y,camera.position.z);
            for(const c of REFL.faces) c.position.copy(reflPos);
            renderer.render(REFL.scene, REFL.faces[0]); }catch(e101){ }
          renderer.setRenderTarget(null); }
        // ФБ110-2: первый взрыв — материалы огня/вспышки/дыма/кольца/искр (0.24 с при первом bang):
        // один холостой boomFx в 420 м (sk<0.02 — без тряски и звука); объекты доживают свои ~1.5 с
        // в первых кадрах игры и уходят сами.
        try{ if(typeof boomFx==='function') boomFx(new THREE.Vector3(playerState.x+420,0.5,playerState.z)); }catch(e110b){}
        say('РЕЖИМЫ', 97);
      }
    }catch(e){ startTime=base; window.__warmErr=String(e&&e.message||e); finish(); return; }   // прогрев не обязателен для игры; ФБ101: ошибка пишется — молчаливый обрыв стал виден
    if(!sliceTick) k++;   // ФБ101: тик слайса обзорного прогона штамп не двигает
    sliceTick=false;
    if(performance.now()-t0>15000&&k<STAMPS.length+POSES.length){ k=STAMPS.length+POSES.length; sl=0; }   // ФБ78-3b: бюджет 15 с режет только штампы/ПОИ (прыжок к FORCE-SWEEP) — фазы FORCE-SWEEP и СТЫКИ исполняются всегда
    if(k>=STAMPS.length+POSES.length+4) finish(); else requestAnimationFrame(warmStep);   // ФБ78-8: +ФАСАДЫ; ФБ101: +РЕЖИМЫ
  }
  say('СТАРТ',90);
  requestAnimationFrame(warmStep);
}

// ?pose=1 — режим фотосессии для отладки моделей: игрок невидим, камера
// каждый кадр ставится из window.__poseCam {pos,tgt,fov}. На игру не влияет.
if (location.search.indexOf('pose')>=0){  player.g.visible=false;
  const _r=renderer.render.bind(renderer);
  renderer.render=(sc,cam)=>{
    if(window.__poseCam){
      cam.position.copy(window.__poseCam.pos);
      cam.lookAt(window.__poseCam.tgt);
      cam.fov=window.__poseCam.fov||40; cam.updateProjectionMatrix();
      cam.updateMatrixWorld();   // ?pose=1: матрица камеры пересобирается СРАЗУ — иначе tile и forward
      // рендерили с matrixWorld, собранным разными звеньями кадра (разная рамка при одной pose, probe pair3)
      renderer.toneMappingExposure=1.15;
    }
    return _r(sc,cam);
  };
}
// ?night=1 — отладка: принудительная ночь (солнце под горизонтом), фары и
// фонари горят днём по местному времени игры
if (location.search.indexOf('night')>=0) window.__forceNight=true;

// intro
setTimeout(()=>{ document.getElementById('fade').style.opacity='0';
  document.getElementById('mm').style.opacity='1';
  document.getElementById('clock').style.opacity='1';
  document.getElementById('phase').style.opacity='1';
  document.getElementById('fps').style.opacity='1';
  document.getElementById('hpwrap').style.opacity='1';
  document.getElementById('money').style.opacity='1';
  document.getElementById('weap').style.opacity='1';
  hintSync(); },200);   // подсказку ставит ТОЛЬКО hintSync: на таче она скрыта (locked=true), на ПК видна до захвата мыши

