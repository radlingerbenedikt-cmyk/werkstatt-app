import test from 'node:test'
import assert from 'node:assert/strict'
import { kontaktLinks, kontaktListe, kontaktText, kontaktWechseln, telNr } from '../src/lib/kontakt.js'
import { zustandErfasst } from '../src/lib/annahme-werte.js'

test('Mehrere Kontaktwege: an- und abwählen, alte Einträge mit einem Weg bleiben lesbar', () => {
  assert.equal(kontaktWechseln('telefon', 'whatsapp'), 'telefon,whatsapp')
  assert.equal(kontaktWechseln('telefon,whatsapp', 'telefon'), 'whatsapp')
  assert.equal(kontaktWechseln('sms', 'sms'), '')
  assert.deepEqual(kontaktListe('email,quatsch,sms'), ['sms', 'email'])
  assert.equal(kontaktText('whatsapp'), 'WhatsApp'); assert.equal(kontaktText('sms,telefon'), 'Anruf, SMS'); assert.equal(kontaktText(null), '')
})
test('WhatsApp und SMS gehen mit jeder Nummer, auch Festnetz; ohne Nummer keine toten Knöpfe', () => {
  assert.equal(telNr({ mobil: '', telefon: '08051 / 12 34' }), '080511234')
  assert.deepEqual(kontaktLinks({ telefon: '08051 1234' }, 'Hallo & Grüß Gott'), { telefon: 'tel:080511234', whatsapp: 'https://wa.me/4980511234?text=Hallo%20%26%20Gr%C3%BC%C3%9F%20Gott', sms: 'sms:080511234?&body=Hallo%20%26%20Gr%C3%BC%C3%9F%20Gott', telegram: 'https://t.me/+4980511234?text=Hallo%20%26%20Gr%C3%BC%C3%9F%20Gott', signal: 'https://signal.me/#p/+4980511234' })
  assert.equal(kontaktLinks({ mobil: '+43 660 123' }).whatsapp, 'https://wa.me/43660123')
  assert.deepEqual(kontaktLinks({ mobil: '-' }), {}); assert.deepEqual(kontaktLinks(null), {})
})
test('Ohne aufgenommenen Zustand gilt er nicht als mängelfrei', () => {
  const leer = { tank: null, warnleuchten: [], felgenschloss: null, serviceheft: null, wertsachen: null }
  assert.equal(zustandErfasst(leer), false); assert.equal(zustandErfasst(leer, [{ art: 'tacho' }]), false)
  assert.equal(zustandErfasst(leer, [{ art: 'annahme' }]), true); assert.equal(zustandErfasst({ ...leer, tank: 0 }), true)
})
