import { useState } from 'react'
import { MODULES, PRESETS, normalizeLayout, moveModule, readLayout } from '../lib/dashboardLayout'
import { zielstand } from '../lib/cockpit'
import Icon, { ThemeSchalter } from '../Icon'
import { useNavigate } from 'react-router-dom'
import { useFirma } from '../App'
import { supabase, q, rpc } from '../supabase'
import { Badge, Card, Loading, Page, Stat, Table, useLoad } from '../ui'
import { datum, eur, isoDatum, num } from '../lib/format'
import { AUFTRAG_STATUS, fahrzeugText } from '../lib/daten'
import SkontoWaechter from '../SkontoWaechter'
import ReifenAngebote from '../ReifenAngebote'
import { QUALITAETSZIELE, ladeQualitaetsstand, schalteQualitaetsziel } from '../lib/qualitaetsmission'

export default function Dashboard({ userId }) {
  const nav = useNavigate()
  const { firma } = useFirma()
  const storageKey = `werkstatt.dashboard.v1:${userId}`
  const [layout, setLayout] = useState(() => { try { return readLayout(localStorage, storageKey) } catch { return normalizeLayout(null) } })
  const [edit, setEdit] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const updateLayout = value => {
    const next = normalizeLayout(value)
    setLayout(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setSaveError(false) } catch { setSaveError(true) }
  }
  const heute = new Date()
  const tag = isoDatum(heute)
  const qualitaetsKey = `werkstatt.qualitaet.v1:${userId}:${tag}`
  const [qualitaetsstand, setQualitaetsstand] = useState(() => ladeQualitaetsstand(localStorage, qualitaetsKey))
  const monat = tag.slice(0, 7) + '-01'
  const monatsDatum = (offset) => { const d = new Date(monat + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + offset); return d.toISOString().slice(0,10) }
  const vor12 = monatsDatum(-11)
  const in30 = isoDatum(new Date(Date.now() + 30 * 86400000))

  const state = useLoad(async () => {
    const [umsatz, op, lager, koop, laufend, auftraege, hu, kette, bank, mahn, skonto, erinn, bew, nk, sich, anfragen, tageswerte] = await Promise.all([
      q(supabase.from('v_umsatz_monat').select('*').gte('monat', vor12).order('monat')),
      q(supabase.from('v_offene_posten').select('*').order('zahlungsziel')),
      q(supabase.from('v_lagerbestand').select('*')),
      q(supabase.from('v_kooperation_monat').select('verdienst').eq('monat', monat)),
      q(supabase.from('v_kooperation_laufend').select('umsatz_netto, wareneinsatz')),
      q(supabase.from('auftrag').select('*, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)').in('status', ['angenommen', 'in_arbeit', 'fertig']).order('annahme_am')),
      q(supabase.from('fahrzeug').select('*, kunde(anzeigename, telefon, mobil)').gte('naechste_hu', isoDatum()).lte('naechste_hu', in30).order('naechste_hu')),
      rpc('pruefe_hashkette').catch(() => null),
      q(supabase.from('bankumsatz').select('id, betrag').eq('status', 'offen')).catch(() => []),
      q(supabase.from('v_mahnwesen').select('rechnung_id, naechste_stufe')).catch(() => []),
      q(supabase.from('v_skonto').select('*').gte('tage_rest', -14).order('skonto_bis')).catch(() => []),
      q(supabase.from('v_erinnerungen').select('typ')).catch(() => []),
      q(supabase.from('v_bewertung_offen').select('kunde_id')).catch(() => []),
      q(supabase.from('v_nachkalkulation').select('rohertrag, ist_minuten, stundenertrag').gte('rechnungsdatum', isoDatum(new Date(Date.now() - 30 * 86400000)))).catch(() => []),
      q(supabase.from('datensicherung').select('erstellt_am').order('erstellt_am', { ascending: false }).limit(1)).catch(() => null),
      q(supabase.from('termin_anfrage').select('id').eq('status', 'neu')).catch(() => []),
      rpc('cockpit_tag', { p_tag: tag }).catch(() => null),
    ])
    return { umsatz, op, lager, koop, laufend, auftraege, hu, kette, bank, mahn, skonto, erinn, bew, nk, sich, anfragen, tageswerte }
  })

  if (!state.data) return <Page title="Übersicht"><Loading state={state} /></Page>
  const d = state.data
  const kosten = Number(firma?.kostensatz_stunde) || 45
  const nkZeit = d.nk.filter((r) => r.ist_minuten > 0)
  const nkMin = nkZeit.reduce((s, r) => s + r.ist_minuten, 0)
  const stundenertrag = nkMin ? nkZeit.reduce((s, r) => s + Number(r.rohertrag), 0) / (nkMin / 60) : null
  const unterKosten = nkZeit.filter((r) => Number(r.stundenertrag) < kosten).length
  const sicherungTage = d.sich ? (d.sich[0] ? Math.floor((Date.now() - new Date(d.sich[0].erstellt_am)) / 86400000) : null) : undefined
  const sicherungFaellig = d.sich && (sicherungTage == null || sicherungTage >= (firma?.sicherung_tage || 7))
  const akt = d.umsatz.find((u) => u.monat === monat) || { umsatz_netto: 0, rohertrag: 0, rechnungen: 0 }
  const opSumme = d.op.reduce((s, o) => s + Number(o.offen), 0)
  const ueberfaellig = d.op.filter((o) => o.tage_ueberfaellig > 0)
  const lagerwert = d.lager.reduce((s, a) => s + Number(a.lagerwert_ek), 0)
  const nachbestellen = d.lager.filter((a) => a.nachbestellen)
  const koop = d.koop.reduce((s, x) => s + Number(x.verdienst), 0) +
    d.laufend.reduce((s, x) => s + Number(x.umsatz_netto) - Number(x.wareneinsatz), 0)
  const qualitaetsPunkte = QUALITAETSZIELE.reduce((sum, ziel) => sum + (qualitaetsstand.includes(ziel.id) ? ziel.punkte : 0), 0)
  const qualitaetsFortschritt = Math.round(qualitaetsPunkte / QUALITAETSZIELE.reduce((sum, ziel) => sum + ziel.punkte, 0) * 100)
  const qualitaetsAendern = (id) => {
    const next = schalteQualitaetsziel(qualitaetsstand, id)
    setQualitaetsstand(next)
    try { localStorage.setItem(qualitaetsKey, JSON.stringify(next)) } catch { /* Challenge bleibt freiwillig */ }
  }

  // 12 Monate auffüllen
  const monate = []
  for (let i = 11; i >= 0; i--) {
    const m = monatsDatum(-i)
    const u = d.umsatz.find((x) => x.monat === m)
    monate.push({ m, umsatz: Number(u?.umsatz_netto || 0), ertrag: Number(u?.rohertrag || 0) })
  }
  const max = Math.max(1, ...monate.map((x) => x.umsatz))

  return (
    <Page title="Übersicht" sub={heute.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      actions={d.kette == null ? <Badge color="rot">Hash-Prüfung nicht verfügbar</Badge> : (d.kette.length === 0
        ? <Badge color="gruen">✔ Keine Hash-Abweichung erkannt</Badge>
        : <Badge color="rot">⚠ {d.kette.length} Integritätsproblem(e) – siehe Einstellungen</Badge>)}>
      <section className="cockpit-schnell" aria-label="Schnellzugriffe">
        {[['/checkin','checkin','Check-in'], ['/halle','handy','Halle'], ['/plan','plan','Termine'], ['/leitstand','auftrag','Leitstand']].map(([to,icon,label]) => <button key={to} type="button" onClick={() => nav(to)}><Icon name={icon} size={24}/><span>{label}</span></button>)}
      </section>
      <Card title="Innovationen im Arbeitsfluss" className="innovationskarte" actions={<ThemeSchalter kompakt />}>
        <p className="muted">Die Werkstattfunktionen sind direkt erreichbar – vom Fahrzeugcheck bis zur digitalen Freigabe.</p>
        <div className="innovations-grid">
          <button type="button" onClick={() => nav('/checkin')}><b>1 · Fahrzeugcheck</b><span>Aufnahme, Schäden und Fotos am Fahrzeug erfassen.</span><i>Check-in öffnen →</i></button>
          <button type="button" onClick={() => nav('/halle')}><b>2 · Freihand arbeiten</b><span>Große Hallenbedienung, Diktat, Zeit und Auftragsfotos.</span><i>Halle öffnen →</i></button>
          <button type="button" onClick={() => nav('/leitstand')}><b>3 · Aufträge steuern</b><span>Offene Schritte und mögliche Verzögerungen überblicken.</span><i>Leitstand öffnen →</i></button>
          <button type="button" onClick={() => nav('/plan')}><b>4 · Teile & Termine</b><span>Belegung planen und fehlendes Material weiterverfolgen.</span><i>Planung öffnen →</i></button>
        </div>
      </Card>
      <Card title="Qualitäts-Challenge · heute" className="qualitaetskarte">
        <div className="qualitaetskopf"><b>{qualitaetsPunkte} XP</b><span>{qualitaetsstand.length}/{QUALITAETSZIELE.length} Qualitätsziele</span></div>
        <progress max="100" value={qualitaetsFortschritt} aria-label={`Qualitätsziele: ${qualitaetsFortschritt} Prozent`} />
        <div className="qualitaetsziele">
          {QUALITAETSZIELE.map((ziel) => {
            const erledigt = qualitaetsstand.includes(ziel.id)
            return <label key={ziel.id} className={erledigt ? 'erledigt' : ''}>
              <input type="checkbox" checked={erledigt} onChange={() => qualitaetsAendern(ziel.id)} />
              <span>{ziel.text}</span><b>+{ziel.punkte} XP</b>
            </label>
          })}
        </div>
        <p className="muted">Freiwillige Selbsteinschätzung für Dokumentation und Übergabe. Punkte haben keine Auswirkung auf Aufträge und werden nur auf diesem Gerät gespeichert.</p>
      </Card>
      {d.anfragen.length > 0 && (
        <div className="info" style={{ cursor: 'pointer' }} onClick={() => nav('/plan?r=anfragen')}>
          📅 {d.anfragen.length} {d.anfragen.length === 1 ? 'neue Online-Terminanfrage wartet' : 'neue Online-Terminanfragen warten'} auf Bestätigung →
        </div>
      )}
      {sicherungFaellig && (
        <div className="hinweis" style={{ cursor: 'pointer' }} onClick={() => nav('/einstellungen')}>
          💾 {sicherungTage == null ? 'Noch keine Datensicherung erstellt.' : `Letzte Datensicherung vor ${sicherungTage} Tagen.`} Jetzt sichern → Einstellungen → Datensicherung
        </div>
      )}
      <Card title="Dashboard anpassen" actions={<button type="button" onClick={()=>setEdit(!edit)}>{edit?'Schließen':'Anpassen'}</button>}>
        {saveError && <p className="hinweis">Einstellungen konnten nicht gespeichert werden.</p>}
        {edit && <><p className="muted">Ansicht nur auf diesem Gerät und für dieses Konto. Keine Änderung von Zugriffsrechten.</p>
          <div className="actions">{Object.entries(PRESETS).map(([id,items])=><button type="button" key={id} onClick={()=>updateLayout(items)}>{({standard:'Standard',unternehmer:'Unternehmer',werkstatt:'Werkstatt',buero:'Büro'})[id]}</button>)}</div>
          {[...layout,...Object.keys(MODULES).filter(id=>!layout.includes(id))].map(id=><div key={id} className="dashboard-option"><label><input type="checkbox" checked={layout.includes(id)} onChange={e=>updateLayout(e.target.checked?[...layout,id]:layout.filter(x=>x!==id))}/> {MODULES[id]}</label><button type="button" aria-label={`${MODULES[id]} nach oben`} disabled={layout.indexOf(id)<=0} onClick={()=>updateLayout(moveModule(layout,id,-1))}>↑</button><button type="button" aria-label={`${MODULES[id]} nach unten`} disabled={!layout.includes(id)||layout.indexOf(id)===layout.length-1} onClick={()=>updateLayout(moveModule(layout,id,1))}>↓</button></div>)}
        </>}
      </Card>
      {layout.map(id => <section key={id}>{({
tag: () => (<Card title="Tagescockpit" actions={<button onClick={() => nav('/einstellungen')}>Ziele einstellen</button>}>
        {d.tageswerte ? <>
          <div className="stats">
            <ZielStat label="Umsatz heute netto" ist={d.tageswerte.umsatz} ziel={firma?.ziel_umsatz_tag} format={eur}/>
            <Stat label="Rohertrag heute" value={eur(d.tageswerte.rohertrag)} sub="Vor Fix- und Lohnkosten"/>
            <ZielStat label="Verkaufte Stunden heute" ist={Number(d.tageswerte.verkaufte_minuten)/60} ziel={firma?.ziel_stunden_tag} format={v => `${num(v)} h`}/>
            <Stat label="Erfasste Stunden heute" value={`${num(Number(d.tageswerte.ist_minuten)/60)} h`} sub="Nur abgeschlossene Zeitbuchungen"/>
            <ZielStat label="Rohertrag Monat" ist={akt.rohertrag} ziel={firma?.ziel_rohertrag_monat} format={eur}/>
          </div>
          <p className="muted">Umsatz und verkaufte Stunden nach Rechnungsdatum, einschließlich Storno. Arbeitszeit nach tatsächlichem Kalendertag. AW = 6 Minuten.</p>
          {Number(d.tageswerte.ohne_ek)>0 && <div className="hinweis">Materialpositionen ohne Einkaufspreis: Rohertrag möglicherweise zu hoch.</div>}
        </> : <div className="hinweis">Tageswerte konnten nicht geladen werden. Bitte Verbindung und Datenbankstand prüfen.</div>}
      </Card>),
zahlen: () => (<div className="stats">
        <Stat label="Umsatz netto (Monat)" value={eur(akt.umsatz_netto)} sub={`${akt.rechnungen || 0} Rechnungen`} />
        <Stat label="Rohertrag (Monat)" value={eur(akt.rohertrag)} sub="Umsatz − Wareneinsatz" color="gut" />
        <Stat label="Offene Posten" value={eur(opSumme)} sub={ueberfaellig.length ? `${ueberfaellig.length} überfällig` : 'nichts überfällig'} color={ueberfaellig.length ? 'warn' : ''} />
        <Stat label="Kooperation (Monat)" value={eur(koop)} sub="Verdienst inkl. laufend" />
        <Stat label="Lagerwert (EK)" value={eur(lagerwert)} sub={nachbestellen.length ? `${nachbestellen.length} nachbestellen` : ''} />
        <div onClick={() => nav('/mahnwesen')} style={{ cursor: 'pointer' }}><Stat label="Mahnungen fällig" value={d.mahn.filter((m) => m.naechste_stufe).length} sub={d.mahn.filter((m) => m.naechste_stufe).length ? 'jetzt erstellen →' : 'nichts zu tun'} color={d.mahn.filter((m) => m.naechste_stufe).length ? 'warn' : 'gut'} /></div>
        <div onClick={() => nav('/wareneingang')} style={{ cursor: 'pointer' }}><Stat label="Skonto möglich" value={eur(d.skonto.filter((x) => x.tage_rest >= 0).reduce((s, x) => s + Number(x.skonto_betrag), 0))} sub={d.skonto.filter((x) => x.tage_rest >= 0 && x.tage_rest <= 3).length ? `${d.skonto.filter((x) => x.tage_rest >= 0 && x.tage_rest <= 3).length} läuft in ≤ 3 Tagen ab` : 'nichts dringend'} color="gut" /></div>
        <div onClick={() => nav('/kundenbindung')} style={{ cursor: 'pointer' }}><Stat label="Kunden erinnern" value={d.erinn.length + d.bew.length} sub={d.erinn.length + d.bew.length ? `${d.erinn.length} Erinnerungen · ${d.bew.length} Bewertungen →` : 'alles erledigt'} color={d.erinn.length + d.bew.length ? 'warn' : 'gut'} /></div>
        <div onClick={() => nav('/nachkalkulation')} style={{ cursor: 'pointer' }}><Stat label="€ je Stunde (30 Tage)" value={stundenertrag != null ? eur(stundenertrag) : '–'} sub={stundenertrag == null ? 'Zeiten in der Halle stoppen →' : unterKosten ? `${unterKosten} Aufträge unter Kosten →` : 'alles über Kosten'} color={stundenertrag != null && stundenertrag < kosten ? 'warn' : unterKosten ? 'warn' : 'gut'} /></div>
        <div onClick={() => nav('/bank')} style={{ cursor: 'pointer' }}><Stat label="Bank: offene Umsätze" value={d.bank.length} sub={d.bank.length ? 'jetzt zuordnen →' : 'alles zugeordnet'} color={d.bank.length ? 'warn' : 'gut'} /></div>
      </div>),
trend: () => (<Card title="Umsatz & Rohertrag – letzte 12 Monate">
        <div className="bars">
          {monate.map((x) => (
            <div className="bar" key={x.m} title={`${x.m.slice(5, 7)}/${x.m.slice(0, 4)}: Umsatz ${eur(x.umsatz)}, Rohertrag ${eur(x.ertrag)}`}>
              <div style={{ width: '100%', display: 'flex', gap: 2, alignItems: 'flex-end', height: '100%' }}>
                <div className="saeule" style={{ height: `${(x.umsatz / max) * 100}%` }} />
                <div className="saeule ertrag" style={{ height: `${(Math.max(0, x.ertrag) / max) * 100}%` }} />
              </div>
              <span>{x.m.slice(5, 7)}/{x.m.slice(2, 4)}</span>
            </div>
          ))}
        </div>
        <div className="muted" style={{ fontSize: '.8rem', marginTop: 6 }}>
          <span style={{ color: 'var(--accent)' }}>■</span> Umsatz netto <span style={{ color: 'var(--accent-2)', marginLeft: 12 }}>■</span> Rohertrag
        </div>
      </Card>),
auftraege: () => (<Card title={`Offene Aufträge (${d.auftraege.length})`}>
          <Table rows={d.auftraege.slice(0, 10)} empty="Keine offenen Aufträge" onRow={(a) => nav(`/auftraege/${a.id}`)} cols={[
            { key: 'auftragsnr', label: 'Nr.' },
            { key: 'kunde', label: 'Kunde', render: (a) => a.kunde?.anzeigename },
            { key: 'fz', label: 'Fahrzeug', render: (a) => a.fahrzeug?.kennzeichen },
            { key: 'status', label: 'Status', render: (a) => <Badge color={AUFTRAG_STATUS[a.status].color}>{AUFTRAG_STATUS[a.status].label}</Badge> },
          ]} />
        </Card>),
rechnungen: () => (<Card title="Überfällige Rechnungen">
          <Table rows={ueberfaellig} empty="Keine – sehr gut 👍" onRow={(o) => nav(`/rechnungen/${o.id}`)} cols={[
            { key: 'rechnungsnr', label: 'Nr.', render: (o) => <span className="mono">{o.rechnungsnr}</span> },
            { key: 'kunde', label: 'Kunde' },
            { key: 'tage', label: 'Tage', align: 'r', render: (o) => <b style={{ color: 'var(--rot)' }}>{o.tage_ueberfaellig}</b> },
            { key: 'offen', label: 'Offen', align: 'r', render: (o) => eur(o.offen) },
          ]} />
        </Card>),
skonto: () => (<SkontoWaechter state={{ data: d.skonto }} kompakt />),
reifen: () => (<ReifenAngebote kompakt />),
lager: () => (<Card title="Nachbestellen">
          <Table rows={nachbestellen} empty="Alles auf Lager" onRow={() => nav('/artikel')} cols={[
            { key: 'bezeichnung', label: 'Artikel' },
            { key: 'bestand', label: 'Bestand', align: 'r', render: (a) => <b style={{ color: 'var(--rot)' }}>{num(a.bestand)} {a.einheit}</b> },
            { key: 'mindestbestand', label: 'Mindest', align: 'r', render: (a) => num(a.mindestbestand) },
          ]} />
        </Card>),
hu: () => (<Card title="HU fällig in 30 Tagen (Kunden anrufen)">
          <Table rows={d.hu} empty="Keine" onRow={(f) => nav(`/kunden/${f.kunde_id}`)} cols={[
            { key: 'hu', label: 'HU', render: (f) => datum(f.naechste_hu) },
            { key: 'fz', label: 'Fahrzeug', render: (f) => fahrzeugText(f) },
            { key: 'kunde', label: 'Kunde', render: (f) => f.kunde?.anzeigename },
            { key: 'tel', label: 'Telefon', render: (f) => f.kunde?.mobil || f.kunde?.telefon },
          ]} />
        </Card>)})[id]()}</section>)}
      {!layout.length && <p className="muted">Keine Module ausgewählt. Unter Anpassen kannst du Module hinzufügen.</p>}
    </Page>
  )
}

function ZielStat({ label, ist, ziel, format }) {
  const z = zielstand(ist, ziel)
  return <div><Stat label={label} value={format(ist)} sub={z ? `Ziel: ${format(ziel)} · ${z.prozent} %` : 'Kein Ziel festgelegt'} color={z?.erreicht ? 'gut' : ''}/>{z && <progress className="cockpit-ziel" max={100} value={z.balken} aria-label={`${label}: ${z.prozent} Prozent`}/>}</div>
}
