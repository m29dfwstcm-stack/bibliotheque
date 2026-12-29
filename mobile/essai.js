// Essai automatique sur le simulateur (jamais inclus dans la version publiée).
(async()=>{const dit=(n,v)=>console.log('ESSAI '+n+' : '+v),att=ms=>new Promise(r=>setTimeout(r,ms)),K='biblio-livres';
addEventListener('securitypolicyviolation',e=>dit('CSP',e.violatedDirective+' '+e.blockedURI));addEventListener('error',e=>dit('ERREUR',e.message));
await att(1500);const F=Capacitor.Plugins;
if(!sessionStorage.essai){sessionStorage.essai=1;dit('natif',!!window.natif&&Capacitor.getPlatform());
  const at=Date.now(),B={};[['L’Étranger','Albert Camus'],['Madame Bovary','Gustave Flaubert'],['Les Misérables','Victor Hugo'],['Germinal','Émile Zola'],['Candide','Voltaire'],['Le Horla','Guy de Maupassant'],['Notre-Dame de Paris','Victor Hugo'],['Bel-Ami','Guy de Maupassant']].forEach(([title,author],i)=>B['b'+i]={title,author,owned:true,reads:[],added:new Date().toISOString(),at});
  localStorage.setItem(K,JSON.stringify(B));await att(1500);localStorage.clear();location.reload();return}
if(sessionStorage.essai==1){dit('copie retrouvée après effacement',Object.keys(JSON.parse(localStorage.getItem(K)||'{}')).length+' livres');sessionStorage.essai=2;
  dit('caméra disponible',!!navigator.mediaDevices?.getUserMedia);
  try{const r=await fetch('https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=ISBN:9782070360024');const j=await r.json();dit('catalogue',Object.values(j)[0]?.title)}catch(e){dit('catalogue ECHEC',e.message)}
  dit('police',(await document.fonts.load('16px "Abril Fatface"')).length);dit('largeur',innerWidth+' / '+document.documentElement.scrollWidth);
  dit('titres',document.querySelectorAll('main button').length+' boutons');dit('FIN','ok')}
})();
