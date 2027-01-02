
const $=i=>document.getElementById(i);
let col=null,entries={},page=-1,marks={},ready=false,pendingCover=null,loadError='';
try{pendingCover=JSON.parse(localStorage.getItem('diary-pendingcover'))}catch(e){}
const F=['date','time','title','mood'],BLANKS=50;
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const clock=()=>new Date().toTimeString().slice(0,5);
let shelf={list:[{id:'',cat:'',name:''}],cats:[],active:''},dbase=null;
function useShelf(s){if(s&&s.list&&s.list.length){shelf=JSON.parse(JSON.stringify(s));shelf.cats=shelf.cats||[];if(!shelf.list.some(d=>d.id===shelf.active))shelf.active=shelf.list[0].id}}
try{useShelf(JSON.parse(localStorage.getItem('diary-shelf')))}catch(e){}
const pre=id=>id?'D'+id+'__':'',LK=(k,id=shelf.active)=>id?k+':'+id:k;
const wrap=id=>({doc:k=>dbase.doc(pre(id)+k)});
const local=()=>{try{return JSON.parse(localStorage.getItem(LK('diary')))||{}}catch(e){return {}}};
function keep(){try{localStorage.setItem(LK('diary'),JSON.stringify(entries));return true}catch(e){return false}}
const sorted=()=>Object.entries(entries).sort((a,b)=>a[1].date.localeCompare(b[1].date)||a[0].localeCompare(b[0]));
const total=()=>Math.max(BLANKS,...Object.values(entries).map(e=>(e.page||0)+BLANKS),...Object.keys(marks).map(p=>+p+1));
const key=()=>Object.keys(entries).find(k=>entries[k].page===page)||'p'+page;
function el(tag,text){const e=document.createElement(tag);e.textContent=text;return e}
let tool=null,assets=null;
const idb=(mode,fn)=>(mode==='readwrite'&&!SHARE&&setTimeout(()=>syncUp(),1500),SHARE)?Promise.resolve(fn({get:k=>SHARED[k],put(){},delete(){},getAllKeys:()=>[]})):new Promise((ok,no)=>{const o=indexedDB.open('diary-media',1);o.onupgradeneeded=()=>o.result.createObjectStore('m');o.onerror=no;
 o.onsuccess=()=>{const t=o.result.transaction('m',mode),r=fn(t.objectStore('m'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=no}});
function dropMedia(id){
 cloudDrop(id).catch(()=>{});
 if(id.startsWith('local:'))idb('readwrite',m=>m.delete(id)).catch(()=>{});else if(assets)assets.delete(id).catch(()=>{});
}
let redo=[],savedRange=null,recorder=null;
const unblurred=new Set();
const urls={},memo=(()=>{try{return JSON.parse(localStorage.getItem('diary-view'))||{}}catch(e){return {}}})();
memo.t=memo.t||{};memo.s=memo.s||{};memo.d=memo.d||{};
const remember=()=>{try{localStorage.setItem('diary-view',JSON.stringify(memo))}catch(e){}};
function warm(id){const src=urls[id];if(src&&!id.includes('audio')){const i=new Image();i.src=src;i.decode&&i.decode().catch(()=>{})}}
function load(id){
 if(urls[id])return Promise.resolve(urls[id]);
 if(!id.startsWith('local:'))return Promise.resolve(urls[id]='/_blob/'+id);
 return getBlob(id).then(async b=>{if(b&&b.size<2e7&&!/^(image|audio\/wav)/.test(b.type)){try{b=await toWav(b);await idb('readwrite',m=>m.put(b,id))}catch(e){}}return b}).then(b=>b?(urls[id]=urls[id]||URL.createObjectURL(b)):null);
}
function setSrc(n,id){
 if(!/^[\w:.-]+$/.test(id))return;
 if(urls[id]||!id.startsWith('local:'))n.src=urls[id]=urls[id]||'/_blob/'+id;
 else load(id).then(u=>{if(u)n.src=u;else n.title='Saved on another device'}).catch(()=>{});
}
function hydrate(){$('text').querySelectorAll('[data-id]').forEach(n=>{n.contentEditable='false';if(n.tagName==='AUDIO')n.controls=true;if(n.tagName==='IMG')n.classList.toggle('clear',unblurred.has(n.dataset.id));if(n.tagName==='IMG'&&memo.s[n.dataset.id])n.style.height=memo.s[n.dataset.id];if(!n.getAttribute('src'))setSrc(n,n.dataset.id)})}
function fit(n){
 const own=+n.dataset.w,box=own?n.closest('#text')||n.parentElement:n.closest('#text,figure')||n.parentElement;if(!n.naturalWidth||!box||!box.clientWidth)return;
 const w=own?box.clientWidth*own/100:Math.min(n.naturalWidth,box.clientWidth*.8),h=w*n.naturalHeight/n.naturalWidth+8;
 if(own){n.style.width=Math.round(w)+'px';n.style.maxWidth='100%'}
 const px=Math.max(2,Math.min(own?24:12,(own?Math.round:Math.floor)(h/G())))*G()+'px';
 if(n.style.height!==px)n.style.height=px;
 if(n.dataset.id&&memo.s[n.dataset.id]!==px){memo.s[n.dataset.id]=px;remember()}
}
const fitAll=()=>$('text').querySelectorAll('img').forEach(fit);
$('text').addEventListener('load',e=>{if(e.target.tagName==='IMG')fit(e.target)},true);
if(window.ResizeObserver)new ResizeObserver(()=>requestAnimationFrame(fitAll)).observe($('text'));
function showBody(v){
 const t=$('text');
 if(v.html&&window.DOMPurify)t.innerHTML=DOMPurify.sanitize(v.text,{ALLOWED_TAGS:['b','strong','i','em','u','h1','h2','p','div','br','img','audio','font','span'],ALLOWED_ATTR:['data-id','alt','color','size','align','style']});
 else t.textContent=v.html?new DOMParser().parseFromString(v.text,'text/html').body.textContent:v.text;
 hydrate();redo=[];hist=[];sel=null;savedRange=null;fitText();t.style.minHeight=(v.lines||8)*G()+'px';
 const M=$('media');M.textContent='';
 for(const[field,tag]of[['photos','img'],['audio','audio']])for(const id of v[field]||[]){
  const fig=el('figure',''),n=document.createElement(tag),x=el('button','✕');
  if(tag==='audio'){n.controls=true}else{n.alt='Photo';n.dataset.blur=id;n.classList.toggle('clear',unblurred.has(id));n.onclick=()=>openPhoto(n,false)}
  if(tag==='img'){const d=memo.d[id];if(d){n.width=d[0];n.height=d[1];n.style.height='auto'}
   n.onload=()=>{memo.d[id]=[n.naturalWidth,n.naturalHeight];remember()}}
  if(urls[id]||!id.startsWith('local:'))n.src=urls[id]=urls[id]||'/_blob/'+id;
  else load(id).then(u=>{if(u)n.src=u;else fig.prepend(el('small','Saved on another device'))}).catch(()=>{});
  x.setAttribute('aria-label','Remove '+(tag==='img'?'photo':'audio'));
  x.onclick=()=>{if(x.textContent==='✕'){x.textContent='Remove?';return}
   const k=$('form').dataset.key;entries[k]={...entries[k],[field]:entries[k][field].filter(i=>i!==id)};push(k);dropMedia(id);render()};
  fig.append(n,x);M.append(fig);
 }
 drawInk(v.ink);
 align();
}
const strokes=()=>{try{return JSON.parse((entries[$('form').dataset.key]||{}).ink||'[]')}catch(e){return[]}};
function path(st){
 const p=document.createElementNS('http://www.w3.org/2000/svg','polyline');
 for(const[a,b]of Object.entries({points:st[3],stroke:st[0],'stroke-width':st[1],'stroke-opacity':st[2],fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}))p.setAttribute(a,b);
 return p;
}
function drawInk(j){const g=$('ink');g.textContent='';try{JSON.parse(j||'[]').forEach(st=>g.append(path(st)))}catch(e){}}
function ensure(k,p){return entries[k]||(entries[k]={page:p,date:today(),time:clock(),title:'',mood:'',text:'',html:true})}
function saveInk(list){const k=$('form').dataset.key;ensure(k,page).ink=JSON.stringify(list);$('del').hidden=false;push(k)}
let line=null,hist=[],sel=null;
const cur={text:{c:'',z:1},pen:{c:'#26395c',z:1},hl:{c:'#ffe600',z:1},rub:{c:'',z:1}};
const WIDTH={pen:9,hl:60,rub:50},LIMIT={pen:[2,60],hl:[15,180],rub:[10,150]};
let fsize=18;
for(let n=10;n<=72;n++){const b=document.createElement('button');b.textContent=n;b.style.flex='none';b.classList.toggle('on',n===fsize);b.onclick=()=>setSize(n);$('sizes').append(b)}
function setSize(n){
 if(!ready||reading||page<0)return;
 fsize=n;[...$('sizes').children].forEach(b=>b.classList.toggle('on',+b.textContent===n));
 const t=$('text'),q=getSelection();
 let r=q.rangeCount&&t.contains(q.anchorNode)?q.getRangeAt(0):sel&&t.contains(sel.startContainer)?sel:null;
 t.focus({preventScroll:true});
 if(!r){r=document.createRange();r.selectNodeContents(t);r.collapse(false)}
 let e=r.startContainer.nodeType===3?r.startContainer.parentElement:r.startContainer;
 if(!(r.collapsed&&e!==t&&e.style.fontSize&&e.textContent==='\u200b')){
  e=document.createElement('span');
  if(r.collapsed){e.textContent='\u200b';r.insertNode(e)}
  else{e.append(r.extractContents());e.querySelectorAll('[style],font[size]').forEach(c=>{c.style.fontSize=c.style.lineHeight='';c.removeAttribute('size')});r.insertNode(e)}
 }
 const collapsed=e.textContent==='\u200b';
 e.style.fontSize=n+'px';e.style.lineHeight='';
 const nr=document.createRange();nr.selectNodeContents(e);if(collapsed)nr.collapse(false);
 q.removeAllRanges();q.addRange(nr);sel=nr.cloneRange();
 $('form').oninput();
}
let desc=6;
const ruler=document.createElement('canvas').getContext('2d');
function fitText(){
 const t=$('text');
 for(const n of t.querySelectorAll('font[size="7"]'))if(!n.style.fontSize)n.style.fontSize=fsize+'px';
 t.querySelectorAll('h1,h2,font[size],[style*="font-size"]').forEach(n=>{
  if(n.style.fontSize)n.style.lineHeight=/^(SPAN|FONT|B|I|U|EM|STRONG)$/.test(n.tagName)?'0':''});
 // the gap is only ever the default or the one the person chose, never guessed from the letters
 const c=getComputedStyle(t);ruler.font=c.fontStyle+' '+c.fontWeight+' '+c.fontSize+' '+c.fontFamily;
 desc=Math.ceil(ruler.measureText('ÄÉHbdfhklgjpqy()|कि').actualBoundingBoxDescent);
 eff=base();
 $('form').style.setProperty('--gap',eff+'px');
 align();
}
function align(){
 const t=$('text'),c=getComputedStyle(t),p=document.createElement('div'),i=document.createElement('i');
 p.style.cssText='position:absolute;visibility:hidden;left:0;top:0;line-height:'+G()+'px;font-family:'+c.fontFamily+';font-size:'+c.fontSize;
 i.style.cssText='display:inline-block;height:0;width:1px';p.append(i,'x');t.parentNode.append(p);
 const under=i.offsetTop+desc+3,g=G(),f=$('form').style;p.remove();
 const top=parseFloat(getComputedStyle($('form')).paddingTop)||16;f.setProperty('--head',(t.offsetTop+top)+'px');f.setProperty('--off',(t.offsetTop+top+under)%g+'px');f.setProperty('--woff',under%g+'px');f.setProperty('--poff',(under-g-.5)+'px');
}
function showPick(){const m=tool||'text',v=cur[m];$('for').textContent={text:'Text',pen:'Draw',hl:'Highlight',rub:'Rubber'}[m]+':';
 $('sizes').hidden=m!=='text';$('thick').hidden=$('thickv').hidden=m==='text';
 if(m!=='text'){const t=$('thick');t.min=LIMIT[m][0];t.max=LIMIT[m][1];t.value=WIDTH[m];$('thickv').textContent=WIDTH[m]}
 document.querySelectorAll('#tools .sw').forEach(b=>b.classList.toggle('on',b.dataset.k===v.c));$('swatches').hidden=m==='rub'}
document.addEventListener('selectionchange',()=>{const g=getSelection();if(g.rangeCount&&$('text').contains(g.anchorNode))sel=g.getRangeAt(0).cloneRange()});
function format(cmd,val){
 if(!ready||reading||page<0)return;
 if(!$('text').contains(getSelection().anchorNode)){$('text').focus();if(sel&&$('text').contains(sel.startContainer)){const g=getSelection();g.removeAllRanges();g.addRange(sel)}}
 document.execCommand('styleWithCSS',false,false);document.execCommand(cmd,false,val);$('form').oninput();
}
let onTitle=false;
$('title').addEventListener('focus',()=>onTitle=true);$('text').addEventListener('focus',()=>onTitle=false);
function growMood(){const t=$('mtext');if(!t.clientWidth)return;t.style.height=G()+'px';t.style.height=Math.max(1,Math.round(t.scrollHeight/G()))*G()+'px'}
$('mtext').addEventListener('input',()=>{growMood();align()});
$('title').addEventListener('input',()=>{growTitle();align()});
$('mtext').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('text').focus()}});
function titleLook(v){const t=$('title');t.classList.toggle('t1',v.ts==='h1');t.classList.toggle('t2',v.ts==='h2');t.style.color=v.tc||''}
function styleTitle(change){
 if(!ready||reading||page<0||isEnded())return;
 const k=$('form').dataset.key;entries[k]={...ensure(k,page),...change};titleLook(entries[k]);growTitle();align();$('del').hidden=false;push(k);
}
function colour(c){const m=tool||'text';if(m==='rub')return;cur[m].c=c;showPick();if(m==='text'&&onTitle)return styleTitle({tc:c});if(m==='text')format('foreColor',c)}
$('thick').oninput=e=>{e.stopPropagation();if(tool){WIDTH[tool]=+$('thick').value;$('thickv').textContent=WIDTH[tool]}};
function relayout(){
 const t=$('text'),v=entries[$('form').dataset.key]||{};
 fitText();t.style.minHeight=(v.lines||8)*G()+'px';fitAll();growTitle();growMood();
 align();
}
$('gap2').oninput=e=>{e.stopPropagation();$('gap').value=$('gap2').value;touched=true;look();relayout()};
$('gap2').onchange=()=>{if(ready)saveLook()};
function rub(e){
 const [x,y]=pt(e).split(',').map(Number),r=WIDTH.rub,[px,py]=line.last||[x,y],dx=x-px,dy=y-py,hit=(a,b)=>{const k=Math.max(0,Math.min(1,((a-px)*dx+(b-py)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(a-px-k*dx,b-py-k*dy)<r},out=[];let changed=false;line.last=[x,y];
 for(const st of line.list){
  const P=st[3].split(' ').map(q=>q.split(',').map(Number)),D=[P[0]];
  for(let i=1;i<P.length;i++){const[a,b]=P[i-1],[c,d]=P[i],n=Math.max(1,Math.ceil(Math.hypot(c-a,d-b)/(r/2)));for(let j=1;j<=n;j++)D.push([Math.round(a+(c-a)*j/n),Math.round(b+(d-b)*j/n)])}
  if(!D.some(q=>hit(...q))){out.push(st);continue}
  changed=true;let run=[];
  for(const q of [...D,null]){if(q&&!hit(...q))run.push(q.join(','));else{if(run.length>1)out.push([st[0],st[1],st[2],run.join(' ')]);run=[]}}
 }
 if(changed){line.list=out;line.changed=true;drawInk(JSON.stringify(out))}
}
const pt=e=>{const r=$('ink').getBoundingClientRect(),f=1000/r.width;return Math.round((e.clientX-r.left)*f)+','+Math.round((e.clientY-r.top)*f)};
$('form').onpointerdown=e=>{
 if(!tool||!ready||!e.isPrimary||e.target.closest('button'))return;e.preventDefault();$('form').setPointerCapture(e.pointerId);
 if(tool==='rub'){line={rub:true,list:strokes()};rub(e);return}
 const p=pt(e),st=[cur[tool].c,WIDTH[tool],tool==='pen'?1:.4,p+' '+p];
 line={st,node:path(st)};$('ink').append(line.node);
};
$('form').onpointermove=e=>{if(!line)return;if(line.rub)return rub(e);line.st[3]+=' '+pt(e);line.node.setAttribute('points',line.st[3])};
$('form').onpointerup=$('form').onpointercancel=()=>{if(!line)return;const l=line;line=null;if(l.rub&&!l.changed)return;
 hist.push(strokes());redo=[];saveInk(l.rub?l.list:[...strokes(),l.st])};
function step(back){
 if(!ready||page<0)return;
 if(!tool){$('text').focus();document.execCommand(back?'undo':'redo');hydrate();$('form').oninput();return}
 const now=strokes();let next;
 if(back){next=hist.length?hist.pop():now.length?now.slice(0,-1):null;if(next)redo.push(now)}
 else{next=redo.pop();if(next)hist.push(now)}
 if(next){saveInk(next);drawInk(JSON.stringify(next))}
}
$('undo').onclick=()=>step(true);$('redo').onclick=()=>step(false);
function pick(t){tool=tool===t?null:t;document.body.classList.toggle('drawing',!!tool);$('pen').classList.toggle('on',tool==='pen');$('hl').classList.toggle('on',tool==='hl');$('rub').classList.toggle('on',tool==='rub');showPick();if(tool)document.activeElement.blur()}
$('rub').onclick=()=>pick('rub');$('pen').onclick=()=>pick('pen');$('hl').onclick=()=>pick('hl');
function showTools(on){$('tools').hidden=!on;document.body.classList.toggle('tooling',on);if(!on&&tool)pick(tool)}
$('stylebtn').onclick=()=>showTools($('tools').hidden);
$('toolsx').onclick=()=>showTools(false);
$('tools').onpointerdown=e=>{if(e.target.closest('button'))e.preventDefault()};
document.querySelectorAll('#tools [data-c]').forEach(b=>b.onclick=()=>{
 if(onTitle){if(b.dataset.c==='formatBlock')styleTitle({ts:b.dataset.v==='div'?'':b.dataset.v});else if(b.dataset.c==='removeFormat')styleTitle({ts:'',tc:''});return}
 if(!ready||!$('text').contains(getSelection().anchorNode))$('text').focus();
 document.execCommand(b.dataset.c,false,b.dataset.v);
 if(b.dataset.c==='removeFormat')document.execCommand('formatBlock',false,'div');
 $('form').oninput();
});
$('text').onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))};
async function shrink(file){
 const im=await createImageBitmap(file,file.size>15e5?{resizeWidth:1200,resizeQuality:'medium'}:{}),f=Math.min(1,1200/Math.max(im.width,im.height)),c=document.createElement('canvas');
 c.width=im.width*f;c.height=im.height*f;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
 return new Promise(ok=>c.toBlob(ok,'image/jpeg',.82));
}
document.addEventListener('selectionchange',()=>{const q=getSelection();if(q.rangeCount&&$('text').contains(q.anchorNode))savedRange=q.getRangeAt(0).cloneRange()});
function caret(range){const q=getSelection();q.removeAllRanges();q.addRange(range)}
function endRange(){const r=document.createRange();r.selectNodeContents($('text'));r.collapse(false);return r}
async function store(blob,isPhoto,k,p,range){
 let id;
 if(isPhoto&&assets)id=(await assets.upload(blob)).id;
 else{id='local:'+Date.now();await idb('readwrite',m=>m.put(blob,id));if(isPhoto)urls[id]=URL.createObjectURL(blob)}
 if(isPhoto)unblurred.add(id);
 const html='<div>'+(isPhoto?'<img data-id="'+id+'" alt="Photo">':'<audio data-id="'+id+'"></audio>')+'</div><div><br></div>';
 if(page===p&&!busy&&!g){
  $('text').focus();caret(range&&$('text').contains(range.startContainer)?range:endRange());
  document.execCommand('insertHTML',false,html);hydrate();$('form').oninput();
 }else{const v=ensure(k,p);v.text=(v.html?v.text:el('div',v.text).innerHTML)+html;v.html=true;push(k)}
}
const MIME={mp3:'audio/mpeg',aac:'audio/aac',m4a:'audio/mp4',m4b:'audio/mp4',mp4:'audio/mp4',wav:'audio/wav',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',flac:'audio/flac',webm:'audio/webm',amr:'audio/amr','3gp':'audio/3gpp',caf:'audio/x-caf',aif:'audio/aiff',aiff:'audio/aiff',wma:'audio/x-ms-wma'};
const plays=b=>new Promise(ok=>{const a=new Audio(),u=URL.createObjectURL(b),end=v=>{clearTimeout(t);a.onerror=a.onloadedmetadata=null;URL.revokeObjectURL(u);ok(v)},t=setTimeout(()=>end(true),4000);a.onloadedmetadata=()=>end(true);a.onerror=()=>end(false);a.preload='metadata';a.src=u});
async function toWav(blob){
 const O=window.OfflineAudioContext||window.webkitOfflineAudioContext,buf=await blob.arrayBuffer();
 const d=await new Promise((ok,no)=>{const p=new O(1,1,22050).decodeAudioData(buf,ok,no);p&&p.catch(no)});
 const len=d.length*2,v=new DataView(new ArrayBuffer(44+len)),C=[...Array(d.numberOfChannels)].map((_,i)=>d.getChannelData(i));
 const w=(o,t)=>[...t].forEach((x,i)=>v.setUint8(o+i,x.charCodeAt(0)));
 w(0,'RIFF');v.setUint32(4,36+len,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,d.sampleRate,true);v.setUint32(28,d.sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,len,true);
 for(let i=0;i<d.length;i++){let x=0;for(const c of C)x+=c[i];v.setInt16(44+i*2,Math.max(-1,Math.min(1,x/C.length))*32767,true)}
 return new Blob([v],{type:'audio/wav'});
}
async function playable(file){
 const type=MIME[(file.name||'').split('.').pop().toLowerCase()]||file.type,b=new Blob([file],{type});
 if(b.size<2e7){try{return await toWav(b)}catch(e){}}
 if(await plays(b))return b;
 throw new Error('audio');
}
// a small notice that stays on screen while a picture is being prepared
function adding(on){let t=$('adding');if(!t){t=el('div','Adding photo…');t.id='adding';t.setAttribute('role','status');t.style.cssText='position:fixed;left:50%;top:45%;transform:translate(-50%,-50%);z-index:70;background:rgba(0,0,0,.8);color:#fff;padding:10px 18px;border-radius:20px;pointer-events:none';document.body.append(t)}t.hidden=!on}
async function attach(input,isPhoto){
 const file=input.files[0];input.value='';if(!file||!ready||page<0)return;
 const k=$('form').dataset.key,p=page,range=savedRange;let pic=file;
 if(isPhoto){try{pic=await cropPhoto(file)}catch(e){alertLine('Couldn’t open that photo. Try a different one.');return}if(!pic)return}
 say('Adding…');if(isPhoto)adding(true);
 try{await store(isPhoto?(pic.cut?pic:await shrink(pic)):await playable(file),isPhoto,k,p,range)}
 catch(e){alertLine(isPhoto?'Couldn’t add that photo. Try a smaller or different one.':'This phone can’t play that audio format. Convert it to MP3, AAC or M4A and add it again.')}
 adding(false);
}
new MutationObserver(()=>$('fsnum').textContent=$('num').textContent).observe($('num'),{childList:true,characterData:true,subtree:true});
function alertLine(t){say(t);scrollTo({top:0,behavior:'smooth'})}
const jpeg=c=>{const t=atob(c.toDataURL('image/jpeg',.8).split(',')[1]),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return new Blob([u],{type:'image/jpeg'})};
const painted=()=>new Promise(ok=>requestAnimationFrame(()=>setTimeout(ok)));
// cut a photo before adding it: drag the box or its corners
async function cropPhoto(file){
 adding(true);let im;try{im=await createImageBitmap(file,file.size>15e5?{resizeWidth:1200,resizeQuality:'medium'}:{})}finally{adding(false)}
 const f=Math.min(1,1200/Math.max(im.width,im.height)),c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(im.width*f));c.height=Math.max(1,Math.round(im.height*f));c.getContext('2d').drawImage(im,0,0,c.width,c.height);
 const box=el('div',''),stage=el('div',''),sel=el('div',''),bar=el('div','');box.id='crop';stage.id='cstage';sel.id='csel';bar.id='cbar';
 for(const h of['lt','rt','lb','rb']){const i=el('i','');i.dataset.h=h;sel.append(i)}
 stage.append(c,sel);box.append(el('p','Drag any side or corner to cut the photo'),stage,bar);document.body.append(box);
 let r={l:0,t:0,r:1,b:1},d=null;
 const draw=()=>{sel.style.cssText='left:'+r.l*100+'%;top:'+r.t*100+'%;width:'+(r.r-r.l)*100+'%;height:'+(r.b-r.t)*100+'%'};draw();
 const lim=(v,a,z)=>Math.max(a,Math.min(z,v));
 box.onpointerdown=e=>{if(e.target.closest('button')||d)return;e.preventDefault();box.setPointerCapture(e.pointerId);
  const b=c.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,L=r.l*b.width,R=r.r*b.width,T=r.t*b.height,B=r.b*b.height,nx=Math.min(56,(R-L)/3),ny=Math.min(56,(B-T)/3);
  const h=x<L+nx?'l':x>R-nx?'r':'',v=y<T+ny?'t':y>B-ny?'b':'';
  d={id:e.pointerId,h,v,x:e.clientX,y:e.clientY,s:{...r},w:b.width,ht:b.height}};
 box.onpointermove=e=>{if(!d||e.pointerId!==d.id)return;const dx=(e.clientX-d.x)/d.w,dy=(e.clientY-d.y)/d.ht,o=d.s;
  if(!d.h&&!d.v){const x=lim(dx,-o.l,1-o.r),y=lim(dy,-o.t,1-o.b);r={l:o.l+x,r:o.r+x,t:o.t+y,b:o.b+y}}
  else{r={...o};if(d.h==='l')r.l=lim(o.l+dx,0,o.r-.08);if(d.h==='r')r.r=lim(o.r+dx,o.l+.08,1);if(d.v==='t')r.t=lim(o.t+dy,0,o.b-.08);if(d.v==='b')r.b=lim(o.b+dy,o.t+.08,1)}
  draw()};
 box.onpointerup=box.onpointercancel=e=>{if(d&&e.pointerId===d.id)d=null};
 return new Promise(ok=>{
  const done=v=>{box.remove();ok(v)},add=(t,fn)=>{const b=el('button',t);b.type='button';b.onclick=fn;bar.append(b)};
  add('Cancel',()=>done(null));
  // close the cutting screen first, show the message on the diary, then do the work
  const use=whole=>async()=>{box.remove();adding(true);await painted();
   const l=whole?0:r.l,t=whole?0:r.t,o=document.createElement('canvas');o.width=Math.max(1,Math.round(((whole?1:r.r)-l)*c.width));o.height=Math.max(1,Math.round(((whole?1:r.b)-t)*c.height));
   o.getContext('2d').drawImage(c,l*c.width,t*c.height,o.width,o.height,0,0,o.width,o.height);const b=jpeg(o);b.cut=true;ok(b)};
  add('Whole photo',use(true));add('Cut and add',use(false));
 });
}
// drag a photo to put it anywhere on the page
let move=null,moved=0;
$('text').addEventListener('dragstart',e=>e.preventDefault());
$('text').addEventListener('pointerdown',e=>{
 const grip=e.target.closest('.mv'),n=grip?grip.parentElement:e.target;if(move||reading||isEnded()||!ready||tool||!e.isPrimary||!(grip||n.matches('img[data-id]')))return;
 if(grip)e.preventDefault();
 move={n,id:e.pointerId,x:e.clientX,y:e.clientY,on:false};n.setPointerCapture(e.pointerId);
});
$('text').addEventListener('pointermove',e=>{
 if(!move||e.pointerId!==move.id)return;
 const dx=e.clientX-move.x,dy=e.clientY-move.y;
 if(!move.on&&Math.hypot(dx,dy)<10)return;
 move.on=true;move.n.classList.add('moving');move.n.style.translate=dx+'px '+dy+'px';
});
function drop(e){
 if(!move||e.pointerId!==move.id)return;
 const{n,x,y,on}=move;move=null;if(!on)return;
 const t=$('text'),box=t.getBoundingClientRect(),a=n.getBoundingClientRect();
 n.classList.remove('moving');n.style.translate='';if(!n.getAttribute('style'))n.removeAttribute('style');
 moved=performance.now();if(e.type!=='pointerup')return;
 const left=a.left,top=a.top;
 // give the photo a line of its own
 let w=n.parentElement;
 const own=n.tagName==='IMG'?[n]:[n.previousElementSibling,n];
 if(w===t||[...w.childNodes].some(c=>!own.includes(c)&&c.nodeName!=='BR'&&!(c.nodeName==='SPAN'&&!c.textContent))){const d=el('div','');own[0].before(d);d.append(...own);w=d}
 w.remove();w.style.marginTop='';
 // go in before the first thing that is lower than the drop point
 let target=null,end=box.top;
 for(const c of t.childNodes){const r=document.createRange();r.selectNode(c);const q=r.getBoundingClientRect();if(!q.height)continue;if(top<q.top+q.height/2){target=c;break}end=q.bottom}
 t.insertBefore(w,target);
 if(!target&&top>end+G()/2)w.style.marginTop=Math.round((top-end)/G())*G()+'px';
 // left, centre, right, or anywhere between
 const room=Math.max(0,box.width-(own.length>1?box.width*.75:a.width));let px=Math.max(0,Math.min(room,left-box.left));
 if(Math.abs(px-room/2)<14)px=room/2;else if(px<14)px=0;else if(px>room-14)px=room;
 w.style.marginLeft=(px/box.width*100).toFixed(1)+'%';w.style.marginRight='0';
 if(!t.lastElementChild||t.lastElementChild===w){const d=el('div','');d.append(document.createElement('br'));t.append(d)}
 $('form').oninput();
}
$('text').addEventListener('pointerup',drop);$('text').addEventListener('pointercancel',drop);
$('text').onclick=e=>{
 const t=$('text'),n=e.target;
 if(performance.now()-moved<400)return;
 if(n.tagName==='IMG'){openPhoto(n,!reading&&ready&&!isEnded());return}
 if(reading||isEnded())return;
 if(n!==t||!ready||tool)return;
 let bottom=endRange();bottom.selectNodeContents(t);bottom=t.lastChild?bottom.getBoundingClientRect().bottom:t.getBoundingClientRect().top;
 if(e.clientY<bottom+8)return;
 while(e.clientY>bottom+4){const d=el('div','');d.append(document.createElement('br'));t.append(d);bottom+=G()}
 const r=document.createRange();r.setStart(t.lastChild,0);r.collapse(true);caret(r);
};
const V={s:1,x:0,y:0,src:null,closing:false,opened:0,tap:0},fingers=new Map();
const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?1:320;
function place(smooth){
 const i=$('vimg'),st=$('vstage');
 const mx=Math.max(0,(i.offsetWidth*V.s-st.clientWidth)/2),my=Math.max(0,(i.offsetHeight*V.s-st.clientHeight)/2);
 V.x=Math.max(-mx,Math.min(mx,V.x));V.y=Math.max(-my,Math.min(my,V.y));
 i.style.transition=smooth?'transform .25s ease-out':'none';
 i.style.transform='translate('+V.x+'px,'+V.y+'px) scale('+V.s+')';
}
function zoom(to,px=0,py=0,smooth=true){
 to=Math.max(1,Math.min(6,to));
 V.x=px-(px-V.x)*to/V.s;V.y=py-(py-V.y)*to/V.s;V.s=to;place(smooth);
}
const centre=e=>{const r=$('vstage').getBoundingClientRect();return[e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2]};
function fromThumb(){
 const a=V.src.getBoundingClientRect(),i=$('vimg'),b=i.getBoundingClientRect();
 if(!V.src.isConnected||!a.width||!b.width)return'scale(.8)';
 const k=Math.min(a.width/b.width,a.height/b.height),left=a.left+b.width*k/2;
 return'translate('+(left-(b.left+b.width/2))+'px,'+(a.top+a.height/2-(b.top+b.height/2))+'px) scale('+k+')';
}
async function openPhoto(n,removable){
 if(!n.getAttribute('src')||!$('viewer').hidden)return;
 document.activeElement.blur();
 const i=$('vimg');V.src=n;V.s=1;V.x=V.y=0;V.closing=false;V.opened=performance.now();V.tap=0;fingers.clear();
 i.style.transition='none';i.style.transform='none';i.src=n.src;
 $('vdel').hidden=!removable;$('vsizebox').hidden=!removable;$('vsize').value=n.dataset.w||Math.round(Math.min(100,n.offsetWidth/$('text').clientWidth*100))||80;$('vdel').textContent='Remove photo';
 try{await i.decode()}catch(e){}
 $('viewer').hidden=false;
 $('vbg').animate([{opacity:0},{opacity:1}],{duration:still()});
 i.animate([{transform:fromThumb()},{transform:'none'}],{duration:still(),easing:'cubic-bezier(.2,.8,.2,1)'});
}
function closePhoto(){
 if($('viewer').hidden||V.closing)return;V.closing=true;
 const i=$('vimg'),now=i.style.transform||'none';
 i.style.transition='none';i.style.transform='none';
 const back=fromThumb(),o={duration:still(),easing:'ease-in-out',fill:'forwards'};
 const a=i.animate([{transform:now},{transform:back}],o),f=$('vbg').animate([{opacity:1},{opacity:0}],o);
 a.onfinish=()=>{$('viewer').hidden=true;a.cancel();f.cancel();V.closing=false};
}
$('vclose').onclick=closePhoto;
$('vsize').oninput=e=>{e.stopPropagation();if(!V.src.isConnected||reading||isEnded())return;V.src.dataset.w=$('vsize').value;fit(V.src);$('form').oninput()};
$('vin').onclick=()=>zoom(V.s*1.5);$('vout').onclick=()=>zoom(V.s/1.5);$('vfit').onclick=()=>zoom(1);
$('vdel').onclick=()=>{
 if($('vdel').textContent==='Remove photo'){$('vdel').textContent='Tap again to remove';return}
 if(V.src.isConnected){V.src.remove();$('form').oninput()}
 closePhoto();
};
$('vstage').onpointerdown=e=>{
 e.preventDefault();$('vstage').setPointerCapture(e.pointerId);
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:fingers.size>0,onImg:e.target===$('vimg')});
 if(fingers.size>1)fingers.forEach(f=>f.moved=true);
};
$('vstage').onpointermove=e=>{
 const f=fingers.get(e.pointerId);if(!f)return;
 const before=[...fingers.values()].slice(0,2).map(p=>({x:p.x,y:p.y})),dx=e.clientX-f.x,dy=e.clientY-f.y;
 f.x=e.clientX;f.y=e.clientY;
 if(Math.hypot(f.x-f.sx,f.y-f.sy)>8)f.moved=true;
 if(fingers.size===1){if(V.s>1){V.x+=dx;V.y+=dy;place()}return}
 const[p,q]=[...fingers.values()],[a,b]=before;
 const d0=Math.hypot(a.x-b.x,a.y-b.y),d1=Math.hypot(p.x-q.x,p.y-q.y);
 if(!d0)return;
 V.x+=(p.x+q.x-a.x-b.x)/2;V.y+=(p.y+q.y-a.y-b.y)/2;
 const[cx,cy]=centre({clientX:(p.x+q.x)/2,clientY:(p.y+q.y)/2});
 zoom(V.s*d1/d0,cx,cy,false);
};
$('vstage').onpointerup=$('vstage').onpointercancel=e=>{
 const f=fingers.get(e.pointerId);fingers.delete(e.pointerId);
 if(!f||f.moved||e.type!=='pointerup'||performance.now()-V.opened<350)return;
 if(!f.onImg){if(V.s===1)closePhoto();return}
 const t=performance.now();
 if(t-V.tap<300){V.tap=0;const[x,y]=centre(e);zoom(V.s>1?1:2.5,x,y)}else V.tap=t;
};
$('vstage').addEventListener('wheel',e=>{e.preventDefault();const[x,y]=centre(e);zoom(V.s*Math.exp(-e.deltaY*.002),x,y,false)},{passive:false});
addEventListener('keydown',e=>{if(e.key==='Escape')closePhoto()});
addEventListener('resize',()=>{if(!$('viewer').hidden)zoom(1)});
let pull=null;
$('grip').onpointerdown=e=>{e.preventDefault();$('grip').setPointerCapture(e.pointerId);pull={y:e.clientY,h:$('text').offsetHeight}};
$('grip').onpointermove=e=>{if(pull)$('text').style.minHeight=Math.max(8,Math.round((pull.h+e.clientY-pull.y)/G()))*G()+'px'};
$('grip').onpointerup=$('grip').onpointercancel=()=>{
 if(!pull||!ready)return;pull=null;
 const k=$('form').dataset.key;ensure(k,page).lines=Math.round(parseInt($('text').style.minHeight)/G());push(k);
};
$('rgap').onclick=()=>{if(!ready||reading)return;$('gap').value=32;touched=true;look();relayout();saveLook()};
$('rsize').onclick=()=>{
 if(!ready||reading||page<0)return;
 const t=$('text'),q=getSelection();
 if(q.rangeCount&&!q.isCollapsed&&t.contains(q.anchorNode))return setSize(18);
 t.querySelectorAll('[style*="font-size"]').forEach(n=>{n.style.fontSize=n.style.lineHeight=''});
 t.querySelectorAll('font[size]').forEach(n=>n.removeAttribute('size'));
 fsize=18;[...$('sizes').children].forEach(b=>b.classList.toggle('on',+b.textContent===18));
 $('form').oninput();relayout();
};
function recList(){
 const L=$('recs');L.textContent='';
 
}
new MutationObserver(recList).observe($('text'),{childList:true,subtree:true});
$('photo').onclick=()=>$('fphoto').click();$('sound').onclick=()=>$('fsound').click();
$('fphoto').onchange=()=>attach($('fphoto'),true);$('fsound').onchange=()=>attach($('fsound'),false);
$('homepg').onclick=()=>turnTo(SHARE?span[0]:0);
$('endpg').onclick=()=>{
 if(!ready)return;
 if(SHARE)return turnTo(span[1]);
 const used=Object.values(entries).map(e=>e.page);
 if(!used.length){say('Nothing is written yet.');return turnTo(0)}
 turnTo(Math.max(...used));
};
function search(){
 const F=$('found'),q=$('q').value.trim().toLowerCase();F.textContent='';
 if(!q||!ready)return;
 if(locked()){F.append(el('p','Open the lock to search this diary.'));return}
 // each result is laid out like a bookmark: title, page and date, matching words, Jump
 const hit=(p,name,date,snip)=>{
  const row=el('div',''),info=el('span',''),meta=el('span',''),title=el('b',name||'Untitled page'),act=el('span',''),b=el('button','Jump');
  row.className='row';info.className='bm';meta.className='bmeta';title.className=name?'bname':'bname none';
  const num=el('span','Page '+(p+1));num.className='bpage';meta.append(num);
  if(date)meta.append(el('small',new Date(date+'T00:00').toLocaleDateString([],{dateStyle:'medium'})));
  info.append(title,meta);
  if(snip){const t=el('span',snip);t.className='fsnip';info.append(t)}
  b.type='button';b.setAttribute('aria-label','Jump to page '+(p+1));b.onclick=()=>{$('q').value='';F.textContent='';$('q').blur();turnTo(p)};
  act.append(b);row.append(info,act);F.append(row);
 };
 if(/^\d+$/.test(q)&&+q>=1&&+q<=total())hit(+q-1,'Go to page '+q);
 for(const v of Object.values(entries).sort((a,b)=>a.page-b.page)){
  const body=(v.html?new DOMParser().parseFromString(v.text.replace(/</g,' <'),'text/html').body.textContent:v.text||'').replace(/\s+/g,' ').trim();
  const day=(v.date||'').split('-').reverse().join('-'),all=[v.title,body,v.mood,v.date,day].join(' ').replace(/\s+/g,' ');
  if(!all.toLowerCase().includes(q))continue;
  const i=body.toLowerCase().indexOf(q),from=Math.max(0,i-30);
  const snip=i<0?body.slice(0,90)+(body.length>90?'…':''):(from?'…':'')+body.slice(from,i+70)+(body.length>i+70?'…':'');
  hit(v.page,v.title,v.date,snip);
 }
 const n=F.children.length;
 if(!n)F.append(el('p','No matches.'));
 else{const h=el('h2','Results ('+n+')');F.prepend(h)}
}
$('q').oninput=search;
function showMood(m){
 const i=m.indexOf(' '),first=i<0?m:m.slice(0,i),has=/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(first);
 $('emo').textContent=has?first:'🙂';$('emo').classList.toggle('none',!has);$('mtext').value=has?m.slice(first.length).trim():m;$('emowrap').hidden=true;$('emos').textContent='';
}
function setMood(e){const t=$('mtext').value;$('mood').value=(e==='🙂'&&!t)?'':(e+' '+t).trim()}
$('mtext').oninput=()=>setMood($('emo').textContent);
const ALL='😀 grinning face   grinning|😁 beaming face with smiling eyes   grin|😂 face with tears of joy   joy|😃 grinning face with big eyes   smiley|😄 grinning face with smiling eyes   smile|😅 grinning face with sweat   sweat smile|😆 grinning squinting face   satisfied   laughing|😇 smiling face with halo   innocent|😈 smiling face with horns   smiling imp|😉 winking face   wink|😊 smiling face with smiling eyes   blush|😋 face savoring food   yum|😌 relieved face   relieved|😍 smiling face with heart eyes   heart eyes   smiling face with heart eyes|😎 smiling face with sunglasses   sunglasses|😏 smirking face   smirk|😐 neutral face|😑 expressionless face   expressionless|😒 unamused face   unamused|😓 downcast face with sweat   sweat|😔 pensive face   pensive|😕 confused face   confused|😖 confounded face   confounded|😗 kissing face   kissing|😘 face blowing a kiss   kissing heart|😙 kissing face with smiling eyes   kissing smiling eyes|😚 kissing face with closed eyes   kissing closed eyes|😛 face with tongue   stuck out tongue|😜 winking face with tongue   stuck out tongue winking eye|😝 squinting face with tongue   stuck out tongue closed eyes|😞 disappointed face   disappointed|😟 worried face   worried|😠 angry face   angry|😡 enraged face   rage   pout|😢 crying face   cry|😣 persevering face   persevere|😤 face with steam from nose   triumph|😥 sad but relieved face   disappointed relieved|😦 frowning face with open mouth   frowning|😧 anguished face   anguished|😨 fearful face   fearful|😩 weary face   weary|😪 sleepy face   sleepy|😫 tired face|😬 grimacing face   grimacing|😭 loudly crying face   sob|😮 face with open mouth   open mouth|😮‍💨 face exhaling|😯 hushed face   hushed|😰 anxious face with sweat   cold sweat|😱 face screaming in fear   scream|😲 astonished face   astonished|😳 flushed face   flushed|😴 sleeping face   sleeping|😵 face with crossed out eyes   dizzy face   face with crossed out eyes   knocked out face|😵‍💫 face with spiral eyes|😶 face without mouth   no mouth|😶‍🌫️ face in clouds|😷 face with medical mask   mask|😸 grinning cat with smiling eyes   smile cat|😹 cat with tears of joy   joy cat|😺 grinning cat   smiley cat|😻 smiling cat with heart eyes   heart eyes cat   smiling cat with heart eyes|😼 cat with wry smile   smirk cat|😽 kissing cat|😾 pouting cat|😿 crying cat   crying cat face|🙀 weary cat   scream cat|🙁 slightly frowning face|🙂 slightly smiling face|🙂‍↔️ head shaking horizontally|🙂‍↕️ head shaking vertically|🙃 upside down face   upside down face|🙄 face with rolling eyes   roll eyes|🙅 person gesturing no   no good   person gesturing no|🙅‍♀️ woman gesturing no   ng woman   no good woman   woman gesturing no|🙅‍♂️ man gesturing no   no good man   ng man   man gesturing no|🙅🏻 person gesturing no light skin tone|🙅🏻‍♀️ woman gesturing no light skin tone|🙅🏻‍♂️ man gesturing no light skin tone|🙅🏼 person gesturing no medium light skin tone|🙅🏼‍♀️ woman gesturing no medium light skin tone|🙅🏼‍♂️ man gesturing no medium light skin tone|🙅🏽 person gesturing no medium skin tone|🙅🏽‍♀️ woman gesturing no medium skin tone|🙅🏽‍♂️ man gesturing no medium skin tone|🙅🏾 person gesturing no medium dark skin tone|🙅🏾‍♀️ woman gesturing no medium dark skin tone|🙅🏾‍♂️ man gesturing no medium dark skin tone|🙅🏿 person gesturing no dark skin tone|🙅🏿‍♀️ woman gesturing no dark skin tone|🙅🏿‍♂️ man gesturing no dark skin tone|🙆 person gesturing ok   ok person   person gesturing ok|🙆‍♀️ woman gesturing ok   ok woman   woman gesturing ok|🙆‍♂️ man gesturing ok   ok man   man gesturing ok|🙆🏻 person gesturing ok light skin tone|🙆🏻‍♀️ woman gesturing ok light skin tone|🙆🏻‍♂️ man gesturing ok light skin tone|🙆🏼 person gesturing ok medium light skin tone|🙆🏼‍♀️ woman gesturing ok medium light skin tone|🙆🏼‍♂️ man gesturing ok medium light skin tone|🙆🏽 person gesturing ok medium skin tone|🙆🏽‍♀️ woman gesturing ok medium skin tone|🙆🏽‍♂️ man gesturing ok medium skin tone|🙆🏾 person gesturing ok medium dark skin tone|🙆🏾‍♀️ woman gesturing ok medium dark skin tone|🙆🏾‍♂️ man gesturing ok medium dark skin tone|🙆🏿 person gesturing ok dark skin tone|🙆🏿‍♀️ woman gesturing ok dark skin tone|🙆🏿‍♂️ man gesturing ok dark skin tone|🙇 person bowing   bow|🙇‍♀️ woman bowing   bowing woman|🙇‍♂️ man bowing   bowing man|🙇🏻 person bowing light skin tone|🙇🏻‍♀️ woman bowing light skin tone|🙇🏻‍♂️ man bowing light skin tone|🙇🏼 person bowing medium light skin tone|🙇🏼‍♀️ woman bowing medium light skin tone|🙇🏼‍♂️ man bowing medium light skin tone|🙇🏽 person bowing medium skin tone|🙇🏽‍♀️ woman bowing medium skin tone|🙇🏽‍♂️ man bowing medium skin tone|🙇🏾 person bowing medium dark skin tone|🙇🏾‍♀️ woman bowing medium dark skin tone|🙇🏾‍♂️ man bowing medium dark skin tone|🙇🏿 person bowing dark skin tone|🙇🏿‍♀️ woman bowing dark skin tone|🙇🏿‍♂️ man bowing dark skin tone|🙈 see no evil monkey   see no evil   see no evil monkey|🙉 hear no evil monkey   hear no evil   hear no evil monkey|🙊 speak no evil monkey   speak no evil   speak no evil monkey|🙋 person raising hand   raising hand|🙋‍♀️ woman raising hand   raising hand woman|🙋‍♂️ man raising hand   raising hand man|🙋🏻 person raising hand light skin tone|🙋🏻‍♀️ woman raising hand light skin tone|🙋🏻‍♂️ man raising hand light skin tone|🙋🏼 person raising hand medium light skin tone|🙋🏼‍♀️ woman raising hand medium light skin tone|🙋🏼‍♂️ man raising hand medium light skin tone|🙋🏽 person raising hand medium skin tone|🙋🏽‍♀️ woman raising hand medium skin tone|🙋🏽‍♂️ man raising hand medium skin tone|🙋🏾 person raising hand medium dark skin tone|🙋🏾‍♀️ woman raising hand medium dark skin tone|🙋🏾‍♂️ man raising hand medium dark skin tone|🙋🏿 person raising hand dark skin tone|🙋🏿‍♀️ woman raising hand dark skin tone|🙋🏿‍♂️ man raising hand dark skin tone|🙌 raising hands   raised hands|🙌🏻 raising hands light skin tone|🙌🏼 raising hands medium light skin tone|🙌🏽 raising hands medium skin tone|🙌🏾 raising hands medium dark skin tone|🙌🏿 raising hands dark skin tone|🙍 person frowning   frowning person|🙍‍♀️ woman frowning   frowning woman|🙍‍♂️ man frowning   frowning man|🙍🏻 person frowning light skin tone|🙍🏻‍♀️ woman frowning light skin tone|🙍🏻‍♂️ man frowning light skin tone|🙍🏼 person frowning medium light skin tone|🙍🏼‍♀️ woman frowning medium light skin tone|🙍🏼‍♂️ man frowning medium light skin tone|🙍🏽 person frowning medium skin tone|🙍🏽‍♀️ woman frowning medium skin tone|🙍🏽‍♂️ man frowning medium skin tone|🙍🏾 person frowning medium dark skin tone|🙍🏾‍♀️ woman frowning medium dark skin tone|🙍🏾‍♂️ man frowning medium dark skin tone|🙍🏿 person frowning dark skin tone|🙍🏿‍♀️ woman frowning dark skin tone|🙍🏿‍♂️ man frowning dark skin tone|🙎 person pouting   pouting face   person with pouting face|🙎‍♀️ woman pouting   pouting woman|🙎‍♂️ man pouting   pouting man|🙎🏻 person pouting light skin tone|🙎🏻‍♀️ woman pouting light skin tone|🙎🏻‍♂️ man pouting light skin tone|🙎🏼 person pouting medium light skin tone|🙎🏼‍♀️ woman pouting medium light skin tone|🙎🏼‍♂️ man pouting medium light skin tone|🙎🏽 person pouting medium skin tone|🙎🏽‍♀️ woman pouting medium skin tone|🙎🏽‍♂️ man pouting medium skin tone|🙎🏾 person pouting medium dark skin tone|🙎🏾‍♀️ woman pouting medium dark skin tone|🙎🏾‍♂️ man pouting medium dark skin tone|🙎🏿 person pouting dark skin tone|🙎🏿‍♀️ woman pouting dark skin tone|🙎🏿‍♂️ man pouting dark skin tone|🙏 folded hands   pray|🙏🏻 folded hands light skin tone|🙏🏼 folded hands medium light skin tone|🙏🏽 folded hands medium skin tone|🙏🏾 folded hands medium dark skin tone|🙏🏿 folded hands dark skin tone|🤌 pinched fingers|🤌🏻 pinched fingers light skin tone|🤌🏼 pinched fingers medium light skin tone|🤌🏽 pinched fingers medium skin tone|🤌🏾 pinched fingers medium dark skin tone|🤌🏿 pinched fingers dark skin tone|🤍 white heart|🤎 brown heart|🤏 pinching hand|🤏🏻 pinching hand light skin tone|🤏🏼 pinching hand medium light skin tone|🤏🏽 pinching hand medium skin tone|🤏🏾 pinching hand medium dark skin tone|🤏🏿 pinching hand dark skin tone|🤐 zipper mouth face   zipper mouth face|🤑 money mouth face   money mouth face|🤒 face with thermometer|🤓 nerd face|🤔 thinking face   thinking|🤕 face with head bandage   face with head bandage|🤖 robot   robot face|🤗 smiling face with open hands   hugging face   hugs|🤘 sign of the horns   metal|🤘🏻 sign of the horns light skin tone|🤘🏼 sign of the horns medium light skin tone|🤘🏽 sign of the horns medium skin tone|🤘🏾 sign of the horns medium dark skin tone|🤘🏿 sign of the horns dark skin tone|🤙 call me hand|🤙🏻 call me hand light skin tone|🤙🏼 call me hand medium light skin tone|🤙🏽 call me hand medium skin tone|🤙🏾 call me hand medium dark skin tone|🤙🏿 call me hand dark skin tone|🤚 raised back of hand|🤚🏻 raised back of hand light skin tone|🤚🏼 raised back of hand medium light skin tone|🤚🏽 raised back of hand medium skin tone|🤚🏾 raised back of hand medium dark skin tone|🤚🏿 raised back of hand dark skin tone|🤛 left facing fist   fist left   left facing fist|🤛🏻 left facing fist light skin tone|🤛🏼 left facing fist medium light skin tone|🤛🏽 left facing fist medium skin tone|🤛🏾 left facing fist medium dark skin tone|🤛🏿 left facing fist dark skin tone|🤜 right facing fist   fist right   right facing fist|🤜🏻 right facing fist light skin tone|🤜🏼 right facing fist medium light skin tone|🤜🏽 right facing fist medium skin tone|🤜🏾 right facing fist medium dark skin tone|🤜🏿 right facing fist dark skin tone|🤝 handshake|🤝🏻 handshake light skin tone|🤝🏼 handshake medium light skin tone|🤝🏽 handshake medium skin tone|🤝🏾 handshake medium dark skin tone|🤝🏿 handshake dark skin tone|🤞 crossed fingers|🤞🏻 crossed fingers light skin tone|🤞🏼 crossed fingers medium light skin tone|🤞🏽 crossed fingers medium skin tone|🤞🏾 crossed fingers medium dark skin tone|🤞🏿 crossed fingers dark skin tone|🤟 love you gesture   love you gesture|🤟🏻 love you gesture light skin tone|🤟🏼 love you gesture medium light skin tone|🤟🏽 love you gesture medium skin tone|🤟🏾 love you gesture medium dark skin tone|🤟🏿 love you gesture dark skin tone|🤠 cowboy hat face|🤡 clown face|🤢 nauseated face|🤣 rolling on the floor laughing   rofl|🤤 drooling face|🤥 lying face|🤦 person facepalming   facepalm|🤦‍♀️ woman facepalming|🤦‍♂️ man facepalming|🤦🏻 person facepalming light skin tone|🤦🏻‍♀️ woman facepalming light skin tone|🤦🏻‍♂️ man facepalming light skin tone|🤦🏼 person facepalming medium light skin tone|🤦🏼‍♀️ woman facepalming medium light skin tone|🤦🏼‍♂️ man facepalming medium light skin tone|🤦🏽 person facepalming medium skin tone|🤦🏽‍♀️ woman facepalming medium skin tone|🤦🏽‍♂️ man facepalming medium skin tone|🤦🏾 person facepalming medium dark skin tone|🤦🏾‍♀️ woman facepalming medium dark skin tone|🤦🏾‍♂️ man facepalming medium dark skin tone|🤦🏿 person facepalming dark skin tone|🤦🏿‍♀️ woman facepalming dark skin tone|🤦🏿‍♂️ man facepalming dark skin tone|🤧 sneezing face|🤨 face with raised eyebrow   raised eyebrow|🤩 star struck   star struck|🤪 zany face|🤫 shushing face|🤬 face with symbols on mouth   cursing face|🤭 face with hand over mouth   hand over mouth|🤮 face vomiting   vomiting face|🤯 exploding head|🤰 pregnant woman|🤰🏻 pregnant woman light skin tone|🤰🏼 pregnant woman medium light skin tone|🤰🏽 pregnant woman medium skin tone|🤰🏾 pregnant woman medium dark skin tone|🤰🏿 pregnant woman dark skin tone|🤱 breast feeding   breast feeding|🤱🏻 breast feeding light skin tone|🤱🏼 breast feeding medium light skin tone|🤱🏽 breast feeding medium skin tone|🤱🏾 breast feeding medium dark skin tone|🤱🏿 breast feeding dark skin tone|🤲 palms up together|🤲🏻 palms up together light skin tone|🤲🏼 palms up together medium light skin tone|🤲🏽 palms up together medium skin tone|🤲🏾 palms up together medium dark skin tone|🤲🏿 palms up together dark skin tone|🤳 selfie|🤳🏻 selfie light skin tone|🤳🏼 selfie medium light skin tone|🤳🏽 selfie medium skin tone|🤳🏾 selfie medium dark skin tone|🤳🏿 selfie dark skin tone|🤴 prince|🤴🏻 prince light skin tone|🤴🏼 prince medium light skin tone|🤴🏽 prince medium skin tone|🤴🏾 prince medium dark skin tone|🤴🏿 prince dark skin tone|🤵 person in tuxedo|🤵‍♀️ woman in tuxedo|🤵‍♂️ man in tuxedo|🤵🏻 person in tuxedo light skin tone|🤵🏻‍♀️ woman in tuxedo light skin tone|🤵🏻‍♂️ man in tuxedo light skin tone|🤵🏼 person in tuxedo medium light skin tone|🤵🏼‍♀️ woman in tuxedo medium light skin tone|🤵🏼‍♂️ man in tuxedo medium light skin tone|🤵🏽 person in tuxedo medium skin tone|🤵🏽‍♀️ woman in tuxedo medium skin tone|🤵🏽‍♂️ man in tuxedo medium skin tone|🤵🏾 person in tuxedo medium dark skin tone|🤵🏾‍♀️ woman in tuxedo medium dark skin tone|🤵🏾‍♂️ man in tuxedo medium dark skin tone|🤵🏿 person in tuxedo dark skin tone|🤵🏿‍♀️ woman in tuxedo dark skin tone|🤵🏿‍♂️ man in tuxedo dark skin tone|🤶 mrs  claus   mrs claus|🤶🏻 mrs  claus light skin tone|🤶🏼 mrs  claus medium light skin tone|🤶🏽 mrs  claus medium skin tone|🤶🏾 mrs  claus medium dark skin tone|🤶🏿 mrs  claus dark skin tone|🤷 person shrugging   shrug|🤷‍♀️ woman shrugging|🤷‍♂️ man shrugging|🤷🏻 person shrugging light skin tone|🤷🏻‍♀️ woman shrugging light skin tone|🤷🏻‍♂️ man shrugging light skin tone|🤷🏼 person shrugging medium light skin tone|🤷🏼‍♀️ woman shrugging medium light skin tone|🤷🏼‍♂️ man shrugging medium light skin tone|🤷🏽 person shrugging medium skin tone|🤷🏽‍♀️ woman shrugging medium skin tone|🤷🏽‍♂️ man shrugging medium skin tone|🤷🏾 person shrugging medium dark skin tone|🤷🏾‍♀️ woman shrugging medium dark skin tone|🤷🏾‍♂️ man shrugging medium dark skin tone|🤷🏿 person shrugging dark skin tone|🤷🏿‍♀️ woman shrugging dark skin tone|🤷🏿‍♂️ man shrugging dark skin tone|🤸 person cartwheeling   cartwheeling|🤸‍♀️ woman cartwheeling|🤸‍♂️ man cartwheeling|🤸🏻 person cartwheeling light skin tone|🤸🏻‍♀️ woman cartwheeling light skin tone|🤸🏻‍♂️ man cartwheeling light skin tone|🤸🏼 person cartwheeling medium light skin tone|🤸🏼‍♀️ woman cartwheeling medium light skin tone|🤸🏼‍♂️ man cartwheeling medium light skin tone|🤸🏽 person cartwheeling medium skin tone|🤸🏽‍♀️ woman cartwheeling medium skin tone|🤸🏽‍♂️ man cartwheeling medium skin tone|🤸🏾 person cartwheeling medium dark skin tone|🤸🏾‍♀️ woman cartwheeling medium dark skin tone|🤸🏾‍♂️ man cartwheeling medium dark skin tone|🤸🏿 person cartwheeling dark skin tone|🤸🏿‍♀️ woman cartwheeling dark skin tone|🤸🏿‍♂️ man cartwheeling dark skin tone|🤹 person juggling   juggling person|🤹‍♀️ woman juggling|🤹‍♂️ man juggling|🤹🏻 person juggling light skin tone|🤹🏻‍♀️ woman juggling light skin tone|🤹🏻‍♂️ man juggling light skin tone|🤹🏼 person juggling medium light skin tone|🤹🏼‍♀️ woman juggling medium light skin tone|🤹🏼‍♂️ man juggling medium light skin tone|🤹🏽 person juggling medium skin tone|🤹🏽‍♀️ woman juggling medium skin tone|🤹🏽‍♂️ man juggling medium skin tone|🤹🏾 person juggling medium dark skin tone|🤹🏾‍♀️ woman juggling medium dark skin tone|🤹🏾‍♂️ man juggling medium dark skin tone|🤹🏿 person juggling dark skin tone|🤹🏿‍♀️ woman juggling dark skin tone|🤹🏿‍♂️ man juggling dark skin tone|🤺 person fencing|🤼 people wrestling   wrestling|🤼‍♀️ women wrestling|🤼‍♂️ men wrestling|🤽 person playing water polo   water polo|🤽‍♀️ woman playing water polo|🤽‍♂️ man playing water polo|🤽🏻 person playing water polo light skin tone|🤽🏻‍♀️ woman playing water polo light skin tone|🤽🏻‍♂️ man playing water polo light skin tone|🤽🏼 person playing water polo medium light skin tone|🤽🏼‍♀️ woman playing water polo medium light skin tone|🤽🏼‍♂️ man playing water polo medium light skin tone|🤽🏽 person playing water polo medium skin tone|🤽🏽‍♀️ woman playing water polo medium skin tone|🤽🏽‍♂️ man playing water polo medium skin tone|🤽🏾 person playing water polo medium dark skin tone|🤽🏾‍♀️ woman playing water polo medium dark skin tone|🤽🏾‍♂️ man playing water polo medium dark skin tone|🤽🏿 person playing water polo dark skin tone|🤽🏿‍♀️ woman playing water polo dark skin tone|🤽🏿‍♂️ man playing water polo dark skin tone|🤾 person playing handball   handball person|🤾‍♀️ woman playing handball|🤾‍♂️ man playing handball|🤾🏻 person playing handball light skin tone|🤾🏻‍♀️ woman playing handball light skin tone|🤾🏻‍♂️ man playing handball light skin tone|🤾🏼 person playing handball medium light skin tone|🤾🏼‍♀️ woman playing handball medium light skin tone|🤾🏼‍♂️ man playing handball medium light skin tone|🤾🏽 person playing handball medium skin tone|🤾🏽‍♀️ woman playing handball medium skin tone|🤾🏽‍♂️ man playing handball medium skin tone|🤾🏾 person playing handball medium dark skin tone|🤾🏾‍♀️ woman playing handball medium dark skin tone|🤾🏾‍♂️ man playing handball medium dark skin tone|🤾🏿 person playing handball dark skin tone|🤾🏿‍♀️ woman playing handball dark skin tone|🤾🏿‍♂️ man playing handball dark skin tone|🤿 diving mask|🥀 wilted flower|🥁 drum|🥂 clinking glasses|🥃 tumbler glass|🥄 spoon|🥅 goal net|🥇 1st place medal|🥈 2nd place medal|🥉 3rd place medal|🥊 boxing glove|🥋 martial arts uniform|🥌 curling stone|🥍 lacrosse|🥎 softball|🥏 flying disc|🥐 croissant|🥑 avocado|🥒 cucumber|🥓 bacon|🥔 potato|🥕 carrot|🥖 baguette bread|🥗 green salad|🥘 shallow pan of food|🥙 stuffed flatbread|🥚 egg   egg2|🥛 glass of milk   milk glass|🥜 peanuts|🥝 kiwi fruit|🥞 pancakes|🥟 dumpling|🥠 fortune cookie|🥡 takeout box|🥢 chopsticks|🥣 bowl with spoon|🥤 cup with straw|🥥 coconut|🥦 broccoli|🥧 pie|🥨 pretzel|🥩 cut of meat|🥪 sandwich|🥫 canned food|🥬 leafy green|🥭 mango|🥮 moon cake|🥯 bagel|🥰 smiling face with hearts   smiling face with three hearts|🥱 yawning face|🥲 smiling face with tear|🥳 partying face|🥴 woozy face|🥵 hot face|🥶 cold face|🥷 ninja|🥷🏻 ninja light skin tone|🥷🏼 ninja medium light skin tone|🥷🏽 ninja medium skin tone|🥷🏾 ninja medium dark skin tone|🥷🏿 ninja dark skin tone|🥸 disguised face|🥹 face holding back tears|🥺 pleading face|🥻 sari|🥼 lab coat|🥽 goggles|🥾 hiking boot|🥿 flat shoe|🦀 crab|🦁 lion   lion face|🦂 scorpion|🦃 turkey|🦄 unicorn   unicorn face|🦅 eagle|🦆 duck|🦇 bat|🦈 shark|🦉 owl|🦊 fox   fox face|🦋 butterfly|🦌 deer|🦍 gorilla   harambe|🦎 lizard|🦏 rhinoceros|🦐 shrimp|🦑 squid|🦒 giraffe|🦓 zebra|🦔 hedgehog|🦕 sauropod|🦖 t rex   t rex   t rex|🦗 cricket|🦘 kangaroo|🦙 llama|🦚 peacock|🦛 hippopotamus|🦜 parrot|🦝 raccoon|🦞 lobster|🦟 mosquito|🦠 microbe|🦡 badger|🦢 swan|🦣 mammoth|🦤 dodo|🦥 sloth|🦦 otter|🦧 orangutan|🦨 skunk|🦩 flamingo|🦪 oyster|🦫 beaver|🦬 bison|🦭 seal|🦮 guide dog|🦯 white cane   probing cane|🦴 bone|🦵 leg|🦵🏻 leg light skin tone|🦵🏼 leg medium light skin tone|🦵🏽 leg medium skin tone|🦵🏾 leg medium dark skin tone|🦵🏿 leg dark skin tone|🦶 foot|🦶🏻 foot light skin tone|🦶🏼 foot medium light skin tone|🦶🏽 foot medium skin tone|🦶🏾 foot medium dark skin tone|🦶🏿 foot dark skin tone|🦷 tooth|🦸 superhero|🦸‍♀️ woman superhero   superhero woman|🦸‍♂️ man superhero   superhero man|🦸🏻 superhero light skin tone|🦸🏻‍♀️ woman superhero light skin tone|🦸🏻‍♂️ man superhero light skin tone|🦸🏼 superhero medium light skin tone|🦸🏼‍♀️ woman superhero medium light skin tone|🦸🏼‍♂️ man superhero medium light skin tone|🦸🏽 superhero medium skin tone|🦸🏽‍♀️ woman superhero medium skin tone|🦸🏽‍♂️ man superhero medium skin tone|🦸🏾 superhero medium dark skin tone|🦸🏾‍♀️ woman superhero medium dark skin tone|🦸🏾‍♂️ man superhero medium dark skin tone|🦸🏿 superhero dark skin tone|🦸🏿‍♀️ woman superhero dark skin tone|🦸🏿‍♂️ man superhero dark skin tone|🦹 supervillain|🦹‍♀️ woman supervillain   supervillain woman|🦹‍♂️ man supervillain   supervillain man|🦹🏻 supervillain light skin tone|🦹🏻‍♀️ woman supervillain light skin tone|🦹🏻‍♂️ man supervillain light skin tone|🦹🏼 supervillain medium light skin tone|🦹🏼‍♀️ woman supervillain medium light skin tone|🦹🏼‍♂️ man supervillain medium light skin tone|🦹🏽 supervillain medium skin tone|🦹🏽‍♀️ woman supervillain medium skin tone|🦹🏽‍♂️ man supervillain medium skin tone|🦹🏾 supervillain medium dark skin tone|🦹🏾‍♀️ woman supervillain medium dark skin tone|🦹🏾‍♂️ man supervillain medium dark skin tone|🦹🏿 supervillain dark skin tone|🦹🏿‍♀️ woman supervillain dark skin tone|🦹🏿‍♂️ man supervillain dark skin tone|🦺 safety vest|🦻 ear with hearing aid|🦻🏻 ear with hearing aid light skin tone|🦻🏼 ear with hearing aid medium light skin tone|🦻🏽 ear with hearing aid medium skin tone|🦻🏾 ear with hearing aid medium dark skin tone|🦻🏿 ear with hearing aid dark skin tone|🦼 motorized wheelchair|🦽 manual wheelchair|🦾 mechanical arm|🦿 mechanical leg|🧀 cheese wedge   cheese|🧁 cupcake|🧂 salt|🧃 beverage box|🧄 garlic|🧅 onion|🧆 falafel|🧇 waffle|🧈 butter|🧉 mate|🧊 ice   ice cube|🧋 bubble tea|🧌 troll|🧍 person standing   standing person|🧍‍♀️ woman standing   standing woman|🧍‍♂️ man standing   standing man|🧍🏻 person standing light skin tone|🧍🏻‍♀️ woman standing light skin tone|🧍🏻‍♂️ man standing light skin tone|🧍🏼 person standing medium light skin tone|🧍🏼‍♀️ woman standing medium light skin tone|🧍🏼‍♂️ man standing medium light skin tone|🧍🏽 person standing medium skin tone|🧍🏽‍♀️ woman standing medium skin tone|🧍🏽‍♂️ man standing medium skin tone|🧍🏾 person standing medium dark skin tone|🧍🏾‍♀️ woman standing medium dark skin tone|🧍🏾‍♂️ man standing medium dark skin tone|🧍🏿 person standing dark skin tone|🧍🏿‍♀️ woman standing dark skin tone|🧍🏿‍♂️ man standing dark skin tone|🧎 person kneeling   kneeling person|🧎‍♀️ woman kneeling   kneeling woman|🧎‍♀️‍➡️ woman kneeling facing right|🧎‍♂️ man kneeling   kneeling man|🧎‍♂️‍➡️ man kneeling facing right|🧎‍➡️ person kneeling facing right|🧎🏻 person kneeling light skin tone|🧎🏻‍♀️ woman kneeling light skin tone|🧎🏻‍♀️‍➡️ woman kneeling facing right light skin tone|🧎🏻‍♂️ man kneeling light skin tone|🧎🏻‍♂️‍➡️ man kneeling facing right light skin tone|🧎🏻‍➡️ person kneeling facing right light skin tone|🧎🏼 person kneeling medium light skin tone|🧎🏼‍♀️ woman kneeling medium light skin tone|🧎🏼‍♀️‍➡️ woman kneeling facing right medium light skin tone|🧎🏼‍♂️ man kneeling medium light skin tone|🧎🏼‍♂️‍➡️ man kneeling facing right medium light skin tone|🧎🏼‍➡️ person kneeling facing right medium light skin tone|🧎🏽 person kneeling medium skin tone|🧎🏽‍♀️ woman kneeling medium skin tone|🧎🏽‍♀️‍➡️ woman kneeling facing right medium skin tone|🧎🏽‍♂️ man kneeling medium skin tone|🧎🏽‍♂️‍➡️ man kneeling facing right medium skin tone|🧎🏽‍➡️ person kneeling facing right medium skin tone|🧎🏾 person kneeling medium dark skin tone|🧎🏾‍♀️ woman kneeling medium dark skin tone|🧎🏾‍♀️‍➡️ woman kneeling facing right medium dark skin tone|🧎🏾‍♂️ man kneeling medium dark skin tone|🧎🏾‍♂️‍➡️ man kneeling facing right medium dark skin tone|🧎🏾‍➡️ person kneeling facing right medium dark skin tone|🧎🏿 person kneeling dark skin tone|🧎🏿‍♀️ woman kneeling dark skin tone|🧎🏿‍♀️‍➡️ woman kneeling facing right dark skin tone|🧎🏿‍♂️ man kneeling dark skin tone|🧎🏿‍♂️‍➡️ man kneeling facing right dark skin tone|🧎🏿‍➡️ person kneeling facing right dark skin tone|🧏 deaf person|🧏‍♀️ deaf woman|🧏‍♂️ deaf man|🧏🏻 deaf person light skin tone|🧏🏻‍♀️ deaf woman light skin tone|🧏🏻‍♂️ deaf man light skin tone|🧏🏼 deaf person medium light skin tone|🧏🏼‍♀️ deaf woman medium light skin tone|🧏🏼‍♂️ deaf man medium light skin tone|🧏🏽 deaf person medium skin tone|🧏🏽‍♀️ deaf woman medium skin tone|🧏🏽‍♂️ deaf man medium skin tone|🧏🏾 deaf person medium dark skin tone|🧏🏾‍♀️ deaf woman medium dark skin tone|🧏🏾‍♂️ deaf man medium dark skin tone|🧏🏿 deaf person dark skin tone|🧏🏿‍♀️ deaf woman dark skin tone|🧏🏿‍♂️ deaf man dark skin tone|🧐 face with monocle   monocle face|🧑 person   adult|🧑‍⚕️ health worker|🧑‍⚖️ judge|🧑‍✈️ pilot|🧑‍🌾 farmer|🧑‍🍳 cook|🧑‍🍼 person feeding baby|🧑‍🎄 mx claus   mx claus|🧑‍🎓 student|🧑‍🎤 singer|🧑‍🎨 artist|🧑‍🏫 teacher|🧑‍🏭 factory worker|🧑‍💻 technologist|🧑‍💼 office worker|🧑‍🔧 mechanic|🧑‍🔬 scientist|🧑‍🚀 astronaut|🧑‍🚒 firefighter|🧑‍🤝‍🧑 people holding hands|🧑‍🦯 person with white cane   person with probing cane|🧑‍🦯‍➡️ person with white cane facing right|🧑‍🦰 person red hair|🧑‍🦱 person curly hair|🧑‍🦲 person bald|🧑‍🦳 person white hair|🧑‍🦼 person in motorized wheelchair|🧑‍🦼‍➡️ person in motorized wheelchair facing right|🧑‍🦽 person in manual wheelchair|🧑‍🦽‍➡️ person in manual wheelchair facing right|🧑‍🧑‍🧒 family adult adult child|🧑‍🧑‍🧒‍🧒 family adult adult child child|🧑‍🧒 family adult child|🧑‍🧒‍🧒 family adult child child|🧑🏻 person light skin tone|🧑🏻‍⚕️ health worker light skin tone|🧑🏻‍⚖️ judge light skin tone|🧑🏻‍✈️ pilot light skin tone|🧑🏻‍❤️‍💋‍🧑🏼 kiss person person light skin tone medium light skin tone|🧑🏻‍❤️‍💋‍🧑🏽 kiss person person light skin tone medium skin tone|🧑🏻‍❤️‍💋‍🧑🏾 kiss person person light skin tone medium dark skin tone|🧑🏻‍❤️‍💋‍🧑🏿 kiss person person light skin tone dark skin tone|🧑🏻‍❤️‍🧑🏼 couple with heart person person light skin tone medium light skin tone|🧑🏻‍❤️‍🧑🏽 couple with heart person person light skin tone medium skin tone|🧑🏻‍❤️‍🧑🏾 couple with heart person person light skin tone medium dark skin tone|🧑🏻‍❤️‍🧑🏿 couple with heart person person light skin tone dark skin tone|🧑🏻‍🌾 farmer light skin tone|🧑🏻‍🍳 cook light skin tone|🧑🏻‍🍼 person feeding baby light skin tone|🧑🏻‍🎄 mx claus light skin tone|🧑🏻‍🎓 student light skin tone|🧑🏻‍🎤 singer light skin tone|🧑🏻‍🎨 artist light skin tone|🧑🏻‍🏫 teacher light skin tone|🧑🏻‍🏭 factory worker light skin tone|🧑🏻‍💻 technologist light skin tone|🧑🏻‍💼 office worker light skin tone|🧑🏻‍🔧 mechanic light skin tone|🧑🏻‍🔬 scientist light skin tone|🧑🏻‍🚀 astronaut light skin tone|🧑🏻‍🚒 firefighter light skin tone|🧑🏻‍🤝‍🧑🏻 people holding hands light skin tone|🧑🏻‍🤝‍🧑🏼 people holding hands light skin tone medium light skin tone|🧑🏻‍🤝‍🧑🏽 people holding hands light skin tone medium skin tone|🧑🏻‍🤝‍🧑🏾 people holding hands light skin tone medium dark skin tone|🧑🏻‍🤝‍🧑🏿 people holding hands light skin tone dark skin tone|🧑🏻‍🦯 person with white cane light skin tone|🧑🏻‍🦯‍➡️ person with white cane facing right light skin tone|🧑🏻‍🦰 person light skin tone red hair|🧑🏻‍🦱 person light skin tone curly hair|🧑🏻‍🦲 person light skin tone bald|🧑🏻‍🦳 person light skin tone white hair|🧑🏻‍🦼 person in motorized wheelchair light skin tone|🧑🏻‍🦼‍➡️ person in motorized wheelchair facing right light skin tone|🧑🏻‍🦽 person in manual wheelchair light skin tone|🧑🏻‍🦽‍➡️ person in manual wheelchair facing right light skin tone|🧑🏼 person medium light skin tone|🧑🏼‍⚕️ health worker medium light skin tone|🧑🏼‍⚖️ judge medium light skin tone|🧑🏼‍✈️ pilot medium light skin tone|🧑🏼‍❤️‍💋‍🧑🏻 kiss person person medium light skin tone light skin tone|🧑🏼‍❤️‍💋‍🧑🏽 kiss person person medium light skin tone medium skin tone|🧑🏼‍❤️‍💋‍🧑🏾 kiss person person medium light skin tone medium dark skin tone|🧑🏼‍❤️‍💋‍🧑🏿 kiss person person medium light skin tone dark skin tone|🧑🏼‍❤️‍🧑🏻 couple with heart person person medium light skin tone light skin tone|🧑🏼‍❤️‍🧑🏽 couple with heart person person medium light skin tone medium skin tone|🧑🏼‍❤️‍🧑🏾 couple with heart person person medium light skin tone medium dark skin tone|🧑🏼‍❤️‍🧑🏿 couple with heart person person medium light skin tone dark skin tone|🧑🏼‍🌾 farmer medium light skin tone|🧑🏼‍🍳 cook medium light skin tone|🧑🏼‍🍼 person feeding baby medium light skin tone|🧑🏼‍🎄 mx claus medium light skin tone|🧑🏼‍🎓 student medium light skin tone|🧑🏼‍🎤 singer medium light skin tone|🧑🏼‍🎨 artist medium light skin tone|🧑🏼‍🏫 teacher medium light skin tone|🧑🏼‍🏭 factory worker medium light skin tone|🧑🏼‍💻 technologist medium light skin tone|🧑🏼‍💼 office worker medium light skin tone|🧑🏼‍🔧 mechanic medium light skin tone|🧑🏼‍🔬 scientist medium light skin tone|🧑🏼‍🚀 astronaut medium light skin tone|🧑🏼‍🚒 firefighter medium light skin tone|🧑🏼‍🤝‍🧑🏻 people holding hands medium light skin tone light skin tone|🧑🏼‍🤝‍🧑🏼 people holding hands medium light skin tone|🧑🏼‍🤝‍🧑🏽 people holding hands medium light skin tone medium skin tone|🧑🏼‍🤝‍🧑🏾 people holding hands medium light skin tone medium dark skin tone|🧑🏼‍🤝‍🧑🏿 people holding hands medium light skin tone dark skin tone|🧑🏼‍🦯 person with white cane medium light skin tone|🧑🏼‍🦯‍➡️ person with white cane facing right medium light skin tone|🧑🏼‍🦰 person medium light skin tone red hair|🧑🏼‍🦱 person medium light skin tone curly hair|🧑🏼‍🦲 person medium light skin tone bald|🧑🏼‍🦳 person medium light skin tone white hair|🧑🏼‍🦼 person in motorized wheelchair medium light skin tone|🧑🏼‍🦼‍➡️ person in motorized wheelchair facing right medium light skin tone|🧑🏼‍🦽 person in manual wheelchair medium light skin tone|🧑🏼‍🦽‍➡️ person in manual wheelchair facing right medium light skin tone|🧑🏽 person medium skin tone|🧑🏽‍⚕️ health worker medium skin tone|🧑🏽‍⚖️ judge medium skin tone|🧑🏽‍✈️ pilot medium skin tone|🧑🏽‍❤️‍💋‍🧑🏻 kiss person person medium skin tone light skin tone|🧑🏽‍❤️‍💋‍🧑🏼 kiss person person medium skin tone medium light skin tone|🧑🏽‍❤️‍💋‍🧑🏾 kiss person person medium skin tone medium dark skin tone|🧑🏽‍❤️‍💋‍🧑🏿 kiss person person medium skin tone dark skin tone|🧑🏽‍❤️‍🧑🏻 couple with heart person person medium skin tone light skin tone|🧑🏽‍❤️‍🧑🏼 couple with heart person person medium skin tone medium light skin tone|🧑🏽‍❤️‍🧑🏾 couple with heart person person medium skin tone medium dark skin tone|🧑🏽‍❤️‍🧑🏿 couple with heart person person medium skin tone dark skin tone|🧑🏽‍🌾 farmer medium skin tone|🧑🏽‍🍳 cook medium skin tone|🧑🏽‍🍼 person feeding baby medium skin tone|🧑🏽‍🎄 mx claus medium skin tone|🧑🏽‍🎓 student medium skin tone|🧑🏽‍🎤 singer medium skin tone|🧑🏽‍🎨 artist medium skin tone|🧑🏽‍🏫 teacher medium skin tone|🧑🏽‍🏭 factory worker medium skin tone|🧑🏽‍💻 technologist medium skin tone|🧑🏽‍💼 office worker medium skin tone|🧑🏽‍🔧 mechanic medium skin tone|🧑🏽‍🔬 scientist medium skin tone|🧑🏽‍🚀 astronaut medium skin tone|🧑🏽‍🚒 firefighter medium skin tone|🧑🏽‍🤝‍🧑🏻 people holding hands medium skin tone light skin tone|🧑🏽‍🤝‍🧑🏼 people holding hands medium skin tone medium light skin tone|🧑🏽‍🤝‍🧑🏽 people holding hands medium skin tone|🧑🏽‍🤝‍🧑🏾 people holding hands medium skin tone medium dark skin tone|🧑🏽‍🤝‍🧑🏿 people holding hands medium skin tone dark skin tone|🧑🏽‍🦯 person with white cane medium skin tone|🧑🏽‍🦯‍➡️ person with white cane facing right medium skin tone|🧑🏽‍🦰 person medium skin tone red hair|🧑🏽‍🦱 person medium skin tone curly hair|🧑🏽‍🦲 person medium skin tone bald|🧑🏽‍🦳 person medium skin tone white hair|🧑🏽‍🦼 person in motorized wheelchair medium skin tone|🧑🏽‍🦼‍➡️ person in motorized wheelchair facing right medium skin tone|🧑🏽‍🦽 person in manual wheelchair medium skin tone|🧑🏽‍🦽‍➡️ person in manual wheelchair facing right medium skin tone|🧑🏾 person medium dark skin tone|🧑🏾‍⚕️ health worker medium dark skin tone|🧑🏾‍⚖️ judge medium dark skin tone|🧑🏾‍✈️ pilot medium dark skin tone|🧑🏾‍❤️‍💋‍🧑🏻 kiss person person medium dark skin tone light skin tone|🧑🏾‍❤️‍💋‍🧑🏼 kiss person person medium dark skin tone medium light skin tone|🧑🏾‍❤️‍💋‍🧑🏽 kiss person person medium dark skin tone medium skin tone|🧑🏾‍❤️‍💋‍🧑🏿 kiss person person medium dark skin tone dark skin tone|🧑🏾‍❤️‍🧑🏻 couple with heart person person medium dark skin tone light skin tone|🧑🏾‍❤️‍🧑🏼 couple with heart person person medium dark skin tone medium light skin tone|🧑🏾‍❤️‍🧑🏽 couple with heart person person medium dark skin tone medium skin tone|🧑🏾‍❤️‍🧑🏿 couple with heart person person medium dark skin tone dark skin tone|🧑🏾‍🌾 farmer medium dark skin tone|🧑🏾‍🍳 cook medium dark skin tone|🧑🏾‍🍼 person feeding baby medium dark skin tone|🧑🏾‍🎄 mx claus medium dark skin tone|🧑🏾‍🎓 student medium dark skin tone|🧑🏾‍🎤 singer medium dark skin tone|🧑🏾‍🎨 artist medium dark skin tone|🧑🏾‍🏫 teacher medium dark skin tone|🧑🏾‍🏭 factory worker medium dark skin tone|🧑🏾‍💻 technologist medium dark skin tone|🧑🏾‍💼 office worker medium dark skin tone|🧑🏾‍🔧 mechanic medium dark skin tone|🧑🏾‍🔬 scientist medium dark skin tone|🧑🏾‍🚀 astronaut medium dark skin tone|🧑🏾‍🚒 firefighter medium dark skin tone|🧑🏾‍🤝‍🧑🏻 people holding hands medium dark skin tone light skin tone|🧑🏾‍🤝‍🧑🏼 people holding hands medium dark skin tone medium light skin tone|🧑🏾‍🤝‍🧑🏽 people holding hands medium dark skin tone medium skin tone|🧑🏾‍🤝‍🧑🏾 people holding hands medium dark skin tone|🧑🏾‍🤝‍🧑🏿 people holding hands medium dark skin tone dark skin tone|🧑🏾‍🦯 person with white cane medium dark skin tone|🧑🏾‍🦯‍➡️ person with white cane facing right medium dark skin tone|🧑🏾‍🦰 person medium dark skin tone red hair|🧑🏾‍🦱 person medium dark skin tone curly hair|🧑🏾‍🦲 person medium dark skin tone bald|🧑🏾‍🦳 person medium dark skin tone white hair|🧑🏾‍🦼 person in motorized wheelchair medium dark skin tone|🧑🏾‍🦼‍➡️ person in motorized wheelchair facing right medium dark skin tone|🧑🏾‍🦽 person in manual wheelchair medium dark skin tone|🧑🏾‍🦽‍➡️ person in manual wheelchair facing right medium dark skin tone|🧑🏿 person dark skin tone|🧑🏿‍⚕️ health worker dark skin tone|🧑🏿‍⚖️ judge dark skin tone|🧑🏿‍✈️ pilot dark skin tone|🧑🏿‍❤️‍💋‍🧑🏻 kiss person person dark skin tone light skin tone|🧑🏿‍❤️‍💋‍🧑🏼 kiss person person dark skin tone medium light skin tone|🧑🏿‍❤️‍💋‍🧑🏽 kiss person person dark skin tone medium skin tone|🧑🏿‍❤️‍💋‍🧑🏾 kiss person person dark skin tone medium dark skin tone|🧑🏿‍❤️‍🧑🏻 couple with heart person person dark skin tone light skin tone|🧑🏿‍❤️‍🧑🏼 couple with heart person person dark skin tone medium light skin tone|🧑🏿‍❤️‍🧑🏽 couple with heart person person dark skin tone medium skin tone|🧑🏿‍❤️‍🧑🏾 couple with heart person person dark skin tone medium dark skin tone|🧑🏿‍🌾 farmer dark skin tone|🧑🏿‍🍳 cook dark skin tone|🧑🏿‍🍼 person feeding baby dark skin tone|🧑🏿‍🎄 mx claus dark skin tone|🧑🏿‍🎓 student dark skin tone|🧑🏿‍🎤 singer dark skin tone|🧑🏿‍🎨 artist dark skin tone|🧑🏿‍🏫 teacher dark skin tone|🧑🏿‍🏭 factory worker dark skin tone|🧑🏿‍💻 technologist dark skin tone|🧑🏿‍💼 office worker dark skin tone|🧑🏿‍🔧 mechanic dark skin tone|🧑🏿‍🔬 scientist dark skin tone|🧑🏿‍🚀 astronaut dark skin tone|🧑🏿‍🚒 firefighter dark skin tone|🧑🏿‍🤝‍🧑🏻 people holding hands dark skin tone light skin tone|🧑🏿‍🤝‍🧑🏼 people holding hands dark skin tone medium light skin tone|🧑🏿‍🤝‍🧑🏽 people holding hands dark skin tone medium skin tone|🧑🏿‍🤝‍🧑🏾 people holding hands dark skin tone medium dark skin tone|🧑🏿‍🤝‍🧑🏿 people holding hands dark skin tone|🧑🏿‍🦯 person with white cane dark skin tone|🧑🏿‍🦯‍➡️ person with white cane facing right dark skin tone|🧑🏿‍🦰 person dark skin tone red hair|🧑🏿‍🦱 person dark skin tone curly hair|🧑🏿‍🦲 person dark skin tone bald|🧑🏿‍🦳 person dark skin tone white hair|🧑🏿‍🦼 person in motorized wheelchair dark skin tone|🧑🏿‍🦼‍➡️ person in motorized wheelchair facing right dark skin tone|🧑🏿‍🦽 person in manual wheelchair dark skin tone|🧑🏿‍🦽‍➡️ person in manual wheelchair facing right dark skin tone|🧒 child|🧒🏻 child light skin tone|🧒🏼 child medium light skin tone|🧒🏽 child medium skin tone|🧒🏾 child medium dark skin tone|🧒🏿 child dark skin tone|🧓 older person   older adult|🧓🏻 older person light skin tone|🧓🏼 older person medium light skin tone|🧓🏽 older person medium skin tone|🧓🏾 older person medium dark skin tone|🧓🏿 older person dark skin tone|🧔 person beard   bearded person|🧔‍♀️ woman beard|🧔‍♂️ man beard|🧔🏻 person light skin tone beard|🧔🏻‍♀️ woman light skin tone beard|🧔🏻‍♂️ man light skin tone beard|🧔🏼 person medium light skin tone beard|🧔🏼‍♀️ woman medium light skin tone beard|🧔🏼‍♂️ man medium light skin tone beard|🧔🏽 person medium skin tone beard|🧔🏽‍♀️ woman medium skin tone beard|🧔🏽‍♂️ man medium skin tone beard|🧔🏾 person medium dark skin tone beard|🧔🏾‍♀️ woman medium dark skin tone beard|🧔🏾‍♂️ man medium dark skin tone beard|🧔🏿 person dark skin tone beard|🧔🏿‍♀️ woman dark skin tone beard|🧔🏿‍♂️ man dark skin tone beard|🧕 woman with headscarf|🧕🏻 woman with headscarf light skin tone|🧕🏼 woman with headscarf medium light skin tone|🧕🏽 woman with headscarf medium skin tone|🧕🏾 woman with headscarf medium dark skin tone|🧕🏿 woman with headscarf dark skin tone|🧖 person in steamy room   sauna person|🧖‍♀️ woman in steamy room   sauna woman|🧖‍♂️ man in steamy room   sauna man|🧖🏻 person in steamy room light skin tone|🧖🏻‍♀️ woman in steamy room light skin tone|🧖🏻‍♂️ man in steamy room light skin tone|🧖🏼 person in steamy room medium light skin tone|🧖🏼‍♀️ woman in steamy room medium light skin tone|🧖🏼‍♂️ man in steamy room medium light skin tone|🧖🏽 person in steamy room medium skin tone|🧖🏽‍♀️ woman in steamy room medium skin tone|🧖🏽‍♂️ man in steamy room medium skin tone|🧖🏾 person in steamy room medium dark skin tone|🧖🏾‍♀️ woman in steamy room medium dark skin tone|🧖🏾‍♂️ man in steamy room medium dark skin tone|🧖🏿 person in steamy room dark skin tone|🧖🏿‍♀️ woman in steamy room dark skin tone|🧖🏿‍♂️ man in steamy room dark skin tone|🧗 person climbing   climbing|🧗‍♀️ woman climbing   climbing woman|🧗‍♂️ man climbing   climbing man|🧗🏻 person climbing light skin tone|🧗🏻‍♀️ woman climbing light skin tone|🧗🏻‍♂️ man climbing light skin tone|🧗🏼 person climbing medium light skin tone|🧗🏼‍♀️ woman climbing medium light skin tone|🧗🏼‍♂️ man climbing medium light skin tone|🧗🏽 person climbing medium skin tone|🧗🏽‍♀️ woman climbing medium skin tone|🧗🏽‍♂️ man climbing medium skin tone|🧗🏾 person climbing medium dark skin tone|🧗🏾‍♀️ woman climbing medium dark skin tone|🧗🏾‍♂️ man climbing medium dark skin tone|🧗🏿 person climbing dark skin tone|🧗🏿‍♀️ woman climbing dark skin tone|🧗🏿‍♂️ man climbing dark skin tone|🧘 person in lotus position   lotus position|🧘‍♀️ woman in lotus position   lotus position woman|🧘‍♂️ man in lotus position   lotus position man|🧘🏻 person in lotus position light skin tone|🧘🏻‍♀️ woman in lotus position light skin tone|🧘🏻‍♂️ man in lotus position light skin tone|🧘🏼 person in lotus position medium light skin tone|🧘🏼‍♀️ woman in lotus position medium light skin tone|🧘🏼‍♂️ man in lotus position medium light skin tone|🧘🏽 person in lotus position medium skin tone|🧘🏽‍♀️ woman in lotus position medium skin tone|🧘🏽‍♂️ man in lotus position medium skin tone|🧘🏾 person in lotus position medium dark skin tone|🧘🏾‍♀️ woman in lotus position medium dark skin tone|🧘🏾‍♂️ man in lotus position medium dark skin tone|🧘🏿 person in lotus position dark skin tone|🧘🏿‍♀️ woman in lotus position dark skin tone|🧘🏿‍♂️ man in lotus position dark skin tone|🧙 mage|🧙‍♀️ woman mage   mage woman|🧙‍♂️ man mage   mage man|🧙🏻 mage light skin tone|🧙🏻‍♀️ woman mage light skin tone|🧙🏻‍♂️ man mage light skin tone|🧙🏼 mage medium light skin tone|🧙🏼‍♀️ woman mage medium light skin tone|🧙🏼‍♂️ man mage medium light skin tone|🧙🏽 mage medium skin tone|🧙🏽‍♀️ woman mage medium skin tone|🧙🏽‍♂️ man mage medium skin tone|🧙🏾 mage medium dark skin tone|🧙🏾‍♀️ woman mage medium dark skin tone|🧙🏾‍♂️ man mage medium dark skin tone|🧙🏿 mage dark skin tone|🧙🏿‍♀️ woman mage dark skin tone|🧙🏿‍♂️ man mage dark skin tone|🧚 fairy|🧚‍♀️ woman fairy   fairy woman|🧚‍♂️ man fairy   fairy man|🧚🏻 fairy light skin tone|🧚🏻‍♀️ woman fairy light skin tone|🧚🏻‍♂️ man fairy light skin tone|🧚🏼 fairy medium light skin tone|🧚🏼‍♀️ woman fairy medium light skin tone|🧚🏼‍♂️ man fairy medium light skin tone|🧚🏽 fairy medium skin tone|🧚🏽‍♀️ woman fairy medium skin tone|🧚🏽‍♂️ man fairy medium skin tone|🧚🏾 fairy medium dark skin tone|🧚🏾‍♀️ woman fairy medium dark skin tone|🧚🏾‍♂️ man fairy medium dark skin tone|🧚🏿 fairy dark skin tone|🧚🏿‍♀️ woman fairy dark skin tone|🧚🏿‍♂️ man fairy dark skin tone|🧛 vampire|🧛‍♀️ woman vampire   vampire woman|🧛‍♂️ man vampire   vampire man|🧛🏻 vampire light skin tone|🧛🏻‍♀️ woman vampire light skin tone|🧛🏻‍♂️ man vampire light skin tone|🧛🏼 vampire medium light skin tone|🧛🏼‍♀️ woman vampire medium light skin tone|🧛🏼‍♂️ man vampire medium light skin tone|🧛🏽 vampire medium skin tone|🧛🏽‍♀️ woman vampire medium skin tone|🧛🏽‍♂️ man vampire medium skin tone|🧛🏾 vampire medium dark skin tone|🧛🏾‍♀️ woman vampire medium dark skin tone|🧛🏾‍♂️ man vampire medium dark skin tone|🧛🏿 vampire dark skin tone|🧛🏿‍♀️ woman vampire dark skin tone|🧛🏿‍♂️ man vampire dark skin tone|🧜 merperson|🧜‍♀️ mermaid|🧜‍♂️ merman|🧜🏻 merperson light skin tone|🧜🏻‍♀️ mermaid light skin tone|🧜🏻‍♂️ merman light skin tone|🧜🏼 merperson medium light skin tone|🧜🏼‍♀️ mermaid medium light skin tone|🧜🏼‍♂️ merman medium light skin tone|🧜🏽 merperson medium skin tone|🧜🏽‍♀️ mermaid medium skin tone|🧜🏽‍♂️ merman medium skin tone|🧜🏾 merperson medium dark skin tone|🧜🏾‍♀️ mermaid medium dark skin tone|🧜🏾‍♂️ merman medium dark skin tone|🧜🏿 merperson dark skin tone|🧜🏿‍♀️ mermaid dark skin tone|🧜🏿‍♂️ merman dark skin tone|🧝 elf|🧝‍♀️ woman elf   elf woman|🧝‍♂️ man elf   elf man|🧝🏻 elf light skin tone|🧝🏻‍♀️ woman elf light skin tone|🧝🏻‍♂️ man elf light skin tone|🧝🏼 elf medium light skin tone|🧝🏼‍♀️ woman elf medium light skin tone|🧝🏼‍♂️ man elf medium light skin tone|🧝🏽 elf medium skin tone|🧝🏽‍♀️ woman elf medium skin tone|🧝🏽‍♂️ man elf medium skin tone|🧝🏾 elf medium dark skin tone|🧝🏾‍♀️ woman elf medium dark skin tone|🧝🏾‍♂️ man elf medium dark skin tone|🧝🏿 elf dark skin tone|🧝🏿‍♀️ woman elf dark skin tone|🧝🏿‍♂️ man elf dark skin tone|🧞 genie|🧞‍♀️ woman genie   genie woman|🧞‍♂️ man genie   genie man|🧟 zombie|🧟‍♀️ woman zombie   zombie woman|🧟‍♂️ man zombie   zombie man|🧠 brain|🧡 orange heart|🧢 billed cap|🧣 scarf|🧤 gloves|🧥 coat|🧦 socks|🧧 red envelope|🧨 firecracker|🧩 puzzle piece   jigsaw|🧪 test tube|🧫 petri dish|🧬 dna|🧭 compass|🧮 abacus|🧯 fire extinguisher|🧰 toolbox|🧱 brick   bricks|🧲 magnet|🧳 luggage|🧴 lotion bottle|🧵 thread|🧶 yarn|🧷 safety pin|🧸 teddy bear|🧹 broom|🧺 basket|🧻 roll of paper|🧼 soap|🧽 sponge|🧾 receipt|🧿 nazar amulet|#️⃣ keycap    hash|*️⃣ keycap    asterisk|0️⃣ keycap 0   zero|1️⃣ keycap 1   one|2️⃣ keycap 2   two|3️⃣ keycap 3   three|4️⃣ keycap 4   four|5️⃣ keycap 5   five|6️⃣ keycap 6   six|7️⃣ keycap 7   seven|8️⃣ keycap 8   eight|9️⃣ keycap 9   nine|©️ copyright|®️ registered|‼️ double exclamation mark   bangbang|⁉️ exclamation question mark   interrobang|™️ trade mark   tm|ℹ️ information   information source|↔️ left right arrow   left right arrow|↕️ up down arrow   arrow up down   up down arrow|↖️ up left arrow   arrow upper left   up left arrow|↗️ up right arrow   arrow upper right   up right arrow|↘️ down right arrow   arrow lower right   down right arrow|↙️ down left arrow   arrow lower left   down left arrow|↩️ right arrow curving left   leftwards arrow with hook|↪️ left arrow curving right   arrow right hook|⌚ watch|⌛ hourglass done   hourglass|⌨️ keyboard|⏏️ eject button   eject symbol|⏩ fast forward button   fast forward   fast forward button|⏪ fast reverse button   rewind|⏫ fast up button   arrow double up|⏬ fast down button   arrow double down|⏭️ next track button   black right pointing double triangle with vertical bar|⏮️ last track button   previous track button   black left pointing double triangle with vertical bar|⏯️ play or pause button   black right pointing triangle with double vertical bar|⏰ alarm clock|⏱️ stopwatch|⏲️ timer clock|⏳ hourglass not done   hourglass flowing sand|⏸️ pause button   double vertical bar|⏹️ stop button   black square for stop|⏺️ record button   black circle for record|Ⓜ️ circled m   m   circled m|▪️ black small square|▫️ white small square|▶️ play button   arrow forward|◀️ reverse button   arrow backward|◻️ white medium square|◼️ black medium square|◽ white medium small square   white medium small square|◾ black medium small square   black medium small square|☀️ sun   sunny|☁️ cloud|☂️ umbrella   open umbrella|☃️ snowman   snowman with snow|☄️ comet|☎️ telephone   phone|☑️ check box with check   ballot box with check|☔ umbrella with rain drops   umbrella|☕ hot beverage   coffee|☘️ shamrock|☝️ index pointing up   point up|☝🏻 index pointing up light skin tone|☝🏼 index pointing up medium light skin tone|☝🏽 index pointing up medium skin tone|☝🏾 index pointing up medium dark skin tone|☝🏿 index pointing up dark skin tone|☠️ skull and crossbones|☢️ radioactive   radioactive sign|☣️ biohazard   biohazard sign|☦️ orthodox cross|☪️ star and crescent|☮️ peace symbol|☯️ yin yang|☸️ wheel of dharma|☹️ frowning face   white frowning face|☺️ smiling face   relaxed|♀️ female sign|♂️ male sign|♈ aries   aries|♉ taurus   taurus|♊ gemini   gemini|♋ cancer   cancer|♌ leo   leo|♍ virgo   virgo|♎ libra   libra|♏ scorpio   scorpius   scorpio|♐ sagittarius   sagittarius|♑ capricorn   capricorn|♒ aquarius   aquarius|♓ pisces   pisces|♟️ chess pawn|♠️ spade suit   spades|♣️ club suit   clubs|♥️ heart suit   hearts|♦️ diamond suit   diamonds|♨️ hot springs   hotsprings|♻️ recycling symbol   recycle|♾️ infinity|♿ wheelchair symbol   wheelchair|⚒️ hammer and pick|⚓ anchor|⚔️ crossed swords|⚕️ medical symbol|⚖️ balance scale   scales|⚗️ alembic|⚙️ gear|⚛️ atom symbol|⚜️ fleur de lis   fleur de lis|⚠️ warning|⚡ high voltage   zap|⚧️ transgender symbol|⚪ white circle|⚫ black circle|⚰️ coffin|⚱️ funeral urn|⚽ soccer ball   soccer|⚾ baseball|⛄ snowman without snow   snowman|⛅ sun behind cloud   partly sunny|⛈️ cloud with lightning and rain   thunder cloud and rain|⛎ ophiuchus   ophiuchus|⛏️ pick|⛑️ rescue worker s helmet   helmet with white cross   rescue worker helmet   rescue workers helmet|⛓️ chains|⛓️‍💥 broken chain|⛔ no entry|⛩️ shinto shrine|⛪ church|⛰️ mountain|⛱️ umbrella on ground   parasol on ground|⛲ fountain|⛳ flag in hole   golf|⛴️ ferry|⛵ sailboat   boat|⛷️ skier|⛸️ ice skate|⛹️ person bouncing ball   bouncing ball person   person with ball|⛹️‍♀️ woman bouncing ball   basketball woman   bouncing ball woman|⛹️‍♂️ man bouncing ball   basketball man   bouncing ball man|⛹🏻 person bouncing ball light skin tone|⛹🏻‍♀️ woman bouncing ball light skin tone|⛹🏻‍♂️ man bouncing ball light skin tone|⛹🏼 person bouncing ball medium light skin tone|⛹🏼‍♀️ woman bouncing ball medium light skin tone|⛹🏼‍♂️ man bouncing ball medium light skin tone|⛹🏽 person bouncing ball medium skin tone|⛹🏽‍♀️ woman bouncing ball medium skin tone|⛹🏽‍♂️ man bouncing ball medium skin tone|⛹🏾 person bouncing ball medium dark skin tone|⛹🏾‍♀️ woman bouncing ball medium dark skin tone|⛹🏾‍♂️ man bouncing ball medium dark skin tone|⛹🏿 person bouncing ball dark skin tone|⛹🏿‍♀️ woman bouncing ball dark skin tone|⛹🏿‍♂️ man bouncing ball dark skin tone|⛺ tent|⛽ fuel pump   fuelpump|✂️ scissors|✅ check mark button   white check mark|✈️ airplane|✉️ envelope|✊ raised fist   fist   fist raised|✊🏻 raised fist light skin tone|✊🏼 raised fist medium light skin tone|✊🏽 raised fist medium skin tone|✊🏾 raised fist medium dark skin tone|✊🏿 raised fist dark skin tone|✋ raised hand   hand|✋🏻 raised hand light skin tone|✋🏼 raised hand medium light skin tone|✋🏽 raised hand medium skin tone|✋🏾 raised hand medium dark skin tone|✋🏿 raised hand dark skin tone|✌️ victory hand   v|✌🏻 victory hand light skin tone|✌🏼 victory hand medium light skin tone|✌🏽 victory hand medium skin tone|✌🏾 victory hand medium dark skin tone|✌🏿 victory hand dark skin tone|✍️ writing hand|✍🏻 writing hand light skin tone|✍🏼 writing hand medium light skin tone|✍🏽 writing hand medium skin tone|✍🏾 writing hand medium dark skin tone|✍🏿 writing hand dark skin tone|✏️ pencil   pencil2|✒️ black nib|✔️ check mark   heavy check mark|✖️ multiply   heavy multiplication x|✝️ latin cross|✡️ star of david   star of david|✨ sparkles|✳️ eight spoked asterisk   eight spoked asterisk|✴️ eight pointed star   eight pointed black star   eight pointed star|❄️ snowflake|❇️ sparkle|❌ cross mark   x|❎ cross mark button   negative squared cross mark|❓ red question mark   question|❔ white question mark   grey question|❕ white exclamation mark   grey exclamation|❗ red exclamation mark   heavy exclamation mark   exclamation|❣️ heart exclamation   heavy heart exclamation   heavy heart exclamation mark ornament|❤️ red heart   heart|❤️‍🔥 heart on fire|❤️‍🩹 mending heart|➕ plus   heavy plus sign|➖ minus   heavy minus sign|➗ divide   heavy division sign|➡️ right arrow   arrow right|➰ curly loop|➿ double curly loop   loop|⤴️ right arrow curving up   arrow heading up|⤵️ right arrow curving down   arrow heading down|⬅️ left arrow   arrow left|⬆️ up arrow   arrow up|⬇️ down arrow   arrow down|⬛ black large square|⬜ white large square|⭐ star|⭕ hollow red circle   o|〰️ wavy dash|〽️ part alternation mark|㊗️ japanese congratulations button   congratulations   japanese congratulations button|㊙️ japanese secret button   secret   japanese secret button|🀄 mahjong red dragon   mahjong|🃏 joker   black joker|🅰️ a button  blood type   a   a button blood type|🅱️ b button  blood type   b   b button blood type|🅾️ o button  blood type   o2   o button blood type|🅿️ p button   parking   p button|🆎 ab button  blood type   ab   ab button blood type|🆑 cl button   cl   cl button|🆒 cool button   cool   cool button|🆓 free button   free   free button|🆔 id button   id   id button|🆕 new button   new   new button|🆖 ng button   ng   ng button|🆗 ok button   ok   ok button|🆘 sos button   sos   sos button|🆙 up  button   up   up button|🆚 vs button   vs   vs button|🈁 japanese here button   koko   japanese here button|🈂️ japanese service charge button   sa   japanese service charge button|🈚 japanese free of charge button   u7121   japanese free of charge button|🈯 japanese reserved button   u6307   japanese reserved button|🈲 japanese prohibited button   u7981   japanese prohibited button|🈳 japanese vacancy button   u7a7a   japanese vacancy button|🈴 japanese passing grade button   u5408   japanese passing grade button|🈵 japanese no vacancy button   u6e80   japanese no vacancy button|🈶 japanese not free of charge button   u6709   japanese not free of charge button|🈷️ japanese monthly amount button   u6708   japanese monthly amount button|🈸 japanese application button   u7533   japanese application button|🈹 japanese discount button   u5272   japanese discount button|🈺 japanese open for business button   u55b6   japanese open for business button|🉐 japanese bargain button   ideograph advantage   japanese bargain button|🉑 japanese acceptable button   accept   japanese acceptable button|🌀 cyclone|🌁 foggy|🌂 closed umbrella|🌃 night with stars|🌄 sunrise over mountains|🌅 sunrise|🌆 cityscape at dusk   city sunset|🌇 sunset   city sunrise|🌈 rainbow|🌉 bridge at night|🌊 water wave   ocean|🌋 volcano|🌌 milky way|🌍 globe showing europe africa   earth africa   globe showing europe africa|🌎 globe showing americas   earth americas   globe showing americas|🌏 globe showing asia australia   earth asia   globe showing asia australia|🌐 globe with meridians|🌑 new moon|🌒 waxing crescent moon|🌓 first quarter moon|🌔 waxing gibbous moon   moon|🌕 full moon|🌖 waning gibbous moon|🌗 last quarter moon|🌘 waning crescent moon|🌙 crescent moon|🌚 new moon face   new moon with face|🌛 first quarter moon face   first quarter moon with face|🌜 last quarter moon face   last quarter moon with face|🌝 full moon face   full moon with face|🌞 sun with face|🌟 glowing star   star2|🌠 shooting star   stars|🌡️ thermometer|🌤️ sun behind small cloud   white sun with small cloud|🌥️ sun behind large cloud   white sun behind cloud|🌦️ sun behind rain cloud   white sun behind cloud with rain|🌧️ cloud with rain|🌨️ cloud with snow|🌩️ cloud with lightning|🌪️ tornado   cloud with tornado|🌫️ fog|🌬️ wind face   wind blowing face|🌭 hot dog   hotdog|🌮 taco|🌯 burrito|🌰 chestnut|🌱 seedling|🌲 evergreen tree|🌳 deciduous tree|🌴 palm tree|🌵 cactus|🌶️ hot pepper|🌷 tulip|🌸 cherry blossom|🌹 rose|🌺 hibiscus|🌻 sunflower|🌼 blossom|🌽 ear of corn   corn|🌾 sheaf of rice   ear of rice|🌿 herb|🍀 four leaf clover|🍁 maple leaf|🍂 fallen leaf|🍃 leaf fluttering in wind   leaves|🍄 mushroom|🍄‍🟫 brown mushroom|🍅 tomato|🍆 eggplant|🍇 grapes|🍈 melon|🍉 watermelon|🍊 tangerine   orange   mandarin|🍋 lemon|🍋‍🟩 lime|🍌 banana|🍍 pineapple|🍎 red apple   apple|🍏 green apple|🍐 pear|🍑 peach|🍒 cherries|🍓 strawberry|🍔 hamburger|🍕 pizza|🍖 meat on bone|🍗 poultry leg|🍘 rice cracker|🍙 rice ball|🍚 cooked rice   rice|🍛 curry rice   curry|🍜 steaming bowl   ramen|🍝 spaghetti|🍞 bread|🍟 french fries   fries|🍠 roasted sweet potato   sweet potato|🍡 dango|🍢 oden|🍣 sushi|🍤 fried shrimp|🍥 fish cake with swirl   fish cake|🍦 soft ice cream   icecream|🍧 shaved ice|🍨 ice cream|🍩 doughnut|🍪 cookie|🍫 chocolate bar|🍬 candy|🍭 lollipop|🍮 custard|🍯 honey pot|🍰 shortcake   cake|🍱 bento box   bento|🍲 pot of food   stew|🍳 cooking   egg   fried egg|🍴 fork and knife|🍵 teacup without handle   tea|🍶 sake|🍷 wine glass|🍸 cocktail glass   cocktail|🍹 tropical drink|🍺 beer mug   beer|🍻 clinking beer mugs   beers|🍼 baby bottle|🍽️ fork and knife with plate   plate with cutlery|🍾 bottle with popping cork   champagne|🍿 popcorn|🎀 ribbon|🎁 wrapped gift   gift|🎂 birthday cake   birthday|🎃 jack o lantern   jack o lantern|🎄 christmas tree   christmas tree|🎅 santa claus   santa   santa claus|🎅🏻 santa claus light skin tone|🎅🏼 santa claus medium light skin tone|🎅🏽 santa claus medium skin tone|🎅🏾 santa claus medium dark skin tone|🎅🏿 santa claus dark skin tone|🎆 fireworks|🎇 sparkler|🎈 balloon|🎉 party popper   tada|🎊 confetti ball|🎋 tanabata tree|🎌 crossed flags|🎍 pine decoration   bamboo|🎎 japanese dolls   dolls   japanese dolls|🎏 carp streamer   flags|🎐 wind chime|🎑 moon viewing ceremony   rice scene|🎒 backpack   school satchel|🎓 graduation cap   mortar board|🎖️ military medal   medal military|🎗️ reminder ribbon|🎙️ studio microphone|🎚️ level slider|🎛️ control knobs|🎞️ film frames   film strip|🎟️ admission tickets   tickets|🎠 carousel horse|🎡 ferris wheel|🎢 roller coaster|🎣 fishing pole   fishing pole and fish|🎤 microphone|🎥 movie camera|🎦 cinema|🎧 headphone   headphones|🎨 artist palette   art|🎩 top hat   tophat|🎪 circus tent|🎫 ticket|🎬 clapper board   clapper|🎭 performing arts|🎮 video game|🎯 bullseye   dart|🎰 slot machine|🎱 pool 8 ball   8ball|🎲 game die|🎳 bowling|🎴 flower playing cards|🎵 musical note|🎶 musical notes   notes|🎷 saxophone|🎸 guitar|🎹 musical keyboard|🎺 trumpet|🎻 violin|🎼 musical score|🎽 running shirt   running shirt with sash|🎾 tennis|🎿 skis   ski|🏀 basketball|🏁 chequered flag   checkered flag|🏂 snowboarder|🏂🏻 snowboarder light skin tone|🏂🏼 snowboarder medium light skin tone|🏂🏽 snowboarder medium skin tone|🏂🏾 snowboarder medium dark skin tone|🏂🏿 snowboarder dark skin tone|🏃 person running   runner   running|🏃‍♀️ woman running   running woman|🏃‍♀️‍➡️ woman running facing right|🏃‍♂️ man running   running man|🏃‍♂️‍➡️ man running facing right|🏃‍➡️ person running facing right|🏃🏻 person running light skin tone|🏃🏻‍♀️ woman running light skin tone|🏃🏻‍♀️‍➡️ woman running facing right light skin tone|🏃🏻‍♂️ man running light skin tone|🏃🏻‍♂️‍➡️ man running facing right light skin tone|🏃🏻‍➡️ person running facing right light skin tone|🏃🏼 person running medium light skin tone|🏃🏼‍♀️ woman running medium light skin tone|🏃🏼‍♀️‍➡️ woman running facing right medium light skin tone|🏃🏼‍♂️ man running medium light skin tone|🏃🏼‍♂️‍➡️ man running facing right medium light skin tone|🏃🏼‍➡️ person running facing right medium light skin tone|🏃🏽 person running medium skin tone|🏃🏽‍♀️ woman running medium skin tone|🏃🏽‍♀️‍➡️ woman running facing right medium skin tone|🏃🏽‍♂️ man running medium skin tone|🏃🏽‍♂️‍➡️ man running facing right medium skin tone|🏃🏽‍➡️ person running facing right medium skin tone|🏃🏾 person running medium dark skin tone|🏃🏾‍♀️ woman running medium dark skin tone|🏃🏾‍♀️‍➡️ woman running facing right medium dark skin tone|🏃🏾‍♂️ man running medium dark skin tone|🏃🏾‍♂️‍➡️ man running facing right medium dark skin tone|🏃🏾‍➡️ person running facing right medium dark skin tone|🏃🏿 person running dark skin tone|🏃🏿‍♀️ woman running dark skin tone|🏃🏿‍♀️‍➡️ woman running facing right dark skin tone|🏃🏿‍♂️ man running dark skin tone|🏃🏿‍♂️‍➡️ man running facing right dark skin tone|🏃🏿‍➡️ person running facing right dark skin tone|🏄 person surfing   surfer|🏄‍♀️ woman surfing   surfing woman|🏄‍♂️ man surfing   surfing man|🏄🏻 person surfing light skin tone|🏄🏻‍♀️ woman surfing light skin tone|🏄🏻‍♂️ man surfing light skin tone|🏄🏼 person surfing medium light skin tone|🏄🏼‍♀️ woman surfing medium light skin tone|🏄🏼‍♂️ man surfing medium light skin tone|🏄🏽 person surfing medium skin tone|🏄🏽‍♀️ woman surfing medium skin tone|🏄🏽‍♂️ man surfing medium skin tone|🏄🏾 person surfing medium dark skin tone|🏄🏾‍♀️ woman surfing medium dark skin tone|🏄🏾‍♂️ man surfing medium dark skin tone|🏄🏿 person surfing dark skin tone|🏄🏿‍♀️ woman surfing dark skin tone|🏄🏿‍♂️ man surfing dark skin tone|🏅 sports medal   medal sports|🏆 trophy|🏇 horse racing|🏇🏻 horse racing light skin tone|🏇🏼 horse racing medium light skin tone|🏇🏽 horse racing medium skin tone|🏇🏾 horse racing medium dark skin tone|🏇🏿 horse racing dark skin tone|🏈 american football   football|🏉 rugby football|🏊 person swimming   swimmer|🏊‍♀️ woman swimming   swimming woman|🏊‍♂️ man swimming   swimming man|🏊🏻 person swimming light skin tone|🏊🏻‍♀️ woman swimming light skin tone|🏊🏻‍♂️ man swimming light skin tone|🏊🏼 person swimming medium light skin tone|🏊🏼‍♀️ woman swimming medium light skin tone|🏊🏼‍♂️ man swimming medium light skin tone|🏊🏽 person swimming medium skin tone|🏊🏽‍♀️ woman swimming medium skin tone|🏊🏽‍♂️ man swimming medium skin tone|🏊🏾 person swimming medium dark skin tone|🏊🏾‍♀️ woman swimming medium dark skin tone|🏊🏾‍♂️ man swimming medium dark skin tone|🏊🏿 person swimming dark skin tone|🏊🏿‍♀️ woman swimming dark skin tone|🏊🏿‍♂️ man swimming dark skin tone|🏋️ person lifting weights   weight lifting   weight lifter|🏋️‍♀️ woman lifting weights   weight lifting woman|🏋️‍♂️ man lifting weights   weight lifting man|🏋🏻 person lifting weights light skin tone|🏋🏻‍♀️ woman lifting weights light skin tone|🏋🏻‍♂️ man lifting weights light skin tone|🏋🏼 person lifting weights medium light skin tone|🏋🏼‍♀️ woman lifting weights medium light skin tone|🏋🏼‍♂️ man lifting weights medium light skin tone|🏋🏽 person lifting weights medium skin tone|🏋🏽‍♀️ woman lifting weights medium skin tone|🏋🏽‍♂️ man lifting weights medium skin tone|🏋🏾 person lifting weights medium dark skin tone|🏋🏾‍♀️ woman lifting weights medium dark skin tone|🏋🏾‍♂️ man lifting weights medium dark skin tone|🏋🏿 person lifting weights dark skin tone|🏋🏿‍♀️ woman lifting weights dark skin tone|🏋🏿‍♂️ man lifting weights dark skin tone|🏌️ person golfing   golfing   golfer|🏌️‍♀️ woman golfing   golfing woman|🏌️‍♂️ man golfing   golfing man|🏌🏻 person golfing light skin tone|🏌🏻‍♀️ woman golfing light skin tone|🏌🏻‍♂️ man golfing light skin tone|🏌🏼 person golfing medium light skin tone|🏌🏼‍♀️ woman golfing medium light skin tone|🏌🏼‍♂️ man golfing medium light skin tone|🏌🏽 person golfing medium skin tone|🏌🏽‍♀️ woman golfing medium skin tone|🏌🏽‍♂️ man golfing medium skin tone|🏌🏾 person golfing medium dark skin tone|🏌🏾‍♀️ woman golfing medium dark skin tone|🏌🏾‍♂️ man golfing medium dark skin tone|🏌🏿 person golfing dark skin tone|🏌🏿‍♀️ woman golfing dark skin tone|🏌🏿‍♂️ man golfing dark skin tone|🏍️ motorcycle   racing motorcycle|🏎️ racing car|🏏 cricket game   cricket bat and ball|🏐 volleyball|🏑 field hockey   field hockey stick and ball|🏒 ice hockey   ice hockey stick and puck|🏓 ping pong   table tennis paddle and ball|🏔️ snow capped mountain   mountain snow   snow capped mountain|🏕️ camping|🏖️ beach with umbrella   beach umbrella|🏗️ building construction|🏘️ houses   house buildings|🏙️ cityscape|🏚️ derelict house   derelict house building|🏛️ classical building|🏜️ desert|🏝️ desert island|🏞️ national park|🏟️ stadium|🏠 house|🏡 house with garden|🏢 office building   office|🏣 japanese post office   post office   japanese post office|🏤 post office   european post office|🏥 hospital|🏦 bank|🏧 atm sign   atm   atm sign|🏨 hotel|🏩 love hotel|🏪 convenience store|🏫 school|🏬 department store|🏭 factory|🏮 red paper lantern   izakaya lantern   lantern|🏯 japanese castle   japanese castle|🏰 castle   european castle|🏳️ white flag   waving white flag|🏳️‍⚧️ transgender flag|🏳️‍🌈 rainbow flag|🏴 black flag   waving black flag|🏴‍☠️ pirate flag|🏴󠁧󠁢󠁥󠁮󠁧󠁿 england   england|🏴󠁧󠁢󠁳󠁣󠁴󠁿 scotland   scotland|🏴󠁧󠁢󠁷󠁬󠁳󠁿 wales   wales|🏵️ rosette|🏷️ label|🏸 badminton   badminton racquet and shuttlecock|🏹 bow and arrow|🏺 amphora|🐀 rat|🐁 mouse   mouse2|🐂 ox|🐃 water buffalo|🐄 cow   cow2|🐅 tiger   tiger2|🐆 leopard|🐇 rabbit   rabbit2|🐈 cat   cat2|🐈‍⬛ black cat|🐉 dragon|🐊 crocodile|🐋 whale   whale2|🐌 snail|🐍 snake|🐎 horse   racehorse|🐏 ram|🐐 goat|🐑 ewe   sheep|🐒 monkey|🐓 rooster|🐔 chicken|🐕 dog   dog2|🐕‍🦺 service dog|🐖 pig   pig2|🐗 boar|🐘 elephant|🐙 octopus|🐚 spiral shell   shell|🐛 bug|🐜 ant|🐝 honeybee   bee|🐞 lady beetle   beetle|🐟 fish|🐠 tropical fish|🐡 blowfish|🐢 turtle|🐣 hatching chick|🐤 baby chick|🐥 front facing baby chick   hatched chick   front facing baby chick|🐦 bird|🐦‍⬛ black bird   raven   crow   rook|🐦‍🔥 phoenix|🐧 penguin|🐨 koala|🐩 poodle|🐪 camel   dromedary camel|🐫 two hump camel   camel   two hump camel|🐬 dolphin   flipper|🐭 mouse face   mouse|🐮 cow face   cow|🐯 tiger face   tiger|🐰 rabbit face   rabbit|🐱 cat face   cat|🐲 dragon face|🐳 spouting whale   whale|🐴 horse face   horse|🐵 monkey face|🐶 dog face   dog|🐷 pig face   pig|🐸 frog|🐹 hamster|🐺 wolf|🐻 bear|🐻‍❄️ polar bear|🐼 panda   panda face|🐽 pig nose|🐾 paw prints   feet|🐿️ chipmunk|👀 eyes|👁️ eye|👁️‍🗨️ eye in speech bubble   eye speech bubble|👂 ear|👂🏻 ear light skin tone|👂🏼 ear medium light skin tone|👂🏽 ear medium skin tone|👂🏾 ear medium dark skin tone|👂🏿 ear dark skin tone|👃 nose|👃🏻 nose light skin tone|👃🏼 nose medium light skin tone|👃🏽 nose medium skin tone|👃🏾 nose medium dark skin tone|👃🏿 nose dark skin tone|👄 mouth   lips|👅 tongue|👆 backhand index pointing up   point up 2|👆🏻 backhand index pointing up light skin tone|👆🏼 backhand index pointing up medium light skin tone|👆🏽 backhand index pointing up medium skin tone|👆🏾 backhand index pointing up medium dark skin tone|👆🏿 backhand index pointing up dark skin tone|👇 backhand index pointing down   point down|👇🏻 backhand index pointing down light skin tone|👇🏼 backhand index pointing down medium light skin tone|👇🏽 backhand index pointing down medium skin tone|👇🏾 backhand index pointing down medium dark skin tone|👇🏿 backhand index pointing down dark skin tone|👈 backhand index pointing left   point left|👈🏻 backhand index pointing left light skin tone|👈🏼 backhand index pointing left medium light skin tone|👈🏽 backhand index pointing left medium skin tone|👈🏾 backhand index pointing left medium dark skin tone|👈🏿 backhand index pointing left dark skin tone|👉 backhand index pointing right   point right|👉🏻 backhand index pointing right light skin tone|👉🏼 backhand index pointing right medium light skin tone|👉🏽 backhand index pointing right medium skin tone|👉🏾 backhand index pointing right medium dark skin tone|👉🏿 backhand index pointing right dark skin tone|👊 oncoming fist   fist oncoming   punch   facepunch|👊🏻 oncoming fist light skin tone|👊🏼 oncoming fist medium light skin tone|👊🏽 oncoming fist medium skin tone|👊🏾 oncoming fist medium dark skin tone|👊🏿 oncoming fist dark skin tone|👋 waving hand   wave|👋🏻 waving hand light skin tone|👋🏼 waving hand medium light skin tone|👋🏽 waving hand medium skin tone|👋🏾 waving hand medium dark skin tone|👋🏿 waving hand dark skin tone|👌 ok hand   ok hand|👌🏻 ok hand light skin tone|👌🏼 ok hand medium light skin tone|👌🏽 ok hand medium skin tone|👌🏾 ok hand medium dark skin tone|👌🏿 ok hand dark skin tone|👍 thumbs up   thumbsup   1|👍🏻 thumbs up light skin tone|👍🏼 thumbs up medium light skin tone|👍🏽 thumbs up medium skin tone|👍🏾 thumbs up medium dark skin tone|👍🏿 thumbs up dark skin tone|👎 thumbs down   thumbsdown    1    1|👎🏻 thumbs down light skin tone|👎🏼 thumbs down medium light skin tone|👎🏽 thumbs down medium skin tone|👎🏾 thumbs down medium dark skin tone|👎🏿 thumbs down dark skin tone|👏 clapping hands   clap|👏🏻 clapping hands light skin tone|👏🏼 clapping hands medium light skin tone|👏🏽 clapping hands medium skin tone|👏🏾 clapping hands medium dark skin tone|👏🏿 clapping hands dark skin tone|👐 open hands|👐🏻 open hands light skin tone|👐🏼 open hands medium light skin tone|👐🏽 open hands medium skin tone|👐🏾 open hands medium dark skin tone|👐🏿 open hands dark skin tone|👑 crown|👒 woman s hat   womans hat|👓 glasses   eyeglasses|👔 necktie|👕 t shirt   tshirt   shirt   t shirt|👖 jeans|👗 dress|👘 kimono|👙 bikini|👚 woman s clothes   womans clothes|👛 purse|👜 handbag|👝 clutch bag   pouch|👞 man s shoe   mans shoe   shoe|👟 running shoe   athletic shoe|👠 high heeled shoe   high heel   high heeled shoe|👡 woman s sandal   sandal   womans sandal|👢 woman s boot   boot   womans boot|👣 footprints|👤 bust in silhouette|👥 busts in silhouette|👦 boy|👦🏻 boy light skin tone|👦🏼 boy medium light skin tone|👦🏽 boy medium skin tone|👦🏾 boy medium dark skin tone|👦🏿 boy dark skin tone|👧 girl|👧🏻 girl light skin tone|👧🏼 girl medium light skin tone|👧🏽 girl medium skin tone|👧🏾 girl medium dark skin tone|👧🏿 girl dark skin tone|👨 man|👨‍⚕️ man health worker|👨‍⚖️ man judge|👨‍✈️ man pilot|👨‍❤️‍👨 couple with heart man man|👨‍❤️‍💋‍👨 kiss man man   couplekiss man man|👨‍🌾 man farmer|👨‍🍳 man cook|👨‍🍼 man feeding baby|👨‍🎓 man student|👨‍🎤 man singer|👨‍🎨 man artist|👨‍🏫 man teacher|👨‍🏭 man factory worker|👨‍👦 family man boy|👨‍👦‍👦 family man boy boy|👨‍👧 family man girl|👨‍👧‍👦 family man girl boy|👨‍👧‍👧 family man girl girl|👨‍👨‍👦 family man man boy|👨‍👨‍👦‍👦 family man man boy boy|👨‍👨‍👧 family man man girl|👨‍👨‍👧‍👦 family man man girl boy|👨‍👨‍👧‍👧 family man man girl girl|👨‍👩‍👦 family man woman boy|👨‍👩‍👦‍👦 family man woman boy boy|👨‍👩‍👧 family man woman girl|👨‍👩‍👧‍👦 family man woman girl boy|👨‍👩‍👧‍👧 family man woman girl girl|👨‍💻 man technologist|👨‍💼 man office worker|👨‍🔧 man mechanic|👨‍🔬 man scientist|👨‍🚀 man astronaut|👨‍🚒 man firefighter|👨‍🦯 man with white cane   man with probing cane|👨‍🦯‍➡️ man with white cane facing right|👨‍🦰 man red hair   red haired man|👨‍🦱 man curly hair   curly haired man|👨‍🦲 man bald   bald man|👨‍🦳 man white hair   white haired man|👨‍🦼 man in motorized wheelchair|👨‍🦼‍➡️ man in motorized wheelchair facing right|👨‍🦽 man in manual wheelchair|👨‍🦽‍➡️ man in manual wheelchair facing right|👨🏻 man light skin tone|👨🏻‍⚕️ man health worker light skin tone|👨🏻‍⚖️ man judge light skin tone|👨🏻‍✈️ man pilot light skin tone|👨🏻‍❤️‍👨🏻 couple with heart man man light skin tone|👨🏻‍❤️‍👨🏼 couple with heart man man light skin tone medium light skin tone|👨🏻‍❤️‍👨🏽 couple with heart man man light skin tone medium skin tone|👨🏻‍❤️‍👨🏾 couple with heart man man light skin tone medium dark skin tone|👨🏻‍❤️‍👨🏿 couple with heart man man light skin tone dark skin tone|👨🏻‍❤️‍💋‍👨🏻 kiss man man light skin tone|👨🏻‍❤️‍💋‍👨🏼 kiss man man light skin tone medium light skin tone|👨🏻‍❤️‍💋‍👨🏽 kiss man man light skin tone medium skin tone|👨🏻‍❤️‍💋‍👨🏾 kiss man man light skin tone medium dark skin tone|👨🏻‍❤️‍💋‍👨🏿 kiss man man light skin tone dark skin tone|👨🏻‍🌾 man farmer light skin tone|👨🏻‍🍳 man cook light skin tone|👨🏻‍🍼 man feeding baby light skin tone|👨🏻‍🎓 man student light skin tone|👨🏻‍🎤 man singer light skin tone|👨🏻‍🎨 man artist light skin tone|👨🏻‍🏫 man teacher light skin tone|👨🏻‍🏭 man factory worker light skin tone|👨🏻‍💻 man technologist light skin tone|👨🏻‍💼 man office worker light skin tone|👨🏻‍🔧 man mechanic light skin tone|👨🏻‍🔬 man scientist light skin tone|👨🏻‍🚀 man astronaut light skin tone|👨🏻‍🚒 man firefighter light skin tone|👨🏻‍🤝‍👨🏼 men holding hands light skin tone medium light skin tone|👨🏻‍🤝‍👨🏽 men holding hands light skin tone medium skin tone|👨🏻‍🤝‍👨🏾 men holding hands light skin tone medium dark skin tone|👨🏻‍🤝‍👨🏿 men holding hands light skin tone dark skin tone|👨🏻‍🦯 man with white cane light skin tone|👨🏻‍🦯‍➡️ man with white cane facing right light skin tone|👨🏻‍🦰 man light skin tone red hair|👨🏻‍🦱 man light skin tone curly hair|👨🏻‍🦲 man light skin tone bald|👨🏻‍🦳 man light skin tone white hair|👨🏻‍🦼 man in motorized wheelchair light skin tone|👨🏻‍🦼‍➡️ man in motorized wheelchair facing right light skin tone|👨🏻‍🦽 man in manual wheelchair light skin tone|👨🏻‍🦽‍➡️ man in manual wheelchair facing right light skin tone|👨🏼 man medium light skin tone|👨🏼‍⚕️ man health worker medium light skin tone|👨🏼‍⚖️ man judge medium light skin tone|👨🏼‍✈️ man pilot medium light skin tone|👨🏼‍❤️‍👨🏻 couple with heart man man medium light skin tone light skin tone|👨🏼‍❤️‍👨🏼 couple with heart man man medium light skin tone|👨🏼‍❤️‍👨🏽 couple with heart man man medium light skin tone medium skin tone|👨🏼‍❤️‍👨🏾 couple with heart man man medium light skin tone medium dark skin tone|👨🏼‍❤️‍👨🏿 couple with heart man man medium light skin tone dark skin tone|👨🏼‍❤️‍💋‍👨🏻 kiss man man medium light skin tone light skin tone|👨🏼‍❤️‍💋‍👨🏼 kiss man man medium light skin tone|👨🏼‍❤️‍💋‍👨🏽 kiss man man medium light skin tone medium skin tone|👨🏼‍❤️‍💋‍👨🏾 kiss man man medium light skin tone medium dark skin tone|👨🏼‍❤️‍💋‍👨🏿 kiss man man medium light skin tone dark skin tone|👨🏼‍🌾 man farmer medium light skin tone|👨🏼‍🍳 man cook medium light skin tone|👨🏼‍🍼 man feeding baby medium light skin tone|👨🏼‍🎓 man student medium light skin tone|👨🏼‍🎤 man singer medium light skin tone|👨🏼‍🎨 man artist medium light skin tone|👨🏼‍🏫 man teacher medium light skin tone|👨🏼‍🏭 man factory worker medium light skin tone|👨🏼‍💻 man technologist medium light skin tone|👨🏼‍💼 man office worker medium light skin tone|👨🏼‍🔧 man mechanic medium light skin tone|👨🏼‍🔬 man scientist medium light skin tone|👨🏼‍🚀 man astronaut medium light skin tone|👨🏼‍🚒 man firefighter medium light skin tone|👨🏼‍🤝‍👨🏻 men holding hands medium light skin tone light skin tone|👨🏼‍🤝‍👨🏽 men holding hands medium light skin tone medium skin tone|👨🏼‍🤝‍👨🏾 men holding hands medium light skin tone medium dark skin tone|👨🏼‍🤝‍👨🏿 men holding hands medium light skin tone dark skin tone|👨🏼‍🦯 man with white cane medium light skin tone|👨🏼‍🦯‍➡️ man with white cane facing right medium light skin tone|👨🏼‍🦰 man medium light skin tone red hair|👨🏼‍🦱 man medium light skin tone curly hair|👨🏼‍🦲 man medium light skin tone bald|👨🏼‍🦳 man medium light skin tone white hair|👨🏼‍🦼 man in motorized wheelchair medium light skin tone|👨🏼‍🦼‍➡️ man in motorized wheelchair facing right medium light skin tone|👨🏼‍🦽 man in manual wheelchair medium light skin tone|👨🏼‍🦽‍➡️ man in manual wheelchair facing right medium light skin tone|👨🏽 man medium skin tone|👨🏽‍⚕️ man health worker medium skin tone|👨🏽‍⚖️ man judge medium skin tone|👨🏽‍✈️ man pilot medium skin tone|👨🏽‍❤️‍👨🏻 couple with heart man man medium skin tone light skin tone|👨🏽‍❤️‍👨🏼 couple with heart man man medium skin tone medium light skin tone|👨🏽‍❤️‍👨🏽 couple with heart man man medium skin tone|👨🏽‍❤️‍👨🏾 couple with heart man man medium skin tone medium dark skin tone|👨🏽‍❤️‍👨🏿 couple with heart man man medium skin tone dark skin tone|👨🏽‍❤️‍💋‍👨🏻 kiss man man medium skin tone light skin tone|👨🏽‍❤️‍💋‍👨🏼 kiss man man medium skin tone medium light skin tone|👨🏽‍❤️‍💋‍👨🏽 kiss man man medium skin tone|👨🏽‍❤️‍💋‍👨🏾 kiss man man medium skin tone medium dark skin tone|👨🏽‍❤️‍💋‍👨🏿 kiss man man medium skin tone dark skin tone|👨🏽‍🌾 man farmer medium skin tone|👨🏽‍🍳 man cook medium skin tone|👨🏽‍🍼 man feeding baby medium skin tone|👨🏽‍🎓 man student medium skin tone|👨🏽‍🎤 man singer medium skin tone|👨🏽‍🎨 man artist medium skin tone|👨🏽‍🏫 man teacher medium skin tone|👨🏽‍🏭 man factory worker medium skin tone|👨🏽‍💻 man technologist medium skin tone|👨🏽‍💼 man office worker medium skin tone|👨🏽‍🔧 man mechanic medium skin tone|👨🏽‍🔬 man scientist medium skin tone|👨🏽‍🚀 man astronaut medium skin tone|👨🏽‍🚒 man firefighter medium skin tone|👨🏽‍🤝‍👨🏻 men holding hands medium skin tone light skin tone|👨🏽‍🤝‍👨🏼 men holding hands medium skin tone medium light skin tone|👨🏽‍🤝‍👨🏾 men holding hands medium skin tone medium dark skin tone|👨🏽‍🤝‍👨🏿 men holding hands medium skin tone dark skin tone|👨🏽‍🦯 man with white cane medium skin tone|👨🏽‍🦯‍➡️ man with white cane facing right medium skin tone|👨🏽‍🦰 man medium skin tone red hair|👨🏽‍🦱 man medium skin tone curly hair|👨🏽‍🦲 man medium skin tone bald|👨🏽‍🦳 man medium skin tone white hair|👨🏽‍🦼 man in motorized wheelchair medium skin tone|👨🏽‍🦼‍➡️ man in motorized wheelchair facing right medium skin tone|👨🏽‍🦽 man in manual wheelchair medium skin tone|👨🏽‍🦽‍➡️ man in manual wheelchair facing right medium skin tone|👨🏾 man medium dark skin tone|👨🏾‍⚕️ man health worker medium dark skin tone|👨🏾‍⚖️ man judge medium dark skin tone|👨🏾‍✈️ man pilot medium dark skin tone|👨🏾‍❤️‍👨🏻 couple with heart man man medium dark skin tone light skin tone|👨🏾‍❤️‍👨🏼 couple with heart man man medium dark skin tone medium light skin tone|👨🏾‍❤️‍👨🏽 couple with heart man man medium dark skin tone medium skin tone|👨🏾‍❤️‍👨🏾 couple with heart man man medium dark skin tone|👨🏾‍❤️‍👨🏿 couple with heart man man medium dark skin tone dark skin tone|👨🏾‍❤️‍💋‍👨🏻 kiss man man medium dark skin tone light skin tone|👨🏾‍❤️‍💋‍👨🏼 kiss man man medium dark skin tone medium light skin tone|👨🏾‍❤️‍💋‍👨🏽 kiss man man medium dark skin tone medium skin tone|👨🏾‍❤️‍💋‍👨🏾 kiss man man medium dark skin tone|👨🏾‍❤️‍💋‍👨🏿 kiss man man medium dark skin tone dark skin tone|👨🏾‍🌾 man farmer medium dark skin tone|👨🏾‍🍳 man cook medium dark skin tone|👨🏾‍🍼 man feeding baby medium dark skin tone|👨🏾‍🎓 man student medium dark skin tone|👨🏾‍🎤 man singer medium dark skin tone|👨🏾‍🎨 man artist medium dark skin tone|👨🏾‍🏫 man teacher medium dark skin tone|👨🏾‍🏭 man factory worker medium dark skin tone|👨🏾‍💻 man technologist medium dark skin tone|👨🏾‍💼 man office worker medium dark skin tone|👨🏾‍🔧 man mechanic medium dark skin tone|👨🏾‍🔬 man scientist medium dark skin tone|👨🏾‍🚀 man astronaut medium dark skin tone|👨🏾‍🚒 man firefighter medium dark skin tone|👨🏾‍🤝‍👨🏻 men holding hands medium dark skin tone light skin tone|👨🏾‍🤝‍👨🏼 men holding hands medium dark skin tone medium light skin tone|👨🏾‍🤝‍👨🏽 men holding hands medium dark skin tone medium skin tone|👨🏾‍🤝‍👨🏿 men holding hands medium dark skin tone dark skin tone|👨🏾‍🦯 man with white cane medium dark skin tone|👨🏾‍🦯‍➡️ man with white cane facing right medium dark skin tone|👨🏾‍🦰 man medium dark skin tone red hair|👨🏾‍🦱 man medium dark skin tone curly hair|👨🏾‍🦲 man medium dark skin tone bald|👨🏾‍🦳 man medium dark skin tone white hair|👨🏾‍🦼 man in motorized wheelchair medium dark skin tone|👨🏾‍🦼‍➡️ man in motorized wheelchair facing right medium dark skin tone|👨🏾‍🦽 man in manual wheelchair medium dark skin tone|👨🏾‍🦽‍➡️ man in manual wheelchair facing right medium dark skin tone|👨🏿 man dark skin tone|👨🏿‍⚕️ man health worker dark skin tone|👨🏿‍⚖️ man judge dark skin tone|👨🏿‍✈️ man pilot dark skin tone|👨🏿‍❤️‍👨🏻 couple with heart man man dark skin tone light skin tone|👨🏿‍❤️‍👨🏼 couple with heart man man dark skin tone medium light skin tone|👨🏿‍❤️‍👨🏽 couple with heart man man dark skin tone medium skin tone|👨🏿‍❤️‍👨🏾 couple with heart man man dark skin tone medium dark skin tone|👨🏿‍❤️‍👨🏿 couple with heart man man dark skin tone|👨🏿‍❤️‍💋‍👨🏻 kiss man man dark skin tone light skin tone|👨🏿‍❤️‍💋‍👨🏼 kiss man man dark skin tone medium light skin tone|👨🏿‍❤️‍💋‍👨🏽 kiss man man dark skin tone medium skin tone|👨🏿‍❤️‍💋‍👨🏾 kiss man man dark skin tone medium dark skin tone|👨🏿‍❤️‍💋‍👨🏿 kiss man man dark skin tone|👨🏿‍🌾 man farmer dark skin tone|👨🏿‍🍳 man cook dark skin tone|👨🏿‍🍼 man feeding baby dark skin tone|👨🏿‍🎓 man student dark skin tone|👨🏿‍🎤 man singer dark skin tone|👨🏿‍🎨 man artist dark skin tone|👨🏿‍🏫 man teacher dark skin tone|👨🏿‍🏭 man factory worker dark skin tone|👨🏿‍💻 man technologist dark skin tone|👨🏿‍💼 man office worker dark skin tone|👨🏿‍🔧 man mechanic dark skin tone|👨🏿‍🔬 man scientist dark skin tone|👨🏿‍🚀 man astronaut dark skin tone|👨🏿‍🚒 man firefighter dark skin tone|👨🏿‍🤝‍👨🏻 men holding hands dark skin tone light skin tone|👨🏿‍🤝‍👨🏼 men holding hands dark skin tone medium light skin tone|👨🏿‍🤝‍👨🏽 men holding hands dark skin tone medium skin tone|👨🏿‍🤝‍👨🏾 men holding hands dark skin tone medium dark skin tone|👨🏿‍🦯 man with white cane dark skin tone|👨🏿‍🦯‍➡️ man with white cane facing right dark skin tone|👨🏿‍🦰 man dark skin tone red hair|👨🏿‍🦱 man dark skin tone curly hair|👨🏿‍🦲 man dark skin tone bald|👨🏿‍🦳 man dark skin tone white hair|👨🏿‍🦼 man in motorized wheelchair dark skin tone|👨🏿‍🦼‍➡️ man in motorized wheelchair facing right dark skin tone|👨🏿‍🦽 man in manual wheelchair dark skin tone|👨🏿‍🦽‍➡️ man in manual wheelchair facing right dark skin tone|👩 woman|👩‍⚕️ woman health worker|👩‍⚖️ woman judge|👩‍✈️ woman pilot|👩‍❤️‍👨 couple with heart woman man|👩‍❤️‍👩 couple with heart woman woman|👩‍❤️‍💋‍👨 kiss woman man   couplekiss man woman|👩‍❤️‍💋‍👩 kiss woman woman   couplekiss woman woman|👩‍🌾 woman farmer|👩‍🍳 woman cook|👩‍🍼 woman feeding baby|👩‍🎓 woman student|👩‍🎤 woman singer|👩‍🎨 woman artist|👩‍🏫 woman teacher|👩‍🏭 woman factory worker|👩‍👦 family woman boy|👩‍👦‍👦 family woman boy boy|👩‍👧 family woman girl|👩‍👧‍👦 family woman girl boy|👩‍👧‍👧 family woman girl girl|👩‍👩‍👦 family woman woman boy|👩‍👩‍👦‍👦 family woman woman boy boy|👩‍👩‍👧 family woman woman girl|👩‍👩‍👧‍👦 family woman woman girl boy|👩‍👩‍👧‍👧 family woman woman girl girl|👩‍💻 woman technologist|👩‍💼 woman office worker|👩‍🔧 woman mechanic|👩‍🔬 woman scientist|👩‍🚀 woman astronaut|👩‍🚒 woman firefighter|👩‍🦯 woman with white cane   woman with probing cane|👩‍🦯‍➡️ woman with white cane facing right|👩‍🦰 woman red hair   red haired woman|👩‍🦱 woman curly hair   curly haired woman|👩‍🦲 woman bald   bald woman|👩‍🦳 woman white hair   white haired woman|👩‍🦼 woman in motorized wheelchair|👩‍🦼‍➡️ woman in motorized wheelchair facing right|👩‍🦽 woman in manual wheelchair|👩‍🦽‍➡️ woman in manual wheelchair facing right|👩🏻 woman light skin tone|👩🏻‍⚕️ woman health worker light skin tone|👩🏻‍⚖️ woman judge light skin tone|👩🏻‍✈️ woman pilot light skin tone|👩🏻‍❤️‍👨🏻 couple with heart woman man light skin tone|👩🏻‍❤️‍👨🏼 couple with heart woman man light skin tone medium light skin tone|👩🏻‍❤️‍👨🏽 couple with heart woman man light skin tone medium skin tone|👩🏻‍❤️‍👨🏾 couple with heart woman man light skin tone medium dark skin tone|👩🏻‍❤️‍👨🏿 couple with heart woman man light skin tone dark skin tone|👩🏻‍❤️‍👩🏻 couple with heart woman woman light skin tone|👩🏻‍❤️‍👩🏼 couple with heart woman woman light skin tone medium light skin tone|👩🏻‍❤️‍👩🏽 couple with heart woman woman light skin tone medium skin tone|👩🏻‍❤️‍👩🏾 couple with heart woman woman light skin tone medium dark skin tone|👩🏻‍❤️‍👩🏿 couple with heart woman woman light skin tone dark skin tone|👩🏻‍❤️‍💋‍👨🏻 kiss woman man light skin tone|👩🏻‍❤️‍💋‍👨🏼 kiss woman man light skin tone medium light skin tone|👩🏻‍❤️‍💋‍👨🏽 kiss woman man light skin tone medium skin tone|👩🏻‍❤️‍💋‍👨🏾 kiss woman man light skin tone medium dark skin tone|👩🏻‍❤️‍💋‍👨🏿 kiss woman man light skin tone dark skin tone|👩🏻‍❤️‍💋‍👩🏻 kiss woman woman light skin tone|👩🏻‍❤️‍💋‍👩🏼 kiss woman woman light skin tone medium light skin tone|👩🏻‍❤️‍💋‍👩🏽 kiss woman woman light skin tone medium skin tone|👩🏻‍❤️‍💋‍👩🏾 kiss woman woman light skin tone medium dark skin tone|👩🏻‍❤️‍💋‍👩🏿 kiss woman woman light skin tone dark skin tone|👩🏻‍🌾 woman farmer light skin tone|👩🏻‍🍳 woman cook light skin tone|👩🏻‍🍼 woman feeding baby light skin tone|👩🏻‍🎓 woman student light skin tone|👩🏻‍🎤 woman singer light skin tone|👩🏻‍🎨 woman artist light skin tone|👩🏻‍🏫 woman teacher light skin tone|👩🏻‍🏭 woman factory worker light skin tone|👩🏻‍💻 woman technologist light skin tone|👩🏻‍💼 woman office worker light skin tone|👩🏻‍🔧 woman mechanic light skin tone|👩🏻‍🔬 woman scientist light skin tone|👩🏻‍🚀 woman astronaut light skin tone|👩🏻‍🚒 woman firefighter light skin tone|👩🏻‍🤝‍👨🏼 woman and man holding hands light skin tone medium light skin tone|👩🏻‍🤝‍👨🏽 woman and man holding hands light skin tone medium skin tone|👩🏻‍🤝‍👨🏾 woman and man holding hands light skin tone medium dark skin tone|👩🏻‍🤝‍👨🏿 woman and man holding hands light skin tone dark skin tone|👩🏻‍🤝‍👩🏼 women holding hands light skin tone medium light skin tone|👩🏻‍🤝‍👩🏽 women holding hands light skin tone medium skin tone|👩🏻‍🤝‍👩🏾 women holding hands light skin tone medium dark skin tone|👩🏻‍🤝‍👩🏿 women holding hands light skin tone dark skin tone|👩🏻‍🦯 woman with white cane light skin tone|👩🏻‍🦯‍➡️ woman with white cane facing right light skin tone|👩🏻‍🦰 woman light skin tone red hair|👩🏻‍🦱 woman light skin tone curly hair|👩🏻‍🦲 woman light skin tone bald|👩🏻‍🦳 woman light skin tone white hair|👩🏻‍🦼 woman in motorized wheelchair light skin tone|👩🏻‍🦼‍➡️ woman in motorized wheelchair facing right light skin tone|👩🏻‍🦽 woman in manual wheelchair light skin tone|👩🏻‍🦽‍➡️ woman in manual wheelchair facing right light skin tone|👩🏼 woman medium light skin tone|👩🏼‍⚕️ woman health worker medium light skin tone|👩🏼‍⚖️ woman judge medium light skin tone|👩🏼‍✈️ woman pilot medium light skin tone|👩🏼‍❤️‍👨🏻 couple with heart woman man medium light skin tone light skin tone|👩🏼‍❤️‍👨🏼 couple with heart woman man medium light skin tone|👩🏼‍❤️‍👨🏽 couple with heart woman man medium light skin tone medium skin tone|👩🏼‍❤️‍👨🏾 couple with heart woman man medium light skin tone medium dark skin tone|👩🏼‍❤️‍👨🏿 couple with heart woman man medium light skin tone dark skin tone|👩🏼‍❤️‍👩🏻 couple with heart woman woman medium light skin tone light skin tone|👩🏼‍❤️‍👩🏼 couple with heart woman woman medium light skin tone|👩🏼‍❤️‍👩🏽 couple with heart woman woman medium light skin tone medium skin tone|👩🏼‍❤️‍👩🏾 couple with heart woman woman medium light skin tone medium dark skin tone|👩🏼‍❤️‍👩🏿 couple with heart woman woman medium light skin tone dark skin tone|👩🏼‍❤️‍💋‍👨🏻 kiss woman man medium light skin tone light skin tone|👩🏼‍❤️‍💋‍👨🏼 kiss woman man medium light skin tone|👩🏼‍❤️‍💋‍👨🏽 kiss woman man medium light skin tone medium skin tone|👩🏼‍❤️‍💋‍👨🏾 kiss woman man medium light skin tone medium dark skin tone|👩🏼‍❤️‍💋‍👨🏿 kiss woman man medium light skin tone dark skin tone|👩🏼‍❤️‍💋‍👩🏻 kiss woman woman medium light skin tone light skin tone|👩🏼‍❤️‍💋‍👩🏼 kiss woman woman medium light skin tone|👩🏼‍❤️‍💋‍👩🏽 kiss woman woman medium light skin tone medium skin tone|👩🏼‍❤️‍💋‍👩🏾 kiss woman woman medium light skin tone medium dark skin tone|👩🏼‍❤️‍💋‍👩🏿 kiss woman woman medium light skin tone dark skin tone|👩🏼‍🌾 woman farmer medium light skin tone|👩🏼‍🍳 woman cook medium light skin tone|👩🏼‍🍼 woman feeding baby medium light skin tone|👩🏼‍🎓 woman student medium light skin tone|👩🏼‍🎤 woman singer medium light skin tone|👩🏼‍🎨 woman artist medium light skin tone|👩🏼‍🏫 woman teacher medium light skin tone|👩🏼‍🏭 woman factory worker medium light skin tone|👩🏼‍💻 woman technologist medium light skin tone|👩🏼‍💼 woman office worker medium light skin tone|👩🏼‍🔧 woman mechanic medium light skin tone|👩🏼‍🔬 woman scientist medium light skin tone|👩🏼‍🚀 woman astronaut medium light skin tone|👩🏼‍🚒 woman firefighter medium light skin tone|👩🏼‍🤝‍👨🏻 woman and man holding hands medium light skin tone light skin tone|👩🏼‍🤝‍👨🏽 woman and man holding hands medium light skin tone medium skin tone|👩🏼‍🤝‍👨🏾 woman and man holding hands medium light skin tone medium dark skin tone|👩🏼‍🤝‍👨🏿 woman and man holding hands medium light skin tone dark skin tone|👩🏼‍🤝‍👩🏻 women holding hands medium light skin tone light skin tone|👩🏼‍🤝‍👩🏽 women holding hands medium light skin tone medium skin tone|👩🏼‍🤝‍👩🏾 women holding hands medium light skin tone medium dark skin tone|👩🏼‍🤝‍👩🏿 women holding hands medium light skin tone dark skin tone|👩🏼‍🦯 woman with white cane medium light skin tone|👩🏼‍🦯‍➡️ woman with white cane facing right medium light skin tone|👩🏼‍🦰 woman medium light skin tone red hair|👩🏼‍🦱 woman medium light skin tone curly hair|👩🏼‍🦲 woman medium light skin tone bald|👩🏼‍🦳 woman medium light skin tone white hair|👩🏼‍🦼 woman in motorized wheelchair medium light skin tone|👩🏼‍🦼‍➡️ woman in motorized wheelchair facing right medium light skin tone|👩🏼‍🦽 woman in manual wheelchair medium light skin tone|👩🏼‍🦽‍➡️ woman in manual wheelchair facing right medium light skin tone|👩🏽 woman medium skin tone|👩🏽‍⚕️ woman health worker medium skin tone|👩🏽‍⚖️ woman judge medium skin tone|👩🏽‍✈️ woman pilot medium skin tone|👩🏽‍❤️‍👨🏻 couple with heart woman man medium skin tone light skin tone|👩🏽‍❤️‍👨🏼 couple with heart woman man medium skin tone medium light skin tone|👩🏽‍❤️‍👨🏽 couple with heart woman man medium skin tone|👩🏽‍❤️‍👨🏾 couple with heart woman man medium skin tone medium dark skin tone|👩🏽‍❤️‍👨🏿 couple with heart woman man medium skin tone dark skin tone|👩🏽‍❤️‍👩🏻 couple with heart woman woman medium skin tone light skin tone|👩🏽‍❤️‍👩🏼 couple with heart woman woman medium skin tone medium light skin tone|👩🏽‍❤️‍👩🏽 couple with heart woman woman medium skin tone|👩🏽‍❤️‍👩🏾 couple with heart woman woman medium skin tone medium dark skin tone|👩🏽‍❤️‍👩🏿 couple with heart woman woman medium skin tone dark skin tone|👩🏽‍❤️‍💋‍👨🏻 kiss woman man medium skin tone light skin tone|👩🏽‍❤️‍💋‍👨🏼 kiss woman man medium skin tone medium light skin tone|👩🏽‍❤️‍💋‍👨🏽 kiss woman man medium skin tone|👩🏽‍❤️‍💋‍👨🏾 kiss woman man medium skin tone medium dark skin tone|👩🏽‍❤️‍💋‍👨🏿 kiss woman man medium skin tone dark skin tone|👩🏽‍❤️‍💋‍👩🏻 kiss woman woman medium skin tone light skin tone|👩🏽‍❤️‍💋‍👩🏼 kiss woman woman medium skin tone medium light skin tone|👩🏽‍❤️‍💋‍👩🏽 kiss woman woman medium skin tone|👩🏽‍❤️‍💋‍👩🏾 kiss woman woman medium skin tone medium dark skin tone|👩🏽‍❤️‍💋‍👩🏿 kiss woman woman medium skin tone dark skin tone|👩🏽‍🌾 woman farmer medium skin tone|👩🏽‍🍳 woman cook medium skin tone|👩🏽‍🍼 woman feeding baby medium skin tone|👩🏽‍🎓 woman student medium skin tone|👩🏽‍🎤 woman singer medium skin tone|👩🏽‍🎨 woman artist medium skin tone|👩🏽‍🏫 woman teacher medium skin tone|👩🏽‍🏭 woman factory worker medium skin tone|👩🏽‍💻 woman technologist medium skin tone|👩🏽‍💼 woman office worker medium skin tone|👩🏽‍🔧 woman mechanic medium skin tone|👩🏽‍🔬 woman scientist medium skin tone|👩🏽‍🚀 woman astronaut medium skin tone|👩🏽‍🚒 woman firefighter medium skin tone|👩🏽‍🤝‍👨🏻 woman and man holding hands medium skin tone light skin tone|👩🏽‍🤝‍👨🏼 woman and man holding hands medium skin tone medium light skin tone|👩🏽‍🤝‍👨🏾 woman and man holding hands medium skin tone medium dark skin tone|👩🏽‍🤝‍👨🏿 woman and man holding hands medium skin tone dark skin tone|👩🏽‍🤝‍👩🏻 women holding hands medium skin tone light skin tone|👩🏽‍🤝‍👩🏼 women holding hands medium skin tone medium light skin tone|👩🏽‍🤝‍👩🏾 women holding hands medium skin tone medium dark skin tone|👩🏽‍🤝‍👩🏿 women holding hands medium skin tone dark skin tone|👩🏽‍🦯 woman with white cane medium skin tone|👩🏽‍🦯‍➡️ woman with white cane facing right medium skin tone|👩🏽‍🦰 woman medium skin tone red hair|👩🏽‍🦱 woman medium skin tone curly hair|👩🏽‍🦲 woman medium skin tone bald|👩🏽‍🦳 woman medium skin tone white hair|👩🏽‍🦼 woman in motorized wheelchair medium skin tone|👩🏽‍🦼‍➡️ woman in motorized wheelchair facing right medium skin tone|👩🏽‍🦽 woman in manual wheelchair medium skin tone|👩🏽‍🦽‍➡️ woman in manual wheelchair facing right medium skin tone|👩🏾 woman medium dark skin tone|👩🏾‍⚕️ woman health worker medium dark skin tone|👩🏾‍⚖️ woman judge medium dark skin tone|👩🏾‍✈️ woman pilot medium dark skin tone|👩🏾‍❤️‍👨🏻 couple with heart woman man medium dark skin tone light skin tone|👩🏾‍❤️‍👨🏼 couple with heart woman man medium dark skin tone medium light skin tone|👩🏾‍❤️‍👨🏽 couple with heart woman man medium dark skin tone medium skin tone|👩🏾‍❤️‍👨🏾 couple with heart woman man medium dark skin tone|👩🏾‍❤️‍👨🏿 couple with heart woman man medium dark skin tone dark skin tone|👩🏾‍❤️‍👩🏻 couple with heart woman woman medium dark skin tone light skin tone|👩🏾‍❤️‍👩🏼 couple with heart woman woman medium dark skin tone medium light skin tone|👩🏾‍❤️‍👩🏽 couple with heart woman woman medium dark skin tone medium skin tone|👩🏾‍❤️‍👩🏾 couple with heart woman woman medium dark skin tone|👩🏾‍❤️‍👩🏿 couple with heart woman woman medium dark skin tone dark skin tone|👩🏾‍❤️‍💋‍👨🏻 kiss woman man medium dark skin tone light skin tone|👩🏾‍❤️‍💋‍👨🏼 kiss woman man medium dark skin tone medium light skin tone|👩🏾‍❤️‍💋‍👨🏽 kiss woman man medium dark skin tone medium skin tone|👩🏾‍❤️‍💋‍👨🏾 kiss woman man medium dark skin tone|👩🏾‍❤️‍💋‍👨🏿 kiss woman man medium dark skin tone dark skin tone|👩🏾‍❤️‍💋‍👩🏻 kiss woman woman medium dark skin tone light skin tone|👩🏾‍❤️‍💋‍👩🏼 kiss woman woman medium dark skin tone medium light skin tone|👩🏾‍❤️‍💋‍👩🏽 kiss woman woman medium dark skin tone medium skin tone|👩🏾‍❤️‍💋‍👩🏾 kiss woman woman medium dark skin tone|👩🏾‍❤️‍💋‍👩🏿 kiss woman woman medium dark skin tone dark skin tone|👩🏾‍🌾 woman farmer medium dark skin tone|👩🏾‍🍳 woman cook medium dark skin tone|👩🏾‍🍼 woman feeding baby medium dark skin tone|👩🏾‍🎓 woman student medium dark skin tone|👩🏾‍🎤 woman singer medium dark skin tone|👩🏾‍🎨 woman artist medium dark skin tone|👩🏾‍🏫 woman teacher medium dark skin tone|👩🏾‍🏭 woman factory worker medium dark skin tone|👩🏾‍💻 woman technologist medium dark skin tone|👩🏾‍💼 woman office worker medium dark skin tone|👩🏾‍🔧 woman mechanic medium dark skin tone|👩🏾‍🔬 woman scientist medium dark skin tone|👩🏾‍🚀 woman astronaut medium dark skin tone|👩🏾‍🚒 woman firefighter medium dark skin tone|👩🏾‍🤝‍👨🏻 woman and man holding hands medium dark skin tone light skin tone|👩🏾‍🤝‍👨🏼 woman and man holding hands medium dark skin tone medium light skin tone|👩🏾‍🤝‍👨🏽 woman and man holding hands medium dark skin tone medium skin tone|👩🏾‍🤝‍👨🏿 woman and man holding hands medium dark skin tone dark skin tone|👩🏾‍🤝‍👩🏻 women holding hands medium dark skin tone light skin tone|👩🏾‍🤝‍👩🏼 women holding hands medium dark skin tone medium light skin tone|👩🏾‍🤝‍👩🏽 women holding hands medium dark skin tone medium skin tone|👩🏾‍🤝‍👩🏿 women holding hands medium dark skin tone dark skin tone|👩🏾‍🦯 woman with white cane medium dark skin tone|👩🏾‍🦯‍➡️ woman with white cane facing right medium dark skin tone|👩🏾‍🦰 woman medium dark skin tone red hair|👩🏾‍🦱 woman medium dark skin tone curly hair|👩🏾‍🦲 woman medium dark skin tone bald|👩🏾‍🦳 woman medium dark skin tone white hair|👩🏾‍🦼 woman in motorized wheelchair medium dark skin tone|👩🏾‍🦼‍➡️ woman in motorized wheelchair facing right medium dark skin tone|👩🏾‍🦽 woman in manual wheelchair medium dark skin tone|👩🏾‍🦽‍➡️ woman in manual wheelchair facing right medium dark skin tone|👩🏿 woman dark skin tone|👩🏿‍⚕️ woman health worker dark skin tone|👩🏿‍⚖️ woman judge dark skin tone|👩🏿‍✈️ woman pilot dark skin tone|👩🏿‍❤️‍👨🏻 couple with heart woman man dark skin tone light skin tone|👩🏿‍❤️‍👨🏼 couple with heart woman man dark skin tone medium light skin tone|👩🏿‍❤️‍👨🏽 couple with heart woman man dark skin tone medium skin tone|👩🏿‍❤️‍👨🏾 couple with heart woman man dark skin tone medium dark skin tone|👩🏿‍❤️‍👨🏿 couple with heart woman man dark skin tone|👩🏿‍❤️‍👩🏻 couple with heart woman woman dark skin tone light skin tone|👩🏿‍❤️‍👩🏼 couple with heart woman woman dark skin tone medium light skin tone|👩🏿‍❤️‍👩🏽 couple with heart woman woman dark skin tone medium skin tone|👩🏿‍❤️‍👩🏾 couple with heart woman woman dark skin tone medium dark skin tone|👩🏿‍❤️‍👩🏿 couple with heart woman woman dark skin tone|👩🏿‍❤️‍💋‍👨🏻 kiss woman man dark skin tone light skin tone|👩🏿‍❤️‍💋‍👨🏼 kiss woman man dark skin tone medium light skin tone|👩🏿‍❤️‍💋‍👨🏽 kiss woman man dark skin tone medium skin tone|👩🏿‍❤️‍💋‍👨🏾 kiss woman man dark skin tone medium dark skin tone|👩🏿‍❤️‍💋‍👨🏿 kiss woman man dark skin tone|👩🏿‍❤️‍💋‍👩🏻 kiss woman woman dark skin tone light skin tone|👩🏿‍❤️‍💋‍👩🏼 kiss woman woman dark skin tone medium light skin tone|👩🏿‍❤️‍💋‍👩🏽 kiss woman woman dark skin tone medium skin tone|👩🏿‍❤️‍💋‍👩🏾 kiss woman woman dark skin tone medium dark skin tone|👩🏿‍❤️‍💋‍👩🏿 kiss woman woman dark skin tone|👩🏿‍🌾 woman farmer dark skin tone|👩🏿‍🍳 woman cook dark skin tone|👩🏿‍🍼 woman feeding baby dark skin tone|👩🏿‍🎓 woman student dark skin tone|👩🏿‍🎤 woman singer dark skin tone|👩🏿‍🎨 woman artist dark skin tone|👩🏿‍🏫 woman teacher dark skin tone|👩🏿‍🏭 woman factory worker dark skin tone|👩🏿‍💻 woman technologist dark skin tone|👩🏿‍💼 woman office worker dark skin tone|👩🏿‍🔧 woman mechanic dark skin tone|👩🏿‍🔬 woman scientist dark skin tone|👩🏿‍🚀 woman astronaut dark skin tone|👩🏿‍🚒 woman firefighter dark skin tone|👩🏿‍🤝‍👨🏻 woman and man holding hands dark skin tone light skin tone|👩🏿‍🤝‍👨🏼 woman and man holding hands dark skin tone medium light skin tone|👩🏿‍🤝‍👨🏽 woman and man holding hands dark skin tone medium skin tone|👩🏿‍🤝‍👨🏾 woman and man holding hands dark skin tone medium dark skin tone|👩🏿‍🤝‍👩🏻 women holding hands dark skin tone light skin tone|👩🏿‍🤝‍👩🏼 women holding hands dark skin tone medium light skin tone|👩🏿‍🤝‍👩🏽 women holding hands dark skin tone medium skin tone|👩🏿‍🤝‍👩🏾 women holding hands dark skin tone medium dark skin tone|👩🏿‍🦯 woman with white cane dark skin tone|👩🏿‍🦯‍➡️ woman with white cane facing right dark skin tone|👩🏿‍🦰 woman dark skin tone red hair|👩🏿‍🦱 woman dark skin tone curly hair|👩🏿‍🦲 woman dark skin tone bald|👩🏿‍🦳 woman dark skin tone white hair|👩🏿‍🦼 woman in motorized wheelchair dark skin tone|👩🏿‍🦼‍➡️ woman in motorized wheelchair facing right dark skin tone|👩🏿‍🦽 woman in manual wheelchair dark skin tone|👩🏿‍🦽‍➡️ woman in manual wheelchair facing right dark skin tone|👪 family|👫 woman and man holding hands   couple|👫🏻 woman and man holding hands light skin tone|👫🏼 woman and man holding hands medium light skin tone|👫🏽 woman and man holding hands medium skin tone|👫🏾 woman and man holding hands medium dark skin tone|👫🏿 woman and man holding hands dark skin tone|👬 men holding hands   two men holding hands|👬🏻 men holding hands light skin tone|👬🏼 men holding hands medium light skin tone|👬🏽 men holding hands medium skin tone|👬🏾 men holding hands medium dark skin tone|👬🏿 men holding hands dark skin tone|👭 women holding hands   two women holding hands|👭🏻 women holding hands light skin tone|👭🏼 women holding hands medium light skin tone|👭🏽 women holding hands medium skin tone|👭🏾 women holding hands medium dark skin tone|👭🏿 women holding hands dark skin tone|👮 police officer   cop|👮‍♀️ woman police officer   policewoman|👮‍♂️ man police officer   policeman|👮🏻 police officer light skin tone|👮🏻‍♀️ woman police officer light skin tone|👮🏻‍♂️ man police officer light skin tone|👮🏼 police officer medium light skin tone|👮🏼‍♀️ woman police officer medium light skin tone|👮🏼‍♂️ man police officer medium light skin tone|👮🏽 police officer medium skin tone|👮🏽‍♀️ woman police officer medium skin tone|👮🏽‍♂️ man police officer medium skin tone|👮🏾 police officer medium dark skin tone|👮🏾‍♀️ woman police officer medium dark skin tone|👮🏾‍♂️ man police officer medium dark skin tone|👮🏿 police officer dark skin tone|👮🏿‍♀️ woman police officer dark skin tone|👮🏿‍♂️ man police officer dark skin tone|👯 people with bunny ears   dancers|👯‍♀️ women with bunny ears   dancing women|👯‍♂️ men with bunny ears   dancing men|👰 person with veil|👰‍♀️ woman with veil   bride with veil|👰‍♂️ man with veil|👰🏻 person with veil light skin tone|👰🏻‍♀️ woman with veil light skin tone|👰🏻‍♂️ man with veil light skin tone|👰🏼 person with veil medium light skin tone|👰🏼‍♀️ woman with veil medium light skin tone|👰🏼‍♂️ man with veil medium light skin tone|👰🏽 person with veil medium skin tone|👰🏽‍♀️ woman with veil medium skin tone|👰🏽‍♂️ man with veil medium skin tone|👰🏾 person with veil medium dark skin tone|👰🏾‍♀️ woman with veil medium dark skin tone|👰🏾‍♂️ man with veil medium dark skin tone|👰🏿 person with veil dark skin tone|👰🏿‍♀️ woman with veil dark skin tone|👰🏿‍♂️ man with veil dark skin tone|👱 person blond hair   blond haired person   person with blond hair|👱‍♀️ woman blond hair   blonde woman   blond haired woman|👱‍♂️ man blond hair   blond haired man|👱🏻 person light skin tone blond hair|👱🏻‍♀️ woman light skin tone blond hair|👱🏻‍♂️ man light skin tone blond hair|👱🏼 person medium light skin tone blond hair|👱🏼‍♀️ woman medium light skin tone blond hair|👱🏼‍♂️ man medium light skin tone blond hair|👱🏽 person medium skin tone blond hair|👱🏽‍♀️ woman medium skin tone blond hair|👱🏽‍♂️ man medium skin tone blond hair|👱🏾 person medium dark skin tone blond hair|👱🏾‍♀️ woman medium dark skin tone blond hair|👱🏾‍♂️ man medium dark skin tone blond hair|👱🏿 person dark skin tone blond hair|👱🏿‍♀️ woman dark skin tone blond hair|👱🏿‍♂️ man dark skin tone blond hair|👲 person with skullcap   man with gua pi mao|👲🏻 person with skullcap light skin tone|👲🏼 person with skullcap medium light skin tone|👲🏽 person with skullcap medium skin tone|👲🏾 person with skullcap medium dark skin tone|👲🏿 person with skullcap dark skin tone|👳 person wearing turban   person with turban|👳‍♀️ woman wearing turban   woman with turban|👳‍♂️ man wearing turban   man with turban|👳🏻 person wearing turban light skin tone|👳🏻‍♀️ woman wearing turban light skin tone|👳🏻‍♂️ man wearing turban light skin tone|👳🏼 person wearing turban medium light skin tone|👳🏼‍♀️ woman wearing turban medium light skin tone|👳🏼‍♂️ man wearing turban medium light skin tone|👳🏽 person wearing turban medium skin tone|👳🏽‍♀️ woman wearing turban medium skin tone|👳🏽‍♂️ man wearing turban medium skin tone|👳🏾 person wearing turban medium dark skin tone|👳🏾‍♀️ woman wearing turban medium dark skin tone|👳🏾‍♂️ man wearing turban medium dark skin tone|👳🏿 person wearing turban dark skin tone|👳🏿‍♀️ woman wearing turban dark skin tone|👳🏿‍♂️ man wearing turban dark skin tone|👴 old man   older man|👴🏻 old man light skin tone|👴🏼 old man medium light skin tone|👴🏽 old man medium skin tone|👴🏾 old man medium dark skin tone|👴🏿 old man dark skin tone|👵 old woman   older woman|👵🏻 old woman light skin tone|👵🏼 old woman medium light skin tone|👵🏽 old woman medium skin tone|👵🏾 old woman medium dark skin tone|👵🏿 old woman dark skin tone|👶 baby|👶🏻 baby light skin tone|👶🏼 baby medium light skin tone|👶🏽 baby medium skin tone|👶🏾 baby medium dark skin tone|👶🏿 baby dark skin tone|👷 construction worker|👷‍♀️ woman construction worker   construction worker woman|👷‍♂️ man construction worker   construction worker man|👷🏻 construction worker light skin tone|👷🏻‍♀️ woman construction worker light skin tone|👷🏻‍♂️ man construction worker light skin tone|👷🏼 construction worker medium light skin tone|👷🏼‍♀️ woman construction worker medium light skin tone|👷🏼‍♂️ man construction worker medium light skin tone|👷🏽 construction worker medium skin tone|👷🏽‍♀️ woman construction worker medium skin tone|👷🏽‍♂️ man construction worker medium skin tone|👷🏾 construction worker medium dark skin tone|👷🏾‍♀️ woman construction worker medium dark skin tone|👷🏾‍♂️ man construction worker medium dark skin tone|👷🏿 construction worker dark skin tone|👷🏿‍♀️ woman construction worker dark skin tone|👷🏿‍♂️ man construction worker dark skin tone|👸 princess|👸🏻 princess light skin tone|👸🏼 princess medium light skin tone|👸🏽 princess medium skin tone|👸🏾 princess medium dark skin tone|👸🏿 princess dark skin tone|👹 ogre   japanese ogre|👺 goblin   japanese goblin|👻 ghost|👼 baby angel   angel|👼🏻 baby angel light skin tone|👼🏼 baby angel medium light skin tone|👼🏽 baby angel medium skin tone|👼🏾 baby angel medium dark skin tone|👼🏿 baby angel dark skin tone|👽 alien|👾 alien monster   space invader|👿 angry face with horns   imp|💀 skull|💁 person tipping hand   tipping hand person   information desk person|💁‍♀️ woman tipping hand   sassy woman   tipping hand woman|💁‍♂️ man tipping hand   sassy man   tipping hand man|💁🏻 person tipping hand light skin tone|💁🏻‍♀️ woman tipping hand light skin tone|💁🏻‍♂️ man tipping hand light skin tone|💁🏼 person tipping hand medium light skin tone|💁🏼‍♀️ woman tipping hand medium light skin tone|💁🏼‍♂️ man tipping hand medium light skin tone|💁🏽 person tipping hand medium skin tone|💁🏽‍♀️ woman tipping hand medium skin tone|💁🏽‍♂️ man tipping hand medium skin tone|💁🏾 person tipping hand medium dark skin tone|💁🏾‍♀️ woman tipping hand medium dark skin tone|💁🏾‍♂️ man tipping hand medium dark skin tone|💁🏿 person tipping hand dark skin tone|💁🏿‍♀️ woman tipping hand dark skin tone|💁🏿‍♂️ man tipping hand dark skin tone|💂 guard|💂‍♀️ woman guard   guardswoman|💂‍♂️ man guard   guardsman|💂🏻 guard light skin tone|💂🏻‍♀️ woman guard light skin tone|💂🏻‍♂️ man guard light skin tone|💂🏼 guard medium light skin tone|💂🏼‍♀️ woman guard medium light skin tone|💂🏼‍♂️ man guard medium light skin tone|💂🏽 guard medium skin tone|💂🏽‍♀️ woman guard medium skin tone|💂🏽‍♂️ man guard medium skin tone|💂🏾 guard medium dark skin tone|💂🏾‍♀️ woman guard medium dark skin tone|💂🏾‍♂️ man guard medium dark skin tone|💂🏿 guard dark skin tone|💂🏿‍♀️ woman guard dark skin tone|💂🏿‍♂️ man guard dark skin tone|💃 woman dancing   dancer|💃🏻 woman dancing light skin tone|💃🏼 woman dancing medium light skin tone|💃🏽 woman dancing medium skin tone|💃🏾 woman dancing medium dark skin tone|💃🏿 woman dancing dark skin tone|💄 lipstick|💅 nail polish   nail care|💅🏻 nail polish light skin tone|💅🏼 nail polish medium light skin tone|💅🏽 nail polish medium skin tone|💅🏾 nail polish medium dark skin tone|💅🏿 nail polish dark skin tone|💆 person getting massage   massage|💆‍♀️ woman getting massage   massage woman|💆‍♂️ man getting massage   massage man|💆🏻 person getting massage light skin tone|💆🏻‍♀️ woman getting massage light skin tone|💆🏻‍♂️ man getting massage light skin tone|💆🏼 person getting massage medium light skin tone|💆🏼‍♀️ woman getting massage medium light skin tone|💆🏼‍♂️ man getting massage medium light skin tone|💆🏽 person getting massage medium skin tone|💆🏽‍♀️ woman getting massage medium skin tone|💆🏽‍♂️ man getting massage medium skin tone|💆🏾 person getting massage medium dark skin tone|💆🏾‍♀️ woman getting massage medium dark skin tone|💆🏾‍♂️ man getting massage medium dark skin tone|💆🏿 person getting massage dark skin tone|💆🏿‍♀️ woman getting massage dark skin tone|💆🏿‍♂️ man getting massage dark skin tone|💇 person getting haircut   haircut|💇‍♀️ woman getting haircut   haircut woman|💇‍♂️ man getting haircut   haircut man|💇🏻 person getting haircut light skin tone|💇🏻‍♀️ woman getting haircut light skin tone|💇🏻‍♂️ man getting haircut light skin tone|💇🏼 person getting haircut medium light skin tone|💇🏼‍♀️ woman getting haircut medium light skin tone|💇🏼‍♂️ man getting haircut medium light skin tone|💇🏽 person getting haircut medium skin tone|💇🏽‍♀️ woman getting haircut medium skin tone|💇🏽‍♂️ man getting haircut medium skin tone|💇🏾 person getting haircut medium dark skin tone|💇🏾‍♀️ woman getting haircut medium dark skin tone|💇🏾‍♂️ man getting haircut medium dark skin tone|💇🏿 person getting haircut dark skin tone|💇🏿‍♀️ woman getting haircut dark skin tone|💇🏿‍♂️ man getting haircut dark skin tone|💈 barber pole   barber|💉 syringe|💊 pill|💋 kiss mark   kiss|💌 love letter|💍 ring|💎 gem stone   gem|💏 kiss   couplekiss|💏🏻 kiss light skin tone|💏🏼 kiss medium light skin tone|💏🏽 kiss medium skin tone|💏🏾 kiss medium dark skin tone|💏🏿 kiss dark skin tone|💐 bouquet|💑 couple with heart|💑🏻 couple with heart light skin tone|💑🏼 couple with heart medium light skin tone|💑🏽 couple with heart medium skin tone|💑🏾 couple with heart medium dark skin tone|💑🏿 couple with heart dark skin tone|💒 wedding|💓 beating heart   heartbeat|💔 broken heart|💕 two hearts|💖 sparkling heart|💗 growing heart   heartpulse|💘 heart with arrow   cupid|💙 blue heart|💚 green heart|💛 yellow heart|💜 purple heart|💝 heart with ribbon   gift heart|💞 revolving hearts|💟 heart decoration|💠 diamond with a dot   diamond shape with a dot inside|💡 light bulb   bulb|💢 anger symbol   anger|💣 bomb|💤 zzz   zzz|💥 collision   boom|💦 sweat droplets   sweat drops|💧 droplet|💨 dashing away   dash|💩 pile of poo   poop   hankey   shit|💪 flexed biceps   muscle|💪🏻 flexed biceps light skin tone|💪🏼 flexed biceps medium light skin tone|💪🏽 flexed biceps medium skin tone|💪🏾 flexed biceps medium dark skin tone|💪🏿 flexed biceps dark skin tone|💫 dizzy|💬 speech balloon|💭 thought balloon|💮 white flower|💯 hundred points   100|💰 money bag   moneybag|💱 currency exchange|💲 heavy dollar sign|💳 credit card|💴 yen banknote   yen|💵 dollar banknote   dollar|💶 euro banknote   euro|💷 pound banknote   pound|💸 money with wings|💹 chart increasing with yen   chart|💺 seat|💻 laptop   computer|💼 briefcase|💽 computer disk   minidisc|💾 floppy disk|💿 optical disk   cd|📀 dvd|📁 file folder|📂 open file folder|📃 page with curl|📄 page facing up|📅 calendar   date|📆 tear off calendar   calendar   tear off calendar|📇 card index|📈 chart increasing   chart with upwards trend|📉 chart decreasing   chart with downwards trend|📊 bar chart|📋 clipboard|📌 pushpin|📍 round pushpin|📎 paperclip|📏 straight ruler|📐 triangular ruler|📑 bookmark tabs|📒 ledger|📓 notebook|📔 notebook with decorative cover|📕 closed book|📖 open book   book|📗 green book|📘 blue book|📙 orange book|📚 books|📛 name badge|📜 scroll|📝 memo   pencil|📞 telephone receiver|📟 pager|📠 fax machine   fax|📡 satellite antenna   satellite|📢 loudspeaker|📣 megaphone   mega|📤 outbox tray|📥 inbox tray|📦 package|📧 e mail   email   e mail|📨 incoming envelope|📩 envelope with arrow|📪 closed mailbox with lowered flag   mailbox closed|📫 closed mailbox with raised flag   mailbox|📬 open mailbox with raised flag   mailbox with mail|📭 open mailbox with lowered flag   mailbox with no mail|📮 postbox|📯 postal horn|📰 newspaper|📱 mobile phone   iphone|📲 mobile phone with arrow   calling|📳 vibration mode|📴 mobile phone off|📵 no mobile phones|📶 antenna bars   signal strength|📷 camera|📸 camera with flash   camera flash|📹 video camera|📺 television   tv|📻 radio|📼 videocassette   vhs|📽️ film projector|📿 prayer beads|🔀 shuffle tracks button   twisted rightwards arrows|🔁 repeat button   repeat|🔂 repeat single button   repeat one|🔃 clockwise vertical arrows   arrows clockwise|🔄 counterclockwise arrows button   arrows counterclockwise|🔅 dim button   low brightness|🔆 bright button   high brightness|🔇 muted speaker   mute|🔈 speaker low volume   speaker|🔉 speaker medium volume   sound|🔊 speaker high volume   loud sound|🔋 battery|🔌 electric plug|🔍 magnifying glass tilted left   mag|🔎 magnifying glass tilted right   mag right|🔏 locked with pen   lock with ink pen|🔐 locked with key   closed lock with key|🔑 key|🔒 locked   lock|🔓 unlocked   unlock|🔔 bell|🔕 bell with slash   no bell|🔖 bookmark|🔗 link|🔘 radio button|🔙 back arrow   back   back arrow|🔚 end arrow   end   end arrow|🔛 on  arrow   on   on arrow   on  arrow|🔜 soon arrow   soon   soon arrow|🔝 top arrow   top   top arrow|🔞 no one under eighteen   underage|🔟 keycap 10   ten   keycap ten|🔠 input latin uppercase   capital abcd|🔡 input latin lowercase   abcd|🔢 input numbers   1234|🔣 input symbols   symbols|🔤 input latin letters   abc|🔥 fire|🔦 flashlight|🔧 wrench|🔨 hammer|🔩 nut and bolt|🔪 kitchen knife   hocho   knife|🔫 water pistol   gun|🔬 microscope|🔭 telescope|🔮 crystal ball|🔯 dotted six pointed star   six pointed star   dotted six pointed star|🔰 japanese symbol for beginner   beginner   japanese symbol for beginner|🔱 trident emblem   trident|🔲 black square button|🔳 white square button|🔴 red circle|🔵 blue circle   large blue circle|🔶 large orange diamond|🔷 large blue diamond|🔸 small orange diamond|🔹 small blue diamond|🔺 red triangle pointed up   small red triangle|🔻 red triangle pointed down   small red triangle down|🔼 upwards button   arrow up small|🔽 downwards button   arrow down small|🕉️ om   om symbol|🕊️ dove   dove of peace|🕋 kaaba|🕌 mosque|🕍 synagogue|🕎 menorah   menorah with nine branches|🕐 one o clock   clock1   one oclock|🕑 two o clock   clock2   two oclock|🕒 three o clock   clock3   three oclock|🕓 four o clock   clock4   four oclock|🕔 five o clock   clock5   five oclock|🕕 six o clock   clock6   six oclock|🕖 seven o clock   clock7   seven oclock|🕗 eight o clock   clock8   eight oclock|🕘 nine o clock   clock9   nine oclock|🕙 ten o clock   clock10   ten oclock|🕚 eleven o clock   clock11   eleven oclock|🕛 twelve o clock   clock12   twelve oclock|🕜 one thirty   clock130   one thirty|🕝 two thirty   clock230   two thirty|🕞 three thirty   clock330   three thirty|🕟 four thirty   clock430   four thirty|🕠 five thirty   clock530   five thirty|🕡 six thirty   clock630   six thirty|🕢 seven thirty   clock730   seven thirty|🕣 eight thirty   clock830   eight thirty|🕤 nine thirty   clock930   nine thirty|🕥 ten thirty   clock1030   ten thirty|🕦 eleven thirty   clock1130   eleven thirty|🕧 twelve thirty   clock1230   twelve thirty|🕯️ candle|🕰️ mantelpiece clock|🕳️ hole|🕴️ person in suit levitating   business suit levitating   man in business suit levitating|🕴🏻 person in suit levitating light skin tone|🕴🏼 person in suit levitating medium light skin tone|🕴🏽 person in suit levitating medium skin tone|🕴🏾 person in suit levitating medium dark skin tone|🕴🏿 person in suit levitating dark skin tone|🕵️ detective   sleuth or spy|🕵️‍♀️ woman detective   female detective|🕵️‍♂️ man detective   male detective|🕵🏻 detective light skin tone|🕵🏻‍♀️ woman detective light skin tone|🕵🏻‍♂️ man detective light skin tone|🕵🏼 detective medium light skin tone|🕵🏼‍♀️ woman detective medium light skin tone|🕵🏼‍♂️ man detective medium light skin tone|🕵🏽 detective medium skin tone|🕵🏽‍♀️ woman detective medium skin tone|🕵🏽‍♂️ man detective medium skin tone|🕵🏾 detective medium dark skin tone|🕵🏾‍♀️ woman detective medium dark skin tone|🕵🏾‍♂️ man detective medium dark skin tone|🕵🏿 detective dark skin tone|🕵🏿‍♀️ woman detective dark skin tone|🕵🏿‍♂️ man detective dark skin tone|🕶️ sunglasses   dark sunglasses|🕷️ spider|🕸️ spider web|🕹️ joystick|🕺 man dancing|🕺🏻 man dancing light skin tone|🕺🏼 man dancing medium light skin tone|🕺🏽 man dancing medium skin tone|🕺🏾 man dancing medium dark skin tone|🕺🏿 man dancing dark skin tone|🖇️ linked paperclips   paperclips|🖊️ pen   lower left ballpoint pen|🖋️ fountain pen   lower left fountain pen|🖌️ paintbrush   lower left paintbrush|🖍️ crayon   lower left crayon|🖐️ hand with fingers splayed   raised hand with fingers splayed|🖐🏻 hand with fingers splayed light skin tone|🖐🏼 hand with fingers splayed medium light skin tone|🖐🏽 hand with fingers splayed medium skin tone|🖐🏾 hand with fingers splayed medium dark skin tone|🖐🏿 hand with fingers splayed dark skin tone|🖕 middle finger   fu   reversed hand with middle finger extended|🖕🏻 middle finger light skin tone|🖕🏼 middle finger medium light skin tone|🖕🏽 middle finger medium skin tone|🖕🏾 middle finger medium dark skin tone|🖕🏿 middle finger dark skin tone|🖖 vulcan salute   raised hand with part between middle and ring fingers|🖖🏻 vulcan salute light skin tone|🖖🏼 vulcan salute medium light skin tone|🖖🏽 vulcan salute medium skin tone|🖖🏾 vulcan salute medium dark skin tone|🖖🏿 vulcan salute dark skin tone|🖤 black heart|🖥️ desktop computer|🖨️ printer|🖱️ computer mouse   three button mouse|🖲️ trackball|🖼️ framed picture   frame with picture|🗂️ card index dividers|🗃️ card file box|🗄️ file cabinet|🗑️ wastebasket|🗒️ spiral notepad   spiral note pad|🗓️ spiral calendar   spiral calendar pad|🗜️ clamp   compression|🗝️ old key|🗞️ rolled up newspaper   rolled up newspaper   newspaper roll|🗡️ dagger   dagger knife|🗣️ speaking head   speaking head in silhouette|🗨️ left speech bubble|🗯️ right anger bubble|🗳️ ballot box with ballot   ballot box|🗺️ world map|🗻 mount fuji|🗼 tokyo tower   tokyo tower|🗽 statue of liberty   statue of liberty|🗾 map of japan   japan   map of japan|🗿 moai   moyai|🚀 rocket|🚁 helicopter|🚂 locomotive   steam locomotive|🚃 railway car|🚄 high speed train   bullettrain side   high speed train|🚅 bullet train   bullettrain front|🚆 train   train2|🚇 metro|🚈 light rail|🚉 station|🚊 tram|🚋 tram car   train|🚌 bus|🚍 oncoming bus|🚎 trolleybus|🚏 bus stop   busstop|🚐 minibus|🚑 ambulance|🚒 fire engine|🚓 police car|🚔 oncoming police car|🚕 taxi|🚖 oncoming taxi|🚗 automobile   car   red car|🚘 oncoming automobile|🚙 sport utility vehicle   blue car|🚚 delivery truck   truck|🚛 articulated lorry|🚜 tractor|🚝 monorail|🚞 mountain railway|🚟 suspension railway|🚠 mountain cableway|🚡 aerial tramway|🚢 ship|🚣 person rowing boat   rowboat|🚣‍♀️ woman rowing boat   rowing woman|🚣‍♂️ man rowing boat   rowing man|🚣🏻 person rowing boat light skin tone|🚣🏻‍♀️ woman rowing boat light skin tone|🚣🏻‍♂️ man rowing boat light skin tone|🚣🏼 person rowing boat medium light skin tone|🚣🏼‍♀️ woman rowing boat medium light skin tone|🚣🏼‍♂️ man rowing boat medium light skin tone|🚣🏽 person rowing boat medium skin tone|🚣🏽‍♀️ woman rowing boat medium skin tone|🚣🏽‍♂️ man rowing boat medium skin tone|🚣🏾 person rowing boat medium dark skin tone|🚣🏾‍♀️ woman rowing boat medium dark skin tone|🚣🏾‍♂️ man rowing boat medium dark skin tone|🚣🏿 person rowing boat dark skin tone|🚣🏿‍♀️ woman rowing boat dark skin tone|🚣🏿‍♂️ man rowing boat dark skin tone|🚤 speedboat|🚥 horizontal traffic light   traffic light|🚦 vertical traffic light|🚧 construction|🚨 police car light   rotating light|🚩 triangular flag   triangular flag on post|🚪 door|🚫 prohibited   no entry sign|🚬 cigarette   smoking|🚭 no smoking|🚮 litter in bin sign   put litter in its place|🚯 no littering   do not litter|🚰 potable water|🚱 non potable water   non potable water|🚲 bicycle   bike|🚳 no bicycles|🚴 person biking   bicyclist|🚴‍♀️ woman biking   biking woman|🚴‍♂️ man biking   biking man|🚴🏻 person biking light skin tone|🚴🏻‍♀️ woman biking light skin tone|🚴🏻‍♂️ man biking light skin tone|🚴🏼 person biking medium light skin tone|🚴🏼‍♀️ woman biking medium light skin tone|🚴🏼‍♂️ man biking medium light skin tone|🚴🏽 person biking medium skin tone|🚴🏽‍♀️ woman biking medium skin tone|🚴🏽‍♂️ man biking medium skin tone|🚴🏾 person biking medium dark skin tone|🚴🏾‍♀️ woman biking medium dark skin tone|🚴🏾‍♂️ man biking medium dark skin tone|🚴🏿 person biking dark skin tone|🚴🏿‍♀️ woman biking dark skin tone|🚴🏿‍♂️ man biking dark skin tone|🚵 person mountain biking   mountain bicyclist|🚵‍♀️ woman mountain biking   mountain biking woman|🚵‍♂️ man mountain biking   mountain biking man|🚵🏻 person mountain biking light skin tone|🚵🏻‍♀️ woman mountain biking light skin tone|🚵🏻‍♂️ man mountain biking light skin tone|🚵🏼 person mountain biking medium light skin tone|🚵🏼‍♀️ woman mountain biking medium light skin tone|🚵🏼‍♂️ man mountain biking medium light skin tone|🚵🏽 person mountain biking medium skin tone|🚵🏽‍♀️ woman mountain biking medium skin tone|🚵🏽‍♂️ man mountain biking medium skin tone|🚵🏾 person mountain biking medium dark skin tone|🚵🏾‍♀️ woman mountain biking medium dark skin tone|🚵🏾‍♂️ man mountain biking medium dark skin tone|🚵🏿 person mountain biking dark skin tone|🚵🏿‍♀️ woman mountain biking dark skin tone|🚵🏿‍♂️ man mountain biking dark skin tone|🚶 person walking   walking|🚶‍♀️ woman walking   walking woman|🚶‍♀️‍➡️ woman walking facing right|🚶‍♂️ man walking   walking man|🚶‍♂️‍➡️ man walking facing right|🚶‍➡️ person walking facing right|🚶🏻 person walking light skin tone|🚶🏻‍♀️ woman walking light skin tone|🚶🏻‍♀️‍➡️ woman walking facing right light skin tone|🚶🏻‍♂️ man walking light skin tone|🚶🏻‍♂️‍➡️ man walking facing right light skin tone|🚶🏻‍➡️ person walking facing right light skin tone|🚶🏼 person walking medium light skin tone|🚶🏼‍♀️ woman walking medium light skin tone|🚶🏼‍♀️‍➡️ woman walking facing right medium light skin tone|🚶🏼‍♂️ man walking medium light skin tone|🚶🏼‍♂️‍➡️ man walking facing right medium light skin tone|🚶🏼‍➡️ person walking facing right medium light skin tone|🚶🏽 person walking medium skin tone|🚶🏽‍♀️ woman walking medium skin tone|🚶🏽‍♀️‍➡️ woman walking facing right medium skin tone|🚶🏽‍♂️ man walking medium skin tone|🚶🏽‍♂️‍➡️ man walking facing right medium skin tone|🚶🏽‍➡️ person walking facing right medium skin tone|🚶🏾 person walking medium dark skin tone|🚶🏾‍♀️ woman walking medium dark skin tone|🚶🏾‍♀️‍➡️ woman walking facing right medium dark skin tone|🚶🏾‍♂️ man walking medium dark skin tone|🚶🏾‍♂️‍➡️ man walking facing right medium dark skin tone|🚶🏾‍➡️ person walking facing right medium dark skin tone|🚶🏿 person walking dark skin tone|🚶🏿‍♀️ woman walking dark skin tone|🚶🏿‍♀️‍➡️ woman walking facing right dark skin tone|🚶🏿‍♂️ man walking dark skin tone|🚶🏿‍♂️‍➡️ man walking facing right dark skin tone|🚶🏿‍➡️ person walking facing right dark skin tone|🚷 no pedestrians|🚸 children crossing|🚹 men s room   mens   mens room|🚺 women s room   womens   womens room|🚻 restroom|🚼 baby symbol|🚽 toilet|🚾 water closet   wc|🚿 shower|🛀 person taking bath   bath|🛀🏻 person taking bath light skin tone|🛀🏼 person taking bath medium light skin tone|🛀🏽 person taking bath medium skin tone|🛀🏾 person taking bath medium dark skin tone|🛀🏿 person taking bath dark skin tone|🛁 bathtub|🛂 passport control|🛃 customs|🛄 baggage claim|🛅 left luggage|🛋️ couch and lamp|🛌 person in bed   sleeping bed   sleeping accommodation|🛌🏻 person in bed light skin tone|🛌🏼 person in bed medium light skin tone|🛌🏽 person in bed medium skin tone|🛌🏾 person in bed medium dark skin tone|🛌🏿 person in bed dark skin tone|🛍️ shopping bags   shopping|🛎️ bellhop bell|🛏️ bed|🛐 place of worship|🛑 stop sign|🛒 shopping cart|🛕 hindu temple|🛖 hut|🛗 elevator|🛜 wireless|🛝 playground slide|🛞 wheel|🛟 ring buoy|🛠️ hammer and wrench|🛡️ shield|🛢️ oil drum|🛣️ motorway|🛤️ railway track|🛥️ motor boat|🛩️ small airplane|🛫 airplane departure   flight departure|🛬 airplane arrival   airplane arriving   flight arrival|🛰️ satellite   artificial satellite|🛳️ passenger ship|🛴 kick scooter|🛵 motor scooter|🛶 canoe|🛷 sled|🛸 flying saucer|🛹 skateboard|🛺 auto rickshaw|🛻 pickup truck|🛼 roller skate|🟠 orange circle|🟡 yellow circle|🟢 green circle|🟣 purple circle|🟤 brown circle|🟥 red square|🟦 blue square|🟧 orange square|🟨 yellow square|🟩 green square|🟪 purple square|🟫 brown square|🟰 heavy equals sign|🩰 ballet shoes|🩱 one piece swimsuit   one piece swimsuit|🩲 briefs   swim brief|🩳 shorts|🩴 thong sandal|🩵 light blue heart|🩶 grey heart|🩷 pink heart|🩸 drop of blood|🩹 adhesive bandage|🩺 stethoscope|🩻 x ray   x ray|🩼 crutch|🪀 yo yo   yo yo|🪁 kite|🪂 parachute|🪃 boomerang|🪄 magic wand|🪅 pi ata   pinata|🪆 nesting dolls|🪇 maracas|🪈 flute|🪐 ringed planet|🪑 chair|🪒 razor|🪓 axe|🪔 diya lamp|🪕 banjo|🪖 military helmet|🪗 accordion|🪘 long drum|🪙 coin|🪚 carpentry saw|🪛 screwdriver|🪜 ladder|🪝 hook|🪞 mirror|🪟 window|🪠 plunger|🪡 sewing needle|🪢 knot|🪣 bucket|🪤 mouse trap|🪥 toothbrush|🪦 headstone|🪧 placard|🪨 rock|🪩 mirror ball|🪪 identification card|🪫 low battery|🪬 hamsa|🪭 folding hand fan|🪮 hair pick|🪯 khanda|🪰 fly|🪱 worm|🪲 beetle|🪳 cockroach|🪴 potted plant|🪵 wood|🪶 feather|🪷 lotus|🪸 coral|🪹 empty nest|🪺 nest with eggs|🪻 hyacinth|🪼 jellyfish|🪽 wing|🪿 goose|🫀 anatomical heart|🫁 lungs|🫂 people hugging|🫃 pregnant man|🫃🏻 pregnant man light skin tone|🫃🏼 pregnant man medium light skin tone|🫃🏽 pregnant man medium skin tone|🫃🏾 pregnant man medium dark skin tone|🫃🏿 pregnant man dark skin tone|🫄 pregnant person|🫄🏻 pregnant person light skin tone|🫄🏼 pregnant person medium light skin tone|🫄🏽 pregnant person medium skin tone|🫄🏾 pregnant person medium dark skin tone|🫄🏿 pregnant person dark skin tone|🫅 person with crown|🫅🏻 person with crown light skin tone|🫅🏼 person with crown medium light skin tone|🫅🏽 person with crown medium skin tone|🫅🏾 person with crown medium dark skin tone|🫅🏿 person with crown dark skin tone|🫎 moose|🫏 donkey|🫐 blueberries|🫑 bell pepper|🫒 olive|🫓 flatbread|🫔 tamale|🫕 fondue|🫖 teapot|🫗 pouring liquid|🫘 beans|🫙 jar|🫚 ginger root|🫛 pea pod|🫠 melting face|🫡 saluting face|🫢 face with open eyes and hand over mouth|🫣 face with peeking eye|🫤 face with diagonal mouth|🫥 dotted line face|🫦 biting lip|🫧 bubbles|🫨 shaking face|🫰 hand with index finger and thumb crossed|🫰🏻 hand with index finger and thumb crossed light skin tone|🫰🏼 hand with index finger and thumb crossed medium light skin tone|🫰🏽 hand with index finger and thumb crossed medium skin tone|🫰🏾 hand with index finger and thumb crossed medium dark skin tone|🫰🏿 hand with index finger and thumb crossed dark skin tone|🫱 rightwards hand|🫱🏻 rightwards hand light skin tone|🫱🏻‍🫲🏼 handshake light skin tone medium light skin tone|🫱🏻‍🫲🏽 handshake light skin tone medium skin tone|🫱🏻‍🫲🏾 handshake light skin tone medium dark skin tone|🫱🏻‍🫲🏿 handshake light skin tone dark skin tone|🫱🏼 rightwards hand medium light skin tone|🫱🏼‍🫲🏻 handshake medium light skin tone light skin tone|🫱🏼‍🫲🏽 handshake medium light skin tone medium skin tone|🫱🏼‍🫲🏾 handshake medium light skin tone medium dark skin tone|🫱🏼‍🫲🏿 handshake medium light skin tone dark skin tone|🫱🏽 rightwards hand medium skin tone|🫱🏽‍🫲🏻 handshake medium skin tone light skin tone|🫱🏽‍🫲🏼 handshake medium skin tone medium light skin tone|🫱🏽‍🫲🏾 handshake medium skin tone medium dark skin tone|🫱🏽‍🫲🏿 handshake medium skin tone dark skin tone|🫱🏾 rightwards hand medium dark skin tone|🫱🏾‍🫲🏻 handshake medium dark skin tone light skin tone|🫱🏾‍🫲🏼 handshake medium dark skin tone medium light skin tone|🫱🏾‍🫲🏽 handshake medium dark skin tone medium skin tone|🫱🏾‍🫲🏿 handshake medium dark skin tone dark skin tone|🫱🏿 rightwards hand dark skin tone|🫱🏿‍🫲🏻 handshake dark skin tone light skin tone|🫱🏿‍🫲🏼 handshake dark skin tone medium light skin tone|🫱🏿‍🫲🏽 handshake dark skin tone medium skin tone|🫱🏿‍🫲🏾 handshake dark skin tone medium dark skin tone|🫲 leftwards hand|🫲🏻 leftwards hand light skin tone|🫲🏼 leftwards hand medium light skin tone|🫲🏽 leftwards hand medium skin tone|🫲🏾 leftwards hand medium dark skin tone|🫲🏿 leftwards hand dark skin tone|🫳 palm down hand|🫳🏻 palm down hand light skin tone|🫳🏼 palm down hand medium light skin tone|🫳🏽 palm down hand medium skin tone|🫳🏾 palm down hand medium dark skin tone|🫳🏿 palm down hand dark skin tone|🫴 palm up hand|🫴🏻 palm up hand light skin tone|🫴🏼 palm up hand medium light skin tone|🫴🏽 palm up hand medium skin tone|🫴🏾 palm up hand medium dark skin tone|🫴🏿 palm up hand dark skin tone|🫵 index pointing at the viewer|🫵🏻 index pointing at the viewer light skin tone|🫵🏼 index pointing at the viewer medium light skin tone|🫵🏽 index pointing at the viewer medium skin tone|🫵🏾 index pointing at the viewer medium dark skin tone|🫵🏿 index pointing at the viewer dark skin tone|🫶 heart hands|🫶🏻 heart hands light skin tone|🫶🏼 heart hands medium light skin tone|🫶🏽 heart hands medium skin tone|🫶🏾 heart hands medium dark skin tone|🫶🏿 heart hands dark skin tone|🫷 leftwards pushing hand|🫷🏻 leftwards pushing hand light skin tone|🫷🏼 leftwards pushing hand medium light skin tone|🫷🏽 leftwards pushing hand medium skin tone|🫷🏾 leftwards pushing hand medium dark skin tone|🫷🏿 leftwards pushing hand dark skin tone|🫸 rightwards pushing hand|🫸🏻 rightwards pushing hand light skin tone|🫸🏼 rightwards pushing hand medium light skin tone|🫸🏽 rightwards pushing hand medium skin tone|🫸🏾 rightwards pushing hand medium dark skin tone|🫸🏿 rightwards pushing hand dark skin tone|🇦🇨 ascension island   flag for ascension island   ascension island|🇦🇩 andorra   flag for andorra   andorra|🇦🇪 united arab emirates   flag for united arab emirates   united arab emirates|🇦🇫 afghanistan   flag for afghanistan   afghanistan|🇦🇬 antigua   barbuda   flag for antigua   barbuda   antigua barbuda|🇦🇮 anguilla   flag for anguilla   anguilla|🇦🇱 albania   flag for albania   albania|🇦🇲 armenia   flag for armenia   armenia|🇦🇴 angola   flag for angola   angola|🇦🇶 antarctica   flag for antarctica   antarctica|🇦🇷 argentina   flag for argentina   argentina|🇦🇸 american samoa   flag for american samoa   american samoa|🇦🇹 austria   flag for austria   austria|🇦🇺 australia   flag for australia   australia|🇦🇼 aruba   flag for aruba   aruba|🇦🇽 land islands   flag for  land islands   aland islands|🇦🇿 azerbaijan   flag for azerbaijan   azerbaijan|🇧🇦 bosnia   herzegovina   flag for bosnia   herzegovina   bosnia herzegovina|🇧🇧 barbados   flag for barbados   barbados|🇧🇩 bangladesh   flag for bangladesh   bangladesh|🇧🇪 belgium   flag for belgium   belgium|🇧🇫 burkina faso   flag for burkina faso   burkina faso|🇧🇬 bulgaria   flag for bulgaria   bulgaria|🇧🇭 bahrain   flag for bahrain   bahrain|🇧🇮 burundi   flag for burundi   burundi|🇧🇯 benin   flag for benin   benin|🇧🇱 st  barth lemy   flag for st  barth lemy   st barthelemy|🇧🇲 bermuda   flag for bermuda   bermuda|🇧🇳 brunei   flag for brunei   brunei|🇧🇴 bolivia   flag for bolivia   bolivia|🇧🇶 caribbean netherlands   flag for caribbean netherlands   caribbean netherlands|🇧🇷 brazil   flag for brazil   brazil|🇧🇸 bahamas   flag for bahamas   bahamas|🇧🇹 bhutan   flag for bhutan   bhutan|🇧🇻 bouvet island   flag for bouvet island   bouvet island|🇧🇼 botswana   flag for botswana   botswana|🇧🇾 belarus   flag for belarus   belarus|🇧🇿 belize   flag for belize   belize|🇨🇦 canada   flag for canada   canada|🇨🇨 cocos  keeling  islands   flag for cocos islands   cocos islands|🇨🇩 congo kinshasa   flag for congo kinshasa   congo kinshasa|🇨🇫 central african republic   flag for central african republic   central african republic|🇨🇬 congo brazzaville   flag for congo brazzaville   congo brazzaville|🇨🇭 switzerland   flag for switzerland   switzerland|🇨🇮 c te d ivoire   flag for c te d ivoire   cote divoire|🇨🇰 cook islands   flag for cook islands   cook islands|🇨🇱 chile   flag for chile   chile|🇨🇲 cameroon   flag for cameroon   cameroon|🇨🇳 china   flag for china   cn|🇨🇴 colombia   flag for colombia   colombia|🇨🇵 clipperton island   flag for clipperton island   clipperton island|🇨🇷 costa rica   flag for costa rica   costa rica|🇨🇺 cuba   flag for cuba   cuba|🇨🇻 cape verde   flag for cape verde   cape verde|🇨🇼 cura ao   flag for cura ao   curacao|🇨🇽 christmas island   flag for christmas island   christmas island|🇨🇾 cyprus   flag for cyprus   cyprus|🇨🇿 czechia   flag for czech republic   czech republic|🇩🇪 germany   flag for germany   de|🇩🇬 diego garcia   flag for diego garcia   diego garcia|🇩🇯 djibouti   flag for djibouti   djibouti|🇩🇰 denmark   flag for denmark   denmark|🇩🇲 dominica   flag for dominica   dominica|🇩🇴 dominican republic   flag for dominican republic   dominican republic|🇩🇿 algeria   flag for algeria   algeria|🇪🇦 ceuta   melilla   flag for ceuta   melilla   ceuta melilla|🇪🇨 ecuador   flag for ecuador   ecuador|🇪🇪 estonia   flag for estonia   estonia|🇪🇬 egypt   flag for egypt   egypt|🇪🇭 western sahara   flag for western sahara   western sahara|🇪🇷 eritrea   flag for eritrea   eritrea|🇪🇸 spain   flag for spain   es|🇪🇹 ethiopia   flag for ethiopia   ethiopia|🇪🇺 european union   flag for european union   eu   european union|🇫🇮 finland   flag for finland   finland|🇫🇯 fiji   flag for fiji   fiji|🇫🇰 falkland islands   flag for falkland islands   falkland islands|🇫🇲 micronesia   flag for micronesia   micronesia|🇫🇴 faroe islands   flag for faroe islands   faroe islands|🇫🇷 france   flag for france   fr|🇬🇦 gabon   flag for gabon   gabon|🇬🇧 united kingdom   flag for united kingdom   gb   uk|🇬🇩 grenada   flag for grenada   grenada|🇬🇪 georgia   flag for georgia   georgia|🇬🇫 french guiana   flag for french guiana   french guiana|🇬🇬 guernsey   flag for guernsey   guernsey|🇬🇭 ghana   flag for ghana   ghana|🇬🇮 gibraltar   flag for gibraltar   gibraltar|🇬🇱 greenland   flag for greenland   greenland|🇬🇲 gambia   flag for gambia   gambia|🇬🇳 guinea   flag for guinea   guinea|🇬🇵 guadeloupe   flag for guadeloupe   guadeloupe|🇬🇶 equatorial guinea   flag for equatorial guinea   equatorial guinea|🇬🇷 greece   flag for greece   greece|🇬🇸 south georgia   south sandwich islands   flag for south georgia   south sandwich islands   south georgia south sandwich islands|🇬🇹 guatemala   flag for guatemala   guatemala|🇬🇺 guam   flag for guam   guam|🇬🇼 guinea bissau   flag for guinea bissau   guinea bissau|🇬🇾 guyana   flag for guyana   guyana|🇭🇰 hong kong sar china   flag for hong kong   hong kong|🇭🇲 heard island   mcdonald islands   flag for heard   mcdonald islands   heard mcdonald islands|🇭🇳 honduras   flag for honduras   honduras|🇭🇷 croatia   flag for croatia   croatia|🇭🇹 haiti   flag for haiti   haiti|🇭🇺 hungary   flag for hungary   hungary|🇮🇨 canary islands   flag for canary islands   canary islands|🇮🇩 indonesia   flag for indonesia   indonesia|🇮🇪 ireland   flag for ireland   ireland|🇮🇱 israel   flag for israel   israel|🇮🇲 isle of man   flag for isle of man   isle of man|🇮🇳 india   flag for india   india|🇮🇴 british indian ocean territory   flag for british indian ocean territory   british indian ocean territory|🇮🇶 iraq   flag for iraq   iraq|🇮🇷 iran   flag for iran   iran|🇮🇸 iceland   flag for iceland   iceland|🇮🇹 italy   flag for italy   it|🇯🇪 jersey   flag for jersey   jersey|🇯🇲 jamaica   flag for jamaica   jamaica|🇯🇴 jordan   flag for jordan   jordan|🇯🇵 japan   flag for japan   jp|🇰🇪 kenya   flag for kenya   kenya|🇰🇬 kyrgyzstan   flag for kyrgyzstan   kyrgyzstan|🇰🇭 cambodia   flag for cambodia   cambodia|🇰🇮 kiribati   flag for kiribati   kiribati|🇰🇲 comoros   flag for comoros   comoros|🇰🇳 st  kitts   nevis   flag for st  kitts   nevis   st kitts nevis|🇰🇵 north korea   flag for north korea   north korea|🇰🇷 south korea   flag for south korea   kr|🇰🇼 kuwait   flag for kuwait   kuwait|🇰🇾 cayman islands   flag for cayman islands   cayman islands|🇰🇿 kazakhstan   flag for kazakhstan   kazakhstan|🇱🇦 laos   flag for laos   laos|🇱🇧 lebanon   flag for lebanon   lebanon|🇱🇨 st  lucia   flag for st  lucia   st lucia|🇱🇮 liechtenstein   flag for liechtenstein   liechtenstein|🇱🇰 sri lanka   flag for sri lanka   sri lanka|🇱🇷 liberia   flag for liberia   liberia|🇱🇸 lesotho   flag for lesotho   lesotho|🇱🇹 lithuania   flag for lithuania   lithuania|🇱🇺 luxembourg   flag for luxembourg   luxembourg|🇱🇻 latvia   flag for latvia   latvia|🇱🇾 libya   flag for libya   libya|🇲🇦 morocco   flag for morocco   morocco|🇲🇨 monaco   flag for monaco   monaco|🇲🇩 moldova   flag for moldova   moldova|🇲🇪 montenegro   flag for montenegro   montenegro|🇲🇫 st  martin   flag for st  martin   st martin|🇲🇬 madagascar   flag for madagascar   madagascar|🇲🇭 marshall islands   flag for marshall islands   marshall islands|🇲🇰 north macedonia   flag for macedonia   macedonia|🇲🇱 mali   flag for mali   mali|🇲🇲 myanmar  burma   flag for myanmar   myanmar|🇲🇳 mongolia   flag for mongolia   mongolia|🇲🇴 macao sar china   flag for macau   macau|🇲🇵 northern mariana islands   flag for northern mariana islands   northern mariana islands|🇲🇶 martinique   flag for martinique   martinique|🇲🇷 mauritania   flag for mauritania   mauritania|🇲🇸 montserrat   flag for montserrat   montserrat|🇲🇹 malta   flag for malta   malta|🇲🇺 mauritius   flag for mauritius   mauritius|🇲🇻 maldives   flag for maldives   maldives|🇲🇼 malawi   flag for malawi   malawi|🇲🇽 mexico   flag for mexico   mexico|🇲🇾 malaysia   flag for malaysia   malaysia|🇲🇿 mozambique   flag for mozambique   mozambique|🇳🇦 namibia   flag for namibia   namibia|🇳🇨 new caledonia   flag for new caledonia   new caledonia|🇳🇪 niger   flag for niger   niger|🇳🇫 norfolk island   flag for norfolk island   norfolk island|🇳🇬 nigeria   flag for nigeria   nigeria|🇳🇮 nicaragua   flag for nicaragua   nicaragua|🇳🇱 netherlands   flag for netherlands   netherlands|🇳🇴 norway   flag for norway   norway|🇳🇵 nepal   flag for nepal   nepal|🇳🇷 nauru   flag for nauru   nauru|🇳🇺 niue   flag for niue   niue|🇳🇿 new zealand   flag for new zealand   new zealand|🇴🇲 oman   flag for oman   oman|🇵🇦 panama   flag for panama   panama|🇵🇪 peru   flag for peru   peru|🇵🇫 french polynesia   flag for french polynesia   french polynesia|🇵🇬 papua new guinea   flag for papua new guinea   papua new guinea|🇵🇭 philippines   flag for philippines   philippines|🇵🇰 pakistan   flag for pakistan   pakistan|🇵🇱 poland   flag for poland   poland|🇵🇲 st  pierre   miquelon   flag for st  pierre   miquelon   st pierre miquelon|🇵🇳 pitcairn islands   flag for pitcairn islands   pitcairn islands|🇵🇷 puerto rico   flag for puerto rico   puerto rico|🇵🇸 palestinian territories   flag for palestinian territories   palestinian territories|🇵🇹 portugal   flag for portugal   portugal|🇵🇼 palau   flag for palau   palau|🇵🇾 paraguay   flag for paraguay   paraguay|🇶🇦 qatar   flag for qatar   qatar|🇷🇪 r union   flag for r union   reunion|🇷🇴 romania   flag for romania   romania|🇷🇸 serbia   flag for serbia   serbia|🇷🇺 russia   flag for russia   ru|🇷🇼 rwanda   flag for rwanda   rwanda|🇸🇦 saudi arabia   flag for saudi arabia   saudi arabia|🇸🇧 solomon islands   flag for solomon islands   solomon islands|🇸🇨 seychelles   flag for seychelles   seychelles|🇸🇩 sudan   flag for sudan   sudan|🇸🇪 sweden   flag for sweden   sweden|🇸🇬 singapore   flag for singapore   singapore|🇸🇭 st  helena ascension   tristan da cunha   flag for st  helena   st helena|🇸🇮 slovenia   flag for slovenia   slovenia|🇸🇯 svalbard   jan mayen   flag for svalbard   jan mayen   svalbard jan mayen|🇸🇰 slovakia   flag for slovakia   slovakia|🇸🇱 sierra leone   flag for sierra leone   sierra leone|🇸🇲 san marino   flag for san marino   san marino|🇸🇳 senegal   flag for senegal   senegal|🇸🇴 somalia   flag for somalia   somalia|🇸🇷 suriname   flag for suriname   suriname|🇸🇸 south sudan   flag for south sudan   south sudan|🇸🇹 s o tom    pr ncipe   flag for s o tom    pr ncipe   sao tome principe|🇸🇻 el salvador   flag for el salvador   el salvador|🇸🇽 sint maarten   flag for sint maarten   sint maarten|🇸🇾 syria   flag for syria   syria|🇸🇿 eswatini   flag for swaziland   swaziland|🇹🇦 tristan da cunha   flag for tristan da cunha   tristan da cunha|🇹🇨 turks   caicos islands   flag for turks   caicos islands   turks caicos islands|🇹🇩 chad   flag for chad   chad|🇹🇫 french southern and antarctic lands   flag for french southern territories   french southern territories|🇹🇬 togo   flag for togo   togo|🇹🇭 thailand   flag for thailand   thailand|🇹🇯 tajikistan   flag for tajikistan   tajikistan|🇹🇰 tokelau   flag for tokelau   tokelau|🇹🇱 timor leste   flag for timor leste   timor leste|🇹🇲 turkmenistan   flag for turkmenistan   turkmenistan|🇹🇳 tunisia   flag for tunisia   tunisia|🇹🇴 tonga   flag for tonga   tonga|🇹🇷 t rkiye   flag for turkey   turkey   tr|🇹🇹 trinidad   tobago   flag for trinidad   tobago   trinidad tobago|🇹🇻 tuvalu   flag for tuvalu   tuvalu|🇹🇼 taiwan   flag for taiwan   taiwan|🇹🇿 tanzania   flag for tanzania   tanzania|🇺🇦 ukraine   flag for ukraine   ukraine|🇺🇬 uganda   flag for uganda   uganda|🇺🇲 u s  outlying islands   flag for u s  outlying islands   us outlying islands|🇺🇳 united nations   united nations|🇺🇸 united states   flag for united states   us|🇺🇾 uruguay   flag for uruguay   uruguay|🇺🇿 uzbekistan   flag for uzbekistan   uzbekistan|🇻🇦 vatican city   flag for vatican city   vatican city|🇻🇨 st  vincent   grenadines   flag for st  vincent   grenadines   st vincent grenadines|🇻🇪 venezuela   flag for venezuela   venezuela|🇻🇬 british virgin islands   flag for british virgin islands   british virgin islands|🇻🇮 u s  virgin islands   flag for u s  virgin islands   us virgin islands|🇻🇳 vietnam   flag for vietnam   vietnam|🇻🇺 vanuatu   flag for vanuatu   vanuatu|🇼🇫 wallis   futuna   flag for wallis   futuna   wallis futuna|🇼🇸 samoa   flag for samoa   samoa|🇽🇰 kosovo   flag for kosovo   kosovo|🇾🇪 yemen   flag for yemen   yemen|🇾🇹 mayotte   flag for mayotte   mayotte|🇿🇦 south africa   flag for south africa   south africa|🇿🇲 zambia   flag for zambia   zambia|🇿🇼 zimbabwe   flag for zimbabwe   zimbabwe';
$('emo').onclick=()=>{
 const g=$('emos'),w=$('emowrap');w.hidden=!w.hidden;$('esearch').value='';$('enone').hidden=true;
 if(!w.hidden&&!g.firstChild)for(const item of ALL.split('|')){const i=item.indexOf(' '),b=el('button',item.slice(0,i));b.type='button';b.dataset.n=item.slice(i+1);b.title=b.dataset.n;g.append(b)}
 else for(const b of g.children)b.hidden=false;
};
$('esearch').onchange=e=>e.stopPropagation();
$('esearch').oninput=e=>{
 e.stopPropagation();const q=$('esearch').value.trim().toLowerCase().split(/\s+/);let any=false;
 for(const b of $('emos').children){const words=' '+b.dataset.n;b.hidden=!q.every(t=>words.includes(' '+t));if(!b.hidden)any=true}
 $('enone').hidden=any;$('emos').scrollTop=0;
};
$('emos').onclick=ev=>{const b=ev.target.closest('button');if(!b)return;const e=b.textContent;$('emo').textContent=e;$('emo').classList.remove('none');$('emowrap').hidden=true;setMood(e);$('form').oninput()};
function ribbon(){
 const r=$('ribbon'),on=page in marks;r.hidden=page<0||(reading&&!on);r.classList.toggle('on',on);
 r.setAttribute('aria-label',on?'Show bookmarks':'Bookmark this page');r.setAttribute('aria-pressed',on);
}
function growTitle(){const t=$('title');if(!t.clientWidth)return;t.style.height=G()+'px';t.style.height=Math.max(1,Math.round(t.scrollHeight/G()))*G()+'px'}
$('title').addEventListener('input',()=>{growTitle();align()});
$('title').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('text').focus()}});
document.fonts&&document.fonts.addEventListener('loadingdone',growTitle);
const isEnded=()=>!!(entries[$('form').dataset.key]||{}).ended;
function lock(on){
 const off=on||reading;document.body.classList.toggle('ended',on);$('form').classList.toggle('ended',on);
 $('text').contentEditable=String(!off);['date','time','title','mtext'].forEach(i=>$(i).readOnly=off);$('emo').disabled=off;
 $('form').querySelector('.endb').textContent=on?'Edit again':'End';
 if(on){$('stylebtn').hidden=true;$('emowrap').hidden=true;showTools(false)}
}
$('form').querySelector('.endb').onclick=()=>{
 if(!ready||reading||page<0)return;
 const k=$('form').dataset.key,on=!isEnded();
 if(on){$('form').oninput();if(!entries[k]){say('Write something before you end the page.');return}}
 entries[k]={...entries[k],ended:on};push(k);document.activeElement.blur();render();say(on?'Ended and saved.':'You can edit this page again.');
};
$('form').querySelector('.nextb').onclick=()=>{
 if(!ready||reading||page<0||busy||g)return;
 const to=page+1;
 if(!Object.values(entries).some(e=>e.page===to)){if(prefs.np!=='new'){const id='c'+Date.now();entries[id]={page:to,cont:true,date:today(),time:clock(),title:'',mood:'',text:'',html:true};push(id)}}
 else say('The next page already has writing on it.');
 document.activeElement.blur();turnTo(to);
};
function render(){
 document.body.classList.toggle('oncover',page<0);
 requestAnimationFrame(()=>{fitAll();growTitle();growMood()});
 $('cover').hidden=page>=0;if(page<0)unblurred.clear();if(page>=0){$('cover').querySelector('.strap').classList.remove('open');stopLock();setLock(0)}$('close').hidden=page<0;$('stylebtn').hidden=page<0||reading;if(page<0)showTools(false);ribbon();
 if(page<0){$('form').hidden=true;$('num').textContent='';return}
 const k=key(),v=entries[k]||{date:today(),time:clock(),title:'',mood:'',text:''};
 const top=!$('form').hidden&&$('form').dataset.key===k?$('form').scrollTop:memo.t[k]||0;
 $('form').hidden=false;$('form').dataset.key=k;$('form').dataset.ps=styleFor(page);$('num').textContent='Page '+(page+1);
 $('form').classList.toggle('cont',!!v.cont);F.forEach(f=>$(f).value=v[f]||'');growTitle();showBody(v);titleLook(v);onTitle=false;showMood(v.mood||'');growMood();align();$('del').hidden=!entries[k];$('del').textContent='Delete entry';lock(!!v.ended);
  $('form').scrollTop=top;
 clearTimeout(window.pre);window.pre=setTimeout(function later(){if(busy||g){window.pre=setTimeout(later,500);return}
 for(const p of[page-1,page+1]){const e=Object.values(entries).find(x=>x.page===p);if(!e)continue;
  const ids=[...(e.photos||[]),...[...String(e.text||'').matchAll(/data-id="([^"]+)"/g)].map(m=>m[1])];
  ids.forEach(id=>/^[\w:.-]+$/.test(id)&&load(id).then(()=>warm(id)).catch(()=>{}))}
 },700);
}
const pending={},say=t=>$('status').textContent=t;
async function push(id){
 if(!col){
  try{localStorage.setItem(LK('diary-marks'),JSON.stringify(marks))}catch(e){}
  say(keep()?'Saved on this device.':'Couldn’t save on this device.');return;
 }
 if(pending[id]){pending[id]=2;return}
 try{
  do{pending[id]=1;const v=id==='bookmarks'?{list:marks}:id==='settings'?settings:entries[id],d=col.doc(id);await(v?d.set(v):d.delete())}while(pending[id]===2);
  say(window.outbox?(navigator.onLine?'Saved on this device. Syncing…':'Offline. Saved on this device.'):'Saved.');
 }catch(e){say('Couldn’t save your last change. Keep the diary open and type again to retry.')}
 delete pending[id];
}
$('form').oninput=$('form').onchange=()=>{
 if(!ready||page<0||reading||(entries[$('form').dataset.key]||{}).ended)return;
 fitText();
 const k=$('form').dataset.key,v={...entries[k],page,html:true,text:$('text').textContent.trim()||$('text').querySelector('img,audio')?$('text').innerHTML:''};F.forEach(f=>v[f]=$(f).value);
 if(!entries[k]&&!v.title&&!v.text&&!v.ink&&!v.mood)return;
 entries[k]=v;$('del').hidden=false;push(k);
};
$('del').onclick=()=>{
 const k=$('form').dataset.key;
 if($('del').textContent==='Delete entry'){$('del').textContent='Tap again to delete';return}
 const old=entries[k]||{};[...(old.text||'').matchAll(/data-id="([^"]+)"/g)].forEach(m=>dropMedia(m[1]));(old.photos||[]).forEach(dropMedia);(old.audio||[]).forEach(dropMedia);
 delete entries[k];push(k);render();
};
let asking=null,renaming=null;
function list(){
 document.querySelector('#sheet h2').textContent='Bookmarks ('+Object.keys(marks).length+')';
 const L=$('marks');L.textContent='';
 const all=Object.keys(marks).sort((a,b)=>a-b);
 if(!all.length)L.append(el('p','No bookmarks yet. Tap the ribbon on a page to add one.'));
 const find=$('mq').value.trim().toLocaleLowerCase(),shown=find?all.filter(p=>(marks[p].n||'').toLocaleLowerCase().includes(find)):all;
 if(all.length&&!shown.length)L.append(el('p','No bookmark with that name.'));
 for(const p of shown){
  const row=el('div','');row.className='row';
  const info=el('span',''),meta=el('span',''),title=el('b',marks[p].n||'Unnamed bookmark');info.className='bm';meta.className='bmeta';title.className=marks[p].n?'bname':'bname none';
  const num=el('span','Page '+(+p+1)),when=el('small','Saved '+new Date(marks[p].t||marks[p]).toLocaleString([],{dateStyle:'medium',timeStyle:'short'}));num.className='bpage';meta.append(num,when);info.append(title,meta);
  const act=el('span','');
  const btn=(t,f,label)=>{const b=el('button',t);b.onclick=f;if(label)b.setAttribute('aria-label',label);act.append(b)};
  if(renaming===p){
   const box=document.createElement('input');box.value=marks[p].n||'';box.maxLength=40;box.placeholder='Bookmark name';box.setAttribute('aria-label','Bookmark name');
   info.textContent='';info.append(box);
   btn('Save',()=>{marks[p]={t:marks[p].t||marks[p],n:box.value.trim()};renaming=null;push('bookmarks');list()});
  }else if(asking===p){
   info.textContent='Delete the bookmark on page '+(+p+1)+'?';
   btn('Yes, delete',()=>{delete marks[p];asking=null;push('bookmarks');ribbon();list()});
   btn('Keep',()=>{asking=null;list()});
  }else{
   btn('Jump',()=>{shutSheet();turnTo(+p)});
   if(!reading)btn('✏️',()=>{renaming=p;asking=null;list()},'Rename bookmark');
   if(!reading)btn('🗑',()=>{asking=p;list()},'Delete bookmark');
  }
  row.append(info,act);L.append(row);
 }
}
let shutT=0;
function shutSheet(){$('sheet').classList.add('out');clearTimeout(shutT);shutT=setTimeout(()=>{$('sheet').hidden=true;$('sheet').classList.remove('out')},350)}
function openSheet(){if(busy||g||!ready)return;clearTimeout(shutT);$('sheet').classList.remove('out');asking=null;$('mq').value='';$('mq').hidden=true;$('mfind').setAttribute('aria-expanded','false');list();$('sheet').hidden=false}
$('marksbtn').onclick=openSheet;
function fsMenu(on){$('fsmarks').classList.toggle('on',on);$('fsmarks').setAttribute('aria-expanded',on);$('fsdrop').classList.toggle('on',on);$('fsdrop').inert=!on;$('fsshade').hidden=!on}
$('fsmarks').onclick=()=>fsMenu(!$('fsmarks').classList.contains('on'));
$('fsshade').onclick=()=>fsMenu(false);
$('fsdrop').onclick=e=>{const b=e.target.closest('button');if(!b)return;fsMenu(false);$(b.dataset.go).click()};
addEventListener('keydown',e=>{if(e.key==='Escape')fsMenu(false)});
$('mfind').onclick=()=>{const q=$('mq');q.hidden=!q.hidden;$('mfind').setAttribute('aria-expanded',!q.hidden);if(q.hidden){q.value='';list()}else q.focus()};
$('mq').oninput=()=>{asking=renaming=null;list()};
$('shut').onclick=shutSheet;
$('sheet').onclick=e=>{if(e.target===$('sheet'))shutSheet()};
$('ribbon').onclick=()=>{
 if(busy||g||!ready)return;
 if(page in marks)return openSheet();
 if(reading)return;
 marks[page]=Date.now();push('bookmarks');ribbon();
};
function migrate(){
 const used=new Set(Object.values(entries).map(e=>e.page));let n=0;
 for(const[id,v]of sorted())if(v.page===undefined){while(used.has(n))n++;v.page=n;used.add(n);push(id)}
}
function start(){ready=true;$('form').inert=false;migrate();render();
 if(pendingCover){const c=pendingCover;pendingCover=null;try{localStorage.removeItem('diary-pendingcover')}catch(e){}setCover(c.cover,c.coverImg)}}
function setCover(cover,coverImg){
 // Rumi's Diary comes with the Fancy Rumi pages
 if(cover==='k-rumi'&&ready){if(settings.cover!=='k-rumi'){const f=$('font');f.value='Special Font';settings.sf=1;f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))}const s=$('pstyle');s.value='rumi';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}
 settings.cover=cover;if(coverImg)settings.coverImg=coverImg;
 if(ready){saveLook();$('shelfmsg').textContent='Your cover is on.'}
 else{pendingCover={cover,coverImg};try{localStorage.setItem('diary-pendingcover',JSON.stringify(pendingCover))}catch(e){}
  $('shelfmsg').textContent='Your cover is on.'+(loadError?' Loading failed ('+loadError+'): check your internet and reopen.':'')}
 wear();
}
const shown=()=>page<0?$('cover'):$('form');
const N=12;
let g=null,timer=null,busy=false;
function copyOf(src){
 const c=src.cloneNode(true),q='input,textarea,select',to=c.querySelectorAll(q);
 src.querySelectorAll(q).forEach((f,i)=>to[i].value=f.value);
 const players=src.querySelectorAll('audio');
 c.querySelectorAll('audio').forEach((a,i)=>{const o=players[i],cs=getComputedStyle(o),d=document.createElement('div');
  d.textContent='▶︎';d.style.cssText='box-sizing:border-box;flex:none;border-radius:32px;background:rgba(127,127,127,.18);padding-left:18px;font-size:14px';
  d.style.display=cs.display==='inline'?'inline-block':cs.display;d.style.width=o.offsetWidth+'px';d.style.height=d.style.lineHeight=o.offsetHeight+'px';d.style.margin=cs.margin;a.replaceWith(d)});
 const art=src.querySelectorAll('canvas.lockc');c.querySelectorAll('canvas.lockc').forEach((n,i)=>{if(art[i].width&&art[i].height)n.getContext('2d').drawImage(art[i],0,0)});
 c.removeAttribute('id');c.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));c.hidden=false;return c;
}
function cut(pts,M,n,sign){
 const d=q=>sign*((q[0]-M[0])*n[0]+(q[1]-M[1])*n[1]),out=[];
 pts.forEach((p,i)=>{const q=pts[(i+1)%pts.length],a=d(p),b=d(q);
  if(a>=0)out.push(p);
  if(a*b<0){const t=a/(a-b);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])}});
 return out;
}
const poly=(p,x,y)=>'polygon('+(p.length>2?p.map(q=>(q[0]+x)+'px '+(q[1]+y)+'px').join(','):'0 0,0 0,0 0')+')';
function pose(h,x,y){
 const W=h.w,H=h.h,cy=h.cy;
 for(const[oy,r]of[[cy,W],[H-cy,Math.hypot(W,H)]]){
  const d=Math.hypot(x,y-oy);if(d>r){x*=r/d;y=oy+(y-oy)*r/d}
 }
 h.P=[x,y];
 if(h.hard){const p=(W-x)/(2*W);h.leaf.style.transform='perspective(1600px) rotateY('+(-105*p)+'deg)';return}
 const n=[W-x,cy-y],len=Math.hypot(...n),rect=[[0,0],[W,0],[W,H],[0,H]],flat=len<1;
 const M=[(W+x)/2,(cy+y)/2],keepSide=flat?rect:cut(rect,M,n,-1),gone=flat?[]:cut(rect,M,n,1);
 h.leaf.style.clipPath=poly(keepSide,0,0);
 const flap=gone.map(q=>{const k=2*((q[0]-M[0])*n[0]+(q[1]-M[1])*n[1])/(len*len);return[q[0]-k*n[0],q[1]-k*n[1]]});
 const f=h.fold.firstChild;f.style.clipPath=poly(flap,W,H);
 if(flat)return;
 // the fold shading is one ready-painted strip that is only moved, never repainted
 f.firstChild.style.transform='translate3d('+(M[0]+W)+'px,'+(M[1]+H)+'px,0) rotate('+Math.atan2(-n[1],-n[0])+'rad) scaleX('+Math.max(.01,Math.min(len/2,110)/110)+')';
}
// moving page styles all run on one shared clock, so a copied page carries on exactly where the real one is
function sync(...els){for(const n of els)if(n&&n.getAnimations)for(const a of n.getAnimations())if(String(a.animationName).startsWith('p-x'))a.startTime=0}
function begin(dir){
 let to=page+dir;
 if(SHARE){if(page<0&&dir>0)to=Math.max(to,span[0]);if(page===span[0]&&dir<0)to=-1;if(to>span[1]||(to>=0&&to<span[0]))return false;dir=to-page<0?-1:1}
 if(to<-1||to>=total())return false;
 const old=shown(),w=old.offsetWidth,before=copyOf(old),oh=old.offsetHeight,oldTop=old.scrollTop;
 if(page>=0&&old===$('form')){memo.t[$('form').dataset.key]=oldTop;remember()}
 g.from=page;g.dir=dir;g.hard=page<0||to<0;page=to;render();
 if(to<0&&lockKind()){stopLock();strap.classList.remove('open');setLock(1)}
 const now=shown(),h=Math.max(oh,now.offsetHeight),nowTop=now.scrollTop;
 if(dir>0){g.leaf=before;g.under=null}
 else{g.leaf=copyOf(now);g.under=before;before.classList.add('turn');now.style.visibility='hidden';$('book').append(before)}
 g.leaf.classList.add('turn');g.leaf.style.zIndex=2;g.leaf.style.height=h+'px';
 g.fold=document.createElement('div');g.fold.className='fold';
 const f=document.createElement('div');f.style.cssText='left:'+(-w)+'px;top:'+(-h)+'px;width:'+3*w+'px;height:'+3*h+'px';
 const shade=document.createElement('div');const D=2*Math.ceil(Math.hypot(w,h));shade.style.cssText='left:0;top:'+(-D/2)+'px;width:220px;height:'+D+'px;transform-origin:0 50%;will-change:transform;background:linear-gradient(90deg,rgba(0,0,0,.16),rgba(255,255,255,.22) 38px,rgba(0,0,0,.14) 110px,transparent)';f.append(shade);
 g.fold.append(f);$('book').append(g.leaf,g.fold);
 g.leaf.scrollTop=dir>0?oldTop:nowTop;if(g.under)g.under.scrollTop=oldTop;
 if(g.hard)g.fold.hidden=true;
 const look_=getComputedStyle(g.leaf);if(g.leaf.dataset.ps==='custom'){f.dataset.ps='custom';f.style.setProperty('background-size',w+'px '+h+'px','important')}else for(const p of['backgroundColor','backgroundImage','backgroundSize'])f.style[p]=look_[p];
 if((g.leaf.dataset.ps||'').startsWith('p-x'))f.dataset.ps=g.leaf.dataset.ps;
 sync(g.leaf,g.under,f,now);
 g.w=w;g.h=h;g.cy=g.y-$('book').getBoundingClientRect().top<h/2?0:h;
 pose(g,dir>0?w:-w,g.cy);return true;
}
let actx=null;
const wake=()=>{try{actx=actx||new(window.AudioContext||window.webkitAudioContext)();if(actx.state!=='running')actx.resume()}catch(e){}};
addEventListener('pointerdown',wake,true);addEventListener('keydown',wake,true);
function rustle(sec){
 if(!actx)return;
 const n=Math.floor(actx.sampleRate*sec),buf=actx.createBuffer(1,n,actx.sampleRate),d=buf.getChannelData(0);
 let grain=1;
 for(let i=0;i<n;i++){const k=i/n;if(i%220===0)grain=.35+Math.random()*.65;
  d[i]=(Math.random()*2-1)*grain*(Math.pow(Math.sin(Math.PI*k),1.5)*.8+(k>.82?Math.sin(Math.PI*(k-.82)/.18)*.7:0))}
 const src=actx.createBufferSource(),f=actx.createBiquadFilter(),v=actx.createGain(),t=actx.currentTime;
 src.buffer=buf;f.type='bandpass';f.Q.value=.7;f.frequency.setValueAtTime(1400,t);f.frequency.exponentialRampToValueAtTime(4200,t+sec*.7);f.frequency.exponentialRampToValueAtTime(1800,t+sec);
 v.gain.value=.35;src.connect(f).connect(v).connect(actx.destination);src.start();
}
const prefs={ba:true,pa:true,cs:true,ps:true,ts:true,dp:true,pb:true};
try{Object.assign(prefs,JSON.parse(localStorage.getItem('diary-prefs'))||{})}catch(e){}

document.querySelectorAll('[data-p]').forEach(c=>{
 const k=c.dataset.p,set=v=>{c.checked=prefs[k]=v;try{localStorage.setItem('diary-prefs',JSON.stringify(prefs))}catch(e){}};
 let x=null,swiped=false;c.checked=prefs[k];
 c.onpointerdown=e=>{x=e.clientX;swiped=false;c.setPointerCapture(e.pointerId)};
 c.onpointerup=e=>{if(x!==null&&Math.abs(e.clientX-x)>12){swiped=true;set(e.clientX>x)}x=null};
 c.onclick=e=>{if(swiped){e.preventDefault();swiped=false}else set(c.checked)};
});
$('burger').onclick=()=>$('prefs').hidden=false;
$('pback').onclick=()=>$('prefs').hidden=true;
function thud(sec,opening){
 const t=actx.currentTime,rate=actx.sampleRate;
 const noise=(start,len,type,freq,q,vol,shape)=>{
  const n=Math.floor(rate*len),buf=actx.createBuffer(1,n,rate),d=buf.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*shape(i/n);
  const src=actx.createBufferSource(),f=actx.createBiquadFilter(),v=actx.createGain();
  src.buffer=buf;f.type=type;f.frequency.value=freq;f.Q.value=q;v.gain.value=vol;
  src.connect(f).connect(v).connect(actx.destination);src.start(start);
 };
 const swell=k=>Math.pow(Math.sin(Math.PI*k),2),knock=k=>Math.min(1,k*60)*Math.exp(-7*k);
 if(opening){
  // quick leather flap, then loose pages fluttering
  noise(t,.09,'bandpass',750,1.2,1.4,knock);noise(t+.02,.05,'bandpass',2400,2,.5,knock);
  noise(t+.06,.3,'bandpass',1900,.8,.45,swell);
  for(let i=0;i<7;i++)noise(t+.14+i*.038+Math.random()*.012,.035,'highpass',2200+Math.random()*1800,.7,.42-i*.045,knock);
  noise(t+.45,.14,'lowpass',600,.7,.5,knock);
 }else{
  // pages gathering, then a flat leather clap
  noise(t+sec*.45,sec*.35,'bandpass',1600,.8,.3,swell);
  const hit=t+sec*.82;
  noise(hit,.13,'lowpass',700,.8,1.8,knock);noise(hit,.04,'bandpass',2100,1.2,.7,knock);noise(hit+.04,.16,'highpass',2800,.6,.14,swell);
 }
}
// a rip: sharp, uneven crackles of paper fibres
function ripSound(){
 if(!actx||!prefs.ts)return;
 const rate=actx.sampleRate,sec=.55,n=Math.floor(rate*sec),buf=actx.createBuffer(1,n,rate),d=buf.getChannelData(0);
 let a=0;
 for(let i=0;i<n;i++){const k=i/n;
  if(Math.random()<.004)a=.5+Math.random()*.5;else a*=.992;
  d[i]=(Math.random()*2-1)*Math.min(1,a+.22)*Math.min(1,k*25)*Math.pow(1-k,.6)}
 const src=actx.createBufferSource(),f=actx.createBiquadFilter(),v=actx.createGain(),t=actx.currentTime;
 src.buffer=buf;f.type='highpass';f.frequency.setValueAtTime(900,t);f.frequency.linearRampToValueAtTime(2600,t+sec);
 v.gain.value=.55;src.connect(f).connect(v).connect(actx.destination);src.start();
}
function finish(h,go){
 const tx=(h.dir>0)===go?-h.w:h.w,[x,y]=h.P;let t0=0;
 const ms=matchMedia('(prefers-reduced-motion:reduce)').matches||!(leaving?prefs.ba:prefs.pa)?1:leaving?1800:h.dragged?350+350*Math.abs(tx-x)/(2*h.w):1000;
 busy=true;if(go&&h.hard){if(prefs.cs)thud(Math.min(ms,1800)/1000,h.dir>0)}else if(go&&prefs.ps)rustle(Math.max(.35,Math.min(ms,900)/1000*.75));
 requestAnimationFrame(function step(t){
  t0=t0||t;
  const k=Math.max(0,Math.min(1,(t-t0)/ms)),e=h.dragged&&!leaving?1-Math.pow(1-k,3):k*k*k*(k*(6*k-15)+10);
  pose(h,x+(tx-x)*e,y+(h.cy-y)*e-Math.sin(Math.PI*e)*(h.cy?1:-1)*30*(go?1:0));
  if(k<1)return requestAnimationFrame(step);
  h.leaf.remove();h.fold.remove();if(h.under)h.under.remove();
  $('cover').style.visibility=$('form').style.visibility=$('list').style.visibility='';
  const a=$('list').firstChild;if(a)a.style.visibility='';
  if(!go){page=h.from;render()}
  else if(page>=0&&ready&&!reading){settings.last=page;try{localStorage.setItem(LK('diary-look'),JSON.stringify(settings))}catch(e){}if(col)push('settings')}
  sync($('form'));
  busy=false;
  relock();
 });
}
function atCorner(x,y){const r=$('book').getBoundingClientRect();return Math.min(x-r.left,r.right-x)<70&&Math.min(y-r.top,r.bottom-y)<70}
$('book').addEventListener('touchstart',e=>{const t=e.touches[0];if(atCorner(t.clientX,t.clientY)&&!e.target.closest('button,select,input'))e.preventDefault()},{passive:false});
const stopHold=()=>clearTimeout(timer);
$('book').onpointerdown=e=>{
 if((!reading&&!isEnded()&&e.target.matches('.write img[data-id],.write .mv'))||tool||busy||g||!e.isPrimary||e.target.closest('button,select,input[type=date],input[type=time],audio,.grip,[data-player]')||(tool&&e.target.closest('.ink')))return;
 g={x:e.clientX,y:e.clientY,id:e.pointerId,dir:0,angle:0};
 if(!e.target.closest('input,textarea,[contenteditable]')||document.activeElement!==e.target)timer=setTimeout(()=>{g=null;document.activeElement.blur();turnTo(-1)},5000);
};
$('book').onpointermove=e=>{
 if(!g||e.pointerId!==g.id)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(Math.hypot(dx,dy)>10)stopHold();
 if(!g.dir){
  if(atCorner(g.x,g.y)?Math.abs(dx)<6:Math.abs(dx)<12||Math.abs(dx)<Math.abs(dy))return;
  if(locked()){g=null;stopHold();nudge();return}
   document.activeElement.blur();$('book').setPointerCapture(e.pointerId);
  if(!prefs.pa){const to=page+(dx<0?(page<0?(settings.last||0)+1:1):-1);g=null;stopHold();turnTo(to);return}
  if(!begin(dx<0?(page<0?(settings.last||0)+1:1):-1)){g=null;return}
 }
 g.to=[(g.dir>0?g.w:-g.w)+dx*1.6,g.cy+dy];g.dragged=true;
 if(!g.hard){ // pulled further than the paper reaches, away from the binding
  const[x,y]=g.to,over=Math.max(Math.hypot(x,y-g.cy)-g.w,Math.hypot(x,y-(g.h-g.cy))-Math.hypot(g.w,g.h));
  if(!g.torn&&over>30&&Math.abs(dy)>80){g.torn=true;ripSound()}else if(over<5)g.torn=false;
 }
 if(!g.raf)g.raf=requestAnimationFrame(follow(g));
};
function follow(h){let last=0;return function tick(t){
 const a=1-Math.exp(-(last?t-last:16)/32);last=t;
 pose(h,h.P[0]+(h.to[0]-h.P[0])*a,h.P[1]+(h.to[1]-h.P[1])*a);
 h.raf=Math.hypot(h.to[0]-h.P[0],h.to[1]-h.P[1])>.5?requestAnimationFrame(tick):0;
}}
const release=e=>{
 if(!g||e.pointerId!==g.id)return;
 stopHold();const h=g;g=null;cancelAnimationFrame(h.raf);
 if(h.dir){const p=(h.w-(h.to||h.P)[0])/(2*h.w);finish(h,e.type==='pointerup'&&(h.dir>0?p>.2:p<.8))}
};
addEventListener('pointerup',release);addEventListener('pointercancel',release);
$('book').oncontextmenu=e=>{if(g)e.preventDefault()};
function jump(to){if(to>=0&&locked())return nudge();
 if(to<-1||to>=total())return;
 if(page>=0){memo.t[$('form').dataset.key]=$('form').scrollTop;remember()}
 page=to;render();sync($('form'));
 if(page<0&&lockKind()){stopLock();setLock(1);relock()}
 if(page>=0&&ready&&!reading){settings.last=page;try{localStorage.setItem(LK('diary-look'),JSON.stringify(settings))}catch(e){}if(col)push('settings')}
 shown().animate([{opacity:.35},{opacity:1}],{duration:200,easing:'ease-out'});
}
const strap=$('cover').querySelector('.strap');
let lockP=0,lockRun=0,lockBusy=false,lockTint='';
const lockKind=()=>(document.documentElement.dataset.cv||'').startsWith('k-');
const lockCan=document.createElement('canvas');lockCan.className='lockc';lockCan.setAttribute('aria-hidden','true');strap.append(lockCan);
const part=(a,b)=>Math.max(0,Math.min(1,(lockP-a)/(b-a))),soft=k=>k*k*(3-2*k);
// Draws the strap and its snap button as solid shapes. W,H is the cover, to() turns a point on the book into a point on screen.
function drawClasp(x,W,H,to,size,full){
 const u=W/400,T=8*u,D=40.8,y0=H*.56,y1=H*.68,x0=W*.6,custom=document.documentElement.dataset.cv==='k-custom'&&lockTint;
 const base=custom?lockTint:'#f4b4c8',rgb=base[0]==='#'?[1,3,5].map(i=>parseInt(base.slice(i,i+2),16)):base.match(/\d+/g).map(Number),mix=(k,to)=>'rgb('+rgb.map(v=>Math.round(v*k/100+to*(1-k/100)))+')',dark=k=>mix(k,0),pale=mix(70,255);
 const P=(a,b,c)=>to(a-Math.max(0,c)*.2,b-Math.max(0,c)*.32,c);
 const area=p=>p.reduce((s,[a,b],i)=>{const[c,d]=p[(i+1)%p.length];return s+a*d-c*b},0);
 const path=p=>{x.beginPath();p.forEach(([a,b],i)=>x[i?'lineTo':'moveTo'](a,b));x.closePath()};
 const fill=(p,c)=>{path(p);x.fillStyle=c;x.fill();x.strokeStyle=c;x.lineWidth=.7*size;x.stroke()};
 const slab=(a,b,c,d,e,f,turn)=>{
  const v=(i,j,k)=>{const q=[i?b:a,j?d:c,k?f:e];return P(...(turn?turn(...q):q))};
  for(const[face,colour]of[
   [[v(0,0,0),v(0,1,0),v(1,1,0),v(1,0,0)],dark(75)],
   [[v(1,0,1),v(1,0,0),v(1,1,0),v(1,1,1)],dark(68)],
   [[v(0,0,0),v(0,0,1),v(0,1,1),v(0,1,0)],dark(82)],
   [[v(0,0,0),v(1,0,0),v(1,0,1),v(0,0,1)],dark(86)],
   [[v(0,1,1),v(1,1,1),v(1,1,0),v(0,1,0)],dark(58)],
   [[v(0,0,1),v(1,0,1),v(1,1,1),v(0,1,1)],base]])if(area(face)>0)fill(face,colour);
  return[v(0,0,1),v(1,0,1),v(1,1,1),v(0,1,1)];
 };
 const stitch=(a,b,z,turn)=>{x.setLineDash([7*u*size,5*u*size]);x.strokeStyle=dark(60);x.lineWidth=1.8*u*size;
  for(const py of[y0+7*u,y1-7*u]){x.beginPath();const p=P(...(turn?turn(a,py,z):[a,py,z])),q=P(...(turn?turn(b,py,z):[b,py,z]));x.moveTo(...p);x.lineTo(...q);x.stroke()}
  x.setLineDash([])};
 const frontPart=()=>{
 // front flap: hinges open at the fore-edge
 const ang=soft(part(.45,1))*2.3,cs=Math.cos(ang),sn=Math.sin(ang);
 const flip=(a,b,c)=>[W+(a-W)*cs+(c-T)*sn,b,T-(a-W)*sn+(c-T)*cs];
 x.globalAlpha=1-part(.82,1);
 if(!x.globalAlpha){x.globalAlpha=1;return}
 // the strap with its rounded end
 const r=(y1-y0)/2,mid=(y0+y1)/2,end=W+(full?T:0);
 const shape=inset=>{const out=[[end-inset,y0+inset]];for(let i=0;i<=16;i++){const t=(270-i*11.25)*Math.PI/180;out.push([x0+r+(r-inset)*Math.cos(t),mid+(r-inset)*Math.sin(t)])}out.push([end-inset,y1-inset]);return out};
 const sheet=(pts,z)=>pts.map(([a,b])=>P(...flip(a,b,z)));
 // soft shadow under the flap
 x.save();x.shadowColor='rgba(0,0,0,.4)';x.shadowBlur=(7+20*Math.sin(ang))*size;x.shadowOffsetX=1e4;
 path(shape(0).map(([a,b])=>{const[p,q]=P(a+3*u,b+8*u,0);return[p-1e4,q]}));x.fillStyle='#000';x.fill();x.restore();
 const out=shape(0),up=area(sheet(out,T))<0,layers=Math.max(5,Math.ceil(T*size*1.4));
 for(let i=0;i<=layers;i++){const k=(up?i:layers-i)/layers;fill(sheet(out,T*k),k<1?dark(70):base)}
 if(up){
  const g=x.createLinearGradient(...P(...flip(W,y0,T)),...P(...flip(W,y1,T)));g.addColorStop(0,pale);g.addColorStop(.55,base);g.addColorStop(1,dark(88));
  path(sheet(out,T));x.fillStyle=g;x.fill();
  const seam=sheet(shape(7*u),T);x.setLineDash([7*u*size,5*u*size]);x.strokeStyle=dark(65);x.lineWidth=2*u*size;x.beginPath();seam.forEach(([a,b],i)=>x[i?'lineTo':'moveTo'](a,b));x.stroke();x.setLineDash([]);
 }
 // the snap button: pressed, then pops free before the strap swings open
 const bx=x0+r+2*u,press=Math.sin(Math.PI*part(0,.18)),pop=soft(part(.14,.4)),R=23*u,tall=(19-11*press)*u,z0=T+pop*9*u,z1=z0+tall;
 const ring=(rad,z,ox=0,oy=0)=>{const pts=[];for(let i=0;i<32;i++){const t=i*Math.PI/16;pts.push(P(...flip(bx+ox+rad*Math.cos(t),mid+oy+rad*Math.sin(t),z)))}return pts};
 fill(ring(R*.55,T+.5*u),dark(55));
 const seen=area(ring(R,z1))>0,n=Math.max(8,Math.ceil(tall*size*1.8));
 for(let i=0;i<=n;i++){const k=(seen?i:n-i)/n;fill(ring(R*(k>.75?1-(k-.75)*.3:1),z0+tall*k),k<.18?dark(55):k>.82?pale:k>.6?base:dark(80))}
 if(seen){
  const cap=ring(R*.92,z1),g=x.createLinearGradient(...P(...flip(bx-R,mid-R,z1)),...P(...flip(bx+R,mid+R,z1)));
  g.addColorStop(0,'#fff');g.addColorStop(.35,pale);g.addColorStop(1,dark(78));path(cap);x.fillStyle=g;x.fill();x.strokeStyle=dark(60);x.lineWidth=1.5*u*size;x.stroke();
  const flower=(colour,off)=>{for(let i=0;i<6;i++){const t=(i*60-90)*Math.PI/180;fill(ring(4.6*u,z1,9*u*Math.cos(t)+off,9*u*Math.sin(t)+off),colour)}fill(ring(5.5*u,z1,off,off),colour)};
  flower(dark(62),1.4*u);flower('#fff',0);fill(ring(2.6*u,z1),dark(80));
 }
 x.globalAlpha=1;
 };
 if(!full)return frontPart();
 // the plain strap end fixed to the back cover
 const backPart=()=>{
  slab(W*.76,W+T,y0,y1,-D-T,-D);
  x.setLineDash([7*u*size,5*u*size]);x.strokeStyle=dark(60);x.lineWidth=1.8*u*size;
  for(const py of[y0+7*u,y1-7*u]){x.beginPath();x.moveTo(...P(W*.76+5*u,py,-D-T));x.lineTo(...P(W,py,-D-T));x.stroke()}
  x.setLineDash([]);
 };
 // which faces of the book are really towards the eye, perspective included
 const cover=z=>area([to(0,0,z),to(W,0,z),to(W,H,z),to(0,H,z)]),seeFront=cover(0)>0,seeBack=cover(-D)<0;
 // anything on a face turned away only shows where it sticks out past the outline of the book
 const pts=[];
 [[W-40,40,40,-90],[W-40,H-40,40,0],[12,H-12,12,90],[12,12,12,180]].forEach(([a,b,rad,from])=>{for(let k=0;k<=8;k++){const t=(from+k*11.25)*Math.PI/180,px=a+rad*Math.cos(t),py=b+rad*Math.sin(t);pts.push(to(px,py,0),to(px,py,-D))}});
 pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const half=list=>{const h=[];for(const p of list){while(h.length>1){const[a,b]=h[h.length-2],[c,d]=h[h.length-1];if((c-a)*(p[1]-b)-(d-b)*(p[0]-a)>0)break;h.pop()}h.push(p)}h.pop();return h};
 const hull=half(pts).concat(half(pts.slice().reverse()));
 const behind=draw=>{x.save();x.beginPath();x.rect(0,0,x.canvas.width,x.canvas.height);hull.forEach(([a,b],i)=>x[i?'lineTo':'moveTo'](a,b));x.closePath();x.clip('evenodd');draw();x.restore()};
 // far things first, then the near faces, then the wrap round the fore-edge
 if(!seeFront)behind(frontPart);
 if(!seeBack)behind(backPart);
 if(seeBack)backPart();
 if(seeFront)frontPart();
 if(area([P(W+T,y0,T),P(W+T,y0,-D-T),P(W+T,y1,-D-T),P(W+T,y1,T)])>0)slab(W,W+T,y0,y1,-D-T,T);
}
// the lock on the full-size cover
function paintCoverLock(){
 const c=$('cover'),W=c.offsetWidth,H=c.offsetHeight;if(!W||!H)return;
 const cw=Math.round(W*.6),ch=Math.round(H*.5),left=W-cw,top=Math.round(H*.4),d=Math.min(2,devicePixelRatio||1);
 if(lockCan.width!==Math.round(cw*d)||lockCan.height!==Math.round(ch*d)){lockCan.width=Math.round(cw*d);lockCan.height=Math.round(ch*d)}
 lockCan.style.cssText='width:'+cw+'px;height:'+ch+'px;top:'+Math.round(top-H*.56)+'px';
 const x=lockCan.getContext('2d');x.clearRect(0,0,lockCan.width,lockCan.height);
 if(lockKind())drawClasp(x,W,H,(a,b,z)=>{const f=1100/(1100-z);return[(W/2+(a-W/2)*f-left)*d,(H/2+(b-H/2)*f-top)*d]},d,false);
}
// the lock on the spinning diary in the menu, following whatever pose the book is in
function paintBookLock(){
 const st=$('stage'),m=$('mini'),I=$('intro');let c=$('lockpic');
 if(!c){c=document.createElement('canvas');c.id='lockpic';c.setAttribute('aria-hidden','true');st.append(c)}
 const x=c.getContext('2d');
 if(I.hidden||!m.offsetWidth||!lockKind()){x.clearRect(0,0,c.width,c.height);return}
 const W=st.clientWidth,H=st.clientHeight,d=Math.min(2,devicePixelRatio||1),w=m.offsetWidth,h=m.offsetHeight,moving=I.classList.contains('moving'),r=st.getBoundingClientRect();
 // while the book flies to or from the page, the drawing has to span the whole screen
 const side=moving?r.left:60,pad=moving?r.top:110,fw=moving?innerWidth:W+120,fh=moving?innerHeight:H+220;
 c.style.cssText='left:'+(-side)+'px;top:'+(-pad)+'px;width:'+fw+'px;height:'+fh+'px';
 const cw=Math.round(fw*d),ch=Math.round(fh*d);
 if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch}
 x.clearRect(0,0,cw,ch);
 const t=getComputedStyle(m).transform,M=new DOMMatrix(t==='none'?undefined:t);
 const to=(a,b,z)=>{const p=M.transformPoint(new DOMPoint(a-w/2,b-h/2,z)),f=900/(900-p.z);return[(W/2+side+(w/2+p.x)*f)*d,(H/2+pad+(h/2+p.y)*f)*d]};
 drawClasp(x,w,h,to,Math.hypot(M.m11,M.m12,M.m13)*d,true);
}
let followRaf=0;
function followBook(){cancelAnimationFrame(followRaf);paintBookLock();const I=$('intro');if(!I.hidden&&I.classList.contains('moving'))followRaf=requestAnimationFrame(followBook)}
function paintLocks(){paintCoverLock();paintBookLock()}
function setLock(p){lockP=p;paintCoverLock()}
function stopLock(){cancelAnimationFrame(lockRun);lockRun=0;lockBusy=false}
function lockClick(open){
 if(!actx||!prefs.cs)return;
 const rate=actx.sampleRate,t=actx.currentTime;
 for(const[at,freq,vol]of open?[[.1,2400,.9],[.16,1100,.5],[.5,600,.35]]:[[0,700,.35],[.05,2200,.95]]){
  const n=Math.floor(rate*.045),buf=actx.createBuffer(1,n,rate),data=buf.getChannelData(0);
  for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*Math.exp(-9*i/n);
  const src=actx.createBufferSource(),f=actx.createBiquadFilter(),v=actx.createGain();
  src.buffer=buf;f.type='bandpass';f.frequency.value=freq;f.Q.value=4;v.gain.value=vol*2;src.connect(f).connect(v).connect(actx.destination);src.start(t+at);
 }
}
function moveLock(to,ms,done){
 stopLock();const from=lockP;let t0=0;
 if(matchMedia('(prefers-reduced-motion:reduce)').matches){setLock(to);if(done)done();return}
 lockBusy=true;
 lockRun=requestAnimationFrame(function step(t){
  t0=t0||t;const k=Math.min(1,(t-t0)/(ms*Math.max(.35,Math.abs(to-from))));
  setLock(from+(to-from)*k);
  if(k<1)lockRun=requestAnimationFrame(step);else{lockRun=0;lockBusy=false;if(done)done()}
 });
}
// after the cover has shut, the flap swings back over and the button snaps closed
function relock(){
 if(page>=0||!lockKind()||!lockP)return;
 strap.classList.remove('open');moveLock(0,950,()=>lockClick(false));
}
if(window.ResizeObserver)new ResizeObserver(()=>paintCoverLock()).observe($('cover'));
new MutationObserver(()=>{if(!lockKind()){stopLock();lockP=0}paintLocks()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-cv']});
new MutationObserver(followBook).observe($('intro'),{attributes:true,attributeFilter:['class','hidden']});
const locked=()=>page<0&&(document.documentElement.dataset.cv||'').startsWith('k-')&&!strap.classList.contains('open');
function nudge(){strap.classList.remove('nudge');void strap.offsetWidth;strap.classList.add('nudge');say('Tap or swipe the lock to open.')}
function openLock(){
 if(busy||!locked())return;g=null;clearTimeout(timer);strap.classList.remove('nudge');strap.classList.add('open');lockClick(true);
 moveLock(1,1250,()=>{if(page<0){g=null;turnTo(settings.last||0)}setTimeout(()=>{if(page<0&&!busy)relock()},600)});
}
// Lock diaries ask for the phone's own screen lock (PIN, pattern, fingerprint or face) before opening
let verifying=false;
// ☰ switch; diaries that already set the lock up stay on until switched off
const phoneLockOn=()=>{try{const v=localStorage.getItem('diary-phonelock');return v===null?!!localStorage.getItem('diary-lockkey'):v==='1'}catch(e){return false}};
async function verifyOwner(){
 const P=window.PublicKeyCredential;
 if(!P||!(await P.isUserVerifyingPlatformAuthenticatorAvailable().catch(()=>false))){say('This device has no screen lock the diary can use, so it opens without one.');return true}
 const rand=n=>crypto.getRandomValues(new Uint8Array(n));
 const setup=async()=>{
  const c=await navigator.credentials.create({publicKey:{challenge:rand(32),rp:{name:'My Diary'},user:{id:rand(16),name:'My Diary lock',displayName:'My Diary lock'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'discouraged'},timeout:60000}});
  localStorage.setItem('diary-lockkey',btoa(String.fromCharCode(...new Uint8Array(c.rawId))));
 };
 try{
  const saved=localStorage.getItem('diary-lockkey');
  if(!saved){await setup();return true}
  await navigator.credentials.get({publicKey:{challenge:rand(32),allowCredentials:[{type:'public-key',id:Uint8Array.from(atob(saved),c=>c.charCodeAt(0))}],userVerification:'required',timeout:60000}});
  return true;
 }catch(e){
  // a removed passkey would lock you out, so offer to set it up again (this asks for the screen lock too)
  if(localStorage.getItem('diary-lockkey')&&confirm('Couldn’t verify. Set up the phone lock for this diary again?'))try{await setup();return true}catch(x){}
  say('The diary stays locked.');return false;
 }
}
async function unlock(){
 if(busy||verifying||!locked())return;verifying=true;
 const ok=!phoneLockOn()||await verifyOwner();verifying=false;
 if(ok)openLock();else moveLock(0,500);
}
let downOn=false,tug=null,pulled=false;
strap.onpointerdown=e=>{e.stopPropagation();downOn=true;pulled=false;tug={x:e.clientX,y:e.clientY};try{strap.setPointerCapture(e.pointerId)}catch(x){}};
// swiping the clasp opens it under the finger; let go early and it snaps shut again
strap.onpointermove=e=>{
 if(!downOn||!locked()||busy)return;
 const d=Math.hypot(e.clientX-tug.x,e.clientY-tug.y);
 if(d>8)pulled=true;
 if(pulled){stopLock();setLock(Math.min(.8,d/150))}
};
strap.onpointerup=e=>{e.stopPropagation();if(downOn){if(!pulled||lockP>.22)unlock();else moveLock(0,500)}downOn=false};
strap.onpointercancel=()=>{if(downOn&&pulled&&locked())moveLock(0,500);downOn=false};
strap.onclick=e=>{e.stopPropagation();if(pulled){pulled=false;return}unlock()};
strap.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();unlock()}};
function turnTo(to){
 if(to>=0&&!busy&&!g&&locked())return nudge();
 if(busy||g||to===page)return;
 stopHold();
 if(!(leaving?prefs.ba:prefs.pa))return jump(to);
 g={y:$('book').getBoundingClientRect().bottom};
 const h=g,ok=begin(to-page);g=null;if(ok)finish(h,true);
}
$('cover').onclick=()=>turnTo(settings.last||0);
$('cover').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();locked()?unlock():turnTo(settings.last||0)}};
$('close').onclick=()=>turnTo(-1);
let settings={};
try{settings=JSON.parse(localStorage.getItem(LK('diary-look')))||{}}catch(e){}
let touched=false;
const PAINT=['#000000','#7f7f7f','#880015','#ed1c24','#ff7f27','#fff200','#22b14c','#00a2e8','#3f48cc','#a349a4','#ffffff','#c3c3c3','#b97a57','#ffaec9','#ffc90e','#f6e7c4','#b5e61d','#99d9ea','#7092be','#c8bfe7','#7a3f24','#6e2232','#2f4a35','#26395c'];
const choose=(t,c)=>{$(t).value=c;touched=true;look()};
function mark(){document.querySelectorAll('.island button').forEach(b=>b.classList.toggle('on',b.dataset.c===$(b.parentNode.dataset.t).value))}
document.querySelectorAll('.island').forEach(box=>{
 for(const c of PAINT){const b=document.createElement('button');b.type='button';b.dataset.c=c;b.style.background=c;b.setAttribute('aria-label',c);b.onclick=()=>choose(box.dataset.t,c);box.append(b)}
 const own=document.createElement('input');own.type='color';own.setAttribute('aria-label','Custom colour');own.oninput=e=>{e.stopPropagation();choose(box.dataset.t,own.value)};box.append(own);
});
document.querySelectorAll('.pal').forEach(b=>b.onclick=()=>{const box=document.querySelector('.island[data-t="'+b.dataset.for+'"]');box.hidden=!box.hidden});
let ranges=[];
for(const c of PAINT){const b=document.createElement('button');b.type='button';b.className='sw';b.dataset.k=c;b.style.background=c;b.setAttribute('aria-label',c);b.onclick=()=>colour(c);$('swatches').append(b)}
$('inkc').oninput=e=>{e.stopPropagation();colour($('inkc').value)};showPick();
const styleFor=p=>ranges.reduce((st,r)=>p+1>=r[0]&&p+1<=r[1]?r[2]:st,$('pstyle').value);
$('rstyle').innerHTML=$('pstyle').innerHTML;$('rstyle').value='wide';
function rules(){
 const L=$('rules');L.textContent='';
 ranges.forEach((r,i)=>{
  const row=document.createElement('div'),t=document.createElement('span'),x=document.createElement('button');
  const name=[...$('pstyle').options].find(o=>o.value===r[2]);
  t.textContent='Pages '+r[0]+' to '+r[1]+': '+(name?name.text:r[2]);
  x.type='button';x.textContent='✕';x.setAttribute('aria-label','Remove this rule');x.onclick=()=>{ranges.splice(i,1);touched=true;rules();look()};
  row.append(t,x);L.append(row);
 });
}
$('radd').onclick=()=>{
 const a=parseInt($('rfrom').value),b=parseInt($('rto').value||$('rfrom').value);
 if(!(a>=1&&b>=a)){$('rmsg').textContent='Enter a first page, and a last page that isn’t smaller.';return}
 ranges.push([a,b,$('rstyle').value]);$('rfrom').value=$('rto').value=$('rmsg').textContent='';touched=true;rules();look();
};
addEventListener('keydown',e=>{if(e.key==='Tab')document.body.classList.add('kbd')});
addEventListener('pointerdown',()=>document.body.classList.remove('kbd'));
addEventListener('change',e=>{if(!document.body.classList.contains('kbd')&&e.target.matches('select,input[type=color]'))e.target.blur()});
let eff=0;
const base=()=>+$('gap').value||32,G=()=>eff||base();
let bgCopy={};
try{bgCopy=JSON.parse(localStorage.getItem('diary-bg'))||{}}catch(e){}
let baked={src:'',url:''};
function bakedBg(src){
 if(baked.src===src)return baked.url||src;
 baked={src,url:''};const im=new Image();
 im.onload=()=>{const k=Math.min(1,800/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas'),W=c.width=Math.round(im.naturalWidth*k),H=c.height=Math.round(im.naturalHeight*k),x=c.getContext('2d');
  x.drawImage(im,0,0,W,H);x.fillStyle='rgba(249,242,224,.74)';x.fillRect(0,0,W,H);
  const g=x.createRadialGradient(W/2,H/2,Math.min(W,H)*.45,W/2,H/2,Math.hypot(W,H)/2);g.addColorStop(0,'rgba(120,90,40,0)');g.addColorStop(1,'rgba(120,90,40,.22)');x.fillStyle=g;x.fillRect(0,0,W,H);
  c.toBlob(b=>{if(b&&baked.src===src){baked.url=URL.createObjectURL(b);paintBg()}},'image/jpeg',.85)};
 im.src=src;return src;
}
function paintBg(){
 $('bgrow').hidden=$('pstyle').value!=='custom'&&$('rstyle').value!=='custom';
 const id=settings.bg||'';let tag=document.getElementById('bgstyle');
 if(!tag){tag=document.createElement('style');tag.id='bgstyle';document.head.append(tag)}
 const src=bgCopy.url&&(!id||bgCopy.id===id)?bgCopy.url:id&&!id.startsWith('local:')?'/_blob/'+id:'',url=src&&bakedBg(src);
 const css=url?'#book .page[data-ps=custom],.fold>div[data-ps=custom]{background-color:#f7efdc!important;background-image:url("'+url+'")!important;background-size:cover!important;background-position:center!important;background-attachment:scroll!important}':'';
 if(tag.textContent!==css)tag.textContent=css;
}
async function smallPhoto(file){
 const u=URL.createObjectURL(file),im=new Image();
 await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=u}).catch(async e=>{
  const r=await new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(file)});
  await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=r});
 });
 const k=Math.min(1,1000/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');
 c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
 URL.revokeObjectURL(u);return c;
}
$('bgpick').onclick=()=>$('bgfile').click();
$('bgfile').onchange=async e=>{
 e.stopPropagation();const f=$('bgfile').files[0];$('bgfile').value='';if(!f)return;
 $('bgmsg').textContent='Adding…';
 try{
  const c=await smallPhoto(f);
  bgCopy={id:'',url:c.toDataURL('image/jpeg',.75)};settings.bg='';touched=true;paintBg();
  if(assets){try{const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.75));settings.bg=bgCopy.id=(await assets.upload(blob)).id}catch(x){}}
  if(!settings.bg)settings.bg=bgCopy.id='local:'+Date.now();
  try{localStorage.setItem('diary-bg',JSON.stringify(bgCopy))}catch(x){}
  paintBg();saveLook();$('bgmsg').textContent='Photo added.';
 }catch(x){$('bgmsg').textContent='Couldn’t add that photo. Try another.'}
};
$('rstyle').addEventListener('change',()=>paintBg());
const cust={adeco:'',pdeco:''};let picking='';
const chosen=id=>$(id).value==='custom'?cust[id]:$(id).value;
function paintDeco(){
 for(const id of['adeco','pdeco'])$(id).options[0].textContent=cust[id]?'Custom: '+cust[id]:'Custom emoji';
 let tag=document.getElementById('decostyle');if(!tag){tag=document.createElement('style');tag.id='decostyle';document.head.append(tag)}
 const a=chosen('adeco'),p=chosen('pdeco');let css='';
 if(a)css+='#book [data-player]{position:relative;overflow:visible!important}#book [data-player]::after{content:"'+a+'";position:absolute;left:-7px;top:-9px;font-size:18px;line-height:1;pointer-events:none}';
 if(p){
  const svg="<svg xmlns='http://www.w3.org/2000/svg' width='30' height='30'><text x='15' y='24' font-size='23' text-anchor='middle'>"+p+'</text></svg>';
  const u='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
  css+='#book .write div:has(>img[data-id]){position:relative;width:fit-content;max-width:100%}#book .write div:has(>img[data-id])[align=center],#book .write div:has(>img[data-id])[style*=center]{margin-inline:auto}';
  css+='#book .write img[data-id]{width:auto!important;max-width:100%;padding:0}';
  // tape: a see-through strip with torn ends across each corner
  const tape=(c,x,y,r)=>'url("data:image/svg+xml,'+encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48'><path transform='translate("+x+" "+y+") rotate("+r+")' d='M-22-8L22-8L19-4L22 0L19 4L22 8L-22 8L-19 4L-22 0L-19-4Z' fill='#f3e6a8' fill-opacity='.72' stroke='#8a7a3a' stroke-opacity='.35'/></svg>")+'") '+c+'/48px no-repeat';
  if(p==='tape')css+='#book .write div:has(>img[data-id])::after{content:"";position:absolute;inset:-11px;pointer-events:none;background:'+[tape('left top',18,18,-45),tape('right top',30,18,45),tape('left bottom',18,30,45),tape('right bottom',30,30,-45)].join(',')+'}';
  else css+='#book .write div:has(>img[data-id])::after{content:"";position:absolute;inset:-11px;pointer-events:none;background:'+['left top','right top','left bottom','right bottom'].map(q=>u+' '+q+'/26px no-repeat').join(',')+'}';
 }
 if(tag.textContent!==css)tag.textContent=css;
}
function fillGrid(){
 const G_=$('dgrid');
 if(!G_.firstChild)for(const item of ALL.split('|')){const i=item.indexOf(' '),b=document.createElement('button');b.type='button';b.textContent=item.slice(0,i);b.dataset.n=item.slice(i+1);G_.append(b)}
 for(const b of G_.children)b.hidden=false;
}
for(const id of['adeco','pdeco'])$(id).addEventListener('change',()=>{
 picking=$(id).value==='custom'?id:'';$('deco').hidden=!picking;if(picking){fillGrid();$('dsearch').value='';$('dnone').hidden=true}
});
$('dsearch').oninput=e=>{
 e.stopPropagation();const q=$('dsearch').value.trim().toLowerCase().split(/\s+/);let any=false;
 for(const b of $('dgrid').children){const n=' '+b.dataset.n;b.hidden=!q.every(t=>n.includes(' '+t));any=any||!b.hidden}
 $('dnone').hidden=any;
};
$('dgrid').onclick=e=>{const b=e.target.closest('button');if(!b||!picking)return;cust[picking]=b.textContent;$('deco').hidden=true;touched=true;look()};
let pos;
const POS0={x:0,y:0,s:1,b:0,w:0,q:0,f:0,r:0,k:0,l:0,h:0};
const fixPos=p=>({t:{...POS0,...(p&&p.t)},o:{...POS0,...(p&&p.o)}});
function placeNames(){const st=document.documentElement.style;for(const k of['t','o']){const p=pos[k],v=(n,x)=>st.setProperty('--'+k+n,x);
 v('x',p.x);v('y',p.y);v('s',p.s);v('sx',p.s*(1-p.q*.006));v('sy',p.s*(1+p.q*.004));v('r',p.r+'deg');v('k',-p.k+'deg');v('l',p.l/100+'em');if(p.h)v('h',1.2+p.h/50);else st.removeProperty('--'+k+'h');
 v('f',p.f?'linear-gradient('+(p.f>0?90:270)+'deg,#000 '+(100-Math.abs(p.f))+'%,rgba(0,0,0,'+(1-Math.abs(p.f)/100)+'))':'none')}}
function nameFx(sel,fx,bend=0){
 document.querySelectorAll(sel).forEach(n=>{
  const text=n.textContent;n.dataset.fx=fx;const wave=(sel==='.ctitle'?pos.t:pos.o).w,shaped=!!(bend||wave);n.toggleAttribute('data-bent',shaped&&!!text);
  if((fx!=='curved'&&!shaped)||!text)return;
   const k=(fx==='curved'?80:0)+bend*1.2,flat=parseFloat(getComputedStyle(n).fontSize)*300/(n.parentNode.clientWidth||360);
  const NS='http://www.w3.org/2000/svg',make=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e};
  const step=50+(sel==='.ctitle'?pos.t:pos.o).h*.6,lines=text.split('\n'),svg=make('svg',{viewBox:'0 0 300 '+(50+step*lines.length),role:'img','aria-label':lines.join(' ')}),size=Math.min(fx!=='curved'?flat:sel==='.ctitle'?40:26,460/Math.max(1,...lines.map(l=>[...l].length)));
  lines.forEach((l,i)=>{const id='arc'+Math.random().toString(36).slice(2),y=i*step,words=make('text',{fill:'currentColor','font-size':size,'text-anchor':'middle'}),path=make('textPath',{href:'#'+id,startOffset:'50%'});
   path.textContent=l;words.append(path);svg.append(make('path',{id,d:wave?'M'+Array.from({length:57},(_,j)=>{const u=j/56;return (10+280*u)+' '+(50+k/2+y-2*u*(1-u)*k+wave*.18*Math.sin(u*4*Math.PI))}).join(' L'):'M10 '+(50+k/2+y)+' Q150 '+(50-k/2+y)+' 290 '+(50+k/2+y),fill:'none'}),words)});
  n.textContent='';n.append(svg);
 });
}
// the faded paper is painted once into a picture, so page turns don't redraw its layers every frame
let fadeKey='';
function bakeFade(col){
 if(col===fadeKey)return;fadeKey=col;
 const c=document.createElement('canvas'),W=c.width=480,H=c.height=800,x=c.getContext('2d'),rgb=[1,3,5].map(i=>parseInt(col.substr(i,2),16)),edge=rgb.map((v,i)=>Math.round(v*.55+[107,68,32][i]*.45));
 x.fillStyle=col;x.fillRect(0,0,W,H);
 for(const[px,py]of[[0,0],[W,0],[0,H],[W,H]]){const g=x.createRadialGradient(px,py,0,px,py,Math.hypot(W,H)*.42);g.addColorStop(0,'rgb('+edge+')');g.addColorStop(1,'rgba('+edge+',0)');x.fillStyle=g;x.fillRect(0,0,W,H)}
 const show=()=>document.documentElement.style.setProperty('--fadebg','url('+c.toDataURL('image/jpeg',.92)+')');
 show();
 // lay the diary's own paper grain on top, the same texture as before
 const m=getComputedStyle(document.documentElement).getPropertyValue('--grain').match(/url\(\s*["']?(.*?)["']?\s*\)$/);
 if(!m)return;
 const img=new Image();img.onload=()=>{if(col!==fadeKey)return;try{const t=document.createElement('canvas');t.width=t.height=200;t.getContext('2d').drawImage(img,0,0,200,200);x.fillStyle=x.createPattern(t,'repeat');x.fillRect(0,0,W,H);show()}catch(e){}};
 img.src=m[1].replace(/\\"/g,'"');
}
function look(){
 bakeFade($('fadec').value);
 const fc=$('fadec').value,h2=fc.slice(1),dark=[0,2,4].reduce((a,i,j)=>a+parseInt(h2.substr(i,2),16)*[.299,.587,.114][j],0)<140,rs=document.documentElement.style;
 rs.setProperty('--fade',fc);rs.setProperty('--fink',dark?'#fff8ec':'#3d2a18');rs.setProperty('--fsoft',dark?'#e8d9c4':'#6e5438');rs.setProperty('--frule',dark?'rgba(255,255,255,.3)':'rgba(90,70,50,.28)');
 
 paintBg();paintDeco();
 $('gapv').textContent=$('gapt').textContent=base();$('gap2').value=base();eff=0;$('form').style.removeProperty('--gap');document.documentElement.style.setProperty('--gap',base()+'px');
 $('form').dataset.ps=styleFor(page);
 const name=$('name').value.trim()||'My Diary';
 document.querySelectorAll('.ctitle,main>h1').forEach(n=>n.textContent=name);
 document.querySelectorAll('.cowner').forEach(n=>{n.textContent=$('owner').value.trim();n.style.color=$('ocolor').value});
 document.querySelectorAll('.ctitle').forEach(n=>n.style.color=$('tcolor').value);
 nameFx('.ctitle',$('tfx').value,pos.t.b);nameFx('.cowner',$('nfx').value,pos.o.b);placeNames();mark();
 const r=document.documentElement.style;r.setProperty('--f',"'"+$('font').value+"'");r.setProperty('--accent',$('color').value);const h=$('color').value.slice(1),lum=[0,2,4].reduce((a,i,j)=>a+parseInt(h.substr(i,2),16)*[.299,.587,.114][j],0);r.setProperty('--on',lum>150?'#2b1c10':'#f6e7c4');
}
function fill(){if(typeof wear==='function'&&document.getElementById('coverstyle'))wear();pos=fixPos(settings.pos);$('name').value=settings.name||'';if(!window.SHARE&&settings.cover==='k-rumi'&&!settings.sf){settings.font='Special Font';settings.sf=1}$('font').value=settings.font||'Newsreader';$('pstyle').value=settings.pstyle||'lined';$('adeco').value=settings.adeco||'';$('pdeco').value=settings.pdeco||'';cust.adeco=settings.acust||'';cust.pdeco=settings.pcust||'';ranges=[...(settings.ranges||[])].map(r=>Array.isArray(r)?r:[r.a,r.b,r.s]);rules();$('color').value=settings.color||'#7a3f24';$('fadec').value=settings.fade||'#f3d9d9';$('gap').value=settings.gapSet&&settings.gap||32;$('since').value=settings.since||today();$('owner').value=settings.owner||'';$('ocolor').value=settings.ocolor||'';$('tcolor').value=settings.tcolor||'';$('tfx').value=settings.tfx||'';$('nfx').value=settings.nfx||'';look()}
const mini=copyOf($('cover'));for(let n=12;n>0;n--){const i=document.createElement('i');i.className=n===12||n<3?'back':n%3?'':'alt';i.style.transform='translateZ('+(-3.4*n)+'px)';$('mini').append(i)}
$('mini').append(mini);
// same projection as the CSS: perspective 900, scale .46, rotateX 64deg, rotateZ 22deg
const view={rz:22,rx:64},goal={rz:22,rx:64};
const turn=a=>((a+180)%360+360)%360-180;
let adjK=0,adjTo=0;
const zoom3d=()=>{const z=.46*Math.min(1,.8+.2*Math.abs(Math.sin(view.rx*Math.PI/180))/.89);if(!adjK)return z;const s=$('stage'),m=$('mini');return z+(Math.min((s.clientHeight-28)/m.offsetHeight,(s.clientWidth-32)/m.offsetWidth)-z)*adjK};
const miniPose=()=>'translate(-50%,-50%) scale('+zoom3d()+') rotateX('+turn(view.rx)+'deg) rotateZ('+turn(view.rz)+'deg)';
function drawBook(){
 const st=$('stage'),m=$('mini'),I=$('intro');
 if(I.hidden||I.classList.contains('moving')||!m.offsetWidth)return;
 let c=$('pic');if(!c){c=document.createElement('canvas');c.id='pic';c.setAttribute('aria-hidden','true');st.prepend(c)}
 const pad=110,W=st.clientWidth,H=st.clientHeight,d=Math.min(2,devicePixelRatio||1),w=m.offsetWidth,h=m.offsetHeight;
 c.style.cssText='left:-14px;top:'+(-pad)+'px;width:'+(W+28)+'px;height:'+(H+2*pad)+'px';
 const cw=Math.round((W+28)*d),ch=Math.round((H+2*pad)*d);
 if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch}
 const x=c.getContext('2d'),rz=view.rz*Math.PI/180,rx=view.rx*Math.PI/180;x.clearRect(0,0,c.width,c.height);x.lineJoin='round';
 const project=(px,py,z)=>{
  const X=px-w/2,Y=py-h/2,x1=X*Math.cos(rz)-Y*Math.sin(rz),y1=X*Math.sin(rz)+Y*Math.cos(rz);
  const f=900/(900-(y1*Math.sin(rx)+z*Math.cos(rx)));
  return[(W/2+14+x1*zoom3d()*f)*d,(H/2+pad+(y1*Math.cos(rx)-z*Math.sin(rx))*zoom3d()*f)*d];
 };
 // rounded page outline: 12px on the spine side, 40px on the open side
 const outline=(z,ox=0,oy=0,away=0)=>{
  x.beginPath();
  [[w-40,40,40,-90],[w-40,h-40,40,0],[12,h-12,12,90],[12,12,12,180]].forEach(([cx,cy,r,a],i)=>{
   for(let k=0;k<=8;k++){const t=(a+k*11.25)*Math.PI/180,[u,v]=project(cx+r*Math.cos(t)+ox,cy+r*Math.sin(t)+oy,z);x[i||k?'lineTo':'moveTo'](u+away,v)}
  });
  x.closePath();
 };
 const css=getComputedStyle(document.documentElement),accent=(css.getPropertyValue('--cvc')||css.getPropertyValue('--accent')).trim()||'#7a3f24';
 const front=Math.cos(rx)>0;m.style.opacity=front?'':'0';
 for(let i=0;i<=12;i++){
  const n=front?12-i:i; const z=-3.4*n,back=n===12||n===1||n===2;
  if(back&&(front||!i))for(const[ox,oy,blur,a]of[[24,36,60,.3],[10,14,16,.45]]){
   x.save();x.shadowColor='rgba(0,0,0,'+a+')';x.shadowBlur=blur*.33*d;x.shadowOffsetX=1e4;
   outline(z,ox,oy,-1e4);x.fillStyle='#000';x.fill();x.restore();
  }
  outline(z);x.fillStyle=back||!n?accent:n%3?'#efdfbb':'#c4a875';x.fill();
  if(back){x.fillStyle='rgba(0,0,0,.45)';x.fill()}
  x.strokeStyle=x.fillStyle=back||!n?accent:n%3?'#efdfbb':'#c4a875';x.lineWidth=1.6*d;if(Math.abs(Math.cos(rx))<.25)x.stroke();
  if(!front&&n===12){x.fillStyle=accent;x.fill();x.strokeStyle='#c99a52';x.lineWidth=d;x.stroke();}
 }
 // solid side walls between the two covers, so nothing shows through at any angle
 const rim=[];
 [[w-40,40,40,-90],[w-40,h-40,40,0],[12,h-12,12,90],[12,12,12,180]].forEach(([cx,cy,r,a])=>{for(let k=0;k<=8;k++){const t=(a+k*11.25)*Math.PI/180;rim.push([cx+r*Math.cos(t),cy+r*Math.sin(t)])}});
 rim.forEach((p,i)=>{
  const q=rim[(i+1)%rim.length],at=(z1,z2)=>[project(...p,z1),project(...q,z1),project(...q,z2),project(...p,z2)];
  const all=at(0,-40.8);
  if(all.reduce((s,[u,v],j)=>{const[a,b]=all[(j+1)%4];return s+u*b-a*v},0)>=0)return;
  const fill=(z1,z2,colour)=>{x.beginPath();at(z1,z2).forEach(([u,v],j)=>x[j?'lineTo':'moveTo'](u,v));x.closePath();x.fillStyle=x.strokeStyle=colour;x.lineWidth=d/2;x.fill();x.stroke()};
  if(p[0]<=12&&q[0]<=12){fill(0,-40.8,accent);return}
  fill(0,-40.8,accent);fill(-5,-36,'#efdfbb');for(const z of[-12,-20,-28])fill(z,z-2,'#c4a875');
 });
 // spine: joins the two covers, drawn only when that side faces the viewer
 const side=[project(0,h-9,0),project(0,9,0),project(0,9,-40.8),project(0,h-9,-40.8)];
 if(side.reduce((s,[u,v],j)=>{const[a,b]=side[(j+1)%4];return s+u*b-a*v},0)<0){
  const line=pts=>{x.beginPath();pts.forEach(([py,z],i)=>{const[u,v]=project(0,py,z);x[i?'lineTo':'moveTo'](u,v)})};
  line([[9,0],[h-9,0],[h-9,-40.8],[9,-40.8]]);x.closePath();x.fillStyle=accent;x.fill();x.fillStyle='rgba(0,0,0,.3)';x.fill();
  x.strokeStyle='#c99a52';x.lineWidth=1.5*d;for(const f of[.12,.17,.83,.88]){line([[h*f,0],[h*f,-40.8]]);x.stroke()}
 }
 paintBookLock();
}
const redraw=()=>requestAnimationFrame(drawBook);
new MutationObserver(drawBook).observe($('intro'),{attributes:true,attributeFilter:['class','hidden']});
new MutationObserver(redraw).observe(document.documentElement,{attributes:true,attributeFilter:['style','data-cv']});
if(window.ResizeObserver){const o=new ResizeObserver(redraw);o.observe($('stage'));o.observe($('mini'))}
function size(){$('mini').style.width=Math.min(document.documentElement.dataset.rs==='auto'?900:420,$('book').offsetWidth||$('stage').offsetWidth||420)+'px'}
size();addEventListener('resize',size);
let hold=null,frame=0,vz=0,vx=0,lastTap=0;
const tilt=v=>v;
function showPose(){if($('intro').classList.contains('moving'))return;$('mini').style.transform=miniPose();drawBook()}
function step3d(){
 if(!hold){goal.rz+=vz;goal.rx=tilt(goal.rx+vx);vz*=.93;vx*=.93}
 view.rz+=(goal.rz-view.rz)*.35;view.rx+=(goal.rx-view.rx)*.35;adjK+=(adjTo-adjK)*.25;if(Math.abs(adjTo-adjK)<.005)adjK=adjTo;showPose();
 const still=Math.abs(goal.rz-view.rz)+Math.abs(goal.rx-view.rx)+Math.abs(vz)+Math.abs(vx)<.1&&adjK===adjTo;
 frame=hold||!still?requestAnimationFrame(step3d):0;
}
const turnBook=()=>{if(!frame)frame=requestAnimationFrame(step3d)};
function restPose(){cancelAnimationFrame(frame);frame=0;hold=null;adjK=adjTo=0;vz=vx=0;view.rz=goal.rz=22;view.rx=goal.rx=64;$('mini').style.transform='';$('mini').style.opacity=''}
$('stage').onpointerdown=e=>{
 if(e.button||$('intro').classList.contains('moving'))return;e.preventDefault();
 try{$('stage').setPointerCapture(e.pointerId)}catch(x){}
 vz=vx=0;goal.rz=view.rz;goal.rx=view.rx;hold={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0};turnBook();
};
$('stage').onpointermove=e=>{
 if(!hold||e.pointerId!==hold.id)return;
 const dx=e.clientX-hold.x,dy=e.clientY-hold.y;hold.x=e.clientX;hold.y=e.clientY;hold.moved+=Math.abs(dx)+Math.abs(dy);hold.t=e.timeStamp;
 vz=-dx*.6;vx=-dy*.4;goal.rz+=vz;goal.rx=tilt(goal.rx+vx);
};
$('stage').onpointerup=$('stage').onpointercancel=e=>{
 if(!hold||e.pointerId!==hold.id)return;
 if(hold.moved<8){vz=vx=0;if(e.timeStamp-lastTap<350){const hz=adjTo?0:22,hx=adjTo?0:64;goal.rz=hz+360*Math.round((view.rz-hz)/360);goal.rx=hx+360*Math.round((view.rx-hx)/360)}lastTap=e.timeStamp}
 else if(e.timeStamp-hold.t>80||matchMedia('(prefers-reduced-motion:reduce)').matches)vz=vx=0;
 hold=null;turnBook();
};
(()=>{
 const P=document.createElement('div');P.id='adj';P.hidden=true;
 const rs=(a,n)=>'<button type="button" class="rs" data-r="'+a+'" aria-label="Reset '+n+'">↺</button>';
 const row=(a,n,min,max)=>'<label><span>'+n+'</span><input type="range" data-a="'+a+'" min="'+min+'" max="'+max+'">'+rs(a,n)+'</label>';
 P.innerHTML='<div><button type="button" data-k="t">Diary name</button><button type="button" data-k="o">Writer’s name</button></div>'+row('x','X axis',-45,45)+row('y','Y axis',-45,45)+'<div><span>Text size</span><button type="button" data-z="-0.1" aria-label="Smaller text">−</button><output></output><button type="button" data-z="0.1" aria-label="Bigger text">+</button>'+rs('s','Text size')+'</div>'+row('b','Bend',-100,100)+row('w','Wave',-100,100)+row('q','Squish',-60,60)+row('f','Fade',-100,100)+row('r','Tilt',-180,180)+row('k','Slant',-40,40)+row('l','H spacing',-10,60)+row('h','V spacing',-20,100)+'<small></small><div><button type="button" id="areset">Reset</button><button type="button" id="adone">Done</button></div>';
 $('intro').append(P);
 P.insertAdjacentHTML('beforeend','<button type="button" class="ax" aria-label="Close">✕</button>');
 let k='t',wait=0,top0=0;
 const show=()=>{P.querySelectorAll('[data-k]').forEach(b=>b.classList.toggle('on',b.dataset.k===k));P.querySelectorAll('input').forEach(i=>i.value=pos[k][i.dataset.a]);P.querySelector('output').textContent=Math.round(pos[k].s*100)+'%';P.querySelector('small').textContent=k==='o'&&!$('owner').value.trim()?'Type your name first to see it move.':'Drag the diary to rotate. Double-tap to face it front.'};
 // redraw only the name being bent, once per frame
 const rebend=()=>{if(wait)return;wait=requestAnimationFrame(()=>{wait=0;const t=k==='t',sel=t?'.ctitle':'.cowner',text=t?$('name').value.trim()||'My Diary':$('owner').value.trim();document.querySelectorAll(sel).forEach(n=>n.textContent=text);nameFx(sel,$(t?'tfx':'nfx').value,pos[k].b)})};
 let tween=0;
 const move=(to,rz,rx)=>{
  adjTo=to;vz=vx=0;goal.rz=rz+360*Math.round((view.rz-rz)/360);goal.rx=rx+360*Math.round((view.rx-rx)/360);
  cancelAnimationFrame(frame);frame=0;cancelAnimationFrame(tween);
  const z0=view.rz,x0=view.rx,k0=adjK,ms=!prefs.dp||matchMedia('(prefers-reduced-motion:reduce)').matches?0:1300;let t0=0;
  const stepTo=t=>{
   if(hold)return;t0=t0||t;
   const k=ms?Math.min(1,(t-t0)/ms):1,e=(1-Math.cos(Math.PI*k))/2;
   view.rz=z0+(goal.rz-z0)*e;view.rx=x0+(goal.rx-x0)*e;adjK=k0+(to-k0)*e;showPose();
   if(k<1)tween=requestAnimationFrame(stepTo);
  };
  if(ms)tween=requestAnimationFrame(stepTo);else stepTo(0);
 };
 for(const[c,key]of[['tcolor','t'],['ocolor','o']]){
  const b=document.createElement('button');b.type='button';b.className='mv';b.textContent='✥';b.setAttribute('aria-label','Position and size');
  b.onclick=()=>{if($('intro').classList.contains('moving'))return;k=key;document.activeElement.blur();top0=$('intro').scrollTop;$('intro').classList.add('adj');P.hidden=false;show();move(1,0,0)};
  document.querySelector('[data-for='+c+']').before(b);
 }
 P.oninput=e=>{const a=e.target.dataset.a;pos[k][a]=+e.target.value;(placeNames(),'bwh'.includes(a)&&rebend())};
 P.onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.k){k=b.dataset.k;show()}
  else if(b.dataset.z){pos[k].s=Math.round(Math.min(2.2,Math.max(.5,pos[k].s+ +b.dataset.z))*10)/10;placeNames();show()}
  else if(b.dataset.r){const a=b.dataset.r;pos[k][a]=POS0[a];placeNames();if('bwh'.includes(a))rebend();show()}
  else if(b.id==='areset'){pos[k]=fixPos()[k];placeNames();rebend();show()}
  else{P.hidden=true;$('intro').classList.remove('adj');$('intro').scrollTop=top0;move(0,22,64);touched=true;if(ready)saveLook()}};
})();
$('setup').oninput=$('setup').onchange=()=>{touched=true;look()};
fill();
$('go').onclick=async()=>{
 $('go').disabled=true;
 setMode(false);saveLook();fitScreen();
 look();scrollTo(0,0);$('intro').scrollTo(0,0);
 if(!prefs.ba){
  $('intro').animate([{opacity:1},{opacity:0}],{duration:220}).onfinish=()=>{$('intro').hidden=true;document.querySelector('main').inert=false};return;
 }
 $('intro').classList.add('moving');
 const m=$('mini'),a=$('stage').getBoundingClientRect(),t=$('cover').getBoundingClientRect(),ms=matchMedia('(prefers-reduced-motion:reduce)').matches||!prefs.ba?1:1400;
 $('cover').style.visibility='hidden';
 $('setup').animate([{opacity:1},{opacity:0}],{duration:ms/3,fill:'forwards'});
 $('intro').animate([{opacity:1},{opacity:0}],{duration:ms,fill:'forwards',pseudoElement:'::before'});
 document.querySelector('main').animate([{opacity:0},{opacity:1}],{duration:ms,easing:'ease-in'});
 const dx=t.left+t.width/2-(a.left+a.width/2),dy=t.top+t.height/2-(a.top+a.height/2);
 cancelAnimationFrame(frame);frame=0;hold=null;m.style.opacity='';m.animate([{transform:miniPose()},{transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) scale('+t.width/m.offsetWidth+',1) rotateX(0deg) rotateZ(0deg)'}],{duration:ms,easing:'ease-in-out',fill:'forwards'}).onfinish=()=>{
  $('cover').style.visibility='';$('intro').hidden=true;$('intro').classList.remove('moving');document.querySelector('main').inert=false;
 };
};
let leaving=false;
function lieDown(){
 restPose();
 const I=$('intro'),m=$('mini');
 I.getAnimations({subtree:true}).forEach(a=>a.cancel());
 I.hidden=false;I.scrollTo(0,0);scrollTo(0,0);size();$('go').disabled=true;document.querySelector('main').inert=true;
 if(!prefs.ba){
  I.classList.remove('moving');$('go').disabled=false;leaving=false;I.animate([{opacity:0},{opacity:1}],{duration:220});return;
 }
 I.classList.add('moving');
 const a=$('stage').getBoundingClientRect(),t=$('cover').getBoundingClientRect(),ms=matchMedia('(prefers-reduced-motion:reduce)').matches||!prefs.ba?1:2600;
 const dx=t.left+t.width/2-(a.left+a.width/2),dy=t.top+t.height/2-(a.top+a.height/2);
 $('cover').style.visibility='hidden';
 I.animate([{opacity:0},{opacity:1}],{duration:ms,easing:'ease-in-out',pseudoElement:'::before'});
 $('setup').animate([{opacity:0},{opacity:0,offset:.5},{opacity:1}],{duration:ms});
 const fade=document.querySelector('main').animate([{opacity:1},{opacity:0}],{duration:ms/2,fill:'forwards'});
 m.animate([{transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) scale('+t.width/m.offsetWidth+',1) rotateX(0deg) rotateZ(0deg)'},{transform:'translate(-50%,-50%) scale(.46) rotateX(64deg) rotateZ(22deg)'}],{duration:ms,easing:'ease-in-out'}).onfinish=()=>{I.classList.remove('moving');fade.cancel();$('cover').style.visibility='';$('go').disabled=false;leaving=false};
}
$('menu').onclick=()=>{
 if(busy||g||leaving)return;
 if(reading){turnTo(-1);requestAnimationFrame(function wait(){busy?requestAnimationFrame(wait):goHome()});return}
 leaving=true;turnTo(-1);
 requestAnimationFrame(function wait(){busy||lockBusy?requestAnimationFrame(wait):lieDown()});
};
let reading=false;
function saveLook(){
 setTimeout(()=>{const d=shelf.list.find(x=>x.id===shelf.active);if(d){d.name=settings.name||'';d.cover=settings.cover;d.coverImg=settings.coverImg||'';saveShelf()}});
 settings={cover:settings.cover||'classic',coverImg:settings.coverImg||'',gapSet:!!settings.gapSet,fade:$('fadec').value,gap:base(),name:$('name').value.trim(),font:$('font').value,color:$('color').value,since:$('since').value,owner:$('owner').value.trim(),ocolor:$('ocolor').value,adeco:$('adeco').value,pdeco:$('pdeco').value,acust:cust.adeco,pcust:cust.pdeco,bg:settings.bg||'',tcolor:$('tcolor').value,tfx:$('tfx').value,nfx:$('nfx').value,pstyle:$('pstyle').value,ranges:ranges.map(r=>({a:r[0],b:r[1],s:r[2]})),last:settings.last||0,sf:settings.sf||0,pos:fixPos(pos)};
 try{localStorage.setItem(LK('diary-look'),JSON.stringify(settings))}catch(e){}
 if(col)col.doc('settings').set(settings).catch(()=>say('Couldn’t save your diary’s look to your account.'));
}
function setMode(read){
 reading=read;document.body.classList.toggle('reading',read);
 $('text').contentEditable=String(!read);['date','time','title','mtext'].forEach(i=>$(i).readOnly=read);
 ['date','time','title','mtext','emo'].forEach(i=>$(i).tabIndex=read?-1:0);
 $('emo').disabled=read;$('emowrap').hidden=true;showTools(false);
}
function enter(read){
 setMode(read);page=-1;render();$('home').hidden=true;document.querySelector('main').inert=false;scrollTo(0,0);
 say(read?'Reading only. Turn or jump to any page.':ready?'Open the cover to start writing.':'Loading your diary…');
 fitScreen();document.querySelector('main').animate([{opacity:0,transform:'scale(.9)'},{opacity:1,transform:'none'}],{duration:prefs.ba?600:1,easing:'ease-out'});
}
let fs=0,wide=0;
function fitScreen(){
 if($('home').hidden===false&&fs)fs=0;
 const h=fs===2?innerHeight:fs===1?innerHeight-64:innerHeight-($('book').getBoundingClientRect().top+scrollY)-document.querySelector('nav').offsetHeight-14;
 document.documentElement.style.setProperty('--ph',Math.max(360,Math.round(h))+'px');
}
function setFs(n){
 fsMenu(false);fs=n;document.body.classList.toggle('fs1',n===1);document.body.classList.toggle('fs2',n===2);
 $('fsbtn').textContent=['Full Screen','Full Page','Exit Fullscreen'][n];
 const sb=$('stylebtn');if(n===1)$('close').before(sb);else{$('marksbtn').before(sb);if(n===2)showTools(false)}
 let t=$('fsname');if(!t){t=document.createElement('div');t.id='fsname';t.append(document.createElement('span'));$('topbar').prepend(t)}
 t.firstChild.textContent=document.querySelector('main>h1').textContent.replace(/\s+/g,' ').trim();
 scrollTo(0,0);fitScreen();if(page>=0&&!busy&&!g)render();squishName();
}
function squishName(){
 const t=$('fsname');if(!t||fs!==1)return;const s=t.firstChild;s.style.transform='';
 const k=t.clientWidth/(s.offsetWidth||1);if(k<1)s.style.transform='scaleX('+k+')';
}
addEventListener('resize',()=>requestAnimationFrame(squishName));
$('fsbtn').onclick=()=>{if(!busy&&!g)setFs((fs+1)%3)};
$('fsexit').onclick=()=>{if(!busy&&!g)setFs(0)};
addEventListener('resize',()=>{
 const typing=document.activeElement&&document.activeElement.closest('input,textarea,[contenteditable]');
 if((typing||!$('intro').hidden)&&innerWidth===wide)return;wide=innerWidth;fitScreen();
});
function goHome(){
 setFs(0);
 fsMenu(false);$('home').hidden=false;$('sheet').hidden=true;document.querySelector('main').inert=true;setMode(false);
 $('home').animate([{opacity:0},{opacity:1}],{duration:prefs.ba?500:1,easing:'ease-in-out'}).onfinish=()=>{$('intro').hidden=true};
}
$('hwrite').onclick=()=>enter(false);
$('hread').onclick=()=>enter(true);
$('hmenu').onclick=()=>{
 setMode(false);page=-1;render();$('home').hidden=true;
 $('intro').getAnimations({subtree:true}).forEach(a=>a.cancel());
 $('intro').hidden=false;$('go').disabled=false;document.querySelector('main').inert=true;$('intro').scrollTo(0,0);size();
 $('intro').animate([{opacity:0},{opacity:1}],{duration:prefs.ba?500:1,easing:'ease-in-out'});
};
$('back').onclick=()=>{saveLook();goHome()};
async function wipe(){
 const msg=t=>$('wipemsg').textContent=t;
 $('wipe').disabled=true;msg('Clearing…');stopSound();
 while(Object.keys(pending).length)await new Promise(ok=>setTimeout(ok,100));
 let failed=0;
 for(const[k,v]of Object.entries(entries)){
  try{if(col)await col.doc(k).delete()}catch(e){failed++;continue}
  delete entries[k];
  const ids=[...String(v.text||'').matchAll(/data-id="([^"]+)"/g)].map(m=>m[1]).concat(v.photos||[],v.audio||[]);
  ids.filter(id=>id!==settings.bg).forEach(dropMedia);
 }
 try{if(col)await col.doc('bookmarks').delete();marks={}}catch(e){failed++}
 if(!col){keep();try{localStorage.setItem(LK('diary-marks'),'{}')}catch(e){}}
 if(!failed){
  // also clears files left on this device by photos or recordings removed earlier
  if(shelf.list.length<2&&!settings.coverImg)idb('readonly',m=>m.getAllKeys()).then(keys=>keys.filter(id=>id!==settings.bg).forEach(id=>dropMedia(String(id)))).catch(()=>{});
  memo.t={};memo.s={};memo.d={};remember();
  settings.last=0;try{localStorage.setItem(LK('diary-look'),JSON.stringify(settings))}catch(e){}
  if(col)push('settings');
 }
 $('q').value='';$('found').textContent='';page=-1;render();
 msg(failed?'Some of it couldn’t be cleared. Please try again.':'Your diary is now empty.');
 $('wipe').disabled=false;
}
$('wipe').onclick=()=>{
 if(!ready){$('wipemsg').textContent='Your diary is still loading. Try again in a moment.';return}
 const box=el('div',''),card=el('div',''),yes=el('button','Yes, clear it'),no=el('button','Cancel');box.id='ask';yes.className='danger';
 card.setAttribute('role','alertdialog');
 card.append(el('p','Are you sure you want to clear the entire diary? All entries, photos, recordings and bookmarks will be deleted. This cannot be undone.'),no,yes);
 box.append(card);document.body.append(box);
 no.onclick=()=>box.remove();
 yes.onclick=()=>{box.remove();wipe()};
};
$('pback').addEventListener('click',()=>$('wipemsg').textContent='');
// diary cover styles: every picture is sized in % so the thumbnail matches the real cover
const art=(body,box='0 0 100 100')=>'url("data:image/svg+xml,'+encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='"+box+"'>"+body+'</svg>')+'")';
const at_=(img,pos,size)=>img+' '+pos+' / '+size+' no-repeat';
const across=(a,b,c)=>'linear-gradient(transparent '+a+'%,'+c+' '+a+'% '+b+'%,transparent '+b+'%)';
const down=(a,b,c)=>'linear-gradient(90deg,transparent '+a+'%,'+c+' '+a+'% '+b+'%,transparent '+b+'%)';
const tile=(body,size)=>art(body,'0 0 40 40')+' 0 0 / '+size+' repeat';
const grain='repeating-linear-gradient(45deg,rgba(0,0,0,.07) 0 2px,transparent 2px 5px),repeating-linear-gradient(-60deg,rgba(255,255,255,.04) 0 1px,transparent 1px 4px)';
const stitch='linear-gradient(transparent,transparent)';
const padlock=art("<path d='M30 48V32a20 20 0 0 1 40 0v16' fill='none' stroke='#c9ccd2' stroke-width='9'/><rect x='20' y='44' width='60' height='48' rx='9' fill='#e0b04a' stroke='#8a6414' stroke-width='3'/><circle cx='50' cy='64' r='7' fill='#4a3308'/><path d='M47 66h6l3 15H44z' fill='#4a3308'/>");
const button=art("<circle cx='50' cy='50' r='46' fill='#d9b37a' stroke='#6b4a22' stroke-width='6'/><circle cx='50' cy='50' r='30' fill='none' stroke='#8a6433' stroke-width='3'/><g fill='#4a2f14'><circle cx='40' cy='40' r='6'/><circle cx='60' cy='40' r='6'/><circle cx='40' cy='60' r='6'/><circle cx='60' cy='60' r='6'/></g>");
const flower=art("<g fill='#f6a5c0'><circle cx='20' cy='13' r='6'/><circle cx='27' cy='20' r='6'/><circle cx='20' cy='27' r='6'/><circle cx='13' cy='20' r='6'/></g><circle cx='20' cy='20' r='4' fill='#ffe27a'/>",'0 0 40 40');
const moonmark=art("<circle cx='50' cy='50' r='44' fill='none' stroke='#d8b45a' stroke-width='3'/><path d='M50 12L73 80 14 38h72L27 80z' fill='none' stroke='#d8b45a' stroke-width='2.5'/>");
// [id, name, edge colour, text colour, background]
const COVERS={
 'Classic and leather':[['classic','Classic'],
  ['leather','Leather diary','#6b3f1f','#f3dcb0',[stitch,grain,'radial-gradient(circle at 30% 25%,#9a6134,#54301a 80%)']],
  ['vintage','Vintage strap','#4d2f1b','#f0d9a8',[at_(button,'96% 50%','17% auto'),across(46,54,'#2e1b0e'),grain,'radial-gradient(circle,#80542f,#3b2213)']],
  ['velvet','Velvet','#5a1238','#ffd9e8',['linear-gradient(115deg,transparent 30%,rgba(255,255,255,.14) 45%,transparent 60%)','radial-gradient(circle at 50% 40%,#8c1f57,#3f0b27)']]],
 'Paper and notebooks':[['paper','Paper diary','#c9ae7a','#4a3520',[down(11,12,'#c0605a'),'repeating-linear-gradient(transparent 0 6.4%,rgba(120,90,50,.28) 6.4% 6.7%)','linear-gradient(#f7ebcb,#eeddb2)']],
  ['notepad','Notepad','#d9b21f','#3b3100',['repeating-linear-gradient(90deg,transparent 0 6%,#555 6% 8%,transparent 8% 12%) 0 0 / 100% 7% no-repeat','linear-gradient(#b23b2e 0 12%,transparent 12%)','repeating-linear-gradient(transparent 0 6.4%,rgba(60,110,180,.35) 6.4% 6.8%)','linear-gradient(#ffe766,#ffd83b)']],
  ['kraft','Kraft journal','#a77f4e','#3a2510',[across(72,86,'#f1e3c2'),grain,'linear-gradient(#c9a070,#b28755)']],
  ['compo','Composition book','#222222','#111111',['radial-gradient(ellipse 42% 17% at 50% 50%,#fff 0 96%,transparent 100%)',tile("<rect width='40' height='40' fill='#1c1c1c'/><g fill='#eee'><ellipse cx='8' cy='7' rx='5' ry='2'/><ellipse cx='27' cy='14' rx='3' ry='4'/><ellipse cx='14' cy='26' rx='2' ry='5'/><ellipse cx='32' cy='33' rx='6' ry='2'/><circle cx='22' cy='3' r='2'/><circle cx='4' cy='35' r='2'/></g>",'22% auto')]],
  ['spiral','Spiral notebook','#1f6f78','#eafcff',['repeating-linear-gradient(transparent 0 3%,#d6dade 3% 4.6%,#6b7076 4.6% 5.4%,transparent 5.4% 8%) 0 0 / 9% 100% no-repeat',down(9,11,'rgba(0,0,0,.25)'),'linear-gradient(135deg,#2b8f99,#155660)']]],
 'Locked and fastened':[['locked','Locked diary','#5b1f2a','#ffe6b8',[at_(padlock,'96% 50%','17% auto'),across(45,55,'#2a0d12'),grain,'linear-gradient(135deg,#8a2e3d,#4a1620)']],
  ['button','Button diary','#35563a','#eef5d8',[at_(button,'96% 50%','17% auto'),across(48,52,'#d9b37a'),stitch,'linear-gradient(135deg,#4f7a52,#2c4a31)']],
  ['elastic','Elastic band','#1f3552','#dbe9ff',[down(80,86,'#e2554b'),grain,'linear-gradient(135deg,#2e4d75,#172a44)']],
  ['ribbon','Ribbon tie','#b9607a','#fff4f6',[at_(art("<path d='M50 50C25 20 2 25 12 50S35 70 50 50C75 20 98 25 88 50S65 70 50 50zM50 50L32 95M50 50l18 45' fill='#c4243f' stroke='#c4243f' stroke-width='5' stroke-linejoin='round'/>"),'50% 80%','38% auto'),across(75,79,'#c4243f'),'linear-gradient(135deg,#e390a8,#b5566f)']]],
 'Dark and mystic':[['black','Black notebook','#111111','#e9e9e9',['linear-gradient(120deg,transparent 40%,rgba(255,255,255,.07) 50%,transparent 60%)',grain,'linear-gradient(#1d1d1f,#050506)']],
  ['spell','Spellbook','#23301f','#ecd58c',[at_(moonmark,'50% 82%','32% auto'),stitch,grain,'radial-gradient(circle,#3b4d30,#141c10)']],
  ['galaxy','Midnight galaxy','#1b1746','#efeaff',[tile("<g fill='#fff'><circle cx='5' cy='8' r='.9'/><circle cx='28' cy='4' r='.5'/><circle cx='18' cy='22' r='.6'/><circle cx='35' cy='29' r='1'/><circle cx='9' cy='35' r='.5'/></g>",'30% auto'),'radial-gradient(circle at 70% 25%,rgba(190,90,220,.55),transparent 45%)','linear-gradient(160deg,#2a2370,#0b0920)']]],
 'Cute and fun':[['floral','Floral','#3f6b58','#fff8ec',['radial-gradient(ellipse 48% 16% at 50% 50%,rgba(35,70,55,.92) 0 96%,transparent 100%)',flower+' 0 0 / 25% auto repeat','linear-gradient(#4f8a70,#356150)']],
  ['polka','Polka dots','#d4556d','#ffffff',['radial-gradient(ellipse 48% 16% at 50% 50%,#c23f59 0 96%,transparent 100%)',tile("<circle cx='10' cy='10' r='5' fill='#fff' opacity='.85'/><circle cx='30' cy='30' r='5' fill='#fff' opacity='.85'/>",'24% auto'),'linear-gradient(#ee6f86,#ee6f86)']],
  ['denim','Denim','#2f4d6e','#f4f7fb',[stitch,'repeating-linear-gradient(45deg,rgba(255,255,255,.09) 0 1px,transparent 1px 4px)','linear-gradient(135deg,#4d7099,#2b4667)']],
  ['wood','Wooden cover','#6e4522','#fff0d0',['repeating-linear-gradient(93deg,rgba(60,30,10,.35) 0 2px,transparent 2px 9px,rgba(255,220,170,.12) 9px 11px,transparent 11px 19px)','linear-gradient(90deg,#8a5a2e,#b07a42,#7d4f28)']]]
};
COVERS['More covers']=[['sunset','Sunset','#8a3550','#fff',['linear-gradient(160deg,#ff9a6c,#c2456b 55%,#4b2a63)']],['ocean','Ocean','#0d4f6e','#fff',['linear-gradient(160deg,#5ec6d6,#12728f 50%,#083352)']],['forest','Forest','#1f4a2c','#f4f1d0',['linear-gradient(160deg,#5d8f4e,#1f4a2c 60%,#0e2416)']],['rose','Rose gold','#a8626a','#fff',['linear-gradient(135deg,#f7d0c4,#c9818a 45%,#8e4d5c)']],['aurora','Aurora','#173a55','#fff',['linear-gradient(145deg,#0b1a3a,#1f8a70 45%,#7b3fa0 75%,#0b1a3a)']],['gold','Royal gold','#8a6a1d','#2b1c05',['linear-gradient(135deg,#f8e59a,#b98d27 45%,#f3d772 60%,#8a6a1d)']],['lavender','Lavender','#5e4a8a','#fff',['linear-gradient(170deg,#c9b6f2,#8a70c4,#4c3a75)']],['midnight','Midnight','#101528','#dfe6ff',['linear-gradient(160deg,#2b3560,#0a0d1c)']],['peach','Peach','#c9725a','#3d1c10',['linear-gradient(150deg,#ffe0c2,#ffab8a,#e2806a)']],['mint','Mint','#2f7d6d','#0d332b',['linear-gradient(150deg,#e2fff2,#8fd9c2,#4aa793)']],['crimson','Crimson','#6e1018','#ffe9c9',['linear-gradient(120deg,#a3222c,#5a0a12)']],['slate','Slate','#38424c','#fff',['linear-gradient(120deg,#6b7885,#2a323b)']]];
COVERS['New covers']=[['x-cherry','Cherry','#8e1f45','#ffffff',['linear-gradient(160deg,#d6456a,#8e1f45 55%,#450a22)']],
['x-mint','Mint','#22705f','#ffffff',['linear-gradient(160deg,#3f9c85,#22705f 55%,#0f3f35)']],
['x-peach','Peach dusk','#a84d4a','#ffffff',['linear-gradient(160deg,#d9775c,#a84d4a 55%,#5c2740)']],
['x-royal','Royal blue','#22388a','#ffffff',['linear-gradient(160deg,#3c64c8,#22388a 55%,#0e1747)']],
['x-slate','Slate','#45505c','#ffffff',['linear-gradient(160deg,#6b7785,#45505c 55%,#222a33)']],
['x-plum','Plum','#5a2a66','#ffffff',['linear-gradient(160deg,#8c4a8f,#5a2a66 55%,#2a1035)']],
['x-coffee','Coffee','#5a3b29','#ffffff',['linear-gradient(160deg,#8a6248,#5a3b29 55%,#2b1a10)']],
['x-emerald','Emerald','#0e6647','#ffffff',['linear-gradient(160deg,#1f9d6b,#0e6647 55%,#053524)']],
['x-candy','Candy stripes','#c93f66','#ffffff',['repeating-linear-gradient(45deg,#c93f66 0 9%,#a92f52 9% 18%)']],
['x-navy','Navy stripes','#1f3a5f','#ffffff',['repeating-linear-gradient(90deg,#1f3a5f 0 9%,#294a76 9% 18%)']],
['x-olive','Olive stripes','#56652f','#ffffff',['repeating-linear-gradient(135deg,#56652f 0 9%,#68793b 9% 18%)']],
['x-teal','Teal stripes','#146a70','#ffffff',['repeating-linear-gradient(0deg,#146a70 0 9%,#1c7f86 9% 18%)']],
['x-plaid','Plaid','#7c2630','#ffffff',['repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 8%,transparent 8% 20%)','repeating-linear-gradient(90deg,rgba(0,0,0,.28) 0 10%,transparent 10% 25%)','linear-gradient(#a63a44,#7c2630)']],
['x-check','Checkered','#3d4a63','#ffffff',['repeating-conic-gradient(#3d4a63 0 25%,#56688a 0 50%) 0 0 / 20% 14% repeat']],
['x-marble','Marble','#b9b6b0','#222222',['linear-gradient(115deg,transparent 30%,rgba(90,90,100,.35) 31%,transparent 34%)','linear-gradient(60deg,transparent 58%,rgba(90,90,100,.25) 59%,transparent 62%)','linear-gradient(160deg,#f7f5f0,#d5d2cc)']],
['x-stars','Starry','#10163a','#ffffff',['radial-gradient(#ffe9a8 8%,transparent 10%) 0 0 / 18% 12% repeat','linear-gradient(#1a2358,#080c24)']],
['x-bubbles','Bubbles','#1d6f9c','#ffffff',['radial-gradient(circle,rgba(255,255,255,.22) 45%,transparent 47%) 0 0 / 28% 20% repeat','linear-gradient(#2b90c4,#155478)']],
['x-sunrise','Sunrise','#c2563a','#ffffff',['radial-gradient(circle at 50% 78%,#ffe08a 0 14%,transparent 30%)','linear-gradient(#3d2a63,#c2456b 55%,#f08a4b)']]];
COVERS['Cute and fancy']=[['c-strawberry','Strawberry milk','#c9385a','#c9385a',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🍓</text>",'27% auto'),'linear-gradient(#ffd3dc,#ffd3dc)']],
['c-bunny','Bunny','#6b4fb3','#6b4fb3',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🐰</text>",'27% auto'),'linear-gradient(#e9dcff,#e9dcff)']],
['c-kitten','Kitten','#b5651d','#b5651d',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🐱</text>",'27% auto'),'linear-gradient(#ffe3c2,#ffe3c2)']],
['c-panda','Panda','#2f6b47','#2f6b47',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🐼</text>",'27% auto'),'linear-gradient(#d9f2e0,#d9f2e0)']],
['c-bows','Pink bows','#b83b73','#b83b73',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🎀</text>",'27% auto'),'linear-gradient(#ffe0ee,#ffe0ee)']],
['c-daisy','Daisy field','#4f7a1f','#4f7a1f',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🌼</text>",'27% auto'),'linear-gradient(#cfe8a9,#cfe8a9)']],
['c-blossom','Sakura','#a63d63','#a63d63',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🌸</text>",'27% auto'),'linear-gradient(#ffd9e6,#ffd9e6)']],
['c-butterfly','Butterfly','#2b5d9b','#2b5d9b',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🦋</text>",'27% auto'),'linear-gradient(#d6ecff,#d6ecff)']],
['c-cloud','Sleepy clouds','#23658f','#23658f',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>☁️</text>",'27% auto'),'linear-gradient(#aee0ff,#aee0ff)']],
['c-rainbow','Rainbow','#8a6100','#8a6100',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🌈</text>",'27% auto'),'linear-gradient(#fff3c4,#fff3c4)']],
['c-moon','Sweet dreams','#ffe9a8','#ffe9a8',['radial-gradient(ellipse 46% 17% at 50% 50%,#2a2650 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🌙</text>",'27% auto'),'linear-gradient(#3b3668,#3b3668)']],
['c-lemon','Lemon fresh','#6d6400','#6d6400',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🍋</text>",'27% auto'),'linear-gradient(#fff6a8,#fff6a8)']],
['c-mushroom','Mushroom','#8a3b2a','#8a3b2a',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🍄</text>",'27% auto'),'linear-gradient(#f3e1c7,#f3e1c7)']],
['c-hearts','Sweethearts','#c2255c','#c2255c',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>💗</text>",'27% auto'),'linear-gradient(#fff0f3,#fff0f3)']],
['c-cupcake','Cupcake','#9c4f7a','#9c4f7a',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🧁</text>",'27% auto'),'linear-gradient(#ffe8d6,#ffe8d6)']],
['c-bear','Teddy','#7a4a1e','#7a4a1e',['radial-gradient(ellipse 46% 17% at 50% 50%,#fffaf4 0 96%,transparent 100%)',tile("<text x='20' y='27' font-size='19' text-anchor='middle'>🧸</text>",'27% auto'),'linear-gradient(#f6ddb8,#f6ddb8)']]];
const em=e=>tile("<text x='20' y='27' font-size='17' text-anchor='middle'>"+e+"</text>",'26% auto');
const plate=c=>'radial-gradient(ellipse 46% 17% at 50% 50%,'+c+' 0 96%,transparent 100%)';
COVERS['Lock diaries']=[['k-sweet','Sweet gingham lock','#f2b98a','#8a5a14',['radial-gradient(circle at 18% 16%,#ffd84d 0 3%,transparent 3.5%)','radial-gradient(circle at 82% 30%,#ffd84d 0 2.5%,transparent 3%)','radial-gradient(circle at 20% 82%,#f28aa8 0 4%,transparent 4.5%)','radial-gradient(circle at 76% 86%,#8cc9e8 0 3.5%,transparent 4%)','repeating-linear-gradient(0deg,rgba(242,170,110,.32) 0 12px,transparent 12px 24px)','repeating-linear-gradient(90deg,rgba(242,170,110,.32) 0 12px,transparent 12px 24px)','#fff6e8']],['k-custom','Your photo + lock','#c9718c','#fff',['linear-gradient(#f7c6d5,#e79ab2)']]];
COVERS['Dreamy and fancy']=[['f-fairy','Fairy garden','#2f5d46','#2f5d46',[plate('#fffaf4'),stitch,em('🧚'),'linear-gradient(160deg,#eafff1,#7fc9a0)']],['f-unicorn','Unicorn','#7b4bb3','#7b4bb3',[plate('#fffaf4'),stitch,em('🦄'),'linear-gradient(160deg,#ffd6f5,#c9d8ff)']],['f-mermaid','Mermaid','#146c78','#146c78',[plate('#fffaf4'),stitch,em('🧜‍♀️'),'linear-gradient(160deg,#b8fff1,#a9b8ff)']],['f-swan','Swan lake','#3f5f8f','#3f5f8f',[plate('#fffaf4'),stitch,em('🦢'),'linear-gradient(160deg,#e8f1ff,#b7c9ee)']],['f-peach','Peachy','#b4532f','#8f3d1e',[plate('#fffaf4'),stitch,em('🍑'),'linear-gradient(160deg,#ffe5d4,#ffb89a)']],['f-cherry','Cherry pop','#b0183d','#9a1035',[plate('#fffaf4'),stitch,em('🍒'),'linear-gradient(160deg,#fff0f3,#ffb3c4)']],['f-crown','Princess','#8c3f7d','#7a2f6c',[plate('#fffaf4'),stitch,em('👑'),'linear-gradient(160deg,#ffe3fa,#e7a9e0)']],['f-ballet','Ballerina','#a8506c','#8c3854',[plate('#fffaf4'),stitch,em('🩰'),'linear-gradient(160deg,#fff1f4,#f6c6d3)']],['f-boba','Boba tea','#6d4327','#5c361d',[plate('#fffaf4'),stitch,em('🧋'),'linear-gradient(160deg,#f7e8d7,#d7b28f)']],['f-penguin','Penguin','#1f4e73','#1f4e73',[plate('#fffaf4'),stitch,em('🐧'),'linear-gradient(160deg,#e6f6ff,#a9d6f2)']],['f-frog','Froggy','#3c6b1f','#2f5716',[plate('#fffaf4'),stitch,em('🐸'),'linear-gradient(160deg,#eefcd8,#bde589)']],['f-bee','Honey bee','#7a5700','#5e4300',[plate('#fffaf4'),stitch,em('🐝'),'linear-gradient(160deg,#fff7cc,#ffdb5c)']],['f-shell','Seashell','#9a5a52','#7d423b',[plate('#fffaf4'),stitch,em('🐚'),'linear-gradient(160deg,#fff3ea,#f4c9bd)']],['f-galaxy','Galaxy','#4b2a7b','#ffe9a8',[plate('rgba(10,5,25,.72)'),stitch,em('✨'),'linear-gradient(160deg,#141033,#4b2a7b 55%,#b0479a)']],['f-royal','Royal velvet','#5a1650','#ffe9a8',[plate('rgba(10,5,25,.72)'),stitch,em('⚜️'),'linear-gradient(160deg,#2a0a2e,#5a1650 55%,#8d2a5f)']],['f-firefly','Fireflies','#0f3d3a','#ffe9a8',[plate('rgba(10,5,25,.72)'),stitch,em('🌟'),'linear-gradient(160deg,#06201f,#0f3d3a 55%,#1f6253)']],['f-rose','Midnight rose','#4a0f1e','#ffe9a8',[plate('rgba(10,5,25,.72)'),stitch,em('🌹'),'linear-gradient(160deg,#190609,#4a0f1e 55%,#7c1b30)']],['f-aurora','Aurora','#14606b','#ffe9a8',[plate('rgba(10,5,25,.72)'),stitch,em('❄️'),'linear-gradient(160deg,#0b1d3a,#14606b 55%,#6a4fa3)']]];
COVERS['Lock diaries'].push(['k-rumi','Rumi’s Diary','#f2b98a','#8a5a14',['var(--rumiimg) center/contain no-repeat','repeating-linear-gradient(0deg,rgba(248,180,120,.3) 0 8px,transparent 8px 16px)','repeating-linear-gradient(90deg,rgba(248,180,120,.3) 0 8px,transparent 8px 16px)','#fff3e4']]);
// painted covers: full scenes and wallpapers
{
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const pic=b=>art(b,"0 0 100 140' preserveAspectRatio='xMidYMid slice")+' center / cover no-repeat';
const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const O=(x,y,r,f,o=1)=>`<circle cx='${x}' cy='${y}' r='${r}' fill='${f}' opacity='${o}'/>`;
const P=(d,f,o=1)=>`<path d='${d}' fill='${f}' opacity='${o}'/>`;
const L=(d,c,w,o=1)=>`<path d='${d}' fill='none' stroke='${c}' stroke-width='${w}' stroke-linecap='round' opacity='${o}'/>`;
const stars=(n,h=140)=>rep(n,()=>O(rnd()*100|0,rnd()*h|0,(.2+rnd()*.5).toFixed(2),'#fff',(.4+rnd()*.6).toFixed(2)));
const frame=c=>art(`<g fill='none' stroke='${c}' vector-effect='non-scaling-stroke'><rect x='6' y='4' width='90' height='92' rx='2' stroke-width='.7'/><rect x='8' y='5.4' width='86' height='89.2' rx='1' stroke-width='.3'/></g>`,"0 0 100 100' preserveAspectRatio='none")+' 0 0 / 100% 100% no-repeat';
const veil=c=>'radial-gradient(ellipse 58% 24% at 52% 48%,'+c+' 0 45%,transparent 100%)';
const tileArt=(b,w,h,size)=>art(b,`0 0 ${w} ${h}`)+' 0 0 / '+size+' repeat';
const list=[];
const add=(id,name,edge,ink,shade,layers,gold='#e6c57a')=>list.push(['a-'+id,name,edge,ink,[veil(shade),...layers]]);

add('starry','Starry night','#14275c','#fff6d5','rgba(8,18,50,.6)',[pic(
 rep(16,i=>L(`M-5 ${12+i*4} C25 ${-8+i*5} 45 ${40+i*3} 70 ${16+i*4} S100 ${8+i*5} 108 ${20+i*4}`,['#5b86d6','#9fc3f0','#2f55a8','#e9d27a'][i%4],1.1,.5))+
 [[78,20,9],[22,30,5],[58,12,3]].map(([x,y,r])=>O(x,y,r*1.9,'#ffe27a',.18)+O(x,y,r*1.3,'#ffe27a',.3)+O(x,y,r*.7,'#fff3b0')).join('')+
 P('M0 112Q28 94 55 112T100 104V140H0Z','#16305f')+P('M0 126Q35 112 62 128T100 120V140H0Z','#0b1a38')+
 P('M14 140C6 118 16 104 14 84C22 100 18 108 24 116C30 126 24 134 24 140Z','#07121f')),'linear-gradient(#0e1f52,#264a92)']);
add('moonlake','Moonlit mountains','#1d2a4a','#ffffff','rgba(10,16,40,.45)',[pic(
 stars(60,70)+O(68,26,15,'#fff4cf',.18)+O(68,26,10,'#fff4cf')+
 P('M0 96L24 58L40 84L62 50L100 98V112H0Z','#3d4f7c')+P('M24 58l-7 11 6-2 3 5 4-4 3 2ZM62 50l-9 13 6-2 4 6 4-5 5 3Z','#e8eefc')+
 P('M0 108L30 82L55 106L80 86L100 104V114H0Z','#243257')+P('M0 112H100V140H0Z','#152140')+
 rep(9,i=>L(`M${68-10+i} ${115+i*2.7}h${20-i*2}`,'#fff4cf',.7,.7-i*.06))),'linear-gradient(#141d45,#3d4a82 60%,#8b7fae)']);
add('wave','Great wave','#1b4670','#12314f','rgba(246,236,211,.85)',[pic(
 O(72,34,11,'#d9583b',.9)+
 [['#8fb6c9',88],['#4f86a8',100],['#24587f',113],['#143a5e',126]].map(([c,y],i)=>P(`M-10 ${y}q14 -18 28 -4q-9 -2 -9 6q14 -10 27 4t28 -4q10 -18 30 -6q-12 0 -10 9q10 -4 22 2V145H-10Z`,c)+L(`M-10 ${y}q14 -18 28 -4M36 ${y+2}q10 4 19 -2t28 -12`,'#fdf8ea',1.2,.9)).join('')),'linear-gradient(#f6ecd3,#eaddba)'],'#8a6a3a');
add('sakura','Sakura branch','#9c4b62','#5a1f35','rgba(255,240,240,.8)',[pic(
 L('M102 8C76 16 66 30 42 30S14 42 6 52M70 24C66 40 54 42 50 52M102 120C80 112 70 122 48 116','#5b3a33',1.8)+
 [[80,16],[66,28],[48,29],[24,37],[9,50],[55,45],[50,53],[90,116],[70,118],[50,116],[93,10],[36,33]].map(([x,y])=>rep(2,()=>{const a=x+rnd()*9-4,b=y+rnd()*9-4;return rep(5,i=>`<ellipse cx='${a}' cy='${b-2.4}' rx='1.7' ry='2.6' fill='${rnd()>.5?'#f49ab3':'#fbc3d1'}' transform='rotate(${i*72} ${a} ${b})'/>`)+O(a,b,.9,'#c2416a')})).join('')+
 rep(14,()=>`<ellipse cx='${rnd()*100}' cy='${60+rnd()*75}' rx='1' ry='1.8' fill='#f49ab3' transform='rotate(40)' opacity='.7'/>`)),'linear-gradient(160deg,#fff6f2,#f8d9df)'],'#b8788a');
add('forest','Enchanted forest','#0d3a33','#eafff3','rgba(4,30,28,.55)',[pic(
 O(50,44,30,'#b6f5d0',.13)+O(50,44,18,'#d9ffe6',.16)+
 [['#2f7563',92,11],['#1b5347',106,9],['#0c322c',122,8]].map(([c,y,n])=>rep(n,i=>{const x=i*100/(n-1)+rnd()*5-2,h=22+rnd()*22,t=y-h;return P(`M${x} ${t}l5 ${h*.4}h-2.5l5 ${h*.35}h-3l5 ${h*.35}h-19l5 -${h*.35}h-3l5 -${h*.35}h-2.5Z`,c)})+P(`M0 ${y}H100V140H0Z`,c)).join('')+
 rep(34,()=>{const x=rnd()*100,y=30+rnd()*105;return O(x,y,2,'#fff19a',.18)+O(x,y,.6,'#fff6b8')})),'linear-gradient(#123f45,#2b6a5c)']);
add('castle','Magic castle','#3a1f63','#fff1d0','rgba(35,14,70,.5)',[pic(
 stars(55,95)+L('M8 34Q30 8 62 16','#fff',.6,.6)+O(62,16,1.5,'#fff')+O(20,22,8,'#ffe9b0')+O(23.5,20,7,'#3b2170')+
 P('M14 140V108h6V92l5 -14 5 14v16h8V84h5V74l7 -20 7 20v10h5v22h7V90l5 -13 5 13v18h7v32Z','#170a30')+
 [[24,98],[50,82],[50,96],[74,96],[40,112],[60,112]].map(([x,y])=>P(`M${x-1.5} ${y+5}v-4a1.5 1.5 0 0 1 3 0v4Z`,'#ffd36b')).join('')+
 P('M0 128Q25 112 50 130T100 124V140H0Z','#0e0620')),'linear-gradient(#1e0f45,#5b2f86 55%,#c4679a)']);
add('celestial','Celestial gold','#121a33','#f7dc98','rgba(14,20,42,.8)',[pic(
 stars(45)+`<g fill='none' stroke='#d9b566' stroke-width='.5'><circle cx='50' cy='68' r='44'/><circle cx='50' cy='68' r='40' stroke-dasharray='1 3'/><circle cx='50' cy='68' r='35'/></g>`+
 rep(24,i=>`<path d='M50 ${i%2?28:25}V19' stroke='#d9b566' stroke-width='.6' transform='rotate(${i*15} 50 68)'/>`)+
 P('M50 6a9 9 0 1 0 8 13a8 8 0 1 1 -8 -13Z','#e8c97a')+O(50,123,6,'#e8c97a')+rep(12,i=>`<path d='M50 114l1.2 -5-2.4 0Z' fill='#e8c97a' transform='rotate(${i*30} 50 123)'/>`)),'radial-gradient(circle at 50% 48%,#2b3a68,#0c1226 75%)']);
add('marble','Gold marble','#b9a98a','#4a3a1c','rgba(255,252,246,.75)',[pic(
 rep(7,i=>{let x=rnd()*100,y=-5,d=`M${x} ${y}`;while(y<145){x+=rnd()*30-13;y+=10+rnd()*14;d+=` L${x.toFixed(1)} ${y.toFixed(1)}`}return L(d,'#a9a39c',2.6-i*.3,.25)+(i<4?L(d,'#c49a3a',.8,.95):'')})),'linear-gradient(135deg,#fffdf8,#e9e3da 45%,#fbf7ef 70%,#ded6c9)'],'#c49a3a');
add('deco','Art deco','#0f3b39','#f6dfa0','rgba(9,44,42,.88)',[tileArt(
 `<g fill='none' stroke='#d5ae5c' stroke-width='.8'>${[[20,20],[0,40],[40,40]].map(([x,y])=>[20,15,10,5].map(r=>`<path d='M${x-r} ${y}a${r} ${r} 0 0 1 ${2*r} 0'/>`).join('')+`<path d='M${x} ${y}L${x-14} ${y-14}M${x} ${y}V${y-20}M${x} ${y}L${x+14} ${y-14}'/>`).join('')}</g>`,40,40,'25% auto'),'linear-gradient(#10423f,#082827)']);
add('damask','Royal wallpaper','#5c1730','#f9e3b0','rgba(74,14,38,.88)',[tileArt(
 `<g fill='#e0b96a' opacity='.55'>${[[20,20],[0,48],[40,48],[0,-8],[40,-8]].map(([x,y])=>`<g transform='translate(${x} ${y})'><path d='M0-17C3-11 9-10 7-4C13-8 17 0 9 3C13 9 5 12 2 7L0 17L-2 7C-5 12-13 9-9 3C-17 0-13-8-7-4C-9-10-3-11 0-17Z'/><circle r='2.4' fill='#5c1730'/></g>`).join('')}</g>`,40,56,'25% auto'),'linear-gradient(160deg,#7a2040,#3d0d20)']);
add('vines','Botanical wallpaper','#31513b','#fdf3d8','rgba(36,66,46,.88)',[tileArt(
 `<path d='M20 0C8 15 32 35 20 50S12 70 20 80' fill='none' stroke='#a9c58f' stroke-width='1'/>`+[[16,12,-50],[24,28,45],[19,46,-60],[20,66,50]].map(([x,y,a])=>`<path d='M0 0q7-9 16-2q-8 8-16 2' fill='#8fb27a' transform='translate(${x} ${y}) rotate(${a>0?a-40:a-130})'/>`).join('')+[[5,30],[35,62],[36,10]].map(([x,y])=>rep(5,i=>`<ellipse cx='${x}' cy='${y-3}' rx='2' ry='3' fill='#f1c7a3' transform='rotate(${i*72} ${x} ${y})'/>`)+O(x,y,1.5,'#b9603f')).join(''),40,80,'30% auto'),'linear-gradient(#3b6047,#29452f)']);
add('glass','Stained glass','#22163c','#ffffff','rgba(20,10,40,.72)',[pic(
 rep(7,r=>rep(5,c=>{const p=(i,j)=>`${(i*20+(i%5?Math.sin(i*7+j*3)*7:0)).toFixed(1)} ${(j*20+(j%7?Math.cos(i*5+j*9)*7:0)).toFixed(1)}`;return `<path d='M${p(c,r)}L${p(c+1,r)}L${p(c+1,r+1)}L${p(c,r+1)}Z' fill='${['#2e5fa8','#8b3a8f','#c0455a','#d98a32','#2f8a72','#5a49a6'][rnd()*6|0]}' stroke='#160d26' stroke-width='1.6'/>`}))),'linear-gradient(#22163c,#22163c)']);
COVERS['Art and magic']=[...list];
// more painted covers, by category
const group=(title,fn)=>{list.length=0;fn();COVERS[title]=[...list]};
const cv=(id,name,edge,ink,shade,bg,shapes,gold)=>add(id,name,edge,ink,shade,[pic(shapes),bg],gold);
const lg=(...c)=>`linear-gradient(${c})`;
const hills=cols=>cols.map((c,i)=>{const y=82+i*15;return P(`M0 ${y}Q${15+i*9} ${y-26+rnd()*12} ${35+i*8} ${y-4}T${72+i*4} ${y-12+rnd()*14}T100 ${y-6}V140H0Z`,c)}).join('');
group('Landscapes',()=>{
 for(const[id,n,a,b,sun,h]of[['dawn','Rose dawn','#3f3a6b','#f3a6a0','#ffe2b0',['#8d6a94','#5d4a7a','#3a3260']],['dune','Desert dunes','#8a3f4f','#f6b267','#fff0c2',['#d98a4e','#b5653c','#7d3f2e']],['lavfield','Lavender hills','#4a4a86','#d9b8e8','#fff4d6',['#9a7ac4','#6f549e','#473573']],['autumnh','Autumn valley','#6b3b3b','#f4c27a','#fff1c9',['#c76b36','#94452a','#5c2a22']],['snow','Snow peaks','#2c4a72','#cfe3f5','#ffffff',['#e8f1fa','#a9c2dd','#5f7fa8']],['meadow','Morning meadow','#2f6b6a','#d8f0c8','#fff7c0',['#8fbf6a','#5c9350','#35683f']]])
  cv(id,n,a,'#ffffff','rgba(20,15,35,.42)',lg(a,b+' 75%'),O(68,40,17,sun,.3)+O(68,40,11,sun)+hills(h)+L('M18 30q4-4 8 0q4-4 8 0M30 22q3-3 6 0q3-3 6 0','#2b2140',.7,.8));
});
group('Ocean and water',()=>{
 const fish=(x,y,s,c)=>P(`M${x} ${y}q${5*s} ${-4*s} ${10*s} 0l${3*s} ${-3*s}v${6*s}l${-3*s} ${-3*s}q${-5*s} ${4*s} ${-10*s} 0Z`,c);
 cv('deep','Deep sea','#06263f','#dff6ff','rgba(3,25,45,.5)',lg('#1b7a9c','#04182d'),rep(5,i=>P(`M${15+i*17} 0l6 0 ${-14+i*3} 110h-9Z`,'#bdeeff',.08))+rep(26,()=>O(rnd()*100,rnd()*140,.4+rnd()*1.4,'#cdf3ff',.45))+fish(14,28,1,'#ffb26b')+fish(70,100,1.3,'#ffd36b')+fish(56,114,.7,'#ffb26b')+rep(9,i=>L(`M${i*12+3} 142q-6-10 1-18t0-${14+rnd()*14}`,'#2f8f6f',2.2,.9)));
 cv('jelly','Jellyfish glow','#1c1650','#ffe9fb','rgba(20,12,60,.55)',lg('#2a1d6b','#0a0a2a'),rep(30,()=>O(rnd()*100,rnd()*140,.5,'#9fe8ff',.6))+[[24,28,1,'#ff9fe0'],[76,104,1.3,'#8fe3ff'],[28,112,.7,'#c7a6ff']].map(([x,y,s,c])=>O(x,y,16*s,c,.14)+P(`M${x-11*s} ${y}a${11*s} ${12*s} 0 0 1 ${22*s} 0q${-11*s} ${4*s} ${-22*s} 0Z`,c,.9)+rep(5,i=>L(`M${x+(i-2)*4*s} ${y+2}q${5*s} ${7*s} 0 ${14*s}t0 ${14*s}`,c,.7,.7))).join(''));
 cv('lighthouse','Lighthouse','#1f3358','#fff3d0','rgba(15,25,55,.45)',lg('#223a68','#d98a86 72%','#f2c48f'),P('M72 46L0 26V54Z','#fff2b0',.35)+P('M68 100L71 50h8l3 50Z','#f6efe2')+P('M69.5 76h11l.6 9h-12.200Z','#c84a46')+P('M70 50l5-8 5 8Z','#8e2f33')+O(75,48,2.6,'#ffe27a')+P('M50 112q14-16 30-13t20 6v35H50Z','#2b2a3f')+P('M0 108H100V140H0Z','#1d3760',.85)+rep(16,()=>L(`M${rnd()*90} ${112+rnd()*26}h${4+rnd()*8}`,'#f2c48f',.6,.6)));
 cv('koi','Koi pond','#0f4a48','#f4fff6','rgba(8,45,42,.55)',lg('160deg','#1f6e66','#0b3534'),[[26,30,35],[74,108,215],[78,30,120]].map(([x,y,a])=>`<g transform='translate(${x} ${y}) rotate(${a})'><path d='M-14 0Q-4-8 8-4Q16 0 8 4Q-4 8-14 0L-22-7Q-19 0-22 7Z' fill='#fbf4ea'/><path d='M-5-5q6 1 7 5q-6 3-9 0ZM6-3q6 2 4 5Z' fill='#e8652f'/></g>`).join('')+[[18,110,13],[84,70,9],[50,132,10],[10,70,6]].map(([x,y,r])=>P(`M${x} ${y}l${r} -2a${r} ${r} 0 1 0 0 5Z`,'#5fa36b')).join('')+[[26,30],[74,108]].map(([x,y])=>rep(3,i=>`<circle cx='${x}' cy='${y}' r='${17+i*5}' fill='none' stroke='#bfeee2' stroke-width='.4' opacity='${.4-i*.1}'/>`)).join(''));
});
group('Space and sky',()=>{
 for(const[id,n,c1,c2,neb,planet]of[['nebula','Pink nebula','#1a0b33','#43145c',['#ff5fa8','#7a5cff'],'#f7a8c8'],['galaxyb','Blue galaxy','#050d26','#122a5c',['#35b6ff','#8a6bff'],'#9fd8ff'],['emerald','Emerald cosmos','#03171a','#0c3b3a',['#3df0b0','#2a9fd6'],'#b8f5d8']])
  cv(id,n,c1,'#ffffff','rgba(8,5,25,.5)',lg('160deg',c1,c2),rep(22,i=>O(10+i*4+rnd()*16-8,130-i*5.5+rnd()*20-10,8+rnd()*12,neb[i%2],.11))+stars(80)+O(76,26,11,planet)+O(80,23,9,c1,.35)+`<ellipse cx='76' cy='26' rx='19' ry='4.500' fill='none' stroke='#fff' stroke-width='.8' opacity='.7' transform='rotate(-20 76 26)'/>`+O(22,114,5,planet,.8));
 cv('balloon','Balloon ride','#3f6fa8','#ffffff','rgba(35,70,120,.38)',lg('#6aa8e0','#ffd9c0'),[[24,30,1,'#e2574c'],[76,102,1.25,'#8a5cc2'],[80,28,.6,'#f0a93a']].map(([x,y,s,c])=>`<g transform='translate(${x} ${y}) scale(${s})'><path d='M0-15C16-15 15 6 3 14H-3C-15 6-16-15 0-15Z' fill='${c}'/><path d='M0-15C7-10 7 6 2 14H-2C-7 6-7-10 0-15Z' fill='#ffe7b8'/><path d='M-3 14L-2 19M3 14L2 19' stroke='#5a3a2a' stroke-width='.5'/><rect x='-3' y='19' width='6' height='4' fill='#8a5a33'/></g>`).join('')+[[14,70],[86,66],[40,128],[62,12]].map(([x,y])=>O(x,y,6,'#fff',.8)+O(x+7,y+1,5,'#fff',.8)+O(x-7,y+2,4,'#fff',.8)).join(''));
 cv('northern','Northern lights','#082438','#eafff6','rgba(4,18,35,.45)',lg('#06122b','#123b52'),stars(60,90)+[['#4dffb4',20],['#47c9ff',34],['#c17bff',48]].map(([c,y])=>rep(34,i=>L(`M${i*3} ${y+Math.sin(i/4+y)*11}v${16+rnd()*18}`,c,2.6,.17))).join('')+hills(['#0e2b3a','#081c29','#04111a']));
});
group('Marble and gems',()=>{
 for(const[id,n,a,b,vein,ink,shade]of[['rosem','Rose quartz','#fdeef0','#efc6cd','#c98a5a','#6b2a3c','rgba(255,244,246,.72)'],['blackm','Black and gold','#26242a','#0b0a0d','#d4a94a','#f6dc98','rgba(10,9,12,.6)'],['emm','Emerald stone','#1d7a5c','#06382b','#e2c46e','#f4ffe9','rgba(4,45,33,.6)'],['sapph','Sapphire','#2a56b0','#0a1846','#cfe0ff','#ffffff','rgba(8,20,70,.55)'],['ameth','Amethyst','#8a5cc2','#2c1150','#f0d7ff','#ffffff','rgba(45,15,80,.55)'],['opal','Opal shimmer','#e8fbf6','#e9dcff','#d6a85c','#43306a','rgba(255,255,255,.65)']])
  cv(id,n,b,ink,shade,lg('140deg',a,b+' 55%',a+' 80%',b),rep(14,()=>{const x=rnd()*100,y=rnd()*140;return P(`M${x} ${y}l${rnd()*30-8} ${rnd()*18} ${-rnd()*22} ${rnd()*20}Z`,'#fff',.05+rnd()*.09)})+rep(5,()=>{let x=rnd()*100,y=-5,d=`M${x} ${y}`;while(y<145){x+=rnd()*34-17;y+=9+rnd()*13;d+=` L${x|0} ${y|0}`}return L(d,vein,2.4,.18)+L(d,vein,.6,.9)}),vein);
});
group('Vintage wallpapers',()=>{
 const W=(id,n,edge,bg,ink,shade,shape,w,h,size)=>add(id,n,edge,ink,shade,[tileArt(shape,w,h,size),lg('160deg',bg,edge)]);
 const line=(d,c)=>`<path d='${d}' fill='none' stroke='${c}' stroke-width='1' opacity='.75'/>`;
 W('trellis','Navy trellis','#0f1f45','#203a70','#f7e2a6','rgba(14,28,62,.88)',line('M20 0Q22 18 40 20Q22 22 20 40Q18 22 0 20Q18 18 20 0Z','#d8b765')+O(20,20,2.5,'#d8b765'),40,40,'22% auto');
 W('scallop','Sea scallop','#1c6b72','#3a9aa0','#fffbe8','rgba(16,85,92,.88)',[18,12,6].map(r=>[[20,20],[0,40],[40,40]].map(([x,y])=>line(`M${x-r} ${y}a${r} ${r} 0 0 1 ${2*r} 0`,'#f1e3bd')).join('')).join(''),40,40,'24% auto');
 W('paisley','Plum paisley','#44163f','#74306a','#ffe6c2','rgba(60,18,55,.88)',[[12,14,20],[32,38,200]].map(([x,y,a])=>`<g transform='translate(${x} ${y}) rotate(${a})'>${line('M0 10C-10 8-9-6 0-8C9-10 10-1 5 0C9 4 7 10 0 10Z','#eab57a')+line('M0 6C-5 5-5-3 1-4C5-4 4 4 0 6Z','#f2d6a2')+O(0,1,1.6,'#f2d6a2')}</g>`).join(''),44,52,'28% auto');
 W('moroccan','Terracotta tiles','#8e3f26','#c4683f','#fff3dc','rgba(130,55,30,.88)',line('M20 2L25 15L38 20L25 25L20 38L15 25L2 20L15 15Z','#ffe1b0')+line('M20 11L29 20L20 29L11 20Z','#2f7d78')+O(0,0,6,'#2f7d78')+O(40,0,6,'#2f7d78')+O(0,40,6,'#2f7d78')+O(40,40,6,'#2f7d78'),40,40,'22% auto');
 W('toile','Cream toile','#cdbb95','#f7efdc','#2c4166','rgba(248,241,224,.92)',line('M10 50C10 30 30 34 24 14M24 30q10-2 12-12M16 36q-10-2-12-12','#3d5a8a')+[[24,12],[36,16],[4,22]].map(([x,y])=>rep(6,i=>`<ellipse cx='${x}' cy='${y-3.5}' rx='1.8' ry='3.5' fill='#3d5a8a' opacity='.7' transform='rotate(${i*60} ${x} ${y})'/>`)).join(''),44,56,'30% auto');
 W('herring','Walnut herringbone','#3a2416','#6b4429','#ffe9c4','rgba(58,34,18,.85)',rep(6,i=>line(`M0 ${i*10-10}L20 ${i*10+10}L40 ${i*10-10}`,i%2?'#c99a62':'#e3bf88')),40,40,'18% auto');
});
group('Flower gardens',()=>{
 const bloom=(x,y,r,c,m,n=6)=>rep(n,i=>`<ellipse cx='${x}' cy='${y-r*.62}' rx='${r*.42}' ry='${r*.66}' fill='${c}' transform='rotate(${i*360/n} ${x} ${y})'/>`)+O(x,y,r*.34,m);
 for(const[id,n,bg,ink,shade,cols,mid,count,pet]of[['peony','Peony bouquet','#fbe9e4','#6b2338','rgba(255,242,238,.82)',['#e8748c','#f4a3b0','#c94a6a'],'#f6cf6a',9,8],['sunflower','Sunflower field','#2f5a7a','#fff8d8','rgba(25,55,80,.6)',['#ffc52e','#ffaf1a','#ffd95a'],'#5a3416',9,12],['bluebell','Blue blossoms','#14264a','#eef4ff','rgba(14,28,60,.6)',['#7fa8ff','#b9ccff','#5b7fe0'],'#ffe9a8',13,5],['wildflower','Wildflowers','#f4f0dd','#2f4a2a','rgba(248,245,228,.82)',['#e2574c','#8a6cc9','#f0a93a','#4f8fd0'],'#fff3b0',15,6],['orchid','Night orchids','#1b0f22','#fbe8ff','rgba(25,10,32,.6)',['#c65fd0','#f1a7ee','#8a3fa8'],'#ffd98a',10,5]])
  cv(id,n,bg,ink,shade,lg(bg,bg),rep(count,i=>{const top=i%2,x=6+rnd()*88,y=top?6+rnd()*30:98+rnd()*36,r=5+rnd()*7;return L(`M${x} ${y}Q${x+rnd()*16-8} ${top?y-18:y+18} ${50+(x-50)*1.3} ${top?-5:145}`,'#5f8a54',1.1,.9)+`<ellipse cx='${x+r}' cy='${y+r*.7}' rx='${r*.7}' ry='${r*.3}' fill='#6f9e60' transform='rotate(30 ${x+r} ${y+r*.7})'/>`+bloom(x,y,r,cols[i%cols.length],mid,pet)}));
});
group('Fantasy and city',()=>{
 cv('dragonsky','Dragon moon','#4a1220','#ffe7c2','rgba(55,12,22,.5)',lg('#2a0a1c','#9c2f2a 65%','#e8874a'),stars(30,60)+O(52,32,24,'#ffd9a0',.9)+P('M22 40q14-4 22-14q-1 9 5 11q9-12 24-13q-9 6-8 14q9-3 17 2q-14 0-20 8t-16 4l-8 9 1-10q-9-5-17-11Z','#25070f')+hills(['#5a1a22','#38101a','#1c080f']));
 cv('crystal','Crystal cave','#1a1446','#eaf6ff','rgba(18,12,55,.55)',lg('#0b0826','#2b1f66'),[[8,140,44,'#5fd9e8'],[22,140,28,'#9a7bff'],[88,140,52,'#d07bff'],[72,140,30,'#5fd9e8'],[14,0,-30,'#9a7bff'],[84,0,-36,'#5fd9e8']].map(([x,y,h,c])=>O(x,y-h/2,18,c,.13)+P(`M${x-7} ${y}l1 ${-h*.75} 6 ${-h*.25} 6 ${h*.25} 1 ${h*.75}Z`,c,.85)+P(`M${x} ${y}v${-h}l6 ${h*.25} 1 ${h*.75}Z`,'#fff',.25)).join('')+stars(30));
 for(const[id,n,a,b,win,moon]of[['paris','Paris evening','#3b2a5c','#f09a8c','#ffd98a','#fff0c8'],['metro','City lights','#07122b','#27457a','#ffe07a','#e8f0ff'],['lantern','Lantern festival','#1a1040','#7a2f5c','#ffb14a','#ffe9b8']]){
  const town=rep(11,i=>{const x=i*9.5-2,h=18+rnd()*26;return P(`M${x} 140v${-h}h9v${h}Z`,'#120c24')+rep(8,j=>rnd()>.45?P(`M${x+1.5+j%2*4} ${144-h+(j>>1)*6}h2v2.5h-2Z`,win):'')});
  const extra=id==='paris'?L('M73 112Q77 90 79 56Q81 90 85 112M75 96h8M77 80h4M79 56v-8','#1a1030',1.6):id==='lantern'?rep(14,()=>{const x=6+rnd()*88,y=8+rnd()*(rnd()>.5?28:96),s=.6+rnd();return O(x,y,5*s,win,.18)+P(`M${x-2*s} ${y-3*s}h${4*s}l${s} ${6*s}h${-6*s}Z`,win,.95)}):'';
  cv(id,n,a,'#ffffff','rgba(18,10,40,.45)',lg(a,b),stars(35,70)+O(20,22,8,moon)+town+extra);
 }
});
group('Northern lights',()=>{
 const sky=(cols,shape)=>stars(65,100)+cols.map((c,k)=>rep(40,i=>{const x=i*2.6,y=shape(x,k);return L(`M${x} ${y}v${10+rnd()*22}`,c,2.4,.26)+L(`M${x} ${y+2}v6`,c,3.4,.16)})).join('');
 const pines=(c,y)=>rep(15,i=>{const x=i*7.2+rnd()*3-2,h=9+rnd()*15;return P(`M${x} ${y-h}l5 ${h}h-10Z`,c)})+P(`M0 ${y-1}H100V140H0Z`,c);
 const aur=(id,n,c1,c2,cols,shape,land)=>cv(id,n,c1,'#ffffff','rgba(3,12,30,.4)',lg(c1,c2),sky(cols,shape)+land);
 aur('au-green','Emerald aurora','#04101f','#0f3a44',['#4dffa8','#35d6c0'],(x,k)=>22+k*16+Math.sin(x/14+k)*12,pines('#030d14',126));
 aur('au-pink','Rose aurora','#150a2b','#3d1d52',['#ff6fbd','#b57bff','#62e8d0'],(x,k)=>16+k*13+Math.sin(x/11+k*2)*10,hills(['#2b1740','#1b0f2e','#0e0719']));
 aur('au-snow','Snowy cabin','#06152e','#1d4a63',['#5dffc4','#4fb8ff'],(x,k)=>18+k*18+x*.18+Math.sin(x/9)*6,P('M0 112Q30 100 55 114T100 108V140H0Z','#dbe9f7')+P('M62 116V104l10-9 10 9v12Z','#3a2430')+P('M59 105l13-12 13 12-2 2-11-10-11 10Z','#fff')+P('M68 107h5v5h-5Z','#ffd36b')+O(70.5,109.500,7,'#ffd36b',.2)+P('M14 118l6-26 6 26ZM24 122l5-20 5 20Z','#0d2b30'));
 aur('au-lake','Mirror lake','#030b1c','#123250',['#6dffb0','#8d7bff'],(x,k)=>24+k*15+Math.cos(x/13+k)*13,P('M0 100L22 76L38 94L60 70L84 96L100 84V104H0Z','#06101f')+P('M0 103H100V140H0Z','#0a1f35')+rep(30,()=>L(`M${rnd()*92} ${107+rnd()*30}h${3+rnd()*9}`,rnd()>.5?'#6dffb0':'#8d7bff',.8,.5)));
});
group('Famous cities',()=>{
 const city=(id,n,a,b,orb,land,mark,extra='')=>{const skyline=rep(12,i=>{const x=i*8.6-1,h=6+rnd()*13;return P(`M${x} 128v${-h}h8v${h}Z`,land,.75)+rep(3,j=>rnd()>.5?P(`M${x+2+j%2*3} ${131-h+j*3}h1.5v1.8h-1.5Z`,'#ffd98a'):'')});
  cv(id,n,a,'#ffffff','rgba(20,10,35,.4)',lg(a,b),stars(22,60)+O(76,30,10,orb,.95)+O(76,30,16,orb,.16)+skyline+mark+P('M0 127H100V140H0Z',land)+extra)};
 const water=c=>P('M0 126H100V140H0Z',c)+rep(16,()=>L(`M${rnd()*90} ${129+rnd()*9}h${3+rnd()*9}`,'#fff',.5,.4));
 let d='#1a1230';
 city('london','London','#2c3f6e','#e8a28f','#fff0cf',d,P('M62 127V72h14v55ZM60 72h18v-6H60ZM63 66l6-16 6 16Z',d)+O(69,79,4.5,'#ffe7a8')+L('M69 79V76M69 79h2.5',d,.7)+P('M6 127v-24h8v24ZM40 127v-24h8v24Z',d)+L('M14 108Q27 124 40 108M14 114h26',d,1.2),water('#2b3560'));
 d='#0d1630';
 city('newyork','New York','#14224a','#d9788f','#ffe9c0',d,P('M46 127V76h4V64h3V52h1.4V40h1.2v12H57v12h3v12h4v51Z',d)+rep(30,i=>P(`M${49+i%4*3.5} ${80+(i>>2)*5.5}h1.6v2.4h-1.6Z`,'#ffd98a'))+P('M17 112l3-20h6l3 20ZM19 92a4 4 0 1 1 8 0ZM26 90l5-15 2 1-4 15ZM12 127v-15h22v15Z','#4fa890')+O(32,73,2.4,'#ffcf5a'),water('#1d3566'));
 d='#2a1236';
 city('tokyo','Tokyo','#3a1d5c','#ff9e9a','#ffd9c4',d,P('M10 127L52 84q6 5 12 0l40 43Z','#56407a')+P('M42 94l10-10q6 5 12 0l9 10-7-3-5 5-6-5-5 4Z','#fff')+L('M22 127L28 66L34 127M24 108h8M26 90h4M28 66V54','#ff5a4a',1.5)+rep(3,i=>P(`M${66+i} ${112-i*11}h${26-i*2}l-4 -4h-${18-i*2}ZM${72+i} ${112-i*11}h${14-i*2}v8h-${14-i*2}Z`,'#b8323f')),rep(26,()=>O(rnd()*100,rnd()*140,1.1,'#ffc3d4',.8)));
 d='#3a1a1e';
 city('dubai','Dubai','#43245c','#f7a95c','#ffe6b0',d,P('M46 127l2-40h1.5l.5-22h1.2l.3-20h.6l.3 20H54l.5 22H56l3 40Z',d)+P('M70 127V70q22 18 17 57Z',d)+L('M70 70V60',d,1),P('M0 127Q30 118 60 128T100 124V140H0Z','#b86a3a'));
 d='#3b1f2b';
 city('rome','Rome','#5a3a6e','#f5c08a','#fff1c4',d,P('M14 127V88q28-12 56-2v8h8v8h8v25Z','#8a4f3a')+[94,107,119].map((y,r)=>rep(r?10:7,i=>P(`M${18+i*6.4} ${y+6}v-5a2 2.500 0 0 1 4 0v5Z`,'#f5c08a',.85))).join('')+P('M6 127q-2-22 2-34q4 12 2 34ZM90 127q-2-20 2-30q4 10 2 30Z','#24402f'));
 d='#14213d';
 city('sydney','Sydney','#1c4e86','#f4b6a0','#fff3d6',d,[[22,30],[36,40],[52,34],[66,22]].map(([x,h])=>P(`M${x} 118Q${x+4} ${118-h} ${x+22} ${118-h-6}Q${x+14} ${118-h/2} ${x+18} 118Z`,'#fdf6ea')).join('')+P('M16 118h74v9H16Z','#8a6a5a')+L('M2 127Q34 70 66 127','#2a2f48',1.4),water('#1b4a7a'));
 d='#2a163a';
 city('istanbul','Istanbul','#33285e','#ee8f6e','#ffe8bd',d,P('M28 127v-24h44v24ZM34 103a16 17 0 0 1 32 0ZM24 103a9 10 0 0 1 18 0ZM58 103a9 10 0 0 1 18 0Z',d)+[16,82].map(x=>P(`M${x} 127V66l2-9 2 9v61Z`,d)+P(`M${x-1} 82h6v2.5h-6Z`,d)).join('')+O(50,83,1.5,'#ffd98a'),water('#3a2f66'));
 d='#3b2450';
 city('agra','Taj Mahal','#4b3a7a','#f7b7a3','#fff2d8',d,P('M26 118V92h48v26ZM39 92q-6-14 11-24q17 10 11 24ZM28 92q0-10 7-11q7 1 7 11ZM58 92q0-10 7-11q7 1 7 11Z','#fdf4ea')+L('M50 68v-7','#e0b56a',1)+P('M45 118v-14q5-8 10 0v14Z','#8a6a9a')+[14,84].map(x=>P(`M${x} 118V70h3v48ZM${x-.5} 70a2 2.500 0 0 1 4 0Z`,'#fdf4ea')).join('')+P('M14 118h73v5H14Z','#d9c3c8'),water('#5a4a86'));
 d='#241433';
 city('kolkata','Kolkata','#35306b','#f59a62','#ffdf9a',d,L('M0 106H100M22 106V66M78 106V66M0 100L22 66L40 96H60L78 66L100 100M22 66L40 106M78 66L60 106M22 80L34 106M78 80L66 106M40 96V106M50 96V106M60 96V106',d,1.6),water('#4a3a70')+P('M30 130h22q-4 6-11 6t-11-6Z',d)+P('M14 127l3-14h3l3 14Z','#e8b12a'));
 d='#20143a';
 city('venice','Venice','#2f4a7a','#f3b8a8','#fff0cf',d,[[4,26,'#b8604a'],[20,36,'#d9985a'],[64,30,'#a84a5a'],[82,22,'#c98a4a']].map(([x,h,c])=>P(`M${x} 126v${-h}l7-4 7 4v${h}Z`,c)+rep(6,i=>P(`M${x+3+i%2*6} ${130-h+(i>>1)*7}h2.5v4h-2.5Z`,'#ffe1a0'))).join('')+P('M44 126V62l4-12 4 12v64Z','#8e3f36'),water('#245a72')+P('M28 130q18 9 42-1l4-5-6 9q-20 8-36 1Z',d)+L('M62 130V116M57 122l5-4',d,1));
 {
  const wins=(x,y,w,h,c)=>rep(Math.floor(h/5),j=>rep(Math.floor(w/4),i=>rnd()>.35?P(`M${x+1.2+i*4} ${y+2+j*5}h2.2v3h-2.2Z`,c,.85):''));
  const glass=[[1,70,15,'#2f5f86'],[17,84,13,'#3d4f7c'],[31,92,11,'#27476b'],[58,88,12,'#355a80'],[71,64,13,'#1f7a86'],[85,78,14,'#46518a']].map(([x,y,w,c])=>P(`M${x} 122V${y}l${w} -5V122Z`,c)+L(`M${x+w/2} ${y}V118`,'#bfe8ff',.4,.6)+wins(x,y,w,116-y,'#ffe3a0')).join('');
  const rick=(x,y,c)=>`<g transform='translate(${x} ${y})' fill='none' stroke='#141022' stroke-width='.9'><circle cy='6' r='3.200'/><circle cx='13' cy='6' r='3.200'/><path d='M0 6L5 0H10L13 6M5 0L7 6H0'/><path d='M-3 1Q-3-8 6-6L4 1Z' fill='${c}'/></g>`;
  cv('dhaka','Dhaka, Gulshan 2','#1c2a55','#ffffff','rgba(15,15,45,.4)',lg('#22346b','#8a5a8e 65%','#f7a072'),stars(20,55)+O(48,24,8,'#fff0c8')+glass+P('M0 116H100V140H0Z','#2b2838')+`<ellipse cx='50' cy='129' rx='40' ry='9' fill='none' stroke='#e9e4d4' stroke-width='.6' stroke-dasharray='4 3'/><ellipse cx='50' cy='128' rx='15' ry='4' fill='#3f7a4a' stroke='#e9e4d4' stroke-width='.8'/>`+L('M50 127V108M45 108h10','#cfd3e6',1)+O(45,108,1.5,'#fff2a8')+O(55,108,1.5,'#fff2a8')+rick(12,123,'#e0444f')+rick(72,130,'#2fa36b')+[[31,134,'#f2b92e'],[55,135,'#4f8fd0']].map(([x,y,c])=>P(`M${x} ${y}h12v-3l-3-3h-6l-3 3Z`,c)+O(x+3,y,1.3,'#111')+O(x+9,y,1.3,'#111')).join(''));
  const palm=(x,y,lean,s)=>L(`M${x} ${y}q${lean*.2} ${-28*s} ${lean} ${-52*s}`,'#2d2118',2.2*s)+[[-22,4],[-18,-9],[-6,-15],[9,-13],[20,-4],[19,10]].map(([a,b])=>P(`M${x+lean} ${y-52*s}q${a*s*.6} ${(b-8)*s} ${a*s} ${b*s}q${-a*s*.55} ${-3*s} ${-a*s} ${-b*s}Z`,'#14503a')).join('')+O(x+lean,y-51*s,2.4*s,'#6b4420');
  cv('kerala','Kerala backwaters','#124a44','#ffffff','rgba(10,40,45,.38)',lg('#1d6f74','#f6c177 68%'),O(52,66,11,'#fff0c2')+O(52,66,18,'#fff0c2',.2)+hills(['#3f7f5a','#2c6048']).replace(/V140/g,'V106')+P('M0 100H100V140H0Z','#1a5a62')+rep(24,()=>L(`M${rnd()*90} ${104+rnd()*34}h${3+rnd()*9}`,'#ffe0a8',.6,.5))+palm(6,108,12,1)+palm(95,110,-14,1.1)+palm(86,104,-4,.7)+P('M24 116Q50 128 80 112L74 124Q50 132 32 124Z','#4a2a16')+P('M32 116Q34 100 50 102Q68 100 70 115Z','#b98742')+L('M37 112Q50 106 66 110M42 104v13M58 103v14','#6b451f',.8)+P('M45 108h9v7h-9Z','#2a1a10'));
  cv('kochi','Kochi fishing nets','#5a2b4a','#ffffff','rgba(45,15,45,.36)',lg('#4a2a5e','#f2785c 55%','#ffc978 68%'),O(50,82,17,'#ffdf8a',.95)+O(50,82,26,'#ffdf8a',.2)+L('M16 30q4-4 8 0q4-4 8 0M68 24q3-3 6 0q3-3 6 0','#2a1430',.7)+P('M0 98H100V140H0Z','#5a3560')+rep(22,()=>L(`M${rnd()*90} ${102+rnd()*34}h${3+rnd()*10}`,'#ffc978',.7,.6))+[[6,118,1],[94,108,-.75]].map(([x,y,s])=>`<g transform='translate(${x} ${y}) scale(${s} ${Math.abs(s)})' fill='none' stroke='#1d0f22'><path d='M0 6L22 -46M0 6L-6 -20M22-46L44-14M22-46L8-8M22-46L30-4' stroke-width='1.100'/><path d='M8-8Q22-22 44-14Q34 6 30-4Q20 6 8-8ZM14-12L32 0M22-16L40-8M16-4L30-16M26 0L38-12' stroke-width='.45'/><path d='M-10 8H12M-6 8V22M8 8V22' stroke-width='1.600'/></g>`).join('')+P('M38 122q14 7 30 0l-4 6q-11 4-22 0Z','#1d0f22')+L('M52 123V113','#1d0f22',1));
  const towers=(c)=>rep(11,i=>{const x=i*9.4-2,h=14+rnd()*22;return P(`M${x} 122v${-h}h8.500v${h}Z`,c)+wins(x,122-h,8,h-4,'#ffe3a0')});
  cv('metro-uttara','Uttara Metro Rail','#163a5c','#ffffff','rgba(12,30,55,.36)',lg('#2b5f96','#f3a58c 68%','#ffd9a0'),O(76,28,10,'#fff0c8')+O(20,40,7,'#fff',.5)+O(27,41,5,'#fff',.5)+towers('#27314f')+P('M0 118H100V140H0Z','#24283a')+P('M0 106H100v6H0Z','#c9ccd6')+[10,40,70,96].map(x=>P(`M${x-3} 112h9l-2 4v18h-5v-18Z`,'#aeb2be')).join('')+P('M4 92H82Q94 93 97 106H4Z','#eef2f7')+P('M4 101H95l1.500 3H4Z','#0f7a52')+P('M4 104h92v2H4Z','#d8343f')+rep(9,i=>P(`M${8+i*8.6} 94h6v5.500h-6Z`,'#1c3350'))+P('M85 94q7 1 9 7h-9Z','#1c3350')+L('M0 86H100M14 86V106M58 86V106','#5a6076',.5)+rep(8,i=>L(`M${i*14} 134h7`,'#f4e9c0',.8,.7)));
  cv('zamzam','Zam Zam Tower, Uttara','#231f52','#ffffff','rgba(20,15,55,.36)',lg('#1c2560','#6a4a8c 62%','#f29a7c'),stars(28,60)+O(20,26,8,'#fff0c8')+[[0,88,17],[14,96,12],[78,92,13],[89,82,12]].map(([x,y,w])=>P(`M${x} 122V${y}h${w}V122Z`,'#2a2a55')+wins(x,y,w,116-y,'#ffd98a')).join('')+P('M28 122V52l6-6h32l6 6v70Z','#2d6f8f')+P('M38 46V38h24v8Z','#24586f')+rep(11,j=>P(`M30 ${55+j*5.4}h40v3.600H30Z`,'#bfeaf5',.55+rnd()*.35))+L('M42 52V106M58 52V106','#1f4b66',.8)+P('M26 108h48v5H26Z','#e6b450')+rep(7,i=>P(`M${29+i*6.3} 114h4.500v8h-4.500Z`,'#ffe6a8'))+P('M0 121H100V140H0Z','#262338')+`<ellipse cx='50' cy='132' rx='13' ry='4' fill='#3f7a4a' stroke='#e9e4d4' stroke-width='.8'/>`+rick(10,127,'#e0444f')+rick(76,129,'#2fa36b'));
 }
});
}
let coverCss='';
for(const list of Object.values(COVERS))for(const[id,,edge,ink,bg]of list){
 if(!bg)continue;
 const big='html[data-cv='+id+'] :is(#book .cover,#mini .cover,.homecover)',small='.dthumb.dthumb[data-cv='+id+']',paint='background:'+bg.join(',')+';'+(/^(#|rgb)/.test(String(bg[bg.length-1]).trim())?'':'background-color:'+edge+';');
 coverCss+='html[data-cv='+id+']{--cvc:'+edge+'}'+big+'{'+paint+'--on:'+ink+';color:var(--on);box-shadow:inset 0 0 40px rgba(0,0,0,.25)}'+small+'{'+paint+'}';
}
document.head.append(Object.assign(el('style',coverCss),{id:'coverstyle'}));
const current=()=>settings.cover==='custom'&&settings.coverImg?'custom':Object.values(COVERS).flat().some(c=>c[0]===settings.cover)?settings.cover:'classic';
function showNow(){
 let box=$('nowon');if(!box){box=el('div','');box.id='nowon';$('shelfmsg').after(box)}
 const d=shelf.list.find(x=>x.id===shelf.active)||{id:''},pic=el('span',''),txt=el('span',settings.name||d.name||'My Diary'),u=el('small','');
 pic.className='dthumb dmini';u.className='inuse';u.append(el('i',''),'In use now');txt.append(u);box.replaceChildren(pic,txt);paintMini(pic,d,true);
 if(!$('diaries').hidden)drawShelf();
}
function wear(){
 setTimeout(loadCover);setTimeout(showNow);
 const id=current(),root=document.documentElement;
 if(id==='classic')root.removeAttribute('data-cv');else root.setAttribute('data-cv',id);
 document.querySelectorAll('.dpick').forEach(b=>{const on=b.dataset.id===id;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
}
for(const[title,list]of Object.entries(COVERS)){
 const row=el('div','');row.className='drow';
 for(const[id,name]of list){
  const b=el('button',''),t=el('span',''),n=el('span',name);b.type='button';b.className='dpick';b.dataset.id=id;t.className='dthumb';t.dataset.cv=id;
  b.append(t,n);row.append(b);
  b.onclick=id==='k-custom'?()=>{window.pickAs=id;$('coverpick').click()}:()=>setCover(id);
 }
 $('shelves').append(el('h3',title),row);
}
$('shelfbtn').onclick=()=>{wear();$('shelf').hidden=false};
$('shelfx').onclick=()=>$('shelf').hidden=true;
$('shelf').onclick=e=>{if(e.target===$('shelf'))$('shelf').hidden=true};
wear();
for(const i of['gap','gap2'])$(i).addEventListener('input',()=>settings.gapSet=true);


let coverId='';
async function loadCover(){
 const id=['custom','k-custom'].includes(settings.cover)?settings.coverImg:'';if(!id||id===coverId)return;coverId=id;
 try{
  let kept='';try{kept=localStorage.getItem('diary-coverpic:'+id)||''}catch(e){}
  const blob=kept?await(await fetch(kept)).blob():await getBlob(id);if(!blob){coverId='';return}
  const temp=URL.createObjectURL(blob),img=new Image();img.src=temp;await img.decode();
  let url=kept;
  if(!url){const k=Math.min(1,900/Math.max(img.width,img.height)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(img.width*k));cv.height=Math.max(1,Math.round(img.height*k));cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);url=cv.toDataURL('image/jpeg',.85);
   try{for(const n of Object.keys(localStorage))if(n.startsWith('diary-coverpic:'))localStorage.removeItem(n);localStorage.setItem('diary-coverpic:'+id,url)}catch(e){}}
  URL.revokeObjectURL(temp);
  const c=document.createElement('canvas');c.width=c.height=48;const g=c.getContext('2d');g.drawImage(img,0,0,48,48);
  // the most common colour in the picture
  const px=g.getImageData(0,0,48,48).data,groups={};let best=[0,0,0,0];
  for(let i=0;i<px.length;i+=4){const q=groups[(px[i]>>5)+','+(px[i+1]>>5)+','+(px[i+2]>>5)]||=[0,0,0,0];q[0]++;q[1]+=px[i];q[2]+=px[i+1];q[3]+=px[i+2];if(q[0]>best[0])best=q}
  const edge='rgb('+best.slice(1).map(v=>Math.round(v/best[0]))+')';
  const lum=(best[1]*.299+best[2]*.587+best[3]*.114)/best[0];
  let lk=$('lockcolour');if(!lk){lk=document.createElement('style');lk.id='lockcolour';document.head.append(lk)}
  lk.textContent='.dthumb[data-cv=k-custom]::after{background:'+edge+'}';lockTint=edge;paintLocks();
  let tag=$('customcover');if(!tag){tag=document.createElement('style');tag.id='customcover';document.head.append(tag)}
  tag.textContent='html:is([data-cv=custom],[data-cv=k-custom]){--cvc:'+edge+'}html:is([data-cv=custom],[data-cv=k-custom]) :is(#book .cover,#mini .cover,.homecover){background:url('+url+') center/cover var(--accent);--on:#fff;color:#fff;text-shadow:0 1px 5px #000}.dthumb[data-cv=custom],.dthumb[data-cv=k-custom]{background:url('+url+') center/cover}';
  drawBook();
 }catch(e){coverId=''}
}
(()=>{
 const make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text||'';if(cls)e.className=cls;return e};
 const button=(text,fn,cls)=>{const b=make('button',text,cls);b.type='button';b.onclick=fn;return b};
 // names take any number of lines; the box grows downwards
 for(const i of['name','owner'])if(!CSS.supports('field-sizing','content')){const t=$(i),g=()=>{if(!t.offsetWidth)return;t.style.height='auto';t.style.height=t.scrollHeight+'px'};t.addEventListener('input',g);new ResizeObserver(g).observe(t)}
 // gallery cover
 const pick=make('input');pick.type='file';pick.accept='image/*';pick.hidden=true;pick.id='coverpick';
 pick.onchange=async()=>{
  const f=pick.files[0];pick.value='';if(!f)return;adding(true);
  try{const blob=await shrink(f),id='local:'+Date.now();await idb('readwrite',m=>m.put(blob,id));
   setCover(window.pickAs||'custom',id)}
  catch(e){$('shelfmsg').textContent='That picture couldn’t be used. Try another.'}
   adding(false);
 };
 $('shelves').prepend(button('🖼 Custom cover from gallery',()=>{window.pickAs='';pick.click()},'wide'),pick);
 // theme and instructions
 const setTheme=t=>{const r=document.documentElement;if(t)r.dataset.theme=t;else delete r.dataset.theme;try{localStorage.setItem('diary-theme',t)}catch(e){}
  [...drop.children].forEach(b=>b.classList.toggle('on',b.dataset.t===t));setTimeout(()=>drawBook())};
 const drop=make('div','','drop3');
 for(const[t,n]of[['dark','🌙 Dark'],['light','☀️ Light'],['','📱 Sync to the device']]){const b=button(n,()=>setTheme(t),'wide');b.dataset.t=t;drop.append(b)}
 const themeBtn=button('🎨 Theme ▾',()=>drop.classList.toggle('open'),'wide');
 function overlay(title){
  const o=make('div','','ov'),box=make('div'),head=make('header');head.append(make('h2',title),button('✕',()=>o.hidden=true));
  box.append(head);o.append(box);o.hidden=true;o.onclick=e=>{if(e.target===o)o.hidden=true};document.body.append(o);return[o,box];
 }
 const HELP=[["My themes", "The theme in use shows beside Custom with a blue dot. Tap the squares icon beside the heart to see your saved themes. Tap a card to use it, the pencil to edit it, or the bin twice to delete it. They are saved on this device only."], ["Custom theme", "In New Theme, tap Custom beside Default. Pick each colour, or type its code such as #a0522d. Fetch colours online suggests a set and needs internet. Add a name, then tap Save and use."], ["Opening a shared diary", "A short loading screen shows while the diary opens."], ["Auto size", "On a laptop or desktop, open ☰, then Resize Diary, then Auto. The diary keeps a book shape that fits the height of your screen."], ["Dark mode", "☰ → Theme → Dark, or Sync to follow your phone. Menus and lists use light text on dark panels, and diary pages keep their own colours."], ["Writers hub", "Tap the person icon under Add Diary. Pending sends a request to a Gmail address, Inbox is where you accept or decline, and Companion shows each writer’s picture, name and when they last updated. Tap Diaries to read. The bin icon removes a writer and asks you first. Use ← to go back and ✕ to close."], ["Who can see a diary", "In the diary list, tap the lock or friends icon. Only me keeps it private from companions. Friends lets them read it. Share links still work for any diary you choose to share."], ["Reading a companion’s diary", "It is read only. While the writer is writing, you are asked to wait. New writing shows about 40 seconds after they stop."], ["Previews", "Tap the eye beside a name style or page style to see it before choosing."], ["Special Font", "Choose Special Font at the top of Page font. It has English letters A to Z; numbers, punctuation and other languages use another font."], ["Version", "The app version is shown at the bottom of the ☰ menu."], ["Page tearing", "Pull a page corner hard up or down, further than the paper reaches, to hear it tear. The page is not damaged. Turn it off under ☰ → Sound → Page Tearing."], ["Move photos and audio", "In Write mode, press and drag a photo to place it left, centre, right or further down. For audio, drag the ✥ handle on the left of the player. The rest of the player still plays and seeks."], ["Scotch tape", "Menu → Pic style → Scotch tape sticks tape across the corners of your photos."], ["Write and read", "On the front cover, tap Write to add to your diary or Read to look through it. In Read mode nothing can be changed."], ["Open and close", "Tap Open the diary or the cover to begin. Close returns to the cover, and Back to main page goes to the first screen. Menu opens the setup page."], ["Turning pages", "Swipe the page to turn it. Home Pg jumps to the start and End Pg to the end. Swiping does not turn pages while Draw, Highlight or Rubber is on."], ["Full screen app", "Open ☰ and switch on Open in full screen. It is remembered on this device. A browser shows a short message about leaving full screen, which a web page cannot turn off. The installed phone app opens full screen without it."], ["Theme on others’ diaries", "Open ☰ and switch on Use the writer’s theme to read a diary in its writer’s colours. Switch it off to keep yours. The writer needs to have opened their app since this update."], ["Phone lock", "Open ☰ and switch on Phone lock for Lock diaries. A Lock diary then asks for your PIN, pattern, fingerprint or face before it opens. It applies to this phone only and does not encrypt the pages."], ["Full screen", "Tap Full Screen once for full screen with Style, Close and Menu at the top. Tap Full Page for an edge-to-edge page, then Exit Fullscreen to leave. Exit also leaves the first view. Close and Style appear on diary pages. The page number shows beside the exit button."], ["Bookmarks in full page", "In the edge-to-edge Full Page view, tap ☰ at the top left for Bookmarks, Home Pg and End Pg."], ["Name in full screen", "The first full screen view shows your diary title at the top."], ["Date, time and title", "Change the date and time at the top of a page, then type the entry title and your text."], ["Mood and emoji", "Tap 😊 to choose an emoji and type your mood beside it. The mood box takes the colour of the page."], ["Delete an entry", "Delete entry removes the entry on that page."], ["Confirm before deleting", "Delete entry asks you to tap a second time, so one accidental tap won’t remove the page."], ["Bookmarks", "Tap the ribbon on a page to bookmark it. 🔖 Bookmarks lists them and shows how many you have. You can name, jump to or delete each one."], ["Search the diary", "Use the search box to find words, a date or a page number. Results show the title, page, date and matching words. Tap Jump to open one."], ["Style / Insert toolbar", "Tap Style / Insert on a page to open the writing tools. ✕ closes them."], ["Headings and formatting", "H1 and H2 make headings, Aa is normal text. B bold, I italic, U underline, the struck T clears formatting. Left, Centre and Right align text."], ["Text size and colour", "Select text, then tap a size or colour. Reset text size returns the selected text, or the whole page, to normal. Lines widen to fit big text."], ["Line gap", "Move the Line gap slider. Reset gap returns it to 32."], ["Photos", "📷 Photo adds a picture. Tap it to view, zoom or remove it."], ["Audio and recording", "Tap 🎵 Audio / Record to record or pick a sound from your phone."], ["Audio file types", "You can add MP3, AAC, M4A, WAV, OGG, FLAC and more. If your phone can’t play a file, the diary tries to convert it, or shows a message."], ["Play a recording", "Tap Play recording to play, and tap again to pause. Slide your finger along the bar to move forward or back."], ["Delete a recording", "Press and hold the recording for 3 seconds, then choose Delete or Keep. This works while writing, not in Read mode."], ["Main page buttons", "MY DIARY sits above the front cover. Write opens your diary for writing, Read opens it for reading only, and Menu opens the setup page."], ["Button colours", "The Write, Read and Menu buttons change colour to stand out against your diary cover."], ["Opening animation", "When the app loads, the diary appears out of dust from the top left to the bottom right, then the title and buttons appear. It is skipped if your device is set to reduce motion."], ["Menu buttons", "On the setup page, ☰ opens settings, 📔+ under it opens My diaries, and 📔 opens the diary covers."], ["Next page", "Next Pg at the bottom of a page takes you to the following page."], ["More writing lines", "Drag ⇕ drag for more lines downwards to make a page longer."], ["Alignment", "Left, Centre and Right move your text."], ["Undo and redo", "↶ Undo and ↷ Redo step back and forward through your changes."], ["Viewing photos", "Tap a photo, then use + and − to zoom, Fit to reset, Remove photo to delete it, or ✕ to close."], ["Zoom with your fingers", "In the photo viewer, pinch or double-tap to zoom, and drag to move around a zoomed photo. When it isn’t zoomed, tap outside the photo to close."], ["Background photo", "Under Page style, tap Custom photo and your gallery opens straight away. Tap Custom photo again to change the picture."], ["Cover in use", "Tap 📔 to see the cover in use at the top, marked with a blue dot."], ["Shared links", "Anyone with a share link can read the shared pages, so send it only to people you trust. Sharing needs Google sign-in."], ["Offline", "Once your diary has loaded on this phone, it opens from the saved copy and updates when you’re online."], ["Draw, highlight and rubber", "Choose a tool and use your finger. Set colour and thickness. Swipe the Rubber to erase drawings. Undo and Redo step back and forward."], ["Diary title and name", "Set the diary title and your name on the setup page. Press Enter for as many lines as you like; the box grows downwards. On diary pages a long title is shown small in the top corner. 🎨 changes the colour."], ["Position and size", "Tap ✥ beside a name box. Pick Diary name or Writer’s name, then move it with X and Y, change Text size, or use Bend, Wave, Squish, Fade, Tilt, Slant, H spacing and V spacing. Scroll the panel to see them all. ↺ resets one control, Reset resets that name, and Done or ✕ saves and closes."], ["Name styles and fonts", "Diary name style and Writer’s name style change the cover lettering. Page font changes the writing font."], ["Choice windows", "Name styles, Page font, Page style, Audio style and Pic style open in a floating window. Tap a choice to use it, or ✕ to close."], ["Page style", "Choose lined, dotted, graph, themed pages, Fancy Rumi and more. Custom photo uses your own background."], ["Preview a page style", "Tap the eye button beside a style to see how it looks before choosing. ✕ closes the preview."], ["Paper styles", "Under Paper you’ll find cream, parchment, linen, newsprint, coffee stained, sakura, stars, clouds and more."], ["Faded page", "Choose Faded page, listed under Fancy Rumi, and the colours appear right under it; tap one, or the rainbow circle for your own. It looks like real paper with faded edges."], ["Custom photo on paper", "With Custom photo, your picture is printed faintly into the paper, with writing lines over it."], ["Different style for some pages", "Enter From page and To page, pick a style and tap Add."], ["Photo and audio styles", "Audio style and Pic style add a plaster, pin, clip, ribbon or your own emoji."], ["Diary colour and date", "Set the diary colour and the initiation date on the setup page."], ["Cover styles", "Tap 📔 and pick a cover, including the Cute and fancy set."], ["Cover collections", "Covers are grouped as Classic and leather, Paper and notebooks, Locked and fastened, Dark and mystic, Cute and fun, More covers, New covers, Cute and fancy, Lock diaries, Dreamy and fancy, Art and magic, Landscapes, Ocean and water, Space and sky, Marble and gems, Vintage wallpapers, Flower gardens, Fantasy and city, Northern lights, and Famous cities. Scroll down to see them all, and swipe a row sideways."], ["Painted covers", "Art and magic, Landscapes, Ocean and water, Space and sky, Marble and gems, Vintage wallpapers, Flower gardens and Fantasy and city are full paintings and wallpapers."], ["Northern lights covers", "Choose Emerald aurora, Rose aurora, Snowy cabin or Mirror lake under Northern lights."], ["Famous city covers", "London, New York, Tokyo, Dubai, Rome, Sydney, Istanbul, Taj Mahal, Kolkata, Venice, Dhaka Gulshan 2, Kerala backwaters, Kochi fishing nets, Uttara Metro Rail and Zam Zam Tower, Uttara."], ["Custom cover", "Tap 📔, then Custom cover from gallery. The picture goes on the front and back."], ["Turn the 3D diary", "Swipe the diary on the setup page to spin or flip it. Double-tap to set it back."], ["Add and switch diaries", "On the setup page, tap 📔+ under ☰. New diary creates one and tapping a diary opens it. The blue dot marks the one in use."], ["Categories and order", "Type a category and tap Add. Rename it with ✏️, drag ☰ to reorder, and use the list beside a diary to move it. Each category has its own rounded box."], ["Delete a category", "Tap 🗑 beside a category, then tap again. Its diaries are kept and move to No category."], ["Delete diaries", "🗑 deletes a diary or all diaries. Clear Entire Diary empties only the open one. This can’t be undone."], ["Animations and sounds", "The switches in the ☰ menu control book and page animation and their sounds."], ["Theme", "☰ → Theme: Dark, Light, or Sync to the device."], ["Share", "☰ → Share. Choose a diary, then the full diary or selected pages. Under Which diary? every diary is shown with its own cover."], ["Google account", "Tap your picture at the top right to open the account window. Choose an account or tap Add another account. The red bin removes an account from this list after you confirm. Removing the signed in one also signs you out. A blue dot with Signed in under the email marks the account in use."], ["Saving and sync", "Signed in with Google, your entries, photos and recordings save to your account. Signed out, they stay on this device."], ["Install the app", "Android: install the .apk. iPhone: open the site in Safari, tap Share, then Add to Home Screen."], ["More page fonts", "Tap Page font to open the list. Fonts are grouped as Bangla, handwriting, elegant script, cute and fun, serif, modern and typewriter. Each name is shown in its own style. A new font needs internet the first time."], ["Lock diary covers", "Tap 📔 and choose a cover under Lock diaries. It has a clasp on the front. “Your photo + lock” puts your own picture on a lock diary. Opening the clasp asks for your phone’s PIN, pattern, fingerprint or face. The first time, your phone may ask you to save a passkey. Changing a lock diary to an unlocked style asks too. This guards against someone picking up your phone; it does not encrypt your writing."], ["Unlock a diary", "Tap or swipe the clasp to open it. Let go early and it snaps shut. It locks again when you close the diary. The clasp is for looks: it has no password. Your phone’s screen lock is asked for before it opens. Search stays off while it is locked."], ["End a page", "Tap End below your writing to finish a page. Nothing on it can change until you tap Edit again: no writing, no moving, resizing or removing photos, and no moving or deleting recordings. You can still view photos, play recordings and turn the page."], ["Continue on the next page", "Next Pg takes you to the next page. In ☰ → Next Page Functionality, Continue page carries on your writing without a new date or title, and New page gives a fresh page with its own."], ["Diary Positioning Animation", "☰ → Animations. It makes the 3D diary turn smoothly while you adjust the names. Turn it off to move at once."], ["Book and page animation", "☰ → Animations. Book Animation controls the cover opening and closing. Page Animation controls page turns."], ["Sounds", "☰ → Sound. Cover Pg Sound is the cover closing or opening, Pg Sound is the page turning, and Page Tearing is the tearing sound."], ["Choose an emoji", "Use the search box in the emoji window to find one by name. Audio style and Pic style also accept a custom emoji."], ["Thickness and custom colour", "With Draw, Highlight or Rubber, use the Thickness slider. The colour box picks any colour."], ["Share link", "After choosing what to share, tap Copy link and send it."], ["Sign out", "Open ☰ and tap Log out or Sign out. Sign in with Google to save to your account. The app asks you to confirm first. You can also tap the sign-out icon beside the signed-in account in the account window."], ["Rumi’s Diary", "Tap 📔 and choose Rumi’s Diary under Lock diaries. It has its own picture cover and lock, and starts with Fancy Rumi pages and Special Font. You can change either one."], ["Cut a photo before adding", "After choosing a picture with 📷 Photo, drag the box or its corners, then tap Cut and add. Whole photo adds it uncut, and Cancel adds nothing."], ["Cut from any side", "While cutting, drag any side or corner, or drag inside the box to move it."], ["Resize a photo", "In Write mode, tap a photo and move the Size on page slider. Its height follows the writing lines. Then close the viewer."], ["Photo Blur Animation", "Photos on your pages start blurred. Tap one and the dust blows away to show it, then tap again to view it. They blur again after you close the diary. Turn this off under ☰ → Animations."], ["New Theme", "Open ☰ → New Theme to pick a colour set for the app. There are many groups to scroll or search, and you can tap a heart to keep favourites. Default returns to the original colours."], ["Sync the Diary with the theme", "☰ → Sync the Diary with the theme. While it is on, pages take the theme colours and each diary keeps its own cover design, tinted to match. Your own photo covers, Rumi’s cover, Custom photo and Fancy Rumi pages stay as they are. Turn it off to see your own cover colours and page patterns again."], ["Favourites", "Tap the heart on an option in a style picker or New Theme to save it. Tap the heart beside 🔍 to see only your favourites, and tap it again to see everything. Favourites are saved on this device."], ["Cartoon, funny and moving pages", "Under Page style, look for Cartoon, Funny and Dynamic. Dynamic pages move, unless your phone is set to reduce motion."], ["Cartoon and moving name styles", "Diary name style and Writer’s name style both have a Cartoon and moving group."], ["Account window", "The account window follows your theme and is solid. Google’s own sign-in window is made by Google, so its look does not change."]];if(window.isDesk)HELP.push(["Resize Diary", "On a laptop or desktop, open ☰ and use Resize Diary. Laptop/Desktop makes the diary wide, Android/iPhone makes it phone shaped, and Auto picks a book-like size that suits your screen."]);
 const[help,hbox]=overlay('Instructions'),find=make('input'),list=make('div');
 find.type='search';find.placeholder='Search instructions';find.setAttribute('aria-label',find.placeholder);
 const draw=()=>{const q=find.value.trim().toLowerCase();list.textContent='';
  for(const[t,d]of HELP)if((t+' '+d).toLowerCase().includes(q))list.append(make('h3',t),make('p',d));
  if(!list.firstChild)list.append(make('p','Nothing found. Try another word.'))};
 find.oninput=draw;hbox.append(find,list);
 // Next Pg can carry the writing on, or open a fresh page. Its own card, dropping down like Theme.
 const npDrop=make('div','','drop3 npdrop');
 const setNext=v=>{prefs.np=v;[...npDrop.children].forEach(b=>b.classList.toggle('on',b.dataset.np===v));try{localStorage.setItem('diary-prefs',JSON.stringify(prefs))}catch(e){}};
 for(const[v,n]of[['new','📄 New page'],['continue','✍️ Continue page']]){const b=button(n,()=>setNext(v),'wide');b.dataset.np=v;npDrop.append(b)}
 const npBtn=button('Next Page Functionality ▾',()=>npDrop.classList.toggle('open'),'wide');npBtn.id='npbtn';
 document.querySelector('[data-p=ts]').closest('label').after(npBtn,npDrop);
{const row=document.createElement('label'),box=document.createElement('input');row.className='sw-row';row.textContent='Use the writer’s theme on others’ diaries';
 box.type='checkbox';box.setAttribute('role','switch');try{box.checked=localStorage.getItem('diary-readtheme')==='writer'}catch(e){}
 box.onchange=()=>{try{localStorage.setItem('diary-readtheme',box.checked?'writer':'')}catch(e){}};row.append(box);npDrop.after(row)}
{const row=document.createElement('label'),box=document.createElement('input');row.className='sw-row';row.textContent='Phone lock for Lock diaries';
 box.type='checkbox';box.setAttribute('role','switch');row.append(box);npDrop.after(row);
 setTimeout(()=>box.checked=phoneLockOn());$('burger').addEventListener('click',()=>box.checked=phoneLockOn());
 box.onchange=async()=>{const want=box.checked;box.checked=!want;if(verifying)return;verifying=true;
  const P=window.PublicKeyCredential,can=P&&await P.isUserVerifyingPlatformAuthenticatorAvailable().catch(()=>false);
  // both turning it on and turning it off ask for the screen lock
  if(!can&&want)alert('This phone or browser has no screen lock the diary can use. Set one in phone settings first.');
  else if(await verifyOwner()){try{localStorage.setItem('diary-phonelock',want?'1':'0')}catch(e){}box.checked=want}
  verifying=false};
}setNext(prefs.np==='new'?'new':'continue');
 const first=$('adddiary');first.before(themeBtn,drop,button('Instructions ↗',()=>{find.value='';draw();help.hidden=false},'wide'));
 let saved='';try{saved=localStorage.getItem('diary-theme')||''}catch(e){}setTheme(saved);
 // Google-style account window
 if(!window.firebase||window.SHARE)return;
 const[acc,abox]=overlay('Accounts'),body=make('div');acc.classList.add('accw');abox.append(body);
 const read=()=>{try{return JSON.parse(localStorage.getItem('diary-accounts'))||[]}catch(e){return []}};
 const signIn=hint=>{const p=new firebase.auth.GoogleAuthProvider();p.setCustomParameters(hint?{login_hint:hint}:{prompt:'select_account'});
  firebase.auth().signInWithPopup(p).then(()=>location.reload()).catch(e=>{if(/popup-closed|cancelled-popup/.test(e.code))return;body.textContent='';body.append(make('p','Sign-in didn’t work: '+e.code));acc.hidden=false})};
 const row=(a,fn,now)=>{const b=button('',fn,'acc'+(now?' on':''));const i=make('img');i.referrerPolicy='no-referrer';i.alt='';if(a.photo)i.src=a.photo;const t=make('span');t.append(make('b',a.name||a.email),make('small',a.email));if(now)t.append(make('em','Signed in'));b.append(i,t);return b};
 $('who').style.cursor='pointer';
 const remember=u=>{if(!u||!u.email)return;const list=[{email:u.email,name:u.displayName,photo:u.photoURL},...read().filter(a=>a.email!==u.email)].slice(0,8);try{localStorage.setItem('diary-accounts',JSON.stringify(list))}catch(e){}};
 firebase.auth().onAuthStateChanged(remember);
 $('who').onclick=()=>{const u=firebase.auth().currentUser;remember(u);body.textContent='';body.append(make('p','Choose an account'));
  for(const a of read()){const now=!!u&&a.email===u.email;const line=make('div');line.className='accrow';
   const bin=button('',()=>{const P=$('vis').firstElementChild;P.textContent='';
     const no=button('Cancel',()=>$('vis').hidden=true),yes=button('Remove',()=>{$('vis').hidden=true;try{localStorage.setItem('diary-accounts',JSON.stringify(read().filter(x=>x.email!==a.email)))}catch(e){}
      if(now)return firebase.auth().signOut().then(()=>location.reload());line.remove()});
     P.append(make('h3','Remove this account?'),make('p',a.email+(now?' will be signed out and removed from this list.':' will be removed from this list.')+' The Google account and its diaries are not deleted.'),no,yes);$('vis').hidden=false},'accbin');
   bin.setAttribute('aria-label','Remove '+a.email);bin.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>';
   line.append(row(a,()=>now?acc.hidden=true:signIn(a.email),now));
   if(now){const out=button('',()=>askSignOut(),'accbin');out.setAttribute('aria-label','Sign out');out.title='Sign out';out.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H5v16h4M14 8l4 4-4 4M18 12H9"/></svg>';line.append(out)}
   line.append(bin);body.append(line)}
  body.append(button('＋ Add another account',()=>signIn(),'wide'));acc.hidden=false};
})();
function mine(snap,id){const p=pre(id);return snap.docs.filter(d=>id?d.id.startsWith(p):d.id!=='shelf'&&!/^Dn\d+__/.test(d.id)).map(d=>[d.id.slice(p.length),d.data()])}
function saveShelf(){try{localStorage.setItem('diary-shelf',JSON.stringify(shelf))}catch(e){}if(dbase)dbase.doc('shelf').set(JSON.parse(JSON.stringify(shelf))).catch(()=>dmsg('Couldn’t save the diary list to your account.'))}
const dmsg=t=>$('dmsg').textContent=t,dname=d=>(d.id===shelf.active?$('name').value.trim():d.name)||'My Diary';
let working=false,sure='',editing=null;
async function readDiary(id){
 const out={entries:{},marks:{},look:{}};
 if(dbase){for(const[k,v]of mine(await dbase.get(),id)){if(k==='bookmarks')out.marks={...v.list};else if(k==='settings')out.look={...v};else out.entries[k]=v}}
 else{const get=k=>{try{return JSON.parse(localStorage.getItem(LK(k,id)))||{}}catch(e){return {}}};out.entries=get('diary');out.marks=get('diary-marks');out.look=get('diary-look')}
 return out;
}
const settle=async()=>{while(Object.keys(pending).length)await new Promise(ok=>setTimeout(ok,100))};
async function openDiary(id){
 await settle();const data=await readDiary(id);stopSound();
 shelf.active=id;if(dbase)col=wrap(id);
 entries=data.entries;marks=data.marks;settings=data.look;if(!settings.name)settings.name=(shelf.list.find(d=>d.id===id)||{}).name||'';
 memo.t={};page=-1;$('q').value='';$('found').textContent='';$('form').hidden=true;delete $('form').dataset.key;
 fill();migrate();render();saveShelf();
}
function keepCurrent(){saveLook();miniLooks.set(shelf.active,settings);const d=shelf.list.find(x=>x.id===shelf.active);if(d)d.name=$('name').value.trim()}
const blank=cat=>{const d={id:'n'+Date.now(),cat,name:''};shelf.list.push(d);return d};
async function erase(id){
 const data=await readDiary(id),ids=[data.look.bg,data.look.coverImg];
 for(const v of Object.values(data.entries))ids.push(...[...String(v.text||'').matchAll(/data-id="([^"]+)"/g)].map(m=>m[1]),...(v.photos||[]),...(v.audio||[]));
 if(dbase){const snap=await dbase.get();for(const[k]of mine(snap,id))await dbase.doc(pre(id)+k).delete()}
 else for(const k of['diary','diary-marks','diary-look'])localStorage.removeItem(LK(k,id));
 ids.filter(Boolean).forEach(dropMedia);
}
async function act(fn){
 if(working)return;working=true;
 if(!ready){dmsg('Loading your diary…');for(let i=0;i<60&&!ready;i++)await new Promise(ok=>setTimeout(ok,250))}
 if(!ready){working=false;dmsg(loadError?'Couldn’t load your diary ('+loadError+'). Check your internet and reload.':'Your diary is taking too long to load. Check your internet and reload.');return}
 dmsg('Working…');
 try{await fn();dmsg('')}catch(e){dmsg('That didn’t work. Please try again.')}
 working=false;drawShelf();
}
const toSetup=()=>{$('diaries').hidden=true;$('prefs').hidden=true};
const newDiary=cat=>act(async()=>{keepCurrent();await openDiary(blank(cat).id);toSetup()});
function btn(box,text,fn,label){const b=el('button',text);b.type='button';b.onclick=fn;if(label)b.setAttribute('aria-label',label);box.append(b);return b}
function confirmBtn(box,tag,text,fn){btn(box,sure===tag?'Tap again to delete':text,()=>{if(sure!==tag){sure=tag;drawShelf()}else{sure='';fn()}},'Delete').className='danger'}
function grip(box,item,isCat){
 const h=btn(box,'☰',null,'Drag to reorder');h.className='dgrip';
 h.onpointerdown=e=>{
  if(working||e.button)return;e.preventDefault();item.classList.add('drag');
  const panel=$('diaries').firstElementChild,ms=matchMedia('(prefers-reduced-motion: reduce)').matches?0:220,ease='cubic-bezier(.2,.8,.2,1)';
  const top=n=>n.offsetTop-panel.scrollTop,grab=e.clientY-top(item);
  const follow=y=>item.style.translate='0 '+(y-grab-top(item))+'px';
  const move=ev=>{
   const r=panel.getBoundingClientRect(),y=ev.clientY;
   if(y<r.top+60)panel.scrollTop-=12;else if(y>r.bottom-60)panel.scrollTop+=12;
   const groups=[...$('dlist').children];
   const parent=isCat?$('dlist'):groups.find(g=>y<g.getBoundingClientRect().bottom+4)||groups[groups.length-1];
   const others=[...parent.children].filter(n=>n!==item&&(isCat?n.dataset.cat:n.classList.contains('ditem')));
   const next=others.find(n=>y<top(n)+n.offsetHeight/2)||null;
   if(item.parentNode!==parent||item.nextElementSibling!==next){
    const rest=[...$('dlist').querySelectorAll(isCat?'.dgroup':'.ditem')].filter(n=>n!==item),was=rest.map(n=>n.getBoundingClientRect().top);
    parent.insertBefore(item,next);
    rest.forEach((n,i)=>{n.getAnimations().forEach(a=>a.cancel());const d=was[i]-n.getBoundingClientRect().top;if(d)n.animate([{translate:'0 '+d+'px'},{translate:'0 0'}],{duration:ms,easing:ease})});
   }
   follow(y);
  };
  const done=ev=>{
   removeEventListener('pointermove',move);removeEventListener('pointerup',done);removeEventListener('pointercancel',done);
   if(ev.type==='pointerup'){
    const groups=[...$('dlist').children];
    shelf.cats=groups.filter(g=>g.dataset.cat).map(g=>shelf.cats.find(c=>c.id===g.dataset.cat));
    shelf.list=groups.flatMap(g=>[...g.querySelectorAll('.ditem')].map(n=>Object.assign(shelf.list.find(d=>d.id===n.dataset.d),{cat:g.dataset.cat})));
    saveShelf();
   }
   const from=item.style.translate||'0 0';item.style.translate='';item.classList.remove('drag');
   item.classList.add('drop');
   item.animate([{translate:from,scale:'1.04'},{translate:'0 0',scale:'1'}],{duration:ms,easing:ease}).onfinish=drawShelf;
  };
  addEventListener('pointermove',move);addEventListener('pointerup',done);addEventListener('pointercancel',done);
 };
}
// one settings button on each category box, with a small floating menu beside it
const CAT_COLOURS=['#1f8f7a','#d0567a','#7657c4','#c4741a','#2f74c0','#c0392b','#4d8b31','#444a55'];
let catMenu=null;
function paintGroup(group,colour){
 const[r,g,b]=[1,3,5].map(i=>parseInt(colour.slice(i,i+2),16));
 group.style.setProperty('--cat',colour);group.classList.toggle('lightcat',.299*r+.587*g+.114*b>165);
}
function closeCatMenu(){
 if(!catMenu)return;const{box,gear}=catMenu;catMenu=null;box.remove();
 gear.setAttribute('aria-expanded','false');gear.classList.remove('open');
}
function gearButton(head,group,c){
 const gear=btn(head,'',()=>{
  const was=catMenu&&catMenu.gear===gear;closeCatMenu();
  if(!was)openCatMenu(gear,group,c);else roll(gear,-1);
 },'Settings for '+c.name);
 gear.className='catgear';gear.setAttribute('aria-haspopup','true');gear.setAttribute('aria-expanded','false');
 gear.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6 1.5.6 2.2-1.5 2.4 2.4-1.5 2.2.6 1.5 2.6.5v3.4l-2.6.5-.6 1.5 1.5 2.2-2.4 2.4-2.2-1.5-1.5.6-.5 2.6h-3.4l-.5-2.6-1.5-.6-2.2 1.5-2.4-2.4 1.5-2.2-.6-1.5L2 13.700v-3.4l2.6-.5.6-1.5-1.5-2.2 2.4-2.4 2.2 1.5 1.5-.6zM12 8.4a3.600 3.6 0 1 0 0 7.200 3.600 3.6 0 0 0 0-7.200z"/></svg>';
}
function roll(gear,way){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 gear.firstElementChild.animate([{rotate:'0deg'},{rotate:way*360+'deg'}],{duration:600,easing:'cubic-bezier(.3,.7,.2,1)'});
}
function openCatMenu(gear,group,c){
 roll(gear,1);
 const box=el('div','');box.className='catmenu';box.setAttribute('role','group');box.setAttribute('aria-label',c.name+' settings');
 if(c.id){
  btn(box,'✏️  Rename',()=>{editing=c.id;drawShelf()});
  let armed=false;
  const del=btn(box,'🗑  Delete',()=>{
   if(!armed){armed=true;del.textContent='Tap again to delete';return}
   shelf.list.forEach(d=>{if(d.cat===c.id)d.cat=''});shelf.cats=shelf.cats.filter(x=>x!==c);saveShelf();drawShelf();
  });del.className='danger';
 }
 btn(box,'＋  Add diary',()=>{closeCatMenu();newDiary(c.id)});
 const colours=el('div','');colours.className='catcolours';
 const set=colour=>{if(c.id){if(colour)c.color=colour;else delete c.color}else{if(colour)shelf.noneColor=colour;else delete shelf.noneColor}saveShelf();drawShelf()};
 const now=c.id?c.color:shelf.noneColor;
 CAT_COLOURS.forEach((v,i)=>{const b=btn(colours,'',()=>set(v),'Color '+(i+1));b.style.background=v;if(now===v)b.classList.add('on')});
 const own=document.createElement('input');own.type='color';own.value=now||CAT_COLOURS[0];own.setAttribute('aria-label','Pick any color');own.onchange=()=>set(own.value);
 const any=el('label','Any color');any.append(own);
 box.append(el('b','Box color'),colours,any);
 btn(box,'Default color',()=>set(''));
 $('diaries').append(box);catMenu={box,gear};gear.setAttribute('aria-expanded','true');gear.classList.add('open');
 // beside the button, kept inside the screen
 const r=gear.getBoundingClientRect(),w=box.offsetWidth,h=box.offsetHeight;
 let x=r.left-w-8;if(x<8)x=r.right+8;x=Math.max(8,Math.min(x,innerWidth-w-8));
 box.style.left=x+'px';box.style.top=Math.max(8,Math.min(r.top-8,innerHeight-h-8))+'px';
 box.animate([{opacity:0,scale:'.85'},{opacity:1,scale:'1'}],{duration:180,easing:'ease-out'});
}
addEventListener('pointerdown',e=>{if(catMenu&&!catMenu.box.contains(e.target)&&!catMenu.gear.contains(e.target))closeCatMenu()},true);
addEventListener('keydown',e=>{if(e.key==='Escape')closeCatMenu()});
addEventListener('resize',closeCatMenu);
$('diaries').firstElementChild.addEventListener('scroll',closeCatMenu,{passive:true});
$('diaries').addEventListener('click',e=>{if(e.target===$('diaries'))closeCatMenu()});
$('dx').addEventListener('click',closeCatMenu);
// the name and writer written on the cover, drawn on the small diary pictures too
const miniLooks=new Map();
function miniText(pic,look,d){
 let t=pic.querySelector('.mtext');if(!t){t=el('span','');t.className='mtext';t.append(el('b',''),el('small',''));pic.append(t)}
 const p=fixPos(look.pos),title=t.firstChild,by=t.lastChild;
 title.textContent=look.name||d.name||'My Diary';by.textContent=(look.owner||'').trim();
 title.style.color=look.tcolor||'#f6e7c4';by.style.color=look.ocolor||'#f6e7c4';
 t.style.fontFamily="'"+(look.font||'Newsreader')+"',Georgia,serif";
 for(const[n,v]of[[title,p.t],[by,p.o]])n.style.translate=(v.x||0)+'cqw '+(v.y||0)+'cqh';
}
function paintMini(pic,d,on){
 if(on)miniText(pic,{...settings,name:$('name').value.trim(),owner:$('owner').value,tcolor:$('tcolor').value,ocolor:$('ocolor').value,font:$('font').value,pos},d);
 else if(miniLooks.has(d.id))miniText(pic,miniLooks.get(d.id),d);
 else{miniText(pic,{},d);if(ready)readDiary(d.id).then(x=>{miniLooks.set(d.id,x.look);miniText(pic,x.look,d)}).catch(()=>{})}

 const paint=(cover,img)=>{const cv=on?current():cover==='custom'&&img?'custom':cover||'classic';pic.dataset.cv=cv;
  if(cv==='custom'||cv==='k-custom')getBlob(on?settings.coverImg:img).then(b=>b&&dataUrl(b)).then(u=>{if(u)pic.style.background='url('+u+') center/cover'}).catch(()=>{})};
 paint(d.cover,d.coverImg);
 if(!on&&d.cover===undefined&&ready)readDiary(d.id).then(x=>{d.cover=x.look.cover||'classic';d.coverImg=x.look.coverImg||'';paint(d.cover,d.coverImg)}).catch(()=>{});
}
function drawShelf(){
 closeCatMenu();const L=$('dlist');L.textContent='';
 for(const c of[{id:'',name:'No category'},...shelf.cats]){
  const head=el('div','');head.className='dcat';const group=el('div','');group.className='dgroup';group.dataset.cat=c.id;
  if(c.id&&editing!==c.id)grip(head,group,true);
  if(editing===c.id&&c.id){const box=document.createElement('input');box.value=c.name;box.maxLength=30;head.append(box);btn(head,'Save',()=>{c.name=box.value.trim()||c.name;editing=null;saveShelf();drawShelf()})}
  else head.append(el('b',c.name));
  const colour=c.id?c.color:shelf.noneColor;if(colour)paintGroup(group,colour);
  if(editing!==c.id||!c.id)gearButton(head,group,c);group.append(head);L.append(group);
  const inside=shelf.list.filter(d=>d.cat===c.id);
  inside.forEach(d=>{
   const row=el('div','');row.className='ditem'+(d.id===shelf.active?' on':'');row.dataset.d=d.id;
   const open=btn(row,'',()=>act(async()=>{if(d.id!==shelf.active){keepCurrent();await openDiary(d.id)}toSetup()}));open.className='dopen';
   const on=d.id===shelf.active,pic=el('span',''),txt=el('span',dname(d));pic.className='dthumb dmini';paintMini(pic,d,on);
   if(on){const u=el('small','');u.className='inuse';u.append(el('i',''),'In use now');txt.append(u)}
   open.append(pic,txt);
   const tools=el('div','');
   grip(tools,row,false);
   const sel=document.createElement('select');sel.setAttribute('aria-label','Category');
   for(const x of[{id:'',name:'No category'},...shelf.cats])sel.add(new Option(x.name,x.id,false,x.id===d.cat));
   sel.onchange=()=>{d.cat=sel.value;saveShelf();drawShelf()};tools.append(sel);window.hubVis&&window.hubVis(tools,d);
   confirmBtn(tools,d.id||'first','🗑',()=>act(async()=>{
    await settle();
    if(d.id===shelf.active){const next=shelf.list.find(x=>x!==d)||blank('');await openDiary(next.id)}
    await erase(d.id);shelf.list=shelf.list.filter(x=>x!==d);saveShelf();
   }));
   row.append(tools);group.append(row);
  });
 }
 const all=$('dall');all.textContent='';
 confirmBtn(all,'all','Delete all diaries',()=>act(async()=>{
  await settle();const old=[...shelf.list];await openDiary(blank('').id);
  for(const d of old){await erase(d.id);shelf.list=shelf.list.filter(x=>x!==d);saveShelf()}
 }));
}
$('adddiary').onclick=()=>{sure='';editing=null;dmsg('');drawShelf();$('diaries').hidden=false};
$('dx').onclick=()=>$('diaries').hidden=true;
$('diaries').onclick=e=>{if(e.target===$('diaries'))$('diaries').hidden=true};
$('dnew').onclick=()=>newDiary('');
$('dcatadd').onclick=()=>{const name=$('dcatname').value.trim();if(!name){dmsg('Type a category name first.');return}shelf.cats.push({id:'k'+Date.now(),name});$('dcatname').value='';saveShelf();drawShelf()};
let span=[0,0];
function showFace(){
 syncUp();
 const u=firebase.auth().currentUser,w=$('who');w.textContent='✓ Signed in with Google';
 if(!u||!u.photoURL)return;
 const i=new Image();i.referrerPolicy='no-referrer';i.alt=i.title='Signed in as '+(u.displayName||u.email);
 i.onload=()=>w.replaceChildren(i);i.src=u.photoURL;
}
const dataUrl=b=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(b)});
async function makeShare(id,from,to){
 await settle();
 const data=await readDiary(id),store=firebase.firestore(),ref=store.collection('shares').doc(),inRange=p=>p+1>=from&&p+1<=to;
 const pages=Object.entries(data.entries).filter(([,v])=>inRange(v.page||0));
 if(!pages.length)throw new Error('There is nothing written on those pages.');
 const look={...data.look};if(!look.name)look.name=(shelf.list.find(d=>d.id===id)||{}).name||'';
 const marks=Object.fromEntries(Object.entries(data.marks).filter(([p])=>inRange(+p)));
 const nums=pages.map(([,v])=>v.page||0),whole=to===Infinity;
 await ref.set({theme:window.myTheme?myTheme():'',owner:firebase.auth().currentUser.uid,created:Date.now(),look:JSON.stringify(look),marks:JSON.stringify(marks),first:whole?0:from-1,last:whole?Math.max(...nums):to-1});
 const ids=new Set([look.bg,look.coverImg].filter(Boolean));let missing=0;
 for(const[k,v]of pages){
  await ref.collection('docs').doc(k).set({j:JSON.stringify(v)});
  [...String(v.text||'').matchAll(/data-id="([^"]+)"/g)].forEach(m=>ids.add(m[1]));
  [...(v.photos||[]),...(v.audio||[])].forEach(x=>ids.add(x));
 }
 let n=0;
 for(const m of ids){
  const blob=await getBlob(m).catch(()=>null);
  if(!blob){missing++;continue}
  const d=await dataUrl(blob);n++;
  for(let i=0;i*700000<d.length;i++)await ref.collection('media').doc(n+'_'+i).set({id:m,i,d:d.slice(i*700000,(i+1)*700000)});
 }
 return{link:location.origin+location.pathname+'?share='+ref.id,missing};
}
const idsIn=v=>[...[...String(v.text||'').matchAll(/data-id="([^"]+)"/g)].map(m=>m[1]),...(v.photos||[]),...(v.audio||[])];
async function loadShared(ref){
 const pages=Object.values(entries).sort((a,b)=>(a.page||0)-(b.page||0));
 const queue=[...new Set([settings.coverImg,settings.bg,...pages.flatMap(idsIn)].filter(Boolean))];
 const next=async()=>{
  for(let id;(id=queue.shift());){
   try{
    const parts=[];(await ref.collection('media').where('id','==',id).get()).forEach(d=>{const m=d.data();parts[m.i]=m.d});
    if(!parts.length)continue;
    SHARED[id]=await(await fetch(parts.join(''))).blob();urls[id]=URL.createObjectURL(SHARED[id]);
    // wait out a page turn before redrawing
    while(busy||g)await new Promise(ok=>setTimeout(ok,200));
    if(id===settings.coverImg)wear();
    if(id===settings.bg){bgCopy={id,url:urls[id]};paintBg()}
    const now=page>=0&&entries[key()];if(now&&idsIn(now).includes(id))render();
   }catch(e){}
  }
 };
 await Promise.all([next(),next(),next()]);
}
async function openShare(){
 try{
  const hub=new URLSearchParams(location.search).get('hub');
   if(hub)await new Promise(ok=>{const off=firebase.auth().onAuthStateChanged(()=>{off();ok()})});
   const ref=firebase.firestore().collection(hub?'hub_diaries':'shares').doc(SHARE),top=await ref.get();
  if(!top.exists)throw 0;
  const t=top.data(),docs=await ref.collection('docs').get();
  docs.forEach(d=>entries[d.id]=JSON.parse(d.data().j));
  marks=JSON.parse(t.marks);span=[t.first,t.last];settings={...JSON.parse(t.look),last:t.first};
  fill();wear();start();enter(true);window.sharedReady=1;$('hubload')?.remove();
  loadShared(ref);
  let pick='';try{pick=localStorage.getItem('diary-readtheme')}catch(e){}
  if(pick==='writer'&&t.theme)(async()=>{while(!window.useSync)await new Promise(ok=>setTimeout(ok,50));try{useTheme(JSON.parse(t.theme))}catch(e){}})();
   if(hub){let t0=0,cover=null,at=0;const show=()=>{const busyNow=Date.now()-at<60000;
     if(busyNow&&!cover){cover=el('div','');cover.id='busy';const a=el('a','← Back to my diary');a.href=location.pathname;cover.append(el('h2','The writer is writing now'),el('p','You can read this diary after they finish. This screen closes by itself.'),a);document.body.append(cover)}
     else if(!busyNow&&cover){cover.remove();cover=null;location.reload()}};
    ref.onSnapshot(d=>{if(!d.exists)return location.reload();at=d.data().writingAt||0;show()},()=>location.reload());setInterval(show,5000)}
  }catch(e){document.body.textContent=new URLSearchParams(location.search).get('hub')?'You can’t read this diary. The writer may have set it to Only me, or you are no longer companions, or you are not signed in.':'This shared diary couldn’t be opened. The link may be wrong or removed.'}
}
$('share').onclick=()=>{
 const box=el('div',''),card=el('div','');box.id='sharebox';box.append(card);document.body.append(box);
 card.innerHTML='<h2>Share diary</h2><label>Which diary?<select></select></label><label><input type="radio" name="how" value="all" checked> Full diary</label><label><input type="radio" name="how" value="some"> Selected pages</label><div class="range"><input type="number" min="1" placeholder="From page" aria-label="From page"><input type="number" min="1" placeholder="To page" aria-label="To page"></div><p></p><button class="main">Create link</button><button>Close</button>';
 const q=x=>card.querySelector(x),[a,b]=card.querySelectorAll('input[type=number]'),[go,shut]=card.querySelectorAll('button'),msg=q('p'),sel=q('select');
 for(const d of shelf.list)sel.add(new Option(d.name||'My Diary',d.id,false,d.id===shelf.active));
 a.onfocus=b.onfocus=()=>q('[value=some]').checked=true;
 shut.onclick=()=>box.remove();
 go.onclick=async()=>{
  if(!ready)return msg.textContent='Still loading. Try again in a moment.';
  if(!dbase)return msg.textContent='Sign in with Google first (in Menu), then share.';
  const some=q('[value=some]').checked,from=some?+a.value:1,to=some?+(b.value||a.value):Infinity;
  if(!(from>=1&&to>=from))return msg.textContent='Enter a valid first and last page.';
  go.disabled=true;msg.textContent='Creating link…';
  try{
   const{link,missing}=await makeShare(sel.value,from,to);
   msg.textContent=missing?missing+' photo or audio file(s) aren’t on this phone, so they were left out.':'Link ready. Anyone with it can read.';
   const out=el('input',''),copy=el('button','Copy link');out.value=link;out.readOnly=true;
   copy.onclick=()=>navigator.clipboard.writeText(link).then(()=>copy.textContent='Copied',()=>out.select());
   msg.after(out,copy);
  }catch(e){msg.textContent=e.code==='permission-denied'?'Firebase blocked it. Update your Firestore rules.':e.message}
  go.disabled=false;
 };
};
const cloud=()=>{const u=!SHARE&&window.firebase&&firebase.auth().currentUser;return u?firebase.firestore().collection('diaries').doc(u.uid):null};
async function getBlob(id){
 const mine=await idb('readonly',m=>m.get(id)),c=cloud();if(mine||!c)return mine;
 const q=await c.collection('media').where('id','==',id).get(),parts=[];
 q.forEach(d=>{const x=d.data();parts[x.i]=x.d});
 if(!parts.length)return mine;
 const b=await(await fetch(parts.join(''))).blob();await idb('readwrite',m=>m.put(b,id));return b;
}
let syncing=false,again=false;
async function syncUp(){
 const c=cloud();if(!c)return;if(syncing){again=true;return}
 syncing=true;
 try{
  const done=new Set((await c.collection('mediaindex').get()).docs.map(d=>d.id));
  for(const id of await idb('readonly',m=>m.getAllKeys())){
   if(!String(id).startsWith('local:')||done.has(id))continue;
   const b=await idb('readonly',m=>m.get(id));if(!b)continue;
   say('Saving photos and audio to your account…');
   const d=await dataUrl(b);
   for(let i=0;i*700000<d.length;i++)await c.collection('media').doc(id+'_'+i).set({id,i,d:d.slice(i*700000,(i+1)*700000)});
   await c.collection('mediaindex').doc(id).set({t:Date.now()});
   say('Saved.');
  }
 }catch(e){say('Some photos or audio are saved on this phone only. They will be tried again.')}
 syncing=false;if(again){again=false;syncUp()}
}
async function cloudDrop(id){
 const c=cloud();if(!c||!id.startsWith('local:'))return;
 await c.collection('mediaindex').doc(id).set({gone:true});
 for(const d of(await c.collection('media').where('id','==',id).get()).docs)await d.ref.delete();
}
async function refresh(){
 try{
  const snap=await dbase.get(),dirty=window.dirtyDocs||new Set(),was=shelf.active;
  const sd=snap.docs.find(d=>d.id==='shelf');
  if(sd&&!dirty.has('shelf')){useShelf(sd.data());if(shelf.list.some(d=>d.id===was))shelf.active=was;else{await openDiary(shelf.active);return}}
  if(shelf.active!==was)return;
  const now=new Map(mine(snap,was)),before=JSON.stringify([entries,marks,settings]),mineNow=k=>dirty.has(pre(was)+k);
  for(const k of Object.keys(entries))if(!now.has(k)&&!mineNow(k))delete entries[k];
  for(const[k,v]of now){if(mineNow(k))continue;
   if(k==='bookmarks')marks={...v.list};else if(k==='settings'){if(!touched){settings={...v,last:settings.last};fill()}}else entries[k]=v}
  if(before!==JSON.stringify([entries,marks,settings])&&!busy&&!g&&!$('form').contains(document.activeElement))render();
  if(!$('diaries').hidden)drawShelf();
  wear();
 }catch(e){}
}
function useLocal(){col=null;$('who').textContent='Not signed in: saved on this device';entries=local();try{marks=JSON.parse(localStorage.getItem(LK('diary-marks')))||{}}catch(e){}say('Entries are saved on this device only.');start()}
render();
(async()=>{
 try{
  if(SHARE)return openShare();
  if(!/^https?:$/.test(location.protocol)||!window.claude||typeof window.claude.use!=='function')return useLocal();
  const slow=setTimeout(()=>{if(!ready){loadError='no reply from Google';$('status').textContent='Still waiting for Google. Check your internet, then reload.'}},15000);
  const[db,user,as]=await Promise.all([claude.use('db'),claude.use('user'),claude.use('assets')]);assets=as;
  if(!db||!user){clearTimeout(slow);loadError='';return useLocal()}
  dbase=db.collection('data/users/'+await user.id());
  let snap,cached=false;try{const c=await dbase.get('cache');if(c.docs.length){snap=c;cached=true}}catch(e){}
  if(!cached)for(let n=1;;n++){try{snap=await dbase.get();break}catch(e){if(n>2)throw e;await new Promise(ok=>setTimeout(ok,800*n))}}
  const sd=snap.docs.find(d=>d.id==='shelf');if(sd)useShelf(sd.data());col=wrap(shelf.active);
  for(const[id,v]of mine(snap,shelf.active)){if(id==='bookmarks')marks={...v.list};else if(id!=='settings')entries[id]=v;else if(!touched){settings={...v};fill()}else settings.last=v.last}
  $('status').textContent='Your entries are private to your account.';
  clearTimeout(slow);loadError='';showFace();start();if(cached)refresh();
 }catch(e){loadError=e.code||e.message||'error';$('status').textContent='Couldn’t load your diary ('+loadError+'). Refresh to try again.'}
})();


// changing a Lock diary to an unlocked style needs the screen lock too
document.addEventListener('click',async e=>{
 const b=e.target.closest('.dpick');
 if(!b||b.dataset.ok||!phoneLockOn()||!lockKind()||(b.dataset.id||'').startsWith('k-'))return;
 e.preventDefault();e.stopPropagation();
 if(await verifyOwner()){b.dataset.ok='1';b.click();delete b.dataset.ok}
},true);

// ☰ → Open in full screen. Browsers only allow this after a tap, so it starts with your first one.
(()=>{
 const root=document.documentElement;
 // an installed app that already opens full screen needs no request, so no browser message
 const installed=matchMedia('(display-mode: fullscreen)').matches&&!document.fullscreenElement;
 if(!installed&&!root.requestFullscreen)return;
 const on=()=>{try{return localStorage.getItem('diary-fs')==='1'}catch(e){return false}};
 const go=()=>{if(!installed&&!document.fullscreenElement)root.requestFullscreen({navigationUI:'hide'}).catch(()=>{})};
 window.addFsRow=after=>{
  const row=document.createElement('label'),box=document.createElement('input');row.className='sw-row';row.textContent='Open in full screen';
  box.type='checkbox';box.setAttribute('role','switch');box.checked=installed||on();box.disabled=installed;
  box.onchange=()=>{try{localStorage.setItem('diary-fs',box.checked?'1':'0')}catch(e){}
   if(box.checked)go();else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})};
  row.append(box);after.after(row);
  // after back or Esc, the next tap goes full screen again

 };
 addEventListener('click',()=>{if(on())go()});
})();
