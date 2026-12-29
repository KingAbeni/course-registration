/**
 * UCRP — Email Test
 *
 * In production, emails go to the server in EMAIL_HOST. This runs a small mail
 * server that keeps what it receives, and checks what arrives. It needs no database.
 */

process.env.NODE_ENV       = 'production';
process.env.EMAIL_HOST     = 'localhost';
process.env.EMAIL_PORT     = '5095';
process.env.EMAIL_USER     = 'mailer';
process.env.EMAIL_PASSWORD = 'mail-secret';
process.env.EMAIL_FROM     = 'UCRP <noreply@ucrp.test>';
process.env.FRONTEND_URL   = 'http://portal.test';

const net = require('net');
const email = require('../src/services/emailService');

// ─── mail server ────────────────────────────────────────────────────────────
const inbox = [];
const sockets = new Set();
let password;

const mailServer = net.createServer((socket) => {
  sockets.add(socket);
  socket.on('error', () => {});
  const say = (line) => socket.write(line + '\r\n');
  let buffer = '', mail = {}, readingMail = false;

  const answer = (line) => {
    const command = line.slice(0, 4).toUpperCase();
    if (command === 'EHLO') return say('250-localhost\r\n250 AUTH PLAIN');
    if (command === 'AUTH') {
      password = Buffer.from(line.split(' ')[2], 'base64').toString().split('\0')[2];
      return say(password === 'mail-secret' ? '235 OK' : '535 Wrong password');
    }
    if (command === 'MAIL') mail = { from: /<(.*?)>/.exec(line)[1], to: [] };
    if (command === 'RCPT') {
      const address = /<(.*?)>/.exec(line)[1];
      if (address.startsWith('unknown')) return say('550 No such mailbox');
      mail.to.push(address);
    }
    if (command === 'DATA') { readingMail = true; return say('354 Go ahead'); }
    say(command === 'QUIT' ? '221 Bye' : '250 OK');
  };

  socket.on('data', (chunk) => {
    buffer += chunk;
    for (;;) {
      const end = readingMail ? '\r\n.\r\n' : '\r\n';
      const at = buffer.indexOf(end);
      if (at < 0) return;
      const part = buffer.slice(0, at);
      buffer = buffer.slice(at + end.length);
      if (!readingMail) { answer(part); continue; }
      inbox.push({ ...mail, raw: part });
      readingMail = false;
      say('250 Received');
    }
  });
  say('220 localhost ESMTP');
});

// ─── reading what arrived ───────────────────────────────────────────────────
const fromQuotedPrintable = (text) =>
  Buffer.from(text.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))), 'latin1').toString();

const read = ({ raw }) => {
  const split = raw.indexOf('\r\n\r\n');
  const headers = raw.slice(0, split).replace(/\r\n[ \t]+/g, ' ');
  const header = (name) => new RegExp('^' + name + ': (.*)$', 'mi').exec(headers)?.[1];
  const text = raw.slice(split + 4);
  return {
    headers,
    subject: header('Subject')
      .replace(/\?= =\?/g, '?==?') // the space between two encoded words isn't part of the text
      .replace(/=\?UTF-8\?([QB])\?(.*?)\?=/gi, (_, kind, word) =>
        kind.toUpperCase() === 'B' ? Buffer.from(word, 'base64').toString()
                                   : fromQuotedPrintable(word.replace(/_/g, ' '))),
    body: header('Content-Transfer-Encoding') === 'base64'
      ? Buffer.from(text, 'base64').toString() : fromQuotedPrintable(text),
  };
};

let failed = 0;
const assert = (label, condition, got) => {
  console.log((condition ? '  ✅ ' : '  ❌ ') + label + (condition ? '' : ' — got: ' + JSON.stringify(got)));
  if (!condition) failed++;
};

const run = async () => {
  await new Promise((resolve) => mailServer.listen(5095, resolve));
  console.log('\nEmail test');

  await email.sendPasswordReset('sam@ucrp.test', 'Sam', 'abc123');
  const reset = read(inbox[0]);
  assert('Email reaches the mail server', inbox.length === 1 && inbox[0].to.join() === 'sam@ucrp.test', inbox);
  assert('It comes from EMAIL_FROM', inbox[0].from === 'noreply@ucrp.test', inbox[0].from);
  assert('It signs in with EMAIL_USER and EMAIL_PASSWORD', password === 'mail-secret', password);
  assert('Subject', reset.subject === 'Reset your UCRP password', reset.subject);
  assert('The reset link is in the text',
    reset.body.includes('http://portal.test/reset-password?token=abc123'), reset.body);

  await email.sendRegistrationRejected('sam@ucrp.test', 'Sam', 'Algèbre — linéaire', 'Déjà complet');
  const rejected = read(inbox[1]);
  assert('Accents arrive as they were written',
    rejected.subject === 'Enrollment not approved — Algèbre — linéaire' && rejected.body.includes('Déjà complet'), rejected);

  // Students choose their own name, and it is in the subject their advisor gets
  await email.sendAdvisorPendingApproval('advisor@ucrp.test', 'Ada', 'Eve\r\nBcc: victim@ucrp.test', 'Algebra');
  const request = read(inbox[2]);
  assert('A line break in a name adds no header or recipient',
    !/^Bcc:/mi.test(request.headers) && inbox[2].to.join() === 'advisor@ucrp.test', [request.headers, inbox[2].to]);

  const refused = await email.sendClassCancelled('unknown@ucrp.test', 'Nobody', 'Algebra').catch((err) => err);
  assert('An address that is refused is an error', refused instanceof Error, refused);
  await email.sendClassCancelled('sam@ucrp.test', 'Sam', 'Algebra');
  assert('The next email still arrives', read(inbox[3]).subject === 'Class cancelled — Algebra', inbox.length);

  console.log(failed ? `\n${failed} failed\n` : '\nAll passed\n');
  if (failed) process.exitCode = 1;
};

run()
  .catch((err) => {
    console.error('\nEmail test crashed:', err);
    process.exitCode = 1;
  })
  .finally(() => {
    mailServer.close();
    sockets.forEach((socket) => socket.destroy());
  });
