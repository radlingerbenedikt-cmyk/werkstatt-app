import test from 'node:test'
import assert from 'node:assert/strict'
import {tagesrentabilitaet as t} from '../src/lib/tagesrentabilitaet.js'
const d={tag:'2026-12-03',soll:300,zahlen:{rohertrag:900,umsatz:1200,ist_minuten:240,ohne_ek:0}}
test('Tagesziel und Stundenrate',()=>{const r=t(d,180,d.tag);assert.equal(r.ziel,900);assert.equal(r.quote,100);assert.equal(r.stundenrate,225);assert.equal(r.laufend,true)})
test('Fehlende Kosten verhindern Vergleich',()=>{assert.equal(t({...d,zahlen:{...d.zahlen,ohne_ek:1}},180,d.tag).quote,null);assert.equal(t(d,null,d.tag).ziel,null)})
test('Zukunft und Nullstunden',()=>{assert.equal(t(d,180,'2026-12-02').abweichung,null);assert.equal(t({...d,soll:0,zahlen:{...d.zahlen,ist_minuten:0}},180,d.tag).stundenrate,null)})
