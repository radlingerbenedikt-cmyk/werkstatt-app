import { useMemo, useState } from 'react'
import Icon from '../Icon'
import { rpc } from '../supabase'
import { useLoad } from '../ui'
import { RechtLinks } from './Rechtliches'

/** Öffentliche Buchungsseite für Kunden: Leistung → Tag → Uhrzeit → Daten → fertig */
const eur = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n)
const tagKey = (ts) => new Date(ts).toLocaleDateString('sv-SE')   // YYYY-MM-DD in Ortszeit
const uhr = (ts) => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const tagLang = (ts) => new Date(ts).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
const dauerText = (m) => (m < 60 ? `${m} Min.` : `${(m / 60).toLocaleString('de-DE')} Std.`)

export default function Termin() {
  const angebot = useLoad(() => rpc('termin_angebot'))
  const [wahl, setWahl] = useState(null)        // { art: 'leistung'|'aktion', item }
  const [tag, setTag] = useState(null)
  const [zeit, setZeit] = useState(null)
  const [f, setF] = useState({ name: '', telefon: '', email: '', kennzeichen: '', fahrzeug: '', notiz: '', website: '' })
  const [fertig, setFertig] = useState(null)
  const [fehler, setFehler] = useState(null)
  const [sendet, setSendet] = useState(false)

  const slots = useLoad(async () => {
    if (!wahl) return []
    const r = wahl.art === 'aktion' ? await rpc('aktion_slots', { p_aktion: wahl.item.id }) : await rpc('termin_slots', { p_leistung: wahl.item.id, p_tage: 28 })
    return (r || []).map((x) => (typeof x === 'string' ? x : x.start))
  }, [wahl?.item?.id])

  const tage = useMemo(() => {
    const m = new Map()
    for (const s of slots.data || []) { const k = tagKey(s); if (!m.has(k)) m.set(k, []); m.get(k).push(s) }
    return [...m.entries()]
  }, [slots.data])

  const a = angebot.data
  const F = a?.firma || {}
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const senden = async (e) => {
    e.preventDefault()
    setFehler(null)
    if (!f.telefon && !f.email) return setFehler('Bitte Telefon oder E-Mail angeben, damit wir den Termin bestätigen können.')
    setSendet(true)
    try {
      const r = await rpc('termin_buchen', {
        p_start: zeit, p_name: f.name, p_telefon: f.telefon, p_email: f.email, p_kennzeichen: f.kennzeichen, p_fahrzeug: f.fahrzeug || null, p_notiz: f.notiz || null,
        p_leistung: wahl.art === 'leistung' ? wahl.item.id : null, p_aktion: wahl.art === 'aktion' ? wahl.item.id : null, p_website: f.website || null,
      })
      setFertig(r)
    } catch (err) {
      setFehler(err.message)
      if (/vergeben/.test(err.message)) { setZeit(null); slots.reload() }
    } finally { setSendet(false) }
  }

  const zurueck = () => { if (zeit) setZeit(null); else if (tag) setTag(null); else setWahl(null) }

  return (
    <div className="freigabe-seite termin-seite">
      <div className="freigabe-box">
        <div className="muted" style={{ fontSize: '.85rem' }}>Online-Termin</div>
        <h1 style={{ margin: '2px 0 4px' }}>{F.name || 'Werkstatt'}</h1>
        {F.ort && <div className="muted">{[F.strasse, [F.plz, F.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</div>}
        {angebot.error && <div className="fehler" style={{ marginTop: 16 }}>Die Terminbuchung ist gerade nicht erreichbar. Bitte rufen Sie uns an{F.telefon ? `: ${F.telefon}` : ''}.</div>}
        {a && !F.online && <div className="hinweis" style={{ marginTop: 16 }}>Online-Termine sind gerade nicht möglich. Bitte rufen Sie uns an{F.telefon ? <>: <a href={`tel:${F.telefon}`}>{F.telefon}</a></> : ''}.</div>}

        {fertig ? (
          <div className="portal-karte" style={{ marginTop: 18, textAlign: 'center' }}>
            <div style={{ fontSize: '2.4rem' }}>✔</div>
            <h2>Anfrage ist da!</h2>
            <p><b>{tagLang(fertig.start)}, {uhr(fertig.start)} Uhr</b><br />{fertig.leistung}</p>
            <p className="muted">Wir bestätigen den Termin kurz per {f.telefon ? 'Telefon/WhatsApp' : 'E-Mail'}. Falls etwas nicht passt, melden wir uns.</p>
            {F.telefon && <a className="btn" href={`tel:${F.telefon}`}><Icon name="telefon" /> {F.telefon}</a>}
          </div>
        ) : a && F.online && (
          <>
            {wahl && <button className="link" style={{ margin: '14px 0 0' }} onClick={zurueck}>← zurück</button>}

            {!wahl && <>
              {a.aktionen.filter((x) => x.frei > 0).map((ak) => (
                <button key={ak.id} className="termin-aktion" onClick={() => setWahl({ art: 'aktion', item: ak })}>
                  <span className="badge orange">Aktion</span>
                  <b>{ak.titel} · {tagLang(ak.datum + 'T12:00')}</b>
                  <span>{ak.leistung}{ak.festpreis_brutto ? <> – <b>{eur(ak.festpreis_brutto)}</b></> : ''}</span>
                  <span className="muted">noch {ak.frei} {ak.frei === 1 ? 'Platz' : 'Plätze'} frei</span>
                </button>
              ))}
              <h2 style={{ margin: '20px 0 10px' }}>Was dürfen wir machen?</h2>
              <div className="paket-wahl">
                {a.leistungen.map((l) => (
                  <button key={l.id} onClick={() => setWahl({ art: 'leistung', item: l })}>
                    <span className="zeile-zwischen"><b>{l.name}</b><span className="muted">{l.preis_text || ''}</span></span>
                    <span className="muted">{l.beschreibung ? `${l.beschreibung} · ` : ''}ca. {dauerText(l.dauer_min)}</span>
                  </button>
                ))}
              </div>
              {F.hinweis && <div className="info" style={{ marginTop: 14 }}>{F.hinweis}</div>}
            </>}

            {wahl && !zeit && <>
              <h2 style={{ margin: '12px 0 4px' }}>{wahl.art === 'aktion' ? wahl.item.titel : wahl.item.name}</h2>
              {slots.loading && <div className="laden">Suche freie Termine …</div>}
              {slots.data && !tage.length && <div className="hinweis">Leider gerade keine freien Termine. Rufen Sie uns gerne an{F.telefon ? `: ${F.telefon}` : ''}.</div>}
              {tage.length > 0 && <>
                <div className="label">Tag wählen</div>
                <div className="termin-tage">
                  {tage.map(([k, liste]) => (
                    <button key={k} className={`chip ${tag === k ? 'an' : ''}`} onClick={() => setTag(k)}>
                      <b>{new Date(k + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short' })}</b> {new Date(k + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}
                      <small>{liste.length} frei</small>
                    </button>
                  ))}
                </div>
                {tag && <>
                  <div className="label">Uhrzeit am {tagLang(tag + 'T12:00')}</div>
                  <div className="chips">
                    {(tage.find(([k]) => k === tag)?.[1] || []).map((s) => <button key={s} className="chip" onClick={() => setZeit(s)}>{uhr(s)}</button>)}
                  </div>
                </>}
              </>}
            </>}

            {wahl && zeit && (
              <form onSubmit={senden} className="portal-karte" style={{ marginTop: 12 }}>
                <h2>{tagLang(zeit)}, {uhr(zeit)} Uhr</h2>
                <p className="muted" style={{ marginTop: -4 }}>{wahl.art === 'aktion' ? `${wahl.item.titel}: ${wahl.item.leistung}` : wahl.item.name}</p>
                <div className="form" style={{ gridTemplateColumns: '1fr' }}>
                  <label className="field">Name *<input value={f.name} onChange={set('name')} required autoComplete="name" /></label>
                  <label className="field">Handy / Telefon<input type="tel" value={f.telefon} onChange={set('telefon')} autoComplete="tel" inputMode="tel" /></label>
                  <label className="field">E-Mail<input type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
                  <label className="field">Kennzeichen<input value={f.kennzeichen} onChange={(e) => setF({ ...f, kennzeichen: e.target.value.toUpperCase() })} placeholder="RO-AB 123" autoCapitalize="characters" /></label>
                  <label className="field">Fahrzeug (optional)<input value={f.fahrzeug} onChange={set('fahrzeug')} placeholder="z. B. VW Golf 7" /></label>
                  <label className="field">Anmerkung (optional)<textarea rows={2} value={f.notiz} onChange={set('notiz')} /></label>
                  <input className="falle" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} aria-hidden="true" />
                </div>
                {fehler && <div className="fehler" style={{ marginTop: 12 }}>{fehler}</div>}
                <button className="btn primary gross" style={{ width: '100%', marginTop: 14 }} disabled={sendet}>{sendet ? 'Sende …' : 'Termin anfragen'}</button>
                <p className="muted" style={{ fontSize: '.78rem', marginBottom: 0 }}>Wir verwenden Ihre Angaben, um den Termin zu bestätigen und vorzubereiten. Mehr dazu im <a href="#/datenschutz-hinweis" target="_blank" rel="noreferrer noopener">Datenschutzhinweis</a>.</p>
              </form>
            )}
          </>
        )}
        {fehler && !zeit && <div className="fehler" style={{ marginTop: 12 }}>{fehler}</div>}
        <RechtLinks />
      </div>
    </div>
  )
}
