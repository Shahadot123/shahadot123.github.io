
let playing=null;
const sounds={},at={},mmss=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
function label(id,text,pc){
 document.querySelectorAll('[data-player]').forEach(n=>{if(n.dataset.player===id){n.dataset.label=text;n.style.setProperty('--p',(pc||0)+'%')}});
}
function show(id){const d=sounds[id].dur,t=at[id]||0;label(id,(playing&&playing.id===id?'⏸  ':'▶  ')+mmss(t)+' / '+mmss(d),t/d*100)}
function stopSound(){
 if(!playing)return;const p=playing;playing=null;cancelAnimationFrame(p.raf);
 try{p.src&&p.src.stop()}catch(e){}
 p.el&&p.el.pause();if(sounds[p.id])show(p.id);
}
function kind(u){const t=String.fromCharCode(...u.slice(0,12));return t.startsWith('#!AMR')?'AMR':t.slice(4,8)==='ftyp'?'M4A ('+t.slice(8,12).trim()+')':t.startsWith('ID3')?'MP3':t.startsWith('RIFF')?'WAV':t.startsWith('OggS')?'OGG':'unknown type'}
async function sound(id){
 if(sounds[id])return sounds[id];
 const b=id.startsWith('local:')?await getBlob(id):await fetch('/_blob/'+id).then(r=>r.ok?r.blob():null);
 if(!b)throw new Error('Not on this phone: add it again');
 const data=await b.arrayBuffer(),type=kind(new Uint8Array(data.slice(0,12)));
 try{const buf=await new Promise((ok,no)=>{const p=actx.decodeAudioData(data.slice(0),ok,no);p&&p.catch(no)});return sounds[id]={buf,dur:buf.duration}}catch(e){}
 // the phone's own player reads some files that the decoder can't
 const u=URL.createObjectURL(b),el=new Audio();
 await new Promise((ok,no)=>{el.onloadedmetadata=ok;el.onerror=()=>no(new Error('Can’t play this '+type+' file'));setTimeout(()=>no(new Error('Can’t play this '+type+' file')),5000);el.src=u});
 return sounds[id]={el,dur:isFinite(el.duration)?el.duration:1};
}
async function playSound(id){
 if(playing&&playing.id===id)return stopSound();
 stopSound();wake();
 const me=playing={id};label(id,'Loading…');
 try{
  const s=await sound(id);if(playing!==me)return;
  let from=at[id]||0;if(from>=s.dur-.2)from=0;
  if(s.buf){await actx.resume();if(playing!==me)return;const src=me.src=actx.createBufferSource();src.buffer=s.buf;src.connect(actx.destination);src.start(0,from)}
  else{me.el=s.el;s.el.currentTime=from;await s.el.play()}
  const t0=actx.currentTime-from;
  (function tick(){if(playing!==me)return;const t=me.el?me.el.currentTime:actx.currentTime-t0;at[id]=Math.min(s.dur,t);show(id);
   if(t>=s.dur||(me.el&&me.el.ended)){at[id]=0;stopSound()}else me.raf=requestAnimationFrame(tick)})();
 }catch(e){if(playing===me){playing=null;label(id,e.message)}}
}
let touch=null;
function askDelete(id){
 const box=el('div',''),card=el('div',''),yes=el('button','Delete'),no=el('button','Keep');box.id='ask';
 card.append(el('p','Do you want to delete this recording?'),yes,no);box.append(card);document.body.append(box);
 no.onclick=()=>box.remove();
 yes.onclick=()=>{box.remove();if(playing&&playing.id===id)stopSound();
  const a=[...$('text').querySelectorAll('audio')].find(n=>n.dataset.id===id),k=$('form').dataset.key;
  if(a){a.remove();$('form').oninput()}else if(entries[k]){entries[k]={...entries[k],audio:(entries[k].audio||[]).filter(x=>x!==id)};push(k);render()}
  dropMedia(id);};
}
document.addEventListener('pointerdown',e=>{
 const n=e.target.closest('[data-player]');if(!n||(!reading&&!isEnded()&&e.target.closest('.mv')))return;e.preventDefault();
 const id=n.dataset.player;touch={n,id,x:e.clientX,y:e.clientY,drag:false,done:false};
 touch.timer=setTimeout(()=>{touch.done=true;if(!reading&&!isEnded())askDelete(id)},3000);
 sound(id).catch(()=>{});
},true);
document.addEventListener('pointermove',e=>{
 if(!touch||touch.done)return;
 const dx=e.clientX-touch.x;
 if(!touch.drag){if(Math.abs(dx)<8)return;clearTimeout(touch.timer);touch.drag=true;touch.was=!!(playing&&playing.id===touch.id);stopSound()}
 const s=sounds[touch.id];if(!s)return;
 const r=touch.n.getBoundingClientRect();at[touch.id]=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*s.dur;show(touch.id);
});
const lift=e=>{
 if(!touch)return;const t=touch;touch=null;clearTimeout(t.timer);
 if(t.done)return;
 if(t.drag){if(t.was)playSound(t.id)}else if(e.type==='pointerup'&&Math.abs(e.clientY-t.y)<10)playSound(t.id);
};
document.addEventListener('pointerup',lift);document.addEventListener('pointercancel',lift);
document.addEventListener('keydown',e=>{const n=e.target.closest&&e.target.closest('[data-player]');if(n&&e.key==='Enter'){e.preventDefault();playSound(n.dataset.player)}});
function players(){
 document.querySelectorAll('#text [data-player],#media [data-player]').forEach(n=>{const a=n.previousElementSibling;if(!a||a.tagName!=='AUDIO'||a.dataset.id!==n.dataset.player){if(playing&&playing.id===n.dataset.player)stopSound();n.remove()}});
 document.querySelectorAll('#text audio,#media figure audio').forEach(a=>{
  if(a.closest('#media')&&!a.dataset.id){const i=[...$('media').querySelectorAll('audio')].indexOf(a);a.dataset.id=((entries[$('form').dataset.key]||{}).audio||[])[i]||''}
  a.removeAttribute('controls');
  const n=a.nextElementSibling;if(!a.dataset.id||(n&&n.dataset.player===a.dataset.id))return;
  const s=document.createElement('span');s.contentEditable='false';s.dataset.player=a.dataset.id;s.dataset.label='▶  Play recording';s.setAttribute('role','button');s.tabIndex=0;const mv=document.createElement('i');mv.className='mv';s.append(mv);a.after(s);
 });
}
const watch=new MutationObserver(players);
for(const id of['text','media'])watch.observe($(id),{childList:true,subtree:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSound()});
if(document.fonts)document.fonts.addEventListener('loadingdone',()=>{if(page>=0)relayout()});
players();

;

// main page buttons take the opposite of the diary colour
(()=>{
 const root=document.documentElement;
 const lum=c=>c[0]*.299+c[1]*.587+c[2]*.114;
 function paint(){
  const css=getComputedStyle(root);
  let h=(css.getPropertyValue('--cvc')||css.getPropertyValue('--accent')).trim().replace('#','');
  if(h.length===3)h=[...h].map(x=>x+x).join('');
  if(!/^[0-9a-f]{6}$/i.test(h))return;
  const c=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));
  let o=c.map(v=>255-v);
  if(Math.abs(lum(o)-lum(c))<80)o=lum(c)>128?[20,20,20]:[250,250,250];
  root.style.setProperty('--opp','rgb('+o.join(',')+')');
  root.style.setProperty('--opptext',lum(o)>140?'#141414':'#ffffff');
 }
 let last='';
 const check=()=>{const css=getComputedStyle(root),k=css.getPropertyValue('--cvc')+css.getPropertyValue('--accent');if(k!==last){last=k;paint()}};
 new MutationObserver(check).observe(root,{attributes:true,attributeFilter:['style','data-cv']});
 new MutationObserver(check).observe(document.head,{childList:true,subtree:true,characterData:true});
 check();
})();

;

// Add Diary sits on the menu page, under the three bars
(()=>{const b=document.getElementById('adddiary');b.textContent='📔+';b.title='Add Diary';b.setAttribute('aria-label','Add Diary');document.getElementById('burger').after(b)})();

;

// menu drop-downs open as a floating window
(()=>{
 const make=(t,x)=>{const e=document.createElement(t);if(x)e.textContent=x;return e};
 // borrow the real page's look for the preview
  function peek(id,name){
   const t=make('section'),v=make('div'),card=make('div'),x=make('button','✕');t.className='page';t.dataset.ps=id;t.style.visibility='hidden';
   document.getElementById('book').append(t);const c=getComputedStyle(t);v.id='peek';x.type='button';x.setAttribute('aria-label','Close preview');
   for(const k of['backgroundColor','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','color'])card.style[k]=c[k];
   const rule=c.getPropertyValue('--rule')||'rgba(120,100,70,.3)',ruled=['lined','wide','cornell','custom','faded'].includes(id)||id.startsWith('p-');
   const text=make('p','Dear diary, this is how your writing will look on this page.');
   if(ruled&&!['lined','wide','cornell'].includes(id))text.style.backgroundImage='repeating-linear-gradient(transparent 0 31px,'+rule+' 31px 32px)';
   t.remove();card.append(make('b',name),text,x);v.append(card);document.body.append(v);
   v.onclick=e=>{if(e.target===v||e.target===x)v.remove()};
  }
  // preview of the diary or writer's name in one style, on the current cover
  function peekName(sel,o){
   const v=make('div'),wrap=make('div'),card=make('div'),name=make('b'),x=make('button','✕'),t=sel.id==='tfx',c=getComputedStyle(document.getElementById('cover'));
   v.id='peek';x.type='button';x.setAttribute('aria-label','Close preview');
   card.className='cover npv';for(const k of['backgroundColor','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','color','fontFamily'])card.style[k]=c[k];
   name.id='pvname';name.textContent=t?document.getElementById('name').value.trim()||'My Diary':document.getElementById('owner').value.trim()||'Your name';
   name.style.fontSize=t?'2.4rem':'1.4rem';name.style.color=document.getElementById(t?'tcolor':'ocolor').value;
   card.append(name);wrap.className='nbox';wrap.append(make('b',o.textContent),card,x);v.append(wrap);document.body.append(v);
   nameFx('#pvname',o.value);
   v.onclick=e=>{e.stopPropagation();if(e.target===v||e.target===x)v.remove()};
  }
  function open(sel){
  const back=make('div'),box=make('div'),head=make('header'),x=make('button','✕');back.id='pickbox';x.type='button';x.setAttribute('aria-label','Close');
  const lab=sel.closest('label')||(sel.id&&document.querySelector('label[for='+sel.id+']'));
  const title=(lab&&[...lab.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim())||sel.getAttribute('aria-label')||{tfx:'Diary name style',nfx:'Writer’s name style'}[sel.id]||'Choose';
  box.setAttribute('role','dialog');box.setAttribute('aria-label',title);head.append(make('h2',title),x);box.append(head);back.append(box);
  const close=()=>{back.remove();sel.focus({preventScroll:true})};
  let group=null,grid=null,current,n=0;
  const paper=sel.id==='pstyle'||sel.id==='rstyle',named=sel.id==='tfx'||sel.id==='nfx',names=[];
  const KEYS=['backgroundColor','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','color'];
  const icon=o=>{const t=o.textContent,m=t.match(/\p{Extended_Pictographic}/u);if(m)return m[0];
   const map={none:'🚫',custom:'➕',plaster:'🩹',pin:'📌',clip:'📎',ribbon:'🎀',tape:'🩹',heart:'💗',star:'⭐',flower:'🌸'},k=Object.keys(map).find(k=>t.toLowerCase().includes(k));
   return k?map[k]:sel.closest('#sharebox')?'📔':sel.closest('.ditem')?'📁':'✨'};
  // every choice shows its preview with the name under it
  const preview=o=>{const v=make('span');v.className='pv';
   if(paper){const t=make('section');t.className='page pvprobe';t.dataset.ps=o.value;t.style.visibility='hidden';document.getElementById('book').append(t);const c=getComputedStyle(t);for(const k of KEYS)v.style[k]=c[k];t.remove();v.append(make('i','Aa'))}
   else if(named){const c=getComputedStyle(document.getElementById('cover'));v.className='pv cover npv';v.style.background='none';v.style.color=c.color;
    // show only the part of the cover where this name sits, not the whole diary shrunk down
    const face=document.getElementById('cover'),mine=face.querySelector(sel.id==='tfx'?'.ctitle':'.cowner'),F=face.getBoundingClientRect(),N=mine&&mine.getBoundingClientRect();
    let at=sel.id==='tfx'?.45:.58;if(F.height&&N&&N.height){const y=(N.top+N.height/2-F.top)/F.height;if(y>0&&y<1)at=y}
    const bg=make('span');bg.className='pvbg';for(const k of KEYS)if(k!=='color')bg.style[k]=c[k];
    bg.style.aspectRatio=(face.offsetWidth||360)+'/'+(face.offsetHeight||520);bg.style.transform='translateY('+(-at*100)+'%)';v.append(bg);
    const b=make('b',document.getElementById(sel.id==='tfx'?'name':'owner').value.trim()||(sel.id==='tfx'?'My Diary':'Your name'));b.id='pv-'+(n++);b.style.color=document.getElementById(sel.id==='tfx'?'tcolor':'ocolor').value;v.append(b);names.push([b.id,o.value])}
   else if(sel.id==='font'){v.textContent='Aa';v.style.fontFamily='"'+o.value+'",serif'}
   else if((sel.id==='pdeco'||sel.id==='adeco')&&o.value&&o.value!=='custom'){
    const item=make('span');item.className=sel.id==='pdeco'?'pvphoto':'pvaudio';if(sel.id==='adeco')item.textContent='▶ Play';
    if(o.value==='tape')for(const[c,r]of[['lt',-45],['rt',45],['lb',45],['rb',-45]]){const i=make('i');i.className='pvtape '+c;i.style.rotate=r+'deg';item.append(i)}
    else for(const c of sel.id==='pdeco'?['lt','rt','lb','rb']:['lt']){const i=make('i',o.value);i.className='pvmo '+c;item.append(i)}
    v.append(item)}
   else if(sel.closest('#sharebox')&&shelf.list.some(x=>x.id===o.value)){const d=shelf.list.find(x=>x.id===o.value),t=make('span');t.className='dthumb';t.style.cssText='width:58px;height:80px;margin:0 auto';paintMini(t,d,d.id===shelf.active);v.append(t)}
   else v.textContent=icon(o);
   return v};
  for(const o of sel.options){
   const g=o.parentNode.tagName==='OPTGROUP'?o.parentNode.label:null;if(!grid||g!==group){if(g)box.append(make('h3',g));grid=make('div');grid.className='pgrid';box.append(grid)}group=g;
   const b=make('button');b.type='button';b.className='opt'+(o.selected?' on':'');if(o.selected)current=b;
   b.append(preview(o),make('small',o.textContent));
   b.onclick=()=>{sel.dataset.prev=sel.value;sel.value=o.value;sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}));close()};
   grid.append(b);
   if(paper&&o.value==='faded'){
    const pal=make('div'),apply=b.onclick;pal.className='fadepal';pal.hidden=!o.selected;
    const use=c=>{document.getElementById('fadec').value=c;apply();look()};
    for(const c of['#f3d9d9','#f7e3c4','#f6efc2','#dcebd3','#d3e8ee','#d9ddf3','#e8d9f0','#f5d0c0','#e2d6c2','#c9d6c3','#5b4a6e','#2f4a5a']){const w=make('button');w.type='button';w.className='fsw';w.style.background=c;w.setAttribute('aria-label','Faded page colour '+c);w.onclick=()=>use(c);pal.append(w)}
    const own=make('input');own.type='color';own.className='fsw own';own.value=document.getElementById('fadec').value;own.setAttribute('aria-label','Choose your own colour');own.oninput=e=>e.stopPropagation();own.onchange=e=>{e.stopPropagation();use(own.value)};pal.append(own);
    b.onclick=()=>{pal.hidden=false;pal.scrollIntoView({block:'nearest',behavior:'smooth'})};grid.append(pal);
   }
  }
  x.onclick=close;back.onclick=e=>{e.stopPropagation();if(e.target===back)close()};
  const mag=make('button','🔍'),find=make('input'),none=make('p','Nothing found. Try another word.');mag.type='button';mag.setAttribute('aria-label','Search');find.type='search';find.className='pfind';find.placeholder='Search '+title.toLowerCase();find.hidden=none.hidden=true;
  const filter=()=>{const q=find.value.trim().toLowerCase();let any=false;box.querySelectorAll('.pgrid').forEach(gr=>{const h=gr.previousElementSibling.tagName==='H3'?gr.previousElementSibling:null,whole=h&&h.textContent.toLowerCase().includes(q);let k=0;gr.querySelectorAll('.opt').forEach(c=>{c.hidden=!(whole||c.textContent.toLowerCase().includes(q));if(!c.hidden)k++});gr.hidden=!k;if(h)h.hidden=!k;any=any||k>0});none.hidden=any};
  find.oninput=e=>{e.stopPropagation();filter()};find.onchange=e=>e.stopPropagation();mag.onclick=()=>{find.hidden=!find.hidden;if(find.hidden){find.value='';filter()}else find.focus()};
  x.before(mag);head.after(find,none);
  document.body.append(back);for(const[id,fx]of names)nameFx('#'+id,fx);if(current)current.scrollIntoView({block:'nearest'});
 }
 // same floating window for the share and category drop-downs, which are built later
  const late='#sharebox select,.ditem select';
  document.addEventListener('click',e=>{if(e.target.closest('#pickbox'))return;
   for(const s of document.querySelectorAll(late)){const r=s.getBoundingClientRect();
    if((e.target.contains(s)||e.target===s)&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom){e.preventDefault();e.stopPropagation();open(s);return}}},true);
  document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches(late)){e.preventDefault();open(e.target)}},true);
  for(const id of['tfx','nfx','font','pstyle','adeco','pdeco','rstyle']){
  const sel=document.getElementById(id);if(!sel)continue;
  sel.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(sel)}});
  (sel.closest('label')||sel.parentNode).addEventListener('click',e=>{
   const r=sel.getBoundingClientRect(),inside=e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
   if(inside||e.target.tagName==='LABEL'){e.preventDefault();open(sel)}
  });
 }
})();

;

// opening animation: specks of dust ride the edge of the diary as it appears
(()=>{
 const done=()=>document.body.classList.remove('opening'),cover=document.querySelector('#home .homecover');
 if(window.SHARE){if(window.sharedReady)return done();const l=document.createElement('div');l.id='hubload';l.setAttribute('role','status');l.innerHTML='<i></i>Opening diary…';document.body.append(l);return done()}
  if(!cover||matchMedia('(prefers-reduced-motion:reduce)').matches)return done();
 setTimeout(done,3200);
 const c=document.createElement('canvas'),x=c.getContext('2d'),d=Math.min(2,devicePixelRatio||1),bits=[];c.id='dust';
 c.width=innerWidth*d;c.height=innerHeight*d;document.body.append(c);x.scale(d,d);
 const t0=performance.now();let last=t0;
 const step=now=>{
  const t=(now-t0)/1000,dt=Math.min(.05,(now-last)/1000),p=(t-.2)/1.9,r=cover.getBoundingClientRect();last=now;x.clearRect(0,0,innerWidth,innerHeight);
  const front=2*p-.5;
  if(p>0&&front<1.15)for(let i=0;i<14;i++){
   const s=2*front,u=Math.max(0,s-1)+Math.random()*Math.max(0,Math.min(1,s)-Math.max(0,s-1)),v=s-u;
   if(v>=0&&v<=1)bits.push({x:r.left+u*r.width+(Math.random()-.3)*30,y:r.top+v*r.height+(Math.random()-.3)*30,vx:12+Math.random()*34,vy:10+Math.random()*30,life:1,size:.8+Math.random()*2.2,c:Math.random()<.5?'#c99a52':getComputedStyle(cover).backgroundColor});
  }
  for(let i=bits.length-1;i>=0;i--){const b=bits[i];b.life-=dt*1.4;if(b.life<=0){bits.splice(i,1);continue}b.x+=b.vx*dt;b.y+=b.vy*dt;x.globalAlpha=b.life;x.fillStyle=b.c;x.beginPath();x.arc(b.x,b.y,b.size,0,7);x.fill()}
  if(t<3&&!$h.hidden)requestAnimationFrame(step);else c.remove();
 };
 const $h=document.getElementById('home');requestAnimationFrame(step);
})();

;

// Photo Blur Animation: photos stay blurred until tapped, then the dust blows away
(()=>{
 const on=()=>document.documentElement.classList.toggle('pblur',!!prefs.pb);on();
 document.querySelector('[data-p="pb"]').addEventListener('change',()=>setTimeout(on));
 function blow(img){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const r=img.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),c=document.createElement('canvas'),W=r.width+160,H=r.height+80;
  c.width=W*d;c.height=H*d;c.style.cssText='position:fixed;pointer-events:none;z-index:25;left:'+(r.left-20)+'px;top:'+(r.top-60)+'px;width:'+W+'px;height:'+H+'px';document.body.append(c);
  const x=c.getContext('2d');x.scale(d,d);
  const P=Array.from({length:320},()=>{const px=Math.random()*r.width;return{x:20+px,y:60+Math.random()*r.height,wait:px/r.width*350,vx:60+Math.random()*130,vy:-50+Math.random()*60,s:1+Math.random()*2.5,c:['#c9b28f','#a89272','#e8dcc4'][Math.random()*3|0]}});
  let t0;
  requestAnimationFrame(function step(t){
   t0=t0||t;const ms=t-t0;x.clearRect(0,0,W,H);
   for(const p of P){const k=Math.max(0,(ms-p.wait)/800);if(k>=1)continue;x.globalAlpha=1-k;x.fillStyle=p.c;x.beginPath();x.arc(p.x+p.vx*k*k,p.y+p.vy*k+Math.sin(k*9+p.x)*4*k,p.s*(1-k*.5),0,7);x.fill()}
   if(ms<1200)requestAnimationFrame(step);else c.remove();
  });
 }
 addEventListener('click',e=>{
  const n=e.target;if(!prefs.pb||!n.matches||!n.matches('#book .write img[data-id],#book img[data-blur]')||n.classList.contains('clear'))return;
  e.preventDefault();e.stopPropagation();unblurred.add(n.dataset.id||n.dataset.blur);n.classList.add('clear');blow(n);
 },true);
})();

;

// Resize Diary: laptops and desktops only
(()=>{
 if(!window.isDesk)return;
 const root=document.documentElement,box=$('rsbox');let mode='';box.hidden=false;
 try{mode=localStorage.getItem('diary-resize')||''}catch(e){}
 const clamp=(v,a,z)=>Math.max(a,Math.min(z,v));
 function size_(){
  box.querySelectorAll('button').forEach(b=>{const on=b.dataset.rs===(mode||'pc');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  if(!mode){root.removeAttribute('data-rs');return}
  const h=innerHeight,w=innerWidth-24;
  const px=mode==='pc'?Math.min(1600,w):mode==='phone'?Math.min(w,clamp(h*.52,360,430)):Math.min(w,clamp(h*.85,480,900));
  root.style.setProperty('--rsw',Math.round(px)+'px');root.dataset.rs=mode;
 }
 function apply(){size_();requestAnimationFrame(()=>{fitScreen();size();if(page>=0&&!busy&&!g)render()})}
 box.onclick=e=>{const b=e.target.closest('button');if(!b)return;mode=b.dataset.rs;try{localStorage.setItem('diary-resize',mode)}catch(x){}apply()};
 addEventListener('resize',()=>{if(mode)apply()});
 if(mode)apply();else size_();
})();

