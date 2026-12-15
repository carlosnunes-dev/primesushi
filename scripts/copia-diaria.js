#!/usr/bin/env node
'use strict';
// Cópia de segurança diária: se houve pedidos ou movimento em pedidos no dia (hora de Lisboa),
// cria um .tar.gz com os dados (pedidos, comprovativos, definições, bloqueios), guarda-o em
// backups/ (60 dias) e envia-o por email com um resumo e um CSV dos pedidos do dia.
//   node scripts/copia-diaria.js            (dia de hoje)
//   node scripts/copia-diaria.js 2026-12-15 (outro dia)
//   node scripts/copia-diaria.js --forcar   (envia mesmo sem pedidos, para testar)
// Configuração no .env: COPIA_EMAIL (destino), SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM.
// Sem SMTP_HOST, usa o sendmail do servidor (/usr/sbin/sendmail).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const raiz = path.join(__dirname, '..');
// Lê o .env da pasta (o serviço systemd usa o mesmo ficheiro)
try {
  for (const linha of fs.readFileSync(path.join(raiz, '.env'), 'utf8').split('\n')) {
    const m = linha.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* sem .env */ }

const args = process.argv.slice(2);
const forcar = args.includes('--forcar');
const hojeLisboa = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());
const dia = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) || hojeLisboa();
const diaDe = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date(iso));

const DATA_FILE = process.env.DATA_FILE || path.join(raiz, 'data', 'encomendas.json');
const pastaDados = path.dirname(DATA_FILE);
const pastaCopias = process.env.COPIA_PASTA || path.join(pastaDados, 'copias');
const destino = process.env.COPIA_EMAIL || '';

let lista = [];
try { lista = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }

const novos = lista.filter((e) => e.criadaEm && diaDe(e.criadaEm) === dia);
const comMovimento = lista.filter((e) => (e.historico || []).some((h) => h.em && diaDe(h.em) === dia));
const levantamento = lista.filter((e) => e.dataLevantamento === dia);
if (!comMovimento.length && !levantamento.length && !forcar) {
  console.log(`${dia}: sem pedidos, não há cópia.`);
  process.exit(0);
}

// 1. Arquivo com os dados (sem utilizadores, sessões nem chaves)
fs.mkdirSync(pastaCopias, { recursive: true, mode: 0o700 });
const nomeArquivo = `primesushi-${dia}.tar.gz`;
const arquivo = path.join(pastaCopias, nomeArquivo);
const incluir = ['encomendas.json', 'comprovativos', 'definicoes.json', 'bloqueios.json']
  .filter((f) => fs.existsSync(path.join(pastaDados, f)));
execFileSync('tar', ['-czf', arquivo, '-C', pastaDados, ...incluir]);
fs.chmodSync(arquivo, 0o600);

// Apaga cópias com mais de 60 dias
const limite = Date.now() - 60 * 24 * 3600 * 1000;
for (const f of fs.readdirSync(pastaCopias)) {
  const p = path.join(pastaCopias, f);
  if (/^primesushi-\d{4}-\d{2}-\d{2}\.tar\.gz$/.test(f) && fs.statSync(p).mtimeMs < limite) fs.unlinkSync(p);
}

// 2. CSV dos pedidos do dia (feitos ou para levantar nesse dia)
const ESTADOS = {
  pendente: 'Por aceitar', aguarda_pagamento: 'A aguardar pagamento', pagamento_enviado: 'Verificar pagamento',
  confirmada: 'Confirmada', em_preparacao: 'Em preparação', pronta: 'Pronta', levantada: 'Levantada',
  recusada: 'Recusada', cancelada: 'Cancelada',
};
const doDia = [...new Map([...novos, ...levantamento, ...comMovimento].map((e) => [e.id, e])).values()]
  .sort((a, b) => String(a.numero).localeCompare(String(b.numero)));
const cel = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
const euro = (v) => Number(v || 0).toFixed(2).replace('.', ',');
const linhas = [['N.º', 'Feito em', 'Levantamento', 'Hora', 'Nome', 'Telefone', 'Email', 'Pedido', 'Total (€)', 'Estado']];
for (const e of doDia) {
  linhas.push([
    e.numero, e.criadaEm ? new Date(e.criadaEm).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon' }) : '',
    e.dataLevantamento, e.horaLevantamento, e.nome, e.telefone, e.email,
    (e.itens || []).map((i) => `${i.quantidade} × ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`).join('; '),
    euro(e.total), ESTADOS[e.estado] || e.estado,
  ]);
}
const csv = '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n') + '\r\n';

// 3. Email
const total = levantamento.filter((e) => !['recusada', 'cancelada'].includes(e.estado)).reduce((s, e) => s + Number(e.total || 0), 0);
const [a, m, d] = dia.split('-');
const resumo = [
  `Cópia de segurança do site de encomendas Prime Sushi, dia ${d}/${m}/${a}.`,
  '',
  `Pedidos feitos neste dia: ${novos.length}`,
  `Pedidos para levantar neste dia: ${levantamento.length} (${euro(total)} €, sem recusados nem cancelados)`,
  `Pedidos com alterações neste dia: ${comMovimento.length}`,
  '',
  `Em anexo: a lista dos pedidos do dia (CSV, abre no Excel) e a cópia completa dos dados (${nomeArquivo}), com todos os pedidos, comprovativos e definições.`,
  `A cópia fica também guardada no servidor durante 60 dias (${pastaCopias}).`,
].join('\n');

if (!destino) { console.log(`Cópia criada em ${arquivo}. COPIA_EMAIL não definido: email não enviado.`); process.exit(0); }

const nodemailer = require('nodemailer');
const transporte = process.env.SMTP_HOST
  ? nodemailer.createTransport({
    host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  })
  : nodemailer.createTransport({ sendmail: true, newline: 'unix', path: '/usr/sbin/sendmail' });

const tamanho = fs.statSync(arquivo).size;
const anexos = [{ filename: `pedidos-${dia}.csv`, content: csv, contentType: 'text/csv; charset=utf-8' }];
// Os servidores de email costumam recusar anexos acima de ~20 MB
if (tamanho < 18 * 1024 * 1024) anexos.push({ filename: nomeArquivo, path: arquivo });

transporte.sendMail({
  from: process.env.SMTP_FROM || 'Prime Sushi <nao-responder@primesushi.pt>',
  to: destino,
  subject: `Prime Sushi · cópia de segurança ${d}/${m}/${a} (${novos.length} pedido${novos.length === 1 ? '' : 's'} novos)`,
  text: tamanho < 18 * 1024 * 1024 ? resumo : `${resumo}\n\nA cópia completa tem ${Math.round(tamanho / 1048576)} MB e não foi anexada; está no servidor.`,
  attachments: anexos,
}).then((r) => console.log(`Cópia ${arquivo} enviada para ${destino} (${r.messageId || 'ok'}).`))
  .catch((e) => { console.error(`Cópia criada em ${arquivo}, mas o email falhou: ${e.message}`); process.exit(1); });
