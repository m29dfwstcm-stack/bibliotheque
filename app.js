'use strict';
const $=i=>document.getElementById(i), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ST={shelf:'Pas lu',todo:'Pile à lire',reading:'En cours',read:'Lu',dropped:'Abandonné'};
const FI={all:['Tous',()=>1],reading:['En cours',b=>b.status=='reading'],todo:['Pile à lire',b=>b.status=='todo'],read:['Lus',b=>b.status=='read'],shelf:['Pas lus',b=>b.status=='shelf'],owned:['Je les ai',b=>b.owned],wish:['Je ne les ai pas',b=>!b.owned],dropped:['Abandonnés',b=>b.status=='dropped']};
const PAL=[['#1f4bd8','#fff'],['#fff7e8','#3a1420'],['#12806a','#fff'],['#ffc93c','#3a1420'],['#1b1b2b','#ffd9de'],['#d8302f','#fff'],['#8fc9e8','#14263a'],['#5b2a86','#fff'],['#ef7f2d','#2a0f05'],['#0f4c5c','#fff'],['#e9e4f5','#2b1b52']];
const FO=['700 14px/1.12 "DM Sans",sans-serif','400 15px/1.12 "Abril Fatface",serif','500 15px/1.12 Oswald,sans-serif'];
const MO=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const isD=s=>/^\d{4}-\d\d-\d\d$/.test(s||''), fd=s=>isD(s)?`${+s.slice(8)} ${MO[s.slice(5,7)-1]} ${s.slice(0,4)}`:'';
const hash=s=>{let h=7;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h};
const pl=(n,w)=>n+' '+w+(n>1?'s':''), fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const name=b=>b.title||'ISBN '+(b.isbn||'?');
let books=[],ui={tab:'etagere',f:'all',sort:'author',mode:'dos',q:''},cap=300,draft=null,scanned=[],stream=null,busy=false;
try{Object.assign(ui,JSON.parse(localStorage.getItem('biblio-ui')||'{}'),{q:''})}catch{}
if(!FI[ui.f])ui.f='all';
const keep=()=>{try{localStorage.setItem('biblio-ui',JSON.stringify(ui))}catch{}};

// --- ISBN
function toIsbn(raw){
  let s=String(raw||'').toUpperCase().replace(/[^0-9X]/g,'');
  if(/^\d{9}[\dX]$/.test(s)){
    let t=0;for(let i=0;i<10;i++)t+=(s[i]=='X'?10:+s[i])*(10-i);if(t%11)return'';
    s='978'+s.slice(0,9);let c=0;for(let i=0;i<12;i++)c+=s[i]*(i%2?3:1);return s+(10-c%10)%10;
  }
  if(!/^97[89]\d{10}$/.test(s))return'';
  let c=0;for(let i=0;i<13;i++)c+=s[i]*(i%2?3:1);return c%10?'':s;
}
// --- stockage : un journal local {id: livre}, chaque livre daté pour la fusion entre appareils
const DB='biblio-livres',load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
let all=load(DB,{});
const refresh=()=>{books=Object.entries(all).filter(([,b])=>!b.gone&&!b.t).map(([id,b])=>({...clean(b),id}))};
function put(changes){ // relit d'abord : un autre onglet a pu écrire
  const next={...load(DB,{}),...changes};localStorage.setItem(DB,JSON.stringify(next));all=next;refresh();render();
}
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const stamp=id=>Math.max(Date.now(),(all[id]?.at||0)+1);
const save=(b,wait)=>{const id=b.id||newId();put({[id]:{...clean(b),at:stamp(id)}});if(!wait)later();return id};
const drop=id=>{put({[id]:{gone:1,at:stamp(id)}});later()};
const cover=u=>/^https:\/\/(covers\.openlibrary\.org|books\.google\.[a-z.]+)\//.test(u||'')?u:'';
const str=v=>typeof v=='string'||typeof v=='number'?String(v):'';
const clean=b=>({title:str(b.title),author:str(b.author),isbn:str(b.isbn),publisher:str(b.publisher),year:str(b.year),pages:str(b.pages),genre:str(b.genre),cover:cover(b.cover),owned:!!b.owned,status:ST[b.status]?b.status:'shelf',readings:(Array.isArray(b.readings)?b.readings:[]).map(r=>({start:isD(r?.start)?r.start:'',end:isD(r?.end)?r.end:''})),rating:Math.min(5,Math.max(0,b.rating|0)),notes:str(b.notes),added:str(b.added)||new Date().toISOString()});
const CLEAN={},cleanAny=b=>b.t?CLEAN[b.t]?.(b):clean(b);
const FULL='Pas enregistré : le stockage de cet appareil est plein ou bloqué.';
const attempt=f=>{try{f();return true}catch{toast(FULL);return false}};

// --- synchronisation : un fichier JSON dans un dépôt GitHub privé
const FILE='bibliotheque.json';let link=load('biblio-sync',null),timer,running=null,again=false;
const merge=(a,b)=>{const o={...a};for(const k in b)if(b[k]&&typeof b[k]=='object'&&(!o[k]||(b[k].at||0)>(o[k].at||0)))o[k]=b[k];return o};
const same=(a,b)=>{const k=Object.keys(a);return k.length==Object.keys(b).length&&k.every(x=>b[x]&&a[x].at==b[x].at)};
const b64=s=>{let o='';for(const c of new TextEncoder().encode(s))o+=String.fromCharCode(c);return btoa(o)};
const un64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
async function gh(l,path,opt={}){
  const r=await fetch('https://api.github.com/repos/'+l.repo+path,{cache:'no-store',...opt,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+l.token}});
  if(!r.ok)throw{status:r.status};return r.json();
}
async function exchange(l){
  for(let n=0;;n++){
    let sha,far={};
    try{const f=await gh(l,'/contents/'+FILE);sha=f.sha;const c=f.content||(f.size?(await gh(l,'/git/blobs/'+sha)).content:'');far=c?JSON.parse(un64(c)).books:{};if(!far||typeof far!='object')throw{status:'format'}}
    catch(e){if(e instanceof SyntaxError)throw{status:'format'};if(e.status!=404)throw e;await gh(l,'')}
    const m=merge(load(DB,{}),far);if(!same(m,all)||!same(m,load(DB,{})))put(m);
    if(same(m,far))return;
    try{await gh(l,'/contents/'+FILE,{method:'PUT',body:JSON.stringify({message:'Mise à jour de la bibliothèque',content:b64(JSON.stringify({version:1,books:m})),...(sha?{sha}:{})})});return}
    catch(e){if(![409,422].includes(e.status)||n>2)throw e} // un autre appareil vient d'écrire : on refusionne
  }
}
const syncWhy=e=>e?.status==401?'GitHub refuse le jeton : il est faux ou expiré.':e?.status==404?'Dépôt introuvable. Vérifiez son nom et que le jeton y donne accès.':e?.status==403?'Le jeton n’a pas le droit d’écrire. Il lui faut « Contents : Read and write ».':e?.status=='format'?'Le fichier du dépôt est illisible ; il n’a pas été modifié.':e?.name=='QuotaExceededError'?FULL:'GitHub ne répond pas. Les changements partiront à la prochaine connexion.';
function sync(){
  if(!link)return Promise.resolve();if(running){again=true;return running}
  const l=link;$('syncMsg').textContent='Synchronisation…';
  return running=exchange(l).then(()=>pullVeille(l)).then(()=>{$('syncMsg').textContent='Synchronisé à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+'.';syncBad=''},e=>{const m=syncWhy(e);$('syncMsg').textContent=m;if(e?.status&&syncBad!=m)toast('Synchronisation : '+m);syncBad=m}).finally(()=>{running=null;if(again){again=false;later()}});
}
let syncBad='';
const later=()=>{clearTimeout(timer);if(link)timer=setTimeout(sync,1500)};
const setUi=()=>{$('repo').value=link?.repo||'';$('token').value=link?.token||'';$('bUnlink').hidden=!link;$('bSync').textContent=link?'Synchroniser maintenant':'Relier et synchroniser'};
$('bSet').onclick=()=>{setUi();$('gkey').value=load('biblio-gkey','');$('saveMsg').textContent='';$('dSet').showModal()};
$('syncForm').onsubmit=async e=>{e.preventDefault();const repo=$('repo').value.trim().replace(/^https:\/\/github\.com\//,'').replace(/(\.git)?\/?$/,''),token=$('token').value.trim(),m=$('syncMsg');
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!token)return m.textContent='Indiquez le dépôt (compte/nom) et le jeton.';
  $('bSync').disabled=true;m.textContent='Vérification du dépôt…';
  try{const r=await gh({repo,token},'');if(!r.private)m.textContent='Ce dépôt est public : vos lectures seraient visibles de tous. Rendez-le privé, puis réessayez.';
    else{link={repo,token};localStorage.setItem('biblio-sync',JSON.stringify(link));setUi();await sync()}}
  catch(x){m.textContent=syncWhy(x)}$('bSync').disabled=false};
$('bUnlink').onclick=()=>{link=null;clearTimeout(timer);localStorage.removeItem('biblio-sync');setUi();$('syncMsg').textContent='Appareil dissocié. Les livres restent ici.'};
$('gkey').onchange=e=>attempt(()=>localStorage.setItem('biblio-gkey',JSON.stringify(e.target.value.trim())));
const give=(n,t,d)=>{if(window.natif)return natif.give(n,d).catch(()=>toast('Le fichier n’a pas pu être partagé.'));const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([d],{type:t}));a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)};
$('bSave').onclick=()=>give('bibliotheque-'+today()+'.json','application/json',JSON.stringify({version:1,books:all}));
$('bLoad').onclick=()=>$('file').click();
$('file').onchange=async()=>{const f=$('file').files[0];$('file').value='';if(!f)return;const m=$('saveMsg');
  let d;try{d=JSON.parse(await f.text()).books}catch{}
  if(!d||typeof d!='object'||Array.isArray(d))return m.textContent='Ce fichier n’est pas une sauvegarde de la bibliothèque.';
  const o={};let n=0;for(const k in d){const b=d[k];if(!/^[\w-]{1,40}$/.test(k)||!b||b.gone||!cleanAny(b))continue;const c=all[k];if(!c||c.gone||(b.at||0)>c.at){o[k]={...cleanAny(b),at:c?stamp(k):b.at||Date.now()};n++}}
  if(attempt(()=>put(o))){m.textContent=n?pl(n,'élément')+(n>1?' restaurés.':' restauré.'):'Tout était déjà là.';later()}};
let tt;function toast(m,l,fn){const t=$('toast');t.replaceChildren(m);if(fn){const b=document.createElement('button');b.textContent=l;b.className='bare';b.onclick=()=>{t.hidden=true;fn()};t.append(b)}t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,fn?8000:4500)}

// --- affichage
const look=b=>{const h=hash(b.id),p=PAL[h%PAL.length];return`--c:${p[0]};--k:${p[1]};`};
const spine=b=>{const h=hash(b.id),n=name(b),w=Math.min(60,Math.max(n.length>20?44:32,24+(parseInt(b.pages)||250)/22|0)),t=n.length>38?n.slice(0,37)+'…':n;
 return`<div class="slot"><button class="spine${b.owned?'':' wish'}${b.status=='reading'?' on':''}" data-id="${esc(b.id)}" style='${look(b)}--w:${w}px;--t:${150+(h>>4)%40}px;--f:${FO[(h>>9)%3]}' title="${esc(n+(b.author?' — '+b.author:''))}" aria-label="${esc([n,b.author,ST[b.status],b.owned?'':'pas dans ma bibliothèque'].filter(Boolean).join(', '))}"><b>${esc(t)}</b><i>${b.status=='read'?'✓':''}</i></button></div>`};
const last=b=>(b.readings||[]).reduce((m,r)=>[m,r.end||'',r.start||''].sort().pop(),'');
const row=(b,r)=>`<button class="row" data-id="${esc(b.id)}" style="${look(b)}"><span><b>${esc(name(b))}</b><small>${esc([b.author,b.genre].filter(Boolean).join(' · '))}</small></span><small>${r||esc(ST[b.status]+(b.owned?'':' · à trouver'))+(b.rating?'<br>'+'★'.repeat(b.rating):'')}</small></button>`;
const sur=b=>fold((b.author||'zzz').split(/,| et |&/)[0].trim().split(/\s+/).pop()+' '+b.author);
const SO={author:(a,b)=>sur(a).localeCompare(sur(b))||fold(a.title).localeCompare(fold(b.title)),title:(a,b)=>fold(name(a)).localeCompare(fold(name(b)),'fr',{numeric:true}),added:(a,b)=>b.added.localeCompare(a.added),read:(a,b)=>last(b).localeCompare(last(a)),genre:(a,b)=>fold(a.genre||'zzz').localeCompare(fold(b.genre||'zzz'))||SO.author(a,b)};

function render(){
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab==ui.tab);
  $('vShelf').hidden=ui.tab!='etagere';$('vJour').hidden=ui.tab!='journal';$('vOp').hidden=ui.tab!='opera';$('aBooks').hidden=ui.tab=='opera';$('aOp').hidden=ui.tab!='opera';
  const nw=news().length;$('tOp').textContent='Opéra'+(nw?' ('+nw+')':'');
  if(ui.tab=='opera'){$('todo').hidden=true;return opera()}
  const y=today().slice(0,4),own=books.filter(b=>b.owned).length,ry=books.flatMap(b=>b.readings).filter(r=>r.end?.startsWith(y)).length;
  $('sum').textContent=books.length?`${pl(own,'livre')} chez moi, ${pl(ry,'lecture')} ${ry>1?'terminées':'terminée'} en ${y}`:'Aucun livre pour l’instant';
  const nt=books.filter(b=>!b.title).length;
  if(!busy){$('todo').hidden=!nt;$('todoT').textContent=nt>1?`${nt} livres scannés n’ont pas encore de titre.`:'1 livre scanné n’a pas encore de titre.'}
  $('genres').innerHTML=[...new Set(books.map(b=>b.genre).filter(Boolean))].sort().map(g=>`<option value="${esc(g)}">`).join('');
  ui.tab=='journal'?journal():shelf();
}
function shelf(){
  $('sort').value=ui.sort;$('mode').textContent=ui.mode=='dos'?'En liste':'En étagère';
  $('chips').innerHTML=Object.entries(FI).map(([k,[l,f]])=>[k,l,books.filter(f).length]).filter(([k,,n])=>n||k==ui.f||k=='all').map(([k,l,n])=>`<button data-f="${k}" aria-pressed="${k==ui.f}">${l} ${n}</button>`).join('');
  const w=fold(ui.q).split(/\s+/).filter(Boolean),hit=b=>{const t=fold([b.title,b.author,b.isbn,b.genre,b.publisher,b.notes].join(' '));return w.every(x=>t.includes(x))};
  const l=books.filter(FI[ui.f][1]).filter(hit).sort(SO[ui.sort]);
  let h='';
  if(ui.f=='all'&&!w.length&&books.length){
    const cur=books.filter(b=>b.status=='reading').sort(SO.read),pal=books.filter(b=>b.status=='todo').sort(SO.added);
    h+=`<div class="duo"><section><h2>En cours</h2><div class="stand cur">${cur.map(b=>`<div class="now"><button class="cover" data-id="${esc(b.id)}" style="${look(b)}"><b>${esc(name(b).slice(0,60))}</b><span>${esc(b.author)}</span>${b.cover?`<img src="${esc(b.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}</button><button data-end="${esc(b.id)}">Je l’ai fini</button></div>`).join('')||'<p>Aucune lecture en cours. Ouvrez un livre de la pile pour le commencer.</p>'}</div></section>
    <section><h2>Pile à lire</h2><div class="stand pile">${pal.length>5?`<button class="bare" data-f="todo" style="--c:none;--k:var(--ink);--w:auto;--x:0;box-shadow:none">et ${pl(pal.length-5,'autre')}</button>`:''}${pal.slice(0,5).map(b=>{const k=hash(b.id);return`<button data-id="${esc(b.id)}" style="${look(b)}--w:${76+k%20}%;--x:${k%9-4}px">${esc(name(b))}</button>`}).join('')||'<p>La pile est vide.</p>'}</div></section></div><h2>Tous les livres</h2>`;
  }
  const more=l.length>cap?`<button data-more>Afficher la suite (${l.length-cap})</button>`:'',v=l.slice(0,cap);
  if(!books.length)h+=`<div class="shelf"><div class="empty"><h2>Les planches sont prêtes</h2><p>${matchMedia('(max-width:760px)').matches?'Scannez un premier code-barres, ou saisissez un titre.':'Saisissez un titre ou collez une liste. Pour scanner, le téléphone est plus pratique.'}</p></div></div>`;
  else if(!l.length)h+='<div class="shelf"><div class="empty"><h2>Rien sur cette planche</h2><p>Aucun livre ne correspond à cette recherche.</p></div></div>';
  else h+=ui.mode=='dos'?`<div class="shelf">${v.map(spine).join('')}</div>`:`<div class="list">${v.map(b=>row(b)).join('')}</div>`;
  $('body').innerHTML=h+more;
}
function journal(){
  const Y={};for(const b of books)for(const r of b.readings)if(isD(r.end))(Y[r.end.slice(0,4)]??=[]).push([b,r]);
  const cur=books.filter(b=>b.status=='reading'),nod=books.filter(b=>b.status=='read'&&!b.readings.some(r=>isD(r.end)));
  let h=cur.length?`<section class="year"><h2>En cours</h2><div class="list">${cur.map(b=>{const r=b.readings.find(r=>!r.end&&r.start);return row(b,r?'depuis le '+fd(r.start):'')}).join('')}</div></section>`:'';
  for(const y of Object.keys(Y).sort().reverse()){
    const l=Y[y].sort((a,b)=>b[1].end.localeCompare(a[1].end)),m=MO.map((_,i)=>l.filter(x=>+x[1].end.slice(5,7)==i+1).length),mx=Math.max(...m),pg=l.reduce((s,x)=>s+(parseInt(x[0].pages)||0),0);
    h+=`<section class="year"><h2>${y}</h2><p class="dim">${pl(l.length,'livre')}${pg?`, ${pg.toLocaleString('fr-FR')} pages`:''}</p><div class="months">${m.map(n=>`<div style="height:${n/mx*100}%">${n||''}</div>`).join('')}</div><div class="names">${MO.map(x=>`<span>${x[0].toUpperCase()}</span>`).join('')}</div><div class="list">${l.map(([b,r])=>row(b,r.start?`${fd(r.start)}<br>au ${fd(r.end)}`:fd(r.end))).join('')}</div></section>`;
  }
  if(nod.length)h+=`<section class="year"><h2>Lus, sans date</h2><div class="list">${nod.map(b=>row(b)).join('')}</div></section>`;
  $('vJour').innerHTML='<div style="height:22px"></div>'+(h||'<div class="shelf"><div class="empty"><h2>Le journal est vierge</h2><p>Chaque lecture datée apparaîtra ici, mois par mois.</p></div></div>');
}

// --- fiche
const F=['isbn','title','author','publisher','year','pages','genre','notes'];
function open(b){
  draft=structuredClone(b);draft.readings??=[];
  $('fT').textContent=b.id?'Fiche du livre':'Ajouter un livre';$('bDel').hidden=!b.id;
  for(const k of F)$(k).value=draft[k]||'';$('owned').checked=draft.owned!==false;
  $('lookMsg').textContent=$('fErr').textContent='';$('bLook').disabled=false;
  parts();if(!$('dForm').open)$('dForm').showModal();$('dForm').scrollTop=0;
}
function parts(){
  $('status').innerHTML=Object.entries(ST).map(([k,l])=>`<button type="button" data-s="${k}" aria-pressed="${k==draft.status}">${l}</button>`).join('');
  $('reads').innerHTML=draft.readings.map((r,i)=>`<div class="read"><label>Début<input type="date" id="rs${i}" data-r="${i}" data-k="start" value="${esc(r.start)}"></label><label>Fin<input type="date" id="re${i}" data-r="${i}" data-k="end" value="${esc(r.end)}"></label><button type="button" data-x="${i}" aria-label="Retirer cette lecture">Retirer</button></div>`).join('');
  $('stars').innerHTML=[1,2,3,4,5].map(n=>`<button type="button" data-n="${n}" aria-label="${n} sur 5" aria-pressed="${n==draft.rating}">${n<=(draft.rating||0)?'★':'☆'}</button>`).join('');
}
const pull=()=>{for(const k of F)draft[k]=$(k).value.trim();draft.owned=$('owned').checked;return draft};
$('status').onclick=e=>{const s=e.target.dataset.s;if(!s)return;
  const o=draft.readings.findLast(r=>!r.end);
  if(s=='reading'&&!o)draft.readings.push({start:today(),end:''});
  if(s=='read'&&draft.status=='reading'&&o)o.end=today();
  draft.status=s;parts()};
$('stars').onclick=e=>{const n=+e.target.dataset.n;if(n){draft.rating=draft.rating==n?0:n;parts()}};
$('reads').oninput=e=>{const d=e.target.dataset;if(d.k)draft.readings[d.r][d.k]=e.target.value};
$('reads').onclick=e=>{const x=e.target.dataset.x;if(x!=null){draft.readings.splice(x,1);parts()}};
$('bRead').onclick=()=>{draft.readings.push({start:'',end:''});parts()};
$('form').onsubmit=e=>{e.preventDefault();const b=pull(),er=m=>{$('fErr').textContent=m};er('');
  if(b.isbn){const i=toIsbn(b.isbn);if(!i)return er('Cet ISBN n’est pas valide.');b.isbn=i}
  if(!b.title&&!b.isbn)return er('Il faut un titre ou un ISBN.');
  b.readings=b.readings.filter(r=>r.start||r.end);
  if(b.readings.some(r=>r.start&&r.end&&r.end<r.start))return er('Une lecture finit avant de commencer.');
  const twin=!b.id&&books.find(x=>b.isbn&&x.isbn==b.isbn);
  if(twin&&!b.twice){b.twice=1;return er('Déjà dans la bibliothèque. Enregistrer encore pour un second exemplaire.')}
  try{save(b)}catch{return er(FULL)}draft=null;$('dForm').close();toast('Rangé sur l’étagère.')};
$('bDel').onclick=()=>{const b=books.find(x=>x.id==draft.id)||draft;$('dForm').close();if(attempt(()=>drop(b.id)))toast('« '+name(b).slice(0,40)+' » supprimé.','Annuler',()=>attempt(()=>save(b)))};

// --- recherche : Open Library, complété par Google Livres
const KEYS=['title','author','publisher','year','pages','genre','isbn','cover'];
const yr=s=>(String(s||'').match(/\b(1[4-9]|20)\d\d\b/)||[''])[0];
async function json(u){const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(u,{signal:c.signal,referrerPolicy:'no-referrer'});if(!r.ok)throw{status:r.status};return await r.json()}finally{clearTimeout(t)}}
async function openLib(b){
  if(b.isbn){const d=(await json('https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=ISBN:'+b.isbn))['ISBN:'+b.isbn];
    return d&&{title:[d.title,d.subtitle].filter(Boolean).join(' : '),author:(d.authors||[]).map(a=>a.name).join(', '),publisher:d.publishers?.[0]?.name,year:yr(d.publish_date),pages:d.number_of_pages,cover:d.cover?.medium,isbn:b.isbn}}
  const d=(await json('https://openlibrary.org/search.json?limit=1&fields=title,author_name,cover_i&'+new URLSearchParams({title:b.title,...(b.author?{author:b.author}:{})}))).docs?.[0];
  return d&&{title:d.title,author:(d.author_name||[]).slice(0,3).join(', '),cover:d.cover_i?`https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`:''};
}
async function google(b){
  const k=load('biblio-gkey',''),q=b.isbn?'isbn:'+b.isbn:'intitle:'+b.title+(b.author?' inauthor:'+b.author:'');
  const v=(await json('https://www.googleapis.com/books/v1/volumes?'+new URLSearchParams({q,maxResults:1,country:'FR',...(k?{key:k}:{})}))).items?.[0]?.volumeInfo;
  if(!v)return;const o={title:[v.title,v.subtitle].filter(Boolean).join(' : '),author:(v.authors||[]).join(', '),cover:(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:')};
  return b.isbn?{...o,publisher:v.publisher,year:yr(v.publishedDate),pages:v.pageCount,genre:v.categories?.[0],isbn:b.isbn}:o;
}
async function find(b){ // null : introuvable. Rejette si aucune source n'a répondu correctement.
  const out={};let bad=0;
  for(const f of [openLib,google]){
    if(['title','author','cover'].every(k=>out[k])&&(!b.isbn||out.publisher&&out.pages))break;
    try{const r=await f(b);if(r)for(const k of KEYS)if(!out[k]&&str(r[k]))out[k]=str(r[k]).trim().slice(0,300)}catch{bad++}
  }
  if(!out.title){if(bad)throw{bad};return null}
  out.cover=cover(out.cover);return out;
}
const why=()=>navigator.onLine===false?'Pas de connexion. Le livre peut être enregistré maintenant et complété plus tard.':'Livre non trouvé : un des catalogues n’a pas répondu. Réessayez plus tard, ou complétez à la main.';
$('bLook').onclick=async()=>{const d=pull(),m=$('lookMsg'),i=toIsbn(d.isbn);
  if(d.isbn&&!i)return m.textContent='Cet ISBN n’est pas valide : vérifiez les chiffres.';
  if(!i&&!d.title)return m.textContent='Indiquez un ISBN ou un titre.';
  $('bLook').disabled=true;m.textContent='Recherche du livre…';
  try{const r=await find({title:d.title,author:d.author,isbn:i});if(draft!==d)return;
    if(!r)m.textContent='Livre absent des catalogues. Complétez la fiche à la main.';
    else{for(const k of KEYS)if(r[k])k=='cover'?d.cover=r.cover:$(k).value.trim()||($(k).value=r[k]);m.textContent='Fiche remplie. Vérifiez-la avant d’enregistrer.'}
  }catch{if(draft===d)m.textContent=why()}finally{if(draft===d||!draft)$('bLook').disabled=false}};
$('bIdent').onclick=async()=>{
  const l=books.filter(b=>!b.title&&b.isbn);if(busy||!l.length)return;busy=true;$('bIdent').disabled=true;let ok=0,bad=0,miss=0;
  for(let i=0;i<l.length&&bad<3;i++){$('todoT').textContent=`Recherche des titres… ${i+1} sur ${l.length}`;
    try{const r=await find(l[i]),c=books.find(x=>x.id==l[i].id);bad=0;if(r&&c&&!c.title){const u={...c};for(const k of KEYS)if(r[k]&&!c[k])u[k]=r[k];if(!attempt(()=>save(u)))break;ok++}}catch{bad++;miss++}
    await new Promise(r=>setTimeout(r,350))}
  busy=false;$('bIdent').disabled=false;render();toast(ok==l.length?pl(ok,'titre')+(ok>1?' trouvés.':' trouvé.'):`${pl(ok,'titre')} sur ${l.length}. ${miss?'Un catalogue n’a pas répondu, réessayez plus tard.':'Ouvrez les autres fiches pour les compléter.'}`)};

// --- scan
let lib;const zx=()=>lib??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='lib/zxing.min.js';s.onload=()=>ok(window.ZXing);s.onerror=()=>{lib=null;no({name:'lib'})};document.head.append(s)});
function decode(Z,cv,hard){
  const h=new Map([[Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13]]]);if(hard)h.set(Z.DecodeHintType.TRY_HARDER,true);
  const r=new Z.MultiFormatReader();r.setHints(h);
  try{return toIsbn(r.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText())}catch{return''}
}
const paint=(src,w,h,sx,sy,sw,sh)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d',{willReadFrequently:true}).drawImage(src,sx,sy,sw,sh,0,0,w,h);return c};
function gotList(){
  $('got').innerHTML=scanned.map(i=>`<li>${i}${books.some(b=>b.isbn==i)?' — déjà dans la bibliothèque':''}</li>`).join('');
  const n=scanned.filter(i=>!books.some(b=>b.isbn==i)).length;$('bDone').hidden=!scanned.length;$('bDone').textContent=n>1?`Ranger ces ${n} livres`:n?'Continuer avec ce livre':'Ouvrir la fiche';
}
function hit(i){if(scanned.includes(i))return;scanned.push(i);navigator.vibrate?.(60);$('scanMsg').textContent=stream?'Lu. Passez au livre suivant, ou terminez.':'Code-barres lu.';gotList()}
const stop=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('cam').hidden=true;$('bCam').hidden=false};
$('bScan').onclick=()=>{scanned=[];gotList();$('scanMsg').textContent='Visez le code-barres au dos du livre. Plusieurs livres peuvent être scannés à la suite.';$('dScan').showModal()};
$('bCam').onclick=async()=>{const m=$('scanMsg');m.textContent='Ouverture de la caméra…';
  try{const Z=await zx();const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1080}}});
    if(!$('dScan').open)return s.getTracks().forEach(t=>t.stop());
    stream=s;const v=$('video');v.srcObject=s;$('cam').hidden=false;$('bCam').hidden=true;await v.play();m.textContent='Caméra active. Placez le code-barres dans le cadre.';
    const tick=()=>{if(stream!==s)return;const W=v.videoWidth,H=v.videoHeight;
      if(W){const sh=H*.6,k=Math.min(1,1100/W),i=decode(Z,paint(v,W*k|0,sh*k|0,0,H*.2,W,sh));if(i)hit(i)}setTimeout(tick,120)};tick();
  }catch(e){stop();m.textContent=e?.name=='lib'?'Le lecteur de code-barres n’a pas pu se charger.':e?.name=='NotFoundError'?'Aucune caméra trouvée. Utilisez une photo, ou tapez l’ISBN.':'La caméra est bloquée. Autorisez-la dans les réglages du navigateur, ou prenez le code-barres en photo.'}};
$('bPhoto').onclick=()=>$('photo').click();
$('photo').onchange=async()=>{const f=$('photo').files[0],m=$('scanMsg');$('photo').value='';if(!f)return;m.textContent='Lecture de la photo…';
  try{const Z=await zx(),u=URL.createObjectURL(f),im=new Image();im.src=u;await im.decode();let i='';
    for(const s of [1000,1600,700,2400]){const k=Math.min(1,s/Math.max(im.width,im.height));i=decode(Z,paint(im,im.width*k|0,im.height*k|0,0,0,im.width,im.height),true);if(i)break}
    URL.revokeObjectURL(u);i?(hit(i),m.textContent='Code-barres lu. Prenez-en un autre, ou terminez.'):m.textContent='Aucun code ISBN lisible sur cette photo. Rapprochez-vous, bien à plat, sans reflet.';
  }catch(e){m.textContent=e?.name=='lib'?'Le lecteur de code-barres n’a pas pu se charger.':'Cette photo ne peut pas être lue.'}};
$('bDone').onclick=async()=>{const n=scanned.filter(i=>!books.some(b=>b.isbn==i));
  if(!n.length){const b=books.find(b=>b.isbn==scanned.at(-1));$('dScan').close();return open(b)}
  if(n.length==1){$('dScan').close();open({isbn:n[0],owned:true,status:'shelf'});$('bLook').click();return}
  $('bDone').disabled=true;try{for(const i of n)save({isbn:i,owned:true,status:'shelf'});$('dScan').close();$('bIdent').click()}catch(e){$('scanMsg').textContent='Tous les livres n’ont pas été enregistrés. Réessayez.'}$('bDone').disabled=false;gotList()};
$('dScan').addEventListener('close',stop);

// --- liste
$('lStatus').innerHTML=Object.entries(ST).filter(([k])=>k!='reading').map(([k,l])=>`<option value="${k}">${l}</option>`).join('');
$('bList').onclick=()=>{$('lMsg').textContent='';$('dList').showModal()};
$('listForm').onsubmit=async e=>{e.preventDefault();const L=$('lines').value.split('\n').map(s=>s.trim()).filter(Boolean);if(!L.length)return $('lMsg').textContent='La liste est vide.';
  $('lGo').disabled=true;let n=0,dup=0;const seen=new Set(books.flatMap(b=>[b.isbn,fold(b.title+'|'+b.author)]));
  try{while(L.length){const s=L[0],i=toIsbn(s),[t,...a]=s.split(/\s*[;\t]\s*/),b=i&&/^[\d\sxX-]+$/.test(s)?{isbn:i}:{title:t,author:a[0]||''},k=b.isbn||fold(b.title+'|'+b.author);
      if(seen.has(k))dup++;else{save({...b,owned:$('lOwned').checked,status:$('lStatus').value});seen.add(k);n++}
      L.shift();$('lines').value=L.join('\n');$('lMsg').textContent=`${n} ajoutés…`}
    $('dList').close();toast(pl(n,'livre')+(n>1?' ajoutés':' ajouté')+(dup?`, ${pl(dup,'doublon')} ${dup>1?'ignorés':'ignoré'}.`:'.'));
  }catch{$('lMsg').textContent=`${n} ajoutés. Le reste, encore dans le cadre, n’a pas été enregistré.`}$('lGo').disabled=false};

// --- navigation
$('bAdd').onclick=()=>open({owned:true,status:'shelf'});
$('q').oninput=e=>{ui.q=e.target.value;cap=300;render()};
$('sort').onchange=e=>{ui.sort=e.target.value;keep();render()};
$('mode').onclick=()=>{ui.mode=ui.mode=='dos'?'liste':'dos';keep();render()};
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
  if('close' in d)t.closest('dialog').close();
  if(d.tab)location.hash=d.tab;
  if(d.f){ui.f=d.f;cap=300;keep();render();scrollTo(0,0)}
  if('more' in d){cap+=300;render()}
  if(d.id){const b=books.find(b=>b.id==d.id);if(b)open(b)}
  if(d.end){const b=structuredClone(books.find(b=>b.id==d.end)),old=structuredClone(b),r=b.readings.findLast(r=>!r.end);r?r.end=today():b.readings.push({start:'',end:today()});b.status='read';if(attempt(()=>save(b)))toast('Lecture terminée aujourd’hui.','Annuler',()=>attempt(()=>save(old)))}
  if(t.id=='bCsv'){const c=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"',rows=[['Titre','Auteur','ISBN','Éditeur','Année','Pages','Genre','Possédé','Statut','Lectures','Note','Commentaire'],...books.map(b=>[b.title,b.author,b.isbn,b.publisher,b.year,b.pages,b.genre,b.owned?'oui':'non',ST[b.status],b.readings.map(r=>(r.start||'?')+' > '+(r.end||'en cours')).join(' | '),b.rating||'',b.notes])];
    give('ma-bibliotheque.csv','text/csv','\ufeff'+rows.map(r=>r.map(c).join(';')).join('\r\n'))}
});
$('dForm').addEventListener('close',()=>{draft=null});
const route=()=>{ui.tab={'#journal':'journal','#opera':'opera'}[location.hash]||'etagere';render()};addEventListener('hashchange',route);

function boot(){
refresh();route();sync();
addEventListener('storage',e=>{if(e.key==DB||e.key=='biblio-veille'){all=load(DB,{});refresh();render()}if(e.key=='biblio-sync')link=load('biblio-sync',null)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();else if(link&&timer){clearTimeout(timer);sync()}});addEventListener('online',sync);
document.addEventListener('error',e=>{if(e.target.matches?.('.cover img'))e.target.remove()},true);
navigator.storage?.persist?.().catch(()=>{});
if(!window.natif&&location.protocol.startsWith('http'))navigator.serviceWorker?.register('sw.js').catch(()=>{});
}
