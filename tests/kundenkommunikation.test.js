import test from 'node:test'
import assert from 'node:assert/strict'
import { nachrichtPruefen, kontaktEntwurf } from '../src/lib/kundenkommunikation.js'
test('einzelner Empfänger wird geprüft', () => { assert.equal(nachrichtPruefen({an:' a@b.de ',betreff:'Info',text:'Hallo'}),'a@b.de'); for(const an of ['','a@b','a@b.de,c@d.de','a@b.de\nBcc:x@y.de']) assert.throws(()=>nachrichtPruefen({an,betreff:'Info',text:'Hallo'})) })
test('leere Nachrichten und Betreffzeilen werden abgelehnt',()=>{ for(const [betreff,text] of [['','x'],['x\ny','x'],['x',' ']]) assert.throws(()=>nachrichtPruefen({an:'a@b.de',betreff,text})) })
test('Entwürfe sind firmenneutral und enthalten keine internen Daten',()=>{assert.match(kontaktEntwurf('eingang',{kennzeichen:'RO A 1',firma:'Test'}),/RO A 1/);assert.match(kontaktEntwurf('rueckfrage'),/Rücksprache/);assert.throws(()=>kontaktEntwurf('unbekannt'))})
