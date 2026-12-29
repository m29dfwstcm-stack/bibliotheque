// Rassemble l'application dans www/ pour Android et iOS.
import {cpSync,rmSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
rmSync('www',{recursive:true,force:true});mkdirSync('www');
for(const f of ['app.js','opera.js','lib','fonts','icons'])cpSync('../'+f,'www/'+f,{recursive:true});
const html=readFileSync('../index.html','utf8'),avant='<script src="app.js"></script>';
if(!html.includes(avant))throw new Error('index.html : app.js introuvable');
writeFileSync('www/index.html',html.replace(avant,'<script src="natif.js"></script>'+avant).replace(/<link rel="manifest"[^>]*>/,''));
await build({entryPoints:['natif.js'],bundle:true,minify:true,format:'iife',target:['es2020'],outfile:'www/natif.js'});
// --essai : ajoute le contrôle automatique lancé sur le simulateur.
if(process.argv.includes('--essai')){cpSync('essai.js','www/essai.js');writeFileSync('www/index.html',readFileSync('www/index.html','utf8').replace('</body>','<script src="essai.js"></script></body>'))}
