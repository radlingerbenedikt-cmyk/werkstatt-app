export const T_STATUS = { neu: ['Neu', 'orange'], in_arbeit: ['In Arbeit', 'blau'], wartet: ['Wartet', 'gelb'], erledigt: ['Erledigt', 'gruen'] }
export const T_ART = { aufgabe: 'Aufgabe', anfrage: 'Kundenanfrage', reklamation: 'Reklamation', betrieb: 'Werkstatt und Geräte', app: 'App und Technik' }
export const T_PRIO = { dringend: ['Dringend', 'rot'], hoch: ['Hoch', 'gelb'], normal: ['Normal', 'grau'], niedrig: ['Niedrig', 'grau'] }
const RANG = Object.keys(T_PRIO)

export const ticketNr = (t) => `T-${t.nr}`
export const ueberfaellig = (t, heute) => t.status !== 'erledigt' && !!t.faellig && t.faellig < heute

/** Dringendes zuerst, dann nach Frist, dann ältestes zuerst; Erledigtes: zuletzt erledigt oben */
export function sortiert(l) {
  return [...l].sort((a, b) => (a.status === 'erledigt' && b.status === 'erledigt')
    ? String(b.erledigt_am).localeCompare(String(a.erledigt_am))
    : RANG.indexOf(a.prioritaet) - RANG.indexOf(b.prioritaet) || (a.faellig || '9999').localeCompare(b.faellig || '9999') || a.nr - b.nr)
}
export function filtern(l, { text = '', wer = '', ich = '' } = {}) {
  const s = text.trim().toLowerCase()
  return l.filter((t) => (!wer || (wer === 'mir' ? t.zustaendig === ich : !t.zustaendig))
    && (!s || [ticketNr(t), t.titel, t.beschreibung, t.zustaendig, t.kunde?.anzeigename, t.auftrag?.auftragsnr].some((x) => (x || '').toLowerCase().includes(s))))
}
/** Verweis zum Anlegen aus Chat, Kunde oder Auftrag */
export const neuesTicket = (o) => `/tickets?${new URLSearchParams({ neu: '1', ...Object.fromEntries(Object.entries(o).filter(([, v]) => v)) })}`
