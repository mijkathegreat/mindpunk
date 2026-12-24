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
const jetFlame=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.45,8), new THREE.MeshStandardMaterial({color:0x000000,emissive:0xff9a40,emissiveIntensity:3.2,toneMapped:false}));   // ФБ105-8: emissive HDR в G-buffer — bright-pass bloom (порог 0.78) его берёт в обоих режимах; аддитивный basic с luminance ~0.6 не блинцевал
jetFlame.rotation.x=Math.PI; jetFlame.position.set(0,0.72,0); jetFlame.visible=false;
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
const rocketFlameMat=new THREE.MeshStandardMaterial({color:0x000000,emissive:0xff8830,emissiveIntensity:3.2,toneMapped:false});   // ФБ105-8: emissive HDR в G-buffer (bloom в обоих режимах); был аддитивный SpriteMaterial — bright-pass его не берёт
const rocketFlameGeo=new THREE.SphereGeometry(0.16,8,6);
function fireRocket(){
  const mp=muzzle.getWorldPosition(new THREE.Vector3());
  ray.setFromCamera(aimV2,camera);
  const dir=ray.ray.direction.clone();
  const m=new THREE.Group();
  m.add(new THREE.Mesh(rocketBodyGeo,gunMetal));
  const fl=new THREE.Mesh(rocketFlameGeo,rocketFlameMat); // ФБ53/ФБ105-8: факел на ОБЩЕМ материале — был свой материал на залп; меш вместо спрайта — bloom bright-pass (ФБ105-8)
  fl.scale.setScalar(0.8); fl.position.z=-0.32;
  m.add(fl);
  m.position.copy(mp);
  m.lookAt(mp.clone().add(dir));
  scene.add(m);
  rockets.push({m,v:dir.multiplyScalar(34),t:0,trT:0});   // trT — тик следа ракеты (деко-16)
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

