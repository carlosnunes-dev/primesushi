'use strict';
// Testes às regras dos pedidos (lib/encomendas.js). Correr com: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const Encomendas = require('../lib/encomendas');

const MENU = {
  categorias: [{
    id: 'c', nome: 'Cat', pratos: [
      { id: 'sopa', nome: 'Sopa miso', preco: 5 },
      { id: 'gyoza', nome: 'Gyoza', preco: 7, opcoes: { nome: 'Preparação', valores: ['A vapor', 'Frita'] } },
    ],
  }],
};
const HORARIO = { 0: [['12:30', '14:30'], ['19:00', '22:30']], 1: [['12:30', '14:30'], ['19:00', '22:30']], 2: [['12:30', '14:30'], ['19:00', '22:30']], 3: [], 4: [['12:30', '14:30'], ['19:00', '22:30']], 5: [['12:30', '14:30'], ['19:00', '22:30']], 6: [['12:30', '14:30'], ['19:00', '22:30']] };

// Segunda-feira, 21/12/2026, 10:00 em Lisboa (UTC no inverno)
function montar({ agora = '2026-12-21T10:00:00Z', lotacao = 2, extra = {} } = {}) {
  let lista = [];
  let n = 0;
  const relogio = { t: new Date(agora) };
  const restaurante = Object.assign({
    nome: 'Prime Sushi', fusoHorario: 'Europe/Lisbon', diasAntecedenciaMaxima: 6, minutosPreparacaoMinima: 30,
    intervaloMinutos: 15, encomendasPorIntervalo: lotacao, taxaEmbalagemPorEncomenda: 0, horario: HORARIO,
    diasFechados: [], pagamento: { mbway: '912345678', prazoMinutos: 30 }, diasGuardarDadosPessoais: 365,
  }, extra);
  const enc = Encomendas.criar({
    restaurante, menu: MENU,
    armazem: { ler: () => JSON.parse(JSON.stringify(lista)), gravar: (l) => { lista = JSON.parse(JSON.stringify(l)); } },
    agora: () => relogio.t, novoId: () => `id${++n}`,
  });
  return { enc, relogio, lista: () => lista };
}
const pedido = (extra = {}) => Object.assign({
  itens: [{ id: 'sopa', quantidade: 2 }], nome: 'Ana', contacto: 'whatsapp', telefone: '912 345 678',
  dataLevantamento: '2026-12-21', horaLevantamento: '13:00',
}, extra);
const erro = (fn, re) => assert.throws(fn, (e) => e instanceof Encomendas.ErroPedido && re.test(e.message));

test('horas do dia seguem o horário e o dia fechado', () => {
  const { enc } = montar();
  const horas = enc.horasDoDia('2026-12-21');
  assert.equal(horas[0], '12:30');
  assert.ok(horas.includes('14:30') && horas.includes('22:30') && !horas.includes('15:00'));
  assert.deepEqual(enc.horasDoDia('2026-12-23'), []); // quarta-feira
});

test('hoje só aparecem horas depois do tempo de preparação', () => {
  const { enc, relogio } = montar();
  relogio.t = new Date('2026-12-21T12:40:00Z');
  const hoje = enc.diasDisponiveis().find((d) => d.data === '2026-12-21');
  assert.equal(hoje.horas[0], '13:15');
});

test('cria encomenda com total e número', () => {
  const { enc } = montar();
  const e = enc.novaEncomenda(pedido());
  assert.equal(e.total, 10);
  assert.equal(e.numero, '261221-001');
  assert.equal(e.estado, 'pendente');
});

test('valida opção obrigatória, nome e telefone', () => {
  const { enc } = montar();
  erro(() => enc.novaEncomenda(pedido({ itens: [{ id: 'gyoza', quantidade: 1 }] })), /Escolha preparação/);
  erro(() => enc.novaEncomenda(pedido({ nome: '' })), /nome/);
  erro(() => enc.novaEncomenda(pedido({ telefone: '12' })), /telemóvel/);
});

test('lotação por intervalo esgota a hora', () => {
  const { enc } = montar({ lotacao: 2 });
  enc.novaEncomenda(pedido({ telefone: '911111111' }));
  enc.novaEncomenda(pedido({ telefone: '922222222' }));
  erro(() => enc.novaEncomenda(pedido({ telefone: '933333333' })), /já não está disponível/);
});

test('campo invisível preenchido (robô) é recusado', () => {
  const { enc, lista } = montar();
  erro(() => enc.novaEncomenda(pedido({ site: 'http://spam' })), /Não foi possível/);
  assert.equal(lista().length, 0);
});

test('no máximo 3 pedidos por aceitar do mesmo contacto', () => {
  const { enc } = montar({ lotacao: 10 });
  for (const h of ['13:00', '13:15', '13:30']) enc.novaEncomenda(pedido({ horaLevantamento: h, telefone: '+351 912 345 678' }));
  erro(() => enc.novaEncomenda(pedido({ horaLevantamento: '13:45' })), /Já tem pedidos/);
  // outro contacto continua a poder pedir
  assert.ok(enc.novaEncomenda(pedido({ horaLevantamento: '13:45', telefone: '966000000' })));
});

test('férias e bloqueios tiram as horas', () => {
  const { enc } = montar();
  enc.definirBloqueio({ data: '2026-12-21', horas: ['13:00'], bloquear: true });
  assert.ok(!enc.diasDisponiveis().find((d) => d.data === '2026-12-21').horas.includes('13:00'));
  enc.guardarFerias({ inicio: '2026-12-22', fim: '2026-12-24', motivo: 'Natal' });
  assert.ok(!enc.diasDisponiveis().some((d) => d.data === '2026-12-22'));
});

test('fluxo completo: aceitar, comprovativo, confirmar, pronta, levantada', () => {
  const { enc } = montar();
  const e = enc.novaEncomenda(pedido());
  enc.aceitar(e.id, { hora: '13:15' });
  const msg = enc.mensagemCliente(enc.listar().encomendas[0]);
  assert.match(msg.texto, /às 13:00 não temos disponibilidade; propomos 21\/12 às 13:15/);
  assert.match(msg.whatsapp, /^https:\/\/wa\.me\/351912345678\?/);
  enc.enviarComprovativo(e.token, { nomeFicheiro: 'c.png', tipo: 'image/png', base64: 'aGVsbG8=' });
  enc.confirmarPagamento(e.id, {});
  enc.mudarEstado(e.id, 'em_preparacao');
  enc.mudarEstado(e.id, 'pronta');
  assert.equal(enc.mudarEstado(e.id, 'levantada').estado, 'levantada');
});

test('prazo de pagamento conta a partir da mensagem enviada', () => {
  const { enc, relogio } = montar();
  const e = enc.novaEncomenda(pedido());
  enc.aceitar(e.id, {});
  assert.equal(enc.listar().encomendas[0].prazoUltrapassado, undefined); // mensagem ainda por enviar
  enc.marcarMensagemEnviada(e.id);
  assert.equal(enc.listar().encomendas[0].prazoUltrapassado, false);
  relogio.t = new Date(relogio.t.getTime() + 31 * 60000);
  assert.equal(enc.listar().encomendas[0].prazoUltrapassado, true);
});

test('dados pessoais de pedidos fechados antigos são apagados', () => {
  const { enc, relogio, lista } = montar();
  const velho = enc.novaEncomenda(pedido({ observacoes: 'alergia a sésamo' }));
  enc.aceitar(velho.id, {});
  enc.enviarComprovativo(velho.token, { nomeFicheiro: 'c.png', tipo: 'image/png', base64: 'aGVsbG8=' });
  const aberto = enc.novaEncomenda(pedido({ horaLevantamento: '13:15', telefone: '966000000' }));
  // o armazém de teste não grava ficheiros: simula o nome que o servidor dá ao comprovativo
  const l = lista(); l[0].comprovativo.ficheiro = 'id1-123'; l[0].estado = 'levantada';
  assert.equal(enc.anonimizarAntigos(0).pedidos, 0); // 0 dias: desligado
  assert.equal(enc.anonimizarAntigos().pedidos, 0); // ainda dentro dos 12 meses
  relogio.t = new Date('2027-12-23T10:00:00Z');
  assert.deepEqual(enc.anonimizarAntigos(), { pedidos: 1, ficheiros: ['id1-123'] });
  assert.equal(enc.anonimizarAntigos().pedidos, 0); // não repete
  const depois = enc.historico({});
  const v = depois.encomendas.find((x) => x.id === velho.id);
  const a = depois.encomendas.find((x) => x.id === aberto.id);
  assert.equal(v.nome, 'Cliente');
  assert.equal(v.telefone, '');
  assert.equal(v.observacoes, '');
  assert.equal(a.nome, 'Ana'); // ainda não fechado: fica
  erro(() => enc.comprovativo(velho.id), /apagado/);
});

test('todas as fotos JPG têm versão WebP (correr scripts/fotos-webp.py)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const pasta = path.join(__dirname, '..', 'public', 'fotos');
  const nomes = new Set(fs.readdirSync(pasta));
  const emFalta = [...nomes].filter((n) => /\.jpe?g$/i.test(n) && !nomes.has(n.replace(/\.jpe?g$/i, '.webp')));
  assert.deepEqual(emFalta, []);
});
