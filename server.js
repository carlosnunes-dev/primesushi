'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Encomendas = require('./lib/encomendas');
const webpush = require('web-push');

const PORT = process.env.PORT || 3000;
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'encomendas.json');
const PASTA_COMPROVATIVOS = path.join(path.dirname(DATA_FILE), 'comprovativos');
const utilizadores = require('./lib/utilizadores').criar(path.dirname(DATA_FILE));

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
const enc = Encomendas.criar({ restaurante, menu, armazem, bloqueios, definicoes, novoId: () => crypto.randomUUID(), linkPedido: linkDoPedido });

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
app.set('trust proxy', 'loopback');
// ---------- Notificações push para o backoffice ----------
// As chaves VAPID são criadas na primeira execução e guardadas em data/vapid.json
// (ou definidas em VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY). Cada dispositivo que ativa
// as notificações no backoffice fica registado em data/notificacoes.json.
const FICHEIRO_VAPID = path.join(path.dirname(DATA_FILE), 'vapid.json');
const FICHEIRO_SUBSCRICOES = path.join(path.dirname(DATA_FILE), 'notificacoes.json');
let vapid = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
if (!vapid.publicKey || !vapid.privateKey) {
  try { vapid = JSON.parse(fs.readFileSync(FICHEIRO_VAPID, 'utf8')); } catch {
    vapid = webpush.generateVAPIDKeys();
    fs.mkdirSync(path.dirname(FICHEIRO_VAPID), { recursive: true });
    fs.writeFileSync(FICHEIRO_VAPID, JSON.stringify(vapid, null, 2), { mode: 0o600 });
  }
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT || (/^https:/.test(PUBLIC_URL) ? PUBLIC_URL : 'mailto:geral@primesushi.invalid'), vapid.publicKey, vapid.privateKey);
const subscricoes = {
  ler() { try { return JSON.parse(fs.readFileSync(FICHEIRO_SUBSCRICOES, 'utf8')); } catch { return []; } },
  gravar(l) { fs.mkdirSync(path.dirname(FICHEIRO_SUBSCRICOES), { recursive: true }); fs.writeFileSync(FICHEIRO_SUBSCRICOES, JSON.stringify(l, null, 2)); },
};
function notificarRestaurante(titulo, corpo, etiqueta) {
  const lista = subscricoes.ler();
  if (!lista.length) return;
  const dados = JSON.stringify({ titulo, corpo, etiqueta, url: 'admin.html' });
  const caducadas = new Set();
  Promise.all(lista.map((s) => webpush.sendNotification(s, dados, { TTL: 3600, urgency: 'high' }).catch((err) => {
    if (err.statusCode === 404 || err.statusCode === 410) caducadas.add(s.endpoint);
    else console.error('Notificação push falhou:', err.statusCode || err.message);
  }))).then(() => { if (caducadas.size) subscricoes.gravar(subscricoes.ler().filter((s) => !caducadas.has(s.endpoint))); });
}
const dia = (d) => d.split('-').reverse().slice(0, 2).join('/');

// Cabeçalhos de segurança. "no-referrer" impede que o link privado do pedido (com o token)
// passe para outros sites (WhatsApp, Instagram…) quando o cliente carrega numa ligação.
const HTTPS = /^https:/.test(PUBLIC_URL);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; frame-src blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (HTTPS) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

// Limite de pedidos por IP (contra pedidos falsos em massa): n pedidos por janela de tempo
function limitePorIp(maximo, minutos, mensagem) {
  const registo = new Map();
  setInterval(() => { const agora = Date.now(); for (const [ip, l] of registo) if (!l.some((t) => t > agora - minutos * 60000)) registo.delete(ip); }, 10 * 60000).unref();
  return (req, res, next) => {
    const agora = Date.now();
    const l = (registo.get(req.ip) || []).filter((t) => t > agora - minutos * 60000);
    if (l.length >= maximo) return res.status(429).json({ erro: mensagem, erros: [mensagem] });
    l.push(agora);
    registo.set(req.ip, l);
    next();
  };
}
const limiteEncomendas = limitePorIp(6, 60, 'Fez demasiados pedidos seguidos. Tente de novo mais tarde ou contacte o restaurante por telefone.');
const limiteComprovativos = limitePorIp(10, 60, 'Enviou demasiados ficheiros seguidos. Tente de novo mais tarde ou contacte o restaurante por telefone.');

app.use(express.json({ limit: '8mb' }));
// Página inicial com os dados do restaurante para o Google (schema.org), gerados a partir
// das definições atuais: o horário mudado no backoffice aparece logo
const PAGINA_INICIAL = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
const SITE = PUBLIC_URL || 'https://primesushi.pt';
const DIAS_SCHEMA = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function dadosGoogle() {
  const info = enc.infoPublica();
  const [, rua, cp, localidade] = String(info.morada || '').match(/^(.*?),\s*(\d{4}-\d{3})\s+(.*)$/) || [];
  const horas = [];
  for (let d = 0; d < 7; d++) for (const [abre, fecha] of info.horario[d] || []) horas.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: DIAS_SCHEMA[d], opens: abre, closes: fecha });
  const dados = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: `${info.nome} & Cocktail Bar`,
    url: SITE + '/',
    image: SITE + '/marca/partilha.jpg',
    logo: SITE + '/marca/icone-512.png',
    telephone: info.telefone,
    servesCuisine: ['Japonesa', 'Sushi'],
    address: rua ? { '@type': 'PostalAddress', streetAddress: rua, postalCode: cp, addressLocality: localidade, addressCountry: 'PT' } : info.morada,
    openingHoursSpecification: horas,
    hasMenu: SITE + '/',
    acceptsReservations: false,
    potentialAction: { '@type': 'OrderAction', target: SITE + '/', deliveryMethod: 'http://purl.org/goodrelations/v1#DeliveryModePickUp' },
    sameAs: [info.facebook, info.instagram ? `https://www.instagram.com/${info.instagram}/` : ''].filter(Boolean),
  };
  return `<script type="application/ld+json">${JSON.stringify(dados).replace(/</g, '\\u003c')}</script>`;
}
app.get(['/', '/index.html'], (req, res) => {
  let html = PAGINA_INICIAL;
  try { html = html.replace('<!--dados-google-->', dadosGoogle()); } catch (e) { console.error('Dados para o Google:', e); }
  res.type('html').set('Cache-Control', 'no-cache').send(html);
});
// Fotos dos pratos: envia a versão WebP (mais leve) aos navegadores que a aceitam, se existir
// (criada com scripts/fotos-webp.py); os restantes recebem a JPG
const PASTA_FOTOS = path.join(__dirname, 'public', 'fotos');
app.get('/fotos/:ficheiro', (req, res, next) => {
  const nome = path.basename(req.params.ficheiro);
  if (!/\.jpe?g$/i.test(nome)) return next();
  res.vary('Accept');
  if (!req.accepts('image/webp')) return next();
  const webp = path.join(PASTA_FOTOS, nome.replace(/\.jpe?g$/i, '.webp'));
  fs.access(webp, fs.constants.R_OK, (err) => (err ? next() : res.type('image/webp').sendFile(webp)));
});
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Cliente ----------

app.get('/api/info', responder(() => enc.infoPublica()));
// Traduções do menu (inglês, espanhol, francês) para a interface do cliente
const traducoesMenu = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'menu-traducoes.json'), 'utf8'));
const menuPublico = Object.assign({}, menu, { traducoes: traducoesMenu });
app.get('/api/menu', (req, res) => res.json(menuPublico));
app.get('/api/horarios', responder(() => ({ dias: enc.diasDisponiveis() })));

app.post('/api/encomendas', limiteEncomendas, responder((req, res) => {
  const e = enc.novaEncomenda(req.body || {});
  notificarRestaurante(`Novo pedido n.º ${e.numero}`, `${e.nome} · ${dia(e.dataLevantamento)} às ${e.horaLevantamento} · ${e.total.toFixed(2).replace('.', ',')} €`, 'pedido-' + e.id);
  res.status(201).json(Object.assign(enc.pedidoDoCliente(e.token), { token: e.token }));
}));

app.get('/api/pedido/:token', responder((req) => enc.pedidoDoCliente(req.params.token)));
app.post('/api/pedido/:token/comprovativo', limiteComprovativos, responder((req) => {
  const p = enc.enviarComprovativo(req.params.token, req.body || {});
  notificarRestaurante(`Comprovativo recebido · n.º ${p.numero}`, `${p.nome} enviou o comprovativo. Verifique e confirme o pagamento.`, 'comprovativo-' + p.numero);
  return p;
}));
app.post('/api/pedido/:token/cancelar', responder((req) => {
  const p = enc.cancelarPeloCliente(req.params.token);
  notificarRestaurante(`Pedido n.º ${p.numero} cancelado`, p.recusadaPeloCliente ? `${p.nome} recusou a hora proposta.` : `${p.nome} cancelou o pedido.`, 'cancelado-' + p.numero);
  return p;
}));

// ---------- Backoffice (protegido por palavra-passe) ----------

// ---------- Backoffice: utilizadores com sessão (token no cabeçalho x-admin-token) ----------

// Limite de tentativas de entrada falhadas por IP: 8 em 15 minutos
const tentativas = new Map();
function bloqueado(ip) {
  const t = tentativas.get(ip);
  if (!t || t.ate < Date.now()) { tentativas.delete(ip); return false; }
  return t.n >= 8;
}
function falhou(ip) {
  const t = tentativas.get(ip);
  if (!t || t.ate < Date.now()) tentativas.set(ip, { n: 1, ate: Date.now() + 15 * 60000 });
  else t.n += 1;
}

app.post('/api/admin/entrar', (req, res) => {
  const ip = req.ip;
  if (bloqueado(ip)) return res.status(429).json({ erro: 'Demasiadas tentativas. Tente de novo dentro de 15 minutos.' });
  const { utilizador, palavraPasse } = req.body || {};
  const r = utilizadores.entrar(utilizador, palavraPasse);
  if (!r) { falhou(ip); return res.status(401).json({ erro: 'Utilizador ou palavra-passe incorretos.' }); }
  tentativas.delete(ip);
  res.json(r);
});
app.post('/api/admin/sair', (req, res) => { utilizadores.sair(String(req.get('x-admin-token') || '')); res.json({ ok: true }); });
app.get('/api/admin/sessao', (req, res) => {
  const s = utilizadores.sessao(String(req.get('x-admin-token') || ''));
  if (!s) return res.status(401).json({ erro: 'Sessão terminada. Entre de novo.' });
  res.json(s);
});
app.post('/api/admin/palavra-passe', (req, res) => {
  const { atual, nova } = req.body || {};
  const r = utilizadores.mudar(String(req.get('x-admin-token') || ''), atual, nova);
  if (r.erro) return res.status(r.status || 400).json({ erro: r.erro });
  res.json(r);
});

function exigirAdmin(req, res, next) {
  const s = utilizadores.sessao(String(req.get('x-admin-token') || ''));
  if (!s) return res.status(401).json({ erro: 'Sessão terminada. Entre de novo.' });
  if (s.mudarPalavraPasse) return res.status(403).json({ erro: 'Tem de mudar a palavra-passe antes de continuar.', mudarPalavraPasse: true });
  req.utilizador = s.utilizador;
  next();
}

const comMensagem = (req, e) => Object.assign({}, e, { mensagem: enc.mensagemCliente(e), linkPedido: linkDoPedido(e) });

app.get('/api/admin/encomendas', exigirAdmin, responder((req) => {
  const r = enc.listar(String(req.query.data || '').slice(0, 10));
  r.encomendas = r.encomendas.map((e) => comMensagem(req, e));
  return r;
}));
app.get('/api/admin/historico', exigirAdmin, responder((req) => enc.historico({
  de: req.query.de, ate: req.query.ate, estado: String(req.query.estado || ''), q: String(req.query.q || ''),
})));
app.get('/api/admin/notificacoes/chave', exigirAdmin, (req, res) => res.json({ chave: vapid.publicKey }));
app.post('/api/admin/notificacoes', exigirAdmin, responder((req) => {
  const s = req.body || {};
  if (typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth) throw new Encomendas.ErroPedido(400, 'Subscrição inválida.');
  const lista = subscricoes.ler().filter((x) => x.endpoint !== s.endpoint);
  lista.push({ endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) }, criadaEm: new Date().toISOString() });
  subscricoes.gravar(lista.slice(-50));
  return { ok: true, dispositivos: lista.length };
}));
app.post('/api/admin/notificacoes/remover', exigirAdmin, responder((req) => {
  const endpoint = String((req.body || {}).endpoint || '');
  subscricoes.gravar(subscricoes.ler().filter((x) => x.endpoint !== endpoint));
  return { ok: true };
}));
app.post('/api/admin/notificacoes/teste', exigirAdmin, responder(() => {
  notificarRestaurante('Prime Sushi · teste', 'As notificações estão a funcionar neste dispositivo.', 'teste');
  return { ok: true, dispositivos: subscricoes.ler().length };
}));
app.get('/api/admin/horas', exigirAdmin, responder((req) => ({ horas: enc.horasDoDia(String(req.query.data || '')) })));
app.get('/api/admin/definicoes', exigirAdmin, responder(() => enc.lerDefinicoes()));
app.post('/api/admin/mbway', exigirAdmin, responder((req) => enc.guardarMbway((req.body || {}).mbway)));
app.post('/api/admin/mensagens', exigirAdmin, responder((req) => enc.guardarMensagens(req.body || {})));
app.post('/api/admin/horario', exigirAdmin, responder((req) => enc.definirHorario((req.body || {}).horario)));
app.post('/api/admin/ferias', exigirAdmin, responder((req) => enc.guardarFerias(req.body || {})));
app.delete('/api/admin/ferias/:id', exigirAdmin, responder((req) => enc.apagarFerias(req.params.id)));
app.get('/api/admin/grelha', exigirAdmin, responder((req) => enc.grelhaDia(String(req.query.data || ''))));
app.post('/api/admin/bloqueios', exigirAdmin, responder((req) => enc.definirBloqueio(req.body || {})));
app.post('/api/admin/encomendas/:id/aceitar', exigirAdmin, responder((req) => comMensagem(req, enc.aceitar(req.params.id, req.body || {}))));
app.post('/api/admin/encomendas/:id/recusar', exigirAdmin, responder((req) => comMensagem(req, enc.recusar(req.params.id, req.body || {}))));
app.post('/api/admin/encomendas/:id/confirmar-pagamento', exigirAdmin, responder((req) => comMensagem(req, enc.confirmarPagamento(req.params.id, req.body || {}))));
app.post('/api/admin/encomendas/:id/rejeitar-comprovativo', exigirAdmin, responder((req) => comMensagem(req, enc.pedirNovoComprovativo(req.params.id))));
app.post('/api/admin/encomendas/:id/mensagem-enviada', exigirAdmin, responder((req) => comMensagem(req, enc.marcarMensagemEnviada(req.params.id, (req.body || {}).enviada !== false))));
app.post('/api/admin/encomendas/:id/estado', exigirAdmin, responder((req) => comMensagem(req, enc.mudarEstado(req.params.id, (req.body || {}).estado))));
app.get('/api/admin/encomendas/:id/comprovativo', exigirAdmin, responder((req, res) => {
  const c = enc.comprovativo(req.params.id);
  const dados = fs.readFileSync(path.join(PASTA_COMPROVATIVOS, path.basename(c.ficheiro)));
  res.json({ nomeFicheiro: c.nomeFicheiro, tipo: c.tipo, base64: dados.toString('base64') });
}));

// Proteção de dados: uma vez por dia, apaga os dados pessoais dos pedidos antigos (ver diasGuardarDadosPessoais)
function limparDadosAntigos() {
  try {
    const r = enc.anonimizarAntigos();
    for (const f of r.ficheiros) fs.rm(path.join(PASTA_COMPROVATIVOS, path.basename(f)), { force: true }, () => {});
    if (r.pedidos) console.log(`Dados pessoais apagados de ${r.pedidos} pedido(s) antigo(s).`);
  } catch (e) { console.error('Falhou a limpeza dos dados antigos:', e); }
}
limparDadosAntigos();
setInterval(limparDadosAntigos, 24 * 3600 * 1000).unref();

app.listen(PORT, () => {
  console.log(`Prime Sushi take away a correr em http://localhost:${PORT}`);
  if (!PUBLIC_URL) console.warn(`Aviso: PUBLIC_URL não definida; os links nas mensagens usam ${BASE_URL}.`);
  if (!utilizadores.existem()) console.warn('Aviso: sem utilizadores do backoffice. Crie um com: node scripts/utilizador.js admin');
});
