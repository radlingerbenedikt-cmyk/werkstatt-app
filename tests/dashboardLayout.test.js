import test from 'node:test'
import assert from 'node:assert/strict'
import { MODULES, PRESETS, normalizeLayout, moveModule, readLayout } from '../src/lib/dashboardLayout.js'
test('dashboard presets contain valid unique modules',()=>{for(const p of Object.values(PRESETS)) assert.deepEqual(normalizeLayout(p),p); assert.equal(PRESETS.standard.length,Object.keys(MODULES).length)})
test('dashboard layout filters unknown and duplicate entries and preserves empty selection',()=>{assert.deepEqual(normalizeLayout(['tag','tag','bad','__proto__',null]),['tag']);assert.deepEqual(normalizeLayout([]),[])})
test('dashboard reorder and storage fallback',()=>{assert.deepEqual(moveModule(['tag','hu'],'hu',-1),['hu','tag']);assert.deepEqual(moveModule(['tag','hu'],'tag',-1),['tag','hu']);assert.deepEqual(readLayout({getItem:()=> '[]'},'x'),[]);assert.deepEqual(readLayout({getItem:()=>{throw Error()}},'x'),PRESETS.standard)})
