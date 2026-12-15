export function uebergabeBereit(status, name, checks) {
 return ['fertig','abgerechnet'].includes(status) && typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 120 && ['arbeiten','schluessel','bestaetigt'].every(k => checks?.[k] === true)
}
