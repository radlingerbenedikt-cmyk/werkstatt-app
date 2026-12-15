import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readiness} from '../scripts/build-readiness.mjs';
function fixture(fn){const d=mkdtempSync(join(tmpdir(),'build-check-'));try{writeFileSync(join(d,'package-lock.json'),JSON.stringify({packages:{'':{},'node_modules/vite':{},'node_modules/optional':{optional:true}}}));fn(d)}finally{rmSync(d,{recursive:true,force:true})}}
test('missing required packages and vite are reported',()=>fixture(d=>{const r=readiness(d,'22.0.0');assert.deepEqual(r.missing,['node_modules/vite']);assert.equal(r.errors.length,2)}));
test('old Node is rejected',()=>fixture(d=>assert.match(readiness(d,'20.0.0').errors[0],/22/)));
test('installed required package passes static check',()=>fixture(d=>{mkdirSync(join(d,'node_modules/vite/bin'),{recursive:true});writeFileSync(join(d,'node_modules/vite/package.json'),'{}');writeFileSync(join(d,'node_modules/vite/bin/vite.js'),'');assert.deepEqual(readiness(d,'22.0.0').errors,[])}));
