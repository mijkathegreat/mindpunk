// ============================================================
// NEON GRID — 11_ui_input: тач-управление, миникарта
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// ТАЧ-УПРАВЛЕНИЕ (телефон/планшет). Принцип: игровая логика о таче НЕ знает —
// джойстик и кнопки пишут в те же keys['KeyW'...]/shooting, а «одноразовые»
// клавиши (E/Q/M/F, кейпад панелей) дёргают синтетический KeyboardEvent, так
// что работает весь штатный keydown (казино/магазин/миссии/лифты/гонки/читы).
// На coarse-pointer (телефон) UI включается сразу, на десктопе — по первому
// касанию: тач-монитор мышь не теряет, клик по зоне просит настоящий lock.
// ============================================================
let touchUI=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
if(touchUI) BLOOM.on=false;   // телефон по умолчанию без свечения (тумблер B работает и на таче)
function touchEnable(){
  if(touchUI&&document.body.classList.contains('touch')) return false;
  touchUI=true; document.body.classList.add('touch');
  locked=true;                       // «виртуальный захват»: стрельба/прицел как при pointer lock — настоящего на телефоне нет
  document.getElementById('hint').style.opacity=0;
  document.getElementById('cross').style.opacity=1;
  initAudio();
  if(qLevel<2){ qLevel=2; applyQuality(); }   // телефон стартует пониже — адаптив качества дальше сам подтянет/опустит
  return true;
}
if(touchUI) touchEnable();
// гибрид: касание включает тач-режим; сброс tcMode заставит applyMode показать ОГОНЬ
addEventListener('touchstart',()=>{ if(touchEnable()) tcMode='__'; },{passive:true});
document.body.addEventListener('touchmove',e=>{ if((MMENU.open&&menuEl.contains(e.target))||dlgEl.contains(e.target)) return; e.preventDefault(); },{passive:false}); // страница не скроллится; меню (#mmenu) — исключение, свайп листает его; #dlg — preventDefault на touchmove подавлял генерацию click: на телефоне диалог не листался бы тапом (аудит-3)
addEventListener('gesturestart',e=>e.preventDefault());                            // iOS pinch

const tc=document.createElement('div'); tc.id='tc';
tc.innerHTML=
 '<div id="tZoneL"></div><div id="tZoneR"></div>'+
 '<div id="tJoyBase"><div id="tJoyKnob"></div></div>'+
 '<div id="tClust">'+
   '<div class="tbtn" id="tFire" title="Огонь — ЛКМ"><b>ОГОНЬ</b></div>'+
   '<div class="tbtn" id="tE" title="Действие — E"><b>E</b><i id="tEcap">ДЕЙСТВИЕ</i></div>'+
   '<div class="tbtn tsm" id="tQ" title="Сменить оружие — Q"><b>Q</b><i>ОРУЖИЕ</i></div>'+
   '<div class="tbtn tsm" id="tM" title="Карта — M"><b>M</b><i>КАРТА</i></div>'+
   '<div class="tbtn tsm" id="tF" title="Фонарик — F"><b>F</b><i>ФОНАРЬ</i></div>'+

   '<div class="tbtn tsm" id="tShift" title="Бег / спорт / вниз — Shift"><b id="tShiftB">БЕГ</b><i>SHIFT</i></div>'+ '<div class="tbtn tsm" id="tJump" title="Прыжок — Space (с джетпаком — вверх; в вертолёте — ВВЕРХ)"><b id="tJumpB">ПРЫЖОК</b><i>SPACE</i></div>'+
   '<div class="tbtn tsm" id="tSpace" style="display:none" title="Ручник (дрифт) — Space"><b>РУЧНИК</b><i>SPACE</i></div>'+
   '<div class="tbtn tsm" id="tHorn" style="display:none" title="Сигнал — H"><b>СИГНАЛ</b><i>H</i></div>'+
   '<div class="tbtn tsm" id="tZ" style="display:none" title="Прицел снайперки — Z / ПКМ"><b>ПРИЦЕЛ</b><i>Z</i></div>'+
 '</div>'+
 '<div id="tPad"></div>'+
 '<div id="tElev"></div>'+
 '<div id="tRot">ПОВЕРНИ ТЕЛЕФОН ГОРИЗОНТАЛЬНО</div>';
document.body.appendChild(tc);
// МЕНЮ — ребёнок BODY, не кластера: #tClust на ПК масштабируется scale(.68) от правого нижнего
// угла и на большом экране тащил бы кнопку к центру (фидбек «на 4К кнопка посреди экрана»)
{ const tm=document.createElement('div'); tm.id='tMenu'; tm.className='tbtn'; tm.title='Меню: сейв/лоад, вид, читы';
  tm.innerHTML='<b>МЕНЮ</b>'; document.body.appendChild(tm); }

// «одноразовая клавиша»: keydown сразу, keyup через 130 мс — и edge-детект
// E-интеракта в main loop, и штатные keydown-обработчики успевают увидеть нажатие
function pressKey(code){
  dispatchEvent(new KeyboardEvent('keydown',{code}));
  setTimeout(()=>dispatchEvent(new KeyboardEvent('keyup',{code})),130);
}
function bindHold(id,down,up){
  const el=document.getElementById(id);
  el.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation(); el.classList.add('on'); down(); },{passive:false});
  const end=e=>{ e.preventDefault(); el.classList.remove('on'); if(up) up(); };
  el.addEventListener('touchend',end); el.addEventListener('touchcancel',end);
  // ПК: кластер работает мышью (это и подсказка, и кликабельные кнопки, когда
  // захват не активен; под pointer lock клики идут в канвас — там просто легенда)
  el.addEventListener('mousedown',e=>{ e.preventDefault(); el.classList.add('on'); down(); });
  const mup=()=>{ el.classList.remove('on'); if(up) up(); };
  el.addEventListener('mouseup',mup); el.addEventListener('mouseleave',mup);
}
bindHold('tFire',()=>{ shooting=true; },()=>{ shooting=false; });
bindHold('tE',()=>pressKey('KeyE'));
bindHold('tQ',()=>pressKey('KeyQ'));
bindHold('tM',()=>pressKey('KeyM'));
bindHold('tF',()=>pressKey('KeyF'));
// Space — ИСКЛЮЧЕНИЕ только для машины (ручник/дрифт, фидбек): пешком и в вертолёте
// кнопки нет, «пробел не кнопка» для остального сохраняется
bindHold('tSpace',()=>{ keys['Space']=true; },()=>{ keys['Space']=false; });
bindHold('tHorn',()=>{ hornSet(true); },()=>{ hornSet(false); });   // СИГНАЛ — как РУЧНИК: только в машине
bindHold('tJump',()=>{ keys['Space']=true; },()=>{ keys['Space']=false; });   // ПРЫЖОК — hold: с джетпаком держат для подъёма
bindHold('tZ',()=>pressKey('KeyZ'));   // ПРИЦЕЛ — пешком с снайперкой (п.7)
{ // Shift — ЗАЛИПАЮЩИЙ тумблер (фидбек тача «иначе неюзабельно»): джойстик на краю пишет
  // ShiftLeft, кнопка — ShiftRight (обе читаются как спринт/спорт/вниз), поэтому авторан
  // джойстика не гасит ручной тумблер. Переключение — по touchend с флагом жеста: один
  // тап = один тумблер, даже если браузер двоит touchstart (слайд пальца на кромке и пр.);
  // mousedown — тот же тумблер для мыши (ПК-кластер кликабелен, как остальные кнопки)
  const el=document.getElementById('tShift');
  const tog=()=>{ keys['ShiftRight']=!keys['ShiftRight']; el.classList.toggle('on',!!keys['ShiftRight']); };
  let sT=false;
  el.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation(); sT=true; },{passive:false});
  el.addEventListener('touchend',e=>{ e.preventDefault(); e.stopPropagation(); if(sT){ sT=false; tog(); } },{passive:false});
  el.addEventListener('touchcancel',()=>{ sT=false; },{passive:false});
  el.addEventListener('mousedown',e=>{ e.preventDefault(); tog(); });
}

// --- левая зона: динамический джойстик (база появляется под пальцем) ---
{ const zL=document.getElementById('tZoneL'), base=document.getElementById('tJoyBase'),
    knob=document.getElementById('tJoyKnob'), JR=46, DZ=0.24;
  let jid=-1, jx=0, jy=0, mmT=null;   // тап по мм-диску: начал в круге, сдвиг <10px, <350 мс → карта; иначе — джойстик
  const mmHit=(x,y)=>{ const b=mm.getBoundingClientRect(), cx=b.x+b.width/2, cy=b.y+b.height/2, r=b.width/2;
    return (x-cx)*(x-cx)+(y-cy)*(y-cy)<=r*r; };
  const apply=(nx,ny)=>{ keys['KeyW']=ny<-DZ; keys['KeyS']=ny>DZ; keys['KeyA']=nx<-DZ; keys['KeyD']=nx>DZ;
    keys['ShiftLeft']=Math.hypot(nx,ny)>0.93; };   // край джойстика = спринт (в машине — спорт)
  zL.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation();
    if(jid>=0) return; const t=e.changedTouches[0]; jid=t.identifier; jx=t.clientX; jy=t.clientY;
    mmT=mmHit(t.clientX,t.clientY)?{x:t.clientX,y:t.clientY,t:performance.now()}:null;
    base.style.display='block'; base.style.left=jx+'px'; base.style.top=jy+'px';
    knob.style.transform='translate(0,0)'; apply(0,0); },{passive:false});
  zL.addEventListener('touchmove',e=>{ e.preventDefault();
    for(const t of e.changedTouches){ if(t.identifier!==jid) continue;
      let dx=t.clientX-jx, dy=t.clientY-jy; const l=Math.hypot(dx,dy);
      if(l>JR){ dx*=JR/l; dy*=JR/l; }
      if(mmT&&l>10) mmT=null;   // повёл палец — это джойстик, не тап по карте
      knob.style.transform='translate('+dx+'px,'+dy+'px)';
      apply(dx/JR,dy/JR); } },{passive:false});
  const jend=e=>{ for(const t of e.changedTouches){ if(t.identifier!==jid) continue;
    if(mmT&&performance.now()-mmT.t<350&&(t.clientX-mmT.x)*(t.clientX-mmT.x)+(t.clientY-mmT.y)*(t.clientY-mmT.y)<100) pressKey('KeyM');   // тап по мм-диску = большая карта
    mmT=null; jid=-1; base.style.display='none'; apply(0,0); } };
  zL.addEventListener('touchend',jend); zL.addEventListener('touchcancel',jend);
}

// --- правая зона: обзор (коэффициенты свои: 0.0026/0.0023; у мыши 0.0021/0.0018 — совпадает только кламп pitch) ---
{ const zR=document.getElementById('tZoneR'), ps=playerState;
  let lid=-1, lx=0, ly=0;
  zR.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation();
    if(lid>=0) return; const t=e.changedTouches[0]; lid=t.identifier; lx=t.clientX; ly=t.clientY; },{passive:false});
  zR.addEventListener('touchmove',e=>{ e.preventDefault();
    for(const t of e.changedTouches){ if(t.identifier!==lid) continue;
      const zs=camera.fov<40?camera.fov/71:1;   // в прицеле — пропорционально оптике
      ps.yaw-=(t.clientX-lx)*0.0026*zs;
      ps.pitch=CL(ps.pitch-(invertY?-1:1)*(t.clientY-ly)*0.0023*zs,-1.42,1.35);
      lx=t.clientX; ly=t.clientY; } },{passive:false});
  const lend=e=>{ for(const t of e.changedTouches) if(t.identifier===lid) lid=-1; };
  zR.addEventListener('touchend',lend); zR.addEventListener('touchcancel',lend);
  // тач-монитор: клик мышью по зоне = прежний клик по канвасу (настоящий pointer lock)
  zR.addEventListener('click',()=>{ try{ canvas.requestPointerLock(); }catch(e){} });
}

// --- кейпад панелей (казино: 1/2/3 = hit/stand/double, ▲/▼ ставка, OK=Enter,
//     Q=выход; те же кнопки закрывают магазин и принимают миссию) ---
const padEl=document.getElementById('tPad');
for(const p of [['1','Digit1'],['2','Digit2'],['3','Digit3'],['▲','ArrowUp'],['▼','ArrowDown'],['OK','Enter'],['Q','KeyQ']]){
  const b=document.createElement('button'); b.textContent=p[0];
  b.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation(); pressKey(p[1]); },{passive:false});
  b.addEventListener('click',()=>pressKey(p[1]));   // ПК: клик мышью по кейпаду
  padEl.appendChild(b);
}
// --- МЕНЮ (телефон + ПК): сейв/лоад, вид/свечение/фонари/радио/дождь и читы —
//     всё, что не нужно «под рукой» (фидбек тача). Меню — тонкий дублиратор
//     клавиатуры: действия идут синтетическими клавишами (pressKey), кроме
//     сейва/лоада (прямые вызовы), состояние для подписей читается из глобалов. ---
const MMENU={open:false};
const Q_NAMES=['МАКС','ВЫСОК','СРЕД','НИЗК','МИН'];   // 1/5 = максимум (разрешение 100%, тени 2048, облака+bloom); 5/5 = минимум (50%, 1024, без облаков и bloom)
const menuEl=document.createElement('div'); menuEl.id='mmenu'; menuEl.className='panel'; document.body.appendChild(menuEl);
function menuRender(){
  menuEl.innerHTML='<div class="mx" data-act="close">✕</div><h2>МЕНЮ</h2>'+
    '<div class="mrow" data-act="save">СОХРАНИТЬ</div>'+
    '<div class="mrow" data-act="load">ЗАГРУЗИТЬ</div>'+
    '<div class="mrow" data-act="radio">РАДИО: '+(RADIO.on?RADIO_ST[RADIO.st].name:'ВЫКЛ')+'</div>'+
    '<div class="mrow" data-act="view">ВИД: '+(fpOn?'ОТ 1-ГО ЛИЦА':'ОТ ПЛЕЧА')+'</div>'+
    '<div class="mrow" data-act="q">ГРАФИКА: '+(qLevel+1)+' / '+Q_STEPS.length+' · '+Q_NAMES[qLevel]+'</div>'+   // цикл качества (адаптив при низком FPS всё ещё подстрахует)
    '<div class="mrow" data-act="bloom">СВЕЧЕНИЕ: '+(BLOOM.on?'ВКЛ':'ВЫКЛ')+'</div>'+
    '<div class="mrow" data-act="lamps">ФОНАРИ: '+(lampAllOn?'ВСЕ':'20 БЛИЖАЙШИХ')+'</div>'+
    '<div class="mrow" data-act="rain">ДОЖДЬ: '+(RAIN.on?'ВКЛ':'ВЫКЛ')+'</div>'+
    '<div class="mrow" data-act="refl">ОТРАЖЕНИЯ: '+(window.REFL?window.REFL_NAMES[window.REFL.level]:'НЕТ')+'</div>'+
    '<div class="mrow'+((window.tileState&&window.tileState())?' mon':'')+'" data-act="tile">TILED LIGHT: '+((window.tileState&&window.tileState())?'ВКЛ':'ВЫКЛ')+'</div>'+
'<div class="mrow'+((window.__ULTRA&&window.__ULTRA.on)?' mon':'')+'" data-act="ultra">УЛЬТРА-ПАСТ: '+((window.__ULTRA&&window.__ULTRA.on)?'ВКЛ':'ВЫКЛ')+'</div>'+
    '<div class="mrow'+((window.NIGHTSHADOW&&window.NIGHTSHADOW.on)?' mon':'')+'" data-act="nshad">НОЧНЫЕ ТЕНИ: '+((window.NIGHTSHADOW&&window.NIGHTSHADOW.on)?'ВКЛ':'ВЫКЛ')+'</div>'+
    '<div class="msec">ЧИТЫ</div>'+
    '<div class="mrow'+(jetpack?' mon':'')+'" data-act="jet">ДЖЕТПАК: '+(jetpack?'ВКЛ':'ВЫКЛ')+'</div>'+
    '<div class="mrow" data-act="wanted">СНЯТЬ РОЗЫСК</div>'+
    '<div class="mrow'+(invertY?' mon':'')+'" data-act="invy">ИНВЕРСИЯ Y: '+(invertY?'ВКЛ':'ВЫКЛ')+'</div>'+
    '<div class="mrow" data-act="close">ЗАКРЫТЬ</div>'+
    '<div class="pkeys">Q / ESC / ✕ — ЗАКРЫТЬ · тап по строке — действие · свайп — прокрутка</div>';
}
function menuAct(el){
  const a=el.dataset.act;
  const pk=c=>{ MMENU.open=false; pressKey(c); MMENU.open=true; };   // guard keydown (`MMENU.open → return`) не должен глотать собственные клавиши меню
  if(a==='close'){ menuClose(); return; }
  if(a==='save') saveGame();
  else if(a==='load'){ menuClose(); loadGame(); return; }   // loadGame перезагружает страницу
  else if(a==='view') pk('KeyV');
  else if(a==='q'){ qLevel=(qLevel+1)%Q_STEPS.length; applyQuality(); }   // прямой вызов: клавиши качества в игре нет
  else if(a==='bloom') pk('KeyB');
  else if(a==='lamps') pk('KeyL');
  else if(a==='radio') pk('KeyN');
  else if(a==='rain') pk('KeyR');
  else if(a==='refl'&&window.reflSet) window.reflSet(((window.REFL?window.REFL.level:0)+1)%4);   // ФБ87b: window-прокси по идиоме 'q'
  else if(a==='tile'&&window.tileToggle) window.tileToggle();   // ФБ103-1: tile-режим из меню — то же тело, что и KeyT
  else if(a==='ultra'&&window.__ultraToggle) window.__ultraToggle();   // ФБ97: мастер «тяжёлой графики» (клавиша U)
  else if(a==='nshad'){ if(window.NIGHTSHADOW){ window.NIGHTSHADOW.on=!window.NIGHTSHADOW.on; showMsg(window.NIGHTSHADOW.on?'НОЧНЫЕ ТЕНИ: ВКЛ':'НОЧНЫЕ ТЕНИ: ВЫКЛ',1.5); } }   // ФБ122: настройка «ночные тени» — полное отключение героя-фонаря
  else if(a==='jet') pk('Digit8');
  else if(a==='wanted') pk('Digit9');
  else if(a==='invy') pk('Digit0');
  menuRender();   // подписи по СВЕЖИМ глобалам (keydown от pressKey отработал синхронно)
}
function menuOpen(){ if(BMAP.on) bmapToggle(); MMENU.open=true; menuEl.style.display='block'; menuRender();
  if(document.exitPointerLock) document.exitPointerLock(); }   // как все панели: мышь свободна
function menuClose(){ MMENU.open=false; menuEl.style.display='none'; hintSync(); }
function menuToggle(){ MMENU.open?menuClose():menuOpen(); }
// Тач меню: свайп = ПРОКРУТКА, тап = действие (фидбек «меню не помещается и не скроллится»).
// Старый обработчик делал preventDefault на touchstart ЛЮБОЙ строки — скролл был мёртв,
// а свайп ещё и срабатывал действием (менялась графика вместо прокрутки). Теперь:
// touchstart только запоминает строку; touchmove ведёт РУЧНУЮ прокрутку scrollTop
// (у #mmenu touch-action:none — нативного скролла нет: html,body{touch-action:none}
// рубит его по всей цепи); сдвиг >8 px = свайп, а не тап.
let mTapEl=null, mMoved=false, mStartY=0, mLastY=0;
menuEl.addEventListener('touchstart',e=>{ mTapEl=e.target&&e.target.closest('[data-act]');
  mMoved=false; mStartY=mLastY=e.touches[0].clientY; },{passive:true});
menuEl.addEventListener('touchmove',e=>{ e.preventDefault(); e.stopPropagation();
  const y=e.touches[0].clientY;
  if(Math.abs(y-mStartY)>8) mMoved=true;
  menuEl.scrollTop-=y-mLastY; mLastY=y; },{passive:false});
menuEl.addEventListener('touchend',e=>{ if(mTapEl&&!mMoved){ e.preventDefault(); e.stopPropagation(); menuAct(mTapEl); }
  mTapEl=null; },{passive:false});
menuEl.addEventListener('touchcancel',()=>{ mTapEl=null; },{passive:true});
menuEl.addEventListener('click',e=>{ const t=e.target&&e.target.closest('[data-act]'); if(t) menuAct(t); });   // ПК
bindHold('tMenu',()=>menuToggle());

// --- контекстные режимы кластера (DOM пишется только при СМЕНЕ режима):
//     main  — пешком/в машине: ОГОНЬ, E, Q, M, F, БЕГ;
//     panel — казино/магазин/миссия открыты: только кейпад панели;
//     elev  — кабина офисного лифта: только этажи 1..9 + К;
//     aelev — кабина лифта Arasaka: только 1 (холл) / 2 (пентхаус).
//     WASD/пробел кнопками не рисуются никогда: движение — джойстик. ---
const tcMain=['tFire','tE','tQ','tM','tF','tMenu','tShift'].map(id=>document.getElementById(id));
const tEcap=document.getElementById('tEcap'), tShiftB=document.getElementById('tShiftB');
const elevEl=document.getElementById('tElev');
let tcMode='', tcBuilt='', tcShiftPrev='', tcEPrev='', tcSpacePrev=false, tcJumpPrev='', tcJumpLbl='', tcZPrev=false, tcZOn=false;
const tSpaceEl=document.getElementById('tSpace'), tHornEl=document.getElementById('tHorn'), tZEl=document.getElementById('tZ'), tJumpEl=document.getElementById('tJump'), tJumpB=document.getElementById('tJumpB');
function applyMode(m){
  // зоны ввода — только в main: .panel без z-index лежит ПОД #tc, и на телефоне
  // джойстик/обзор глотали тапы по содержимому панелей (магазин/СТО). Прячем —
  // тап идёт в панель, камера не крутится; кейпад (в #tc) остаётся сверху
  const zs=((m!=='panel')&&document.body.classList.contains('touch'))?'block':'none';   // зоны и в кабинах лифтов: из кабины выходят ПЕШКОМ (тач-фидбек «в лифте теряется управление») — прячутся только при открытых панелях
  document.getElementById('tZoneL').style.display=zs; document.getElementById('tZoneR').style.display=zs;
  for(const el of tcMain){
    // на ПК огонь интуитивно на ЛКМ — кнопки нет (появится в тач-режиме)
    if(el.id==='tFire'&&!touchUI){ el.style.display='none'; continue; }
    el.style.display=(m==='main'||((m==='elev'||m==='aelev')&&el.id==='tE'))?'flex':'none';   // в кабине лифта E жив (вызов/подпись), остальное прячется
  }
  padEl.style.display=(m==='panel')?'flex':'none';
  if(m==='elev'||m==='aelev'){
    if(tcBuilt!==m){ tcBuilt=m; elevEl.innerHTML='';
      const list=[];
      if(m==='elev'){ for(let i=1;i<ELEV.lv;i++) list.push(String(i)); list.push('К'); }
      else list.push('1','2','3');   // AELEV: 1=холл, 2=пентхаус, 3=Микоши
      for(const lb of list){
        const b=document.createElement('button'); b.textContent=lb;
        const code=(lb==='К')?'Digit0':'Digit'+lb;
        b.addEventListener('touchstart',e=>{ e.preventDefault(); e.stopPropagation(); pressKey(code); },{passive:false});
        b.addEventListener('click',()=>pressKey(code));   // ПК: клик мышью по этажу
        elevEl.appendChild(b);
      }
    }
    elevEl.style.display='flex';
  } else { elevEl.style.display='none'; }
}
function touchFrame(){   // из frame(): режим кластера + подписи E и Shift (DOM — только при смене)
  const m=!(casino.open||shop.open||mission.open||sto.open||MMENU.open)
    ? (ELEV.playerIn()?'elev':(AELEV.playerIn()?'aelev':'main')) : 'panel';
  if(m!==tcMode){ tcMode=m; applyMode(m); }
  // подпись Shift строго по факту: ПЕШКОМ — всегда «БЕГ» (джетпак не исключение:
  // в полёте Shift не участвует, вниз тянет гравитация — старая «ВНИЗ» пешком врала);
  // в машине — «СПОРТ», в вертолёте — «ВНИЗ»
  const sl=!driving?'БЕГ':(driving.type==='heli'?'ВНИЗ':'СПОРТ');
  if(sl!==tcShiftPrev){ tcShiftPrev=sl; tShiftB.textContent=sl; }
  // РУЧНИК (Space) — виден только в машине: и подсказка про дрифт, и кнопка для тача
  const sp=(m==='main'&&!!driving&&driving.type!=='heli');
  if(sp!==tcSpacePrev){ tcSpacePrev=sp; tSpaceEl.style.display=sp?'flex':'none'; tHornEl.style.display=sp?'flex':'none'; }
  const jp=(m==='main'&&(!driving||driving.type==='heli'));   // пешком — ПРЫЖОК, в вертолёте — ВВЕРХ (Space=подъём, фидбек тача «нет кнопки вверх»); в машине прячется: Space=РУЧНИК
  if(jp!==tcJumpPrev){ tcJumpPrev=jp; tJumpEl.style.display=jp?'flex':'none'; }
  const jl=driving&&driving.type==='heli'?'ВВЕРХ':'ПРЫЖОК';
  if(jl!==tcJumpLbl){ tcJumpLbl=jl; tJumpB.textContent=jl; }
  const zOn=(m==='main'&&!driving&&touchUI&&curWeapon===5&&WEAPONS[5].owned);   // ПРИЦЕЛ: тач, пешком, снайперка в руках
  if(zOn!==tcZPrev){ tcZPrev=zOn; tcZOn=!!zoomTog; tZEl.classList.toggle('on',tcZOn); tZEl.style.display=zOn?'flex':'none'; }
  else if(zOn&&tcZOn!==!!zoomTog){ tcZOn=!!zoomTog; tZEl.classList.toggle('on',tcZOn); }
  const ec=eCap();
  if(ec!==tcEPrev){ tcEPrev=ec; tEcap.textContent=ec; }
}
// подпись под E — что сделает нажатие прямо сейчас (порядок = E-цепочке интерактов;
// без аллокаций — дистанции считаем в квадратах)
function eCap(){
  const p=playerState;
  if(driving){   // AUDIT: у стойки TAXI_STAND E сажает пассажира (taxiInteract — ПЕРВАЯ в E-цепочке 14_main.js), а подпись была «ВЫЙТИ» — та же ветка
    if(TAXI.state==='idle'&&TAXI.cd<=0&&!STORY.on&&driving.type!=='heli'&&Math.hypot(p.x-TAXI_STAND.x,p.z-TAXI_STAND.z)<=8) return 'ТАКСИ';
    if(fuelNear(p.x,p.z)&&driving.type!=='heli') return 'ЗАПРАВИТЬ';   // шаг 3b: заправка в пустыне
    if(HOME.owned&&!HOME.doorOpen&&driving.type!=='heli'&&homeGarageNear(p.x,p.z,7)) return 'ГАРАЖ';   // E в машине у ворот дома — открыть (ФБ15-11)
    if(inStoBay(p.x,p.z)&&driving.type!=='heli') return 'СТО';
    return (race.state==='idle'&&raceNear(p.x,p.z)&&driving.type!=='heli'&&
    performance.now()>=race.cdUntil&&money>=RACE.BET)?'СТАРТ':'ВЫЙТИ'; }
  if(ELEV.atDoors(p.x,p.z)||AELEV.atDoors(p.x,p.z)) return 'ЛИФТ';
  if(window.STHAVEN){   // ФБ31/ФБ33: STARHAVEN — касса/лифт смотровой/посадка
    if(STHAVEN.ride) return 'НА БОРТУ';   // ФБ33: в полёте E «съеден» (starhavenInteract)
    if(Math.hypot(p.x-763,p.z-30.5)<3.2&&p.y>1.7&&p.y<6&&(STHAVEN.st==='idle'||STHAVEN.st==='dwell')) return 'ПОСАДКА';   // FB51C: перенесено ПЕРЕД «ВНИЗ» — порядок подписи = E-цепочке (в starhavenInteract посадка первая ветка) + верх p.y<6 как в цепочке
    if(Math.hypot(p.x-STHAVEN.cash.x,p.z-STHAVEN.cash.z)<2.6&&p.y>1.7&&p.y<6) return 'КАССА';   // ФБ33: пол плато 2.0 — гейт 1.7 (фикс (д))
    if(STHAVEN.bought&&Math.hypot(p.x-STHAVEN.lift.x,p.z-STHAVEN.lift.z)<2.4&&p.y<6) return 'СМОТРОВАЯ';
    if(p.y>19.6&&p.y<22&&Math.hypot(p.x-STHAVEN.deck.x,p.z-STHAVEN.deck.z)<3.4) return 'ВНИЗ';
    if(Math.hypot(p.x-729,p.z-75)<3.2&&p.y<6) return 'КПП';   // ФБ33: шлагбаум у подножия рампы (старый (511,127) СНЯТ)
    if(Math.hypot(p.x-722.9,p.z-87)<2.6&&p.y<6) return 'КПП';   // ФБ36: шлагбаум №2 (въезд парковки)
  }
  if(Math.abs(p.x-casinoSpot.x)<2.6&&Math.abs(p.z-casinoSpot.z)<3&&p.y>PLAT_H+3) return 'КАЗИНО';
  if(Math.abs(p.x-shopSpot.x)<3.2&&Math.abs(p.z-shopSpot.z)<2.8&&p.y<PLAT_H+2) return 'МАГАЗИН';
  if(Math.abs(p.x-missionSpot.x)<2.6&&Math.abs(p.z-missionSpot.z)<2.8&&p.y<PLAT_H+2) return 'БАР';
  if(crunNearPick()) return 'ЗАКАЗ';
  if(raceNear(p.x,p.z)&&p.y<PLAT_H+2) return 'ГОНКА';
  if(p.y>OFFICE_LVL[7]&&p.y<OFFICE_LVL[7]+3&&
     (Math.hypot(p.x-227.4,p.z-247)<2||Math.hypot(p.x-238,p.z-247)<2.4)) return 'КУХНЯ';
  if(pearNear(p)) return PEAR.on?'УДАР':'ГРУША';
  if(HOME.owned&&Math.hypot(p.x-16.2,p.z-383.2)<1.9&&p.y<PLAT_H+2.8) return 'СОН';
  if(HOME.owned&&p.y<PLAT_H+2.4){ for(const [bx2,bz2] of HOME.btns) if(Math.hypot(p.x-bx2,p.z-bz2)<1.5) return HOME.doorOpen?'ЗАКРЫТЬ':'ОТКРЫТЬ'; }
  if(!HOME.owned&&Math.hypot(p.x-34.4,p.z-384)<3.2) return 'КУПИТЬ';
  if(HOME.owned&&Math.abs(p.x-31.8)<3.6&&Math.abs(p.z-384)<3.4&&p.y<PLAT_H+2.6&&!HOME.doorOpen) return 'ГАРАЖ';
  if(fuelNear(p.x,p.z)&&p.y<PLAT_H+2.4){ const nfc=nearestCar(p.x,p.z,6,p.y);   // шаг 3b: заправка — подпись, только если кузов требует ремонта (иначе E посадит в машину)
    if(!nfc||(nfc.carHp!==undefined&&nfc.carHp<100)||nfc.fireT!==undefined) return 'ЗАПРАВИТЬ'; }
  { const ec=eventCap(); if(ec) return ec; }   // остановленный фургон-инкассатор: ВСКРЫТЬ (07_police)
  if(nearestCar(p.x,p.z,6,p.y)) return 'СЕСТЬ';
  if(!officeHeli.player){
    const hx=officeHeli.g.position.x-p.x, hy=officeHeli.g.position.y-p.y, hz=officeHeli.g.position.z-p.z;
    if(hx*hx+hy*hy+hz*hz<36) return 'ВЕРТ';
  }
  return 'ДЕЙСТВИЕ';
}

// collision: circle vs rects
function collide(x,z,r,y){
  const rad=r;
  colNear(x,z,r,_colA);
  // до 3 проходов: угловой шов двух коллайдеров (киоск врос в фасад, стык домов)
  // одним проходом разрешался ВНУТРЬ соседа — точка оставалась зажатой (аудит-2:
  // педы в панике стойко висели в шве). Проходы сходятся к диагонали угла; обычный
  // вызов без коллизий выходит после первого же прохода — цена нулевая.
  for(let pass=0;pass<3;pass++){
    let hit=false;
    for(const rc of _colA){
      if(rc.open) continue;                                   // разъехавшиеся створки дверей лифта
      const rh=rc.h!==undefined?rc.h:999;
      if(y>=rh-0.3) continue; // flying over the top
      if(rc.hy!==undefined && y<rc.hy-0.3) continue; // у этой преграды начало выше — под ней проходим
      if(x>rc.x0-rad&&x<rc.x1+rad&&z>rc.z0-rad&&z<rc.z1+rad){
        const dxL=x-(rc.x0-rad), dxR=(rc.x1+rad)-x, dzT=z-(rc.z0-rad), dzB=(rc.z1+rad)-z;
        const m=Math.min(dxL,dxR,dzT,dzB);
        if(m===dxL)x=rc.x0-rad; else if(m===dxR)x=rc.x1+rad;
        else if(m===dzT)z=rc.z0-rad; else z=rc.z1+rad;
        hit=true;
      }
    }
    if(!hit) break;
  }
  // Задание Б: восточная кромка движения — EASTX только в полосе пустыни z -16..461
  // (песчаная полоса с месами/серпантином); вне полосы — прежняя MAXX
  x=CL(x,MINX+0.5,(z>-16&&z<461)?EASTX-0.5:MAXX-0.5); z=CL(z,MINZ+0.5,MAXZ-0.5);
  return [x,z];
}
// Swept vertical collision for solid horizontal slabs. floorRects remain one-way
// walkable floors; this separate pass stops upward ceiling crossings and downward slab landings.
function verticalCollide(x,z,oldY,newY,r,height){
  let y=newY, hit=false;
  const rising=newY>oldY;
  for(const s of slabRects){
    if(s.open) continue;
    if(x<=s.x0-r||x>=s.x1+r||z<=s.z0-r||z>=s.z1+r) continue;
    let holed=false;
    if(s.holes) for(const o of s.holes){ if(x>o.x0&&x<o.x1&&z>o.z0&&z<o.z1){ holed=true; break; } }
    if(holed) continue;
    if(rising){
      const oldHead=oldY+height, newHead=newY+height;
      if(oldHead<=s.bottom+0.001&&newHead>s.bottom){
        const maxY=s.bottom-height;
        if(maxY<y){ y=maxY; hit=true; }
      }
    }else if(oldY>=s.top-0.001&&newY<s.top&&s.top>y){ y=s.top; hit=true; }
  }
  return hit?y:null;
}

// ФБ52 (workflow «Оптимизация FPS», находка «groundY сканирует floorRects дважды
// за вызов»): пространственный хеш floorRects. Линейный скан всего массива (~170
// rect, ДВА скана на вызов) платился десятками вызовов за кадр — трафик 14:941,
// зверушки, частицы, брызги, погода. Ячейки 64 м — как хеш коллайдеров (02:457).
// Пересборка ленивая по длине (любой push/splice — parkLand/руины/лифты) плюс
// хук в colInvalidate (перестановка rect in-place, длина не меняется). Поведение
// побитово то же: в ячейку точки попадает ровно множество rect, накрывающих её
// (каждый rect бинится во ВСЕ пересекаемые ячейки), порядок обхода — за порядок
// владения массивом кандидатов, гейты/скаты/holes считаются как прежде.
const FCOL_CELLS=new Map(); let fcolBuilt=-1; const FCOLC=64;
function floorEnsure(){
  if(fcolBuilt===floorRects.length) return;
  FCOL_CELLS.clear();
  for(const fr of floorRects){
    const c0=Math.floor(fr.x0/FCOLC), c1=Math.floor(fr.x1/FCOLC), d0=Math.floor(fr.z0/FCOLC), d1=Math.floor(fr.z1/FCOLC);
    for(let a=c0;a<=c1;a++)for(let b=d0;b<=d1;b++){
      const k=a*4096+b; let arr=FCOL_CELLS.get(k); if(!arr){arr=[];FCOL_CELLS.set(k,arr);} arr.push(fr);
    }
  }
  fcolBuilt=floorRects.length;
}
function floorInvalidate(){ fcolBuilt=-1; }
const _fgA=[];
function floorNear(x,z){   // скретч-кандидаты ячейки: НЕ удерживать дольше выражения (общий массив)
  floorEnsure(); _fgA.length=0;
  const arr=FCOL_CELLS.get(Math.floor(x/FCOLC)*4096+Math.floor(z/FCOLC));
  if(arr) for(let k=0;k<arr.length;k++) _fgA.push(arr[k]);
  return _fgA;
}
let _fsegStamp=0;
function floorSeg(x0,z0,x1,z1,out){   // ФБ52b: кандидаты для вертикальной проекции отрезка (beamBlock 07)
  floorEnsure(); out.length=0; _fsegStamp++;   // надмножество: rect, накрывающий отрезок, пересекает его bbox — бин это гарантирует
  const a0=Math.floor(Math.min(x0,x1)/FCOLC), a1=Math.floor(Math.max(x0,x1)/FCOLC);
  const b0=Math.floor(Math.min(z0,z1)/FCOLC), b1=Math.floor(Math.max(z0,z1)/FCOLC);
  for(let a=a0;a<=a1;a++)for(let b=b0;b<=b1;b++){
    const arr=FCOL_CELLS.get(a*4096+b); if(!arr) continue;
    for(let k=0;k<arr.length;k++){ const fr=arr[k]; if(fr._fs!==_fsegStamp){ fr._fs=_fsegStamp; out.push(fr); } }
  }
  return out;
}
function groundY(x,z,py){
  const ry=riverRampY(x,z); if(ry!==null) return ry;   // шаг 2b: пандусы набережной — ДО скана floorRects (террасная плита лежит под пандусом)
  const dy=desertGroundY(x,z); if(dy!==null) return dy;   // шаг 3a: сухое озеро + осыпь каньона (ФИКС бага 10: дюнные террасы удалены) — ДО скана floorRects (плита озера лежит на дорогах с y=0)
  // ФБ32 (фикс террасы STARHAVEN + анонс палуб моста): PRE-SCAN высоких floorRects — ДО
  // terrainGroundY. На старом плато гейт terrainH (2.0) коротал террасу 20.4 РАНЬШЕ скана
  // floorRects — смотровая была НЕДОСТИЖИМА (после телепорта p.y=20.5 groundY ронял на
  // 2.0). Теперь: при py>=h-0.6 высокий пол важнее рельефа. На плато (py=2.0) терраса
  // 20.4>2.6 — НЕ срабатывает (без изменений); после телепорта (py=20.5) groundY=20.4 —
  // терраса держит, E «ВНИЗ» достижим. ПОБОЧНОЕ (анонсировано): южная палуба моста x=572
  // floorRect {566,-10.2,578,22.2,h:5.6} (02:4383) была МЁРТВА (terrain short-circuit →
  // дюна 0.623@(572,0)); после pre-scan СТАНОВИТСЯ ХОДИМОЙ — чинит интент 02:4382 «ходьба/
  // джетпак: палубы — полы». Щебень h1.4: max дюна 0.153<0.16 — без изменений; северный
  // останок z<-16 — fast-reject → 0; riverRampY/desertGroundY исполняются ДО (не тронуты);
  // каньонный мост (02:4833, desertGroundY осыпь раньше) — без изменений.
  let bestH=-1e9, foundH=false;
  const _fg=floorNear(x,z);   // ФБ52: кандидаты ячейки — то же множество rect, что полный скан
  for(const pr of _fg){
    if(pr.h<=PLAT_H+1) continue;
    if(x<=pr.x0||x>=pr.x1||z<=pr.z0||z>=pr.z1) continue;
    let holed=false;
    if(pr.holes) for(const o of pr.holes){ if(x>o.x0&&x<o.x1&&z>o.z0&&z<o.z1) holed=true; }
    if(holed) continue;
    // ФБ50-5b: скат pr.g считается и в pre-scan (этот скан ОТВЕЧАЕТ ПЕРВЫМ для
    // высоких полов — иначе крыша оставалась плоской на гребне)
    let ph=pr.h;
    if(pr.g){ const lat=pr.g.ax==='x'?Math.abs(x-pr.g.c):Math.abs(z-pr.g.c); ph=pr.g.y1-CL(lat/pr.g.hw,0,1)*(pr.g.y1-pr.g.y0); }
    if(ph<=py+0.6&&ph>bestH){ bestH=ph; foundH=true; }
  }
  if(foundH) return bestH;
  const ty=terrainGroundY(x,z); if(ty!==null) return ty;   // Задание А — рельеф (дюны/холмы): после пустыни, ДО floorRects; в плоских зонах H=0 -> null (всё работает как прежде)
  // ФБ14-10 «идёшь по трамплину — проваливаешься»: клин RAMPS пешеход проходил
  // НАСКВОЗЬ (groundY возвращал асфальт под склоном). Теперь склон трамплина — пол:
  // проекция точки (вперёд lx по (fx,fz), бок lz), ступенька <=0.6 м. Мостовые
  // палубы (ghost h=0) не трогаем — их плита с толщиной рисует 02_map.
  for(const rp of RAMPS){
    if(rp.h<=0.01) continue;
    const rx=x-rp.x, rz=z-rp.z;
    const lx=rx*rp.fx+rz*rp.fz; if(lx<0||lx>rp.len) continue;
    const lz=rz*rp.fx-rx*rp.fz; if(lz<-rp.w/2||lz>rp.w/2) continue;
    const sy=rp.y0+(lx/rp.len)*rp.h;
    if(sy<=py+0.6) return sy;
  }
  let best=-1e9, found=false;                       // found, а не best>0: полы бывают ниже нуля (Микоши -4.2)
  for(const pr of _fg){   // ФБ52: те же кандидаты (ранние возвраты выше — groundY не рекурентен)
    if(x<=pr.x0||x>=pr.x1||z<=pr.z0||z>=pr.z1) continue;
    let holed=false;
    if(pr.holes) for(const o of pr.holes){ if(x>o.x0&&x<o.x1&&z>o.z0&&z<o.z1) holed=true; }
    if(holed) continue;
    // ФБ49-3: плывущему (py НИЖЕ глади реки) ступени лестниц на воду НЕ должны
    // пропадать под гейтом pr.h<=py+0.6 — иначе он «плывёт СКВОЗЬ» ступени до
    // набережной, и climb-ветка 14_main делает вертикальный рывок ~2.5 м за 0.4 с
    // (фидбек «выход — рывком»). Для _riv-полов гейт считаем ОТ глади: ступени
    // видны плывущему, climb поднимает его по ступеням плавно (дельта ~1 м).
    const gpy=(pr._riv&&py<RIVER_WY)?RIVER_WY:py;
    // ФБ50-5: двускатная крыша (pr.g) — пол СКОННЫЙ: высота по поперечному
    // расстоянию от конька (ax — ось ската), а не плоскостью на гребне/карнизе
    // («персонаж левитирует»). гейт и best считаются от ската ph.
    let ph=pr.h;
    if(pr.g){ const lat=pr.g.ax==='x'?Math.abs(x-pr.g.c):Math.abs(z-pr.g.c); ph=pr.g.y1-CL(lat/pr.g.hw,0,1)*(pr.g.y1-pr.g.y0); }
    if(ph<=gpy+0.6 && ph>best){ best=ph; found=true; }
  }
  if(found) return best;
  const rg=riverGroundY(x,z); if(rg!==null) return rg;   // шаг 2b: колонка реки (террасы/вода); мостовые полосы -> null -> арифметика платформы (дорога y=0)
  // платформы = ровная сетка кварталов (единственный push — в genCity): арифметика
  // вместо скана 169 rect'ов — карта выросла, groundY зовётся на каждом шаге
  const gi=Math.floor(x/P), gj=Math.floor(z/P);
  if(gi>=0&&gi<N&&gj>=0&&gj<N){
    const gx0=gi*P+ROAD/2, gz0=gj*P+ROAD/2;
    if(x>gx0&&x<gx0+BLK&&z>gz0&&z<gz0+BLK) return PLAT_H;
  }
  return 0;
}
// Плавание (фикс «в воде нельзя плавать совсем, бегаешь по поверхности»): водная
// гладь трёх мест — река (полоса RIVER_W0..RIVER_W1 в сегментах RIVER_SEGS, вода
// на RIVER_WY=-2.84) и два озера с верхом PLAT_H+0.11 (лесное FOREST_LAKE, пруд
// дачи POND_C). Сухое озеро пустыни (LAKE.bed=0.17) НЕ вода — брод по замыслу.
// Палуба пирса/мостовая полоса — НЕ вода: их groundY ВЫШЕ глади, вызывающий
// сверяет gy<=wy+0.02 (floorRects сканируются раньше riverGroundY).
function waterYAt(x,z){
  if(x>RIVER_W0&&x<RIVER_W1){ for(const [z0,z1] of RIVER_SEGS){ if(z>=z0&&z<=z1) return RIVER_WY; } }
  const dlx=x-FOREST_LAKE.x, dlz=z-FOREST_LAKE.z;
  if(dlx*dlx+dlz*dlz<FOREST_LAKE.r*FOREST_LAKE.r) return PLAT_H+0.11;
  const dpx=x-POND_C[0], dpz=z-POND_C[1];
  if(dpx*dpx+dpz*dpz<POND_R*POND_R) return PLAT_H+0.11;
  return null;
}
function blocked(x,z,r){ colNear(x,z,r,_colA); for(const rc of _colA){ if(rc.open) continue; if(x>rc.x0-r&&x<rc.x1+r&&z>rc.z0-r&&z<rc.z1+r) return true; } return false; }
// то же, но с учётом высоты: для камеры, чтобы коллайдеры других этажей/высоко
// висящие преграды не «прижимали» камеру там, где стены нет
function blockedCam(x,z,y,r){
  colNear(x,z,r,_colA);
  for(const rc of _colA){
    if(rc.open) continue;
    const rh=rc.h!==undefined?rc.h:999;
    if(y>=rh-0.3) continue;
    if(rc.hy!==undefined && y<rc.hy-0.3) continue;
    if(x>rc.x0-r&&x<rc.x1+r&&z>rc.z0-r&&z<rc.z1+r) return true;
  }
  return false;
}

// ============================================================
// MINIMAP
// ============================================================
const mm=document.getElementById('mm'), mtx=mm.getContext('2d');
// тап/клик по миникарте = большая карта. Тач: мм диск лежит ВНУТРИ левой зоны, у него
// pointer-events:none — тап ловится в touchend ЗОНЫ (ниже: сдвиг <10px и <350 мс); ПК — click здесь
mm.addEventListener('click',()=>{ if(!BMAP.on) pressKey('KeyM'); });
const MM=210;   // угловая карта крупнее (фидбек «крупный масштаб»)
const BSIZE=880;   // большая карта (M): пиксельный размер, CSS растягивает почти на экран
const base=document.createElement('canvas'); base.width=base.height=MM; const bx=base.getContext('2d');
const bbase=document.createElement('canvas'); bbase.width=bbase.height=BSIZE; const bbx=bbase.getContext('2d');
function paintMapBase(g,size,labels){   // статичная «подложка» — для угловой и большой карты; labels=true (большая) => подкраска районов и подписи (шаг 1a)
  const sc=size/((MAPX-MINX)+4), m2=size/2;   // Задание Б: база карт по MAPX (восточная полоса)
  const cxm=(MINX+MAPX)/2, czm=(MINZ+MAXZ)/2;
  const W=(v)=> (v-cxm)*sc+m2, Zc=(v)=>(v-czm)*sc+m2;
  // фон КВАДРАТОМ: угловую карту клипит круг в drawMapDynamic, а большой карте
  // нужны живые углы 13×13 (фидбек «карта квадратная — края отрезало»)
  g.fillStyle='#101317'; g.fillRect(0,0,size,size);
  if(labels){   // подкраска районов (шаг 1a): приглушённый цвет кварталов города 9x9 ПОД застройкой — дома/парки/ориентиры рисуются сверху
    for(let i=0;i<9;i++)for(let j=0;j<9;j++){ const dstr=districtOf(i,j); if(!dstr) continue;
      g.fillStyle=DIST_TINT[dstr]; g.fillRect(W(i*P+ROAD/2),Zc(j*P+ROAD/2),BLK*sc,BLK*sc); }
  }
  // шаг 2b: РЕКА — синяя полоса колонки i=8 (два сегмента), под слоем застройки; линии сетки дорог
  // рисуются ниже и пересекают полосу на мостовых полосах — читаются как мосты
  g.fillStyle='#1d4e73';
  for(const [z0,z1] of RIVER_SEGS){ g.fillRect(W(RIVER_X0),Zc(z0),(RIVER_X1-RIVER_X0)*sc,(z1-z0)*sc); }
  g.fillStyle='#08090b'; for(const b of drawBuild){ g.fillRect(W(b[0])+1.3,Zc(b[1])+1.3,b[2]*sc,b[3]*sc); } // тень застройки, карта читается объёмнее
  for(const b of drawBuild){ g.fillStyle='#191c20'; g.fillRect(W(b[0]),Zc(b[1]),b[2]*sc,b[3]*sc); }
  for(const p of drawParks){ g.fillStyle='#1e3122'; g.fillRect(W(p[0]),Zc(p[1]),p[2]*sc,p[3]*sc); }
  for(const b of drawSand){ g.fillStyle='#4a4130'; g.fillRect(W(b[0]),Zc(b[1]),b[2]*sc,b[3]*sc); }
  for(const b of drawField){ g.fillStyle='#3d3f1c'; g.fillRect(W(b[0]),Zc(b[1]),b[2]*sc,b[3]*sc); }
  for(const b of drawForest){ g.fillStyle='#142a18'; g.fillRect(W(b[0]),Zc(b[1]),b[2]*sc,b[3]*sc); }
  // Шаг 4b: точки лесных ориентиров (пилка/вышка/лагерь/узкоколейка/овраг) — на угловой
  // карте мелкие, на большой те же точки + подписи уходят через LM_MARKS (02_map, IIFE 4b)
  { const lmR4=Math.max(1.8,2.1*sc);
    for(const lm of FOREST_LM_MK){ g.fillStyle=lm.col; g.beginPath(); g.arc(W(lm.x),Zc(lm.z),lmR4,0,7); g.fill(); } }
  // больница (5,3): белое здание + красный КРЕСТ на белом диске (фидбек «на карте
  // больницы не вижу»: голый квадрат 2.4 м на угловой карте — это 0.7 пикселя)
  g.fillStyle='#b9c0c8'; g.fillRect(W(273),Zc(169),26*sc,16*sc);
  g.fillStyle='#eef1f4'; g.beginPath(); g.arc(W(286),Zc(177),4.6*sc,0,7); g.fill();
  g.fillStyle='#d0111b';
  g.fillRect(W(286)-0.75*sc,Zc(177)-2.3*sc,1.5*sc,4.6*sc);
  g.fillRect(W(286)-2.3*sc,Zc(177)-0.75*sc,4.6*sc,1.5*sc);
  // тюрьма (квартал 6,6)
  g.fillStyle='#453a28'; g.fillRect(W(320),Zc(320),36*sc,36*sc);
  g.fillStyle='#191c20'; g.fillRect(W(322.4),Zc(320),31.2*sc,6*sc);
  // стрип-клуб и магазин оружия
  g.fillStyle='#5a2340'; g.fillRect(W(219),Zc(167),28*sc,28*sc);
  g.fillStyle='#2a4a2a'; g.fillRect(W(167),Zc(167),28*sc,28*sc);
  // сюжетные ориентиры (п.27): офис Mindbox и плита Arasaka — цвета сюжета, иначе цели
  // шлют игрока в квартал, неотличимый от случайной серой застройки. Офис 219.5-248.5
  // (центр 234,234); плита 329-350.6 x 221.4-246.6 (ARS.SL0/SL1/SLZ0/SLZ1).
  g.fillStyle='rgba(127,224,255,.38)'; g.fillRect(W(219.5),Zc(219.5),29*sc,29*sc);   // циан (~0x7fe0ff — цвет маяка сюжета)
  if(!arasaka.dead){ g.fillStyle='rgba(208,17,27,.45)'; g.fillRect(W(329),Zc(221.4),21.6*sc,25.2*sc); }   // красный 0xd0111b; после сноса этот квартал накрывает гарь (ветка ниже)
  if(arasaka.dead){ // выжженный квартал Arasaka (6,4) + тлеющий центр кратера
    g.fillStyle='#2b1410'; g.fillRect(W(319),Zc(215),38*sc,38*sc);
    g.fillStyle='#d0111b'; g.fillRect(W(336.8),Zc(231),6*sc,6*sc);
  }
  // block outlines (sidewalk)
  g.strokeStyle='rgba(255,255,255,.06)';
  for(const pr of platRects){ g.strokeRect(W(pr.x0),Zc(pr.z0),(pr.x1-pr.x0)*sc,(pr.z1-pr.z0)*sc); }
  // roads grid hint
  g.strokeStyle='rgba(120,130,145,.25)'; g.lineWidth=1;
  for(let i=0;i<=NB0;i++){ g.beginPath(); g.moveTo(W(i*P),0); g.lineTo(W(i*P),size); g.stroke();
    g.beginPath(); g.moveTo(0,Zc(i*P)); g.lineTo(size,Zc(i*P)); g.stroke(); }
  g.beginPath(); g.moveTo(W(11*P),0); g.lineTo(W(11*P),size); g.stroke();   // пустынное шоссе
  if(labels){   // подписи районов (шаг 1a): название у центроида каждого сплошного района ('mixed' — фон, без подписи)
    g.font='700 15px Arial'; g.textAlign='center'; g.textBaseline='middle';
    for(const dstr of ['core','industrial','residential','entertainment','oldtown']){
      const c=DIST_CTR[dstr]; if(!c) continue; const nm=DIST_LABEL[dstr]; const tw=g.measureText(nm).width;
      g.fillStyle='rgba(6,8,12,0.5)'; g.fillRect(W(c[0])-tw/2-4,Zc(c[1])-10,tw+8,20);
      g.fillStyle='rgba(226,232,240,0.8)'; g.fillText(nm,W(c[0]),Zc(c[1]));
    }
    // шаг 1b: подписи ориентиров (доки/школа/вокзал/рынок/парк) — поверх подписей районов
    for(const lm of LM_MARKS){
      const tw2=g.measureText(lm.label).width;
      g.fillStyle='rgba(6,8,12,0.55)'; g.fillRect(W(lm.x)-tw2/2-4,Zc(lm.z)-10,tw2+8,20);
      g.fillStyle=lm.col; g.fillText(lm.label,W(lm.x),Zc(lm.z));
    }
  }
}
function drawMinimapBase(){ paintMapBase(bx,MM,false); paintMapBase(bbx,BSIZE,true); }   // обе базы: снос Arasaka должен обновить обе; подкраска районов и подписи — только на большой карте (шаг 1a)
drawMinimapBase();

// ============================================================
// БОЛЬШАЯ КАРТА (M, фидбек «почти на весь экран, игру паузить»): оверлей с
// полноразмерной картой; frame() на паузе рисует только карту, звук целиком
// уходит в actx.suspend(). M/ESC — закрыть. Панели и фотомод карту не пускают.
// ============================================================
const bmEl=document.getElementById('bigmap'), bmc=document.getElementById('bm');
bmc.width=bmc.height=BSIZE;
const bmx=bmc.getContext('2d');
const BMAP={on:false};
// закрытие карты на таче (фидбек «карту никак не закрыть»): кнопка M кластера лежит
// ПОД оверлеем (#tc z40 < #bigmap z70) — на телефоне нужны ✕ и тап по фону вне карты
const bmX=document.createElement('div'); bmX.id='bmX'; bmX.textContent='\u2715'; bmEl.appendChild(bmX);
bmEl.addEventListener('click',e=>{ if(BMAP.on&&e.target===bmEl) bmapToggle(); });   // фон = сам #bigmap
bmX.addEventListener('click',e=>{ e.stopPropagation(); if(BMAP.on) bmapToggle(); });
function bmapToggle(){
  if(!BMAP.on&&(PHOTO.on||ENDCAM.on||mission.open||casino.open||shop.open||sto.open||CRUN.open||MMENU.open)) return;
  BMAP.on=!BMAP.on;
  bmEl.style.display=BMAP.on?'flex':'none';
  // фидбек «на карте не удаётся кликнуть»: под pointer lock все клики достаются игровому канвасу.
  // Открываем — отпускаем мышь (как все панели), закрываем — просим захват обратно (был ли он;
  // браузер может отказать без жеста/после ESC — тогда подсказка видна и клик по игре возвращает захват)
  if(BMAP.on){ BMAP.relock=!!document.pointerLockElement; if(BMAP.relock&&document.exitPointerLock) document.exitPointerLock(); }
  else if(BMAP.relock){ BMAP.relock=false; try{ const pr=canvas.requestPointerLock(); if(pr&&pr.catch) pr.catch(()=>{}); }catch(err){} }
  hintSync();
  if(actx){ if(BMAP.on){ AUDIO_PAUSE=true; actx.suspend(); } else { AUDIO_PAUSE=false; actx.resume(); } }   // звук на паузе целиком (двигатель/радио); флаг — чтобы dingSound/initAudio/raceBeep не будили приостановленный контекст (аудит-3)
  // свежая база (после сноса/загрузки сейва) + ОДИН кадр мира под оверлеем: ветка BMAP
  // в frame() больше не рендерит каждый кадр (контракт п.29) — без этого канвас под
  // полупрозрачной пеленой останется старым/обнулится
  if(BMAP.on){ drawMinimapBase(); renderFrame(BLOOM.k); }
}
// видимость подсказки управления: только когда мышь свободна И ни одна панель/карта не открыты
let hintKey=null;
let hintOff=false;   // ФБ14-12: гарантированное скрытие подсказки — клик её гасит навсегда
function hintSync(){
  const on=!hintOff&&!locked&&!BMAP.on&&!MMENU.open&&!casino.open&&!shop.open&&!mission.open&&!CRUN.open&&!sto.open;
  if(on===hintKey) return; hintKey=on;
  document.getElementById('hint').style.opacity=on?1:0;
}
// внутренний троттл ~45 мс (образец mmNext): frame() зовёт bmapFrame каждый rAF, а канвас
// 880px перерисовываем ~22 раз/с — мир на паузе, чаще перерисовывать нечего (п.29)
let bmNext=0;
function bmapFrame(){
  const now=performance.now();
  if(now-bmNext<45) return;
  bmNext=now+45;
  drawMapDynamic(bmx,BSIZE,bbase,(MINX+MAPX)/2,(MINZ+MAXZ)/2,((MAPX-MINX)+4)/2,true);   // Задание Б: MAPX
}
// ============================================================
// НАВИГАТОР (п.6, фидбек «больницу/гонку на карте не найти»): клик/тап по
// большой карте ставит метку, маршрут идёт ПО ДОРОГАМ — город это сетка 52 м,
// кратчайший путь «уголком»: от игрока к ближайшей дороге, вдоль неё до
// линии цели, поворот, до дороги цели, к метке. На миникарте — пунктир и
// стрелка на краю круга (метка за пределами), HUD «МЕТКА · N М», на большой
// карте — подпись с расстоянием. Клик по метке или правый клик — убрать.
// ============================================================
const NAV={wp:null, pts:[], dist:0, nx:0, nz:1, far:false};
let navTxtPrev='';   // последняя строка HUD навигатора: textContent пишем только при смене (п.28)
const navEl=document.createElement('div'); navEl.id='navhud'; document.body.appendChild(navEl);
navEl.style.cssText='position:fixed;left:14px;bottom:236px;padding:5px 12px;border-radius:10px;background:rgba(8,10,14,.74);border:1px solid #4a3a5a;color:#e6b3ff;font:700 12px Arial,sans-serif;letter-spacing:.5px;display:none;pointer-events:none;z-index:5';
bmc.style.cursor='crosshair';
function roadIn(a,b){   // линия дороги, ближайшая к b внутри отрезка [a,b] (a — игрок, b — цель)
  // AUDIT: если внутри отрезка линий дорог НЕТ, старый CL прижимал к КРАЮ отрезка (a или b —
  // не-дорога), и маршрут шёл сквозь кварталы; теперь — к БЛИЖАЙШЕЙ линии k*P к отрезку
  let lo,hi,rl;
  if(b>=a){ lo=a; hi=b; rl=Math.floor(b/P)*P; }   // наибольшая линия <= b — как в старой ветке (ближайшая к b)
  else { lo=b; hi=a; rl=Math.ceil(b/P)*P; }        // наименьшая линия >= b — как в старой ветке
  if(rl>=lo&&rl<=hi) return rl;                    // линия внутри отрезка — поведение прежнее
  const loL=Math.floor(lo/P)*P, hiL=Math.ceil(hi/P)*P;   // линии сразу ниже/выше отрезка
  return (lo-loL<=hiL-hi)?loL:hiL;                 // AUDIT: ближайшая к отрезку линия вместо края
}
const _navS={v:false,line:0,x:0,z:0};   // scratch: navSnap зовётся каждым тиком навигатора — аллокаций на тик нет (п.28)
function navSnap(x,z){   // ближайшая дорога: вертикаль x=k·P или горизонталь z=k·P
  const rx=Math.round(x/P)*P, rz=Math.round(z/P)*P, dx=Math.abs(x-rx), dz=Math.abs(z-rz);
  if(dx<=dz){ _navS.v=true; _navS.line=rx; _navS.x=rx; _navS.z=z; }
  else { _navS.v=false; _navS.line=rz; _navS.x=x; _navS.z=rz; }
  return _navS;   // результат живёт только внутри текущего тика (navUpdate) — переиспользование безопасно
}
function navUpdate(){
  if(!NAV.wp) return;
  const ps=playerState, tx=NAV.wp.x, tz=NAV.wp.z;
  const A=navSnap(ps.x,ps.z), o=NAV.pts; o.length=0;
  o.push(ps.x,ps.z,A.x,A.z);
  // вдоль своей дороги до перпендикулярной дороги ПО ХОДУ движения (ближайшая к
  // цели внутри отрезка игрок–цель — без перелёта через цель), по ней до линии
  // цели, последний отрезок — прямо к метке. Длина = манхэттенской ± подход к дороге.
  if(A.v){ const zb=roadIn(A.z,tz); o.push(A.line,zb,tx,zb); }
  else { const xb=roadIn(A.x,tx); o.push(xb,A.line,xb,tz); }
  o.push(tx,tz);
  let d=0; for(let i=2;i<o.length;i+=2) d+=Math.hypot(o[i]-o[i-2],o[i+1]-o[i-1]);
  NAV.dist=d;
  let ix=tx, iz=tz;   // куда ехать: первая точка маршрута дальше 12 м
  for(let i=2;i<o.length;i+=2){ const dd=Math.hypot(o[i]-ps.x,o[i+1]-ps.z); if(dd>12){ ix=o[i]; iz=o[i+1]; break; } }
  const l=Math.hypot(ix-ps.x,iz-ps.z)||1; NAV.nx=(ix-ps.x)/l; NAV.nz=(iz-ps.z)/l;
  NAV.far=Math.hypot(tx-ps.x,tz-ps.z)>50;
  const navTxt='МЕТКА · '+Math.round(d)+' М';
  if(navTxt!==navTxtPrev){ navTxtPrev=navTxt; navEl.textContent=navTxt; }   // DOM — только при смене строки (п.28)
  if(Math.hypot(tx-ps.x,tz-ps.z)<7){ navClear(); showMsg('ТОЧКА ДОСТИГНУТА',2.5); coinSound(); }
}
function navSet(x,z){ NAV.wp={x:x,z:z}; navEl.style.display='block'; navUpdate(); dingSound(); }
function navClear(){ NAV.wp=null; NAV.pts.length=0; navEl.style.display='none'; }
bmc.addEventListener('click',e=>{
  if(!BMAP.on) return;   // скрытый канвас кликов не получает (страховка от синтетики)
  const r=bmc.getBoundingClientRect(), scl=BSIZE/((MAPX-MINX)+4);   // Задание Б: MAPX
  const px=(e.clientX-r.left)*BSIZE/r.width, pz=(e.clientY-r.top)*BSIZE/r.height;
  const wx=(px-BSIZE/2)/scl+(MINX+MAPX)/2, wz=(pz-BSIZE/2)/scl+(MINZ+MAXZ)/2;
  if(wx<MINX||wx>MAPX||wz<MINZ||wz>MAXZ) return;   // Задание Б: клик по восточной полосе разрешён
  if(NAV.wp&&Math.hypot(wx-NAV.wp.x,wz-NAV.wp.z)<9){ navClear(); showMsg('МЕТКА УБРАНА',1.5); return; }
  navSet(wx,wz);
});
bmc.addEventListener('contextmenu',e=>{ e.preventDefault(); if(NAV.wp){ navClear(); showMsg('МЕТКА УБРАНА',1.5); } });
const clockEl=document.getElementById('clock'), phaseEl=document.getElementById('phase');
const fpsEl=document.getElementById('fps'); let fpsN=0, fpsT=performance.now();
let mmNext=0, hudClock='', hudPhase='', carhudKey='';
let officeLit=false;  // офис уже «освещён» — гистерезис, чтобы не дёргать шейдеры туда-сюда
let arasakaLit=false; // то же для башни Arasaka (одна и та же лампа officeLights[0] переезжает между зданиями)

