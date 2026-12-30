"use strict";
// js/15_tilelight.js — NEON GRID: ЭКСПЕРИМЕНТАЛЬНЫЙ tiled/clustered-свет (фидбек-раунд
// после ФБ53i: «можем попробовать в отдельном файле такой рендер запилить? И по кнопке его
// активировать»). КЛАВИША T — тумблер. Идея (взрослые движки, Forward+/tiled deferred):
// не один глобальный массив света на весь кадр (forward r128 платит посимвольно за КАЖДЫЙ
// свет в КАЖДОМ фрагменте), а нарезка экрана на тайлы TS px + CPU-куллинг: каждый свет
// записывается в те тайлы, что пересекает его сфера; композит-пасс на пиксель берёт список
// тайла из RGBA8-текстуры (rgb=индекс света, a=count) и циклится только по СВОИМ источникам.
// Пайплайн (TILE.on): пасс A — альбедо-RT: lit-материалы запечены onBeforeCompile с
// uniform-гейтом uTileMode (ОДНА программа на материал: у гейта 0 шейдер светит как раньше,
// у 1 отдаёт diffuseColor+emissive и return — перекомпиляции при тумблере нет, волна уходит
// в загрузку); пасс B — нормали (override MeshNormalMaterial, view-space) + depth-текстура;
// пасс C — композит: альбедо/нормаль/глубина + солнце/луна/hemi глобально + по-тайловый цикл
// по пулу point/spot + exp2-туман + ACES/sRGB в конце.
// ОСОЗНАННЫЕ ограничения эксперимента: теней в композите нет; прозрачные/аддитивные меши
// (стёкла, спрайты, дождь, брызги, конусы, лица педов) скрыты из G-buffer; фон = альбедо-RT
// (небо skyMesh рендерится в пасс A и выходит как есть); спекуляр не считаем; z-кластеризации
// глубины нет (только экранные тайлы).
const TILE={on:true, uMode:{value:0}, uN:{value:0}, uMrt:{value:0}, TS:32, MAXL:24, NL:156,   // ФБ54s: 2D список слотов; ФБ60b: пул 128->156 (6 векторов uniform на источник; клейм по лимиту — в init); ФБ78-8c: MAXL 8->24 — тайл улицы пробивается лучом на многих глубинах (8+ фонарей дают gd~0), 8 слотов резали 33/68 ламп целиком; 24 = средняя заявка тайла (75к записей/3280 тайлов), цена шейдера по факту заполнения (break), память 315 КБ ФБ108-2: tile ПО УМОЛЧАНИЮ (команда юзера 2026-12-25): было false — режим жил за тумблером T/меню.
            VIRT_LAMPS:190, VIRT_CARS:40,   // ФБ60/ФБ78-9-REVERT: ВСЕ фонари в радиусе 220 м / ВСЕ машины в радиусе 120 м — ЗАМЫСЕЛ tile-движка (фидбек юзера: «tile задумывался ради 190 фонарей и фар у каждой машины»); паритет 20/12 (ФБ78-9) откачен; guard пула NL
            RTa:null, RTn:null, fxRT:null, nrmMat:null, compScene:null, compCam:null, comp:null,
            tiles:null, tileArr:null, tileCnt:null, hide:[], lights:[], blendPatched:[], tx:0, ty:0, w:0, h:0};   // ФБ93-33: [материал, исходный blending] прозрачных lit-материалов — blend-off в пасс A/B

// ФБ85: смачиваемые диэлектрики — wet-флаг в alpha пасс A (полоса 0.25), sheen композита × AIRF.wet
const TILE_WET=new Set([roadMat,walkMat,roofMat,paveIndMat,paveOldMat,paveEntMat,paveCoreMat,dachaWater,...(window.__waterMats||[]),PUDDLE.mat]);   // ФБ97-Г2: деkal лужи — в G-buffer (standard -> kind 3), композит envMap материала не читает; wet-бит даёт ему specW с probe = отражение города как у дороги («асфальт отражает дома, а лужи не могут»)   // ФБ95-7: реестр воды (js/02/04) — река/второй пруд не попадали в wet-бит   // FB92: водоём мокрый всегда (его roughness осциллит 13 сам); после честного uWB зеркало пруда в tile не пропадает   // FB87q: откат ФБ87o — трава/лесная подстилка вне мокрого глянца («трава как каток»)
function tileWetFlag(m){ return TILE_WET.has(m); }
// ПЕРФ-P4: объединённый проход сцены (альбедо + нормали за один render) — только WebGL2.
// MRT вручную: к FBO рендер-таргета нормалей вторым color-attachment цепляется текстура
// альбедо (r128 без WebGLMultipleRenderTargets). Материалы переводятся на GLSL3 с прокладкой
// выходов: на этом GL-стеке «gl_FragData» не объявлен, а встроенные материалы r128 в GLSL3
// не компилируются без собственного объявления выходной переменной. Шейдер с ОДНИМ выходом
// в FBO с двумя draw buffers рисует чёрным — два выхода обязаны иметь ВСЕ материалы слоя 0
// (включая небо/звёзды/светила). В обычном рендере те же программы: второй выход не подключён
// и молча отбрасывается (эксперимент temp/p4_mrt_test3.py: E3 — оба attachment, E5 — паритет).
const TILE_G3=!!renderer.capabilities.isWebGL2;
const TILE_SHIM='layout(location=0) out vec4 pc_fragColor;\nlayout(location=1) out vec4 gNrm;\n#define gl_FragColor pc_fragColor\n';
function tileGlsl3(m){ if(TILE_G3) m.glslVersion=THREE.GLSL3; }   // ПЕРФ-P4
function tileAuxPatch(){   // ПЕРФ-P4: небо/звёзды/светила — GLSL3 + прокладка + второй выход (заглушка «нормаль вверх»): без него в MRT они рисуют чёрным
  const aux=(m)=>{ if(!m||m.userData.tileAux) return; m.userData.tileAux=true;
    const prev=m.onBeforeCompile; m.onBeforeCompile=(sh)=>{ if(prev) prev(sh);
      let fs=TILE_SHIM+sh.fragmentShader;
      if(fs.indexOf('#include <dithering_fragment>')>=0) fs=fs.replace('#include <dithering_fragment>','#include <dithering_fragment>\ngNrm=vec4(0.5,0.5,1.0,1.0);');
      else fs=fs.replace('gl_FragColor = vec4(col,1.0);','gl_FragColor = vec4(col,1.0); gNrm=vec4(0.5,0.5,1.0,1.0);');
      // ФБ111-1: у шейдера СПРАЙТОВ светил (SpriteMaterial) нет НИ одной из двух точек вставки — gNrm оставался
      // объявленным, но незаписанным, и в MRT-пассе (два draw buffers) ANGLE D3D11 отклонял КАЖДЫЙ draw такого
      // спрайта с GL_INVALID_OPERATION: солнце/луна/гало в tile не рисовались вовсе (в forward есть). Ошибка шла
      // не «в сумерках», а всегда, пока светило в кадре (в тестовом Edge сутки = 60 с — отсюда иллюзия окна).
      // Страховка: если gNrm так и не записан — пишем в конец main() (последняя '}' встроенного шейдера).
      if(fs.indexOf('gNrm=vec4(0.5,0.5,1.0,1.0)')<0){ const i=fs.lastIndexOf('}'); if(i>0) fs=fs.slice(0,i)+' gNrm=vec4(0.5,0.5,1.0,1.0); '+fs.slice(i); }
      sh.fragmentShader=fs; };
    tileGlsl3(m); m.needsUpdate=true; };
  aux(skyMat); aux(window.__stars);
  for(const s of [sunSprite,sunHalo,moonSprite,moonHalo]) aux(s&&s.material);
}
function tileAttachMRT(){   // ПЕРФ-P4: attachment0 = текстура альбедо, attachment1 = текстура нормалей (target — RTn, его глубина общая с FX-пассом)
  if(!TILE_G3) return; const gl=renderer.getContext();
  renderer.setRenderTarget(TILE.RTa);   // ПЕРФ-P4-fix: r128 выделяет хранилище текстуры таргета только первым setRenderTarget (initTexture при version===0 молчит) — иначе привязка шла по несуществующему GL-объекту и attachment0 оставался пустым
  const cur=renderer.getRenderTarget(); renderer.setRenderTarget(TILE.RTn);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,renderer.properties.get(TILE.RTa.texture).__webglTexture,0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,renderer.properties.get(TILE.RTn.texture).__webglTexture,0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  TILE.fboOK=(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE);
  renderer.setRenderTarget(cur);
}
// --- запечить lit-материалы: у гейта 1 фрагмент отдаёт альбедо и выходит ---
function tilePatchMat(m,wet){
  if(m.userData.tilePatched) return;
  m.userData.tilePatched=true;
  // ФБ93-33: записать прозрачный lit-материал в blend-off лист для пассов A/B — alpha
  // фрагмента здесь служебный флаг (wet/gate/gloss), а не покрытие (вода/граффити)
  if(m.transparent&&!m.userData.tileBlendRec){ m.userData.tileBlendRec=true; TILE.blendPatched.push([m,m.blending]); }
  tileGlsl3(m);   // ПЕРФ-P4
  // FB92: wet-флаг ПЕР-МАТЕРИАЛЬНЫЙ uniform uWB: кэш программ r128 не видит замыкание
  // onBeforeCompile — wetB в коде делил программу с wet=1 материалами (roadMat/walkMat),
  // и wet-бит запечён всем standard вне TILE_WET (терраса офиса = каток на кровле, fb92_rta)
  // ФБ93-36: цеплять предыдущий onBeforeCompile, а не перезаписывать (образец — tileAuxPatch):
  // чужой шейдерный хук уцелеет; сейчас у std-материалов своих хуков нет, но патч не должен их стирать
  const prev=m.onBeforeCompile;
  m.onBeforeCompile=(sh)=>{ if(prev) prev(sh);
    sh.uniforms.uTileMode=TILE.uMode;
    sh.uniforms.uN=TILE.uN;   // FB87s: uN=1 в пасс B — ранний выход пер-пиксельной нормалью
    sh.uniforms.uRB={value:m.roughness};   // FB87t: базовая roughness для флага gloss
    sh.uniforms.uWB={value:wet?1:0};   // FB92: wet-флаг в alpha (полоса 0.25) — uniform, не замыкание
    sh.uniforms.uMrt=TILE.uMrt;   // ПЕРФ-P4: 1 = объединённый проход (нормаль — вторым выходом)
    sh.uniforms.uNoTM={value:(m.toneMapped===false?1:0)};   // ФБ90: флаг «без тонмаппинга» для alpha RTn
    sh.uniforms.uNoTEnc={value:(m.toneMapped===false&&!(m.userData&&m.userData.noEncodeCut)?1:0)};   // ФБ105-1: toneMapped:false, но sRGB-энкод в форварде СОХРАНЁН (крест, постеры) — tile кодирует без тонмапа (паритет); rawColorMat (noEncodeCut) режет энкод сам — не его
    sh.uniforms.uFogOff={value:(m.fog===false?1:0)};   // ФБ98-3: fog:false -> вторая полоса alpha RTn (noTM+2*fogOff), композит гасит туман на таких пикселях (паритет с форвардом)
    // ФБ109-5: (а) uCarE — материал семейства carEnv (кузова/стёкла машин: env-куб carEnv, как в forward);
    // членство в carEnvMats проверяется КАЖДЫЙ кадр в tileFrame (05_economy добавляет paintMat в
    // рантайме), поэтому юниформ — ОБЩИЙ объект на материал (WeakMap), а не literal. (б) uDM =
    // 1-metalness: G-буфер не знал metalness, форвардный metal-диффуз albedo*(1-metalness)
    // аппроксимировался (1-gloss*0.75) — стеклянный фасад (m 0.55) был в 1.5 раза светлее forward.
    // Оба пишутся в alpha RTn: целая часть = флаги (+8 = carEnv), дробная = uDM.
    let _ce5=TILE.ceMap5&&TILE.ceMap5.get(m);
    if(!_ce5){ _ce5={value:0}; (TILE.ceMap5||(TILE.ceMap5=new WeakMap())).set(m,_ce5); (TILE.carE||(TILE.carE=[])).push([_ce5,m]); }
    sh.uniforms.uCarE=_ce5;
    sh.uniforms.uDM={value:Math.max(0,Math.min(1,1-(m.metalness||0)))};
    // ФБ88: строкой выше код-жертва комментария ФБ87s — uRB не попадал в sh.uniforms и
    // GL держал 0: gloss металлов = metalness вместо metalness*(1-roughness) (кузова
    // зеркальнее замысла). Перенос восстановлен.
    sh.fragmentShader='uniform float uTileMode; uniform float uN; uniform float uRB; uniform float uNoTM; uniform float uFogOff; uniform float uWB; uniform float uMrt; uniform float uNoTEnc; uniform float uCarE; uniform float uDM;\n'+(TILE_G3?TILE_SHIM:'')+sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n'+
      // ФБ61: alpha = gate эмиссии (hard step вместо partial clamp — partial смешался бы с gloss)
      // + gloss*0.25 (gloss=metalness*(1-roughness): композит recoverит gloss=(a-gate)*4);
      // материал знает свои metalness/roughness здесь — дешевле, чем упаковывать в RT
      '  if(uTileMode>0.5){ float maxE=max(max(totalEmissiveRadiance.r,totalEmissiveRadiance.g),totalEmissiveRadiance.b);'+
      ' float gLoss=clamp(metalness*(1.0-uRB),0.0,1.0)*0.12;'+   // FB87t: uRB = базовая roughness материала (не пер-пиксельная после roughnessmap_fragment: texels grassRgh давали траве env-спекуляр = «каток» в tile при матовом forward)
      ' vec4 tAlb=vec4(diffuseColor.rgb+totalEmissiveRadiance, uWB*0.25+step(0.333,maxE)*0.5+gLoss);'+   // ПЕРФ-P4: в объединённом проходе нормаль — вторым выходом (normal уже с normalMap), alpha = флаг ФБ90
      ' if(uMrt>0.5) gNrm=vec4(normal*0.5+0.5,uNoTM+2.0*uFogOff+4.0*uNoTEnc+8.0*uCarE+floor(uDM*250.0)/256.0); gl_FragColor=tAlb; return; }');    // FB87s: пасс B (uN=1) выходит НОРМАЛЬЮ после normal_fragment_map: пер-пиксельная,
    // с normalMap материала (асфальт в tile перестаёт быть плоской геометрией); до лайтинга — дёшево.
    sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nif(uN>0.5){ gl_FragColor=vec4(normal*0.5+0.5,uNoTM+2.0*uFogOff+4.0*uNoTEnc+8.0*uCarE+floor(uDM*250.0)/256.0); return; }');   // ФБ90: alpha = флаг toneMapped:false + ФБ98-3 вторая полоса fogOff
  };
  m.needsUpdate=true;
}
// ФБ93-33: в пасс A/B прозрачные lit-материалы рисуются БЕЗ блендинга — alpha фрагмента
// служебный флаг (wet*0.25+gate*0.5+gloss), а не покрытие: с блендингом вода реки (не в
// TILE_WET, alpha ~0.05) теряла в 3-4 раза цвет против forward, граффити (yardGraffMat,
// alphaTest, alpha ~0) исчезало вовсе (аудит-33). Восстановление после пассов: FX-пасс
// (слой 1) и форвард рисуют со своим блендингом. r128: NoBlending => gl.disable(BLEND);
// transparent НЕ трогаем — сортировка списков и ключи программ не меняются (урок ФБ53d).
function tileBlendOff(){ const L=TILE.blendPatched; for(let i=0;i<L.length;i++) L[i][0].blending=THREE.NoBlending; }
// ФБ99: свип блендинга normal-blend FX-материалов на время fxN-пасса: CustomBlending(premult
// onto transparent black) пишет rgb*a + coverage a; после пасса — оригинальный блендинг
// (форвард и fxRT рисуют как авторено)
function tileFxOverSwap(v){ const L=TILE.overMats||[]; for(let i=0;i<L.length;i++){ const m=L[i];
  if(v){ m.userData._fbBlend=[m.blending,m.blendSrc,m.blendDst,m.blendSrcAlpha,m.blendDstAlpha];
    m.blending=THREE.CustomBlending; m.blendEquation=THREE.AddEquation;
    m.blendSrc=THREE.SrcAlphaFactor; m.blendDst=THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha=THREE.OneFactor; m.blendDstAlpha=THREE.OneMinusSrcAlphaFactor; }
  else if(m.userData._fbBlend){ const b=m.userData._fbBlend;
    m.blending=b[0]; m.blendSrc=b[1]; m.blendDst=b[2]; m.blendSrcAlpha=b[3]; m.blendDstAlpha=b[4]; } } }
function tileBlendOn(){ const L=TILE.blendPatched; for(let i=0;i<L.length;i++) L[i][0].blending=L[i][1]; }
// --- сбор на кадр: пул point/spot, lit-материалы (включая новые), hide-лист ---
// ФБ54f: unlit (Basic) в пасс A отдаёт LINEAR-цвет и выходит ДО tonemapping/encoding — иначе RT
// получал уже закодированное значение и композит кодировал его ВТОРАЖ (небо белесое);
// alpha=opacity(1) => в композите passthrough (вывески, головки ламп, sky)
function tilePatchBasic(m){
  if(m.userData.tilePatched) return;
  m.userData.tilePatched=true;
  tileGlsl3(m);   // ПЕРФ-P4
  // ФБ93-36: цеплять предыдущий onBeforeCompile, а не перезаписывать: rawColorMat (02_map)
  // ставит свой (срезает sRGB-кодирование «сырого» неона/вывесок + customProgramCacheKey);
  // патч tile тёр его — неон бледнел (аудит-36). Образец — tileAuxPatch.
  const prev=m.onBeforeCompile;
  m.onBeforeCompile=(sh)=>{ if(prev) prev(sh);
    sh.uniforms.uTileMode=TILE.uMode;
    sh.uniforms.uN=TILE.uN;   // FB87s
    sh.uniforms.uNoTM={value:(m.toneMapped===false?1:0)};   // ФБ90: флаг «без тонмаппинга» для alpha RTn
    sh.uniforms.uNoTEnc={value:(m.toneMapped===false&&!(m.userData&&m.userData.noEncodeCut)?1:0)};   // ФБ105-1: toneMapped:false, но sRGB-энкод в форварде СОХРАНЁН (крест, постеры) — tile кодирует без тонмапа (паритет); rawColorMat (noEncodeCut) режет энкод сам — не его
    sh.uniforms.uFogOff={value:(m.fog===false?1:0)};   // ФБ98-3: вторая полоса alpha RTn (см. tilePatchMat)
    sh.uniforms.uMrt=TILE.uMrt;   // ПЕРФ-P4
    // FB87s: basic без normal-chunks: плоская view-нормаль через varying (как давал override)
    sh.vertexShader='varying vec3 vNrm;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvNrm=normalize(mat3(viewMatrix)*normal);');
    sh.fragmentShader='uniform float uN; uniform float uNoTM; uniform float uFogOff; uniform float uMrt; uniform float uNoTEnc; varying vec3 vNrm;\n'+(TILE_G3?TILE_SHIM:'')+sh.fragmentShader.replace(
      'void main() {',
      'void main() {\nif(uN>0.5){ gl_FragColor=vec4(vNrm*0.5+0.5,uNoTM+2.0*uFogOff+4.0*uNoTEnc); return; }');   // ФБ90: alpha = флаг toneMapped:false + ФБ98-3 вторая полоса fogOff
    sh.fragmentShader=sh.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      'if(uTileMode>0.5){ vec4 tAlb=gl_FragColor; if(uMrt>0.5) gNrm=vec4(vNrm*0.5+0.5,uNoTM); gl_FragColor=tAlb; return; }\n#include <tonemapping_fragment>');   // ПЕРФ-P4: два выхода в объединённом проходе
    sh.fragmentShader='uniform float uTileMode;\n'+sh.fragmentShader;
  };
  m.needsUpdate=true;
}
// ПЕРФ-P5: кэш классификации материалов для tileCollect: обход графа сцены каждый кадр
// (~4200 узлов), а старая схема переклассифицировала и перепатчивала каждый меш каждый
// кадр (замер ~0.44-0.62 мс на кадр, tileWetFlag ~1500 вызовов). WeakMap — выброшенный
// материал память не держит. Запись {kind,wet} заполняется при первой встрече материала.
const tileMatCache=new WeakMap();

function tileCollect(){
  TILE.hide.length=0; TILE.lights.length=0;
  // ФБ68-2: отсечка скрытых поддеревьев (было scene.traverse целиком — ~3564 скрытых узла
    // платили материальные проверки каждый кадр впустую; паттерн updateWorldPruned ФБ68-1)
  const visit=(o)=>{
    if(o.isLight){ if(o.visible&&(o.isPointLight||o.isSpotLight)&&o.intensity>0.01){ TILE.lights.push(o); } return; }   // ФБ66: скрытые НЕ собираем — остаточная intensity скрытых lampAllLights (в tile они всегда скрыты) не должна течь в пул тайлов
    if(!o.isMesh&&!o.isPoints&&!o.isLine&&!o.isSprite) return;
    const m=o.material; if(!m) return;
    // ФБ59: FX-гейт. Прозрачные/аддитивные/Points/Line/Sprite (кроме неба/звёзд/луны/солнца — они
    // и раньше жили в G-buffer по своим правилам) -> LAYER 1: в пассы A/B НЕ входят (никакого
    // albedo-passthrough и конусов-артефактов), но рисуются FX-пассом поверх композита с окклюзией.
    // Конусы фонарей (lampConeMat) и beam-конусы фар (beamMat) -> LAYER 2: в tile не рисуются вовсе
    // (фидбек: «ненатуральные конусы ... только хуже делают»); forward рисует их как были.
    // lit (standard/physical — вкл. прозрачную воду) и НЕПРОЗРАЧНЫЙ basic (вывески/гирлянды/головки
    // ламп — albedo-passthrough) остаются на слое 0.
    // ПЕРФ-P5: объектные исключения проверяются КАЖДЫЙ кадр до обращения к кэшу —
    // горстка сравнений ссылок дёшева; у неба/звёзд/светил свои материалы, но проверка
    // объектная, не материальная.
    // unlit/transparent в G-buffer не кладём; НЕБО (skyMesh) — исключение: оно и есть фон
    // композита через альбедо-RT (пасс A рендерит его как есть)
    if(o===skyMesh) return;
    // ФБ54s-4: звёзды НЕ гасим в пассе A — пишут альбедо неба (точечный фон); в пассе B гасятся отдельно
    // ФБ109-6: спец-случай ЗВЁЗД СНЯТ. На слое 0 они шли в объединённый MRT-пасс с aux-патчем, и их
    // drawArrays(POINTS) падал с GL_INVALID_OPERATION каждый кадр (ANGLE D3D11, драйвер NVIDIA,
    // замер temp/probe_fb109_stars3.py) — в tile ночное небо было БЕЗ звёзд (в forward есть).
    // Теперь звёзды — обычные Points: kind 1, normal-blend -> слой 3 (over-пасс ФБ99, окклюзия по
    // глубине G-буфера): 0 ошибок, звёзды видны. tileStarsPts()/скрытие в пассе B остались (WebGL1).
    // ФБ56b: луна/солнце+ореолы НЕ гасим в пассе A (пишут альбедо неба аддитивно, как звёзды); в пассе B гасятся отдельно
    if(o===sunSprite||o===sunHalo||o===moonSprite||o===moonHalo) return;
    // ПЕРФ-P5: кэш классификации по материалу (tileMatCache выше). Первый кадр с новым
    // материалом классифицирует один раз по тем же условиям, что и раньше (гейт ФБ59 +
    // ветки патча); дальше используется запись: kind 1/2 — тег слоя на ОБЪЕКТЕ (кэш переживает
    // выключенный tile, слои сбрасываются обработчиками в конце файла), kind 3/4 — патч
    // идемпотентен через userData.tilePatched, wet запоминается один раз (TILE_WET — константа).
    let rec=tileMatCache.get(m);
    if(rec===undefined){
      const std=m.isMeshStandardMaterial||m.isMeshPhysicalMaterial;
      const objFX=o.isPoints||o.isLine||o.isSprite;   // объектная составляющая условия — тип встреченного объекта
      let kind;
      // ФБ104: std с НАСТОЯЩИМ просвечиванием (userData.tileOver: офисный витраж, щит риот) -> layer 3 (over),
      // а НЕ в G-buffer: там прозрачные lit рисуются без блендинга (alpha = служебный флаг ФБ93-33),
      // и композит рисовал их непрозрачной глянце-плитой («окна искажают то, что за ними» в tile).
      // Вода/пруды (TILE_WET) и декали (граффити, лужи) в тег СОЗНАТЕЛЬНО не входят: им нужна
      // лайтинг тайлов в G-buffer (ФБ93-33/97).
      if(std&&m.transparent&&m.userData.tileOver) kind=1;
      else if(!std&&(m.transparent||m.blending!==THREE.NormalBlending||objFX)) kind=(m===lampConeMat||m===beamMat)?2:1;
      else if(std) kind=3;
      else if(m.isMeshBasicMaterial) kind=4;
      else kind=0;
      rec={kind:kind,wet:false,over:(kind===1&&m.blending===THREE.NormalBlending)};
      tileMatCache.set(m,rec);
      if(rec.over) (TILE.overMats||(TILE.overMats=[])).push(m);   // ФБ99: свип блендинга для fxN-пасса
      if(kind===1||kind===2){ if(!o.userData.__tl){ o.userData.__tl=1; o.layers.set(rec.over?3:kind); } return; }
      if(kind===3){ rec.wet=tileWetFlag(m); tilePatchMat(m,rec.wet); return; }
      if(kind===4){ tilePatchBasic(m); return; }
      return;
    }
    if(rec.kind===1||rec.kind===2){ if(!o.userData.__tl){ o.userData.__tl=1; o.layers.set(rec.over?3:rec.kind); } return; }   // ФБ99: normal-blend на layer 3
    if(rec.kind===3){ if(!m.userData.tilePatched) tilePatchMat(m,rec.wet); return; }   // внешний сброс tilePatched (js/02_map.js) учтён — следующий кадр перепатчит
    if(rec.kind===4){ if(!m.userData.tilePatched) tilePatchBasic(m); return; }
  };
  const walk=(o)=>{ visit(o); if(!o.visible) return; const ch=o.children; for(let i=0;i<ch.length;i++) walk(ch[i]); };
  walk(scene);
  tileVirtualLights();   // ФБ54s: виртуальные фонари/фары сверх реальных пулов форварда
  // ФБ54s: куллинг ДО сортировки/обрезки — слоты пула достаются ВИДИМЫМ источникам (раньше
  // обрезка по дистанции до игрока оставляла в пуле невидимое и выбрасывала дальнее видимое:
  // aerial-вид терял фонари вообще). Дистанция сортировки — до КАМЕРЫ, не игрока.
  const vis=[];
  for(let i=0;i<TILE.lights.length;i++){ if(tileRect(TILE.lights[i])) vis.push(TILE.lights[i]); }
  for(const L of vis){ const ddx=L.__wx-camera.position.x, ddz=L.__wz-camera.position.z; L.__d2=ddx*ddx+ddz*ddz; }   // ФБ-r1-1: __wx/_wz записаны tileRect'ом этим же кадром, до сортировки
  vis.sort((a,b)=>a.__d2-b.__d2);
  if(vis.length>TILE.NL) vis.length=TILE.NL;
  TILE.lights=vis;
}
function tileHide(v){ for(const h of TILE.hide) h[0].visible=v?false:h[1]; }
(function tilePrePatch(){   // ПЕРФ-P4: пропатчить lit/basic-материалы заранее (без раскладки по слоям) — иначе программы GLSL3 компилировались бы при первом включении tile
  if(!TILE_G3) return;
  const seen=new WeakSet();
  scene.traverse(function(o){ if(!(o.isMesh||o.isPoints||o.isLine||o.isSprite)) return; const m=o.material; if(!m||seen.has(m)) return; seen.add(m);
    if(o.isPoints||o.isLine||o.isSprite) return;
    if(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial) tilePatchMat(m,tileWetFlag(m));
    else if(m.isMeshBasicMaterial&&!m.transparent&&m.blending===THREE.NormalBlending) tilePatchBasic(m); });
  tileAuxPatch();
})();
let _starsPts=null;   // ФБ54s-4: объект Points звёзд (window.__stars — МАТЕРИАЛ, не объект)
function tileStarsPts(){ if(!_starsPts&&window.__stars){ scene.traverse(o=>{ if(o.isPoints&&o.material===window.__stars) _starsPts=o; }); } return _starsPts; }
// --- RT и текстура тайлов под размер буфера рендера ---
// ФБ109-2: буфер нормалей — HALF-FLOAT на WebGL2 (RGBA16F). В RGBA8 нормаль квантуется 8 бит/канал:
// при наклоне камеры view-нормаль плоской лужи ползла по сетке квантования ступенями 1/255 (замер
// temp/probe_fb109_jit.py — чтение G-буфера в pitch-свипе 0.1 град/шаг: nq 179..167 целыми шагами),
// и вектор отражения композита RwW=reflect(normalize(dv),N) скакал по вертикали на +-0.5 град
// (+-3 px рывками туда-обратно при движении камеры 0.1 град/шаг) = «дрожание отражений в лужах».
// Только tile: forward считает нормаль varying'ом, без квантования. Та же сетка на normalMap
// асфальта давала «соль» отражений окон на мокрой дороге (в forward — гладкие мазки).
// Потребители RTn.texture — только композит (tNrm) и MRT-подключение; флаги alpha (0..7) в
// half-float точны. Без EXT_color_buffer_* и на WebGL1 остаётся UnsignedByte (как было).
const TILE_NTYPE=((TILE_G3&&!!(renderer.getContext().getExtension('EXT_color_buffer_float')||renderer.getContext().getExtension('EXT_color_buffer_half_float')))?THREE.HalfFloatType:THREE.UnsignedByteType);
function tileEnsureRT(w,h){
  if(TILE.RTa&&TILE.w===w&&TILE.h===h) return;
  TILE.w=w; TILE.h=h;
  // ФБ59: fxRT отделяем ДО dispose — r128-Dispose RT убивает ЕЁ depthTexture (а он SHARED с RTn)
  if(TILE.fxNRT){ TILE.fxNRT.depthTexture=null; TILE.fxNRT.dispose(); }   // ФБ99: то же правило для fxNRT
  if(TILE.fxRT){ TILE.fxRT.depthTexture=null; TILE.fxRT.dispose(); }
  if(TILE.RTa) TILE.RTa.dispose(); if(TILE.RTn) TILE.RTn.dispose();
  if(TILE.tiles) TILE.tiles.dispose();
  // ФБ89 п.1: RTa БЕЗ MSAA — WebGLMultisampleRenderTarget на этом GL-стекe терял ДАЛЬНЮЮ
  // геометрию в резолве (пасс A вручную в обычный RT = альбедо геометрии, MSAA-RT = альбедо
  // неба): небо в RTa с alpha=255 -> gate=1 в композите -> дальняя полоса города = бледный
  // «лист» поверх силуэтов (ночь спасалась тёмным альбедо неба). Краи сглаживает FXAA выхода.
  TILE.RTa=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat});
  TILE.RTn=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.NearestFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:TILE_NTYPE,/* ФБ89 п.1: 32F-глубина на WebGL2 — UnsignedIntType давал effective-квантование глубины, при котором вся земля дальше ~65 м читалась ветвью неба композита (day: бледный «лист», ночь: тёмное небо = дефект не виден); Nearest min/mag — глубинные текстуры не фильтруются */depthTexture:(function(){var d=new THREE.DepthTexture(w,h,(_wgl2post?THREE.FloatType:THREE.UnsignedIntType));d.minFilter=THREE.NearestFilter;d.magFilter=THREE.NearestFilter;return d;})()});   // ФБ65: magFilter Linear — нормали при апскейле капа (Nearest давал 2x2-блоки)   // ФБ59b: 16 бит по умолчанию квантовали глубину хуже 0.045 м на дистанции — FX-пасс терял пятна пулов
  // ФБ59: FX RT — поверх композита; depth SHARED с пасс B (окклюзия непрозрачной геометрией);
  // encoding sRGB — как B.rtA форварда: FX-материалы в fxRT получают ACES+кодирование как в сцене
  TILE.fxRT=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat});
  TILE.fxRT.texture.encoding=THREE.sRGBEncoding;
  TILE.fxRT.depthTexture=TILE.RTn.depthTexture;
  // ФБ99: fxNRT — over-пасс normal-blend FX (layer 3): тот же размер/depth/encoding что fxRT,
  // но clear ПРОЗРАЧНЫЙ (alpha 0): CustomBlending пишет premult rgb + coverage в alpha,
  // mComp сводит как over (c*(1-a)+rgb) — аддитив mComp клипал normal-blend FX на светлом фоне
  TILE.fxNRT=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat});
  TILE.fxNRT.texture.encoding=THREE.sRGBEncoding;
  TILE.fxNRT.depthTexture=TILE.RTn.depthTexture;
  tileAttachMRT();   // ПЕРФ-P4
  // ФБ66: compRT — композит в РАЗРЕШЕНИИ G-buffer: всё, что композит сэмплит (альбедо/нормали/
  // глубина), уже (w,h)=G-buffer; полный разрешающий фрагмент-пасс на 4K был главным добавочным
  // филлом тайла («fps вдвое ниже»). bright/grade апскейлят compRT линейно; глубина не нужна.
  if(TILE.compRT) TILE.compRT.dispose();
  TILE.compRT=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:false,stencilBuffer:false});
  TILE.compRT.texture.encoding=THREE.sRGBEncoding;   // ФБ66-fix: КАК B.rtA форварда (01_core:159) — без него композит пишет LINEAR, а bright/grade сэмплит как sRGB: средние тона темнеют (эмиссия у ~1.0 почти не страдает) — ночная улица без луж
  TILE.tx=Math.ceil(w/TILE.TS); TILE.ty=Math.ceil(h/TILE.TS);
  // ФБ54s: 2D список слотов — строка (yy*MAXL+k) тайла (xx,yy) есть слот k; r=индекс (255=пусто), a=занят
  TILE.tileArr=new Uint8Array(TILE.tx*TILE.ty*TILE.MAXL*4);
  for(let i=0;i<TILE.tileArr.length;i+=4){ TILE.tileArr[i]=255; TILE.tileArr[i+3]=0; }
  TILE.tileCnt=new Int8Array(TILE.tx*TILE.ty);
  TILE.tiles=new THREE.DataTexture(TILE.tileArr,TILE.tx,TILE.ty*TILE.MAXL,THREE.RGBAFormat);
  TILE.tiles.minFilter=THREE.NearestFilter; TILE.tiles.magFilter=THREE.NearestFilter;
  TILE.tiles.needsUpdate=true;
}
// --- CPU-куллинг: сферы point/spot -> экранные тайлы (строки текстуры сверху вниз) ---
const _tv=new THREE.Vector3(); const _tvw=new THREE.Vector3();   // ФБ54j: _tvw = мировая позиция источника
const _tvA=new THREE.Vector3(); const _tvB=new THREE.Vector3();   // ФБ93-35: scratch сферы-ограничения конуса (ось к цели + центр в view)
// ФБ54s: проекция сферы источника в экранные тайлы; null = целиком за near-плоскостью или
// целиком вне кадра. Общая математика для куллинг-гейта пула (tileCollect) и записи тайлов (tileCull).
function tileRect(L){
  const w=TILE.w, h=TILE.h, TS=TILE.TS, tx=TILE.tx, ty=TILE.ty;
  const fovR=camera.fov*Math.PI/360;
  const fy=(h/2)/Math.tan(fovR), fx=fy;
  L.getWorldPosition(_tvw);
  L.__wx=_tvw.x; L.__wy=_tvw.y; L.__wz=_tvw.z;   // ФБ-r1-1: кэш мировых координат, plain numbers без аллокаций; dead copy(L.position) убран: r128 getWorldPosition перезаписывает цель через setFromMatrixPosition
  _tv.copy(_tvw).applyMatrix4(camera.matrixWorldInverse);
  // ФБ93-35: сфера-ограничение КОНУСА спота — старая формула sin(θ/2)+0.3 (~0.55·distance
  // по центру лампы) НЕДООХВАТЫВАЛА конус: композит светит весь конус в пределах distance
  // (att по евклидовой дистанции + маска конуса), и луч машин обрезался дальше ~19 м.
  // Светимая область = конус с осевым вылетом distance·cosθ и радиусом основания
  // distance·sinθ; охватывающая сфера: центр на пол-оси по D, R=distance·√(cos²θ/4+sin²θ).
  // Без валидной цели — сфера радиуса distance по лампе (tight apex-ограничение: att>0
  // только в пределах distance). px/py/pz — центр сферы в view, cwx/cwy/cwz — в мире.
  let px=_tv.x, py=_tv.y, pz=_tv.z, cwx=_tvw.x, cwy=_tvw.y, cwz=_tvw.z;
  let rad=(L.distance>0?L.distance:20);
  if(L.isSpotLight&&L.distance>0&&L.target){
    const ang=Math.min(Math.max(L.angle||0.5,0.02),1.5);
    const cosT=Math.cos(ang), sinT=Math.sin(ang);
    L.target.getWorldPosition(_tvA);
    _tvA.sub(_tvw);
    if(_tvA.lengthSq()>1e-10){
      const half=L.distance*cosT*0.5;
      _tvA.normalize();
      cwx+=_tvA.x*half; cwy+=_tvA.y*half; cwz+=_tvA.z*half;
      _tvB.set(cwx,cwy,cwz).applyMatrix4(camera.matrixWorldInverse);
      px=_tvB.x; py=_tvB.y; pz=_tvB.z;
      rad=L.distance*Math.sqrt(cosT*cosT*0.25+sinT*sinT);
    }
  }
  L.__vz=_tv.z;   // ФБ78-8b: глубина источника — метрика приоритета слотов (tileCull)
  if(pz>rad-camera.near){ L.__rect=null; return null; }
  const cdx=camera.position.x-cwx, cdy=camera.position.y-cwy, cdz=camera.position.z-cwz;
  const camD=Math.sqrt(cdx*cdx+cdy*cdy+cdz*cdz);
  if(camD<rad || pz>-rad){ if(!L.__rect) L.__rect=[0,0,0,0]; L.__rect[0]=0; L.__rect[1]=0; L.__rect[2]=tx-1; L.__rect[3]=ty-1; L.__full=1; return L.__rect; }   // ФБ78-8: камера внутри сферы — источник локален ВЕЗДЕ, приоритет 0
  const iz=1/(-pz);
  const cx=(px*iz)*fx+w/2, cy=h/2-(py*iz)*fy;
  const rp=rad*iz*Math.min(fx,fy);
  const x0=Math.max(0,Math.floor((cx-rp)/TS)), x1=Math.min(tx-1,Math.floor((cx+rp)/TS));
  const y0=Math.max(0,Math.floor((cy-rp)/TS)), y1=Math.min(ty-1,Math.floor((cy+rp)/TS));
  if(x1<x0||y1<y0){ L.__rect=null; return null; }
  if(!L.__rect) L.__rect=[0,0,0,0]; L.__rect[0]=x0; L.__rect[1]=y0; L.__rect[2]=x1; L.__rect[3]=y1; L.__cx=cx/TS; L.__cy=cy/TS; L.__full=0; return L.__rect;   // ФБ-r1-1: прямоугольник хранится на источнике, ленивая аллокация, мутация на месте; ФБ78-8: экранный центр в тайлах — приоритет слотов (tileCull)
}
// --- ФБ54s: ВИРТУАЛЬНЫЕ источники сверх реальных пулов форварда ---
// Forward-шейдер платит посимвольно за КАЖДЫЙ свет в кадре — поэтому реальные пулы урезаны
// (2 фонаря + 20 в режиме L, 2 прожектора фар). Tiled платит за источник только в тайлах его
// сферы — бюджет тратится шире. Виртуальные источники живут ТОЛЬКО в пуле композита: в scene
// их нет — форвард их не видит, перекомпиляций шейдеров нет.
const TILE_LAMP_COL=new THREE.Color(0xffd9a0); const TILE_HEAD_COL=new THREE.Color(0xfff0d2);
const TILE_OFF_COL=new THREE.Color(0xffe2b0);   // ФБ99-4: офисный свет этажей (тот же тон, что планки js/02)
const TILE_OFF_OX=[228,240];   // ФБ99-4: константа — for..of не аллоцирует массив на кадр (урок ФБ-r1-2)
const TILE_OFF_INT=0.45;   // ФБ102: базовая интенсивность офисных ламп (было 0.75 — «лампа просто очень яркая», фидбек юзера)
// ФБ-r1-2: пул шеллов виртуальных источников — шелл создаётся ОДИН раз по требованию, пул растёт и не
// сжимается, максимум VIRT_LAMPS+VIRT_CARS=230; поля мутируются на месте каждый кадр; счётчик _virtN
// сбрасывается на входе tileVirtualLights. Заменяет фабрику tileVirt: она аллоцировала new Vector3 и
// clone на каждый шелл каждый кадр — двойная аллокация, аргумент клонировался внутри. color: общие
// константы TILE_LAMP_COL/TILE_HEAD_COL присваиваются НАПРЯМУЮ — юниформ-цикл только ЧИТАЕТ L.color,
// мутаторов .color у пула нет. Модульные scratch ниже заменяют per-frame аллокации tileFrame.
const VIRT_POOL=[]; let _virtN=0; const _vcand=[];
const _szV2=new THREE.Vector2();
const _rayDirs78={a:null,tx:0,ty:0};   // ФБ78-8b: кэш направлений тайл-лучей для tileCull
let _tileMax78=new Uint16Array(0);   // ФБ78-8c: кэш max-gd на тайл — отсекает большинство сканов вытеснения
const _CAPS=[1920,1920,1536,1280,1280];
const _ccCol=new THREE.Color();
const _twV3=new THREE.Vector3();
function tileVirtGet(){
  let s;
  if(_virtN<VIRT_POOL.length) s=VIRT_POOL[_virtN];
  else{
    s={ isPointLight:true, isSpotLight:false, position:new THREE.Vector3(), color:TILE_LAMP_COL,
      intensity:0, distance:0, decay:1, angle:0, penumbra:0, tgtV:new THREE.Vector3(), target:null };
    s.getWorldPosition=function(v){ return v.copy(s.position); };
    s.target={ getWorldPosition:function(v){ return v.copy(s.tgtV); } };
    VIRT_POOL.push(s);
  }
  s.__hero=0;   // ФБ120: метка героя-фонаря ставится только в ветке фонаря tileVirtualLights (шеллы переиспользуются — сброс при каждой выдаче)
  _virtN++;
  return s;
}
// ФБ116 (фидбек юзера: «А мы можем в тайл режиме приоретизацию сделать не фонари-больница, а по расстоянию
// до игрока? И раз в несколько секунд пересчитывать»): ВЫБОР пула света — единый по расстоянию до игрока
// вместо порядка категорий (фонари->фары->офис->больница с гвардами NL). Было (ФБ60/ФБ112-1): фонари шли
// первыми и на малом пуле (мобильные NL 24-63) съедали слоты, фары/офис/больница теряли всё — ФБ112-1
// чинил это резервом 24 слотов возле зданий; теперь резерв НЕ нужен: близкий к игроку интерьер сам выходит
// в топ по расстоянию. КЭШ выбора: пересчёт раз в 2.5 с ИЛИ при смещении игрока >10 м (скан кандидатов +
// сортировка — раз в несколько секунд, а не каждый кадр). Позиции фар машин — ЖИВЫЕ каждый кадр (машины
// едут 20-50 м/с), динамические гейты (dead/raceHideCar/lightsOn/driving/realHl ФБ93-35) перепроверяются
// при каждой материализации — машина, вставшая на реальный спот между пересчётами, не даёт двойной яркости.
// Радиусы кандидатов не тронуты (фонари 220 м, фары 120 м — ФБ60/78-9-REVERT); капы VIRT_LAMPS/VIRT_CARS
// сняты: под общим сортом по расстоянию избыточны (дальний кандидат и так проигрывает отбор по NL).
// ДЕСКТОП (NL=156): днём и вне плотных мест пул не полон — отбор не режется, кадр побитово прежний (итоговая
// сортировка по камере в tileCollect не меняется); В ПЛОТНУЮ НОЧЬ кандидаты упираются в NL (замер ФБ116:
// 114 фонарей в 220 м у офиса + машины + 24 интерьера = ~156) — отбор по расстоянию снимает самые дальние
// (5 ламп ~217 м в тумане, невидимы; A/B-дамп P2-P4 побитово равен старой сборке).
const _tlSel={t:-1e9, px:1e9, pz:1e9, items:null};
function tileVirtualLights(){
  _virtN=0;   // ФБ-r1-2: сброс счётчика пула шеллов
  const glE=TILE.nightK||0;   // ФБ54s-2: nightK = glE форварда
  const _now=performance.now();
  const _mdx=playerState.x-_tlSel.px, _mdz=playerState.z-_tlSel.pz;
  if(_tlSel.items===null||_now-_tlSel.t>2500||_mdx*_mdx+_mdz*_mdz>100){   // ФБ116: пересчёт выбора раз в 2.5 с / >10 м
    _tlSel.t=_now; _tlSel.px=playerState.x; _tlSel.pz=playerState.z;
    const items=[];   // ФБ116: [d2, kind, x, y, z, (ref)] — kind 0 фонарь, 1 машина, 2 офис, 3 больница
    if(glE>0.1&&typeof lampGlowArr!=='undefined'){
      for(let k=0;k<lampGlowArr.length;k+=3){
        if(lampGlowArr[k+1]<0) continue;
        const lx=lampGlowArr[k], lz=lampGlowArr[k+2];
        const ddx=lx-playerState.x, ddz=lz-playerState.z, d2=ddx*ddx+ddz*ddz;
        if(d2<48400) items.push([d2,0,lx,6.2,lz]);   // 220 м — ФБ60/78-9-REVERT
      }
    }
    if(glE>0.12&&typeof cars!=='undefined'){
      for(const c of cars){
        if(c.dead||raceHideCar(c)) continue;
        if(c.lightsOn===false) continue;
        if(c===driving&&!playerLightsOn) continue;
        let realHl=false;
        for(let hi=0;hi<headLights.length;hi++){
          const hl=headLights[hi];
          if(hl.intensity>0.01){
            const hdx=hl.position.x-c.g.position.x, hdz=hl.position.z-c.g.position.z;
            if(hdx*hdx+hdz*hdz<9){ realHl=true; break; }
          }
        }
        if(realHl) continue;
        const cdx=c.g.position.x-playerState.x, cdz=c.g.position.z-playerState.z;
        if(cdx*cdx+cdz*cdz<14400) items.push([cdx*cdx+cdz*cdz,1,0,0,0,c]);   // 120 м — ФБ60/78-9-REVERT
      }
    }
    for(let i=0;i<OFFICE_FLOORS;i++){   // ФБ99-4: офис 2 x 9 этажей (всегда в кандидатах, расстояние 3D)
      const CY=(i===0?PLAT_H:OFFICE_LVL[i]+0.15)+2.85-0.45;
      for(const ox of TILE_OFF_OX){
        const odx=ox-playerState.x, odz=234-playerState.z, ody=CY-playerState.y;
        items.push([odx*odx+odz*odz+ody*ody,2,ox,CY,234]);
      }
    }
    for(let hx5=0;hx5<3;hx5++) for(let hz5=0;hz5<2;hz5++){   // ФБ109-4: больница 3x2
      const hdx=TILE_HOSP_X[hx5]-playerState.x, hdz=TILE_HOSP_Z[hz5]-playerState.z, hdy=PLAT_H+6.4-playerState.y;
      items.push([hdx*hdx+hdz*hdz+hdy*hdy,3,TILE_HOSP_X[hx5],PLAT_H+6.4,TILE_HOSP_Z[hz5]]);
    }
    items.sort((a,b)=>a[0]-b[0]);
    if(items.length>TILE.NL) items.length=TILE.NL;   // ФБ116: отбор по расстоянию до игрока (было: порядок категорий с гвардами)
    _tlSel.items=items;
  }
  // ФБ116: материализация — шеллы из пула каждый кадр; позиции фар живые, гейты перепроверяются
  const items=_tlSel.items;
  for(let k=0;k<items.length;k++){
    if(TILE.lights.length>=TILE.NL) break;
    const it=items[k], kind=it[1];
    if(kind===1){
      if(glE<=0.12) continue;
      const c=it[5];
      if(c.dead||raceHideCar(c)||c.lightsOn===false||(c===driving&&!playerLightsOn)) continue;
      let realHl=false;
      for(let hi=0;hi<headLights.length;hi++){
        const hl=headLights[hi];
        if(hl.intensity>0.01){
          const hdx=hl.position.x-c.g.position.x, hdz=hl.position.z-c.g.position.z;
            if(hdx*hdx+hdz*hdz<9){ realHl=true; break; }
        }
      }
      if(realHl) continue;
      const s=tileVirtGet();
      const ry=c.g.rotation.y, hl2=c.L*0.5-0.15;
      const fx=Math.cos(ry), fz=-Math.sin(ry);
      s.isPointLight=false; s.isSpotLight=true;
      s.position.set(c.g.position.x+fx*hl2,0.82,c.g.position.z+fz*hl2);
      s.color=TILE_HEAD_COL;
      s.intensity=glE*3.3; s.distance=34; s.decay=1.4; s.angle=0.5; s.penumbra=0.55;
      s.tgtV.set(c.g.position.x+fx*(hl2+26),0.15,c.g.position.z+fz*(hl2+26));
      TILE.lights.push(s);
    } else {
      if(kind===0&&glE<=0.1) continue;
      const s=tileVirtGet();
      s.isPointLight=true; s.isSpotLight=false;
      s.position.set(it[2],it[3],it[4]);
      { const h=window.__HERO; s.__hero=(kind===0&&h&&h.userData.on&&h.intensity>0.01&&it[2]===h.userData.lx&&it[4]===h.userData.lz)?1:0; }   // ФБ120: это виртуальный дубль героя-фонаря — его вклад в композите умножается на тень героя
      s.angle=0; s.penumbra=0;
      if(kind===0){ s.color=TILE_LAMP_COL; s.intensity=glE*1.4; s.distance=16; s.decay=1.9; }
      else if(kind===2){ s.color=TILE_OFF_COL; s.intensity=TILE_OFF_INT*(glE>0.5?0.65:1.0); s.distance=22; s.decay=1.3; }   // ФБ102: ночь тише дня
      else { s.color=TILE_OFF_COL; s.intensity=TILE_HOSP_INT*(glE>0.5?0.65:1.0); s.distance=18; s.decay=1.3; }   // ФБ109-4
      TILE.lights.push(s);
    }
  }
}
// ФБ109-4: больница — тот же приём, что офис (ФБ99-4): зал 273..299 × 169..185 (высота 7.2, js/04
// buildHospital), сетка 3×2 point-источников под потолком. Стабильны день+ночь, ночь тише дня
// (гейт glE — как у офиса, ФБ102). Потолочные планки — js/04 (officeLightMat).
const TILE_HOSP_X=[279.5,286,292.5], TILE_HOSP_Z=[173,181];
const TILE_HOSP_INT=0.6;   // офисная 0.45 висит в 2.4 м над полом (att 0.86); тут 6.4 м (att 0.57) — та же освещённость пола
function tileCull(){
  const tx=TILE.tx, ty=TILE.ty, MAXL=TILE.MAXL;
  TILE.tileCnt.fill(0);
  if(_tileMax78.length!==tx*ty) _tileMax78=new Uint16Array(tx*ty);
  _tileMax78.fill(0);
  for(let i=0;i<TILE.tileArr.length;i+=4){ TILE.tileArr[i]=255; TILE.tileArr[i+3]=0; }
  // ФБ78-8b: мировые направления тайл-лучей (кэш по размеру) — точка луча на глубине источника
  // даёт геометричный приоритет слотов: gd = |cam + dir*zv - L|, устойчив к повороту камеры.
  if(!_rayDirs78.a||_rayDirs78.tx!==tx||_rayDirs78.ty!==ty){ _rayDirs78.a=new Float32Array(tx*ty*3); _rayDirs78.tx=tx; _rayDirs78.ty=ty; }
  const _rd=_rayDirs78.a;
  const fr78=camera.fov*Math.PI/360, fx78=Math.tan(fr78)*camera.aspect, fy78=Math.tan(fr78);
  const e78=camera.matrixWorld.elements, iw78=1/TILE.w, ih78=1/TILE.h;
  for(let yy78=0;yy78<ty;yy78++) for(let xx78=0;xx78<tx;xx78++){
    const nx78=(((xx78+0.5)*TILE.TS*iw78)*2-1)*fx78, ny78=(1-((yy78+0.5)*TILE.TS*ih78)*2)*fy78;
    let dx78=e78[0]*nx78+e78[4]*ny78-e78[8], dy78=e78[1]*nx78+e78[5]*ny78-e78[9], dz78=e78[2]*nx78+e78[6]*ny78-e78[10];
    const il78=1/Math.sqrt(dx78*dx78+dy78*dy78+dz78*dz78);
    const o378=(yy78*tx+xx78)*3; _rd[o378]=dx78*il78; _rd[o378+1]=dy78*il78; _rd[o378+2]=dz78*il78;
  }
  const n=TILE.lights.length;
  for(let li=0; li<n; li++){
    const L=TILE.lights[li];   // ФБ78-8d: L обязателен — 8b/8c читают L.__vz/L.__wx (ReferenceError убивал frame-цикл)
    const r=L.__rect;   // ФБ-r1-1: rect посчитан tileRect в tileCollect этого же кадра; камера и позиции источников между tileCollect и tileCull не меняются
    if(!r) continue;
    const zv78=-(L.__vz||0), vx78=camera.position.x-L.__wx, vy78=camera.position.y-L.__wy, vz78=camera.position.z-L.__wz;   // ФБ78-8b
    for(let yy=r[1]; yy<=r[3]; yy++) for(let xx=r[0]; xx<=r[2]; xx++){
      const c=TILE.tileCnt[yy*tx+xx];
      const o378=(yy*tx+xx)*3, pdx=_rd[o378]*zv78+vx78, pdy=_rd[o378+1]*zv78+vy78, pdz=_rd[o378+2]*zv78+vz78;
      const gd78=Math.min(255,(Math.sqrt(pdx*pdx+pdy*pdy+pdz*pdz)*2)|0);   // ФБ78-8b: |dir*zv-(L-cam)|, шаг 0.5 м
      if(c<MAXL){   // ФБ54s: слот = строка 2D-списка (до MAXL источников на тайл)
        const o=((yy*MAXL+c)*tx+xx)*4;
        TILE.tileArr[o]=li; TILE.tileArr[o+1]=gd78; TILE.tileArr[o+3]=1; TILE.tileCnt[yy*tx+xx]=c+1;
        if(gd78>_tileMax78[yy*tx+xx]) _tileMax78[yy*tx+xx]=gd78;
      } else {
        // ФБ78-8/8c: тайл полон — вытесняем слот с МАКСИМАЛЬНЫМ gd (расстояние луч-источник в его
        // глубине), если новый ближе: в тайле остаются геометрично ближайшие к его лучам источники,
        // набор устойчив к повороту (старая логика сортировала по камере — 63% записей срезано,
        // 56/64 ламп теряли все тайлы). g-канал слота хранит квантованное расстояние; кэш max-gd
        // отклоняет скан, если новому вытесняться нечем.
        const ti78=yy*tx+xx;
        if(gd78<_tileMax78[ti78]){
          let best78=-1, bg78=-1;
          for(let k78=0;k78<MAXL;k78++){
            const o=((yy*MAXL+k78)*tx+xx)*4; const g=TILE.tileArr[o+1];
            if(g>bg78){ bg78=g; best78=o; }
          }
          if(gd78<bg78){
            TILE.tileArr[best78]=li; TILE.tileArr[best78+1]=gd78;
            if(bg78>=_tileMax78[ti78]){
              let m278=0;
              for(let k78=0;k78<MAXL;k78++){ const o=((yy*MAXL+k78)*tx+xx)*4; if(TILE.tileArr[o+1]>m278) m278=TILE.tileArr[o+1]; }
              _tileMax78[ti78]=m278;
            }
          }
        }
      }
    }
  }
  TILE.tiles.needsUpdate=true;
}
// --- композит-пасс (fullscreen-треугольник) ---
function tileBuildComp(){
  const uni={
    tAlbedo:{value:null}, tNrm:{value:null}, tDepth:{value:null}, tTiles:{value:null},
    uTilesDim:{value:new THREE.Vector2(1,1)}, uTilePx:{value:TILE.TS}, uRes:{value:new THREE.Vector2(1,1)},
    uTanHalf:{value:new THREE.Vector2(1,1)},
    uNear:{value:0.1}, uFar:{value:1000},
    uSunDirV:{value:new THREE.Vector3(0,1,0)}, uSunCol:{value:new THREE.Color(1,1,1)}, uSunI:{value:0},
    uMoonDirV:{value:new THREE.Vector3(0,1,0)}, uMoonCol:{value:new THREE.Color(0,0,0)}, uMoonI:{value:0},
    uHemiSky:{value:new THREE.Color(0,0,0)}, uHemiGnd:{value:new THREE.Color(0,0,0)}, uHemiI:{value:0}, uHemiDirV:{value:new THREE.Vector3(0,1,0)},
    uFogCol:{value:new THREE.Color(0,0,0)}, uFogD:{value:0.0022},
    uLVPos:{value:Array.from({length:TILE.NL},()=>new THREE.Vector3())},
    uLVDir:{value:Array.from({length:TILE.NL},()=>new THREE.Vector3(0,0,-1))},
    uLVCol:{value:Array.from({length:TILE.NL},()=>new THREE.Color())},
    uLVPar:{value:Array.from({length:TILE.NL},()=>new THREE.Vector4(20,0,0.9,0.5))}, // dist, intensity, cosInner, cosOuter
    uLVType:{value:new Float32Array(TILE.NL)},
    uLVDecay:{value:new Float32Array(TILE.NL)},
    uLN:{value:0},
    tEnv:{value:null},   // ФБ63: куб carEnv (день/ночь переключает JS в tileFrame)
    uWet:{value:0},   // FB85: AIRF.wet — мокрый sheen композита
    tEnvW:{value:cityEnv},   // FB85c: чистый sky-куб города (без неоновых пятен carEnv) для мокрого sheen
    uEnvWI:{value:0.3},   // FB85c: интенсивность env-члена specW (день/ночь как у forward-дорог)
    uEnvS:{value:1.0},   // ФБ95-1: вес env-члена specS — паритет с forward envMapIntensity (синк в tileFrame)
    tRefl:{value:null},   // FB87: reflection-probe куб (16_refl)
    uReflK:{value:0},   // FB87: вес probe в env-члене specW
    uSSAO:{value:0}, uSSAOI:{value:0.5},   // ФБ97: SSAO из G-buffer (ULTRA.ssao)
    uShafts:{value:0}, uShaftI:{value:1.0}, uSunVis:{value:0}, uMoonVis:{value:0},   // ФБ97: shafts (ULTRA.shafts)
    uSunSS:{value:new THREE.Vector2()}, uMoonSS:{value:new THREE.Vector2()},   // ФБ97: экранная позиция светила (uv)
    uShadowMap:{value:null}, uShadowMat:{value:new THREE.Matrix4()}, uCamWorld:{value:new THREE.Matrix4()},
    uShadowTexel:{value:new THREE.Vector2(1/2048,1/2048)}, uShadowBias:{value:0}, uShadowNB:{value:0},
    uShadowOn:{value:0},
    uHeroIdx:{value:-1}, uHeroOn:{value:0}, uHeroMap:{value:null}, uHeroMat:{value:new THREE.Matrix4()}, uHeroTexel:{value:new THREE.Vector2(1/1024,1/1024)}, uHeroNB:{value:0}   // ФБ120: тень героя-фонаря
  };
  const frag=`
    precision highp float;
    #include <packing>
    uniform sampler2D tAlbedo, tNrm, tDepth, tTiles;
    uniform samplerCube tEnv;   // ФБ63: куб carEnv — env-член спекуляра вместо лобов
    uniform float uWet;   // FB85: мокрый sheen (AIRF.wet)
    uniform samplerCube tEnvW;   // FB85c: cityEnv (чистый sky) — env-член мокрого sheen
    uniform float uEnvWI;   // FB85c: его интенсивность (день/ночь)
    uniform float uEnvS;   // ФБ95-1: вес env-члена specS (день/ночь как forward envMapIntensity)
    uniform samplerCube tRefl;   // FB87: reflection-probe реальной сцены (16_refl)
    uniform float uReflK;   // FB87: вес probe (0 = чистый cityEnv, как до ФБ87)
    uniform float uSSAO, uSSAOI;   // ФБ97: SSAO из G-buffer
    uniform float uShafts, uShaftI, uSunVis, uMoonVis; uniform vec2 uSunSS, uMoonSS;   // ФБ97: shafts
    uniform vec2 uTilesDim, uRes, uTanHalf; uniform float uTilePx, uNear, uFar;
    uniform vec3 uSunDirV, uSunCol, uMoonDirV, uMoonCol, uHemiSky, uHemiGnd, uFogCol, uHemiDirV;
    uniform float uSunI, uMoonI, uHemiI, uFogD;
    uniform vec3 uLVPos[${TILE.NL}]; uniform vec3 uLVDir[${TILE.NL}]; uniform vec3 uLVCol[${TILE.NL}];
    uniform vec4 uLVPar[${TILE.NL}]; uniform float uLVType[${TILE.NL}]; uniform float uLVDecay[${TILE.NL}];
    uniform int uLN;
    uniform sampler2D uShadowMap; uniform mat4 uShadowMat, uCamWorld; uniform vec2 uShadowTexel;
    uniform float uShadowBias, uShadowNB, uShadowOn;
    uniform int uHeroIdx; uniform float uHeroOn; uniform sampler2D uHeroMap; uniform mat4 uHeroMat; uniform vec2 uHeroTexel; uniform float uHeroNB;   // ФБ120
    varying vec2 vUv;
    float linZ(float d){ float z=d*2.0-1.0; return (2.0*uNear*uFar)/(uFar+uNear-z*(uFar-uNear)); }
    // ФБ120: тень героя-фонаря (ближайший к игроку уличный фонарь; SpotLight с castShadow — js/14 HERO).
    // Карта — та же упаковка RGBA-глубины, что у солнца; 4 тапа = мягкая кромка. Вне конуса героя тени нет.
    float heroShadow(vec3 wp, vec3 wn){
      vec4 sc=uHeroMat*vec4(wp+wn*uHeroNB,1.0); sc/=sc.w;
      if(sc.x<=0.0||sc.x>=1.0||sc.y<=0.0||sc.y>=1.0||sc.z>=1.0) return 1.0;
      float z=sc.z-0.0018; vec2 te=uHeroTexel;
      float s=(unpackRGBAToDepth(texture2D(uHeroMap,sc.xy+vec2(-te.x,-te.y)))>=z?1.0:0.0);
      s+=(unpackRGBAToDepth(texture2D(uHeroMap,sc.xy+vec2( te.x,-te.y)))>=z?1.0:0.0);
      s+=(unpackRGBAToDepth(texture2D(uHeroMap,sc.xy+vec2(-te.x, te.y)))>=z?1.0:0.0);
      s+=(unpackRGBAToDepth(texture2D(uHeroMap,sc.xy+vec2( te.x, te.y)))>=z?1.0:0.0);
      return s*0.25;
    }
    void main(){
      vec4 alb=texture2D(tAlbedo, vUv);
      float vz=linZ(texture2D(tDepth, vUv).x);
      // фон (небо из пасс A) — как есть, без освещения и тумана
      // ФБ54h: небо (skyMat — ShaderMaterial без encoding-чанка) приехало в RT в том же виде,
      // в котором форвард пишет его на экран: ре-кодировать нельзя (sRGB поверх sRGB = белесость);
      // lit/unlit-Basic из пасс A дают LINEAR (ФБ54f) и кодируются ниже ОДИН раз
      // ФБ78-5: мягкий силуэт небо/геометрия — глубина RTn не MSAA, жёсткий флип ветки давал
      // ступеньки на крышах/горизонте (форвард держит небо в MSAA rtA). 4 подтапа глубины
      // полутекселем = доля неба в пикселе; частичный пиксель в конце смешивает небо-альбедо
      // (RTa MSAA уже несёт смешанный цвет) с освещённой геометрией.
      vec2 _px78=0.5/uRes;
      // ФБ78-10: тапы силуэта по ЛИНЕЙНОЙ глубине — сырой буфер (near 0.5/far 1000) достигает
      // 0.999 уже на ~370 м: с высоты вся земля за 370 м считалась небом и красилась сырым
      // альбедо («пустыня/лес/крыши почти как днём», фидбек джетпака). Порог как в главном
      // тесте — uFar*0.999; настоящий силуэт небо/крыша сохранён.
      float skyS=(linZ(texture2D(tDepth,vUv+vec2(-_px78.x,-_px78.y)).x)>=uFar*0.999?1.0:0.0)
                +(linZ(texture2D(tDepth,vUv+vec2( _px78.x,-_px78.y)).x)>=uFar*0.999?1.0:0.0)
                +(linZ(texture2D(tDepth,vUv+vec2(-_px78.x, _px78.y)).x)>=uFar*0.999?1.0:0.0)
                +(linZ(texture2D(tDepth,vUv+vec2( _px78.x, _px78.y)).x)>=uFar*0.999?1.0:0.0);
      skyS*=0.25;
      if(vz>=uFar*0.999 && skyS>=0.999){ gl_FragColor=vec4(alb.rgb,1.0); return; }
      vec4 tnN=texture2D(tNrm, vUv);
      vec3 N=normalize(tnN.xyz*2.0-1.0);
      float ntW=tnN.w;   // ФБ90: alpha RTn = флаг toneMapped:false (пасс B пишет uNoTM) + ФБ98-3 вторая полоса fog:false
      // ФБ109-5: alpha RTn = ЦЕЛАЯ часть — флаги (1 noTM + 2 fogOff + 4 noTEnc + 8 carEnv-семейство),
      // ДРОБНАЯ — (1-metalness) материала; все декоды флагов — от целой части (дробь <= 250/256,
      // 8-бит WebGL1 и half-float хранят её без переползания в следующий флаг).
      float flW=floor(ntW+0.004);
      float carE=step(7.5,flW);
      float dmW=clamp((ntW-flW)*1.024,0.0,1.0);
      float noTM=step(0.5,mod(flW,2.0))*step(mod(flW,2.0),1.5);   // ФБ105-1: mod — 4-я полоса noTEnc не ломает 1-ю
      float noTEnc=step(3.5,mod(flW,8.0));   // ФБ105-1: 4-я полоса — toneMapped:false пиксель С ЭНКОДОМ (крест/постеры): выход = сырой linear, прошедший sRGB-энкод, без тонмапа (паритет с форвардом)
      float fogOff=step(1.5,mod(flW,4.0));   // ФБ98-3: сырой неон (fog:false) НЕ туманится в композите — как в форварде
      vec3 base=alb.rgb;
      // позиция пикселя в view-space (луч из камеры) — ФБ54d: поднята до теней (тени используют dv)
      vec3 dv=vec3((vUv.x*2.0-1.0)*uTanHalf.x*vz, (vUv.y*2.0-1.0)*uTanHalf.y*vz, -vz);
      // ФБ54r: направление hemi и форма mix*I подтверждены по r128 (getHemisphereLightIrradiance);
      // множитель PI из этой строки убран ФБ58 (см. комментарий ниже) — PI сокращается в legacy-режиме.
      // Направление hemi = normalize(hemi.position) в view-space (r128 WebGLLights), не N.y.
      // ФБ58: множитель PI УБРАН — в r128 legacy иррадианс hemi (*PI в getHemisphereLightIrradiance)
      // сокращается с RECIPROCAL_PI BRDF_Diffuse_Lambert; итог = mix*I*albedo, глобального /PI больше нет
      vec3 acc=mix(uHemiGnd,uHemiSky,dot(N,uHemiDirV)*0.5+0.5)*uHemiI;
      // ФБ54d: тень солнца в композите — карта теней форварда (sun.shadow.map), PCF 4 тэпа;
      // normalBias смещает точку вдоль мир-нормали до shadow-матрицы; sc/=w (matrix=bias0.5*P*V)
      float sunSh=1.0;
      if(uSunI>0.0 && uShadowOn>0.5){
        vec3 wp=(uCamWorld*vec4(dv,1.0)).xyz;
        vec3 wn=normalize(mat3(uCamWorld)*N);
        wp+=wn*uShadowNB;
        vec4 sc=uShadowMat*vec4(wp,1.0);
        sc/=sc.w;
        sc.z+=uShadowBias;
        if(sc.x<0.0||sc.x>1.0||sc.y<0.0||sc.y>1.0||sc.z>1.0){ sunSh=1.0; }
        else {
          vec2 te=uShadowTexel;
          // ФБ66: PCF 3x3 (было 4 диагональных тапа) — «тени пикселеватые очень»: 2048 на ±95 м
          // = 9.3 см/тексел, рваные ступени; 9 тапов с центром дают мягкую кромку, как PCFSoft
          // форварда на той же карте (4096 НЕ берём: 64 МБ depth-пэка = пейджинг на iGPU, урок ФБ65)
          float sh=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2(-te.x,-te.y)))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2( 0.0,-te.y)))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2( te.x,-te.y)))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2(-te.x, 0.0)))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy             ))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2( te.x, 0.0)))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2(-te.x, te.y)))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2( 0.0, te.y)))?1.0:0.0);
          sh+=(sc.z<=unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2( te.x, te.y)))?1.0:0.0);
          sunSh=sh/9.0;
        }
      }
      if(uSunI>0.0) acc+=uSunCol*uSunI*sunSh*max(dot(N,uSunDirV),0.0);
      if(uMoonI>0.0) acc+=uMoonCol*uMoonI*max(dot(N,uMoonDirV),0.0);
      // ФБ120: мировая позиция/нормаль для тени героя; пока герой не светит, ветка ничего не стоит
      vec3 wpH=vec3(0.0), wnH=vec3(0.0,0.0,1.0);
      if(uHeroOn>0.5){ wpH=(uCamWorld*vec4(dv,1.0)).xyz; wnH=normalize(mat3(uCamWorld)*N); }
      // по-тайловый цикл по списку тайла
      vec2 tile=vec2(floor(gl_FragCoord.x/uTilePx), floor((uRes.y-gl_FragCoord.y)/uTilePx));
      // ФБ54s: 2D список слотов — слот k тайла (x,y) лежит в строке y*MAXL+k; a=занят, r=индекс
      for(int k=0;k<${TILE.MAXL};k++){
        vec4 tl=floor(texture2D(tTiles,(vec2(tile.x, tile.y*${TILE.MAXL}.0+float(k))+0.5)/uTilesDim)*255.0+0.5);
        if(tl.a<0.5) break;
        int li=int(tl.r+0.5);
        if(li>=uLN) continue;
        vec3 Lv=uLVPos[li]-dv;
        float dist=length(Lv); vec3 L=Lv/dist;
        float att=clamp(1.0-dist/uLVPar[li].x,0.0,1.0);   // ФБ54c: не квадрат; ФБ54d: decay-экспонента источника (фонари 1.9)
        att=pow(att,max(uLVDecay[li],0.0));
        if(uLVType[li]>0.5) att*=smoothstep(uLVPar[li].z,uLVPar[li].w,dot(normalize(dv-uLVPos[li]),uLVDir[li]));   // ФБ54n: края конуса в порядке three.js (cosOuter<cosInner); было w,z — маска инвертирована (1 везде, кроме ядра луча)
        float hs=1.0;   // ФБ120: вкладу виртуального дубля героя-фонаря — тень из карты героя
        if(uHeroOn>0.5&&li==uHeroIdx) hs=heroShadow(wpH,wnH);
        acc+=uLVCol[li]*uLVPar[li].y*att*max(dot(N,L),0.0)*hs;
      }
      // ФБ61: спекуляр/env-аппроксимация для glossy (gloss из alpha пасс A): Fresnel + hemi-градиент
      // по отражёжному вектору + блики солнца/луны + по-тайловый блик от источников. Матовое (gloss=0)
      // не платит ничего; gate (самосвеч/unlit) спекуляра не получает.
      vec3 specS=vec3(0.0);
      // ФБ78-5: гейт эмиссии Smoothstep вместо жёсткого step — MSAA-разрешённая альфа на краю
      // самосвечения = дробное покрытие, step ронял её до 0/1 и края окон/неона шли ступеньками
      // (профиль яркости 29->229 за 1 px и на релизе, и локально). Стенка a<=0.25 (чистый gloss
      // с ФБ61) по-прежнему gate=0; эмиссия a>=1 -> 1; краевые пиксели -> дробный passthrough.
      float gateS=smoothstep(0.4,0.5,alb.a);   // FB85: полоса gate [0.5,0.62)/[0.75,0.87), краевой MSAA smoothstep 0.4-0.5
      float wetS=(alb.a<0.5)?step(0.25,alb.a):step(0.75,alb.a);   // FB85: wet-флаг из alpha
      // ФБ95-7: вода отражает ВСЕГДА (фидбек «бассейн жоры отражает нормально только когда идёт дождь.
      // Но бассейн и так вода»): насыщенный синий (0x2f6d9e) + wet-флаг (TILE_WET) = водная гладь;
      // мокрый асфальт/мощение серые (b-1.5r<0), синей машине wet-бита нет. wK подменяет uWet в
      // множителях specW: сухая вода бликует зеркалом так же, как в дождь (паритет «дождь-вида»).
      float wMask=step(0.08, alb.b-alb.r*1.5)*wetS;
      float wK=max(uWet, wMask);
      float glossS=clamp((alb.a-wetS*0.25-gateS*0.5)/0.12,0.0,1.0)*(1.0-gateS);   // FB85: вес 0.12; самосвеч (gate=1) gloss не получает, как до ФБ85
      if(gateS<0.5 && glossS>0.001 && wetS<0.5){   // ФБ105b: wet-флаг гасит specS — у лужи (metalness 1) gloss-полоса ~0.98 тащила сюда env-куб МАШИН carEnv (яркая полоса неба/случайные неоновые блобы) ПОВЕРХ specW с cityEnv/probe = «мутная лужа»; мокрая поверхность отражает ГОРОД через specW (паритет с forward, где у лужи один envMap cityEnv/probe); кузова/стёкла не в TILE_WET — wetS=0, не тронуты
        vec3 Rf=reflect(normalize(dv), N);
        float ndv=max(dot(N, -normalize(dv)), 0.0);
        vec3 f0=mix(vec3(0.04), base, mix(glossS,1.0-dmW,1.0-carE));   // ФБ109-5: не-кузова — F0 по metalness (как forward), кузова — как было
        vec3 fr=f0+(vec3(1.0)-f0)*pow(vec3(1.0-ndv), vec3(5.0));
        // ФБ63: вместо процедурных лобов — НАСТОЯЩИЙ куб carEnv (тот же, что у forward-материалов):
        // лобы ФБ62 (ночной земля-лоб 0.30 против кубовой 0.003) светили кузов в тёмном закрытом
        // боксе — «купе светится без света». Выборка как в r128 envmap_physical: мир-пространство
        // (view-space Rf -> world через uCamWorld), flip X на -1 (конструкторный CubeTexture
        // _needsFlipEnvMap=true); ночной куб тёмный с локальными неоновыми пятнами, дневной —
        // светлая полоса неба по панелям = форма, как в forward. envMapIntensity (0.6-1.3) свёрнут
        // в 1.25; MIP-блюр roughness forward пропущен (implicit lod композита чуть резче — в сторону GGX).
        vec3 Rw=normalize(mat3(uCamWorld)*Rf);
        vec3 envS;
        if(carE>0.5) envS=textureCube(tEnv, vec3(-Rw.x, Rw.yz)).rgb;
        else {
          // ФБ109-5: не-кузова — куб НЕБА (cityEnv день/ночь; flip X — конвенция ручного куба) с
          // примесью probe-куба реальной сцены по уровню отражений (вес uReflK). Прежде сюда шёл
          // carEnv — краска машин: день давал ровную светлую полосу, ночь — случайные неоновые пятна
          // (на стеклянных фасадах/хроме — «отражения не того»). Дорогая выборка probe — только
          // реально глянцевым (gloss > 0.08): у прочих член и так < 8 %.
          envS=textureCube(tEnvW, vec3(-Rw.x, Rw.yz)).rgb;
          // ФБ109-5b: probe — только у земли (как ФБ88 для мокрого sheen): куб снят из-под земли, для
          // вертикальных стен выше ~8 м он врёт высотой отражённого города; верхние этажи — куб неба.
          if(uReflK>0.0 && glossS>0.08){ float wY5=uCamWorld[3].y+(mat3(uCamWorld)*dv).y; float k5=uReflK*(1.0-smoothstep(8.0,24.0,wY5));
            if(k5>0.001){ vec3 rcW=textureCube(tRefl, Rw).rgb; float rlW=dot(rcW,vec3(0.299,0.587,0.114)); rcW=min(mix(vec3(rlW),rcW,0.72),vec3(3.0)); envS=mix(envS,rcW,k5); } }
        }
        specS=envS*fr*glossS*uEnvS;   // ФБ95-1: было константой 1.25 — в 3-6x сильнее forward envMapIntensity ((0.22+day*0.62)*envI, 14_main:213): дневной витраж СТО/офиса белым зеркалом, ночью блобы carEnvNight на стёклах («отражают черт знает что»)
        specS+=uSunCol*uSunI*sunSh*pow(max(dot(Rf,uSunDirV),0.0),48.0)*fr*glossS*1.5;
        specS+=uMoonCol*uMoonI*pow(max(dot(Rf,uMoonDirV),0.0),64.0)*fr*glossS*1.5;
        for(int k2=0;k2<${TILE.MAXL};k2++){
          vec4 tl2=floor(texture2D(tTiles,(vec2(tile.x, tile.y*${TILE.MAXL}.0+float(k2))+0.5)/uTilesDim)*255.0+0.5);
          if(tl2.a<0.5) break;
          int li2=int(tl2.r+0.5);
          if(li2>=uLN) continue;
          vec3 Lv2=uLVPos[li2]-dv; float dist2=length(Lv2); vec3 L2=Lv2/dist2;
          float att2=clamp(1.0-dist2/uLVPar[li2].x,0.0,1.0);
          att2=pow(att2,max(uLVDecay[li2],0.0));
          if(uLVType[li2]>0.5) att2*=smoothstep(uLVPar[li2].z,uLVPar[li2].w,dot(normalize(dv-uLVPos[li2]),uLVDir[li2]));
          specS+=uLVCol[li2]*uLVPar[li2].y*att2*pow(max(dot(Rf,L2),0.0),mix(12.0,80.0,glossS))*fr*glossS*2.2;   // ФБ62: пик GGX forward острее pow-блика
        }
      }
      // FB85: мокрый sheen смачиваемых диэлектриков (wet-флаг alpha × AIRF.wet): СУХОЙ (uWet=0) не платит ничего —
      // сухой tile-рендер идентичен допатчному. В ливень: env-куб-блеск (tEnv, как у спекуляра ФБ63) +
      // блики солнца/луны + по-тайловый блик (резкость по uWet — мокрый roughness ~0.28 = острый пик).
      // FB85-TUNE: фидбек юзера — «слишком глянец + отражает весь неон под любым углом»: веса
      // снижены (env-блобы куба неона были видны ВСЕГДЕ), по-тайловый лоб сужен (полоса под
      // источником, а не блоб от каждого неона); цель — паритет с forward-мокрым асфальтом.
      vec3 specW=vec3(0.0);
      if(wetS>0.5 && gateS<0.5 && wK>0.01){   // ФБ95-7: гейт по wK (вода сухая тоже)
        vec3 RfW=reflect(normalize(dv), N);
        float ndvW=max(dot(N, -normalize(dv)), 0.0);
        vec3 frW=vec3(0.04)+(vec3(0.96))*pow(vec3(1.0-ndvW), vec3(5.0));
        vec3 RwW=normalize(mat3(uCamWorld)*RfW);
        // FB85c: env-член мокрого sheen = cityEnv (чистый sky-куб, как у forward roadMat/walkMat):
        // carEnvNight несёт 12 СЛУЧАЙНЫХ неоновых пятен на грань (03_cars:32-41) — они не
        // соответствуют реальным вывескам города (блобы «из ниоткуда» у клуба GOLD DUST).
        vec3 envW=textureCube(tEnvW, vec3(-RwW.x, RwW.yz)).rgb;
        // ФБ88: probe-куб стоит у зеркальной точки КАМЕРЫ у земли — планарное зеркало
        // честно только около земли. Для возвышенностей (кровли 30+ м, терраса офиса
        // 32.7 м) параллакс врал («крыша отражает мир, но очень странно»): probe плавно
        // уводится в cityEnv по МИРОВОЙ высоте пикселя — дорога/тротуар retain probe,
        // крыши получают sky-блик, как и forward (у roofMat envMap нет вовсе).
        // ФБ93-38: cameraPosition ВСЕГДА НОЛЬ — композит рендерится камерой TILE.compCam
        // (OrthographicCamera в начале координат, её никто не двигает), а r128 ставит
        // cameraPosition из мировой позиции КАМЕРЫ РЕНДЕРА. Мировая высота пикселя =
        // перенос камеры (uCamWorld[3].y) + повёрнутый луч: фейд probe-отражений по
        // высоте работал от y=0 — крыши/наклон камеры отражали неверно (аудит-38).
        float wY=uCamWorld[3].y+(mat3(uCamWorld)*dv).y;
        vec3 rc97=textureCube(tRefl, RwW).rgb;   // ФБ98-4: probe-куб хранит LINEAR HDR (клоны toneMapped=false) — неон в отражениях был насыщеннее главной сцены, где его гасит ACES
        float rl97=dot(rc97,vec3(0.299,0.587,0.114));
        rc97=mix(vec3(rl97),rc97,0.72);   // десатурация к приемлемому уровню
        rc97=min(rc97,vec3(3.0));   // кламп HDR-пиков
        if(uReflK>0.0) envW=mix(envW, rc97, uReflK*(1.0-smoothstep(6.0,18.0,wY)));
        envW*=step(0.5,abs(N.y));   // FB87e: wet-env sheen только вверх лицом — вертикальные стены не зеркало города (фидбек «отражают даже стены»)   // FB87: probe реальной сцены вместо чистого неба ФБ87d: probe-куб БЕЗ flip — X-flip был конвенцией ручного куба cityEnv, WebGLCubeRenderTarget семплится напрямую (A/B fb87d_*: с flip отражения зеркалились)
        specW=envW*frW*wK*uEnvWI;   // ФБ95-7: wK вместо uWet (вода всегда)
        specW+=uSunCol*uSunI*sunSh*pow(max(dot(RfW,uSunDirV),0.0),40.0)*frW*wK*0.55;   // FB85-TUNE: 1.2 -> 0.55; ФБ95-7: wK
        specW+=uMoonCol*uMoonI*pow(max(dot(RfW,uMoonDirV),0.0),56.0)*frW*wK*0.55;   // FB85-TUNE: 1.2 -> 0.55; ФБ95-7: wK
        for(int k3=0;k3<${TILE.MAXL};k3++){
          vec4 tl3=floor(texture2D(tTiles,(vec2(tile.x, tile.y*${TILE.MAXL}.0+float(k3))+0.5)/uTilesDim)*255.0+0.5);
          if(tl3.a<0.5) break;
          int li3=int(tl3.r+0.5);
          if(li3>=uLN) continue;
          vec3 Lv3=uLVPos[li3]-dv; float dist3=length(Lv3); vec3 L3=Lv3/dist3;
          float att3=clamp(1.0-dist3/uLVPar[li3].x,0.0,1.0);
          att3=pow(att3,max(uLVDecay[li3],0.0));
          if(uLVType[li3]>0.5) att3*=smoothstep(uLVPar[li3].z,uLVPar[li3].w,dot(normalize(dv-uLVPos[li3]),uLVDir[li3]));
          specW+=uLVCol[li3]*uLVPar[li3].y*att3*pow(max(dot(RfW,L3),0.0),mix(28.0,120.0,wK))*frW*wK*0.75;   // FB85-TUNE: 1.8 -> 0.75, лоб mix(10,45) -> mix(28,120)
        }
      }
      // ФБ54f: alpha = маска самосвеч/unlit: col = base*acc + base*(1-acc)*a (самосвеч поверх света)
      // ФБ58: /PI УБРАН (ошибка ФБ54p — она видела только BRDF_Diffuse_Lambert=RECIPROCAL_PI*color,
      // но не строкой выше 'irradiance *= PI' в RE_Direct_*/RE_Indirect_*: в legacy-режиме PI
      // СОКРАЩАЕТСЯ, форвардный diffuse = dotNL*lightColor*albedo БЕЗ деления). Деление делало
      // точечный/солнечный/лунный свет в tile в 3.14x темнее форварда. Замер same-frame: белый
      // лист под фонарём fwd [150,141,126] vs tile [82,77,68]. Passthrough самосвечения (alb.a):
      // при a=1 col=base при любом масштабе accD — эмиссия не тронута.
      vec3 accD=acc;
      // ФБ61b: маска в формуле — ВОССТАНОВЛЕННЫЙ gate (step по alpha), а не сырая alpha:
      // упакованный туда gloss*0.25 тек в аддитивный бленд самосвечения — ночью glossy-кузова
      // получали ~10-17% альбедо passthrough = «само светится» (фидбек купе СТО).
      // ФБ61c: форвардный metal-диффуз = albedo*(1-metalness); композит metalness не знает —
      // глушим полный альбедо множителем (1-gloss*0.75) (gloss=m*(1-r) из alpha; диэлектрик=1)
      vec3 col=base*(accD+(vec3(1.0)-accD)*gateS)*(1.0-glossS*0.75);
      // ФБ109-5: не-кузова — форвардный metal-диффуз albedo*(1-metalness) вместо (1-gloss*0.75)
      // (gloss=m*(1-r): у стекла m 0.55 / r 0.25 давал 0.68 против 0.45 — фасад в 1.5 раза светлее);
      // самосвечение (gate) металлом НЕ глушится — emissive в forward идёт целиком.
      col=mix(col, base*(accD*mix(vec3(dmW),vec3(1.0),gateS)+(vec3(1.0)-accD)*gateS), 1.0-carE);
      // FB87u: паритет с forward: у растительности/почвы (альбедо с сильной желто-зелёной
      // насыщенностью: b << r,g) в forward envMap нет вовсе — композит не должен выдумывать
      // им env-спекуляр (зеркальные striки неба/заборов на газоне в tile при матовом forward).
      float gMask=step(alb.b, alb.r*0.35)*step(alb.b, alb.g*0.55);
      specS*=1.0-gMask; specW*=1.0-gMask;
      col+=specS+specW;   // ФБ61: блик поверх diffuse (не тонмаппится дважды — до чанков ACES); ФБ85: + мокрый sheen
      // ФБ97 SSAO: 8 тапов глубины по спирали вокруг пикселя, view-space (N и dv уже там); горизонт-AO
      // без шума: контактное затемнение в углах/под козырьками/у стен. Гейт — юниформ ULTRA.ssao.
      if(uSSAO>0.5 && vz<uFar*0.99){
        vec2 e97=2.2/uRes;
        float ao97=0.0;
        for(int i=0;i<8;i++){
          float a97=0.785398*float(i)+0.392699;
          vec2 uv2=clamp(vUv+vec2(cos(a97),sin(a97))*e97*(1.0+float(i)*0.5),0.001,0.999);
          float dz=linZ(texture2D(tDepth,uv2).x);
          vec3 dv2=vec3((uv2.x*2.0-1.0)*uTanHalf.x*dz,(uv2.y*2.0-1.0)*uTanHalf.y*dz,-dz);
          vec3 d97=dv2-dv; float dl=length(d97);
          if(dl>0.02 && dl<2.6 && dz<vz-0.03) ao97+=max(0.0,dot(N,d97/dl))*(1.0-dl/2.6);
        }
        col*=1.0-uSSAOI*clamp(ao97*0.16,0.0,1.0);
      }
      // ФБ97 shafts: радиальный smear маски (небо по глубине + яркое альбедо) ОТ экрана светила
      // наружу через пиксель — лучи между зданиями от солнца/луны/неона. 10 тапов, затухание 0.78.
      // Лучевые smear только на небе: на geometry depth-маска даёт треугольные пятна на фасадах.
      if(uShafts>0.5 && (uSunVis>0.5||uMoonVis>0.5) && vz>=uFar*0.999){
        vec2 ss97=mix(uMoonSS,uSunSS,step(0.5,uSunVis));
        vec2 dirv=vUv-ss97; float sl=length(dirv);
        if(sl>0.002){
          float acc97=0.0, w97=1.0;
          for(int i=1;i<=10;i++){
            vec2 uv2=ss97+dirv*(1.0+float(i)*0.14);
            if(uv2.x>=0.0&&uv2.x<=1.0&&uv2.y>=0.0&&uv2.y<=1.0){
              float dz=linZ(texture2D(tDepth,uv2).x);
              float m97=(dz>=uFar*0.999?1.0:0.0);   // ФБ98-5: маска ТОЛЬКО небо — яркое альбедо в радиальном smear давало «копии» окон/вывесок («объекты множатся в глазах»)
              acc97+=w97*min(m97,1.5);
            }
            w97*=0.78;
          }
          vec3 sc97=uSunVis>0.5?uSunCol*uSunI:uMoonCol*uMoonI;
          col+=sc97*acc97*0.03*uShaftI;   // ФБ98-5: интенсивность ниже — shafts должны читаться как лучи, не как свечение копий
        }
      }
      gl_FragColor=vec4(col,1.0);
      vec4 preTM=gl_FragColor;   // ФБ90: снимок ДО ACES — пиксели toneMapped:false его и берут
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(preTM.rgb,LinearTosRGB(vec4(preTM.rgb,1.0)).rgb,noTEnc),noTM);   // ФБ105-1: noTEnc-пиксель (крест/постеры) получает sRGB-энкод БЕЗ тонмапа (форвард-паритет); raw noTM-пиксель (rawColorMat) — сырой linear как прежде; ФБ95-3 микс держит ПОСЛЕ кодирования
      // ФБ54r: туман ПОСЛЕ tonemapping+encoding — порядок чанков r128 meshphysical_frag
      // (... encodings_fragment, fog_fragment ...); раньше туман мешался в LINEAR до
      // кодирования — дальний план уходил в другой тон
      float fg=(1.0-exp(-uFogD*uFogD*vz*vz))*(1.0-fogOff);   // ФБ98-3: fog:false пиксели без тумана (паритет с форвардом; ФБ12-4 неон с смотровой)
      gl_FragColor.rgb=mix(gl_FragColor.rgb,uFogCol,clamp(fg,0.0,1.0));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,alb.rgb,skyS);   // ФБ78-5: частичный силуэт неба (туман на небо не действует)
    }`;
  const mat=new THREE.ShaderMaterial({uniforms:uni, vertexShader:
    'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader:frag,
    depthTest:false, depthWrite:false});
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]),3));
  g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,0, 2,0, 0,2]),2));
  const mesh=new THREE.Mesh(g,mat); mesh.frustumCulled=false;
  TILE.compScene=new THREE.Scene(); TILE.compScene.add(mesh);
  TILE.compCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  TILE.comp=mat;
}
// --- ФБ78-6: FXAA на выходе тайла — пост-сглаживание вместо MSAA (композит 1:1 не имеет
// геометрического сглаживания форварда: у него MSAA-rtA + bloom-свечение, у тайла compRT 1:1;
// пер-пиксельные фиксы ФБ78-5 смягчают только гейт эмиссии и силуэт неба). Классический
// console-FXAA: 5 тапов + 4 корректирующих по направлению наибольшего контраста люмы.
function tileBuildFXAA(){
  TILE.fxScene=new THREE.Scene(); TILE.fxCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const mat=new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:null},uTexel:{value:new THREE.Vector2(1/1920,1/1080)}},
   vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
   fragmentShader:[
    'precision highp float;',
    'uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;',
    'void main(){',
    '  vec3 rgbNW=texture2D(tDiffuse,vUv+uTexel*vec2(-1.0,-1.0)).rgb;',
    '  vec3 rgbNE=texture2D(tDiffuse,vUv+uTexel*vec2( 1.0,-1.0)).rgb;',
    '  vec3 rgbSW=texture2D(tDiffuse,vUv+uTexel*vec2(-1.0, 1.0)).rgb;',
    '  vec3 rgbSE=texture2D(tDiffuse,vUv+uTexel*vec2( 1.0, 1.0)).rgb;',
    '  vec3 rgbM =texture2D(tDiffuse,vUv).rgb;',
    '  vec3 lw=vec3(0.299,0.587,0.114);',
    '  float lNW=dot(rgbNW,lw),lNE=dot(rgbNE,lw),lSW=dot(rgbSW,lw),lSE=dot(rgbSE,lw),lM=dot(rgbM,lw);',
    '  float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE)));',
    '  float lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));',
    '  vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),((lNW+lSW)-(lNE+lSE)));',
    '  float dirReduce=max((lNW+lNE+lSW+lSE)*0.03125,0.0078125);',
    '  float rcp=1.0/(min(abs(dir.x),abs(dir.y))+dirReduce);',
    '  dir=clamp(dir*rcp,-8.0,8.0)*uTexel;',
    '  vec3 rgbA=0.5*(texture2D(tDiffuse,vUv+dir*(1.0/3.0-0.5)).rgb+texture2D(tDiffuse,vUv+dir*(2.0/3.0-0.5)).rgb);',
    '  vec3 rgbB=rgbA*0.5+0.25*(texture2D(tDiffuse,vUv-dir*0.5).rgb+texture2D(tDiffuse,vUv+dir*0.5).rgb);',
    '  float lB=dot(rgbB,lw);',
    '  gl_FragColor=vec4((lB<lMin||lB>lMax)?rgbA:rgbB,1.0);',
    '}'
   ].join('\n'), depthTest:false, depthWrite:false});
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]),3));
  g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,0, 2,0, 0,2]),2));
  const mesh=new THREE.Mesh(g,mat); mesh.frustumCulled=false;
  TILE.fxScene.add(mesh); TILE.fxCam; TILE.fxMat=mat; TILE.fxQuad=mesh;
  // ФБ93-34: аддитивный блиц fxRT на экран для прямого режима (qLevel>=3/WebGL1/gOff —
  // пост-цепи нет, mComp не выполняется; та же семантика c+=tFx, что у mComp в основном пути)
  const bmat=new THREE.ShaderMaterial({uniforms:{tFx:{value:null}},
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    fragmentShader:'uniform sampler2D tFx; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(tFx,vUv).rgb,1.0); }',
    depthTest:false, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending});
  const bg2=new THREE.BufferGeometry();
  bg2.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]),3));
  bg2.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,0, 2,0, 0,2]),2));
  const bm2=new THREE.Mesh(bg2,bmat); bm2.frustumCulled=false;
  TILE.blitScene=new THREE.Scene(); TILE.blitCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  TILE.blitScene.add(bm2); TILE.blitMat=bmat;
}
function tileEnsureFXAA(w,h){
  if(TILE.fxaaRT && TILE.fw===w && TILE.fh===h) return;
  TILE.fw=w; TILE.fh=h;
  if(TILE.fxaaRT) TILE.fxaaRT.dispose();
  TILE.fxaaRT=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:false,stencilBuffer:false});
  TILE.fxaaRT.texture.encoding=THREE.sRGBEncoding;   // ФБ78-6: mComp/comp пишут sRGB в цель (encodings_fragment по encoding цели), FXAA читает raw sRGB и отдаёт на экран как есть
  TILE.fxMat.uniforms.tDiffuse.value=TILE.fxaaRT.texture;   // ФБ78-6: привязка сэмплера (без неё FXAA читает null -> чёрный экран)
  TILE.fxMat.uniforms.uTexel.value.set(1/w,1/h);
}

// --- замена renderFrame при TILE.on ---
// ФБ120: теневой пасс героя. Герой не в сцене — three сам его карту не рисует; зовём штатный
// WebGLShadowMap.render только для него. Место в кадре — ПОСЛЕ проходов G-buffer (глобальный needsUpdate
// рендерера к этому моменту уже потрачен солнцем; autoUpdate подменяем на время вызова) и ДО композита
// (юниформы карты/матрицы снимаются ниже). Частота — через кадр, как у солнца; смена фонаря и самый
// первый вызов (аллокация карты) — сразу. renderObject внутри фильтрует по object.castShadow и слоям
// ГЛАВНОЙ камеры (маска слоёв здесь уже восстановлена). Цель рендера восстанавливает сам shadowMap.render.
let _heroFlip120=0; let _heroLx120=null, _heroLz120=null;
function heroShadowPass(){
  const H=window.__HERO; if(!H) return;
  if(window.NIGHTSHADOW&&!window.NIGHTSHADOW.on) return;   // ФБ122: настройка «ночные тени» ВЫКЛ — карта тени героя не рисуется вовсе (дешевле любого гейта по intensity)
  const fresh=!H.shadow.map||H.userData.lx!==_heroLx120||H.userData.lz!==_heroLz120;
  const active=H.intensity>0.01;
  if(!active&&!fresh) return;
  if(active&&!fresh){ _heroFlip120=(_heroFlip120+1)%3; if(_heroFlip120) return; }   // ФБ120-fix5: раз в 3 кадра, как солнце (shEvery=3 на q0); «через кадр» давал 0.28 мс/кадр на 120-Гц бюджете
  const warm=!H.shadow.map;   // ФБ120-fix2: самый первый вызов (загрузочный tileFrame)
  if(warm){ H.position.set(234,6.2,222); H.target.position.set(234,0,222); }   // ...с реальной точки у Mindbox: depth-программы «без света» (инстансы/карты/alphaTest) компилируются ЗА ЭКРАНОМ ЗАГРУЗКИ, а не в первую ночь
  H.updateMatrixWorld(); H.target.updateMatrixWorld();   // вне сцены — матрицы никто не соберёт за нас
  const keep=renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate=true;
  renderer.compile(window.__warmScene||(window.__warmScene=new THREE.Scene()),camera);   // ФБ120-fix2: renderState нужен лишь как носитель для getProgram (r128 обнуляет его на выходе render() — прямой shadowMap.render вне рендера падал «reading 'state'», поймано johnny v2). ПОЛНАЯ сцена здесь стоила 14.6 мс CPU на вызов (initMaterial по всем объектам, temp/probe_fb120_accept.py); пустая — бесплатна, а depth-программы получают ключ «без света» и компилируются один раз — прогрев в ветке warm ниже
  renderer.shadowMap.render([H],scene,camera);
  renderer.shadowMap.autoUpdate=keep;
  if(warm&&H.userData.on&&H.userData.lx!==undefined){ H.position.set(H.userData.lx,6.2,H.userData.lz); H.target.position.set(H.userData.lx,0,H.userData.lz); }   // позиция настоящего фонаря — сразу, не ждя тика js/14
  _heroLx120=warm?null:H.userData.lx; _heroLz120=warm?null:H.userData.lz;   // после прогревочного кадра следующий — fresh: карта перерисуется с настоящего фонаря
}

function tileFrame(nightK){
  updateWorldPruned(scene,false);   // ФБ68: отсечка скрытых поддеревьев (было scene.updateMatrixWorld — ФБ67);
  // при scene.autoUpdate=false ни один renderer.render не запечёт заново (обход = 23.8% CPU до ФБ67)
  renderer.getSize(_szV2);   // ФБ-r1-2: модульный scratch вместо new Vector2 на кадр
  const pr=renderer.getPixelRatio();
  const w=Math.max(2,Math.floor(_szV2.x*pr)), h=Math.max(2,Math.floor(_szV2.y*pr));
  // ФБ65: кап внутреннего разрешения tile G-buffer — на 2K/4K с масштабированием полный буфер
  // (3840×2160) стоит ~33 МБ за RT (альбедо+нормали+depth+FX ≈ 130-260 МБ СВЕРХУ форварда);
  // на iGPU с общей RAM это пейджинг — «фризы по многу секунд, CPU/GPU не 100%». Композит —
  // в полном разрешении (финальная картинка не мылится); 1080p: sc=1, ничего не меняется
  const _cap=(TILE.nativeCap&&qLevel===0)?3840:(_CAPS[qLevel]||1920), _sc=Math.min(1, _cap/Math.max(w,h));   // ФБ78-7: дискретный GPU q0 — без даунскейла (натив до 4K); iGPU/q>=1 — лестница ФБ65/66 как прежде   // ФБ66: кап адаптивный по ступени качества — на просадке FPS G-buffer и композит дешевеют сами; гистерезис applyQuality редок, перевыделение RT разовое
  const tw=Math.max(2,Math.floor(w*_sc)), th=Math.max(2,Math.floor(h*_sc));
  tileEnsureRT(tw,th);
  tileEnsureFXAA(w,h);   // ФБ78-6: полного разрешения (финал+FXAA на экране)
  TILE.nightK=nightK;                                          // ФБ54s-2: glE форварда — локальная переменная frame(), из js/15 не видна; nightK и есть она (01_core:164)
  camera.updateMatrixWorld();                                   // ФБ54l: куллинг по матрице ТЕКУЩЕГО кадра (раньше — инверс прошлого рендера)
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  if(TILE.carE){ const _cem=(typeof carEnvMats!=='undefined')?carEnvMats:null; for(let i=0;i<TILE.carE.length;i++){ const e=TILE.carE[i]; e[0].value=(_cem&&_cem.indexOf(e[1])>=0)?1:0; } }   // ФБ109-5: флаг carEnv-семейства — по ЧЛЕНСТВУ в carEnvMats каждый кадр
  tileCollect();
  tileCull();
  const cc=renderer.getClearColor(_ccCol);   // ФБ-r1-2: модульная цель; перезаписывается на входе tileFrame каждого кадра, читается ниже — stale нет
  // пасс A: альбедо (uTileMode=1: lit-материалы отдают diffuseColor+emissive)
  TILE.uMode.value=1;   // ФБ59: FX на слое 1 — в пасс A/B не входят, tileHide не нужен
  // ФБ89 п.1: WARMUP перед альбедо-пассом — ПЕРВЫЙ рендер сцены в обычный RTa на этом
  // GL-стекe терял дальнюю геометрию (RTa даль = альбедо неба alpha 255 -> gate=1 ->
  // композит пастфейлил её бледным «листом» поверх силуэтов города; замеры
  // temp/fb89_manualintoRTa + fb89_dblhook, рендеры fb89_kill2_roof_ctrl — лист без
  // прогрева, fb89_kill4_warm_roof/high — чисто). Механизм GL-уровня не идентифицирован
  // (вне инстанса кадра не воспроизводится); предварительный рендер ПУСТОЙ сцены в
  // маленький dummy RT (ноль draw calls, один clear) сбрасывает состояние — листа нет и
  // БЕЗ dup-пасса: прежний dup-рендер пасса A удалён (dup стоил ~4 мс/кадр, temp/fb89_dupcost).
  // Empty warm-up scene must not consume the sun shadow update: the real scene pass below needs it.
  const _shadowAuto=renderer.shadowMap.autoUpdate, _shadowNeeds=renderer.shadowMap.needsUpdate;
  renderer.shadowMap.autoUpdate=false; renderer.shadowMap.needsUpdate=false;
  renderer.setRenderTarget(window.__warmRT||(window.__warmRT=new THREE.WebGLRenderTarget(4,4)));
  renderer.render(window.__warmScene||(window.__warmScene=new THREE.Scene()),camera);
  renderer.shadowMap.autoUpdate=_shadowAuto; renderer.shadowMap.needsUpdate=_shadowNeeds;
  // ФБ93-33: blend-off прозрачных lit-материалов на оба G-buffer пасса (MRT и двухпроходную ветку)
  tileBlendOff();
  if(TILE_G3&&TILE.fboOK){   // ПЕРФ-P4: ОДИН проход сцены — альбедо в attachment0, нормали в attachment1, глубина общая.
    // небо/звёзды/светила остаются видимыми: их depthWrite=false (глубину не пишут), альбедо неба идёт в композит
    tileAuxPatch(); TILE.uMrt.value=1;
    renderer.setRenderTarget(TILE.RTn); renderer.setClearColor(0x000000,1);
    renderer.render(scene,camera);
    TILE.uMrt.value=0; TILE.uMode.value=0;
  } else {
  renderer.setRenderTarget(TILE.RTa); renderer.setClearColor(0x000000,1);
  renderer.render(scene,camera);
  TILE.uMode.value=0;
  // ФБ54l: небо в пассе нормалей скрыто — его глубина = 1.0 (clear), linZ=uFar, и ветка неба
  // композита (vz>=uFar*0.999) срабатывает надёжно; сфера радиуса 950 в пасс B давала глубину
  // ~950 < uFar*0.999=1998 — ночное небо «освещалось» как геометрия
  const skyWas=skyMesh.visible; skyMesh.visible=false;
  const stPts=tileStarsPts(); const stWas=stPts?stPts.visible:false; if(stPts) stPts.visible=false;   // ФБ54s-4: звёзды не пишут глубину в пасс B
  const smWasS=sunSprite.visible, smWasH=sunHalo.visible, smWasMs=moonSprite.visible, smWasMh=moonHalo.visible;   // ФБ-r1-2: 4 примитивных bool вместо массива   // ФБ56b
  sunSprite.visible=false; sunHalo.visible=false; moonSprite.visible=false; moonHalo.visible=false;   // ФБ56b: луна/солнце не пишут глубину в пасс B
  // пасс B: нормали + глубина (тени воpass B не рендерим: override-материал бы их испортил)
  const cs=sun.castShadow; sun.castShadow=false;
  // FB87s: пасс B = НАСТОЯЩИЕ материалы (uN=1: ранний выход нормалью из шейдера материала —
  // пер-пиксельная с normalMap; override=nrmMat давал ЧИСТУЮ геометрию и normalMap пропал):
  // тени в пасс B не рендерим — лайтинг до early-return не доходит, цена не выше override.
  TILE.uN.value=1;
  renderer.setRenderTarget(TILE.RTn); renderer.setClearColor(0x8080ff,1);
  renderer.render(scene,camera);
  TILE.uN.value=0; sun.castShadow=cs; skyMesh.visible=skyWas; if(stPts) stPts.visible=stWas;   // ФБ54s-4
  sunSprite.visible=smWasS; sunHalo.visible=smWasH; moonSprite.visible=smWasMs; moonHalo.visible=smWasMh;   // ФБ56b
  }   // ПЕРФ-P4: конец ветки двух проходов (WebGL1)
  tileBlendOn();   // ФБ93-33: блендинг восстановлен — FX-пасс и форвард рисуют как прежде
  heroShadowPass();   // ФБ120: карта тени героя — после пассов G-buffer, до композита (функция над tileFrame)
  // пасс C: композит
  camera.updateMatrixWorld();                                    // ФБ54j: матрица камеры на момент копии
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  const u=TILE.comp.uniforms;
  u.tAlbedo.value=TILE.RTa.texture; u.tNrm.value=TILE.RTn.texture;
  u.tEnv.value=(TILE.nightK>0.55)?carEnvNight:carEnvDay;   // ФБ63: день/ночь куб — порог как в carEnvFrame (js/03 glE>0.55)
  u.tDepth.value=TILE.RTn.depthTexture; u.tTiles.value=TILE.tiles;
  u.uTilesDim.value.set(TILE.tx,TILE.ty*TILE.MAXL);   // ФБ54s: 2D список слотов
  // ФБ66: композит теперь в разрешении G-buffer (compRT tw/th) — грид и композит 1:1:
  // uTilePx=TILE.TS, uRes — высота compRT для y-флица. Прямой пасс на экран (редкий) переставляет на полные.
  u.uRes.value.set(tw,th); u.uTilePx.value=TILE.TS;
  const fovR=camera.fov*Math.PI/360;
  u.uTanHalf.value.set(Math.tan(fovR)*camera.aspect, Math.tan(fovR));
  u.uNear.value=camera.near; u.uFar.value=camera.far;
  const mwi=camera.matrixWorldInverse;
  _tv.copy(sun.position).sub(sun.target.position).transformDirection(mwi); u.uSunDirV.value.copy(_tv);
  u.uSunI.value=sun.intensity; u.uSunCol.value.copy(sun.color); u.uWet.value=AIRF.wet;   // FB85
  u.tEnvW.value=(TILE.nightK>0.55)?cityEnvNight:cityEnv;   // ФБ108-1: мокрый sheen ночью отражает ночной куб неба (порог как у tEnv выше-ниже по кадру) — дневной cityEnv ночью делал лужу голубым диском с вертикальным градиентом
  u.uEnvWI.value=(0.22+(1-TILE.nightK)*0.62)*1.5;
  u.uEnvS.value=0.22+(1-TILE.nightK)*0.62;   // ФБ95-1: паритет specS-env с forward (0.22+day*0.62), envI кузовов ~1.1 — та же кривая день/ночь   // FB87h2: зеркальность чуть тише паритета (фидбек «чуть чуть уменьшить»); 1.8 был паритетом с forward   // FB87g: паритет с forward envMapIntensity≈0.69 (ночь wet=1); 0.6 — эра ФБ85c с фейковым cityEnv   // FB85c: день/ночь как у forward-дорог (14_main:213), wet-буст в uWet
  _tv.copy(moon.position).sub(moon.target.position).transformDirection(mwi); u.uMoonDirV.value.copy(_tv);
  u.uMoonI.value=moon.intensity; u.uMoonCol.value.copy(moon.color);
  u.uHemiI.value=hemi.intensity; u.uHemiSky.value.copy(hemi.color); u.uHemiGnd.value.copy(hemi.groundColor);
  u.uHemiDirV.value.copy(hemi.position).transformDirection(mwi);   // ФБ54r: как в r128 (normalize(position) в view-space)
  u.uFogCol.value.copy(scene.fog.color); u.uFogD.value=scene.fog.density;
  // ФБ54d: тени солнца из карты форварда (обновляется штатным shadowTick-циклом frame())
  u.uShadowOn.value=(sun.castShadow&&sun.shadow.map)?1:0;
  if(sun.shadow.map) u.uShadowMap.value=sun.shadow.map.texture;
  u.uShadowMat.value.copy(sun.shadow.matrix);
  u.uShadowTexel.value.set(1/(sun.shadow.mapSize.x||2048), 1/(sun.shadow.mapSize.y||2048));
  u.uShadowBias.value=sun.shadow.bias||0; u.uShadowNB.value=sun.shadow.normalBias||0;
  u.uCamWorld.value.copy(camera.matrixWorld);
  // ФБ97: пер-кадровые юниформы ULTRA + экранная позиция светил для shafts (проекция view-space точки;
  // впереди камера -> view z<0, ndc = view.xy / (-z*tanHalf), uv = ndc*0.5+0.5)
  const U97=window.__ULTRA;
  u.uSSAO.value=(U97&&U97.on&&U97.ssao)?1:0;
  u.uShafts.value=(U97&&U97.on&&U97.shafts)?1:0;
  u.uSunVis.value=0; u.uMoonVis.value=0;
  if(U97&&U97.on&&U97.shafts){
    _tv.copy(sun.position).applyMatrix4(mwi);
    if(_tv.z<-0.001&&sun.intensity>0.02){ _tv.multiplyScalar(1.0/-_tv.z);
      u.uSunSS.value.set(_tv.x/u.uTanHalf.value.x*0.5+0.5, _tv.y/u.uTanHalf.value.y*0.5+0.5);
      if(u.uSunSS.value.x>-0.4&&u.uSunSS.value.x<1.4&&u.uSunSS.value.y>-0.4&&u.uSunSS.value.y<1.4) u.uSunVis.value=1; }
    _tv.copy(moon.position).applyMatrix4(mwi);
    if(_tv.z<-0.001&&moon.intensity>0.02){ _tv.multiplyScalar(1.0/-_tv.z);
      u.uMoonSS.value.set(_tv.x/u.uTanHalf.value.x*0.5+0.5, _tv.y/u.uTanHalf.value.y*0.5+0.5);
      if(u.uMoonSS.value.x>-0.4&&u.uMoonSS.value.x<1.4&&u.uMoonSS.value.y>-0.4&&u.uMoonSS.value.y<1.4) u.uMoonVis.value=1; }
  }
  const n=TILE.lights.length;
  u.uLN.value=n;
  for(let i=0;i<n;i++){
    const L=TILE.lights[i];
    _tvw.set(L.__wx,L.__wy,L.__wz);             // ФБ54j: мировая позиция
    u.uLVPos.value[i].copy(_tvw).applyMatrix4(mwi);
    u.uLVCol.value[i].copy(L.color);
    u.uLVPar.value[i].set(L.distance>0?L.distance:20, L.intensity, Math.cos(L.angle||0.5), Math.cos((L.angle||0.5)*(1-(L.penumbra||0))));   // ФБ54o: penumbraCos r128 = cos(angle*(1-penumbra))
    if(L.isSpotLight){                                                                                     // ФБ54b: у point .target НЕТ
      L.target.getWorldPosition(_twV3);   // ФБ-r1-2: модульный scratch вместо new Vector3 на каждый спот
      _twV3.sub(_tvw); _twV3.transformDirection(mwi); u.uLVDir.value[i].copy(_twV3);   // ФБ54r: трансформировать НАПРАВЛЕНИЕ (_tw), а не позицию лампы (_tvw) — ФБ54m трансформировал _tvw, и в юниформ уходил world-вектор длиной 26 без нормализации: маска конуса спота была мусором (левый фасад чёрный, правый пересвечен)
    }
    u.uLVType.value[i]=L.isSpotLight?1:0;
    u.uLVDecay.value[i]=L.decay||1;   // ФБ54d: экспонента затухания источника (фонари 1.9)
  }
  // ФБ120: юниформы тени героя: карта/матрица + индекс его виртуального дубля в пуле (метка __hero).
  { const H=window.__HERO; let hi=-1;
    if(H&&H.shadow.map&&H.intensity>0.01){ for(let i=0;i<n;i++){ if(TILE.lights[i].__hero){ hi=i; break; } } }
    u.uHeroOn.value=(hi>=0)?1:0; u.uHeroIdx.value=hi;
    if(hi>=0){ u.uHeroMap.value=H.shadow.map.texture; u.uHeroMat.value.copy(H.shadow.matrix);
      u.uHeroTexel.value.set(1/H.shadow.mapSize.x,1/H.shadow.mapSize.y); u.uHeroNB.value=H.shadow.normalBias||0; }
  }
  // ФБ56: композит -> пост-цепь форварда (bloom+grade), а не прямо на экран. Рендерер форварда
  // не тронут: та же логика, что renderFrame (01_core:165), только источником служит композит.
  const B=BLOOM; B.k=nightK;
  const act=(B.on&&B.ok&&qLevel<3)||B.debugPass;
  const k=act?B.base*nightK:0; B.str=k;
  const grade=B.ok&&qLevel<3&&!B.gOff;
  if(k<=0.02&&!B.debugPass&&!grade){                       // низкое качество / WebGL1 / grade выкл — как прежде, прямо на экран
    u.uRes.value.set(w,h); u.uTilePx.value=TILE.TS*w/tw;   // ФБ66: экранное разрешение (композит не в compRT)
    renderer.setRenderTarget(null); renderer.setClearColor(cc,1);
    renderer.render(TILE.compScene,TILE.compCam);
    // ФБ93-34: FX-пасс и в прямом режиме — слой 1 (прозрачные/аддитивные/Points/Sprite:
    // дождь, брызги, маяки, СТОЛБ ЦЕЛИ) на qLevel>=3/WebGL1/gOff не рисовался вовсе
    // (аудит-34). Семантика как в основном пути: FX в fxRT (глубина SHARED с пасс B —
    // окклюзия), затем аддитивный блиц fxRT на экран (та же сумма c+=tFx, что у mComp).
    renderer.setRenderTarget(TILE.fxRT);
    renderer.setClearColor(0x000000,1); renderer.clearColor(); renderer.setClearColor(cc,1);
    const wasAC2=renderer.autoClear; renderer.autoClear=false;
    const camMask2=camera.layers.mask; camera.layers.mask=(1<<1)|(1<<3);   // ФБ99: normal-blend FX в прямом режиме рисуются в fxRT как прежде (аддитивный блит)
    renderer.render(scene,camera);
    camera.layers.mask=camMask2; renderer.autoClear=wasAC2;
    TILE.blitMat.uniforms.tFx.value=TILE.fxRT.texture;
    renderer.setRenderTarget(null);
    renderer.autoClear=false; renderer.render(TILE.blitScene,TILE.blitCam); renderer.autoClear=wasAC2;
    return;
  }
  B.act=true; bloomInit();
  renderer.getDrawingBufferSize(_dbSize);
  const pw=Math.max(8,_dbSize.x|0), ph=Math.max(8,_dbSize.y|0);
  if(pw!==B.w||ph!==B.h) bloomTargets(pw,ph);
  if(B.rtA){ B.rtA.dispose(); B.rtA=null; }   // ФБ-r1-3: тайл не рендерит в rtA и не сэмплирует его — bright берёт compRT, blur-цепь rtB/C/D/E; освобождаем форвардный MSAA x4 полного разрешения в том же кадре
  renderer.setRenderTarget(TILE.compRT); renderer.setClearColor(0x000000,1);   // ФБ66: композит в разрешении G-buffer (B.rtA — мишень bloom-цепочки форварда, тайлу больше не нужен как база)
  renderer.render(TILE.compScene,TILE.compCam);
  renderer.setClearColor(cc,1);
  // ФБ59: FX-пасс — объекты слоя 1 (прозрачные/аддитивные/Points/Line/Sprite) в fxRT: очистка
  // ТОЛЬКО цвета (clearColor) — глубина SHARED с пасс B и должна остаться для окклюзии; blending/
  // toneMapped/fog — как авторено в материалах (та же семантика, что в форварде, где FX рисовались
  // в сцену). Конусы/beam (слой 2) не рисуются. В прямом режиме (k<=0.02&&!grade) FX пропускаются —
  // там композит идёт на экран без rtA (низкое качество/WebGL1/gOff).
  // ФБ59b: fxRT чистим ЧЁРНЫМ, а не цветом сцены cc: mComp добавляет tFx на весь экран —
  // с cc в буфере днём светлый цвет неба выжигал бы кадр (ночь спасалась темнотой cc);
  // аддитивные FX на чёрном = ровно семантика «FX поверх композита». cc возвращаем.
  renderer.setRenderTarget(TILE.fxRT);
  renderer.setClearColor(0x000000,1); renderer.clearColor(); renderer.setClearColor(cc,1);
  const wasAC=renderer.autoClear; renderer.autoClear=false;
  const camMask=camera.layers.mask; camera.layers.set(1);
  renderer.render(scene,camera);
  camera.layers.mask=camMask;   // ФБ100: autoClear НЕ восстанавливаем до fxN-пасса — r128 render() при autoClear=true авто-чистит fxNRT текущим клар-цветом cc с альбой 1 и затирает ручной прозрачный клар (0,0,0,0); fn.a=1 в mComp гасил бы весь композит в чёрный
  // ФБ99: over-пасс normal-blend FX (layer 3) -> fxNRT (clear alpha 0, CustomBlending свипнут):
  // mComp сводит результат как over поверх композита+аддитивных FX — паритет с форвардом
  renderer.setRenderTarget(TILE.fxNRT);
  renderer.setClearColor(0x000000,0); renderer.clearColor(); renderer.setClearColor(cc,1);
  tileFxOverSwap(true);
  camera.layers.set(3);
  renderer.render(scene,camera);
  camera.layers.mask=camMask; tileFxOverSwap(false); renderer.autoClear=wasAC;   // ФБ100: восстановление после fxN-пасса
  B.mBright.uniforms.tFx.value=TILE.fxRT.texture; B.mBright.uniforms.sFx.value=1;
  B.mComp.uniforms.tFx.value=TILE.fxRT.texture; B.mComp.uniforms.sFx.value=1;
  B.mComp.uniforms.tFxN.value=TILE.fxNRT.texture;   // ФБ99
  if(k<=0.02&&!B.debugPass){                               // день: только grade (bloom-слагаемые в нуль)
    B.q.material=B.mComp;
    B.mComp.uniforms.tScene.value=TILE.compRT.texture; B.mComp.uniforms.tTight.value=TILE.compRT.texture; B.mComp.uniforms.tWide.value=TILE.compRT.texture;   // ФБ66: база — compRT
    B.mComp.uniforms.s1.value=0; B.mComp.uniforms.s2.value=0;
    gradeSet(B.mComp,nightK);
    if(qLevel<3){ renderer.setRenderTarget(TILE.fxaaRT); renderRaw(B.sc,B.cam);
      renderer.setRenderTarget(null); renderer.setClearColor(cc,1); renderer.render(TILE.fxScene,TILE.fxCam); return; }   // ФБ78-6: FXAA на выходе (q<3; на низком качестве пасс отключается — цена ~5 мс на SwiftShader)
    renderer.setRenderTarget(null); renderRaw(B.sc,B.cam); return;
  }
  // ночь: bloom (bright->blur pass->comp) + grade
  B.mBright.uniforms.texel.value.set(1/pw,1/ph);
  bloomPass(B.mBright,TILE.compRT,B.rtB);   // ФБ66: bright берёт композит из compRT (линейный апскейл в rtB)
  B.mBlur.uniforms.dir.value.set(1/B.w4,0); bloomPass(B.mBlur,B.rtB,B.rtC);
  B.mBlur.uniforms.dir.value.set(0,1/B.h4); bloomPass(B.mBlur,B.rtC,B.rtB);
  B.mBlur.uniforms.dir.value.set(2/B.w4,0); bloomPass(B.mBlur,B.rtB,B.rtD);
  B.mBlur.uniforms.dir.value.set(0,2/B.h4); bloomPass(B.mBlur,B.rtD,B.rtE);
  B.q.material=B.mComp;
  B.mComp.uniforms.tScene.value=TILE.compRT.texture; B.mComp.uniforms.tTight.value=B.rtB.texture; B.mComp.uniforms.tWide.value=B.rtE.texture;   // ФБ66: база — compRT
  B.mComp.uniforms.s1.value=k*0.70; B.mComp.uniforms.s2.value=k*0.55;
  gradeSet(B.mComp,nightK);
  if(qLevel<3){ renderer.setRenderTarget(TILE.fxaaRT); renderRaw(B.sc,B.cam);
    renderer.setRenderTarget(null); renderer.setClearColor(cc,1); renderer.render(TILE.fxScene,TILE.fxCam); }   // ФБ78-6: FXAA (q<3)
  else { renderer.setRenderTarget(null); renderRaw(B.sc,B.cam); }
}

// ФБ-r1-3: полный релиз BLOOM — ветка T-off и восстановление прегрева, если восстановленный TILE.on===false.
// ОБЯЗАТЕЛЬНО по двум причинам: (1) форвард реаллоцирует RT только при СМЕНЕ размера (js/01: if(w!==B.w||h!==B.h)) —
// без сброса B.w=0 T-off передал бы renderFrame null rtA, и B.rtA.texture дал бы TypeError со смертью frame();
// (2) guard диспоза js/01 — if(B.rtA): при rtA=null и живых rtB-E блок диспоза ПРОПУСКАЕТСЯ, и малые RT текли бы
// на каждый цикл T-off.
function tileBloomRelease(){
  const B=BLOOM;
  if(B.rtA) B.rtA.dispose();
  if(B.rtB) B.rtB.dispose();
  if(B.rtC) B.rtC.dispose();
  if(B.rtD) B.rtD.dispose();
  if(B.rtE) B.rtE.dispose();
  B.rtA=B.rtB=B.rtC=B.rtD=B.rtE=null;
  B.w=0; B.h=0;
}
// --- инициализация и тумблер (T) ---
(function(){
  // ФБ60b: NL клеймится лимитом fragment uniform vectors — 6 ВЕКТОРОВ на источник (uLVPos/uLVDir/
  // uLVCol/uLVPar + float-массивы uLVType/uLVDecay): замер desktop ANGLE 1024 -> (1024-80)/6=157;
  // при NL=192 (1152) компиляция композита падала и кадр выходил чёрным (FX-пасс жил);
  // на слабом драйвере пул сам уползёт вниз
  const _gl=renderer.getContext();
  const _uv=(_gl.getParameter(_gl.MAX_FRAGMENT_UNIFORM_VECTORS)||1024);
  TILE.NL=Math.max(32,Math.min(156,Math.floor((_uv-80)/6)));
  // ФБ78-7: сниф дискретного GPU — кап G-buffer ФБ65/66 (1920) на экранах шире 1920
  // даунскейлил весь тайл-пайплайн (RTa 1919 при экране 2530; на 4K 0.5x), и апскейл
  // лесенкой не чинится ни MSAA альбедо, ни финальным FXAA. На дискретных q0 рендерит
  // G-buffer в нативном разрешении (до 3840); SwiftShader/iGPU/скрытая строка адаптера —
  // старый кап (защита слабых машин и честность проб сохранены).
  let _gpu78='';
  let _ded78=false;
  try{
    const _ext78=_gl.getExtension('WEBGL_debug_renderer_info');
    if(_ext78) _gpu78=String(_gl.getParameter(_ext78.UNMASKED_RENDERER_WEBGL)||'');
    _ded78=/nvidia|geforce|quadro|radeon rx|radeon pro|arc a[0-9]|intel\(r\) arc/i.test(_gpu78)&&!/swiftshader|llvmpipe|software|basic render/i.test(_gpu78);
  }catch(_e78){}
  TILE.nativeCap=_ded78; TILE.gpuTag=_gpu78.slice(0,80);
  TILE.nrmMat=new THREE.MeshNormalMaterial();
  tileBuildComp();
  tileBuildFXAA();   // ФБ78-6
  const _rf=renderFrame;
  renderFrame=function(nightK){ renderer.info.reset();   // ФБ68: reset за кадр — оригинал renderFrame ресетит сам,
    // но tile-ветка его минует; без этого info.render копилось от открытия страницы (dbg-HUD/пробы читали накопленное)
    if(TILE.on) tileFrame(nightK); else _rf(nightK); };
  window.tileState=function(){ return TILE.on?1:0; };   // ФБ103-1: window-прокси подписи меню — TILE это const глобальной лексической области, НА window его нет
  window.tileToggle=function(){   // ФБ103-1: тело тумблера вынесено — строка меню «TILED LIGHT» зовёт его же (поведение KeyT не изменилось)
    TILE.on=!TILE.on; TILE_ACTIVE=TILE.on;   // ФБ66: зеркало для frame() js/14 (var вне TDZ — см. объявление в js/14)
    // ФБ59: при выключении — слои обратно в 0 (1=FX-пасс, 2=бан-конусы/beam) и sFx в нуль:
    // юниформы mBright/mComp ОБЩИЕ с форвардом — протухший tFx размазал бы кадр
    if(!TILE.on){
      scene.traverse(o=>{ if(o.userData.__tl){ o.layers.set(0); o.userData.__tl=0; } });
      if(BLOOM.mComp) BLOOM.mComp.uniforms.sFx.value=0;
      if(BLOOM.mBright) BLOOM.mBright.uniforms.sFx.value=0;
      tileBloomRelease();   // ФБ-r1-3: полный релиз BLOOM, rtA-E в null, B.w/B.h=0 — форвард реаллоцирует на следующем кадре
    }
    showMsg(TILE.on?'TILED LIGHT: ВКЛ (T — выкл, тени/стёкла/спрайты в G-buffer не входят)':'TILED LIGHT: ВЫКЛ',1.8);
  };
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyT'||e.repeat) return;
    window.tileToggle();
  });
})();

// --- ФБ66-прегрев: компиляция night-only TILE-программ ВО ВРЕМЯ ЗАГРУЗКИ (первый закат чист) ---
// Корень +30: outputEncoding часть cacheKey берётся из текущей render-цели (r128 WebGLPrograms:13145) —
// tile-пассы A/B -> RTa/RTn Linear(3000), форвард/WARM -> экран sRGB(3001); WARM overview лишь форвард,
// tile night-only материалы не прогревы -> +30 physical/STANDARD на первом закате (разово).
// Прегрев рендерит ночной город (frame() с __forceNight ставит ночное состояние ГЛОБАЛЬНО, затем
// tileFrame с обзорной камеры покрывает ВЕСЬ город) в 16x16 scissor — невидимо, draw calls исполняются.
// TDZ-безопасно: js/15 (TILE объявлен); WARM/frame/CX/CZ — js/14 (оценён). frame() с WARM.on=true —
// самподписка гаснет (js/14:1761), двойного цикла нет. При ошибке — молча pass (прегрев не обязателен).
function tilePrewarmNight(){
  if(window.__tileWarmDone) return; window.__tileWarmDone=true;
  let _umb110=null;   // ФБ110-2: пул зонтов, поднятый на время прогрева (возврат и в норме, и в catch)
  try{
    const sForce=window.__forceNight, sTile=TILE.on, sAct=TILE_ACTIVE, sWARM=WARM.on;
    const sPos=camera.position.clone(), sQuat=camera.quaternion.clone(), sFov=camera.fov;
    const vp=new THREE.Vector4(), sc=new THREE.Vector4(); const sST=renderer.getScissorTest();
    renderer.getViewport(vp); renderer.getScissor(sc);
    renderer.setViewport(0,0,16,16); renderer.setScissor(0,0,16,16); renderer.setScissorTest(true);
    window.__forceNight=true; TILE.on=true; TILE_ACTIVE=true; WARM.on=true;
    frame();   // ночное состояние (lightsOn=1, glE=1) ГЛОБАЛЬНО + tile-рендер с текущей камеры
    camera.position.set(CX,430,CZ+2); camera.lookAt(CX,0,CZ); camera.fov=72;   // обзор: весь город в кадре (как WARM overview)
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    // ФБ110-2: ЗОНТЫ — купол (canopyMat: MeshStandard + vertexColors + DoubleSide, tile-патч) впервые
    // рисуется только с первым дождём, и обе его MRT-программы (с тенью/без) собирались В ИГРЕ: один
    // дешёвый HLSL (7 мс в тихом лоадере) ждал очередь драйвера первого дождевого кадра 1.2-2.3 с =
    // фриз первого R (temp/probe_fb110_links_all.py). Пул UMB (js/07) на время двух tileFrame-ов виден
    // перед игроком, затем возвращается как был (позиция 0,0,0; invisible).
    if(typeof UMB!=='undefined'&&UMB.pool){ _umb110=UMB.pool.map(function(u){ const p=u.position.clone(); const k=u.id%16;
      u.position.set(playerState.x+(k%4)*0.6-0.9, playerState.y+0.9+Math.floor(k/8)*0.8, playerState.z+1.6+(k%8)*0.35); u.visible=true; return [u,p]; }); }
    tileFrame(1);   // tile-рендер всего города ночью -> компилируются все night-only tile-программы (+ купол зонтов, ФБ110-2)
    const _cs78=sun.castShadow; sun.castShadow=true;   // ФБ78: день-вариант G-buffer —
    tileFrame(0);                                      // ФБ78 первый T днём компилировал
    sun.castShadow=_cs78;                              // ФБ78 заново (+36..70 программ, пик ~0.8 с): ночной прегрев давал только ключ без теней
    if(_umb110){ for(const e of _umb110){ e[0].position.copy(e[1]); e[0].visible=false; } }   // ФБ110-2: пул зонтов как был
    WARM.on=sWARM; TILE.on=sTile; TILE_ACTIVE=sAct; window.__forceNight=sForce;
    if(!TILE.on) tileBloomRelease();   // ФБ-r1-3: прегрев гонял tileFrame — rtA уже диспознута; без релиза первый форвардный кадр упал бы на B.rtA.texture, так как B.w===w и реаллокации нет
    camera.position.copy(sPos); camera.quaternion.copy(sQuat); camera.fov=sFov;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    renderer.setScissorTest(sST); renderer.setScissor(sc); renderer.setViewport(vp);
    // ФБ71: прегрев возвращал флаги/камеру/viewport, но НЕ слои и НЕ sFx: tileCollect уже разложил
    // прозрачные/аддитивные/Points/Sprite в LAYER 1 (одноразовый __tl), FX-пасс оставил sFx=1 с устаревшим
    // fxRT (ночной город) — форвард композитил старый буфер поверх ДНЕВНОГО экрана («бледный силуэт огней»
    // на старте); первый T гасит sFx и возвращает слои — силуэт исчезал. Тот же cleanup, что у обработчика T.
    scene.traverse(function(o){ if(o.userData.__tl){ o.layers.set(0); o.userData.__tl=0; } });
    if(BLOOM.mComp) BLOOM.mComp.uniforms.sFx.value=0;
    if(BLOOM.mBright) BLOOM.mBright.uniforms.sFx.value=0;
  }catch(e){ window.__tileWarmErr=String(e&&e.message||e).slice(0,140);
    // ФБ78-8d: падение прегрева НЕ должно оставлять игру замороженной: restore флагов и вьюпорта
    // (инцидент: ReferenceError в tileCull -> TILE.on=true + scissor 16x16 -> главный цикл умирал
    // на каждом кадре, страница статична). Слои/sFx не трогаем — форвардный кадр сам разложит.
    try{
      WARM.on=false; TILE.on=false; TILE_ACTIVE=false; tileBloomRelease();
    if(_umb110){ for(const e of _umb110){ e[0].position.copy(e[1]); e[0].visible=false; } }   // ФБ110-2: пул зонтов как был
      const sz78=renderer.getSize(new THREE.Vector2());
      renderer.setScissorTest(false); renderer.setScissor(0,0,sz78.x,sz78.y);
      renderer.setViewport(0,0,sz78.x,sz78.y);
      camera.position.set(234,2,216.5); camera.lookAt(234,2,222); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    }catch(e78f){}
  }   /* прегрев не обязателен — но причину запоминаем (диагностика первого T); restore — ФБ78-8d */
}
// ФБ110-2b: в МНОГОФАЙЛОВОМ контуре этот двойной rAF срабатывал РАНЬШЕ js/16 (лоадер вставляет следующий
// файл через свой двойной rAF + onload) — render-gate js/01 (renderer.render пропускает кадры до
// __bootReady, его ставит js/16) глушит tileFrame, и весь tile-прогрев был ПУСТЫМ на сайте: tile-программы
// MRT (~36-70, в очереди драйвера по 0.1-1.2 с) собирались ПЕРВЫМИ КАДРАМИ ИГРЫ за лоадером. В бандле
// файлы идут синхронно — там gating не мешал. Теперь ждём __bootReady, затем те же два rAF: фазы warmStep
// идут своими rAF-тиками, прегрев включает TILE.on/WARM.on только вокруг своих вызовов и возвращает.
// tilePrewarmNight вызывается из finish() js/14 после всех фаз суток и до
// __bootDone: отдельный двойной rAF здесь создавал конкурирующий warmStep/GL-пасс.
// ФБ108-2: tile ПО УМОЛЧАНИЮ (команда юзера 2026-12-25): во время лоадера и прегрева tile ВЫКЛ (отработанный
// путь: прегрев компилирует tile-программы при sTile=false, warm-фазы не натыкаются на запатченные
// tileAuxPatch материалы); после finish() warmStep — ровно то же состояние, что mid-game тумблер T.
requestAnimationFrame(function waitW108(){ if(!window.__warmDone){ requestAnimationFrame(waitW108); return; }
  TILE.on=true; TILE_ACTIVE=true; });