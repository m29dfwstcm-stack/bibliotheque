// Fonctions du téléphone, ajoutées à l'application partagée : copie de sécurité, partage de fichiers, bouton retour.
import {Capacitor} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Filesystem,Directory,Encoding} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';

const CLE='biblio-livres',COPIE={path:'biblio-livres.json',directory:Directory.Data,encoding:Encoding.UTF8};

if(Capacitor.isNativePlatform()){
  let pret=false,attente;
  const copier=async()=>{const data=localStorage.getItem(CLE);if(data)await Filesystem.writeFile({...COPIE,data})};
  const poser=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){poser.call(this,k,v);if(k==CLE&&pret){clearTimeout(attente);attente=setTimeout(()=>copier().catch(console.error),400)}};
  // Le système peut vider le stockage de la page : on repart alors de la copie.
  (async()=>{
    if(!localStorage.getItem(CLE)){
      try{const{data}=await Filesystem.readFile(COPIE);JSON.parse(data);if(!localStorage.getItem(CLE)){poser.call(localStorage,CLE,data);location.reload();return}}catch{}
    }
    pret=true;copier().catch(console.error);
  })();
  App.addListener('pause',()=>{if(pret)copier().catch(console.error)});
  App.addListener('backButton',()=>{
    const d=[...document.querySelectorAll('dialog[open]')].pop();
    if(d){if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()}
    else if(location.hash&&location.hash!='#etagere')location.hash='etagere';
    else App.minimizeApp();
  });
  window.natif={
    async give(nom,texte){
      const{uri}=await Filesystem.writeFile({path:nom,data:texte,directory:Directory.Cache,encoding:Encoding.UTF8});
      try{await Share.share({title:nom,files:[uri]})}catch(e){if(!/cancel/i.test(e.message||''))throw e}
    }
  };
}
