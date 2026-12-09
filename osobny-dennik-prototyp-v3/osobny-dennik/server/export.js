'use strict';
// Export zápisov do TXT a PDF (S.12). PDF používa písmo DejaVu Sans,
// ktoré obsahuje všetky znaky slovenskej abecedy.
const path = require('path');
const PDFDocument = require('pdfkit');

const FONT = path.join(__dirname, 'fonts', 'DejaVuSans.ttf');
const FONT_BOLD = path.join(__dirname, 'fonts', 'DejaVuSans-Bold.ttf');

const skDate = (isoDate) => {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d}. ${m}. ${y}`;
};

function entriesToTxt(entries, heading) {
  const parts = entries.map((e) => [
    e.title,
    `${skDate(e.entry_date)}${e.important ? '  ★ dôležitý' : ''}`,
    '',
    e.body,
    '',
    e.keywords ? `Kľúčové slová: ${e.keywords.split(',').join(', ')}` : '',
  ].join('\n').trimEnd());
  const head = heading ? `${heading}\n${'='.repeat(heading.length)}\n\n` : '';
  return '﻿' + head + parts.join('\n\n' + '-'.repeat(60) + '\n\n') + '\n';
}

function entriesToPdf(entries, heading) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 56, bottom: 56, left: 64, right: 64 }, info: { Title: heading || entries[0]?.title || 'Osobný denník' } });
    doc.registerFont('body', FONT);
    doc.registerFont('bold', FONT_BOLD);
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    if (heading) {
      doc.font('bold').fontSize(20).fillColor('#3b2f8f').text(heading);
      doc.moveDown(0.8);
    }
    entries.forEach((e, i) => {
      if (i > 0) doc.moveDown(1.2);
      doc.font('bold').fontSize(15).fillColor('#1f1f2e').text(e.title);
      doc.font('body').fontSize(9.5).fillColor('#6b6b80')
        .text(`${skDate(e.entry_date)}${e.important ? '  ·  dôležitý' : ''}`);
      doc.moveDown(0.5);
      doc.font('body').fontSize(11).fillColor('#1f1f2e').text(e.body, { lineGap: 2.5, paragraphGap: 6 });
      if (e.keywords) {
        doc.moveDown(0.4);
        doc.font('body').fontSize(9).fillColor('#6b6b80').text(`Kľúčové slová: ${e.keywords.split(',').join(', ')}`);
      }
    });
    doc.end();
  });
}

module.exports = { entriesToTxt, entriesToPdf, skDate };
