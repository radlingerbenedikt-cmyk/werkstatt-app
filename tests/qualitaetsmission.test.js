import test from 'node:test'
import assert from 'node:assert/strict'
import { QUALITAETSZIELE, ladeQualitaetsstand, schalteQualitaetsziel } from '../src/lib/qualitaetsmission.js'

test('quality challenge loads only known unique goals and tolerates storage errors', () => {
  assert.deepEqual(ladeQualitaetsstand({ getItem: () => '["check","check","unknown"]' }, 'today'), ['check'])
  assert.deepEqual(ladeQualitaetsstand({ getItem: () => { throw Error('blocked') } }, 'today'), [])
  assert.deepEqual(ladeQualitaetsstand({ getItem: () => '{bad json' }, 'today'), [])
})

test('quality challenge toggles a goal and rejects unknown goal identifiers', () => {
  assert.deepEqual(schalteQualitaetsziel([], 'check'), ['check'])
  assert.deepEqual(schalteQualitaetsziel(['check'], 'check'), [])
  assert.deepEqual(schalteQualitaetsziel(['check'], '__proto__'), ['check'])
  assert.equal(QUALITAETSZIELE.reduce((sum, goal) => sum + goal.punkte, 0), 100)
})
