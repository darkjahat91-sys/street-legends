import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {newCar,step} from './physics.js';
import {rig,EYE,LOOK} from './car.js';
const $=id=>document.getElementById(id);
let save={q:'Medium',paint:0,best:0,cam:0};
try{Object.assign(save,JSON.parse(localStorage.getItem('sl')))}catch(e){}
const store=()=>{try{localStorage.setItem('sl',JSON.stringify(save))}catch(e){}};
const say=t=>$('status').textContent=t,urls={};

async function download(){
  if('serviceWorker' in navigator)await navigator.serviceWorker.register('sw.js');
  const cache=await caches.open(CACHE),n=FILES.length;
  for(let i=0;i<n;i++){
    const u=FILES[i],name=u.split('/').pop()||'page';
    let r=await cache.match(u);
    if(!r){
      const res=await fetch(u,{cache:'reload'});
      if(!res.ok)throw new Error('Missing file: '+name+' ('+res.status+')');
      const total=+res.headers.get('content-length')||0,rd=res.body.getReader(),parts=[];let got=0;
      for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;
        $('fill').style.width=(i+(total?Math.min(1,got/total):0))/n*90+'%';say(`Downloading ${name} ${(got/1e6).toFixed(1)} MB`)}
      await cache.put(u,new Response(new Blob(parts),{headers:{'content-type':res.headers.get('content-type')||''}}));
      r=await cache.match(u);
    }
    if(ASSETS.includes(u))urls[u]=URL.createObjectURL(await r.blob());
    $('fill').style.width=(i+1)/n*90+'%';
  }
}
async function verify(){
  const cache=await caches.open(CACHE);
  for(const u of FILES)if(!await cache.match(u))return $('offline').textContent='Offline NOT ready: '+u;
  if(!('serviceWorker' in navigator))return $('offline').textContent='Offline not supported in this browser';
  await navigator.serviceWorker.ready;
  $('offline').textContent='✓ Offline ready: all '+FILES.length+' files saved';
  navigator.storage?.persist?.();
}

const R=new T.WebGLRenderer({antialias:true});
R.toneMapping=T.ACESFilmicToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
document.body.prepend(R.domElement);
const S=new T.Scene(),C=new T.PerspectiveCamera(60,1,.1,2000);
const sun=new T.DirectionalLight(0xffc48a,2.2);
Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,far:60});sun.shadow.bias=-.0004;S.add(sun,sun.target);
function quality(){
  const q=save.q,px={Low:.75,Medium:1.25,High:2}[q];
  R.setPixelRatio(Math.min(devicePixelRatio,px));R.setSize(innerWidth,innerHeight);
  C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix();
  sun.castShadow=q!=='Low';sun.shadow.mapSize.setScalar(q==='High'?2048:1024);sun.shadow.map?.dispose();sun.shadow.map=null;
}
addEventListener('resize',quality);

const curve=new T.CatmullRomCurve3([[0,0],[0,160],[60,270],[190,290],[260,200],[200,100],[260,-20],[220,-140],[90,-170],[10,-110]].map(p=>new T.Vector3(p[0],0,p[1])),true);
const N=600,pts=curve.getSpacedPoints(N).slice(0,N),HALF=7;
const side=i=>{const t=pts[(i+1)%N].clone().sub(pts[(i+N-1)%N]).normalize();return new T.Vector3(t.z,0,-t.x)};
function ribbon(o1,o2,y1,y2,mat){
  const p=[],uv=[],ix=[];
  for(let i=0;i<=N;i++){const c=pts[i%N],s=side(i%N),v=i*curve.getLength()/N/6;
    p.push(c.x+s.x*o1,y1,c.z+s.z*o1,c.x+s.x*o2,y2,c.z+s.z*o2);uv.push(0,v,2,v);
    if(i<N){const k=i*2;ix.push(k,k+1,k+2,k+1,k+3,k+2)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
  mat.side=T.DoubleSide;const m=new T.Mesh(g,mat);m.receiveShadow=true;S.add(m);
}
const std=o=>new T.MeshStandardMaterial(o);
function canvasTex(w,draw){const c=document.createElement('canvas');c.width=c.height=w;draw(c.getContext('2d'));const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}

let car,body,model,gltf,dash;
const gauge=document.createElement('canvas');gauge.width=512;gauge.height=150;
async function build(){
  say('Preparing car and road');
  const hdr=await new RGBELoader().loadAsync(urls[ASSETS[1]]);
  hdr.mapping=T.EquirectangularReflectionMapping;S.background=S.environment=hdr;
  const [diff,nor,rough]=await Promise.all(ASSETS.slice(2).map(a=>new T.TextureLoader().loadAsync(urls[a])));
  for(const t of[diff,nor,rough]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8}
  diff.colorSpace=T.SRGBColorSpace;
  ribbon(HALF,-HALF,.02,.02,std({map:diff,normalMap:nor,roughnessMap:rough}));
  for(const o of[-6.4,0,6.4])ribbon(o+.09,o-.09,.03,.03,std({color:o?0xd8d8d0:0xd8a21c,roughness:.7}));
  const dirt=canvasTex(256,g=>{g.fillStyle='#6b543a';g.fillRect(0,0,256,256);for(let i=0;i<5000;i++){g.fillStyle=`rgba(${Math.random()<.5?'30,22,12':'170,140,95'},.35)`;g.fillRect(Math.random()*256,Math.random()*256,2,2)}});
  dirt.wrapS=dirt.wrapT=T.RepeatWrapping;dirt.repeat.set(250,250);
  const ground=new T.Mesh(new T.PlaneGeometry(1600,1600),std({map:dirt,roughness:1}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;S.add(ground);
  const steel=()=>std({color:0x9aa0a6,metalness:.9,roughness:.35});
  const post=new T.InstancedMesh(new T.BoxGeometry(.12,.9,.12),steel(),300),m4=new T.Matrix4();
  for(const [n,o] of[HALF+1,-HALF-1].entries()){ribbon(o,o,.55,.85,steel());
    for(let i=0;i<150;i++){const k=i*4,p=pts[k].clone().addScaledVector(side(k),o);post.setMatrixAt(n*150+i,m4.makeTranslation(p.x,.45,p.z))}}
  S.add(post);
  gltf=await new GLTFLoader().loadAsync(urls[ASSETS[0]]);
  assemble();await paint(save.paint);
  $('fill').style.width='100%';
}
function assemble(){
  dash=new T.CanvasTexture(gauge);dash.colorSpace=T.SRGBColorSpace;
  model=rig(gltf.scene,dash);car=model.car;body=model.body;S.add(car);
  const blob=canvasTex(128,g=>{const r=g.createRadialGradient(64,64,10,64,64,62);r.addColorStop(0,'#000d');r.addColorStop(1,'#0000');g.fillStyle=r;g.fillRect(0,0,128,128)});
  const sh=new T.Mesh(new T.PlaneGeometry(3,5.6),new T.MeshBasicMaterial({map:blob,transparent:true,depthWrite:false}));sh.rotation.x=-Math.PI/2;sh.position.y=.04;car.add(sh);
}
async function paint(i){
  const names=(gltf.userData.gltfExtensions?.KHR_materials_variants?.variants||[]).map(v=>v.name);
  if(!$('paint').length)names.forEach((n,k)=>$('paint').add(new Option(n,k)));
  $('paint').value=i;
  const jobs=[];
  car.traverse(o=>{
    const ext=o.isMesh&&o.userData.gltfExtensions?.KHR_materials_variants;if(!ext)return;
    const map=ext.mappings.find(m=>m.variants.includes(i));if(!map)return;
    jobs.push(gltf.parser.getDependency('material',map.material).then(mat=>{o.material=mat;gltf.parser.assignFinalMaterial(o)}));
  });
  await Promise.all(jobs);
  // darker cabin trim: the light variants washed out in the sunset lighting
  car.traverse(o=>{const m=o.material;if(o.isMesh&&/^Interior/.test(m.name)&&!m.userData.dim){m.userData.dim=1;m.color.multiplyScalar(.18);m.envMapIntensity=.5}});
}

const s=newCar(),input={steer:0,gas:0,brake:0,hand:0,nitro:0},held={};
let near=0,lapT=0,half=false,paused=true,roll=0,pitch=0,vr=0,vp=0,au;
function reset(){Object.assign(s,newCar());const t=pts[1].clone().sub(pts[0]);s.x=pts[0].x;s.z=pts[0].z;s.h=Math.atan2(t.x,t.z);near=0;lapT=0;half=false}
function sound(){
  if(au)return au.c.resume();
  const c=new AudioContext(),out=c.createGain(),f=c.createBiquadFilter();f.type='lowpass';f.connect(out);out.connect(c.destination);
  const osc=['sawtooth','square','sawtooth'].map(type=>{const o=c.createOscillator();o.type=type;o.connect(f);o.start();return o});
  const buf=c.createBuffer(1,c.sampleRate,c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const n=c.createBufferSource(),bp=c.createBiquadFilter(),skid=c.createGain();n.buffer=buf;n.loop=true;bp.type='bandpass';bp.frequency.value=1100;bp.Q.value=6;n.connect(bp);bp.connect(skid);skid.connect(c.destination);skid.gain.value=0;n.start();
  au={c,out,f,osc,skid};
}
function dial(){
  const g=$('dial').getContext('2d'),a=r=>Math.PI*(.75+1.5*r);
  g.clearRect(0,0,256,256);g.fillStyle='#05080fcc';g.beginPath();g.arc(128,128,124,0,7);g.fill();
  g.lineWidth=14;
  for(const [from,to,col] of[[0,1,'#ffffff22'],[0,s.rpm/8000,s.rpm>7000?'#ff3b30':'#00d6ff'],[0,0,0]]){if(to>from){g.strokeStyle=col;g.beginPath();g.arc(128,128,110,a(from),a(to));g.stroke()}}
  g.strokeStyle='#ff7a1a';g.beginPath();g.arc(128,128,92,a(0),a(s.nitro));g.lineWidth=6;g.stroke();
  g.fillStyle='#fff';g.textAlign='center';g.font='italic bold 68px sans-serif';g.fillText(Math.round(Math.abs(s.u)*3.6),128,140);
  g.font='bold 22px sans-serif';g.fillText('km/h',128,170);g.fillStyle='#ff7a1a';g.font='bold 40px sans-serif';g.fillText(s.gear<0?'R':s.gear,128,224);
  g.fillStyle='#aaa';g.font='18px sans-serif';g.fillText((s.rpm/1000).toFixed(1)+' x1000',128,70);
  const c=gauge.getContext('2d');c.fillStyle='#04080f';c.fillRect(0,0,512,150);
  c.fillStyle=s.rpm>7000?'#ff3b30':'#00d6ff';c.fillRect(16,12,480*s.rpm/8000,16);
  c.textAlign='center';c.fillStyle='#fff';c.font='italic bold 86px sans-serif';c.fillText(Math.round(Math.abs(s.u)*3.6),256,118);
  c.font='bold 28px sans-serif';c.fillText('km/h',256,144);c.fillText((s.rpm/1000).toFixed(1)+'k rpm',420,100);
  c.fillStyle='#ff7a1a';c.font='bold 72px sans-serif';c.fillText(s.gear<0?'R':s.gear,80,110);
  c.fillRect(350,124,146*s.nitro,10);
  if(dash)dash.needsUpdate=true;
}
const fmt=t=>t?`${t/60|0}:${(t%60).toFixed(1).padStart(4,'0')}`:'--';
const camPos=new T.Vector3(),look=new T.Vector3();
function update(dt){
  input.steer=(held.left?1:0)-(held.right?1:0);for(const k of['gas','brake','hand','nitro'])input[k]=held[k]?1:0;
  for(let i=0;i<4;i++)step(s,input,dt/4);
  let best=1e9;for(let k=-20;k<=20;k++){const i=(near+k+N)%N,d=(pts[i].x-s.x)**2+(pts[i].z-s.z)**2;if(d<best){best=d;var at=i}}near=at;
  const n=side(near),off=(s.x-pts[near].x)*n.x+(s.z-pts[near].z)*n.z,lim=HALF-.2;
  if(Math.abs(off)>lim){const push=off-Math.sign(off)*lim;s.x-=n.x*push;s.z-=n.z*push;
    const nx=n.x*Math.sign(off),nz=n.z*Math.sign(off),into=(Math.sin(s.h)*s.u+Math.cos(s.h)*s.v)*nx+(Math.cos(s.h)*s.u-Math.sin(s.h)*s.v)*nz;
    if(into>0){s.u*=1-Math.min(.5,into*.03);s.v*=.3;const t=pts[(near+1)%N].clone().sub(pts[near]);let diff=Math.atan2(t.x,t.z)-s.h+(s.u<0?Math.PI:0);diff=Math.atan2(Math.sin(diff),Math.cos(diff));if(Math.abs(diff)<1.57)s.h+=diff*.2;s.r*=.5}}
  lapT+=dt;if(near>N*.45&&near<N*.55)half=true;
  if(half&&near<15){if(!save.best||lapT<save.best){save.best=lapT;store()}lapT=0;half=false}
  $('lap').textContent=`LAP ${fmt(lapT)}\nBEST ${fmt(save.best)}`;
  car.position.set(s.x,0,s.z);car.rotation.y=s.h;
  vr+=((Math.max(-12,Math.min(12,s.ay))*.0022-roll)*90-vr*11)*dt;roll+=vr*dt;vp+=((-Math.max(-12,Math.min(12,s.ax))*.0015-pitch)*90-vp*11)*dt;pitch+=vp*dt;
  body.rotation.set(pitch,0,roll);model.update(s,dt);
  const fwd=new T.Vector3(Math.sin(s.h),0,Math.cos(s.h)),inside=save.cam===1;
  $('dial').hidden=inside;
  if(inside){
    car.updateMatrixWorld(true);model.holder.localToWorld(camPos.copy(EYE));
    model.holder.localToWorld(look.copy(LOOK));C.position.copy(camPos);
  }else if(save.cam===2){
    const a=s.h+Math.PI+orbit.a,r=7*Math.cos(orbit.e);
    camPos.set(s.x+Math.sin(a)*r,.6+7*Math.sin(orbit.e),s.z+Math.cos(a)*r);C.position.copy(camPos);look.copy(car.position).y=.7;
  }else{
    const want=car.position.clone().addScaledVector(fwd,-6.8);want.y=2.2;
    camPos.lerp(want,1-Math.exp(-dt*7));C.position.copy(camPos);
    look.copy(car.position).addScaledVector(fwd,3);look.y=.9;
  }
  C.lookAt(look);
  const fov=(inside?68:58)+Math.abs(s.u)*(inside?.05:.18)+(held.nitro&&s.nitro>0?8:0);C.fov+=(fov-C.fov)*dt*4;C.updateProjectionMatrix();
  sun.position.set(s.x-18,14,s.z+10);sun.target.position.copy(car.position);
  if(au){const f=s.rpm/60*2,t=au.c.currentTime;au.osc.forEach((o,i)=>o.frequency.setTargetAtTime(f*[1,.5,2.01][i],t,.03));au.f.frequency.setTargetAtTime(300+s.rpm*.25,t,.05);au.out.gain.setTargetAtTime(input.gas?.09:.045,t,.05);au.skid.gain.setTargetAtTime(Math.min(.12,Math.max(0,s.slip-.12)*.5),t,.05)}
  dial();
}
for(const id of['left','right','gas','brake','hand','nitro']){
  const b=$(id);b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);held[id]=true};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>held[id]=false;
}
function menu(open){paused=open;$('menu').hidden=!open;for(const k in held)held[k]=false;if(au){open?au.c.suspend():au.c.resume()}}
$('open').onclick=()=>menu(true);
$('go').onclick=()=>{sound();menu(false);document.documentElement.requestFullscreen?.().then(()=>screen.orientation.lock?.('landscape')).catch(()=>{})};
$('reset').onclick=()=>{reset();$('go').click()};
$('cam').onclick=()=>{save.cam=(save.cam+1)%3;store()};
const orbit={a:0,e:.25};let drag=null;
R.domElement.onpointerdown=e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY};R.domElement.setPointerCapture(e.pointerId)};
R.domElement.onpointermove=e=>{if(drag?.id!==e.pointerId)return;orbit.a-=(e.clientX-drag.x)*.008;orbit.e=Math.max(.02,Math.min(1.2,orbit.e+(e.clientY-drag.y)*.005));drag.x=e.clientX;drag.y=e.clientY};
R.domElement.onpointerup=R.domElement.onpointercancel=()=>drag=null;
$('quality').value=save.q;$('quality').onchange=e=>{save.q=e.target.value;store();quality()};
$('paint').onchange=e=>{save.paint=+e.target.value;store();paint(save.paint)};
let prompt_;addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt_=e;$('install').hidden=false});
$('install').onclick=()=>{prompt_.prompt();$('install').hidden=true};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&car)menu(true)});
document.addEventListener('contextmenu',e=>e.preventDefault());

(async()=>{
  try{
    quality();await download();await build();reset();
    camPos.set(s.x,3,s.z-8);update(.016);
    $('load').hidden=true;$('menu').hidden=false;verify();
    let last=0;R.setAnimationLoop(t=>{const dt=Math.min(.05,(t-last)/1000);last=t;if(!paused)update(dt);R.render(S,C)});
  }catch(e){console.error(e);say(e.message+'. Fix it, then reload.')}
})();
