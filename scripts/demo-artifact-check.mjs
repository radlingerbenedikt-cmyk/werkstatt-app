import {readFileSync,statSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
export function checkDemo(root){
 const errors=[]; const base=resolve(root);
 function file(name){const p=resolve(base,name);if(relative(base,p).startsWith('..'))throw Error('Pfad außerhalb Demo');if(!statSync(p).isFile())throw Error('Keine Datei');const b=readFileSync(p);if(!b.length)throw Error('Leere Datei');return b;}
 function check(name,fn){try{fn()}catch(e){errors.push(`${name}: ${e.message}`)}}
 check('index.html',()=>{const html=file('index.html').toString();const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)];if(!scripts.length)throw Error('Kein Einstiegsskript');for(const m of scripts){if(!/^\.\/assets\/[\w.-]+\.js$/.test(m[1]))throw Error('Kein relativer Build-Einstieg');file(m[1]);}for(const m of html.matchAll(/<link\b[^>]*\bhref=["'](\.\/assets\/[\w.-]+)["']/g))file(m[1]);});
 for(const name of ['manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'])check(name,()=>file(name));
 check('pglite-data.gz.txt',()=>{const s=file('pglite-data.gz.txt').toString().trim();if(!/^[A-Za-z0-9+/]+={0,2}$/.test(s)||s.length%4)throw Error('Ungültiges Base64');if(!gunzipSync(Buffer.from(s,'base64')).length)throw Error('Leere Datenbankressource');});
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const errors=checkDemo(process.argv[2]||'dist-demo');console.log(errors.length?errors.join('\n'):'Demo-Artefaktprüfung bestanden (kein Browsertest)');if(errors.length)process.exitCode=1;}
