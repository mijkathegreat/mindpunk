// ============================================================
// NEON GRID — 01_core: ядро: хелперы, renderer+качество, небо, текстуры, merge-геометрия
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";
// Глобальный хук ошибок — ПЕРВЫМ в первом файле: исключение при загрузке любого
// из js/01..14 раньше попадало только в консоль (14_main со своим хуком грузился
// последним, обрыв IIFE молча обрезал половину мира). Теперь всё видно в
// window.__errs — тем же каналом, что читают тесты. Ошибка внутри frame() тоже
// сюда: rAF-цепь рвётся молча — без хука «игра зависла» без единого следа.
window.addEventListener('error',function(e){
  (window.__errs=window.__errs||[]).push((e.message||'error')+' @'+(e.lineno||0));
});

/* ============================================================
   NEON GRID — a fully procedural GTA-style city in one file.
   three.js r128 · no external assets · everything canvas-painted
   ============================================================ */

// ---------- tiny helpers ----------
const R  = (a,b)=>a+Math.random()*(b-a);
const RI = (a,b)=>Math.floor(a+Math.random()*(b-a+1));
const CH = arr=>arr[Math.floor(Math.random()*arr.length)];
const CL = (x,a,b)=>Math.max(a,Math.min(b,x));
const SM = (a,b,x)=>{const t=CL((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const LP = (a,b,t)=>a+(b-a)*t;
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t^t>>>7;t=Math.imul(t^t>>>4|seed|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

// ---------- renderer / scene ----------
const canvas = document.getElementById('gl');
// ФБ53: холстовый MSAA нужен только там, где сцена льётся прямо в холст.
// На WebGL2 штатные уровни (q0..q2) ведут сцену в rtA (WebGLMultisampleRenderTarget,
// свой MSAA×4, комментарий у bloomTargets), а в холст летит только композит-квад:
// мультисэмдовый бакбуфер холста оплачивается памятью и ×4 записью, но ни одного
// треугольника сцены не сглаживает. antialias:true остаётся только когда прямого
// пути не избежать (WebGL1 или THREE без WebGLMultisampleRenderTarget — тот же
// критерий, что BLOOM.ok ниже). Осознанная плата: на q>=3 (прямой рендер в холст
// на WebGL2) сглаживания больше нет — лестница на минимальных уровнях качества;
// пересоздание рендерера на переходе q3 рискованно (общие геометрии CAR_SHARED_GEO,
// инварианты диспозала ФБ51), поэтому решение одно — на старте, до постройки мира.
// Проба контекста одноразовая и освобождается WEBGL_lose_context сразу.
const _wgl2post=(()=>{try{const c=document.createElement('canvas');const g=c.getContext('webgl2');
  if(g){const l=g.getExtension('WEBGL_lose_context');if(l)l.loseContext();}
  return !!g&&!!THREE.WebGLMultisampleRenderTarget;}catch(e){return false;}})();
const renderer = new THREE.WebGLRenderer({canvas, antialias:!_wgl2post});
// ФБ108-3: render-gate staged-boot: city.html грузит js ПОЭТАПНО и rAF тикнет между файлами — рендер
// НЕПОЛНОЙ сцены ронял three.min.js (attribute upload, 'Script error. @0': Cr.upload<-renderBufferDirect
// <-renderFrame) на frame ~5 и убивал rAF-цикл (сюжет вставал на sunset->roof, johnny multi). Флаг __bootReady
// ставит js/16 (последний файл в обоих контурах: multi и inline-бандл); до него рендер пропускается —
// лоадер city.html закрывает экран, игрок потерь не видит.
const _rrBoot=renderer.render.bind(renderer);
renderer.render=function(sc,cam){ if(!window.__bootReady) return; return _rrBoot(sc,cam); };
// ---------- adaptive quality ----------
// внутреннее разрешение рендера падает, если FPS просел, и возвращается обратно,
// когда всё хорошо. HUD/минекарта при этом остаются пиксель-в-пиксель.
const DPR_CAP = Math.min(window.devicePixelRatio||1, 1.5);
const Q_STEPS = [1, 0.86, 0.74, 0.62, 0.5];
// ФБ53g: размер карты теней ПОСТОЯННЫЙ — смена размера dispose+realloc-ала карту
// shadow на КАЖДОМ шаге лестницы (вместе с реаллокацией холста = каскад фризов на
// первой ночи сессии); экономия остаётся через частоту перерисовки Q_SH_EVERY ниже.
const Q_SHADOW  = [4096, 4096, 2048, 2048, 2048];  // размер карты теней на уровень качества; ФБ74: 4096 на двух верхних — texel орто ±95 м 9.3->4.6 см (фидбек «тени всё ещё более пиксельные»)
// ФБ97: ULTRA-мастер «тяжёлой графики» — меню «УЛЬТРА-ПАСТ» + клавиша U + поле сейва ultra. Индивидуальные
// флаги (probe/ssao/shafts/waves/shadow/bloom) — частичный откат из консоли (window.__ULTRA.x=0).
// on=0 — ВСЕ фичи выключены = поведение до ФБ97 (полный откат раунда).
window.__ULTRA={on:1, probe:1, ssao:1, shafts:1, waves:1, shadow:1, bloom:1};
function ultraOn(){ const U=window.__ULTRA; return !!(U&&U.on); }
window.__ultraToggle=function(){ const U=window.__ULTRA; if(!U) return; U.on=U.on?0:1;
  applyQuality();   // размер карты теней (8192 под ULTRA.shadow на q0)
  if(BLOOM.w) bloomTargets(BLOOM.w,BLOOM.h);   // разрешение tight-цепи bloom (ФБ97)
  if(window.REFL&&window.REFL.cube) window.REFL.size=0;   // куб probe пересоберётся в новом разрешении (16)
  if(typeof showMsg==='function') showMsg('УЛЬТРА-ПАСТ: '+(U.on?'ВКЛ':'ВЫКЛ'),1.8);
};
window.addEventListener('keydown',e=>{ if(e.code!=='KeyU'||e.repeat) return; window.__ultraToggle(); });   // ФБ97: U свободен в карте клавиш
const Q_SH_EVERY= [3,    3,    3,    3,    4];     // перерисовывать тени раз в N кадров (ФБ96-4: q0-q1 2->3 — треть shadow-перерисоков на CPU↔RAM)
let qLevel=0, qHoldUntil=0, shEvery=Q_SH_EVERY[0], shadowTick=0, _setShadowQ=null, _setCloudQ=null;
function applyQuality(){
  renderer.setPixelRatio(DPR_CAP*Q_STEPS[qLevel]); renderer.setSize(innerWidth,innerHeight);
  if(_setShadowQ) _setShadowQ((ultraOn()&&window.__ULTRA.shadow&&qLevel===0&&renderer.capabilities.maxTextureSize>=8192)?8192:Q_SHADOW[qLevel], Q_SH_EVERY[qLevel]);   // ФБ97: ULTRA.shadow — 8192 на высшем качестве (PCFSoft уже дефолт, 01:70)
  // Низкое качество — облака выключаются UNIFORM-ом: fbm 5 октав на каждый пиксель
  // неба каждый кадр — самая дорогая часть шейдера неба; перекомпиляции нет
  if(_setCloudQ) _setCloudQ(qLevel>=2?0:1);
}
applyQuality();
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15; // «открыточная» яркость: ACES+1.05 держал сцену в полутени
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Тени — самый дорогой проход (вся сцена рендерится ещё раз). Перерисовываем их
// не каждый кадр: тень отстаёт на 1-2 кадра, на глаз это незаметно, зато экономия ~вдвое.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

// ---------- BLOOM: свечение яркого (неон, окна, фары, пламя) ----------
// Пост-обработка СВОЯ (r128, без чужих файлов): сцена -> мультисэмпловый таргет
// (выход кодируется в sRGB ровно как на экран: r128 берёт кодирование у таргета)
// -> яркая часть в 1/4 разрешения -> гаусс (узкий в 1/4, широкий в 1/8) ->
// сложение на экран. Днём сила = 0 и кадр идёт НАПРЯМУЮ в холст (старый путь,
// ноль накладных расходов); то же на низком качестве (qLevel>=3) и на WebGL1.
// Тумблер — B (10_demo_save). Свет/материалы не трогает: чисто поверх кадра.
// renderRaw — без обёртки ?pose=1 (её ставит 14_main в самом конце загрузки):
// проходы пост-обработки обязаны идти мимо неё, иначе она повернёт ортокамеру.
const renderRaw=renderer.render.bind(renderer);
const BLOOM={on:true, ok:renderer.capabilities.isWebGL2&&!!THREE.WebGLMultisampleRenderTarget,   // AUDIT: флаг user убран — нигде не читался (запись BLOOM.user в 10_demo_save чистит чинитель того файла)
  th:0.78, base:0.95, k:0, str:0, act:false, debugPass:false, gOff:false,   // ФБ12-4: base 0.72->0.95 — ночной неон ярче (bloom ночью и так единственная сила)
  w:0, h:0, w4:0, h4:0, w8:0, h8:0, rtA:null, rtB:null, rtC:null, rtD:null, rtE:null,
  sc:null, cam:null, q:null, mBright:null, mBlur:null, mComp:null};
const _dbSize=new THREE.Vector3();
// ФБ59: дефолт FX-текстуры (1x1 чёрная) — пока tile не включался, tFx не сэмплируется (sFx=0)
const FXBLANK=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1,THREE.RGBAFormat);
FXBLANK.needsUpdate=true;
const BLOOM_VS='varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
function bloomInit(){
  const B=BLOOM; if(B.sc) return;
  B.sc=new THREE.Scene(); B.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const opt={depthTest:false,depthWrite:false,fog:false};
  B.mBright=new THREE.ShaderMaterial(Object.assign({uniforms:{tSrc:{value:null},texel:{value:new THREE.Vector2()},th:{value:B.th},
    tFx:{value:FXBLANK},sFx:{value:0}},
    vertexShader:BLOOM_VS,fragmentShader:[
    'uniform sampler2D tSrc; uniform vec2 texel; uniform float th; uniform sampler2D tFx; uniform float sFx; varying vec2 vUv;',
    'void main(){',
      // 4 отвода = коробка 2x2 исходных пикселей: даунсэмплинг без мерцания
    '  vec3 c=texture2D(tSrc,vUv+texel*vec2(-0.5,-0.5)).rgb+texture2D(tSrc,vUv+texel*vec2(0.5,-0.5)).rgb;',
    '  c+=texture2D(tSrc,vUv+texel*vec2(-0.5,0.5)).rgb+texture2D(tSrc,vUv+texel*vec2(0.5,0.5)).rgb;',
    '  c*=0.25;',
    // ФБ59: FX (tile-режим, fxRT) участвуют в пороге bloom как в форварде, где они были в сцене
    '  if(sFx>0.0){',
    '    vec3 f=texture2D(tFx,vUv+texel*vec2(-0.5,-0.5)).rgb+texture2D(tFx,vUv+texel*vec2(0.5,-0.5)).rgb;',
    '    f+=texture2D(tFx,vUv+texel*vec2(-0.5,0.5)).rgb+texture2D(tFx,vUv+texel*vec2(0.5,0.5)).rgb;',
    '    c+=f*0.25;',
    '  }',
    '  float b=max(c.r,max(c.g,c.b));',
    '  float k=clamp((b-th)*3.0,0.0,1.0);',   // мягкое колено: чуть выше порога — слабый ореол
    '  gl_FragColor=vec4(c*k,1.0);',
    '}'].join('\n')},opt));
  B.mBlur=new THREE.ShaderMaterial(Object.assign({uniforms:{tSrc:{value:null},dir:{value:new THREE.Vector2()}},
    vertexShader:BLOOM_VS,fragmentShader:[
    'uniform sampler2D tSrc; uniform vec2 dir; varying vec2 vUv;',
    'void main(){',   // гаусс 9 отводов через билинейную выборку (5 обращений к текстуре)
    '  vec3 c=texture2D(tSrc,vUv).rgb*0.227027;',
    '  c+=texture2D(tSrc,vUv+dir*1.3846).rgb*0.316216+texture2D(tSrc,vUv-dir*1.3846).rgb*0.316216;',
    '  c+=texture2D(tSrc,vUv+dir*3.2308).rgb*0.070270+texture2D(tSrc,vUv-dir*3.2308).rgb*0.070270;',
    '  gl_FragColor=vec4(c,1.0);',
    '}'].join('\n')},opt));
  B.mComp=new THREE.ShaderMaterial(Object.assign({uniforms:{tScene:{value:null},tTight:{value:null},tWide:{value:null},s1:{value:0},s2:{value:0},
      tFx:{value:FXBLANK},sFx:{value:0},tFxN:{value:FXBLANK},
      gSat:{value:1},gCon:{value:1},gVig:{value:0},gGrain:{value:0},gTime:{value:0}},
    vertexShader:BLOOM_VS,fragmentShader:[
    'uniform sampler2D tScene; uniform sampler2D tTight; uniform sampler2D tWide;',
    'uniform float s1; uniform float s2; uniform sampler2D tFx; uniform float sFx; uniform sampler2D tFxN; uniform float gSat,gCon,gVig,gGrain,gTime; varying vec2 vUv;',
    'void main(){',
    '  vec2 uv=clamp(vUv,0.002,0.998);',   // ореолы у кромки кадра не тянут «мусор» от ClampToEdge
    '  vec3 c=texture2D(tScene,vUv).rgb;',
    // ФБ59: FX поверх композита (tile); bloom-слагаемые уже учитывают их через tFx в mBright
    '  if(sFx>0.0){ c+=texture2D(tFx,vUv).rgb; vec4 fn=texture2D(tFxN,vUv); c=c*(1.0-fn.a)+fn.rgb; }',   // ФБ99: over-сведение normal-blend FX (fxNRT): аддитив клипал r,g на светлом фоне и желтил «звёздочку» босса
    // ФБ53: дневной композит вызывает mComp с s1=s2=0 (renderFrame, дневная ветка):
    // обе bloom-выборки читали бы тот же текст в тех же координатах просто чтобы
    // умножиться на ноль (ленивости в GLSL нет). Ветка по uniform-ам — весь draw
    // идёт одной веткой, дивергенции нет; при s==0 результат побитово прежний
    // (слагаемое = 0). Ночной путь (s1,s2>0) и clamp uv выше сохранены.
    '  if(s1>0.0){ c+=texture2D(tTight,uv).rgb*s1; }',
    '  if(s2>0.0){ c+=texture2D(tWide,uv).rgb*s2; }',
    // V4 grade: насыщенность/контраст вокруг среднего серого, виньетка, лёгкое зерно
    '  float l=dot(c,vec3(0.299,0.587,0.114));',
    '  c=mix(vec3(l),c,gSat);',
    '  c=(c-0.5)*gCon+0.5;',
    '  vec2 vv=vUv-0.5; c*=1.0-gVig*dot(vv,vv)*2.2;',
    '  c+=gGrain*(fract(sin(dot(vUv+vec2(gTime,gTime*1.7),vec2(12.9898,78.233)))*43758.5453)-0.5);',
    '  gl_FragColor=vec4(max(c,0.0),1.0);',
    '}'].join('\n')},opt));
  B.q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),B.mBright); B.q.frustumCulled=false; B.sc.add(B.q);
}
function bloomTargets(w,h){
  const B=BLOOM;
  if(B.rtA){ B.rtA.dispose(); B.rtB.dispose(); B.rtC.dispose(); B.rtD.dispose(); B.rtE.dispose(); }
  B.rtA=new THREE.WebGLMultisampleRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false});   // samples=4 по умолчанию
  B.rtA.texture.encoding=THREE.sRGBEncoding;
  B.w=w; B.h=h; const _b4=(ultraOn()&&window.__ULTRA.bloom)?1:4;   // ФБ97: ULTRA.bloom — tight-цепь bloom в ПОЛНОМ разрешении (1/4 = мыльный ореол; полный = читаемый неон)
  B.w4=Math.max(1,Math.round(w/_b4)); B.h4=Math.max(1,Math.round(h/_b4));
  B.w8=Math.max(1,Math.round(w/8)); B.h8=Math.max(1,Math.round(h/8));
  const rt=(ww,hh)=>new THREE.WebGLRenderTarget(ww,hh,{depthBuffer:false,stencilBuffer:false});
  B.rtB=rt(B.w4,B.h4); B.rtC=rt(B.w4,B.h4); B.rtD=rt(B.w8,B.h8); B.rtE=rt(B.w8,B.h8);
}
// V4 grade-параметры по времени суток: день — лёгкая сатурация/контраст и виньетка,
// ночь — виньетка глубже и зерно (плёночный шум). debugPass форсит нейтральные —
// доказательство «пасс-сквозь пиксель в пиксель» остаётся верным. gOff — для проб.
function gradeSet(m,nightK){ const u=m.uniforms;
  if(BLOOM.debugPass||BLOOM.gOff){ u.gSat.value=1; u.gCon.value=1; u.gVig.value=0; u.gGrain.value=0; return; }
  u.gSat.value=1.07-0.05*nightK; u.gCon.value=1.05-0.01*nightK;
  u.gVig.value=0.10+0.14*nightK; u.gGrain.value=0.014+0.016*nightK;
  u.gTime.value=performance.now()*0.001; }
function bloomPass(mat,src,rt){
  const B=BLOOM; B.q.material=mat; mat.uniforms.tSrc.value=src.texture;
  renderer.setRenderTarget(rt); renderRaw(B.sc,B.cam);
}
// ФБ68: запекание матриц с ОТСЕЧКОЙ скрытых поддеревьев. r128-овский updateMatrixWorld обходит
// ВСЕ 6766 объекта кадра, включая ~3734 СКРЫТЫХ (дальний пул педов, спрятанные props) — каждый
// кадр впустую compose+multiply. Скрытое поддерево в рендер не попадает, его матрицы никому не
// нужны; при показе объект композится в ТОМ ЖЕ кадре (логика frame() до рендера) — отстающего
// matrixWorld нет. force-пропагация как в r128 Object3D.updateMatrixWorld.
function updateWorldPruned(root,force){
  if(!force&&root.userData.__stW) return;   // ПЕРФ-P1: поддерево помечено как статичное — матрицы не пересчитываем и детей не обходим; force от родителя обязан пробить пометку
  if(root.matrixAutoUpdate) root.updateMatrix();
  if(force||root.matrixWorldNeedsUpdate){
    if(root.parent===null) root.matrixWorld.copy(root.matrix);
    else root.matrixWorld.multiplyMatrices(root.parent.matrixWorld, root.matrix);
    root.matrixWorldNeedsUpdate=false; force=true;
  }
  const ch=root.children;
  for(let i=0;i<ch.length;i++){ const c=ch[i]; if(c.visible) updateWorldPruned(c,force); }
}

// nightK — доля ночного света 0..1 (14_main: glE). Единственная точка вывода кадра.
function renderFrame(nightK){
  updateWorldPruned(scene,false);   // ФБ68: отсечка скрытых поддеревьев (было scene.updateMatrixWorld — ФБ67);
  // момент тот же, что был внутри renderer.render: логика кадра уже отработала, рендер ещё нет
  // AUDIT-4: updateWorldPruned пересобирает camera.matrixWorld (камера — ребёнок scene), но НЕ обновляет
  // camera.matrixWorldInverse — а renderer берёт viewMatrix/фрустум/modelViewMatrix из инверса и сам камеру не
  // обновляет (camera.parent===scene, не null — r128 пропускает обновление). Если камеру сдвинули после
  // синка цикла педов (фоторежим ставит орбиту в 14_main ПОСЛЕ pedCulled), кадр рендерился старым viewMatrix —
  // «фоторежим смотрит мимо игрока». Camera.updateMatrixWorld (r128) заодно инвертирует matrixWorldInverse.
  camera.updateMatrixWorld();
  const B=BLOOM; B.k=nightK;
  renderer.info.reset();
  const act=(B.on&&B.ok&&qLevel<3)||B.debugPass;
  const k=act?B.base*nightK:0; B.str=k;
  // V4: grade работает и ДНЁМ (composite-проход с обнулёнными bloom-слагами): сцена в rtA,
  // сверху один полноэкранный пасс. Низкое качество (qLevel>=3) и WebGL1 — прямой рендер.
  const grade=B.ok&&qLevel<3&&!B.gOff;
  if(k<=0.02&&!B.debugPass){
    if(!grade){ renderer.setRenderTarget(null); renderer.render(scene,camera); B.act=false; return; }
    B.act=true; bloomInit();
    renderer.getDrawingBufferSize(_dbSize);
    const w=Math.max(8,_dbSize.x|0), h=Math.max(8,_dbSize.y|0);
    if(w!==B.w||h!==B.h) bloomTargets(w,h);
    renderer.setRenderTarget(B.rtA); renderer.render(scene,camera);
    B.q.material=B.mComp;
    B.mComp.uniforms.tScene.value=B.rtA.texture; B.mComp.uniforms.tTight.value=B.rtA.texture; B.mComp.uniforms.tWide.value=B.rtA.texture;
    B.mComp.uniforms.s1.value=0; B.mComp.uniforms.s2.value=0;
    gradeSet(B.mComp,nightK);
    renderer.setRenderTarget(null); renderRaw(B.sc,B.cam); return; }
  B.act=true; bloomInit();
  renderer.getDrawingBufferSize(_dbSize);
  const w=Math.max(8,_dbSize.x|0), h=Math.max(8,_dbSize.y|0);
  if(w!==B.w||h!==B.h) bloomTargets(w,h);
  renderer.setRenderTarget(B.rtA); renderer.render(scene,camera);   // сцена (через обёртку pose — камеру ставит она)
  B.mBright.uniforms.texel.value.set(1/w,1/h);
  bloomPass(B.mBright,B.rtA,B.rtB);
  B.mBlur.uniforms.dir.value.set(1/B.w4,0); bloomPass(B.mBlur,B.rtB,B.rtC);
  B.mBlur.uniforms.dir.value.set(0,1/B.h4); bloomPass(B.mBlur,B.rtC,B.rtB);
  B.mBlur.uniforms.dir.value.set(2/B.w4,0); bloomPass(B.mBlur,B.rtB,B.rtD);
  B.mBlur.uniforms.dir.value.set(0,2/B.h4); bloomPass(B.mBlur,B.rtD,B.rtE);
  B.q.material=B.mComp;
  B.mComp.uniforms.tScene.value=B.rtA.texture; B.mComp.uniforms.tTight.value=B.rtB.texture; B.mComp.uniforms.tWide.value=B.rtE.texture;
  B.mComp.uniforms.s1.value=k*0.70; B.mComp.uniforms.s2.value=k*0.55;
  gradeSet(B.mComp,nightK);
  renderer.setRenderTarget(null); renderRaw(B.sc,B.cam);
}
renderer.info.autoReset=false;   // статистика F3 — за весь кадр (сцена + проходы), а не за последний проход

const scene  = new THREE.Scene();
// ФБ67: обход матриц ОДИН раз за кадр вместо каждого renderer.render (CPU-профиль: updateMatrixWorld
// = 23.8% кадра в tile — рендер зовётся 3 раза (пассы A/B/FX) и каждый запкавал compose+multiply для
// всех 6781 объектов). Ручной вызов: начало renderFrame (здесь) и tileFrame (js/15). Сцены BLOOM/compScene
// НЕ тронуты — у них свой autoUpdate (по паре объектов).
scene.autoUpdate = false;
scene.fog = new THREE.FogExp2(0x0a121e, 0.0030);
const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.1, 2000);

// lights
const hemi = new THREE.HemisphereLight(0x88aacc, 0x223344, 0.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-95; sun.shadow.camera.right=95;
sun.shadow.camera.top=95;   sun.shadow.camera.bottom=-95;
sun.shadow.camera.near=1;   sun.shadow.camera.far=300;
sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.6;
sun.target = new THREE.Object3D();
scene.add(sun, sun.target);
_setShadowQ=(ms,every)=>{ shEvery=every;
  if(ms!==sun.shadow.mapSize.x){ sun.shadow.mapSize.set(ms,ms);
    if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; } renderer.shadowMap.needsUpdate=true; } };
// ФБ79: повторный вызов после назначения хука — на строке 65 _setShadowQ ещё не
// существовал, и стартовая теневая карта оставалась 2048 вместо Q_SHADOW[qLevel];
// здесь sun.shadow.map ещё null — ветка dispose не сработает, mapSize встанет верно
applyQuality();
const moon = new THREE.DirectionalLight(0x9db8ff, 0);
scene.add(moon);
const flash = new THREE.SpotLight(0xfff2d8, 0, 55, 0.42, 0.45, 1.4);
scene.add(flash);
const flashTarget = new THREE.Object3D(); scene.add(flashTarget); flash.target = flashTarget;
scene.add(camera);

// ---------- sky shader ----------
// Небо многослойное: градиент + диск/гало солнца + сумеречная полоса + городской
// «светухой» ореол у горизонта ночью + процедурные облака. Облака — value-noise fbm
// (5 октав) на плоской проекции слоя d.xz/(d.y+h): дешевле любой объёмки, а вид
// совсем другой. Все цвета униформные — днём/на закате/ночью меняются из frame().
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite:false, fog:false,
  uniforms:{ topColor:{value:new THREE.Color()}, horizonColor:{value:new THREE.Color()},
             sunDir:{value:new THREE.Vector3()}, sunColor:{value:new THREE.Color()},
             cityDir:{value:new THREE.Vector3(0,0,1)},
              sandAmt:{value:0},
             sunsetAmt:{value:0}, dayAmt:{value:1}, time:{value:0}, uCloud:{value:1} },
  vertexShader:`varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`
    uniform vec3 topColor, horizonColor, sunDir, sunColor, cityDir;
    uniform float sunsetAmt, dayAmt, time, sandAmt, uCloud;
    varying vec3 vDir;
    float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float v=0.0,a=0.5; mat2 m=mat2(1.6,1.2,-1.2,1.6);
      for(int i=0;i<5;i++){ v+=a*vn(p); p=m*p; a*=0.5; } return v; }
    void main(){
      vec3 d = normalize(vDir); vec3 sd = normalize(sunDir);
      float hgt = clamp(d.y,0.0,1.0);
      vec3 col = mix(horizonColor, topColor, pow(hgt,0.45));
      float sdot = max(dot(d,sd),0.0);
      col += sunColor * pow(sdot,900.0) * (20.0*dayAmt + 40.0*sunsetAmt);
      col += sunColor * pow(sdot,18.0) * 0.25 * dayAmt;
      // широкое гало вокруг солнца — воздух, а не «дырка» на градиенте
      col += sunColor * pow(sdot,4.0) * 0.14 * (dayAmt*0.7 + sunsetAmt*1.2);
      col += mix(vec3(1.0,0.42,0.16),vec3(1.0,0.62,0.28),hgt) * pow(max(1.0-abs(d.y)*2.2,0.0),3.0) * sunsetAmt * 0.65;
      // фиолетовые сумерки с анти-солнечной стороны горизонта (после захода солнца)
      float anti = max(dot(vec3(d.x,0.0,d.z), vec3(-sd.x,0.0,-sd.z)),0.0);
      col += vec3(0.42,0.16,0.38) * pow(max(1.0-abs(d.y)*3.0,0.0),2.5) * anti * sunsetAmt * 0.28;
      // световое загрязнение: тёплый горизонт ночью, ярче в сторону центра города
      vec3 dxz = vec3(d.x,0.0,d.z); float dl = length(dxz);
      float cA = max(dot(dxz/max(dl,0.001), cityDir),0.0);
      col += vec3(0.15,0.10,0.05) * pow(max(1.0-d.y*3.4,0.0),3.0) * (0.5+0.5*cA) * (1.0-dayAmt);
      // ФБ123: облака — кучево-дождевой слой на «бесконечной» высоте; дешёвый domain-warp (два vn 1-октавных)
      // гнёт fbm-сетку в тянущиеся массы вместо «шумящих квадратов»; у горизонта растворены.
      // uCloud — гейт качества (applyQuality ставит 0 при qLevel>=2): fbm не считается вовсе.
      // Старый масштаб *0.15 сжимал небо меньше чем в одну ячейку шума — форм не было; здесь pp*0.55.
      if (d.y > 0.004 && uCloud > 0.5) {
        vec2 pp = d.xz/(d.y+0.12);                                          // планарная проекция облачного слоя
        vec2 drift = vec2(time*0.005, time*0.0026);                         // дрейф по ветру
        vec2 w = vec2(vn(pp*0.30+drift), vn(pp*0.30+drift+vec2(5.2,1.7))) - 0.5;  // поле смещения (domain warp)
        float n = fbm(pp*0.55 + w*0.85 + drift*1.6);                        // искривлённое облачное поле
        float body = smoothstep(0.44,0.63,n);                               // плотное ядро кучевого
        float edge = smoothstep(0.40,0.50,n)*(1.0-smoothstep(0.50,0.64,n)); // рваный освещённый край
        float cover = clamp(body+edge*0.5, 0.0, 1.0) * smoothstep(0.004,0.12,d.y);
        float sunlit = pow(sdot,1.6);
        vec3 cDay   = mix(vec3(0.55,0.62,0.76), vec3(1.0,1.0,1.0), clamp(0.20+n*1.1,0.0,1.0)); // днище серо-голубое, верх белый
        vec3 cSet   = mix(vec3(0.42,0.18,0.20), vec3(1.0,0.58,0.28), clamp(0.20+0.80*sunlit,0.0,1.0)); // закатные огненные
        vec3 cNight = mix(vec3(0.045,0.055,0.095), vec3(0.18,0.22,0.32), n);
        vec3 cloud  = mix(cNight, mix(cDay,cSet,sunsetAmt), dayAmt);
        cloud += vec3(1.0,0.97,0.90)*edge*(0.55*dayAmt+0.75*sunsetAmt)*(0.35+0.80*sunlit); // серебряная кромка у солнца
        cloud *= mix(0.55,1.15,clamp(0.35+0.55*sunlit+0.25*(1.0-body),0.0,1.0));           // контраст: днище темнее вершины
        col = mix(col, cloud, cover*clamp(0.35+dayAmt*0.6+sunsetAmt*0.2,0.0,1.0));
      }
      // пыльная буря пустыни (п.5): небо уходит в песок, плотнее к горизонту
      col = mix(col, vec3(0.82,0.66,0.44)*(0.30+0.70*dayAmt), sandAmt*(0.50+0.50*clamp(1.0-d.y,0.0,1.0)));
      float g = pow(clamp(-d.y,0.0,1.0),1.5)*0.35; col *= (1.0-g);
      gl_FragColor = vec4(col,1.0);
    }`
});
// Хук гейта облаков: applyQuality вызывается выше по файлу, ДО существования skyMat —
// поэтому через null-проверку, по образцу _setShadowQ
_setCloudQ=(v)=>{ skyMat.uniforms.uCloud.value=v; };
_setCloudQ(qLevel>=2?0:1);
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1,32,20), skyMat);
skyMesh.scale.setScalar(950); skyMesh.renderOrder=-2;
scene.add(skyMesh);

// glow sprite texture
function glowTex(){
  const c=document.createElement('canvas'); c.width=c.height=64;
  const x=c.getContext('2d'); const g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(0.25,'rgba(255,255,255,.45)');
  g.addColorStop(0.6,'rgba(255,255,255,.09)'); g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g; x.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c);
}
const glowT = glowTex();
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffe9c4,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,opacity:1}));
sunSprite.scale.setScalar(120); sunSprite.renderOrder=-1; scene.add(sunSprite);
// мягкий ореол солнца: без него солнце — жёсткий диск на градиенте неба
const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffd9a8,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,opacity:0}));
sunHalo.scale.setScalar(330); sunHalo.renderOrder=-1; scene.add(sunHalo);
// луна: диск с морями и кратерами вместо размытого пятна (cv hoisted ниже)
const moonTex=(function(){
  const S=128; const [c,x]=cv(S); x.clearRect(0,0,S,S);
  const g=x.createRadialGradient(64,64,10,64,64,60);
  g.addColorStop(0,'rgba(244,248,255,1)'); g.addColorStop(0.38,'rgba(236,243,255,0.98)');
  g.addColorStop(0.46,'rgba(210,226,255,0.55)'); g.addColorStop(0.55,'rgba(190,210,255,0.10)');
  g.addColorStop(1,'rgba(180,200,255,0)');
  x.fillStyle=g; x.fillRect(0,0,S,S);
  x.fillStyle='rgba(150,168,196,0.30)';
  x.beginPath(); x.ellipse(52,56,14,10,0.4,0,7); x.fill();
  x.beginPath(); x.ellipse(74,72,9,7,-0.5,0,7); x.fill();
  x.beginPath(); x.ellipse(64,44,6,5,0,0,7); x.fill();
  x.fillStyle='rgba(120,140,170,0.35)';
  x.beginPath(); x.arc(44,80,4,0,7); x.fill();
  x.beginPath(); x.arc(82,48,3,0,7); x.fill();
  x.fillStyle='rgba(255,255,255,0.35)';
  x.beginPath(); x.arc(52,50,2.5,0,7); x.fill();
  return new THREE.CanvasTexture(c);
})();
const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({map:moonTex,color:0xdfe9ff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,opacity:0}));
moonSprite.scale.setScalar(52); moonSprite.renderOrder=-1; scene.add(moonSprite);
const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xa8c4e8,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,opacity:0}));
moonHalo.scale.setScalar(150); moonHalo.renderOrder=-1; scene.add(moonHalo);

// stars
(function(){
  const n=900, pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){ const u=Math.random()*2-1, v=Math.random()*0.92+0.08, a=Math.random()*Math.PI*2, s=Math.sqrt(1-u*u);
    pos[i*3]=Math.cos(a)*s; pos[i*3+1]=v; pos[i*3+2]=Math.sin(a)*s; }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const m=new THREE.PointsMaterial({color:0xffffff,size:2.6,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
  const p=new THREE.Points(g,m); p.scale.setScalar(880); p.renderOrder=-2; scene.add(p);
  window.__stars=m;
})();

// ---------- procedural textures ----------
function cv(size){ const c=document.createElement('canvas'); c.width=c.height=size; return [c,c.getContext('2d')]; }
function cvw(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return [c,c.getContext('2d')]; }
function noiseFill(x,W,H,base,amt){ const id=x.getImageData(0,0,W,H); const d=id.data; const b=base;
  for(let i=0;i<d.length;i+=4){ const n=(Math.random()-0.5)*amt; d[i]=CL(b[0]+n,0,255); d[i+1]=CL(b[1]+n,0,255); d[i+2]=CL(b[2]+n,0,255); d[i+3]=255;}
  x.putImageData(id,0,0); }
// фасады и земля смотрятся под острым углом с тротуара — без анизотропии текстуры
// на расстоянии превращаются в кашу
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
// Визуал-бандл V1: альбедо -> поле высоты -> normal-карта (Sobel с wrap по RepeatWrapping).
// Высота берётся из яркости альбедо: на землях/фасадах яркость коррелирует с рельефом
// (шов тёмный = борозда, заплатка светлая = бугор); пре-блюр 3×3 убивает попиксельный
// шум, чтобы нормаль не искрилась под светом.
function lumCanvas(src){ const W=src.width, H=src.height; const [c,x]=cvw(W,H);
  const id=src.getContext('2d').getImageData(0,0,W,H).data; const o=x.createImageData(W,H);
  for(let i=0;i<id.length;i+=4){ const l=0.3*id[i]+0.59*id[i+1]+0.11*id[i+2];
    o.data[i]=o.data[i+1]=o.data[i+2]=l; o.data[i+3]=255; }
  x.putImageData(o,0,0); return c; }
function blurCanvas(src){ // box 3×3 с wrap (текстуры тайлятся — швы не темнеем)
  const W=src.width, H=src.height; const id=src.getContext('2d').getImageData(0,0,W,H).data;
  const [c,x]=cvw(W,H); const o=x.createImageData(W,H);
  const g=(xx,yy)=>id[((((yy%H)+H)%H)*W+(((xx%W)+W)%W))*4];
  for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){ let s=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) s+=g(xx+dx,y+dy);
    const i=(y*W+xx)*4; o.data[i]=o.data[i+1]=o.data[i+2]=s/9; o.data[i+3]=255; }
  x.putImageData(o,0,0); return c; }
function normalTex(src, strength){ // src — grayscale-поле высоты
  const W=src.width, H=src.height; const id=src.getContext('2d').getImageData(0,0,W,H).data;
  const [c,x]=cvw(W,H); const o=x.createImageData(W,H);
  const g=(xx,yy)=>id[((((yy%H)+H)%H)*W+(((xx%W)+W)%W))*4];
  for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){
    const dx=(g(xx+1,y-1)+2*g(xx+1,y)+g(xx+1,y+1))-(g(xx-1,y-1)+2*g(xx-1,y)+g(xx-1,y+1));
    const dy=(g(xx-1,y+1)+2*g(xx,y+1)+g(xx+1,y+1))-(g(xx-1,y-1)+2*g(xx,y-1)+g(xx+1,y-1));
    const nx=-dx*strength/255, ny=-dy*strength/255, il=1/Math.sqrt(nx*nx+ny*ny+1);
    const i=(y*W+xx)*4;
    o.data[i]=(nx*il*0.5+0.5)*255; o.data[i+1]=(ny*il*0.5+0.5)*255; o.data[i+2]=(il*0.5+0.5)*255; o.data[i+3]=255; }
  x.putImageData(o,0,0);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t; }
// surfDetail: на texture object кладёт рельеф полем nrmTex (материалы навешивают в 02)
function surfDetail(t, strength){ t.nrmTex=normalTex(blurCanvas(lumCanvas(t.image)), strength); return t; }
// V5: серая микро-вариация мелочей (map перемножается с цветом — тон не меняет)
const detailTex=(function(){ const S=256; const [c,x]=cv(S); noiseFill(x,S,S,[242,242,240],10);
  x.fillStyle='rgba(180,180,178,0.10)'; for(let i=0;i<26;i++) x.fillRect(R(0,S),R(0,S),R(6,40),1);
  x.fillStyle='rgba(255,255,255,0.5)'; for(let i=0;i<40;i++) x.fillRect(R(0,S),R(0,S),1,R(3,10));
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t; })();
// ФБ21 (фидбек «нормали скупо развешаны — давай не халявь»): detailNrm — рельеф detailTex
// для малых предметов (stdMat-пул, PEDR-инстансы педов, герой, кузова, уличная мебель).
// Урок про repeat для БОЛЬШИХ стен сохранён: волна 7 перевела тюрьму/забор/маркет
// на PBR-карты (wp/cw/mp2) — канвас wallTex/wallNrm удалён как мёртвый.
const detailNrm=normalTex(blurCanvas(lumCanvas(detailTex.image)),1.0);

// ==== ВОЛНА 2 (PBR-фасады): хелперы внешних стеновых карт ====
// Наборы запечены в js/00_assets.js (data-URI — file:// безопасен, внешние пути
// в рантайме запрещены). Альбедо декодируется sRGB->linear ДО отрисовки в канву:
// канва фасада остаётся LinearEncoding (семантика ФБ23 — тон сцены подогнан под
// линейные байты канвы), поэтому фото-пиксель должен прийти в той же линейной
// байтовой пространства. normal/roughness не декодируются (уже линейные данные).
const FACADE_WALLS={
  brick:function(){ return {d:ATEX.brickDiff,n:ATEX.brickNor,r:ATEX.brickRough}; },
  concrete:function(){ return ATEX.cwDiff?{d:ATEX.cwDiff,n:ATEX.cwNor,r:ATEX.cwRough}:null; },
  darkstone:function(){ return ATEX.cwDiff?{d:ATEX.cwDiff,n:ATEX.cwNor,r:ATEX.cwRough}:null; },
  stucco:function(){ return ATEX.cwDiff?{d:ATEX.cwDiff,n:ATEX.cwNor,r:ATEX.cwRough}:null; }
};
const FACADE_IMG={};
// AUDIT: кэш по data-URI вместо имени фасада — concrete/darkstone/stucco/arasaka ссылаются
// на ОДИН набор ATEX.cw*, и каждое имя заводило свой Image с отдельным декодом той же URI
// (и своя канва __lin в facadeLin). key сохранён для совместимости сигнатуры (вызовы
// makeFacade/arasakaWallIm не меняются); все фактические вызовы приходят с непустым uri.
function facadeImg(key,uri){ let im=uri?FACADE_IMG[uri]:FACADE_IMG[key];
  if(!im&&uri){ im=FACADE_IMG[uri]=new Image(); im.src=uri; } return im; }
function arasakaWallIm(){ return (typeof ATEX!=='undefined'&&ATEX.cwDiff)?facadeImg('cwD',ATEX.cwDiff):null; }
// sRGB->linear LUT по байту (кривая декода шейдера r128)
const S2L=(function(){ const u=new Uint8Array(256);
  for(let v=0;v<256;v++){ const s=v/255;
    u[v]=Math.round((s<=0.04045? s/12.92 : Math.pow((s+0.055)/1.055,2.4))*255); } return u; })();
// offscreen-копия img с декодированными байтами (кэш на img.__lin)
function facadeLin(img){ if(img.__lin) return img.__lin;
  const [oc,ox]=cvw(img.naturalWidth,img.naturalHeight);
  ox.drawImage(img,0,0); const id=ox.getImageData(0,0,img.naturalWidth,img.naturalHeight);
  for(let i=0;i<id.data.length;i+=4){ id.data[i]=S2L[id.data[i]]; id.data[i+1]=S2L[id.data[i+1]]; id.data[i+2]=S2L[id.data[i+2]]; }
  ox.putImageData(id,0,0); img.__lin=oc; return oc; }
// Волна 2 (микро): реальная нормаль-карта «грязни» (asphalt_02 nor, data-URI).
// Точечная замена detailNrm у кузовов/мебели/штукатурки: рельеф без смены
// альбедо и без слома блеска carEnv (нормаль не трогает ни envMap, ни carDent).
const grungeNrm=(function(){ const t=new THREE.TextureLoader().load(ATEX.aspNor);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=ANISO; return t; })();

// фасадная плитка: 4 окна × 4 этажа на тайл (было 2×1 — один и тот же узор на всех
// зданиях считывался мгновенно). Каждое окно случайно: тёплое/холодное/шторы/ТВ-свечение,
// кондиционеры под частью окон, вертикальная грязь по колоннам. Целочисленные UV-сдвиги
// зданий (см. makeBuilding) делают этажи разных домов разными срезами этого окна.
function makeFacade(kind){
  const W=512, HH=1024;
  const [c,x]=cvw(W,HH); const [ec,ex]=cvw(W,HH); const [rc,rx]=cvw(W,HH);
  const K={
    concrete:{wall:[142,139,137],win:'#2b3138',lits:['#ffdca4','#ffc890','#ffe8c0'],litProb:.55,glass:false},
    darkstone:{wall:[95,92,94],win:'#20242a',lits:['#ffe2b8','#ffd094'],litProb:.5,glass:false},
    brick:{wall:[146,88,70],win:'#1f242c',lits:['#ffc890','#ffb877'],litProb:.5,glass:false},
    stucco:{wall:[190,176,150],win:'#252a31',lits:['#ffdca0','#ffe4b8'],litProb:.45,glass:false},
    glass:{wall:[38,52,66],win:'#15232f',lits:['#a8d8ff','#c4e0ff','#90c8ff'],litProb:.62,glass:true},
    glasswarm:{wall:[52,46,58],win:'#1a1620',lits:['#ffb0dd','#ffc890','#ff90b8'],litProb:.6,glass:true}
  }[kind];
  const glass=K.glass;
  // Волна 2: раскладка окон генерится ОДИН раз — перерисовка после загрузки
  // фото-стены обязана дать ТЕ ЖЕ окна (эмиссия обязана совпасть с альбедо).
  const wins=[];
  for(let r=0;r<4;r++)for(let ci=0;ci<4;ci++){
    const wx=ci*128+(glass?8:26), ww=glass?116:76, wy=r*256+(glass?31:51), wh=glass?190:150;
    const w={wx:wx,ww:ww,wy:wy,wh:wh,lit:Math.random()<K.litProb,curt:Math.random()<0.28,
      ac:(!glass&&Math.random()<0.25),litCol:K.lits[Math.floor(Math.random()*K.lits.length)],
      litA:R(0.45,1.0),tv:Math.random()<0.15,gl:0.06+Math.random()*0.06,gw:0.25+Math.random()*0.15,st:[]};
    for(let s=0;s<3;s++) w.st.push([wx+R(4,ww-8),R(2,5),R(40,120)]);
    wins.push(w);
  }
  const colG=[]; for(let ci=0;ci<4;ci++) colG.push(0.04+Math.random()*0.08);
  // фото-стена (волна 2): brick_wall_02 / concrete_wall_008 из ATEX (data-URI).
  // Тайл канвы 7.2×14.4 м = сетка 4×8 ячеек по 128 px (ячейка = 1.8 м стены).
  const wallU=(typeof FACADE_WALLS!=='undefined'&&FACADE_WALLS[kind])?FACADE_WALLS[kind]():null;
  const wallIm=wallU?facadeImg(kind+'D',wallU.d):null;
  const nrmIm=wallU?facadeImg(kind+'N',wallU.n):null;
  const rghIm=wallU?facadeImg(kind+'R',wallU.r):null;
  const realOK=function(){ return !!(wallIm&&wallIm.complete&&wallIm.naturalWidth>0&&
      nrmIm&&nrmIm.complete&&nrmIm.naturalWidth>0&&rghIm&&rghIm.complete&&rghIm.naturalWidth>0); };
  function drawAll(){
    const real=realOK();
    // 1) стена: фото-тайлы (реальная ветка) либо канвас-шум (как раньше)
    if(real){
      const lw=facadeLin(wallIm);
      for(let ty=0;ty<8;ty++)for(let tx=0;tx<4;tx++) x.drawImage(lw,tx*128,ty*128,128,128);
    } else {
      noiseFill(x,W,HH,K.wall,22);
      if(kind==='brick'){ // расшивка кирпича — иначе «бетон в красную крапинку»
        x.fillStyle='rgba(255,240,230,0.06)';
        for(let y=8;y<HH;y+=14) x.fillRect(0,y,W,1.5);
      }
    }
    // 2) окна: панель/стекло/блик/мullions/кондиционер/шторы (код прежний)
    for(const w of wins){
      if(!glass){ x.fillStyle='rgba(0,0,0,0.16)'; x.fillRect(w.wx-4,w.wy-4,w.ww+8,w.wh+8); }
      const g=x.createLinearGradient(w.wx,w.wy,w.wx+w.ww,w.wy+w.wh);
      g.addColorStop(0,K.win); g.addColorStop(0.5,'#39424e'); g.addColorStop(1,K.win);
      x.fillStyle=g; x.fillRect(w.wx,w.wy,w.ww,w.wh);
      x.fillStyle='rgba(255,255,255,'+w.gl.toFixed(3)+')'; // блик стекла
      x.fillRect(w.wx,w.wy,w.ww*w.gw,w.wh*0.92);
      if(glass){ x.fillStyle='rgba(255,255,255,0.18)'; // mullions
        x.fillRect(w.wx+w.ww/2-1,w.wy,2,w.wh); x.fillRect(w.wx,w.wy+w.wh/2-1,w.ww,2); }
      if(!glass&&w.ac){ // кондиционер под окном: тёмный короб + светлая грань
        const ax=w.wx+w.ww/2-9, ay=w.wy+w.wh+3;
        x.fillStyle='rgba(0,0,0,0.40)'; x.fillRect(ax,ay,18,9);
        x.fillStyle='rgba(0,0,0,0.60)'; x.fillRect(ax,ay+7,18,2);
        x.fillStyle='rgba(255,255,255,0.16)'; x.fillRect(ax,ay,18,1.5);
      }
      if(w.curt){ // шторы сверху: тёмная полоса на карте
        x.fillStyle='rgba(16,18,24,0.55)'; x.fillRect(w.wx+1,w.wy+1,w.ww-2,w.wh*0.42);
        x.fillStyle='rgba(255,255,255,0.10)'; x.fillRect(w.wx+1,w.wy+w.wh*0.42,w.ww-2,2);
      }
    }
    // 3) дождевые потёки под окнами (V3)
    for(const w of wins)for(const s of w.st){
      const gr2=x.createLinearGradient(0,w.wy+w.wh,0,w.wy+w.wh+s[2]);
      gr2.addColorStop(0,'rgba(24,20,16,0.13)'); gr2.addColorStop(1,'rgba(24,20,16,0)');
      x.fillStyle=gr2; x.fillRect(s[0],w.wy+w.wh,s[1],s[2]); }
    // 4) вертикальная грязь по колоннам + потемнение к улице (V1)
    for(let ci=0;ci<4;ci++){
      const gr=x.createLinearGradient(0,0,0,HH);
      gr.addColorStop(0,'rgba(20,16,12,0)');
      gr.addColorStop(1,'rgba(20,16,12,'+colG[ci].toFixed(3)+')');
      x.fillStyle=gr; x.fillRect(ci*128,0,128,HH);
    }
    const gb=x.createLinearGradient(0,HH*0.84,0,HH);
    gb.addColorStop(0,'rgba(10,8,6,0)'); gb.addColorStop(1,'rgba(10,8,6,0.16)');
    x.fillStyle=gb; x.fillRect(0,HH*0.84,W,HH*0.16);
    // 5) плиты этажей (границы 4 этажей тайла)
    x.fillStyle='rgba(0,0,0,0.25)';
    for(let r=0;r<4;r++){ x.fillRect(0,r*256,W,3); x.fillRect(0,r*256+250,W,6); }
    // 6) эмиссия: ТОЛЬКО горящие окна (решётки/неон/вывески сюда не попадают)
    ex.fillStyle='#000'; ex.fillRect(0,0,W,HH);
    for(const w of wins){
      if(!w.lit) continue;
      ex.fillStyle=w.litCol; ex.globalAlpha=w.litA;
      if(w.curt) ex.fillRect(w.wx+2, w.wy+w.wh*0.44, w.ww-4, w.wh*0.54);
      else ex.fillRect(w.wx+2, w.wy+2, w.ww-4, w.wh-4);
      if(w.tv){ // ночной «ТВ» — холодное свечение внутри окна
        ex.globalAlpha=0.35; ex.fillStyle='#9fc8ff';
        ex.fillRect(w.wx+w.ww*0.15, w.wy+w.wh*(w.curt?0.55:0.35), w.ww*0.7, w.wh*0.3);
      }
      ex.globalAlpha=1;
    }
    // 7) roughness: стены матовые, окёса глянцевые. Реальная ветка: карта
    // шероховатости набора (линейные данные, декода нет) ×1.25 с клампом —
    // скаляр материала 0.92 не даёт стенам «зализаться»; окна красятся в #2b2b2b.
    rx.fillStyle='#ffffff'; rx.fillRect(0,0,W,HH);
    if(real){
      for(let ty=0;ty<8;ty++)for(let tx=0;tx<4;tx++) rx.drawImage(rghIm,0,0,rghIm.naturalWidth,rghIm.naturalHeight,tx*128,ty*128,128,128);
      const id=rx.getImageData(0,0,W,HH); const d=id.data;
      for(let i=0;i<d.length;i+=4){ d[i]=Math.min(255,d[i]*1.25); d[i+1]=Math.min(255,d[i+1]*1.25); d[i+2]=Math.min(255,d[i+2]*1.25); }
      rx.putImageData(id,0,0);
    }
    rx.fillStyle='#2b2b2b';
    for(const w of wins) rx.fillRect(w.wx,w.wy,w.ww,w.wh);
  }
  drawAll();
  const map=new THREE.CanvasTexture(c); const emap=new THREE.CanvasTexture(ec);
  map.wrapS=map.wrapT=THREE.RepeatWrapping; emap.wrapS=emap.wrapT=THREE.RepeatWrapping;
  map.anisotropy=ANISO; emap.anisotropy=ANISO;
  const rough=new THREE.CanvasTexture(rc); rough.wrapS=rough.wrapT=THREE.RepeatWrapping; rough.anisotropy=ANISO;
  if(wallU){
    // реальная ветка: нормаль-композиция в отдельной канве (рельеф стены,
    // ОКНА ГЛАДКИЕ — плоская нормаль), roughnessMap — композит из drawAll
    const [nc,nx2]=cvw(W,HH); nx2.fillStyle='rgb(128,128,255)'; nx2.fillRect(0,0,W,HH);
    const nTex=new THREE.CanvasTexture(nc); nTex.wrapS=nTex.wrapT=THREE.RepeatWrapping; nTex.anisotropy=ANISO;
    map.nrmTex=nTex;
    const up=function(){
      if(!realOK()) return;
      drawAll();
      const nx2b=nc.getContext('2d');
      nx2b.fillStyle='rgb(128,128,255)'; nx2b.fillRect(0,0,W,HH);
      for(let ty=0;ty<8;ty++)for(let tx=0;tx<4;tx++) nx2b.drawImage(nrmIm,0,0,nrmIm.naturalWidth,nrmIm.naturalHeight,tx*128,ty*128,128,128);
      nx2b.fillStyle='rgb(128,128,255)';
      for(const w of wins) nx2b.fillRect(w.wx-2,w.wy-2,w.ww+4,w.wh+4);
      map.needsUpdate=true; emap.needsUpdate=true; rough.needsUpdate=true; nTex.needsUpdate=true;
    };
    const pend=[wallIm,nrmIm,rghIm].filter(im=>!(im.complete&&im.naturalWidth>0));
    if(!pend.length) up(); else for(const im of pend) im.addEventListener('load',up);
  } else {
    surfDetail(map, 2.2);   // V1: ниши окон, швы панелей и плиты этажей как рельеф
  }
  return {map,emap,rough,real:!!wallU}; }

function makeRoofTex(){ const S=128; const [c,x]=cv(S); noiseFill(x,S,S,[62,62,66],26);
  x.strokeStyle='rgba(0,0,0,.28)'; x.lineWidth=2;
  for(let i=0;i<4;i++){ x.beginPath(); x.moveTo(R(0,S),R(0,S)); x.lineTo(R(0,S),R(0,S)); x.stroke(); }
  // швы гидроизоляции + гравийная крошка: крыша не «лист»
  x.strokeStyle='rgba(0,0,0,.16)'; x.lineWidth=1.5;
  x.beginPath(); x.moveTo(0,R(40,88)); x.lineTo(S,R(40,88)); x.stroke();
  x.beginPath(); x.moveTo(R(40,88),0); x.lineTo(R(40,88),S); x.stroke();
  x.fillStyle='rgba(255,255,255,.06)';
  for(let i=0;i<90;i++) x.fillRect(R(0,S),R(0,S),1.5,1.5);
  // V3: пятна ржавчины/воды на кровле
  x.fillStyle='rgba(30,24,18,0.16)';
  for(let i=0;i<5;i++){ x.beginPath(); x.ellipse(R(0,S),R(0,S),R(4,12),R(3,8),R(0,3),0,7); x.fill(); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=ANISO; surfDetail(t, 1.0); return t; }
function makeWalkTex(){ const S=128; const [c,x]=cv(S); noiseFill(x,S,S,[150,148,142],16);
  x.fillStyle='rgba(255,255,255,0.05)'; x.fillRect(0,0,S/2,S/2); x.fillRect(S/2,S/2,S/2,S/2);
  x.fillStyle='rgba(0,0,0,0.05)'; x.fillRect(S/2,0,S/2,S/2); x.fillRect(0,S/2,S/2,S/2); // тон плит
  x.strokeStyle='rgba(0,0,0,.25)'; x.lineWidth=3; x.strokeRect(0,0,S,S);
  x.strokeRect(0,S/2,S,S/2); x.strokeRect(S/2,0,S/2,S/2);
  x.fillStyle='rgba(60,60,58,0.18)';
  for(let i=0;i<60;i++) x.fillRect(R(0,S),R(0,S),2,2); // крошка на плитке
  // V3: трещины плитки + жвачка
  x.strokeStyle='rgba(0,0,0,0.18)'; x.lineWidth=1;
  for(let i=0;i<2;i++){ x.beginPath(); let px2=R(0,S), py2=R(0,S); x.moveTo(px2,py2);
    for(let k=0;k<3;k++){ px2=CL(px2+R(-14,14),0,S); py2=CL(py2+R(-14,14),0,S); x.lineTo(px2,py2); } x.stroke(); }
  x.fillStyle='rgba(30,26,22,0.30)';
  for(let i=0;i<8;i++){ x.beginPath(); x.ellipse(R(0,S),R(0,S),R(1.5,3),R(1,2),R(0,3),0,7); x.fill(); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=ANISO; surfDetail(t, 1.9); return t; }   // ФБ21: рельеф тротуара посильнее (было 1.6)
function makeAsphaltTex(){ const S=128; const [c,x]=cv(S); noiseFill(x,S,S,[21, 21, 20],12);   // ФБ23: было [54,56,61] — канва линейна, дорога с починенным обходом рендерилась ~190 (ярче тротуара); таргет ~135
  x.fillStyle='rgba(0,0,0,.14)'; for(let i=0;i<8;i++) x.fillRect(R(0,S),R(0,S),R(8,30),R(4,10)); // латки
  x.fillStyle='rgba(255,255,255,0.07)';
  for(let i=0;i<160;i++){ const s=R(0.8,2); x.fillRect(R(0,S),R(0,S),s,s); } // крошка асфальта
  x.strokeStyle='rgba(0,0,0,0.20)'; x.lineWidth=1;
  for(let i=0;i<3;i++){ x.beginPath(); let px2=R(0,S),py2=R(0,S); x.moveTo(px2,py2);
    for(let k=0;k<4;k++){ px2=CL(px2+R(-18,18),0,S); py2=CL(py2+R(-18,18),0,S); x.lineTo(px2,py2); } x.stroke(); } // микротрещины
  // V3: масляные пятна
  for(let i=0;i<4;i++){ const ox=R(0,S), oy=R(0,S), orr=R(6,16);
    const og=x.createRadialGradient(ox,oy,1,ox,oy,orr);
    og.addColorStop(0,'rgba(10,10,12,0.35)'); og.addColorStop(1,'rgba(10,10,12,0)');
    x.fillStyle=og; x.beginPath(); x.arc(ox,oy,orr,0,7); x.fill(); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=ANISO; surfDetail(t, 2.4); return t; }   // ФБ21: рельеф асфальта щедрее (было 1.3 — «скупо»)
function makeGrassTex(){ const S=128;
  // ФБ24.2: бесшовная облака-мottle — билинейная интерполяция ОБЁРНУТОЙ решётки (2 октавы):
  // шов невозможен по построению. Прежние noiseFill/пятна не стыковались на краях тайла ->
  // линии разрыва каждые 9.5м читались «плиткой», нормаль-волны усиливали.
  const [c,x]=cv(S); const id=x.createImageData(S,S);
  const l1=new Float32Array(16*16), l2=new Float32Array(32*32);
  for(let k=0;k<l1.length;k++) l1[k]=Math.random();
  for(let k=0;k<l2.length;k++) l2[k]=Math.random();
  const oct=(lat,LS,fx,fy)=>{ const x0=fx|0, y0=fy|0, tx=fx-x0, ty=fy-y0;
    const sx=tx*tx*(3-2*tx), sy=ty*ty*(3-2*ty), x1=(x0+1)%LS, y1=(y0+1)%LS;
    return (lat[y0*LS+x0]*(1-sx)+lat[y0*LS+x1]*sx)*(1-sy)+(lat[y1*LS+x0]*(1-sx)+lat[y1*LS+x1]*sx)*sy; };
  for(let yy=0;yy<S;yy++) for(let xx=0;xx<S;xx++){
    const v=0.6*oct(l1,16,xx/S*16,yy/S*16)+0.4*oct(l2,32,xx/S*32,yy/S*32);
    const i=(yy*S+xx)*4;
    id.data[i]=15+v*10; id.data[i+1]=32+v*14; id.data[i+2]=11+v*8; id.data[i+3]=255;
  }
  x.putImageData(id,0,0);
  // травинки двух тонов, каждая в 9 смещениях — бесшовно
  x.fillStyle='rgba(28,52,18,0.5)';
  for(let i=0;i<170;i++){ const px2=R(0,S), py2=R(0,S), hh=R(2,5);
    for(let ox=-1;ox<=1;ox++) for(let oy=-1;oy<=1;oy++) x.fillRect(px2+ox*S,py2+oy*S,1,hh); }
  x.fillStyle='rgba(60,92,38,0.45)';
  for(let i=0;i<120;i++){ const px2=R(0,S), py2=R(0,S), hh=R(2,4);
    for(let ox=-1;ox<=1;ox++) for(let oy=-1;oy<=1;oy++) x.fillRect(px2+ox*S,py2+oy*S,1,hh); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=ANISO; surfDetail(t, 0.25);   // ФБ24.2: 0.7 -> 0.25 — волны нормали тоже читались плиткой
  t.repeat.set(4,4); t.nrmTex.repeat.set(4,4);   // ФБ24: 4х4 тайла на плиту (~8см травинка)
  return t; }

// стекло офисного витража (создаётся до genCity, которая его расставляет)
const glassMatOff=new THREE.MeshStandardMaterial({color:0x5d7c94, transparent:true, opacity:0.5,   // ФБ106-1: цвет затемнён (был 0xa8cbe0): lit-цвет стекла ≈ цвет неба за ним -> нулевой контраст -> «окна как будто их нет»; тёмный тонированный цвет делает плёнку видимой на любом фоне   // ФБ106-1: было 0.26 — после FrontSide (ФБ105-3) взгляд видит ОДНУ грань вместо двух (DoubleSide давал эффективные ~45%); одна грань при 0.26 = «окна как будто их нет»
  roughness:0.06, metalness:0.0, side:THREE.FrontSide, depthWrite:false, emissive:0x223c55, emissiveIntensity:0});   // ФБ105-3: Box-створка с DoubleSide рисовалась в fxN ОБЕИМИ гранями бокса (premult over дважды + кромки) — из комнаты стекло было двойной тёмной пеленой («глючные отражения»); FrontSide — одна грань на взгляд
glassMatOff.userData.tileOver=true;   // ФБ104: тег tile — НАСТОЯЩЕЕ просвечивание (офисный витраж): в tile G-buffer прозрачные std рисуются без блендинга и композит делал их НЕПРОЗРАЧНОЙ глянце-плитой («окна искажают то, что за ними», fb104_office_tile.png); тег уводит материал в over-слой (layer 3, fxN premult over) = паритет с форвардом   // ФБ96-8: metalness 0.6->0 — с фейковым кубом cityEnv металлический sheen был мыльной мазнёй; окна просто прозрачные (решение юзера; честный путь = probe всегда ВКЛ, отложен)

// крошечная процедурная env-карта: без отражений металл кузова и стёкла выглядят
// плоским матовым пластиком. Статичный куб дёшев (без PMREM — резкие отражения,
// для грубости 0.3+ это «глянец», как надо); день/ночь регулируется envMapIntensity
// в главном цикле (день/ночь у env-карты свои не нужны)
const cityEnv=(function(){
  const S=64;
  const face=(fn)=>{ const c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d'); fn(x); return c; };
  const side=(x,warm)=>{ const g=x.createLinearGradient(0,0,0,S);
    g.addColorStop(0,'#33608f'); g.addColorStop(0.42,'#84a8c9'); g.addColorStop(0.48,'#c6cfd9');
    g.addColorStop(0.50,'#3a3d43'); g.addColorStop(0.56,'#2a2d32'); g.addColorStop(1,'#171a1f');
    x.fillStyle=g; x.fillRect(0,0,S,S);
    if(warm){ const h=x.createRadialGradient(S*0.5,S*0.5,2,S*0.5,S*0.5,S*0.42);
      h.addColorStop(0,'rgba(255,226,175,0.55)'); h.addColorStop(1,'rgba(255,226,175,0)');
      x.fillStyle=h; x.fillRect(0,0,S,S); } };
  const t=new THREE.CubeTexture([
    face(x=>side(x,true)),  face(x=>side(x,true)),
    face(x=>{ const g=x.createLinearGradient(0,0,0,S); g.addColorStop(0,'#1e3f75'); g.addColorStop(1,'#6f97c2'); x.fillStyle=g; x.fillRect(0,0,S,S); }),
    face(x=>{ x.fillStyle='#141619'; x.fillRect(0,0,S,S); }),
    face(x=>side(x,false)), face(x=>side(x,false)),
  ]);
  t.needsUpdate=true; return t;
})();
// ФБ108-1: ночной небесный куб — канон мокрого неба по nightK (рефлswaps 16_refl + u.tEnvW 15_tile).
// Дневной cityEnv ночью делал лужу/мокрый асфальт зеркалом ДНЕВНОГО неба: яркий голубой диск
// с вертикальным градиентом, скользящим по диску при движении камеры (фидбек ФБ108-1).
// Палитра = ночной градиент той же структуры: тёмный зенит, сине-серый зенит-склон, узкая
// тёплая полоса горизонта (городской свеч), чёрная земля.
const cityEnvNight=(function(){
  const S=64;
  const face=(fn)=>{ const c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d'); fn(x); return c; };
  const side=(x)=>{ const g=x.createLinearGradient(0,0,0,S);
    g.addColorStop(0,'#070d18'); g.addColorStop(0.42,'#101b2b'); g.addColorStop(0.48,'#1d2a3c');
    g.addColorStop(0.50,'#2b2f38'); g.addColorStop(0.56,'#14161b'); g.addColorStop(1,'#0a0c0f');
    x.fillStyle=g; x.fillRect(0,0,S,S); };
  const t=new THREE.CubeTexture([
    face(side),  face(side),
    face(x=>{ const g=x.createLinearGradient(0,0,0,S); g.addColorStop(0,'#050a14'); g.addColorStop(1,'#12202f'); x.fillStyle=g; x.fillRect(0,0,S,S); }),
    face(x=>{ x.fillStyle='#060709'; x.fillRect(0,0,S,S); }),
    face(side),  face(side),
  ]);
  t.needsUpdate=true; return t;
})();
const envMats=[];
function useEnv(m,i){ m.envMap=cityEnv; m.userData.envI=i; envMats.push(m); return m; }
// ФБ96-8: useEnv(glassMatOff,0.9) СНЯТ — cityEnv (64-пиксельный фейковый куб с градиентом неба) на металле 0.6 давал ровно ту самую «мыльную парашу»; tile-комозит specS и так сэмплит tEnv, а не envMap материала. Чистая прозрачность по решению юзера.

// ---------- geometry merge helpers ----------
function mergeGeos(list){
  // indexed geometries must be expanded first, otherwise the index is lost and triangles scramble
  const srcs=[], extra=[];
  for(const g of list){
    if(g.index){ const n=g.toNonIndexed(); srcs.push(n); extra.push(n); }
    else srcs.push(g);
  }
  // some sources (e.g. the staircase tri() meshes) have no uv/normal — fill them so the merge doesn't crash
  for(const g of srcs){
    if(!g.attributes.normal) g.computeVertexNormals();
    if(!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
  }
  let total=0; for(const g of srcs) total+=g.attributes.position.count;
  const pos=new Float32Array(total*3), nor=new Float32Array(total*3), uv=new Float32Array(total*2);
  // Задание А (рельеф): vertex color сливаем, если ЕСТЬ у всех источников (земляной меш/бульвар
  // под roadMat с vertexColors). У остальных бакетов цвета нет — атрибут не добавляем (как было).
  const hasCol=srcs.length>0&&srcs.every(g=>g.attributes.color);
  const col=hasCol?new Float32Array(total*3):null;
  let o3=0,o2=0;
  for(const g of srcs){
    const p=g.attributes.position.array, n=g.attributes.normal.array, u=g.attributes.uv.array;
    pos.set(p,o3); nor.set(n,o3); uv.set(u,o2);
    if(col) col.set(g.attributes.color.array,o3);
    o3+=p.length; o2+=u.length;
  }
  const out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.BufferAttribute(pos,3));
  out.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  out.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  if(col) out.setAttribute('color',new THREE.BufferAttribute(col,3));
  for(const g of list) g.dispose();   // КОНТРАКТ: входные геометрии диспозятся — вызывающий не имеет права переиспользовать их после merge (аудит-3)
  for(const g of extra) g.dispose();
  return out;
}
// box with per-vertex uv scaled by face normal; optional local (relative to box min) tiling
// local + tw/th: физический размер тайла текстуры (фасадная плитка 4×4 окна = 7.2×14.4 м)
function mkBox(w,h,d,cx,cy,cz,tw,th,local){
  const g=new THREE.BoxGeometry(w,h,d).toNonIndexed();
  g.translate(cx,cy,cz);
  const p=g.attributes.position, n=g.attributes.normal, u=g.attributes.uv;
  const minX = local? cx-w/2:0, minY = local? cy-h/2:0, minZ = local? cz-d/2:0;
  const sx = local? (tw||3.6):tw, sy = local? (th||3.6):th;
  for(let i=0;i<p.count;i++){
    let px=p.getX(i),py=p.getY(i),pz=p.getZ(i), nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
    let uu,vv;
    if(Math.abs(nx)>0.5){ uu=(pz-minZ)/sx; vv=(py-minY)/sy; }
    else if(Math.abs(nz)>0.5){ uu=(px-minX)/sx; vv=(py-minY)/sy; }
    else { uu=(px-minX)/sx; vv=(pz-minZ)/sy; }
    u.setXY(i,uu,vv);
  }
  return g;
}
function addQuad(arr,x0,x1,z0,z1,y){ // y flat
  const v=[x0,y,z0, x0,y,z1, x1,y,z1, x0,y,z0, x1,y,z1, x1,y,z0];
  for(const s of v) arr.push(s);
}
function flatMesh(arr,mat,y,noStatic){ // arr of [x0,x1,z0,z1]; noStatic — не помечать статиком (ПЕРФ-P1)
  const pos=[]; for(const q of arr) addQuad(pos,q[0],q[1],q[2],q[3],y);
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
  g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat); m.receiveShadow=true; if(!noStatic) m.userData.__stW=true;   // ПЕРФ-P1: разметка дороги статична (лист, без детей) — матрицы не пересчитываем
  return m;
}