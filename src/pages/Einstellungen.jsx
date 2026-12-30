import { bicText } from '../lib/eingabe'
import { bicFehler, emailFehler, ibanFehler, plzFehler, pruefen, telefonFehler, ustIdFehler, zwischen } from '../lib/gueltig'
import IbanEin from '../IbanEin'
import { Mitarbeiter, Plaetze } from '../WerkstattEinrichten'
import SkinWahl from '../SkinWahl'
import MenueOrdnen from '../MenueOrdnen'
import { Ungespeichert, useMerkForm } from '../useMerkForm'
import { useRechte } from '../Rechte'
import { zahlOder } from '../lib/zahl'
import { csvExport } from '../lib/csv'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { einrichtungsCheck } from '../lib/freigabe'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import EndkontrolleEinstellung from '../EndkontrolleEinstellung'
import { TerminErinnerungSchalter } from '../TerminErinnerung'
import { Field, Btn, Card, In, Page, Table, useAction, useFeldFehler, useLoad, Loading, Badge, MehrZeigen } from '../ui'
import { clean, datumZeit, download, isoDatum, pick } from '../lib/format'
import { TestMailButton, signatur } from '../MailVersand'
import PushEinstellungen from '../PushEinstellungen'
import Datensicherung from '../Datensicherung'
import { RechnungsAblage } from '../RechnungsAblage'
import AppFehler from '../AppFehler'
import PortalAussehen from '../PortalAussehen'
import Zugaenge from '../Zugaenge'
import { ThemeSchalter } from '../Icon'
import { saetzeLesen, ustSaetze } from '../lib/steuer'
import { setUhrLaeuftMit, uhrLaeuftMit } from '../lib/stempel'
import { useAendern } from '../useAendern'

const ARBEITSTAGE = ['mo','di','mi','do','fr','sa','so']
const ARBEITSFELDER = ARBEITSTAGE.map(d => `arbeitszeit_${d}`)
const PLANFELDER = ['plan_fixkosten_monat','plan_unternehmer_stunde','plan_ueberschuss_monat','plan_arbeitswochen_jahr']
const FELDER = ['name', 'inhaber', 'geschaeftsfuehrer', 'strasse', 'plz', 'ort', 'telefon', 'email', 'web',
  'steuernummer', 'ust_id', 'handelsregister', 'iban', 'bic', 'bank', 'kleinunternehmer', 'standard_ust', 'ust_saetze',
  'standard_zahlungsziel_tage', 'stundensatz_netto', 'aufschlag_teile_prozent', 'aufschlag_kooperation_prozent', 'email_signatur',
  'mahn_frist_tage', 'mahn_gebuehr_2', 'mahn_gebuehr_3', 'basiszinssatz', 'mahn_pauschale_b2b',
  'bewertung_link', 'erinnerung_hu_tage', 'bewertung_nach_tage', 'oeffnungszeiten', 'kostensatz_stunde', 'sicherung_tage', 'ziel_umsatz_tag', 'ziel_rohertrag_monat', 'ziel_stunden_tag', ...ARBEITSFELDER, ...PLANFELDER]
const ZAHLEN = ['standard_ust', 'standard_zahlungsziel_tage', 'stundensatz_netto', 'aufschlag_teile_prozent', 'aufschlag_kooperation_prozent',
  'mahn_frist_tage', 'mahn_gebuehr_2', 'mahn_gebuehr_3', 'basiszinssatz', 'erinnerung_hu_tage', 'bewertung_nach_tage', 'kostensatz_stunde', 'sicherung_tage', 'ziel_umsatz_tag', 'ziel_rohertrag_monat', 'ziel_stunden_tag', ...ARBEITSFELDER, ...PLANFELDER]

const FIRMA_PRUEFEN = [['plz', 'PLZ', plzFehler], ['telefon', 'Telefon', telefonFehler], ['email', 'E-Mail', emailFehler], ['ust_id', 'USt-IdNr.', ustIdFehler], ['iban', 'IBAN', ibanFehler], ['bic', 'BIC', bicFehler]]
/** Dieselben Grenzen wie in der Datenbank (084), hier mit der Meldung am Feld */
const GRENZEN = {
  standard_ust: ['Standard-USt (%)', 0, 30], standard_zahlungsziel_tage: ['Zahlungsziel (Tage)', 0, 365], stundensatz_netto: ['Stundensatz', 0, 1000], kostensatz_stunde: ['Eigene Kosten je Stunde', 0, 1000],
  aufschlag_teile_prozent: ['Aufschlag Endkunde (%)', -100, 1000], aufschlag_kooperation_prozent: ['Aufschlag Kooperationspartner (%)', -100, 1000],
  mahn_frist_tage: ['Zahlungsfrist (Tage)', 1, 365], mahn_gebuehr_2: ['Gebühr 1. Mahnung', 0, 100], mahn_gebuehr_3: ['Gebühr letzte Mahnung', 0, 100], basiszinssatz: ['Basiszinssatz (%)', -5, 20],
  erinnerung_hu_tage: ['HU-Erinnerung (Tage)', 0, 365], bewertung_nach_tage: ['Bewertung fragen nach (Tagen)', 0, 365],
}
const grenze = (k) => zwischen(GRENZEN[k][1], GRENZEN[k][2])

/** Gliederung am PC: links die Bereiche, rechts der gewählte. Am Handy klappen dieselben Bereiche auf */
const GRUPPEN = [
  ['Betrieb', [['firma', 'Firma'], ['preise', 'Preise und Steuern'], ['werkstatt', 'Werkstatt einrichten'], ['planung', 'Arbeitszeit und Planung']]],
  ['Kunden', [['kunden', 'Kunden und E-Mail'], ['mahnung', 'Mahnungen']]],
  ['Team und Sicherheit', [['sicherheit', 'Zugänge und Rechte'], ['sicherung', 'Datensicherung'], ['pruefung', 'Prüfung und Protokoll']]],
  ['Für dich', [['menue', 'Menü ordnen'], ['geraet', 'Dieses Gerät']]],
]
const WOANDERS = [['/plan?r=einstellungen', 'Online-Termine und Google Kalender'], ['/pakete', 'Speisekarte und Pakete'], ['/datenschutz', 'Datenschutz']]
const Gewaehlt = createContext('firma')

export default function Einstellungen() {
  const darf = useRechte()
  const [params, setParams] = useSearchParams(), wunsch = params.get('b')
  const gewaehlt = GRUPPEN.some(([, l]) => l.some(([k]) => k === wunsch)) ? wunsch : 'firma'
  const { firma, reloadFirma } = useFirma()
  const merk = useMerkForm('einstellungen', firma || {
    standard_ust: 19, standard_zahlungsziel_tage: 14, aufschlag_teile_prozent: 30, aufschlag_kooperation_prozent: 15,
  }), { f, set } = merk
  const aendern = useAendern(firma && merk.alt)
  const [run, busy] = useAction()

  const speichern = () => run(async () => {
    if (!f.name) throw new Error('Firmenname fehlt')
    pruefen([...FIRMA_PRUEFEN, ...Object.entries(GRENZEN).map(([k, [name, von, bis]]) => [k, name, zwischen(von, bis)])].map(([k, name, fn]) => [name, f[k], fn, firma?.[k] ?? '']))
    for (const k of ['ziel_umsatz_tag', 'ziel_rohertrag_monat', 'ziel_stunden_tag']) {
      if (f[k] != null && f[k] !== '' && (!Number.isFinite(zahlOder(f[k], NaN)) || zahlOder(f[k], NaN) <= 0 || (k === 'ziel_stunden_tag' && zahlOder(f[k], NaN) > 24))) throw new Error('Bitte gültige positive Ziele eingeben (Arbeitsstunden höchstens 24).')
    }
    for (const k of ARBEITSFELDER) {
      if (f[k] != null && f[k] !== '' && (!Number.isFinite(zahlOder(f[k], NaN)) || zahlOder(f[k], NaN) < 0 || zahlOder(f[k], NaN) > 24)) throw new Error('Arbeitszeit muss zwischen 0 und 24 Stunden liegen.')
    }
    for (const k of PLANFELDER) {
      const v = zahlOder(f[k], NaN)
      if (f[k] != null && f[k] !== '' && (!Number.isFinite(v) || v < 0 || (k === 'plan_arbeitswochen_jahr' && (v <= 0 || v > 52)))) throw new Error('Bitte gültige Planwerte eingeben (Arbeitswochen über 0 bis 52).')
    }
    const saetze = Array.isArray(f.ust_saetze) || f.ust_saetze == null ? ustSaetze(firma) : saetzeLesen(f.ust_saetze)
    const daten = { ...clean(pick(f, FELDER), ZAHLEN), ust_saetze: saetze }
    for (const k of [...ARBEITSFELDER, ...PLANFELDER]) if (f[k] == null || f[k] === '') daten[k] = null
    const stand = { geaendert_am: new Date().toISOString() }
    if (firma) { if (!(await aendern('firma', daten, stand))) return false }
    else await q(supabase.from('firma').insert({ ...daten, ...stand, id: 1 }))
    await reloadFirma()   // erst die neuen Werte, dann „gespeichert“: Sonst zeigt schnelles Zurückkommen die alten
    merk.gespeichert(f)
  }, 'Firmendaten gespeichert')

  const darstellung = (
    <Card title="Darstellung">
      <div className="zeile-zwischen" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="muted">Alles hier gilt nur für dieses Gerät.</span>
        <ThemeSchalter flaeche />
      </div>
      <SkinWahl />
    </Card>
  )
  if (firma && !darf('einstellungen')) {
    return <Page title="Einstellungen" sub="Dein Konto und dieses Gerät"><Zugaenge /><MenueOrdnen />{darstellung}<PushEinstellungen /></Page>
  }

  return (
    <Gewaehlt.Provider value={gewaehlt}>
    <Page title="Einstellungen" sub="Firmendaten erscheinen auf jeder Rechnung">
      {!firma && <div className="hinweis">Willkommen! Bitte zuerst die Firmendaten eintragen.</div>}
      <Ungespeichert {...merk} speichern={speichern} busy={busy} />
      <Einrichtung punkte={einrichtungsCheck(firma || {})} />
      <div className="einst-raster">
      <Menue gewaehlt={gewaehlt} firma={firma} waehlen={(b) => setParams({ b }, { replace: true })} />
      <div>
      <Bereich id="firma" titel="Firma" text="Anschrift, Steuernummer, Bank" auf={!firma}>
      <Card title="Firma" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
        <div className="form">
          <In f={f} set={set} k="name" label="Firmenname *" />
          <In f={f} set={set} k="inhaber" label="Inhaber" />
          <In f={f} set={set} k="geschaeftsfuehrer" label="Geschäftsführer (bei GmbH Pflicht)" />
          <In f={f} set={set} k="strasse" label="Straße" />
          <In f={f} set={set} k="plz" label="PLZ" pruefe={plzFehler} />
          <In f={f} set={set} k="ort" label="Ort" />
          <In f={f} set={set} k="telefon" label="Telefon" pruefe={telefonFehler} />
          <In f={f} set={set} k="email" label="E-Mail" pruefe={emailFehler} />
          <In f={f} set={set} k="web" label="Website" />
          <In f={f} set={set} k="steuernummer" label="Steuernummer" />
          <In f={f} set={set} k="ust_id" label="USt-IdNr." pruefe={ustIdFehler} />
          <In f={f} set={set} k="handelsregister" label="Handelsregister" hint="z. B. AG Traunstein HRB 12345" />
          <IbanFeld value={f.iban} onChange={set('iban')} />
          <In f={f} set={set} k="bic" label="BIC" pruefe={bicFehler} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} onBlur={() => set('bic')(bicText(f.bic))} />
          <In f={f} set={set} k="bank" label="Bank" />
        </div>
      </Card>
      </Bereich>
      <Bereich id="preise" titel="Preise und Steuern" text="Stundensatz, Aufschläge, Ziele">
      <Card title="Preise & Steuern" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
        <div className="form">
          <In f={f} set={set} k="stundensatz_netto" pruefe={grenze('stundensatz_netto')} label="Stundensatz netto (€)" inputMode="decimal" />
          <In f={f} set={set} k="kostensatz_stunde" pruefe={grenze('kostensatz_stunde')} label="Eigene Kosten je Stunde (€)" inputMode="decimal" hint="Für die Nachkalkulation: was dich eine Arbeitsstunde kostet (Lohn/Unternehmerlohn, Miete, Werkzeug …)" />
          <In f={f} set={set} k="ziel_umsatz_tag" label="Tagesziel Umsatz netto (€)" inputMode="decimal" hint="Leer lassen, wenn kein Ziel festgelegt ist." />
          <In f={f} set={set} k="ziel_rohertrag_monat" label="Monatsziel Rohertrag (€)" inputMode="decimal" />
          <In f={f} set={set} k="ziel_stunden_tag" label="Tagesziel verkaufte Stunden" inputMode="decimal" />
          <In f={f} set={set} k="aufschlag_teile_prozent" pruefe={grenze('aufschlag_teile_prozent')} label="Aufschlag Endkunde (%)" inputMode="decimal" hint="Auf EK, wenn kein fester VK" />
          <In f={f} set={set} k="aufschlag_kooperation_prozent" pruefe={grenze('aufschlag_kooperation_prozent')} label="Aufschlag Kooperationspartner (%)" inputMode="decimal" />
          <In f={f} set={set} k="standard_ust" pruefe={grenze('standard_ust')} label="Standard-USt (%)" inputMode="decimal" />
          <label className="field"><span>Auswählbare Steuersätze (%)</span><input aria-label="Auswählbare Steuersätze" value={Array.isArray(f.ust_saetze) || f.ust_saetze == null ? ustSaetze(f).join('; ').replace(/\./g, ',') : f.ust_saetze} onChange={set('ust_saetze')} /><small>Mit Strichpunkt trennen, z. B. 19; 7; 0</small></label>
          <In f={f} set={set} k="standard_zahlungsziel_tage" pruefe={grenze('standard_zahlungsziel_tage')} label="Zahlungsziel (Tage)" inputMode="numeric" />
          <In f={f} set={set} k="kleinunternehmer" type="checkbox" label="Kleinunternehmer (§ 19 UStG)" />
        </div>
      </Card>
      </Bereich>
      {firma && <Bereich id="werkstatt" titel="Werkstatt einrichten" text="Bühnen, Mitarbeiter, Endkontrolle">
      <Plaetze />
      <Mitarbeiter />
      <EndkontrolleEinstellung />
      </Bereich>}
      <Bereich id="planung" titel="Arbeitszeit und Planung" text="Stunden pro Tag, Fixkosten">
      <Card title="Arbeitszeit pro Woche" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
        <p className="muted">Netto-Anwesenheitszeit ohne Pausen. 0 = frei, leer = nicht festgelegt. Feiertage und Betriebsruhe werden automatisch berücksichtigt.</p>
        <div className="form">{ARBEITSFELDER.map((k,i)=><In key={k} f={f} set={set} k={k} label={['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'][i]+' (Stunden)'} inputMode="decimal" />)}</div>
      </Card>
      <Card title="Unternehmerplanung" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
        <p className="muted">Fixkosten ohne separat kalkulierten Unternehmerlohn. Leer = nicht festgelegt.</p>
        <div className="form">{PLANFELDER.map((k,i)=><In key={k} f={f} set={set} k={k} label={['Fixkosten pro Monat (€)','Unternehmerlohn je Anwesenheitsstunde (€)','Gewünschter Überschuss pro Monat (€)','Arbeitswochen pro Jahr'][i]} inputMode="decimal" />)}</div>
      </Card>
      </Bereich>
      <Bereich id="menue" titel="Menü ordnen" text="Reihenfolge, Gruppen, Leiste am Handy">
      <MenueOrdnen />
      </Bereich>
      <Bereich id="geraet" titel="Dieses Gerät" text="Aussehen, hell und dunkel, Push-Nachrichten">
      {darstellung}
      <Card title="Stempeluhr an diesem Gerät"><UhrMitStatus /></Card>
      {firma && <PushEinstellungen />}
      </Bereich>
      <Bereich id="kunden" titel="Kunden und E-Mail" text="Erinnerungen, Bewertungen, Signatur">
      <Card title="Kunden binden" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
        <div className="form">
          <In f={f} set={set} k="bewertung_link" label="Google-Bewertungslink" wide hint="Google Unternehmensprofil → „Bewertungen erhalten“ → Link kopieren" />
          <In f={f} set={set} k="oeffnungszeiten" label="Öffnungszeiten (für Mails & Portal)" wide hint="z. B. Mo–Fr 7:30–17:00, Sa 8–12" />
          <In f={f} set={set} k="erinnerung_hu_tage" pruefe={grenze('erinnerung_hu_tage')} label="HU-Erinnerung (Tage vorher)" inputMode="numeric" />
          <In f={f} set={set} k="bewertung_nach_tage" pruefe={grenze('bewertung_nach_tage')} label="Bewertung fragen nach (Tagen)" inputMode="numeric" />
        </div>
      </Card>
      <TerminErinnerungSchalter />
      <PortalAussehen />
      <Card title="E-Mail-Versand" actions={firma && <TestMailButton />}>
        <div className="form">
          <label className="field wide"><span>E-Mail-Signatur (unter jeder Rechnungs-Mail)</span>
            <textarea rows={6} value={f.email_signatur ?? ''} onChange={set('email_signatur')} placeholder={signatur({ ...firma, ...f, email_signatur: null })} aria-label="E-Mail-Signatur" />
            <small>Leer lassen = Standard (siehe grauer Text). Nach Änderung oben „Speichern“ klicken.</small>
          </label>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          Versand läuft über dein Postfach (z. B. Gmail mit App-Passwort, Port 465) oder einen Mail-Dienst. Einrichtung: siehe Anleitung, Abschnitt „E-Mail-Versand“. Mit „Test-Mail an mich senden“ prüfst du, ob alles klappt.
        </p>
      </Card>
      </Bereich>
      <Bereich id="mahnung" titel="Mahnungen" text="Fristen, Gebühren, Zinsen">
      <Card title="Mahnwesen" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
        <div className="form">
          <In f={f} set={set} k="mahn_frist_tage" pruefe={grenze('mahn_frist_tage')} label="Zahlungsfrist je Schreiben (Tage)" inputMode="numeric" />
          <In f={f} set={set} k="mahn_gebuehr_2" pruefe={grenze('mahn_gebuehr_2')} label="Gebühr 1. Mahnung (€)" inputMode="decimal" hint="Privatkunden: nur echte Kosten, üblich 2–5 €" />
          <In f={f} set={set} k="mahn_gebuehr_3" pruefe={grenze('mahn_gebuehr_3')} label="Gebühr letzte Mahnung (€)" inputMode="decimal" hint="Auch hier: Privatkunden nur echte Kosten" />
          <In f={f} set={set} k="basiszinssatz" pruefe={grenze('basiszinssatz')} label="Basiszinssatz § 247 BGB (%)" inputMode="decimal" hint="seit 1.7.2026: 1,52 % – ändert sich zum 1.1. und 1.7. (bundesbank.de)" />
          <In f={f} set={set} k="mahn_pauschale_b2b" type="checkbox" label="40 € Verzugspauschale bei Geschäftskunden (§ 288 Abs. 5 BGB)" />
        </div>
      </Card>
      </Bereich>
      {firma && <Bereich id="sicherheit" titel="Zugänge und Rechte" text="Konten, Rechte, Zwei-Faktor, Geräte">
      <Zugaenge />
      </Bereich>}
      {firma && <Bereich id="sicherung" titel="Datensicherung" text="Sicherung erstellen, Rechnungen in Ordner und Google Drive ablegen, App-Fehler">
      <Datensicherung />
      <RechnungsAblage />
      <AppFehler />
      </Bereich>}
      {firma && <Bereich id="pruefung" titel="Prüfung und Protokoll" text="Hash-Kette, Export, letzte Änderungen">
      {darf('rechnungen') && <Integritaet />}
      {darf('rechnungen') && <Export />}
      <AuditLog />
      </Bereich>}
      </div>
      </div>
    </Page>
    </Gewaehlt.Provider>
  )
}

/** Suche liest die Beschriftungen der Bereiche selbst, sie muss also nie nachgepflegt werden */
function Menue({ gewaehlt, firma, waehlen }) {
  const [suche, setSuche] = useState(''), wort = suche.trim().toLocaleLowerCase('de-DE')
  const text = (k) => document.getElementById(`bereich-${k}`)?.textContent.toLocaleLowerCase('de-DE') || ''
  const passt = ([k, l]) => (firma || !['werkstatt', 'sicherheit', 'sicherung', 'pruefung'].includes(k)) && (!wort || l.toLocaleLowerCase('de-DE').includes(wort) || text(k).includes(wort))
  const gruppen = GRUPPEN.map(([g, l]) => [g, l.filter(passt)]).filter(([, l]) => l.length)
  return (
    <nav className="einst-menue" aria-label="Bereiche der Einstellungen">
      <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Einstellung suchen" aria-label="Einstellung suchen" />
      {gruppen.map(([g, l]) => <div key={g}><h3>{g}</h3>{l.map(([k, n]) => <button key={k} type="button" aria-current={k === gewaehlt ? 'true' : undefined} onClick={() => waehlen(k)}>{n}</button>)}</div>)}
      {!gruppen.length && <p className="muted">Dazu gibt es hier nichts.</p>}
      {!wort && <div><h3>Auf eigenen Seiten</h3>{WOANDERS.map(([to, n]) => <Link key={to} to={to}>{n}</Link>)}</div>}
    </nav>
  )
}

/** Am Handy ein Bereich zum Aufklappen, am PC der im Menü gewählte. Der Inhalt bleibt immer bestehen, damit Eingaben beim Zuklappen nicht verloren gehen.
    Mit /einstellungen?b=<id> führt ein Link direkt hierher. */
function Bereich({ id, titel, text, auf = false, children }) {
  const [params] = useSearchParams(), ziel = params.get('b') === id, gewaehlt = useContext(Gewaehlt) === id
  const [offen, setOffen] = useState(auf || ziel)
  const ref = useRef(null)
  useEffect(() => { if (ziel) { setOffen(true); if (window.innerWidth <= 760) ref.current?.scrollIntoView({ block: 'start' }) } }, [ziel])
  return (
    <div className={`bereich ${offen ? 'offen' : ''} ${gewaehlt ? 'gewaehlt' : ''}`} ref={ref}>
      <button type="button" className="bereich-knopf" aria-expanded={offen} aria-controls={`bereich-${id}`} onClick={() => setOffen(!offen)}><b>{titel}</b><small>{text}</small></button>
      <div className="bereich-inhalt" id={`bereich-${id}`}>{children}</div>
    </div>
  )
}

function Integritaet() {
  const [ergebnis, setErgebnis] = useState(null)
  const [run, busy] = useAction()
  const pruefen = () => run(async () => { setErgebnis(null); setErgebnis(await rpc('pruefe_hashkette')) })
  return (
    <Card title="Integritätsprüfung (GoBD)" actions={<Btn onClick={pruefen} disabled={busy}>Hash-Kette prüfen</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>
        Prüft die vorhandene Hash-Kette. Kein Nachweis der Vollständigkeit gegenüber externen Sicherungen; PDF-Dateien werden separat beim Abruf geprüft.
      </p>
      {ergebnis && ergebnis.length === 0 && <Badge color="gruen">✔ Keine Abweichung in der gespeicherten Hash-Kette erkannt</Badge>}
      {ergebnis && ergebnis.length > 0 && (
        <Table rows={ergebnis} cols={[
          { key: 'rechnungsnr', label: 'Rechnung' },
          { key: 'problem', label: 'Problem', render: (r) => <span style={{ color: 'var(--rot)' }}>{r.problem}</span> },
        ]} />
      )}
    </Card>
  )
}


function Export() {
  const [jahr, setJahr] = useState(() => Number(isoDatum().slice(0, 4)))
  const [run, busy] = useAction()
  const exportieren = () => run(async () => {
    const rows = await q(supabase.from('v_export_rechnungen').select('*')
      .gte('rechnungsdatum', `${jahr}-01-01`).lte('rechnungsdatum', `${jahr}-12-31`))
    if (!rows.length) throw new Error(`Keine Rechnungen in ${jahr}`)
    await download(csvExport(rows), `rechnungen_${jahr}.csv`, 'text/csv;charset=utf-8')
  })
  return (
    <Card title="Export für Steuerberater / Betriebsprüfung">
      <div className="toolbar">
        <input type="number" aria-label="Jahr" value={jahr} onChange={(e) => setJahr(e.target.value)} style={{ minWidth: 0, width: 110 }} />
        <Btn onClick={exportieren} disabled={busy}>Rechnungen als CSV</Btn>
      </div>
      <p className="muted" style={{ margin: 0 }}>Alle festgeschriebenen Rechnungen mit Positionen, Steuer und Hash (Semikolon-getrennt, öffnet direkt in Excel).</p>
    </Card>
  )
}

function AuditLog() {
  const state = useLoad(() => q(supabase.from('audit_log').select('*').order('id', { ascending: false }).limit(50)))
  const [zeigen, setZeigen] = useState(10)
  return (
    <Card title="Änderungsprotokoll (letzte 50)" actions={<Btn className="small" onClick={state.reload}>Aktualisieren</Btn>}>
      <Loading state={state} />
      <Table rows={state.data?.slice(0, zeigen)} empty="Keine Einträge. Nur Chef-Konten sehen das Protokoll." cols={[
        { key: 'zeitpunkt', label: 'Zeit', render: (r) => datumZeit(r.zeitpunkt) },
        { key: 'benutzer', label: 'Benutzer' },
        { key: 'tabelle', label: 'Tabelle' },
        { key: 'aktion', label: 'Aktion', render: (r) => <Badge color={r.aktion === 'DELETE' ? 'rot' : r.aktion === 'INSERT' ? 'gruen' : 'blau'}>{r.aktion}</Badge> },
        { key: 'was', label: 'Datensatz', render: (r) => <span>{(r.neu || r.alt)?.rechnungsnr || (r.neu || r.alt)?.anzeigename || (r.neu || r.alt)?.bezeichnung || r.datensatz_id?.slice(0, 8)}</span> },
      ]} />
      <MehrZeigen anzahl={state.data?.length || 0} zeigen={zeigen} setZeigen={setZeigen} />
    </Card>
  )
}

function UhrMitStatus() {
  const [an, setAn] = useState(uhrLaeuftMit)
  return <label className="field check"><input type="checkbox" checked={an} onChange={(e) => { setAn(e.target.checked); setUhrLaeuftMit(e.target.checked) }} /><span>„In Arbeit“ startet gleich meine Uhr. Im Büro besser ausschalten, sonst läuft die Zeit auf den falschen Namen.</span></label>
}

function IbanFeld({ value, onChange }) {
  const [fehler, zeigen] = useFeldFehler(value, ibanFehler)
  return <Field label="IBAN"><span onBlur={zeigen}><IbanEin value={value} onChange={onChange} aria-label="IBAN" aria-invalid={fehler ? true : undefined} />{fehler && <small className="fehler-text" role="alert">{fehler}</small>}</span></Field>
}

/** Was für die erste Rechnung noch fehlt. Ist alles da, reicht eine Zeile. */
function Einrichtung({ punkte }) {
  const offen = punkte.filter((x) => !x.ok)
  if (!offen.length) return <div className="info">✓ Alle Grundangaben sind eingetragen.</div>
  const falsch = offen.filter((x) => x.falsch), fehlt = offen.filter((x) => !x.falsch)
  if (falsch.length) return <div className="hinweis"><b>{falsch.length === 1 ? 'Eine Angabe stimmt' : `${falsch.length} Angaben stimmen`} nicht:</b> {falsch.map((x) => x.name).join(', ')}. Sie stehen so auf jeder Rechnung.{fehlt.length > 0 && <> Außerdem fehlt noch: {fehlt.map((x) => x.name).join(', ')}.</>} Unten berichtigen und speichern.</div>
  return <div className="hinweis"><b>Es {offen.length === 1 ? 'fehlt' : 'fehlen'} noch {offen.length} von {punkte.length} Grundangaben:</b> {offen.map((x) => x.name).join(', ')}. Unten eintragen und speichern.</div>
}
