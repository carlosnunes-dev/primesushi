#!/usr/bin/env node
'use strict';
// Cria ou repõe um utilizador do backoffice com uma palavra-passe temporária,
// que tem de ser mudada no primeiro acesso.
//   echo 'PalavraPasse' | node scripts/utilizador.js admin   (usa a palavra-passe recebida)
//   node scripts/utilizador.js admin < /dev/null              (gera uma e mostra-a)
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const nome = process.argv[2];
if (!nome) { console.error('Uso: node scripts/utilizador.js <utilizador>'); process.exit(1); }
const pasta = path.dirname(process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'encomendas.json'));
const util = require('../lib/utilizadores').criar(pasta);

let recebida = '';
try { recebida = fs.readFileSync(0, 'utf8').trim(); } catch { /* sem stdin */ }
const gerar = () => {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from({ length: 16 }, () => letras[crypto.randomInt(letras.length)]).join('').replace(/(.{4})(?!$)/g, '$1-');
};
const palavraPasse = recebida || gerar();
util.definir(nome, palavraPasse, { mudar: true });
console.log(`Utilizador "${nome.toLowerCase()}" criado/reposto (muda a palavra-passe no primeiro acesso).`);
if (!recebida) console.log(`Palavra-passe temporária: ${palavraPasse}`);
