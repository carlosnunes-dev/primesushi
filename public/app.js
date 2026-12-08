'use strict';

const euro = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const CHAVE_CARRINHO = 'primesushi-carrinho-v2';
const SEP = '||';
const ROTULOS = { vegan: 'Vegan', vegetariano: 'Vegetariano', picante: 'Picante' };

const estado = {
  pratos: new Map(),
  carrinho: carregarCarrinho(),
  dias: [],
  taxaEmbalagem: 0,
};

function carregarCarrinho() {
  try { return JSON.parse(localStorage.getItem(CHAVE_CARRINHO)) || {}; } catch { return {}; }
}
function guardarCarrinho() {
  localStorage.setItem(CHAVE_CARRINHO, JSON.stringify(estado.carrinho));
}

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

function formatarDia(dataIso) {
  const d = new Date(dataIso + 'T12:00:00Z');
  const hoje = new Date();
  const [dd, mm] = [String(d.getUTCDate()).padStart(2, '0'), String(d.getUTCMonth() + 1).padStart(2, '0')];
  const hojeIso = new Date(hoje.getTime() - hoje.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const amanha = new Date(Date.parse(hojeIso + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  const prefixo = dataIso === hojeIso ? 'Hoje' : dataIso === amanha ? 'Amanhã' : NOMES_DIAS[d.getUTCDay()];
  return `${prefixo}, ${dd}/${mm}`;
}

// ---------- Informação do restaurante ----------

async function carregarInfo() {
  const info = await (await fetch('api/info')).json();
  estado.taxaEmbalagem = Number(info.taxaEmbalagemPorEncomenda) || 0;
  document.querySelectorAll('[data-info]').forEach((n) => { n.textContent = info[n.dataset.info] || ''; });
  // Telefones clicáveis, redes sociais e campos opcionais
  document.querySelectorAll('[data-tel]').forEach((a) => {
    const n = info[a.dataset.tel];
    if (!n) { a.hidden = true; return; }
    a.textContent = n;
    a.href = 'tel:' + n.replace(/[^\d+]/g, '');
  });
  document.querySelectorAll('[data-se]').forEach((n) => { n.hidden = !info[n.dataset.se]; });
  const urls = {
    instagram: info.instagram ? `https://www.instagram.com/${info.instagram}/` : '',
    facebook: info.facebook || '',
    whatsapp: info.whatsapp ? `https://wa.me/${info.whatsapp.replace(/\D/g, '')}` : '',
  };
  document.querySelectorAll('[data-rede]').forEach((a) => {
    const u = urls[a.dataset.rede];
    a.hidden = !u;
    if (u) a.href = u;
  });

  const aviso = document.getElementById('aviso-ferias');
  const fmt = (d) => d.split('-').reverse().slice(0, 2).join('/');
  aviso.hidden = true;
  if (info.ferias && info.ferias.length) {
    aviso.textContent = info.ferias.map((f) => `${f.motivo || 'Férias'}: de ${fmt(f.inicio)} a ${fmt(f.fim)} não aceitamos pedidos.`).join(' ');
    aviso.hidden = false;
  }
  const caixa = document.getElementById('horario-texto');
  const linhas = [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const p = info.horario[String(d)] || [];
    return el('li', {}, `${NOMES_DIAS[d]}: ${p.length ? p.map(([a, b]) => `${a}–${b}`).join(' e ') : 'encerrado'}`);
  });
  caixa.replaceChildren(el('p', {}, el('strong', {}, 'Horário de take away')), el('ul', { class: 'horario' }, ...linhas));
}

// ---------- Menu ----------

async function carregarMenu() {
  const menu = await (await fetch('api/menu')).json();
  const contentor = document.getElementById('menu');
  const nav = document.getElementById('categorias');
  contentor.replaceChildren();
  for (const cat of menu.categorias) {
    nav.append(el('a', { href: `#cat-${cat.id}` }, cat.nome));
    const lista = el('div', { class: 'pratos' });
    for (const p of cat.pratos) {
      estado.pratos.set(p.id, p);
      let seletor = null;
      if (p.opcoes) {
        seletor = el('select', { class: 'opcao', 'aria-label': `${p.opcoes.nome} para ${p.nome}` },
          el('option', { value: '' }, `${p.opcoes.nome}…`),
          ...p.opcoes.valores.map((v) => el('option', { value: v }, v)));
      }
      if (seletor) {
        seletor.addEventListener('change', () => {
          if (seletor.value) seletor.classList.remove('falta');
          if (seletor.dataset.adicionarAoEscolher && seletor.value) {
            delete seletor.dataset.adicionarAoEscolher;
            alterar(p.id + SEP + seletor.value, 1);
            animarAdicao(seletor.parentElement.querySelector('.adicionar'));
          }
        });
      }
      const foto = p.imagem ? el('img', { class: 'foto', src: p.imagem, alt: p.nome, loading: 'lazy', width: '600', height: '600' }) : null;
      // Sem fotografia disponível (ficheiro em falta): mostra o prato sem imagem
      if (foto) foto.addEventListener('error', () => { foto.closest('.prato')?.classList.remove('com-foto'); foto.remove(); }, { once: true });
      if (seletor && foto && p.imagensOpcoes) {
        seletor.addEventListener('change', () => { if (p.imagensOpcoes[seletor.value]) foto.src = p.imagensOpcoes[seletor.value]; });
      }
      const botao = el('button', {
            type: 'button', class: 'adicionar', 'data-prato': p.id, 'aria-label': `Adicionar ${p.nome}`,
            onclick: () => {
              if (seletor && !seletor.value) {
                // Sem opção escolhida: abre a lista e adiciona assim que o cliente escolher
                seletor.dataset.adicionarAoEscolher = '1';
                seletor.classList.add('falta');
                seletor.focus();
                try { seletor.showPicker(); } catch { /* navegador sem showPicker: fica só o foco */ }
                return;
              }
              if (seletor) seletor.classList.remove('falta');
              alterar(seletor ? p.id + SEP + seletor.value : p.id, 1);
              animarAdicao(botao);
            },
          }, '+ Adicionar');
      const etiquetas = (p.etiquetas || []).map((t) => el('span', { class: `etiqueta ${t}` }, ROTULOS[t] || t));
      lista.append(el('article', { class: 'prato' + (foto ? ' com-foto' : '') },
        foto,
        el('div', { class: 'texto' },
          el('h4', {}, p.nome, ...etiquetas),
          p.descricao ? el('p', { class: 'descricao' }, p.descricao) : null,
          el('p', { class: 'preco' }, euro.format(p.preco))),
        el('div', { class: 'acoes' },
          seletor,
          botao)));
    }
    contentor.append(el('section', { class: 'categoria', id: `cat-${cat.id}` }, el('h3', {}, cat.nome), lista));
  }
  seguirCategoria();
  // Remove do carrinho pratos que já não existam no menu
  for (const chave of Object.keys(estado.carrinho)) if (!estado.pratos.has(chave.split(SEP)[0])) delete estado.carrinho[chave];
  desenharCarrinho();
}

// ---------- Carrinho ----------

function alterar(id, delta) {
  const qtd = (estado.carrinho[id] || 0) + delta;
  if (qtd <= 0) delete estado.carrinho[id];
  else estado.carrinho[id] = Math.min(qtd, 50);
  guardarCarrinho();
  desenharCarrinho();
}

// Pequena animação no botão do prato e no botão "Pedido" do topo
function animarAdicao(botao) {
  const topo = document.querySelector('.botao-carrinho');
  for (const b of [botao, topo]) {
    if (!b) continue;
    b.classList.remove('animar');
    void b.offsetWidth; // reinicia a animação se clicar várias vezes seguidas
    b.classList.add('animar');
  }
  if (botao) {
    clearTimeout(botao._t);
    botao.textContent = '✓ Adicionado';
    botao.classList.add('adicionado');
    botao._flashAte = Date.now() + 1100;
    botao._t = setTimeout(() => marcarBotoes(), 1150);
  }
}

// Botões "Adicionar" ficam verdes enquanto o prato estiver no pedido (com a quantidade)
function marcarBotoes() {
  const qtd = {};
  for (const [chave, n] of Object.entries(estado.carrinho)) { const id = chave.split(SEP)[0]; qtd[id] = (qtd[id] || 0) + n; }
  for (const b of document.querySelectorAll('.adicionar[data-prato]')) {
    const n = qtd[b.dataset.prato] || 0;
    b.classList.toggle('adicionado', n > 0);
    if (n > 0 && b._flashAte > Date.now()) continue; // ainda a mostrar "✓ Adicionado"
    b.textContent = n > 0 ? `✓ ${n} · Adicionar` : '+ Adicionar';
  }
}

function desenharCarrinho() {
  const ul = document.getElementById('linhas');
  ul.replaceChildren();
  let total = 0;
  let contagem = 0;
  for (const [id, qtd] of Object.entries(estado.carrinho)) {
    const [pid, opcao] = id.split(SEP);
    const p = estado.pratos.get(pid);
    if (!p) continue;
    total += p.preco * qtd;
    contagem += qtd;
    ul.append(el('li', {},
      el('span', { class: 'linha-nome' }, p.nome, opcao ? el('small', {}, opcao) : null),
      el('span', { class: 'quantidade' },
        el('button', { type: 'button', 'aria-label': `Retirar um ${p.nome}`, onclick: () => alterar(id, -1) }, '−'),
        el('span', {}, String(qtd)),
        el('button', { type: 'button', 'aria-label': `Adicionar mais um ${p.nome}`, onclick: () => alterar(id, 1) }, '+')),
      el('span', { class: 'linha-preco' }, euro.format(p.preco * qtd))));
  }
  document.getElementById('vazio').hidden = contagem > 0;
  const linhaTaxa = document.getElementById('linha-taxa');
  linhaTaxa.hidden = !(estado.taxaEmbalagem > 0 && contagem > 0);
  document.getElementById('taxa').textContent = euro.format(estado.taxaEmbalagem);
  if (contagem > 0) total += estado.taxaEmbalagem;
  document.getElementById('total').textContent = euro.format(total);
  document.getElementById('contador').textContent = String(contagem);
  marcarBotoes();
}

// ---------- Horários ----------

async function carregarHorarios() {
  const { dias } = await (await fetch('api/horarios')).json();
  estado.dias = dias;
  const selDia = document.getElementById('dia');
  const anterior = selDia.value;
  selDia.replaceChildren(...dias.map((d) => el('option', { value: d.data }, formatarDia(d.data))));
  if (dias.some((d) => d.data === anterior)) selDia.value = anterior;
  document.getElementById('sem-horarios').hidden = dias.length > 0;
  document.getElementById('enviar').disabled = dias.length === 0;
  desenharHoras();
}

function desenharHoras() {
  const selHora = document.getElementById('hora');
  const anterior = selHora.value;
  const dia = estado.dias.find((d) => d.data === document.getElementById('dia').value);
  selHora.replaceChildren(...(dia ? dia.horas : []).map((h) => el('option', { value: h }, h)));
  if (dia && dia.horas.includes(anterior)) selHora.value = anterior;
}

// ---------- Envio ----------

function mostrarErros(lista) {
  const caixa = document.getElementById('erros');
  caixa.replaceChildren(...lista.map((t) => el('p', {}, t)));
  caixa.hidden = lista.length === 0;
}

async function enviar(evento) {
  evento.preventDefault();
  const form = evento.target;
  const dados = Object.fromEntries(new FormData(form));
  const itens = Object.entries(estado.carrinho).map(([chave, quantidade]) => {
    const [id, opcao] = chave.split(SEP);
    return opcao ? { id, opcao, quantidade } : { id, quantidade };
  });

  const erros = [];
  if (!itens.length) erros.push('Adicione pelo menos um prato à encomenda.');
  if (!dados.nome.trim()) erros.push('Indique o seu nome.');
  if (dados.contacto === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((dados.email || '').trim())) erros.push('Indique um email válido.');
  } else if (!/^\+?[0-9 ]{9,20}$/.test((dados.telefone || '').trim())) erros.push('Indique um número de telemóvel válido.');
  if (!dados.dataLevantamento || !dados.horaLevantamento) erros.push('Escolha o dia e a hora de levantamento.');
  mostrarErros(erros);
  if (erros.length) return;

  const botao = document.getElementById('enviar');
  botao.disabled = true;
  botao.textContent = 'A enviar…';
  try {
    const resp = await fetch('api/encomendas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...dados, itens }),
    });
    const corpo = await resp.json();
    if (!resp.ok) {
      mostrarErros(corpo.erros || ['Não foi possível enviar a encomenda. Tente novamente.']);
      if (resp.status === 409) carregarHorarios();
      return;
    }
    mostrarConfirmacao(corpo);
    estado.carrinho = {};
    guardarCarrinho();
    desenharCarrinho();
    form.reset();
    atualizarContacto();
    carregarHorarios();
  } catch {
    mostrarErros(['Sem ligação ao servidor. Verifique a internet e tente novamente.']);
  } finally {
    botao.disabled = estado.dias.length === 0;
    botao.textContent = 'Enviar pedido';
  }
}

function mostrarConfirmacao(enc) {
  document.getElementById('conf-numero').textContent = enc.numero;
  document.getElementById('conf-quando').textContent = `${formatarDia(enc.dataLevantamento)} às ${enc.horaLevantamento}`;
  document.getElementById('conf-total').textContent = euro.format(enc.total);
  const link = typeof window.linkPedido === 'function' ? window.linkPedido(enc.token) : `pedido.html?t=${encodeURIComponent(enc.token)}`;
  document.getElementById('conf-link').href = link;
  try { localStorage.setItem('primesushi-ultimo-pedido', enc.token); } catch { /* sem armazenamento */ }
  document.getElementById('conf-itens').replaceChildren(
    ...enc.itens.map((i) => el('li', {}, `${i.quantidade} × ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`)));
  document.getElementById('confirmacao').showModal();
}

// A barra de categorias fica fixa por baixo do cabeçalho e realça a categoria à vista
const topo = document.querySelector('.topo');
const medirTopo = () => document.documentElement.style.setProperty('--altura-topo', `${topo.offsetHeight}px`);
new ResizeObserver(medirTopo).observe(topo);
medirTopo();

function seguirCategoria() {
  const nav = document.getElementById('categorias');
  const ligacoes = new Map([...nav.querySelectorAll('a')].map((a) => [a.getAttribute('href').slice(1), a]));
  const visiveis = new Set();
  const observador = new IntersectionObserver((entradas) => {
    for (const e of entradas) { if (e.isIntersecting) visiveis.add(e.target.id); else visiveis.delete(e.target.id); }
    const primeira = [...document.querySelectorAll('.categoria')].find((c) => visiveis.has(c.id));
    for (const [id, a] of ligacoes) a.classList.toggle('ativa', primeira && id === primeira.id);
    const ativa = primeira && ligacoes.get(primeira.id);
    if (ativa) nav.scrollTo({ left: ativa.offsetLeft - nav.offsetLeft - 16, behavior: 'smooth' });
  }, { rootMargin: '-35% 0px -55% 0px' });
  document.querySelectorAll('.categoria').forEach((c) => observador.observe(c));
}

// O campo pedido depende do canal escolhido para receber as mensagens
function atualizarContacto() {
  const canal = document.getElementById('contacto').value;
  const porEmail = canal === 'email';
  document.getElementById('campo-email').hidden = !porEmail;
  document.getElementById('campo-telefone').hidden = porEmail;
  document.getElementById('rotulo-telefone').textContent = canal === 'sms' ? 'Número de telemóvel' : 'Número de WhatsApp';
  document.getElementById('email').required = porEmail;
  document.getElementById('telefone').required = !porEmail;
}
document.getElementById('contacto').addEventListener('change', atualizarContacto);
atualizarContacto();

document.getElementById('dia').addEventListener('change', desenharHoras);
document.getElementById('formulario').addEventListener('submit', enviar);
document.getElementById('fechar-confirmacao').addEventListener('click', () => document.getElementById('confirmacao').close());

carregarInfo().then(desenharCarrinho);
carregarMenu();
carregarHorarios();
setInterval(carregarHorarios, 60000);
window.recarregarHorarios = () => { carregarHorarios(); carregarInfo(); };
