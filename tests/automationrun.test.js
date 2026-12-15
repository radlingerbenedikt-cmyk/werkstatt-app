import test from 'node:test';import assert from 'node:assert/strict';import {reviewQueue,reviewSummary,reviewKey,reviewReport} from '../src/lib/automationrun.js';
const a={id:'a',prioritaet:1,text:'A'},b={id:'b',prioritaet:2,text:'B'};
test('priority',()=>assert.equal(reviewQueue([b,a])[0].id,'a'));
test('reviewed last',()=>assert.equal(reviewQueue([a,b],['a'])[0].id,'b'));
test('deduplicate',()=>assert.equal(reviewQueue([a,a,null]).length,1));
test('summary',()=>assert.deepEqual(reviewSummary(reviewQueue([a,b],['b'])),{total:2,open:1,urgent:1}));
test('changed text invalidates review key',()=>assert.notEqual(reviewKey(a),reviewKey({...a,text:'C'})));
test('report preserves missing sources',()=>assert.deepEqual(JSON.parse(reviewReport([], 'today',['missing'])).unknown,['missing']));
test('invalid priority fallback',()=>assert.equal(reviewQueue([{id:'x',prioritaet:-1}])[0].priority,3));
