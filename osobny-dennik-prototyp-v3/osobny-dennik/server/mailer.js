'use strict';
// Odosielanie e-mailov cez e-mailovú službu (API.01).
// Ak je nastavená premenná SMTP_URL, použije sa skutočný SMTP server.
// V prototype bez SMTP sa správy ukladajú ako .eml súbory do priečinka outbox.
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

function createMailer(outboxDir) {
  const smtp = process.env.SMTP_URL;
  const transport = smtp
    ? nodemailer.createTransport(smtp)
    : nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  const from = process.env.MAIL_FROM || 'Osobný denník <noreply@osobny-dennik.local>';

  return async function send({ to, subject, text }) {
    const info = await transport.sendMail({ from, to, subject, text });
    if (!smtp) {
      fs.mkdirSync(outboxDir, { recursive: true });
      const file = path.join(outboxDir, `${Date.now()}-${to.replace(/[^a-z0-9@.]/gi, '_')}.eml`);
      fs.writeFileSync(file, info.message);
      return { stored: file };
    }
    return { messageId: info.messageId };
  };
}

module.exports = { createMailer };
