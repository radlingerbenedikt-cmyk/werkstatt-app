import test from 'node:test'
import assert from 'node:assert/strict'
import { schritt } from '../src/useZurueck.js'

const e = (key, tiefe = 0, ort = '#/x', darunter = 0, verbraucht) => ({ key, tiefe, ort, darunter, verbraucht })
test('Zurück schließt das Fenster, überspringt liegen gebliebene Merker und lässt Seitenwechsel in Ruhe', () => {
  assert.equal(schritt(e('a', 1), e('a'), 1), 'schliessen')
  assert.equal(schritt(e('a', 2), e('a', 1), 2), 'schliessen')
  assert.equal(schritt(e('a', 1), e('a'), 0), 'weiter')
  assert.equal(schritt(e('b', 0, '#/y'), e('a', 1), 0), null)          // andere Seite, dort liegt noch ein Merker
  assert.equal(schritt(e('a'), e('a', 1), 0), null)                // vorwärts
  assert.equal(schritt(e('b', 0, '#/t', 1, 'a#/t?id=1'), e('a', 0, '#/t?id=1'), 0), 'weiter') // Adresse beim Schließen ersetzt
  assert.equal(schritt(e('b', 0, '#/t', 1, 'a#/t?id=1'), e('c', 0, '#/y'), 0), null)
  assert.equal(schritt(e('', 1, '#/kunden'), e('', 0, '#/artikel'), 0), null)   // Adresse eingetippt, beide ohne Schlüssel
})
