// ============================================================
// NEON GRID — 13_weather_fx: погода, финальный кадр, «байка», маяк цели, фото, радио
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// ПОГОДА · ФИНАЛЬНЫЙ КАДР · «БАЙКА» · МАЯК ЦЕЛИ
// ============================================================
// --- ДОЖДЬ: тумблер R (демо — игрок смотрит и решает). Струи = ОДИН
//     LineSegments (N капель × 2 вершины): позиции мутируются в буфере,
//     аллокаций в кадре нет, капли заворачиваются в коробку вокруг камеры.
//     Мокрый асфальт — буст envMapIntensity у envMats (неон ложится в дорогу),
//     шум — loop белого звука через bandpass ---
const RAIN={on:false,geo:null,pts:null,N:520};
let rainAud=null;
// Погода в интерьерах (фидбек «дождь идёт через крышу»): indoorsK 0..1 — насколько игрок
// под перекрытием; ВЫЧИСЛЯЕТ frame() (14_main) один раз за кадр, здесь — только потребители.
let indoorsK=0;
let rainGainT=0.034;   // цель усиления ливня; порог 0.002 — не спамить setTargetAtTime
// ФБ17: точка под перекрытием? возвращает ВЫСОТУ ПЛИТЫ над точкой (кровлю/пол, сквозь
// которую капле нельзя), или -1 если открытое небо. Скан floorRects по точке (образец
// indoorsK, но ЛЮБАЯ плита выше точки = перекрытие: holes ПРИНАМЕРЕННО не проверяем —
// ложное «перекрытие» дешевле струи сквозь крышу) + явные зоны Арасаки (холл и
// пентхаус — не floorRects; потолок пентхауса 133.2 = RFLOOR+3.64).
function rainCovered(x,y,z,cands){   // ФБ52: cands — кандидаты из окрестности точки (updateRain), без него — полный массив
  // УРОК ФБ17-б: зоны Арасаки — ДО плит: Микоши лежит под плитой холла (h=PLAT_H),
  // плита подняла бы каплю на видимую в холле высоту 2.16..3.6; зона — в тело плиты.
  if(x>ARS.SL0&&x<ARS.SL1&&z>ARS.SLZ0&&z<ARS.SLZ1&&y<ARS.LOBBY_H) return ARS.LOBBY_H;
  if(x>ARS.CR0&&x<ARS.CR1&&z>ARS.CRZ0&&z<ARS.CRZ1&&y>ARS.RFLOOR-1.2&&y<ARS.RFLOOR+3.64) return ARS.RFLOOR+3.64;
  // УРОК ФБ17-а: плита выше точки — МАКСИМУМ, не первая попавшаяся: иначе капля,
  // поднятая с нижнего этажа, на кадр оставалась В КОМНАТЕ выше (фликер)
  let mh=-1;
  for(const f of (cands||floorRects)){   // ФБ52: максимум по тому же множеству — кандидаты накрывают точку с запасом
    if(x>=f.x0&&x<=f.x1&&z>=f.z0&&z<=f.z1&&f.h>y&&f.h>mh) mh=f.h;
  }
  if(mh>=0) return mh;
  return -1;
}
function buildRain(){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(RAIN.N*6),3));
  RAIN.pts=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x9fc6e8,transparent:true,
    opacity:0.3,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
  RAIN.pts.frustumCulled=false; RAIN.geo=g;
  rainReseed(); scene.add(RAIN.pts);
}
function rainReseed(){                       // посев в коробку ±22 м вокруг камеры
  const a=RAIN.geo.attributes.position.array;
  const cx=playerState.x, cy=camera.position.y, cz=playerState.z;   // ФБ48-7-2: XZ-коробка на ИГРОКЕ (была камера) — дождь над персонажем
  for(let i=0;i<RAIN.N;i++){
    let x=cx+(Math.random()*2-1)*22, z=cz+(Math.random()*2-1)*22, y=cy+Math.random()*22-6;
    const fh=rainCovered(x,y,z);   // ФБ17: посев под перекрытием — сразу над ним
    if(fh>=0) y=fh+2+Math.random()*14;
    a[i*6]=x; a[i*6+1]=y; a[i*6+2]=z; a[i*6+3]=x+0.14; a[i*6+4]=y-0.55; a[i*6+5]=z;
  }
  RAIN.geo.attributes.position.needsUpdate=true;
}
function rainToggle(){
  RAIN.on=!RAIN.on;
  if(RAIN.on&&!RAIN.pts) buildRain();
  if(RAIN.pts) RAIN.pts.visible=RAIN.on;
  if(RAIN.on&&!rainAud&&actx){                // звук можно включить только после initAudio (R — жест игрока)
    const len=(actx.sampleRate*2)|0, buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
    const src=actx.createBufferSource(); src.buffer=buf; src.loop=true;
    const bp=actx.createBiquadFilter(); bp.type='lowpass'; bp.frequency.value=950; bp.Q.value=0.4;
    const gn=actx.createGain(); gn.gain.value=0.034;
    src.connect(bp); bp.connect(gn); gn.connect(actx.destination); src.start();
    rainAud={src,gn}; rainGainT=0.034;   // новый узел стартует с 0.034 — порог синхронен
  }
  if(!RAIN.on&&rainAud){ try{ rainAud.src.stop(); }catch(e){} try{ rainAud.gn.disconnect(); }catch(e){} rainAud=null; }
  // мокрый асфальт правит airFrame каждый кадр (roughness/color по AIRF.wet, строки ~336) —
  // прямые записи здесь перетирались до рендера и в кадр не попадали, поэтому убраны
  showMsg(RAIN.on?'ДОЖДЬ: ВКЛ':'ДОЖДЬ: ВЫКЛ',1.5);
}
const _rainC=[];   // ФБ52: скретч — floorRects, пересекающие капельную коробку ±23 м (посев ±22, wrap до ±23)
function updateRain(dt){
  if(!RAIN.on||!RAIN.geo) return;
  // ФБ17 (фидбек «заходишь - он прекращается и на улице»): indoorsK БОЛЬШЕ НЕ ГАСИТ весь
  // поток — на улице дождь продолжает идти, пока игрок под крышей; под крышей капли
  // «засасывает» крыша (rainCovered в цикле мутации): сквозь перекрытие не падает.
  // звук сквозь стены: в интерьере ливень приглушается на ~50% (ФБ48-7-2: было 75% — «глох» и читался
  // как выключенный; теперь СЛЫШНО продолжается под крышей) — плавный glide без щелчков
  if(rainAud&&actx){ const gt=0.034*(1-0.5*indoorsK);   // ФБ48-7-2: было 0.75
    if(Math.abs(gt-rainGainT)>0.002){ rainGainT=gt;
      try{ rainAud.gn.gain.setTargetAtTime(gt,actx.currentTime,0.2); }catch(e){} } }
  const a=RAIN.geo.attributes.position.array;
  const cx=playerState.x, cy=camera.position.y, cz=playerState.z, fall=15*dt;   // ФБ48-7-2: XZ — игрок (см. rainReseed)
  _rainC.length=0;   // ФБ52: 520 капель × полный скан floorRects (сотни rect) = сотни тысяч проверок/кадр;
  // коробка капель ±23 м известна — один скан за кадр даёт кандидатов, чей bbox её касается.
  // Штатная капля всегда в коробке (посев ±22, wrap) => накрывающий её rect — в списке.
  // После телепорта на кадр вылетевшую наружу старую каплю крыша не встретит — переживает кадр.
  for(const f of floorRects){ if(f.x1<cx-23||f.x0>cx+23||f.z1<cz-23||f.z0>cz+23) continue; _rainC.push(f); }
  for(let i=0;i<RAIN.N;i++){
    let y0=a[i*6+1];   // ФБ53c: ПРЕЖНЯЯ y — чтобы отличить «упала сверху на кровлю» от «была под плитой»
    let x=a[i*6], y=y0-fall, z=a[i*6+2];
    if(y<cy-9){ y+=24; x=cx+(Math.random()*2-1)*22; z=cz+(Math.random()*2-1)*22; y0=y; }   // упала — новая капля сверху
    if(x<cx-23) x+=46; else if(x>cx+23) x-=46;   // камера уехала — заворачиваем вслед
    if(z<cz-23) z+=46; else if(z>cz+23) z-=46;
    const fh=rainCovered(x,y,z,_rainC);   // ФБ17: под крышей каплю не роняем — поднимаем НАД плиту: (ФБ52: по кандидатам)
    // ФБ53c (баг «дождь висит над кровлями, а вокруг игрока сухо»): подъём над плиту был
    // ГОДЕН только капле, КОТОРАЯ под плитой (внутри здания). Капля, упавшая СВЕРХУ на кровлю,
    // должна садиться (исчезать на плите и переселяться наверх неба), иначе она застревала в
    // осцилляции fh+2..fh+16 над любой крышей коробки и высасывала весь объём дождя на кровли
    // (замеры temp/probe_fb53d_rain3: 479/520 капель в полосе над офисом, ~40 в столбе у игрока).
    if(fh>=0){
      if(y0>=fh){   // посадка на кровлю: здесь капля исчезла — новая сверху неба (xz случайны,
        // иначе капля падала бы на ту же кровлю вечно и столб вокруг игрока не пополнялся)
        y=cy+Math.random()*22-6; x=cx+(Math.random()*2-1)*22; z=cz+(Math.random()*2-1)*22;
        const fh2=rainCovered(x,y,z,_rainC); if(fh2>=0) y=fh2+2+Math.random()*14;
      } else y=fh+2+Math.random()*14;   // была под плитой (внутри здания) — поднять над неё (ФБ17-а)
    }
    a[i*6]=x; a[i*6+1]=y; a[i*6+2]=z; a[i*6+3]=x+0.14; a[i*6+4]=y-0.55; a[i*6+5]=z;
  }
  RAIN.geo.attributes.position.needsUpdate=true;
}

// --- БРЫЗГИ ДОЖДЯ О ЗЕМЛЮ: пул из 72 точек ОДНИМ Points (техника STEAM: буферы
//     мутируются на месте — аллокаций в кадре нет; vertexColors — затухание через
//     цвет: аддитивный blend, цвет->чёрный = частица исчезла). «Умершая» капля
//     респаунится в +/-12 м от камеры на groundY+0.03 с микро-подскоком вверх.
//     Гейт — RAIN.on: в сухую пул не тратит ни draw call, ни буфер-загрузку ---
const SPLASH={N:72,geo:null,pts:null};
function splashRespawn(i){
  let x=playerState.x+(Math.random()*2-1)*12, z=playerState.z+(Math.random()*2-1)*12;   // ФБ48-7-2 (хвост): у игрока, как капли
  let gy=groundY(x,z,playerState.y+2);
  // ФБ53d (баг «шлепки капель на полу офиса, видимые снаружи сквозь стекло»): groundY для xz
  // внутри здания возвращает пол комнаты на высоте скана — у игрока СНАРУЖИ брызги с xz под
  // плитой офиса ложились на пол офиса первого этажа (гейт indoorsK смотрит только на игрока,
  // не на позицию брызга). Перевыбор xz до 6 попыток; если всё ещё под крышей — к ногам
  // игрока (пул при этом и так глобально гасится indoorsK>0.5 в updateSplash).
  for(let tr=0; tr<6 && rainCovered(x,gy+0.05,z)>=0; tr++){
    x=playerState.x+(Math.random()*2-1)*12; z=playerState.z+(Math.random()*2-1)*12;
    gy=groundY(x,z,playerState.y+2);
  }
  if(rainCovered(x,gy+0.05,z)>=0){ x=playerState.x; z=playerState.z; gy=groundY(x,z,playerState.y+2); }
  const k=i*3;
  SPLASH.pos[k]=x; SPLASH.pos[k+1]=gy+0.03; SPLASH.pos[k+2]=z;
  SPLASH.vy[i]=R(1.0,1.6);
  SPLASH.life0[i]=R(0.22,0.4); SPLASH.life[i]=SPLASH.life0[i];
  SPLASH.col[k]=0.62; SPLASH.col[k+1]=0.78; SPLASH.col[k+2]=0.91;   // сине-белый, как капли дождя
}
(function(){
  const g=new THREE.BufferGeometry();
  SPLASH.pos=new Float32Array(SPLASH.N*3);
  SPLASH.col=new Float32Array(SPLASH.N*3);
  SPLASH.life=new Float32Array(SPLASH.N);
  SPLASH.life0=new Float32Array(SPLASH.N);
  SPLASH.vy=new Float32Array(SPLASH.N);
  g.setAttribute('position',new THREE.BufferAttribute(SPLASH.pos,3));
  g.setAttribute('color',new THREE.BufferAttribute(SPLASH.col,3));
  const pm=new THREE.PointsMaterial({size:0.13,map:glowT,transparent:true,opacity:0.6,vertexColors:true,
    blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
  const pts=new THREE.Points(g,pm);
  pts.frustumCulled=false; pts.visible=false; pts.userData.noHit=true;
  scene.add(pts); SPLASH.geo=g; SPLASH.pts=pts;
  for(let i=0;i<SPLASH.N;i++){ splashRespawn(i); SPLASH.life[i]*=Math.random(); }   // посев: фазы случайны — залпа нет
})();
function updateSplash(dt){
  if(!RAIN.on){ if(SPLASH.pts.visible) SPLASH.pts.visible=false; return; }
  // Интерьеры: groundY внутри здания возвращает пол комнаты, в которой стоит игрок —
  // брызги на полу под перекрытием недопустимы (та же болезнь, что у струй): гасим
  // и откладываем респаун до выхода наружу
  SPLASH.pts.visible=indoorsK<0.5;
  if(indoorsK>0.5) return;
  const pos=SPLASH.pos, col=SPLASH.col, life=SPLASH.life, life0=SPLASH.life0, vy=SPLASH.vy;
  for(let i=0;i<SPLASH.N;i++){
    life[i]-=dt;
    if(life[i]<=0) splashRespawn(i);   // респаун у камеры: позиция/цвет/жизнь уже записаны
    const k=i*3;
    vy[i]-=5.5*dt;                     // микро-подскок: гравитация гасит подъём
    pos[k+1]+=vy[i]*dt;
    const f=life[i]/life0[i];          // аддитив: цвет -> чёрный = исчезновение
    col[k]=0.62*f; col[k+1]=0.78*f; col[k+2]=0.91*f;
  }
  SPLASH.geo.attributes.position.needsUpdate=true;
  SPLASH.geo.attributes.color.needsUpdate=true;
}

// --- ГРОЗА В ДОЖДЬ (план «атмосфера»): раз в 7-16 с небо вспыхивает на
//     полсекунды (DOM-оверлей со screen-блендингом + скачок hemi — НИ ОДНОГО
//     нового света: число источников константно, шейдер не перекомпилируется),
//     гром приходит с задержкой 0.7-2.3 с, как в жизни ---
const THUNDER={t:R(6,13),flash:0,lastOp:-1,shown:false};   // lastOp: DOM-оверлей пишем только при смене значения (п.33); // ФБ53: shown — состояние display screen-слоя
const lflashEl=document.createElement('div');
lflashEl.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;background:#dfeaff;opacity:0;display:none;pointer-events:none;z-index:50;mix-blend-mode:screen'; // ФБ53: display:none вне вспышки — screen-слой не висит над canvas постоянно
document.body.appendChild(lflashEl);
function thunderSound(){ try{   // «коричневый» гул: интегрированный шум → низкий lowpass — раскат, а не шипение
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime, len=Math.floor(actx.sampleRate*1.9);
  const buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
  let acc=0; for(let i=0;i<len;i++){ acc+=(Math.random()*2-1)*0.06; acc*=0.995; d[i]=acc*Math.pow(1-i/len,1.1); }
  const src=actx.createBufferSource(); src.buffer=buf;
  const f=actx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=150;
  const g=actx.createGain(); g.gain.setValueAtTime(0.0001,t0);
  g.gain.exponentialRampToValueAtTime(0.5,t0+0.06); g.gain.exponentialRampToValueAtTime(0.001,t0+1.8);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
}catch(e){} }
function updateThunder(dt){
  // DOM fullscreen-стиль пишем ТОЛЬКО при смене значения (было: запись каждый кадр дождя)
  if(!RAIN.on){
    if(THUNDER.flash!==0) THUNDER.flash=0;
    if(THUNDER.lastOp!==0){ THUNDER.lastOp=0; lflashEl.style.opacity='0'; }
    if(THUNDER.shown){ THUNDER.shown=false; lflashEl.style.display='none'; }   // ФБ53: гасим слой (write-on-change)
    return;
  }
  THUNDER.flash=Math.max(0,THUNDER.flash-dt*2.6);
  // квадрат: гаснет резко, как вспышка; в интерьере гасим на 85% — комната не белится
  // (сквозь щели/окна остаётся лёгкая дрожь света); скачок hemi и гром НЕ трогаем:
  // световой контакт и дальний раскат правдоподобны и в помещении
  const op=THUNDER.flash*THUNDER.flash*0.55*(1-0.85*indoorsK);
  if(op!==THUNDER.lastOp){ THUNDER.lastOp=op; lflashEl.style.opacity=op; }
  // ФБ53: полноэкранный screen-оверлей включаем только на время вспышки: вне её display:none,
  // иначе композиторный слой с mix-blend-mode:screen постоянно над canvas. Стили — только при смене (п.33).
  if((op>0)!==THUNDER.shown){ THUNDER.shown=op>0; lflashEl.style.display=THUNDER.shown?'block':'none'; }
  THUNDER.t-=dt;
  if(THUNDER.t<=0){ THUNDER.t=R(7,16); THUNDER.flash=1;
    shake=Math.min(1.2,shake+0.06+Math.random()*0.09);   // лёгкая встряска на новой вспышке (глобал shake, затухание в frame)
    if(actx) setTimeout(function(){
      if(!RAIN.on) return;   // дождь выключили в окне задержки — гром в сухую погоду не приходит
      thunderSound();   // задержка грома по «расстоянию до молнии»
    },700+Math.random()*1600);
  }
}

// --- СВЕТОВЫЕ КОНУСЫ ФОНАРЕЙ: Night City-вайб. 10 переиспользуемых аддитивных
//     конусов (та же техника, что у прожектора вертолёта: юнит-цилиндр + scale),
//     каждые 0.3 с садятся на 10 ближайших фонарей. Ни одного нового света ---
// ============================================================
// ВОЗДУХ И ПОГОДА (п.5): утренний туман и туман после дождя, лужи с
// отражениями, пыльная буря пустыни, пятна света у фар трафика.
// Всё — ноль новых светов: туман/материалы/один InstancedMesh.
// ============================================================
const AIRF={wet:0, k:0, sand:0, forest:0, sandT:30, storm:false};   // forest — шаг 4a: зона леса
const _cAir=new THREE.Color(0.70,0.74,0.78), _cSandD=new THREE.Color(0.82,0.66,0.44), _cSandN=new THREE.Color(0.16,0.12,0.08), _cTmp=new THREE.Color();
const _cForest=new THREE.Color(0.42,0.48,0.43);   // шаг 4a: лесной туман — тёмная хвойно-болотная зелень
// --- ЛУЖИ: один merged-меш из рваных кругов на дорогах города; зеркальный
//     env-материал (metalness 1, roughness 0.04): в луже — небо, а ночью —
//     огни (ночная карта машин). Видны, пока мокро (opacity = wet).
let PUDDLE_NIGHT=null;
const PUDDLE=(function(){
  const geos=[], NB=NB0*P;
  for(let i=0;i<360;i++){
    const vert=Math.random()<0.5, line=RI(0,NB0)*P, a=R(10,NB-10), off=R(-3.6,3.6);
    const x=vert?line+off:a, z=vert?a:line+off, r=R(1.0,2.2);   // край лужи не дальше 6.5 м от оси: не под тротуаром
    const g=new THREE.CircleGeometry(r,11).toNonIndexed(), p=g.attributes.position, s=Math.random()*9;
    for(let k=0;k<p.count;k++){ const dx=p.getX(k), dy=p.getY(k);   // CircleGeometry — в плоскости XY до поворота
      if(dx===0&&dy===0) continue;
      const ang=Math.atan2(dy,dx), f=0.55+0.45*Math.abs(Math.sin(ang*2.3+s)+0.5*Math.sin(ang*4.7+s*1.7))/1.5;
      p.setXY(k,dx*f*1.3,dy*f); }   // рваный контур, чуть вытянут
    g.rotateX(-Math.PI/2); g.translate(x,0.012,z); geos.push(g);
  }
  // цвет = СВЕТЛЫЙ: металл отражает «своим цветом» (F0 = base color), тёмный цвет
  // гасил отражения и лужи были невидимы. Ночью — своя карта со свечением города.
  const mat=useEnv(new THREE.MeshStandardMaterial({color:0xdfe8f0,roughness:0.04,metalness:1.0,transparent:true,opacity:0,depthWrite:false}),1.6);
  const pn=(function(){ const face=fn=>{ const c=document.createElement('canvas'); c.width=c.height=64; fn(c.getContext('2d')); return c; };
    const side=x=>{ const g=x.createLinearGradient(0,0,0,64); g.addColorStop(0,'#141a28'); g.addColorStop(0.40,'#2a2430'); g.addColorStop(0.47,'#6a5240');
        g.addColorStop(0.52,'#3a2e26'); g.addColorStop(1,'#0c0c10'); x.fillStyle=g; x.fillRect(0,0,64,64);
      const cols=['#39d8ff','#ff3aa8','#ffb060','#fff0c0'];
      for(let i=0;i<9;i++){ const px=R(4,60), py=R(20,34), r=R(2.5,6), col=CH(cols); const h=x.createRadialGradient(px,py,0,px,py,r); h.addColorStop(0,col); h.addColorStop(1,'rgba(0,0,0,0)'); x.fillStyle=h; x.fillRect(px-r,py-r,r*2,r*2); } };
    const t=new THREE.CubeTexture([face(x=>side(x)),face(x=>side(x)),face(x=>{x.fillStyle='#10141e';x.fillRect(0,0,64,64);}),face(x=>{x.fillStyle='#0a0a0c';x.fillRect(0,0,64,64);}),face(x=>side(x)),face(x=>side(x))]);
    t.needsUpdate=true; return t; })();
  PUDDLE_NIGHT=pn;
  const m=new THREE.Mesh(mergeGeos(geos),mat); m.visible=false; m.renderOrder=1; m.userData.noHit=true; m.receiveShadow=false; scene.add(m);
  return {mesh:m, mat:mat, n:geos.length, night:false};
})();
// --- ПЕСОК: штрихи-частицы в коробке 52 м вокруг камеры, ветер ровный
const SAND={geo:null,pts:null,N:420};
(function(){
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(SAND.N*6),3));
  SAND.pts=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xd8b98b,transparent:true,opacity:0,depthWrite:false,fog:false}));
  SAND.pts.frustumCulled=false; SAND.pts.visible=false; SAND.geo=g; scene.add(SAND.pts);
})();
function updateSand(dt,now){
  const a=SAND.geo.attributes.position.array, cx=camera.position.x, cy=camera.position.y, cz=camera.position.z;
  const vx=(15+5*Math.sin(now*0.0007))*dt, vz=3.5*dt;
  for(let i=0;i<SAND.N;i++){ let x=a[i*6]-vx, y=a[i*6+1], z=a[i*6+2]-vz;
    if(x<cx-26) x+=52; else if(x>cx+26) x-=52;
    if(z<cz-26) z+=52; else if(z>cz+26) z-=52;
    if(y<cy-3) y+=14; else if(y>cy+11) y-=14;
    a[i*6]=x; a[i*6+1]=y; a[i*6+2]=z; a[i*6+3]=x+1.5; a[i*6+4]=y+0.06; a[i*6+5]=z+0.3; }
  SAND.geo.attributes.position.needsUpdate=true;
}
// --- ПЯТНА СВЕТА У ФАР ТРАФИКА: один InstancedMesh наземных квадов со
//     свечением; матрицы — из позиций машин (ближние 130 м), count = живые
const HPOOL=(function(){
  const g=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const mat=new THREE.MeshBasicMaterial({map:glowT,color:0xffe2a8,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:true});
  const im=new THREE.InstancedMesh(g,mat,cars.length+24);
  im.frustumCulled=false; im.renderOrder=1; im.userData.noHit=true; im.count=0; im.visible=false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im);
  // ХВОСТОВОЕ ПЯТНО СВЕЧЕНИЯ (стоп-огни на асфальте): та же структура, цвет
  // стоп-сигнала; геометрия общая с HPOOL (инвариант: общие гео не диспозить)
  const mat2=new THREE.MeshBasicMaterial({map:glowT,color:0xff2211,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:true});
  const im2=new THREE.InstancedMesh(g,mat2,cars.length+24);
  im2.frustumCulled=false; im2.renderOrder=1; im2.userData.noHit=true; im2.count=0; im2.visible=false;
  im2.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im2);
  return {im:im, mat:mat, im2:im2, mat2:mat2};
})();
const _hpP=new THREE.Vector3(), _hpQ=new THREE.Quaternion(), _hpS=new THREE.Vector3(), _hpM=new THREE.Matrix4(), _hpE=new THREE.Euler();
function updateHeadPools(glE){
  const im=HPOOL.im, im2=HPOOL.im2; let n=0, n2=0;
  if(glE>0.04){
    for(const c of cars){
      if(c.dead||c.player) continue;   // у машины игрока — настоящие прожекторы и свои лучи
      const sp=(c.copPursuit||(c.knockT||0)>0)?Math.hypot(c.vx||0,c.vz||0):c.spd;
      if(sp<1.5) continue;
      const x=c.g.position.x, z=c.g.position.z, dx=x-camera.position.x, dz=z-camera.position.z;
      if(dx*dx+dz*dz>16900) continue;
      const hd=((c.yv!==undefined)&&(c.copPursuit||(c.knockT||0)>0))?c.yv:(c.g.rotation.y||0)+Math.PI/2, fx=Math.sin(hd), fz=Math.cos(hd);
      const px=x+fx*3.4, pz=z+fz*3.4;
      const gy1=groundY(px,pz,c.g.position.y+1);   // ФБ52: одна проба на оба пула: метки в 6.2 м друг от друга под одним кузовом — та же земля (кроме рамп/бордюров)
      _hpP.set(px,gy1+0.05,pz);
      _hpE.set(0,hd,0); _hpQ.setFromEuler(_hpE); _hpS.set(2.6,1,4.2);
      _hpM.compose(_hpP,_hpQ,_hpS); im.setMatrixAt(n++,_hpM);
      // хвост: позади машины (-heading), уже и короче пятна фар
      const tx=x-fx*2.8, tz=z-fz*2.8;
      _hpP.set(tx,gy1+0.05,tz);   // ФБ52: была вторая groundY на машину
      _hpE.set(0,hd,0); _hpQ.setFromEuler(_hpE); _hpS.set(2.0,1,2.8);
      _hpM.compose(_hpP,_hpQ,_hpS); im2.setMatrixAt(n2++,_hpM);
    }
  }
  im.count=n; im.instanceMatrix.needsUpdate=true;
  HPOOL.mat.opacity=glE*0.30; im.visible=n>0;
  im2.count=n2; im2.instanceMatrix.needsUpdate=true;
  HPOOL.mat2.opacity=glE*0.22; im2.visible=n2>0;
}
// кадр воздуха. Вызов — ПОСЛЕ выставления базового тумана/солнца/неба в frame().
function airFrame(dt,now,t,day,glE){
  // влага: дождь мочит 6 с, сохнет 40 с
  AIRF.wet=CL(AIRF.wet+(RAIN.on?dt/6:-dt/40),0,1);
  // утренний туман: окно 05:00–09:00, пик 06:00–07:00
  const tm=(t+0.042)%1, morn=SM(0.0,0.02,tm)*(1-SM(0.04,0.13,tm));   // пик 06:00–07:00, к 09:00 растворяется
  AIRF.k=Math.max(morn, AIRF.wet*0.75);
  // пустыня (кварталы i>=10, j<9): всегда дымка, раз в ~75 с — буря на ~35 с
  // фикс бага 4/5: зона мез/смотровой (x 700..870, z 180..450) ИСКЛЮЧЕНА из пустынного
  // дыма — с смотровой мезы A дымка душила вид на город (FogExp2 ~0.0078 -> ~99% тумана
  // на 280-520 м, неон не читался вовсе). Дымка в дюнах к западу/югу от мез сохранена.
  const inMesa=SM(690,710,playerState.x)*(1-SM(860,880,playerState.x))*SM(170,190,playerState.z)*(1-SM(440,460,playerState.z));
  const inD=SM(500,540,playerState.x)*(1-SM(470,500,playerState.z))*(1-inMesa);
  AIRF.sandT-=dt; if(AIRF.sandT<=0){ AIRF.storm=!AIRF.storm; AIRF.sandT=AIRF.storm?R(30,40):R(35,50); }
  const tgt=inD*(AIRF.storm?1:0.15);   // фикс 4/5: базовая дымка 0.32->0.15 (не душит горизонт)
  AIRF.sand+=(tgt-AIRF.sand)*Math.min(1,dt*(tgt>AIRF.sand?0.5:0.35));
  // туман
  const fog=scene.fog;
  if(AIRF.k>0.01){ fog.color.lerp(_cAir, AIRF.k*(0.35+0.45*day)); fog.density+=AIRF.k*0.005; }   // ФБ95-5: было 0.0075
  if(AIRF.sand>0.01){ const s=AIRF.sand;
    _cTmp.copy(_cSandD).lerp(_cSandN,1-day); fog.color.lerp(_cTmp,s*0.92);
    fog.density=Math.max(fog.density,0.0025)+s*0.004;   // ФБ95-5: было max 0.0035 + s*0.006   // фикс 4/5: вклад дыма 0.013->0.006
    hemi.color.lerp(_cSandD,s*0.6);
    sunSprite.material.opacity*=(1-s*0.85); sunHalo.material.opacity*=(1-s); }
  // ЛЕС (шаг 4a): свой туман и приглушённый свет по зоне игрока (лесной квадрат i,j 9..12,
  // плавные борта 452-486 / 670-698). НОВЫХ источников света нет: база hemi/sun/спрайтов
  // сбрасывается frame() ПЕРЕД вызовом airFrame, поэтому умножение здесь безопасно
  // (образец — пустынная ветка sand выше; инвариант «число светов константно» соблюдён).
  const inF=SM(452,486,playerState.x)*(1-SM(670,698,playerState.x))*SM(452,486,playerState.z)*(1-SM(670,698,playerState.z));
  AIRF.forest+=(inF-AIRF.forest)*Math.min(1,dt*0.8);
  if(AIRF.forest>0.01){ const f=AIRF.forest;
    fog.color.lerp(_cForest,f*0.55);
    fog.density+=f*0.006;   // ФБ95-5: было 0.0095 (лес заметно гуще базы)                       // заметно гуще: база 0.0022-0.0037 -> ~0.012
    hemi.intensity*=(1-f*0.40); sun.intensity*=(1-f*0.32);
    sunSprite.material.opacity*=(1-f*0.45); sunHalo.material.opacity*=(1-f*0.45); }
  skyMat.uniforms.sandAmt.value=AIRF.sand;
  // мокрое: асфальт, тротуар, лужи
  const w=AIRF.wet;
  if(roadMat){ roadMat.roughness=0.95-0.67*w; roadMat.color.setHex(w>0.02?0x9aa0a8:0xffffff); }
  walkMat.roughness=0.9-0.5*w;
  PUDDLE.mat.opacity=w*0.85; PUDDLE.mesh.visible=w>0.01;
  // АУДИТ-31: прямая запись envMap УБРАНА — суточный swap луж ведёт reflSwaps (16_refl.js): канон
  // PUDDLE_NIGHT/cityEnv живёт там же, где probe-отражение, и пишется через трекань REFL.written (reflWrite).
  // Прежняя прямая запись в обход треканя оставляла reflSwaps с «prev===obj» — при смене дня/ночи лужи
  // теряли живое отражение probe и оставались на канон-карте.
  // буря
  SAND.pts.visible=AIRF.sand>0.03;
  if(SAND.pts.visible){ SAND.pts.material.opacity=AIRF.sand*0.5; updateSand(dt,now); }
  updateHeadPools(glE);
}

const LAMPCONE={n:10,t:0,vis:false};
// ФБ53: FrontSide вместо DoubleSide — открытый конус при DoubleSide+Additive красил
//   каждый пиксель силуэта дважды (обе полусферы проходили depth-тест): fill по конусам
//   делим на 2 при той же яркости (компенсация удвоением opacity в updateLampCones).
//   Общая геометрия cg и число мешей (LAMPCONE.n=10) не тронуты.
const lampConeMat=new THREE.MeshBasicMaterial({color:0xffcf96,transparent:true,opacity:0,
  blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,fog:false,toneMapped:false});
(function(){
  const cg=new THREE.CylinderGeometry(0.2,1,1,10,1,true);
  for(let i=0;i<LAMPCONE.n;i++){
    const m=new THREE.Mesh(cg,lampConeMat); m.visible=false; scene.add(m); LAMPCONE.list=LAMPCONE.list||[]; LAMPCONE.list.push(m);
  }
})();
function updateLampCones(dt,glE,now){
  const on=glE>0.32;   // только в темноте; днём конусы честно тают
  // ФБ98-2: в tile-режиме конусы фонарей форварда скрыты — свечение в tile рисует композит
  // (виртуальные лампы + lampPool), аддитивные конусы поверх композита = «второй слой» (фидбек «кринж»)
  if(window.TILE_ACTIVE&&on){ if(LAMPCONE.vis){ for(const m of LAMPCONE.list) m.visible=false; LAMPCONE.vis=false; } return; }
  lampConeMat.opacity=on?glE*0.32+Math.sin(now*0.0021)*0.024:0;   // ФБ53: x2 — FrontSide рисует один аддитивный слой вместо двух
  if(!on){ if(LAMPCONE.vis){ for(const m of LAMPCONE.list) m.visible=false; LAMPCONE.vis=false; } return; }
  LAMPCONE.t-=dt;
  if(LAMPCONE.t>0) return;   // пересадка конусов — редкая (0.3 с), позиция за кадр не меняется
  LAMPCONE.t=0.3;
  const PX=playerState.x, PZ=playerState.z, cand=[];
  for(let k=0;k<lampGlowArr.length;k+=3){
    if(lampGlowArr[k+1]<0) continue;   // сбитый фонарь не светит
    const ax=lampGlowArr[k]-PX, az=lampGlowArr[k+2]-PZ, d2=ax*ax+az*az;
    if(d2<3844) cand.push([d2,k]);
  }
  cand.sort((a,b)=>a[0]-b[0]);
  // Посадка конуса (фикс «конус у причала висит в воздухе»): ВЕРХ — у плафона
  // фонаря (lampGlowArr[k+1]), НИЗ — на земле ПОД фонарём. Раньше посадка была
  // жёстко PLAT_H+3.5 (низ y≈0.21 — городской тротуар), а фонари набережной
  // стоят на деке RIVER_FY=-1.04 — низ висел на 1.25 м выше настила. groundY
  // (11_ui_input) в рантайме доступна; кэш по индексу фонаря (NaN=не считался).
  if(!LAMPCONE.ground) LAMPCONE.ground=new Float32Array(lampGlowArr.length/3).fill(NaN);
  for(let i=0;i<LAMPCONE.n;i++){
    const m=LAMPCONE.list[i], c=cand[i];
    if(c){ const k=c[1], gi=k/3;
      let gy=LAMPCONE.ground[gi];
      if(isNaN(gy)){ gy=groundY(lampGlowArr[k],lampGlowArr[k+2],0); LAMPCONE.ground[gi]=gy; }
      const top=lampGlowArr[k+1];   // плафон; сбитый фонарь отсеян выше (y<0)
      const hgt=Math.max(2,top-gy);
      m.position.set(lampGlowArr[k],(top+gy)/2,lampGlowArr[k+2]);
      m.scale.set(2.35*hgt/7,hgt,2.35*hgt/7); m.visible=true;
    } else m.visible=false;
  }
  LAMPCONE.vis=true;
}

// --- ПАР ИЗ РЕШЁТОК: 16 точек у подножий зданий, ОДИН draw call (Points,
//     позиции мутируются в буфере, аллокаций нет). Аддитивный: ночью подсвечен
//     фонарями и неоном, днём естественно тает на светном небе ---
const STEAM={n:16,pts:[]};
(function(){
  const SPOTS=[[216.8,216.8],[251.2,216.8],[216.8,251.2],[251.2,251.2],
               [164.8,164.8],[303.2,216.8],[164.8,269],[269,303.2],
               [112.8,112.8],[355.2,112.8],[112.8,355.2],[355.2,355.2],
               [269,164.8],[164.8,216.8],[216.8,164.8],[303.2,303.2]];
  for(const [x,z] of SPOTS){ const c=collide(x,z,0.6,PLAT_H); STEAM.pts.push([c[0],c[1],Math.random()*4]); }
  const sg=new THREE.BufferGeometry();
  sg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(STEAM.n*3),3));
  const sm=new THREE.Points(sg,new THREE.PointsMaterial({size:3.6,map:glowT,color:0x93a4b8,transparent:true,
    opacity:0.26,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true}));
  sm.frustumCulled=false; scene.add(sm); STEAM.geo=sg; STEAM.mesh=sm;   // mesh сохраняем: дневной гейт visible в frame() (14)
})();
function updateSteam(dt,now){
  const a=STEAM.geo.attributes.position.array;
  for(let i=0;i<STEAM.n;i++){
    const p=STEAM.pts[i], q=(now*0.00035+p[2])%1;   // цикл подъёма ~2.9 с, фазы разные
    const k=i*3;
    a[k]=p[0]+Math.sin(now*0.0011+p[2]*7)*0.5;
    a[k+1]=PLAT_H+0.25+q*3.6;
    a[k+2]=p[1]+Math.cos(now*0.0009+p[2]*5)*0.5;
  }
  STEAM.geo.attributes.position.needsUpdate=true;
}

// --- ВОЗДУШНЫЙ ТРАФИК: 4 «лайнера» на 105-150 м — полоса-силуэт + мигающий
//     маячок. Коридоры выбраны ВНЕ габаритов офиса и Arasaka (иначе проходит
//     сквозь мачту башни) ---
const AIR={list:[]};
(function(){
  const tg=new THREE.PlaneGeometry(9,0.55); tg.rotateX(-Math.PI/2);
  const LANES=[{horiz:true,lane:96},{horiz:true,lane:300},{horiz:false,lane:110},{horiz:false,lane:396}];
  for(let i=0;i<4;i++){
    const L2=LANES[i];
    const mat=new THREE.MeshBasicMaterial({color:0xaad4ff,transparent:true,opacity:0.4,
      blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false,side:THREE.DoubleSide});
    const m=new THREE.Mesh(tg,mat);
    const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:i%2?0xff5a5a:0xcfe6ff,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
    spr.scale.setScalar(1.7); m.add(spr);
    const y=R(108,148), t0=R(MINX,MAXX);
    if(L2.horiz){ m.position.set(t0,y,L2.lane); }
    else { m.position.set(L2.lane,y,t0); m.rotation.y=Math.PI/2; }
    scene.add(m);
    AIR.list.push({g:m,spr,horiz:L2.horiz,dir:Math.random()<0.5?1:-1,y,t:t0,lane:L2.lane,speed:R(26,48)});
  }
})();
function updateAirTraffic(dt,now){
  for(const a of AIR.list){
    a.t+=a.speed*dt*a.dir;
    if(a.t>MAXX+40) a.t=MINX-40; if(a.t<MINX-40) a.t=MAXX+40;   // ушёл за карту — вошёл с другой стороны
    const yy=a.y+Math.sin(now*0.0005+a.speed)*2;
    if(a.horiz) a.g.position.set(a.t,yy,a.lane); else a.g.position.set(a.lane,yy,a.t);
    const bl=0.55+0.45*Math.sin(now*0.004+a.speed*3);   // проблесковый маячок
    a.spr.material.opacity=bl; a.g.material.opacity=0.2+bl*0.22;
  }
}

// ==== РАДИО «NEON FM»: синтвейв в машине (N вкл/выкл). Планировщик — как у
//     «Сильверхенда» (lookahead по actx.currentTime), играет ТОЛЬКО при езде.
//     MP3: впиши в RADIO_MP3 'data:audio/mpeg;base64,....' — трек заиграет
//     вместо синтезатора (тот же трак: gain → master). ====
const RADIO_MP3='';
const RADIO={on:false,st:0,step:0,nextT:0,gain:null,mp3Src:null};
// три станции: один планировщик, разные темп/аккорды/тембр (N листает по кругу)
const RADIO_ST=[
  {name:'НЕОН FM',    bpm:125, chords:[[110,164.8,261.6],[87.3,130.8,220],[130.8,164.8,196],[98,146.8,246]], bass:'sawtooth', cut:700,  padCut:900,  hat:0.05,  padVol:0.016, bassVol:0.11},
  {name:'ЛО-ФАЙ 103', bpm:76,  chords:[[110,130.8,164.8],[98,123.5,164.8],[87.3,110,174.6],[98,146.8,196]],  bass:'sine',     cut:420,  padCut:650,  hat:0.022, padVol:0.02,  bassVol:0.13},
  {name:'РАДИО ВАТТ', bpm:138, chords:[[82.4,123.5,196],[92.5,138.6,220],[110,164.8,207.7],[82.4,123.5,185]], bass:'square',   cut:950,  padCut:1100, hat:0.07,  padVol:0.013, bassVol:0.12},
];
function radioStop(){   // плавный выход: гейн в ноль, узел умирает через 0.6 с
  if(RADIO.gain){ const g=RADIO.gain; try{ g.gain.setTargetAtTime(0,actx.currentTime,0.12); }catch(e){}
    setTimeout(function(){ try{ g.disconnect(); }catch(e){} },600); RADIO.gain=null; }
  if(RADIO.mp3Src){ try{ RADIO.mp3Src.stop(); }catch(e){} RADIO.mp3Src=null; }
}
function radioToggle(){   // N листает по кругу: ВЫКЛ → НЕОН FM → ЛО-ФАЙ → ВАТТ → ВЫКЛ
  initAudio();
  if(!RADIO.on){ RADIO.on=true; RADIO.st=0; }
  else if(RADIO.st<RADIO_ST.length-1){ RADIO.st++; radioStop(); }   // смена станции: трак пересобирается
  else { RADIO.on=false; radioStop(); showMsg('РАДИО: ВЫКЛ',1.5); return; }
  showMsg('РАДИО: '+RADIO_ST[RADIO.st].name+(driving&&driving.type!=='heli'?'':' — заиграет в машине (N)'),2);
}
function updateRadio(){
  if(!actx) return;
  const playing=RADIO.on&&driving&&driving.type!=='heli'&&!ENDCAM.on;
  if(!playing){ if(RADIO.gain) radioStop(); return; }
  if(!RADIO.gain){
    RADIO.gain=actx.createGain(); RADIO.gain.gain.value=0; RADIO.gain.connect(actx.destination);
    RADIO.gain.gain.setTargetAtTime(0.16,actx.currentTime,0.3);
    RADIO.step=0; RADIO.nextT=actx.currentTime+0.05;
  }
  if(RADIO_MP3){   // встроенный трек: декодируется один раз, лупится
    if(!RADIO.mp3Src&&!RADIO.mp3Busy){
      RADIO.mp3Busy=true;
      fetch(RADIO_MP3).then(r=>r.arrayBuffer()).then(ab=>actx.decodeAudioData(ab)).then(buf=>{
        RADIO.mp3Busy=false;
        if(!RADIO.gain) return;
        const src=actx.createBufferSource(); src.buffer=buf; src.loop=true;
        const g=actx.createGain(); g.gain.value=0.5; src.connect(g); g.connect(RADIO.gain); src.start();
        RADIO.mp3Src=src;
      }).catch(()=>{ RADIO.mp3Busy=false; });
    }
    return;
  }
  // генератор станции: бас-восьмые + хэт + пэд-аккорды, параметры от RADIO_ST[st]
  const stn=RADIO_ST[RADIO.st], stepDur=60/stn.bpm/2;
  if(RADIO.nextT<actx.currentTime) RADIO.nextT=actx.currentTime+0.05;   // как у ROCK: залп догоняющего планирования после suspend вкладки (аудит-3)
  while(RADIO.nextT<actx.currentTime+0.4){
    const t0=RADIO.nextT, st=RADIO.step, chord=stn.chords[(st>>3)&3];
    if(st%2===0){   // бас
      const o=actx.createOscillator(), g=actx.createGain(), f=actx.createBiquadFilter();
      o.type=stn.bass; o.frequency.value=chord[0]/2;
      g.gain.setValueAtTime(stn.bassVol,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+stepDur*0.92);
      f.type='lowpass'; f.frequency.value=stn.cut;
      o.connect(f); f.connect(g); g.connect(RADIO.gain); o.start(t0); o.stop(t0+stepDur);
    } else {        // хэт
      const len=Math.floor(actx.sampleRate*0.03), buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
      for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
      const src=actx.createBufferSource(); src.buffer=buf;
      const g=actx.createGain(); g.gain.value=stn.hat;
      const f=actx.createBiquadFilter(); f.type='highpass'; f.frequency.value=6000;
      src.connect(f); f.connect(g); g.connect(RADIO.gain); src.start(t0);
    }
    if(st%8===0){   // пэд: два detuned-saw на аккорд, мягкая атака
      const padLen=stepDur*8;
      for(const fr of chord) for(const det of [-1.2,1.2]){
        const o=actx.createOscillator(), g=actx.createGain(), f=actx.createBiquadFilter();
        o.type='sawtooth'; o.frequency.value=fr+det;
        g.gain.setValueAtTime(0.0001,t0); g.gain.linearRampToValueAtTime(stn.padVol,t0+padLen*0.25);
        g.gain.setValueAtTime(stn.padVol,t0+padLen*0.85); g.gain.exponentialRampToValueAtTime(0.001,t0+padLen);
        f.type='lowpass'; f.frequency.value=stn.padCut;
        o.connect(f); f.connect(g); g.connect(RADIO.gain); o.start(t0); o.stop(t0+padLen+0.05);
      }
    }
    RADIO.step=(st+1)&15; RADIO.nextT=t0+stepDur;
  }
}

// ============================================================
// ФОТО-РЕЖИМ (P): орбита вокруг игрока/машины. Стрелки — поворот/высота,
// - и = — FOV, Enter — PNG-снимок в загрузки (render+toDataURL в одном тике —
// буфер не успевает очиститься). HUD скрыт; мир живёт — дождь/неон в кадре.
// ============================================================
const PHOTO={on:false,ang:0.7,h:3.0,dist:7,fov:55};
const PHOTO_HIDE=['navhud','mm','clock','phase','fps','wanted','hpwrap','hint','prompt','cross','tc','crunhud','taxihud','brand','tMenu','dbg','money','weap','evhud','evhudMin','drifthud','carhud','fuse','objhud','race','elevHint','aelevHint','narm'];   // дожим (аудит-2): дрифт/кузов/фьюз/задание/гонка/подсказки лифтов/отсчёт ядерки — visibility в photoSet глушит и их пер-кадровые opacity
function photoSet(on){
  PHOTO.on=on;
  for(const id of PHOTO_HIDE){ const el=document.getElementById(id); if(!el) continue;
    if(on){ if(el.dataset.phOp===undefined) el.dataset.phOp=el.style.opacity;   // прячем с запоминанием: у миникарты/часов/денег inline opacity='1' ставится один раз при буте — вернуть '' = навсегда CSS opacity:0 (аудит-2)
      el.style.opacity='0'; el.style.visibility='hidden'; }   // visibility глушит и пер-кадровые opacity (drifthud/подсказки лифта), и невидимые .tbtn, которые ловили клики сквозь opacity:0
    else { el.style.opacity=el.dataset.phOp!==undefined?el.dataset.phOp:''; delete el.dataset.phOp; el.style.visibility=''; }
  }
  showMsg(on?'ФОТО-РЕЖИМ: стрелки — ракурс · -/= — обзор · Enter — снимок · P — выход':'ФОТО-РЕЖИМ ВЫКЛ',2.5);
}
function photoSnap(){
  try{
    renderFrame(BLOOM.k);   // свежий кадр в буфер (со свечением, если оно сейчас активно) — toDataURL в том же тике
    const a=document.createElement('a');
    a.download='neongrid_'+Date.now()+'.png';
    a.href=renderer.domElement.toDataURL('image/png');
    a.click();
    showMsg('КАДР СОХРАНЁН В ЗАГРУЗКИ',2);
  }catch(e){ showMsg('СНИМОК НЕ УДАЛСЯ',2); }
}
// --- ФИНАЛЬНЫЙ КАДР: после финального разговора у бармена камера отрывается и
//     медленно уходит назад-вверх (в сторону от руин), взгляд уплывает на
//     выжженный квартал Arasaka — за ним встаёт солнце (эпилог = t≈0.007, 06:10).
//     8 с, титр на 5.4-й, потом обычная камера вернётся к игроку (camPos
//     синхронится каждый кадр — рывка не будет) ---
const ENDCAM={on:false,t:0,titled:false};
function endCamStart(){
  ENDCAM.on=true; ENDCAM.t=0; ENDCAM.titled=false;
  showMsg('НАСТУПИЛО УТРО · +$5000',4);
}
function endCamTick(dt){
  ENDCAM.t+=dt;
  const q=Math.min(ENDCAM.t/8,1), e2=q*q*(3-2*q);   // smoothstep: старт и финиш мягкие
  const ps=playerState;
  const ex=ps.x-15, ey=ps.y+24, ez=ps.z-17;
  camPos.set(ps.x+(ex-ps.x)*e2, 1.9+(ey-1.9)*e2, ps.z+(ez-ps.z)*e2);
  camera.position.copy(camPos);
  _vDes.set(ps.x+(332-ps.x)*e2, ps.y+1.4+(9-ps.y-1.4)*e2, ps.z+(233-ps.z)*e2);
  camera.lookAt(_vDes.x,_vDes.y,_vDes.z);
  if(ENDCAM.t>5.4&&!ENDCAM.titled){ ENDCAM.titled=true; showMsg('СТАЛЬНОЙ ДОЖДЬ · ЗАВЕРШЁН',5); }
  if(q>=1) ENDCAM.on=false;
}

// --- «БАЙКА»: после финала каждый день на закате (18:00–22:00) на парапете
//     Mindbox снова сидит серебряорукий силуэт — тот, о котором бармен сказал
//     «считал байкой». Подойдёшь ближе 4.5 м — рассыпается энграммой (мини-дерез:
//     общая cyan-краска, глитч, осколки, engramSound). Не подошёл — к 22:00 его
//     «и не было». ВАЖНО: сутки = 60 реальных секунд → окно ≈10 с; материалов
//     НЕ касаемся (stdMat-пул общий со всеми педами) — только visible/scale;
//     геометрия buildJohnny собственная — диспозим через johnnyGeoFree; shared-геометрии
//     педов johnnyGeoFree не трогает ---
const LEGEND={g:null,day:-1,phase:'off',t:0,flk:0,shards:null};
const legendHoloMat=new THREE.MeshBasicMaterial({color:0x6fd8ff,transparent:true,opacity:0.8,
  toneMapped:false,depthWrite:false,fog:false});
function updateLegend(dt,now){
  if(!STORY.finished) return;
  const t=((now-startTime)/1000)%DAY_SECONDS/DAY_SECONDS;
  const day=Math.floor((now-startTime)/(DAY_SECONDS*1000));
  const inWin=t>=0.5&&t<0.6667;
  if(LEGEND.phase==='off'){
    if(inWin&&LEGEND.day!==day&&!LEGEND.g){
      LEGEND.day=day; buildJohnny();          // ставит сидящую фигуру ровно на парапет
      LEGEND.g=STORY.johnny; STORY.johnny=null; STORY.ember=null;   // сюжету он больше не принадлежит
      LEGEND.phase='sit'; LEGEND.flk=0;
    }
    return;
  }
  if(LEGEND.phase==='sit'){
    if(!inWin){ scene.remove(LEGEND.g); johnnyGeoFree(LEGEND.g); LEGEND.g=null; LEGEND.phase='off'; return; }   // геометрии — собственные buildJohnny, диспозим (байка спавнится раз в сутки, аудит-3)
    LEGEND.flk+=dt;
    LEGEND.g.visible=!((LEGEND.flk%4.3)<0.09);   // редкий кадр-«дозрение»: байка же
    const p=playerState, dx=p.x-LEGEND.g.position.x, dz=p.z-LEGEND.g.position.z;
    if(dx*dx+dz*dz<20.25&&Math.abs(p.y-LEGEND.g.position.y)<3){
      LEGEND.phase='derez'; LEGEND.t=0;
      LEGEND.g.traverse(o=>{ if(o.isMesh){ o.material=legendHoloMat; } });
      LEGEND.g.visible=true;
      const sh=[];                             // одноразовое событие — аллокации допустимы
      for(let i=0;i<14;i++){
        const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0x6fd8ff,transparent:true,
          blending:THREE.AdditiveBlending,depthWrite:false,opacity:0.8}));
        s.position.set(LEGEND.g.position.x+(Math.random()*2-1)*0.4, LEGEND.g.position.y+0.3+Math.random()*1.4,
          LEGEND.g.position.z+(Math.random()*2-1)*0.4);
        s.scale.setScalar(0.16+Math.random()*0.2); scene.add(s); sh.push({s,v:0.5+Math.random()*0.5});
      }
      LEGEND.shards=sh; engramSound();
    }
    return;
  }
  // derez: 1.7 с глитча и вытяжения, потом убрать вместе с осколками
  LEGEND.t+=dt;
  const q=LEGEND.t/1.7;
  legendHoloMat.opacity=Math.max(0,0.8*(1-q))+0.05*Math.sin(LEGEND.t*42);
  LEGEND.g.scale.x+=(1-LEGEND.g.scale.x)*0.3;
  if(Math.random()<0.12) LEGEND.g.scale.x=1+(Math.random()*2-1)*0.3;
  if(q>0.55) LEGEND.g.scale.y=1+(q-0.55)*1.6;
  for(const it of LEGEND.shards){ it.s.position.y+=it.v*dt; it.s.material.opacity=0.8*(1-q); }
  if(LEGEND.t>=1.7){
    scene.remove(LEGEND.g); johnnyGeoFree(LEGEND.g); LEGEND.g=null;
    for(const it of LEGEND.shards){ scene.remove(it.s); it.s.material.dispose(); }
    LEGEND.shards=null; LEGEND.phase='off';
    legendHoloMat.opacity=0.8;
  }
}

// --- МАЯК ЦЕЛИ: ненавязчивый циановый столб (цвет и форма — в пару к ромбу на
//     миникарте) над storyObjectivePos(). Один меш, переезжает по тику HUD (45 мс);
//     базу даёт groundY от позиции игрока: с улицы столб у стены здания, на этаже
//     цели — на этаже. Сквозь стены не светит (depth test) ---
let storyBeacon=null;
function updateStoryBeacon(){
  if(STORY.finished){ if(storyBeacon) storyBeacon.visible=false; return; }   // маяк и ДО старта: бар виден сразу
  const mk=storyObjectivePos();
  if(!mk){ if(storyBeacon) storyBeacon.visible=false; return; }
  if(!storyBeacon){
    storyBeacon=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.62,11,10,1,true),
      new THREE.MeshBasicMaterial({color:0x7fe0ff,transparent:true,opacity:0.14,
        blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));
    storyBeacon.renderOrder=3; scene.add(storyBeacon);
  }
  storyBeacon.position.set(mk.x,groundY(mk.x,mk.z,playerState.y)+5.4,mk.z);
  storyBeacon.visible=true;
  storyBeacon.material.opacity=0.11+0.045*Math.sin(performance.now()*0.0035);
}

// --- Оружие Адама: красная плазма, шаблон specFight (босс Mindbox) — тот же
//     темп и урон, «без жести»; стреляет только со своего этажа и только по LOS ---
const ADAM_MAT=new THREE.SpriteMaterial({map:glowT,color:0xff3040,transparent:true,
  blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
ADAM_MAT.toneMapped=false;
const adamShots=[]; let adamCd=2.2;
function adamFight(dt){
  adamCd-=dt;
  if(!ADAM||ADAM.down>0||ADAM.dead) return;
  if(Math.abs(playerState.y-ADAM.g.position.y)>2.2) return;
  if(adamCd>0) return;
  const gx=ADAM.g.position.x, gy=ADAM.g.position.y+1.6, gz=ADAM.g.position.z;
  const dx=playerState.x-gx, dz=playerState.z-gz, dy=(playerState.y+1.05)-gy;
  const d=Math.hypot(dx,dy,dz);
  if(d>26||d<1.5) return;
  if(segBlocked(gx,gz,playerState.x,playerState.z,gy,true)) return;
  ADAM.g.rotation.y=Math.atan2(dx,dz);
  adamCd=R(1.0,1.6);
  const from=ADAM.muzzle?ADAM.muzzle.getWorldPosition(_vShot):ADAM.g.position;
  const sp=new THREE.Sprite(ADAM_MAT);
  sp.scale.setScalar(0.4); sp.position.copy(from);
  const vel=new THREE.Vector3(playerState.x-from.x,(playerState.y+1.05)-from.y,playerState.z-from.z).normalize().multiplyScalar(12);
  vel.x+=R(-0.35,0.35); vel.y+=R(-0.2,0.2); vel.z+=R(-0.35,0.35);
  scene.add(sp); adamShots.push({s:sp,v:vel,t:0});
  zapSound(true);
}
function adamShotsUpdate(dt){
  for(let i=adamShots.length-1;i>=0;i--){
    const sh=adamShots[i]; sh.t+=dt;
    const steps=Math.max(1,Math.ceil(sh.v.length()*dt/0.35));
    let gone=false;
    for(let k=0;k<steps;k++){
      const ox=sh.s.position.x, oz=sh.s.position.z;
      sh.s.position.addScaledVector(sh.v,dt/steps);
      const pp=sh.s.position;
      const ddx=pp.x-playerState.x, ddy=pp.y-(playerState.y+1.05), ddz=pp.z-playerState.z;
      if(ddx*ddx+ddy*ddy+ddz*ddz<1.0){ addSparks(pp,null,0xff4a4a,14); damagePlayer(10,'boss'); shake=Math.min(1.2,shake+0.7); zapSound(false); gone=true; break; }
      if(segBlocked(ox,oz,pp.x,pp.z,pp.y)){ addSparks(pp,null,0xff6a4a,6); gone=true; break; }
    }
    if(gone||sh.t>4){ scene.remove(sh.s); adamShots.splice(i,1); }
  }
}

function fmtClock(h,m){ return String(Math.floor(h)).padStart(2,'0')+':'+String(Math.floor(m/5)*5).padStart(2,'0'); }

