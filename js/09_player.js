// ============================================================
// NEON GRID — 09_player: игрок, оружие, кухня офиса
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// PLAYER
// ============================================================
function makePlayer(){
  const g=new THREE.Group();
  const skinMat=new THREE.MeshStandardMaterial({color:0xd9a06b,roughness:0.9,map:detailTex,normalMap:detailNrm});   // ФБ21: рельеф героя
  const shirtMat=new THREE.MeshStandardMaterial({color:0xe8e8e0,roughness:0.8,map:detailTex,normalMap:detailNrm});   // ФБ21: рельеф героя
  const pantsMat=new THREE.MeshStandardMaterial({color:0x1f2733,roughness:0.9,map:detailTex,normalMap:detailNrm});   // ФБ21: рельеф героя
  const hairMat=new THREE.MeshStandardMaterial({color:0x241a12,roughness:0.9,map:detailTex,normalMap:detailNrm});   // ФБ21: рельеф героя
  const tieMat=new THREE.MeshStandardMaterial({color:0x7c1616,roughness:0.6,map:detailTex,normalMap:detailNrm});   // ФБ21: рельеф героя
  const parts={};
  const torso=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.62,0.29).translate(0,0.31,0),shirtMat); torso.position.y=0.94; g.add(torso);
  const tie=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.4,0.02),tieMat); tie.position.set(0,1.18,0.16); g.add(tie);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.08,0.1,6),skinMat); neck.position.y=1.58; g.add(neck);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.155,10,8),skinMat); head.position.y=1.74; g.add(head);
  const hairM=new THREE.Mesh(new THREE.SphereGeometry(0.165,10,8).scale(1.02,0.8,1.02).translate(0,0.06,-0.02),hairMat); hairM.position.y=1.74; g.add(hairM);
  const mk=(geo,mat,x,y)=>{ const piv=new THREE.Object3D(); piv.position.set(x,y,0);
    const m=new THREE.Mesh(geo,mat); piv.add(m); g.add(piv); return piv; };
  parts.legL=mk(limb(0.92,0.08),pantsMat,-0.12,0.92);
  parts.legR=mk(limb(0.92,0.08),pantsMat, 0.12,0.92);
  parts.armL=mk(limb(0.64,0.058),shirtMat,-0.34,1.5);
  parts.armR=mk(limb(0.64,0.058),shirtMat, 0.34,1.5);
  g.traverse(o=>{o.isMesh&&(o.castShadow=true);});
  return {g,parts};
}
const player=makePlayer(); scene.add(player.g);
const playerState={x:234, z:217, y:0, vy:0, yaw:0, pitch:0.16, spd:0, vx:0, vz:0, walkPhase:0, sprinting:false, flashOn:false};
player.g.position.set(playerState.x,0,playerState.z);
// ФБ109-3: «красивые языки огня из джетпака и ракеты». До сих пор факелы были статичными
// emissive-конусом/сферой (ФБ105-8 дал им только bloom). Теперь процедурное пламя: открытый конус
// (DoubleSide, чистый аддитив One/One) с шейдером огня — три слоя бесшовного value-noise бегут ОТ
// сопла к кончику с разной скоростью (рваный край, языки), продольный профиль жгута, мягкий силуэт
// (|N·V|), цветовая лестница красный -> оранжевый -> жёлтый и белое HDR-ядро у сопла (sRGB-выход
// >= 1.0 — bright-pass порога 0.78 берёт его в bloom в обоих режимах). Материал ОДИН на все факелы
// (урок ФБ53: без per-залпных материалов), uT — общий тик (14_main). В tile это transparent/
// additive ShaderMaterial -> kind 1 -> FX-пасс поверх композита с окклюзией по глубине G-буфера.
// Шум: канва 128² с периодичным value-noise (3 октавы, wrap по обеим осям — UV-масштабы целые).
const FLAME_U={uT:{value:0}, uI:{value:0.78}, tN:{value:null}};   // ФБ109-3b: тело пламени громче (было 0.62 — шипы выходили белыми)   // uI: DoubleSide складывает переднюю и заднюю грань (×2 в центре силуэта)
(function(){
  const S=128, cvN=document.createElement('canvas'); cvN.width=cvN.height=S;
  const cxN=cvN.getContext('2d'), img=cxN.createImageData(S,S);
  const sm=function(t){ return t*t*(3-2*t); };
  const oct=[8,16,32].map(function(n){ const g=new Float32Array(n*n); for(let i=0;i<n*n;i++) g[i]=Math.random(); return {n:n,g:g}; });
  for(let j=0;j<S;j++) for(let i=0;i<S;i++){
    let v=0, a=0.5;
    for(const o of oct){ const fx=i/S*o.n, fy=j/S*o.n, x0=Math.floor(fx), y0=Math.floor(fy), tx=sm(fx-x0), ty=sm(fy-y0);
      const x1=(x0+1)%o.n, y1=(y0+1)%o.n, g=o.g, n=o.n;
      v+=a*((g[y0*n+x0]*(1-tx)+g[y0*n+x1]*tx)*(1-ty)+(g[y1*n+x0]*(1-tx)+g[y1*n+x1]*tx)*ty); a*=0.5; }
    v=Math.max(0,Math.min(1,(v-0.18)/0.55)); const p4=(j*S+i)*4, b=Math.round(v*255);
    img.data[p4]=img.data[p4+1]=img.data[p4+2]=b; img.data[p4+3]=255; }
  cxN.putImageData(img,0,0);
  const tn=new THREE.CanvasTexture(cvN); tn.wrapS=tn.wrapT=THREE.RepeatWrapping; tn.minFilter=THREE.LinearFilter; tn.magFilter=THREE.LinearFilter;
  FLAME_U.tN.value=tn;
})();
const flameMat=new THREE.ShaderMaterial({uniforms:FLAME_U,
  vertexShader:`varying vec2 vUv; varying vec3 vNf; varying vec3 vVf;
void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vNf=normalize(normalMatrix*normal); vVf=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader:`uniform sampler2D tN; uniform float uT; uniform float uI;
varying vec2 vUv; varying vec3 vNf; varying vec3 vVf;
// своя sRGB-энкод-функция: LinearTosRGB из encodings_pars_fragment есть в префиксе three r128
// ТОЛЬКО когда outputEncoding/текстуры не Linear (в Linear-таргет ее нет — шейдер падал)
vec3 flameSRGB(vec3 c){ return mix(pow(c,vec3(0.41666))*1.055-vec3(0.055), c*12.92, step(c,vec3(0.0031308))); }
void main(){
  float v=vUv.y;   // 0 = сопло, 1 = кончик
  float n1=texture2D(tN, vec2(vUv.x*3.0,       v*2.0-uT*2.6)).r;
  float n2=texture2D(tN, vec2(vUv.x*5.0+0.41,  v*3.6-uT*4.3)).r;
  float n3=texture2D(tN, vec2(vUv.x*9.0+0.73,  v*6.5-uT*7.1)).r;
  float heat=n1*0.62+n2*0.34+n3*0.20;
  float prof=pow(1.0-v,0.9);
  float body=smoothstep(0.15,0.75,heat*1.5*prof+prof*0.85-0.35);   // у среза сплошное, к кончику — рваные языки
  float h=clamp(heat*prof*2.2,0.0,1.0);
  vec3 c=mix(vec3(0.75,0.09,0.01),vec3(1.0,0.36,0.04),smoothstep(0.0,0.45,h));
  c=mix(c,vec3(1.0,0.80,0.34),smoothstep(0.55,0.9,h));
  float rim=pow(abs(dot(normalize(vNf),normalize(vVf))),1.3);
  float core=smoothstep(0.6,0.95,h)*smoothstep(0.30,0.0,v);   // белое ядро — только у среза сопла (ФБ109-3b: короче — было 0.42)
  vec3 lin=c*body*rim*uI+vec3(1.0,0.96,0.88)*core*0.85;   // ФБ109-3b: ядро тише (было 1.25) — оранжево-жёлтый язык, белое только у среза
  gl_FragColor=vec4(flameSRGB(lin),1.0);
}`,
  blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor,
  transparent:true, depthWrite:false, side:THREE.DoubleSide, fog:false, toneMapped:false});
// тёплое гало у среза сопла — спрайт на общей glowT (аддитивный): днём bloom выключен (k=0),
// гало даёт «свечение» факела и в светлое время; в tile спрайт = kind 1 (FX-пасс)
const flameHaloMat=new THREE.SpriteMaterial({map:glowT,color:0xffa24a,transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false});
const jetFlame=new THREE.Group();   // ФБ105-8: emissive HDR в G-buffer — bright-pass bloom (порог 0.78) его берёт в обоих режимах; аддитивный basic с luminance ~0.6 не блинцевал
// ФБ109-3: два сопла (низ спины, x=+-0.18), конусы вниз-назад с развалом наружу; у правого шум
// сдвинут по uv.x — языки не зеркалят друг друга. Группа: .visible держит прежний контракт 14_main.
jetFlame.position.set(0,0.80,-0.24); jetFlame.visible=false;
for(const sx of [-0.18,0.18]){
  const fg=new THREE.ConeGeometry(0.115,0.85,10,8,true), uv=fg.attributes.uv;
  if(sx>0) for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)+0.47);
  const f=new THREE.Mesh(fg,flameMat); f.rotation.x=Math.PI+0.22; f.rotation.z=-sx*1.8; f.position.x=sx; f.userData.noHit=true;
  jetFlame.add(f);
  const hs=new THREE.Sprite(flameHaloMat); hs.position.set(sx,0.02,0); hs.scale.set(0.62,0.62,1); hs.userData.noHit=true; jetFlame.add(hs);
}
player.g.add(jetFlame);
// player blob shadow
const blobTex=(function(){ const [c,x]=cv(64); const g=x.createRadialGradient(32,32,2,32,32,30);
  g.addColorStop(0,'rgba(0,0,0,.5)'); g.addColorStop(1,'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c); })();
const blob=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.5), new THREE.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false}));
blob.rotateX(-Math.PI/2); scene.add(blob);

// ============================================================
// WEAPON
// ============================================================
const gunG=new THREE.Group();
const gunMetal=new THREE.MeshStandardMaterial({color:0x2b2e35,roughness:0.35,metalness:0.75});
const gunDark=new THREE.MeshStandardMaterial({color:0x15171c,roughness:0.6,metalness:0.4});
// Твердый ранец джетпака: виден при оснащении, а не только во время тяги.
const jetPackModel=new THREE.Group(); jetPackModel.visible=false;
{
  const back=new THREE.Mesh(new THREE.BoxGeometry(0.46,0.52,0.08),gunDark); back.position.set(0,1.08,-0.19); jetPackModel.add(back);
  for(const sx of [-0.18,0.18]){
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(0.095,0.095,0.58,10),gunMetal); tank.position.set(sx,1.08,-0.27); jetPackModel.add(tank);
    // Лямка идёт от ранца через плечо к груди — без неё ранец визуально висит в воздухе.
    const rearStrap=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.74,0.035),gunDark); rearStrap.position.set(sx,1.20,-0.235); jetPackModel.add(rearStrap);
    const shoulderStrap=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.035,0.42),gunDark); shoulderStrap.position.set(sx,1.57,-0.025); jetPackModel.add(shoulderStrap);
    const frontStrap=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.44,0.03),gunDark); frontStrap.position.set(sx,1.35,0.158); jetPackModel.add(frontStrap);
    const buckle=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.07,0.025),gunMetal); buckle.position.set(sx,1.25,0.183); jetPackModel.add(buckle);
  }
}
jetPackModel.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.userData.noHit=true; } });
player.g.add(jetPackModel);
const slide=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.07,0.22),gunMetal); slide.position.set(0,0.05,0.05);
const grip=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.11,0.06),gunDark); grip.position.set(0,-0.03,-0.01);
const barrel=new THREE.Mesh(new THREE.CylinderGeometry(0.016,0.016,0.06,8),gunDark); barrel.rotation.x=Math.PI/2; barrel.position.set(0,0.05,0.19);
const muzzle=new THREE.Object3D(); muzzle.position.set(0,0.05,0.235);
gunG.add(slide,grip,barrel,muzzle);
gunG.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
gunG.position.set(0,-0.62,0.03);
player.parts.armL.add(gunG);

// ---------- модели автомата и ракетницы + смена оружия ----------
const rifleG=new THREE.Group();
{
  const b=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.085,0.5),gunMetal); b.position.set(0,0.02,0.1);
  const mag=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.16,0.08),gunDark); mag.position.set(0,-0.09,0.06);
  const st=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.075,0.17),gunDark); st.position.set(0,0,-0.24);
  const brl=new THREE.Mesh(new THREE.CylinderGeometry(0.014,0.014,0.16,8).rotateX(Math.PI/2),gunDark); brl.position.set(0,0.02,0.42);
  rifleG.add(b,mag,st,brl);
}
rifleG.position.set(0,-0.62,0.03); player.parts.armL.add(rifleG); rifleG.visible=false;
const rocketG=new THREE.Group();
{
  const tube=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.08,0.8,10).rotateX(Math.PI/2),gunDark); tube.position.set(0,0.03,0.12);
  const head=new THREE.Mesh(new THREE.CylinderGeometry(0.11,0.08,0.14,10).rotateX(Math.PI/2),gunMetal); head.position.set(0,0.03,0.55);
  const grip=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.12,0.06),gunDark); grip.position.set(0,-0.09,-0.05);
  rocketG.add(tube,head,grip);
}
rocketG.position.set(0,-0.56,0); player.parts.armL.add(rocketG); rocketG.visible=false;
// модель биты (4-й слот): рукоять + утолщённый корпус, один общий вид
const batG=new THREE.Group();
{
  const h1=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.24,8).rotateX(Math.PI/2),gunDark); h1.position.set(0,0.02,0.1);
  const b1=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.024,0.52,10).rotateX(Math.PI/2),gunMetal); b1.position.set(0,0.02,0.46);
  batG.add(h1,b1);
}
batG.position.set(0,-0.6,0.05); player.parts.armL.add(batG); batG.visible=false;
// модели дробовика и снайперки (5-й и 6-й слоты, п.7): та же посадка на левую руку
const shotG=new THREE.Group();
{
  const brl=new THREE.Mesh(new THREE.CylinderGeometry(0.021,0.021,0.6,8).rotateX(Math.PI/2),gunDark); brl.position.set(0,0.035,0.34);
  const pump=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.06,0.17),gunMetal); pump.position.set(0,-0.02,0.3);
  const body=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.08,0.26),gunMetal); body.position.set(0,0.02,0.02);
  const stock=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.095,0.24),gunDark); stock.position.set(0,-0.012,-0.22);
  shotG.add(brl,pump,body,stock);
}
const shotMuzzle=new THREE.Object3D(); shotMuzzle.position.set(0,0.035,0.66); shotG.add(shotMuzzle);
shotG.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
shotG.position.set(0,-0.62,0.03); player.parts.armL.add(shotG); shotG.visible=false;
const snipG=new THREE.Group();
{
  const brl=new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.015,0.72,8).rotateX(Math.PI/2),gunDark); brl.position.set(0,0.03,0.46);
  const body=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.08,0.44),gunMetal); body.position.set(0,0.02,0.1);
  const scope=new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.028,0.24,10).rotateX(Math.PI/2),gunDark); scope.position.set(0,0.1,0.12);
  const lens=new THREE.Mesh(new THREE.CylinderGeometry(0.024,0.024,0.012,10).rotateX(Math.PI/2),new THREE.MeshStandardMaterial({color:0x4fd0ff,roughness:0.1,metalness:0.9,emissive:0x1a4a66,emissiveIntensity:0.5})); lens.position.set(0,0.1,0.245);
  const stock=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.1,0.26),gunDark); stock.position.set(0,-0.01,-0.24);
  snipG.add(brl,body,scope,lens,stock);
}
const snipMuzzle=new THREE.Object3D(); snipMuzzle.position.set(0,0.03,0.84); snipG.add(snipMuzzle);
snipG.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
snipG.position.set(0,-0.62,0.03); player.parts.armL.add(snipG); snipG.visible=false;
let zoomTog=false, zoomHold=false, scoped=false;   // прицел снайперки: тумблер Z, удержание ПКМ, факт «сейчас в прицеле» (кадр)
let scopeEl=null;
function updateScope(){   // из frame(): маска-прицел на экране, камера в глаза (ветка FP), FOV 22
  const on=curWeapon===5&&WEAPONS[5].owned&&!driving&&(zoomHold||zoomTog)&&!PHOTO.on&&!ENDCAM.on&&!STORY.dlgOn;
  if(!scopeEl){ scopeEl=document.createElement('div'); scopeEl.id='scope'; document.body.appendChild(scopeEl); }
  if((scopeEl.style.display==='block')!==on){ scopeEl.style.display=on?'block':'none';
    // обычный перекрестие #cross прячем на время прицела: у маски #scope своя
    // разметка линиями, круг 22px дублировал центр (фидбек «прицел коряво»)
    const crEl=document.getElementById('cross'); if(crEl) crEl.style.opacity=on?0:(locked?1:0); }
  return on;
}
let batSwingT=0;   // анимация замаха: дёргает левая рука в frame после walk-анимации

// ---------- ГРАНАТЫ (п.7, 7-й слот): упаковка 10 шт за $600, бросок по дуге с
// отскоками (стены — collide, пол — groundY), взрыв через 2 с штатным explodeAt.
// Перед взрывом корпус мигает. Дорого на старте — зато честный «бах» без ракетницы.
const grenades=[];
const grenadeGeo=new THREE.SphereGeometry(0.09,8,6);
const grenadeMat=new THREE.MeshStandardMaterial({color:0x3a4a2e,roughness:0.6,metalness:0.3,emissive:0xff3010,emissiveIntensity:0});
const _gDir=new THREE.Vector3();
function throwGrenade(){
  const W=WEAPONS[6];
  if(W.ammo<=0){ W.owned=false; selectWeapon(0); showMsg('ГРАНАТЫ КОНЧИЛИСЬ — МАГАЗИН GUNS 24/7',2.5); return; }
  W.ammo--; weapEl.textContent=weapText(6);
  batSwingT=0.3; swooshSound();
  const m=new THREE.Mesh(grenadeGeo,grenadeMat); m.userData.noHit=true;
  camera.getWorldDirection(_gDir);
  m.position.set(playerState.x+_gDir.x*0.6, playerState.y+1.45, playerState.z+_gDir.z*0.6); scene.add(m);
  grenades.push({m,vx:_gDir.x*16,vy:_gDir.y*16+4.2,vz:_gDir.z*16,t:2.0,bl:0});
  if(W.ammo<=0) showMsg('ПОСЛЕДНЯЯ ГРАНАТА',1.5);
}
function updateGrenades(dt){
  let blink=false;
  for(let i=grenades.length-1;i>=0;i--){ const g=grenades[i]; g.t-=dt; g.bl+=dt;
    g.vy-=18*dt;
    let nx=g.m.position.x+g.vx*dt, nz=g.m.position.z+g.vz*dt, ny=g.m.position.y+g.vy*dt;
    const cx=nx, cz=nz; [nx,nz]=collide(nx,nz,0.1,ny);
    if(nx!==cx||nz!==cz){ g.vx*=-0.35; g.vz*=-0.35; }   // стена: грубый отскок назад
    const gy=groundY(nx,nz,ny+0.3)+0.09;
    if(ny<=gy){ ny=gy;
      if(Math.abs(g.vy)>2){ g.vy=-g.vy*0.38; g.vx*=0.6; g.vz*=0.6; }
      else { g.vy=0; const fr=Math.pow(0.04,dt); g.vx*=fr; g.vz*=fr; } }
    g.m.position.set(nx,ny,nz); g.m.rotation.x+=dt*9;
    if(Math.sin(g.bl*18)>0) blink=true;
    if(g.t<=0){ scene.remove(g.m); grenades.splice(i,1); explodeAt(g.m.position,0); }
  }
  grenadeMat.emissiveIntensity=blink?0.9:0.1;
}

function meleeSwing(){
  batSwingT=0.3;   // дуга замаха 0.3 с (см. блок swing в frame)
  swooshSound();
  const psx=playerState.x, psz=playerState.z;
  const fx=Math.sin(playerState.yaw), fz=Math.cos(playerState.yaw);   // вперёд по взгляду (та же конвенция, что прицел; yaw — локальная frame, тут её нет)
  let hit=false;
  for(let i=0;i<activePeds.length;i++){
    const p=activePeds[i];
    if(p.down>0||p.boss) continue;
    const dx=p.g.position.x-psx, dz=p.g.position.z-psz, d2=dx*dx+dz*dz;
    if(d2>7.3) continue;   // ~2.7 м — длина биты плюс руки
    const d=Math.sqrt(d2)||1;
    if((dx*fx+dz*fz)/d<0.35) continue;   // дуга ~130° перед игроком
    // СКВОЗЬ стены/этажи бить нельзя (фидбек «бита пробивает перегородку кухни», проба R2:
    // дуга раньше проверяла только дистанцию и угол — перегородка 0.14 м между игроком и
    // педом не останавливала убийство). Перепад высот >2.2 м (другой этаж при 3.6 м) —
    // бита тоже не достаёт; sg=false: закрытое стекло тоже гасит удар (луч ниже его бьёт).
    if(Math.abs(p.g.position.y-playerState.y)>2.2) continue;
    if(segBlocked(psx,psz,p.g.position.x,p.g.position.z,playerState.y+1.2,false)) continue;
    if(riotBlock(p,p.g.position.x,p.g.position.y+1.15,p.g.position.z)){ hit=true; }   // ФБ21: бита отскакивает от щита (искры+звук внутри riotBlock)
    else killPed(p,4.5); hit=true;   // pw 4.5: лёгкий отброс, не взрывной
  }
  // стекло/хрупкое вплотную: короткий луч из центра экрана (дальнее стекло бита не берёт)
  aimV2.set(0,0); ray.setFromCamera(aimV2,camera); ray.far=2.9;
  const hits=ray.intersectObjects(smallTargets,true);
  if(hits.length){
    const h=hits[0];
    if(h.object.userData.glassPane!==undefined) breakGlass(h.object.userData.glassPane,h.point);
    else { const ci=findTag(h.object,'carIdx');
      if(ci!==undefined&&cars[ci]&&!cars[ci].dead){ dmgCar(cars[ci],6,h.point.x-cars[ci].g.position.x,h.point.z-cars[ci].g.position.z); addSparks(h.point,null,0xffd27a,5);
        if(cars[ci].cop&&!STORY.on){ copCarHits++; wantedTimer=WANTED_HOLD; recomputeWanted(); } }   // ФБ48-6-fix4: бита по коп-машине — тот же розыск, что у пуль
      else { const nrm=h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld).multiplyScalar(2):null;
        addSparks(h.point,nrm,0xcabfa8,6); } }
    hit=true;
  }
  ray.far=60;   // вернуть дальность: общий ray используется и стрельбой
  // фонарь под руку — сшибаем той же физикой, что машины
  for(const lp of streetLamps){
    if(lp.dead) continue;
    const dx=lp.x-psx, dz=lp.z-psz, d2=dx*dx+dz*dz;
    if(d2>=5.3) continue;
    const d=Math.sqrt(d2)||1;
    if((dx*fx+dz*fz)/d<0.35) continue;   // AUDIT: угловой гейт ~130° как у педов (выше в meleeSwing) — раньше сбивался фонарь и ЗА спиной игрока
    knockLamp(lp,dx/d,dz/d);   // AUDIT: в knockLamp уходит направление «игрок→столб» (столб падает туда), а не вектор взгляда
    hit=true; break;
  }
  if(hit) thudSound(0.8);
}

let curWeapon=0;
function weapText(i){ const W=WEAPONS[i]; return 'ОРУЖИЕ: '+W.name+(W.grenade?' ×'+W.ammo:''); }
function selectWeapon(i){
  if(!WEAPONS[i]||!WEAPONS[i].owned) return false;
  curWeapon=i;
  if(i!==5) zoomTog=false;   // ушли с снайперки — тумблер прицела сброшен
  gunG.visible=(i===0); rifleG.visible=(i===1); rocketG.visible=(i===2); batG.visible=(i===3);
  shotG.visible=(i===4); snipG.visible=(i===5);   // гранаты (6) — без модели, бросок рукой
  weapEl.textContent=weapText(i);
  return true;
}
function cycleWeapon(){
  for(let k=1;k<=WEAPONS.length;k++){
    const i=(curWeapon+k)%WEAPONS.length;
    if(WEAPONS[i].owned){ selectWeapon(i); return; }
  }
}
selectWeapon(0);

// ============================================================
// КУХНЯ ОФИСА (8 этаж): печеньки на столе + колбаса из холодильника.
// Печеньку можно съесть (E у стола, +hp); съеденные постепенно доспавниваются
// до COOKIE_MAX (по одной каждые COOKIE_RESPAWN c, только после первого
// съедения). Колбасу можно взять (E у холодильника) — она держится в правой
// руке; унёс её за пределы офиса — +$100 и надпись о краже. Проверка выхода —
// по footprint здания (см. inOffice).
// ============================================================
const kitchen={sausageTaken:false, cookieT:0, cookieEaten:false};
// колбаса: длинный цилиндр с кольцами-«перевязями», держим в правой руке
const sausageG=new THREE.Group();
{
  const smat=new THREE.MeshStandardMaterial({color:0x8e3b2a,roughness:0.55});
  const bandMat=new THREE.MeshStandardMaterial({color:0xd9c9a3,roughness:0.8});
  const body=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.075,0.52,10).rotateX(Math.PI/2),smat);
  body.position.set(0,0.02,0.16); sausageG.add(body);
  for(const zz of [0.03,0.14,0.25]){
    const b=new THREE.Mesh(new THREE.TorusGeometry(0.078,0.012,6,12),bandMat);
    b.position.set(0,0.02,zz+0.03); sausageG.add(b);
  }
}
sausageG.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
sausageG.position.set(0,-0.62,0.03); player.parts.armR.add(sausageG); sausageG.visible=false;

function munchSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  for(const [f,d0] of [[320,0],[240,0.08],[180,0.16]]){
    const o=actx.createOscillator(), g=actx.createGain();
    o.type='square'; o.frequency.value=f;
    g.gain.setValueAtTime(0.05,t0+d0); g.gain.exponentialRampToValueAtTime(0.001,t0+d0+0.07);
    o.connect(g); g.connect(actx.destination); o.start(t0+d0); o.stop(t0+d0+0.08);
  }
}catch(e){} }

// E у стола (печеньки) или холодильника (колбаса). Только на 8-м этаже.
function kitchenInteract(){
  const p=playerState;
  // кухня на 8-м этаже: пол t8, проверяем высоту, чтобы не сработало с улицы/другого этажа
  if(p.y<OFFICE_LVL[7]||p.y>OFFICE_LVL[7]+3) return false;
  // тарелка с печеньками (x≈227.4, z=247)
  if(Math.hypot(p.x-227.4,p.z-247)<2.0){
    const c=cookies.pop();
    if(c){ scene.remove(c); // геометрия общая (cookieGeo) — dispose нельзя
      kitchen.cookieEaten=true; // с первой съеденной включается постепенный респаун
      hp=Math.min(100,hp+8); updateHpHUD(); munchSound();
      showMsg('ПЕЧЕНЬКА СЪЕДЕНА · +8 HP',2.5); return true; }
    showMsg('ПЕЧЕНЬКИ ПОДОЙДУТ ЧЕРЕЗ НЕСКОЛЬКО СЕКУНД',2.5); return true;
  }
  // холодильник (x≈238, z=247): взять колбасу
  if(Math.hypot(p.x-238,p.z-247)<2.4){
    if(!kitchen.sausageTaken){ kitchen.sausageTaken=true; sausageG.visible=true;
      showMsg('КОЛБАСА В РУКАХ — УНЕСИ ЕЁ ИЗ ОФИСА',3); return true; }
    showMsg('УЖЕ ДЕРЖИШЬ КОЛБАСУ',2.5); return true;
  }
  return false;
}

// ---------- респаун печеньки: доспавн до COOKIE_MAX, по одной каждые COOKIE_RESPAWN c ----------
// Место берём первое свободное из COOKIE_SPOTS (занятость — по позиции).
function spawnCookie(){
  for(const [sx,sz] of COOKIE_SPOTS){
    let busy=false;
    for(const c of cookies){ if(Math.abs(c.position.x-sx)<0.01&&Math.abs(c.position.z-sz)<0.01){busy=true;break;} }
    if(busy) continue;
    const cm=new THREE.Mesh(cookieGeo,cookieMat);
    cm.position.set(sx,OFFICE_LVL[7]+0.15+1.03,sz); cm.rotation.y=R(0,3);
    cm.scale.setScalar(0.01); // «вырастает» в updateCookies — спавн не телепорт-вспышкой
    scene.add(cm); cookies.push(cm); return;
  }
}
// Респаун включается только после первой съеденной (cookieEaten): на свежей
// тарелке печеньки не «прорастают» из ниоткуда, доспавн идёт до COOKIE_MAX.
function updateCookies(dt){
  if(kitchen.cookieEaten && cookies.length<COOKIE_MAX){
    kitchen.cookieT+=dt;
    if(kitchen.cookieT>=COOKIE_RESPAWN){ kitchen.cookieT=0; spawnCookie(); }
  } else kitchen.cookieT=0;
  for(const c of cookies) if(c.scale.x<1) c.scale.setScalar(Math.min(1,c.scale.x+dt*5));
}

// ---------- ракеты ----------
const rockets=[];
const rocketBodyGeo=new THREE.ConeGeometry(0.09,0.42,8).rotateX(Math.PI/2);
// ФБ53: материал факела ОДИН на все залпы (образец copHaloR 03_cars:701, vanBeaconMat
// 07_police:606): был new SpriteMaterial на каждую ракету, а демонтаж (10_demo_save
// updateRockets: scene.remove без dispose) держал запись программы в кэше шейдеров.
// Материал после создания нигде не мутируется — sharing идентичен; glowT общая — НЕ диспозить.
const rocketFlameMat=flameMat;   // ФБ109-3: язык огня — общий шейдер пламени (была emissive-сфера)   // ФБ105-8: emissive HDR в G-buffer (bloom в обоих режимах); был аддитивный SpriteMaterial — bright-pass его не берёт
const rocketFlameGeo=new THREE.ConeGeometry(0.19,1.15,10,8,true).rotateX(-Math.PI/2);   // ФБ114: было 0.085x0.62 — игла, язык не читался (см. гало); как у сопел джетпака x1.6   // ФБ109-3: открытый конус назад (вершина -z), общая геометрия на все залпы
function fireRocket(){
  const mp=muzzle.getWorldPosition(new THREE.Vector3());
  ray.setFromCamera(aimV2,camera);
  const dir=ray.ray.direction.clone();
  const m=new THREE.Group();
  m.add(new THREE.Mesh(rocketBodyGeo,gunMetal));
  const fl=new THREE.Mesh(rocketFlameGeo,rocketFlameMat); // ФБ53/ФБ105-8: факел на ОБЩЕМ материале — был свой материал на залп; меш вместо спрайта — bloom bright-pass (ФБ105-8)
  fl.scale.setScalar(1.0); fl.position.z=-0.785; fl.userData.noHit=true;   // ФБ114: центр конуса 0.21+1.15/2 — основание у среза корпуса, язык до -1.36
  const fh=new THREE.Sprite(flameHaloMat); fh.position.z=-0.26; fh.scale.set(0.85,0.85,1); fh.userData.noHit=true; m.add(fh);   // ФБ114: гало 0.55 -> 0.85 под широкий факел   // ФБ109-3: гало у среза   // ФБ109-3: основание конуса у среза корпуса (z=-0.21), язык до -0.83
  m.add(fl);
  m.position.copy(mp);
  m.lookAt(mp.clone().add(dir));
  scene.add(m);
  rockets.push({m,v:dir.multiplyScalar(34),t:0,trT:0,fl:fl});   // trT — тик следа ракеты (деко-16)
  rocketSound();
}
// ---------- красивый взрыв: огненный шар, вспышка, дым, ударная волна ----------
const explosions=[];
const boomLight=new THREE.PointLight(0xff7722,0,45,2); scene.add(boomLight);
const smokeTex=(function(){ const S=64; const [c,x]=cv(S);
  const g=x.createRadialGradient(32,32,4,32,32,30);
  g.addColorStop(0,'rgba(72,68,64,0.85)'); g.addColorStop(0.7,'rgba(56,53,50,0.5)'); g.addColorStop(1,'rgba(50,48,46,0)');
  x.fillStyle=g; x.fillRect(0,0,S,S); return new THREE.CanvasTexture(c); })();
const FIRE_A=new THREE.Color(0xffc23d), FIRE_B=new THREE.Color(0x4a1e05);
function updateExplosions(dt){
  if(boomLight.intensity>0){
    boomLight.intensity=Math.max(0,boomLight.intensity-24*dt);
  }
  for(let i=explosions.length-1;i>=0;i--){
    const e=explosions[i]; e.t+=dt;
    const k=Math.min(1,e.t/e.life);
    if(e.kind==='fire'){
      e.m.scale.setScalar(0.5+k*4.4);
      e.m.material.opacity=1-k;
      e.m.material.color.copy(FIRE_A).lerp(FIRE_B,k);
    } else if(e.kind==='flash'){
      e.m.scale.setScalar(3+k*10); e.m.material.opacity=1-k;
    } else if(e.kind==='smoke'){
      e.m.position.y+=e.vy*dt;
      e.m.scale.setScalar(e.m.scale.x+e.g*dt);
      e.m.material.opacity=0.55*(1-k);
    } else if(e.kind==='ring'){
      e.m.scale.setScalar(1+k*7.5); e.m.material.opacity=0.7*(1-k);
    }
    if(k>=1){
      scene.remove(e.m);
      // спрайты делят общую геометрию (r128) — диспозим только у мешей
      if(e.m.geometry && !e.m.isSprite) e.m.geometry.dispose();
      e.m.material.dispose();
      explosions.splice(i,1);
    }
  }
}
function boomFx(pos){
  // визуал: ядро-шар, аддитивная вспышка, клубы дыма, кольцо по земле, свет
  const fb=new THREE.Mesh(new THREE.SphereGeometry(1,12,10),
    new THREE.MeshBasicMaterial({color:0xffc23d,transparent:true,opacity:1,toneMapped:false,fog:false}));
  fb.position.copy(pos); scene.add(fb);
  explosions.push({m:fb,kind:'fire',t:0,life:0.5});
  const fl=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffcc66,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
  fl.scale.setScalar(3); fl.position.copy(pos); scene.add(fl);
  explosions.push({m:fl,kind:'flash',t:0,life:0.25});
  for(let i=0;i<7;i++){
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,opacity:0.55,depthWrite:false}));
    s.position.set(pos.x+R(-0.8,0.8),pos.y+R(0.1,0.9),pos.z+R(-0.8,0.8));
    s.scale.setScalar(R(1.2,2.1));
    scene.add(s);
    explosions.push({m:s,kind:'smoke',t:0,life:R(0.9,1.4),vy:R(0.8,1.6),g:R(1.5,3)});
  }
  if(pos.y<2.5){
    const ring=new THREE.Mesh(new THREE.RingGeometry(0.8,1.05,26).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:0xffcc88,transparent:true,opacity:0.7,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));
    ring.position.set(pos.x,0.06,pos.z); scene.add(ring);
    explosions.push({m:ring,kind:'ring',t:0,life:0.45});
  }
  // ФБ119: объёмные клубы + наземное кольцо пыли — общий облак plume (ФБ117, js/04); спрайты выше оставлены (быстрая фаза)
  if(window.STHAVEN&&window.STHAVEN.plume){ const P=window.STHAVEN.plume;
    for(let i=0;i<26;i++){ const a=R(0,6.283), core=i<16, sp=core?R(0.5,2.5):R(2.5,5.0);   // ФБ119c: 16 клубов «сердца» + 10 разлёт — плотная масса, а не разреженные пятна
      P(pos.x+Math.cos(a)*R(0.2,1.1),pos.y+R(0.2,1.4),pos.z+Math.sin(a)*R(0.2,1.1),Math.cos(a)*sp,core?R(1.5,3.5):R(2.5,5.0),Math.sin(a)*sp,R(1.6,2.6),R(2.2,3.4),R(2.6,3.6),0.10,0.095,0.09,0.9,1); }
    if(pos.y<2.5){ for(let i=0;i<18;i++){ const a=i/18*6.283+R(-0.17,0.17), sp=R(4,8);   // наземное кольцо пыли
      P(pos.x+Math.cos(a)*R(0.6,1.0),pos.y+R(0.1,0.5),pos.z+Math.sin(a)*R(0.6,1.0),Math.cos(a)*sp,R(0.3,1.2),Math.sin(a)*sp,R(1.6,2.4),R(2.6,3.8),R(1.6,2.4),0.42,0.38,0.33,0.8,0); } }
  }
  boomLight.position.set(pos.x,pos.y+0.6,pos.z);
  boomLight.intensity=8;
  addSparks(pos,null,0xffaa44,70); addSparks(pos,null,0xff5522,40);
  // тряска убывает с расстоянием до эпицентра: ракета, рванувшая за квартал, не должна
  // колотить камеру так же, как удар в метре от игрока (d=25 → ½ силы, d=80 → ~6%)
  const sdx=playerState.x-pos.x, sdy=playerState.y+1.2-pos.y, sdz=playerState.z-pos.z;
  const sk=1/(1+(sdx*sdx+sdy*sdy+sdz*sdz)/625);
  if(sk>0.02){ shake=Math.min(2,shake+1.6*sk); boomSound(); }
}
function boomDamage(pos,byPlayer){
  // взрыв рядом с проломной стеной или замком ворот пробивает их с пары попаданий
  const w=prison.weak;
  if(w && w.hp>0 && w.mesh.position.distanceTo(pos)<6){
    w.hp-=5; addSparks(w.mesh.position,null,0xcabfa8,20);
    if(w.hp<=0){ scene.remove(w.mesh); w.col.open=true; addSparks(w.mesh.position,null,0xcabfa8,32); showMsg('ПРОЛОМ ГОТОВ — БЕГИ С ВОЛЬНОЙ!'); }
  }
  const lk=prison.lock;
  if(lk && lk.hp>0 && lk.mesh.position.distanceTo(pos)<5){
    lk.hp=0; scene.remove(lk.mesh); prison.gateOpening=true; showMsg('ЗАМОК СБИТ — ВОРОТА ОТКРЫВАЮТСЯ');
  }
  for(const p of peds){
    // AUDIT-13: p.vis значит «сейчас рисуется» (фрустум-куллинг снимает группу с графа) — с ним взрыв
    // не убивал педов вне кадра камеры, стоящих в радиусе. Настоящий фильтр — проверка дистанции ниже
    // (6 м): итерация пула и так полная, segBlocked/killPed — только внутри радиуса.
    if(p.down>0) continue;
    const dx=p.g.position.x-pos.x, dy=(p.g.position.y+1)-pos.y, dz=p.g.position.z-pos.z;
    if(dx*dx+dy*dy+dz*dz<36){
      // СКВОЗЬ сплошную стену взрыв не убивает (проба R5: explodeAt сквозь перегородку
      // 0.14 м ронял педа и жал игроку hp). Сегмент эпицентр->грудь педа;
      // sg=true — стекло взрыв не держит (оно и так бьётся ниже, в цикле glassPanes)
      if(segBlocked(pos.x,pos.z,p.g.position.x,p.g.position.z,p.g.position.y+1,true)) continue;
      killPed(p,9,byPlayer);
    }
  }
  for(let i=0;i<glassPanes.length;i++){
    const gp=glassPanes[i];
    if(!gp.broken && gp.mesh.position.distanceTo(pos)<5) breakGlass(i,gp.mesh.position);
  }
  const dx=playerState.x-pos.x, dy=(playerState.y+1.2)-pos.y, dz=playerState.z-pos.z;
  // тот же гейт стены для игрока: сплошная стена между эпицентром и игроком спасает от удной волны
  if(dx*dx+dy*dy+dz*dz<20 && !segBlocked(pos.x,pos.z,playerState.x,playerState.z,playerState.y+1.2,true)) damagePlayer(55,'boom');
}
// машины рядом с эпицентром взрываются: движущиеся обгорают на месте,
// припаркованные пересобираются без себя и заменяются остовом
// --- ПЛАМЯ (фидбек «пожар днём слабо видно»): НЕ аддитивный спрайт — в ясном небе
// он выцветал в белое даже с toneMapped:false. Группа из трёх конусов MeshBasic
// toneMapped:false (плоский насыщенный цвет от солнца не зависит) + оранжевый
// диск-залив на земле. Геометрии/материалы общие — пожаров мало. Масштаб группы:
// 0.8 — язычки с 20% кузова, 1.25 — полный пожар; дрожит и садится на землю в
// цикле машин (14_main).
const fireConeG=new THREE.ConeGeometry(0.5,1.4,7), fireCone2G=new THREE.ConeGeometry(0.32,1.0,7), fireCone3G=new THREE.ConeGeometry(0.26,0.7,6);
const fireDiscG=new THREE.CircleGeometry(2.3,14);
const fireOuterMat=new THREE.MeshBasicMaterial({color:0xff5000,toneMapped:false});
const fireCoreMat=new THREE.MeshBasicMaterial({color:0xffc23a,toneMapped:false});
const fireDiscMat=new THREE.MeshBasicMaterial({color:0xff6210,toneMapped:false,transparent:true,opacity:0.52,depthWrite:false});
function makeFire(){
  const g=new THREE.Group();
  const c1=new THREE.Mesh(fireConeG,fireOuterMat); c1.position.set(1.5,1.62,0.28); c1.rotation.z=0.12; g.add(c1);
  const c2=new THREE.Mesh(fireCone2G,fireCoreMat); c2.position.set(1.42,1.32,-0.22); c2.rotation.z=-0.1; g.add(c2);
  const c3=new THREE.Mesh(fireCone3G,fireOuterMat); c3.position.set(1.74,1.15,0.05); c3.rotation.z=0.3; g.add(c3);
  const disc=new THREE.Mesh(fireDiscG,fireDiscMat); disc.rotation.x=-Math.PI/2; disc.position.set(0.6,0.24,0); g.add(disc);
  return g;
}
function dmgCar(c,d,hx,hz,byPlayer){   // прочность кузова: сильный удар/погоня грызут hp; 0 → пожар (СТО чинит); hx,hz — куда пришёлся удар (мир); byPlayer — автор урона (по умолчанию игрок): кто поджёг, тот и автор взрыва
  if(!c||c.dead) return;
  if(c.carHp===undefined) c.carHp=100;
  const was=c.carHp;
  if(c.van) d*=0.7;   // инкассатор — бронированный (п.8): пули/удары на 30% слабее (пистолет ~20 выстрелов)
  c.carHp-=d;
  if(d>=1.5&&c.bodyG) carDent(c,d,hx,hz);   // вмятина/капот/бампер/трещины (п.4)
  if(was>15&&c.carHp<=15&&driving===c) showMsg('ТАЧКА РАЗБИТА — ТЯГА УПАЛА. СТО: РЕМОНТ (R)',4);
  // ЯЗЫЧКИ ПЛАМЕНИ с 20% (фидбек «дым неочевидный»): огонь видно ЗАДОЛГО до
  // взрыва, а не только последние 2.6 с; при нуле тот же спрайт разгорается
  if(c.carHp<=20&&c.fireSpr===undefined){
    c.fireSpr=makeFire(); c.fireSpr.scale.setScalar(0.8); c.g.add(c.fireSpr);
    if(driving===c) showMsg('ТАЧКА ЗАНИМАЕТСЯ — СТО: РЕМОНТ (R)',4);
  }
  if(c.carHp<=0){ c.carHp=0;
    if(c.fireT===undefined){ c.fireT=5.2; c.fireByPlayer=byPlayer!==false;   // автор пожара — для атрибуции взрыва (аудит: чужой пожар вешал звёзды на игрока); 5.2 с выбраться (фидбек «взрывается слишком быстро»: 2.6 не хватало — дверь + выход в панике)
      if(c.fireSpr) c.fireSpr.scale.setScalar(1.25);
      else { c.fireSpr=makeFire(); c.fireSpr.scale.setScalar(1.25); c.g.add(c.fireSpr); }
      if(driving===c) showMsg('ДВИГАТЕЛЬ В ОГНЕ — ВАЛИ ИЗ МАШИНЫ!',4);
    }
  }
}
// AUDIT: общий путь «сгорела тачка → остов» — дублировался в carBurnOut и vehicleBoomCheck и
// расходился (урон седоку 65/85, beacon-проверка была только там). Хелпер: dead + флаги пожара/
// пламя + _smT + остов парковки + обработка седока (dmg — урон вызывающего, поведение не меняем) +
// обугливание с beacon-проверкой. explodeAt НЕ внутри: глубина/авторство у вызывающих разные.
function carBurnWreck(c,dmg){
  c.dead=true;
  delete c.fireT; delete c.fireByPlayer; c._smT=0;
  if(c.fireSpr){ c.g.remove(c.fireSpr); c.fireSpr=undefined; }   // геометрии/материалы пламени общие — только снять группу
  if(c.parkedDyne&&c.rec){ c.rec.dead=true; parkLand(c); c.rec.col.open=true;   // летящую паркованную сносит взрывом: остов вместо полёта, rec помечен мёртвым — остов не должен быть стеной
    const wrec=c.rec; const wreck=new THREE.Mesh(mkBox(4.4,0.8,1.9,wrec.x,0.45,wrec.z,1,1,false),charredMat);
    wreck.castShadow=true; scene.add(wreck); if(smallTargetsReady) smallTargets.push(wreck);
  }
  if(driving===c){ if(c.bike) bikeDismount(c); driving=null; carSpeed=0; player.g.visible=true; raceCarBoom(c); damagePlayer(dmg,'boom'); }   // байк: седока — со остова ДО перекраски charredMat, иначе player.g навсегда ребёнок остова («воскрес, а персонажа не видно»)
  // у остова не светятся фары и не торчат световые конусы; мигалка тоже гаснет (AUDIT: beacon-проверка теперь общая)
  c.g.traverse(o=>{ if(o.isMesh&&(o.material===beamMat||o.material===headMat2||o.material===tailMat2||o.userData.beacon)){ o.visible=false; o.userData.burned=true; } });   // burned: 14_main не будет включать сгоревшие лучи обратно
  // AUDIT-25b: общий салон carInterior (03_cars) — ребёнок кузова при виде от 1-го лица; перекраска
  // charredMat обуглила бы салон ВСЕХ машин (один Group на всех, возвращается следующей машине).
  // Отсоединяем до перекраски: после взрыва driving=null, и 14_main снимает его с родителя сам.
  if(carInterior.parent===c.g) c.g.remove(carInterior);
  c.g.traverse(o=>{ if(o.isMesh&&o.visible) o.material=charredMat; });
}
function carBurnOut(c){   // hp 0 → взрыв: остов, как от ракеты (общий путь vehicleBoomCheck)
  const fireBy=c.fireByPlayer;   // авторство читаем ДО удаления свойств (delete выше стирал бы признак до взрыва)
  carBurnWreck(c,65);
  explodeAt(c.g.position,1,fireBy);   // авторство пожара: чужой пожар взрывается НЕ как рука игрока
}
function vehicleBoomCheck(pos,depth,byPlayer){
  for(const c of cars){
    if(c.dead||raceHideCar(c)) continue;
    if(c.g.position.distanceTo(pos)<6){
      carBurnWreck(c,85);   // AUDIT: общий остов-путь (dead+флаги+пламя+остов парковки+седок+обугливание); цепное убийство: флаги/пламя горящей тачки не переживают остов (аудит-2)
      explodeAt(c.g.position,depth+1,byPlayer);
      return;
    }
  }
  for(const pc of parkedCars){
    if(pc.dead) continue;
    const dx=pc.x-pos.x, dz=pc.z-pos.z;
    if(dx*dx+dz*dz<30){
      destroyParkedCar(pc);
      explodeAt(new THREE.Vector3(pc.x,0.7,pc.z),depth+1,byPlayer);
      return;
    }
  }
}
function explodeAt(pos,depth,byPlayer){
  panicAt(pos.x,pos.z,46,'boom');   // взрыв — вся улица разбегается
  depth=depth||0;
  boomFx(pos); boomDamage(pos,byPlayer);   // по умолчанию взрыв игрока (граната/ракета/цепь); Арасака зовёт с false
  if(depth<2) vehicleBoomCheck(pos,depth,byPlayer);
}

