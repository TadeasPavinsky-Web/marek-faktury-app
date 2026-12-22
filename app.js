/* Obrazovky a ukládání. Všechna data zůstávají jen v tomhle telefonu (localStorage). */
const KLIC = 'faktury.data';
const VYCHOZI = {
  verze: 1,
  ja: { jmeno: '', ulice: '', psc: '', mesto: '', zeme: 'Česká republika', ico: '', dic: '', dph: 'Neplátce DPH',
        ucet: '', bic: '', dni: 10, dalsi: '', popis: 'Fakturuji Vám za provedení řezbářské práce.' },
  podpis: null, faktury: [], koncept: null, zaloha: null
};
let db = nacti();

function nacti() {
  try {
    const d = JSON.parse(localStorage.getItem(KLIC));
    if (d) return { ...structuredClone(VYCHOZI), ...d, ja: { ...VYCHOZI.ja, ...d.ja } };
  } catch (e) { console.error(e); }
  return structuredClone(VYCHOZI);
}
function uloz() {
  try { localStorage.setItem(KLIC, JSON.stringify(db)); return true; }
  catch (e) { hlas('Nepodařilo se uložit. Zkontroluj, jestli je v telefonu místo.'); return false; }
}

/* ---------- pomůcky ---------- */
const app = document.getElementById('app');
const h = (znacka, vl = {}, ...deti) => {
  const e = document.createElement(znacka);
  for (const [k, v] of Object.entries(vl)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...deti.flat().filter(x => x != null && x !== false));
  return e;
};
let hlasCas;
function hlas(t) {
  const e = document.getElementById('hlaska');
  e.textContent = t; e.classList.add('je');
  clearTimeout(hlasCas); hlasCas = setTimeout(() => e.classList.remove('je'), 3000);
}
const iso = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const dnes = () => iso(new Date());
const plusDni = (den, n) => { const [r, m, d] = den.split('-').map(Number); return iso(new Date(r, m - 1, d + n)); };
const kratce = den => { const [, m, d] = den.split('-'); return `${+d}. ${+m}.`; };
const cislo = t => { const s = String(t).replace(/[\s\u00a0]|Kč/g, '').replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? +s : NaN; };
const kc = hal => castka(hal).replace(/,00$/, '') + '\u00a0Kč';
const jdi = (kam, nahradit) => { nahradit ? location.replace('#' + kam) : (location.hash = kam); };
const sklonuj = n => n === 1 ? '1 faktura' : n < 5 ? n + ' faktury' : n + ' faktur';

function dalsiCislo(rok, krome) {
  const vRoce = db.faktury.filter(f => f.id !== krome && f.cislo.startsWith(rok) && f.cislo.length === 8).map(f => +f.cislo);
  const start = String(db.ja.dalsi).startsWith(rok) && db.ja.dalsi.length === 8 ? +db.ja.dalsi - 1 : +(rok + '0000');
  return String(Math.max(start, ...vRoce) + 1);
}
const jaHotovo = () => db.ja.jmeno && db.ja.ulice && db.ja.mesto && db.ja.ico && rozeberUcet(db.ja.ucet);
/* poslední známá podoba každého klienta */
function klienti() {
  const m = new Map();
  for (const f of [...db.faktury].sort((a, b) => b.zmeneno - a.zmeneno)) {
    const k = f.odberatel.jmeno.toLowerCase();
    if (!m.has(k)) m.set(k, f.odberatel);
  }
  return [...m.values()];
}

/* pole formuláře: píše rovnou do objektu */
let poradi = 0;
function pole(popisek, obj, klic, vl = {}) {
  const { rady, zmena, ...zbytek } = vl;
  const vstup = h(rady ? 'textarea' : 'input', { value: obj[klic] ?? '', autocomplete: 'off', 'aria-label': popisek, 'aria-describedby': 'ch' + ++poradi, ...(rady ? { rows: rady } : {}), ...zbytek });
  const chyba = h('em', { hidden: true, id: 'ch' + poradi });
  const obal = h('label', { className: 'pole' }, h('small', {}, popisek), vstup, chyba);
  const vyska = () => { if (rady) { vstup.style.height = 'auto'; vstup.style.height = vstup.scrollHeight + 'px'; } };
  vstup.addEventListener('input', () => { obj[klic] = vstup.value; obal.ukaz(''); vyska(); zmena?.(vstup.value); });
  obal.ukaz = (t, jenVaruj) => {
    chyba.textContent = t; chyba.hidden = !t;
    chyba.className = jenVaruj ? 'varuj' : '';
    obal.classList.toggle('chyba', !!t && !jenVaruj);
    vstup.setAttribute('aria-invalid', !!t && !jenVaruj);
  };
  obal.nastav = v => { obj[klic] = v; vstup.value = v; vyska(); };
  obal.vstup = vstup;
  if (rady) requestAnimationFrame(vyska);
  return obal;
}
const icoPole = (popisek, obj, vl = {}) => {
  const p = pole(popisek, obj, 'ico', { inputMode: 'numeric', ...vl });
  p.vstup.addEventListener('change', () => { const v = p.vstup.value.replace(/\s/g, ''); p.nastav(v); if (v && !icoSedi(v)) p.ukaz('Zkontroluj, IČO nevypadá správně.', true); });
  return p;
};
function prvniChyba(chyby) {
  chyby.forEach(([p, t]) => p.ukaz(t));
  if (!chyby.length) return false;
  chyby[0][0].scrollIntoView({ block: 'center' }); chyby[0][0].vstup.focus({ preventScroll: true });
  return true;
}
const hlavicka = (nadpis, odkaz, akce) => h('header', {}, h('h1', {}, nadpis), odkaz && h('button', { className: 'odkaz', onclick: akce }, odkaz));

/* ---------- 1. seznam ---------- */
function seznam() {
  const telo = h('div', { className: 'telo' });
  const nova = db.faktury.filter(f => !db.zaloha || f.zmeneno > db.zaloha).length;
  if (nova) telo.append(h('div', { className: 'info' }, h('span', {}, 'Bez zálohy: ' + sklonuj(nova)), h('button', { className: 'odkaz', onclick: () => { zalohuj(); seznamZnovu(); } }, 'Zálohovat')));
  const roky = {};
  for (const f of [...db.faktury].sort((a, b) => b.cislo.localeCompare(a.cislo, 'cs', { numeric: true }))) (roky[f.vystaveno.slice(0, 4)] ??= []).push(f);
  for (const r of Object.keys(roky).sort().reverse()) {
    telo.append(h('div', { className: 'rok' }, h('b', {}, r), h('span', {}, sklonuj(roky[r].length))));
    for (const f of roky[r]) telo.append(h('button', { className: 'radek', onclick: () => jdi('/faktura/' + f.id) },
      h('span', {}, h('b', {}, f.odberatel.jmeno), h('small', {}, `č. ${f.cislo} · ${kratce(f.vystaveno)}`)), h('strong', {}, kc(celkem(f)))));
  }
  if (!db.faktury.length) telo.append(h('div', { className: 'prazdno' }, h('b', {}, jaHotovo() ? 'Zatím žádná faktura' : 'Nejdřív vyplň svoje údaje'),
    jaHotovo() ? 'První vytvoříš tlačítkem dole.' : 'Stačí jednou. Na faktury se pak doplní samy.'));
  app.replaceChildren(hlavicka('Faktury', 'Moje údaje', () => jdi('/udaje')), telo,
    h('div', { className: 'pata' }, jaHotovo()
      ? h('button', { className: 'tl', onclick: () => jdi('/nova') }, db.koncept ? 'Pokračovat v rozepsané' : 'Nová faktura')
      : h('button', { className: 'tl', onclick: () => jdi('/udaje') }, 'Vyplnit moje údaje')));
}
const seznamZnovu = () => { if (!location.hash || location.hash === '#/') seznam(); };

/* ---------- 2. nová / úprava ---------- */
const prazdnyKlient = () => ({ jmeno: '', ulice: '', psc: '', mesto: '', zeme: 'Česká republika', ico: '', dic: '' });
const prazdnaPolozka = popis => ({ popis, mnozstvi: '1', jednotka: 'ks', cena: '' });

function formular(id) {
  if (!jaHotovo()) return jdi('/udaje', true);
  const puvodni = id && db.faktury.find(f => f.id === id);
  if (id && !puvodni) return jdi('/', true);
  let k;
  if (puvodni) {
    k = structuredClone(puvodni);
    k.polozky = k.polozky.map(p => ({ ...p, mnozstvi: cisloText(p.mnozstvi), cena: castka(p.cena).replace(/,00$/, '') }));
    k.rucneCislo = k.rucneSplatnost = true;
  } else {
    k = db.koncept || { odberatel: prazdnyKlient(), polozky: [prazdnaPolozka(db.ja.popis)] };
    if (!k.rucneDatum) k.vystaveno = dnes();
    if (!k.rucneCislo) k.cislo = dalsiCislo(k.vystaveno.slice(0, 4));
    if (!k.rucneSplatnost) k.splatnost = plusDni(k.vystaveno, +db.ja.dni);
  }
  const zapis = () => { if (!puvodni) { db.koncept = k; uloz(); } };
  const suma = h('b');
  const prepocti = () => {
    const s = k.polozky.reduce((a, p) => a + Math.round((cislo(p.mnozstvi) || 0) * Math.round((cislo(p.cena) || 0) * 100)), 0);
    suma.textContent = kc(s);
  };

  const pCislo = pole('Číslo faktury', k, 'cislo', { inputMode: 'numeric', zmena: () => { k.rucneCislo = true; } });
  const pSplat = pole('Splatnost', k, 'splatnost', { type: 'date', zmena: () => { k.rucneSplatnost = true; } });
  const pVyst = pole('Vystaveno', k, 'vystaveno', { type: 'date', zmena: v => {
    k.rucneDatum = true;
    if (!v) return;
    if (!k.rucneSplatnost) pSplat.nastav(plusDni(v, +db.ja.dni));
    if (!k.rucneCislo) pCislo.nastav(dalsiCislo(v.slice(0, 4)));
  } });

  const o = k.odberatel;
  const pk = {
    jmeno: pole('Jméno nebo firma', o, 'jmeno', { autocapitalize: 'words' }), ulice: pole('Ulice a číslo', o, 'ulice'),
    psc: pole('PSČ', o, 'psc', { inputMode: 'numeric' }), mesto: pole('Město', o, 'mesto', { autocapitalize: 'words' }),
    ico: icoPole('IČO (nepovinné)', o), dic: pole('DIČ (nepovinné)', o, 'dic', { autocapitalize: 'characters' })
  };
  const stitky = h('div', { className: 'stitky' });
  const vypln = kl => { for (const n in pk) { pk[n].nastav(kl[n] || ''); pk[n].ukaz(''); } o.zeme = kl.zeme; zapis(); ukazStitky(); };
  function ukazStitky() {
    const vsichni = klienti();
    stitky.hidden = !vsichni.length;
    stitky.replaceChildren(
      ...vsichni.map(kl => { const zap = kl.jmeno === o.jmeno; return h('button', { type: 'button', className: zap ? 'zap' : '', 'aria-pressed': zap, onclick: () => vypln(kl) }, kl.jmeno); }),
      h('button', { type: 'button', onclick: () => { vypln(prazdnyKlient()); pk.jmeno.vstup.focus(); } }, '+ Nový'));
  }
  pk.jmeno.vstup.addEventListener('input', ukazStitky);
  ukazStitky();

  const seznamPol = h('div');
  let pp = [];
  function ukazPolozky() {
    pp = k.polozky.map(p => ({
      popis: pole('Popis', p, 'popis', { rady: 2 }), mnozstvi: pole('Množství', p, 'mnozstvi', { inputMode: 'decimal' }),
      jednotka: pole('Jedn.', p, 'jednotka'), cena: pole('Cena za jedn. (Kč)', p, 'cena', { inputMode: 'decimal' })
    }));
    seznamPol.replaceChildren(...pp.map((x, i) => h('div', { className: 'polozka' }, x.popis, h('div', { className: 'tri' }, x.mnozstvi, x.jednotka, x.cena),
      k.polozky.length > 1 && h('button', { type: 'button', className: 'odkaz cerveny', onclick: () => { k.polozky.splice(i, 1); ukazPolozky(); zapis(); } }, 'Odebrat položku'))));
    prepocti();
  }
  ukazPolozky();

  function hotovo() {
    const ch = [];
    if (!/^\d{1,10}$/.test(k.cislo.trim())) ch.push([pCislo, 'Jen číslice, nejvýš 10.']);
    else if (db.faktury.some(f => f.id !== id && f.cislo === k.cislo.trim())) ch.push([pCislo, 'Tohle číslo už má jiná faktura.']);
    if (!k.vystaveno) ch.push([pVyst, 'Vyber datum.']);
    if (!k.splatnost) ch.push([pSplat, 'Vyber datum.']);
    else if (k.splatnost < k.vystaveno) ch.push([pSplat, 'Je dřív než vystavení.']);
    for (const [n, t] of [['jmeno', 'Doplň jméno nebo firmu.'], ['ulice', 'Doplň adresu.'], ['mesto', 'Doplň město.']]) if (!o[n].trim()) ch.push([pk[n], t]);
    k.polozky.forEach((p, i) => {
      if (!p.popis.trim()) ch.push([pp[i].popis, 'Napiš, za co fakturuješ.']);
      if (!(cislo(p.mnozstvi) > 0)) ch.push([pp[i].mnozstvi, 'Zadej číslo.']);
      if (!(cislo(p.cena) > 0)) ch.push([pp[i].cena, 'Zadej cenu, třeba 12500.']);
    });
    if (prvniChyba(ch)) return;
    const orez = x => Object.fromEntries(Object.entries(x).map(([a, b]) => [a, typeof b === 'string' ? b.trim() : b]));
    const { iban } = rozeberUcet(db.ja.ucet);
    const { dni, dalsi, popis, ...dodavatel } = db.ja;
    const f = {
      id: id || Date.now().toString(36) + Math.random().toString(36).slice(2, 7), cislo: k.cislo.trim(), vystaveno: k.vystaveno, splatnost: k.splatnost,
      dodavatel: puvodni ? puvodni.dodavatel : { ...dodavatel, iban }, odberatel: orez(o),
      polozky: k.polozky.map(p => ({ popis: p.popis.trim(), jednotka: p.jednotka.trim(), mnozstvi: cislo(p.mnozstvi), cena: Math.round(cislo(p.cena) * 100) })),
      podepsat: puvodni?.podepsat || false, zmeneno: Date.now()
    };
    const pred = db;
    db = { ...db, faktury: [...db.faktury.filter(x => x.id !== f.id), f], koncept: puvodni ? db.koncept : null };
    if (!uloz()) { db = pred; return; }
    navigator.storage?.persist?.();
    jdi('/faktura/' + f.id, true);
  }

  const form = h('form', { noValidate: true, onsubmit: e => { e.preventDefault(); hotovo(); }, oninput: () => { prepocti(); zapis(); }, style: 'display:contents' },
    h('div', { className: 'telo' },
      h('div', { className: 'auto' }, pCislo, h('div', { className: 'dva' }, pVyst, pSplat)),
      h('h2', {}, 'Odběratel'), stitky, pk.jmeno, pk.ulice, h('div', { className: 'uzky' }, pk.psc, pk.mesto), h('div', { className: 'dva' }, pk.ico, pk.dic),
      h('h2', {}, 'Za co'), seznamPol,
      h('button', { type: 'button', className: 'odkaz', style: 'margin-left:-8px', onclick: () => { k.polozky.push(prazdnaPolozka('')); ukazPolozky(); zapis(); pp.at(-1).popis.vstup.focus(); } }, '+ Další položka')),
    h('div', { className: 'pata' }, h('div', { className: 'soucet' }, h('span', {}, 'Celkem'), suma), h('button', { className: 'tl' }, 'Uložit a zobrazit')));
  app.replaceChildren(hlavicka(puvodni ? 'Úprava faktury' : 'Nová faktura', 'Zrušit', () => {
    if (!puvodni) { if (k.odberatel.jmeno && !confirm('Zahodit rozepsanou fakturu?')) return; db.koncept = null; uloz(); }
    jdi(puvodni ? '/faktura/' + id : '/', true);
  }), form);
}

/* ---------- 3. náhled ---------- */
async function nahled(id) {
  const f = db.faktury.find(x => x.id === id);
  if (!f) return jdi('/', true);
  await pismaPripravena;
  if (location.hash !== '#/faktura/' + id) return;
  const obal = h('div', { className: 'nahled' }), nazev = 'Faktura ' + f.cislo;
  let pdf;
  const bPos = h('button', { className: 'tl', onclick: posli }, 'Poslat klientovi');
  const bUl = h('button', { className: 'tl o', onclick: () => { stahni(pdf); hlas('PDF je ve Stažených souborech.'); } }, 'Uložit PDF');
  const bTisk = h('button', { className: 'tl o', onclick: () => {
    document.getElementById('tisk').replaceChildren(...doSvg(strany()));
    const t = document.title; document.title = nazev; print(); document.title = t;
  } }, 'Vytisknout');
  const strany = () => sestav(f, f.podepsat ? db.podpis : null);
  async function kresli() {
    bPos.disabled = bUl.disabled = true;
    obal.replaceChildren(...doSvg(strany()));
    try { pdf = await doPdf(strany(), nazev, f.dodavatel.jmeno); bPos.disabled = bUl.disabled = false; }
    catch (e) { console.error(e); hlas('PDF se nepodařilo vytvořit. Zkus fakturu otevřít znovu.'); }
  }
  async function posli() {
    const co = { files: [pdf], title: nazev };
    if (navigator.canShare?.(co)) {
      try { await navigator.share(co); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    stahni(pdf); hlas('Sdílení tu nejde. PDF je ve Stažených souborech, přilož ho do e-mailu.');
  }
  const pod = h('input', { type: 'checkbox', checked: !!(f.podepsat && db.podpis), onchange: () => {
    if (!db.podpis) { pod.checked = false; return podepis(() => { pod.checked = f.podepsat = true; uloz(); kresli(); }); }
    f.podepsat = pod.checked; uloz(); kresli();
  } });
  app.replaceChildren(hlavicka(f.cislo, 'Upravit', () => jdi('/uprava/' + id)),
    h('label', { className: 'prepinac volba' }, pod, h('span', {}, 'Vložit podpis (na e-mail)')), obal,
    h('div', { className: 'telo', style: 'flex:none;padding-bottom:6px' },
      h('div', { className: 'dva' },
        h('button', { className: 'odkaz', style: 'text-align:left;margin-left:-8px', onclick: () => jdi('/') }, 'Všechny faktury'),
        h('button', { className: 'odkaz cerveny', style: 'text-align:right', onclick: () => {
          if (!confirm(`Opravdu smazat fakturu ${f.cislo}? Nejde to vrátit.`)) return;
          db.faktury = db.faktury.filter(x => x.id !== id); uloz(); jdi('/', true);
        } }, 'Smazat'))),
    h('div', { className: 'pata' }, h('div', { className: 'dva' }, bTisk, bUl), bPos));
  kresli();
}
function stahni(soubor) {
  const url = URL.createObjectURL(soubor);
  const a = h('a', { href: url, download: soubor.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- 4. moje údaje ---------- */
function udaje() {
  const j = { ...db.ja, dalsi: jaHotovo() ? dalsiCislo(dnes().slice(0, 4)) : db.ja.dalsi };
  const p = {
    jmeno: pole('Jméno', j, 'jmeno', { autocapitalize: 'words' }), ulice: pole('Ulice a číslo', j, 'ulice'), psc: pole('PSČ', j, 'psc', { inputMode: 'numeric' }),
    mesto: pole('Město', j, 'mesto', { autocapitalize: 'words' }), ico: icoPole('IČO', j), dph: pole('Poznámka k DPH', j, 'dph'),
    ucet: pole('Číslo účtu', j, 'ucet', { placeholder: '123456789/0100', zmena: ucetZmena }), bic: pole('SWIFT/BIC', j, 'bic', { autocapitalize: 'characters' }),
    dni: pole('Splatnost (dní)', j, 'dni', { inputMode: 'numeric' }), dalsi: pole('Další číslo faktury', j, 'dalsi', { inputMode: 'numeric', placeholder: dnes().slice(0, 4) + '0001' }),
    popis: pole('Obvyklý popis práce', j, 'popis', { rady: 2 })
  };
  const iban = h('p', { className: 'pozn', style: 'margin:-2px 0 10px' });
  function ucetZmena() {
    const u = rozeberUcet(j.ucet);
    iban.textContent = u ? 'IBAN: ' + u.iban.replace(/(.{4})(?=.)/g, '$1 ') : 'IBAN se dopočítá sám.';
    if (u && BIC[u.banka] && (!j.bic || Object.values(BIC).includes(j.bic))) p.bic.nastav(BIC[u.banka]);
  }
  ucetZmena();
  const puvodni = JSON.stringify(j);
  const podpis = h('div');
  const ukazPodpis = () => podpis.replaceChildren(
    h('div', { className: 'podpis' }, db.podpis ? h('img', { src: db.podpis.data, alt: 'Uložený podpis' }) : 'Zatím žádný podpis'),
    h('div', { className: 'dva' }, h('button', { type: 'button', className: 'tl o', onclick: () => podepis(ukazPodpis) }, db.podpis ? 'Podepsat znovu' : 'Podepsat'),
      db.podpis && h('button', { type: 'button', className: 'tl o', onclick: () => { if (confirm('Smazat podpis?')) { db.podpis = null; uloz(); ukazPodpis(); } } }, 'Smazat')));
  ukazPodpis();
  const soubor = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { if (soubor.files[0]) obnov(soubor.files[0]); soubor.value = ''; } });

  function hotovo() {
    const ch = [];
    for (const [n, t] of [['jmeno', 'Doplň jméno.'], ['ulice', 'Doplň adresu.'], ['mesto', 'Doplň město.'], ['ico', 'Doplň IČO.']]) if (!j[n].trim()) ch.push([p[n], t]);
    if (!rozeberUcet(j.ucet)) ch.push([p.ucet, 'Číslo účtu nesedí. Zkontroluj ho, má být třeba 123456789/0100.']);
    if (!/^\d{1,3}$/.test(String(j.dni).trim())) ch.push([p.dni, 'Zadej počet dní.']);
    if (j.dalsi && !/^20\d{6}$/.test(j.dalsi.trim())) ch.push([p.dalsi, 'Rok a 4 číslice, třeba 20260007.']);
    if (prvniChyba(ch)) return;
    for (const n in j) j[n] = String(j[n]).trim();
    j.ucet = j.ucet.replace(/\s/g, ''); j.dni = +j.dni;
    db.ja = j;
    if (uloz()) { hlas('Uloženo.'); jdi('/', true); }
  }
  app.replaceChildren(hlavicka('Moje údaje', 'Zpět', () => { if (JSON.stringify(j) === puvodni || confirm('Odejít bez uložení změn?')) jdi('/', true); }),
    h('form', { noValidate: true, style: 'display:contents', onsubmit: e => { e.preventDefault(); hotovo(); } },
      h('div', { className: 'telo' },
        h('h2', { style: 'margin-top:6px' }, 'Dodavatel'), p.jmeno, p.ulice, h('div', { className: 'uzky' }, p.psc, p.mesto), h('div', { className: 'dva' }, p.ico, p.dph),
        h('p', { className: 'pozn' }, 'Z těchhle údajů se skládá i razítko. Změna platí pro nové faktury, staré zůstanou, jak byly.'),
        h('h2', {}, 'Platba'), p.ucet, iban, p.bic,
        h('h2', {}, 'Nová faktura'), h('div', { className: 'dva' }, p.dni, p.dalsi), p.popis,
        h('h2', {}, 'Podpis na e-mail'), podpis,
        h('h2', {}, 'Záloha'), h('p', { className: 'pozn', style: 'margin-bottom:10px' }, 'Faktury jsou jen v tomhle telefonu. Zálohu si ulož i jinam, třeba na Disk Google.'),
        h('div', { className: 'dva' }, h('button', { type: 'button', className: 'tl o', onclick: zalohuj }, 'Zálohovat'), h('button', { type: 'button', className: 'tl o', onclick: () => soubor.click() }, 'Obnovit')), soubor),
      h('div', { className: 'pata' }, h('button', { className: 'tl' }, 'Uložit'))));
}
function zalohuj() {
  stahni(new File([JSON.stringify({ apka: 'faktury', ...db, koncept: null }, null, 1)], `Zaloha faktur ${dnes()}.json`, { type: 'application/json' }));
  db.zaloha = Date.now(); uloz();
  hlas('Záloha je ve Stažených souborech.');
}
async function obnov(soubor) {
  try {
    const { apka, ...d } = JSON.parse(await soubor.text());
    if (apka !== 'faktury' || !Array.isArray(d.faktury) || !d.ja || !d.faktury.every(f => f.id && f.cislo && f.dodavatel && f.odberatel && Array.isArray(f.polozky))) throw 0;
    if (!confirm(`V záloze: ${sklonuj(d.faktury.length)}. Nahradí všechno, co je teď v apce (${sklonuj(db.faktury.length)}). Pokračovat?`)) return;
    const pred = db;
    db = { ...structuredClone(VYCHOZI), ...d, ja: { ...VYCHOZI.ja, ...d.ja }, zaloha: Date.now() };
    if (!uloz()) { db = pred; return; }
    hlas('Obnoveno.'); jdi('/', true);
  } catch { hlas('Tenhle soubor není záloha z apky.'); }
}

/* podpis prstem */
function podepis(potom) {
  const c = h('canvas'), okno = h('dialog', { 'aria-label': 'Podpis' });
  let g, kresleno = false, posl = null, m = [1e9, 1e9, 0, 0];
  const cisti = () => { g.clearRect(0, 0, c.width, c.height); kresleno = false; m = [1e9, 1e9, 0, 0]; };
  const bod = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  const tah = e => {
    if (!posl) return;
    const b = bod(e);
    g.beginPath(); g.moveTo(...posl); g.lineTo(...b); g.stroke();
    m = [Math.min(m[0], posl[0], b[0]), Math.min(m[1], posl[1], b[1]), Math.max(m[2], posl[0], b[0]), Math.max(m[3], posl[1], b[1])];
    posl = b; kresleno = true;
  };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); posl = bod(e); });
  c.addEventListener('pointermove', e => (e.getCoalescedEvents?.() || []).concat(e).forEach(tah));
  for (const u of ['pointerup', 'pointercancel']) c.addEventListener(u, () => { posl = null; });
  okno.append(h('b', {}, 'Podepiš se prstem'), c, h('div', { className: 'dva' },
    h('button', { className: 'tl o', onclick: () => cisti() }, 'Znovu'),
    h('button', { className: 'tl', onclick: () => {
      if (!kresleno) return okno.close();
      const o = 8, x = Math.max(0, m[0] - o), y = Math.max(0, m[1] - o), w = Math.ceil(m[2] + o - x), v = Math.ceil(m[3] + o - y);
      const v2 = h('canvas', { width: w, height: v });
      v2.getContext('2d').drawImage(c, -x, -y);
      db.podpis = { data: v2.toDataURL('image/png'), w, h: v };
      uloz(); okno.close(); potom();
    } }, 'Uložit')), h('button', { className: 'odkaz', style: 'margin:6px 0 0', onclick: () => okno.close() }, 'Zrušit'));
  okno.addEventListener('close', () => okno.remove());
  document.body.append(okno); okno.showModal();
  c.width = c.clientWidth * 2; c.height = c.clientHeight * 2;
  g = c.getContext('2d'); g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#1d2f6f';
}

/* ---------- přepínání obrazovek ---------- */
function trasa() {
  document.querySelector('dialog')?.close();
  const [, kam, id] = location.hash.slice(1).split('/');
  ({ nova: () => formular(), uprava: () => formular(id), faktura: () => nahled(id), udaje }[kam] || seznam)();
  scrollTo(0, 0);
}
addEventListener('hashchange', trasa);
trasa();
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(console.error);
