import { useState } from 'react'
import { supabase, q } from '../supabase'
import { Badge, Btn, Card, Page, Stat, Stueckweise, Table, useAction, useDialog } from '../ui'
import { FELDER, autoZuordnung, kundenSchluessel, leseTabelle, teileName, wandleZeile } from '../lib/datenuebernahme'
import { importTreffer } from '../lib/fahrzeugtreffer'
import { dateiLesen } from '../lib/dateilesen'
import { bestandsDifferenz, blockweise } from '../lib/bloecke'

const ARTEN = {
  kunde: { titel: 'Kunden (mit Fahrzeugen)', typen: ['kunde', 'fahrzeug'], text: 'Eine Zeile je Kunde oder je Fahrzeug. Stehen Fahrzeugspalten in der Datei, werden die Fahrzeuge gleich mit angelegt.' },
  fahrzeug: { titel: 'Nur Fahrzeuge', typen: ['fahrzeug'], text: 'Für eine eigene Fahrzeugliste. Die Kunden müssen schon da sein – zugeordnet wird über die alte Kundennummer oder den Namen.' },
  artikel: { titel: 'Artikel & Lagerbestand', typen: ['artikel'], text: 'Teile, Öle, Reifen, Arbeitswerte. Eine Bestandsspalte wird als Anfangsbestand gebucht.' },
}
const nur = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ''))
const BLOCK = 100
const tabelle = (t) => ({
  vorhandene: async (ids) => (await q(supabase.from(t).select('id').in('id', ids))).map((x) => x.id),
  einfuegen: (zeilen) => q(supabase.from(t).insert(zeilen)),
})

export default function Datenuebernahme() {
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [art, setArt] = useState(null)
  const [tab, setTab] = useState(null)
  const [datei, setDatei] = useState('')
  const [zu, setZu] = useState({})
  const [pruefung, setPruefung] = useState(null)
  const [modus, setModus] = useState('ueberspringen')
  const [fortschritt, setFortschritt] = useState(null)
  const [ergebnis, setErgebnis] = useState(null)

  const neu = () => { setArt(null); setTab(null); setPruefung(null); setErgebnis(null); setFortschritt(null) }

  const laden = (a, f) => run(async () => {
    const t = leseTabelle(await dateiLesen(f, 'tabelle'))
    if (!t.zeilen.length) throw new Error('Die Datei enthält keine Datenzeilen.')
    setArt(a); setTab(t); setDatei(f.name); setZu(autoZuordnung(t.kopf, ARTEN[a].typen)); setPruefung(null); setErgebnis(null)
  })

  /* ---------- Prüfen ---------- */
  const pruefen = () => run(async () => {
    const typen = ARTEN[art].typen
    const zeilen = tab.zeilen.map((z, i) => ({ nr: i + 1, ...wandleZeile(z, zu, typen) }))
    const res = { zeilen, kunden: [], fahrzeuge: [], artikel: [], fehler: zeilen.filter((z) => z.fehler.length), hinweise: zeilen.filter((z) => z.hinweise.length) }
    const ok = zeilen.filter((z) => !z.fehler.length)

    if (typen.includes('kunde')) {
      const vorhanden = await q(supabase.from('kunde').select('id, kundennr, alt_nr, email, vorname, nachname, firmenname, plz').limit(20000))
      const map = new Map()
      for (const z of ok) {
        const s = kundenSchluessel(z.kunde)
        if (!map.has(s)) {
          const k = z.kunde
          const treffer = vorhanden.find((v) => (k.alt_nr && v.alt_nr === k.alt_nr) || (k.email && v.email?.toLowerCase() === k.email) ||
            (!k.alt_nr && !k.email && kundenSchluessel({ ...v, alt_nr: null, email: null }) === s))
          map.set(s, { schluessel: s, daten: { ...k }, notizen: new Set(k.notiz ? [k.notiz] : []), vorhanden: treffer || null, fahrzeuge: [] })
        } else if (z.kunde.notiz) map.get(s).notizen.add(z.kunde.notiz)
        if (z.fahrzeug) map.get(s).fahrzeuge.push(z.fahrzeug)
      }
      res.kunden = [...map.values()].map((k) => ({ ...k, daten: { ...k.daten, notiz: [...k.notizen].join(' · ') || null } }))
    }

    if (typen.includes('fahrzeug')) {
      const fz = await q(supabase.from('fahrzeug').select('id, fin, kennzeichen, kunde_id, aktiv').limit(50000))
      if (art === 'fahrzeug') {
        const kunden = await q(supabase.from('kunde').select('id, kundennr, alt_nr, anzeigename').limit(20000))
        for (const z of ok) {
          const ref = (z.kunde_ref || '').trim()
          const n = teileName(ref)
          const umgedreht = (n.firmenname || [n.vorname, n.nachname].filter(Boolean).join(' ')).toLowerCase()
          let kandidaten = kunden.filter((k) => ref && (k.alt_nr === ref || k.kundennr === ref))
          if (!kandidaten.length) kandidaten = kunden.filter((k) => ref && [ref.toLowerCase(), umgedreht].includes(k.anzeigename?.toLowerCase()))
          if (kandidaten.length !== 1) {
            z.fehler.push(!ref ? 'Kein Kunde angegeben' : kandidaten.length ? `Kunde „${ref}“ nicht eindeutig` : `Kunde „${ref}“ nicht gefunden`)
            res.fehler.push(z)
            continue
          }
          res.fahrzeuge.push({ daten: z.fahrzeug, kunde_id: kandidaten[0].id, ...importTreffer(fz, z.fahrzeug, kandidaten[0].id) })
        }
      } else {
        for (const k of res.kunden) k.fahrzeuge = k.fahrzeuge.map((f) => ({ daten: f, ...importTreffer(fz, f, k.vorhanden?.id) }))
      }
    }

    if (typen.includes('artikel')) {
      const vorhanden = await q(supabase.from('artikel').select('id, artikelnr').limit(50000))
      const bestand = await q(supabase.from('v_lagerbestand').select('id, bestand').limit(50000))
      const gesehen = new Set()
      for (const z of ok) {
        if (gesehen.has(z.artikel.artikelnr)) { z.fehler.push(`Artikelnummer ${z.artikel.artikelnr} doppelt in der Datei`); res.fehler.push(z); continue }
        gesehen.add(z.artikel.artikelnr)
        const v = vorhanden.find((x) => x.artikelnr === z.artikel.artikelnr)
        res.artikel.push({ daten: z.artikel, bestand: z.bestand, vorhanden: v || null, istBestand: v ? Number(bestand.find((b) => b.id === v.id)?.bestand || 0) : 0 })
      }
    }
    setPruefung(res)
  })

  /* ---------- Importieren ---------- */
  const importieren = async () => {
    const p = pruefung
    const aktualisieren = modus === 'aktualisieren'
    const zahl = (l) => l.filter((x) => !x.vorhanden || (aktualisieren && !x.fremd)).length
    const anzahl = art === 'artikel' ? zahl(p.artikel) : art === 'fahrzeug' ? zahl(p.fahrzeuge) : zahl(p.kunden) + p.kunden.reduce((s, k) => s + zahl(k.fahrzeuge), 0)
    if (!(await dialog.confirm(`${anzahl} Datensätze ${aktualisieren ? 'anlegen bzw. aktualisieren' : 'neu anlegen'}?\nZeilen mit Fehlern (${p.fehler.length}) werden übersprungen.`, { ok: 'Übernehmen', title: 'Daten übernehmen' }))) return false
    run(async () => {
      const r = { neu: 0, aktualisiert: 0, uebersprungen: 0, fahrzeugeNeu: 0, fahrzeugeAkt: 0, bestand: 0 }
      const schritt = (t, i, n) => setFortschritt({ text: t, prozent: Math.round((i / Math.max(n, 1)) * 100) })

      if (art === 'kunde') {
        r.neu = await blockweise(p.kunden.filter((k) => !k.vorhanden), (k) => nur(k.daten), tabelle('kunde'), { block: BLOCK, fortschritt: (i, n) => schritt('Lege Kunden an …', i, n) })
        for (const k of p.kunden.filter((x) => x.vorhanden)) {
          k.id = k.vorhanden.id
          if (aktualisieren) { await q(supabase.from('kunde').update(nur({ ...k.daten, typ: undefined })).eq('id', k.id)); r.aktualisiert++ } else r.uebersprungen++
        }
        const fz = p.kunden.flatMap((k) => k.fahrzeuge.map((f) => Object.assign(f, { kunde_id: k.id })))
        await fahrzeugeSchreiben(fz, aktualisieren, r, schritt)
      }

      if (art === 'fahrzeug') await fahrzeugeSchreiben(p.fahrzeuge, aktualisieren, r, schritt)

      if (art === 'artikel') {
        r.neu = await blockweise(p.artikel.filter((a) => !a.vorhanden), (a) => nur(a.daten), tabelle('artikel'), { block: BLOCK, fortschritt: (i, n) => schritt('Lege Artikel an …', i, n) })
        for (const a of p.artikel.filter((x) => x.vorhanden)) {
          a.id = a.vorhanden.id
          if (aktualisieren) { await q(supabase.from('artikel').update(nur({ ...a.daten, kategorie: undefined })).eq('id', a.id)); r.aktualisiert++ } else r.uebersprungen++
        }
        const ist = new Map((await q(supabase.from('v_lagerbestand').select('id, bestand').limit(50000))).map((b) => [b.id, b.bestand]))
        const buchungen = p.artikel
          .filter((a) => a.bestand !== undefined && (!a.vorhanden || aktualisieren) && !['arbeit', 'fremdleistung', 'gebuehr'].includes(a.daten.kategorie))
          .map((a) => ({ artikel_id: a.id, menge: bestandsDifferenz(a.bestand, ist.get(a.id)), art: 'inventur', ek_netto: a.daten.ek_netto, bemerkung: `Anfangsbestand aus Datenübernahme (${datei})` }))
          .filter((b) => b.menge !== 0)
        for (let i = 0; i < buchungen.length; i += BLOCK) {
          schritt('Buche Anfangsbestände …', i, buchungen.length)
          await q(supabase.from('lagerbewegung').insert(buchungen.slice(i, i + BLOCK)))
          r.bestand += buchungen.slice(i, i + BLOCK).length
        }
      }
      setFortschritt(null)
      setErgebnis(r)
    }, 'Datenübernahme abgeschlossen')
  }

  async function fahrzeugeSchreiben(liste, aktualisieren, r, schritt) {
    r.fahrzeugeNeu = await blockweise(liste.filter((f) => !f.vorhanden), (f) => ({ ...nur(f.daten), kunde_id: f.kunde_id }), tabelle('fahrzeug'), { block: BLOCK, fortschritt: (i, n) => schritt('Lege Fahrzeuge an …', i, n) })
    for (const f of liste.filter((x) => x.vorhanden && !x.fremd)) {
      if (aktualisieren) { await q(supabase.from('fahrzeug').update(nur(f.daten)).eq('id', f.vorhanden.id)); r.fahrzeugeAkt++ }
    }
  }

  /* ---------- Darstellung ---------- */
  if (ergebnis) {
    return (
      <Page title="Datenübernahme abgeschlossen">
        <div className="stats">
          <Stat label="Neu angelegt" value={ergebnis.neu} color="gut" />
          {ergebnis.aktualisiert > 0 && <Stat label="Aktualisiert" value={ergebnis.aktualisiert} />}
          {ergebnis.uebersprungen > 0 && <Stat label="Schon vorhanden, übersprungen" value={ergebnis.uebersprungen} />}
          {(ergebnis.fahrzeugeNeu > 0 || ergebnis.fahrzeugeAkt > 0) && <Stat label="Fahrzeuge" value={ergebnis.fahrzeugeNeu} sub={ergebnis.fahrzeugeAkt ? `${ergebnis.fahrzeugeAkt} aktualisiert` : 'neu'} />}
          {ergebnis.bestand > 0 && <Stat label="Anfangsbestände gebucht" value={ergebnis.bestand} />}
        </div>
        <div className="actions">
          <Btn onClick={neu}>Weitere Datei übernehmen</Btn>
          <Btn variant="primary" onClick={() => { window.location.hash = art === 'artikel' ? '#/artikel' : '#/kunden' }}>{art === 'artikel' ? 'Zu den Artikeln' : 'Zu den Kunden'}</Btn>
        </div>
      </Page>
    )
  }

  if (!tab) {
    return (
      <Page title="Datenübernahme" sub="Kunden, Fahrzeuge und Artikel aus dem bisherigen Programm übernehmen (z. B. Centro Faktura, RepDoc, Excel)">
        <div className="grid3">
          {Object.entries(ARTEN).map(([k, a]) => (
            <Card key={k} title={a.titel}>
              <p className="muted" style={{ marginTop: 0 }}>{a.text}</p>
              <label className="btn primary" style={{ display: 'inline-block' }}>
                CSV-Datei wählen
                <input type="file" accept=".csv,.txt,text/csv" hidden aria-label={`CSV für ${a.titel}`}
                  onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) laden(k, f) }} />
              </label>
            </Card>
          ))}
        </div>
        <Card title="So bekommst du die Daten aus dem alten Programm">
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
            <li>Im alten Programm die Kunden- bzw. Artikelliste <b>exportieren</b> („Export“, „Datensicherung als CSV“ oder Liste nach Excel).</li>
            <li>Kommt eine Excel-Datei raus: in Excel <b>Datei → Speichern unter → CSV (Trennzeichen-getrennt)</b>.</li>
            <li>Die Spalten werden automatisch erkannt. Was nicht passt, ordnest du im nächsten Schritt selbst zu.</li>
            <li>Bereits vorhandene Kunden, Fahrzeuge und Artikel werden erkannt – nichts wird doppelt angelegt.</li>
          </ul>
        </Card>
      </Page>
    )
  }

  const typen = ARTEN[art].typen
  const beispiel = (i) => tab.zeilen.find((z) => z[i])?.[i] || ''

  return (
    <Page title={`Datenübernahme: ${ARTEN[art].titel}`} sub={`${datei} · ${tab.zeilen.length} Zeilen · ${tab.kopf.length} Spalten`}
      actions={<Btn onClick={neu}>Andere Datei</Btn>}>
      <Card title="1. Spalten zuordnen" actions={<Btn variant="primary" onClick={pruefen} disabled={busy}>Prüfen</Btn>}>
        {typen.map((t) => (
          <div key={t} style={{ marginBottom: 14 }}>
            {typen.length > 1 && <h3 style={{ margin: '4px 0 8px', fontSize: '.95rem' }}>{t === 'kunde' ? 'Kunde' : 'Fahrzeug'}</h3>}
            <div className="form">
              {FELDER[t].filter((f) => !(art === 'kunde' && f.key === 'kunde_ref')).map((f) => (
                <label key={f.key} className="field">
                  <span>{f.label}</span>
                  <select aria-label={f.label} value={zu[f.key] ?? ''} onChange={(e) => { setZu((x) => ({ ...x, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) })); setPruefung(null) }}>
                    <option value="">— nicht übernehmen —</option>
                    {tab.kopf.map((h, i) => <option key={i} value={i}>{h || `Spalte ${i + 1}`}{beispiel(i) ? ` (z. B. ${beispiel(i).slice(0, 25)})` : ''}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </div>
        ))}
        {(() => {
          const frei = tab.kopf.filter((_, i) => !Object.values(zu).includes(i))
          return frei.length ? <p className="muted" style={{ marginBottom: 0 }}>Nicht übernommene Spalten: {frei.join(', ')}</p> : null
        })()}
      </Card>

      {pruefung && <Pruefung p={pruefung} art={art} modus={modus} setModus={setModus} onImport={importieren} busy={busy} fortschritt={fortschritt} />}
    </Page>
  )
}

function Pruefung({ p, art, modus, setModus, onImport, busy, fortschritt }) {
  const liste = art === 'artikel' ? p.artikel : art === 'fahrzeug' ? p.fahrzeuge : p.kunden
  const neu = liste.filter((x) => !x.vorhanden).length
  const da = liste.length - neu
  const fz = art === 'kunde' ? p.kunden.flatMap((k) => k.fahrzeuge) : []
  const fremde = (art === 'fahrzeug' ? p.fahrzeuge : fz).filter((f) => f.fremd)
  const vorschau = liste.slice(0, 15)
  const name = (d) => d.firmenname || [d.vorname, d.nachname].filter(Boolean).join(' ')

  return (
    <Card title="2. Prüfung">
      <div className="stats">
        <Stat label={art === 'artikel' ? 'Artikel neu' : art === 'fahrzeug' ? 'Fahrzeuge neu' : 'Kunden neu'} value={neu} color="gut" />
        <Stat label="Schon vorhanden" value={da} />
        {art === 'kunde' && <Stat label="Fahrzeuge" value={fz.length} sub={`${fz.filter((f) => f.vorhanden).length} schon vorhanden`} />}
        {art === 'artikel' && <Stat label="Mit Anfangsbestand" value={p.artikel.filter((a) => a.bestand).length} />}
        <Stat label="Zeilen mit Fehler" value={p.fehler.length} color={p.fehler.length ? 'warn' : ''} sub={p.fehler.length ? 'werden übersprungen' : ''} />
      </div>
      {fremde.length > 0 && <div className="hinweis">{fremde.length === 1 ? 'Ein Fahrzeug ist' : `${fremde.length} Fahrzeuge sind`} schon bei einem anderen Kunden hinterlegt und {fremde.length === 1 ? 'wird' : 'werden'} nicht angefasst: {fremde.slice(0, 10).map((f) => f.daten.kennzeichen || f.daten.fin).join(', ')}{fremde.length > 10 ? ' …' : ''}</div>}
      {p.fehler.length > 0 && (
        <details open={p.fehler.length < 6} style={{ marginBottom: 10 }}>
          <summary style={{ cursor: 'pointer', color: 'var(--rot)' }}>{p.fehler.length} Zeilen mit Fehlern</summary>
          <Stueckweise liste={p.fehler} erste={50} als="ul">{(z) => <li key={z.nr}>Zeile {z.nr}: {z.fehler.join(', ')}</li>}</Stueckweise>
        </details>
      )}
      {p.hinweise.length > 0 && (
        <details style={{ marginBottom: 10 }}>
          <summary style={{ cursor: 'pointer' }}>{p.hinweise.length} Hinweise (Daten werden trotzdem übernommen)</summary>
          <Stueckweise liste={p.hinweise} erste={50} als="ul">{(z) => <li key={z.nr}>Zeile {z.nr}: {z.hinweise.join(', ')}</li>}</Stueckweise>
        </details>
      )}

      <Table rows={vorschau.map((x, i) => ({ ...x, id: i }))} cols={art === 'artikel' ? [
        { key: 'nr', label: 'Artikel-Nr.', render: (a) => <span className="mono">{a.daten.artikelnr}</span> },
        { key: 'b', label: 'Bezeichnung', render: (a) => a.daten.bezeichnung },
        { key: 'k', label: 'Kategorie', render: (a) => a.daten.kategorie },
        { key: 'ek', label: 'EK', align: 'r', render: (a) => a.daten.ek_netto?.toFixed(2) },
        { key: 'vk', label: 'VK netto', align: 'r', render: (a) => a.daten.vk_netto?.toFixed(2) ?? '–' },
        { key: 'be', label: 'Bestand', align: 'r', render: (a) => a.bestand ?? '' },
        { key: 's', label: '', render: (a) => a.vorhanden ? <Badge>vorhanden</Badge> : <Badge color="gruen">neu</Badge> },
      ] : art === 'fahrzeug' ? [
        { key: 'kz', label: 'Kennzeichen', render: (f) => f.daten.kennzeichen },
        { key: 'fz', label: 'Fahrzeug', render: (f) => [f.daten.marke, f.daten.modell].filter(Boolean).join(' ') },
        { key: 'fin', label: 'FIN', render: (f) => <span className="mono">{f.daten.fin}</span> },
        { key: 's', label: '', render: (f) => f.vorhanden ? <Badge>vorhanden</Badge> : <Badge color="gruen">neu</Badge> },
      ] : [
        { key: 'alt', label: 'Alt-Nr.', render: (k) => k.daten.alt_nr },
        { key: 'n', label: 'Name', render: (k) => <>{name(k.daten)} {k.daten.typ === 'gewerbe' && <Badge color="blau">Gewerbe</Badge>}</> },
        { key: 'a', label: 'Adresse', render: (k) => [k.daten.strasse, [k.daten.plz, k.daten.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ') },
        { key: 'kontakt', label: 'Kontakt', render: (k) => [k.daten.mobil || k.daten.telefon, k.daten.email].filter(Boolean).join(' · ') },
        { key: 'f', label: 'Fahrzeuge', render: (k) => k.fahrzeuge.map((f) => f.daten.kennzeichen || f.daten.modell).join(', ') },
        { key: 's', label: '', render: (k) => k.vorhanden ? <Badge>vorhanden</Badge> : <Badge color="gruen">neu</Badge> },
      ]} />
      {liste.length > vorschau.length && <p className="muted">… und {liste.length - vorschau.length} weitere</p>}

      <div style={{ display: 'grid', gap: 6, margin: '14px 0' }}>
        <label className="field check" style={{ padding: 0 }}><input type="radio" name="modus" checked={modus === 'ueberspringen'} onChange={() => setModus('ueberspringen')} /><span>Vorhandene Datensätze <b>nicht anfassen</b> (nur Neue anlegen)</span></label>
        <label className="field check" style={{ padding: 0 }}><input type="radio" name="modus" checked={modus === 'aktualisieren'} onChange={() => setModus('aktualisieren')} /><span>Vorhandene mit den Werten aus der Datei <b>aktualisieren</b> (leere Felder bleiben unverändert)</span></label>
      </div>
      {fortschritt && (
        <div style={{ marginBottom: 12 }}>
          <div className="muted">{fortschritt.text} {fortschritt.prozent} %</div>
          <div style={{ height: 6, background: 'var(--line)', borderRadius: 3 }}><div style={{ height: '100%', width: `${fortschritt.prozent}%`, background: 'var(--accent)', borderRadius: 3 }} /></div>
        </div>
      )}
      <div className="actions" style={{ justifyContent: 'flex-end' }}>
        <Btn variant="primary" onClick={onImport} disabled={busy || (!neu && modus === 'ueberspringen' && !fz.some((f) => !f.vorhanden))}>3. Übernehmen</Btn>
      </div>
    </Card>
  )
}
