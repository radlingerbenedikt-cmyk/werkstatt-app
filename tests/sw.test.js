import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
function setup() {
  const handlers = {}, deleted = [], stored = []
  const cache = { match: async () => undefined, put: async (req) => stored.push(req.url) }
  const self = { registration: { scope: 'https://example.test/app/' }, addEventListener: (n,f) => handlers[n]=f, clients: { claim: async()=>{} } }
  vm.runInNewContext(source, {self, URL, caches: {open: async()=>cache, keys: async()=>['other-app','werkstatt-https://example.test/app/-v2','werkstatt-https://example.test/app/-v3','werkstatt-https://example.test/app/-v4'], delete: async k=>deleted.push(k)}, fetch: async()=>({ok:true,type:'basic',redirected:false,headers:new Headers(),clone(){return this}})})
  return {handlers,deleted,stored}
}
test('SW ignoriert API, fremde Pfade und autorisierte Requests', async()=>{
  const {handlers,stored}=setup()
  for(const [path,auth] of [['app/rest/v1/kunden',false],['other/assets/a.js',false],['app/assets/a.js',true],['app/assets/a.js?token=x',false]]) {
    handlers.fetch({request:{url:'https://example.test/'+path,method:'GET',headers:new Headers(auth?{authorization:'secret'}:{})},respondWith(){assert.fail('Request abgefangen')}})
  }
  let response; handlers.fetch({request:{url:'https://example.test/app/assets/a.js',method:'GET',headers:new Headers()},respondWith:p=>response=p}); await response
  assert.equal(stored.length,1)
})
test('SW entfernt nur alte Caches desselben Installationspfads',async()=>{
  const {handlers,deleted}=setup(); let done; handlers.activate({waitUntil:p=>done=p}); await done
  assert.deepEqual(deleted,['werkstatt-https://example.test/app/-v2','werkstatt-https://example.test/app/-v3'])
})
