import test from 'node:test'
import assert from 'node:assert/strict'
import {zustandsbericht} from '../src/lib/zustandscheck.js'
test('Ungeprüfte Punkte bleiben ungeprüft',()=>assert.match(zustandsbericht(),/Bremsen vorne: Nicht geprüft/))
test('Messwert null und Notiz bleiben erhalten',()=>assert.match(zustandsbericht({'Reifen vorne links':{status:'Dringend prüfen',profil:0,notiz:'Beschädigung'}}),/Dringend prüfen · 0 mm · Beschädigung/))
test('Ungültige Profiltiefe wird abgelehnt',()=>assert.throws(()=>zustandsbericht({'Reifen vorne links':{profil:-1}})))
