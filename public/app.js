'use strict';

const { t } = window.I18N;
let euro = I18N.euro();
const CHAVE_CARRINHO = 'primesushi-carrinho-v2';
const SEP = '||';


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
  const prefixo = dataIso === hojeIso ? t('hoje') : dataIso === amanha ? t('amanha') : t('dias')[d.getUTCDay()];
  return `${prefixo}, ${dd}/${mm}`;
}

// ---------- Informação do restaurante ----------

let infoAtual = null;
async function carregarInfo() {
  desenharInfo(await (await fetch('api/info')).json());
}
function desenharInfo(info) {
  infoAtual = info;
  document.getElementById('subtitulo-local').textContent = t('subtitulo', { local: info.localidade || 'Albufeira' });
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
    aviso.textContent = info.ferias.map((f) => t('feriasAviso', { motivo: f.motivo || t('ferias'), de: fmt(f.inicio), ate: fmt(f.fim) })).join(' ');
    aviso.hidden = false;
  }
  const caixa = document.getElementById('horario-texto');
  const linhas = [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const p = info.horario[String(d)] || [];
    return el('li', {}, `${t('dias')[d]}: ${p.length ? p.map(([a, b]) => `${a}–${b}`).join(` ${t('e')} `) : t('encerrado')}`);
  });
  caixa.replaceChildren(el('p', {}, el('strong', {}, t('horarioTakeaway'))), el('ul', { class: 'horario' }, ...linhas));
}

// ---------- Menu ----------

let menuAtual = null;
async function carregarMenu() {
  const menu = await (await fetch('api/menu')).json();
  I18N.traduzirMenu(menu);
  desenharMenu(menu);
}
function desenharMenu(menu) {
  menuAtual = menu;
  const contentor = document.getElementById('menu');
  const nav = document.getElementById('categorias');
  contentor.replaceChildren();
  nav.replaceChildren();
  for (const cat of menu.categorias) {
    nav.append(el('a', { href: `#cat-${cat.id}` }, I18N.categoria(cat)));
    const lista = el('div', { class: 'pratos' });
    for (const p of cat.pratos) {
      estado.pratos.set(p.id, p);
      const tp = I18N.prato(p);
      let seletor = null;
      if (p.opcoes) {
        seletor = el('select', { class: 'opcao', 'aria-label': t('opcaoPara', { opcao: I18N.opcao(p.opcoes.nome), prato: tp.nome }) },
          el('option', { value: '' }, `${I18N.opcao(p.opcoes.nome)}…`),
          ...p.opcoes.valores.map((v) => el('option', { value: v }, I18N.opcao(v))));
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
      const foto = p.imagem ? el('img', { class: 'foto', src: p.imagem, alt: tp.nome, loading: 'lazy', width: '600', height: '600' }) : null;
      // Sem fotografia disponível (ficheiro em falta): mostra o prato sem imagem
      if (foto) foto.addEventListener('error', () => { foto.closest('.prato')?.classList.remove('com-foto'); foto.remove(); }, { once: true });
      if (seletor && foto && p.imagensOpcoes) {
        seletor.addEventListener('change', () => { foto.src = p.imagensOpcoes[seletor.value] || p.imagem; });
      }
      const botao = el('button', {
            type: 'button', class: 'adicionar', 'data-prato': p.id, 'aria-label': t('adicionarPrato', { prato: tp.nome }),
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
          }, t('adicionar'));
      const etiquetas = (p.etiquetas || []).map((x) => el('span', { class: `etiqueta ${x}` }, t(x)));
      lista.append(el('article', { class: 'prato' + (foto ? ' com-foto' : '') },
        foto,
        el('div', { class: 'texto' },
          el('h4', {}, tp.nome, ...etiquetas),
          tp.descricao ? el('p', { class: 'descricao' }, tp.descricao) : null,
          p.alergenios && p.alergenios.length ? el('p', { class: 'alergenios' }, `${t('alergenios')}: ${p.alergenios.map((a) => t('nomesAlergenios')[a] || a).join(', ')}`) : null,
          el('p', { class: 'preco' }, euro.format(p.preco))),
        el('div', { class: 'acoes' },
          seletor,
          botao)));
    }
    contentor.append(el('section', { class: 'categoria', id: `cat-${cat.id}` }, el('h3', {}, I18N.categoria(cat)), lista));
  }
  // Aviso sobre alergénios: só aparece quando o menu já os indica (as alergias vão nas observações)
  const comAlergenios = menu.categorias.some((c) => c.pratos.some((p) => Array.isArray(p.alergenios)));
  const notaAlergenios = document.getElementById('nota-alergenios');
  notaAlergenios.textContent = comAlergenios ? t('notaAlergenios') : '';
  notaAlergenios.hidden = !comAlergenios;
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
    botao.textContent = t('adicionado');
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
    b.textContent = n > 0 ? t('noPedido', { n }) : t('adicionar');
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
    const nome = I18N.prato(p).nome;
    ul.append(el('li', {},
      el('span', { class: 'linha-nome' }, nome, opcao ? el('small', {}, I18N.opcao(opcao)) : null),
      el('span', { class: 'quantidade' },
        el('button', { type: 'button', 'aria-label': t('retirarUm', { prato: nome }), onclick: () => alterar(id, -1) }, '−'),
        el('span', {}, String(qtd)),
        el('button', { type: 'button', 'aria-label': t('maisUm', { prato: nome }), onclick: () => alterar(id, 1) }, '+')),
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
  if (!itens.length) erros.push(t('erroVazio'));
  if (!dados.nome.trim()) erros.push(t('erroNome'));
  if (dados.contacto === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((dados.email || '').trim())) erros.push(t('erroEmail'));
  } else if (!/^\+?[0-9 ]{9,20}$/.test((dados.telefone || '').trim())) erros.push(t('erroTelefone'));
  if (!dados.dataLevantamento || !dados.horaLevantamento) erros.push(t('erroDiaHora'));
  mostrarErros(erros);
  if (erros.length) return;

  const botao = document.getElementById('enviar');
  botao.disabled = true;
  botao.textContent = t('aEnviar');
  try {
    const resp = await fetch('api/encomendas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...dados, itens, idioma: I18N.idioma() }),
    });
    const corpo = await resp.json();
    if (!resp.ok) {
      mostrarErros((corpo.erros || [t('erroEnviar')]).map(I18N.erro));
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
    mostrarErros([t('erroLigacao')]);
  } finally {
    botao.disabled = estado.dias.length === 0;
    botao.textContent = t('enviarPedido');
  }
}

function mostrarConfirmacao(enc) {
  document.getElementById('conf-numero').textContent = enc.numero;
  document.getElementById('conf-quando').textContent = t('diaHora', { dia: formatarDia(enc.dataLevantamento), hora: enc.horaLevantamento });
  document.getElementById('conf-total').textContent = euro.format(enc.total);
  const link = typeof window.linkPedido === 'function' ? window.linkPedido(enc.token) : `pedido.html?t=${encodeURIComponent(enc.token)}`;
  document.getElementById('conf-link').href = link;
  try { localStorage.setItem('primesushi-ultimo-pedido', enc.token); } catch { /* sem armazenamento */ }
  document.getElementById('conf-itens').replaceChildren(
    ...enc.itens.map((i) => {
      const p = estado.pratos.get(i.id);
      return el('li', {}, `${i.quantidade} × ${p ? I18N.prato(p).nome : i.nome}${i.opcao ? ` (${I18N.opcao(i.opcao)})` : ''}`);
    }));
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

// Mudança de idioma: volta a desenhar o que é gerado pelo código
function aplicarIdioma() {
  euro = I18N.euro();
  if (document.getElementById('vista-site') == null || !document.getElementById('vista-site').hidden) document.title = t('titulo');
  if (infoAtual) desenharInfo(infoAtual);
  if (menuAtual) desenharMenu(menuAtual);
  else desenharCarrinho();
  const selDia = document.getElementById('dia');
  for (const o of selDia.options) o.textContent = formatarDia(o.value);
}
document.addEventListener('idioma', aplicarIdioma);
if (I18N.idioma() !== 'pt') document.title = t('titulo');
