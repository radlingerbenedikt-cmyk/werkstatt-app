import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Btn, Card, Kennzeichen, Loading, Page, Stat, useLoad } from '../ui'
import { useRechte } from '../Rechte'
import { bedarfLaden, TeilePunkt } from '../TeileAmpel'
import { erinnernLaden, nochErinnern } from '../TerminErinnerung'
import { blattDrucken } from '../lib/blatt'
import { datum, eur, isoDatum, uhr, zeitText } from '../lib/format'
import { mitLuecken } from '../lib/ladefehler'
import { seitenRecht } from '../lib/rechte'
import { tagStart } from '../lib/kalender'
import { teileAmpel } from '../lib/teilebedarf'
import { geldHeute, offenePunkte } from '../lib/tagesabschluss'

const auto = (a) => a.fahrzeug?.kennzeichen || a.auftragsnr
const termin = (a) => zeitText(a.termin, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Der Tag auf einer Seite: erledigt, eingenommen, noch offen, morgen */
export default function Tagesabschluss() {
  const nav = useNavigate(), darf = useRechte(), { firma } = useFirma()
  const tag = isoDatum(), geldRecht = darf('rechnungen')
  const state = useLoad(async () => {
    const [holen, fehlt] = mitLuecken()
    const felder = 'id, auftragsnr, status, fertig_am, benachrichtigt_am, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)'
    const [heute, fertig, re, zahlungen, entwuerfe, op, uhren, teile, morgen] = await Promise.all([
      q(supabase.from('auftrag').select(felder).gte('fertig_am', tagStart(new Date()).toISOString()).in('status', ['fertig', 'abgerechnet']).order('fertig_am')),
      q(supabase.from('auftrag').select(felder).eq('status', 'fertig').limit(500)),
      geldRecht ? holen(q(supabase.from('rechnung').select('id, typ, summe_netto, summe_brutto').eq('status', 'festgeschrieben').eq('rechnungsdatum', tag)), null, 'Rechnungen') : null,
      geldRecht ? holen(q(supabase.from('zahlung').select('betrag, art').eq('datum', tag)), null, 'Zahlungen') : null,
      geldRecht ? holen(q(supabase.from('rechnung').select('id').eq('status', 'entwurf').limit(500)), [], 'Entwürfe') : [],
      geldRecht ? holen(q(supabase.from('v_offene_posten').select('offen, tage_ueberfaellig')), null, 'Offene Posten') : null,
      holen(rpc('stempel_liste').then((l) => l.filter((z) => !z.ende)), [], 'Stempeluhr'),
      holen(bedarfLaden().then((b) => teileAmpel(b.zeilen)), new Map(), 'Teile'),
      holen(erinnernLaden(), [], 'Termine'),
    ])
    return { fehlt, heute, fertig, geld: re && zahlungen && geldHeute(re, zahlungen), entwuerfe, op, uhren, teile, morgen }
  }, [geldRecht])
  if (!state.data) return <Page title="Tagesabschluss"><Loading state={state} /></Page>
  const d = state.data, offenSumme = d.op?.reduce((s, o) => s + Math.max(0, Number(o.offen)), 0), spaet = d.op?.filter((o) => o.tage_ueberfaellig > 0).length
  const punkte = offenePunkte({ uhren: d.uhren.length, fertigOhneNachricht: d.fertig.filter((a) => !a.benachrichtigt_am).length, fertigOhneRechnung: geldRecht ? d.fertig.length : 0, entwuerfe: d.entwuerfe.length,
    teileRot: d.morgen.filter((a) => d.teile.get(a.id)?.farbe === 'rot').length, erinnern: 'termin_erinnerung' in (firma || {}) ? nochErinnern(d.morgen) : 0 }).filter((p) => darf(seitenRecht(p.ziel)))
  const drucken = () => blattDrucken(`Tagesabschluss ${datum(tag)}`, [
    ['Heute fertig', d.heute.length ? d.heute.map((a) => `${auto(a)}, ${a.kunde?.anzeigename || ''}`) : ['Kein Auto']],
    ...(d.geld ? [['Rechnungen und Zahlungen', [`${d.geld.anzahl} Rechnungen${d.geld.stornos ? `, ${d.geld.stornos} Stornos` : ''}: ${eur(d.geld.netto)} netto, ${eur(d.geld.brutto)} brutto`, `Bezahlt: ${eur(d.geld.bezahlt)}`, ...d.geld.arten.map(([a, b]) => `${a}: ${eur(b)}`)]]] : []),
    ['Noch offen', punkte.length ? punkte.map((p) => p.text) : ['Nichts']],
    ['Nächste Termine', d.morgen.length ? d.morgen.map((a) => `${termin(a)}, ${a.fahrzeug?.kennzeichen || ''} ${a.kunde?.anzeigename || ''}${d.teile.get(a.id) ? `, ${d.teile.get(a.id).text}` : ''}`) : ['Keine']],
  ], 'Übersicht aus der Werkstatt-App. Kein Kassenabschluss.')
  return (
    <Page title="Tagesabschluss" sub={zeitText(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })} actions={<Btn onClick={drucken}>Drucken</Btn>}>
      {d.fehlt.length > 0 && <div className="hinweis">Nicht geladen: {d.fehlt.join(', ')}. Die Seite ist deshalb unvollständig. <button type="button" className="link" onClick={state.reload}>Noch einmal laden</button></div>}
      <Card title="Vor Feierabend">
        {punkte.length ? <ul className="tag-liste">{punkte.map((p) => <li key={p.ziel}><button type="button" onClick={() => nav(p.ziel)}><span>{p.text}</span><i aria-hidden="true">›</i></button></li>)}</ul>
          : <p className="muted" style={{ margin: 0 }}>{d.fehlt.length ? 'Nichts gefunden, aber es fehlen Daten.' : 'Alles erledigt. Schönen Feierabend!'}</p>}
      </Card>
      {geldRecht && <>
        <div className="stats">
          {d.geld && <><Stat label="Rechnungen heute" value={eur(d.geld.netto)} sub={`netto, ${d.geld.anzahl} Rechnungen${d.geld.stornos ? `, ${d.geld.stornos} storniert` : ''}`} />
            <Stat label="Heute bezahlt" value={eur(d.geld.bezahlt)} sub={d.geld.arten.map(([a, b]) => `${a} ${eur(b)}`).join(' · ') || 'keine Zahlung eingetragen'} color="gut" /></>}
          {d.op && <Stat label="Noch zu bekommen" value={eur(offenSumme)} sub={spaet ? `${spaet} überfällig` : 'nichts überfällig'} color={spaet ? 'warn' : ''} />}
        </div>
        <p className="muted">Eine Übersicht zum Nachsehen, kein Kassenabschluss für das Finanzamt.</p>
      </>}
      <Card title={`Heute fertig (${d.heute.length})`}>
        {d.heute.length ? <ul className="tag-liste">{d.heute.map((a) => <li key={a.id}><button type="button" onClick={() => nav(`/auftraege/${a.id}`)}><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} /><span>{a.kunde?.anzeigename}</span><small className="muted">{uhr(a.fertig_am)}</small></button></li>)}</ul>
          : <p className="muted" style={{ margin: 0 }}>Heute wurde kein Auto fertig.</p>}
      </Card>
      <Card title={`Nächste Termine (${d.morgen.length})`}>
        {d.morgen.length ? <ul className="tag-liste">{d.morgen.map((a) => <li key={a.id}><button type="button" onClick={() => nav(`/auftraege/${a.id}`)}><b>{termin(a)}</b><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz="ohne Auto" /><span>{a.kunde?.anzeigename}</span><TeilePunkt t={d.teile.get(a.id)} /></button></li>)}</ul>
          : <p className="muted" style={{ margin: 0 }}>Bis zum nächsten Arbeitstag steht nichts im Plan.</p>}
      </Card>
    </Page>
  )
}
