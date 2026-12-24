// Auf ganze Stück aufrunden. 94,50 / 15,75 ergibt im Rechner 6,000000000000001 und wäre mit Math.ceil 7.
export const aufrunden = (x) => (Number.isFinite(x) ? Math.ceil(Number(x.toPrecision(11))) : x)
