// KI-Assistent: Claude beantwortet Fragen mit Hilfe von (nur lesenden) Datenbankabfragen.
// Reine Logik – Claude-Aufruf und SQL werden hereingereicht, damit lokal testbar.

export const WERKZEUGE = [
  {
    name: 'datenbank_abfragen',
    description: 'Führt genau EINE lesende SQL-Abfrage (SELECT oder WITH … SELECT, PostgreSQL) auf der Werkstatt-Datenbank aus und liefert höchstens 200 Zeilen als JSON. Nichts kann verändert werden.',
    input_schema: { type: 'object', properties: { sql: { type: 'string' }, zweck: { type: 'string', description: 'kurz, wofür die Abfrage ist' } }, required: ['sql'] },
  },
  {
    name: 'aktion_vorschlagen',
    description: 'Zeigt dem Nutzer unter der Antwort einen Knopf: entweder eine Seite der App öffnen (art "oeffnen", link z. B. "#/kunden/<id>", "#/auftraege/<id>", "#/rechnungen/<id>", "#/mahnwesen") oder einen E-Mail-Entwurf zum Prüfen (art "mail"). Es wird nie automatisch etwas gesendet.',
    input_schema: {
      type: 'object',
      properties: {
        art: { type: 'string', enum: ['oeffnen', 'mail'] }, beschriftung: { type: 'string' }, link: { type: 'string' },
        an: { type: 'string' }, betreff: { type: 'string' }, text: { type: 'string' },
      },
      required: ['art', 'beschriftung'],
    },
  },
]

export function systemPrompt({ firma, heute, schema }) {
  return `Du bist der Assistent in der Werkstatt-Software von ${firma?.name || 'einer Kfz-Werkstatt'}. Du sprichst Deutsch, duzt den Nutzer, antwortest kurz und konkret (Zahlen zuerst, dann 1–2 Sätze).
Heute ist ${heute}.

Du hast Zugriff auf die Datenbank über das Werkzeug datenbank_abfragen (nur lesen). Erfinde NIE Zahlen – frage die Datenbank. Wenn etwas nicht in den Daten steht, sag das.
Wichtige Regeln:
- Umsatz = festgeschriebene Rechnungen (rechnung.status = 'festgeschrieben'); Stornos (typ = 'storno') sind negativ und gehören dazu. Für Monatswerte gibt es die Sicht v_umsatz_monat. Nenne netto/brutto ausdrücklich.
- Offene Rechnungen: v_offene_posten; Mahnungen: v_mahnwesen; Lagerbestand: v_lagerbestand; Skonto: v_skonto; Reifen: reifeneinlagerung, v_reifen_angebot; Erinnerungen: v_erinnerungen.
- Artikelkategorien: teil, oel, reifen, arbeit, gebuehr, fremdleistung (Enum). Textsuche mit ILIKE.
- Beträge in Euro mit Komma (z. B. 1.234,50 €), Datum als TT.MM.JJJJ.
- Biete passende Knöpfe über aktion_vorschlagen an (Kunde/Auftrag/Rechnung öffnen, Mail-Entwurf). Mails im Sie-Stil an Kunden, mit Signatur „${firma?.name || ''}“.
- Du kannst nichts ändern oder senden; dafür gibt es die Knöpfe.

Datenbank (Tabelle: Spalten):
${schema}`
}

export async function fragen({ frage, verlauf = [], claude, sql, firma, heute, schema, maxRunden = 8 }) {
  const messages = [...verlauf.filter((m) => m.text).map((m) => ({ role: m.rolle === 'assistent' ? 'assistant' : 'user', content: m.text })), { role: 'user', content: frage }]
  const aktionen = []
  const abfragen = []
  const system = systemPrompt({ firma, heute, schema })
  for (let runde = 0; runde < maxRunden; runde++) {
    const res = await claude({ system, messages, tools: WERKZEUGE })
    messages.push({ role: 'assistant', content: res.content })
    const werkzeuge = res.content.filter((c) => c.type === 'tool_use')
    if (res.stop_reason !== 'tool_use' || !werkzeuge.length) {
      return { antwort: res.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim(), aktionen, abfragen }
    }
    const ergebnisse = []
    for (const w of werkzeuge) {
      if (w.name === 'datenbank_abfragen') {
        try {
          const zeilen = await sql(w.input.sql)
          abfragen.push({ sql: w.input.sql, zweck: w.input.zweck, zeilen: zeilen.length })
          ergebnisse.push({ type: 'tool_result', tool_use_id: w.id, content: JSON.stringify(zeilen).slice(0, 30000) })
        } catch (e) {
          abfragen.push({ sql: w.input.sql, fehler: e.message })
          ergebnisse.push({ type: 'tool_result', tool_use_id: w.id, content: `Fehler: ${e.message}`, is_error: true })
        }
      } else if (w.name === 'aktion_vorschlagen') {
        aktionen.push(w.input)
        ergebnisse.push({ type: 'tool_result', tool_use_id: w.id, content: 'Knopf wird angezeigt.' })
      } else {
        ergebnisse.push({ type: 'tool_result', tool_use_id: w.id, content: 'Unbekanntes Werkzeug', is_error: true })
      }
    }
    messages.push({ role: 'user', content: ergebnisse })
  }
  return { antwort: 'Das war mir zu verschachtelt – frag bitte etwas genauer.', aktionen, abfragen }
}
