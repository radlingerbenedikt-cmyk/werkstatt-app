// Alte KI-Schnittstelle bewusst deaktiviert; neue App nutzt assistent_abfrage direkt.
Deno.serve(() => new Response(JSON.stringify({ error: 'Freie KI-Fragen sind deaktiviert. Bitte App aktualisieren.' }), { status: 410, headers: { 'content-type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' } }))
