'use strict';
// Automatické generovanie kľúčových slov zo zápisu (S.07).
// Jednoduchý prístup bez externých služieb: tokenizácia, odstránenie
// stop-slov, zjednotenie tvarov slova odstránením koncoviek a výber
// najčastejších slov (slová z nadpisu majú dvojnásobnú váhu).

const STOPWORDS = new Set(`
a aby aj ak ako ale alebo and ani ano asi az bez bol bola boli bolo budem budeme budes bude budu by byt cez co ci dnes do este for i ich im ja je jeho jej jemu ju k kam kde kedy ked kto ktora ktore ktori ktory ku lebo len ma mal mala mali malo mam mame mat medzi mi mna mne mnou moj moja moje moji mozem mozno mu musi my na nad nam nas nasa nase nasi nie nich nim nimi no o od on ona one oni ono pod po potom pre pred preto pri pretoze sa sam si sme so som su svoj svoja svoje ta tak takze tam te teba tebe ten tento tie tiez to toho tom tomu tu ty tych tym uz v vam vas vo vsetko vsak vy z za zo ze
celkom potom potrebujem mohol mohla mohli bude budes budeme vela viac menej trochu velmi mozeme nieco niekto niekedy vzdy nikdy kazdy kazda kazde vsetci vsetky jeden jedna jedno dva dve prvy prva druhy dalsi dalsia dalsie takto tieto tento tato toto tymto tejto ktorom ktorej ktorych ktorym ktoru ktoreho iba aspon dokonca hoci zatial uplne skoro neskor pravdu naozaj proste tiez dnesny dnesne zajtra vcera rano vecer potom
`.split(/\s+/).filter(Boolean));

const SUFFIXES = ['iach', 'ovia', 'ami', 'ach', 'och', 'ovi', 'eho', 'emu', 'ych', 'ymi', 'ich', 'imi', 'mi', 'ou', 'om', 'ov', 'ej', 'ia', 'ie', 'iu', 'ii', 'y', 'a', 'u', 'e', 'i', 'o'];

const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function stem(normalized) {
  for (const suf of SUFFIXES) {
    if (normalized.endsWith(suf) && normalized.length - suf.length >= 3) {
      return normalized.slice(0, -suf.length);
    }
  }
  return normalized;
}

function extractKeywords(title, body, limit = 5) {
  const groups = new Map(); // stem -> { count, forms: Map(form -> count), first }
  let position = 0;
  const add = (text, weight) => {
    for (const raw of String(text || '').match(/\p{L}{4,}/gu) || []) {
      const lower = raw.toLowerCase();
      const norm = strip(lower);
      if (STOPWORDS.has(norm)) continue;
      const key = stem(norm);
      let g = groups.get(key);
      if (!g) { g = { count: 0, forms: new Map(), first: position }; groups.set(key, g); }
      g.count += weight;
      g.forms.set(lower, (g.forms.get(lower) || 0) + weight);
      position++;
    }
  };
  add(title, 2);
  add(body, 1);
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || a.first - b.first)
    .slice(0, limit)
    .map((g) => [...g.forms.entries()].sort((a, b) => b[1] - a[1])[0][0]);
}

module.exports = { extractKeywords, stem, stripDiacritics: strip };
