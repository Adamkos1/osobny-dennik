'use strict';
// Naplní databázu ukážkovými dátami (npm run seed).
// Používatelia: jana@example.com a peter@example.com, heslo: heslo1234
const fs = require('fs');
const path = require('path');
const { createServer } = require('../server/app');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const dbFile = process.env.DB_FILE || path.join(dataDir, 'dennik.db');
// --if-empty: ukážkové dáta sa vložia len do prázdnej databázy (použité pri štarte na hostingu)
if (process.argv.includes('--if-empty') && fs.existsSync(dbFile)) {
  const { openDb } = require('../server/db');
  const db = openDb(dbFile);
  const users = db.prepare('SELECT count(*) FROM users').pluck().get();
  db.close();
  if (users > 0) { console.log('Databáza už obsahuje dáta – ukážkové dáta sa nevkladajú.'); process.exit(0); }
}
for (const f of [dbFile, dbFile + '-wal', dbFile + '-shm']) fs.rmSync(f, { force: true });

const ENTRIES = {
  'Osobný': [
    ['2026-09-14', 'Prvý deň v novom byte', 'Konečne sme sa presťahovali. Byt je menší, ako vyzeral na fotkách, ale svetlý a z kuchyne vidno na Kamzík. Celý deň sme nosili krabice, večer sme jedli pizzu na zemi, lebo stôl ešte nebol zložený.\n\nZajtra treba zariadiť internet a prepísať adresu na úradoch.'],
    ['2026-09-27', 'Nedeľný beh okolo Draždiaka', 'Prvýkrát som odbehol celé kolo bez zastavenia. Pomohlo, že som išiel pomalšie a sledoval tep. Cieľ na október: tri behy týždenne a do konca mesiaca 10 km.'],
    ['2026-10-04', 'Návšteva u starých rodičov', 'Babka upiekla slivkový koláč a dedo ukazoval staré fotky z dediny. Na jednej je ešte celý dom pred prestavbou aj so sadom. Sľúbil som, že fotky naskenujem, aby sa nestratili.\n\nDomov sme išli posledným vlakom.', true],
    ['2026-10-09', 'Večer s kamarátmi', 'Stretli sme sa po dlhom čase celá partia zo strednej. Martin sa vrátil z Írska a rozprával o práci v prístave. Dohodli sme sa, že sa budeme stretávať aspoň raz za mesiac.'],
    ['2026-10-11', 'Plány na zimu', 'Chcem si nájsť brigádu na víkendy, ušetriť na lyžiarsky kurz a v januári ísť s Tomášom na Chopok. Do konca novembra treba vybaviť permanentku a skontrolovať lyže.', true],
    ['2026-09-02', 'Nákupný zoznam na sťahovanie', 'Krabice, lepiaca páska, fixky, vrecia na odpad, rukavice.'],
  ],
  'Škola': [
    ['2025-02-17', 'Rozvrh na letný semester', 'Pondelok databázy, utorok siete, štvrtok programovanie. Piatok voľno – ideálne na brigádu.'],
    ['2026-09-30', 'Skúška z databáz – príprava', 'Zopakovať normálne formy, indexy a transakcie. Najviac mi robia problém izolačné úrovne, treba si prepočítať príklady zo cvičenia.'],
    ['2026-10-06', 'Prednáška o prípadoch použitia', 'Dnes sme prebrali prípady použitia: najprv nájsť aktérov, potom prípady použitia, vzťahy include a extend a celé to opakovať. Dôležité: názov prípadu použitia je cieľ aktéra, nie funkcia systému.\n\nNa cvičení sme kreslili diagram pre e-shop.'],
    ['2026-10-08', 'Tímové stretnutie – Osobný denník', 'Rozdelili sme si prácu na detailnom návrhu riešenia. Ja robím požiadavky a prípady použitia, Peter dátový model a Lucia prototyp. Dohodli sme sa na webovej aplikácii (PWA), aby fungovala na počítači aj na mobile a dala sa synchronizovať.\n\nĎalšie stretnutie: štvrtok po cvičení, termín odovzdania je o dva týždne.', true],
    ['2026-10-12', 'Konzultácia k DNR', 'Cvičiaci odporučil doplniť aktérov – nie iba „používateľ“, ale aj čitateľa zdieľaného zápisu, spolupracovníka a systémových aktérov ako e-mailovú službu. Synchronizáciu môžeme modelovať s aktérom Čas.'],
  ],
  'Cestovanie': [
    ['2026-08-15', 'Viedeň vlakom', 'Ráno o siedmej z hlavnej stanice, o hodinu sme boli vo Viedni. Prešli sme Prater, Naschmarkt a večer sme stihli posledný vlak domov. Lístok za 18 eur sa oplatil.'],
    ['2026-09-20', 'Víkend v Tatrách', 'Z Popradského plesa sme vyšli na Rysy. Pri chate pod Rysmi bolo plno, ale výhľad stál za to. Cestou dole sme sa zastavili pri Žabích plesách.\n\nNabudúce ísť skôr ráno a zobrať viac vody.', true],
  ],
};

(async () => {
  const srv = createServer({ port: 3000, dataDir, dbFile });
  await new Promise((r) => srv.server.listen(0, r));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const client = () => {
    let cookie = '';
    return async (method, url, body) => {
      const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
      const sid = (res.headers.getSetCookie?.() || []).find((c) => c.startsWith('sid='));
      if (sid) cookie = sid.split(';')[0];
      if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
      return res.status === 204 ? null : res.json();
    };
  };
  const jana = client();
  const peter = client();
  await jana('POST', '/api/register', { name: 'Jana Kováčová', email: 'jana@example.com', password: 'heslo1234' });
  await peter('POST', '/api/register', { name: 'Peter Horváth', email: 'peter@example.com', password: 'heslo1234' });
  await peter('POST', '/api/register', { name: 'Lucia Bieliková', email: 'lucia@example.com', password: 'heslo1234' }).catch(() => {});

  const [first] = await jana('GET', '/api/diaries');
  await jana('PUT', `/api/diaries/${first.id}`, { name: 'Osobný' });
  const ids = { 'Osobný': first.id };
  for (const name of ['Škola', 'Cestovanie']) ids[name] = (await jana('POST', '/api/diaries', { name })).id;

  const created = {};
  for (const [diary, list] of Object.entries(ENTRIES)) {
    for (const [entryDate, title, body, important] of list) {
      const e = await jana('POST', `/api/diaries/${ids[diary]}/entries`, { title, body, entryDate });
      if (important) await jana('PATCH', `/api/entries/${e.id}/important`, { important: true });
      created[title] = e.id;
    }
  }
  await jana('DELETE', `/api/entries/${created['Nákupný zoznam na sťahovanie']}`);
  await jana('PUT', `/api/diaries/${ids['Škola']}`, { autoArchiveDays: 365 });
  srv.archiveOld();
  await jana('PUT', `/api/diaries/${ids['Cestovanie']}`, { security: 'password', password: '1234' });
  await jana('POST', `/api/entries/${created['Tímové stretnutie – Osobný denník']}/shares`, { email: 'peter@example.com', permission: 'edit' });
  await jana('POST', `/api/entries/${created['Tímové stretnutie – Osobný denník']}/shares`, { email: 'lucia@example.com', permission: 'read' });

  const [pd] = await peter('GET', '/api/diaries');
  const pe = await peter('POST', `/api/diaries/${pd.id}/entries`, {
    title: 'Poznámky k dátovému modelu', entryDate: '2026-10-10',
    body: 'Entity: Používateľ, Denník, Zápis, Zdieľanie, Biometrický kľúč. Zápis patrí práve jednému denníku, archív riešime príznakom pri zápise, nie samostatnou tabuľkou. Kľúčové slová ukladáme pri zápise a indexujeme fulltextom.',
  });
  await peter('POST', `/api/entries/${pe.id}/shares`, { email: 'jana@example.com', permission: 'read' });

  await srv.close();
  console.log('Ukážkové dáta sú pripravené v', dbFile);
})().catch((e) => { console.error(e); process.exit(1); });
