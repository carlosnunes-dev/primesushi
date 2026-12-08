'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Encomendas = require('./lib/encomendas');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'encomendas.json');
const PASTA_COMPROVATIVOS = path.join(path.dirname(DATA_FILE), 'comprovativos');

const restaurante = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'restaurante.json'), 'utf8'));
const menu = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'menu.json'), 'utf8'));

// ---------- Armazenamento: encomendas num ficheiro JSON, comprovativos em ficheiros à parte ----------

const armazem = {
  ler() {
    try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  },
  gravar(lista) {
    fs.mkdirSync(PASTA_COMPROVATIVOS, { recursive: true });
    for (const e of lista) {
      if (e.comprovativo && e.comprovativo.base64) {
        const ficheiro = `${e.id}-${Date.now()}`;
        fs.writeFileSync(path.join(PASTA_COMPROVATIVOS, ficheiro), Buffer.from(e.comprovativo.base64, 'base64'));
        delete e.comprovativo.base64;
        e.comprovativo.ficheiro = ficheiro;
      }
    }
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(lista, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  },
};

// ---------- SMS ----------
// SMS_PROVIDER=twilio envia SMS reais (precisa de TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN e TWILIO_FROM).
// Sem isso, as mensagens ficam só registadas na encomenda e visíveis no backoffice (modo simulado).
let enviarSms = null;
if (process.env.SMS_PROVIDER === 'twilio') {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: de } = process.env;
  enviarSms = async (para, texto) => {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: para, From: de, Body: texto }),
    });
    if (!r.ok) throw new Error(`Twilio respondeu ${r.status}: ${await r.text()}`);
  };
}

const FICHEIRO_BLOQUEIOS = path.join(path.dirname(DATA_FILE), 'bloqueios.json');
const bloqueios = {
  ler() { try { return JSON.parse(fs.readFileSync(FICHEIRO_BLOQUEIOS, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } },
  gravar(b) { fs.mkdirSync(path.dirname(FICHEIRO_BLOQUEIOS), { recursive: true }); fs.writeFileSync(FICHEIRO_BLOQUEIOS, JSON.stringify(b, null, 2)); },
};

const FICHEIRO_DEFINICOES = path.join(path.dirname(DATA_FILE), 'definicoes.json');
const definicoes = {
  ler() { try { return JSON.parse(fs.readFileSync(FICHEIRO_DEFINICOES, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } },
  gravar(d) { fs.mkdirSync(path.dirname(FICHEIRO_DEFINICOES), { recursive: true }); fs.writeFileSync(FICHEIRO_DEFINICOES, JSON.stringify(d, null, 2)); },
};

const BASE_URL = PUBLIC_URL || `http://localhost:${PORT}`;
const linkDoPedido = (e) => `${BASE_URL}/pedido.html?t=${e.token}`;
const enc = Encomendas.criar({ restaurante, menu, armazem, bloqueios, definicoes, novoId: () => crypto.randomUUID(), linkPedido: linkDoPedido, enviarSms });

// Corre a função e responde com JSON; converte erros de regra em respostas 4xx
const responder = (fn) => (req, res) => {
  try {
    const r = fn(req, res);
    if (r !== undefined) res.json(r);
  } catch (e) {
    if (e instanceof Encomendas.ErroPedido) return res.status(e.status).json({ erros: e.erros, erro: e.erros.join(' ') });
    console.error(e);
    res.status(500).json({ erro: 'Erro interno.', erros: ['Ocorreu um erro. Tente novamente.'] });
  }
};

const app = express();
app.set('trust proxy', true);
// Acesso privado opcional ao site inteiro (para testes): SITE_PASSWORD=... (utilizador: qualquer)
if (process.env.SITE_PASSWORD) {
  const esperada = Buffer.from(process.env.SITE_PASSWORD);
  app.use((req, res, next) => {
    const [tipo, valor] = String(req.get('authorization') || '').split(' ');
    const senha = tipo === 'Basic' && valor ? Buffer.from(Buffer.from(valor, 'base64').toString().split(':').slice(1).join(':')) : Buffer.alloc(0);
    if (senha.length === esperada.length && crypto.timingSafeEqual(senha, esperada)) return next();
    res.set('WWW-Authenticate', 'Basic realm="Prime Sushi (testes)", charset="UTF-8"').status(401).send('Acesso reservado.');
  });
}
app.use(express.json({ limit: '8mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Cliente ----------

app.get('/api/info', responder(() => enc.infoPublica()));
app.get('/api/menu', (req, res) => res.json(menu));
app.get('/api/horarios', responder(() => ({ dias: enc.diasDisponiveis() })));

app.post('/api/encomendas', responder((req, res) => {
  const e = enc.novaEncomenda(req.body || {});
  res.status(201).json(Object.assign(enc.pedidoDoCliente(e.token), { token: e.token }));
}));

app.get('/api/pedido/:token', responder((req) => enc.pedidoDoCliente(req.params.token)));
app.post('/api/pedido/:token/comprovativo', responder((req) => enc.enviarComprovativo(req.params.token, req.body || {})));
app.post('/api/pedido/:token/cancelar', responder((req) => enc.cancelarPeloCliente(req.params.token)));

// ---------- Backoffice (protegido por palavra-passe) ----------

function exigirAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) return res.status(503).json({ erro: 'Defina a variável de ambiente ADMIN_PASSWORD para ativar o backoffice.' });
  const recebida = Buffer.from(String(req.get('x-admin-password') || ''));
  const esperada = Buffer.from(ADMIN_PASSWORD);
  if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) {
    return res.status(401).json({ erro: 'Palavra-passe incorreta.' });
  }
  next();
}

const comMensagem = (req, e) => Object.assign({}, e, { mensagem: enc.mensagemCliente(e), linkPedido: linkDoPedido(e), smsReal: Boolean(enviarSms) });

app.get('/api/admin/encomendas', exigirAdmin, responder((req) => {
  const r = enc.listar(String(req.query.data || '').slice(0, 10));
  r.encomendas = r.encomendas.map((e) => comMensagem(req, e));
  return r;
}));
app.get('/api/admin/historico', exigirAdmin, responder((req) => enc.historico({
  de: req.query.de, ate: req.query.ate, estado: String(req.query.estado || ''), q: String(req.query.q || ''),
})));
app.get('/api/admin/horas', exigirAdmin, responder((req) => ({ horas: enc.horasDoDia(String(req.query.data || '')) })));
app.get('/api/admin/definicoes', exigirAdmin, responder(() => enc.lerDefinicoes()));
app.post('/api/admin/horario', exigirAdmin, responder((req) => enc.definirHorario((req.body || {}).horario)));
app.post('/api/admin/ferias', exigirAdmin, responder((req) => enc.guardarFerias(req.body || {})));
app.delete('/api/admin/ferias/:id', exigirAdmin, responder((req) => enc.apagarFerias(req.params.id)));
app.get('/api/admin/grelha', exigirAdmin, responder((req) => enc.grelhaDia(String(req.query.data || ''))));
app.post('/api/admin/bloqueios', exigirAdmin, responder((req) => enc.definirBloqueio(req.body || {})));
app.post('/api/admin/encomendas/:id/aceitar', exigirAdmin, responder((req) => comMensagem(req, enc.aceitar(req.params.id, req.body || {}))));
app.post('/api/admin/encomendas/:id/recusar', exigirAdmin, responder((req) => comMensagem(req, enc.recusar(req.params.id, req.body || {}))));
app.post('/api/admin/encomendas/:id/confirmar-pagamento', exigirAdmin, responder((req) => comMensagem(req, enc.confirmarPagamento(req.params.id, req.body || {}))));
app.post('/api/admin/encomendas/:id/rejeitar-comprovativo', exigirAdmin, responder((req) => comMensagem(req, enc.pedirNovoComprovativo(req.params.id))));
app.post('/api/admin/encomendas/:id/estado', exigirAdmin, responder((req) => comMensagem(req, enc.mudarEstado(req.params.id, (req.body || {}).estado))));
app.get('/api/admin/encomendas/:id/comprovativo', exigirAdmin, responder((req, res) => {
  const c = enc.comprovativo(req.params.id);
  const dados = fs.readFileSync(path.join(PASTA_COMPROVATIVOS, path.basename(c.ficheiro)));
  res.json({ nomeFicheiro: c.nomeFicheiro, tipo: c.tipo, base64: dados.toString('base64') });
}));

app.listen(PORT, () => {
  console.log(`Prime Sushi take away a correr em http://localhost:${PORT}`);
  if (!enviarSms) console.warn('Aviso: SMS em modo simulado (as mensagens ficam registadas no backoffice). Defina SMS_PROVIDER=twilio para enviar SMS reais.');
  if (!PUBLIC_URL) console.warn(`Aviso: PUBLIC_URL não definida; os links nos SMS usam ${BASE_URL}.`);
  if (!ADMIN_PASSWORD) console.warn('Aviso: ADMIN_PASSWORD não definida, o backoffice (/admin.html) está desativado.');
});
