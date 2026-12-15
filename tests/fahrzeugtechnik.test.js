import test from 'node:test'
import assert from 'node:assert/strict'
import {technikEingabe} from '../src/lib/fahrzeugtechnik.js'
test('Technikangabe mit Quelle',()=>assert.deepEqual(technikEingabe('motor',' B58 ',' Dokument A '),{p_merkmal:'motor',p_wert:'B58',p_quelle:'Dokument A'}))
test('Technikangabe ohne Quelle abgelehnt',()=>assert.throws(()=>technikEingabe('motor','B58',' ')))
test('Unbekannte Merkmale und Überlänge abgelehnt',()=>{assert.throws(()=>technikEingabe('toString','x','y'));assert.throws(()=>technikEingabe('motor','x'.repeat(201),'y'))})
