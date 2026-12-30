// ============================================================
// NEON GRID — 08_tower: лифты ELEV/AELEV, Адам Смэшер, рок «Сильверхенд»
// Вырезан из city-single-backup.html без изменений содержимого.
// Порядок подключения в city.html обязателен (общие глобалы).
// ============================================================
"use strict";

// ============================================================
// ЛИФТ В ОФИСЕ
// Шахта в дальнем (сев.-вост.) углу здания: x/z от 244 до 248, проем в каждом
// перекрытии. Уровни: 1..9 и К (кровля). Вызывается кнопкой E у
// дверей на любом этаже; внутри кабины этаж выбирается цифрами 1..9, крыша — 0.
// Двери на этажe закрыты (и являются коллайдером), пока кабины там нет —
// провалиться в шахту нельзя.
// ============================================================
const ELEV=(function(){
  const SH0=244, SH1=248, SZ0=244, SZ1=248;   // габарит шахты
  const SCX=(SH0+SH1)/2, SCZ=(SZ0+SZ1)/2;
  const DX0=245, DX1=247;                     // проём 2 м с южной стороны шахты
  const ZF=243.88, ZD=244.06, ZK=244.22;      // портал / створки шахты / створки кабины
  const LEAF=1.0, DH=2.5, FLO=0.15;           // ширина створки / высота проёма / пол кабины над уровнем
  const LV=OFFICE_LVL.map((y,i)=>({y,label:''+(i+1)}));
  LV[7].sign='MINDBOX';   // 8-й этаж — Mindbox
  LV.push({y:OFFICE_ROOF,label:'К'});
  const NL=LV.length, ROOFY=LV[NL-1].y, SHTOP=ROOFY+3.45;

  const mFrame=new THREE.MeshStandardMaterial({color:0x575e64,roughness:0.45,metalness:0.55});
  const mShaft=new THREE.MeshStandardMaterial({color:0x3a3e43,roughness:0.95});
  const mDoor =new THREE.MeshStandardMaterial({color:0x8e979f,roughness:0.28,metalness:0.8});
  const mCab  =new THREE.MeshStandardMaterial({color:0xa8b1b9,roughness:0.22,metalness:0.85});
  const mCabF =new THREE.MeshStandardMaterial({color:0x2f333a,roughness:0.6});
  const mLamp =new THREE.MeshBasicMaterial({color:0xfff0d2});

  // ---------- статика: порталы этажей, западная стена шахты, машинный дом на кровле ----------
  const gFrm=[], gSh=[];
  const ceilOf=(i)=> (i+1<NL)? LV[i+1].y-0.15 : LV[i].y+3.45;
  for(let i=0;i<NL;i++){
    const y=LV[i].y, hd=FLO+DH, top=ceilOf(i);
    gFrm.push(mkBox(DX0-SH0,hd,0.16,(SH0+DX0)/2,y+hd/2,ZF,1,1,false));
    gFrm.push(mkBox(SH1-DX1,hd,0.16,(DX1+SH1)/2,y+hd/2,ZF,1,1,false));
    gFrm.push(mkBox(SH1-SH0,top-y-hd,0.16,SCX,(y+hd+top)/2,ZF,1,1,false));
  }
  // стены шахты — все четыре стороны, от земли до верха: запад/восток/север
  // закрывают провал, чтобы с этажей и с крыши нельзя было упасть в шахту.
  // Раньше восточная и северная стены машинного зала стояли со смещением
  // (за краем кровли) — между ними и шахтой оставался открытый обрыв.
  gSh.push(mkBox(0.2,SHTOP+0.2,SZ1-SZ0,SH0-0.1,(SHTOP-0.2)/2,SCZ,1,1,false));      // запад
  gSh.push(mkBox(0.2,SHTOP+0.2,SZ1-SZ0+0.4,SH1+0.1,(SHTOP-0.2)/2,SCZ,1,1,false));  // восток
  gSh.push(mkBox(SH1-SH0+0.4,SHTOP+0.2,0.2,SCX,(SHTOP-0.2)/2,SZ1+0.1,1,1,false));  // север
  gSh.push(mkBox(4.8,0.24,4.8,SCX,SHTOP+0.12,SCZ,1,1,false));                      // крыша машзала
  colliderRects.push({x0:SH0-0.2,z0:SZ0-0.2,x1:SH0,z1:SZ1+0.2,h:SHTOP});
  colliderRects.push({x0:SH1,z0:SZ0-0.2,x1:SH1+0.2,z1:SZ1+0.2,h:SHTOP});
  colliderRects.push({x0:SH0-0.2,z0:SZ1,x1:SH1+0.2,z1:SZ1+0.2,h:SHTOP});
  floorRects.push({x0:SH0-0.3,z0:SZ0-0.3,x1:SH1+0.3,z1:SZ1+0.3,h:SHTOP+0.24});
  const mFrm=new THREE.Mesh(mergeGeos(gFrm),mFrame); mFrm.receiveShadow=true; scene.add(mFrm);
  const mShm=new THREE.Mesh(mergeGeos(gSh),mShaft); mShm.receiveShadow=true; scene.add(mShm);

  // ---------- таблички над порталами ----------
  for(let i=0;i<NL;i++){
    const [c,x]=cv(256); const y=LV[i].y, hd=FLO+DH;
    x.fillStyle='#12161b'; x.fillRect(0,0,256,256);
    x.strokeStyle='#2f3a42'; x.lineWidth=9; x.strokeRect(5,5,246,246);
    x.textAlign='center'; x.textBaseline='middle';
    x.fillStyle='#39ff70'; x.font='bold 96px Arial'; x.shadowColor='#39ff70'; x.shadowBlur=26;
    x.fillText(LV[i].label,128,150);
    x.shadowBlur=0; x.fillStyle='#8fa3b8'; x.font='bold '+(LV[i].sign?26:40)+'px Arial';
    x.fillText(LV[i].sign||'ЛИФТ',128,64);
    const tex=new THREE.CanvasTexture(c);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(0.62,0.62), new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));
    m.position.set(SCX,(y+hd+ceilOf(i))/2,ZF-0.12); m.rotation.y=Math.PI;
    scene.add(m);
  }

  // ---------- двери шахты (по две створки на этаж) ----------
  const leaves=[];
  for(let i=0;i<NL;i++){
    const y=LV[i].y;
    const a=new THREE.Mesh(new THREE.BoxGeometry(LEAF,DH,0.12), mDoor);
    const b=new THREE.Mesh(new THREE.BoxGeometry(LEAF,DH,0.12), mDoor);
    a.position.set(DX0+LEAF/2,y+FLO+DH/2,ZD); b.position.set(DX1-LEAF/2,y+FLO+DH/2,ZD);
    scene.add(a,b);
    const col={x0:DX0,x1:DX1,z0:ZD-0.1,z1:ZD+0.1,h:y+FLO+DH,hy:y-0.4,open:(i===0)};
    colliderRects.push(col);
    leaves.push({a,b,col});
    // простенки портала по бокам дверей: без них с этажа можно провалиться в шахту
    colliderRects.push({x0:SH0,z0:ZF-0.08,x1:DX0,z1:ZF+0.08,h:ceilOf(i),hy:y});
    colliderRects.push({x0:DX1,z0:ZF-0.08,x1:SH1,z1:ZF+0.08,h:ceilOf(i),hy:y});
  }

  // ---------- кабина ----------
  const cab=new THREE.Group(); scene.add(cab);
  const gw=[], gf=[];
  gf.push(mkBox(SH1-SH0-0.1,0.17,SZ1-SZ0-0.1,SCX,0.065,SCZ,1,1,false));
  gw.push(mkBox(0.2,2.75,SZ1-SZ0-0.1,SH0+0.15,1.375,SCZ,1,1,false));
  gw.push(mkBox(0.2,2.75,SZ1-SZ0-0.1,SH1-0.15,1.375,SCZ,1,1,false));
  gw.push(mkBox(SH1-SH0-0.1,2.75,0.2,SCX,1.375,SZ1-0.15,1,1,false));
  gw.push(mkBox(SH1-SH0-0.1,0.12,0.16,SCX,2.69,ZK,1,1,false));
  gw.push(mkBox(SH1-SH0-0.1,0.12,SZ1-SZ0-0.1,SCX,2.81,SCZ,1,1,false));
  cab.add(new THREE.Mesh(mergeGeos(gw),mCab));
  cab.add(new THREE.Mesh(mergeGeos(gf),mCabF));
  cab.add(new THREE.Mesh(mkBox(1.3,0.08,1.3,SCX,2.71,SCZ,1,1,false),mLamp));
  // отдельной лампы в кабине больше нет: это был ещё один свет в шейдере на весь
  // экран. Кабину освещает «этажная» лампа офиса — она переезжает в шахту, когда
  // игрок внутри (см. officeLights в главном цикле)
  // кнопочная панель: 9 этажей + крыша, снизу вверх 1..9 К
  const btnMat=LV.map(()=>new THREE.MeshBasicMaterial({color:0x2a2f34}));
  cab.add(new THREE.Mesh(mkBox(0.05,1.85,0.26,SH0+0.28,1.85,SZ0+1.0,1,1,false),mFrame));
  for(let i=0;i<NL;i++) cab.add(new THREE.Mesh(mkBox(0.05,0.14,0.2,SH0+0.31,0.98+i*0.16,SZ0+1.0,1,1,false),btnMat[i]));   // ФБ105-5: шаг 0.16 — при 0.185 верхняя кнопка (9 этаж/К) вылезала за лампу кабины (2.71) («номер этажа не помещается»)
  // створки двери кабины
  const cabDoor=[];
  for(const dx of [DX0+LEAF/2,DX1-LEAF/2]){
    const m=new THREE.Mesh(new THREE.BoxGeometry(LEAF,DH,0.12),mDoor);
    m.position.set(dx,FLO+DH/2,ZK); cab.add(m); cabDoor.push(m);
  }
  // табло этажа внутри кабины
  const dcan=document.createElement('canvas'); dcan.width=256; dcan.height=110;
  const dctx=dcan.getContext('2d'); const dTex=new THREE.CanvasTexture(dcan);
  const disp=new THREE.Mesh(new THREE.PlaneGeometry(1.15,0.5), new THREE.MeshBasicMaterial({map:dTex,transparent:true,side:THREE.DoubleSide}));
  disp.position.set(SCX,2.34,SZ1-0.16); disp.rotation.y=Math.PI; cab.add(disp);
  let dKey='';
  function drawDisp(){
    const going=!(st==='idle'&&req===cur), up=LV[req].y>cab.position.y;
    const key=cur+'|'+req+'|'+(going?(up?1:2):0);
    if(key===dKey) return; dKey=key;
    dctx.fillStyle='#0a0d11'; dctx.fillRect(0,0,256,110);
    dctx.strokeStyle='#2b343c'; dctx.lineWidth=7; dctx.strokeRect(3.5,3.5,249,103);
    dctx.textAlign='center'; dctx.textBaseline='middle';
    dctx.fillStyle='#39ff70'; dctx.font='bold 78px Arial'; dctx.shadowColor='#39ff70'; dctx.shadowBlur=18;
    dctx.fillText(LV[cur].label,84,57); dctx.shadowBlur=0;
    if(going){
      dctx.fillStyle='#ffd94a';
      dctx.beginPath();
      if(up){ dctx.moveTo(178,18); dctx.lineTo(158,44); dctx.lineTo(198,44); }
      else  { dctx.moveTo(178,44); dctx.lineTo(158,18); dctx.lineTo(198,18); }
      dctx.closePath(); dctx.fill();
      dctx.font='bold 38px Arial'; dctx.fillText(LV[req].label,178,86);
    } else {
      dctx.fillStyle='#4a5865'; dctx.font='bold 30px Arial'; dctx.fillText('1-9 0',178,57);
    }
    dTex.needsUpdate=true;
  }
  cab.position.y=LV[0].y;

  // ---------- состояние ----------
  let cur=0, req=0, st='idle', v=0, cabAmt=1;
  const doorAmt=LV.map((_L,i)=>i===0?1:0);
  const cRect={x0:SH0+0.05,z0:SZ0+0.05,x1:SH1-0.05,z1:SZ1-0.05,h:LV[0].y+FLO};
  floorRects.push(cRect);

  const walkY=()=> cab.position.y+FLO;                                  // пол кабины
  const onPlate=(x,z,y)=> x>SH0+0.05&&x<SH1-0.05&&z>SZ0+0.05&&z<SZ1-0.05&&Math.abs(y-walkY())<0.5;
  const inCab=(x,z,y)=> x>SH0+0.35&&x<SH1-0.05&&z>SZ0+0.5&&z<SZ1-0.05&&Math.abs(y-walkY())<0.5;
  const atDoors=(x,z)=> x>SH0+0.1&&x<SH1-0.05&&z>SZ0-2.6&&z<SZ1-0.05;
  function lvlOf(y){ let bi=-1,bd=1.25; for(let i=0;i<NL;i++){ const d=Math.abs(LV[i].y+FLO-y); if(d<bd){bd=d;bi=i;} } return bi; }

  function interact(){
    if(driving) return false;
    const p=playerState;
    if(!atDoors(p.x,p.z)) return false;
    const i=lvlOf(p.y); if(i<0) return false;
    req=i; drawDisp();
    return true;
  }
  function selectKey(i){
    if(driving||i<0||i>=NL) return false;
    const p=playerState;
    if(!inCab(p.x,p.z,p.y)) return false;
    req=i; drawDisp();
    return true;
  }
  // стоим на кабине — держим уровень её пола
  function carry(ps){ if(ps.vy>0) return false; if(!onPlate(ps.x,ps.z,ps.y)) return false; ps.y=walkY(); ps.vy=0; return true; }

  function update(dt){
    const openPhase=(st==='idle'||st==='opening');
    const k=1-Math.exp(-5.5*dt);
    for(let i=0;i<NL;i++){
      const tg=(openPhase&&i===cur)?1:0;
      doorAmt[i]=Math.abs(doorAmt[i]-tg)<0.004?tg:LP(doorAmt[i],tg,k);
    }
    const ctg=openPhase?1:0; cabAmt=Math.abs(cabAmt-ctg)<0.004?ctg:LP(cabAmt,ctg,k);
    if(st==='idle'){ if(req!==cur){ st='closing'; v=0; } }
    else if(st==='closing'){ if(doorAmt[cur]<=0.01&&cabAmt<=0.01) st='moving'; }
    else if(st==='moving'){
      const dy=LV[req].y-cab.position.y, ad=Math.abs(dy);
      const vmax=CL(Math.sqrt(2*1.7*ad),0,3.6);
      v=LP(v,vmax,1-Math.exp(-3.2*dt));
      cab.position.y += (dy>0?1:-1)*Math.min(v*dt,ad);
      if(ad<0.01){ cab.position.y=LV[req].y; cur=req; v=0; st='opening'; dingSound(); }
    }
    else if(st==='opening'){ if(doorAmt[cur]>=0.99&&cabAmt>=0.99) st='idle'; }
    for(let i=0;i<NL;i++){
      const L=leaves[i], a=doorAmt[i];
      L.a.position.x=DX0+LEAF/2-a*LEAF; L.b.position.x=DX1-LEAF/2+a*LEAF;
      L.col.open=a>0.55;
    }
    cabDoor[0].position.x=DX0+LEAF/2-cabAmt*LEAF;
    cabDoor[1].position.x=DX1-LEAF/2+cabAmt*LEAF;
    cRect.h=cab.position.y+FLO;
    for(let i=0;i<NL;i++){
      const here=(st==='idle'&&i===cur), tgt=(i===req&&st!=='idle');
      btnMat[i].color.setHex(here?0x39ff70:(tgt?0xffd94a:0x2a2f34));
    }
    drawDisp();
    setHint();
  }

  const hintEl=document.createElement('div'); hintEl.id='elevHint'; document.body.appendChild(hintEl);
  let hintPrev='__init__';
  function setHint(){
    let t='';
    if(!driving){
      const p=playerState;
      if(atDoors(p.x,p.z)){
        const i=lvlOf(p.y);
        if(i>=0){
          const up=LV[req].y>cab.position.y;
          if(inCab(p.x,p.z,p.y)){
            if(st==='idle') t='ЛИФТ · ЭТАЖ '+LV[cur].label+' · КНОПКИ 1-9 · 0 = КРЫША';
            else if(st==='moving') t='ЛИФТ · '+(up?'▲':'▼')+' ЭТАЖ '+LV[req].label;
            else if(st==='closing') t='ЛИФТ · ДВЕРИ ЗАКРЫВАЮТСЯ · '+(up?'▲':'▼')+' ЭТАЖ '+LV[req].label;
            else t='ЛИФТ · ЭТАЖ '+LV[req].label+' · ДВЕРИ ОТКРЫТЫ';
          }
          else if((st==='closing'||st==='moving')&&req===i) t='ЛИФТ ЕДЕТ: ЭТАЖ '+LV[i].label;
          else if((st==='idle'||st==='opening')&&cur===i) t='ЛИФТ ЗДЕСЬ · ВХОДИ В КАБИНУ';
          else t='E — ВЫЗВАТЬ ЛИФТ';
        }
      }
    }
    if(t!==hintPrev){ hintPrev=t; hintEl.textContent=t; hintEl.style.opacity=t?1:0; }
  }

  return {update,interact,selectKey,carry,setHint,walkY,onPlate,atDoors,lv:NL,cabY:()=>cab.position.y,scx:SCX,scz:SCZ,
          moving:()=>st==='moving', playerIn:()=>inCab(playerState.x,playerState.z,playerState.y)};
})();
// ============================================================
// ЛИФТ ARASAKA (AELEV) — холл ⇄ пентхаус Адама. Снят один-в-один с офисного
// ELEV: та же машина состояний (закрыть→ехать→открыть), та же ОДНА дверная пара
// на западную грань шахты (снизу — в холл, сверху — в комнату). Ключевой момент,
// из-за которого всё раньше ломалось: у дверного коллайдера КАЖДОГО этажа свои
// h/hy именно этого этажа (формула офиса: h=y+FLO+DH, hy=y-0.4) — collide() при
// ходьбе пропускает игрока ниже hy или выше h, поэтому закрытая дверь пентхауса
// не торчит стеной в холле, и наоборот. Профиль хода быстрее офисного
// (vmax 11 вместо 3.6): 130 м иначе ехались бы ~40 секунд.
// ============================================================
const AELEV=(function(){
  const SH0=ARS.SH0, SH1=ARS.SH1, SZ0=ARS.SHZ0, SZ1=ARS.SHZ1;
  const SCX=(SH0+SH1)/2, SCZ=(SZ0+SZ1)/2;
  const DZ0=ARS.DZ0, DZ1=ARS.DZ1;                 // проём дверей 2 м (западная грань)
  const XF=SH0-0.12, XD=SH0+0.06, XK=SH0+0.22;    // портал / створки шахты / створки кабины
  const LEAF=1.0, DH=2.5, FLO=0.15;
  const LV=[{y:PLAT_H},{y:ARS.RFLOOR},{y:ARS.MB}];   // метки H/A/M не читаются (табло — floorOf(), подсказки — LVN[]), свойство label удалено
  const LVN=['ХОЛЛ','ПЕНТХАУС (АДАМ)','МИКОШИ'];   // human-имена для подсказок (порядок = LV)
  const NL=LV.length;
  const mDoor=stdMat(0x8e979f,0.28,{metalness:0.8});
  const mCab=stdMat(0x39404a,0.35,{metalness:0.7}), mCabF=stdMat(0x171b21,0.6);
  const mLamp=new THREE.MeshBasicMaterial({color:0xfff0d2});

  // ---------- статика-коллайдеры: створки закрыты всегда (откроются машиной),
  //             h/hy — строгий диапазон этажа (см. шапку) ----------
  const staticCols=[];
  for(const fy of [PLAT_H,ARS.RFLOOR,ARS.MB]){   // у -1 своя пара дверных коллайдеров с h/hy этого уровня
    // x1 дотянута до XK+0.12: коллайдер накрывает весь «сэндвич» проёма (створки
    // шахты + зазор + створки кабины). Раньше кончался на XF+0.08, камера (blockedCam,
    // r=0.3) просачивалась за створки кабины и смотрела на лифт СНАРУЖИ — табло на
    // внутренних стенах было не видно ни при каком рисовании канвы
    const col={x0:XF-0.08,x1:XK+0.12,z0:DZ0,z1:DZ1,h:fy+FLO+DH,hy:fy-0.4,open:(fy===PLAT_H)};
    colliderRects.push(col); staticCols.push(col); arasaka.cols.push(col);
  }
  // простенки портала по бокам дверей + глухие стены шахты (запад над дверью, восток, север, юг);
  // простенки тоже до XK+0.12 — между этажами камера не должна выходить за створки кабины
  const shaftWallCols=[{x0:XF-0.08,z0:SZ0,x1:XK+0.12,z1:DZ0,h:ARS.SHTOP},{x0:XF-0.08,z0:DZ1,x1:XK+0.12,z1:SZ1,h:ARS.SHTOP},
                  {x0:SH1,z0:SZ0-0.2,x1:SH1+0.2,z1:SZ1+0.2,h:ARS.SHTOP},
                  {x0:SH0-0.2,z0:SZ1,x1:SH1+0.2,z1:SZ1+0.2,h:ARS.SHTOP},
                  {x0:SH0-0.2,z0:SZ0-0.2,x1:SH1+0.2,z1:SZ0,h:ARS.SHTOP}];
  for(const c of shaftWallCols){
    colliderRects.push(c); arasaka.cols.push(c);
    const upper=Object.assign({},c,{hy:ARS.SHTOP-0.3,h:ARS.CROWN_ROOF}); // upper shaft, aligned with the crown roof
    colliderRects.push(upper); arasaka.cols.push(upper);
  }
  // стены САМОЙ кабины — свои коллайдеры на всю высоту шахты: кабина стоит в шахте,
  // снаружи её никто не обходит, поэтому полная высота никому не мешает; зато камера
  // в кабине больше не вылетает за её стены ни при каком ракурсе, и игрок не ходит
  // сквозь стенки кабины. При детонации уйдут в arasaka.cols (open)
  for(const c of [{x0:SH1-0.3,z0:SZ0+0.05,x1:SH1,z1:SZ1-0.05,h:ARS.SHTOP},
                  {x0:SH0,z0:SZ0,x1:SH1,z1:SZ0+0.3,h:ARS.SHTOP},
                  {x0:SH0,z0:SZ1-0.3,x1:SH1,z1:SZ1,h:ARS.SHTOP}]){
    colliderRects.push(c); arasaka.cols.push(c);
  }

  // ---------- двери шахты (по две створки на этаж) ----------
  const leaves=[];
  for(let i=0;i<NL;i++){
    const y=LV[i].y;
    const a=new THREE.Mesh(new THREE.BoxGeometry(0.12,DH,LEAF),mDoor);
    const b=new THREE.Mesh(new THREE.BoxGeometry(0.12,DH,LEAF),mDoor);
    a.position.set(XD,y+FLO+DH/2,DZ0+LEAF/2); b.position.set(XD,y+FLO+DH/2,DZ1-LEAF/2);
    scene.add(a,b);
    leaves.push({a,b,col:staticCols[i]});
  }

  // ---------- кабина (зеркало офисной, ось двери — запад, в холл/комнату) ----------
  const cab=new THREE.Group(); scene.add(cab);
  const gw=[],gf=[];
  gf.push(mkBox(SH1-SH0-0.1,0.17,SZ1-SZ0-0.1,SCX,0.065,SCZ,1,1,false));
  gw.push(mkBox(SH1-SH0-0.1,2.75,0.2,SCX,1.375,SZ0+0.15,1,1,false));
  gw.push(mkBox(SH1-SH0-0.1,2.75,0.2,SCX,1.375,SZ1-0.15,1,1,false));
  gw.push(mkBox(0.2,2.75,SZ1-SZ0-0.1,SH1-0.15,1.375,SCZ,1,1,false));
  gw.push(mkBox(0.16,0.12,SZ1-SZ0-0.1,XK,2.69,SCZ,1,1,false));
  gw.push(mkBox(SH1-SH0-0.1,0.12,SZ1-SZ0-0.1,SCX,2.81,SCZ,1,1,false));
  cab.add(new THREE.Mesh(mergeGeos(gw),mCab));
  cab.add(new THREE.Mesh(mergeGeos(gf),mCabF));
  cab.add(new THREE.Mesh(mkBox(1.3,0.08,1.3,SCX,2.71,SCZ,1,1,false),mLamp));
  // кабина без своей лампы — светит «этажная» лампа, переезжающая к лифту (invariant 3)
  const btnMat=LV.map(()=>new THREE.MeshBasicMaterial({color:0x2a2f34}));
  cab.add(new THREE.Mesh(mkBox(0.86,0.5,0.06,SH0+1.17,1.5,SZ0+0.26,1,1,false),mCabF));  // панель шире: три кнопки этажей
  for(let i=0;i<NL;i++) cab.add(new THREE.Mesh(mkBox(0.2,0.14,0.05,SH0+0.9+i*0.28,1.5,SZ0+0.23,1,1,false),btnMat[i]));
  const cabDoor=[];
  for(const dz of [DZ0+LEAF/2,DZ1-LEAF/2]){
    const m=new THREE.Mesh(new THREE.BoxGeometry(0.12,DH,LEAF),mDoor);
    m.position.set(XK,FLO+DH/2,dz); cab.add(m); cabDoor.push(m);
  }
  const dcan=document.createElement('canvas'); dcan.width=256; dcan.height=110;
  const dctx=dcan.getContext('2d'); const dTex=new THREE.CanvasTexture(dcan);
  // ОДИН экран — на восточной стене, перед входящим (фидбек: «оставь один экран»).
  // Канва полностью закрашивает фон fillRect'ом → материал НЕпрозрачный (нет
  // transparent-прохода и сортировки) и односторонний; прежние дубли на северной/
  // южной стенах + их козырьки убраны — они существовали лишь потому, что экраны
  // раньше были замурованы в стены и «добирали» видимость с трёх сторон
  const disp=new THREE.Mesh(new THREE.PlaneGeometry(1.7,0.75),new THREE.MeshBasicMaterial({map:dTex}));
  disp.position.set(SH1-0.32,2.05,SCZ); disp.rotation.y=-Math.PI/2; cab.add(disp);
  // корпус-подложка: тёмно-синий козырёк, чуть шире экрана, выпирает из стены на 8 см
  const dback=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.85,1.8),new THREE.MeshBasicMaterial({color:0x14212e}));
  dback.position.set(SH1-0.28,2.05,SCZ); cab.add(dback);
  let dKey='';
  const floorOf=(y)=>{ const f=Math.round((y-PLAT_H)/3.6); return f===0?1:f; };   // счётчик этажей: холл=1, пентхаус≈36, Микоши=-1
  function drawDisp(){
    const going=!(st==='idle'&&req===cur), up=LV[req].y>cab.position.y;
    const key=floorOf(cab.position.y)+'|'+req+'|'+(going?(up?1:2):0);
    if(key===dKey) return; dKey=key;
    dctx.fillStyle='#0e1826'; dctx.fillRect(0,0,256,110);
    dctx.strokeStyle='#2fae5f'; dctx.lineWidth=10; dctx.strokeRect(5,5,246,100);   // рамка ярче: табло не должно теряться в тёмной кабине
    dctx.textAlign='center'; dctx.textBaseline='middle';
    dctx.fillStyle='#39ff70'; dctx.font='bold 84px Arial'; dctx.shadowColor='#39ff70'; dctx.shadowBlur=22;
    dctx.fillText(String(floorOf(cab.position.y)),84,57); dctx.shadowBlur=0;
    if(going){
      dctx.fillStyle='#ffd94a';
      dctx.beginPath();
      if(up){ dctx.moveTo(178,18); dctx.lineTo(158,44); dctx.lineTo(198,44); }
      else  { dctx.moveTo(178,44); dctx.lineTo(158,18); dctx.lineTo(198,18); }
      dctx.closePath(); dctx.fill();
      dctx.font='bold 44px Arial'; dctx.fillText(String(floorOf(LV[req].y)),178,86);
    } else {
      dctx.fillStyle='#4a5865'; dctx.font='bold 30px Arial'; dctx.fillText('1 2 3',178,57);
    }
    dTex.needsUpdate=true;
  }
  cab.position.y=LV[0].y;

  // ---------- состояние (машина идентична ELEV) ----------
  let cur=0, req=0, st='idle', v=0, cabAmt=1, off=false;   // off: после детонации машина стоит
  const doorAmt=LV.map((_L,i)=>i===0?1:0);
  const cRect={x0:SH0+0.05,z0:SZ0+0.05,x1:SH1-0.05,z1:SZ1-0.05,h:LV[0].y+FLO};
  floorRects.push(cRect);

  const walkY=()=> cab.position.y+FLO;
  const onPlate=(x,z,y)=> x>SH0+0.05&&x<SH1-0.05&&z>SZ0+0.05&&z<SZ1-0.05&&Math.abs(y-walkY())<1.5;   // 1.5, не 0.5: на 30 м/с кабина уходит до полуметра за кадр — игрок «отставал» и выпадал из carry
  const inCab=(x,z,y)=> x>SH0+0.35&&x<SH1-0.05&&z>SZ0+0.5&&z<SZ1-0.5&&Math.abs(y-walkY())<0.5;
  const atDoors=(x,z)=> z>SZ0+0.1&&z<SZ1-0.05&&x>XF-2.6&&x<SH1-0.05;
  function lvlOf(y){ let bi=-1,bd=1.25; for(let i=0;i<NL;i++){ const d=Math.abs(LV[i].y+FLO-y); if(d<bd){bd=d;bi=i;} } return bi; }

  function interact(){
    if(off||driving) return false;   // после детонации E не должен «съедаться» несуществующим лифтом
    const p=playerState;
    if(!atDoors(p.x,p.z)) return false;
    const i=lvlOf(p.y); if(i<0) return false;
    req=i; drawDisp();
    return true;
  }
  function selectKey(i){
    if(off||driving||i<0||i>=NL) return false;
    const p=playerState;
    if(!inCab(p.x,p.z,p.y)) return false;   // вне кабины — тихо, как у офисного ELEV (аудит-2: замки читались раньше гейта кабины — «НУЖЕН КЛЮЧ/ПРОПУСК» сыпалось по всей карте)
    if(i===1&&STORY.on&&!STORY.pass&&!arasaka.dead){ showMsg('ВЕРХНИЙ ЭТАЖ: НУЖЕН ПРОПУСК',2.6); return false; }   // сюжет: верх закрыт до разговора с Джонни
    if(i===2&&STORY.on&&!STORY.det&&!arasaka.dead){ showMsg('МИКОШИ: НУЖЕН КЛЮЧ — ОН У АДАМА',2.6); return false; } // сюжет: -1 закрыт ключом с тела Адама
    req=i; drawDisp();
    return true;
  }
  function carry(ps){
    if(off) return false;
    if(ps.vy>0){
      const maxY=walkY()+2.75-PLAYER_BODY_H; // cabin roof underside minus player body height
      if(onPlate(ps.x,ps.z,ps.y)&&ps.y>maxY){ ps.y=maxY; ps.vy=0; return true; }
      return false;
    }
    if(!onPlate(ps.x,ps.z,ps.y)) return false;
    ps.y=walkY(); ps.vy=0; return true;
  }

  function update(dt){
    if(off) return;   // после shutdown машина не должна переоткрывать col.open у створок
    const openPhase=(st==='idle'||st==='opening');
    const k=1-Math.exp(-5.5*dt);
    for(let i=0;i<NL;i++){
      const tg=(openPhase&&i===cur)?1:0;
      doorAmt[i]=Math.abs(doorAmt[i]-tg)<0.004?tg:LP(doorAmt[i],tg,k);
    }
    const ctg=openPhase?1:0; cabAmt=Math.abs(cabAmt-ctg)<0.004?ctg:LP(cabAmt,ctg,k);
    if(st==='idle'){ if(req!==cur){ st='closing'; v=0; } }
    else if(st==='closing'){ if(doorAmt[cur]<=0.01&&cabAmt<=0.01) st='moving'; }
    else if(st==='moving'){
      const dy=LV[req].y-cab.position.y, ad=Math.abs(dy);
      // не «реактивный»: была скорость ×3 (vmax 30, 129 м ≈ 6 с) — неспешная поездка ~11 с,
      // туда теперь влезают реплики Джонни (subQ). Пик 14 м/с, разгон/торможение мягче
      const vmax=CL(Math.sqrt(2*3.4*ad),0,14);
      v=LP(v,vmax,1-Math.exp(-2.6*dt));
      cab.position.y += (dy>0?1:-1)*Math.min(v*dt,ad);
      // ВЕЗЁМ МАШИНУ В ШАХТЕ (находка «AELEV»): кабина уезжала, машина оставалась в шахте —
      // в полу холла там ДЫРА, groundY с платформенным фолбэком «вешал» кузов в воздухе
      // (проба T9: cy=0.2 при cabY=18). Едет вместе с кабиной: x/z не трогаем (шахта
      // фиксирована), g.position.y пишем сами — y-синк 14_main гейтится по c.y<=0.2
      // и выше него кузов не трогает. Выезд из шахты на приехавшем этаже — через открытые двери.
      for(const c of cars){ if(c.dead||c.airT>0) continue;
        const cx=c.g.position.x, cz=c.g.position.z;
        if(cx>SH0-0.6&&cx<SH1+0.6&&cz>SZ0-0.6&&cz<SZ1+0.6){ c.y=c.g.position.y=cab.position.y+FLO; }
      }
      if(ad<0.01){ cab.position.y=LV[req].y; cur=req; v=0; st='opening'; dingSound(); }
    }
    else if(st==='opening'){ if(doorAmt[cur]>=0.99&&cabAmt>=0.99) st='idle'; }
    for(let i=0;i<NL;i++){
      const L=leaves[i], a=doorAmt[i];
      L.a.position.z=DZ0+LEAF/2-a*LEAF; L.b.position.z=DZ1-LEAF/2+a*LEAF;
      L.col.open=a>0.55;
    }
    cabDoor[0].position.z=DZ0+LEAF/2-cabAmt*LEAF;
    cabDoor[1].position.z=DZ1-LEAF/2+cabAmt*LEAF;
    cRect.h=cab.position.y+FLO;
    for(let i=0;i<NL;i++){
      const here=(st==='idle'&&i===cur), tgt=(i===req&&st!=='idle');
      btnMat[i].color.setHex(here?0x39ff70:(tgt?0xffd94a:0x2a2f34));
    }
    drawDisp(); setHint();
  }

  const hintEl=document.createElement('div'); hintEl.id='aelevHint'; document.body.appendChild(hintEl);
  let hintPrev='__init__';
  function setHint(){
    let t='';
    if(!driving){
      const p=playerState;
      if(atDoors(p.x,p.z)){
        const i=lvlOf(p.y);
        if(i>=0){
          const up=LV[req].y>cab.position.y;
          if(inCab(p.x,p.z,p.y)){
            if(st==='idle') t='ЛИФТ ARASAKA · '+LVN[cur]+' · 1 = ХОЛЛ · 2 = ПЕНТХАУС · 3 = МИКОШИ';
            else if(st==='moving') t='ЛИФТ ARASAKA · '+(up?'▲':'▼')+' '+LVN[req];
            else if(st==='closing') t='ДВЕРИ ЗАКРЫВАЮТСЯ · '+(up?'▲':'▼')+' '+LVN[req];
            else t='ЛИФТ ARASAKA · '+LVN[req]+' · ДВЕРИ ОТКРЫТЫ';
          }
          else if((st==='closing'||st==='moving')&&req===i) t='ЛИФТ ЕДЕТ: '+LVN[i];
          else if((st==='idle'||st==='opening')&&cur===i) t='ЛИФТ ARASAKA ЗДЕСЬ · ВХОДИ В КАБИНУ';
          else t='E — ВЫЗВАТЬ ЛИФТ ARASAKA';
        }
      }
    }
    if(t!==hintPrev){ hintPrev=t; hintEl.textContent=t; hintEl.style.opacity=t?'1':'0'; }
  }

  function shutdown(){   // детонация: машина останавливается, кабина и створки убираются, коллайдеры открыты
    off=true;
    // аудит: если детонация застала кабину в движении — сбросить состояние и погасить подсказку,
    // иначе update() навсегда выходит по off-гейту и moving()/текст #aelevHint зависают
    st='idle'; req=cur;
    hintPrev=''; hintEl.textContent=''; hintEl.style.opacity='0';
    for(const L of leaves){ L.col.open=true; scene.remove(L.a); scene.remove(L.b); }
    scene.remove(cab);
    const fi=floorRects.indexOf(cRect); if(fi>=0) floorRects.splice(fi,1);
  }

  return {update,interact,selectKey,carry,shutdown,walkY,onPlate,atDoors,lv:NL,cabY:()=>cab.position.y,scx:SCX,scz:SCZ,
          moving:()=>st==='moving', playerIn:()=>inCab(playerState.x,playerState.z,playerState.y)};
})();
// ============================================================
// АДАМ СМАШЕР — кибертелоохранник пентхауса. Снят по шаблону SPEC: chrome-тело
// через stdMat-пул, красные гребень/визор/венты делят arasakaRedMat (светятся в
// темноте), винтовка в правой руке. Зарегистрирован как пед: обычная ветка ходьбы
// гоняет его по периметру комнаты, а pedVisible сам прячет Адама, когда игрока нет
// на его этаже. Босс: киберброня (hp) — выстрелы не валят с одного попадания,
// полоска здоровья билбордом над головой. ФБ20: «смерть» постоянная — down=1e9,
// тело лежит вечно; флаг dead (добивание E / снос башни) убирает тело из сцены навсегда.
// ============================================================
let ADAM=null;
let adamBar=null;      // полоска hp: отдельный меш в сцене — тело крутится по пути ходьбы, а полоска обязана смотреть на камеру
(function(){
  const {g,parts}=makeHuman(true);
  for(let i=g.children.length-1;i>=0;i--){ const ch=g.children[i];
    if(ch.isMesh&&ch.geometry&&ch.geometry.parameters&&ch.geometry.parameters.radius===0.15) g.remove(ch); }   // причёска — её заменит ирокез
  g.scale.set(1.28,1.35,1.28);                              // ~2.8 м с ирокезом: игрок заметно ниже
  const chrome=stdMat(0x2f3339,0.34,{metalness:0.9}), darkChrome=stdMat(0x1d2126,0.42,{metalness:0.85});
  const gunMat=stdMat(0x14181e,0.3,{metalness:1.0});
  // Геометрия Адама собственная (общие torsoGeo/limb не трогаем — на них вся толпа):
  // мощный корпус, толстые конечности. Плечевые пивоты разнесены наружу — иначе руки
  // тонут в раздвинутом корпусе.
  const torsoMesh=g.children.find(c=>c.isMesh&&c.geometry===torsoGeo);
  if(torsoMesh){ torsoMesh.geometry=new THREE.CylinderGeometry(0.36,0.24,0.74,8).translate(0,0.37,0); torsoMesh.material=chrome; }
  const headMesh=g.children.find(c=>c.isMesh&&c.geometry===headGeo);
  if(headMesh){ headMesh.material=darkChrome; headMesh.scale.set(1.15,1.15,1.15); }
  for(const lp of [parts.legL,parts.legR]) if(lp.children[0]){ lp.children[0].geometry=limb(0.9,0.115); lp.children[0].material=chrome; }
  for(const ap of [parts.armL,parts.armR]){ if(ap.children[0]){ ap.children[0].geometry=limb(0.62,0.09); ap.children[0].material=chrome; } }
  parts.armL.position.x=-0.42; parts.armR.position.x=0.42;
  const add=(geo,mat,x,y,z,parent)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); (parent||g).add(m); return m; };
  add(new THREE.BoxGeometry(0.62,0.5,0.18),chrome,0,1.32,0.24);                              // нагрудная плита
  for(const sx of [-1,1]) add(new THREE.BoxGeometry(0.06,0.34,0.03),arasakaRedMat,sx*0.17,1.33,0.345); // красные венты груди
  add(new THREE.BoxGeometry(0.1,0.1,0.04),arasakaRedMat,0,1.33,0.345);                      // «ядро» между вентами
  for(const sx of [-1,1]){ const pad=new THREE.SphereGeometry(0.19,8,6); pad.scale(1.2,0.75,1.2); add(pad,chrome,sx*0.42,1.52,0); } // наплечники
  add(new THREE.BoxGeometry(0.52,0.16,0.32),darkChrome,0,0.93,0);                           // пояс
  for(const lp of [parts.legL,parts.legR]) add(new THREE.BoxGeometry(0.14,0.12,0.18),darkChrome,0,-0.45,0.09,lp);   // наколенники — дети pivot'а, ходят вместе с ногами
  for(const ap of [parts.armL,parts.armR]) add(new THREE.BoxGeometry(0.13,0.2,0.13),darkChrome,0,-0.42,0,ap);       // предплечья-броня
  add(new THREE.CylinderGeometry(0.11,0.13,0.12,6),darkChrome,0,1.66,0);                    // шея
  add(new THREE.BoxGeometry(0.42,0.5,0.18),darkChrome,0,1.28,-0.36);                        // ранец с «печенями»
  for(const sx of [-1,1]) add(new THREE.BoxGeometry(0.05,0.05,0.02),arasakaRedMat,sx*0.12,1.45,-0.455);
  add(new THREE.BoxGeometry(0.26,0.055,0.04),arasakaRedMat,0,1.7,0.135);                    // красный визор вместо глаз
  add(new THREE.BoxGeometry(0.07,0.26,0.5),arasakaRedMat,0,1.94,-0.02);                     // гребень
  // винтовка крупнее: корпус, ствол, магазин, красная полоска сверху
  const gun=new THREE.Group();
  const gbody=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.17,1.0),gunMat);
  const gbarrel=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.06,0.35),darkChrome); gbarrel.position.set(0,-0.02,-0.62);
  const gmag=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.24,0.14),darkChrome); gmag.position.set(0,-0.19,0.05);
  const gglow=new THREE.Mesh(new THREE.BoxGeometry(0.07,0.05,0.16),arasakaRedMat); gglow.position.set(0,0.05,-0.35);
  gun.add(gbody,gbarrel,gmag,gglow); gun.position.set(0.02,-0.5,-0.2); gun.rotation.x=0.3; parts.armR.add(gun);
  const amuz=new THREE.Object3D(); amuz.position.set(0,-0.02,-0.78); gun.add(amuz);   // дуло для плазмы
  for(const c of g.children) c.traverse(o=>{if(o.isMesh){o.castShadow=true;}});
  scene.add(g);
  const AX0=331.5,AX1=343,AZ0=235,AZ1=244.5, per=2*((AX1-AX0)+(AZ1-AZ0));   // патруль в пентхаусе (западнее шахты)
  ADAM={g,parts,x0:AX0,x1:AX1,z0:AZ0,z1:AZ1,per,s:Math.random()*per,spd:R(1.9,2.6),phase:Math.random()*9,down:0,fall:0,y:ARS.RFLOOR+0.02,vis:true,sh:true,
        boss:true,hp:160,hpMax:160,warned:false,hitCd:0,dead:false,muzzle:amuz};
  peds.push(ADAM);   // без него обычная ветка ходьбы не гоняет Адама по комнате
  // Полоска hp: canvas-текстура 320×52 (полоса намеренно толстая — 10/40 давала 3px на экране),
  // перерисовка только по событиям (удар/воскрешение) — в кадровом цикле canvas не трогаем.
  // noHit — чтобы scene.traverse не засунул её в smallTargets и пули не «стреляли» по самой полоске.
  const bc=cvw(320,52); const btex=new THREE.CanvasTexture(bc[0]);
  // fog:false — полоска это «UI», она не должна тускнеть в городском тумане
  adamBar={c:bc[0],x:bc[1],tex:btex,mesh:new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.5*52/320),rawColorMat(new THREE.MeshBasicMaterial({map:btex,transparent:true,depthWrite:false,fog:false}),'adamBar'))};
  adamBar.mesh.userData.noHit=true; scene.add(adamBar.mesh);
  // ориентацию берём в onBeforeRender: там камера та, которой реально рендерят кадр
  // (в ?pose=1 камера ставится в обёртке renderer.render — билбордить по camera в frame() было бы «не туда»)
  adamBar.mesh.onBeforeRender=function(r,s,c){ this.quaternion.copy(c.quaternion); };
  drawAdamBar();
})();
function drawAdamBar(){
  const c=adamBar.c,x=adamBar.x,W=c.width,H=c.height;
  x.clearRect(0,0,W,H);
  x.fillStyle='#ff5567'; x.font='bold 17px monospace'; x.fillText('ADAM SMASHER',3,18);
  x.fillStyle='#f2dfe3'; x.font='13px monospace'; x.fillText(Math.max(0,Math.ceil(ADAM.hp))+'/'+ADAM.hpMax,W-88,18);
  x.fillStyle='#140b10'; x.fillRect(0,24,W,26);
  const f=CL(ADAM.hp/ADAM.hpMax,0,1);
  if(f>0){ x.fillStyle='#e8152a'; x.fillRect(4,28,(W-8)*f,18); }
  x.fillStyle='#140b10'; for(let i=1;i<8;i++) x.fillRect(Math.round(W/8*i)-2,28,3,18);   // сегментные засечки — полоска «кибер», сегментированная
  x.strokeStyle='#ff4056'; x.lineWidth=3; x.strokeRect(2,25,W-4,24);
  adamBar.tex.needsUpdate=true;
}
function adamBarFrame(dt){
  if(ADAM.hitCd>0) ADAM.hitCd=Math.max(0,ADAM.hitCd-dt);
  const g=ADAM.g, by=g.position.y+2.95;
  const vis=ADAM.vis && ADAM.down<=0 && !ADAM.dead && !arasaka.dead;
  if(adamBar.mesh.visible!==vis) adamBar.mesh.visible=vis;
  if(!vis) return;
  adamBar.mesh.position.set(g.position.x,by,g.position.z);   // ориентация — в onBeforeRender меша
  // масштаб как в GTA-неймтегах: полоска читается и на 25 м, и в упор
  const dx=g.position.x-playerState.x, dz=g.position.z-playerState.z, dy=by-(playerState.y+1.4);
  const s=CL(Math.sqrt(dx*dx+dy*dy+dz*dz)*0.055,0.8,2.2);
  adamBar.mesh.scale.set(s,s,s);
}
function adamHitSound(){ try{   // лязг брони: два тона со спадом + короткий визг шума через highpass
  actx=actx||new (window.AudioContext||window.webkitAudioContext)();
  const t0=actx.currentTime;
  for(const [f,d0] of [[420,0],[980,0.025]]){
    const o=actx.createOscillator(), g=actx.createGain();
    o.type='square'; o.frequency.setValueAtTime(f,t0+d0); o.frequency.exponentialRampToValueAtTime(f*0.45,t0+d0+0.09);
    g.gain.setValueAtTime(0.05,t0+d0); g.gain.exponentialRampToValueAtTime(0.001,t0+d0+0.1);
    o.connect(g); g.connect(actx.destination); o.start(t0+d0); o.stop(t0+d0+0.11);
  }
  const len=Math.floor(actx.sampleRate*0.05);
  const buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2);
  const src=actx.createBufferSource(); src.buffer=buf;
  const fl=actx.createBiquadFilter(); fl.type='highpass'; fl.frequency.value=2500;
  const gn=actx.createGain(); gn.gain.setValueAtTime(0.06,t0); gn.gain.exponentialRampToValueAtTime(0.001,t0+0.05);
  src.connect(fl); fl.connect(gn); gn.connect(actx.destination); src.start(t0);
}catch(e){} }
// ============================================================
// РОК «CHIPPITZ STYLE» (Jonny Silverhand) — играет, когда игрок в башне Арасаки.
// Полностью процедурный WebAudio: пауэр-аккорды (расстроенные пилы → waveshaper →
// lowpass), бас, бочка/малый/хэт из общего шума. Планирование нот — lookahead на
// 0.6 с из updateRock (кадровых аллокаций нет: планируются только короткие ноды
// WebAudio, они сами себя удаляют после stop).
// ============================================================
const ROCK={on:false,nextT:0,step:0,stepDur:60/132/2,master:null,shaper:null,lp:null,noise:null};
const ROCK_ROOTS=[82.41,82.41,82.41,0,82.41,82.41,98,98,82.41,82.41,82.41,0,110,110,98,82.41]; // Em-чаг с паузами (0 = глушение), 2 такта
function rockCurve(){ const n=2048,c=new Float32Array(n); for(let i=0;i<n;i++){ const x=i/(n-1)*2-1; c[i]=Math.tanh(x*3.2); } return c; }
function startRock(){
  if(!actx) return;
  if(!ROCK.master){
    ROCK.shaper=actx.createWaveShaper(); ROCK.shaper.curve=rockCurve(); ROCK.shaper.oversample='2x';
    ROCK.lp=actx.createBiquadFilter(); ROCK.lp.type='lowpass'; ROCK.lp.frequency.value=2200; ROCK.lp.Q.value=1.1;
    ROCK.master=actx.createGain(); ROCK.master.gain.value=0;
    ROCK.shaper.connect(ROCK.lp); ROCK.lp.connect(ROCK.master); ROCK.master.connect(actx.destination); // master-гейн initAudio — локальный, как в detonateSound
    ROCK.noise=actx.createBuffer(1,Math.floor(actx.sampleRate*0.3),actx.sampleRate);
    const d=ROCK.noise.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
  }
  const g=ROCK.master.gain, t=actx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001,g.value),t);
  g.linearRampToValueAtTime(0.2,t+0.9);
  ROCK.on=true; ROCK.step=0; ROCK.nextT=t+0.1;
}
function stopRock(){
  if(!ROCK.on||!ROCK.master) return;
  const g=ROCK.master.gain, t=actx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value,t);
  g.linearRampToValueAtTime(0,t+1.2);
  ROCK.on=false;
}
function rockHit(t,f0,f1,dur,vol){ // бочка: синус с падением частоты
  const o=actx.createOscillator(),g=actx.createGain(); o.type='sine';
  o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(f1,t+dur);
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  o.connect(g); g.connect(ROCK.master); o.start(t); o.stop(t+dur+0.05);
}
function rockNoise(t,dur,vol,ftype,fr){
  const s=actx.createBufferSource(); s.buffer=ROCK.noise; s.playbackRate.value=1+R(-0.2,0.2);
  const f=actx.createBiquadFilter(); f.type=ftype; f.frequency.value=fr;
  const g=actx.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  s.connect(f); f.connect(g); g.connect(ROCK.master); s.start(t); s.stop(t+dur+0.05);
}
function scheduleStep(s,t){
  const root=ROCK_ROOTS[s%16];
  if(root){ // пауэр-аккорд: корень + квинта + октава, короткий чаг (palm mute)
    for(const [m,det,v] of [[1,7,0.1],[1.5,-6,0.075],[2,10,0.06]]){
      const o=actx.createOscillator(),g=actx.createGain(); o.type='sawtooth';
      o.frequency.value=root*m; o.detune.value=det;
      g.gain.setValueAtTime(0.0001,t);
      g.gain.exponentialRampToValueAtTime(v,t+0.008);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.15);
      o.connect(g); g.connect(ROCK.shaper); o.start(t); o.stop(t+0.18);
    }
    const o=actx.createOscillator(),g=actx.createGain(); o.type='sawtooth'; o.frequency.value=root/2;   // бас — на каждой доле
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.13,t+0.015);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.2);
    o.connect(g); g.connect(ROCK.lp); o.start(t); o.stop(t+0.24);
  }
  if(s%2===0) rockHit(t,150,42,0.13,0.55);                                     // бочка на каждой доле
  if(s%8===4){ rockHit(t,230,150,0.07,0.16); rockNoise(t,0.16,0.32,'bandpass',1500); }  // AUDIT: снэр на 3-ю долю (шаг=восьмая, 8 шагов/такт; подпись «на 2 и 4» не соответствовала коду — ритм не тронут)
  rockNoise(t,0.03,s%2?0.05:0.026,'highpass',7800);   // хэт: глуше на четвертях, звонче на восьмых
}
function updateRock(){
  if(arasaka.dead){ if(ROCK.on) stopRock(); return; }
  const p=playerState;
  let inAr=AELEV.playerIn();
  if(!inAr&&!driving){
    if(p.y>ARS.RFLOOR-2&&p.y<ARS.RFLOOR+3.64&&p.x>ARS.CR0&&p.x<ARS.CR1&&p.z>ARS.CRZ0&&p.z<ARS.CRZ1) inAr=true; // пентхаус, не кровля короны
    else if(p.y<PLAT_H+2.5&&p.x>ARS.SL0&&p.x<ARS.SL1&&p.z>ARS.SLZ0&&p.z<ARS.SLZ1) inAr=true;       // холл
    else if(p.y<PLAT_H+2&&p.x>ARS.SL0-10&&p.x<ARS.SL0&&p.z>229&&p.z<239) inAr=true;                // подход по линии к входу
  }
  if(inAr&&!ROCK.on) startRock();
  else if(!inAr&&ROCK.on) stopRock();
  if(ROCK.on&&actx){
    if(ROCK.nextT<actx.currentTime) ROCK.nextT=actx.currentTime+0.05;   // после suspend вкладки nextT отстаёт от currentTime — while распланирует сотни прошедших шагов залпом (аудит-3)
    while(ROCK.nextT<actx.currentTime+0.6){
      scheduleStep(ROCK.step,ROCK.nextT);
      ROCK.step=(ROCK.step+1)%16; ROCK.nextT+=ROCK.stepDur;
    }
  }
}

// Позиция на маршруте пишется прямо в объект педа: вариант, возвращающий новый
// {x,z}, на 2600 итераций каждый кадр = ~5000 мусорных объектов в секунду (GC).
function pedPathTo(p,s){
  let d=s%p.per; const w=p.x1-p.x0, dd=p.z1-p.z0;
  if(d<w){ p.px=p.x0+d; p.pz=p.z0; return p; }
  d-=w; if(d<dd){ p.px=p.x1; p.pz=p.z0+d; return p; }
  d-=dd; if(d<w){ p.px=p.x1-d; p.pz=p.z1; return p; }
  d-=w; p.px=p.x0; p.pz=p.z1-d; return p;
}
// тени педов нужны только вблизи: в shadow-проходе это разница между ~1800
// мешами и ~200. Флаг p.sh помнит состояние, чтобы не идти по children каждый кадр.
function setPedShadow(p,on){ p.g.traverse(o=>{ if(o.isMesh) o.castShadow=on&&!o.userData.noShadow; }); p.sh=on; }   // ФБ21: noShadow — часть без тени даже при включённой (полупрозрачный щит риота давал бы сплошную тень)
// Скрытых пешеходов вообще убираем из графа сцены: иначе three.js каждый кадр
// пересобирает матрицы ~20000 мешей толпы, даже тех, что далеко и не видны.
function lodNoHit(){}   // noop-рейкаст для LOD-скрытых частей педа (общий — на часть НЕ аллоцируем)
function setPedVisible(p,v){
  // LOD: дальше 45 м у видимых педов не рисуются руки/причёска/фуражка (у женщин ещё
  // грудь и длинные волосы) — на этой дистанции рука ~2 px. Было 60 м; по профилю ФБ15-2
  // пешеходы давали ~900 из ~1650 draw calls (фидбек «фпс чуть подпросели»)
  if(v&&p.g.userData.lod){
    const dx=p.g.position.x-playerState.x, dz=p.g.position.z-playerState.z;
    const far=dx*dx+dz*dz>2025;
    if(p._lod!==far){ p._lod=far; const L2=p.g.userData.lod;
      for(let i=0;i<L2.length;i++){ const m=L2[i];
        // r128 Raycaster НЕ проверяет visible: скрытые руки/причёски/фуражки рейкастились на каждом выстреле.
        // При скрытии raycast подменяем на noop (оригинал сохраняем в userData._rc), при показе — возвращаем.
        if(far){ if(!m.userData._rc){ m.userData._rc=m.raycast; m.raycast=lodNoHit; } }
        else if(m.userData._rc){ m.raycast=m.userData._rc; m.userData._rc=null; }
        m.visible=!far; } }
  }
  if(p.vis===v) return;
  p.vis=v; p.g.visible=v;
  if(v){ p.g.parent||scene.add(p.g); } else { p.g.parent&&p.g.parent.remove(p.g); }
}

