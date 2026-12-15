import {readdirSync,readFileSync,existsSync,statSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
export function inspect(root=process.cwd()) {
 const errors=[], warnings=[]; const read=p=>readFileSync(resolve(root,p),'utf8');
 const pkg=JSON.parse(read('package.json')), lock=JSON.parse(read('package-lock.json'));
 for(const kind of ['dependencies','devDependencies']) {
 const a=pkg[kind]||{}, b=lock.packages?.['']?.[kind]||{};
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])) if(a[k]!==b[k]) errors.push(`Lockfile: ${kind}/${k}`);
 }
 const migrations=readdirSync(resolve(root,'supabase/migrations')).filter(x=>x.endsWith('.sql')).sort();
 const demo=read('src/demo/pgrest.js');
 migrations.forEach((m,i)=>{if(!m.startsWith(String(i+1).padStart(3,'0')+'_')) errors.push(`Migrationsfolge: ${m}`); if(m!=='002_storage.sql'&&!demo.includes(m)) errors.push(`Demo-Referenz fehlt: ${m}`)});
 const walk=p=>readdirSync(p).flatMap(n=>{const f=resolve(p,n);return statSync(f).isDirectory()?walk(f):[f]});
 const files=walk(resolve(root,'src')).filter(f=>/\.(js|jsx|mjs)$/.test(f));
 let imports=0;
 for(const f of files){const s=readFileSync(f,'utf8'); for(const m of s.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['"](\.[^'"\n]+)['"]/g)){imports++;const p=resolve(dirname(f),m[1].split('?')[0]);if(!['','.js','.jsx','.mjs','/index.js','/index.jsx'].some(ext=>existsSync(p+ext)&&statSync(p+ext).isFile())) errors.push(`Import fehlt: ${f.slice(root.length+1)} → ${m[1]}`)}}
 if(!existsSync(resolve(root,'node_modules/.bin/vite'))) warnings.push('Vite fehlt: npm ci mit Registry-Zugang erforderlich');
 return {errors,warnings,migrations:migrations.length,files:files.length,imports};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const r=inspect();console.log(JSON.stringify(r,null,2));if(r.errors.length)process.exitCode=1;}
