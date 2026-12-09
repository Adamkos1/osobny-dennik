# Osobný denník – prototyp (PWA)

Webová aplikácia na písanie osobných denníkov: viac denníkov, zápisy s automatickými kľúčovými slovami,
označenie dôležitých zápisov, vyhľadávanie podľa slov aj dátumu, archív, zdieľanie (e-mail, iná aplikácia,
export TXT/PDF), zabezpečenie heslom alebo biometriou a synchronizácia medzi zariadeniami v reálnom čase.

## Spustenie

Potrebný je Node.js 22.13 alebo novší (databáza je vstavaná SQLite v Node.js, netreba nič kompilovať).

```bash
npm install
npm run seed     # voliteľné: ukážkové dáta
npm start        # http://localhost:3000
npm test         # automatické testy aplikačnej logiky (API)
```

## Testy a report

```bash
npx playwright install chromium   # raz – stiahne prehliadač pre GUI testy
npm run test:gui                  # 13 automatizovaných GUI scenárov (TS.01 – TS.13) v prehliadači
npm run test:report               # API testy + GUI testy, vytvorí report
npm run test:gui:report           # otvorí HTML report (playwright-report/index.html)
```

Výstupy: `playwright-report/` (HTML report so snímkami obrazovky ku každému kroku), `e2e-screenshots/` (snímky),
`test-report/api-junit.xml` (výsledky API testov). GUI testy sa dajú spustiť aj proti nasadenej aplikácii:
`BASE_URL=https://<vasa-adresa>.onrender.com npm run test:gui`.

## Nasadenie na verejný server (Render.com, zadarmo)

1. Nahrajte priečinok `osobny-dennik` do nového repozitára na GitHub (bez `node_modules` a `data`).
2. Na https://render.com sa prihláste cez GitHub a zvoľte **New → Blueprint**, vyberte repozitár.
   Render načíta súbor `render.yaml` a vytvorí webovú službu `osobny-dennik`.
3. Po nasadení (2 – 4 min) je aplikácia na adrese `https://osobny-dennik.onrender.com` (alebo podobnej).
   Adresa sa do aplikácie doplní sama (premenná `RENDER_EXTERNAL_URL`), biometria funguje vďaka HTTPS.
4. Pri štarte sa do prázdnej databázy vložia ukážkové dáta (`npm run start:hosting`).

Bezplatná služba sa po 15 min nečinnosti uspí (prvé načítanie potom trvá asi 30 s) a pri reštarte sa databáza
vráti do ukážkového stavu – pre prototyp to stačí.

Ukážkové účty (po `npm run seed`): `jana@example.com`, `peter@example.com`, `lucia@example.com`, heslo `heslo1234`.
Denník „Cestovanie“ používateľky Jana má heslo `1234`.

## Konfigurácia (premenné prostredia)

| Premenná | Význam | Predvolene |
|---|---|---|
| `PORT` | port servera | `3000` |
| `DB_FILE` | súbor databázy SQLite | `data/dennik.db` |
| `ORIGIN`, `RP_ID` | verejná adresa a doména pre WebAuthn (biometria) | `RENDER_EXTERNAL_URL` alebo `http://localhost:3000` |
| `SMTP_URL` | SMTP server na odosielanie e-mailov, napr. `smtps://user:pass@smtp.example.com` | bez SMTP sa e-maily ukladajú do `data/outbox` |

Biometria (WebAuthn) funguje len na `localhost` alebo cez HTTPS.

## Štruktúra (zodpovedá návrhu v ArchiMate, kapitola 10 DNR)

```
public/                          Webový klient (PWA): HTML, CSS, JS, manifest, service worker
server.js                        spustenie Aplikačného servera
server/app.js                    Aplikačný server – skladá moduly, rozhrania REST API (/api) a WebSocket (/ws)
server/moduly/ucty.js            Modul účtov a zabezpečenia     – DFD proces 1 (registrácia, prihlásenie, biometria, odomknutie)
server/moduly/denniky-zapisy.js  Modul denníkov a zápisov       – DFD procesy 2 a 3 (denníky, zápisy, kľúčové slová, označenie)
server/moduly/vyhladavanie.js    Modul vyhľadávania             – DFD proces 4 (zoznam, triedenie, vyhľadávanie, detail)
server/moduly/archivacia.js      Modul archivácie               – DFD proces 5 (zmazanie, obnova, aktér Čas)
server/moduly/zdielanie-export.js Modul zdieľania a exportu     – DFD proces 6 (zdieľanie e-mailom, export TXT/PDF)
server/moduly/synchronizacia.js  Modul synchronizácie           – DFD proces 7 (doručenie zmien cez WebSocket)
server/db.js                     schéma SQLite + fulltext FTS5 + invarianty (CHECK, triggre)
server/keywords.js, search.js    generovanie kľúčových slov, rozpoznanie dátumu a slov vo vyhľadávaní
server/export.js, mailer.js      export do TXT a PDF, odosielanie e-mailov (externá E-mailová služba)
test/                            automatické testy (npm test)
scripts/seed.js                  ukážkové dáta
```

Zdieľanie do inej aplikácie (UC.20) rieši priamo klient cez Web Share API, pri nepodpore skopíruje text do schránky.
