import test from 'node:test'
import assert from 'node:assert/strict'
import { adresseOk, icsLesen } from '../supabase/functions/kalender-abrufen/ics.js'
import { abrufenAlle, einKalender } from '../supabase/functions/kalender-abrufen/abruf.js'

const V = Date.parse('2027-01-01T00:00:00Z'), B = Date.parse('2027-12-31T00:00:00Z')
const kal = (...ev) => ['BEGIN:VCALENDAR', 'X-WR-TIMEZONE:Europe/Berlin', ...ev.flatMap((e, i) => ['BEGIN:VEVENT', ...(e.some((z) => z.startsWith('UID')) ? [] : [`UID:t${i}@google.com`]), ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')
const starts = (t, v = V, b = B) => icsLesen(t, v, b).map((x) => x.start.slice(0, 16))

test('Adresse: nur die iCal-Adresse von Google', () => {
  for (const a of ['https://calendar.google.com/calendar/ical/werkstatt%40gmail.com/private-0123456789abcdef0123456789abcdef/basic.ics', 'https://calendar.google.com/calendar/ical/abc%40group.calendar.google.com/public/basic.ics']) assert.ok(adresseOk(a), a)
  for (const a of ['http://calendar.google.com/calendar/ical/a%40b.de/public/basic.ics', 'https://calendar.google.com.boese.de/calendar/ical/a%40b.de/public/basic.ics', 'https://calendar.google.com@10.0.0.1/calendar/ical/abc/public/basic.ics',
    'https://calendar.google.com/calendar/ical/../../x/public/basic.ics', 'https://calendar.google.com/calendar/ical/abc/public/basic.ics?u=http://10.0.0.1', 'https://localhost/calendar/ical/abc/public/basic.ics', 'https://calendar.google.com/calendar/embed?src=abc', '', null, 5]) assert.ok(!adresseOk(a), String(a))
})
test('Einzeltermin: Zeitzonen, Sommerzeit, Sonderzeichen, umgebrochene Zeilen, Erinnerung stört nicht', () => {
  const l = icsLesen(kal(['DTSTART;TZID=Europe/Berlin:20270115T090000', 'DTEND;TZID=Europe/Berlin:20270115T103000', 'SUMMARY:TÜV\\, Prüfer kommt\\nHalle', ' \u0020zwei', 'LOCATION:Hof\\; hinten', 'BEGIN:VALARM', 'SUMMARY:Alarm', 'END:VALARM'],
    ['DTSTART:20270715T070000Z', 'DURATION:PT45M', 'SUMMARY:Sommer', 'TRANSP:TRANSPARENT'], ['DTSTART:20270716T090000', 'DTEND:20270716T100000'], ['DTSTART:20270717T070000Z', 'SUMMARY:weg', 'STATUS:CANCELLED']), V, B)
  assert.equal(l.length, 3)
  assert.deepEqual([l[0].start, l[0].ende, l[0].titel, l[0].ort, l[0].belegt, l[0].ganztags], ['2027-01-15T08:00:00.000Z', '2027-01-15T09:30:00.000Z', 'TÜV, Prüfer kommt Halle zwei', 'Hof; hinten', true, false])
  assert.deepEqual([l[1].ende, l[1].belegt], ['2027-07-15T07:45:00.000Z', false]); assert.deepEqual([l[2].start, l[2].titel], ['2027-07-16T07:00:00.000Z', '(ohne Titel)'])
})
test('Ganztägig: mehrere Tage, auch über die Zeitumstellung', () => {
  const l = icsLesen(kal(['DTSTART;VALUE=DATE:20270327', 'DTEND;VALUE=DATE:20270330', 'SUMMARY:Messe'], ['DTSTART;VALUE=DATE:20270501']), V, B)
  assert.deepEqual([l[0].start, l[0].ende, l[0].ganztags], ['2027-03-26T23:00:00.000Z', '2027-03-29T22:00:00.000Z', true]); assert.equal(l[1].ende, '2027-05-01T22:00:00.000Z')
})
test('Serien: täglich, wöchentlich, monatlich, jährlich', () => {
  const s = (d, r) => starts(kal([`DTSTART;TZID=Europe/Berlin:${d}`, 'DURATION:PT1H', `RRULE:${r}`]))
  assert.deepEqual(s('20270325T080000', 'FREQ=DAILY;INTERVAL=2;COUNT=3'), ['2027-03-25T07:00', '2027-03-27T07:00', '2027-03-29T06:00'])   // 8 Uhr bleibt 8 Uhr
  assert.deepEqual(s('20270106T080000', 'FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270118T070000Z'), ['2027-01-06T07:00', '2027-01-11T07:00', '2027-01-13T07:00', '2027-01-18T07:00'])
  assert.deepEqual(s('20270106T080000', 'FREQ=WEEKLY;INTERVAL=2;COUNT=2'), ['2027-01-06T07:00', '2027-01-20T07:00'])
  assert.deepEqual(s('20270131T080000', 'FREQ=MONTHLY;COUNT=3'), ['2027-01-31T07:00', '2027-03-31T06:00', '2027-05-31T06:00'])
  assert.deepEqual(s('20270112T080000', 'FREQ=MONTHLY;BYDAY=2TU;COUNT=2'), ['2027-01-12T07:00', '2027-02-09T07:00'])
  assert.deepEqual(s('20270129T080000', 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=2'), ['2027-01-29T07:00', '2027-02-26T07:00'])
  assert.deepEqual(s('20270131T080000', 'FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=2'), ['2027-01-31T07:00', '2027-02-28T07:00'])
  assert.deepEqual(s('20200229T080000', 'FREQ=YEARLY'), []); assert.deepEqual(s('19900520T080000', 'FREQ=YEARLY'), ['2027-05-20T06:00'])
  assert.deepEqual(s('20270101T080000', 'FREQ=WEEKLY;BYDAY=FR;UNTIL=20270108'), ['2027-01-01T07:00', '2027-01-08T07:00'])
  assert.equal(s('20270101T080000', 'FREQ=SECONDLY').length, 1)
})
test('Serie: gelöschte, verschobene und abgesagte Einzeltermine', () => {
  const l = starts(kal(['UID:s', 'DTSTART;TZID=Europe/Berlin:20270104T080000', 'DURATION:PT1H', 'RRULE:FREQ=WEEKLY;COUNT=5', 'EXDATE;TZID=Europe/Berlin:20270111T080000'],
    ['UID:s', 'RECURRENCE-ID;TZID=Europe/Berlin:20270118T080000', 'DTSTART;TZID=Europe/Berlin:20270119T100000', 'DURATION:PT1H'], ['UID:s', 'RECURRENCE-ID;TZID=Europe/Berlin:20270125T080000', 'DTSTART;TZID=Europe/Berlin:20270125T080000', 'STATUS:CANCELLED']))
  assert.deepEqual(l, ['2027-01-04T07:00', '2027-01-19T09:00', '2027-02-01T07:00'])
})
test('Fenster, Obergrenze, kaputte Dateien', () => {
  assert.equal(starts(kal(['DTSTART:20261231T230000Z', 'DTEND:20270101T010000Z'])).length, 1); assert.equal(starts(kal(['DTSTART:20261231T230000Z', 'DTEND:20270101T000000Z'])).length, 0)
  assert.equal(icsLesen(kal(['DTSTART:20270101T070000Z', 'RRULE:FREQ=DAILY']), V, B, { hoechstens: 50 }).length, 50)
  assert.throws(() => icsLesen('<html>Anmelden</html>', V, B), /keine Kalenderdatei/)
  assert.deepEqual(starts(kal(['DTSTART:quatsch'], ['SUMMARY:ohne Beginn'], ['DTSTART:20271399T000000Z'])), [])
  const t0 = Date.now(); starts(kal(...Array.from({ length: 300 }, () => ['DTSTART:20150101T070000Z', 'RRULE:FREQ=DAILY']))); assert.ok(Date.now() - t0 < 20000)
})

const ADR = 'https://calendar.google.com/calendar/ical/test%40gmail.com/private-0123456789abcdef/basic.ics'
test('Abruf: ein Fehler hält die anderen nicht auf, die Adresse steht nie in der Meldung', async () => {
  const ruf = [], optionen = []
  const db = { rpc: async (n, p) => { ruf.push([n, p]); return n === 'kalender_faellig' ? { data: [{ id: 'a', adresse: ADR }, { id: 'b', adresse: ADR.replace('test', 'weg') }, { id: 'c', adresse: ADR.replace('test', 'tot') }, { id: 'd', adresse: 'https://10.0.0.1/x.ics' }] } : { data: p.p_termine?.length || 0 } } }
  const holen = async (u, o) => { optionen.push(o); if (/tot/.test(u)) throw new Error(`fetch ${u}`); return /weg/.test(u) ? new Response('', { status: 404 }) : new Response(kal(['DTSTART:20270115T080000Z', 'SUMMARY:Da'])) }
  assert.deepEqual(await abrufenAlle({ db, holen, jetzt: Date.parse('2027-01-10T00:00:00Z') }), { kalender: 4, termine: 1, fehler: 3 })
  const ab = Object.fromEntries(ruf.slice(1).map(([, p]) => [p.p_quelle, p]))
  assert.equal(ab.a.p_termine[0].titel, 'Da'); assert.match(ab.b.p_fehler, /neu kopieren/); assert.match(ab.c.p_fehler, /antwortet gerade nicht/); assert.match(ab.d.p_fehler, /keine iCal-Adresse/)
  assert.ok(!/private-|10\.0/.test(JSON.stringify([ab.b.p_fehler, ab.c.p_fehler, ab.d.p_fehler]))); assert.equal(optionen.length, 3); assert.ok(optionen.every((o) => o.redirect === 'manual'))
})
test('Abruf: Umleitung und übergroße Datei werden abgelehnt', async () => {
  await assert.rejects(einKalender(ADR, async () => new Response(null, { status: 302, headers: { location: 'http://10.0.0.1/' } })), /Fehler \(302\)/)
  const viel = new Uint8Array(1024 * 1024); let n = 0
  await assert.rejects(einKalender(ADR, async () => new Response(new ReadableStream({ pull(c) { n++; c.enqueue(viel) } }))), /zu groß/); assert.ok(n < 14)
})

test('Alte Serien kosten kaum Rechenzeit, zählen aber richtig mit', () => {
  const viele = Array.from({ length: 40 }, (_, i) => [`UID:v${i}`, `DTSTART;TZID=Europe/Berlin:20120102T0${i % 9}0000`, 'DURATION:PT1H', 'RRULE:FREQ=DAILY'])
  const cpu = process.cpuUsage(), l = icsLesen(kal(...viele), V, V + 20 * 86400000), c = process.cpuUsage(cpu)
  assert.equal(l.length, 800); assert.ok((c.user + c.system) / 1000 < 1500, `${(c.user + c.system) / 1000} ms`)
  const s = (r, d = 'PT1H') => starts(kal(['DTSTART;TZID=Europe/Berlin:20261201T080000', `DURATION:${d}`, `RRULE:${r}`]))
  assert.deepEqual(s('FREQ=DAILY;COUNT=33'), ['2027-01-01T07:00', '2027-01-02T07:00'])     // 1. Dezember ist der erste von 33
  assert.deepEqual(s('FREQ=DAILY;COUNT=5'), []); assert.deepEqual(s('FREQ=DAILY;UNTIL=20261205T230000Z'), [])
  assert.deepEqual(s('FREQ=MONTHLY;COUNT=1', 'P40D'), ['2026-12-01T07:00'])                // lang: ragt noch in den Zeitraum
})
test('Ein kaputter Eintrag oder ein Emoji am Rand hält den Rest nicht auf', () => {
  const l = icsLesen(kal([`UID:u\u0001😀`, 'DTSTART:20270201T080000Z', `SUMMARY:${'a'.repeat(199)}😀😀`], ['DTSTART:20270202T080000Z', 'DURATION:P99999999999W'], ['DTSTART:20270203T080000Z', 'SUMMARY:gut']), V, B)
  assert.deepEqual(l.map((x) => x.start.slice(0, 10)), ['2027-02-01', '2027-02-03'])
  assert.equal([...l[0].titel].length, 200); assert.ok(l.every((x) => x.titel.isWellFormed() && x.schluessel.isWellFormed() && !/[\u0000-\u001f]/.test(x.schluessel)))
})
test('Zu viele Termine: Vergangenes fällt zuerst weg, nicht die nächsten Tage', () => {
  const l = icsLesen(kal(['DTSTART:20270101T080000Z', 'RRULE:FREQ=DAILY']), V, B, { hoechstens: 10, jetzt: Date.parse('2027-06-01T12:00:00Z') })
  assert.deepEqual([l.length, l[0].start.slice(0, 10), l[9].start.slice(0, 10)], [10, '2027-06-01', '2027-06-10'])
})
test('Lässt sich nichts speichern, steht das am Kalender', async () => {
  const ruf = [], db = { rpc: async (n, p) => { ruf.push([n, p]); return n === 'kalender_faellig' ? { data: [{ id: 'a', adresse: ADR }] } : p.p_termine ? { error: { code: '22P05', message: 'geheim' } } : { data: 0 } } }
  const e = await abrufenAlle({ db, jetzt: V, holen: async () => new Response(kal(['DTSTART:20270102T080000Z'])) })
  assert.equal(e.fehler, 1); assert.match(ruf.at(-1)[1].p_fehler, /nicht speichern/); assert.equal(ruf.at(-1)[1].p_termine, null)
})
