import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reifenProfil} from '../src/lib/portalreifen.js'
test('fehlende und ungültige Messwerte bleiben unbekannt',()=>{assert.equal(reifenProfil({profil_vl:null,profil_vr:'',profil_hl:-1,profil_hr:'abc'}).status,'unbekannt');assert.equal(reifenProfil({saison:'sommer',profil_vl:5}).status,'unvollstaendig')})
test('Null und kritische Teilmessung werden nicht verschluckt',()=>{assert.equal(reifenProfil({profil_vl:0}).min,0);assert.equal(reifenProfil({profil_vl:1.5}).status,'kritisch')})
test('saisonale Empfehlungen und vollständige Messung',()=>{const r={profil_vl:'3.5',profil_vr:5,profil_hl:6,profil_hr:4};assert.equal(reifenProfil({...r,saison:'winter'}).status,'pruefen');assert.equal(reifenProfil({...r,saison:'sommer'}).status,'kein_hinweis')})
