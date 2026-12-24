// ============================================================
// NEON GRID — 12_story: сюжет «Стальной дождь»
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// STORY «СТАЛЬНОЙ ДОЖДЬ» — разговор с Джонни Сильверхендом на крыше
// Mindbox и финал. Отладочный вход — клавиша 7 (storyDebug): сразу с этой
// сцены, с выданной ракетницей. Хронометраж мира ведёт STORY (см. override
// t в frame()): активация докручивает время к закату, на диалоге закат
// почти стоит, по дороге к Arasaka всходит луна, штурм заморожен в ночи,
// на фьюзе светает — игрок выбегает наружу и видит взрыв с улицы, эпилог
// встречает рассветом («…чтобы наступило утро» — буквально).
// ============================================================
const STORY={on:false,state:'off',stateT:0,t:0,rate:0,timeOn:false,
  pass:false,det:false,detDropped:false,detPickup:null,
  fuse:-1,fusePrev:-1,charge:null,led:null,
  johnny:null,ember:null,vanished:false,dlgOn:false,dlgPaused:false,
  talkI:0,sel:0,boomT:0,epiT:0,finished:false,smokeT:0,
  talker:'j',script:null,brief:null,cassette:null,cassetteMk:null,courier:null,guards:null,
  caseDrop:null,finishT:0,johnnySaid:false,johnnySaidT:0,
  subQ:null,subT:0,elevPrevY:0,elevTalk:false,elevDown:false,elevRun:false};
function storySet(s){ STORY.state=s; STORY.stateT=0; }
// знаковый промежуток по кратчайшей дуге: долгий диалог мог увести t вперёд цели —
// мотать «через сутки» (сквозь утро и день) нельзя, поэтому к цели идём в обе стороны
function storyGap(tgt){ let g=(tgt-STORY.t)%1; if(g>0.5)g-=1; if(g<-0.5)g+=1; return g; }

// --- сценарий: {j} — реплика Джонни, {ch:[...]} — экран выбора (ответ игрока
//     подменяет узел своей репликой-ответом; выбор на продолжение не влияет) ---
const JSCRIPT=[
  {j:'Стой там. Стоя лучше видно, как она загорается.'},
  {j:'Каждый вечер они смотрят снизу и видят офис. Стекло, этажи, парковка. А это картотека. Просто очень высокая.'},
  {j:'Меня там держали. Один раз — и надолго. Слушай главное, раньше, чем спустишься. Под башней есть колодец — Микоши. Хранилище, куда они свозят цифровые личности со всего города: тысячи людей в файлах, рядами, как банки на полке. Микоши не убивает. Он переписывает. Спокойно, аккуратно, по кусочку. Ты ещё улыбаешься — а тебя уже нет.'},
  {ch:[
    {t:'Там брат моего бармена.',j:'Его линия. Офис — башня, башня — офис, каждый божий день. Твоя работа была его работой — пока ему не предложили перевод в центр, оклад втрое больше. Он улыбался, когда подписывал. Ты просто занял его место.'},
    {t:'Мне заплатили.',j:'И мне. Один раз, давно. <i>(поворачивает ладонь — металл ловит закат)</i> Смотри, чем заплатили. С тех пор хожу бесплатно.'},
    {t:'Кто ты такой?',j:'Тот, кто не успел. Хотел снести её первым — не вышло: остался внутри. Теперь сижу на чужих крышах и жду курьера посмелее.'}
  ]},
  {j:'И заметь: он ушёл сам. Никто не тащил. Двери там открываются в обе стороны — но наружу почему-то никто не выходит.'},
  {j:'Теперь о тебе. Коробки с восьмого этажа к башне — годами, по расписанию. Ты хоть раз заглядывал? То-то же. Внутри едут цифровые личности: человек целиком, от первого слова до последнего страха, переписанный в файл. Не органы, не железки — люди, только в цифре. Ты их нёс и не знал, что несёшь. Mindbox не злодей, не льсти ему: продал им свою «аналитику» целиком и не дочитал, что продаёт.'},
  {ch:[
    {t:'Я не знал.',j:'Никто не знал. На этом всё и стоит: коробка — роспись — домой. Первым узнаёт только колодец, а оттуда не возвращаются рассказывать.'},
    {t:'Откуда ты знаешь?',j:'Меня привезли в такой же коробке. Только без обратного адреса.'},
    {t:'Что мне делать?',j:'То, что умеешь: донести последний ящик. Этот они уже не распакуют.'}
  ]},
  {j:'И последнее — моё. Часть меня всё ещё там, внизу, в колодце. Тихая комната без дверей, тёплая. Сожжёшь ядро — сгорит и она. Я пришёл попросить об этом лично. Призраку легко: мне уже не больно. Почти.'},
  {j:'Дальше просто. Пропуск открывает верх. Там Адам — не охранник, а дверь: большая, хромированная, злая. Ракетница вскрывает её с трёх ударов. Но он встанет снова — у них там всё встаёт. Взял ключ — и вниз, без остановок.'},
  {j:'После закладки — тридцать секунд. Кабина, первый этаж, западная дверь, от стены подальше. Это всё, что нужно успеть.'},
  {j:'Город не станет лучше. Он станет на одну башню короче. Но иногда и этого хватает, чтобы наступило утро.'},
  {j:'Давай, самурай. И не смотри на вспышку. Обернёшься — увидишь, как она падает.'}
];

// --- добивание Адама: Джонни-голограмма у поверженного тела, короткий разговор.
//     Выборы на продолжение не влияют — как у Джонни на крыше ---
const JFINISH=[
  {j:'Крепкий, да? Я в своё время от него лёг точно так же. Разница — я не встал. По-настоящему не встал.'},
  {j:'Один выстрел в спину, между бронепластинами. Эту щель я запомнил пятьдесят лет назад — с того раза, когда не встал. Двадцать лет носил выстрел с собой. Долг возвращён.'},
  {ch:[
    {t:'Давай уже.',j:'Всё-таки ты. Я — призрак, мне остаётся только смотреть. И это лучший вид за пятьдесят лет.'},
    {t:'Сам стреляй.',j:'Рукой? Она у меня не для аплодисментов. Давай, самурай: твой город — твоя работа.'}
  ]},
  {j:'И ключ забери. Ему он больше не пригодится, а тебе внизу — к колодцу: отпереть Микоши и попрощаться.'}
];

// --- DOM диалога (субтитры внизу; тот же элемент — голос и эпилог) ---
const dlgEl=document.createElement('div'); dlgEl.id='dlg'; document.body.appendChild(dlgEl);
// тап в любое место панели листает реплику (строки выбора — свой клик): телефон
// не обязан целиться в кнопки кластера; на ПК мышь залочена — сюда не доходит
dlgEl.addEventListener('click',(e)=>{ if(!STORY.dlgOn) return; if(e.target.closest('.dopt')) return; dlgAdvance(); });   // гейт dlgOn: чужой клик не должен листать протухший сценарий (аудит-3)
const fuseEl=document.createElement('div'); fuseEl.id='fuse'; document.body.appendChild(fuseEl);
let dlgAutoT=0;
function dlgRender(){
  const nd=STORY.script[STORY.talkI];
  if(!nd){ dlgEl.style.display='none'; return; }
  dlgEl.className=STORY.talker==='b'?'dlg-b':'dlg-j';   // рамка/градиент под говорящего (как старые панели)
  if(nd.ch){
    let h='<div class="dp"><div class="dn">ТЫ</div></div><div class="dopt on">';
    for(let i=0;i<nd.ch.length;i++) h+='<div data-i="'+i+'"'+(i===STORY.sel?' class="sel"':'')+'>'+nd.ch[i].t+'</div>';
    dlgEl.innerHTML=h+'</div><div class="dkeys">W / S — ВЫБОР · E — ОТВЕТИТЬ · ТАП ПО СТРОКЕ НА ТЕЛЕФОНЕ</div>';
  } else {
    const who=STORY.talker==='b'?'БАРМЕН':'ДЖОННИ';
    dlgEl.innerHTML='<div class="dj"><div class="dn">'+who+'</div>'+nd.j+'</div><div class="dkeys">E — ДАЛЬШЕ</div>';
  }
  dlgEl.style.display='block';
  const opts=dlgEl.querySelectorAll('.dopt div');
  for(const o of opts) o.addEventListener('click',()=>{ STORY.sel=+o.dataset.i; dlgConfirm(); });   // тач: тап по строке
}
function dlgConfirm(){
  const nd=STORY.script[STORY.talkI];
  if(nd&&nd.ch){ STORY.script[STORY.talkI]={j:nd.ch[STORY.sel].j}; dlgRender(); }   // выборconsumed: реплика-ответ
}
function dlgAdvance(){
  const nd=STORY.script[STORY.talkI];
  if(nd&&nd.ch){ dlgConfirm(); return; }
  STORY.talkI++;
  if(STORY.talkI>=STORY.script.length) endTalk(); else dlgRender();
}
function dlgKey(e){
  const nd=STORY.script[STORY.talkI];
  if(nd&&nd.ch){
    const n=nd.ch.length;
    if(e.code==='ArrowUp'||e.code==='KeyW') STORY.sel=(STORY.sel+n-1)%n;
    else if(e.code==='ArrowDown'||e.code==='KeyS') STORY.sel=(STORY.sel+1)%n;
    else if(e.code==='KeyE'||e.code==='Enter'||e.code==='Space') dlgConfirm();
    else return true;
    dlgRender(); e.preventDefault(); return true;
  }
  if(e.code==='KeyE'||e.code==='Enter'||e.code==='Space'){ dlgAdvance(); e.preventDefault(); }
  return true;
}
function dlgSubtitle(name,text,dur){   // голос в голове: та же крупная панель, ввод не блокирует
  dlgEl.className=name.indexOf('ГОЛОС')>=0?'dlg-v':(name.indexOf('БАРМЕН')>=0?'dlg-b':'dlg-j');
  dlgEl.innerHTML='<div class="dj"><div class="dn">'+name+'</div>'+text+'</div>';
  dlgEl.style.display='block';
  dlgAutoT=dur||4;
}
// --- Очередь отложенных субтитров: реплики Джонни в кабине лифта (поездка ~11 с —
//     молчаливая кабина скучна, а лифт больше не «реактивный», реплики влезают).
//     Одноразовое событие — аллокации допустимы (как boomFx/дерез) ---
function storySubQueue(items){ STORY.subQ=items; STORY.subT=0; }
function updateStorySubs(dt){
  if(!STORY.subQ) return;
  STORY.subT+=dt;
  while(STORY.subQ.length&&STORY.subQ[0].t<=STORY.subT){
    const s=STORY.subQ.shift();
    dlgSubtitle('ДЖОННИ',s.txt,s.dur||4.5);
  }
  if(!STORY.subQ.length) STORY.subQ=null;
}
function endTalk(){
  STORY.dlgOn=false; dlgEl.style.display='none';
  if(STORY.brief==='finish'){ STORY.brief=null; adamFinisher(); return; }   // добивание Адама: свой хвост (talker='j', но это не крышный разговор)
  if(STORY.talker==='b'){   // разговор с барменом: завязка, брифинги глав или финал (по STORY.brief)
    const r=STORY.brief; STORY.brief=null;
    if(r==='ch2'){ storySet('ch2'); showMsg('ГЛАВА 2: ДЕНЬГИ НА ВОЙНУ',3); }
    else if(r==='ch3'){ storySet('ch3'); spawnCourier(); showMsg('ГЛАВА 3: КУРЬЕР',3); }
    else if(r==='done'){   // финал у бара, на рассвете над руинами — с финальным кадром
      money+=5000; updateMoneyHUD();
      STORY.finished=true; STORY.on=false; STORY.timeOn=false; STORY.state='done';
      // AUDIT (находка 6): модель компаньона свой сюжет отслужила — после 'done' она больше
      // не показывается, а ~20 её геометрий висели в сцене невидимыми навсегда («байка»
      // плодит свою модель сама через buildJohnny). johnnyGeoFree диспозит только
      // собственные геометрии buildJohnny (общие геометрии педов не трогает). JHOLO.g в
      // null и pairs чистим: повторный прогон (клавиша 7) соберёт свежую модель
      if(JHOLO.g){ johnnyGeoFree(JHOLO.g); scene.remove(JHOLO.g);
        JHOLO.g=null; JHOLO.pairs.length=0; JHOLO.on=false; JHOLO.mode='off'; JHOLO.elev=false; }
      startTime=performance.now()-STORY.t*DAY_SECONDS*1000;   // естественный цикл продолжится с этого же утра
      endCamStart();
      return;
    }
    else { storySet('ch1'); spawnCassette(); showMsg('ГЛАВА 1: ЖОРИН АРХИВ',3); }
    return;
  }
  storySet('moon');                                       // луна всходит, пока идёшь к башне
  // AUDIT (находка 2): ветка if(!WEAPONS[2].owned) УБРАНА — недостижима: к крышному
  // разговору ракетница гарантированно куплена (переход ch2->ch2b только при
  // WEAPONS[2].owned), а отладочный старт (клавиша 7) сам выдаёт РПГ (storyDebug)
  STORY.pass=true;                                        // «пропуск открывает верх»
  // отдельного «К ARASAKA. ВРЕМЯ ШТУРМА.» больше нет: цель в подсказке уже говорит то же
  // самое («К ARASAKA — ПОКА ВСХОДИТ ЛУНА»), две надписи об одном дублировали друг друга
}
function barmanTalk(script,after){   // очный разговор у стойки: after — state по завершении
  STORY.on=true; STORY.talker='b'; STORY.script=script; STORY.brief=after;
  STORY.talkI=0; STORY.sel=0; STORY.dlgOn=true; storySet('talkb'); dlgRender();
}

// --- завязка у бармена: короткий разговор, дальше — главы. Диалог переиспользует
//     ту же панель #dlg (talker='b', свой скрипт). Никаких «телефонных» субтитров:
//     каждый брифинг — очный, цель «вернись к бармену» ---
const BSCRIPT=[
  {j:'Слышал, что случилось с моим братом? Нет? Тогда слушай — это быстро.'},
  {ch:[
    {t:'Расскажи.',j:'Хороший мальчик. Он водил маршрут — офис Mindbox до башни Arasaka, каждый день. Год назад ему предложили «перевод в центр», оклад втрое больше. С тех пор — тишина.'},
    {t:'Мне некогда.',j:'Все вы куда-то спешите. Он тоже спешил. Дослушай — это две минуты, а у него их больше нет.'}
  ]},
  {j:'Я нанял мужика с дачи — Жора год снимал башню на камеру. Кассета лежит у него. Принеси мне её, и я скажу, что делать дальше.'}
];
const BSCRIPT2=[   // принёс кассету
  {j:'Дай сюда… минуту. *щёлк-щёлк* Так. Так-так-так.'},
  {j:'Дай скажу прямо — на плёнке этому не верят. В коробках не органы и не железки. Там едут люди. Целиком. Mindbox сканирует голову: память, привычки, страх — и получает цифровую личность, файл, в котором человек есть весь. Вот эти файлы в коробках и едут к башне, с накладными на «перевод в центр». Товар, у которого было имя.'},
  {ch:[
    {t:'Откуда они берутся?',j:'Из офисов, вестимо. Из твоего тоже: коробки с восьмого этажа — ты их сам носил, дружок. Год расписывался за людей и думал, что несёшь бумагу.'},
    {t:'Я всё понял.',j:'Ничего ты не понял. Но поймёшь. Это выше, чем ты думаешь, и глубже, чем кажется.'}
  ]},
  {j:'Чтобы дойти до самого низа, нужна ракетница. Не спрашивай почему. Купи — и приходи. GUNS 24/7 на западе; денег не хватает — в городе полно казино, гонок и чужих машин.'}
];
const BSCRIPT3=[   // купил ракетницу
  {j:'Покажи… ага. Тяжёлая, злобная. Красивая.'},
  {j:'Теперь про карту. Каждый день их курьер таскает от клуба к башне — чёрный костюм, красный кейс, по линии туда-обратно. В кейсе пропуск. Без него дальше холла не пустят.'},
  {ch:[
    {t:'И просто взять?',j:'Он не охранник, он почтальон. Грохнешь — кейс валяется у тела, карта всё равно твоя. Но проще подойти и взять. Вежливо.'},
    {t:'Где его искать?',j:'Линия от дачи к башне, целый день. Пропустил — развернётся, никуда не денется.'}
  ]},
  {j:'И последнее. Возьмёшь карту — не удивляйся, если вечером потянет на крышу твоего офиса. Просто не опаздывай.'}
];
const BSCRIPT4=[   // финал: пришёл живым после взрыва
  {j:'Живой. Я видел вспышку от бара — на секунду решил, что это всё-таки ты. В смысле — всё.'},
  {ch:[
    {t:'Мне Джонни помог.',j:'Джонни?.. Не знаю такого. Хотя постой — брат ещё упоминал: курьеры видели на крыше вашего офиса мужика с серебряной рукой. Сидит и смотрит на башню. Я считал это байкой. Похоже, зря.'},
    {t:'Я справился сам.',j:'Не скромничай. Впрочем… если тебе кто и помогал — я не спрашиваю кто. Некоторые помогают молча.'}
  ]},
  {j:'Вот твои пять тысяч. И знаешь, что смешно? Впервые за год я не смотрю на эту башню. Утро как утро.'}
];
function spawnCassette(){   // кассета на крыльце домика Жоры (двор дачи, ось линии z=234)
  const grp=new THREE.Group();
  grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.26,0.16,0.12),stdMat(0x14161a,0.5)));
  const lb=new THREE.Mesh(new THREE.BoxGeometry(0.27,0.05,0.13),stdMat(0xd0111b,0.4));
  lb.position.y=0.02; grp.add(lb);
  const mk=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff2233,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false}));
  mk.scale.setScalar(0.35); mk.position.y=0.5; grp.add(mk);   // красный маячок, чтобы найти с расстояния
  grp.position.set(290.2,PLAT_H+0.12,234);
  scene.add(grp); STORY.cassette=grp; STORY.cassetteMk=mk;
}
function spawnCourier(){   // курьер с красным кейсом ходит по линии к башне (двусторонне)
  // ЖИВЁТ В ПУЛЕ peds (flag courier): пули/взрывы/машины работают штатно — «грохнуть
  // курьера» больше не ломает прохождение, кейс падает у тела (killPed → spawnCaseDrop)
  const {g,parts}=makeHuman(true);
  const dk=stdMat(0x191b20,0.8);
  for(const c of g.children){ if(c.isMesh&&c.geometry===torsoGeo) c.material=dk; }
  parts.legL.children[0].material=dk; parts.legR.children[0].material=dk;
  parts.armL.children[0].material=dk; parts.armR.children[0].material=dk;
  const kase=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.32,0.12),stdMat(0x8e1620,0.35,{metalness:0.5}));
  kase.position.set(0,-0.55,0.12); parts.armL.add(kase);
  g.position.set(314,PLAT_H,234); g.rotation.y=Math.PI/2;
  scene.add(g);
  const rec={g,parts,courier:true,dir:1,phase:Math.random()*9,down:0,fall:0,vis:true,sh:true,
    spd:0,y:PLAT_H,s:0,per:1,x0:0,x1:1,z0:0,z1:1};
  rec.g.userData.pedIdx=peds.length;   // пули находят педа по pedIdx (начальная простановка выше прошла)
  peds.push(rec);
  STORY.courier=rec;
}
function courierAI(p,dt){   // та же линия x 300–326 по z=234, что была в updateStory
  p.g.position.y=p.y;
  p.g.position.x+=p.dir*1.35*dt;
  if(p.g.position.x>326){ p.dir=-1; p.g.rotation.y=-Math.PI/2; }
  if(p.g.position.x<300){ p.dir=1; p.g.rotation.y=Math.PI/2; }
  p.phase+=dt*5;
  const s=Math.sin(p.phase)*0.5;
  p.parts.legL.rotation.x=s; p.parts.legR.rotation.x=-s;
  p.parts.armR.rotation.x=-s*0.7;   // левая с кейсом — почти неподвижна
  p.parts.armL.rotation.x=-0.1;
}
function spawnCaseDrop(x,z){   // кейс выпал из рук убитого курьера: красный, с маячком — найдёшь и у тела
  const grp=new THREE.Group();
  grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.42,0.14,0.32),stdMat(0x8e1620,0.35,{metalness:0.5})));
  const mk=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff2233,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false}));
  mk.scale.setScalar(0.4); mk.position.y=0.5; grp.add(mk);
  grp.position.set(x,PLAT_H+0.09,z); grp.rotation.z=0.18;
  scene.add(grp);
  STORY.caseDrop={m:grp,mk};
}
function storyTakeMap(){   // карта в руках — общий хвост для «взял у живого» и «поднял у тела»
  coinSound(); storySet('sunset');
  STORY.timeOn=true; STORY.t=((performance.now()-startTime)/1000)%DAY_SECONDS/DAY_SECONDS; STORY.rate=4;
  // не «записка в кейсе» (с чего бы курьеру Arasaka таскать приглашение на
  // крышу?) — кассету сменяет ГОЛОС: энграмма уже в голове, бармен это предсказал
  dlgSubtitle('ГОЛОС В ГОЛОВЕ','«Кассета у бармена, карта у тебя. Крыша Mindbox. После заката. Не опаздывай, самурай.»',7);
  showMsg('ГЛАВА 3.5: РАЗГОВОР НА КРЫШЕ',3);
}
// AUDIT (находка 4, дедупликация): ствол в правую руку + тонировка костюма — дословный
// дубль в spawnLobbyGuards и spawnGangs. Ноги красятся только у охраны холла (флаг legs):
// у банды штаны остаются дефолтные — поведение каждого спавна сохранено. Геометрия ствола
// свежая на каждый вызов (маленькая коробка) — как и было до дедупликации.
function pedArmed(g,parts,mat,legs){
  for(const c of g.children){ if(c.isMesh&&c.geometry===torsoGeo) c.material=mat; }
  parts.armL.children[0].material=mat; parts.armR.children[0].material=mat;
  if(legs){ parts.legL.children[0].material=mat; parts.legR.children[0].material=mat; }
  const gun=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.09,0.16),stdMat(0x0b0c0e,0.4,{metalness:0.6}));
  gun.position.set(0,-0.56,0.07); parts.armR.add(gun);
}
// --- охрана холла Arasaka: двое «простеньких» с пистолетами, появляются ТОЛЬКО на
//     фазе штурма (обратный заход в лобби больше не пустой). Живут в общем пуле peds
//     (flag guard) — пули/взрывы/killPed работают бесплатно; после смерти не встают. ---
function spawnLobbyGuards(){
  if(arasaka.dead||STORY.guards) return;
  STORY.guards=[];
  const suit=stdMat(0x17191f,0.85), tie=stdMat(0xd0111b,0.5);
  for(const [gx,gz] of [[334.2,233.6],[343.4,237.2]]){   // один у входа, один у шахты лифта
    const {g,parts}=makeHuman(true); scene.add(g);
    pedArmed(g,parts,suit,true);   // AUDIT (находка 4): тонировка + ствол — общий хелпер pedArmed
    const tk=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.3,0.015),tie);
    tk.position.set(0,1.2,0.215); tk.rotation.x=0.06; g.add(tk);   // красный галстук — «фирменный» цвет (z больше радиуса торса)
    g.position.set(gx,PLAT_H,gz); g.rotation.y=Math.PI/2;          // лицом к западному входу
    const rec={g,parts,guard:true,y:PLAT_H,hx:gx,hz:gz,phase:Math.random()*9,down:0,fall:0,vis:true,sh:true,
      spd:2.2,fireCd:R(0.8,1.6),s:0,per:1,x0:0,x1:1,z0:0,z1:1};    // s/per/x0.. — заглушки неиспользуемой ветки периметра
    rec.g.userData.pedIdx=peds.length;   // начальная простановка pedIdx выше уже прошла: без этого пули не найдут охранника
    peds.push(rec); STORY.guards.push(rec);
  }
}
// moon→assault: общий вход штурма — три строки (голограмма у входа + реплика + сообщение).
// Вынесены из ДВУХ ветвей case 'moon' (приход игрока к башне и таймер) — дубль был дословным.
function stormEnter(){
  if(ENDCAM&&ENDCAM.on) return;   // ФБ104b: летит финальная камера — стадийный хинт штурма НЕ перетирает титр «СТАЛЬНОЙ ДОЖДЬ · ЗАВЕРШЁН» (флейк-замер johnny + для игрока титр важнее хинта)
  johnnyHoloShow(327.8,PLAT_H,234.2,-Math.PI/2);   // встречает у входа в холл
  dlgSubtitle('ДЖОННИ','Давай устроим вечеринку, как в 2023-м.',6);
  showMsg('ШТУРМ. АДАМ ЖДЁТ НА ВЕРХНЕМ ЭТАЖЕ',4);
}

// --- БАНДЫ ВО ДВОРАХ: 6 групп по 3 в свободных «карманах» между домами (точки
//     найдены сканированием коллизий). Цвет курток — своя масть у каждой группы,
//     ствол в руке. ИИ = guardAI с их дистанциями: подошёл ближе ~15 м на виду —
//     раскрывают огонь, отошёл — возвращаются на пост. Убил — деньги/звезда как
//     за обычного педа; через 8 с встаёт и живёт дальше ---
function spawnGangs(){
  // дворы — самые открытые площадки 9×9 (скан коллизий, 49/49 свободных клеток):
  // SW-угол, NE-угол, юг, центр-юг, центр, юго-восток. Старые точки были узкими
  // «коридорами» между домами — бойцы стояли зажаты (фидбек)
  const GANGS=[['0_8',0x9d1c2e],['7_0',0x1f6f43],['2_7',0xd88a1f],
               ['5_5',0x5a3fa0],['4_6',0x2266aa],['6_8',0x8a8f2f]];
  for(const [key,col] of GANGS){
    const ctr=GANG_YARD_CTR[key]; if(!ctr) continue;
    const gx=ctr[0], gz=ctr[1];
    const gh={x:gx,z:gz,seen:false,cleared:false,members:[]}; GANG_HOMES.push(gh);   // members — «зачистили всех» считать по списку
    const jk=fabMat('knit',col);   // масть банды — трикотажная куртка (цвет = множитель)
    // двор — не квадрат: рассадка по РЕАЛЬНО свободным точкам вокруг центра
    // (жёсткие офсеты втыкались в стены узких дворов — фидбек «зажаты в коридор»)
    const spots=[];
    for(let r2=0;r2<=4.2&&spots.length<3;r2+=0.8){
      for(let a=0;a<6.283;a+=0.45){
        const mx=gx+Math.cos(a)*r2, mz=gz+Math.sin(a)*r2;
        const c=collide(mx,mz,0.5,0.2);
        if(c[0]!==mx||c[1]!==mz) continue;
        let ok=true;
        for(const sp of spots) if(Math.hypot(mx-sp[0],mz-sp[1])<1.4) ok=false;
        if(ok){ spots.push([mx,mz]); break; }
      }
    }
    while(spots.length<3) spots.push([gx,gz]);
    for(const [mx,mz] of spots){
      const {g,parts}=makeHuman(true); scene.add(g);
      pedArmed(g,parts,jk,false);   // AUDIT (находка 4): тонировка + ствол — общий хелпер (без ног: у банды штаны дефолтные)
      g.position.set(mx,PLAT_H,mz); g.rotation.y=Math.random()*6.28;
      const rec={g,parts,gang:true,home:gh,y:PLAT_H,hx:mx,hz:mz,phase:Math.random()*9,down:0,fall:0,vis:true,sh:true,
        spd:2.3,fireCd:R(1.0,2.0),s:0,per:1,x0:0,x1:1,z0:0,z1:1};
      rec.g.userData.pedIdx=peds.length;   // простановка как у охраны: пули ищут педа по pedIdx
      gh.members.push(rec);
      peds.push(rec);
    }
  }
}
const GANG_HOMES=[];   // для миникарты и подсказки «во дворе банда»
spawnGangs();

// --- Джонни: детальная модель на базе makeHuman — со ШЕЕЙ (у базовой головы её
//     нет), бомбером поверх рубашки, авиаторами, эспаньолкой, волосами до плеч,
//     двухсегментной серебряной правой рукой с суставами и сигаретой.
//     Не регистрируем в peds: призрак — обычная ветка ходьбы ему не нужна. ---
function buildJohnny(){
  const {g,parts}=makeHuman(true);
  const jacket=stdMat(0x191b20,0.75), jeans=stdMat(0x1e2733,0.9),
        boot=stdMat(0x0d0e11,0.5,{metalness:0.25}), skin=stdMat(0xd9a06b,0.9),
        chrome=stdMat(0xb9bec8,0.22,{metalness:0.95}), darkChrome=stdMat(0x6f7680,0.3,{metalness:0.9}),
        hairM=stdMat(0x241d16,0.95);
  const add=(geo,mat,x,y,z,parent)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); (parent||g).add(m); return m; };
  // торс: стандартное туловище пешехода СКРЫТО — круглый цилиндр (r0.24) торчал
  // из-под box-куртки (глубина 0.18) животом и спиной, выглядело «два туловища».
  // Весь корпус теперь — сам бомбер: одна коробка от пояса до воротника
  const torso=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo);
  if(torso) torso.visible=false;
  add(new THREE.BoxGeometry(0.56,0.62,0.36),jacket,0,1.16,0);
  add(new THREE.BoxGeometry(0.58,0.1,0.38),jacket,0,0.92,0);
  add(new THREE.BoxGeometry(0.045,0.5,0.02),darkChrome,0,1.17,0.185);
  const collar=add(new THREE.BoxGeometry(0.46,0.1,0.4),jacket,0,1.45,0); collar.rotation.x=-0.3;
  // ШЕЯ (её не было у базовой модели — голова «парила»)
  add(new THREE.CylinderGeometry(0.055,0.07,0.14,6),skin,0,1.6,0);
  // голова: нос, глаза, брови, уши, эспаньолка, волосы назад до плеч, авиаторы
  const head=g.children.find(c=>c.isMesh&&c.geometry===headGeo);
  if(head) head.material=skin;
  add(new THREE.BoxGeometry(0.05,0.08,0.05),skin,0,1.665,0.14);
  for(const sx of [-1,1]){
    add(new THREE.BoxGeometry(0.045,0.022,0.02),stdMat(0x0f1216,0.5),sx*0.052,1.695,0.135);
    add(new THREE.BoxGeometry(0.035,0.014,0.03),hairM,sx*0.052,1.722,0.128);
    add(new THREE.BoxGeometry(0.02,0.07,0.045),skin,sx*0.135,1.66,0);
  }
  add(new THREE.BoxGeometry(0.085,0.1,0.05),hairM,0,1.615,0.115);
  const hair=g.children.find(c=>c.isMesh&&c.geometry&&c.geometry.parameters&&c.geometry.parameters.radius===0.15);
  if(hair){ hair.material=hairM; hair.scale.set(1.18,0.95,1.18); }
  add(new THREE.BoxGeometry(0.26,0.32,0.14),hairM,0,1.57,-0.1);
  add(new THREE.BoxGeometry(0.22,0.05,0.03),stdMat(0x0a0b0d,0.2,{metalness:0.7}),0,1.695,0.128);
  // руки: левая — куртка; правая — СЕРЕБРО в ДВА сегмента (плечо + локоть-пивот с
  // предплечьем/кистью/сигаретой): анимация курения сгибает локоть, сигарета у лица
  parts.armL.children[0].material=jacket;
  parts.armR.children[0].visible=false;
  const armR=parts.armR, elbow=new THREE.Object3D();
  elbow.position.set(0,-0.26,0); armR.add(elbow);
  add(new THREE.CylinderGeometry(0.055,0.05,0.24,8),chrome,0,-0.12,0,armR);   // плечо
  add(new THREE.SphereGeometry(0.055,8,6),chrome,0,0,0,elbow);                // локоть-сустав
  add(new THREE.CylinderGeometry(0.045,0.04,0.2,8),darkChrome,0,-0.11,0,elbow); // предплечье
  add(new THREE.BoxGeometry(0.07,0.1,0.13),chrome,0,-0.26,0.02,elbow);       // кисть
  add(new THREE.BoxGeometry(0.06,0.024,0.14),darkChrome,0,-0.3,0.05,elbow);  // пальцы
  g.userData.elbowR=elbow;
  // ноги: джинсы + ботинки
  for(const lp of [parts.legL,parts.legR]){
    lp.children[0].material=jeans;
    add(new THREE.BoxGeometry(0.11,0.09,0.23),boot,0,-0.88,0.05,lp);
  }
  // сигарета: белая палочка + живой уголёк (спрайт, не свет — invariant 3)
  const cig=add(new THREE.CylinderGeometry(0.009,0.009,0.1,6),stdMat(0xe8e4da,0.7),0,-0.33,0.1,elbow);
  cig.rotation.x=Math.PI/2-0.45;
  const emb=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff6a2a,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.85}));
  emb.scale.setScalar(0.1); emb.position.set(0,-0.37,0.14); elbow.add(emb);
  STORY.ember=emb;
  // сидит НА восточном парапете крыши Mindbox (стена 248.05–248.55, верх ROOF+0.9),
  // лицом к Arasaka; ноги свисают наружу. Центр над стеной + «попка» на верхушке:
  // раньше висел на 7 см внутри парапета — был утоплен в него по пояс
  g.position.set(248.3,OFFICE_ROOF+0.05,234); g.rotation.y=Math.PI/2;
  parts.legL.rotation.x=-1.52; parts.legR.rotation.x=-1.28;
  parts.armL.rotation.x=-0.38;
  armR.rotation.x=-0.55; elbow.rotation.x=-0.55;   // рука расслабленно согнута, сигарета у бедра
  g.traverse(o=>{ if(o.isMesh) o.castShadow=false; });   // призрак тени не отбрасывает
  g.userData.armR=parts.armR;   // для анимации курения (updateStory дёргает оба сустава)
  g.userData.elbowR=elbow; g.userData.armL=parts.armL; g.userData.legL=parts.legL; g.userData.legR=parts.legR;
  g.userData.cigM=cig;          // компаньону сигарета не нужна — прячем при заимствовании
  scene.add(g); STORY.johnny=g;
}
// Разборка фигуры: геометрии makeHuman ОБЩИЕ (пул педов) — не трогаем; всё, что buildJohnny
// создал сам (~20 коробок/цилиндров/сфер + спрайт уголька), — диспозим. Иначе каждый вызов
// (сюжетный дерез, «байка» каждый день) оставлял бы ~20 GPU-буферов в висении (аудит-3)
const PED_SHARED_GEO=new Set([torsoGeo,torsoGeoF,headGeo,hairGeo,legGeo,armGeo,breastGeo,hairLongGeo,bikiniBottomGeo]);
function johnnyGeoFree(g){ if(!g) return; g.traverse(o=>{
  if(o.isMesh&&o.geometry&&!PED_SHARED_GEO.has(o.geometry)) o.geometry.dispose();
  if(o.isSprite&&o.material) o.material.dispose(); }); }
// дымок сигареты Джонни: редкие мелкие спрайты (шинный SMOKE-пул привязан к асфальту y=0.45 — не годится)
const jPuffs=[];
function puffSmokeMaybe(){
  if(jPuffs.length>5) return;
  const from=STORY.ember.getWorldPosition(new THREE.Vector3());   // событие раз в ~6 с — аллокация приемлема
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,color:0x9aa0a8,transparent:true,opacity:0.35,depthWrite:false}));
  s.position.copy(from); s.scale.setScalar(0.25); scene.add(s);
  jPuffs.push({s,t:0});
}

// --- Джонни-КОМПАНЬОН на штурме (как в оригинале): стоячая циан-голограмма — тот же
//     силуэт, что рассыпался на крыше, но цельный. Три выхода: у тела Адама (добивание
//     с диалогом), у ядра Микоши при закладке, на улице после взрыва. Призрак: без
//     коллайдеров и тени, один общий материал — мерцание меняет opacity сразу у всех. ---
const JHOLO={g:null,on:false,mode:'off',t:0,elev:false,pairs:[]};   // elev: пассажир (едет с кабиной)
const jholoGhostMat=new THREE.MeshBasicMaterial({color:0x6fd8ff,transparent:true,opacity:0.9,
  toneMapped:false,depthWrite:false,fog:false});
// --- Джонни-КОМПАНЬОН: НАСТОЯЩАЯ модель (та же сборка, что на крыше: хром-рука,
//     авиаторы, нормальные волосы — фидбек «голова нормальная, остальное голограмма,
//     волосы уродские»). Появляется ОБРАТНЫМ дерезом (циан-энграмма собирается),
//     исчезает тем же дерезом, что на крыше; пока он есть — как живой: без
//     прозрачности и мерцания. Призрак: без тени и коллизий. ---
function jholoGhost(on){   // свап материалов: циан-голограмма <-> живой
  for(const pr of JHOLO.pairs) pr.m.material=on?jholoGhostMat:pr.mat;
}
function johnnyHoloShow(x,y,z,yaw){
  if(!JHOLO.g){
    buildJohnny();                             // полная модель, один раз на игру
    JHOLO.g=STORY.johnny; STORY.johnny=null;   // сюжету крышный Джонни больше не принадлежит
    if(STORY.ember){ STORY.ember.visible=false; STORY.ember=null; }
    JHOLO.g.traverse(o=>{ if(o.isMesh) JHOLO.pairs.push({m:o,mat:o.material}); });
  }
  const g=JHOLO.g, ud=g.userData;
  g.position.set(x,y,z); g.rotation.y=yaw;
  ud.legL.rotation.x=0.05; ud.legR.rotation.x=-0.05;      // сидящий на парапете → стоя
  ud.armL.rotation.x=-0.12;
  ud.armR.rotation.x=-0.35; ud.elbowR.rotation.x=-0.2;    // правая небрежно согнута
  if(ud.cigM) ud.cigM.visible=false;
  g.visible=true; JHOLO.on=true; JHOLO.mode='appear'; JHOLO.t=0;
  jholoGhost(true); jholoGhostMat.opacity=0;
  engramSound();
}
function jholoOff(){ if(JHOLO.g) JHOLO.g.visible=false; jholoGhost(false); JHOLO.g.scale.set(1,1,1); JHOLO.on=false; JHOLO.mode='off'; }
function johnnyHoloHide(fade){   // fade=true: дерез как на крыше, false: мгновенно
  if(!JHOLO.on||!JHOLO.g) return;
  if(fade){ JHOLO.mode='derez'; JHOLO.t=0; jholoGhost(true); jholoShards(); engramSound(); return; }
  jholoOff();
}
const jholoShardsArr=[];
function jholoShards(){   // осколки-энграмма при исчезновении (одноразовое событие)
  const p=JHOLO.g.position;
  for(let i=0;i<36;i++){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0x6fd8ff,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.8}));
    sp.position.set(p.x+(Math.random()*2-1)*0.4, p.y+0.2+Math.random()*1.5, p.z+(Math.random()*2-1)*0.4);
    sp.scale.setScalar(0.14+Math.random()*0.18); scene.add(sp);
    jholoShardsArr.push({s:sp,v:0.6+Math.random()*0.6,t:0});
  }
}
function updateJohnnyHolo(dt){
  if(!JHOLO.on||!JHOLO.g) return;
  JHOLO.t+=dt;
  if(JHOLO.mode==='appear'){   // обратный дерез: собирается из циана, к 1.6 с — живой
    const q=Math.min(JHOLO.t/1.6,1);
    jholoGhostMat.opacity=q*(0.75+0.2*Math.sin(JHOLO.t*40));
    JHOLO.g.scale.x=1+(Math.random()*2-1)*(1-q)*0.25;
    JHOLO.g.visible=Math.random()>0.06*(1-q);
    if(q>=1){ jholoGhost(false); JHOLO.g.scale.set(1,1,1); JHOLO.g.visible=true; JHOLO.mode='live'; }
    return;
  }
  if(JHOLO.mode==='derez'){    // тот же дерез, что на крыше: глитч, вытяжение, осколки
    const q=Math.min(JHOLO.t/2.2,1);
    jholoGhostMat.opacity=Math.max(0,0.9*(1-q));
    JHOLO.g.scale.x=1+(Math.random()*2-1)*0.3;
    JHOLO.g.visible=Math.random()>0.1;
    if(q>0.55) JHOLO.g.scale.y=1+(q-0.55)*1.7;
    if(q>=1) jholoOff();
    return;
  }
}
// осколки доживают свою секунду поверх любых режимов
function jholoShardsTick(dt){
  for(let i=jholoShardsArr.length-1;i>=0;i--){ const it=jholoShardsArr[i]; it.t+=dt;
    it.s.position.y+=it.v*dt; it.s.material.opacity=0.8*(1-it.t/1.8);
    if(it.t>1.8){ scene.remove(it.s); it.s.material.dispose(); jholoShardsArr.splice(i,1); } }
}

function storyDebug(){   // клавиша 7: старт сюжета прямо с крышной сцены
  if(STORY.on) return;
  STORY.on=true; STORY.timeOn=true; storySet('sunset');
  STORY.guards=null;   // повторный прогон отладки: охрана холла сможет заспавниться заново
  // повторный прогон после полного прохождения: всё одноразовое — заново
  STORY.vanished=false; STORY.det=false; STORY.detDropped=false; STORY.detPickup=null;
  STORY.courier=null; STORY.cassette=null; STORY.caseDrop=null;
  STORY.elevTalk=false; STORY.elevDown=false; STORY.elevRun=false; STORY.dlgPaused=false;
  // AUDIT (находка 5, дополнение): одноразовые флаги реплики взрыва — иначе на повторе
  // «норм бахнуло» не повторится, а протухший счётчик johnnySaidT мог погасить компаньона
  // в самом начале повторного штурма (johnnyHoloHide сработал бы по свежей голограмме)
  STORY.johnnySaid=false; STORY.johnnySaidT=0; STORY.boomT=0;
  // AUDIT (находка 5, Адам): после полного прогона Адам мёртв/добит (down=1e9, тело
  // снято со сцены adamFinisher) — добивание-E недоступно (!ADAM.dead) и ключ Микоши
  // не выпадет (killPed-страховка и adamFinisher гейтятся тем же) — сюжет застрял бы у
  // ядра. Респаун: hp, поза (тело лежало rotation.x=1.5), тело в сцену (добивание его
  // снимало). Если башню снесли (кнопка 6, arasaka.dead) — оставляем мёртвым: сюжет там
  // и без того не завершится (ядро гейтится !arasaka.dead), лишний респаун не нужен
  if(ADAM&&!arasaka.dead){
    ADAM.dead=false; ADAM.down=0; ADAM.fall=0; ADAM.g.rotation.x=0;
    ADAM.hp=ADAM.hpMax; ADAM.warned=false; ADAM.hitCd=0; ADAM.vis=true; ADAM.kb=null;
    if(!ADAM.g.parent) scene.add(ADAM.g);   // после добивания тело было снято со сцены
    drawAdamBar();   // полоска hp не перерисуется сама (рисовать по событиям) — обновляем явно
  }
  STORY.talker='j'; STORY.script=JSCRIPT; STORY.finished=false;
  STORY.t=((performance.now()-startTime)/1000)%DAY_SECONDS/DAY_SECONDS;   // подхват текущего времени
  STORY.rate=4;
  WEAPONS[1].owned=true; WEAPONS[2].owned=true;
  money=Math.max(money,5000); updateMoneyHUD();
  showMsg('ОТЛАДКА СЮЖЕТА: КРЫША MINDBOX — ОН ЖДЁТ У КРАЯ',5);
}
// --- исчезновение Джонни: энграмма «дерезится» — силуэт синеет, глитчится и
//     рассыпается снизу вверх цифровыми осколками. Одноразовое событие (как boomFx):
//     общий holo-материал на все меши + короткоживущие спрайты-осколки, в конце всё
//     dispose. Возвращать исходные материалы не нужно — он уходил навсегда. ---
const JV={on:false,t:0,g:null,holo:null,embM:null,parts:[],box:null,px:0,py:0,pz:0};
function engramSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  for(const [f0,f1,d0] of [[1350,4300,0],[2000,5400,0.09]]){   // два расходящихся свипа — «цифровой» срыв
    const o=actx.createOscillator(), g=actx.createGain();
    o.type='sawtooth'; o.frequency.setValueAtTime(f0,t0+d0); o.frequency.exponentialRampToValueAtTime(f1,t0+d0+0.5);
    g.gain.setValueAtTime(0.03,t0+d0); g.gain.exponentialRampToValueAtTime(0.001,t0+d0+0.55);
    o.connect(g); g.connect(actx.destination); o.start(t0+d0); o.stop(t0+d0+0.6);
  }
}catch(e){} }
function johnnyDissolve(){
  const g=STORY.johnny; if(!g) return;
  JV.on=true; JV.t=0; JV.g=g; JV.parts.length=0;
  JV.px=g.position.x; JV.py=g.position.y; JV.pz=g.position.z;
  JV.holo=new THREE.MeshBasicMaterial({color:0x3fd6ff,transparent:true,opacity:0.92,toneMapped:false,fog:false});
  JV.embM=null;
  g.traverse(o=>{ if(o.isMesh) o.material=JV.holo; });
  if(STORY.ember){ JV.embM=new THREE.SpriteMaterial({map:glowT,color:0x3fd6ff,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false}); JV.embM.toneMapped=false; STORY.ember.material=JV.embM; }
  g.updateMatrixWorld(true);
  JV.box=new THREE.Box3().setFromObject(g);
  engramSound();
}
function updateJohnnyDissolve(dt){
  if(!JV.on) return;
  JV.t+=dt;
  const g=JV.g, D=2.4, k=Math.min(1,JV.t/D);
  if(k>=1){
    scene.remove(g); johnnyGeoFree(g);
    for(const q of JV.parts){ scene.remove(q.s); q.s.material.dispose(); }
    JV.parts.length=0; JV.holo.dispose(); if(JV.embM) JV.embM.dispose();
    STORY.ember=null; JV.on=false;
    return;
  }
  const gl=0.25+k*0.75;                                  // глитч нарастает к концу
  g.position.x=JV.px+(Math.random()-0.5)*0.07*gl;        // цифровая дрожь силуэта
  g.position.z=JV.pz+(Math.random()-0.5)*0.05*gl;
  g.scale.y=1+k*0.22;                                    // силуэт вытягивает вверх при «дерезе»
  g.scale.x=1+(Math.random()<0.35?(Math.random()-0.5)*0.3*gl:0);   // рывковые сплющивания кадра
  g.visible=Math.random()>0.22*k;                        // мерцание: редкие кадры «пропаданий»
  JV.holo.opacity=0.92*(1-k*k);
  if(JV.embM) JV.embM.opacity=(Math.random()>0.4?0.9:0.2)*(1-k);
  const b=JV.box, H=b.max.y-b.min.y;
  if(JV.parts.length<64&&Math.random()<0.75){            // осколки: нижние слои сыпятся первыми — дерез снизу вверх
    const m=new THREE.SpriteMaterial({map:glowT,color:0x3fd6ff,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false});
    m.toneMapped=false;
    const s=new THREE.Sprite(m);
    s.scale.setScalar(R(0.05,0.13));
    s.position.set(R(b.min.x,b.max.x),b.min.y+Math.random()*H*(0.3+0.7*k),R(b.min.z,b.max.z));
    scene.add(s);
    JV.parts.push({s,vx:R(-0.25,0.25),vy:R(0.7,2.1),vz:R(-0.25,0.25),t:0,life:R(0.6,1.1)});
  }
  for(let i=JV.parts.length-1;i>=0;i--){
    const q=JV.parts[i]; q.t+=dt;
    q.s.position.x+=q.vx*dt; q.s.position.y+=q.vy*dt; q.s.position.z+=q.vz*dt;
    q.s.material.opacity=Math.max(0,0.85*(1-q.t/q.life));
    if(q.t>=q.life){ scene.remove(q.s); q.s.material.dispose(); JV.parts.splice(i,1); }
  }
}
function storyDropDet(x,y,z){   // ключ-карта Микоши (красная), подбор как наличка
  const m=new THREE.Mesh(new THREE.BoxGeometry(0.36,0.04,0.26),stdMat(0x9c1420,0.35,{metalness:0.6}));
  m.position.set(x,(y!==undefined?y:0)+0.5,z); scene.add(m);
  STORY.detPickup={m};
  STORY.detDropAt=[x,(y!==undefined?y:0),z];   // сырые координаты сброса для сейва: +0.5 добавляет сама функция, при восстановлении его класть повторно нельзя (аудит-3)
}
function storyInteract(){   // E-цепочка: завязка и брифинги у бармена, кассета, курьер, Джонни, закладка
  if(STORY.dlgOn) return false;
  const p=playerState;
  // бармен: завязка + очные брифинги глав (storyInteract стоит в цепочке раньше missionInteract)
  const atBar=!driving&&Math.abs(p.x-missionSpot.x)<2.6&&Math.abs(p.z-missionSpot.z)<2.8&&p.y<PLAT_H+2;
  if(atBar){
    // аудит-10: ядерка (клавиша 6) гейтится только STORY.on — ДО начала сюжета (state 'off') её можно
    // активировать свободно; если башня снесена, сюжет становится непроходимым: штурм/Микоши требуют
    // целой башни, а финальная arasakaDetonate на трупе — no-op (10_demo_save). Бармен не начинает дело над руинами.
    if(STORY.state==='off'&&!STORY.finished){
      if(arasaka.dead||NARM.on){ showMsg('БАРМЕН: «ДЕЛО НЕ НАЧНЁТСЯ — АРАСАКА УЖЕ РУИНЫ»',3.5); return true; }
      barmanTalk(BSCRIPT,null); return true; }
    if(STORY.state==='ch1b'){ barmanTalk(BSCRIPT2,'ch2'); return true; }
    if(STORY.state==='ch2b'){ barmanTalk(BSCRIPT3,'ch3'); return true; }
    if(STORY.state==='epilogue'){ barmanTalk(BSCRIPT4,'done'); return true; }   // финал: очно, не «смской»
    if(STORY.on){ showMsg('БАРМЕН: «СНАЧАЛА — ДЕЛО. Я ЖДУ.»',2.5); return true; }   // гл.1/2/3: ждёт кассету/ракетницу/карту, «Феникс» молчит
  }
  if(!STORY.on) return false;
  if(STORY.state==='ch1'){   // кассета на крыльце Жоры — нести бармену
    if(STORY.cassette&&Math.hypot(p.x-290.2,p.z-234)<2.2&&Math.abs(p.y-PLAT_H)<2){
      scene.remove(STORY.cassette); STORY.cassette=null; STORY.cassetteMk=null;
      coinSound(); storySet('ch1b');
      showMsg('КАССЕТА У ТЕБЯ — ВЕРНИСЬ К БАРМЕНУ',3.5);
      return true;
    }
    return false;
  }
  if(STORY.state==='ch3'){   // карта: E у живого курьера вплотную ИЛИ поднять кейс у тела
    if(STORY.caseDrop){
      const d=STORY.caseDrop.m.position, cdx=p.x-d.x, cdz=p.z-d.z;
      if(cdx*cdx+cdz*cdz<4&&Math.abs(p.y-PLAT_H)<2){
        scene.remove(STORY.caseDrop.m); STORY.caseDrop=null;
        storyTakeMap(); return true;
      }
      return false;
    }
    if(STORY.courier){
      const c=STORY.courier, dx=p.x-c.g.position.x, dz=p.z-c.g.position.z;
      if(dx*dx+dz*dz<5&&Math.abs(p.y-PLAT_H)<2){
        STORY.courier=null;
        scene.remove(c.g);
        const ci=peds.indexOf(c); if(ci>=0){ peds.splice(ci,1); pedRenumber(ci); }   // из пула тоже: «вежливо взял» — курьер ушёл; перенумерация: индексы пуль сдвинутся (аудит-3)
        storyTakeMap(); return true;
      }
      return false;
    }
    return false;
  }
  if((STORY.state==='roof'||STORY.state==='talk')&&STORY.johnny&&!STORY.vanished){
    const dx=p.x-STORY.johnny.position.x, dz=p.z-STORY.johnny.position.z;
    if(dx*dx+dz*dz<9&&Math.abs(p.y-STORY.johnny.position.y)<2.2){
      if(STORY.dlgPaused){ STORY.dlgPaused=false; STORY.dlgOn=true; dlgRender(); }
      else if(STORY.state==='roof'){ storySet('talk'); STORY.talkI=0; STORY.sel=0;
        STORY.talker='j'; STORY.script=JSCRIPT;   // разговор Джонни: свой скрипт (после бара указатель мог остаться чужим)
        STORY.dlgOn=true; dlgRender(); }
      return true;
    }
    return false;
  }
  if(STORY.state==='assault'&&ADAM&&ADAM.down>0&&!ADAM.dead&&
     Math.hypot(p.x-ADAM.g.position.x,p.z-ADAM.g.position.z)<3.2&&Math.abs(p.y-ADAM.g.position.y)<2.5){
    // добивание: у поверженного Адама встаёт Джонни-голограмма — короткий разговор
    // (не barmanTalk: talker='j', свой хвост в endTalk → adamFinisher)
    ADAM.down=1e9;   // замораживаем лежащим: иначе 8-секундный респавн поднимет его посреди разговора
    storySet('talkb'); STORY.talker='j'; STORY.script=JFINISH; STORY.brief='finish';
    STORY.talkI=0; STORY.sel=0; STORY.dlgOn=true; dlgRender();
    const hx=ADAM.g.position.x-1.6, hz=ADAM.g.position.z+1.2;
    johnnyHoloShow(hx,ADAM.g.position.y,hz,Math.atan2(playerState.x-hx,playerState.z-hz));
    return true;
  }
  if(STORY.state==='assault'&&STORY.fuse<0&&!arasaka.dead&&
     Math.hypot(p.x-336.5,p.z-234)<3.4&&Math.abs(p.y-ARS.MB)<2.5){
    if(!STORY.det){ showMsg('НУЖЕН КЛЮЧ МИКОШИ — ОН БЫЛ У АДАМА',3); return true; }
    startFuse(); return true;
  }
  return false;
}
function adamFinisher(){   // «один в спину»: Адам мёртв навсегда, Джонни постоял рядом и растворился
  storySet('assault');   // разговор шёл в состоянии talkb — вернуть штурм, иначе E у ядра молчал
  const ax=ADAM.g.position.x, ay=ADAM.g.position.y, az=ADAM.g.position.z;
  addSparks(new THREE.Vector3(ax,ay+1.6,az),null,0xff3040,26);   // короткая красная вспышка в корпус
  zapSound(true);
  if(!STORY.detDropped&&!STORY.det){ storyDropDet(ax,ay,az); STORY.detDropped=true; }   // страховка: ключ обязан быть достижим
  ADAM.dead=true;
  scene.remove(ADAM.g);
  showMsg(STORY.det?'АДАМ СМАШЕР МЁРТВ':'АДАМ СМАШЕР МЁРТВ — ЗАБЕРИ КЛЮЧ МИКОШИ',4);
  // без «похоже на меня» (лишнее) и без «пойду с тобой» (очевидное): только счёт,
  // который Джонни таскал с собой. Указание «вниз» не нужно — JFINISH уже кончился
  // репликой про ключ и «внизу дело»
  dlgSubtitle('ДЖОННИ','Этот счёт я таскал дольше, чем ты живёшь. Теперь он закрыт.',5);
  STORY.finishT=5;   // голограмма постоит рядом и уйдёт (5 с + секундное затухание)
}
function fuseMeshSpawn(){   // зарядное у ядра + LED — вынесено, чтобы applySave восстанавливал его при загрузке s0==='fuse' (аудит-3)
  const ch=new THREE.Group();
  ch.add(new THREE.Mesh(new THREE.BoxGeometry(0.5,0.3,0.35),stdMat(0x23262b,0.5,{metalness:0.6})));
  const led=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xff2233,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false}));
  led.scale.setScalar(0.16); led.position.set(0,0.22,0); ch.add(led);
  ch.position.set(337.2,ARS.MB+1.35,234.6); scene.add(ch);
  STORY.charge=ch; STORY.led=led;
}
function startFuse(){
  STORY.fuse=30; STORY.fusePrev=-1; storySet('fuse');
  fuseMeshSpawn();
  // «радио Джонни» убрано по фидбеку (призраку нечем вещать в эфир), но при закладке
  // он РЯДОМ — голограмма у ядра, «с тобой», как на крыше. Мотив — увидеть, как она
  // гаснет (рифма к его крышному «как она загорается»). «Я останусь» не годится:
  // звучало как прощание, а после взрыва он ещё выйдет и скажет своё — реплика
  // обязана оставаться открытой («не прощаемся»)
  johnnyHoloShow(339.4,ARS.MB+0.15,232.6,Math.atan2(playerState.x-339.4,playerState.z-232.6));
  dlgSubtitle('ДЖОННИ','Тридцать секунд. Кабина, первый этаж, западная дверь — беги. Я хочу увидеть, как она гаснет. Не прощаемся.',7);
}
function storyObjective(){   // строка-цель в контекстной подсказке (включая «как начать»)
  const p=playerState;
  if(!STORY.on) return STORY.finished?'':'СЮЖЕТ «СТАЛЬНОЙ ДОЖДЬ» — БАР «ЗОЛОТАЯ ПЫЛЬ» · МЕТКА НА КАРТЕ';
  switch(STORY.state){
    case 'ch1': return 'ДАЧА ЖОРЫ (ВОРОТА НА ЛИНИИ z=234) — ВЗЯТЬ КАССЕТУ У ДОМИКА';
    case 'ch1b': return 'КАССЕТА У ТЕБЯ — ВЕРНИСЬ К БАРМЕНУ';
    case 'ch2': return 'ЗАРАБОТАЙ И КУПИ РАКЕТНИЦУ · GUNS 24/7 · КАЗИНО · ГОНКИ';
    case 'ch2b': return 'РАКЕТНИЦА КУПЛЕНА — ВЕРНИСЬ К БАРМЕНЮ';
    case 'ch3': return STORY.caseDrop?'КЕЙС У ТЕЛА КУРЬЕРА — ПОДБЕРИ (E)':'КУРЬЕР С КАРТОЙ — ЛИНИЯ К БАШНЕ · ПОДКРАДИСЬ И НАЖМИ E';
    case 'sunset': case 'roof':{
      if(STORY.johnny&&!STORY.vanished){
        const dx=p.x-STORY.johnny.position.x, dz=p.z-STORY.johnny.position.z;
        if(dx*dx+dz*dz<10.5&&Math.abs(p.y-STORY.johnny.position.y)<2.2) return 'E — ПОГОВОРИТЬ С ДЖОННИ';
      }
      return 'ОН ЖДЁТ НА КРЫШЕ MINDBOX · ЛИФТ, ЭТАЖ «К»';
    }
    case 'talk': case 'talkb': return 'E — ДАЛЬШЕ';
    case 'moon': return 'К ARASAKA — ПОКА ВСХОДИТ ЛУНА';
    case 'assault':{
      if(ADAM&&ADAM.down>0&&!ADAM.dead&&
         Math.hypot(p.x-ADAM.g.position.x,p.z-ADAM.g.position.z)<3.2&&Math.abs(p.y-ADAM.g.position.y)<2.5)
        return 'E — ДОБИТЬ СМАШЕРА';
      if(Math.hypot(p.x-336.5,p.z-234)<3.4&&Math.abs(p.y-ARS.MB)<2.5)
        return STORY.det?'E — ЗАЛОЖИТЬ ЗАРЯД У ЯДРА':'НУЖЕН КЛЮЧ МИКОШИ — ОН БЫЛ У АДАМА';
      return STORY.det?'МИКОШИ (ЛИФТ, 3) — ЗАЛОЖИТЬ ЗАРЯД У ЯДРА':'АДАМ НА ВЕРХНЕМ ЭТАЖЕ (ЛИФТ, 2) — ВЗЯТЬ КЛЮЧ МИКОШИ';
    }
    case 'fuse': return 'НАРУЖУ! КАБИНА · ПЕРВЫЙ ЭТАЖ · ЗАПАДНАЯ ДВЕРЬ';
    case 'boom': case 'epilogue': return 'ВЕРНИСЬ К БАРМЕНУ — РАССКАЗАТЬ, КАК ВСЁ КОНЧИЛОСЬ';
  }
  return '';
}
// --- точка-маркер сюжета на миникарте: куда идти ПРЯМО СЕЙЧАС. Держим синхронно
//     со storyObjective(): текст объясняет «что», маркер показывает «где».
//     null = маркера нет (диалоги, ожидание) ---
function storyObjectivePos(){
  if(!STORY.on) return STORY.finished?null:{x:226,z:171.6};   // квест ещё не начат: метка у бара сразу
  switch(STORY.state){
    case 'ch1': return STORY.cassette?{x:STORY.cassette.position.x,z:STORY.cassette.position.z}:{x:290.2,z:234};
    case 'ch1b': return {x:226,z:171.6};
    case 'ch2': return {x:181,z:172.6};   // GUNS 24/7: ракетница — обязательная покупка
    case 'ch2b': return {x:226,z:171.6};
    case 'ch3':
      if(STORY.caseDrop) return {x:STORY.caseDrop.m.position.x,z:STORY.caseDrop.m.position.z};
      if(STORY.courier) return {x:STORY.courier.g.position.x,z:STORY.courier.g.position.z};
      return {x:314,z:234};
    case 'sunset': case 'roof':
      return (STORY.johnny&&!STORY.vanished)?{x:STORY.johnny.position.x,z:STORY.johnny.position.z}:{x:248.3,z:234};
    case 'moon': return {x:329.5,z:234};   // вход в холл Arasaka, западный фасад
    case 'assault':
      if(STORY.detPickup) return {x:STORY.detPickup.m.position.x,z:STORY.detPickup.m.position.z};
      if(ADAM&&!ADAM.dead&&ADAM.down>0) return {x:ADAM.g.position.x,z:ADAM.g.position.z};
      if(STORY.det) return {x:336.5,z:234};   // ядро в Микоши
      return {x:340,z:234};                   // башня: Адам наверху (лифт, 2)
    case 'fuse': return {x:329.5,z:234};      // к выходу, пока тикает
    case 'boom': case 'epilogue': return {x:226,z:171.6};
  }
  return null;
}
// --- «интеллект» Адама: не круг по периметру. Игрок на его этаже и на виду —
//     сближается до дистанции огня и держит лицо на игрока; иначе блуждает по
//     случайным точкам комнаты. Вынесено из общей ветки педов (та гонит всех по периметру). ---
let adamTgt=null, adamThink=0, adamStrT=0, adamStrD=1;
function adamWalkAnim(p,dt,k){
  p.phase+=dt*5.5*k;
  const s=Math.sin(p.phase)*0.55;
  p.parts.legL.rotation.x=s; p.parts.legR.rotation.x=-s;
  p.parts.armL.rotation.x=-s*0.7; p.parts.armR.rotation.x=s*0.25;   // в правой руке винтовка — рука спокойнее
}
// --- охранник холла: проще Адама — увидел на своём этаже (LOS как у копов) →
//     подтягивается, целится и стреляет трассером; без боя возвращается на пост ---
function guardAI(p,dt){
  const g=p.g, px=playerState.x, pz=playerState.z;
  g.position.y=p.y;
  const dx=px-g.position.x, dz=pz-g.position.z, d=Math.hypot(dx,dz)||1;
  const fy=g.position.y+1.45;   // dy2 убран: вычислялась, но нигде не использовалась
  const aggroD=p.gang?15:26, stopD=p.gang?9:14;   // банды агрессивнее: атакуют при близком подходе и подходят плотнее
  // LOS — самый дорогой проб (8 точек × все коллайдеры): считать ТОЛЬКО когда игрок
  // реально рядом. 18 бандитов по городу × 8 проб каждый кадр просаживали FPS везде
  let los=false;
  if(d<aggroD+4){
    los=!segBlocked(g.position.x,g.position.z,px,pz,fy,true);   // сегмент ловит и тонкие стены, и дешевле 8 проб
  }
  if(!driving&&Math.abs(playerState.y-g.position.y)<2.2&&d<aggroD&&(los||p.gang)){
    // у банд агрессия БЕЗ LOS: во дворах стены/углы постоянно рвут луч — «услышали тебя»;
    // огонь ниже всё равно проверяет LOS, без него они подойдут на открытую линию
    g.rotation.y=Math.atan2(dx,dz);
    p.parts.armR.rotation.x=-1.45; p.parts.armL.rotation.x=-0.1;   // целится пистолетом
    if(d>stopD){                                                    // не столб: подтягивается к игроку
      g.position.x+=dx/d*p.spd*dt; g.position.z+=dz/d*p.spd*dt;
      p.phase+=dt*p.spd*4.5; const sw=Math.sin(p.phase)*0.5;
      p.parts.legL.rotation.x=sw; p.parts.legR.rotation.x=-sw;
    } else { p.parts.legL.rotation.x=0; p.parts.legR.rotation.x=0; }
    [g.position.x,g.position.z]=collide(g.position.x,g.position.z,0.38,g.position.y);
    p.fireCd-=dt;
    if(p.fireCd<=0&&d<24&&los){ p.fireCd=p.gang?R(1.0,1.8):R(1.3,2.2);
      shotAtPlayer(g.position.x,fy,g.position.z,p.gang?5:6,p.gang?0.72:0.55); }   // копы мажут чаще (фидбек), банды как были
    return;
  }
  const hx=p.hx-g.position.x, hz=p.hz-g.position.z, hd=Math.hypot(hx,hz);
  if(hd>0.6){                                                        // возвращается на пост
    g.position.x+=hx/hd*p.spd*0.7*dt; g.position.z+=hz/hd*p.spd*0.7*dt;
    g.rotation.y=Math.atan2(hx,hz);
    p.phase+=dt*4; const sw=Math.sin(p.phase)*0.4;
    p.parts.legL.rotation.x=sw; p.parts.legR.rotation.x=-sw;
  } else {                                                           // стоит лицом к входу
    g.rotation.y+=(Math.PI/2-g.rotation.y)*Math.min(1,dt*3);
    p.parts.legL.rotation.x=0; p.parts.legR.rotation.x=0;
    p.parts.armL.rotation.x=0; p.parts.armR.rotation.x=0;
  }
}
function adamAI(p,dt){  const g=p.g, px=playerState.x, pz=playerState.z;
  // старая ветка педов ставила позицию из периметра; своя — обязана сама: первый
  // кадр иначе стартует из (0,0,0), и Адам пойдёт через весь город
  if(g.position.x===0&&g.position.z===0){ g.position.x=R(333,342); g.position.z=R(236,243); }
  g.position.y=p.y;
  if(Math.abs(playerState.y-g.position.y)<2.2&&!driving){
    const dx=px-g.position.x, dz=pz-g.position.z, d=Math.hypot(dx,dz)||1;
    if(!segBlocked(g.position.x,g.position.z,px,pz,g.position.y+1.6,true)){
      if(d>9){ g.position.x+=dx/d*p.spd*dt; g.position.z+=dz/d*p.spd*dt; }   // догоняет, но не вплотную: у игрока из лифта
      else{                                                                    // бой: стрейф влево-вправо, дистанцию держит
        adamStrT-=dt;
        if(adamStrT<=0){ adamStrD=Math.random()<0.5?-1:1; adamStrT=R(1.4,2.6); }
        g.position.x+=-dz/d*adamStrD*p.spd*0.55*dt;
        g.position.z+= dx/d*adamStrD*p.spd*0.55*dt;
        if(d<6.5){ g.position.x-=dx/d*p.spd*0.4*dt; g.position.z-=dz/d*p.spd*0.4*dt; }   // слишком близко — пятится
      }
      g.rotation.y=Math.atan2(dx,dz);                                        // всегда лицом к игроку
      adamWalkAnim(p,dt,d>9?1:0.55);
      [g.position.x,g.position.z]=collide(g.position.x,g.position.z,0.55,g.position.y);
      return;
    }
  }
  adamThink-=dt;
  if(!adamTgt||adamThink<=0||Math.hypot(adamTgt[0]-g.position.x,adamTgt[1]-g.position.z)<0.7){
    adamTgt=[R(331.5,339),R(236,243.5)]; adamThink=R(4,9);   // блуждает по ЗАПАДНОЙ половине — подальше от дверей лифта
  }
  const dx=adamTgt[0]-g.position.x, dz=adamTgt[1]-g.position.z, d=Math.hypot(dx,dz)||1;
  g.position.x+=dx/d*p.spd*0.75*dt; g.position.z+=dz/d*p.spd*0.75*dt;
  g.rotation.y=Math.atan2(dx,dz);
  adamWalkAnim(p,dt,0.75);
}
function updateStory(dt){
  if(!STORY.on) return;
  STORY.stateT+=dt;
  if(dlgAutoT>0){ dlgAutoT-=dt; if(dlgAutoT<=0&&!STORY.dlgOn) dlgEl.style.display='none'; }
  updateJohnnyDissolve(dt);   // энграммный «дерез» живёт своей жизнью поверх состояний (moon → assault)
  updateJohnnyHolo(dt); jholoShardsTick(dt);   // компаньон + осколки его дереза
  updateStorySubs(dt);
  // пассажир-голограмма: кабина везёт его по y, по прибытии — глитч-затухание
  if(JHOLO.elev){
    if(JHOLO.g) JHOLO.g.position.y=AELEV.walkY();
    if(!AELEV.moving()&&AELEV.playerIn()){ JHOLO.elev=false; johnnyHoloHide(true); }
  }
  // «норм бахнуло» — реплика уходит, Джонни растворяется ровно через 8 с после неё
  // (счётчик жил в ветке boom и замирал на переходе в epilogue — он не исчезал вовсе)
  if(STORY.johnnySaidT>0){ STORY.johnnySaidT-=dt; if(STORY.johnnySaidT<=0) johnnyHoloHide(true); }
  const p=playerState;
  // --- Джонни в кабине AELEV: три поездки сюжета не молчат. Разводим по направлению
  //     и сюжету, чтобы реплики не путались: вверх БЕЗ ключа = к Адаму (штурм),
  //     вниз С ключом = спуск к Микоши (Джонни знает этот колодец изнутри),
  //     вверх на фьюзе = побег. Каждая очередь — один раз за игру ---
  if(AELEV.playerIn()&&AELEV.moving()){
    const cy=AELEV.cabY(), dcy=cy-STORY.elevPrevY;
    STORY.elevPrevY=cy;
    // первый кадр разгона v≈0: dcy≈0 — не триггерим ни ветку, ждём явного хода
    if(dcy>0.001&&!STORY.elevTalk&&STORY.state==='assault'&&!STORY.det){
      STORY.elevTalk=true;   // едешь наверх: пятьдесят лет ожидания, Адам и урок «вставай»
      johnnyHoloShow(349.0,AELEV.walkY(),236,-Math.PI/2); JHOLO.elev=true;   // едет с тобой в кабине
      storySubQueue([
        {t:1.2,txt:'Пятьдесят лет я придумывал, что скажу, когда доеду до верха. Пока ехали — забыл. Не жалко: там всё равно никто не слушает.'},
        {t:6.0,txt:'Наверху — телохранитель. Хороший боец, плохой собеседник.'},   // по имени не зовут, «тактики» не выдумываем
        {t:10.5,txt:'Если уложит — вставай. Я однажды не встал. Вышло дольше, чем следовало.'}
      ]);
    }
    else if(dcy<-0.001&&!STORY.elevDown&&STORY.state==='assault'&&STORY.det){
      STORY.elevDown=true;   // спуск туда, где его переписали: он возвращается туда призраком
      johnnyHoloShow(349.0,AELEV.walkY(),236,-Math.PI/2); JHOLO.elev=true;
      storySubQueue([
        {t:1.0,txt:'Внизу держали меня. Спросишь, как я вышел? Никак. Вышел не я.',dur:5.5},
        {t:7.0,txt:'Ядро — просто машина: умная ровно настолько, чтобы переписать человека. И глупая ровно настолько, чтобы не понять, зачем.',dur:6}
      ]);
    }
    else if(dcy>0.001&&!STORY.elevRun&&STORY.state==='fuse'){
      STORY.elevRun=true;   // побег: последний разговор на подъеме
      storySubQueue([
        {t:1.0,txt:'Не оборачивайся: всё главное уже внизу. Просто уходи красиво, самурай.',dur:4.5}
      ]);
    }
  }
  else STORY.elevPrevY=AELEV.cabY();
  switch(STORY.state){
    case 'ch1':{   // маячок кассеты пульсирует, чтобы виделся издалека
      if(STORY.cassetteMk) STORY.cassetteMk.material.opacity=0.45+0.45*Math.sin(performance.now()*0.006);
      break; }
    case 'ch2':{   // ракетница куплена любым способом — нести показать бармену
      if(WEAPONS[2].owned){
        storySet('ch2b');
        showMsg('РАКЕТНИЦА ЕСТЬ — ВЕРНИСЬ К БАРМЕНЮ',3.5);
      }
      break; }
    case 'ch3':{   // курьер ходит линией сам (своё ИИ в цикле педов); маячок кейса у тела пульсирует
      if(STORY.caseDrop&&STORY.caseDrop.mk) STORY.caseDrop.mk.material.opacity=0.45+0.45*Math.sin(performance.now()*0.006);
      break; }
    case 'sunset':{   // докрут к ~17:54 — солнце у самого горизонта (садится при t=0.5=18:00):
                      // западный фасад башни в тёплом контровом свете, за долгий диалог солнце
                      // тонет на глазах и город сам уходит в сумерки к финальной реплике
      const g=storyGap(0.496);
      if(Math.abs(g)<=0.004+dt*4/DAY_SECONDS){ STORY.t=0.496; if(!STORY.johnny) buildJohnny(); storySet('roof'); STORY.rate=0.003; }   // без дубля: после загрузки applySave уже построил Джонни — второй buildJohnny посадил бы двоих на парапет (аудит-3)
      else STORY.rate=4*Math.sign(g);
      break; }
    case 'talk': case 'talkb':{   // отошёл на 4 м — пауза (только разговор с Джонни: у бармена
                                  // игрок заморожен диалогом, а «исчезнувший» Джонни удалён из
                                  // сцены, но объект жив — его позиция не должна паузить бармена)
      // !STORY.vanished обязателен: дерез занимает 2.4 с, и всё это время parent жив —
      // диалог добивания Адама (тоже talker='j') мог открыться в этом окне и мгновенно
      // «паузился» расстоянием до КРЫШНОГО Джонни (гонка, ловилась на прогонах)
      if(STORY.dlgOn&&STORY.talker==='j'&&!STORY.vanished&&STORY.johnny&&STORY.johnny.parent){
        const dx=p.x-STORY.johnny.position.x, dz=p.z-STORY.johnny.position.z;
        if(dx*dx+dz*dz>16){ STORY.dlgOn=false; STORY.dlgPaused=true; dlgEl.style.display='none'; }
      }
      break; }
    case 'moon':{   // ~20 с луны по дороге; Джонни исчезает, стоит отвернуться
      // игрок уже у Arasaka — штурм начинается немедленно (фидбек: охрана не должна
      // досиживать в холле, пока часы ползут к 00:00 — она обязана быть там с порога)
      if(p.x>324&&p.x<352&&Math.abs(p.z-234)<14&&Math.abs(p.y-PLAT_H)<3){
        if(!STORY.vanished&&STORY.johnny){ johnnyDissolve(); STORY.vanished=true; }
        STORY.t=0.6667; STORY.rate=0; storySet('assault'); spawnLobbyGuards();
        stormEnter(); break;
      }
      const g=storyGap(0.6667);
      if(Math.abs(g)<=0.004+dt*0.35/DAY_SECONDS){ STORY.t=0.6667; STORY.rate=0; storySet('assault'); spawnLobbyGuards();
        if(STORY.johnny&&STORY.johnny.parent&&!JV.on){ johnnyGeoFree(STORY.johnny); scene.remove(STORY.johnny); STORY.johnny=null; STORY.ember=null; }   // таймерный путь: крышный ушёл (дерез не playing)
        STORY.vanished=true;
        stormEnter(); }
      else STORY.rate=0.35*Math.sign(g);
      if(!STORY.vanished&&STORY.johnny){
        const dx=STORY.johnny.position.x-p.x, dz=STORY.johnny.position.z-p.z;
        const fwX=Math.sin(p.yaw), fwZ=Math.cos(p.yaw);
        if(fwX*dx+fwZ*dz<-0.4*Math.hypot(dx,dz)||STORY.stateT>30){
          johnnyDissolve(); STORY.vanished=true;   // «оборачиваешься — силуэт рассыпается синей пылью»
        }
      }
      break; }
    case 'assault':{   // добивание: Джонни постоял рядом с мёртвым Адамом — и растворился
      if(STORY.finishT>0){ STORY.finishT-=dt; if(STORY.finishT<=0) johnnyHoloHide(true); }
      break; }
    case 'fuse':{
      STORY.fuse-=dt;
      if(STORY.led) STORY.led.material.opacity=(Math.sin(performance.now()*0.02)>0)?0.95:0.15;
      const sec=Math.ceil(STORY.fuse);
      if(sec!==STORY.fusePrev){ STORY.fusePrev=sec; fuseEl.style.display='block'; fuseEl.textContent='ВЗРЫВ ЧЕРЕЗ '+sec; }
      const g2=storyGap(0.9722);   // к 05:20 — рассветная полоса занимается к моменту взрыва
      if(Math.abs(g2)<=0.004+dt*0.65/DAY_SECONDS){ STORY.t=0.9722; STORY.rate=0.03; }
      else STORY.rate=0.65*Math.sign(g2);
      if(STORY.fuse<=0){
        scene.remove(STORY.charge); STORY.charge=null; STORY.led=null;
        fuseEl.style.display='none';
        johnnyHoloHide(true);       // голограмма у ядра растворяется — башня падает и без него
        arasakaDetonate();          // те же билдеры, что у кнопки 6 — прямой вызов, без отсчёта
        storySet('boom');
      }
      break; }
    case 'boom':{   // гриб оседает, рассвет ЗАНИМАЕТСЯ (не залипает: часы ползут) — цель к бармену
      STORY.rate=0.03;
      STORY.boomT+=dt;
      if(STORY.boomT>2.2&&!STORY.johnnySaid){   // гриб осел — Джонни возник рядом: «норм бахнуло»
        STORY.johnnySaid=true;
        const jx=p.x-2.2, jz=p.z+1.2;
        johnnyHoloShow(jx,p.y,jz,Math.atan2(p.x-jx,p.z-jz));
        dlgSubtitle('ДЖОННИ','Норм бахнуло, чумба. Полвека рисовал этот момент в голове — а он лучше. Теперь каждое утро в этом городе — с моей подписью.',7);
        STORY.johnnySaidT=8;
      }
      if(STORY.boomT>10){ storySet('epilogue'); }
      break; }
    case 'epilogue':{   // рассвет над руинами; финал — очный разговор у бармена (не субтитр!)
      const g=storyGap(0.00694);
      if(Math.abs(g)<=0.004+dt*0.5/DAY_SECONDS){ STORY.t=0.00694; STORY.rate=0.012; }   // утро настало и ждёт
      else STORY.rate=0.5*Math.sign(g);
      break; }
  }
  if(STORY.ember&&STORY.johnny&&STORY.johnny.parent&&!STORY.vanished){
    // курение: раз в ~6 с серебряная рука поднимает сигарету ко рту, уголёк раздувается
    STORY.smokeT=(STORY.smokeT||0)+dt;
    const ph=STORY.smokeT%6;
    let k=0;
    if(ph<0.7) k=ph/0.7;                              // тянет руку вверх
    else if(ph<1.9) k=1;                              // у рта — затяжка
    else if(ph<2.6) k=1-(ph-1.9)/0.7;                 // опускает
    const kk=k*k*(3-2*k);                             // smoothstep-сглаживание
    STORY.johnny.userData.armR.rotation.x=-0.55+kk*(-0.75);    // плечо поднимается…
    STORY.johnny.userData.elbowR.rotation.x=-0.55+kk*(-1.2);   // …локоть сгибается по вертикали…
    STORY.johnny.userData.elbowR.rotation.z=-0.62*kk;          // …и доворачивает по горизонтали — кисть идёт ко рту по дуге,
                                                               // а не параллельно лицу на расстоянии вытянутой руки
    STORY.ember.material.opacity=0.55+0.35*Math.sin(performance.now()*0.013)+kk*0.35;
    if(ph<0.02) puffSmokeMaybe();                     // дымок при затяжке
  }
  for(let i=jPuffs.length-1;i>=0;i--){ const p=jPuffs[i]; p.t+=dt;
    p.s.position.y+=0.35*dt; p.s.position.x+=0.15*dt;
    p.s.scale.setScalar(0.25+p.t*0.3); p.s.material.opacity=0.35*(1-p.t/2.2);
    if(p.t>2.2){ scene.remove(p.s); p.s.material.dispose(); jPuffs.splice(i,1); }
  }
  if(STORY.detPickup){
    const d=STORY.detPickup; d.m.rotation.y+=2.2*dt;
    const dx=p.x-d.m.position.x, dz=p.z-d.m.position.z, dy=p.y-d.m.position.y;
    if(dx*dx+dz*dz<2.2&&Math.abs(dy)<2.4){
      STORY.det=true; scene.remove(d.m); STORY.detPickup=null;
      coinSound(); showMsg('КЛЮЧ МИКОШИ У ТЕБЯ — ВНИЗ, К ЯДРУ',4);
    }
  }
}

