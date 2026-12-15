import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export function readiness(root=process.cwd(),version=process.versions.node){
 const lock=JSON.parse(readFileSync(resolve(root,'package-lock.json'),'utf8'));
 const packages=Object.entries(lock.packages||{}).filter(([name])=>name);
 const errors=[];
 if(Number(version.split('.')[0])<22) errors.push('Node.js >=22 erforderlich (Supabase)');
 const missing=packages.filter(([name,p])=>!p.optional&&!existsSync(resolve(root,name,'package.json'))).map(([name])=>name);
 if(missing.length) errors.push(`${missing.length} nicht-optionale Lockfile-Pakete fehlen; npm ci erforderlich`);
 if(!existsSync(resolve(root,'node_modules/vite/bin/vite.js'))) errors.push('Lokales Vite fehlt');
 return {node:version,lockedPackages:packages.length,missing,errors};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const r=readiness();console.log(JSON.stringify(r,null,2));if(r.errors.length)process.exitCode=1;}
