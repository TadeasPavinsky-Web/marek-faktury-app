# Faktury

Jednoduchá mobilní apka na faktury s QR platbou. Čisté HTML, CSS a JavaScript, bez serveru.

Všechna data (údaje, klienti, faktury, podpis) zůstávají jen v telefonu. V repozitáři žádná nejsou a zálohy sem nenahrávej, je veřejný.

**Instalace na Android:** otevři v Chromu https://tadeaspavinsky-web.github.io/marek-faktury-app/, menu ⋮ a „Přidat na plochu“ / „Nainstalovat“.

| Soubor | Co v něm je |
|---|---|
| `app.js` | obrazovky a ukládání |
| `faktura.js` | vzhled faktury, tisk a PDF |
| `platba.js` | IBAN a obsah QR kódu |
| `style.css` | vzhled apky |
| `sw.js` | běh bez internetu |
| `lib/` | pdf-lib, fontkit, qrcode-generator, písma DejaVu |
