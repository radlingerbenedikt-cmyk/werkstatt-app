import { AblageHinweis } from '../RechnungsAblage'
import { pflichtenLaden } from '../pflichtenLaden'
import { erinnernLaden, nochErinnern } from '../TerminErinnerung'
import { anzahl, offeneListe } from '../lib/offen'
import { useLive } from '../Fenster'
import { monatText } from '../lib/eingabe'
import AuftragsTafel from '../AuftragsTafel'
import { WerArbeitet } from '../Stempel'
import { einwilligungen } from '../lib/werbung'
import { Fragment, Suspense, lazy, useEffect, useRef, useState } from 'react'
import { artVon, lesen, normalisieren, standardStand } from '../lib/dashboardLayout'
import { MeldungZeile, meldungenLaden } from './Neues'
import { ticketsLaden } from './Tickets'
import { T_PRIO, sortiert, ticketNr } from '../lib/tickets'
import { zielstand } from '../lib/cockpit'
import Icon from '../Icon'
import { heuteZuTun } from '../lib/heuteZuTun'
import { TeilePunkt, bedarfLaden } from '../TeileAmpel'
import { teileAmpel, teileBis } from '../lib/teilebedarf'
import { appFehlerLaden } from '../AppFehler'
import { nachtProblem } from '../lib/sicherungsstand'
import { RundgangKarte } from '../DemoLeiste'
import { useNavigate } from 'react-router-dom'
import { useRechte } from '../Rechte'
import { useOrdnungStand } from '../ordnungStand'
import { rolleFuer } from '../lib/rollen'
import { bausteinRecht, seitenRecht } from '../lib/rechte'
import { useFirma } from '../App'
import { supabase, q, rpc, demoMode } from '../supabase'
import { Kennzeichen, Badge, Btn, Card, Loading, Luecken, Page, Stat, Table, useLoad } from '../ui'
import { datum, eur, isoDatum, num, uhr } from '../lib/format'
import { mitLuecken } from '../lib/ladefehler'
import { AUFTRAG_STATUS, fahrzeugText, nurAktive } from '../lib/daten'
import SkontoWaechter from '../SkontoWaechter'
import ReifenAngebote from '../ReifenAngebote'
import { QUALITAETSZIELE, ladeQualitaetsstand, schalteQualitaetsziel } from '../lib/qualitaetsmission'

const Umbau = lazy(() => import('../DashboardUmbau'))

export default function Dashboard({ userId }) {
  const nav = useNavigate()
  const { firma } = useFirma()
  const [edit, setEdit] = useState(false)
  const darf = useRechte(), rolle = rolleFuer(darf, useOrdnungStand())
  const [stand, setStand, waehlen, speicherFehler] = useUebersicht(userId, rolle)
  const gewaehlt = stand.ansichten.find((a) => a.id === stand.aktiv)
  const ansicht = { ...gewaehlt, b: gewaehlt.b.filter((x) => darf(bausteinRecht(artVon(x.id)))) }
  const heute = new Date()
  const tag = isoDatum(heute)
  const qualitaetsKey = `werkstatt.qualitaet.v1:${userId}:${tag}`
  const [qualitaetsstand, setQualitaetsstand] = useState(() => ladeQualitaetsstand(localStorage, qualitaetsKey))
  const monat = tag.slice(0, 7) + '-01'
  const monatsDatum = (offset) => { const d = new Date(monat + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + offset); return d.toISOString().slice(0,10) }
  const vor12 = monatsDatum(-11)
  const in30 = isoDatum(new Date(Date.now() + 30 * 86400000))

  useLive(() => state.reload())
  const state = useLoad(async () => {
    const [holen, fehlt] = mitLuecken()
    const [umsatz, op, lager, koop, laufend, auftraege, hu, kette, bank, mahn, skonto, erinn, bew, nk, sich, anfragen, tageswerte, altteile, datenschutz, widerrufe, einw, nacht, appFehler, teile, erinnern, pflichten, loeschen] = await Promise.all([
      q(supabase.from('v_umsatz_monat').select('*').gte('monat', vor12).order('monat')),
      q(supabase.from('v_offene_posten').select('*').order('zahlungsziel')),
      q(supabase.from('v_lagerbestand').select('*')),
      q(supabase.from('v_kooperation_monat').select('verdienst').eq('monat', monat)),
      q(supabase.from('v_kooperation_laufend').select('umsatz_netto, wareneinsatz')),
      q(supabase.from('auftrag').select('*, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)').in('status', ['angenommen', 'in_arbeit', 'fertig']).order('annahme_am')),
      q(supabase.from('fahrzeug').select('*, kunde(anzeigename, telefon, mobil, aktiv)').eq('aktiv', true).gte('naechste_hu', isoDatum().slice(0, 7) + '-01').lte('naechste_hu', in30).order('naechste_hu')).then((l) => l.filter((f) => f.kunde?.aktiv !== false)),
      rpc('pruefe_hashkette').catch(() => null),
      holen(q(supabase.from('bankumsatz').select('id, betrag').eq('status', 'offen')), [], 'Bankumsätze'),
      holen(q(supabase.from('v_mahnwesen').select('rechnung_id, naechste_stufe')), [], 'Mahnungen'),
      holen(q(supabase.from('v_skonto').select('*').gte('tage_rest', -14).order('skonto_bis')), [], 'Skonto'),
      holen(q(supabase.from('v_erinnerungen').select('typ, kunde_id, fahrzeug_id')).then(nurAktive), [], 'Erinnerungen'),
      holen(q(supabase.from('v_bewertung_offen').select('kunde_id')), [], 'Bewertungen'),
      holen(q(supabase.from('v_nachkalkulation').select('rohertrag, ist_minuten, stundenertrag').gte('rechnungsdatum', isoDatum(new Date(Date.now() - 30 * 86400000)))), [], 'Nachkalkulation'),
      // Eine Sicherung nur bei Supabase zählt nicht: Ist das Konto weg, ist sie mit weg
      q(supabase.from('datensicherung').select('erstellt_am').or('art.eq.manuell,ausser_haus.is.true').order('erstellt_am', { ascending: false }).limit(1)).catch(() => null),
      holen(q(supabase.from('termin_anfrage').select('id').eq('status', 'neu')), [], 'Terminanfragen'),
      rpc('cockpit_tag', { p_tag: tag }).catch(() => null),
      holen(q(supabase.from('retourenfall').select('id').eq('art', 'altteilpfand').eq('status', 'offen').limit(1000)), [], 'Altteile'),
      holen(q(supabase.from('datenschutz_vorgang').select('id').eq('status', 'offen').lte('frist', new Date(Date.now() + 14 * 86400000).toISOString())), [], 'Datenschutz-Anfragen'),
      holen(q(supabase.from('widerruf').select('id').eq('status', 'offen')), [], 'Widerrufe'),
      holen(q(supabase.from('einwilligung').select('kunde_id, zweck').is('widerrufen_am', null)), [], 'Einwilligungen'),
      rpc('sicherung_stand').catch(() => null),
      appFehlerLaden().catch(() => []),   // nur Chefs dürfen, vor Migration 095 gibt es nichts
      holen(bedarfLaden().then((b) => teileAmpel(b.zeilen)), new Map(), 'Teile'),
      'termin_erinnerung' in (firma || {}) ? holen(erinnernLaden().then(nochErinnern), 0, 'Terminerinnerungen') : 0,
      'arbeitszeit_an' in (firma || {}) && darf('einstellungen') ? holen(pflichtenLaden(), 0, 'Nachweise') : 0,
      !darf('chef') ? 0 : rpc('loeschfristen_stand').then((l) => (l || []).reduce((n, x) => n + x.faellig, 0)).catch(() => 0),
    ])
    return { fehlt, teile, loeschen, erinnern, pflichten, appFehler, umsatz, op, lager, koop, laufend, auftraege, hu, kette, bank, mahn, skonto, erinn, bew: bew.filter((b) => einwilligungen(einw).mail.has(b.kunde_id)), nk, sich, anfragen, tageswerte, altteile, datenschutz, widerrufe, nacht }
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
  const opSumme = offeneListe(d.op).summe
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

  const aufgaben = heuteZuTun({ tag, pflichten: d.pflichten, auftraege: d.auftraege, anfragen: d.anfragen, mahn: d.mahn, ueberfaellig, skonto: d.skonto, bank: d.bank, nachbestellen, hu: d.hu, altteile: d.altteile.length, datenschutz: d.datenschutz.length, loeschen: d.loeschen, widerrufe: d.widerrufe.length, erinnerungen: d.erinn.length + d.bew.length, sicherungFaellig, nachtsicherung: nachtProblem(d.nacht), appFehler: d.appFehler.length,
    teile: d.auftraege.filter((a) => a.termin && a.status !== 'fertig' && isoDatum(new Date(a.termin)) >= tag && isoDatum(new Date(a.termin)) <= teileBis(tag) && d.teile.get(a.id)?.farbe === 'rot').length, terminErinnern: d.erinnern })
    .filter((a) => darf(seitenRecht(a.ziel)))   // sonst führte der Eintrag auf eine gesperrte Seite

  const kz = {
    kz_umsatz: () => <Stat label="Umsatz netto (Monat)" value={eur(akt.umsatz_netto)} sub={anzahl(akt.rechnungen || 0, 'Rechnung', 'Rechnungen')} />,
    kz_ertrag: () => <Stat label="Rohertrag (Monat)" value={eur(akt.rohertrag)} sub="Umsatz − Wareneinsatz" color="gut" />,
    kz_op: () => <Stat label="Offene Posten" value={eur(opSumme)} sub={ueberfaellig.length ? `${ueberfaellig.length} überfällig` : 'nichts überfällig'} color={ueberfaellig.length ? 'warn' : ''} />,
    kz_koop: () => <Stat label="Kooperation (Monat)" value={eur(koop)} sub="Verdienst inkl. laufend" />,
    kz_lager: () => <Stat label="Lagerwert (EK)" value={eur(lagerwert)} sub={nachbestellen.length ? `${nachbestellen.length} nachbestellen` : ''} />,
    kz_mahn: () => <Verweis ziel='/mahnwesen'><Stat label="Mahnungen fällig" value={d.mahn.filter((m) => m.naechste_stufe).length} sub={d.mahn.filter((m) => m.naechste_stufe).length ? 'jetzt erstellen →' : 'nichts zu tun'} color={d.mahn.filter((m) => m.naechste_stufe).length ? 'warn' : 'gut'} /></Verweis>,
    kz_skonto: () => <Verweis ziel='/wareneingang'><Stat label="Skonto möglich" value={eur(d.skonto.filter((x) => x.tage_rest >= 0).reduce((s, x) => s + Number(x.skonto_betrag), 0))} sub={d.skonto.filter((x) => x.tage_rest >= 0 && x.tage_rest <= 3).length ? `${d.skonto.filter((x) => x.tage_rest >= 0 && x.tage_rest <= 3).length} läuft in ≤ 3 Tagen ab` : 'nichts dringend'} color="gut" /></Verweis>,
    kz_erinnern: () => <Verweis ziel='/kundenbindung'><Stat label="Kunden erinnern" value={d.erinn.length + d.bew.length} sub={d.erinn.length + d.bew.length ? `${d.erinn.length} Erinnerungen · ${d.bew.length} Bewertungen →` : 'alles erledigt'} color={d.erinn.length + d.bew.length ? 'warn' : 'gut'} /></Verweis>,
    kz_stunde: () => <Verweis ziel='/nachkalkulation'><Stat label="€ je Stunde (30 Tage)" value={stundenertrag != null ? eur(stundenertrag) : '–'} sub={stundenertrag == null ? 'Zeiten in der Halle stoppen →' : unterKosten ? `${unterKosten} Aufträge unter Kosten →` : 'alles über Kosten'} color={stundenertrag != null && stundenertrag < kosten ? 'warn' : unterKosten ? 'warn' : 'gut'} /></Verweis>,
    kz_bank: () => <Verweis ziel='/bank'><Stat label="Bank: offene Umsätze" value={d.bank.length} sub={d.bank.length ? 'jetzt zuordnen →' : 'alles zugeordnet'} color={d.bank.length ? 'warn' : 'gut'} /></Verweis>,
  }
  const heuteTermine = d.auftraege.filter((a) => a.termin && isoDatum(new Date(a.termin)) === tag).sort((a, b) => a.termin.localeCompare(b.termin))
  const inhalte = {
    ...kz,
heute: () => (<Card title="Heute zu tun" className="heute-karte">
        {aufgaben.length ? <HeuteListe liste={aufgaben}>{(a) => (
          <li key={a.text}><button type="button" className={a.ton} onClick={() => nav(a.ziel)}>
            <Icon name={a.icon} size={20} /><span><b>{a.text}</b><small>{a.sub}</small></span><i aria-hidden="true">›</i>
          </button></li>)}</HeuteListe> : !d.fehlt.length && <p className="muted">Alles erledigt. Es steht nichts Dringendes an.</p>}
      </Card>),
schnell: () => (<section className="cockpit-schnell" aria-label="Schnellzugriffe">
        {[['/checkin','checkin','Check-in'], ['/halle','handy','Halle'], ['/plan','plan','Termine'], ['/leitstand','auftrag','Leitstand']].map(([to,icon,label]) => <button key={to} type="button" onClick={() => nav(to)}><Icon name={icon} size={24}/><span>{label}</span></button>)}
      </section>),
autos: () => (<Card title="Autos der Woche" actions={<Btn className="small" onClick={() => nav('/auftraege?neu=1')}>+ Neuer Auftrag</Btn>}>
        <AuftragsTafel auftraege={d.auftraege} onOeffnen={(a) => nav(`/auftraege/${a.id}`)} onGeaendert={state.reload} />
      </Card>),
stempel: () => <WerArbeitet auftraege={d.auftraege} actions={<Btn className="small" onClick={() => nav('/stempeluhr')}>Stempeluhr</Btn>} />,
neues: () => <NeuesKarte />,
tickets: () => <TicketKarte />,
posteingang: () => <PostKarte />,
termine: () => (<Card title="Termine heute" actions={<Btn className="small" onClick={() => nav('/plan')}>Terminplan</Btn>}>
        {heuteTermine.map((a) => <button key={a.id} type="button" className="neues-zeile" onClick={() => nav(`/auftraege/${a.id}`)}>
          <time dateTime={a.termin}>{uhr(a.termin)}</time>
          <span><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} /><small>{a.kunde?.anzeigename} <TeilePunkt t={d.teile.get(a.id)} kurz /></small></span><Badge color={AUFTRAG_STATUS[a.status].color}>{AUFTRAG_STATUS[a.status].label}</Badge>
        </button>)}
        {!heuteTermine.length && <p className="muted">Heute keine Termine.</p>}
      </Card>),
qualitaet: () => (<Card title="Qualitätsziele heute" className="qualitaetskarte">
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
      </Card>),
tag: () => (<Card title="Tagescockpit" actions={<Btn className="small" onClick={() => nav('/einstellungen?b=preise')}>Ziele einstellen</Btn>}>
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
zahlen: () => <div className="stats">{Object.entries(kz).map(([id, f]) => <Fragment key={id}>{f()}</Fragment>)}</div>,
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
auftraege: () => (<Card title={`Offene Aufträge (${d.auftraege.length})`} actions={<Btn className="small" onClick={() => nav('/auftraege')}>Alle zeigen</Btn>}>
          <Table kurz={4} rows={d.auftraege} empty="Keine offenen Aufträge" onRow={(a) => nav(`/auftraege/${a.id}`)} cols={[
            { key: 'auftragsnr', handy: 'l3', label: 'Nr.', render: (a) => <span className="nr">{a.auftragsnr}</span> },
            { key: 'kunde', handy: 'l2', label: 'Kunde', render: (a) => a.kunde?.anzeigename },
            { key: 'fz', handy: 'l1', label: 'Fahrzeug', render: (a) => <Kennzeichen kz={a.fahrzeug?.kennzeichen} /> },
            { key: 'status', handy: 'r1', label: 'Status', render: (a) => <Badge color={AUFTRAG_STATUS[a.status].color}>{AUFTRAG_STATUS[a.status].label}</Badge> },
          ]} />
        </Card>),
rechnungen: () => (<Card title="Überfällige Rechnungen">
          <Table kurz={4} rows={ueberfaellig} empty="Keine – sehr gut 👍" onRow={(o) => nav(`/rechnungen/${o.id}`)} cols={[
            { key: 'rechnungsnr', handy: 'l2', label: 'Nr.', render: (o) => <span className="mono">{o.rechnungsnr}</span> },
            { key: 'kunde', handy: 'l1', label: 'Kunde' },
            { key: 'tage', handy: 'r2', label: 'Seit', align: 'r', render: (o) => <b style={{ color: 'var(--err-text)' }}>{o.tage_ueberfaellig} {o.tage_ueberfaellig === 1 ? 'Tag' : 'Tagen'}</b> },
            { key: 'offen', handy: 'r1', label: 'Offen', align: 'r', render: (o) => eur(o.offen) },
          ]} />
        </Card>),
skonto: () => (<SkontoWaechter state={{ data: d.skonto }} kompakt />),
reifen: () => (<ReifenAngebote kompakt />),
lager: () => (<Card title="Nachbestellen">
          <Table kurz={4} rows={nachbestellen} empty="Alles auf Lager" onRow={() => nav('/artikel')} cols={[
            { key: 'bezeichnung', label: 'Artikel' },
            { key: 'bestand', label: 'Bestand', align: 'r', render: (a) => <b style={{ color: 'var(--rot)' }}>{num(a.bestand)} {a.einheit}</b> },
            { key: 'mindestbestand', label: 'Mindest', align: 'r', render: (a) => num(a.mindestbestand) },
          ]} />
        </Card>),
hu: () => (<Card title="HU fällig in 30 Tagen (Kunden anrufen)">
          <Table kurz={4} rows={d.hu} empty="Keine" onRow={(f) => nav(`/kunden/${f.kunde_id}`)} cols={[
            { key: 'hu', handy: 'r1', label: 'HU', render: (f) => monatText(f.naechste_hu) },
            { key: 'fz', handy: 'l1', label: 'Fahrzeug', render: (f) => fahrzeugText(f) },
            { key: 'kunde', handy: 'l2', label: 'Kunde', render: (f) => f.kunde?.anzeigename },
            { key: 'tel', handy: 'r2', label: 'Telefon', render: (f) => f.kunde?.mobil || f.kunde?.telefon },
          ]} />
        </Card>)
  }
  const zeigen = (x) => artVon(x.id) === 'notiz' ? <Notiz text={x.t} onChange={(t) => setStand((s) => ({ ...s, ansichten: s.ansichten.map((a) => ({ ...a, b: a.id === stand.aktiv ? a.b.map((y) => y.id === x.id ? { ...y, t } : y) : a.b })) }))} /> : inhalte[x.id]()

  return (
    <Page title={stand.ansichten.length > 1 ? ansicht.name : 'Übersicht'} sub={heute.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      actions={<>{!edit && <Btn className="small" onClick={() => setEdit(true)}><Icon name="griff" size={16} /> Übersicht umbauen</Btn>}{!darf('rechnungen') ? null : d.kette == null ? <Badge color="rot">Hash-Prüfung nicht verfügbar</Badge> : (d.kette.length === 0
        ? <Badge color="gruen">✔ Belege unverändert</Badge>
        : <Badge color="rot">⚠ {d.kette.length} Integritätsproblem(e) – siehe Einstellungen</Badge>)}</>}>
      {speicherFehler && <p className="hinweis" role="alert">Deine Übersicht konnte gerade nicht im Konto gespeichert werden. Auf diesem Gerät bleibt sie erhalten.</p>}
      {demoMode && !edit && <RundgangKarte />}
      {!edit && stand.ansichten.length > 1 && <div className="dash-ansichten" role="group" aria-label="Ansicht wählen">
        {stand.ansichten.map((a) => <button key={a.id} type="button" aria-pressed={a.id === stand.aktiv} onClick={() => waehlen(a.id)}>{a.name}</button>)}
      </div>}
      {edit ? <Suspense fallback={<div className="laden">Lädt …</div>}><Umbau stand={stand} setStand={setStand} zeigen={zeigen} fertig={() => setEdit(false)} /></Suspense>
        : <><AblageHinweis /><Luecken fehlt={d.fehlt} nochmal={state.reload} /><div className="dash-raster">{ansicht.b.map((x) => <section key={x.id} className={`g${x.g} ${x.id.startsWith('kz_') ? 'kz' : ''}`}>{zeigen(x)}</section>)}</div></>}
      {!edit && !ansicht.b.length && <Card><p>Diese Ansicht ist noch leer.</p><Btn variant="primary" onClick={() => setEdit(true)}>Bausteine hinzufügen</Btn></Card>}
    </Page>
  )
}

/** Eigene Übersicht: sofort auf dem Gerät, dann im Konto (gleich auf PC und Handy). Der neuere Stand gilt. */
function useUebersicht(userId, rolle) {
  const neu = `werkstatt.dashboard.v2:${userId}`, alt = `werkstatt.dashboard.v1:${userId}`
  const [blick, setBlick] = useState(null)   // ohne eigene Übersicht: nur umschalten, nichts speichern
  const [gespeichert, set] = useState(() => lesen({ getItem: (k) => localStorage.getItem(k) }, neu, alt))
  const [fehler, setFehler] = useState(false)
  const jetzt = useRef(gespeichert), uhr = useRef()
  const lokal = (s) => { jetzt.current = s; set(s); try { localStorage.setItem(neu, JSON.stringify(s)) } catch { /* dann nur im Konto */ } }
  const senden = () => { clearTimeout(uhr.current); uhr.current = null; rpc('uebersicht_speichern', { p_daten: jetzt.current }).then(() => setFehler(false)).catch(() => setFehler(true)) }
  useEffect(() => {
    let aus = false
    rpc('uebersicht_lesen').then((s) => { if (!aus && s && Number(s.z) > jetzt.current.z) lokal(normalisieren(s)) }).catch(() => { /* offline: Stand vom Gerät */ })
    return () => { aus = true; if (uhr.current) senden() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Solange nichts Eigenes gebaut ist, gilt die Vorlage der Rolle
  const vonAlt = !gespeichert.z && gespeichert.ansichten.length === 1
  const aktuell = () => { if (jetzt.current.z || vonAlt) return jetzt.current; const s = standardStand(rolle); return s.ansichten.some((a) => a.id === blick) ? { ...s, aktiv: blick } : s }
  const setStand = (f) => {
    lokal({ ...normalisieren(typeof f === 'function' ? f(aktuell()) : f), z: Date.now() })
    clearTimeout(uhr.current); uhr.current = setTimeout(senden, 1200)
  }
  const stand = aktuell()
  return [stand, setStand, (id) => (stand.z ? setStand((s) => ({ ...s, aktiv: id })) : setBlick(id)), fehler]
}

function Notiz({ text = '', onChange }) {
  return <Card title="Notizzettel" className="dash-notiz"><textarea aria-label="Notizzettel" rows={5} maxLength={2000} value={text} onChange={(e) => onChange(e.target.value)} placeholder="Nur für dich sichtbar" /></Card>
}

/** Was heute sein muss, steht offen da. Der Rest wartet zugeklappt, mit Zahl. Nichts wird verschwiegen */
function HeuteListe({ liste, children }) {
  const muss = liste.filter((a) => a.heute), rest = liste.filter((a) => !a.heute), [auf, setAuf] = useState(false), offen = auf || !muss.length
  return <>
    {muss.length > 0 ? <><h3 className="heute-gruppe">Muss heute</h3><ul className="heute-liste">{muss.map(children)}</ul></> : <p className="muted">Nichts, was heute sein muss.</p>}
    {rest.length > 0 && (muss.length ? <Btn className="small heute-rest" aria-expanded={auf} onClick={() => setAuf(!auf)}>Wenn Zeit ist ({rest.length}) {auf ? '▴' : '▾'}</Btn> : <h3 className="heute-gruppe">Wenn Zeit ist</h3>)}
    {offen && rest.length > 0 && <ul className="heute-liste">{rest.map(children)}</ul>}
  </>
}

function NeuesKarte() {
  const nav = useNavigate()
  const s = useLoad(() => meldungenLaden(4))
  return <Card title="Neuigkeiten" actions={<Btn className="small" onClick={() => nav('/neues')}>Alle zeigen</Btn>}>
    {(s.data?.liste || []).map((m) => <MeldungZeile key={m.id} m={m} neu={m.id > s.data.bis} />)}
    {s.data && !s.data.liste.length && <p className="muted">Noch nichts passiert.</p>}
  </Card>
}

function TicketKarte() {
  const nav = useNavigate()
  const s = useLoad(() => ticketsLaden())
  const l = sortiert((s.data || []).filter((t) => t.status !== 'erledigt'))
  return <Card title={`Tickets (${l.length} offen)`} actions={<><Btn className="small" onClick={() => nav('/tickets?neu=1')}>+ Neu</Btn><Btn className="small" onClick={() => nav('/tickets')}>Alle zeigen</Btn></>}>
    {l.slice(0, 4).map((t) => <button key={t.id} type="button" className="neues-zeile" onClick={() => nav(`/tickets?id=${t.id}`)}>
      <Icon name="ticket" size={20} /><span><b>{t.titel}</b><small>{ticketNr(t)}{t.faellig && ` · bis ${datum(t.faellig)}`}</small></span>{t.prioritaet !== 'normal' && <Badge color={T_PRIO[t.prioritaet][1]}>{T_PRIO[t.prioritaet][0]}</Badge>}
    </button>)}
    {s.data && !l.length && <p className="muted">Keine offenen Tickets.</p>}
  </Card>
}

function PostKarte() {
  const nav = useNavigate()
  const s = useLoad(() => q(supabase.from('posteingang').select('id, betreff, absender, dateiname, empfangen_am').eq('status', 'neu').order('empfangen_am', { ascending: false }).limit(50)))
  const l = s.data || []
  return <Card title={`Posteingang (${l.length} neu)`} actions={<Btn className="small" onClick={() => nav('/posteingang')}>Öffnen</Btn>}>
    {l.slice(0, 6).map((p) => <button key={p.id} type="button" className="neues-zeile" onClick={() => nav('/posteingang')}><Icon name="posteingang" size={20} /><span><b>{p.betreff || p.dateiname}</b><small>{p.absender}</small></span></button>)}
    {s.data && !l.length && <p className="muted">Nichts Neues.</p>}
  </Card>
}

/** Kennzahl, die beim Anklicken weiterführt */
function Verweis({ ziel, children }) {
  const nav = useNavigate()
  return <div role="link" tabIndex={0} className="stat-link" onClick={() => nav(ziel)} onKeyDown={(e) => e.key === 'Enter' && nav(ziel)}>{children}</div>
}

function ZielStat({ label, ist, ziel, format }) {
  const z = zielstand(ist, ziel)
  return <div className="ziel-stat"><Stat label={label} value={format(ist)} sub={z ? `Ziel: ${format(ziel)} · ${z.prozent} %` : 'Kein Ziel festgelegt'} color={z?.erreicht ? 'gut' : ''}/>{z && <progress className="cockpit-ziel" max={100} value={z.balken} aria-label={`${label}: ${z.prozent} Prozent`}/>}</div>
}
