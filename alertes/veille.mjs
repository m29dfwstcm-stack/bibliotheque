// Robot d'alertes : cherche les dates en France des artistes suivis dans l'application.
import {createHash} from 'node:crypto';
const REPO=process.env.GITHUB_REPOSITORY,TOKEN=process.env.GITHUB_TOKEN,UA='veille-opera/1.0',WAIT=+(process.env.WAIT??1500),MAX=90;
const now=new Date(),today=now.toISOString().slice(0,10);
const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const id=s=>createHash('sha1').update(s).digest('hex').slice(0,12),nap=ms=>new Promise(r=>setTimeout(r,ms));
async function gh(path,method='GET',body){const r=await fetch(`https://api.github.com/repos/${REPO}${path}`,{method,headers:{Authorization:`Bearer ${TOKEN}`,Accept:'application/vnd.github+json','User-Agent':UA},body:body&&JSON.stringify(body)});if(!r.ok)throw Object.assign(new Error(`GitHub ${r.status} ${path}`),{status:r.status});return r.json()}
async function file(name){try{const f=await gh('/contents/'+name);const c=f.content||(await gh('/git/blobs/'+f.sha)).content;return{sha:f.sha,data:JSON.parse(Buffer.from(c,'base64').toString('utf8'))}}catch(e){if(e.status==404)return{data:null};throw e}}

// --- lecture des pages, en respectant robots.txt
const robots={};
async function allowed(u){const o=u.origin;if(!(o in robots)){robots[o]=[];try{const r=await fetch(o+'/robots.txt',{headers:{'User-Agent':UA},signal:AbortSignal.timeout(15000)});if(r.ok){let on=false,head=false;for(const l of (await r.text()).split('\n')){const m=l.replace(/#.*/,'').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);if(!m)continue;const k=m[1].toLowerCase();if(k=='user-agent'){if(!head)on=false;head=true;if(m[2]=='*')on=true}else{head=false;if(on&&/^(dis)?allow$/.test(k)&&m[2])robots[o].push([k=='allow',new RegExp('^'+m[2].replace(/[.+?^{}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\$(?!$)/g,'\\$')),m[2].length])}}}}catch{}}
  const p=u.pathname+u.search,m=robots[o].filter(r=>r[1].test(p)).sort((a,b)=>b[2]-a[2]||b[0]-a[0])[0];return!m||m[0]}
async function page(url){const u=new URL(url);if(!/^https?:$/.test(u.protocol))throw new Error('adresse invalide');if(!await allowed(u))throw new Error('ce site refuse les robots');
  let r;try{r=await fetch(u,{headers:{'User-Agent':UA,'Accept-Language':'fr,en;q=0.8'},signal:AbortSignal.timeout(25000)})}catch{throw new Error('le site ne répond pas')}
  if(!r.ok)throw new Error('le site répond '+r.status);return(await r.text()).slice(0,3e6)}
const ENT={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',eacute:'é',egrave:'è',ecirc:'ê',agrave:'à',ccedil:'ç',ocirc:'ô',rsquo:'’',ndash:'–',mdash:'—'};
const dec=s=>s.replace(/&(#x?[\da-f]+|\w+);/gi,(m,e)=>{if(e[0]=='#'){const n=/^#x/i.test(e)?parseInt(e.slice(2),16):+e.slice(1);return n>0&&n<0x110000?String.fromCodePoint(n):' '}return ENT[e]??m});
export function lines(html){
  const extra=[];for(const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi))try{const walk=o=>{if(!o||typeof o!='object')return;if(o.startDate&&o.location){const l=[].concat(o.location)[0],a=l?.address;extra.push([String(o.startDate).slice(0,10),o.name,l?.name,typeof a=='string'?a:[a?.addressLocality,a?.addressCountry=='FR'?'France':a?.addressCountry].filter(x=>typeof x=='string').join(', ')].filter(Boolean).join(' – '))}Object.values(o).forEach(walk)};walk(JSON.parse(m[1]))}catch{}
  const t=dec(html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi,' ').replace(/<time[^>]*datetime="([^"]+)"[^>]*>/gi,' $1 ').replace(/\s+/g,' ').replace(/<(br|\/?(p|div|li|ul|tr|h\d|section|article|header|footer|table|dt|dd|dl|a))\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,' '));
  return[...extra.flatMap(x=>[x,'','','','']),...t.split('\n').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean)];
}
const MON='janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre'.split('|'),MEN='january|february|march|april|may|june|july|august|september|october|november|december'.split('|');
const mon=s=>{const k=fold(s);let i=MON.indexOf(k);if(i<0)i=MEN.indexOf(k);if(i<0)i=['jan','fe[bv]','mar','a[pv]r','ma[iy]','jui?n','jui?l','a[uo][ugt]','sep','oct','nov','dec'].findIndex(r=>new RegExp('^'+r).test(k));return i+1};
const M='(janvier|janv|january|jan|février|fevrier|févr|february|feb|mars|march|mar|avril|avr|april|apr|mai|may|juin|june|jun|juillet|juil|july|jul|août|aout|august|aug|septembre|september|sept|sep|octobre|october|oct|novembre|november|nov|décembre|decembre|december|déc|dec)\\.?';
const DR=[[new RegExp('(?<!\\d)(\\d{1,2})(?:er|st|nd|rd|th)?\\s+'+M+'(?![\\p{L}])(?:,?\\s+(20\\d\\d))?','giu'),m=>[m[3],mon(m[2]),m[1]]],[new RegExp('(?<![\\p{L}])'+M+'\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?','giu'),m=>[m[3],mon(m[1]),m[2]]],[/\b(20\d\d)-(\d\d)-(\d\d)/g,m=>[m[1],m[2],m[3]]],[/(?<!\d)(\d{1,2})[./](\d{1,2})[./](20\d\d)/g,m=>[m[3],m[2],m[1]]]];
export function dates(s){const o=[];for(const[r,f]of DR)for(const m of s.matchAll(r)){const[y,mm,d]=f(m).map(x=>x&&+x);if(mm>=1&&mm<=12&&d>=1&&d<=31)o.push({y,iso:(y||'')+'-'+String(mm).padStart(2,'0')+'-'+String(d).padStart(2,'0'),raw:m[0]})}return o}
const FR=/(?<![\p{L}-])((?<!(?:de|Radio|Air|Orchestre National de|Tour de) )France|Paris|Lyon|Marseille|Toulouse|Bordeaux|Nice|Nantes|Angers|Rennes|Strasbourg|Mulhouse|Colmar|Lille|Montpellier|Nancy|Metz|Rouen|Dijon|Opéra de Tours|Avignon|Toulon|Limoges|Reims|Saint-[ÉE]tienne|Clermont-Ferrand|Compi[eè]gne|Massy|Versailles|Chorégies|Aix-en-Provence|Aix en Provence|Beaune|Caen|Besançon|Grenoble|Vichy|Palais Garnier|Bastille|Champs-[ÉE]lys[ée]es|PARIS|FRANCE|LYON|TOULOUSE|STRASBOURG|AIX-EN-PROVENCE)(?![\p{L}])/u;
// Une date en France = un lieu français avec une date à venir sur la même ligne ou tout près.
export function french(L){const out=new Map(),own=new Map();L.forEach((s,i)=>{if(s.length>400)return;const p=s.match(FR);if(!p||(s.match(/Spain|Espagne|Germany|Allemagne|Poland|Pologne|Netherlands|Pays-Bas|USA|Italy|Italie|Austria|Autriche|Switzerland|Suisse/g)||[]).length>1)return;
    const prose=s.length>120||/[a-zà-ÿ]{3}\.(\s|$)/.test(s);let d;
    for(const j of prose?[0]:[0,-1,-2,-3,-4,1,2,3]){const c=L[i+j];if(!c||c.length>400||(j&&FR.test(c)))continue;const yr=(L[i+j+1]||'').match(/^20\d\d\b/)?.[0],x=dates(c).map(x=>x.y||!yr?x:{...x,y:+yr,iso:yr+x.iso}).filter(x=>!prose||x.y);if(!x.length)continue;
      const o=own.get(i+j);if(j&&o!==undefined){if(o>i+j)return;if(j<0)continue}
      d=x.sort((a,b)=>b.iso.localeCompare(a.iso))[0];d.j=j;if(!prose)own.set(i+j,i);break}
    if(!d||(d.y&&d.iso<today))return;
    const a=Math.min(d.j,0)-(d.j>0?1:0),b=Math.max(d.j,0),text=L.slice(Math.max(0,i+a),i+b+1).filter(Boolean).join(' · ').slice(0,300),k=d.y?d.iso:d.iso+'|'+p[1].toLowerCase();if(!out.has(k))out.set(k,{key:k,text,date:d.y?d.iso:''})});return[...out.values()]}
// Page d'une salle : une fiche de spectacle compte une fois ; dans une liste, chaque date placée près du nom compte.
export function named(L,n){const cut=L.findIndex(s=>/^(vous aimerez|vous aimeriez|you may also|a decouvrir aussi|dans le meme esprit)/.test(fold(s)));if(cut>0)L=L.slice(0,cut);const D=L.map(s=>s.length>400?[]:dates(s)),all=D.flat().filter(x=>x.y),hits=L.map((s,i)=>(' '+fold(s)+' ').includes(n)&&!/remplacee? par|annul/.test(fold(s))?i:-1).filter(i=>i>=0);if(!hits.length)return[];
  if(new Set(all.map(x=>x.iso)).size<=12)return all.some(x=>x.iso>=today)?[{key:'',text:''}]:[];
  const out=new Map();for(const i of hits)for(const j of [0,-1,1,-2,2,-3,3]){const x=(D[i+j]||[]).filter(x=>x.y).sort((a,b)=>b.iso.localeCompare(a.iso))[0];if(!x)continue;if(x.iso>=today)out.set(x.iso,{key:x.iso,date:x.iso,text:L.slice(Math.max(0,i+Math.min(j,0)-1),i+Math.max(j,0)+1).map(s=>s.slice(0,140)).join(' · ').slice(0,300)});break}return[...out.values()]}

async function main(){
  const lib=await file('bibliotheque.json');if(!lib.data)return console.log('Aucune donnée synchronisée pour le moment.');
  const all=Object.values(lib.data.books||{}).filter(b=>b&&!b.gone),art=all.filter(b=>b.t=='a'&&b.name),ven=all.filter(b=>b.t=='p'&&b.url);
  const st=await file('veille.json'),S=st.data||{},seen=S.seen||{},alerts=(S.alerts||[]).slice(-200),pages={},fresh=[];
  const add=(k,a)=>{const i=id(k);if(seen[i])return;seen[i]=today;const x={id:i,at:today,...a};alerts.push(x);fresh.push(x)};
  for(const a of art.filter(a=>a.url)){
    try{const L=lines(await page(a.url)),n=L.filter(s=>dates(s).length).length,F=french(L);for(const f of F)add(fold(a.name)+'|'+f.key,{artist:a.name,text:f.text,date:f.date,url:a.url,from:'Agenda de l’artiste'});
      pages[a.url]={at:today,note:n?`${n} dates lisibles, dont ${F.length} en France`:'aucune date lisible, essayez une autre page'}}
    catch(e){pages[a.url]={at:today,error:e.message}}await nap(WAIT)}
  const names=art.map(a=>[a,' '+fold(a.name)+' ']);
  if(names.length)for(const v of ven){
    try{const base=new URL(v.url),ok=u=>u.origin==base.origin&&/saison|season|spectacle|programm|opera|production|concert|recital|agenda|calendrier|festival|evenement/i.test(u.pathname)&&!/\.(pdf|jpe?g|png|zip)$|\/(en|de)\//i.test(u.pathname),todo=[base.href],known=new Set(todo);
      let read=0;while(todo.length&&read<MAX){const url=todo.shift();let h;if(read)await nap(WAIT);try{h=await page(url)}catch(e){if(!read)throw e;continue}read++;
        for(const m of h.matchAll(/<a\b[^>]*href="([^"#]+)/gi))try{const u=new URL(dec(m[1]),url);u.hash='';if(ok(u)&&!known.has(u.href)){known.add(u.href);todo.push(u.href)}}catch{}
        const L=lines(h),t=dec((h.match(/<title[^>]*>([^<]*)/i)||[,''])[1]).trim().slice(0,160);
        for(const[a,n]of names)for(const x of named(L,n))add(fold(a.name)+'|'+(x.key?v.name+'|'+x.key:url),{artist:a.name,text:x.text||t||'Nom repéré sur le site',date:x.date||'',url,from:v.name})}
      pages[v.url]={at:today,note:`${read} page${read>1?'s':''} lue${read>1?'s':''}`}}
    catch(e){pages[v.url]={at:today,error:e.message}}}
  if(fresh.length){
    const md=s=>String(s).replace(/[\\`*_[\]<>#|]/g,'\\$&').replace(/@/g,'@\u200b'),who=[...new Set(fresh.map(f=>f.artist))];
    const issue={title:`Nouvelle${fresh.length>1?'s dates':' date'} en France : ${who.slice(0,4).join(', ')}${who.length>4?'…':''}`,body:fresh.slice(0,60).map(f=>`- **${md(f.artist)}** : ${md(f.text)}\n  ${f.from.startsWith('Agenda')?'Agenda de l’artiste':md(f.from)} : ${f.url}`).join('\n')+'\n\nRepéré automatiquement : vérifiez la date sur la page avant de réserver.'};
    try{await gh('/issues','POST',{...issue,assignees:[REPO.split('/')[0]]})}catch(e){if(e.status!=422)throw e;await gh('/issues','POST',issue)}
  }
  await gh('/contents/veille.json','PUT',{message:'Passage du robot',content:Buffer.from(JSON.stringify({at:today,seen,alerts,pages})).toString('base64'),...(st.sha?{sha:st.sha}:{})});
  console.log(`${fresh.length} nouveauté(s), ${Object.keys(pages).length} site(s)`);for(const[u,p]of Object.entries(pages))console.log(u,p.error||p.note);
}
if(TOKEN)await main();
