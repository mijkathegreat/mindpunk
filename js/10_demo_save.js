// ============================================================
// NEON GRID — 10_demo_save: ядерка Arasaka, спецперсонаж, сохранение/загрузка
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// ARASAKA DEMOLITION — «маленькая ядерка» по кнопке 6
// (зашита отдельной системой: позже к этому финалу привязывается квест,
//  вызов просто arasakaDetonate() из скрипта миссии)
// Башня — мерж-меши; при срыве они убираются из сцены/коллизий/рейкастов,
// а облако осколков — два InstancedMesh (корпус + красные кромки): ~310 кусков
// это 2 draw call вместо 310. Физика: разлет радиально от эпицентра с задержкой
// «волны» (чем выше и дальше — тем позже срывается), гравитация, кувыркание,
// посадка. После посадки всё запекается в один статичный меш + обломочные
// коллайдеры (квантованы 9-метровыми ячейками, чтобы не раздувать colliderRects)
// и обновляется подложка миникарты.
// ============================================================
const ARB={on:false,t:0,baked:false,chunks:[],redChunks:[],inst:null,instR:null,banners:[],
  fireCore:null,column:null,ring1:null,ring2:null,ring2Done:false,cloud:[],emberPts:null,
  emberPos:null,emberV:null,emberT:0,nf:null,scorch:null,scorchRim:null,
  fxReady:false,preFx:[],torn:[],carQ:[],parkQ:[],pedQ:[]};
// Отсчёт 3-2-1 перед ядеркой: тяжёлое создание (осколки, InstancedMesh, весь визуал,
// звуковые буферы, компиляция шейдеров) размазано по отсчёту — в кадр взрыва не попадает
// ни одной генерации, поэтому нет фриза
const NARM={on:false,t:0,stage:0,phase:0,el:null};
const _abM=new THREE.Matrix4(), _abP=new THREE.Vector3(), _abS=new THREE.Vector3(),
  _abQ=new THREE.Quaternion(), _abE=new THREE.Euler();
function arbPushChunk(arr,x,y,z,w,h,d,EX,EY,EZ,boost){
  const dx=x-EX, dy=y-EY, dz=z-EZ, dd=Math.hypot(dx,dy,dz)||1;
  // у эпицентра — максимальный разлёт, к верхушке — меньше прямого толчка,
  // зато большая «падающая» составляющая (верх оседает, а не выстреливает)
  // 30% кусков — короткий бросок: у подножия образуется естественная насыпь, а не кольцо
  const sp=(Math.random()<0.32? R(4,14) : Math.min(55,75*Math.exp(-dd/55)+9+R(0,9)))*boost;
  arr.push({x,y,z,w,h,d,
    vx:dx/dd*sp+R(-4,4), vy:dy/dd*sp*0.6+y*0.10+R(2,10), vz:dz/dd*sp+R(-4,4),
    wx:R(-5,5), wy:R(-5,5), wz:R(-5,5),
    q:new THREE.Quaternion(), delay:dd*0.0045+R(0,0.25), landed:false,
    rB:0.5*Math.sqrt(w*w+h*h+d*d)});   // bounding sphere: столкновения в полёте
}
function arbSpawnRing(EX,EZ,rad,life,color){
  const r=new THREE.Mesh(new THREE.RingGeometry(0.94,1.12,48).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:0.8,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));
  r.position.set(EX,0.12,EZ); r.scale.setScalar(rad); r.userData.life=life; r.userData.rad=rad; scene.add(r);
  return r;
}
function arbStepRing(o,key,dt){ // разгон и гашение ударного кольца
  const r=o[key]; r.userData.t=(r.userData.t||0)+dt;
  const k=Math.min(1,r.userData.t/r.userData.life);
  r.scale.setScalar(r.userData.rad*(1+k*k*55)); r.material.opacity=0.8*(1-k);
  if(k>=1){ scene.remove(r); r.geometry.dispose(); r.material.dispose(); o[key]=null; }
}
// Генерация шумовых буферов вынесена из detonateSound: ~230 тыс. сэмплов считались
// в кадре взрыва — теперь это делает narmSoundPrep во время отсчёта 3-2-1
let narmSnd=null;
function narmSoundPrep(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const sr=actx.sampleRate;
  const len=Math.floor(sr*2.4), buf=actx.createBuffer(1,len,sr), d=buf.getChannelData(0);
  for(let i=0;i<len;i++){ const k=i/len; d[i]=(Math.random()*2-1)*Math.pow(1-k,1.15)*(k<0.02?k/0.02:1); }
  const len2=Math.floor(sr*1.2), buf2=actx.createBuffer(1,len2,sr), d2=buf2.getChannelData(0);
  for(let i=0;i<len2;i++){ const k=i/len2; d2[i]=(Math.random()*2-1)*Math.pow(1-k,2.2)*(k<0.05?k/0.05:1); }
  narmSnd={buf,buf2};
}catch(e){} }
function narmBeep(hi){ try{   // короткий бип отсчёта; последний — выше и пронзительнее
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime, o=actx.createOscillator(), g=actx.createGain();
  o.type='square'; o.frequency.value=hi?1150:620;
  g.gain.setValueAtTime(0.12,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.22);
  o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0+0.24);
}catch(e){} }
function detonateSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  if(!narmSnd) narmSoundPrep();   // детонация без отсчёта (скриптом миссии) — считаем на месте
  const t0=actx.currentTime;
  // ударная волна: длинный шум со свипом вниз + сабовый под ударом
  const src=actx.createBufferSource(); src.buffer=narmSnd.buf;
  const f=actx.createBiquadFilter(); f.type='lowpass';
  f.frequency.setValueAtTime(2400,t0); f.frequency.exponentialRampToValueAtTime(60,t0+2.0);
  const g=actx.createGain(); g.gain.setValueAtTime(0.9,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+2.4);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
  const o=actx.createOscillator(), og=actx.createGain(); o.type='sine';
  o.frequency.setValueAtTime(80,t0); o.frequency.exponentialRampToValueAtTime(18,t0+1.8);
  og.gain.setValueAtTime(0.8,t0); og.gain.exponentialRampToValueAtTime(0.001,t0+2.2);
  o.connect(og); og.connect(actx.destination); o.start(t0); o.stop(t0+2.3);
  // эхо хлопка по дальним стенам (отдельным отрезком через ~0.8 с)
  const src2=actx.createBufferSource(); src2.buffer=narmSnd.buf2;
  const f2=actx.createBiquadFilter(); f2.type='lowpass'; f2.frequency.value=180;
  const g2=actx.createGain(); g2.gain.setValueAtTime(0.22,t0+0.8); g2.gain.exponentialRampToValueAtTime(0.001,t0+2.0);
  src2.connect(f2); f2.connect(g2); g2.connect(actx.destination); src2.start(t0+0.8);
}catch(e){} }
function arasakaDetonate(){
  if(arasaka.dead||!arasaka.boxes) return;
  arasaka.dead=true; ARB.on=true; ARB.t=0;
  ARB.hf={HN:40,HS:3.6,H0:20,H:new Float32Array(1600)};   // 144×144 м вокруг башни
  const boxes=arasaka.boxes;
  const EX=boxes[1].cx, EZ=boxes[1].cz, EY=PLAT_H+24;   // эпицентр внутри главной плиты
  // --- срыв башни: меши из сцены и из smallTargets (иначе лучи били бы по «призракам»),
  //     коллайдеры гасятся (обломочные появятся при запекании) ---
  for(const m of [arasaka.mesh,arasaka.redMesh,arasaka.inMesh,arasaka.inRedMesh]){ if(!m) continue; scene.remove(m);
    if(m.geometry) m.geometry.dispose();
    const si=smallTargets.indexOf(m); if(si>=0) smallTargets.splice(si,1);
    // интерьерные стены (>1500v) при загрузке классифицированы в bigMeshes — без этого
    // сплайса они оставались там «призраками»: фоллбэк-рейкаст бил по снятой со сцены геометрии
    const bi=bigMeshes.indexOf(m); if(bi>=0) bigMeshes.splice(bi,1); }
  // интерьерные вывески (отдельные мешы) — тоже срываем
  for(const m of arasaka.extraMeshes){ scene.remove(m); m.geometry.dispose(); if(m.material.map) m.material.map.dispose(); m.material.dispose(); }
  arasaka.extraMeshes.length=0;
  // интерьер не должен оставить невидимые полы/лифт: пол пентхауса, пол Микоши и кабина AELEV снимаются
  { const fi=floorRects.indexOf(arasaka.roomFloor); if(fi>=0) floorRects.splice(fi,1); }
  { const fi=floorRects.indexOf(arasaka.miFloor); if(fi>=0) floorRects.splice(fi,1); }
  { const fi=floorRects.indexOf(arasaka.crownFloor); if(fi>=0) floorRects.splice(fi,1); }   // АУДИТ-25a: крыша короны — невидимый пол над руинами после сноса башни
  { const fi=floorRects.indexOf(arasaka.wingRoof); if(fi>=0) floorRects.splice(fi,1); }   // ФБ95-2: крыши пристроек — тот же инвариант, что у crownFloor (АУДИТ-25a)
  { const fi=floorRects.indexOf(arasaka.slabRoof); if(fi>=0) floorRects.splice(fi,1); }
  for(const s of arasaka.slabs){ const i=slabRects.indexOf(s); if(i>=0) slabRects.splice(i,1); }
  arasaka.slabs.length=0;
  AELEV.shutdown();
  stopRock();
  if(ADAM&&!ADAM.dead){   // телохранитель гибнет вместе с башней: hp=0 обходит броню, dead — не воскресает.
    if(ADAM.down<=0){ ADAM.hp=0; killPed(ADAM,9,false); }   // Адам гибнет с башней — не рука игрока   // ФБ20: мёртвый Адам уже лежит (down=1e9) — убиваем с башней только живого (down<=0)
    ADAM.dead=true;
  }
  for(const c of arasaka.cols) c.open=true;
  // --- баннеры: лоскуты могли быть собраны ещё на отсчёте (скрытыми) — вскрываем;
  //     оригиналы снимаем в момент взрыва ---
  if(!ARB.torn.length) arbBuildTorn();
  for(const t of ARB.torn) t.m.visible=true;
  for(const b of arasaka.banners){ scene.remove(b); b.geometry.dispose(); }
  // --- осколки и визуал взрыва: при отсчёте 3-2-1 всё уже собрано и скомпилировано,
  //     здесь только «вскрытие» (visible=true) — ни одной генерации в кадре взрыва ---
  if(!ARB.inst) arbBuildChunks();          // детонация без отсчёта (миссия) — как раньше, но сразу
  ARB.inst.visible=!hideExterior; ARB.instR.visible=!hideExterior;
  arbBuildFx();
  for(const m of ARB.preFx) m.visible=true;
  ARB.nf=document.getElementById('nflash'); ARB.nf.style.opacity='1';
  // --- волна разрушений: машины/педы НЕ жжём в кадре взрыва — очередь с задержкой по
  //     дистанции разбирает updateArasakaBoom (2×traverse по машине и re-merge припаркованных
  //     в одном кадре и давали фриз на слабых машинах) ---
  ARB.carQ.length=0; ARB.parkQ.length=0; ARB.pedQ.length=0;
  for(const c of cars){
    if(c.dead) continue;
    const dx=c.g.position.x-EX, dz=c.g.position.z-EZ;
    if(dx*dx+dz*dz>48*48) continue;
    ARB.carQ.push({c,t:Math.hypot(dx,dz)*0.012+R(0,0.12)});
  }
  for(const pc of parkedCars){
    if(pc.dead) continue;
    const dx=pc.x-EX, dz=pc.z-EZ;
    if(dx*dx+dz*dz>48*48) continue;
    ARB.parkQ.push({pc,t:Math.hypot(dx,dz)*0.012+R(0,0.12)});
  }
  for(const p of peds){
    if(p===ADAM||p.down>0||!p.vis) continue;   // Адам уже сгорел выше
    const dx=p.g.position.x-EX, dy=p.g.position.y+1-EY, dz=p.g.position.z-EZ;
    const dd=Math.sqrt(dx*dx+dy*dy+dz*dz);
    if(dd<85) ARB.pedQ.push({p,t:dd*0.012+R(0,0.18)});
  }
  // --- игрок: урон по расстоянию; тряска — по той же формуле спадa, что и boomFx ---
  const pd=Math.hypot(playerState.x-EX,playerState.y+1-EY,playerState.z-EZ);
  if(pd<90) damagePlayer(Math.round(75*(1-pd/90))+8,'boom');
  const sk=1/(1+(pd*pd)/1600);
  shake=Math.min(2,shake+2.6*sk);
  boomLight.position.set(EX,EY+20,EZ); boomLight.intensity=150;   // одна и та же лампа, без новых светов
  detonateSound();
  // розыск за бойню не начисляем: звёзды на HUD только мешают смотреть, как падает башня
  clearWanted(); wantedTimer=0;
  showMsg('ARASAKA TOWER УНИЧТОЖЕНА',4.5);
}
// --- сгорание одной машины волной (вынесено из детонации: вызывает очередь) ---
function arbBurnCar(c){
  c.dead=true;
  delete c.fireT; delete c.fireByPlayer; if(c.fireSpr){ c.g.remove(c.fireSpr); c.fireSpr=undefined; }   // как в carBurnOut/vehicleBoomCheck (аудит-2)
  if(c.parkedDyne&&c.rec){ c.rec.dead=true; parkLand(c); c.rec.col.open=true;
    // остов, как в carBurnOut (09_player): сгоревшая парковка не исчезает бесследно
    const wrec=c.rec; const wreck=new THREE.Mesh(mkBox(4.4,0.8,1.9,wrec.x,0.45,wrec.z,1,1,false),charredMat);
    wreck.castShadow=true; scene.add(wreck); if(smallTargetsReady) smallTargets.push(wreck);
  }
  if(driving===c){ if(c.bike) bikeDismount(c); driving=null; carSpeed=0; player.g.visible=true; raceCarBoom(c); damagePlayer(70,'boom'); }   // седок байка — со остова (как в carBurnOut/vehicleBoomCheck)
  c.g.traverse(o=>{ if(o.isMesh&&(o.material===beamMat||o.material===headMat2||o.material===tailMat2||o.userData.beacon)){ o.visible=false; o.userData.burned=true; } });   // burned: 14_main не будет включать сгоревшие лучи обратно
  c.g.traverse(o=>{ if(o.isMesh&&o.visible) o.material=charredMat; });
  explodeAt(c.g.position,1,false);   // цепной взрыв волны — не игрок
}
// --- сборка облака осколков + InstancedMesh. Вызывается на «2» отсчёта (или прямо при
//     детонации без отсчёта). Инстансы добавлены НЕВИДИМЫМИ и стоят на местах кусков
//     башни — у куска свой delay, раньше времени он не сдвигается ---
// --- карта высот насыпи: кусок садится на ТЕКУЩУЮ поверхность (max пол, насыпь)
//     в момент своего падения — холм растёт сам во время обрушения, без финальной
//     пересборки (фидбек: цели-карта давали «спрессовывание» в конце) ---
function arbSurfAt(x,z){
  const hf=ARB.hf; if(!hf) return 0;
  const ix=Math.round(hf.H0+(x-339.8)/hf.HS), iz=Math.round(hf.H0+(z-234)/hf.HS);
  return (ix<0||iz<0||ix>=hf.HN||iz>=hf.HN)?0:hf.H[iz*hf.HN+ix];
}
function arbSurfPut(x,z,r,v){
  const hf=ARB.hf; if(!hf) return;
  const i0=Math.max(0,Math.round(hf.H0+(x-r-339.8)/hf.HS)), i1=Math.min(hf.HN-1,Math.round(hf.H0+(x+r-339.8)/hf.HS));
  const j0=Math.max(0,Math.round(hf.H0+(z-r-234)/hf.HS)), j1=Math.min(hf.HN-1,Math.round(hf.H0+(z+r-234)/hf.HS));
  for(let ii=i0;ii<=i1;ii++) for(let jj=j0;jj<=j1;jj++){
    const wx=339.8+(ii-hf.H0)*hf.HS, wz=234+(jj-hf.H0)*hf.HS;
    if((wx-x)*(wx-x)+(wz-z)*(wz-z)<=r*r){ const k=jj*hf.HN+ii; if(hf.H[k]<v) hf.H[k]=v; } }
}
function arbBuildChunks(){
  const boxes=arasaka.boxes;
  const EX=boxes[1].cx, EZ=boxes[1].cz, EY=PLAT_H+24;
  const CELL=[[5.4,8.4,3.6],[7.2,10.8,8.4],[4.8,11.4,6]];
  for(let bi=0;bi<3;bi++){
    const b=boxes[bi], h=b.f*3.6, cw=CELL[bi][0], ch=CELL[bi][1], cd=CELL[bi][2];
    const nx=Math.ceil(b.w/cw), ny=Math.ceil(h/ch), nz=Math.ceil(b.d/cd);
    const sw=b.w/nx, sh=h/ny, sd=b.d/nz;
    for(let ix=0;ix<nx;ix++)for(let iy=0;iy<ny;iy++)for(let iz=0;iz<nz;iz++)
      arbPushChunk(ARB.chunks,b.cx-b.w/2+(ix+0.5)*sw,PLAT_H+(iy+0.5)*sh,b.cz-b.d/2+(iz+0.5)*sd,
        sw*R(0.9,1.08),sh*R(0.9,1.08),sd*R(0.9,1.08),EX,EY,EZ,1);
  }
  for(let bi=0;bi<3;bi++){
    const b=boxes[bi], h=b.f*3.6, top=PLAT_H+h;
    const segW=Math.max(1,Math.floor(b.w/6)), segD=Math.max(1,Math.floor(b.d/6));
    for(let s=0;s<segW;s++){ const px=b.cx-b.w/2+(s+0.5)*b.w/segW;
      for(const zz of [b.cz-b.d/2,b.cz+b.d/2]) arbPushChunk(ARB.redChunks,px,top+0.18,zz,b.w/segW,0.3,0.42,EX,EY,EZ,1.3); }
    for(let s=0;s<segD;s++){ const pz=b.cz-b.d/2+(s+0.5)*b.d/segD;
      for(const xx of [b.cx-b.w/2,b.cx+b.w/2]) arbPushChunk(ARB.redChunks,xx,top+0.18,pz,0.42,0.3,b.d/segD,EX,EY,EZ,1.3); }
    if(bi===2){ const topB=PLAT_H+boxes[1].f*3.6, ribH=top-topB;
      for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1]])
        arbPushChunk(ARB.redChunks,b.cx+sx*(b.w/2-0.17),topB+ribH/2,b.cz+sz*(b.d/2-0.17),0.34,ribH,0.34,EX,EY,EZ,1.15); }
  }
  // --- InstancedMesh: всё облако осколков = 2 draw call ---
  ARB.inst=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),arasakaMat,ARB.chunks.length);
  ARB.inst.frustumCulled=false; ARB.inst.castShadow=false; ARB.inst.visible=false; scene.add(ARB.inst);   // culling по юниту-кубику иначе бы резал облако
  ARB.instR=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),arasakaRedMat,ARB.redChunks.length);
  ARB.instR.frustumCulled=false; ARB.instR.castShadow=false; ARB.instR.visible=false; scene.add(ARB.instR);
  // один общий массив для физики (concat в кадре запрещён инвариантом про аллокации)
  ARB.all=ARB.chunks.concat(ARB.redChunks);
  writeArbInst();   // стартовые матрицы: без них инстансы — нулевые кубы в нуле мира
}
// --- визуал взрыва (вспышка-ядро, столб, кольца, гриб, угли, выжженная земля).
//     Всё создаётся невидимым; arasakaDetonate вскрывает разом ---
function arbBuildFx(){
  if(ARB.fxReady) return;
  ARB.fxReady=true;
  const boxes=arasaka.boxes;
  const EX=boxes[1].cx, EZ=boxes[1].cz, EY=PLAT_H+24;
  const fb=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),
    new THREE.MeshBasicMaterial({color:0xfff3d0,transparent:true,opacity:1,toneMapped:false,fog:false}));
  fb.position.set(EX,EY,EZ); fb.visible=false; scene.add(fb); ARB.fireCore={m:fb,t:0}; ARB.preFx.push(fb);
  const col=new THREE.Mesh(new THREE.CylinderGeometry(2,7,1,10,1,true).translate(0,0.5,0),
    new THREE.MeshBasicMaterial({color:0xffb060,transparent:true,opacity:0.55,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));
  col.position.set(EX,PLAT_H,EZ); col.scale.set(3,4,3); col.visible=false; scene.add(col); ARB.column={m:col,t:0}; ARB.preFx.push(col);
  const r1=arbSpawnRing(EX,EZ,2,1.6,0xffe7b8); r1.visible=false; ARB.ring1=r1; ARB.preFx.push(r1);
  // гриб из спрайтов: 8 «нога» (растут вверх) + 6 «шапка» (расползаются на 90–120 м)
  for(let i=0;i<14;i++){
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,color:0x77706a,transparent:true,opacity:0,depthWrite:false,fog:true}));
    const cap=i>=8;
    s.position.set(EX+R(-6,6),cap?R(80,110):R(8,40),EZ+R(-6,6));
    s.scale.setScalar(cap?R(26,40):R(16,24));
    s.visible=false; scene.add(s);
    ARB.cloud.push({m:s,cap,cx:R(-1,1),cz:R(-1,1),rise:cap?R(0.1,1.2):R(16,24),
      grow:cap?R(3,6):R(2,4),t0:cap?R(0.9,1.6):R(0,0.4),t:0,life:cap?R(7,9):R(5,7)});
    ARB.preFx.push(s);
  }
  const N=320, pos=new Float32Array(N*3), vel=new Float32Array(N*3);
  for(let i=0;i<N;i++){
    const a=R(0,Math.PI*2), r=R(1,14);
    pos[i*3]=EX+Math.sin(a)*r; pos[i*3+1]=PLAT_H+R(1,90); pos[i*3+2]=EZ+Math.cos(a)*r;
    const sp=R(8,40); vel[i*3]=Math.sin(a)*sp; vel[i*3+1]=R(4,28); vel[i*3+2]=Math.cos(a)*sp;
  }
  const eg=new THREE.BufferGeometry(); eg.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const ep=new THREE.Points(eg,new THREE.PointsMaterial({map:glowT,color:0xff8c2f,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,size:4,sizeAttenuation:true,fog:false}));
  ep.frustumCulled=false; ep.visible=false; scene.add(ep);
  ARB.emberPts=ep; ARB.emberPos=pos; ARB.emberV=vel; ARB.emberT=0; ARB.preFx.push(ep);
  // --- выжженная земля + тлеющий обод (остаются навсегда) ---
  const sc=new THREE.Mesh(new THREE.CircleGeometry(46,40).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0x0d0806,transparent:true,opacity:0.92,fog:true}));
  sc.position.set(EX,PLAT_H+0.03,EZ); sc.visible=false; scene.add(sc); ARB.scorch=sc; ARB.preFx.push(sc);
  const rim=new THREE.Mesh(new THREE.RingGeometry(42,46,48).rotateX(-Math.PI/2),
    rawColorMat(new THREE.MeshBasicMaterial({color:0xd0111b,transparent:true,opacity:0.3,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}),'scorchRim')); // тот же «сырой» красный, что и кромки башни
  rim.position.set(EX,PLAT_H+0.04,EZ); rim.visible=false; scene.add(rim); ARB.scorchRim=rim; ARB.preFx.push(rim);
}
// --- сорванные баннеры: 4 половинки, UV-сдвиг чтобы буквы не растянуло. Собираются
//     скрытыми на «1» отсчёта; в кадре взрыва остаётся только visible=true ---
function arbBuildTorn(){
  const boxes=arasaka.boxes;
  const EX=boxes[1].cx, EZ=boxes[1].cz;
  for(const b of arasaka.banners){
    const hh=b.geometry.parameters.height;
    for(const half of [0,1]){
      const g=new THREE.PlaneGeometry(6,hh/2);
      const uv=g.attributes.uv; for(let i=0;i<uv.count;i++) uv.setY(i,uv.getY(i)*0.5+(half?0.5:0));
      // clone() не переносит шейдерный патч надёжно — делаем лоскут на своём «сыром»
      // материале (cacheKey одинаковый у всех четырёх → программа одна)
      const mm=new THREE.Mesh(g,rawColorMat(new THREE.MeshBasicMaterial({map:arasakaBannerMat.map,
        transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}),'arasakaTorn'));
      mm.position.set(b.position.x,b.position.y+(half?hh/4:-hh/4),b.position.z);
      mm.rotation.y=b.rotation.y; mm.visible=false; scene.add(mm);
      ARB.torn.push({m:mm,vx:(mm.position.x-EX)*0.06+R(-3,3),vz:(mm.position.z-EZ)*0.06+R(-3,3),
        vy:R(2,8),t:0,life:R(4,6)});
    }
  }
}
// --- отсчёт 3-2-1: цифры на экране + поэтапная пре-инициализация всего тяжёлого ---
function startNarm(){
  if(arasaka.dead||NARM.on||!arasaka.boxes) return;
  NARM.on=true; NARM.t=0; NARM.stage=0; NARM.phase=0;
  if(!NARM.el) NARM.el=document.getElementById('narm');
  NARM.el.style.opacity='1';
  showMsg('ЯДЕРНЫЙ ЗАРЯД АКТИВИРОВАН',2.6);
}
function updateNarm(dt){
  if(!NARM.on) return;
  NARM.t+=dt;
  const left=2.4-NARM.t;                       // 0.8 c на цифру
  if(left<=0){ NARM.on=false; NARM.el.style.opacity='0'; arasakaDetonate(); return; }
  const n=Math.ceil(left/0.8);
  if(n!==NARM.stage){ NARM.stage=n; NARM.el.textContent=n; narmBeep(n===1); }
  // фазы разгружены по цифрам, чтобы ни один кадр отсчёта не просел заметно
  if(NARM.phase<1){ narmSoundPrep(); NARM.phase=1; }                              // «3»: буферы звука
  if(NARM.phase<2&&NARM.stage<=2){ arbBuildChunks(); NARM.phase=2; }              // «2»: ~310 осколков + 2 InstancedMesh
  if(NARM.phase<3&&NARM.stage<=1){ arbBuildFx(); arbBuildTorn(); NARM.phase=3; }  // «1»: гриб/кольца/угли/лоскуты
  if(NARM.phase<4&&left<=0.3){ renderer.compile(scene,camera); NARM.phase=4; }    // прогрев шейдеров ДО взрыва
}
function bakeArasakaRuins(){
  ARB.baked=true;
  // осколки → один статичный меш на материал (перф возвращается к исходному)
  const geos=[], redGeos=[];
  for(const c of ARB.chunks){ const g=new THREE.BoxGeometry(c.w,c.h,c.d).toNonIndexed();   // mergeGeos ест только non-indexed
    g.applyMatrix4(_abM.compose(_abP.set(c.x,c.y,c.z),c.q,_abS.set(1,1,1))); geos.push(g); }
  for(const c of ARB.redChunks){ const g=new THREE.BoxGeometry(c.w,c.h,c.d).toNonIndexed();
    g.applyMatrix4(_abM.compose(_abP.set(c.x,c.y,c.z),c.q,_abS.set(1,1,1))); redGeos.push(g); }
  const ruinM=addMerged(geos,arasakaMat,true,false,true);   // ПЕРФ-P1: noStatic — результат присваивается
  const ruinR=addMerged(redGeos,arasakaRedMat,false,false,true);   // ПЕРФ-P1: noStatic — результат присваивается   // красные обломки продолжают светиться ночью
  // руины ОБЯЗАНЫ быть в списках целей: иначе пули/лучи летели сквозь кучу обломков
  // «как её нет» (проба R6). Классификация — та же, что при загрузочном scene.traverse:
  // >1500v -> bigMeshes (фоллбэк-рейкаст, boundingBox считаем — загрузочный цикл уже прошёл),
  // <=1500v -> smallTargets (первый пасс)
  for(const rm of [ruinM,ruinR]){ if(!rm) continue;
    if(rm.geometry.attributes.position.count>1500){ rm.geometry.computeBoundingBox(); bigMeshes.push(rm); }
    else smallTargets.push(rm); }
  scene.remove(ARB.inst); ARB.inst.geometry.dispose(); ARB.inst.dispose();
  scene.remove(ARB.instR); ARB.instR.geometry.dispose(); ARB.instR.dispose();
  ARB.inst=null; ARB.instR=null;
  // --- обломочные коллайдеры: квантуем 9-метровыми ячейками (300+ личных(rect) раздули бы
  //     blocked(), который и так обходит список на каждый тест) ---
  const cells={};
  for(const c of ARB.all){
    const kx=Math.floor(c.x/9), kz=Math.floor(c.z/9), k=kx+'|'+kz;
    let r=cells[k]; if(!r){ r=cells[k]={x0:kx*9,z0:kz*9,x1:kx*9+9,z1:kz*9+9,h:c.y+c.h/2}; }
    r.h=Math.max(r.h,c.y+c.h/2);
  }
  for(const k in cells){ const r=cells[k];
    if(r.h>PLAT_H+1.5) colliderRects.push({x0:r.x0,z0:r.z0,x1:r.x1,z1:r.z1,h:Math.min(r.h+0.5,PLAT_H+14)});
  }
  // --- миникарта: убрать footprint башни и перерисовать подложку с гарью ---
  for(const e of arasaka.mmEntries){ const k=drawBuild.indexOf(e); if(k>=0) drawBuild.splice(k,1); }
  drawMinimapBase();
  ARB.chunks.length=0; ARB.redChunks.length=0; ARB.all.length=0;
}
function writeArbInst(){
  for(let i=0;i<ARB.chunks.length;i++){ const c=ARB.chunks[i];
    _abM.compose(_abP.set(c.x,c.y,c.z),c.q,_abS.set(c.w,c.h,c.d)); ARB.inst.setMatrixAt(i,_abM); }
  for(let i=0;i<ARB.redChunks.length;i++){ const c=ARB.redChunks[i];
    _abM.compose(_abP.set(c.x,c.y,c.z),c.q,_abS.set(c.w,c.h,c.d)); ARB.instR.setMatrixAt(i,_abM); }
  ARB.inst.instanceMatrix.needsUpdate=true; ARB.instR.instanceMatrix.needsUpdate=true;
}
// --- Оседание обломков — фактический алгоритм: за кадр ОДИН проход, без итераций
//     и без PBD по углам коробок (такого кода нет — старый комментарий устарел).
//     Полёт: сферические прокси (rB — bounding sphere, O(n^2) на 306 кусках
//     ~0.5 мс/кадр), пересечения расталкиваются по радиусу (0.35 перекрытия
//     обоим). Посадка: на max(пол, ТЕКУЩАЯ поверхность насыпи arbSurfAt) — холм
//     растёт сам во время обрушения; из стен выталкивание blockedAt (≤12 шагов
//     по вектору разлёта). Матрицы пишутся каждый кадр (writeArbInst); bake —
//     после посадки всех кусков или страховки T>28 (bake обнуляет ARB.all —
//     писать после нельзя) ---
function updateArasakaBoom(dt){
  if(!ARB.on) return;
  ARB.t+=dt; const T=ARB.t;
  // ФБ119: пылевое основание гриба — клубы ОБЩЕГО облака plume (js/04). Инвариант «ни одной генерации
  // в кадре взрыва» держится: объект/шейдер plume существуют с загрузки, тут только запись в готовые массивы.
  if(T<3.2&&window.STHAVEN&&window.STHAVEN.plume){ const P=window.STHAVEN.plume, bx=arasaka.boxes[1], EX2=bx.cx, EZ2=bx.cz;
    ARB.plA=(ARB.plA||0)+dt;
    while(ARB.plA>0.07){ ARB.plA-=0.07;
      // кольцо пыли по земле: радиус растёт вместе с ударной волной
      const pa=R(0,6.283), pr=5+T*15+R(-3,3), pv=R(7,11);
      P(EX2+Math.cos(pa)*pr,PLAT_H+R(0.3,1.5),EZ2+Math.sin(pa)*pr,Math.cos(pa)*pv,R(0.8,2.2),Math.sin(pa)*pv,R(4,7),R(3,5),R(2.6,4.2),0.34,0.29,0.25,0.72);
      // нога гриба
      P(EX2+R(-5,5),PLAT_H+R(1,14),EZ2+R(-5,5),R(-1.5,1.5),R(12,20),R(-1.5,1.5),R(5,8),R(2.5,4),R(4.5,6.5),0.20,0.19,0.18,0.8);
    }
  }
  // --- очередь волны: до цели дошла ударная волна — вот теперь горим (1-2 объекта за кадр,
  //     а не все машины/педы разом: re-merge припаркованных тяжёлый) ---
  for(let i=ARB.carQ.length-1;i>=0;i--){ const q=ARB.carQ[i];
    if(T<q.t) continue;
    ARB.carQ.splice(i,1); if(!q.c.dead) arbBurnCar(q.c); }
  for(let i=ARB.parkQ.length-1;i>=0;i--){ const q=ARB.parkQ[i];
    if(T<q.t||q.pc.dead){ if(q.pc.dead) ARB.parkQ.splice(i,1); continue; }
    ARB.parkQ.splice(i,1);
    destroyParkedCar(q.pc); explodeAt(new THREE.Vector3(q.pc.x,0.7,q.pc.z),1,false); }
  for(let i=ARB.pedQ.length-1;i>=0;i--){ const q=ARB.pedQ[i];
    if(T<q.t) continue;
    ARB.pedQ.splice(i,1);
    if(!(q.p.down>0)&&q.p.vis&&!q.p.dead) killPed(q.p,9,false); }
  if(ARB.nf){
    if(T<2.6) ARB.nf.style.opacity=String(Math.max(0,1-T/1.8));
    else { ARB.nf.style.opacity='0'; ARB.nf=null; }   // один финальный стиль, дальше не трогаем DOM
  }
  // физика осколков (только пока InstancedMesh жив)
  if(ARB.inst){
    let allLanded=true;
    for(const c of ARB.all){
      if(c.landed) continue;
      if(T<c.delay){ allLanded=false; continue; }   // волна: кусок сидит на месте до своего delay
      c.vy-=16.5*dt; c.vx*=1-0.3*dt; c.vz*=1-0.3*dt;
      c.x+=c.vx*dt; c.y+=c.vy*dt; c.z+=c.vz*dt;
      if(c.x<MINX-15||c.x>MAXX+15||c.z<MINZ-15||c.z>MAXZ+15){ c.landed=true; continue; }
      _abE.set(c.wx*dt,c.wy*dt,c.wz*dt); _abQ.setFromEuler(_abE); c.q.multiply(_abQ);
      const gy=Math.max(groundY(c.x,c.z,c.y), arbSurfAt(c.x,c.z));   // пол или поверхность насыпи
      if(c.y-c.h*0.4<=gy){
        // приземлился. Если точка внутри стены дома — выталкиваем наружу по вектору
        // разлёта до свободного места (иначе кусок вмораживался в стену в случайной позе)
        let nx=c.vx, nz=c.vz; const nl=Math.hypot(nx,nz);
        if(nl>0.01){ nx/=nl; nz/=nl; } else { nx=c.x-339.8; nz=c.z-234; const l=Math.hypot(nx,nz)||1; nx/=l; nz/=l; }
        let px2=c.x, pz2=c.z, py2=Math.max(gy, arbSurfAt(px2,pz2));   // пол или насыпь
        for(let k=0;k<12&&blockedAt(px2,pz2,py2+0.8,false);k++){
          px2+=nx*1.7; pz2+=nz*1.7;
          if(px2<MINX-14||px2>MAXX+14||pz2<MINZ-14||pz2>MAXZ+14) break;
          py2=Math.max(groundY(px2,pz2,c.y+3), arbSurfAt(px2,pz2));
        }
        // финальная поза: кувырок в воздухе красив, финал — нет (панели на ребре,
        // балансирующие углы). Кусок ложится ПЛАШМЯ — тонкая ось вверх — с лёгким
        // случайным наклоном и рысканием; ~28% «прислонены» с сильным наклоном,
        // их край присыпан (центр занижен на четверть проекции)
        const thin=Math.min(c.w,c.h,c.d), big=Math.max(c.w,c.h,c.d);
        const hw0=Math.max(c.w,c.d)/2, hd0=Math.min(c.w,c.d)/2;
        const yaw2=R(0,6.283);
        const lean=Math.random()<0.28? R(0.35,0.7) : R(0.04,0.15);
        c.leanA=lean;
        const tx=R(-0.12,0.12), tz=R(-0.12,0.12);
        if(c.h<=c.w&&c.h<=c.d) _abE.set(tx,yaw2,tz,'YXZ');
        else if(c.w<=c.h&&c.w<=c.d) _abE.set(tx,yaw2,Math.PI/2+tz,'YXZ');
        else _abE.set(-Math.PI/2+tx,yaw2,tz,'YXZ');
        c.q.setFromEuler(_abE);
        c.x=px2; c.z=pz2;
        const sup=Math.max(py2, arbSurfAt(px2,pz2));
        c.y=sup+thin*0.42;                          // на насыпь/пол, чуть утопнув
        arbSurfPut(px2,pz2,hw0*0.9, c.y+(thin+big*Math.sin(c.leanA)*0.45)*0.6);   // кусок поднимает насыпь
        c.landed=true;
      } else allLanded=false;
      if(T>28) c.landed=true;   // страховка: одинокий кусок не должен висеть вечно
    }
    // столкновения в полёте: без них крупные куски 8-10 секунд пролетают
    // друг сквозь друга (фидбек «вминаются в течение всего обрушения»).
    // O(n^2) на 306 кусках ~0.5 мс/кадр — терпимо, сферы по bounding
    for(let pi=0;pi<ARB.all.length;pi++){ const a=ARB.all[pi]; if(a.landed) continue;
      for(let pj=pi+1;pj<ARB.all.length;pj++){ const b=ARB.all[pj]; if(b.landed) continue;
        const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z, rr=(a.rB+b.rB)*1.1;
        const d2=dx*dx+dy*dy+dz*dz; if(d2>=rr*rr||d2<1e-6) continue;
        const d=Math.sqrt(d2), push=(rr-d)/d*0.35;
        a.x-=dx*push; a.y-=dy*push; a.z-=dz*push;
        b.x+=dx*push; b.y+=dy*push; b.z+=dz*push;
      }
    }
    // всё село (или страховка 28 с) — запекаем руины: коллайдеры кучи, статичный меш,
    // миникарта; ежекадровый пересчёт матриц заканчивается (аудит: вызов bake потерян)
    if(allLanded||T>28) bakeArasakaRuins();
    else { writeArbInst();
      if(ARB.inst){ const v=!hideExterior; ARB.inst.visible=v; ARB.instR.visible=v; } }
  }
  // огненное ядро: быстрая раздувка, затухание
  if(ARB.fireCore){ const f=ARB.fireCore; f.t+=dt; const k=Math.min(1,f.t/3.2);
    const e=1-(1-k)*(1-k);
    f.m.scale.setScalar(4+92*e); f.m.material.opacity=Math.max(0,1-k*k);
    f.m.material.color.copy(FIRE_A).lerp(FIRE_B,k);
    if(k>=1){ scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); ARB.fireCore=null; } }
  // столб тянется вверх
  if(ARB.column){ const c=ARB.column; c.t+=dt; const k=Math.min(1,c.t/4.5);
    c.m.scale.set(2+k*10,6+k*130,2+k*10); c.m.material.opacity=0.55*(1-k);
    if(k>=1){ scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose(); ARB.column=null; } }
  // ударные кольца (второе — с задержкой, шире и слабее)
  if(ARB.ring1) arbStepRing(ARB,'ring1',dt);
  if(ARB.ring2) arbStepRing(ARB,'ring2',dt);
  // второе кольцо — ровно одно, с задержкой; без done-флага оно бы возрождалось после смерти
  if(!ARB.ring2&&!ARB.ring2Done&&T>0.4&&ARB.scorch){ ARB.ring2=arbSpawnRing(ARB.scorch.position.x,ARB.scorch.position.z,4,2.2,0xffaa66); ARB.ring2Done=true; }
  // гриб: спрайты-нога растут вверх, шапка расползается
  for(let i=ARB.cloud.length-1;i>=0;i--){ const s=ARB.cloud[i]; s.t+=dt;
    if(s.t<s.t0) continue;
    const k=Math.min(1,(s.t-s.t0)/s.life);
    s.m.position.y+=s.rise*dt;
    s.m.position.x+=s.cx*(s.cap?7:1.5)*dt; s.m.position.z+=s.cz*(s.cap?7:1.5)*dt;
    s.m.scale.setScalar(s.m.scale.x+s.grow*dt);
    s.m.material.opacity=0.55*(1-k)*Math.min(1,(s.t-s.t0)/0.7);
    if(k>=1){ scene.remove(s.m); s.m.material.dispose(); ARB.cloud.splice(i,1); } }
  // угли
  if(ARB.emberPts){ ARB.emberT+=dt; const pos=ARB.emberPos, v=ARB.emberV;
    for(let i=0;i<pos.length;i+=3){
      pos[i]+=v[i]*dt; pos[i+1]+=v[i+1]*dt; pos[i+2]+=v[i+2]*dt;
      v[i+1]-=7*dt; v[i]*=1-0.35*dt; v[i+2]*=1-0.35*dt;
    }
    ARB.emberPts.geometry.attributes.position.needsUpdate=true;
    ARB.emberPts.material.opacity=Math.max(0,1-ARB.emberT/6);
    if(ARB.emberT>6.2){ scene.remove(ARB.emberPts); ARB.emberPts.geometry.dispose(); ARB.emberPts.material.dispose(); ARB.emberPts=null; } }
  // сорванные баннеры: планируют вниз с кувырком, в конце гаснут
  for(let i=ARB.torn.length-1;i>=0;i--){ const b=ARB.torn[i]; b.t+=dt;
    b.vy-=10*dt; b.vx*=1-0.45*dt; b.vz*=1-0.45*dt;
    b.m.position.x+=b.vx*dt; b.m.position.y+=b.vy*dt; b.m.position.z+=b.vz*dt;
    b.m.rotation.z+=Math.sin(b.t*5.5)*dt*2.5; b.m.rotation.x=Math.sin(b.t*3)*0.4;
    if(b.t>b.life-1.5) b.m.material.opacity=0.85*Math.max(0,1-(b.t-(b.life-1.5))/1.5);
    const gy=groundY(b.m.position.x,b.m.position.z,b.m.position.y);
    if(b.m.position.y<gy+1&&b.t>0.8) b.m.position.y=gy+1,b.vy=Math.abs(b.vy)*0.25;
    if(b.t>b.life){ scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); ARB.torn.splice(i,1); } }
  // всё догорело — выключаем систему (выжиженная площадь остаётcя в сцене навсегда)
  if(ARB.baked&&!ARB.fireCore&&!ARB.column&&!ARB.ring1&&!ARB.ring2&&
     ARB.cloud.length===0&&!ARB.emberPts&&ARB.torn.length===0) ARB.on=false;
}
// След ракеты (деко-16): пул из 8 аддитивных glowT-спрайтов — в полёте ноль аллокаций.
// Текстура glowT общая — НЕ диспозить. Объекты ВСЕГДА в сцене, мёртвые — visible=false.
const rkTrail=[]; let rkTrailI=0;
for(let i=0;i<8;i++){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xd9c6b0,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
  s.visible=false; scene.add(s); rkTrail.push({s,t:0,on:false});
}
function rkTrailPlace(pos){
  const tr=rkTrail[rkTrailI]; rkTrailI=(rkTrailI+1)%rkTrail.length;
  tr.s.position.copy(pos); tr.s.scale.setScalar(0.4); tr.s.material.opacity=0.5;
  tr.t=0; tr.on=true; tr.s.visible=true;
}
function updateRockets(dt){
  for(let i=rockets.length-1;i>=0;i--){
    const r=rockets[i]; r.t+=dt;
    if(r.fl){ const fz3=1+0.14*Math.sin(r.t*47.0)+0.08*Math.sin(r.t*91.0); r.fl.scale.set(1+0.05*Math.sin(r.t*61.0),1+0.05*Math.cos(r.t*53.0),fz3); }   // ФБ109-3: мерцание языка ракеты
    // след: раз в ~40 мс полёта ставим один спрайт в позицию ракеты (деко-16)
    r.trT+=dt;
    while(r.trT>=0.04){ r.trT-=0.04; rkTrailPlace(r.m.position); }
    const steps=Math.max(1,Math.ceil(34*dt/0.4));
    let boom=false;
    for(let k=0;k<steps&&!boom;k++){
      const ox=r.m.position.x, oy=r.m.position.y, oz=r.m.position.z;   // начало сегмента — для LOS-гейта стены
      r.m.position.addScaledVector(r.v,dt/steps);
      const p=r.m.position;
      // Стена — СЕГМЕНТОМ old->new: точечная проба на шаге до 0.4 м туннелировала
      // перегородку 0.14 м (проба R4). sg=false: стекло ракету тоже держит (как и раньше)
      if(segBlocked(ox,oz,p.x,p.z,(oy+p.y)/2,false)){ boom=true; break; }
      // Посадка на пол/землю: перекрытия (floorRects) — НЕ коллайдеры, и ракета раньше
      // сверлила все этажи и взрывалась у земли (проба R3). groundY с found-флагом
      // (Микоши -4.2); только при движении ВНИЗ — летящая вверх не детонирует на плите выше
      if(p.y<0.05||blockedAt(p.x,p.z,p.y,false)){ boom=true; break; }
      if(r.v.y<0 && p.y<=groundY(p.x,p.z,p.y+0.3)){ boom=true; break; }
      // прямое попадание в машину
      for(const c of cars){
        // Аудит-5: машина стрелка пропускается — ракета, запущенная за рулём,
        // раньше сразу попадала в свою машину (дуло внутри корпуса) и убивала игрока
        if(c.dead||raceHideCar(c)||c===driving) continue;
        const dx=c.g.position.x-p.x, dz=c.g.position.z-p.z, dy=0.8-p.y;
        if(dx*dx+dz*dz+dy*dy<3.2){ boom=true; break; }
      }
      if(boom) break;
      for(let ai=0;ai<activePeds.length;ai++){
        const pd=activePeds[ai];
        if(pd.down>0) continue;
        const dx=pd.g.position.x-p.x, dy=(pd.g.position.y+1)-p.y, dz=pd.g.position.z-p.z;
        if(dx*dx+dy*dy+dz*dz<1.4){ boom=true; break; }
      }
    }
    // припаркованные проверяем раз в кадр (их ~370)
    if(!boom){
      const pp=r.m.position;
      for(const pc of parkedCars){
        if(pc.dead) continue;
        const dx=pc.x-pp.x, dz=pc.z-pp.z, dy=0.7-pp.y;
        if(dx*dx+dz*dz+dy*dy<3.5){ boom=true; break; }
      }
    }
    // ФБ72-1: срок жизни 4 с -> 10 с и по истечении — ВЗРЫВ на месте, а не молчаливое удаление:
    // старый код снимал ракету без взрыва на t>4 (≈136 м от дула — «улетает и исчезает на глазах у земли»).
    // ФБ72-1: срок жизни 4 с -> 10 с и по истечении — ВЗРЫВ на месте, а не молчаливое удаление:
    // старый код снимал ракету без взрыва на t>4 (≈136 м от дула — «улетает и исчезает на глазах у земли»).
    // ФБ75: откат ФБ74-1 (тихое исчезновение) — фидбек «возвращается потом» был про ракету
    // STARHAVEN, не про оружие; поведение оружия = ФБ72.
    if(r.t>10) boom=true;
    if(boom){
      explodeAt(r.m.position);
      scene.remove(r.m);
      rockets.splice(i,1);
    }
  }
  // затухание следа: 0.4 с, scale 0.4→0.9, opacity 0.5→0 (деко-16)
  for(const tr of rkTrail){ if(!tr.on) continue; tr.t+=dt; const k=tr.t/0.4;
    if(k>=1){ tr.on=false; tr.s.visible=false; continue; }
    tr.s.scale.setScalar(0.4+0.5*k); tr.s.material.opacity=0.5*(1-k); }
}

const gunFlash=new THREE.PointLight(0xffc873,0,7,1.8); scene.add(gunFlash);
// Дуловая вспышка-спрайт (КОНТРАКТ MUZZLE): 3 аддитивных glowT-спрайта у якоря дула —
// выстрел виден в первом лице/ночью. Световых источников НЕ добавляет (инвариант: число
// светов константно). Затухание делает 14_main: opacity=CL(t/0.05,0,1)*0.9 — тут только установка.
const MUZZLE={t:0,i:0,spr:[]};
for(let i=0;i<3;i++){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffc873,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
  s.visible=false; scene.add(s); MUZZLE.spr.push(s);
}
function muzzleFlash(mp){   // mp — мировые координаты якоря дула (getWorldPosition)
  const s=MUZZLE.spr[MUZZLE.i]; MUZZLE.i=(MUZZLE.i+1)%MUZZLE.spr.length;
  const rz=R(0,6.283);   // случайный поворот: у спрайта визуально значим material.rotation (object.rotation.z тоже ставим)
  s.position.copy(mp); s.scale.setScalar(R(0.5,0.9)); s.rotation.z=rz; s.material.rotation=rz;
  s.material.opacity=0.9; s.visible=true; MUZZLE.t=0.05;
}
for(let i=0;i<peds.length;i++){ peds[i].g.userData.pedIdx=i; peds[i].sh=true; peds[i].vis=true; }
for(let i=0;i<cars.length;i++) cars[i].g.userData.carIdx=i;
const ray=new THREE.Raycaster(); ray.far=60; ray.layers.enable(3);   // ФБ105-2: Raycaster тестирует object.layers — over-слой tile (витраж/щит) на layer 3: пули проходили сквозь стекло НЕ разбивая (в форварде layer 0 — ломалось)
const aimV2=new THREE.Vector2(0,0);
const excludeObjs=new Set([player.g,blob,headGlowP,tailGlowP,skyMesh]);
function isExcluded(o){ let cur=o; while(cur){ if(excludeObjs.has(cur)) return true; cur=cur.parent; } return false; }
// Мешей у толпы ~19000 (2600 педов × ~7 частей). Кладать их в общий список
// нельзя: каждый выстрел проверял бы лучом все 19000 объектов. Статика — в
// smallTargets, педы отбираются по дистанции отдельно (pedTargets).
const smallTargets=[], bigMeshes=[];
function isPedMesh(o){ let cur=o; while(cur){ if(cur.userData.isPedRoot) return true; cur=cur.parent; } return false; }
scene.traverse(o=>{ if(o.isMesh && !o.userData.noHit && !isExcluded(o) && !isPedMesh(o)){
  if(o.geometry.attributes.position.count>1500) bigMeshes.push(o); else smallTargets.push(o); } });
smallTargetsReady=true;
const pedTargets=[];
for(const m of bigMeshes) m.geometry.computeBoundingBox();
const tmpV3=new THREE.Vector3();
// ============================================================
// AUDIT-MP-6 (mindpunk-аудит): разборка попаданий пули — хелперы.
// 6A корень «пули проходят сквозь кузова (~40% засчитывается)»: пред-фильтр
// bigMeshes сверял МИРОВОЙ луч с ЛОКАЛЬНЫМ боксом (geometry.boundingBox) —
// у меша с трансформом (кузов машины в группе: ВСЕ кузова кита >1500 вершин,
// probed AMODELS sedan 2016 / truck 2160 / suv 2763 — поэтому в bigMeshes)
// бокс сидит у начала координат кита, мировой луч его почти не пересекал =
// кузов для пули отсутствовал; засчитывались стёкла/оптика/колёса (smallTargets).
// Идиома — из самого Mesh.raycast r128: луч переводится в локальное пространство
// обратной матрицей; identity-матрица (мировые merged-статики — большинство
// bigMeshes) проверяется напрямую: мировая плита==локальная.
// 6B «из грузовика игрок расстреливает свою кабину (12 выстрелов -96%)»: пуля
// игнорирует МАШИНУ, В КОТОРОЙ игрок едет (своя машина не цель own-выстрела).
// 6C «пули пробивают крупные стены, если за ними есть цель»: bigMeshes раньше
// raycastились только при ПОЛНОМ промахе small/ped-целей — пешеход за фасадом
// умирал сквозь стену. Дешёвый сегмент-гейт (идиома биты/спецударов segBlocked
// по коллайдерам, 2D+высота) решает, есть ли между выстрелом и целью стена;
// точка рикошета ищет wallHit с far, обрезанным дистанцией цели.
// Цена выстрела («сначала бокс каждой машины», идиома сетки видимых педов ФБ52b):
// тела загрузочных машин лежат в c.hmB и берутся в луч ТОЛЬКО у машин, попавших
// в дешёвую сферу вокруг кузова (~80 машин × ~20 флопс) — пул smallTargets не
// раздувается; дальний/задний проход отсекается ранним отказом по входу бокса.
// ============================================================
const _bwInv=new THREE.Matrix4(), _bwRay=new THREE.Ray();
function isDrivingMesh(o){ if(!driving||!driving.g) return false; let cur=o; while(cur){ if(cur===driving.g) return true; cur=cur.parent; } return false; }
function bigBoxHit(m){   // бокс-тест в МИРОВЫХ координатах; точка пересечения (world) или null
  const e=m.matrixWorld.elements;
  if(e[0]===1&&e[5]===1&&e[10]===1&&e[12]===0&&e[13]===0&&e[14]===0&&e[15]===1)
    return ray.ray.intersectBox(m.geometry.boundingBox,tmpV3);   // identity: локальная плита==мировая
  _bwInv.copy(m.matrixWorld).invert();
  _bwRay.copy(ray.ray).applyMatrix4(_bwInv);
  const p=_bwRay.intersectBox(m.geometry.boundingBox,tmpV3);
  return p?p.applyMatrix4(m.matrixWorld):null;   // точка возвращается в мировые координаты
}
function wallHit(){   // ближайшее пересечение bigMeshes (стены/merged-статика); едущая машина не «стена» своего выстрела (6B)
  let best=null;
  for(let i=0;i<bigMeshes.length;i++){
    const m=bigMeshes[i];
    const bb=m.geometry.boundingBox;
    if(!bb) continue;
    const pt=bigBoxHit(m);
    if(pt===null) continue;
    // цена выстрела: вход бокса ЗА дальностью луча или дальше уже найденного хита —
    // треугольный скан чанков бесполезен (origin внутри бокса = луч заведомо пересекает — containsPoint запрещает отказ)
    const dIn=ray.ray.origin.distanceTo(pt);
    if(!bb.containsPoint(ray.ray.origin)){
      if(dIn>ray.far) continue;
      if(best&&dIn>best.distance) continue;
    }
    if(driving&&isDrivingMesh(m)) continue;   // кузов своей едущей машины — не цель own-пули (AUDIT-MP-6B)
    const wh=ray.intersectObjects([m],true);
    for(let j=0;j<wh.length;j++){ if(!best||wh[j].distance<best.distance) best=wh[j]; }
  }
  return best;
}
function filterShotHits(hits){   // единая разборка хитов (doShoot и дробовик): 6B своя машина + 6C стены
  if(driving&&hits.length){ let k=0; while(k<hits.length&&isDrivingMesh(hits[k].object)) k++;
    if(k>0) hits=k<hits.length?[hits[k]]:[]; }   // хиты отсортированы по дистанции — берём первое НЕ своё
  if(hits.length){
    const h0=hits[0];
    // гейт только для хитов в педа/машину (стекло/тюрьма/пропсы — ПОВЕРХНОСТНЫЕ цели: конец сегмента
    // на коллайдере у них норма); стена между — ищем точку рикошета обрезанным лучом
    if((findTag(h0.object,'pedIdx')!==undefined||findTag(h0.object,'carIdx')!==undefined)
       &&segBlocked(ray.ray.origin.x,ray.ray.origin.z,h0.point.x,h0.point.z,h0.point.y,false)){
      const farSave=ray.far; ray.far=h0.distance;
      const wm=wallHit();
      ray.far=farSave;
      if(wm) hits=[wm];   // стена ближе цели — пуля останавливается в ней (рикошет/искры по стене)
    }
  }
  if(!hits.length){ const wm=wallHit(); if(wm) hits=[wm]; }   // промах/стена — как прежде, но боксы в мировом пространстве (6A)
  return hits;
}
const _carCand=[];
function carBodyCandidates(out){   // «сначала бокс каждой машины»: тела (hmB) лишь пойманных сферою машин
  out.length=0;
  const o=ray.ray.origin, dir=ray.ray.direction, far=ray.far;
  for(let ci=0;ci<cars.length;ci++){
    const cc=cars[ci], hm=cc.hmB;
    if(!hm||!cc.g||cc===driving) continue;   // едущая машина — пуля проходит насквозь (AUDIT-MP-6B)
    const p=cc.g.position;
    const dx=p.x-o.x, dy=(p.y+0.9)-o.y, dz=p.z-o.z;
    const rr=(cc.L||4.3)*0.5+0.9;
    const tp=dx*dir.x+dy*dir.y+dz*dir.z;
    if(tp<-rr||tp>far+rr) continue;   // позади луча или дальше дальности
    const qx=dx-dir.x*tp, qy=dy-dir.y*tp, qz=dz-dir.z*tp;
    if(qx*qx+qy*qy+qz*qz>rr*rr) continue;
    for(let mi=0;mi<hm.length;mi++) out.push(hm[mi]);
  }
}
for(let ci=0;ci<cars.length;ci++){   // hmB при загрузке: тела загрузочных машин (>1500v — именно body-меши кита)
  const cc=cars[ci]; if(!cc.g) continue;
  const hm=[];
  cc.g.traverse(o=>{ if(o.isMesh&&!o.userData.noHit&&o.geometry.attributes.position.count>1500) hm.push(o); });
  if(hm.length) cc.hmB=hm;   // послезагрузочные машины (carIdxRegister, js/03) кладут ВСЕ части в smallTargets — hmB им не нужен
}
let fireCd=0, shooting=false, actx=null;
// ФБ14-12: при клике по ВИДИМОЙ подсказке — гасим её навсегда и поглощаем клик (без выстрела)
addEventListener('mousedown',e=>{ if(casino.open||shop.open||BMAP.on) return; if(hintKey&&!hintOff){ hintOff=true; hintSync(); return; } if(e.button===0) shooting=true; if(e.button===2) zoomHold=true; });   // ПКМ — прицел снайперки (п.7)
addEventListener('mouseup',e=>{ if(e.button===0) shooting=false; if(e.button===2) zoomHold=false; });
canvas.addEventListener('contextmenu',e=>e.preventDefault());   // ПКМ занята прицелом
let _shotBuf=null;   // ленивый кэш буфера (п.25): огибающая на gain-узле — звук побитово не изменится, буфер генерится ОДИН раз
function shotSound(){
  try{
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    const t0=actx.currentTime;
    if(!_shotBuf){ const len=Math.floor(actx.sampleRate*0.14);
      _shotBuf=actx.createBuffer(1,len,actx.sampleRate); const d=_shotBuf.getChannelData(0);
      for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.2); }
    const src=actx.createBufferSource(); src.buffer=_shotBuf;
    const f=actx.createBiquadFilter(); f.type='lowpass';
    f.frequency.setValueAtTime(2400,t0); f.frequency.exponentialRampToValueAtTime(300,t0+0.12);
    const g=actx.createGain(); g.gain.setValueAtTime(0.4,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.14);
    src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
  }catch(e){}
}
// --- стрельба NPC по игроку с честными промахами (фидбек «копы стреляют
//     идеально точно»): шанс попадания падает с дистанцией и скоростью цели
//     (бег/езда), промах уводит трассер мимо — damagePlayer только при попадании.
//     Единая точка для пеших копов, охраны/банд и коп-машин.
//     ЧЕСТНОЕ УКРЫТИЕ (фидбек «пули бандитов летят сквозь прохожих, прятаться
//     за прохожими без толку»): на отрезке стрелок->игрок ищем первого стоящего
//     педа — если он есть, пуля бьёт ЕГО вместо игрока (трассер обрывается у
//     груди, killPed byPlayer=false: за прохожего игроку не капают деньги/розыск).
//     Гейты: down (лежат), boss/courier (сюжет), seated, !vis; этаж ±3 м
//     (стрельба через плиту моста/крыши не считается); боковой радиус ~0.55 м.
//     Своя фракция НЕ исключается: friendly-fire честный — бандит ляжет на 8 с
//     и встанет, охрана холла умрёт навсегда (guard -> down=1e9). ---
function shotAtPlayer(fx,fy,fz,dmg,acc){
  const targetY=playerState.y+1.05;
  const cdx=playerState.x-fx, cdy=targetY-fy, cdz=playerState.z-fz;
  const cd2=(cdx*cdx+cdy*cdy+cdz*cdz)||1;   // полный 3D-отрезок стрелок -> грудь игрока
  let blocker=null, bt=0.98;   // ближайший к стрелку стоящий пед на линии огня
  for(const bp of activePeds){
    if(bp.down>0||bp.boss||bp.courier||bp.seated||!bp.vis) continue;
    const bx=bp.g.position.x-fx, bz=bp.g.position.z-fz;
    const by=(bp.y===undefined?bp.g.position.y:bp.y)+1.1-fy;   // фолбэк: у коп-педов и периметральных поля y нет
    const t=(bx*cdx+by*cdy+bz*cdz)/cd2;              // проекция на 3D-отрезок 0..1
    if(t<=0.02||t>=bt) continue;
    const ox=bx-t*cdx, oy=by-t*cdy, oz=bz-t*cdz;   // боковое смещение от 3D-линии
    if(ox*ox+oy*oy+oz*oz>0.3) continue;             // радиус ~0.55 м
    if(Math.abs(by)>3||Math.abs(by-cdy)>3) continue;   // другой этаж
    blocker=bp; bt=t;
  }
  if(blocker){
    addTracer(new THREE.Vector3(fx,fy,fz), new THREE.Vector3(blocker.g.position.x,blocker.g.position.y+1.1,blocker.g.position.z));
    killPed(blocker,dmg,false);
    shotSound();
    return;
  }
  if(Math.abs(cdy)>3) return;   // другой этаж: не стреляем сквозь плиту в игрока
  const dist=Math.sqrt(cd2);
  const spd=driving?Math.abs(carSpeed):playerState.spd;
  let hitP=acc*(1-dist*0.016);              // 40 м → ×0.36; вертикаль тоже увеличивает дистанцию
  if(spd>4) hitP*=1-CL((spd-4)*0.03,0,0.45); // бег/езда по прямой — труднее попасть
  hitP=CL(hitP,0.12,0.85);
  let hit=Math.random()<hitP;
  const end=new THREE.Vector3(
    playerState.x+(hit?0:R(-2.4,2.4)),
    targetY+(hit?0:R(-0.5,1.3)),
    playerState.z+(hit?0:R(-2.4,2.4)));
  addTracer(new THREE.Vector3(fx,fy,fz), end);
  if(hit) damagePlayer(dmg,'cop');
  shotSound();
}
// Пулы FX (п.26): трассеры и искры ПРЕДВАРИТЕЛЬНО аллоцированы — на выстрел ноль аллокаций
// GPU-объектов. Round-robin, внутренняя жизнь прежняя (трассер 0.07 с; искры 0.35 с с гравитацией).
// Объекты ВСЕГДА в сцене, мёртвые — visible=false. updateFxPools(dt) вызывает 14_main.
// Сигнатуры addTracer/addSparks НЕ изменены (зовут 03/07/14 и bulletImpact).
const FX_TR_N=12, FX_SP_N=6, FX_SP_CAP=72;   // Lines / Points / частиц на Points (макс. всплеск 70 — взрыв boomFx)
const fxTracers=[], fxSparks=[]; let fxTrI=0, fxSpI=0;
(function(){
  for(let i=0;i<FX_TR_N;i++){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
    const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:0xffdf96,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
    l.visible=false; l.frustumCulled=false; scene.add(l);   // устаревший bounding sphere резал бы живые трассеры
    fxTracers.push({l,t:0,on:false});
  }
  for(let i=0;i<FX_SP_N;i++){
    const arr=new Float32Array(FX_SP_CAP*3), vel=[];
    for(let k=0;k<FX_SP_CAP;k++){ arr[k*3+1]=-999; vel.push(new THREE.Vector3()); }   // запасные слоты припаркованы под миром — прячет depth-тест земли
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(arr,3));
    const p=new THREE.Points(g,new THREE.PointsMaterial({color:0xffd27a,size:0.08,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
    p.visible=false; p.frustumCulled=false; scene.add(p);
    fxSparks.push({p,vel,t:0,on:false,n:0});
  }
})();
function addTracer(a,b,life,col){   // life/col необязательны: луч снайперки длиннее и ярче (фидбек «зрелища»); старые вызовы не передают = 0.07 с / бледное золото
  const tr=fxTracers[fxTrI]; fxTrI=(fxTrI+1)%FX_TR_N;
  const arr=tr.l.geometry.attributes.position.array;
  arr[0]=a.x; arr[1]=a.y; arr[2]=a.z; arr[3]=b.x; arr[4]=b.y; arr[5]=b.z;
  tr.l.geometry.attributes.position.needsUpdate=true;
  tr.l.material.color.setHex(col||0xffdf96);
  tr.l.material.opacity=0.85; tr.t=0; tr.life=life||0.07; tr.on=true; tr.l.visible=true;
}
function addSparks(pos,normal,col,n0){
  const sp=fxSparks[fxSpI]; fxSpI=(fxSpI+1)%FX_SP_N;
  const n=Math.min(n0||10,FX_SP_CAP), arr=sp.p.geometry.attributes.position.array;
  for(let i=0;i<n;i++){
    arr[i*3]=pos.x; arr[i*3+1]=pos.y; arr[i*3+2]=pos.z;
    sp.vel[i].set(R(-1,1),R(-0.4,1),R(-1,1)).normalize().multiplyScalar(R(2.5,6));
    if(normal) sp.vel[i].add(normal);
  }
  for(let i=n;i<FX_SP_CAP;i++) arr[i*3+1]=-999;   // запасные слоты — под мир
  sp.p.geometry.attributes.position.needsUpdate=true;
  sp.p.material.color.setHex(col||0xffd27a); sp.p.material.opacity=1;
  sp.t=0; sp.on=true; sp.n=n; sp.p.visible=true;
}
function updateFxPools(dt){
  for(const tr of fxTracers){ if(!tr.on) continue; tr.t+=dt;
    tr.l.material.opacity=0.85*(1-tr.t/tr.life);
    if(tr.t>tr.life){ tr.on=false; tr.l.visible=false; } }
  for(const sp of fxSparks){ if(!sp.on) continue; sp.t+=dt;
    const arr=sp.p.geometry.attributes.position.array;
    for(let k=0;k<sp.n;k++){
      arr[k*3]+=sp.vel[k].x*dt; arr[k*3+1]+=sp.vel[k].y*dt; arr[k*3+2]+=sp.vel[k].z*dt;
      sp.vel[k].y-=7*dt;
    }
    sp.p.geometry.attributes.position.needsUpdate=true;
    sp.p.material.opacity=Math.max(0,1-sp.t/0.35);
    if(sp.t>0.35){ sp.on=false; sp.p.visible=false; } }
}
// ---------- стекло витража: разбивается от попадания ----------
function breakGlass(i,pos){
  const gp=glassPanes[i]; if(!gp||gp.broken) return;
  gp.broken=true; scene.remove(gp.mesh); gp.mesh.geometry.dispose(); gp.col.open=true;
  // Рейкастеру всё равно, в сцене меш или нет: пока створка в smallTargets,
  // разбитое окно продолжало останавливать пули. Вычищаем из целей.
  const si=smallTargets.indexOf(gp.mesh); if(si>=0) smallTargets.splice(si,1);
  addSparks(pos,null,0xcbeeff,10);
  glassShards(pos,14);
}
// ---------- осколки стекла: пул мелких треугольничков, падают и кувыркаются ----------
const shardGeo=new THREE.TetrahedronGeometry(0.045);
const shardMat=new THREE.MeshStandardMaterial({color:0xbfe3f5,transparent:true,opacity:0.85,roughness:0.15,metalness:0.35,side:THREE.DoubleSide});
const shards=[]; let shardIdx=0;
function glassShards(pos,n){
  for(let i=0;i<n;i++){
    let s=shards[shardIdx%60];
    if(!s){
      if(shards.length>=60) break;
      const m=new THREE.Mesh(shardGeo,shardMat); scene.add(m);
      s={m,on:false,vel:new THREE.Vector3(),rot:new THREE.Vector3(),t:0,rest:false};
      shards.push(s);
    }
    shardIdx++;
    s.on=true; s.t=0; s.rest=false; s.m.visible=true;
    s.m.scale.setScalar(R(0.6,1.5));
    s.m.position.set(pos.x+R(-0.45,0.45),pos.y+R(-0.6,0.6),pos.z+R(-0.25,0.25));
    s.m.rotation.set(R(0,6.3),R(0,6.3),R(0,6.3));
    s.vel.set(R(-2.6,2.6),R(0.5,4),R(-2.6,2.6));
    s.rot.set(R(-9,9),R(-9,9),R(-9,9));
  }
}
function updateShards(dt){
  for(const s of shards){
    if(!s.on) continue;
    s.t+=dt;
    // ФБ53: осевший осколок не должен жить в кадре вечно — зеркало крови (10:795):
    // через ~1 с после покоя гасим (только visible=false; shardGeo/shardMat ОБЩИЕ,
    // dispose запрещён урок ФБ51-10). Спавн (10:744) восстановит visible=true.
    if(s.rest){ if(s.t>1.0){ s.on=false; s.m.visible=false; } continue; }
    s.vel.y-=22*dt;
    s.m.position.x+=s.vel.x*dt; s.m.position.y+=s.vel.y*dt; s.m.position.z+=s.vel.z*dt;
    s.m.rotation.x+=s.rot.x*dt; s.m.rotation.y+=s.rot.y*dt; s.m.rotation.z+=s.rot.z*dt;
    const gy=groundY(s.m.position.x,s.m.position.z,s.m.position.y);
    if(s.m.position.y<gy+0.035){
      s.m.position.y=gy+0.035;
      s.vel.y*=-0.35; s.vel.x*=0.6; s.vel.z*=0.6; s.rot.x*=0.4; s.rot.z*=0.4;
      if(Math.abs(s.vel.y)<0.9){ s.vel.y=0; s.vel.x*=0.8; s.vel.z*=0.8; if(Math.abs(s.vel.x)+Math.abs(s.vel.z)<0.3){ s.rest=true; s.t=0; } } // ФБ53: сброс времени — иначе полёт съедает таймер скрытия
    }
  }
}
// ---------- ФБ14-7 кровь: брызги с попаданий — тёмно-красные капли летят в сторону
// выстрела, падают и исчезают через ~1 с после приземления (пул 48, без аллокаций) ----------
const bloodGeo=new THREE.TetrahedronGeometry(0.05);
const bloodMat=new THREE.MeshStandardMaterial({color:0x7e0c0c,roughness:0.5,metalness:0.05});
const bloods=[]; let bloodIdx=0;
function spawnBlood(pos,dx,dz,n){
  const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
  for(let i=0;i<n;i++){
    let s=bloods[bloodIdx%48];
    if(!s){
      if(bloods.length>=48) break;
      const m=new THREE.Mesh(bloodGeo,bloodMat); scene.add(m);
      s={m,on:false,vel:new THREE.Vector3(),rot:new THREE.Vector3(),t:0,rest:false};
      bloods.push(s);
    }
    bloodIdx++;
    s.on=true; s.t=0; s.rest=false; s.m.visible=true; s.m.scale.setScalar(R(0.5,1.3));
    s.m.position.set(pos.x+R(-0.15,0.15),pos.y+R(-0.1,0.4),pos.z+R(-0.15,0.15));
    s.m.rotation.set(R(0,6.3),R(0,6.3),R(0,6.3));
    const sp=R(1.5,4.5);
    s.vel.set(dx*sp+R(-1.2,1.2),R(1.5,4.2),dz*sp+R(-1.2,1.2));
    s.rot.set(R(-11,11),R(-11,11),R(-11,11));
  }
}
function updateBlood(dt){
  for(const s of bloods){
    if(!s.on) continue;
    s.t+=dt;
    if(s.rest){ if(s.t>1.0){ s.on=false; s.m.visible=false; } continue; }
    s.vel.y-=20*dt;
    s.m.position.x+=s.vel.x*dt; s.m.position.y+=s.vel.y*dt; s.m.position.z+=s.vel.z*dt;
    s.m.rotation.x+=s.rot.x*dt; s.m.rotation.y+=s.rot.y*dt; s.m.rotation.z+=s.rot.z*dt;
    const gy=groundY(s.m.position.x,s.m.position.z,s.m.position.y);
    if(s.m.position.y<gy+0.03){
      s.m.position.y=gy+0.03;
      s.vel.y*=-0.3; s.vel.x*=0.5; s.vel.z*=0.5;
      if(Math.abs(s.vel.y)<1.0&&Math.abs(s.vel.x)+Math.abs(s.vel.z)<0.5){ s.rest=true; s.t=0; }
    }
    if(s.t>2.5){ s.on=false; s.m.visible=false; }
  }
}
// ============================================================
// СПЕЦПЕРСОНАЖ (лысый в очках) — стреляет в игрока оранжевыми «звёздочками».
// Спрайт с процедурной текстурой: 12 лучей-палочек (толщина каждого слегка
// случайная, ±20%) плюс сфера в центре (диаметр = половина длины луча).
// Цвет строго #ff6600 — см. CLAUDE_MAT ниже (без аддитива, без тейдинга).
// ============================================================
const CLAUDE_TEX=(function(){
  const S=256; const [c,x]=cv(S);
  x.clearRect(0,0,S,S);
  const m=S/2;
  const ORANGE='#ff6600';
  x.translate(m,m);
  const N=12, L=m*0.84, HW=m*0.075; // HW — базовая половина толщины луча
  // Толщина каждого лучика — ФИКСИРОВАННЫЙ массив множителей: базовый
  // разброс ±20% (0.8…1.2), но усилен до 0.8…1.6. Причина: спрайт на
  // экране ~130 px, лучик ~19 px; ровно ±20% — это ~±2 px, и после
  // фильтрации на глаз выходило «все одинаковые». Массив чередует тонкие
  // и толстые соседями, плюс у текстуры выключены mip-ы (см. ниже) —
  // они как раз и усредняли толщины в «одинаковые».
  const HWK=[1.60,0.80,1.45,0.90,1.55,0.80,1.25,0.90,1.50,0.80,1.40,0.95];
  const hwArr=HWK.map(k=>HW*k);
  x.fillStyle=ORANGE;
  // Все 12 лучей и центр — ОДИН path и ОДИН fill (nonzero union): при
  // пересечении подпутей внутри одного path альфа не складывается, поэтому
  // центр не выбеливается и цвет остаётся ровно #ff6600.
  x.beginPath();
  for(let i=0;i<N;i++){
    x.rotate(Math.PI*2/N);
    const hw=hwArr[i];
    x.moveTo(0,-hw); x.lineTo(L,-hw);
    x.arc(L,0,hw,-Math.PI/2,Math.PI/2,false);
    x.lineTo(0,hw); x.closePath();
  }
  // сфера в центре: диаметр = половина длины луча (тот же path → union)
  const R=L*0.25;
  x.moveTo(R,0); x.arc(0,0,R,0,Math.PI*2); x.closePath();
  x.fill();
  // mip-ы выключаем: на mip-уровнях лучи усредняются в одно пятно и
  // разброс толщин исчезает (это и был эффект «все одинаковые»)
  const tex=new THREE.CanvasTexture(c);
  tex.generateMipmaps=false;
  tex.minFilter=THREE.LinearFilter;
  tex.magFilter=THREE.LinearFilter;
  return tex;
})();
const specShots=[]; let specCd=1.6, shake=0;
const _vShot=new THREE.Vector3();
function blockedAt(x,z,y,sg){
  colNear(x,z,0.2,_colB);
  for(const rc of _colB){
    if(rc.open) continue;
    if(sg && rc.glass) continue;
    const rh=rc.h!==undefined?rc.h:999; if(y>=rh) continue;
    if(rc.hy!==undefined && y<rc.hy) continue;
    if(x>rc.x0&&x<rc.x1&&z>rc.z0&&z<rc.z1) return true;
  }
  return false;
}
// Сегмент (ax,az)->(bx,bz) против прямоугольника (slab-метод).
// Одиночный «проверка точки» пропускал тонкие стены: шаг пули (~0.22) больше
// толщины перегородки (0.14), и точка просто перепрыгивала сквозь неё.
// Сегмент же гарантированно ложится на любую стену по пути — хоть на 0.01.
function segHitsRect(ax,az,bx,bz,rc){
  let tmin=0, tmax=1;
  const dx=bx-ax, dz=bz-az;
  if(Math.abs(dx)<1e-9){ if(ax<=rc.x0||ax>=rc.x1) return false; }
  else{ let t0=(rc.x0-ax)/dx, t1=(rc.x1-ax)/dx; if(t0>t1){const tt=t0;t0=t1;t1=tt;} if(t0>tmin)tmin=t0; if(t1<tmax)tmax=t1; if(tmin>tmax) return false; }
  if(Math.abs(dz)<1e-9){ if(az<=rc.z0||az>=rc.z1) return false; }
  else{ let t0=(rc.z0-az)/dz, t1=(rc.z1-az)/dz; if(t0>t1){const tt=t0;t0=t1;t1=tt;} if(t0>tmin)tmin=t0; if(t1<tmax)tmax=t1; if(tmin>tmax) return false; }
  return true;
}
function segBlocked(ax,az,bx,bz,y,sg){
  const mx=(ax+bx)/2, mz=(az+bz)/2, mr=Math.max(Math.abs(bx-ax),Math.abs(bz-az))/2+0.5;
  colNear(mx,mz,mr,_colB);   // отрезок: ячейки по его AABB
  for(const rc of _colB){
    if(rc.open) continue;
    if(sg && rc.glass) continue;
    const rh=rc.h!==undefined?rc.h:999; if(y>=rh) continue;
    if(rc.hy!==undefined && y<rc.hy) continue;
    if(segHitsRect(ax,az,bx,bz,rc)) return true;
  }
  return false;
}
function zapSound(hi){
  try{
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    const t0=actx.currentTime;
    const o=actx.createOscillator(); o.type='sawtooth';
    o.frequency.setValueAtTime(hi?1800:1150,t0); o.frequency.exponentialRampToValueAtTime(280,t0+0.17);
    const g=actx.createGain(); g.gain.setValueAtTime(0.07,t0); g.gain.exponentialRampToValueAtTime(0.0008,t0+0.19);
    o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0+0.2);
  }catch(e){}
}
// Материал звёздочки: ОДИН на все спрайты (не клонить на каждый выстрел).
// NormalBlending вместо аддитива (аддитив складывал лучи в белое) +
// toneMapped=false (ACES десатурировал) + вырезаем из спрайтового шейдера
// финальную конвертацию линейное→sRGB: пиксель canvas уже в sRGB, повторный
// encode и давал «молоко» вместо оранжевого. В r128 хелпер называется
// encodings_fragment, в новых — colorspace_fragment: режем оба.
const CLAUDE_MAT=new THREE.SpriteMaterial({map:CLAUDE_TEX,transparent:true,blending:THREE.NormalBlending,depthWrite:false,fog:false});
CLAUDE_MAT.toneMapped=false;
CLAUDE_MAT.onBeforeCompile=function(sh){
  sh.fragmentShader=sh.fragmentShader
    .replace('#include <encodings_fragment>','/* sRGB encode пропущен: цвет как в текстуре */')
    .replace('#include <colorspace_fragment>','/* sRGB encode пропущен */');
};
CLAUDE_MAT.customProgramCacheKey=()=> 'claudeRawColor';
function specFight(dt){
  specCd-=dt;
  // Босс стреляет ТОЛЬКО когда игрок на его этаже (на его высоте).
  const sameFloor = !!SPEC && Math.abs(playerState.y-SPEC.g.position.y)<=1.6;
  if(SPEC && !SPEC.down && specCd<=0 && sameFloor){
    const gx=SPEC.g.position.x, gy=SPEC.g.position.y+1.5, gz=SPEC.g.position.z;
    const dx=playerState.x-gx, dz=playerState.z-gz, dy=(playerState.y+1.05)-gy;
    const d=Math.hypot(dx,dy,dz);
    if(d<24 && d>1.3){
      SPEC.g.rotation.y=Math.atan2(dx,dz);
      const los=!segBlocked(gx,gz,playerState.x,playerState.z,gy,true); // сегмент boss->player: тонкая перегородка больше не «видна насквозь»
      if(los){
        specCd=R(0.7,1.25);
        const from=SPEC.muzzle?SPEC.muzzle.getWorldPosition(_vShot):SPEC.g.position;
        const sp=new THREE.Sprite(CLAUDE_MAT);
        sp.scale.setScalar(0.62); sp.position.copy(from);
        const vel=new THREE.Vector3(playerState.x-from.x,(playerState.y+1.05)-from.y,playerState.z-from.z).normalize().multiplyScalar(13.5);
        vel.x+=R(-0.4,0.4); vel.y+=R(-0.25,0.25); vel.z+=R(-0.4,0.4);
        scene.add(sp); specShots.push({s:sp,v:vel,t:0});
        zapSound(true);
      }
    }
  }
  for(let i=specShots.length-1;i>=0;i--){
    const sh=specShots[i]; sh.t+=dt; sh.s.material.rotation+=dt*7;
    const steps=Math.max(1,Math.ceil(sh.v.length()*dt/0.35));
    let gone=false;
    for(let k=0;k<steps;k++){
      const ox=sh.s.position.x, oz=sh.s.position.z;   // позиция до шага — для сегментной проверки стены
      sh.s.position.addScaledVector(sh.v,dt/steps);
      const pp=sh.s.position;
      const ddx=pp.x-playerState.x, ddy=pp.y-(playerState.y+1.05), ddz=pp.z-playerState.z;
      if(ddx*ddx+ddy*ddy+ddz*ddz<0.85){ addSparks(pp,null,0xff6a3a,16); damagePlayer(11,'boss'); shake=Math.min(1.2,shake+0.75); zapSound(false); gone=true; break; }
      const gi=blockedGlass(pp.x,pp.z,pp.y);
      if(gi>=0){ breakGlass(gi,pp); addSparks(pp,null,0xff9a4a,6); gone=true; break; }
      if(segBlocked(ox,oz,pp.x,pp.z,pp.y)){ addSparks(pp,null,0xff9a4a,6); gone=true; break; } // сегмент old->new: тонкая перегородка не «прошивается»
    }
    if(gone||sh.t>4){ scene.remove(sh.s); specShots.splice(i,1); } // материал общий — его не диспоузем
  }
}
// пуля.spec: разбить стекло напрямую (коллайдеры створок «открыты» после разбития)
function blockedGlass(x,z,y){
  for(let i=0;i<glassPanes.length;i++){
    const gp=glassPanes[i]; if(gp.broken) continue;
    const m=gp.mesh;
    if(x>m.position.x-1.05 && x<m.position.x+1.05 && z>m.position.z-0.45 && z<m.position.z+0.45 && Math.abs(y-m.position.y)<m.geometry.parameters.height/2) return i;
  }
  return -1;
}
function findTag(obj,key){ let cur=obj; while(cur){ if(cur.userData&&cur.userData[key]!==undefined) return cur.userData[key]; cur=cur.parent; } return undefined; }
// Хитмаркер попадания снайперки (фидбек «зрелища»): короткая вспышка X в центре (#hitm, CSS-анимация 0.2 с).
// Перезапуск анимации через reflow (remove class -> void offsetWidth -> add class).
function hitMark(){ const el=document.getElementById('hitm'); if(!el) return;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
function doShoot(){
  // Свежая матрица камеры: matrixWorld обновляется только в renderer.render, а doShoot
  // вызывается ДО рендера текущего кадра — луч строился бы по матрице ПРЕДЫДУЩЕГО
  // кадра. Для пистолета/дробовика задержку прячет разброс, для снайперки (FOV 22,
  // 420 м) дельта мыши за кадр = градусы смещения луча = промахи (фидбек «прицел
  // коряво, никуда не могу попасть»). Вызов покрывает все ветки ниже.
  camera.updateMatrixWorld(true);
  const W=WEAPONS[curWeapon];
  if(W.rocket){ aimV2.set(0,0); fireRocket(); return; }   // aimV2 от прошлого выстрела устарел — ракета летит строго В ЦЕНТР прицела
  if(W.melee){ meleeSwing(); return; }
  if(W.grenade){ throwGrenade(); return; }
  if(W.pellets){ shootShotgun(W); return; }
  aimV2.set(W.spread?R(-W.spread,W.spread):0, W.spread?R(-W.spread,W.spread):0);   // снайперка — без разброса
  ray.setFromCamera(aimV2,camera);
  const mp=(W.scope?snipMuzzle:muzzle).getWorldPosition(_vMuz);
  // луч короткий (ray.far=60), дальние педы не проверяем; у снайперки — 420 м (п.7)
  const far=W.scope?420:60, far2=far>60?far*far:5200;
  ray.far=far; pedTargets.length=0;
  // ФБ73: обход ПУЛА peds (семантика до ФБ52b), а не activePeds: ветки seated/dance/idle
  // (js/14) делают continue ДО push в activePeds — эти педы ВИДИМЫ и рисуются, но в список
  // не попадают, и пуля проходила насквозь («пешеходов нельзя застрелить»). 3114 дистанционных
  // проверок на выстрел ничто против рейкаста — ФБ52b экономил здесь зря.
  for(let ai=0;ai<peds.length;ai++){
    const p=peds[ai]; if(!p.vis || p.down>0) continue;
    const dx=p.g.position.x-playerState.x, dz=p.g.position.z-playerState.z;
    if(dx*dx+dz*dz<far2) pedTargets.push(p.g);
  }
  // ФБ73: матрицы скрытых частей — updateWorldPruned (js/01_core) отсекает скрытые поддеревья,
  // а PEDR гасит оригиналы педов КАЖДЫЙ кадр: их matrixWorld не композится (identity/старая),
  // а r128-рейкаст бьёт по скрытым оригиналам — без форс-рефреша луч тестит геометрию не там
  // (корень «педов и полицию нельзя застрелить» — регресс ФБ68).
  for(let pi=0;pi<pedTargets.length;pi++) pedTargets[pi].updateMatrixWorld(true);
  const pw=W.scope?14:7, carDmg=W.scope?40:(curWeapon===1?10:8);
  carBodyCandidates(_carCand);   // AUDIT-MP-6: сначала бокс каждой машины — тела пойманных едут в луч
  let hits=filterShotHits(ray.intersectObjects(smallTargets.concat(_carCand,pedTargets),true));   // AUDIT-MP-6B/6C: своя машина + стены (пистолет/автомат/снайперка)
  let end=ray.ray.at(W.scope?300:45,_vEnd);
  if(hits.length){
    end=hits[0].point;
    const gi=hits[0].object.userData.glassPane;
    if(gi!==undefined) breakGlass(gi,end);
    // тюрьма: треснувшая стена пробится выстрелами, замок ворот — тоже
    const ww=hits[0].object.userData.prisonWeak;
    if(ww && ww.hp>0){ ww.hp--; addSparks(end,null,0xcabfa8,14);
      if(ww.hp<=0){ scene.remove(ww.mesh); ww.col.open=true; addSparks(end,null,0xcabfa8,32); showMsg('ПРОЛОМ ГОТОВ — БЕГИ С ВОЛЬНОЙ!');
        const wi=smallTargets.indexOf(ww.mesh); if(wi>=0) smallTargets.splice(wi,1); } }
    const lk=hits[0].object.userData.prisonLock;
    if(lk && lk.hp>0){ lk.hp--; addSparks(end,null,0xffd27a,10); zapSound(true);
      if(lk.hp<=0){ scene.remove(lk.mesh); prison.gateOpening=true; showMsg('ЗАМОК СБИТ — ВОРОТА ОТКРЫВАЮТСЯ');
        const li=smallTargets.indexOf(lk.mesh); if(li>=0) smallTargets.splice(li,1); } }
    const pedI=findTag(hits[0].object,'pedIdx');
    if(pedI!==undefined && peds[pedI] && peds[pedI].down<=0){
      if(riotBlock(peds[pedI],end.x,end.y,end.z)){ /* ФБ21: щит держит — вместо килла искры+звук */ }
      else{
        killPed(peds[pedI],pw);
        if(W.scope){ addSparks(end,null,0xd8342a,16); hitMark(); }   // снайперка в чела: кровавый всплеск + X-хитмаркер (фидбек «зрелища»)
      }
    }
    const carI=findTag(hits[0].object,'carIdx');
    if(carI!==undefined && cars[carI] && !cars[carI].dead){
      if(Math.abs(cars[carI].spd||0)>1) cars[carI].spd=Math.max(2.5,cars[carI].spd*0.9);   // водитель-трафик дёргается; AUDIT-MP-20: стоящей spd НЕ даём — шоу-кар/байк/своя с пулей в кузове не начнут давить прохожих на счёт игрока (пер-кадровый обход «cars hit peds» в 14_main гейтит |spd|>1, ветка c.player зовёт killPed — pedKills/деньги/звёзды играли на игрока)
      // ПУЛЯ ГРЫЗЁТ КУЗОВ (фидбек «поездил, вылез, пострелял — не могу добить»):
      // dmgCar раньше не звался вовсе — пожар/взрыв от стрельбы недостижимы.
      // Пистолет 8/пуля, автомат 10 (темп вдвое выше — dps выше).
      dmgCar(cars[carI], carDmg, hits[0].point.x-cars[carI].g.position.x, hits[0].point.z-cars[carI].g.position.z);   // пуля мнёт с той стороны, куда попала
      // ФБ48-6: ОГОНЬ ПО КОП-МАШИНЕ — РОЗЫСК (фидбек «стрелял в машину копов, розыск не начался»):
      // как убийство копа — 2 звезды; таймер «копы потеряли» обновляется, STORY не тронут (звёзд нет)
      if(cars[carI].cop&&!STORY.on){ copCarHits++; wantedTimer=WANTED_HOLD; recomputeWanted(); }
    }
    const nrm=hits[0].face?hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld).multiplyScalar(2.5):null;
    addSparks(end,nrm,W.scope?0xffe9a8:0xffd27a,W.scope?18:10);   // у снайперки попадание ярче и гуще
  }
  // Трассер снайперки — с точки ЛУЧА у камеры, не с дула: ствол на armL у бедра,
  // при прицеле модель скрыта, и трассер из ямки шёл по диагонали НЕ через
  // перекрестие (фидбек «коряво»). Точка origin+dir*0.7 коллинеарна прицеливанию —
  // линия проходит строго через центр. Вспышка остаётся у дула (моментальная).
  if(W.scope) _vTray.copy(ray.ray.origin).addScaledVector(ray.ray.direction,0.7);
  addTracer(W.scope?_vTray:mp,end,W.scope?0.2:0.07,W.scope?0xfff3c4:0xffdf96);   // луч снайперки: видимая полоса 0.2 с, горячий бело-золотой
  ray.far=60;
  gunFlash.position.copy(mp); gunFlash.intensity=(fpOn?0.5:1)*(W.scope?6.2:3.2); muzzleFlash(mp);   // дуловая вспышка (КОНТРАКТ MUZZLE); у снайперки сильнее; ФБ73: в 1-м лице якорь дула в ~0.8 м от камеры — вдвое тише, пул у ног не слепит
  if(W.scope) shake=Math.min(1.2,shake+0.2);   // отдача: выстрел должен читаться и тряской камеры
  playerState.pitch=CL(playerState.pitch+(W.scope?0.03:0.011),-1.42,1.35);   // верхний кламп поднят: с земли можно смотреть на макушку Arasaka (~155 м)
  if(W.scope) sniperSound(); else shotSound();
  panicAt(playerState.x,playerState.z,W.scope?40:26,'shot');   // район реагирует на стрельбу, а не только на гудок
}
const _vEnd=new THREE.Vector3(), _vMuz=new THREE.Vector3(), _vTray=new THREE.Vector3();
// ДРОБОВИК (п.7): 7 дробин конусом, каждая — самостоятельный луч (те же цели и
// эффекты), трассер у первых четырёх — иначе каша; сильная отдача и тряска.
function shootShotgun(W){
  const mp=shotMuzzle.getWorldPosition(_vMuz);
  const _shP=[];   // ФБ52b: видимые педы собраны ОДИН раз на выстрел (было 7 дробин × весь пул 3000 = 21 тыс. итераций); по-дробинный отсев vis/down/дистанции ниже — как в прежнем полном рескане
  for(let ai=0;ai<peds.length;ai++){ const p0=peds[ai]; if(!p0.vis || p0.down>0) continue; _shP.push(p0); }   // ФБ73: пул, не activePeds (seated/dance/idle видимы, но в список не пушат)
  for(let ri=0;ri<_shP.length;ri++) _shP[ri].g.updateMatrixWorld(true);   // ФБ73: матрицы скрытых частей — см. рефреш в doShoot
  for(let k=0;k<W.pellets;k++){
    const a=R(0,6.2832), r=Math.sqrt(Math.random())*W.spread;
    aimV2.set(Math.cos(a)*r,Math.sin(a)*r);
    ray.setFromCamera(aimV2,camera); ray.far=40; pedTargets.length=0;
    for(let pi=0;pi<_shP.length;pi++){ const p=_shP[pi]; if(!p.vis || p.down>0) continue;   // ФБ52b: тот же фильтр, что по всему пулу раньше — убитая предыдущей дробинной выпадает
      const dx=p.g.position.x-playerState.x, dz=p.g.position.z-playerState.z; if(dx*dx+dz*dz<1600) pedTargets.push(p.g); }
    carBodyCandidates(_carCand);   // AUDIT-MP-6 (дробовик): сначала бокс каждой машины — тела пойманных едут в луч
    let hits=filterShotHits(ray.intersectObjects(smallTargets.concat(_carCand,pedTargets),true));   // AUDIT-MP-6B/6C: своя машина + стены (дробовик)
    let end=ray.ray.at(26,_vEnd);
    if(hits.length){ end=hits[0].point; bulletImpact(hits[0],4,4); }
    if(k<4) addTracer(mp,end);
  }
  ray.far=60;
  gunFlash.position.copy(mp); gunFlash.intensity=(fpOn?0.5:1)*4.2; muzzleFlash(mp);   // дуловая вспышка (КОНТРАКТ MUZZLE); ФБ73: масштаб 1-го лица
  playerState.pitch=CL(playerState.pitch+0.045,-1.42,1.35); shake=Math.min(1.2,shake+0.25);
  shotgunSound(); panicAt(playerState.x,playerState.z,30,'shot');
}
// эффекты попадания луча (общие для пистолета/автомата/снайперки/дробовика)
function bulletImpact(h,pw,carDmg){
  const end=h.point;
  const gi=h.object.userData.glassPane;
  if(gi!==undefined) breakGlass(gi,end);
  const ww=h.object.userData.prisonWeak;
  if(ww && ww.hp>0){ ww.hp--; addSparks(end,null,0xcabfa8,14);
    if(ww.hp<=0){ scene.remove(ww.mesh); ww.col.open=true; addSparks(end,null,0xcabfa8,32); showMsg('ПРОЛОМ ГОТОВ — БЕГИ С ВОЛЬНОЙ!');
      const wi=smallTargets.indexOf(ww.mesh); if(wi>=0) smallTargets.splice(wi,1); } }
  const lk=h.object.userData.prisonLock;
  if(lk && lk.hp>0){ lk.hp--; addSparks(end,null,0xffd27a,10); zapSound(true);
    if(lk.hp<=0){ scene.remove(lk.mesh); prison.gateOpening=true; showMsg('ЗАМОК СБИТ — ВОРОТА ОТКРЫВАЮТСЯ');
      const li=smallTargets.indexOf(lk.mesh); if(li>=0) smallTargets.splice(li,1); } }
  const pedI=findTag(h.object,'pedIdx');
  if(pedI!==undefined && peds[pedI] && peds[pedI].down<=0 && !riotBlock(peds[pedI],h.point.x,h.point.y,h.point.z)) killPed(peds[pedI],pw);   // ФБ21: щитриот держит фронтальную дробь
  const carI=findTag(h.object,'carIdx');
  if(carI!==undefined && cars[carI] && !cars[carI].dead){
    if(Math.abs(cars[carI].spd||0)>1) cars[carI].spd=Math.max(2.5,cars[carI].spd*0.9);   // AUDIT-MP-20: стоящей spd НЕ даём (как в doShoot — шоу-кар/байк не давят прохожих на счёт игрока)
    dmgCar(cars[carI], carDmg, end.x-cars[carI].g.position.x, end.z-cars[carI].g.position.z);
    if(cars[carI].cop&&!STORY.on){ copCarHits++; wantedTimer=WANTED_HOLD; recomputeWanted(); }   // ФБ48-6: дробовик — тот же розыск
  }
  const nrm=h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld).multiplyScalar(2.5):null;
  addSparks(end,nrm);
  return end;
}
let _shotgunBuf=null;   // ленивый кэш буфера (п.25)
function shotgunSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  if(!_shotgunBuf){ const len=Math.floor(actx.sampleRate*0.34);
    _shotgunBuf=actx.createBuffer(1,len,actx.sampleRate); const d=_shotgunBuf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.6); }
  const src=actx.createBufferSource(); src.buffer=_shotgunBuf;
  const f=actx.createBiquadFilter(); f.type='lowpass';
  f.frequency.setValueAtTime(1400,t0); f.frequency.exponentialRampToValueAtTime(120,t0+0.3);
  const g=actx.createGain(); g.gain.setValueAtTime(0.6,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.34);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
}catch(e){} }
let _sniperBuf=null;   // ленивый кэш буфера (п.25)
function sniperSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  if(!_sniperBuf){ const len=Math.floor(actx.sampleRate*0.09);
    _sniperBuf=actx.createBuffer(1,len,actx.sampleRate); const d=_sniperBuf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.4); }
  const src=actx.createBufferSource(); src.buffer=_sniperBuf;
  const hp=actx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=1600;
  const g=actx.createGain(); g.gain.setValueAtTime(0.5,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.09);
  src.connect(hp); hp.connect(g); g.connect(actx.destination); src.start(t0);
  const o=actx.createOscillator(); o.type='sine'; o.frequency.setValueAtTime(110,t0); o.frequency.exponentialRampToValueAtTime(38,t0+0.32);
  const g2=actx.createGain(); g2.gain.setValueAtTime(0.36,t0); g2.gain.exponentialRampToValueAtTime(0.001,t0+0.34);
  o.connect(g2); g2.connect(actx.destination); o.start(t0); o.stop(t0+0.36);
}catch(e){} }

// свист замаха битой: короткий bandpass-шум с растущей частотой
let _swooshBuf=null;   // ленивый кэш буфера (п.25)
function swooshSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  if(!_swooshBuf){ const len=Math.floor(actx.sampleRate*0.16);
    _swooshBuf=actx.createBuffer(1,len,actx.sampleRate); const d=_swooshBuf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2); }
  const src=actx.createBufferSource(); src.buffer=_swooshBuf;
  const f=actx.createBiquadFilter(); f.type='bandpass'; f.Q.value=1.2;
  f.frequency.setValueAtTime(700,t0); f.frequency.exponentialRampToValueAtTime(2400,t0+0.14);
  const g=actx.createGain(); g.gain.setValueAtTime(0.16,t0); g.gain.exponentialRampToValueAtTime(0.001,t0+0.16);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
}catch(e){} }

// сигнализация выбитой паркованной: два тона по очереди
function alarmSound(){ try{
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  for(let i=0;i<6;i++){
    const o=actx.createOscillator(), g2=actx.createGain();
    o.type='square'; o.frequency.value=i%2?988:659;
    g2.gain.setValueAtTime(0.045,t0+i*0.19); g2.gain.setValueAtTime(0.0001,t0+i*0.19+0.12);
    o.connect(g2); g2.connect(actx.destination); o.start(t0+i*0.19); o.stop(t0+i*0.19+0.13);
  }
}catch(e){} }

// input
const keys={};
// ============================================================
// СОХРАНЕНИЕ / ЗАГРУЗКА — только вручную (Ctrl+S / Ctrl+L), автосейва нет.
// Хранит: деньги, hp, купленное оружие, розыск (счётчики убийств), позицию,
// время суток (нормированная фаза dayT), дождь и сюжет. СЮЖЕТ: состояние сохраняется вместе
// с флагами (pass/det/кассета), при загрузке мир СВЕЖИЙ — спавнеры состояния
// вызываются заново (кассета/курьер/Джонни на крыше/охрана холла). Диалог
// «сворачивается» в состояние-родитель (talk → roof: поговорить можно заново).
// После взрыва Arasaka сохранение запрещено: руины запечены в меш и не могут
// быть восстановлены (мир после reload пересобирается с целой башней).
// ЗАГРУЗКА = перезагрузка страницы с флагом в localStorage: на свежем мире
// ноль рассинхрона сущностей (курьеры/охрана/осколки живут только в сессии).
// ============================================================
function saveGame(){
  if(arasaka.dead){ showMsg('СОХРАНЕНИЕ НЕДОСТУПНО ПОСЛЕ ВЗРЫВА',3); return; }
  if(busted||hp<=0){ showMsg('СОХРАНЕНИЕ НЕДОСТУПНО ВО ВРЕМЯ РЕСПАВНА',2.5); return; }
  // аудит-11: гейты перенесены сюда из обработчика Ctrl+S (ниже по файлу) — меню SAVE (11_ui_input, menuAct)
  // зовёт saveGame напрямую и их обходило: сейв посреди разговора при загрузке сворачивал диалог в
  // родительское состояние, хвост сценария терялся (аудит-3). Теперь обе точки входа за одним гейтом.
  if(STORY.dlgOn){ showMsg('СЮЖЕТ: СНАЧАЛА ЗАКОНЧИ РАЗГОВОР',2.5); return; }   // сейв посреди диалога: при загрузке диалог сворачивается в родительское состояние, хвост сценария теряется (аудит-3)
  if(STORY.on&&(STORY.state==='boom'||STORY.state==='epilogue')){ showMsg('СЮЖЕТ: ДОЙДИ ДО БАРМЕНА — ВПЕРЕДИ ФИНАЛ И $5000',3.5); return; }   // загрузка boom/epilogue сворачивает в «finished»: финальный разговор пропал бы навсегда (аудит-3)
  let st=null;
  if(STORY.on){
    st={state:STORY.state,t:STORY.t,rate:STORY.rate,pass:!!STORY.pass,det:!!STORY.det,
        detDropped:!!STORY.detDropped,adamDead:!!(ADAM&&ADAM.dead),detPos:STORY.detDropAt||null,fuse:STORY.fuse||0,timeOn:STORY.timeOn!==false,
        brief:STORY.brief||'',caseDrop:STORY.caseDrop?{x:STORY.caseDrop.m.position.x,z:STORY.caseDrop.m.position.z}:null};   // detPos — сырые координаты сброса ключа Адамом: на загрузке storyDropDet воссоздаёт меш (иначе ключ терялся бы навсегда — софтлок сюжета, аудит-3)
  } else if(STORY.finished){ st={finished:true}; }
  // performance.now() принадлежит текущему документу: после location.reload() его
  // источник нельзя восстановить старым startT. Сохраняем фазу суток 0..1 — она
  // остаётся правильной независимо от времени жизни страницы и длительности сейва.
  const nowS=performance.now(), elapsedS=(nowS-startTime)/1000;
  const dayT=STORY.timeOn?STORY.t:(((elapsedS%DAY_SECONDS)+DAY_SECONDS)%DAY_SECONDS)/DAY_SECONDS;
  const d={v:1,money,hp,pedKills,copKills,copCarHits,wantedTimer,   // FB51C: + copCarHits (был потерян: после загрузки розыск 2★ за обстрел коп-машины сбрасывался в 0)
    curWeapon:WEAPONS[curWeapon].owned?curWeapon:0,
    owned:WEAPONS.map(w=>!!w.owned), grenades:WEAPONS[6].ammo||0,
    x:playerState.x,y:playerState.y,z:playerState.z,yaw:playerState.yaw,pitch:playerState.pitch,
    dayT:dayT,rain:RAIN.on?1:0,story:st,refl:(window.REFL?window.REFL.level:0),ultra:(window.__ULTRA?window.__ULTRA.on:1),nshadow:(window.NIGHTSHADOW?window.NIGHTSHADOW.on:1)?1:0,   // ФБ122: «ночные тени» (0/1; отсутствие поля в старом сейве = по умолчанию ВКЛ)   // ФБ87b: window-прокси — saveGame не зависит от порядка загрузки; ultra — ФБ97
    garage:{pinned:garage.pinned,paint:garage.paint,glow:garage.glow,nitro:!!garage.nitro,coupe:!!garage.coupe},
    stash:stashes.map(s=>s.opened?1:0),   // AUDIT-MP-21: вскрытые тайники — иначе после Ctrl+L они СНОВА дают деньги (открытость жила только в сессии; мир при загрузке свежий)
    home:{owned:HOME.owned,car:(HOME.car&&!HOME.car.dead)?{paint:HOME.car.paintHex||0,glow:(HOME.car.glowIdx===undefined?-1:HOME.car.glowIdx),nitro:!!HOME.car.nitro,bike:!!HOME.car.bike,sport:!!HOME.car.sport,truck:!!HOME.car.truck}:null}};   // AUDIT-MP-21: sport/truck — идентичность своей тачки (иначе купе/грузовик из домашнего гаража возвращались СЛУЧАЙНЫМ трафиком)
  try{ localStorage.setItem('neongrid_save',JSON.stringify(d));
    showMsg('СОХРАНЕНО · ЗАГРУЗКА — CTRL+L',2.5); buySound();
  }catch(err){ showMsg('СОХРАНЕНИЕ НЕДОСТУПНО В ЭТОМ БРАУЗЕРЕ',3); }
}
function loadGame(){
  let d=null;
  try{ d=JSON.parse(localStorage.getItem('neongrid_save')||'null'); }catch(err){}
  if(!d||d.v!==1){ showMsg('СОХРАНЕНИЙ НЕТ — ЖМИ CTRL+S В ИГРЕ',3); return; }
  try{ localStorage.setItem('neongrid_load','1'); }catch(err){}
  location.reload();   // чистый мир, сейв применяется на старте (см. хвост файла)
}

addEventListener('keydown',e=>{ initAudio(); keys[e.code]=true; if(e.code==='KeyE'&&!e.repeat) ePulse=true;   // ФБ110-1: защёлка E до кадра-потребителя (js/14) — фронт E ловится покадрово, нажатие целиком между кадрами терялось
  if(e.ctrlKey&&e.code==='KeyS'){ e.preventDefault(); saveGame(); return; }   // раньше браузерного «сохранить страницу»; гейты диалога/boom теперь ВНУТРИ saveGame (аудит-11) — SAVE из меню зовёт ту же функцию
  if(e.ctrlKey&&e.code==='KeyL'){ e.preventDefault(); loadGame(); return; }   // и адресной строки
  if(MMENU.open){ if(e.code==='KeyQ'||e.code==='Escape'||e.code==='KeyM') menuClose(); return; }   // меню (11): только закрытие, остальное мимо
  if(STORY.dlgOn){ dlgKey(e); return; }   // диалог: E/стрелки листают реплики и выборы
  if(BMAP.on){ if(e.code==='KeyM'&&!e.repeat||e.code==='Escape') bmapToggle(); return; }   // карта открыта: только M/ESC
  if(e.code==='KeyM'&&!e.repeat&&!PHOTO.on) bmapToggle();   // большая карта почти на весь экран, мир на паузе; в фото-режиме не пускаем (аудит-2: M открывался поверх кадра)
  if(e.code==='KeyH'&&!e.repeat&&driving&&driving.type!=='heli') hornSet(true);   // гудок: держи H
  if(mission.open){ missionKey(e); e.preventDefault(); return; }
  if(CRUN.open){ if(!e.repeat) crunKey(e); e.preventDefault(); return; }
  if(casino.open){ if(!e.repeat) casinoKey(e); e.preventDefault(); return; }
  if(shop.open){ if(!e.repeat) shopKey(e); e.preventDefault(); return; }
  if(sto.open){ if(!e.repeat) stoKey(e); e.preventDefault(); return; }
  if(e.code==='KeyR'&&!e.repeat) rainToggle();   // демо-дождь: игрок смотрит и решает; AUDIT-MP-27: строка перенесена НИЖЕ панелей — раньше R срабатывал ДО stoKey: одна кнопка в открытом СТО чинила машину И включала дождь
  if(e.code==='F3'){ dbgOn=!dbgOn; dbgEl.style.display=dbgOn?'block':'none'; document.body.classList.toggle('dbg',dbgOn); e.preventDefault(); }   // body.dbg — надпись квеста уходит ниже блока отладки
  if(e.code.length===6 && e.code.slice(0,5)==='Digit'){ const dn=+e.code.slice(5);
    // 6 вне кабины лифта — чит-детонация Arasaka («маленькая ядерка»; позже станет
    // финалом квеста: та же arasakaDetonate(), только вызванная из missionKey).
    // В кабине AELEV цифры 1/2/3 — этажи (холл/пентхаус/Микоши).
    // 6 = «ядерка», 7 = отладка сюжета: оружейным слотам — цифры 1..5 (дробовик: слот 4 = клавиша 5)
    // AUDIT: 6 гейтится STORY.on — детонация посреди дела срывала прохождение (штурм/Микоши
    // требуют целой башни); после финала башню взрывает сам сюжет (12_story:952), а startNarm
    // и так отказывает по arasaka.dead — гейт ничего лишнего не перекрывает
    if(dn>=1&&dn<=9){ if(!ELEV.selectKey(dn-1) && !AELEV.selectKey(dn-1)){ if(dn<=5&&!ELEV.playerIn()&&!AELEV.playerIn()) selectWeapon(dn-1); else if((dn===6||dn===7)&&!ELEV.playerIn()&&!AELEV.playerIn()){ if(dn===6){ if(STORY.on){ showMsg('СЮЖЕТ: ЯДЕРКА НЕДОСТУПНА ПОСРЕДИ ДЕЛА',3); } else startNarm(); } else storyDebug(); } } }   // 1-5 и 6/7 — только ВНЕ кабины лифта: в AELEV (3 этажа) клавиши 4/5 проваливались в оружейные слоты (проба: оружие менялось в кабине); аудит: гвард читов 0/8/9 их не покрывал — ядерка срабатывала из кабины AELEV
    else if(dn===0) ELEV.selectKey(ELEV.lv-1);   // 0 — крыша (офисный лифт)
  }
  if(e.code==='KeyF'&&!e.repeat){   // пешком — фонарик, в машине — свои фары (фидбек: кнопка как у фонарика)
    if(driving&&driving.type!=='heli'){ playerLightsOn=!playerLightsOn; driving.lightsOn=playerLightsOn; showMsg(playerLightsOn?'ФАРЫ: ВКЛ':'ФАРЫ: ВЫКЛ',1.5); }   // ФБ49-2: состояние фар живёт на МАШИНЕ — покидая её, она его СОХРАНЯЕТ; посадка грузит его обратно (14_main)
    else playerState.flashOn=!playerState.flashOn;
  }
  if(e.code==='KeyV'&&!e.repeat&&!PHOTO.on){ fpOn=!fpOn; showMsg(fpOn?'ВИД: ОТ ПЕРВОГО ЛИЦА':'ВИД: ОТ ПЛЕЧА',1.5); }
  if(e.code==='KeyK'&&!e.repeat&&typeof wheelsToggle==='function') wheelsToggle();   // FB42-6: колёса кит/процедурные — сравнить
  if(e.code==='KeyZ'&&!e.repeat){ zoomTog=!zoomTog; }   // прицел снайперки — тумблер (ПКМ — удержание)
  if(e.code==='KeyB'&&!e.repeat){ BLOOM.user=true; BLOOM.on=!BLOOM.on; showMsg(BLOOM.on?'СВЕЧЕНИЕ: ВКЛ':'СВЕЧЕНИЕ: ВЫКЛ',1.5); }   // bloom — тумблер
  if(e.code==='KeyN'&&!e.repeat&&!PHOTO.on) radioToggle();
  if(e.code==='KeyP'&&!e.repeat) photoSet(!PHOTO.on);
  if(PHOTO.on&&e.code==='Enter'&&!e.repeat) photoSnap();
  if(e.code==='KeyL') setAllLamps(!lampAllOn);   // эксперимент: все фонари светят
  if(e.code==='KeyQ') cycleWeapon();
  if(!ELEV.playerIn() && !AELEV.playerIn()){   // в кабине любого лифта цифры заняты: инверсия/джетпак/арест не срабатывают
    if(e.code==='Digit0') invertY=!invertY;
    if(e.code==='Digit8') jetpack=!jetpack;
    if(e.code==='Digit9') clearWanted();
  }
  if(e.code==='Space') e.preventDefault();
});
addEventListener('keyup',e=>{ keys[e.code]=false; if(e.code==='KeyH') hornSet(false); });
// аудит-18: Alt+Tab / смена окна — keyup до страницы не доходит, удержанные клавиши залипают навсегда
// (герой бежит в стену). blur сбрасывает весь набор клавиш; кнопки мыши (shooting/zoomHold — 09_player)
// и гудок — то же залипание, сбрасываются заодно.
addEventListener('blur',()=>{ for(const k in keys) keys[k]=false; ePulse=false;
  shooting=false; zoomHold=false; hornSet(false); });
let locked=false;
canvas.addEventListener('click',()=>{ initAudio();
  // гибрид (тач-монитор): после тача locked=true «виртуально», но настоящий
  // pointer lock по клику мыши всё равно просим; на телефоне зоны глотают
  // касания до канваса, сюда клик не доходит; catch промиса — от unhandled rejection
  // при неудачном lock (try ловит только синхронный throw, rejection не спасает)
  if(document.pointerLockElement!==canvas){ const p=canvas.requestPointerLock(); if(p&&p.catch) p.catch(()=>{}); } });
document.addEventListener('pointerlockchange',()=>{ locked = document.pointerLockElement===canvas;
  hintSync();   // подсказка управления — видна при свободной мыши без панелей/карты (11_ui_input)
  document.getElementById('cross').style.opacity = locked?(scoped?0:1):0; });   // в прицеле своя разметка маски — обычный перекрестие прячем
addEventListener('mousemove',e=>{ if(!locked)return;
  const zs=camera.fov<40?camera.fov/71:1;   // в прицеле — пропорционально оптике
  playerState.yaw   -= e.movementX*0.0021*zs;
  playerState.pitch = CL(playerState.pitch - (invertY?-1:1)*e.movementY*0.0018*zs, -1.42, 1.35);   // ~77° вверх — башня целиком в кадре с тротуара
});
addEventListener('resize',()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight); });

