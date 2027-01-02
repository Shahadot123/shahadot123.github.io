
(()=>{
const FB=()=>window.firebase&&firebase.apps.length&&firebase,me=()=>{const u=FB()&&firebase.auth().currentUser;return u&&u.email?{uid:u.uid,email:u.email.toLowerCase(),name:u.displayName||u.email}:null};
const store=()=>firebase.firestore(),R=()=>store().collection('hub_requests'),D=()=>store().collection('hub_diaries');
const svg=p=>'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">'+p+'</svg>';
const LOCK=svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),PALS=svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.5c2.500.7 4 2.500 4 5.500"/>');
const B=(t,f)=>{const b=el('button',t);b.type='button';b.onclick=f;return b};
const fail=e=>e.code==='permission-denied'?'Firebase blocked it. Add the Writers hub rules.':e.message;
/* back and close, Writers hub only */
function bar(w,P){const d=el('div','');d.className='winbar';d.append(B('←',()=>{w.back?w.back():w.hidden=true}),B('✕',()=>w.hidden=true));d.children[0].setAttribute('aria-label','Back');d.children[1].setAttribute('aria-label','Close');P.prepend(d)}
if(SHARE){const hub=new URLSearchParams(location.search).get('hub');if(hub){const a=el('a','← Back to my diary');a.id='hubhome';a.href=location.pathname;document.body.append(a)}return}
const btn=B('',()=>{view=null;$('hub').hidden=false;draw()});btn.id='hubbtn';btn.title='Writers hub';btn.setAttribute('aria-label','Writers hub');
btn.innerHTML='<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#3c2415"/><circle cx="12" cy="9" r="3.4" fill="#eecda0"/><path d="M6.5 17.500c0-5 2.500-4.800 3-4.800 1.200 1.100 3.800 1.100 5 0 .500 0 3-.200 3 4.800-3 1-8 1-11 0z" fill="#eecda0"/></svg>';
$('adddiary').after(btn);
let sent=[],got=[],tab='c',view=null,note='';
function row(text,...acts){const r=el('div','');r.className='hrow';r.append(typeof text==='string'?el('span',text):text,...acts);return r}
const when=t=>t?'Last updated '+new Date(t).toLocaleString([],{dateStyle:'medium',timeStyle:'short'}):'No update date yet';
const pic=()=>{const u=firebase.auth().currentUser;return u&&u.photoURL||''};
function face(url,name){const letter=el('span',(name||'?')[0].toUpperCase());letter.className='hface';if(!url)return letter;const i=document.createElement('img');i.className='hface';i.alt='';i.referrerPolicy='no-referrer';i.onerror=()=>i.replaceWith(letter);i.src=url;return i}
function person(name,email,url){const w=el('div','');w.className='who';const t=el('span','');t.append(el('b',name),el('small',email));w.append(face(url,name),t);return w}
function friend(f){const r=el('div','');r.className='hrow';const w=person(f.name,f.email,f.photo),t=w.lastChild,u=el('small','Checking for updates…');t.append(u);
 D().where('ownerEmail','==',f.email).get().then(q=>{let at=0,url='';q.forEach(d=>{const x=d.data();at=Math.max(at,x.updatedAt||0);url=url||x.ownerPhoto||''});u.textContent=q.empty?'No shared diaries yet':when(at);if(url&&!f.photo)w.firstChild.replaceWith(face(url,f.name))}).catch(()=>u.textContent='');
 const bin=B('',()=>{const P=$('vis').firstElementChild;P.textContent='';P.append(el('h3','Remove '+f.name+'?'),el('p','You will no longer see each other’s Friends diaries.'),B('Cancel',()=>$('vis').hidden=true),B('Remove',()=>{$('vis').hidden=true;act(R().doc(f.r.id).delete(),'Removed.')}));$('vis').hidden=false});
 bin.className='ico';bin.title='Remove';bin.setAttribute('aria-label','Remove '+f.name);bin.innerHTML=svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>');
 r.append(w,B('Diaries',()=>{view=f;note='';draw()}),bin);return r}
const act=(p,ok)=>p.then(()=>{note=ok||'';draw()}).catch(e=>{note=fail(e);draw()});
function draw(){
 btn.classList.toggle('new',got.some(r=>r.status==='pending'));
 if($('hub').hidden)return;
 const P=$('hub').firstElementChild,u=me();P.textContent='';bar($('hub'),P);
 $('hub').back=view?()=>{view=null;draw()}:null;
 P.append(el('h2','Writers hub'));
 if(!u)return P.append(el('p','Sign in with Google first (in Menu).'));
 const tabs=el('div','');tabs.className='tabs';
 for(const[k,n]of[['c','Companion'],['p','Pending'],['i','Inbox']]){const b=B(n,()=>{tab=k;view=null;note='';draw()});if(k===tab)b.className='on';tabs.append(b)}
 P.append(tabs);if(note)P.append(el('p',note));
 if(view){P.append(el('h3',view.name+'’s diaries'));const L=el('div','Loading…');P.append(L);
  D().where('ownerEmail','==',view.email).get().then(q=>{L.textContent=q.empty?'No diaries shared with friends yet.':'';q.forEach(d=>L.append(row((d.data().name||'My Diary')+' · '+when(d.data().updatedAt),B('Read',()=>location.href=location.pathname+'?share='+d.id+'&hub=1'))))}).catch(e=>L.textContent=fail(e));return}
 if(tab==='c'){const all=[...sent.filter(r=>r.status==='accepted').map(r=>({r,email:r.to,name:r.toName||r.to,photo:r.toPhoto})),...got.filter(r=>r.status==='accepted').map(r=>({r,email:r.from,name:r.fromName||r.from,photo:r.fromPhoto}))];
  if(!all.length)P.append(el('p','No companions yet. Send a request from Pending.'));
  for(const f of all)P.append(friend(f))}
 else if(tab==='p'){const i=document.createElement('input');i.type='email';i.placeholder='friend@gmail.com';i.setAttribute('aria-label','Friend’s Gmail address');
  P.append(i,B('Send request',()=>{const to=i.value.trim().toLowerCase();
   if(!/^[^@\s\/]+@gmail\.com$/.test(to)||to===u.email){note='Enter another person’s Gmail address.';return draw()}
   if([...sent,...got].some(r=>r.to===to&&r.status!=='declined'||r.from===to)){note='There is already a request with that address. Check the other tabs.';return draw()}
   const old=sent.find(r=>r.to===to),ref=R().doc(u.email+'__'+to);
   act((old?ref.delete():Promise.resolve()).then(()=>ref.set({from:u.email,to,fromName:u.name,fromPhoto:pic(),status:'pending',at:Date.now()})),'Request sent.')}));
  for(const r of sent)P.append(row(r.to+': '+{pending:'Pending',accepted:'Accepted',declined:'Declined'}[r.status],B(r.status==='accepted'?'Remove':'Cancel',()=>act(R().doc(r.id).delete()))))}
 else{const n=got.filter(r=>r.status==='pending');if(!n.length)P.append(el('p','No new requests.'));
  for(const r of n)P.append(row(person(r.fromName||r.from,r.from,r.fromPhoto),B('Accept',()=>act(R().doc(r.id).update({status:'accepted',toName:u.name,toPhoto:pic()}).catch(()=>R().doc(r.id).update({status:'accepted',toName:u.name})),'Added to Companion.')),B('Decline',()=>act(R().doc(r.id).update({status:'declined'})))))}
}
$('vis').onclick=e=>{if(e.target===$('vis'))$('vis').hidden=true};
$('hub').onclick=e=>{if(e.target===$('hub'))$('hub').hidden=true};
/* Friends / Only me on each diary */
window.hubVis=(tools,d)=>{const f=d.vis==='friends',b=B('',()=>{
 const P=$('vis').firstElementChild;P.textContent='';P.append(el('h3','Who can see this diary?'));
 for(const[v,n,ic]of[['friends','Friends',PALS],['me','Only me',LOCK]]){const o=B('',()=>{d.vis=v;saveShelf();drawShelf();$('vis').hidden=true;
   if(!me())return dmsg('Saved. Friends can see it after you sign in with Google.');
   (v==='friends'?publish(d):unpublish(me().uid+'_'+(d.id||'first'))).then(()=>dmsg(v==='friends'?'Friends can now read it.':'Now only you can see it.')).catch(e=>dmsg(fail(e)))});
  o.innerHTML=ic+' '+n;P.append(o)}
 $('vis').hidden=false});b.className='visb';b.innerHTML=f?PALS:LOCK;b.title=f?'Friends':'Only me';b.setAttribute('aria-label','Visibility: '+b.title);tools.append(b)};
/* a read-only copy that companions can open */
const have={};let chain=Promise.resolve();
const publish=d=>chain=chain.catch(()=>{}).then(async()=>{const u=me();if(!u||d.vis!=='friends')return;
 await settle();const data=await readDiary(d.id),ref=D().doc(u.uid+'_'+(d.id||'first')),look={...data.look};if(!look.name)look.name=d.name||'';
 const pages=Object.entries(data.entries);
 const text=JSON.stringify([data.entries,look,data.marks]);let h0=0;for(let i=0;i<text.length;i++)h0=h0*31+text.charCodeAt(i)|0;const sig=text.length+':'+h0;
 const prev=await ref.get().then(x=>x.data()||null,()=>null),updatedAt=!prev?Date.now():prev.sig&&prev.sig!==sig?Date.now():prev.updatedAt||0;
 await ref.set({theme:window.myTheme?myTheme():'',sig,updatedAt,ownerPhoto:pic(),owner:u.uid,ownerEmail:u.email,name:look.name||'My Diary',look:JSON.stringify(look),marks:JSON.stringify(data.marks),first:0,last:Math.max(0,...pages.map(([,v])=>v.page||0)),writingAt:0});
 const ids=new Set(look.bg?[look.bg]:[]);if(look.coverImg)ids.add(look.coverImg);
 for(const[k,v]of pages){await ref.collection('docs').doc(k).set({j:JSON.stringify(v)});
  [...String(v.text||'').matchAll(/data-id="([^"]+)"/g)].forEach(m=>ids.add(m[1]));[...(v.photos||[]),...(v.audio||[])].forEach(x=>ids.add(x))}
 const keys=new Set(pages.map(p=>p[0]));for(const x of(await ref.collection('docs').get()).docs)if(!keys.has(x.id))await x.ref.delete();
 let h=have[ref.id];if(!h){h=have[ref.id]=new Set();(await ref.collection('media').get()).forEach(x=>h.add(x.data().id))}
 for(const m of[...h])if(!ids.has(m)){for(const x of(await ref.collection('media').where('id','==',m).get()).docs)await x.ref.delete();h.delete(m)}
 for(const m of ids){if(h.has(m))continue;const blob=await getBlob(m).catch(()=>null);if(!blob)continue;const s=await dataUrl(blob);
  for(let i=0;i*700000<s.length;i++)await ref.collection('media').doc(m+'_'+i).set({id:m,i,d:s.slice(i*700000,(i+1)*700000)});h.add(m)}
});
const unpublish=id=>chain=chain.catch(()=>{}).then(async()=>{const ref=D().doc(id);for(const s of['docs','media'])for(const x of(await ref.collection(s).get()).docs)await x.ref.delete();await ref.delete();delete have[id]});
/* while the writer is writing, companions wait */
let beat=0,later=0;const cur=()=>shelf&&shelf.list.find(d=>d.id===shelf.active);
function writing(){const d=cur(),u=me();if(!u||!d||d.vis!=='friends'||page<0)return;
 if(Date.now()-beat>15000){beat=Date.now();D().doc(u.uid+'_'+(d.id||'first')).update({writingAt:beat}).catch(()=>{})}
 clearTimeout(later);later=setTimeout(()=>{later=0;beat=0;publish(d).catch(()=>{})},40000)}
$('book').addEventListener('input',writing,true);$('book').addEventListener('pointerup',e=>{if(e.target.closest('#form'))writing()},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&later){clearTimeout(later);later=0;beat=0;publish(cur()).catch(()=>{})}});
/* start once signed in and the diary list has loaded */
let tries=0;const wait=setInterval(()=>{const u=me();if(!u){if(++tries>60)clearInterval(wait);return}if(!ready||!dbase)return;clearInterval(wait);
 const listen=(k,set)=>R().where(k,'==',u.email).onSnapshot(q=>{set(q.docs.map(d=>({id:d.id,...d.data()})));draw()},e=>{note=fail(e);draw()});
 const tried=new Set(),share=(list,key)=>list.forEach(x=>{const url=pic();if(url&&x[key]!==url&&!tried.has(x.id)&&(key==='fromPhoto'||x.status==='accepted')){tried.add(x.id);R().doc(x.id).update({[key]:url}).catch(()=>{})}});
 listen('from',a=>{sent=a;share(a,'fromPhoto')});listen('to',a=>{got=a;share(a,'toPhoto')});
 D().where('ownerEmail','==',u.email).get().then(q=>{const keep=shelf.list.filter(d=>d.vis==='friends'),ids=keep.map(d=>u.uid+'_'+(d.id||'first'));
  q.forEach(x=>{if(!ids.includes(x.id))unpublish(x.id).catch(()=>{})});keep.forEach(d=>publish(d).catch(()=>{}))}).catch(()=>{})},1000);
})();

;

// New Theme: colours for the app around the diary; pages and covers keep their own
(()=>{
 // name, background top, background bottom, panel, text, accent
 const T={
 'Modern':'Snow,#f7f8fa,#e9ecf2,#ffffff,#1d2330,#3b6cf6|Graphite,#1d1f24,#121316,#2a2d34,#eef0f4,#7c9cff|Mint Studio,#eefaf6,#d7f0e7,#ffffff,#123b32,#0f9d77|Lilac Glass,#f4f0ff,#e3dafd,#ffffff,#2a2150,#7452e8|Coral Pop,#fff3f0,#ffddd5,#ffffff,#3d1f1a,#e8553d|Mono,#f2f2f2,#d9d9d9,#ffffff,#141414,#222222',
 'White and warm':'White + Warm Pink,#ffffff,#ffe4ec,#fffafb,#4a2432,#d6497a|White + Peach,#ffffff,#ffe6d6,#fffaf7,#4a2b1c,#d96b3b|White + Butter,#ffffff,#fff2c4,#fffdf5,#453a12,#a87a00|White + Sky,#ffffff,#dcefff,#f9fcff,#17324a,#2478c9|White + Lavender,#ffffff,#ece3ff,#fcfaff,#31234f,#7b52c7|White + Sage,#ffffff,#e2eedc,#fbfdf9,#263a20,#56823f',
 'Vintage':'Old Parchment,#e6d2a8,#c9ab78,#f3e4c0,#46301a,#8a4b21|Sepia Photo,#d8c4a6,#a98d6b,#ecdfc8,#3b2a1a,#6e4526|Rose Antique,#ecd3cc,#c99c95,#f7e8e3,#4a2629,#96424c|Library Green,#23382d,#15251d,#31493c,#efe6c8,#c9a24b|Burgundy Velvet,#4a1622,#2b0b13,#5e2230,#f6e3d0,#d8a657|Faded Denim,#c5d0d9,#93a6b8,#e6ecf1,#1f3246,#3d5a78',
 'Peaceful':'Zen Garden,#e8ede0,#c8d5bb,#f6f8f1,#2f3b27,#647d46|Ocean Breeze,#e0f4f6,#b5dfe5,#f4fcfd,#103c44,#14808f|Misty Morning,#e9edf1,#cdd6de,#f8fafb,#2b3742,#5b7489|Cherry Blossom,#fdeef3,#f6cbdc,#fff7fa,#4d2236,#c0487c|Desert Calm,#f4e6d4,#e0c3a0,#fbf4ea,#48301c,#a9632f|Bamboo,#eef5d9,#d2e2a6,#f9fcee,#31400f,#6b8a1d',
 'Night':'Midnight Blue,#101a35,#070b19,#1a2747,#e6ecff,#6f8cff|Starry Violet,#22163f,#0e0920,#31215a,#efe8ff,#a982ff|Aurora,#0d2b33,#1a1035,#153a44,#e2fff6,#3fd9ad|Moonlight,#2a3140,#141822,#39425a,#f0f3fa,#c9d4f5|Pure Black,#000000,#000000,#141414,#f2f2f2,#e0a84e|Cozy Candle,#2b1a10,#140b06,#3b2618,#ffe9cc,#f29b38',
 'Cute and dreamy':'Strawberry Milk,#ffe3ea,#ffbfd0,#fff5f7,#5a1f33,#e0456f|Cotton Candy,#ffe1f4,#cfe8ff,#fffaff,#43285a,#c24fb0|Lemonade,#fff9c9,#ffe58a,#fffdf0,#4a3a05,#b07d00|Matcha Latte,#e6efd0,#cbbb9a,#f7f5ea,#35401d,#6f8532|Grape Soda,#e9dcff,#c3a9f5,#f9f5ff,#331f5c,#6c3fc4|Sunset Sky,#ffd9c2,#f7a8b8,#fff3ee,#4d1f33,#c94468',
 'Two colour':'Rusty Red + Off White,#f7f2e8,#efe5d3,#fbf8f1,#4a1c12,#a5402a|Navy + Cream,#fbf5e4,#f1e6c8,#fffaf0,#14233f,#1f3a68|Forest + Ivory,#f8f6ea,#e9e6d0,#fdfcf4,#19301f,#2f5d3a|Maroon + Beige,#f3e9d8,#e6d5ba,#faf4e9,#3f1018,#7a1f2e|Teal + Sand,#f4ead5,#e8d8b6,#fbf5e8,#0d3b3e,#13747a|Mustard + Charcoal,#2b2b2d,#1c1c1e,#38383b,#fbf0cc,#e0a81e|Plum + Blush,#fbe8ea,#f3d0d6,#fff5f6,#3d1538,#7b2d6b|Olive + Oat,#f1ead9,#ded3b5,#f9f5ea,#33361a,#6b7030|Cobalt + White,#ffffff,#e6ecff,#f8faff,#101c4d,#1f46c7|Black + Gold,#111111,#070707,#1d1b16,#f7e7b5,#d4a62a|Terracotta + Linen,#f5eee3,#e9dccb,#fcf8f2,#4b2618,#bf5f3c|Brown + Pink,#fde6ea,#f5ccd5,#fff3f5,#3e2018,#7a4030|Red + White,#ffffff,#ffe9e7,#fffafa,#47100c,#c62b23|Slate + Lime,#242c33,#161c21,#303a43,#eef6e0,#b5d948',
 'Earthy':'Clay Pot,#ead3bd,#d3ac8a,#f5e5d6,#442214,#a04e2c|Walnut,#3a2a20,#221812,#4a372a,#f2e2cc,#c99461|Sandstone,#efe0c8,#d9c09b,#f8eedc,#46331d,#96693a|Moss Stone,#d9dcc6,#b4ba96,#ecedde,#2c3320,#5d6b35|Cinnamon,#f3d9c3,#dfae8a,#fbeadc,#4a2010,#aa4a1e|Espresso,#221611,#100906,#34231b,#f4e3d3,#d08b5b|Wheat Field,#f8ecc4,#e9d18c,#fdf6df,#47370c,#96700f|Pebble,#dedbd5,#bfbab1,#eeece8,#2e2b27,#6c655a|Canyon,#f0c9ae,#d8916f,#fae1d0,#451a0e,#9b3a20|Driftwood,#e6ddd1,#c9b9a5,#f3eee6,#3a2f24,#7d6650',
 'Soft pastel':'Baby Blue,#e6f3ff,#c9e4ff,#f7fbff,#1c3553,#3a7fc4|Mint Cream,#e8fbf1,#caf1dd,#f7fefa,#173d2c,#2b9a68|Apricot,#fff0e2,#ffd9b8,#fff8f1,#4d2a10,#cf6f22|Periwinkle,#ecedff,#d2d5ff,#f8f8ff,#252962,#5860d0|Powder Pink,#fdeef2,#f9d5df,#fff8fa,#4c2030,#c9567a|Pistachio,#f0f8dd,#dcecb0,#fafdf0,#33430f,#6f9120|Vanilla,#fffaea,#fbeec4,#fffdf6,#483a16,#a4802a|Orchid,#f9e9fb,#ecc9f1,#fdf6fe,#43184a,#a23bb0|Seafoam,#e3f8f5,#c0ece6,#f5fdfc,#123f3b,#178f86|Melon,#ffeae6,#ffcbc2,#fff7f5,#521c14,#d65a48',
 'Jewel tones':'Emerald,#063b2c,#021f17,#0b4d3a,#e4fff2,#34d399|Sapphire,#0b2158,#050f2e,#12307a,#e8efff,#6ea8ff|Ruby,#4d0718,#28030c,#660c22,#ffe8ec,#ff6b85|Amethyst,#301150,#180828,#421a6b,#f3e8ff,#c084fc|Topaz,#4a2c05,#271602,#603a09,#fff1d6,#fbbf24|Garnet,#3b0d12,#1c0508,#52151b,#ffe9e4,#f0806a|Peacock,#05363f,#021b21,#0a4a55,#defaff,#22c3d6|Onyx,#121214,#050506,#1f1f23,#ececf0,#a1a1aa|Jade,#0f3d33,#07211c,#175246,#e6fff7,#5eead4|Rose Quartz,#f8e1e7,#ebbcc9,#fdf0f3,#4a1e2d,#b4496a',
 'Nature':'Rainforest,#14351f,#081a0f,#1f4a2d,#e7f7df,#7ccf5a|Lagoon,#d5f5f2,#9fe0df,#eefcfb,#0c3c44,#0d8595|Autumn Leaves,#fbe2bd,#f0b472,#fef1dc,#4a2207,#b8520f|Snowfall,#f4f9ff,#dbe8f6,#ffffff,#203448,#4a7aab|Lavender Field,#ede6fa,#cbbbee,#f8f5fd,#32245a,#6f52b8|Sunflower,#fff4b8,#ffd84d,#fffbe0,#3f2f00,#8a6500|Coral Reef,#ffe3da,#ffb8a6,#fff3ef,#4f1b12,#d0503a|Deep Ocean,#062a45,#021322,#0c3b5e,#def2ff,#38bdf8|Volcano,#2a0f0a,#120503,#3d1810,#ffe5d9,#ff7a3d|Meadow,#e7f6d6,#bfe39b,#f5fced,#234010,#4c8a1f',
 'Seasons and festive':'Spring Morning,#f4fbe4,#ffe1ec,#fdfff8,#2f3d1c,#c2557e|Summer Beach,#dff4ff,#ffe9b8,#fffaf0,#173a52,#e0762b|Monsoon,#d3dde4,#a9bac7,#e9eff3,#1d3040,#35657f|Winter Night,#14213a,#0a1020,#1f3054,#e9f1ff,#9cc4ff|Pohela Boishakh,#fff7ec,#ffe0d6,#fffdf9,#4d0f0a,#c81d11|Eid Night,#0d2c2a,#061514,#14403c,#f4f0d5,#e3bd55|Christmas,#f7f3ea,#e3efe3,#fdfbf6,#173b22,#b3262c|Halloween,#1d1024,#0c060f,#2e1a38,#ffe9cf,#ff8a1f|Valentine,#ffe4ea,#ffb3c4,#fff4f6,#55101f,#d1224a|New Year,#0f0f2d,#050514,#1a1a47,#fff4cf,#f5c542'};
  // 110 more themes: each is a name, a main colour and (sometimes) a second colour for the background
  const hx=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)),mix=(x,y,k)=>'#'+hx(x).map((v,i)=>Math.round(v+(hx(y)[i]-v)*k).toString(16).padStart(2,'0')).join('');
  const bright=h=>{const[r,g,b]=hx(h);return r*.299+g*.587+b*.114};
  const make5=(c,d,c2)=>{c2=c2||c;if(d)return[mix(c,'#000000',.76),mix(c2,'#000000',.9),mix(c,'#000000',.64),mix(c,'#ffffff',.9),bright(c)<110?mix(c,'#ffffff',.4):c];
   let ac=c;while(bright(ac)>135)ac=mix(ac,'#000000',.12);return[mix(c,'#ffffff',.9),mix(c2,'#ffffff',.68),mix(c,'#ffffff',.96),mix(ac,'#000000',.68),ac]};
  for(const[g,d,list]of[
   ['Gemstone glow',1,'Black Opal #5ad1c4 #7b4fe0|Tanzanite #6a5cff|Fire Agate #ff6a2b|Moonstone #a9c4ff|Alexandrite #2fbf8f #9b3fbf|Tiger Eye #d99425|Lapis Night #2f66e0|Malachite #1fae6a|Red Spinel #e8365d|Black Pearl #b8b5d6|Citrine Dusk #f2b90f'],
   ['Neon city',1,'Neon Pink #ff2e92|Cyber Teal #00e5d0|Laser Lime #a6ff00|Electric Violet #a43bff|Tokyo Rain #3bb4ff #ff3fa4|Synthwave #ff5ec4 #3b2fd0|Arcade Orange #ff8a00|Matrix #2bff72|Miami Night #27d7ff #ff6fa8|Ultraviolet #7d4dff|Hot Signal #ff3b3b'],
   ['Coffee and bakery',0,'Cappuccino #9a6a45|Caramel Drizzle #c67a1e|Croissant #d69a3a|Chocolate Truffle #6b3a2a|Berry Tart #b0305c|Cinnamon Roll #b4642d #e8a35a|Honey Toast #c98a00|Blueberry Muffin #4a5cb0|Red Velvet #a8202f|Pistachio Cake #6f9438|Cookie Dough #a67c4e'],
   ['Flower garden',0,'Peony #d4507c|Iris #5b4fc4|Marigold #e09400|Hibiscus #d62f4b|Bluebell #4667d6|Wisteria #8b68c9 #6aa0d8|Poppy #e0481f|Magnolia #b8768a #c9a06a|Jasmine #7a9a3a #e8c44a|Lotus Pond #c9508f #3fa58c|Camellia #c73562'],
   ['World journeys',0,'Santorini #1f6fd0 #6fc3f0|Kyoto Maple #c0431f|Sahara Dune #c4802a|Swiss Alps #3f7fa8|Venice Canal #12857f #e0a070|Havana #e0603c #2aa5a0|Iceland Frost #4f8fb8|Marrakech #b5462a #d9921f|Amazon Trail #2f7d42|Paris Dawn #a8618a #e8a070|Sundarbans #3d7a3a #b08a2a'],
   ['Sky and space',1,'Nebula #c04bd8 #2b4fd0|Supernova #ff7848|Mars Base #d8542f|Saturn Ring #d8b46a|Comet Tail #5fd8ff|Deep Space #6478d8|Solar Flare #ffb01f|Northern Glow #45e6a0 #4a7bff|Milky Way #b9b0ff|Eclipse #e8a33d #4b2a6b|Blue Planet #2e9bf0'],
   ['Two tone dawn',0,'Peach to Lilac #e0704a #8d6bd6|Mint to Sky #1f9d7a #4a90e0|Rose to Gold #d14d78 #e0a21a|Lemon to Lime #a89400 #6fb02a|Coral to Aqua #e2604f #1fb0b8|Berry to Blush #9c2f7a #f08aa0|Sand to Sea #b8862f #1f8fa8|Lavender to Mint #7c5cc8 #3fb894|Apricot to Rose #e58a2a #d6486e|Cloud to Indigo #4f74c8 #5c4ac2|Sage to Cream #6a8a52 #d9b56a'],
   ['Two tone dusk',1,'Twilight Fuchsia #e0489c #3a3fb8|Ocean Ember #1fb5c4 #c0471f|Forest Gold #47a866 #b8860b|Wine and Navy #d0486a #24408f|Teal Plum #22c0a8 #7a2f8a|Indigo Flame #6f6cf0 #d8582a|Moss and Rust #9ab84a #a8431f|Steel Violet #7fa2c8 #5b3a9e|Cocoa Teal #d09060 #16706a|Crimson Tide #ef4a55 #15507a|Olive Night #c2b84a #2f4a2a'],
   ['Ink and paper',0,'Blue Ink #1d3f9e|Black Ink #2a2a30|Red Seal #b3261e|Green Ledger #1f6b45|Violet Quill #5a2a8c|Brown Kraft #7d5530|Teal Stamp #0f6e74|Graphite Pencil #55585f|Royal Letter #35308a|Burnt Sienna #9c4a21|Pink Highlighter #c81f72'],
   ['Calm and cozy dark',1,'Fireplace #e8763a|Rainy Window #6f98b8|Pine Cabin #5f9e6e|Lavender Sleep #a594d8|Cocoa Blanket #c4956a|Dim Lantern #e0b04a|Quiet Plum #b0709c|Slate Calm #90a4b8|Night Garden #6cbf8a #8a5ab0|Old Library #c8a062|Soft Rose Dark #e08a9c']])
   T[g]=list.split('|').map(s=>{const w=s.split(' '),cs=w.filter(v=>v[0]==='#'),n=w.filter(v=>v[0]!=='#').join(' ');return[n,...make5(cs[0],d,cs[1])].join()}).join('|');
 const all={};for(const g in T)for(const row of T[g].split('|')){const a=row.split(',');all[a[0]]=a.slice(1)}
  // your own themes: made here, saved on this device, listed under "My themes"
  let mine=[];try{mine=JSON.parse(localStorage.getItem('diary-mythemes'))||[]}catch(e){}
  mine.forEach(m=>all[m.n]=m.v);
 const lum=h=>[1,3,5].reduce((n,i,j)=>n+parseInt(h.substr(i,2),16)*[.299,.587,.114][j],0);
 const root=document.documentElement,meta=document.querySelector('meta[name="theme-color"]'),first=meta&&meta.content;
 const css=document.createElement('style');document.head.append(css);
 const cards={};
 function apply(name){
  const t=all[name];
  if(!t){css.textContent='';delete root.dataset.look;let v='';try{v=localStorage.getItem('diary-theme')||''}catch(e){}if(v)root.dataset.theme=v;else delete root.dataset.theme;if(meta)meta.content=first}
  else{const[a,b,p,ink,ac]=t,dark=lum(p)<128,on=lum(ac)>150?'#1b130c':'#ffffff',q='html:root[data-look][data-look]';
   root.dataset.look=name;root.toggleAttribute('data-mine',mine.some(m=>m.n===name));root.dataset.lookc=p+','+ink+','+ac;root.dataset.theme=dark?'dark':'light';if(meta)meta.content=a;
   css.textContent=q+'{--bg:'+a+';color-scheme:'+(dark?'dark':'light')+'}'+q+' body{background:linear-gradient('+a+','+b+') fixed;color:'+ink+'}'
    +q+' :is(#prefs,#diaries,#hub,#vis,.ov>div,#pickbox>div,#sheet>div,#peek>.nbox,#fsdrop,#shelf>div,#sharebox>div,#shelfbtn,#topbar,#adj,#tools,#emowrap,#ask>div,#hubbtn,main>header,main>nav,main>p,main>input,#burger,#adddiary,#who,#setup){--paper:'+p+';--ink:'+ink+';--soft:'+ink+';--line:'+ac+'66;--accent:'+ac+';--on:'+on+';color:'+ink+'}'
    +q+' :is(main>h1,main>p,main>small,nav small,#htitle,#setup){color:'+ink+'}'
    +q+' :is(#prefs,#diaries>div,#hub>div,#vis>div,.ov>div,#shelf>div,#sharebox>div,#pickbox>div,#sheet>div,#peek>.nbox,#fsdrop,#adj,#tools,#ask>div){background-color:'+p+'}'
    +q+' input{accent-color:'+ac+'}'
     +(mine.some(m=>m.n===name)?q+' #prefs{background:linear-gradient('+a+','+b+')}'+q+' #prefs :is(h3,#pback,p){color:'+(lum(a)>135?'#1b130c':'#ffffff')+'}':'')}
  for(const n in cards)cards[n].classList.toggle('on',n===(t?name:''));
  try{localStorage.setItem('diary-apptheme',t?name:'')}catch(e){}
  setTimeout(()=>{try{drawBook()}catch(e){}});
 }
 const make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text||'';if(cls)e.className=cls;return e};
 const o=make('div','','ov'),box=make('div'),head=make('header'),x=make('button','✕');x.type='button';x.onclick=()=>o.hidden=true;
 const find=make('input','','tfind'),mag=make('button','🔍'),tools=make('span');find.type='search';find.placeholder='Search themes, e.g. rusty, night';find.hidden=true;mag.type='button';mag.setAttribute('aria-label','Search themes');
 const filter=()=>{const q=find.value.trim().toLowerCase();let any=false;box.querySelectorAll('.looks').forEach(g=>{const h=g.previousElementSibling,whole=h.textContent.toLowerCase().includes(q);let n=0;g.querySelectorAll('.look').forEach(c=>{c.hidden=!(whole||c.textContent.toLowerCase().includes(q));if(!c.hidden)n++});h.hidden=g.hidden=!n;any=any||n>0});none.hidden=any};
 find.oninput=filter;mag.onclick=()=>{find.hidden=!find.hidden;if(find.hidden){find.value='';filter()}else find.focus()};
 const none=make('p','No theme found. Try another word.');none.hidden=true;
 tools.append(mag,x);head.append(make('h2','New Theme'),tools);box.append(head,find,none);o.append(box);o.hidden=true;o.onclick=e=>{if(e.target===o)o.hidden=true};document.body.append(o);
 const card=(name,t)=>{const b=make('button','','look'),v=make('span','','lv');b.type='button';
  if(t){const[a,z,p,ink,ac]=t;v.style.background='linear-gradient('+a+','+z+')';const pane=make('span','Aa','lp');pane.style.cssText='background:'+p+';color:'+ink;const pill=make('i');pill.style.background=ac;pane.append(pill);v.append(pane)}
  else v.append(make('span','↺','lp'));
  b.append(v,make('small',name));b.onclick=()=>apply(t?name:'');cards[t?name:'']=b;return b};
 box.append(card('Default',null));
 for(const g in T){const grid=make('div','','looks');for(const row of T[g].split('|')){const n=row.split(',')[0];grid.append(card(n,all[n]))}box.append(make('h3',g),grid)}
  {
   const keep=()=>{try{localStorage.setItem('diary-mythemes',JSON.stringify(mine))}catch(e){}};
   const btn=(t,f,cls)=>{const b=make('button',t,cls);b.type='button';b.onclick=f;return b};
   const win=title=>{const w=make('div','','ov'),p=make('div'),h=make('header');w.hidden=true;h.append(make('h2',title),btn('✕',()=>w.hidden=true));p.append(h);w.append(p);w.onclick=e=>{if(e.target===w)w.hidden=true};document.body.append(w);const body=make('div');p.append(body);return[w,body,h.firstChild]};
   const[ed,form]=win('Custom theme'),[lib,list]=win('My themes');
   const code=v=>{v=v.trim().replace(/^#?/,'#').toLowerCase();if(/^#[0-9a-f]{3}$/.test(v))v='#'+[...v.slice(1)].map(c=>c+c).join('');return/^#[0-9a-f]{6}$/.test(v)?v:''};
   const name=make('input');name.placeholder='Theme name';name.maxLength=30;name.setAttribute('aria-label','Theme name');form.append(name);
   const F={},keys=[['bg','Background',0],['bg2','Background bottom',1],['panel','Panel',2],['text','Text',3],['accent','Buttons',4]];
   const pane=make('span','','lv tprev'),card2=make('span','Aa','lp'),pill=make('i');card2.append(pill);pane.append(card2);
   const note=make('p');note.setAttribute('role','status');
   const show=()=>{const v=keys.map(k=>F[k[0]].c.value);pane.style.background='linear-gradient('+v[0]+','+v[1]+')';card2.style.cssText='background:'+v[2]+';color:'+v[3];pill.style.background=v[4];note.textContent=Math.abs(bright(v[3])-bright(v[2]))<90?'Text may be hard to read on this panel.':''};
   const put=v=>{keys.forEach(([k,,i])=>F[k].c.value=F[k].t.value=v[i]);show()};
   for(const[k,label]of keys){const row=make('label','','trow'),c=make('input'),t=make('input');c.type='color';t.maxLength=7;t.spellcheck=false;t.setAttribute('aria-label',label+' colour code');F[k]={c,t};
    c.oninput=()=>{t.value=c.value;show()};t.oninput=()=>{const v=code(t.value);if(v){c.value=v;show()}};t.onblur=()=>t.value=c.value;row.append(make('span',label),c,t);form.append(row)}
   const fetcher=btn('Fetch colours online',async()=>{fetcher.disabled=true;note.textContent='Fetching…';
    try{const seed=Math.floor(Math.random()*16777215).toString(16).padStart(6,'0'),r=await fetch('https://www.thecolorapi.com/scheme?mode=analogic&count=5&hex='+seed,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw 0;
     const j=await r.json(),cs=j.colors.map(c=>code(c.hex.value)),dark=Math.random()<.4;put(make5(cs[2],dark,cs[4]));name.value=j.colors[2].name.value}
    catch(e){note.textContent='Couldn’t fetch colours. Check your internet and try again.'}fetcher.disabled=false},'wide');
   let editing='';
   const save=btn('Save and use',()=>{let n=name.value.trim()||'My theme';
    const taken=x=>x!==editing&&all[x];if(taken(n)){const b=n;let i=2;n=b+' (mine)';while(taken(n))n=b+' ('+i+++')'}
    const v=keys.map(k=>F[k[0]].c.value),at=mine.findIndex(m=>m.n===editing);if(at>=0){delete all[editing];mine[at]={n,v}}else mine.push({n,v});all[n]=v;keep();apply(n);ed.hidden=true},'wide');
   form.append(pane,note,fetcher,save);
   const edit=(m)=>{editing=m?m.n:'';name.value=m?m.n:'';put(m?m.v:make5('#7b3f27',false,'#c99a4a'));ed.hidden=false};
   const draw=()=>{list.textContent='';if(!mine.length)list.append(make('p','No saved themes yet.'));
    const grid=make('div','','looks mine');
    for(const m of mine){const item=make('div','','mitem'),face=make('span','','lv'),pane2=make('span','Aa','lp'),dot=make('i'),[x,y,pn,ink,ac]=m.v;
     face.style.background='linear-gradient('+x+','+y+')';pane2.style.cssText='background:'+pn+';color:'+ink;dot.style.background=ac;pane2.append(dot);face.append(pane2);
     const use=btn('',()=>{apply(m.n);lib.hidden=true},'look'+(root.dataset.look===m.n?' on':''));use.append(face,make('small',m.n+(root.dataset.look===m.n?' ✓':'')));
     const del=btn('',()=>{if(!del.classList.contains('sure')){del.classList.add('sure');del.setAttribute('aria-label','Tap again to delete '+m.n);setTimeout(()=>del.classList.remove('sure'),3000);return}mine=mine.filter(z=>z!==m);delete all[m.n];keep();if(root.dataset.look===m.n)apply('');draw()});
     const pen=btn('',()=>{lib.hidden=true;edit(m)}),acts=make('div','','macts'),ico=d=>'<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
     pen.innerHTML=ico('<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>');del.innerHTML=ico('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>');
     pen.setAttribute('aria-label','Edit '+m.n);del.setAttribute('aria-label','Delete '+m.n);acts.append(pen,del);item.append(use,acts);grid.append(item)}
    list.append(grid)
    list.append(btn('＋ Create a theme',()=>{lib.hidden=true;edit()},'wide'))};
   const tops=make('div','','looks tops2'),custom=btn('',()=>edit(),'look mk'),face=make('span','','lv');face.append(make('span','＋','lp'));custom.append(face,make('small','Custom'));
   const def=cards[''];def.before(tops);tops.append(def,custom);tops.className='tops';
   const my=btn('',()=>{draw();lib.hidden=false},'mybtn');my.setAttribute('aria-label','My themes');my.title='My themes';
   my.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><path d="M17 13v8M13 17h8"/></svg>';
   mag.before(my);
   const cur=btn('',()=>{},'look mk cur'),cv=make('span','','lv'),cn=make('small');cur.append(cv,cn,make('b','','usedot'));tops.append(cur);
   const tell=()=>{const n=root.dataset.look,v=all[n]||['#d7c3a0','#d7c3a0','#f1e2c0','#3f2a18','#7b3f27'],pane3=make('span','Aa','lp'),pill3=make('i');
    cv.style.background='linear-gradient('+v[0]+','+v[1]+')';pane3.style.cssText='background:'+v[2]+';color:'+v[3];pill3.style.background=v[4];pane3.append(pill3);cv.textContent='';cv.append(pane3);
    cn.textContent=n||'Default';cur.setAttribute('aria-label','Using now: '+(n||'Default'))};
   new MutationObserver(tell).observe(root,{attributes:true,attributeFilter:['data-look']});tell();
  }
 const open=make('button','','wide');open.type='button';
 open.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" style="vertical-align:-4px;margin-right:8px"><rect x="3" y="3" width="8" height="18" rx="2"/><path d="M11 8l5-5 5 5-10 11M13 14h6a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H7"/><circle cx="7" cy="17" r="1"/></svg>New Theme';open.onclick=()=>o.hidden=false;
 const drop=document.querySelector('.drop3:not(.npdrop)');if(drop){drop.after(open);
  // picking Dark, Light or Sync goes back to the original colours
  drop.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;css.textContent='';delete root.dataset.look;for(const n in cards)cards[n].classList.toggle('on',n==='');try{localStorage.setItem('diary-apptheme','')}catch(e){}if(meta)meta.content=first;setTimeout(()=>{try{drawBook()}catch(e){}})})}
 let saved='';try{saved=localStorage.getItem('diary-apptheme')||''}catch(e){}apply(saved);
 const get=k=>{try{return localStorage.getItem(k)||''}catch(e){return ''}};
 window.myTheme=()=>JSON.stringify({t:get('diary-theme'),v:all[get('diary-apptheme')]||null,s:get('diary-sync')==='1'});
 // show a writer's theme while reading; only plain colour codes are accepted from someone else
 window.useTheme=th=>{
  const v=Array.isArray(th.v)&&th.v.length===5&&th.v.every(c=>/^#[0-9a-f]{6}$/i.test(c))?th.v:null;
  if(v){all.__writer=v;apply('__writer')}
  else{apply('');if(th.t==='dark'||th.t==='light')root.dataset.theme=th.t;else delete root.dataset.theme}
  window.useSync&&window.useSync(!!th.s);
 };
})();

;

// Sync the Diary with the theme: recolours the cover and pages while on; your own choices are not changed
(()=>{
 const root=document.documentElement,css=document.createElement('style');css.id='dsync';document.head.append(css);
 const dark=matchMedia('(prefers-color-scheme:dark)');
 let on=false,last;try{on=localStorage.getItem('diary-sync')==='1'}catch(e){}
 function paint(){
  let c=null;
  if(on&&root.dataset.look)c=root.dataset.lookc.split(',');
  else if(on&&(root.dataset.theme==='dark'||(!root.dataset.theme&&dark.matches)))c=['#2a2019','#f3e6c8','#7a3f24'];
  let out='';
  if(c){const[p,ink,ac]=c,n=[1,3,5].map(i=>parseInt(ac.substr(i,2),16)),edge='#'+n.map(v=>Math.round(v*.65).toString(16).padStart(2,'0')).join(''),text=n[0]*.299+n[1]*.587+n[2]*.114>150?'#1b130c':'#ffffff';
   const h='html:root:root[data-cv]',h0='html:root:root',keep=':not([data-cv=custom]):not([data-cv=k-custom]):not([data-cv=k-rumi])',art=':not([data-ps=custom]):not([data-ps=rumi])',
    pages=h0+' #book :is(.page:not(.cover):not(.pvprobe),article,.fold>div)'+art,lines=':not([data-ps=lined]):not([data-ps=wide]):not([data-ps=cornell]):not([data-ps=dot]):not([data-ps=graph]):not([data-ps=big]):not([data-ps=music])';
   out=h0+keep+'{--cvc:'+edge+'}'
    +h0+keep+' :is(#book .cover,#mini .cover,.homecover,#home .cover){background-color:'+ac+'!important;background-blend-mode:luminosity!important}'
    +h0+' :is(#dlist,#nowon) .dthumb:not([data-cv=custom]):not([data-cv=k-custom]):not([data-cv=k-rumi]){background-color:'+ac+'!important;background-blend-mode:luminosity!important}'
    +pages+'{--paper:'+p+';--ink:'+ink+';--soft:'+ink+'b0;--line:'+ac+'66;--rule:'+ac+'66;--accent:'+ac+';--on:'+text+';background-color:'+p+'!important;color:'+ink+'!important}'
    +pages+lines+'{background-image:none!important}';}
  if(out!==last){css.textContent=last=out;setTimeout(()=>{try{drawBook()}catch(e){}})}
 }
 new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:['data-theme','data-look','data-lookc','data-cv']});
 dark.addEventListener('change',paint);
 const row=document.createElement('label');row.className='sw-row';row.textContent='Sync the Diary with the theme';
  queueMicrotask(()=>window.addFsRow&&addFsRow(row));
 const sw=document.createElement('input');sw.type='checkbox';sw.setAttribute('role','switch');sw.checked=on;row.append(sw);
 sw.onchange=()=>{on=sw.checked;try{localStorage.setItem('diary-sync',on?'1':'')}catch(e){}paint()};
 const drop=document.querySelector('.drop3:not(.npdrop)');if(drop&&drop.nextElementSibling)drop.nextElementSibling.after(row);
 window.useSync=v=>{on=v;paint()};
 paint();
})();

;

// put each setup option (its label and box) on its own card
(()=>{const S=$('setup');let card=null;
 for(const n of[...S.children]){
  if(n.tagName==='LABEL'){card=document.createElement('div');card.className='optcard';n.before(card);card.append(n)}
  else if(!card)continue;
  else if(n.matches('.two,h2,h3,p,button,small'))card=null;
  else card.append(n);
 }})();

;

// favourites in every picker window that has a search
(()=>{
 const HEART='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-8-4.900-8-10.600C4 6.400 6.200 4.500 8.600 4.500c1.500 0 2.700.8 3.400 2 .7-1.200 1.900-2 3.400-2C17.800 4.500 20 6.400 20 9.400 20 15.100 12 20 12 20Z"/></svg>';
 let favs={};try{favs=JSON.parse(localStorage.getItem('diary-favs'))||{}}catch(e){}
 const save=()=>{try{localStorage.setItem('diary-favs',JSON.stringify(favs))}catch(e){}};
 const pop=n=>{n.classList.remove('pop');void n.offsetWidth;n.classList.add('pop');n.onanimationend=()=>n.classList.remove('pop');setTimeout(()=>n.classList.remove('pop'),500)};
 function setup(box,mag,cards,groups){
  if(!box||!mag||box.querySelector('.favbtn'))return;
  const top=document.createElement('button'),none=document.createElement('p');
  top.type='button';top.className='favbtn';top.innerHTML=HEART;top.setAttribute('aria-label','Show favourites');top.setAttribute('aria-pressed','false');
  none.textContent='No favourites yet. Tap a heart to add one.';none.hidden=true;
  mag.before(top);box.querySelector('header').after(none);
  const refresh=()=>{const only=box.classList.contains('favonly');
   box.querySelectorAll(groups).forEach(g=>{const off=!g.querySelector('.isfav');g.classList.toggle('nofav',off);const h=g.previousElementSibling;if(h&&h.tagName==='H3')h.classList.toggle('nofav',off)});
   none.hidden=!only||!!box.querySelector('.isfav')};
  top.onclick=e=>{e.stopPropagation();const h=box.offsetHeight,on=box.classList.toggle('favonly');box.style.height=box.style.minHeight=on?h+'px':'';top.classList.toggle('on',on);top.setAttribute('aria-pressed',on);refresh()};
  box.querySelectorAll(cards).forEach(c=>{
   const name=(c.querySelector('small')||c).textContent.trim(),key=(box.getAttribute('aria-label')||box.querySelector('h2').textContent)+'|'+name;
   const h=document.createElement('span');h.className='fav';h.innerHTML=HEART;h.tabIndex=0;h.setAttribute('role','button');h.setAttribute('aria-label','Favourite '+name);
   const show=()=>{const on=!!favs[key];h.classList.toggle('on',on);h.setAttribute('aria-pressed',on);c.classList.toggle('isfav',on)};
   const flip=e=>{e.preventDefault();e.stopPropagation();if(favs[key])delete favs[key];else favs[key]=1;save();show();if(favs[key])pop(h);refresh()};
   h.onclick=flip;h.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')flip(e)};
   show();c.append(h)});
  refresh();
 }
 // style pickers are built each time they open
 new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)if(n.id==='pickbox'){const box=n.firstElementChild;setup(box,box.querySelector('[aria-label=Search]'),'.opt','.pgrid')}}).observe(document.body,{childList:true});
 // the New Theme window is built once
 const mag=document.querySelector('[aria-label="Search themes"]');
 if(mag){const box=mag.closest('.ov>div');setup(box,mag,'button.look','.looks')}
})();

;

// choosing Custom photo opens the gallery straight away
for(const id of['pstyle','rstyle']){const sel=document.getElementById(id);if(sel)sel.addEventListener('change',e=>{if(sel.value==='custom'&&navigator.userActivation?.isActive!==false)document.getElementById('bgfile').click()})}

;

// no photo chosen: go back to the page style that was in use
(()=>{
 const file=document.getElementById('bgfile');let waiting=null,was='';
 for(const id of['pstyle','rstyle']){const sel=document.getElementById(id);if(!sel)continue;
  sel.addEventListener('focus',()=>sel.dataset.prev=sel.value);
  sel.addEventListener('change',()=>{was=sel.dataset.prev;waiting=sel.value==='custom'&&was&&was!=='custom'?sel:null})}
 const back=()=>{const sel=waiting;waiting=null;if(!sel||sel.value!=='custom')return;sel.value=was;for(const t of['input','change'])sel.dispatchEvent(new Event(t,{bubbles:true}))};
 file.addEventListener('cancel',e=>{e.stopPropagation();back()});
 file.addEventListener('change',()=>{if(file.files.length)waiting=null},true);
 // for browsers that don't report a cancelled gallery
 addEventListener('focus',()=>setTimeout(()=>{if(waiting&&!file.files.length&&!('oncancel' in file))back()},1500));
})();
// a reader's "Back to my diary" gets its own row, clear of the page buttons
(()=>{
 const place=()=>{const a=document.getElementById('hubhome'),nav=document.querySelector('main nav');if(!a||!nav)return;
  const inside=!document.body.matches('.oncover,.fs1,.fs2'),home=inside?nav:document.body;
  if(a.parentNode!==home){home.append(a);nav.classList.toggle('hashub',inside);dispatchEvent(new Event('resize'))}};
 new MutationObserver(place).observe(document.body,{childList:true,attributes:true,attributeFilter:['class']});
 addEventListener('load',place);place();
})();

;

(()=>{const box=document.getElementById('prefs').firstElementChild,back=document.getElementById('pback'),split=document.getElementById('npbtn');
 if(!split)return;
 const make=(tag,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;return n};
 const all=[...box.children].filter(n=>n!==back),cut=all.indexOf(split),bar=make('div'),tabs=[],panes=[all.slice(0,cut),all.slice(cut)].map((list,i)=>{const p=make('div','ppane');p.id='ppane'+i;p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby','ptab'+i);p.append(...list);return p});
 bar.id='ptabs';bar.setAttribute('role','tablist');
 let now=0;
 const pick=(i,move)=>{
  bar.classList.toggle('second',i===1);
  tabs.forEach((t,n)=>t.setAttribute('aria-selected',n===i));panes.forEach((p,n)=>p.hidden=n!==i);
  if(move&&i!==now){document.getElementById('prefs').scrollTop=0;
   if(!matchMedia('(prefers-reduced-motion:reduce)').matches)panes[i].animate([{opacity:0,transform:'translateX('+(i?40:-40)+'px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'})}
  now=i;
 };
 ['Animation & Sound','General'].forEach((name,i)=>{const b=make('button');b.type='button';b.id='ptab'+i;b.textContent=name;b.setAttribute('role','tab');b.setAttribute('aria-controls','ppane'+i);b.onclick=()=>pick(i,true);tabs.push(b);bar.append(b)});
 box.append(bar,...panes);
 // finger swipe: left opens General, right goes back to Animation & Sound (a drag on a switch still only moves the switch)
 const prefs=document.getElementById('prefs');prefs.style.touchAction='pan-y';let from=null;
 prefs.addEventListener('touchstart',e=>{const t=e.touches[0];from=e.touches.length===1&&!e.target.closest('input,textarea,select')?[t.clientX,t.clientY]:null},{passive:true});
 prefs.addEventListener('touchcancel',()=>from=null,{passive:true});
 prefs.addEventListener('touchend',e=>{if(!from)return;const t=e.changedTouches[0],dx=t.clientX-from[0],dy=t.clientY-from[1];from=null;
  if(Math.abs(dx)<55||Math.abs(dx)<Math.abs(dy)*1.4)return;
  e.preventDefault();pick(dx<0?1:0,true)});pick(0);
})();

