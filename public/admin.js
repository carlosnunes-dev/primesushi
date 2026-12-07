'use strict';

const euro = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const NOMES = { nova: 'Nova', em_preparacao: 'Em preparação', pronta: 'Pronta', levantada: 'Levantada', cancelada: 'Cancelada' };
const SEGUINTE = { nova: ['em_preparacao', 'Começar a preparar'], em_preparacao: ['pronta', 'Marcar como pronta'], pronta: ['levantada', 'Marcar como levantada'] };
const CHAVE = 'primesushi-admin';

let palavraPasse = sessionStorage.getItem(CHAVE) || '';
let conhecidas = null;
let tituloOriginal = document.title;

function el(tag, props = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const f of filhos) if (f != null) n.append(f);
  return n;
}

async function api(url, opcoes = {}) {
  const resp = await fetch(url, { ...opcoes, headers: { 'Content-Type': 'application/json', 'x-admin-password': palavraPasse, ...(opcoes.headers || {}) } });
  const corpo = await resp.json().catch(() => ({}));
  if (!resp.ok) { const e = new Error(corpo.erro || 'Erro'); e.status = resp.status; throw e; }
  return corpo;
}

function mostrarPainel(sim) {
  document.getElementById('entrar').hidden = sim;
  document.getElementById('painel').hidden = !sim;
  document.getElementById('sair').hidden = !sim;
}

async function carregar() {
  const filtro = document.getElementById('filtro-data');
  let dados;
  try {
    dados = await api('/api/admin/encomendas' + (filtro.value ? `?data=${filtro.value}` : ''));
  } catch (e) {
    if (e.status === 401 || e.status === 503) { sessionStorage.removeItem(CHAVE); mostrarPainel(false); erroEntrar(e.message); }
    return;
  }
  mostrarPainel(true);

  const ids = new Set(dados.encomendas.map((e) => e.id));
  if (conhecidas) {
    const novas = [...ids].filter((id) => !conhecidas.has(id));
    if (novas.length) { document.title = `(${novas.length}) Nova encomenda! · ${tituloOriginal}`; apitar(); }
  }
  conhecidas = new Set([...(conhecidas || []), ...ids]);

  const mostrarFechadas = document.getElementById('mostrar-fechadas').checked;
  const lista = dados.encomendas.filter((e) => mostrarFechadas || !['levantada', 'cancelada'].includes(e.estado));
  const contagem = {};
  for (const e of dados.encomendas) contagem[e.estado] = (contagem[e.estado] || 0) + 1;
  document.getElementById('resumo').replaceChildren(...Object.keys(NOMES).filter((k) => contagem[k]).map((k) => el('span', {}, `${NOMES[k]}: ${contagem[k]}`)));
  document.getElementById('lista').replaceChildren(...(lista.length ? lista.map(cartao) : [el('p', { class: 'vazio-lista' }, document.getElementById('filtro-data').value ? 'Sem encomendas para mostrar neste dia.' : 'Sem encomendas para hoje nem para os próximos dias.')]));
  document.getElementById('atualizado').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`;
}

function cartao(e) {
  const botoes = [];
  if (SEGUINTE[e.estado]) botoes.push(el('button', { type: 'button', class: 'principal', onclick: () => mudar(e.id, SEGUINTE[e.estado][0]) }, SEGUINTE[e.estado][1]));
  if (!['levantada', 'cancelada'].includes(e.estado)) {
    botoes.push(el('button', { type: 'button', onclick: () => { if (window.confirm(`Cancelar a encomenda ${e.numero}?`)) mudar(e.id, 'cancelada'); } }, 'Cancelar'));
  } else {
    botoes.push(el('button', { type: 'button', onclick: () => mudar(e.id, 'nova') }, 'Reabrir'));
  }
  return el('article', { class: `encomenda ${e.estado}` },
    el('header', {}, el('span', { class: 'hora' }, e.horaLevantamento, el('small', { class: 'dia' }, ` ${e.dataLevantamento.split('-').reverse().slice(0, 2).join('/')}`)), el('span', { class: 'estado' }, NOMES[e.estado])),
    el('div', {}, el('strong', {}, `N.º ${e.numero}`), ` · ${e.nome} · `, el('a', { href: `tel:${e.telefone.replace(/\s/g, '')}` }, e.telefone)),
    e.email ? el('div', { class: 'nota' }, e.email) : null,
    el('ul', {}, ...e.itens.map((i) => el('li', {}, `${i.quantidade} × ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`))),
    e.observacoes ? el('p', { class: 'obs' }, `Obs.: ${e.observacoes}`) : null,
    el('div', {}, 'Total: ', el('strong', {}, euro.format(e.total)), e.taxaEmbalagem ? ` (inclui embalagem ${euro.format(e.taxaEmbalagem)})` : ''),
    el('div', { class: 'botoes' }, ...botoes));
}

async function mudar(id, estado) {
  try { await api(`/api/admin/encomendas/${id}`, { method: 'PATCH', body: JSON.stringify({ estado }) }); }
  catch (e) { window.alert(e.message); }
  carregar();
}

function apitar() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    o.frequency.value = 880;
    o.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.4);
  } catch { /* sem som */ }
}

function erroEntrar(msg) {
  const caixa = document.getElementById('erro-entrar');
  caixa.textContent = msg;
  caixa.hidden = !msg;
}

document.getElementById('entrar').addEventListener('submit', (ev) => {
  ev.preventDefault();
  palavraPasse = document.getElementById('palavra-passe').value;
  sessionStorage.setItem(CHAVE, palavraPasse);
  erroEntrar('');
  carregar();
});
document.getElementById('sair').addEventListener('click', () => { sessionStorage.removeItem(CHAVE); palavraPasse = ''; conhecidas = null; mostrarPainel(false); });
document.getElementById('filtro-data').addEventListener('change', carregar);
document.getElementById('ver-proximas').addEventListener('click', () => { document.getElementById('filtro-data').value = ''; carregar(); });
document.getElementById('mostrar-fechadas').addEventListener('change', carregar);
window.addEventListener('focus', () => { document.title = tituloOriginal; });

if (palavraPasse) carregar();
setInterval(() => { if (palavraPasse) carregar(); }, 20000);
