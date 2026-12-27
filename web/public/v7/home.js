/* Onyx Render Studio home page (v18) — behaviour for the markup in HomeV7.
   Loaded as a native module from /v7/home.js; init(root) returns a cleanup function. */
export function init(root){
const cleanups=[];let alive=true;
const W=window,D=document;
const addEventListener=(t,f,o)=>{W.addEventListener(t,f,o);cleanups.push(()=>W.removeEventListener(t,f,o));};
const setInterval=(f,ms)=>{const id=W.setInterval(f,ms);cleanups.push(()=>W.clearInterval(id));return id;};
const setTimeout=(f,ms)=>{const id=W.setTimeout(()=>{if(alive)f();},ms);cleanups.push(()=>W.clearTimeout(id));return id;};
const requestAnimationFrame=f=>alive?W.requestAnimationFrame(t=>{if(alive)f(t);}):0;
class IntersectionObserver extends W.IntersectionObserver{constructor(cb,o){super(cb,o);cleanups.push(()=>this.disconnect());}}
root.classList.add('js');
/* P11 error handling: an image that fails to load (dropped connection) is tried once more after a short pause */
root.querySelectorAll('img').forEach(img=>{const retry=()=>{if(img.dataset.retried)return;img.dataset.retried='1';const src=img.currentSrc||img.src;setTimeout(()=>{img.src=src+(src.includes('?')?'&':'?')+'r=1';},1500);};
  img.addEventListener('error',retry);cleanups.push(()=>img.removeEventListener('error',retry));if(img.complete&&img.naturalWidth===0&&img.src)retry();});

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const sheets=$$('.sheet'),nav=$('#nav'),index=$('#index');
index.innerHTML=sheets.map(s=>`<a href="#${s.id}" data-id="${s.id}">${s.dataset.sheet}<i></i></a>`).join('');
/* reveals: start when ~15% of a section is visible, run once */
/* start the reveal a little before the section arrives, so the background is never seen empty */
const revealIO=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add('seen');revealIO.unobserve(e.target);if(e.target.id==='hero')countUp();}),{threshold:0,rootMargin:'0px 0px 20% 0px'});
sheets.forEach(s=>revealIO.observe(s));
/* header theme + side index: decided by the section that sits under the header line */
let curId=null;
function syncChrome(){const line=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header'))/2||38;
  const s=sheets.find(x=>{const r=x.getBoundingClientRect();return r.top<=line&&r.bottom>line;})||sheets[0];
  const mid=sheets.find(x=>{const r=x.getBoundingClientRect();return r.top<=innerHeight/2&&r.bottom>innerHeight/2;})||s;
  const dark=s.dataset.tone==='dark',over=dark&&(s.id==='hero'||s.id==='tour'||s.id==='model');
  nav.dataset.theme=!dark?'light':over?'over':'dark';
  index.classList.toggle('light',mid.dataset.tone==='dark');
  document.body.classList.toggle('at-hero',mid.id==='hero');document.body.classList.toggle('at-contact',mid.id==='contact');
  if(mid.id!==curId){curId=mid.id;$$('#index a').forEach(a=>a.classList.toggle('on',a.dataset.id===mid.id));}}
let chromeQ=false;addEventListener('scroll',()=>{if(chromeQ)return;chromeQ=true;requestAnimationFrame(()=>{chromeQ=false;syncChrome();});},{passive:true});
addEventListener('resize',syncChrome);syncChrome();

/* hero: drawing -> render cycle */
const slides=$$('#stage .slide'),stage=$('#stage'),beam=$('#beam'),dims=$('#dims'),bars=$$('#bars b');
const DUR=8200;let hcur=0,t0=performance.now();
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;   /* ease-in-out for the light sweep */
function setSlide(i){hcur=i;t0=performance.now();slides.forEach((s,k)=>s.classList.toggle('on',k===i));
  const s=slides[i];$('#capT').textContent=s.dataset.t;$('#capS').textContent=s.dataset.s;$('#ct').textContent=`0${i+1} / 0${slides.length}`;
  bars.forEach((b,k)=>b.style.transform=`scaleX(${k<i?1:0})`);}
function heroLoop(now){const k=Math.min(1,(now-t0)/DUR),el=slides[hcur];
  const d=Math.min(1,k/0.16);                        // dimension lines draw 0-16%
  const p=reduce?1:ease(Math.max(0,Math.min(1,(k-0.2)/0.24)));  // reveal 20-44%
  el.style.setProperty('--p',p);
  el.style.setProperty('--z',(1.03+0.09*k).toFixed(4));el.style.setProperty('--px',(-1.2*k).toFixed(3)+'%');
  stage.style.setProperty('--dd',d);dims.style.setProperty('--do',p<0.05?0.85:Math.max(0,0.85-p*2));
  beam.style.setProperty('--bp',(p*140-40+18).toFixed(2));beam.style.setProperty('--bo',p>0&&p<1?1:0);
  const ph=p<0.5?1:2;if(heroLoop.ph!==ph){heroLoop.ph=ph;$('#ph1').classList.toggle('on',ph===1);$('#ph2').classList.toggle('on',ph===2);}
  bars[hcur].style.transform=`scaleX(${k})`;
  if(k>=1) setSlide((hcur+1)%slides.length);
  requestAnimationFrame(heroLoop);}
setSlide(0);requestAnimationFrame(heroLoop);

/* counters */
let counted=false;function countUp(){if(counted)return;counted=true;$$('.hstats b').forEach(b=>{const n=+b.dataset.n,s=b.dataset.s||'+',t0=performance.now();
  (function f(t){const k=Math.min(1,(t-t0)/1400),e=1-Math.pow(1-k,3);b.textContent=Math.round(n*e)+(k===1?s:'');if(k<1)requestAnimationFrame(f)})(t0);});}

/* sketch → render wipe: handle moves with transform, image with clip-path, one rAF per frame */
const wipe=$('#wipe'),wbar=wipe.querySelector('.bar'),wtop=wipe.querySelector('.top');let wdrag=false,wTouched=false,wx=50,wDirty=true;
function wRender(){if(!wDirty)return;wDirty=false;wtop.style.clipPath=`inset(0 0 0 ${wx}%)`;wbar.style.transform=`translateX(${wipe.clientWidth*wx/100}px)`;}
const setX=x=>{const r=wipe.getBoundingClientRect();wx=Math.max(0,Math.min(100,(x-r.left)/r.width*100));wDirty=true;requestAnimationFrame(wRender);};
wipe.addEventListener('pointerdown',e=>{wdrag=true;wTouched=true;wipe.setPointerCapture(e.pointerId);setX(e.clientX)});
wipe.addEventListener('pointermove',e=>wdrag&&setX(e.clientX));wipe.addEventListener('pointerup',()=>wdrag=false);
addEventListener('resize',()=>{wDirty=true;requestAnimationFrame(wRender);});wRender();
/* auto-demo: one sweep 50 → 85 → 15 → 50, then it stops (or as soon as the user touches it) */
(function waitDemo(){if(!$('#studio').classList.contains('seen')){setTimeout(waitDemo,200);return;}if(reduce)return;
  const t0=performance.now(),D=3200;(function f(now){if(wTouched)return;const k=Math.min(1,(now-t0)/D);
    wx=50+35*Math.sin(k*Math.PI*2)*(1-0.0*k);wDirty=true;wRender();if(k<1)requestAnimationFrame(f);else{wx=50;wDirty=true;wRender();}})(t0);})();

/* services */
const sv=$$('#svc li'),sm=$$('#svcm img');let si=0,sTimer;
const showSvc=i=>{si=i;sv.forEach((l,k)=>l.classList.toggle('on',k===i));sm.forEach((m,k)=>m.classList.toggle('on',k===i))};
sv.forEach((l,i)=>{l.querySelector('button').onclick=()=>{showSvc(i);clearInterval(sTimer)};l.onmouseenter=()=>{showSvc(i);clearInterval(sTimer)}});
sTimer=setInterval(()=>{if($('#services').classList.contains('seen'))showSvc((si+1)%sv.length)},2600);

/* work cards: hover light follows the cursor */
$$('.tcard').forEach(c=>c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect();c.style.setProperty('--mx',((e.clientX-r.left)/r.width*100)+'%');c.style.setProperty('--my',((e.clientY-r.top)/r.height*100)+'%');}));

/* walkthrough */
const walk=$('#walk'),rooms=$$('#walk figure');let wi=0,wsx=null,wauto=true;
let wPrevIdx=-1;
const goRoom=(i,dir)=>{const n=(i+rooms.length)%rooms.length;if(n===wi&&wPrevIdx!==-1)return;const fwd=dir!==undefined?dir>0:(n>wi||(wi===rooms.length-1&&n===0));
  rooms.forEach((r,k)=>{r.classList.remove('enter','back','under');if(k===wi&&wPrevIdx!==-1)r.classList.add('under');});
  const el=rooms[n];el.classList.toggle('back',!fwd);void el.offsetWidth;el.classList.add('enter');
  rooms.forEach((r,k)=>r.classList.toggle('on',k===n));wPrevIdx=wi;wi=n;
  $('#wn').textContent=`0${wi+1} / 0${rooms.length}`;syncCards();$('#wc').textContent=rooms[wi].querySelector('figcaption').textContent;};
$('#wPrev').onclick=()=>{wauto=false;goRoom(wi-1,-1)};$('#wNext').onclick=()=>{wauto=false;goRoom(wi+1,1)};
walk.addEventListener('pointerdown',e=>{wsx=e.clientX});
walk.addEventListener('pointerup',e=>{if(wsx===null)return;const dx=e.clientX-wsx;wsx=null;if(Math.abs(dx)>40){wauto=false;goRoom(wi+(dx<0?1:-1),dx<0?1:-1)}});
setInterval(()=>{if(wauto&&$('#tour').classList.contains('seen'))goRoom(wi+1,1)},3600);wi=0;rooms[0].classList.add('on','enter');wPrevIdx=0;$('#wn').textContent=`01 / 0${rooms.length}`;
$$('.wcard').forEach(c=>c.onclick=()=>{wauto=false;goRoom(+c.dataset.go);});
function syncCards(){const k=wi===0?0:wi===7?2:1;$$('.wcard').forEach((c,i)=>c.classList.toggle('on',i===k));}
syncCards();
/* calculator */
let rate=35000,unit='view',qty=3,cur='PKR';const USD=280;
const fmt=v=>cur==='PKR'?'PKR '+Math.round(v).toLocaleString('en-US'):'$'+Math.round(v/USD).toLocaleString('en-US');
function calc(){const u=unit==='second'?(qty*5):qty;const base=rate*u;const vol=qty>=10?.15:qty>=5?.10:0;const rush=$('#rush').checked?.3:0;
  const total=base*(1-vol)*(1+rush);$('#q').textContent=unit==='second'?qty*5+'s':qty;tweenAmt(total);
  $('#unit').textContent=unit==='second'?'film length':unit+(qty>1?'s':'');
  $('#lines').innerHTML=`<li><span>${u} × ${fmt(rate)}</span><span>${fmt(base)}</span></li>`+(vol?`<li><span>Volume discount −${vol*100}%</span><span>−${fmt(base*vol)}</span></li>`:'')+(rush?`<li><span>Rush +30%</span><span>+${fmt(base*(1-vol)*.3)}</span></li>`:'')+`<li><span>Revisions</span><span>2 rounds included</span></li>`;}
let amtShown=null,amtRaf=0;
function tweenAmt(to){const el=$('#amt');if(amtShown===null||reduce){amtShown=to;el.textContent=fmt(to);return;}
  const from=amtShown,t0=performance.now();cancelAnimationFrame(amtRaf);
  (function f(now){const k=Math.min(1,(now-t0)/400),e=1-Math.pow(1-k,3);amtShown=from+(to-from)*e;el.textContent=fmt(amtShown);if(k<1)amtRaf=requestAnimationFrame(f);})(t0);}
$$('#pick button').forEach(b=>b.onclick=()=>{$$('#pick button').forEach(x=>x.classList.toggle('on',x===b));rate=+b.dataset.r;unit=b.dataset.u;calc()});
$('#plus').onclick=()=>{qty=Math.min(20,qty+1);calc()};$('#minus').onclick=()=>{qty=Math.max(1,qty-1);calc()};$('#rush').onchange=calc;
$$('#cur button').forEach(b=>b.onclick=()=>{$$('#cur button').forEach(x=>x.classList.toggle('on',x===b));cur=b.dataset.c;amtShown=null;calc()});
calc();

/* menu */
const ov=$('#overlay'),mb=$('#menuBtn');const setMenu=o=>{ov.classList.toggle('open',o);document.body.classList.toggle('menu-open',o);mb.setAttribute('aria-expanded',o)};
mb.onclick=()=>setMenu(true);$('#menuX').onclick=()=>setMenu(false);$$('#overlay a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});
/* whatsapp enquiry */
$('#enq').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.target);
  const t=`Hello Onyx Render Studio,%0A%0AName: ${f.get('name')}%0APhone: ${f.get('phone')||'-'}%0AService: ${f.get('svc')}%0A%0A${f.get('msg')||''}`;
  window.open('https://wa.me/923029855623?text='+t.replace(/ /g,'%20'),'_blank');});
/* walkthrough arrow keys */
addEventListener('keydown',e=>{if((sheets[Math.round(scrollY/innerHeight)]||{}).id!=='tour')return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){wauto=false;const d=e.key==='ArrowRight'?1:-1;goRoom(wi+d,d)}});
/* keyboard: arrows move one sheet */
addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.key)||e.target.matches('input,textarea,select'))return;
  e.preventDefault();const i=Math.round(scrollY/innerHeight)+(/Down/.test(e.key)?1:-1);sheets[Math.max(0,Math.min(sheets.length-1,i))]?.scrollIntoView();});

/* ===== v16 ===== */
/* sheet numbering */
sheets.forEach((sh,i)=>{const n='A-'+String(i+1).padStart(2,'0');sh.dataset.sheet=n;const tb=sh.querySelector('.tblock span');if(tb)tb.textContent='Sheet '+n;});
index.innerHTML=sheets.map(s=>`<a href="#${s.id}" data-id="${s.id}">${s.dataset.sheet}<i></i></a>`).join('');

/* intro: the v13 line tower, drawn stroke by stroke */
const intro=$('#intro');
(function buildSketch(){
  const L=[];const add=(d,cls,w,t,dur)=>L.push({d,cls:cls||'',w:w||1.2,t:t||0,dur:dur||.7});
  const ln=(x1,y1,x2,y2,cls,w,t,dur)=>add(`M${x1} ${y1}L${x2} ${y2}`,cls,w,t,dur);
  // construction lines
  ln(168,8,168,300,'c',.8,0,.9);ln(252,30,252,300,'c',.8,.05,.9);ln(90,328,330,328,'c',.8,.1,.8);
  // ground line
  ln(40,383,370,383,'',1.3,.15,.7);
  // podium
  add('M110 383V328H310V383','',1.4,.35,.7);ln(104,334,316,334,'',1,.55,.5);
  for(let x=126;x<310;x+=16)ln(x,338,x,383,'t',.8,.6+(x-126)/600,.35);
  // tower shaft
  ln(168,328,168,138,'',1.4,.6,.6);ln(252,328,252,150,'',1.4,.65,.6);
  // floor lines with balcony fins
  for(let i=0;i<12;i++){const y=318-i*15;ln(160,y,260,y,'t',.9,.85+i*.05,.35);ln(160,y,166,y-6,'t',.8,.9+i*.05,.2);}
  // twin spires
  add('M168 138L198 86V150','',1.4,1.3,.55);add('M212 152L256 72V152','',1.4,1.4,.6);
  // trees + lamps
  add('M72 383V356M72 356a12 12 0 1 1 0.1 0','',1,1.4,.6);add('M348 383V356M348 356a12 12 0 1 1 0.1 0','',1,1.45,.6);
  add('M144 383V368M141 368h6','t',.8,1.6,.3);add('M276 383V368M273 368h6','t',.8,1.62,.3);
  document.getElementById('iLines').innerHTML=L.map(o=>`<path d="${o.d}" class="${o.cls}" pathLength="1" style="stroke-width:${o.w};--t:${o.t}s;--d:${o.dur}s"/>`).join('');
  document.getElementById('iSvg').setAttribute('viewBox','30 60 360 330');
})();
function endIntro(){if(intro.classList.contains('gone'))return;intro.classList.add('gone');document.body.classList.remove('menu-open');setSlide(0);IP.run=false;}
/* v18 particles: tower + word -> whole screen -> ONYX mark -> zoom */
const IP={D0:1.0,SL:.75,run:false,t0:0,P:[],W:0,H:0,dpr:1,ready:false,mark:null,box:null};
const eOC=k=>1-Math.pow(1-k,3),eIO=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,cl=(k)=>k<0?0:k>1?1:k;
function introPrep(){
  const cv=$('#iCv'),W=innerWidth,H=innerHeight,dpr=Math.min(devicePixelRatio||1,2);IP.W=W;IP.H=H;IP.dpr=dpr;cv.width=W*dpr;cv.height=H*dpr;
  // source points: the tower lines and the ONYX letters, in screen space
  const src=[];$$('#iLines path').forEach(p=>{const L=p.getTotalLength(),m=p.getScreenCTM();if(!m)return;const st=Math.max(1.6,L/60);
    for(let d=0;d<=L;d+=st){const q=p.getPointAtLength(d);src.push([m.a*q.x+m.c*q.y+m.e,m.b*q.x+m.d*q.y+m.f]);}});
  const wr=$('.i-word').getBoundingClientRect(),fs=parseFloat(getComputedStyle($('.i-word')).fontSize);
  const oc=document.createElement('canvas');oc.width=Math.ceil(wr.width)+20;oc.height=Math.ceil(wr.height)+20;const ox=oc.getContext('2d');
  ox.fillStyle='#fff';ox.font=`600 ${fs}px Archivo, sans-serif`;ox.textBaseline='middle';ox.textAlign='center';
  $$('.i-word span').forEach(sp=>{const r=sp.getBoundingClientRect();ox.fillText(sp.textContent,r.left-wr.left+r.width/2+10,wr.height/2+10);});
  const od=ox.getImageData(0,0,oc.width,oc.height).data;for(let y=0;y<oc.height;y+=3)for(let x=0;x<oc.width;x+=3)if(od[(y*oc.width+x)*4+3]>140)src.push([wr.left-10+x,wr.top-10+y]);
  // target points: the logo mark
  const S=Math.round(Math.min(W*.62,H*.46,440)),mx=(W-S)/2,my=(H-S)/2-H*.03;IP.box={x:mx,y:my,s:S};
  const mk=$('#iMark');if(!mk.children.length){let h='';for(let i=7;i>=1;i--)h+=`<img class="bk" src="/v7/onyx-mark-white.png" alt="" style="transform:translateZ(${-i*1.6}px)">`;mk.innerHTML=h+'<img src="/v7/onyx-mark-white.png" alt="">';}Object.assign(mk.style,{left:mx+'px',top:my+'px',width:S+'px',height:S+'px'});
  const cap=$('#iCap');cap.style.top=(my+S+18)+'px';
  const lc=document.createElement('canvas');lc.width=lc.height=S;const lx=lc.getContext('2d');lx.drawImage(IP.img,0,0,S,S);const ld=lx.getImageData(0,0,S,S).data;
  const N=W<700?1500:2600;const tg=[];const g=Math.max(2,Math.round(S/95));for(let y=0;y<S;y+=g)for(let x=0;x<S;x+=g)if(ld[(y*S+x)*4+3]>150)tg.push([mx+x,my+y]);
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let i=tg.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[tg[i],tg[j]]=[tg[j],tg[i]];}
  const n=Math.min(N,tg.length);IP.P=[];
  for(let i=0;i<n;i++){const s0=src.length?src[Math.floor(rnd()*src.length)]:[W/2,H/2];
    IP.P.push({sx:s0[0]+(rnd()-.5)*3,sy:s0[1]+(rnd()-.5)*3,fx:-W*.05+rnd()*W*1.1,fy:-H*.05+rnd()*H*1.1,tx:tg[i][0]+(rnd()-.5)*g*.6,ty:tg[i][1]+(rnd()-.5)*g*.6,
      st:rnd(),ph:rnd()*6.28,r:1+rnd()*1.4,m:rnd()<.22});}
  // ambient dust that fills the screen and fades out
  IP.D=[];for(let i=0;i<(W<700?160:320);i++)IP.D.push({x:rnd()*W,y:rnd()*H,r:.4+rnd()*1.1,ph:rnd()*6.28,v:.2+rnd()*.6});
  IP.ready=true;}
function introAt(tt){ // draws the particle part of the intro for time t (seconds)
  if(!IP.ready)return;const t=tt-IP.D0;const cv=$('#iCv'),c=cv.getContext('2d'),{W,H,dpr}=IP;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
  const fx=$('#iFx'),mk=$('#iMark'),cap=$('#iCap');
  if(t<2.95){cv.style.opacity=0;mk.style.opacity=0;cap.style.opacity=0;fx.style.transform='';intro.style.backgroundColor='';return;}
  cv.style.opacity=1;
  const dust=cl((t-3.1)/.8)*(1-cl((t-5.6)/.8));
  if(dust>0)for(const d of IP.D){const a=dust*(.25+.35*Math.sin(t*2+d.ph)**2);c.fillStyle=`rgba(143,210,202,${a})`;c.fillRect(d.x+Math.sin(t*d.v+d.ph)*14,d.y-t*8*d.v,d.r*1.4,d.r*1.4);}
  const fade=1-cl((t-6.05)/.45);
  for(const p of IP.P){let x,y;
    const kA=eOC(cl((t-3.0-p.st*.35)/1.15));
    const wx=Math.sin(t*.9+p.ph)*16,wy=Math.cos(t*.7+p.ph)*12;
    const ax=p.sx+(p.fx-p.sx)*kA+wx*kA,ay=p.sy+(p.fy-p.sy)*kA+wy*kA;
    const kB=eIO(cl((t-4.35-p.st*.55)/1.05));
    x=ax+(p.tx-ax)*kB;y=ay+(p.ty-ay)*kB;
    const tw=.55+.45*Math.sin(t*5+p.ph);const a=(kB>.98?.9:.55+.35*tw)*fade;if(a<=0)continue;
    c.fillStyle=p.m?`rgba(143,210,202,${a})`:`rgba(240,248,247,${a})`;const r=p.r*(1+(1-kB)*kA*.6);c.fillRect(x-r/2,y-r/2,r,r);}
  // crisp mark takes over, caption, then zoom through the ring
  mk.style.opacity=cl((t-5.55)/.55);
  const rk=eIO(cl((t-6.0)/1.25));mk.style.transform=`perspective(1100px) rotateX(${Math.sin(rk*Math.PI)*14}deg) rotateY(${rk*360}deg) scale(${1+Math.sin(rk*Math.PI)*.08})`;
  cap.style.opacity=cl((t-7.05)/.3)*(1-cl((t-7.6)/.2));
  const z=eIO(cl((t-7.45)/1.05)),b=IP.box,ox=b.x+b.s*.79,oy=b.y+b.s*.38;
  fx.style.transformOrigin=`${ox}px ${oy}px`;fx.style.transform=z>0?`scale(${1+z*z*26})`:'';
  intro.style.backgroundColor=z>0?`rgba(15,46,52,${1-cl((t-7.75)/.6)})`:'';
}
function introLoop(){if(!IP.run)return;const t=(performance.now()-IP.t0)/1000;introAt(t);if(t<8.9)requestAnimationFrame(introLoop);}
window.introSeek=t=>{IP.run=false;document.getAnimations().forEach(a=>{const el=a.effect&&a.effect.target;if(el&&el.closest&&el.closest('#intro')){a.pause();a.currentTime=t*1000;}});
  $('#iPct').textContent=Math.round(100*(1-Math.pow(1-Math.min(1,t/4.2),2)))+'%';introAt(t);};
IP.img=new Image();IP.img.src='/v7/onyx-mark-white.png';
const capMode=new URLSearchParams(location.search).has('cap');
if(new URLSearchParams(location.search).has('nointro')||(!capMode&&sessionStorage.getItem('onyxIntro'))){intro.classList.add('gone');}
else{document.body.classList.add('menu-open');
  const go=()=>{introPrep();intro.classList.add('play');IP.t0=performance.now();document.getAnimations().forEach(a=>{const el=a.effect&&a.effect.target;if(el&&el.closest&&el.closest('#intro'))a.playbackRate=IP.SL;});
    if(capMode){window.introSeek(0);window.__introReady=true;return;}
    IP.run=true;requestAnimationFrame(introLoop);
    (function pc(){const k=Math.min(1,(performance.now()-IP.t0)/4200);$('#iPct').textContent=Math.round(100*(1-Math.pow(1-k,2)))+'%';if(k<1)requestAnimationFrame(pc);})();
    setTimeout(endIntro,8850);try{sessionStorage.setItem('onyxIntro','1')}catch(e){}};
  Promise.all([IP.img.decode().catch(()=>{}),document.fonts.ready]).then(()=>requestAnimationFrame(go));}
$('#introSkip').onclick=endIntro;

/* live 3D model (lazy) */
const VIEWS=[[[20,4.5,26],[0,3,0],'/v7/hsA-sm.jpg'],[[-24,4,16],[0,3,0],'/v7/hsB-sm.jpg'],[[18,3.5,-22],[0,3,0],'/v7/hsC-sm.jpg'],[[-20,3.5,-20],[0,3,0],'/v7/hsD-sm.jpg'],[[30,32,30],[0,0,0],null]];
var M3=null,m3Loading=false;const m3el=$('#m3d'),fin=$('#final');
async function loadModel(){if(M3||m3Loading)return;m3Loading=true;
  const fail=()=>{if(m3el.classList.contains('live'))return;$('#m3dLoad').classList.add('off');m3el.classList.add('poster-only');};
  const guard=setTimeout(fail,25000);   /* slow or blocked: keep the poster, never leave the loader spinning */
  try{const t=document.createElement('canvas');if(!(t.getContext('webgl2')||t.getContext('webgl')))throw new Error('no WebGL');
    const mod=await import('/v7/model3d.min.js');M3=mod.initModel(m3el,{base:'/v7/',mobile:innerWidth<700,reduce,
      onReady(){clearTimeout(guard);m3el.classList.add('live');$('#m3dLoad').classList.add('off');},onError(){clearTimeout(guard);fail();},onInteract(){fin.classList.remove('on')}});M3.start();}
  catch(e){clearTimeout(guard);fail();}}
/* load the 3D only once the section is mostly on screen, so its start-up work never stalls the reveals above it */
const m3io=new IntersectionObserver(es=>es.forEach(e=>{if(e.intersectionRatio>=.45){loadModel();M3&&M3.start();}else if(!e.isIntersecting){M3&&M3.stop();}}),{threshold:[0,.45]});m3io.observe($('#model'));
$$('#views button').forEach(b=>b.onclick=()=>{if(!M3)return;$$('#views button').forEach(x=>x.classList.toggle('on',x===b));const v=VIEWS[+b.dataset.v];
  fin.classList.remove('on');M3.flyTo(v[0],v[1],1200,()=>{if(v[2]){$('#finalImg').src=v[2];fin.classList.add('on');}});});
$('#tod').oninput=e=>M3&&M3.setTime(e.target.value/100);

/* Tommy site explorer */
const TM=[['/v7/tmA.jpg','Main house','Stone and white render front with lit entrance'],['/v7/tmB.jpg','Rear terrace','Paved terrace, outdoor dining and garden room'],
  ['/v7/tmE.jpg','Stone house','Stone gable, tall glazing and front lawn'],['/v7/tmD.jpg','Gated entrance','Curved stone wall and automatic gates'],['/v7/tmF.jpg','Street view','Both houses from the road']];
TM.forEach(t=>{const im=new Image();im.src=t[0];});   /* preload every view */
const hots=$$('.hot'),tmView=$('.tm-view'),tmMap=$('#tmMap');let tmi=0,tmAuto=true,tmFront=$('#tmImg');
const tmBack=tmFront.cloneNode();tmBack.removeAttribute('id');tmBack.classList.add('tm-next');tmView.insertBefore(tmBack,tmFront.nextSibling);
function showTm(i){if(i===tmi&&tmFront.src.endsWith(TM[i][0].slice(2)))return;tmi=i;hots.forEach((h,k)=>h.classList.toggle('on',k===i));const h=hots[i];
  tmMap.style.setProperty('--ox',h.style.left);tmMap.style.setProperty('--oy',h.style.top);tmMap.classList.add('zoom');
  const inc=tmFront===$('#tmImg')?tmBack:$('#tmImg'),out=inc===tmBack?$('#tmImg'):tmBack;
  inc.src=TM[i][0];const go=()=>{inc.classList.add('in');out.classList.remove('in');tmFront=inc;$('#tmCap').textContent=TM[i][1];$('#tmSub').textContent=TM[i][2];};
  inc.decode?inc.decode().then(go,go):go();}
$('#tmImg').classList.add('in');
hots.forEach((h,i)=>h.onclick=()=>{tmAuto=false;showTm(i)});
setInterval(()=>{if(tmAuto&&$('#tommy').classList.contains('seen'))showTm((tmi+1)%TM.length)},3800);
hots[0].classList.add('on');


/* WhatsApp safe area: fade the floating button whenever text or a control scrolls under it */
const waBtn=$('.wa');let waQ=false;
function waCheck(){waQ=false;const r=waBtn.getBoundingClientRect();if(!r.width)return;waBtn.style.pointerEvents='none';
  const pts=[[r.left+r.width/2,r.top+r.height/2],[r.left+4,r.top+4],[r.right-4,r.bottom-4],[r.left+4,r.bottom-4],[r.right-4,r.top+4]];let hit=false;
  for(const [x,y] of pts){for(const el of document.elementsFromPoint(x,y)){if(el===waBtn||waBtn.contains(el))continue;
    if(el.closest('button,a,input,select,textarea,label,p,h1,h2,h3,li,.quote,.final.on,.wcard,.tcard,.marquee,.cap,.hstats,.m3d-bar,.walk-ui')){hit=true;break;}
    if(el.classList.contains('sheet'))break;}if(hit)break;}
  waBtn.style.pointerEvents='';document.body.classList.toggle('wa-hide',hit);}
addEventListener('scroll',()=>{if(!waQ){waQ=true;requestAnimationFrame(waCheck);}},{passive:true});addEventListener('resize',waCheck);setInterval(waCheck,1200);waCheck();

/* v18 A-06 road: scroll moves the camera down a curving road; each step passes through a lit arch */
(function road(){
  const sec=$('#process'),cv=$('#rdCv'),c=cv.getContext('2d'),num=$('#rdNum'),lis=$$('#rdSteps li'),bars=$$('#rdBar button');
  const N=lis.length,SP=30,A0=24;let W=0,H=0,dpr=1,v=0,tv=0,cur=-1,on=false,raf=0,fixed=null;
  const dust=[];let sd=11;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;for(let i=0;i<120;i++)dust.push([rnd(),rnd()*.8,rnd()*6.28,.4+rnd()]);
  function size(){const r=cv.getBoundingClientRect();W=r.width;H=r.height;dpr=Math.min(devicePixelRatio||1,2);cv.width=W*dpr;cv.height=H*dpr;}
  const xc=w=>5.5*Math.sin(w*.055)+2.2*Math.sin(w*.021+1.3);
  function target(){const r=sec.getBoundingClientRect(),span=r.height-innerHeight;return Math.max(0,Math.min(1,-r.top/span))*(N-1);}
  function draw(time){
    const mob=W<760,cx=mob?W*.5:W*.62,yh=H*(mob?.5:.44),f=H*(mob?.6:.9),ch=2.1,cam=v*SP,camX=xc(cam+3)*.3+xc(cam+A0)*.7;
    const P=(x,y,z)=>[cx+(x-camX)*f/z,yh+(ch-y)*f/z];
    c.setTransform(dpr,0,0,dpr,0,0);
    const bg=c.createRadialGradient(cx,yh,0,cx,yh,Math.max(W,H)*.8);bg.addColorStop(0,'#1a4a52');bg.addColorStop(.35,'#103239');bg.addColorStop(1,'#081d21');
    c.fillStyle=bg;c.fillRect(0,0,W,H);
    // dust in the sky
    for(const d of dust){const a=.12+.22*Math.sin(time*1.3+d[2])**2;c.fillStyle=`rgba(143,210,202,${a})`;c.fillRect(d[0]*W,d[1]*yh*1.1,d[3],d[3]);}
    // horizon haze
    const hz=c.createLinearGradient(0,yh-60,0,yh+40);hz.addColorStop(0,'rgba(143,210,202,0)');hz.addColorStop(.6,'rgba(143,210,202,.10)');hz.addColorStop(1,'rgba(143,210,202,0)');c.fillStyle=hz;c.fillRect(0,yh-60,W,100);
    const fog=z=>Math.exp(-z/85);
    // site-plan grid on the ground
    c.lineWidth=1;const g0=Math.ceil(cam/6)*6;
    for(let w=g0;w<cam+150;w+=6){const z=w-cam;if(z<1.3)continue;const a=.07*fog(z);const [x1,y]=P(xc(w)-70,0,z),[x2]=P(xc(w)+70,0,z);c.strokeStyle=`rgba(143,210,202,${a})`;c.beginPath();c.moveTo(x1,y);c.lineTo(x2,y);c.stroke();}
    // road surface + glowing edges
    const L=[],R=[];for(let z=1.25;z<160;z*=1.045){const w=cam+z,x=xc(w);L.push([P(x-3.2,0,z),z]);R.push([P(x+3.2,0,z),z]);}
    c.beginPath();L.forEach(([p],i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));for(let i=R.length-1;i>=0;i--)c.lineTo(R[i][0][0],R[i][0][1]);c.closePath();
    const rg=c.createLinearGradient(0,H,0,yh);rg.addColorStop(0,'rgba(22,62,69,.95)');rg.addColorStop(1,'rgba(22,62,69,.15)');c.fillStyle=rg;c.fill();
    for(const E of [L,R]){for(let i=1;i<E.length;i++){const [a,z]=E[i-1],[b]=E[i];const al=.85*fog(z);c.strokeStyle=`rgba(143,210,202,${al})`;c.lineWidth=Math.max(.6,3.2/z*4);c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();}}
    // centre dashes, moving with the camera
    for(let w=Math.floor(cam/4)*4;w<cam+120;w+=4){const z1=w-cam,z2=z1+1.8;if(z2<1.3)continue;const za=Math.max(z1,1.3);const p1=P(xc(w),0,za),p2=P(xc(w+1.8),0,z2);
      c.strokeStyle=`rgba(255,226,170,${.8*fog(za)})`;c.lineWidth=Math.max(.6,2/za*5);c.beginPath();c.moveTo(p1[0],p1[1]);c.lineTo(p2[0],p2[1]);c.stroke();}
    // arches, far to near; the one for the current step is lit
    const k=Math.round(v);let numPos=null;
    for(let i=N-1;i>=0;i--){const z=i*SP+A0-cam;if(z<1.6||z>170)continue;const x=xc(i*SP+A0),hw=3.9,hh=6.2,rr=hw;
      const near=1-Math.min(1,Math.abs(v-i)*1.6),al=Math.min(1,fog(z)*1.6)*Math.min(1,Math.max(0,(z-3)/9));
      const pl=P(x-hw,0,z),pr=P(x+hw,0,z),pt=P(x,hh,z),s=f/z,rad=rr*s;
      // warm light inside the doorway
      if(near>0){const gy=(pl[1]+pt[1])/2,gl=c.createRadialGradient(pt[0],gy,0,pt[0],gy,rad*2.4);gl.addColorStop(0,`rgba(255,214,150,${.55*near*al})`);gl.addColorStop(.45,`rgba(255,201,120,${.18*near*al})`);gl.addColorStop(1,'rgba(255,201,120,0)');
        c.fillStyle=gl;c.fillRect(pt[0]-rad*2.6,pt[1]-rad*2.4,rad*5.2,(pl[1]-pt[1])+rad*4);
        const pool=c.createRadialGradient(pt[0],pl[1],0,pt[0],pl[1],rad*1.8);pool.addColorStop(0,`rgba(255,214,150,${.28*near*al})`);pool.addColorStop(1,'rgba(255,214,150,0)');c.fillStyle=pool;c.fillRect(pt[0]-rad*2,pl[1]-rad*.5,rad*4,rad);}
      c.save();c.shadowColor='rgba(143,210,202,.9)';c.shadowBlur=Math.min(40,8+s*.6);
      c.strokeStyle=`rgba(${near>0?'220,245,241':'143,210,202'},${al*(.5+.5*near)})`;c.lineWidth=Math.max(1,.32*s);
      c.beginPath();c.moveTo(pl[0],pl[1]);c.lineTo(pl[0],pt[1]);c.arc(pt[0],pt[1],(pr[0]-pl[0])/2,Math.PI,0);c.lineTo(pr[0],pl[1]);c.stroke();
      // second, thinner frame line (architrave)
      c.lineWidth=Math.max(.6,.1*s);c.globalAlpha=.6;const o=.7*s;c.beginPath();c.moveTo(pl[0]-o,pl[1]);c.lineTo(pl[0]-o,pt[1]);c.arc(pt[0],pt[1],(pr[0]-pl[0])/2+o,Math.PI,0);c.lineTo(pr[0]+o,pl[1]);c.stroke();c.restore();
      if(i===k)numPos={x:pt[0],y:(pt[1]+pl[1])/2-rad*.2,s:rad,a:al};}
    if(mob){const sc=c.createLinearGradient(0,H*.56,0,H);sc.addColorStop(0,'rgba(8,29,33,0)');sc.addColorStop(.35,'rgba(8,29,33,.82)');sc.addColorStop(1,'rgba(8,29,33,.92)');c.fillStyle=sc;c.fillRect(0,H*.56,W,H*.44);}
    if(numPos){const d=Math.abs(v-k);num.style.opacity=Math.max(0,1-d*3.2)*numPos.a;num.style.transform=`translate(${numPos.x}px,${numPos.y}px) translate(-50%,-50%) scale(${Math.max(.2,numPos.s*1.5/120)})`;}
    else num.style.opacity=0;
    if(k!==cur){cur=k;num.textContent=k+1;lis.forEach((l,i)=>l.classList.toggle('on',i===k));}
    bars.forEach((b,i)=>b.firstChild.firstChild.style.setProperty('--f',Math.max(0,Math.min(1,v-i+1))));
  }
  function loop(t){raf=0;if(!on)return;tv=fixed!=null?fixed:target();v+=(tv-v)*(fixed!=null?1:.09);if(Math.abs(tv-v)<.0005)v=tv;draw(t/1000);raf=requestAnimationFrame(loop);}
  bars.forEach((b,i)=>b.onclick=()=>{const r=sec.getBoundingClientRect();scrollTo({top:scrollY+r.top+i*(r.height-innerHeight)/(N-1),behavior:'smooth'});});
  new IntersectionObserver(es=>es.forEach(e=>{on=e.isIntersecting;if(on){size();if(!raf)raf=requestAnimationFrame(loop);}}),{threshold:0}).observe(sec);
  addEventListener('resize',()=>{if(on)size();});
  window.__road={set(x){fixed=x;},free(){fixed=null;}};
})();

return ()=>{alive=false;cleanups.forEach(f=>{try{f()}catch(e){}});try{M3&&M3.stop&&M3.stop()}catch(e){}
  D.body.classList.remove('menu-open','wa-hide','at-hero','at-contact');};
}
