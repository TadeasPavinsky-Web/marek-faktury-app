/* Účet, IBAN a obsah QR kódu (standard QR Platba / SPAYD). */
const BIC = {
  '0100': 'KOMBCZPPXXX', '0300': 'CEKOCZPP', '0600': 'AGBACZPP', '0710': 'CNBACZPP', '0800': 'GIBACZPX',
  '2010': 'FIOBCZPP', '2070': 'MPUBCZPP', '2250': 'CTASCZ22', '2600': 'CITICZPX', '2700': 'BACXCZPP',
  '3030': 'AIRACZPP', '3500': 'INGBCZPP', '5500': 'RZBCCZPP', '6100': 'EQBKCZPP', '6210': 'BREXCZPP'
};

function mod97(s) {
  let z = 0;
  for (const c of s) z = (z * 10 + +c) % 97;
  return z;
}
function vaha11(cislo) {            // kontrola čísla účtu podle ČNB
  const v = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1];
  return [...cislo.padStart(10, '0')].reduce((s, c, i) => s + c * v[i], 0) % 11 === 0;
}
/* "43-123/0100" -> { iban, banka } nebo null, když číslo účtu nesedí */
function rozeberUcet(text) {
  const m = String(text || '').replace(/\s/g, '').match(/^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/);
  if (!m) return null;
  const predcisli = (m[1] || '').padStart(6, '0'), cislo = m[2].padStart(10, '0'), banka = m[3];
  if (!vaha11(predcisli) || !vaha11(cislo) || !+cislo) return null;
  const bban = banka + predcisli + cislo;
  const kontrola = String(98 - mod97(bban + '123500')).padStart(2, '0');   // C=12, Z=35
  return { iban: 'CZ' + kontrola + bban, banka };
}
const bezHacku = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .,\/-]/g, '').trim();
function qrText({ iban, haleru, vs, prijemce }) {
  return ['SPD*1.0', 'ACC:' + iban, 'AM:' + (haleru / 100).toFixed(2), 'CC:CZK', 'X-VS:' + vs,
    'RN:' + bezHacku(prijemce).slice(0, 35), 'MSG:QR Faktura ' + vs].join('*');
}
function icoSedi(ico) {
  if (!/^\d{8}$/.test(ico)) return false;
  const s = [...ico.slice(0, 7)].reduce((a, c, i) => a + c * (8 - i), 0);
  return (11 - s % 11) % 10 === +ico[7];
}
