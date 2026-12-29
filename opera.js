'use strict';
// Onglet Opéra. Partage le stockage d'app.js : t='o' soirée, 'w' œuvre, 'a' artiste suivi, 'p' page de salle surveillée, 'v' alerte vue.
const TEAM={conductor:'Direction musicale',director:'Mise en scène',sets:'Décors',costumes:'Costumes',lights:'Lumières',choreo:'Chorégraphie',orchestra:'Orchestre',choir:'Chœur'};
const WF={title:'Titre',composer:'Compositeur',librettist:'Livret',language:'Langue',premiere:'Création',story:'Histoire',src:''};
const SF=['date','time','venue','city','seat','price','company','notes'];
const VENUES=[['Opéra de Paris','https://www.operadeparis.fr/'],['Opéra-Comique','https://www.opera-comique.com/'],['Théâtre des Champs-Élysées','https://www.theatrechampselysees.fr/'],['Opéra de Lyon','https://www.opera-lyon.com/'],['Festival d’Aix','https://festival-aix.com/'],['Opéra national du Rhin','https://www.operanationaldurhin.eu/']];
const web=u=>{try{const x=new URL(str(u));return /^https?:$/.test(x.protocol)?x.href:''}catch{return''}};
const pick=(b,k)=>Object.fromEntries(k.map(x=>[x,str(b[x])]));
CLEAN.o=b=>({t:'o',work:str(b.work),...pick(b,SF),date:isD(b.date)?b.date:'',...pick(b,Object.keys(TEAM)),rating:Math.min(5,Math.max(0,b.rating|0)),cast:(Array.isArray(b.cast)?b.cast:[]).map(c=>({...pick(c||{},['role','voice','artist','note']),sub:!!c?.sub})),added:str(b.added)||new Date().toISOString()});
CLEAN.w=b=>({t:'w',...pick(b,Object.keys(WF)),src:web(b.src)});
CLEAN.a=b=>({t:'a',name:str(b.name),url:web(b.url),notes:str(b.notes)});
CLEAN.p=b=>({t:'p',name:str(b.name),url:web(b.url)});
CLEAN.v=()=>({t:'v'});
const of=t=>Object.entries(all).filter(([,b])=>!b.gone&&b.t==t).map(([id,b])=>({...CLEAN[t](b),id}));
const putT=(t,b)=>{const id=b.id||newId();put({[id]:{...CLEAN[t](b),at:stamp(id)}});later();return id};
const key=n=>fold(n).replace(/[^a-z0-9]+/g,' ').trim();
const aid=n=>'a-'+key(n).replace(/ /g,'-').slice(0,24)+'-'+hash(key(n)).toString(36);
const folks=s=>str(s).split(/\s*(?:,|;|\/|&|\bet\b)\s*/).filter(Boolean);
let osub='soirees',show=null,wk=null,oq='',progId='',artName='';

const works=()=>Object.fromEntries(of('w').map(w=>[w.id,w]));
const ttl=(o,W)=>W[o.work]?.title||'Sans titre';
function artists(){
  const m=new Map(),W=works(),add=(n,o,as)=>{n=n.trim();const k=key(n);if(!k)return;if(!m.has(k))m.set(k,{name:n,seen:[]});m.get(k).seen.push({o,as,title:ttl(o,W)})};
  for(const o of of('o')){for(const c of o.cast)add(c.artist,o,c.role||'Rôle non précisé');for(const k of ['conductor','director','choreo'])for(const n of folks(o[k]))add(n,o,TEAM[k])}
  for(const a of of('a')){const k=key(a.name);if(!m.has(k))m.set(k,{name:a.name,seen:[]});m.get(k).fav=a}
  return m;
}
const veille=()=>{const v=load('biblio-veille',{});return{alerts:Array.isArray(v?.alerts)?v.alerts:[],pages:v?.pages||{},at:str(v?.at)}};
const news=()=>veille().alerts.filter(a=>a&&!all['v-'+a.id]&&(!isD(a.date)||a.date>=today()));

// --- vue
const past=o=>!o.date||o.date<today();
function ticket(o,W){
  const d=o.date,fav=artists.favs,names=o.cast.filter(c=>c.artist).slice(0,3).map(c=>(fav.has(key(c.artist))?'♥ ':'')+c.artist);
  return`<button class="tick" data-o="${esc(o.id)}" style="${look({id:o.work})}"><span class="stub"><b>${d?+d.slice(8):'?'}</b>${d?MO[d.slice(5,7)-1]+'<br>'+d.slice(0,4):'date'}</span><span class="tx"><b>${esc(ttl(o,W))}</b><span>${esc([W[o.work]?.composer,[o.venue,o.city].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</span>${o.director?`<span>Mise en scène ${esc(o.director)}</span>`:''}${names.length?`<span>${esc(names.join(', '))}${o.cast.length>3?'…':''}</span>`:''}${o.rating?`<span>${'★'.repeat(o.rating)}</span>`:''}</span></button>`;
}
function opera(){
  const W=works(),O=of('o').sort((a,b)=>b.date.localeCompare(a.date)),N=news(),up=O.filter(o=>!past(o)).reverse(),seen=O.filter(past);
  artists.favs=new Set(of('a').map(a=>key(a.name)));
  $('sum').textContent=O.length?`${pl(seen.length,'soirée')}, ${up.length} à venir`:'Aucune soirée pour l’instant';
  const SUB={soirees:'Soirées',oeuvres:'Œuvres',artistes:'Artistes',alertes:'Alertes'+(N.length?' '+N.length:'')};
  $('osub').innerHTML=Object.entries(SUB).map(([k,l])=>`<button data-sub="${k}" aria-pressed="${k==osub}">${l}</button>`).join('');
  $('oq').hidden=osub=='alertes';
  const q=key(oq).split(' ').filter(Boolean),hit=s=>{const t=key(s);return q.every(x=>t.includes(x))};
  const text=o=>[ttl(o,W),W[o.work]?.composer,o.venue,o.city,o.date,...Object.keys(TEAM).map(k=>o[k]),...o.cast.flatMap(c=>[c.role,c.artist])].join(' ');
  let h='';
  if(osub=='soirees'){
    if(N.length)h+=`<div class="note"><p>${N.length>1?N.length+' nouvelles dates':'Une nouvelle date'} en France pour vos artistes.</p><button class="go" data-sub="alertes">Voir</button></div>`;
    const u=up.filter(o=>hit(text(o))),s=seen.filter(o=>hit(text(o)));
    if(u.length)h+=`<h2>À venir</h2><div class="ticks">${u.map(o=>ticket(o,W)).join('')}</div>`;
    const Y={};for(const o of s)(Y[o.date.slice(0,4)||'Sans date']??=[]).push(o);
    for(const y of Object.keys(Y).sort().reverse())h+=`<h2>${y}</h2><div class="ticks">${Y[y].map(o=>ticket(o,W)).join('')}</div>`;
    if(!u.length&&!s.length)h+=O.length?'<p class="blank">Aucune soirée ne correspond.</p>':'<div class="house"><h2>Le rideau est encore fermé</h2><p>Ajoutez une soirée passée ou un billet déjà pris.</p></div>';
  }
  if(osub=='oeuvres'){
    const l=Object.values(W).filter(w=>hit(w.title+' '+w.composer)).map(w=>[w,O.filter(o=>o.work==w.id)]).filter(x=>x[1].length).sort((a,b)=>fold(a[0].title).localeCompare(fold(b[0].title)));
    h=l.map(([w,o])=>`<section class="work"><h2>${esc(w.title)}</h2><p class="dim">${esc(w.composer)}</p><div class="list">${o.map(x=>`<button class="row" data-o="${esc(x.id)}" style="${look({id:w.id})}"><span><b>${esc([x.venue,x.city].filter(Boolean).join(', ')||'Lieu non précisé')}</b><small>${esc(x.director?'Mise en scène '+x.director:'')}</small></span><small>${fd(x.date)||'sans date'}${x.rating?'<br>'+'★'.repeat(x.rating):''}</small></button>`).join('')}</div></section>`).join('')||'<p class="blank">Aucune œuvre à montrer.</p>';
  }
  if(osub=='artistes'){
    const l=[...artists().values()].filter(a=>hit(a.name)).sort((a,b)=>!!b.fav-!!a.fav||b.seen.length-a.seen.length||fold(a.name).localeCompare(fold(b.name)));
    const r=a=>`<button class="row" data-a="${esc(a.name)}" style="${look({id:key(a.name)})}"><span><b>${esc(a.name)}</b><small>${esc([...new Set(a.seen.map(s=>s.as))].slice(0,3).join(', '))}</small></span><small>${new Set(a.seen.map(s=>s.o.id)).size||'Jamais'}${a.seen.length?' fois':' vu'}</small></button>`;
    const f=l.filter(a=>a.fav),x=l.filter(a=>!a.fav);
    h='<button id="bFav" class="go">Suivre un artiste</button>'+(f.length?`<h2 class="gap">Mes artistes adorés</h2><div class="list">${f.map(r).join('')}</div>`:'')+(x.length?`<h2 class="gap">Vus sur scène</h2><div class="list">${x.map(r).join('')}</div>`:'')+(l.length?'':'<p class="blank">Aucun artiste à montrer.</p>');
  }
  if(osub=='alertes'){
    const v=veille(),fav=of('a').sort((a,b)=>fold(a.name).localeCompare(fold(b.name))),P=of('p'),st=u=>{const s=v.pages[u];return!s?'Pas encore lue':s.error?'Problème : '+esc(s.error):'Lue le '+fd(str(s.at).slice(0,10))+(s.note?' · '+esc(s.note):'')};
    h=`<h2>Dates en France</h2>${N.map(a=>`<div class="alert"><div><b>${esc(a.artist)}</b><p>${esc(a.text)}</p><small class="dim">${esc(a.from)}, repéré le ${fd(str(a.at).slice(0,10))}</small></div><div class="line">${web(a.url)?`<a href="${esc(web(a.url))}" target="_blank" rel="noopener noreferrer">Vérifier la date</a>`:''}<button data-vu="${esc(a.id)}">C’est noté</button></div></div>`).join('')||'<p class="blank">Rien de nouveau.</p>'}
    <h2 class="gap">Ce qui est surveillé</h2><p class="dim">${!link?'La surveillance passe par votre dépôt GitHub privé : reliez-le d’abord dans Réglages, puis suivez le LISEZMOI.':v.at?'Dernier passage du robot : '+fd(v.at.slice(0,10))+'.':'Le robot n’est pas encore passé. Le LISEZMOI explique comment l’installer.'}</p>
    <div class="list">${fav.map(a=>`<button class="row" data-a="${esc(a.name)}" style="${look({id:key(a.name)})}"><span><b>${esc(a.name)}</b><small>${a.url?st(a.url):'Cherché sur les sites des salles. Ajoutez l’adresse de son agenda pour mieux le suivre.'}</small></span><small>Artiste</small></button>`).join('')}${P.map(p=>`<div class="row" style="${look(p)}"><span><b>${esc(p.name)}</b><small>${st(p.url)}</small></span><button data-unp="${esc(p.id)}">Retirer</button></div>`).join('')}</div>
    ${fav.length?'':'<button class="go" id="bFav">Suivre un artiste</button>'}
    <h2 class="gap">Ajouter une salle ou un festival</h2><div class="chips wrap">${VENUES.filter(x=>!P.some(p=>p.url==x[1])).map(x=>`<button data-ven="${esc(x[1])}">${esc(x[0])}</button>`).join('')}</div>
    <form id="venForm" class="line"><label>Autre site, page de la saison<input id="venUrl" type="url" placeholder="https://…"></label><button>Ajouter</button></form>`;
  }
  $('obody').innerHTML=h;
}

// --- programme (lecture)
function prog(id){
  const o=of('o').find(x=>x.id==id);if(!o)return;progId=id;const w=works()[o.work]||{},A=artists();
  const who=n=>folks(n).map(x=>`<button type="button" class="nm" data-a="${esc(x)}">${A.get(key(x))?.fav?'♥ ':''}${esc(x)}</button>`).join(', ');
  const team=Object.entries(TEAM).filter(([k])=>o[k]);
  $('prog').innerHTML=`<h2 id="pT">${esc(w.title||'Sans titre')}</h2><p>${esc(w.composer||'')}</p>
  <p class="dim">${esc([fd(o.date),o.time,[o.venue,o.city].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</p>
  ${o.rating?`<p>${'★'.repeat(o.rating)}${'☆'.repeat(5-o.rating)}</p>`:''}${o.notes?`<p class="pre">${esc(o.notes)}</p>`:''}
  <h3>Distribution</h3>${o.cast.length?`<div class="castv">${o.cast.map(c=>`<div><span>${esc(c.role||'—')}${c.voice?`<small class="dim"> ${esc(c.voice)}</small>`:''}</span><span>${c.artist?who(c.artist):'—'}${c.sub?' <small>(remplacement)</small>':''}${c.note?`<small class="pre dim">${esc(c.note)}</small>`:''}</span></div>`).join('')}</div>`:'<p class="dim">Pas encore renseignée.</p>'}
  ${team.length?`<h3>Production</h3><div class="castv">${team.map(([k,l])=>`<div><span>${l}</span><span>${['orchestra','choir'].includes(k)?esc(o[k]):who(o[k])}</span></div>`).join('')}</div>`:''}
  ${w.story?`<h3>Histoire</h3><p class="pre">${esc(w.story)}</p>`:''}${w.src?`<p class="dim">D’après <a href="${esc(w.src)}" target="_blank" rel="noopener noreferrer">Wikipédia</a>, licence CC BY-SA</p>`:''}
  ${w.librettist||w.language||w.premiere?`<p class="dim">${esc([w.librettist&&'Livret de '+w.librettist,w.language&&'Langue : '+w.language,w.premiere&&'Création : '+w.premiere].filter(Boolean).join(' · '))}</p>`:''}
  ${o.seat||o.price||o.company?`<p class="dim">${esc([o.seat&&'Place '+o.seat,o.price&&'Prix '+o.price,o.company&&'Avec '+o.company].filter(Boolean).join(' · '))}</p>`:''}`;
  if(!$('dProg').open)$('dProg').showModal();$('dProg').scrollTop=0;
}

// --- saisie d'une soirée
const WK=['title','composer','librettist','language','premiere','story'];
function editShow(o){
  show=structuredClone(o);show.cast??=[];wk=works()[show.work]||{};
  $('oT').textContent=o.id?'Modifier la soirée':'Ajouter une soirée';$('oDel').hidden=!o.id;
  for(const k of WK)$('w_'+k).value=wk[k]||'';for(const k of [...SF,...Object.keys(TEAM)])$('o_'+k).value=show[k]||'';
  $('oErr').textContent=$('wMsg').textContent=$('cMsg').textContent=$('cPaste').value='';$('cBox').open=false;
  $('wList').innerHTML=Object.values(works()).map(w=>`<option value="${esc(w.title)}">${esc(w.composer)}</option>`).join('');
  $('aList').innerHTML=[...artists().values()].map(a=>`<option value="${esc(a.name)}">`).join('');
  castRows();oStars();if(!$('dShow').open)$('dShow').showModal();$('dShow').scrollTop=0;
}
const castRows=()=>{$('cast').innerHTML=show.cast.map((c,i)=>`<div class="cr"><label>Rôle<input data-c="${i}" data-k="role" value="${esc(c.role)}"></label><label>Artiste<input data-c="${i}" data-k="artist" list="aList" value="${esc(c.artist)}"></label><label>Voix<input data-c="${i}" data-k="voice" list="voices" value="${esc(c.voice)}"></label><label>Mon avis<input data-c="${i}" data-k="note" value="${esc(c.note)}"></label><label class="check"><input type="checkbox" data-c="${i}" data-k="sub"${c.sub?' checked':''}>Remplacement</label><button type="button" data-cx="${i}">Retirer</button></div>`).join('')};
const oStars=()=>{$('oStars').innerHTML=[1,2,3,4,5].map(n=>`<button type="button" data-n="${n}" aria-label="${n} sur 5" aria-pressed="${n==show.rating}">${n<=(show.rating||0)?'★':'☆'}</button>`).join('')};
$('cast').oninput=e=>{const d=e.target.dataset;if(d.k)show.cast[d.c][d.k]=d.k=='sub'?e.target.checked:e.target.value};
$('cast').onclick=e=>{const x=e.target.dataset.cx;if(x!=null){show.cast.splice(x,1);castRows()}};
$('cAdd').onclick=()=>{show.cast.push({role:'',artist:'',voice:'',note:'',sub:false});castRows();$('cast').lastElementChild.querySelector('input').focus()};
$('oStars').onclick=e=>{const n=+e.target.dataset.n;if(n){show.rating=show.rating==n?0:n;oStars()}};
$('w_title').onchange=()=>{const t=key($('w_title').value),w=Object.values(works()).find(w=>key(w.title)==t);if(w&&w.id!=show.work&&!$('w_story').value){for(const k of WK)if(!$('w_'+k).value||k=='title')$('w_'+k).value=w[k];wk=w;$('wMsg').textContent='Œuvre déjà connue : ses informations sont reprises.'}};

// Distribution collée : « Rôle : Artiste », tabulation, tirets, points de suite, ou une ligne sur deux.
const LAB=[[/^(direction musicale|direction d.orchestre|chef d.orchestre|direction|conductor|musical direction)$/,'conductor'],[/^(mise en scene|metteuse? en scene|director|stage director|production|staging)$/,'director'],[/^(decors?|scenographie|set design(er)?|sets?)$/,'sets'],[/^(costumes?|costume design(er)?)$/,'costumes'],[/^(lumieres?|eclairages?|lighting( design(er)?)?|lights?)$/,'lights'],[/^(choregraphie|choreography|choreographer)$/,'choreo'],[/^(orchestre|orchestra)$/,'orchestra'],[/^(choeurs?|chorus|choir)$/,'choir']];
const lab=s=>{const k=key(s.replace(/œ/g,'oe'));return LAB.find(([r])=>r.test(k))?.[1]};
const VO=/\s*[(,]\s*((?:mezzo[- ]?)?soprano|mezzo|alto|contralto|contre-?ténor|countertenor|ténor|tenor|baryton(?:[- ]basse)?|baritone|bass[- ]?baritone|basse|bass)\s*\)?\s*$/i;
function parseCast(txt){
  const L=txt.replace(/\u00a0/g,' ').split('\n').map(s=>s.replace(/^[•*·\s]+/,'').trimEnd()).filter(s=>s.trim()),pairs=[],lone=[];
  for(const s of L){const m=s.match(/^\s*(.+?)\s*(?:\t+|\s*(?:\.{3,}|…+)\s*|\s+[–—-]\s+|\s*:\s*|\s*;\s*|\s+\|\s+|\s{3,})(.+)$/);if(m){pairs.push([m[1].trim(),m[2].trim()])}else lone.push(s.trim().replace(/\s*:$/,''))}
  if(lone.length>1&&lone.length%2==0&&!pairs.length)for(let i=0;i<lone.length;i+=2)pairs.push([lone[i],lone[i+1]]);
  else if(pairs.length||lone.length)pairs.skipped=lone;
  const team={},cast=[];
  for(let[a,b]of pairs){const la=lab(a),lb=lab(b);if(la){team[la]=team[la]?team[la]+', '+b:b;continue}if(lb){team[lb]=team[lb]?team[lb]+', '+a:a;continue}
    let voice='';const f=s=>s.replace(VO,(m,v)=>{voice=v.toLowerCase();return''}).trim();cast.push({role:f(a),artist:f(b),voice,note:'',sub:false})}
  return{team,cast,skipped:pairs.skipped||[]};
}
$('cGo').onclick=()=>{const r=parseCast($('cPaste').value);if(!r.cast.length&&!Object.keys(r.team).length)return $('cMsg').textContent='Rien de reconnu. Essayez « Rôle : Artiste », une ligne par rôle.';
  show.cast.push(...r.cast);for(const k in r.team)if(!$('o_'+k).value)$('o_'+k).value=r.team[k];castRows();$('cPaste').value=r.skipped.join('\n');
  $('cMsg').textContent=`${pl(r.cast.length,'rôle')} ${r.cast.length>1?'ajoutés':'ajouté'}. Vérifiez-les ci-dessous.`+(r.skipped.length?' Les lignes non reconnues sont restées dans le cadre.':'')};
$('cSwap').onclick=()=>{for(const c of show.cast)[c.role,c.artist]=[c.artist,c.role];castRows()};

// Wikipédia (histoire) et Wikidata (compositeur, livret, création)
async function wiki(title,composer){
  const q=(await json('https://fr.wikipedia.org/w/api.php?'+new URLSearchParams({action:'query',generator:'search',gsrsearch:`${title} ${composer} opéra`,gsrlimit:1,prop:'extracts|pageprops|info',explaintext:1,inprop:'url',format:'json',formatversion:2,origin:'*'}))).query?.pages?.[0];
  if(!q)return null;
  const out={page:q.title,src:q.fullurl,story:''},x=str(q.extract),re=/^(==+)\s*([^=\n]*?)\s*\1\s*$/gm;let m,h=[];
  while(m=re.exec(x))h.push({n:m[1].length,t:key(m[2]),i:m.index,e:re.lastIndex});
  const s=h.findIndex(y=>/^(argument|synopsis|intrigue|l action|action|resume|l intrigue|histoire et argument|livret et argument)\b/.test(y.t));
  if(s>=0){const z=h.slice(s+1).find(y=>y.n<=h[s].n);out.story=x.slice(h[s].e,z?z.i:undefined).replace(/^=+\s*(.*?)\s*=+$/gm,'$1').replace(/\n{3,}/g,'\n\n').trim()}
  const id=q.pageprops?.wikibase_item;
  if(id)try{
    const wd=p=>json('https://www.wikidata.org/w/api.php?'+new URLSearchParams({action:'wbgetentities',format:'json',origin:'*',languages:'fr|en',...p}));
    const c=(await wd({ids:id,props:'claims'})).entities[id].claims,v=p=>(c[p]||[]).map(y=>y.mainsnak?.datavalue?.value).filter(Boolean),ids=p=>v(p).map(y=>y.id).filter(Boolean),want={composer:ids('P86'),librettist:ids('P87'),language:[...ids('P407'),...ids('P364')].slice(0,2)},u=[...new Set(Object.values(want).flat())];
    if(u.length){const E=(await wd({ids:u.join('|'),props:'labels'})).entities,n=i=>E[i]?.labels?.fr?.value||E[i]?.labels?.en?.value;for(const k in want)out[k]=want[k].map(n).filter(Boolean).join(', ')}
    const t=v('P1191')[0];if(t)out.premiere=t.precision>=11?fd(t.time.slice(1,11)):t.time.slice(1,5);
  }catch{}
  return out;
}
$('wGo').onclick=async()=>{const s=show,t=$('w_title').value.trim(),m=$('wMsg');if(!t)return m.textContent='Indiquez d’abord le titre.';$('wGo').disabled=true;m.textContent='Recherche sur Wikipédia…';
  try{const r=await wiki(t,$('w_composer').value.trim());if(show!==s)return;
    if(!r)m.textContent='Œuvre introuvable sur Wikipédia.';else{for(const k of WK)if(r[k]&&!$('w_'+k).value.trim()){$('w_'+k).value=r[k];if(k=='story')wk={...wk,src:r.src}}
      m.textContent=`Trouvé : « ${r.page} ». `+(r.story?'Vérifiez que c’est la bonne œuvre.':'La page n’a pas de résumé de l’histoire.')}
  }catch{if(show===s)m.textContent='Wikipédia ne répond pas. Réessayez plus tard.'}finally{$('wGo').disabled=false}};

$('showForm').onsubmit=e=>{e.preventDefault();const w=Object.fromEntries(WK.map(k=>[k,$('w_'+k).value.trim()]));if(!w.title)return $('oErr').textContent='Il faut le titre de l’œuvre.';
  for(const k of [...SF,...Object.keys(TEAM)])show[k]=$('o_'+k).value.trim();show.cast=show.cast.filter(c=>c.role.trim()||c.artist.trim());
  // même titre et même compositeur (ou non précisé) : même œuvre ; sinon on renomme si elle ne sert qu'ici
  const W=Object.values(works()),same=W.find(x=>key(x.title)==key(w.title)&&(!x.composer||!w.composer||key(x.composer)==key(w.composer))),alone=show.work&&!of('o').some(o=>o.work==show.work&&o.id!=show.id),old=same||(alone&&works()[show.work]);
  const src=w.story?(wk?.src||(old&&old.story==w.story?old.src:'')):'';
  try{const wid=old?.id||newId(),oid=show.id||newId(),ch={[wid]:{...CLEAN.w({...w,composer:w.composer||old?.composer||'',src}),at:stamp(wid)},[oid]:{...CLEAN.o({...show,work:wid}),at:stamp(oid)}};
    if(alone&&show.work!=wid)ch[show.work]={gone:1,at:stamp(show.work)};put(ch);later();show=null;$('dShow').close();prog(oid)}catch{$('oErr').textContent=FULL}};
$('oDel').onclick=()=>{const id=show.id,b=all[id],w=b.work,alone=!of('o').some(o=>o.work==w&&o.id!=id),bw=all[w];$('dShow').close();
  if(attempt(()=>put({[id]:{gone:1,at:stamp(id)},...(alone&&bw?{[w]:{gone:1,at:stamp(w)}}:{})}))){later();toast('Soirée supprimée.','Annuler',()=>{attempt(()=>put({[id]:{...b,at:stamp(id)},...(alone&&bw?{[w]:{...bw,at:stamp(w)}}:{})}));later()})}};
$('dShow').addEventListener('close',()=>{show=null});

// --- artiste
function art(n){
  const a=artists().get(key(n))||{name:n,seen:[]};artName=a.name;$('aT').textContent=a.name||'Suivre un artiste';$('aNew').hidden=!!a.name;$('a_name').value=a.name;$('a_url').value=a.fav?.url||'';$('a_notes').value=a.fav?.notes||'';$('aErr').textContent='';
  $('aSave').textContent=a.fav?'Enregistrer':'Suivre cet artiste';$('aDel').hidden=!a.fav;$('aFind').hidden=!a.name;$('aFind').href='https://www.google.com/search?q='+encodeURIComponent(a.name+' opera singer official website schedule');
  $('aSeen').innerHTML=a.seen.length?'<h3>Vu sur scène</h3><div class="list">'+a.seen.sort((x,y)=>y.o.date.localeCompare(x.o.date)).map(s=>`<button type="button" class="row" data-o="${esc(s.o.id)}" style="${look({id:s.o.work})}"><span><b>${esc(s.as)}</b><small>${esc(s.title)}, ${esc(s.o.venue)}</small></span><small>${fd(s.o.date)}</small></button>`).join('')+'</div>':'';
  if(!$('dArt').open)$('dArt').showModal();$('dArt').scrollTop=0;
}
$('artForm').onsubmit=e=>{e.preventDefault();const name=(artName||$('a_name').value).trim(),raw=$('a_url').value.trim(),url=web(raw);
  if(!key(name))return $('aErr').textContent='Indiquez un nom.';if(raw&&!url)return $('aErr').textContent='L’adresse doit commencer par https://';
  if(attempt(()=>putT('a',{id:artists().get(key(name))?.fav?.id||aid(name),name,url,notes:$('a_notes').value.trim()}))){$('dArt').close();toast(name+' est dans vos artistes adorés.')}};
$('aDel').onclick=()=>{const f=artists().get(key(artName)).fav;if(attempt(()=>drop(f.id))){$('dArt').close();toast('Artiste retiré du suivi.','Annuler',()=>attempt(()=>putT('a',f)))}};

// --- actions
$('bShow').onclick=()=>editShow({date:'',cast:[],rating:0});
$('oq').oninput=e=>{oq=e.target.value;opera()};
$('pEdit').onclick=()=>{$('dProg').close();editShow(of('o').find(o=>o.id==progId))};
document.addEventListener('submit',e=>{if(e.target.id!='venForm')return;e.preventDefault();venue($('venUrl').value)});
function venue(u,n){const url=web(u.trim());if(!url)return toast('L’adresse doit commencer par https://');if(of('p').some(p=>p.url==url))return toast('Déjà surveillé.');attempt(()=>putT('p',{url,name:n||new URL(url).hostname.replace(/^www\./,'')}))}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
  if(d.sub){osub=d.sub;opera();scrollTo(0,0)}
  if(d.o){$('dArt').close();prog(d.o)}
  if(d.a){$('dProg').close();art(d.a)}
  if(t.id=='bFav')art('');
  if(d.vu)attempt(()=>putT('v',{id:'v-'+d.vu}));
  if(d.ven)venue(d.ven,VENUES.find(v=>v[1]==d.ven)[0]);
  if(d.unp){const p=of('p').find(p=>p.id==d.unp);if(attempt(()=>drop(p.id)))toast('Site retiré.','Annuler',()=>attempt(()=>putT('p',p)))}
  if(t.id=='bCsvO'){const W=works(),c=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
    give('mes-operas.csv','text/csv','\ufeff'+[['Date','Œuvre','Compositeur','Salle','Ville',...Object.values(TEAM),'Distribution','Place','Prix','Avec','Note','Commentaire'],...of('o').sort((a,b)=>a.date.localeCompare(b.date)).map(o=>[o.date,ttl(o,W),W[o.work]?.composer,o.venue,o.city,...Object.keys(TEAM).map(k=>o[k]),o.cast.map(x=>x.role+' : '+x.artist+(x.sub?' (remplacement)':'')).join(' | '),o.seat,o.price,o.company,o.rating||'',o.notes])].map(r=>r.map(c).join(';')).join('\r\n'))}
});
async function pullVeille(l){try{const f=await gh(l,'/contents/veille.json'),v=JSON.parse(un64(f.content));localStorage.setItem('biblio-veille',JSON.stringify({alerts:v.alerts,pages:v.pages,at:v.at}));render()}catch{}}
boot();
