import {test} from 'node:test';import assert from 'node:assert/strict';import {checkDeployment} from '../scripts/deployment-check.mjs';
const base={VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_ANON_KEY:'sb_publishable_12345678901234567890'};
test('public config',()=>assert.deepEqual(checkDeployment(base),[]));
test('demo blocked',()=>assert.equal(checkDeployment({...base,VITE_DEMO:'1'}).length,1));
test('dev token blocked',()=>assert.equal(checkDeployment({...base,VITE_DEV_JWT:'token'}).length,1));
test('secret blocked',()=>assert.equal(checkDeployment({...base,VITE_SUPABASE_ANON_KEY:'sb_secret_123456789'}).length,1));
test('legacy role checked',()=>{const key=r=>'x.'+Buffer.from(JSON.stringify({role:r})).toString('base64url')+'.x';assert.equal(checkDeployment({...base,VITE_SUPABASE_ANON_KEY:key('service_role')}).length,1);assert.deepEqual(checkDeployment({...base,VITE_SUPABASE_ANON_KEY:key('anon')}),[])});
test('placeholder and HTTP blocked',()=>{for(const u of ['https://DEIN-PROJEKT.supabase.co','http://example.com','https://example.com/path'])assert.equal(checkDeployment({...base,VITE_SUPABASE_URL:u}).length,1)});
