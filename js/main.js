/* eslint-disable */
import * as THREE from 'three';
import Stats from 'three/addons/libs/stats.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { Octree } from 'three/addons/math/Octree.js';
import { OctreeHelper } from 'three/addons/helpers/OctreeHelper.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';

/* ============ Utils ============ */
const $ = (s, r=document)=>r.querySelector(s);
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rng=THREE.MathUtils;

/* ============ Estilos y splash atractivo ============ */
const style=document.createElement('style');
style.textContent=`
:root{--glass:rgba(255,255,255,.08);--acc:#ff7a18;--acc2:#66d2ff;--txt:#e6f2ff}
html,body{margin:0;height:100%;background:#0b1220;color:var(--txt);font-family:Inter,system-ui,Segoe UI,Roboto,Helvetica,Arial,sans-serif}
#loading,#start{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:10}
.splash{width:min(780px,92vw);padding:28px 24px;border-radius:18px;background:linear-gradient(135deg,rgba(10,18,36,.85),rgba(10,18,36,.55));
box-shadow:0 10px 40px rgba(0,0,0,.4);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.12);text-align:center}
.logo{font-size:44px;font-weight:900;letter-spacing:.5px;margin-bottom:6px;background:linear-gradient(90deg,var(--acc),var(--acc2));-webkit-background-clip:text;background-clip:text;color:transparent}
.subtitle{opacity:.95;margin-bottom:18px}
kbd{background:var(--glass);border:1px solid rgba(255,255,255,.15);border-bottom-color:rgba(0,0,0,.35);padding:3px 7px;border-radius:6px}
.actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:10px;opacity:.95}
.btnPrimary{margin-top:16px;display:inline-block;padding:12px 18px;border-radius:12px;border:none;cursor:pointer;font-weight:800;color:#001b14;background:linear-gradient(180deg,var(--acc),#ff5a00);box-shadow:0 10px 25px rgba(255,122,24,.35)}
.btnPrimary:hover{transform:translateY(-1px)}
.bar{width:100%;height:12px;background:rgba(255,255,255,.1);border-radius:999px;overflow:hidden;margin:10px 0 8px}
.bar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,var(--acc),var(--acc2))}
.small{opacity:.85;font-size:12px}
.ui-hide{pointer-events:none;animation:fadeOut .24s ease forwards}
@keyframes fadeOut{to{opacity:0;transform:translateY(6px)}}
#hud{position:absolute;inset:0;pointer-events:none}
#cross{position:absolute;left:50%;top:50%;width:12px;height:12px;transform:translate(-50%,-50%);border:2px solid rgba(0,0,0,.7);border-radius:2px}
.badge{position:absolute;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.35);color:#fff;font:600 14px system-ui}
#timer{left:16px;top:12px} #score{right:16px;top:12px}
#minimap{position:absolute;left:12px;top:12px;width:220px;height:220px;border:2px solid rgba(255,255,255,.6);background:rgba(0,0,0,.15);border-radius:6px;pointer-events:none}
.toasts{position:absolute;left:50%;top:16%;transform:translateX(-50%);display:flex;gap:8px;flex-direction:column;align-items:center}
.toast{padding:8px 12px;border-radius:10px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.12);font-weight:700}
`;
document.head.appendChild(style);

/* ============ UI de carga (arregla “99%”) ============ */
const container = document.getElementById('container');
const loading = document.createElement('div'); loading.id='loading';
loading.innerHTML = `
  <div class="splash">
    <div class="logo">💥 <b>TIME HUNT</b> 💥</div>
    <div class="subtitle">Arcade 3D: destruye, <b>ESQUIVA</b> y encuentra el tesoro antes de que el tiempo se agote.</div>
    <div class="bar"><i></i></div>
    <div class="small"><span id="pct">0%</span></div>
    <div class="actions small">
      <div><kbd>WASD</kbd> mover · <kbd>Shift</kbd> correr · <kbd>Ctrl</kbd> agacharse · <kbd>Q</kbd> esquivar · <kbd>Espacio</kbd> saltar · <kbd>C</kbd> 1ª/3ª</div>
    </div>
    <button id="btnStartSplash" class="btnPrimary">¡Jugar ahora!</button>
  </div>`;
container.appendChild(loading);
const loadFill = loading.querySelector('.bar i'), loadPct = loading.querySelector('#pct');
const bootManager = new THREE.LoadingManager();
const gltfBoot = new GLTFLoader(bootManager).setPath('./models/gltf/');
const fbxBoot  = new FBXLoader(bootManager);
let worldReady=false;
bootManager.onProgress = (_u,loaded,total)=>{const p=total?Math.round(loaded/total*100):100; loadFill.style.width=p+'%'; loadPct.textContent=p+'%';};
const finishLoadingUI=()=>{loadFill.style.width='100%';loadPct.textContent='100%';setTimeout(()=>loading.classList.add('ui-hide'),220);}
bootManager.onLoad=finishLoadingUI;
$('#btnStartSplash').addEventListener('click',()=>startGame()); // <-- inicia directo

/* ============ Escena base ============ */
const clock=new THREE.Clock();
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x88ccee); scene.fog=new THREE.Fog(0x88ccee,0,250);
const camera=new THREE.PerspectiveCamera(70, innerWidth/innerHeight, .1, 2000); camera.rotation.order='YXZ'; camera.layers.enable(2);

const playerRig=new THREE.Object3D(), yawRig=new THREE.Object3D(), pitchRig=new THREE.Object3D();
scene.add(playerRig); playerRig.add(yawRig); yawRig.add(pitchRig); pitchRig.add(camera);

const EYE_STAND=1.65, EYE_CROUCH=1.0; let eyeH=EYE_STAND;
let VIEW='third', lookSensitivity=.002, pitchMin=-Math.PI/2+.05, pitchMax=Math.PI/2-.05;
const CAM_OFFSET=V(.40,.18,1.70), camRay=new THREE.Raycaster();
const applyCameraOffset=()=>{if(VIEW==='first'){camera.position.set(0,eyeH,0);return;} camera.position.set(0,eyeH,0);};
const SELF_SAFE_DIST=()=>playerCollider.radius+.50;
const preventCameraClipping=()=>{ if(VIEW!=='third') return;
  const pivot=pitchRig.localToWorld(V(0,eyeH,0)), desired=pitchRig.localToWorld(CAM_OFFSET.clone());
  const dir=desired.clone().sub(pivot); let dist=dir.length(); if(dist<1e-4) return; dir.normalize();
  camRay.set(pivot,dir); camRay.far=dist; const minSelf=SELF_SAFE_DIST(); const hits=camRay.intersectObjects(staticMeshes,true);
  let t=dist; if(hits.length) t=Math.max(minSelf,hits[0].distance-.20); t=Math.max(minSelf,Math.min(t,dist));
  camera.position.copy(pitchRig.worldToLocal(pivot.clone().addScaledVector(dir,t)));
};
document.addEventListener('keydown',e=>{if(e.code==='KeyC') VIEW=(VIEW==='third')?'first':'third';});

const hemi=new THREE.HemisphereLight(0x8dc1de,0x00668d,1.4); hemi.position.set(2,1,1); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,2.2); sun.position.set(-5,25,-1); sun.castShadow=true;
Object.assign(sun.shadow.camera,{near:.01,far:500,right:30,left:-30,top:30,bottom:-30});
sun.shadow.mapSize.set(1024,1024); sun.shadow.radius=4; sun.shadow.bias=-0.00006; scene.add(sun);

const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.VSMShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.0;
container.appendChild(renderer.domElement);

const stats=new Stats(); stats.domElement.style.position='absolute'; stats.domElement.style.top='0'; container.appendChild(stats.domElement);

/* ============ Física y colisiones ============ */
const GRAVITY=30, NUM_SPHERES=40, SPHERE_RADIUS=.2, STEPS_PER_FRAME=3, CLEARANCE=0.01; // 1 cm
const BOMB={FUSE:2200,R:5.5,IMP:28,DMG:55,IMPACT_EXPLODE:true};
const worldOctree=new Octree();

/* Bombas */
const spheres=[]; let sphereIdx=0; const bombMat=new THREE.MeshStandardMaterial({color:0x222,metalness:.6,roughness:.4,emissive:0x330000,emissiveIntensity:.35,fog:true});
for(let i=0;i<NUM_SPHERES;i++){ const m=new THREE.Mesh(new THREE.IcosahedronGeometry(SPHERE_RADIUS,3),bombMat); m.castShadow=m.receiveShadow=true;
  const wick=new THREE.PointLight(0xff7722,0,2); wick.position.set(0,.15,0); m.add(wick); scene.add(m);
  spheres.push({mesh:m,collider:new THREE.Sphere(V(0,-100,0),SPHERE_RADIUS),velocity:V(),isBomb:true,fuseEnd:-1,exploded:false,wick});
}

/* Jugador/cápsula + crouch real */
const PLAYER_RADIUS=.42, PLAYER_STAND=1.70, PLAYER_CROUCH=1.00;
const playerCollider=new Capsule(V(0,.05+PLAYER_RADIUS,0), V(0,.05+PLAYER_RADIUS+PLAYER_STAND,0), PLAYER_RADIUS);
const playerVelocity=V(), playerDirection=V(); playerRig.position.copy(playerCollider.end);
let playerOnFloor=false, mouseTime=0, crouched=false, sprint=false, dodgeCD=0, dodgeT=0, dodgeActive=false;

function setCrouch(state){
  if(state===crouched) return;
  if(!state){ // intentar levantar
    const test=new Capsule(playerCollider.start.clone(), playerCollider.start.clone().add(V(0,PLAYER_STAND,0)), PLAYER_RADIUS);
    const hit=worldOctree.capsuleIntersect(test); if(hit&&hit.depth>0.005) return;
  }
  crouched=state; eyeH=state?EYE_CROUCH:EYE_STAND;
  const baseY=playerCollider.start.y; const h=state?PLAYER_CROUCH:PLAYER_STAND;
  playerCollider.end.set(playerCollider.start.x, baseY+h, playerCollider.start.z);
  if(personaje && personaje.isMannequin) personaje.scale.y = state?0.8:1; // visual en placeholder
}

/* Props dañables */
const props=[], damageables=[], staticMeshes=[]; const weapon={damagePerShot:35};
const MAT={crate:new THREE.MeshStandardMaterial({color:0x8a6b3c,roughness:.9,metalness:.1,fog:true}),
           barrel:new THREE.MeshStandardMaterial({color:0x6e7a85,roughness:.6,metalness:.3,fog:true}),
           bag:new THREE.MeshStandardMaterial({color:0x7c6f5a,roughness:.95,metalness:0,fog:true}),
           plate:new THREE.MeshStandardMaterial({color:0x556b7a,roughness:.7,metalness:.2,fog:true}),
           impact:new THREE.MeshBasicMaterial({color:0x111,fog:true})};
const GEO={crate:new THREE.BoxGeometry(1,1,1), barrel:new THREE.CylinderGeometry(.45,.55,1.2,16), bag:new THREE.CylinderGeometry(.6,.6,.35,10), plate:new THREE.BoxGeometry(1.2,.2,1.2)};
const PROP_DEF={crate:{geo:GEO.crate,mat:MAT.crate,hp:60}, barrel:{geo:GEO.barrel,mat:MAT.barrel,hp:40,explosive:true}, sandbag:{geo:GEO.bag,mat:MAT.bag,hp:80}, plate:{geo:GEO.plate,mat:MAT.plate,hp:25}};
const makePropMesh=t=>{const d=PROP_DEF[t]||PROP_DEF.plate, m=new THREE.Mesh(d.geo,d.mat); m.scale.setScalar(rng.randFloat(.8,1.25)); m.castShadow=m.receiveShadow=true; return m;};
const computeRadius=o=>{const b=new THREE.Box3().setFromObject(o), s=V(); b.getSize(s); return .5*s.length();};
function spawnProp(type, position, impulseDir=null, impulseMag=0, damageable=true){
  const def=PROP_DEF[type]||PROP_DEF.plate, mesh=makePropMesh(type);
  mesh.position.copy(position||V(rng.randFloatSpread(30), rng.randFloat(3,12), rng.randFloatSpread(30)));
  scene.add(mesh);
  const collider=new THREE.Sphere(mesh.position.clone(), computeRadius(mesh)), velocity=V();
  if(impulseDir&&impulseMag>0) velocity.copy(impulseDir).multiplyScalar(impulseMag);
  const data={mesh, collider, velocity, hp:0, maxHp:0, explosive:false, kind:type};
  if(damageable&&def.hp){data.hp=data.maxHp=def.hp; data.explosive=!!def.explosive; damageables.push(data);}
  props.push(data);
}
function spawnRandomProps(n=16){ for(let i=0;i<n;i++){ const t=['crate','barrel','sandbag','plate'][(Math.random()*4)|0]; spawnProp(t, V(rng.randFloatSpread(40), rng.randFloat(6,18), rng.randFloatSpread(40))); } }
function clearProps(){ while(props.length){const p=props.pop(); scene.remove(p.mesh); const i=damageables.indexOf(p); if(i>=0) damageables.splice(i,1);} }

/* Colisiones props/esferas con separación 1cm */
const resolveSphereSphere=(a,b)=>{
  const d2=a.collider.center.distanceToSquared(b.collider.center), r=a.collider.radius+b.collider.radius, r2=r*r;
  if(d2<r2){ const n=V().subVectors(a.collider.center,b.collider.center).normalize();
    const v_1=V().copy(n).multiplyScalar(n.dot(a.velocity)), v_2=V().copy(n).multiplyScalar(n.dot(b.velocity));
    a.velocity.add(v_2).sub(v_1); b.velocity.add(v_1).sub(v_2);
    const d=(r-Math.sqrt(d2))/2 + CLEARANCE*.5; a.collider.center.addScaledVector(n,d); b.collider.center.addScaledVector(n,-d);
  }
};
const propsCollisions=()=>{ for(let i=0;i<props.length;i++) for(let j=i+1;j<props.length;j++) resolveSphereSphere(props[i],props[j]); };
const propsSpheresCollisions=()=>{ for(const p of props) for(const s of spheres) resolveSphereSphere(p,s); };
function updateProps(dt){
  for(const p of props){
    p.collider.center.addScaledVector(p.velocity,dt);
    const hit=worldOctree.sphereIntersect(p.collider);
    if(hit){ p.velocity.addScaledVector(hit.normal,-hit.normal.dot(p.velocity)*1.5); p.collider.center.add(hit.normal.multiplyScalar(hit.depth + CLEARANCE)); }
    else p.velocity.y -= GRAVITY*dt;
    const damping=Math.exp(-1.4*dt)-1; p.velocity.addScaledVector(p.velocity,damping);
    playerSphereCollision(p); p.mesh.position.copy(p.collider.center);
  }
}

/* ========= Input ========= */
const keyStates={};
document.addEventListener('keydown',e=>{
  keyStates[e.code]=true;
  if((e.code==='ControlLeft'||e.code==='ControlRight') && playerOnFloor) setCrouch(!crouched);
  if(e.code==='ShiftLeft'||e.code==='ShiftRight') sprint=true;
  if(e.code==='KeyQ' && dodgeCD<=0 && playerOnFloor){
    const dir=getForwardVector().multiplyScalar(13); playerVelocity.x=dir.x; playerVelocity.z=dir.z;
    dodgeCD=0.7; dodgeT=0.32; dodgeActive=true; playActionSmart('dodge');
  }
  if(e.code==='KeyG') startGame();
  if(e.code==='KeyP'){ if(rewardActive) spawnRewardBeam(); }
  if(e.code==='KeyR'){ placeReward(); spawnRewardBeam(); }
  if(e.code==='KeyT') spawnTargetsN(8);
});
document.addEventListener('keyup',e=>{ keyStates[e.code]=false; if(e.code==='ShiftLeft'||e.code==='ShiftRight') sprint=false; });

container.addEventListener('mousedown',()=>{ if(!gameActive) return; document.body.requestPointerLock(); mouseTime=performance.now(); });
document.addEventListener('mouseup',()=>{ if(document.pointerLockElement!==null) throwBall(); });
document.body.addEventListener('mousemove',e=>{ if(document.pointerLockElement!==document.body) return;
  yawRig.rotation.y -= e.movementX*lookSensitivity; pitchRig.rotation.x -= e.movementY*lookSensitivity; pitchRig.rotation.x=clamp(pitchRig.rotation.x,pitchMin,pitchMax);
});
addEventListener('resize',()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });

/* ========= Bombas ========= */
function throwBall(){
  if(!gameActive) return; if(window.__blockThrowBallNext){window.__blockThrowBallNext=false; return;}
  const b=spheres[sphereIdx]; camera.getWorldDirection(playerDirection);
  b.collider.center.copy(playerCollider.end).addScaledVector(playerDirection, playerCollider.radius*1.5);
  const impulse=15+30*(1-Math.exp((mouseTime-performance.now())*.001));
  b.velocity.copy(playerDirection).multiplyScalar(impulse).addScaledVector(playerVelocity,2);
  b.fuseEnd=performance.now()+BOMB.FUSE; b.exploded=false; if(b.wick) b.wick.intensity=1.6;
  sphereIdx=(sphereIdx+1)%spheres.length;
}

/* ========= Arma + HUD ========= */
const gun=new THREE.Group();
gun.add(new THREE.Mesh(new THREE.BoxGeometry(.45,.25,.9), new THREE.MeshStandardMaterial({color:0x222,metalness:.6,roughness:.4,fog:true})));
const grip=new THREE.Mesh(new THREE.BoxGeometry(.12,.25,.2), new THREE.MeshStandardMaterial({color:0x1b1b1b,metalness:.5,roughness:.6,fog:true})); grip.position.set(0,-.05,-.3); gun.add(grip);
gun.position.set(.22,-.18,-.5); gun.rotation.set(-.05,.25,0); pitchRig.add(gun);
const muzzle=new THREE.Object3D(); muzzle.position.set(0,.02,-.95); gun.add(muzzle);
const muzzleLight=new THREE.PointLight(0xffaa55,0,2); muzzle.add(muzzleLight);

const hud=document.createElement('div'); hud.id='hud'; container.appendChild(hud);
hud.appendChild(Object.assign(document.createElement('div'),{id:'cross'}));
const scoreEl=Object.assign(document.createElement('div'),{id:'score',className:'badge'}); hud.appendChild(scoreEl);
const timerEl=Object.assign(document.createElement('div'),{id:'timer',className:'badge'}); hud.appendChild(timerEl);
const toasts=Object.assign(document.createElement('div'),{className:'toasts'}); hud.appendChild(toasts);
const setToast=t=>{const el=Object.assign(document.createElement('div'),{className:'toast'}); el.textContent=t; toasts.appendChild(el); setTimeout(()=>el.remove(),1400);};

/* ========= Pantalla de inicio (botón llama startGame) ========= */
const start=document.createElement('div'); start.id='start';
start.innerHTML=`
  <div class="splash">
    <div class="logo">💥 <b>TIME HUNT</b> 💥</div>
    <div class="subtitle">Destruye, <b>ESQUIVA</b> y encuentra el tesoro antes de que el tiempo se agote.</div>
    <div class="actions"><div><kbd>WASD</kbd> mover</div><div><kbd>Shift</kbd> correr</div><div><kbd>Ctrl</kbd> agacharse</div><div><kbd>Q</kbd> esquivar</div><div><kbd>Espacio</kbd> saltar</div><div><kbd>C</kbd> 1ª/3ª</div></div>
    <button id="btnStart" class="btnPrimary">Bloquear puntero y jugar</button>
  </div>`; container.appendChild(start);
$('#btnStart').addEventListener('click',()=>startGame()); // <-- inicia directo

/* ========= HUD/Timer ========= */
let score=0; const updateScoreHUD=()=>scoreEl.textContent=`Puntos: ${score}`;
const TIMER_START_SECONDS=90, TIME_BONUS_TREASURE=20, TIME_BONUS_BY_KIND={crate:2,barrel:3,plate:1,sandbag:2,target:2};
let gameActive=false, timeLeft=TIMER_START_SECONDS;
const fmtTime=s=>`${String((s/60)|0).padStart(2,'0')}:${String(Math.max(0,(s|0)%60)).padStart(2,'0')}`;
const setTimeLeft=s=>{timeLeft=Math.max(0,s); timerEl.textContent=`Tiempo: ${fmtTime(timeLeft)}`;};
function startGame(){ score=0; updateScoreHUD(); setTimeLeft(TIMER_START_SECONDS); gameActive=true; start.classList.add('ui-hide'); loading.classList.add('ui-hide'); document.body.requestPointerLock(); setToast('¡Suerte!'); startHazardRain(); }
function endGame(res='timeout'){ gameActive=false; start.querySelector('.subtitle').textContent=(res==='win')?'¡Tesoro encontrado!':'Tiempo agotado'; start.classList.remove('ui-hide'); stopHazardRain(); setToast(res==='win'?'Victoria':'Fin del juego'); }

/* ========= FX tiro ========= */
const particles=[];
const spawnMuzzleFlash=()=>{const mk=()=>new THREE.Mesh(new THREE.PlaneGeometry(.36,.36),
  new THREE.MeshBasicMaterial({color:0xffee99,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false}));
  const g=new THREE.Group(), p1=mk(), p2=mk(), p3=mk(); p2.rotation.z=Math.PI/3; p3.rotation.z=-Math.PI/3; g.add(p1,p2,p3);
  g.position.copy(muzzle.getWorldPosition(V())); g.quaternion.copy(camera.quaternion); g.scale.setScalar(rng.randFloat(.7,1.2)); scene.add(g); setTimeout(()=>scene.remove(g),50);};
const playMuzzleFlash=()=>{muzzleLight.intensity=2; spawnMuzzleFlash(); setTimeout(()=>muzzleLight.intensity=0,45);};
const spawnTracer=(from,to)=>{const geo=new THREE.BufferGeometry().setFromPoints([from,to]), line=new THREE.Line(geo,new THREE.LineBasicMaterial({transparent:true,opacity:.9})); scene.add(line); setTimeout(()=>scene.remove(line),70);};
function spawnImpactSparks(c,nrm,count=10){for(let i=0;i<count;i++){const dir=nrm.clone().add(V(rng.randFloatSpread(.8),rng.randFloatSpread(.8),rng.randFloatSpread(.8))).normalize();
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(.03,6,6), new THREE.MeshBasicMaterial({color:0xffaa55,transparent:true,opacity:1,blending:THREE.AdditiveBlending}));
  mesh.position.copy(c); scene.add(mesh); particles.push({mesh,vel:dir.multiplyScalar(8+Math.random()*6),life:.22+Math.random()*.18});}}
function updateParticles(dt){for(let i=particles.length-1;i>=0;i--){const p=particles[i]; p.mesh.position.addScaledVector(p.vel,dt); p.vel.y-=GRAVITY*.2*dt; p.life-=dt; p.mesh.material.opacity=Math.max(p.life*4,0); if(p.life<=0){scene.remove(p.mesh); particles.splice(i,1);}}}
const impactMat=MAT.impact, spawnImpactDecal=(pt,n)=>{const m=new THREE.Mesh(new THREE.CircleGeometry(.05,10),impactMat); m.position.copy(pt).addScaledVector(n,.001); m.quaternion.setFromUnitVectors(V(0,0,1),n.clone().normalize()); m.renderOrder=999; scene.add(m); setTimeout(()=>scene.remove(m),4000);};

/* ========= Popups +pts ========= */
const killPopups=[]; const spawnKillPopup=(pos,pts=10)=>{const w=256,h=96,c=document.createElement('canvas'); c.width=w;c.height=h; const x=c.getContext('2d');
  x.font='bold 42px system-ui'; x.textAlign='center'; x.textBaseline='middle'; x.shadowColor='#000'; x.shadowBlur=8; x.fillStyle='#fff'; x.clearRect(0,0,w,h); x.fillText(`+${pts}`,w/2,h/2);
  const tex=new THREE.CanvasTexture(c), mat=new THREE.MeshBasicMaterial({map:tex,transparent:true}), geo=new THREE.PlaneGeometry(.6,.24), mesh=new THREE.Mesh(geo,mat);
  mesh.position.copy(pos).add(V(0,.8,0)); mesh.renderOrder=999; scene.add(mesh); killPopups.push({mesh,life:.8,vy:.8});};
const updateKillPopups=dt=>{for(let i=killPopups.length-1;i>=0;i--){const p=killPopups[i]; p.mesh.position.y+=p.vy*dt; p.life-=dt; p.mesh.material.opacity=Math.max(p.life/.8,0); if(p.life<=0){scene.remove(p.mesh); killPopups.splice(i,1);}}};

/* ========= Disparo ========= */
const shootRay=new THREE.Raycaster(); shootRay.far=1500; const aimRay=new THREE.Raycaster(); aimRay.far=1500;
let canShoot=true; const FIRE_RATE=9, SHOOT_COOLDOWN=1/FIRE_RATE;
const recoil=()=>{pitchRig.rotation.x-=.012; if(pitchRig.rotation.x<pitchMin)pitchRig.rotation.x=pitchMin;};
const recoilGunOnly=()=>{gun.rotation.x=-.08; gun.position.z=-.03; setTimeout(()=>{gun.rotation.x=0; gun.position.z=0;},60);};
const findDamageableByMesh=m=>{let x=m; for(let i=0;i<4&&x;i++){const f=damageables.find(d=>d.mesh===x); if(f) return f; x=x.parent;} return null;};
function applyDamage(d,amt,hit){ if(!d||d.hp<=0) return; d.hp-=amt; if(d.hp<=0){d.hp=0; handleDeath(d,hit);} }
function handleDeath(d,hit){ if(!gameActive) return; if(d.explosive) explodeAt(d.mesh.position,6,26,40);
  scene.remove(d.mesh); const ip=props.indexOf(d); if(ip>=0) props.splice(ip,1); const id=damageables.indexOf(d); if(id>=0) damageables.splice(id,1);
  const pts=({crate:20,barrel:40,plate:10,sandbag:30,target:25}[d.kind]??50); score+=pts; updateScoreHUD(); spawnKillPopup((hit?hit.clone():d.mesh.position.clone()), pts);
  const bonus=TIME_BONUS_BY_KIND[d.kind]||0; if(bonus>0) setTimeLeft(timeLeft+bonus); }
function areaDamage(center,r,maxD){ for(const d of damageables){ if(!d.mesh) continue; const dist=center.distanceTo(d.mesh.position); if(dist<r){ const dmg=Math.max(0,Math.round(maxD*(1-dist/r))); if(dmg>0) applyDamage(d,dmg,d.mesh.position.clone()); } } }
function explodeAt(center,r=4,imp=20,maxD=40){ const light=new THREE.PointLight(0xff6622,2,r*2); light.position.copy(center); scene.add(light); setTimeout(()=>scene.remove(light),120);
  const tmp=V(); props.forEach(p=>{const to=tmp.copy(p.collider.center).sub(center), d=Math.max(.001,to.length()); if(d<r){ to.normalize().multiplyScalar(imp*(1-d/r)); p.velocity.add(to);} });
  spheres.forEach(s=>{const to=tmp.copy(s.collider.center).sub(center), d=Math.max(.001,to.length()); if(d<r){ to.normalize().multiplyScalar(imp*(1-d/r)); s.velocity.add(to);} });
  areaDamage(center,r,maxD); }
function raycastShoot(){ if(!gameActive) return;
  const shootables=[...damageables.map(d=>d.mesh),...props.map(p=>p.mesh),...staticMeshes];
  aimRay.setFromCamera({x:0,y:0},camera); const camHits=aimRay.intersectObjects(shootables,true), camDir=aimRay.ray.direction.clone();
  const targetPoint=camHits.length?camHits[0].point.clone():camera.position.clone().add(camDir.multiplyScalar(1000));
  const muzzlePos=muzzle.getWorldPosition(V()), dir=targetPoint.clone().sub(muzzlePos).normalize();
  shootRay.set(muzzlePos,dir); const hits=shootRay.intersectObjects(shootables,true);
  let hitPoint=targetPoint.clone(), hitNormal=dir.clone().negate();
  if(hits.length){ const h=hits[0]; hitPoint=h.point.clone();
    hitNormal=(h.face?.normal?.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(h.object.matrixWorld)))||hitNormal;
    spawnImpactDecal(hitPoint,hitNormal); spawnImpactSparks(hitPoint,hitNormal,10);
    const dmg=findDamageableByMesh(h.object); if(dmg) applyDamage(dmg,weapon.damagePerShot,hitPoint);}
  spawnTracer(muzzlePos,hitPoint); recoil(); recoilGunOnly(); playMuzzleFlash(); }
function shoot(){ if(!gameActive||!canShoot) return; canShoot=false; window.__blockThrowBallNext=true; raycastShoot(); setTimeout(()=>canShoot=true, SHOOT_COOLDOWN*1000); }
document.addEventListener('mousedown',e=>{ if(document.pointerLockElement!==document.body) return; if(e.button===0) shoot(); });

/* ========= Dianas ========= */
const targets=[];
const makeTargetMesh=()=>{ const g=new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,1,12), new THREE.MeshStandardMaterial({color:0x333,roughness:.8,metalness:.2,fog:true})));
  const mat=new THREE.MeshStandardMaterial({color:0x222,roughness:.8,metalness:0,fog:true}), t=.04;
  const head=new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,t,24),mat); head.rotation.x=Math.PI/2; head.position.y=1.1;
  const shoulders=new THREE.Mesh(new THREE.BoxGeometry(1.1,.35,t),mat); shoulders.position.y=.9;
  const torso=new THREE.Mesh(new THREE.BoxGeometry(.7,1,t),mat); torso.position.y=.35;
  const hip=new THREE.Mesh(new THREE.BoxGeometry(.55,.25,t),mat); hip.position.y=-.05;
  const board=new THREE.Group(); board.add(head,shoulders,torso,hip); board.position.y=.6;
  const brace=new THREE.Mesh(new THREE.BoxGeometry(.15,.6,.1), new THREE.MeshStandardMaterial({color:0x555,roughness:.9,fog:true})); brace.position.set(0,.6,-.1);
  const holder=new THREE.Group(); holder.add(board,brace); holder.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true;}}); g.add(holder); return g;};
function spawnTarget(pos){ const mesh=makeTargetMesh(); mesh.position.copy(pos); scene.add(mesh); const data={mesh,hp:30,maxHp:30,kind:'target'}; targets.push(data); damageables.push(data); }
const spawnTargetsN=n=>{ for(let i=0;i<n;i++) spawnTarget(V(rng.randFloatSpread(35),rng.randFloat(.8,2),rng.randFloatSpread(35))); };
const clearTargets=()=>{while(targets.length){const t=targets.pop(); scene.remove(t.mesh); const i=damageables.indexOf(t); if(i>=0) damageables.splice(i,1);}};

/* ========= Personaje y animaciones ========= */
const BASE_MODEL='Strut Walking';
const ANIM_CANDIDATES={idle:['Idle','Breathing Idle','Standing Idle','Strut Walking'],
  walk:['Walk','Walking','Strut Walking'], run:['Run','Running','Jogging'],
  jump:['Jump','Jumping','Jumping Down'], crouch:['Crouch Idle','Crouch','Crouching','Zombie Stand Up'], dodge:['Roll','Dodge','Evade','Drop Kick']};
const ALL_ANIMS=[...new Set([BASE_MODEL, ...Object.values(ANIM_CANDIDATES).flat()])];

let personaje=null, mixer=null, currentAction=null; const actions={};
let bboxHelper=null; const raycaster=new THREE.Raycaster(), DOWN=V(0,-1,0); let footYOffset=.02;

const pointInFrontOfCamera=(d=3)=>{const dir=V(); camera.getWorldDirection(dir); return camera.position.clone().add(dir.multiplyScalar(d));};
const dropToGround=(obj,start,yOff=150)=>{ if(!gltfRoot) return; const origin=start.clone(); origin.y+=yOff; raycaster.set(origin,DOWN); const meshes=[]; gltfRoot.traverse(n=>{if(n.isMesh)meshes.push(n)}); const hits=raycaster.intersectObjects(meshes,true); if(hits.length)obj.position.copy(hits[0].point); else {obj.position.copy(start); obj.position.y+=.1;} };
const autoScaleToHeight=(obj,h=1.75)=>{const box=new THREE.Box3().setFromObject(obj), s=V(); box.getSize(s); const H=Math.max(1e-6,s.y); obj.scale.multiplyScalar(h/H);};
const ensureStdMaterial=root=>{root.traverse(o=>{ if(o.isMesh){o.castShadow=o.receiveShadow=true; if(!o.material) o.material=new THREE.MeshStandardMaterial({color:0xcfcfcf,roughness:.8,metalness:.1,fog:true}); if(o.material&&'fog'in o.material) o.material.fog=true; } });};

function makePlaceholderCharacter(){
  const g=new THREE.Group(); g.isMannequin=true;
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.35,1.0,8,16), new THREE.MeshStandardMaterial({color:0xd0d6e1,roughness:.8,metalness:.1,fog:true}));
  const head=new THREE.Mesh(new THREE.SphereGeometry(.22,16,16), new THREE.MeshStandardMaterial({color:0xe7ebf2,roughness:.7,metalness:.05,fog:true}));
  head.position.y=0.9; body.castShadow=body.receiveShadow=head.castShadow=head.receiveShadow=true;
  g.add(body,head); return g;
}
function createFallbackClips(target){
  // pequeños bucles para que siempre haya anims
  const clips=[];
  const mkNum=(name,path,times,values)=>new THREE.NumberKeyframeTrack(path,times,values);
  const mkClip=(name,tracks,dur,loop=true)=>Object.assign(new THREE.AnimationClip(name,dur,tracks),{loop});
  // idle (respirar)
  clips.push(mkClip('Idle',[ mkNum('Idle','.position[y]',[0, .8, 1.6],[0, .02, 0]) ],1.6));
  // walk (balanceo)
  clips.push(mkClip('Walk',[ mkNum('Walk','.rotation[z]',[0,.25,.5],[0,.06,0]) ],.5));
  // run (más rápido/amplio)
  clips.push(mkClip('Run',[ mkNum('Run','.rotation[z]',[0,.16,.32],[0,.12,0]) ],.32));
  // crouch idle (bajar escala Y)
  clips.push(mkClip('Crouch Idle',[ mkNum('Crouch','.scale[y]',[0,.15],[.8,.8]) ],.15));
  // jump (ligero impulso visual)
  clips.push(mkClip('Jump',[ mkNum('Jump','.position[y]',[0,.18,.36],[0,.09,0]) ],.36));
  // dodge (roll rápido)
  clips.push(mkClip('Roll',[ mkNum('Roll','.rotation[x]',[0,.12,.24],[0,Math.PI*2,Math.PI*2]) ],.24));

  clips.forEach(c=>{
    const action = mixer.clipAction(c, target);
    action.enabled=true; action.setLoop(THREE.LoopRepeat); action.clampWhenFinished=false; action.setEffectiveWeight(1);
    actions[c.name]=action;
  });
}
function ensureFallbackAnimations(){
  // si no se cargó nada, generar
  if(Object.keys(actions).length===0 && mixer && personaje){
    createFallbackClips(personaje);
  }
}
function chooseAnim(kind){ const list=ANIM_CANDIDATES[kind]||[BASE_MODEL]; for(const n of list){ if(actions[n]) return n; } return Object.keys(actions)[0]||BASE_MODEL; }
function playAction(name,fade=.18){ const next=actions[name]; if(!next||currentAction===next) return; next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play(); if(currentAction) currentAction.crossFadeTo(next,fade,true); currentAction=next; }
function playActionSmart(kind){ playAction(chooseAnim(kind),.18); }

async function loadBaseModel(name){
  if(!worldReady){ /* si aún no hay mundo, espera a que onWorld lo llame */ return; }
  try{
    await new Promise((res,rej)=>fbxBoot.load(`models/fbx/${encodeURIComponent(name)}.fbx`, g=>{personaje=g; res();},undefined,rej));
    ensureStdMaterial(personaje); mixer=new THREE.AnimationMixer(personaje);
    if(personaje.animations?.length){ const clip=personaje.animations[0], act=mixer.clipAction(clip); actions[name]=act; playAction(name,0); }
  }catch(e){
    // Placeholder si no hay FBX
    personaje = makePlaceholderCharacter(); mixer=new THREE.AnimationMixer(personaje);
  }
  autoScaleToHeight(personaje,1.75); personaje.rotation.set(0,Math.PI,0);
  const box=new THREE.Box3().setFromObject(personaje); footYOffset=Math.max(.01,-box.min.y);
  const spawn=pitchRig.localToWorld(V(0,0,-2)); dropToGround(personaje,spawn,200); scene.add(personaje);
  attachGunToCharacter(); ensureFallbackAnimations(); if(mixer) mixer.timeScale=0;
}
function preloadAnimations(names){ if(!mixer) return; names.forEach(n=>{ if(actions[n]) return;
  new FBXLoader().load(`models/fbx/${encodeURIComponent(n)}.fbx`,fbx=>{ if(!fbx.animations?.length||!mixer) return; const act=mixer.clipAction(fbx.animations[0]); act.enabled=true; act.setLoop(THREE.LoopRepeat); act.clampWhenFinished=false; act.setEffectiveWeight(1); actions[n]=act; });
});}

/* Arma en mano */
let rightHandBone=null, usingCharacterGun=false; const handAnchor=new THREE.Object3D();
const findRightHandBone=root=>{let f=null; root.traverse(o=>{ if(f||!o.isBone) return; const n=(o.name||'').toLowerCase(); if((n.includes('hand')&&(n.includes('r')||n.includes('right'))) || n.includes('rhand')) f=o; }); return f; };
function attachGunToCharacter(){ if(!personaje||usingCharacterGun) return; rightHandBone=findRightHandBone(personaje)||personaje; rightHandBone.add(handAnchor);
  handAnchor.position.set(.08,.02,.05); handAnchor.rotation.set(0,Math.PI,0);
  if(gun.parent) gun.parent.remove(gun); handAnchor.add(gun); gun.position.set(0,0,0); gun.rotation.set(0,0,0); gun.scale.setScalar(.6); usingCharacterGun=true; }

/* World utils y carga */
const _ray=new THREE.Raycaster(), _DOWN=V(0,-1,0);
const dropPointOnWorld=(x=0,z=0,startY=1000)=>{ if(!gltfRoot) return null; const origin=V(x,startY,z); _ray.set(origin,_DOWN); const meshes=[]; gltfRoot.traverse(n=>{if(n.isMesh)meshes.push(n)}); const hits=_ray.intersectObjects(meshes,true); return hits.length?hits[0].point.clone():null; };
const placePlayerAt=p=>{ if(!p) return; const y=p.y+PLAYER_RADIUS+.01; playerCollider.start.set(p.x,y,p.z); playerCollider.end.set(p.x,y+(crouched?PLAYER_CROUCH:PLAYER_STAND),p.z); playerRig.position.copy(playerCollider.end); playerVelocity.set(0,0,0); };

let gltfRoot=null;
gltfBoot.load('scene.gltf', onWorld, undefined, err=>{
  console.warn('[GLTF no encontrado] Mundo de prueba.', err?.message||err);
  buildFallbackWorld(); gltfRoot=scene; worldReady=true; loadBaseModel(BASE_MODEL).then(()=>preloadAnimations(ALL_ANIMS)); initRewardSystem(); initExtraRewards(); finishLoadingUI();
});
function onWorld(gltf){
  scene.add(gltf.scene); gltfRoot=gltf.scene; worldReady=true; worldOctree.fromGraphNode(gltf.scene);
  gltf.scene.traverse(c=>{ if(!c.isMesh) return; c.castShadow=c.receiveShadow=true; if(c.material?.map) c.material.map.anisotropy=4; if(c.material&&'fog'in c.material) c.material.fog=true; staticMeshes.push(c); });
  const helper=new OctreeHelper(worldOctree); helper.visible=false; scene.add(helper);
  const gui=new GUI({width:220}); gui.add({debug:false},'debug').name('Show Octree').onChange(v=>helper.visible=v);
  const lf=gui.addFolder('Lighting'); lf.add(sun,'intensity',0,5,.01).name('Sun'); lf.add(hemi,'intensity',0,3,.01).name('Sky');
  const ff=gui.addFolder('Fog'); const fogParams={color:'#'+scene.fog.color.getHexString()}; ff.addColor(fogParams,'color').name('Color').onChange(v=>scene.fog.color.set(v)); ff.add(scene.fog,'near',0,200,1).name('Near'); ff.add(scene.fog,'far',10,1000,1).name('Far');
  const pf=gui.addFolder('Props'); const ps={count:16}; pf.add(ps,'count',0,200,1).name('Count'); pf.add({Spawn:()=>spawnRandomProps(ps.count)},'Spawn'); pf.add({Clear:()=>clearProps()},'Clear');
  pf.add({ThrowForward:()=>{const t=['crate','barrel','sandbag','plate'][(Math.random()*4)|0]; const dir=V(); camera.getWorldDirection(dir); const start=playerCollider.end.clone().addScaledVector(dir,1.2); spawnProp(t,start,dir,30);}},'ThrowForward');

  const shootF=gui.addFolder('Shooting/Targets'); shootF.add(weapon,'damagePerShot',5,80,1).name('Damage'); shootF.add({SpawnTargets:()=>spawnTargetsN(8)},'SpawnTargets'); shootF.add({ClearTargets:()=>clearTargets()},'ClearTargets');

  const spawn=dropPointOnWorld(0,0,2000)||V(0,1,0); placePlayerAt(spawn);
  spawnRandomProps(16); spawnTargetsN(6);

  loadBaseModel(BASE_MODEL).then(()=>preloadAnimations(ALL_ANIMS));
  initRewardSystem(); initExtraRewards(); finishLoadingUI();
}
function buildFallbackWorld(){
  const ground=new THREE.Mesh(new THREE.BoxGeometry(60,2,60), new THREE.MeshStandardMaterial({color:0x556b7a,roughness:1,fog:true}));
  ground.position.set(0,-1,0); ground.receiveShadow=true; scene.add(ground);
  const boxMat=new THREE.MeshStandardMaterial({color:0x8db0de,roughness:.9,fog:true}), boxGeo=new THREE.BoxGeometry(4,4,4), group=new THREE.Group(); scene.add(group);
  for(let i=0;i<30;i++){ const m=new THREE.Mesh(boxGeo,boxMat); m.castShadow=m.receiveShadow=true; m.position.set(rng.randFloatSpread(50),rng.randFloat(1,10),rng.randFloatSpread(50)); m.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI); if(m.material&&'fog'in m.material) m.material.fog=true; group.add(m); staticMeshes.push(m); }
  const world=new THREE.Group(); world.add(ground,...group.children); scene.add(world); worldOctree.fromGraphNode(world);
  const helper=new OctreeHelper(worldOctree); helper.visible=false; scene.add(helper);
  const gui=new GUI({width:220}); gui.add({debug:false},'debug').name('Show Octree').onChange(v=>helper.visible=v);
  const lf=gui.addFolder('Lighting'); lf.add(sun,'intensity',0,5,.01); lf.add(hemi,'intensity',0,3,.01);
  const ff=gui.addFolder('Fog'); const fogParams={color:'#'+scene.fog.color.getHexString()}; ff.addColor(fogParams,'color').name('Color').onChange(v=>scene.fog.color.set(v)); ff.add(scene.fog,'near',0,200,1).name('Near'); ff.add(scene.fog,'far',10,1000,1).name('Far');
  placePlayerAt(V(0,0,0)); spawnRandomProps(16); spawnTargetsN(6);
}

/* ========= Colisiones jugador ========= */
function playerCollisions(){ const r=worldOctree.capsuleIntersect(playerCollider); playerOnFloor=false;
  if(r){ playerOnFloor=r.normal.y>0; if(!playerOnFloor) playerVelocity.addScaledVector(r.normal,-r.normal.dot(playerVelocity)); if(r.depth>=1e-10) playerCollider.translate(r.normal.multiplyScalar(r.depth + CLEARANCE)); } }
function updatePlayer(dt){
  if(dodgeCD>0) dodgeCD-=dt; if(dodgeActive){ dodgeT-=dt; if(dodgeT<=0){dodgeActive=false;} }
  let damping=Math.exp(-4*dt)-1; if(!playerOnFloor){ playerVelocity.y-=GRAVITY*dt; damping*=.1; } playerVelocity.addScaledVector(playerVelocity,damping);
  playerCollider.translate(playerVelocity.clone().multiplyScalar(dt)); playerCollisions(); playerRig.position.copy(playerCollider.end);
  if(personaje){ const fwd=getForwardVector().normalize(); const gy=playerCollider.start.y-PLAYER_RADIUS; personaje.position.set(playerRig.position.x - fwd.x*.20, gy+footYOffset, playerRig.position.z - fwd.z*.20); personaje.rotation.y=yawRig.rotation.y+Math.PI; }
  applyCameraOffset(); camera.rotation.set(0,0,0); preventCameraClipping();
}
function playerSphereCollision(s){ const center=V().addVectors(playerCollider.start,playerCollider.end).multiplyScalar(.5); const rc=playerCollider.radius+s.collider.radius, rc2=rc*rc;
  for(const p of [playerCollider.start,playerCollider.end,center]){ const d2=p.distanceToSquared(s.collider.center); if(d2<rc2){ const n=V().subVectors(p,s.collider.center).normalize();
      const v_1=V().copy(n).multiplyScalar(n.dot(playerVelocity)), v_2=V().copy(n).multiplyScalar(n.dot(s.velocity));
      if(keyStates['KeyW']||keyStates['KeyA']||keyStates['KeyS']||keyStates['KeyD']||dodgeActive) playerVelocity.add(v_2).sub(v_1); // sin drift
      s.velocity.add(v_1).sub(v_2); const d=(rc-Math.sqrt(d2))/2 + CLEARANCE*.5; s.collider.center.addScaledVector(n,-d); } } }
function spheresCollisions(){ for(let i=0;i<spheres.length;i++) for(let j=i+1;j<spheres.length;j++){ const s1=spheres[i], s2=spheres[j], d2=s1.collider.center.distanceToSquared(s2.collider.center), r=s1.collider.radius+s2.collider.radius, r2=r*r;
  if(d2<r2){ const n=V().subVectors(s1.collider.center,s2.collider.center).normalize(), v_1=V().copy(n).multiplyScalar(n.dot(s1.velocity)), v_2=V().copy(n).multiplyScalar(n.dot(s2.velocity));
    s1.velocity.add(v_2).sub(v_1); s2.velocity.add(v_1).sub(v_2); const d=(r-Math.sqrt(d2))/2 + CLEARANCE*.5; s1.collider.center.addScaledVector(n,d); s2.collider.center.addScaledVector(n,-d);} } }
function updateSpheres(dt){ const now=performance.now(); for(const s of spheres){ if(s.exploded) continue;
  s.collider.center.addScaledVector(s.velocity,dt); const hit=worldOctree.sphereIntersect(s.collider);
  if(hit){ s.velocity.addScaledVector(hit.normal,-hit.normal.dot(s.velocity)*1.5); s.collider.center.add(hit.normal.multiplyScalar(hit.depth + CLEARANCE)); } else s.velocity.y-=GRAVITY*dt;
  const damping=Math.exp(-1.4*dt)-1; s.velocity.addScaledVector(s.velocity,damping); playerSphereCollision(s);
  if(s.wick && s.fuseEnd>0){ const t=Math.max(0,s.fuseEnd-now); s.wick.intensity=1.1+0.7*Math.sin(now*(t<800?0.02:0.008)); }
  const impactExplode=BOMB.IMPACT_EXPLODE && !!hit && s.fuseEnd>0, timeExplode=(s.fuseEnd>0 && now>=s.fuseEnd);
  if(s.isBomb && (impactExplode||timeExplode)){ explodeAt(s.collider.center,BOMB.R,BOMB.IMP,BOMB.DMG); s.exploded=true; s.fuseEnd=-1; if(s.wick) s.wick.intensity=0; s.collider.center.set(0,-100,0); s.velocity.set(0,0,0); }
  s.mesh.position.copy(s.collider.center);} }
const getForwardVector=()=>{camera.getWorldDirection(playerDirection); playerDirection.y=0; return playerDirection.normalize();};
const getSideVector=()=>{camera.getWorldDirection(playerDirection); playerDirection.y=0; playerDirection.normalize(); playerDirection.cross(camera.up); return playerDirection;};

/* ========= Controles (sin movimiento fantasma) ========= */
const CAM_ROT_SPEED=1.8,CAM_ZOOM_SPEED=40,H_EPS=0.0001;
function controls(dt){
  const base=(crouched?10:(sprint?30:20)); const speed=dt*(playerOnFloor?base:base*.4);
  let pressed=false, vx=0, vz=0;
  if(keyStates['KeyW']){const v=getForwardVector().multiplyScalar(speed); vx+=v.x; vz+=v.z; pressed=true;}
  if(keyStates['KeyS']){const v=getForwardVector().multiplyScalar(-speed); vx+=v.x; vz+=v.z; pressed=true;}
  if(keyStates['KeyA']){const v=getSideVector().multiplyScalar(-speed); vx+=v.x; vz+=v.z; pressed=true;}
  if(keyStates['KeyD']){const v=getSideVector().multiplyScalar(speed); vx+=v.x; vz+=v.z; pressed=true;}
  if(playerOnFloor && keyStates['Space']){ playerVelocity.y=15; pressed=true; playActionSmart('jump'); }
  if(!pressed && !dodgeActive){ playerVelocity.x=0; playerVelocity.z=0; } else { playerVelocity.x+=vx; playerVelocity.z+=vz; }

  if(keyStates['ArrowLeft'])  yawRig.rotation.y += CAM_ROT_SPEED*dt;
  if(keyStates['ArrowRight']) yawRig.rotation.y -= CAM_ROT_SPEED*dt;
  if(keyStates['ArrowUp'])    pitchRig.rotation.x += CAM_ROT_SPEED*dt;
  if(keyStates['ArrowDown'])  pitchRig.rotation.x -= CAM_ROT_SPEED*dt;
  pitchRig.rotation.x=clamp(pitchRig.rotation.x,-Math.PI/2+.05,Math.PI/2-.05);

  if(keyStates['Equal']||keyStates['NumpadAdd'])      camera.fov=Math.max(35, camera.fov-CAM_ZOOM_SPEED*dt);
  if(keyStates['Minus']||keyStates['NumpadSubtract']) camera.fov=Math.min(100,camera.fov+CAM_ZOOM_SPEED*dt);
  camera.updateProjectionMatrix();

  if(mixer){
    const moving=Math.abs(playerVelocity.x)>H_EPS||Math.abs(playerVelocity.z)>H_EPS;
    if(crouched && playerOnFloor){ playActionSmart(moving?'walk':'crouch'); mixer.timeScale=moving?1:0.7; }
    else if(!playerOnFloor && playerVelocity.y>0.1){ playActionSmart('jump'); mixer.timeScale=1; }
    else if(dodgeActive){ playActionSmart('dodge'); mixer.timeScale=1; }
    else if(moving && sprint){ playActionSmart('run'); mixer.timeScale=1; }
    else if(moving){ playActionSmart('walk'); mixer.timeScale=1; }
    else { playActionSmart('idle'); mixer.timeScale=0.5; }
  }
}

/* ========= Seguridad OOB ========= */
const teleportPlayerIfOob=()=>{ if(pitchRig.getWorldPosition(V()).y<=-25){ const s=dropPointOnWorld(playerCollider.end.x,playerCollider.end.z,2000)||V(0,0,0); placePlayerAt(s); yawRig.rotation.set(0,0,0); pitchRig.rotation.set(0,0,0);} };

/* ========= Tesoro, monedas y boosts ========= */
const REWARD_RADIUS=1.2, REWARD_SCORE=150; let rewardPos=V(), rewardCollider=new THREE.Sphere(V(),REWARD_RADIUS), rewardActive=false;
const rewardMarker=new THREE.Sprite(new THREE.SpriteMaterial({color:0xffd700})); rewardMarker.scale.set(2.2,2.2,2.2); rewardMarker.layers.set(2); scene.add(rewardMarker);
const rewardTriggerHelper=new THREE.Mesh(new THREE.SphereGeometry(REWARD_RADIUS,12,12), new THREE.MeshBasicMaterial({visible:false})); scene.add(rewardTriggerHelper);
const rewardVisual=new THREE.Group(), coinMesh=new THREE.Mesh(new THREE.TorusGeometry(.45,.12,12,32), new THREE.MeshStandardMaterial({color:0xffd700,emissive:0x553300,emissiveIntensity:1.2,metalness:.9,roughness:.2,fog:true}));
coinMesh.rotation.x=Math.PI/2; coinMesh.castShadow=coinMesh.receiveShadow=true; const aura=new THREE.PointLight(0xffd070,1.6,8); aura.position.set(0,.6,0);
const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,3,16,1,true), new THREE.MeshBasicMaterial({color:0xffe066,transparent:true,opacity:.35,depthWrite:false})); pillar.position.y=1.5;
rewardVisual.add(coinMesh,aura,pillar); rewardVisual.visible=false; scene.add(rewardVisual);
let coinSpin=1.8, coinBobT=0;
const updateRewardVisual=dt=>{ if(!rewardActive){rewardVisual.visible=false;return;} rewardVisual.visible=true; coinMesh.rotation.z+=coinSpin*dt; coinBobT+=dt; coinMesh.position.y=.75+Math.sin(coinBobT*2)*.15; aura.intensity=1.2+Math.sin(performance.now()*.004)*.6; };
function findHiddenSpot(tries=50,spread=45){
  if(!gltfRoot) return V(0,.5,0); let best=null;
  for(let i=0;i<tries;i++){
    const x=rng.randFloatSpread(spread), z=rng.randFloatSpread(spread), p=dropPointOnWorld(x,z,2000); if(!p) continue;
    if(p.y<-5||p.y>25) continue;
    const test=new Capsule(V(p.x,p.y+PLAYER_RADIUS+.01,p.z), V(p.x,p.y+PLAYER_RADIUS+.01+(crouched?PLAYER_CROUCH:PLAYER_STAND),p.z), PLAYER_RADIUS*.95);
    const hit=worldOctree.capsuleIntersect(test); if(hit&&hit.depth>.05&&hit.normal.y<.5) continue;
    const dist=p.distanceTo(playerCollider.end), s=dist+(6-Math.min(6,p.y)); if(!best||s>best.score) best={p,score:s};
  }
  return best?best.p:(dropPointOnWorld(0,0,2000)||V(0,.5,0));
}
function placeReward(){ rewardPos.copy(findHiddenSpot()); rewardPos.y+=.02; rewardCollider.center.copy(rewardPos); rewardTriggerHelper.position.copy(rewardPos); rewardMarker.position.set(rewardPos.x,rewardPos.y+3,rewardPos.z); rewardVisual.position.copy(rewardPos); rewardActive=true; }
function checkRewardPickup(){ if(!rewardActive||!gameActive) return; const center=V().addVectors(playerCollider.start,playerCollider.end).multiplyScalar(.5);
  const d2=center.distanceToSquared(rewardCollider.center), r2=Math.pow(PLAYER_RADIUS+REWARD_RADIUS,2); if(d2<=r2){ rewardActive=false; score+=REWARD_SCORE; updateScoreHUD(); spawnKillPopup(rewardPos.clone().add(V(0,.6,0)),REWARD_SCORE); setTimeLeft(timeLeft+TIME_BONUS_TREASURE); endGame('win'); } }
let rewardBeam=null; function spawnRewardBeam(){ if(rewardBeam){scene.remove(rewardBeam); rewardBeam=null;} const h=20, beam=new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,h,16,1,true), new THREE.MeshBasicMaterial({color:0xffd700,transparent:true,opacity:.5,depthWrite:false})); beam.position.copy(rewardPos); beam.position.y+=h/2;
  const ring=new THREE.Mesh(new THREE.RingGeometry(.6,.9,32), new THREE.MeshBasicMaterial({color:0xfff1a8,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false})); ring.rotation.x=-Math.PI/2; ring.position.copy(rewardPos).add(V(0,.05,0));
  const g=new THREE.Group(); g.add(beam,ring); scene.add(g); rewardBeam=g; setTimeout(()=>{if(rewardBeam){scene.remove(rewardBeam); rewardBeam=null;}},6000); }

const coins=[], boosts=[]; let speedBoostUntil=0;
function spawnCoins(n=12){ for(let i=0;i<n;i++){ const p=dropPointOnWorld(rng.randFloatSpread(45), rng.randFloatSpread(45), 2000); if(!p) continue;
  const coin=new THREE.Mesh(new THREE.TorusGeometry(.25,.08,10,24), new THREE.MeshStandardMaterial({color:0xffd24d,emissive:0x5a3a00,emissiveIntensity:1.0,metalness:.8,roughness:.3,fog:true}));
  coin.position.copy(p).add(V(0,.25,0)); coin.rotation.x=Math.PI/2; coin.castShadow=coin.receiveShadow=true; scene.add(coin); coins.push({mesh:coin,rot:rng.randFloat(1.2,2.2)}); } }
function spawnSpeedBoosts(n=4){ for(let i=0;i<n;i++){ const p=dropPointOnWorld(rng.randFloatSpread(45), rng.randFloatSpread(45), 2000); if(!p) continue;
  const g=new THREE.Mesh(new THREE.SphereGeometry(.2,14,14), new THREE.MeshStandardMaterial({color:0x66d2ff,emissive:0x0c4a7f,emissiveIntensity:1.1,metalness:.6,roughness:.2,fog:true}));
  g.position.copy(p).add(V(0,.3,0)); g.castShadow=g.receiveShadow=true; scene.add(g); boosts.push({mesh:g,bob:rng.randFloat(.8,1.2)}); } }
function updateSideRewards(dt){ const center=V().addVectors(playerCollider.start,playerCollider.end).multiplyScalar(.5);
  for(let i=coins.length-1;i>=0;i--){ const c=coins[i]; c.mesh.rotation.z+=dt*c.rot; if(c.mesh.position.distanceTo(center)<PLAYER_RADIUS+.6){ score+=10; updateScoreHUD(); setTimeLeft(timeLeft+1); spawnKillPopup(c.mesh.position,10); scene.remove(c.mesh); coins.splice(i,1);} }
  for(let i=boosts.length-1;i>=0;i--){ const b=boosts[i]; b.mesh.position.y+=Math.sin(performance.now()*0.002*b.bob)*0.002; if(b.mesh.position.distanceTo(center)<PLAYER_RADIUS+.6){ speedBoostUntil=performance.now()+6000; setToast('Velocidad x1.8 (6s)'); scene.remove(b.mesh); boosts.splice(i,1);} } }
function speedFactorNow(){ return (performance.now()<speedBoostUntil)?1.8:1.0; }
function initExtraRewards(){ spawnCoins(12); spawnSpeedBoosts(4); }

/* ========= Lluvia de obstáculos para esquivar ========= */
let hazardTimer=null;
function spawnRandomHazard(){ if(!worldReady) return;
  const type=['crate','barrel','sandbag','plate'][(Math.random()*4)|0]; const r=rng.randFloat(30,50), ang=rng.randFloat(0,Math.PI*2);
  const px=playerCollider.end.x+Math.cos(ang)*r, pz=playerCollider.end.z+Math.sin(ang)*r; const start=dropPointOnWorld(px,pz,2000)||V(px,1,pz);
  const dir=V(playerCollider.end.x-start.x,0,playerCollider.end.z-start.z).normalize(); const impulse=rng.randFloat(18,34);
  spawnProp(type,start.add(V(0,.8,0)),dir,impulse,true); }
function startHazardRain(){ if(hazardTimer) return; hazardTimer=setInterval(()=>{ if(!gameActive) return; const n=(Math.random()<0.4)?2:1; for(let i=0;i<n;i++) spawnRandomHazard(); },1100); }
function stopHazardRain(){ if(hazardTimer){clearInterval(hazardTimer); hazardTimer=null;} }

/* ========= Minimap ========= */
const MINIMAP_SIZE=220, MINIMAP_MARGIN=12, miniCamHeight=90, miniOrthoSize=28;
const miniCam=new THREE.OrthographicCamera(-miniOrthoSize,miniOrthoSize,miniOrthoSize,-miniOrthoSize,.1,2000);
miniCam.position.set(0,miniCamHeight,0); miniCam.up.set(0,0,-1); miniCam.lookAt(0,0,0); miniCam.layers.enable(0); miniCam.layers.enable(2);
const miniFrame=document.createElement('div'); miniFrame.id='minimap'; container.appendChild(miniFrame);
const updateMiniMap=()=>{const p=playerCollider.end; miniCam.position.set(p.x,miniCamHeight,p.z); miniCam.lookAt(p.x,0,p.z);};

/* ========= Recompensa ========= */
function initRewardSystem(){ placeReward(); setTimeout(()=>{ if(rewardActive) spawnRewardBeam(); },800); }

/* ========= Loop ========= */
renderer.setAnimationLoop(animate);
function animate(){
  const rawDt=clock.getDelta(); if(gameActive){ setTimeLeft(timeLeft-rawDt); if(timeLeft<=0){ setTimeLeft(0); endGame('timeout'); } }
  const dtStep=Math.min(.05,rawDt)/STEPS_PER_FRAME;
  for(let i=0;i<STEPS_PER_FRAME;i++){ const accel=(sprint?1.5:1.0)*speedFactorNow(); controls(dtStep*accel); updatePlayer(dtStep); updateSpheres(dtStep); updateProps(dtStep); spheresCollisions(); propsCollisions(); propsSpheresCollisions(); teleportPlayerIfOob(); }
  updateParticles(rawDt); updateKillPopups(rawDt); updateRewardVisual(rawDt); updateSideRewards(rawDt); if(mixer) mixer.update(rawDt);
  checkRewardPickup();
  renderer.setViewport(0,0,innerWidth,innerHeight); renderer.setScissorTest(false); renderer.render(scene,camera);
  updateMiniMap(); const x=MINIMAP_MARGIN,y=MINIMAP_MARGIN,s=MINIMAP_SIZE; renderer.clearDepth(); renderer.setScissorTest(true);
  renderer.setScissor(x, innerHeight-s-y, s, s); renderer.setViewport(x, innerHeight-s-y, s, s); renderer.render(scene, miniCam); renderer.setScissorTest(false);
  stats.update();
}

/* ========= Inicializa HUD ========= */
updateScoreHUD(); setTimeLeft(TIMER_START_SECONDS);

/* ========= Botón de mousedown (disparo) ========= */
document.addEventListener('mousedown',e=>{ if(document.pointerLockElement!==document.body) return; if(e.button===0) shoot(); });
