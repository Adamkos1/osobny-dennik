'use strict';
const { stem, stripDiacritics } = require('./keywords');
// Rozpoznanie vyhľadávacieho dopytu (S.09): používateľ píše do jedného poľa,
// systém sám zistí, či ide o dátum (deň, mesiac, rok, "dnes", "včera")
// alebo o kľúčové slová. Nič sa nenastavuje ručne.

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const lastDay = (y, m) => new Date(y, m, 0).getDate();

function parseQuery(q, today = new Date()) {
  let text = ` ${String(q || '')} `;
  let from = null;
  let to = null;
  let label = null;
  const take = (re, fn) => {
    if (from) return;
    const m = text.match(re);
    if (m && fn(m) !== false) text = text.replace(m[0], ' ');
  };
  const valid = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= lastDay(y, m);

  take(/(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})(?![\d])/, (m) => {
    const [d, mo, y] = [+m[1], +m[2], +m[3]];
    if (!valid(y, mo, d)) return false;
    from = to = `${y}-${pad(mo)}-${pad(d)}`;
    label = `${d}. ${mo}. ${y}`;
  });
  take(/(?<![\d.])(\d{4})-(\d{2})-(\d{2})(?![\d])/, (m) => {
    if (!valid(+m[1], +m[2], +m[3])) return false;
    from = to = `${m[1]}-${m[2]}-${m[3]}`;
    label = `${+m[3]}. ${+m[2]}. ${m[1]}`;
  });
  take(/(?<![\d.])(\d{1,2})\.\s?(\d{4})(?![\d])/, (m) => {
    const [mo, y] = [+m[1], +m[2]];
    if (mo < 1 || mo > 12) return false;
    from = `${y}-${pad(mo)}-01`;
    to = `${y}-${pad(mo)}-${pad(lastDay(y, mo))}`;
    label = `${MONTHS[mo - 1]} ${y}`;
  });
  take(/(?<![\d.])((?:19|20)\d{2})(?![\d.])/, (m) => {
    from = `${m[1]}-01-01`;
    to = `${m[1]}-12-31`;
    label = `rok ${m[1]}`;
  });
  take(/(?<!\p{L})(dnes)(?!\p{L})/iu, () => { from = to = iso(today); label = 'dnes'; });
  take(/(?<!\p{L})(včera|vcera)(?!\p{L})/iu, () => {
    const y = new Date(today); y.setDate(y.getDate() - 1);
    from = to = iso(y); label = 'včera';
  });

  const terms = (text.match(/[\p{L}\p{N}]+/gu) || []).filter((t) => t.length >= 2);
  return { from, to, dateLabel: label, terms };
}

const MONTHS = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];

// Každé slovo skrátime o koncovku (tatry -> tatr) a hľadáme ho ako začiatok
// slova, takže sa nájdu aj iné tvary (Tatrách, Tatrami). Všetky slová musia byť v zápise.
function toFtsQuery(terms) {
  return terms.map((t) => {
    const n = stripDiacritics(t);
    const s = /^\p{L}+$/u.test(n) ? stem(n) : n;
    return `"${s.replace(/"/g, '""')}"*`;
  }).join(' ');
}

module.exports = { parseQuery, toFtsQuery };
