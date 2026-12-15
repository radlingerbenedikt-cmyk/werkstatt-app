import test from 'node:test'
import assert from 'node:assert/strict'
import {jahresprognose} from '../src/lib/jahresprognose.js'
const rows=[{monat:1,umsatz:1000,rohertrag:600,ohne_ek:0},{monat:2,umsatz:2000,rohertrag:1200,ohne_ek:0}]
test('Jahresprognose trennt Ist und Restjahr',()=>{const p=jahresprognose(rows,2,[80,100,120],200,900);assert.equal(p.ist.umsatz,3000);assert.equal(p.szenarien[1].umsatz,18000);assert.equal(p.szenarien[1].ueberschuss,8400);assert.equal(p.szenarien[1].zielquote,100)})
test('Jahresprognose unterdrückt unbekannten Rohertrag',()=>{const p=jahresprognose([{...rows[0],ohne_ek:1}],1,[80,100,120],200,900);assert.equal(p.szenarien[0].roh,null);assert.equal(p.szenarien[0].ueberschuss,null)})
test('Jahresprognose lehnt Lücken und ungültige Faktoren ab',()=>{assert.equal(jahresprognose(rows,3,[80,100,120],200,900),null);assert.equal(jahresprognose(rows,2,[120,100,80],200,900),null);assert.equal(jahresprognose(rows,0,[80,100,120],200,900),null)})
