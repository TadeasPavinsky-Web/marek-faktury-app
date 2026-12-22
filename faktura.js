/* Vzhled faktury. sestav() spočítá, kde co leží, a z toho se kreslí náhled, tisk i PDF,
   takže všechno vypadá stejně. Rozměry jsou v bodech (A4 = 595 x 842), y se měří shora. */
const SIRKA = 595.28, VYSKA = 841.89, L = 38, P = 555, STRED = 302;

const bajty = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const pismaPripravena = Promise.all(Object.entries(PISMA).map(([k, d]) =>
  new FontFace('Fa' + k, bajty(d)).load().then(f => document.fonts.add(f))));

const platno = document.createElement('canvas').getContext('2d');
function sirkaTextu(t, pismo, vel) {
  platno.font = '100px Fa' + pismo;
  platno.fontKerning = 'none';
  return platno.measureText(t).width * vel / 100;
}
function zalom(text, pismo, vel, max) {
  const radky = [];
  for (const odstavec of String(text).split('\n')) {
    let r = '';
    for (let slovo of odstavec.split(/ +/)) {
      if (r && sirkaTextu(r + ' ' + slovo, pismo, vel) > max) { radky.push(r); r = ''; }
      while (sirkaTextu(slovo, pismo, vel) > max) {         // slovo delší než celý řádek
        let n = slovo.length - 1;
        while (n > 1 && sirkaTextu(slovo.slice(0, n), pismo, vel) > max) n--;
        if (r) { radky.push(r); r = ''; }
        radky.push(slovo.slice(0, n)); slovo = slovo.slice(n);
      }
      r = r ? r + ' ' + slovo : slovo;
    }
    radky.push(r);
  }
  return radky;
}

const castka = h => {
  const [k, d] = (Math.abs(h) / 100).toFixed(2).split('.');
  return (h < 0 ? '-' : '') + k.replace(/\B(?=(\d{3})+$)/g, '\u00a0') + ',' + d;
};
const datumF = iso => iso.split('-').reverse().join('.');
const cenaPolozky = p => Math.round(p.mnozstvi * p.cena);
const celkem = f => f.polozky.reduce((s, p) => s + cenaPolozky(p), 0);
const cisloText = n => String(n).replace('.', ',');

function sestav(f, podpis) {
  const strany = [[]];
  let s = strany[0];
  const text = (t, x, y, vel = 9.5, pismo = 'R', kam = 'l') => { if (t) s.push({ typ: 'text', t: String(t), x, y, vel, pismo, kam }); };
  const cara = (x1, x2, y, tl = .8) => s.push({ typ: 'cara', x1, x2, y, tl });
  const d = f.dodavatel, o = f.odberatel;

  text('Faktura č. ' + f.cislo, L, 60, 18, 'B');
  text(d.dph, P, 56, 10, 'I', 'p');

  const osoba = (nadpis, k, x, konec) => {
    text(nadpis, x, 106, 15.5, 'B');
    cara(x, konec, 112);
    let y = 128;
    for (const r of zalom(k.jmeno, 'B', 9.5, konec - x)) { text(r, x, y, 9.5, 'B'); y += 12.6; }
    for (const u of [k.ulice, [k.psc, k.mesto].filter(Boolean).join(' '), k.zeme])
      if (u) for (const r of zalom(u, 'R', 9.5, konec - x)) { text(r, x, y); y += 12.6; }
    y += 12.6;
    if (k.ico) { text('IČO: ' + k.ico, x, y); y += 12.6; }
    if (k.dic) { text('DIČ: ' + k.dic, x, y); y += 12.6; }
    return y;
  };
  let y = Math.max(228, osoba('Dodavatel', d, L, 262) + 8, osoba('Odběratel', o, STRED, P) + 8);

  cara(L, P, y);
  const dvojice = (pary, x, y0) => pary.forEach(([a, b], i) => {
    text(a + ':', x, y0 + i * 10.8, 8.8, 'R', 'p');
    text(b, x + 5, y0 + i * 10.8, 8.8);
  });
  dvojice([['Způsob platby', 'Bankovní převod'], ['Datum vystavení', datumF(f.vystaveno)], ['Datum splatnosti', datumF(f.splatnost)]], 160, y + 28);
  dvojice([['Číslo účtu', d.ucet], ['IBAN', d.iban], ...(d.bic ? [['SWIFT/BIC', d.bic]] : []), ['Variabilní symbol', f.cislo]], 342, y + 23);
  s.push({ typ: 'qr', x: P - 62, y: y + 5, vel: 62, data: qrText({ iban: d.iban, haleru: celkem(f), vs: f.cislo, prijemce: d.jmeno }) });
  y += 72;
  cara(L, P, y);

  const hlavicka = () => {
    text('Popis', L, y, 8.8, 'B');
    text('Množství', 418, y, 8.8, 'B', 'p');
    text('Cena za mj.', 474, y, 8.8, 'B', 'p');
    text('Celkem', P, y, 8.8, 'B', 'p');
    cara(L, P, y + 9, .5);
    y += 25;
  };
  const novaStrana = () => { s = []; strany.push(s); text('Faktura č. ' + f.cislo, L, 50, 10, 'B'); y = 80; };
  y += 45;
  hlavicka();
  for (const p of f.polozky) {
    const radky = zalom(p.popis, 'R', 9, 318);
    if (y + radky.length * 12 > 790) { novaStrana(); hlavicka(); }
    text(cisloText(p.mnozstvi) + ' ' + p.jednotka, 411, y, 9, 'R', 'p');
    text(castka(p.cena), 474, y, 9, 'R', 'p');
    text(castka(cenaPolozky(p)) + '\u00a0Kč', P, y, 9, 'R', 'p');
    for (const r of radky) { text(r, L, y, 9); y += 12; }
    y += 5;
  }
  y -= 7;
  cara(L, P, y);
  if (y + 215 > 800) novaStrana();

  const suma = castka(celkem(f)) + '\u00a0Kč';
  y += 32;
  text(suma, P, y, 13, 'B', 'p');
  text('Celkem k úhradě:', P - sirkaTextu(suma, 'B', 13) - 5, y, 13, 'R', 'p');

  /* podpis a razítko */
  const sx = 440;
  y += 115;
  if (podpis) {
    const m = Math.min(130 / podpis.w, 58 / podpis.h);
    s.push({ typ: 'obr', data: podpis.data, x: sx - podpis.w * m / 2, y: y - 4 - podpis.h * m, w: podpis.w * m, h: podpis.h * m });
  }
  cara(sx - 89, sx + 89, y);
  text('Podpis', sx, y + 13, 9.8, 'R', 's');
  y += 55;
  text(d.jmeno, sx, y, 9.6, 'SB', 's');
  text([d.ulice, d.mesto].filter(Boolean).join(', '), sx, y + 12.4, 9.6, 'S', 's');
  text([d.psc, 'IČO ' + d.ico].filter(Boolean).join(', '), sx, y + 24.8, 9.6, 'S', 's');
  return strany;
}

function qrCtverce({ data, x, y, vel }) {
  const q = qrcode(0, 'M');
  q.addData(data); q.make();
  const n = q.getModuleCount(), m = vel / n, ven = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c)) continue;
    let k = c; while (k < n && q.isDark(r, k)) k++;
    ven.push([x + c * m, y + r * m, (k - c) * m, m]); c = k;
  }
  return ven;
}

/* náhled a tisk */
function doSvg(strany) {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (n, a, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t) e.textContent = t; return e; };
  return strany.map(prvky => {
    const svg = el('svg', { viewBox: `0 0 ${SIRKA} ${VYSKA}`, class: 'strana', role: 'img', 'aria-label': 'Náhled faktury' });
    svg.append(el('rect', { width: SIRKA, height: VYSKA, fill: '#fff' }));
    for (const p of prvky) {
      if (p.typ === 'text') svg.append(el('text', { x: p.x, y: p.y, 'font-size': p.vel, 'font-family': 'Fa' + p.pismo, 'text-anchor': { l: 'start', p: 'end', s: 'middle' }[p.kam], fill: '#111' }, p.t));
      if (p.typ === 'cara') svg.append(el('line', { x1: p.x1, x2: p.x2, y1: p.y, y2: p.y, stroke: '#111', 'stroke-width': p.tl }));
      if (p.typ === 'qr') svg.append(el('path', { d: qrCtverce(p).map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join(''), fill: '#000', 'shape-rendering': 'crispEdges' }));
      if (p.typ === 'obr') svg.append(el('image', { href: p.data, x: p.x, y: p.y, width: p.w, height: p.h }));
    }
    return svg;
  });
}

/* PDF do přílohy */
async function doPdf(strany, nazev, autor) {
  const { PDFDocument, rgb } = PDFLib;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(nazev); pdf.setAuthor(autor); pdf.setLanguage('cs-CZ');
  const pisma = {};
  for (const k in PISMA) pisma[k] = await pdf.embedFont(bajty(PISMA[k]), { features: { kern: false, liga: false } });
  const cerna = rgb(.07, .07, .07);
  for (const prvky of strany) {
    const st = pdf.addPage([SIRKA, VYSKA]);
    for (const p of prvky) {
      if (p.typ === 'text') {
        const w = pisma[p.pismo].widthOfTextAtSize(p.t, p.vel);
        st.drawText(p.t, { x: p.x - { l: 0, p: w, s: w / 2 }[p.kam], y: VYSKA - p.y, size: p.vel, font: pisma[p.pismo], color: cerna });
      }
      if (p.typ === 'cara') st.drawLine({ start: { x: p.x1, y: VYSKA - p.y }, end: { x: p.x2, y: VYSKA - p.y }, thickness: p.tl, color: cerna });
      if (p.typ === 'qr') st.drawSvgPath(qrCtverce(p).map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join(''), { x: 0, y: VYSKA, color: rgb(0, 0, 0), borderWidth: 0 });
      if (p.typ === 'obr') st.drawImage(await pdf.embedPng(p.data), { x: p.x, y: VYSKA - p.y - p.h, width: p.w, height: p.h });
    }
  }
  return new File([await pdf.save()], nazev + '.pdf', { type: 'application/pdf' });
}
