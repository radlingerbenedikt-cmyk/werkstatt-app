import { spawnSync } from 'node:child_process'
import { inspect } from './preflight.mjs'
const report=inspect(); console.log(JSON.stringify(report,null,2));
if(report.errors.length) process.exit(1)
const failures=[]
for(const script of ['test','build','build:demo']) {
 const r=spawnSync('npm',['run',script],{stdio:'inherit',shell:process.platform==='win32'});
 if(r.status!==0) failures.push(`${script}: ${r.error?.message||r.signal||r.status}`);
}
if(failures.length){console.error('Freigabe blockiert:',failures.join('; '));process.exit(1)}
console.log('Frontend-Prüfungen bestanden; keine Produktionsfreigabe.')
