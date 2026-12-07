'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'encomendas.json');

const restaurante = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'restaurante.json'), 'utf8'));
const menu = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'menu.json'), 'utf8'));

const pratosPorId = new Map();
for (const cat of menu.categorias) for (const p of cat.pratos) pratosPorId.set(p.id, p);

// ---------- Armazenamento (ficheiro JSON) ----------

function lerEncomendas() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

function gravarEncomendas(lista) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(lista, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

// ---------- Datas e horários (sempre na hora de Lisboa) ----------

function agoraLocal() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: restaurante.fusoHorario,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { data: `${v.year}-${v.month}-${v.day}`, minutos: Number(v.hour) * 60 + Number(v.minute) };
}

function somarDias(dataIso, dias) {
  const d = new Date(dataIso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diaSemana(dataIso) {
  return new Date(dataIso + 'T12:00:00Z').getUTCDay();
}

const paraMinutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const paraHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const ESTADOS_ATIVOS = ['nova', 'em_preparacao', 'pronta'];

function horariosDisponiveis(dataIso, encomendas = lerEncomendas()) {
  const agora = agoraLocal();
  const ultimaData = somarDias(agora.data, restaurante.diasAntecedenciaMaxima);
  if (dataIso < agora.data || dataIso > ultimaData) return [];
  if ((restaurante.diasFechados || []).includes(dataIso)) return [];

  const periodos = restaurante.horario[String(diaSemana(dataIso))] || [];
  const minimo = dataIso === agora.data ? agora.minutos + restaurante.minutosPreparacaoMinima : -1;

  const ocupacao = {};
  for (const e of encomendas) {
    if (e.dataLevantamento === dataIso && ESTADOS_ATIVOS.includes(e.estado)) {
      ocupacao[e.horaLevantamento] = (ocupacao[e.horaLevantamento] || 0) + 1;
    }
  }

  const horas = [];
  for (const [inicio, fim] of periodos) {
    for (let m = paraMinutos(inicio); m <= paraMinutos(fim); m += restaurante.intervaloMinutos) {
      if (m < minimo) continue;
      const h = paraHora(m);
      if ((ocupacao[h] || 0) >= restaurante.encomendasPorIntervalo) continue;
      horas.push(h);
    }
  }
  return horas;
}

function diasDisponiveis() {
  const agora = agoraLocal();
  const encomendas = lerEncomendas();
  const dias = [];
  for (let i = 0; i <= restaurante.diasAntecedenciaMaxima; i++) {
    const data = somarDias(agora.data, i);
    const horas = horariosDisponiveis(data, encomendas);
    if (horas.length) dias.push({ data, horas });
  }
  return dias;
}

// ---------- Validação ----------

function limpar(txt, max) {
  return String(txt ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function validarEncomenda(body) {
  const erros = [];
  const itens = [];
  if (!Array.isArray(body.itens) || body.itens.length === 0) erros.push('O carrinho está vazio.');
  else {
    for (const it of body.itens.slice(0, 100)) {
      const prato = pratosPorId.get(it && it.id);
      const qtd = Number(it && it.quantidade);
      if (!prato) { erros.push('Há um prato no carrinho que já não existe no menu.'); continue; }
      if (!Number.isInteger(qtd) || qtd < 1 || qtd > 50) { erros.push(`Quantidade inválida para "${prato.nome}".`); continue; }
      let opcao;
      if (prato.opcoes) {
        opcao = it.opcao;
        if (!prato.opcoes.valores.includes(opcao)) { erros.push(`Escolha ${prato.opcoes.nome.toLowerCase()} para "${prato.nome}".`); continue; }
      }
      itens.push({ id: prato.id, nome: prato.nome, ...(opcao ? { opcao } : {}), precoUnitario: prato.preco, quantidade: qtd });
    }
  }

  const nome = limpar(body.nome, 80);
  const telefone = limpar(body.telefone, 25);
  const email = limpar(body.email, 120);
  const observacoes = limpar(body.observacoes, 500);
  const dataLevantamento = limpar(body.dataLevantamento, 10);
  const horaLevantamento = limpar(body.horaLevantamento, 5);

  if (nome.length < 2) erros.push('Indique o seu nome.');
  if (!/^\+?[0-9 ]{9,20}$/.test(telefone)) erros.push('Indique um número de telefone válido.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erros.push('O email não é válido.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataLevantamento) || !/^\d{2}:\d{2}$/.test(horaLevantamento)) {
    erros.push('Escolha o dia e a hora de levantamento.');
  }

  return { erros, encomenda: { itens, nome, telefone, email, observacoes, dataLevantamento, horaLevantamento } };
}

// ---------- App ----------

const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));

app.get('/api/info', (req, res) => {
  const { _nota, horario, ...publico } = restaurante;
  res.json({ ...publico, horario });
});

app.get('/api/menu', (req, res) => res.json(menu));

app.get('/api/horarios', (req, res) => res.json({ dias: diasDisponiveis() }));

app.post('/api/encomendas', (req, res) => {
  const { erros, encomenda } = validarEncomenda(req.body || {});
  if (erros.length) return res.status(400).json({ erros });

  const encomendas = lerEncomendas();
  if (!horariosDisponiveis(encomenda.dataLevantamento, encomendas).includes(encomenda.horaLevantamento)) {
    return res.status(409).json({ erros: ['Essa hora de levantamento já não está disponível. Escolha outra, por favor.'] });
  }

  const taxaEmbalagem = Number(restaurante.taxaEmbalagemPorEncomenda) || 0;
  const subtotal = encomenda.itens.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0);
  const total = Math.round((subtotal + taxaEmbalagem) * 100) / 100;
  const hoje = agoraLocal().data.replace(/-/g, '').slice(2);
  const sequencia = encomendas.filter((e) => e.numero.startsWith(hoje)).length + 1;
  const nova = {
    id: crypto.randomUUID(),
    numero: `${hoje}-${String(sequencia).padStart(3, '0')}`,
    criadaEm: new Date().toISOString(),
    estado: 'nova',
    taxaEmbalagem,
    total,
    ...encomenda,
  };
  encomendas.push(nova);
  gravarEncomendas(encomendas);

  res.status(201).json({
    numero: nova.numero,
    total: nova.total,
    taxaEmbalagem: nova.taxaEmbalagem,
    dataLevantamento: nova.dataLevantamento,
    horaLevantamento: nova.horaLevantamento,
    itens: nova.itens,
  });
});

// ---------- Área do restaurante (protegida por palavra-passe) ----------

function exigirAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({ erro: 'Defina a variável de ambiente ADMIN_PASSWORD para ativar a área do restaurante.' });
  }
  const recebida = Buffer.from(String(req.get('x-admin-password') || ''));
  const esperada = Buffer.from(ADMIN_PASSWORD);
  if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) {
    return res.status(401).json({ erro: 'Palavra-passe incorreta.' });
  }
  next();
}

app.get('/api/admin/encomendas', exigirAdmin, (req, res) => {
  const data = limpar(req.query.data, 10);
  const hoje = agoraLocal().data;
  let lista = lerEncomendas();
  // Sem data: mostra as encomendas de hoje e dos próximos dias
  lista = lista.filter((e) => (data ? e.dataLevantamento === data : e.dataLevantamento >= hoje));
  lista.sort((a, b) => (a.dataLevantamento + a.horaLevantamento).localeCompare(b.dataLevantamento + b.horaLevantamento));
  res.json({ encomendas: lista, hoje });
});

const ESTADOS = ['nova', 'em_preparacao', 'pronta', 'levantada', 'cancelada'];

app.patch('/api/admin/encomendas/:id', exigirAdmin, (req, res) => {
  const estado = req.body && req.body.estado;
  if (!ESTADOS.includes(estado)) return res.status(400).json({ erro: 'Estado inválido.' });
  const lista = lerEncomendas();
  const enc = lista.find((e) => e.id === req.params.id);
  if (!enc) return res.status(404).json({ erro: 'Encomenda não encontrada.' });
  enc.estado = estado;
  enc.atualizadaEm = new Date().toISOString();
  gravarEncomendas(lista);
  res.json(enc);
});

app.listen(PORT, () => {
  console.log(`Prime Sushi take away a correr em http://localhost:${PORT}`);
  if (!ADMIN_PASSWORD) console.warn('Aviso: ADMIN_PASSWORD não definida, a área do restaurante (/admin.html) está desativada.');
});
