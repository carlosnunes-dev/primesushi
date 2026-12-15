'use strict';
// Utilizadores do backoffice: palavras-passe guardadas só como hash (scrypt), sessões com token aleatório.
// Ficheiros: data/utilizadores.json e data/sessoes.json (fora do git).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DURACAO_SESSAO = 30 * 24 * 3600 * 1000; // 30 dias
const MIN_CARACTERES = 10;

function criar(pasta) {
  const F_UTIL = path.join(pasta, 'utilizadores.json');
  const F_SESS = path.join(pasta, 'sessoes.json');

  function ler(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } }
  function gravar(f, dados) {
    fs.mkdirSync(pasta, { recursive: true });
    const tmp = f + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(dados, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, f);
  }

  function hash(palavraPasse, sal = crypto.randomBytes(16)) {
    const h = crypto.scryptSync(String(palavraPasse), sal, 64, { N: 16384, r: 8, p: 1 });
    return `scrypt$${sal.toString('base64')}$${h.toString('base64')}`;
  }
  function confere(palavraPasse, guardado) {
    const [tipo, sal, h] = String(guardado || '').split('$');
    if (tipo !== 'scrypt' || !sal || !h) return false;
    const esperado = Buffer.from(h, 'base64');
    const obtido = crypto.scryptSync(String(palavraPasse), Buffer.from(sal, 'base64'), esperado.length, { N: 16384, r: 8, p: 1 });
    return crypto.timingSafeEqual(obtido, esperado);
  }

  function validarNova(nova, utilizador) {
    nova = String(nova || '');
    if (nova.length < MIN_CARACTERES) return `A nova palavra-passe tem de ter pelo menos ${MIN_CARACTERES} caracteres.`;
    if (!/[a-zA-Z]/.test(nova) || !/[0-9]/.test(nova)) return 'A nova palavra-passe tem de ter letras e números.';
    if (nova.toLowerCase().includes(String(utilizador).toLowerCase())) return 'A nova palavra-passe não pode conter o nome de utilizador.';
    return '';
  }

  // Cria ou repõe um utilizador com uma palavra-passe temporária (obriga a mudar no primeiro acesso)
  function definir(utilizador, palavraPasse, { mudar = true } = {}) {
    utilizador = String(utilizador || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,30}$/.test(utilizador)) throw new Error('Nome de utilizador inválido.');
    const lista = ler(F_UTIL);
    lista[utilizador] = { hash: hash(palavraPasse), mudarPalavraPasse: !!mudar, atualizado: new Date().toISOString() };
    gravar(F_UTIL, lista);
    // Termina as sessões abertas deste utilizador
    const sess = ler(F_SESS);
    for (const [t, s] of Object.entries(sess)) if (s.utilizador === utilizador) delete sess[t];
    gravar(F_SESS, sess);
  }

  function existem() { return Object.keys(ler(F_UTIL)).length > 0; }

  function entrar(utilizador, palavraPasse) {
    utilizador = String(utilizador || '').trim().toLowerCase();
    const u = ler(F_UTIL)[utilizador];
    // Calcula sempre um hash, para não revelar pelo tempo de resposta se o utilizador existe
    const ok = u ? confere(palavraPasse, u.hash) : (hash(palavraPasse), false);
    if (!ok) return null;
    const token = crypto.randomBytes(32).toString('base64url');
    const sess = ler(F_SESS);
    const agora = Date.now();
    for (const [t, s] of Object.entries(sess)) if (s.expira < agora) delete sess[t];
    sess[token] = { utilizador, expira: agora + DURACAO_SESSAO };
    gravar(F_SESS, sess);
    return { token, utilizador, mudarPalavraPasse: !!u.mudarPalavraPasse };
  }

  function sessao(token) {
    if (!token) return null;
    const s = ler(F_SESS)[String(token)];
    if (!s || s.expira < Date.now()) return null;
    const u = ler(F_UTIL)[s.utilizador];
    if (!u) return null;
    return { utilizador: s.utilizador, mudarPalavraPasse: !!u.mudarPalavraPasse };
  }

  function sair(token) {
    const sess = ler(F_SESS);
    if (sess[token]) { delete sess[token]; gravar(F_SESS, sess); }
  }

  function mudar(token, atual, nova) {
    const s = sessao(token);
    if (!s) return { erro: 'Sessão terminada. Entre de novo.', status: 401 };
    const lista = ler(F_UTIL);
    const u = lista[s.utilizador];
    if (!confere(atual, u.hash)) return { erro: 'A palavra-passe atual não está correta.' };
    if (atual === nova) return { erro: 'A nova palavra-passe tem de ser diferente da atual.' };
    const problema = validarNova(nova, s.utilizador);
    if (problema) return { erro: problema };
    u.hash = hash(nova); u.mudarPalavraPasse = false; u.atualizado = new Date().toISOString();
    gravar(F_UTIL, lista);
    // Termina as outras sessões deste utilizador
    const sess = ler(F_SESS);
    for (const [t, x] of Object.entries(sess)) if (x.utilizador === s.utilizador && t !== token) delete sess[t];
    gravar(F_SESS, sess);
    return { ok: true };
  }

  return { definir, existem, entrar, sessao, sair, mudar, MIN_CARACTERES };
}

module.exports = { criar };
