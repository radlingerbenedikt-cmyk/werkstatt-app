/** Bild aus einer data:-Adresse als Bytes. Eigene Datei, damit die PDF-Erzeugung ohne Supabase testbar ist. */
export const dataUrlBytes = (u) => Uint8Array.from(atob(u.split(',')[1]), (c) => c.charCodeAt(0))
