import test from 'node:test'
import assert from 'node:assert/strict'
import { filtern, neuesTicket, sortiert, ueberfaellig } from '../src/lib/tickets.js'
const t = (nr, o = {}) => ({ nr, titel: `Ticket ${nr}`, status: 'neu', prioritaet: 'normal', ...o })
test('Tickets: Dringendes zuerst, dann Frist, dann Alter', () => {
  assert.deepEqual(sortiert([t(1), t(2, { faellig: '2026-12-24' }), t(3, { prioritaet: 'dringend' }), t(4, { faellig: '2026-12-23' })]).map((x) => x.nr), [3, 4, 2, 1])
  assert.deepEqual(sortiert([t(1, { status: 'erledigt', erledigt_am: '2026-01-01' }), t(2, { status: 'erledigt', erledigt_am: '2026-02-01' })]).map((x) => x.nr), [2, 1])
})
test('Tickets filtern', () => {
  const l = [t(1, { zustaendig: 'a@x.de' }), t(2, { kunde: { anzeigename: 'Müller' } })]
  assert.deepEqual(filtern(l, { wer: 'mir', ich: 'a@x.de' }).map((x) => x.nr), [1])
  assert.deepEqual(filtern(l, { wer: 'frei' }).map((x) => x.nr), [2])
  assert.deepEqual(filtern(l, { text: 'müll' }).map((x) => x.nr), [2])
  assert.deepEqual(filtern(l, { text: 't-1' }).map((x) => x.nr), [1])
})
test('Überfällig nur bei offenen Tickets; Link zum Anlegen', () => {
  assert.equal(ueberfaellig(t(1, { faellig: '2026-12-21' }), '2026-12-22'), true)
  assert.equal(ueberfaellig(t(1, { faellig: '2026-12-22' }), '2026-12-22'), false)
  assert.equal(ueberfaellig(t(1, { faellig: '2026-12-01', status: 'erledigt' }), '2026-12-22'), false)
  assert.equal(neuesTicket({ kunde: 'k1', auftrag: null, titel: 'A & B' }), '/tickets?neu=1&kunde=k1&titel=A+%26+B')
})
