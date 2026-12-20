'use strict';
{
  const euro = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
  const NOMES = {
    pendente: 'Por aceitar', aguarda_pagamento: 'A aguardar pagamento', pagamento_enviado: 'Verificar pagamento',
    confirmada: 'Confirmada', em_preparacao: 'Em preparação', pronta: 'Pronta', levantada: 'Levantada',
    recusada: 'Recusada', cancelada: 'Cancelada',
  };
  const SEGUINTE = { confirmada: ['em_preparacao', 'Começar a preparar'], em_preparacao: ['pronta', 'Marcar como pronta'], pronta: ['levantada', 'Marcar como levantada'] };
  const CANAL = { whatsapp: 'WhatsApp', sms: 'WhatsApp', email: 'email' };
  const IDIOMA_NOME = { pt: 'português', en: 'inglês', es: 'espanhol', fr: 'francês' };
  const COM_MENSAGEM = ['aguarda_pagamento', 'recusada', 'confirmada', 'pronta'];
  const FECHADOS = ['levantada', 'recusada', 'cancelada'];
  const CHAVE = 'primesushi-admin';
  const $ = (id) => document.getElementById(id);

  // Sessão do utilizador: token guardado neste navegador (30 dias)
  let token = '';
  let obrigaMudar = false;
  try { sessionStorage.removeItem(CHAVE); token = localStorage.getItem(CHAVE) || ''; } catch { /* sem armazenamento */ }
  function guardarToken(t) { token = t || ''; try { if (token) localStorage.setItem(CHAVE, token); else localStorage.removeItem(CHAVE); } catch { /* */ } }
  let conhecidas = null;
  const tituloOriginal = document.title;
  const horasCache = {};
  const aCancelar = new Set();

  function el(tag, props = {}, ...filhos) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const f of filhos) if (f != null && f !== false) n.append(f);
    return n;
  }

  async function api(url, opcoes = {}) {
    const resp = await fetch(url, { ...opcoes, headers: { 'Content-Type': 'application/json', 'x-admin-token': token } });
    const corpo = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const e = new Error(corpo.erro || 'Erro'); e.status = resp.status;
      if (resp.status === 403 && corpo.mudarPalavraPasse) mostrarMudar(true);
      throw e;
    }
    return corpo;
  }

  function aviso(msg) { $('aviso').textContent = msg || ''; $('aviso').hidden = !msg; }

  function mostrarPainel(sim) {
    $('entrar').hidden = sim;
    $('mudar').hidden = true;
    $('painel').hidden = !sim;
    $('sair').hidden = !sim;
    $('abrir-mudar').hidden = !sim;
  }

  // Mudar a palavra-passe: obrigatório no primeiro acesso, opcional depois (botão "Palavra-passe")
  function mostrarMudar(obrigatorio) {
    obrigaMudar = obrigatorio;
    $('entrar').hidden = true;
    $('painel').hidden = true;
    $('mudar').hidden = false;
    $('sair').hidden = false;
    $('abrir-mudar').hidden = true;
    $('mudar-nota').hidden = !obrigatorio;
    $('cancelar-mudar').hidden = obrigatorio;
    $('mudar').reset();
    $('erro-mudar').hidden = true;
    $('mudar-atual').focus();
  }

  async function horasDe(data) {
    if (!horasCache[data]) horasCache[data] = (await api(`api/admin/horas?data=${data}`)).horas;
    return horasCache[data];
  }

  // ---------- Pedidos: três secções, cada uma com a sua ordenação (guardada no navegador) ----------
  const CHAVE_ORDEM = 'primesushi-admin-ordem';
  const ORDENS = { entrega: 'Data e hora de entrega', recente: 'Mais recente primeiro', antigo: 'Mais antigo primeiro' };
  let ordemSeccoes = {};
  try { ordemSeccoes = JSON.parse(localStorage.getItem(CHAVE_ORDEM)) || {}; } catch { /* sem armazenamento */ }
  const quandoEntrega = (e) => e.dataLevantamento + e.horaLevantamento;
  const ORDENAR = {
    entrega: (a, b) => quandoEntrega(a).localeCompare(quandoEntrega(b)),
    recente: (a, b) => String(b.criadaEm).localeCompare(String(a.criadaEm)),
    antigo: (a, b) => String(a.criadaEm).localeCompare(String(b.criadaEm)),
  };
  for (const sec of document.querySelectorAll('.seccao-pedidos')) {
    const sel = sec.querySelector('[data-ordem]');
    const nome = sec.dataset.seccao;
    sel.replaceChildren(...Object.entries(ORDENS).map(([v, t]) => el('option', { value: v, selected: (ordemSeccoes[nome] || 'entrega') === v }, t)));
    sel.addEventListener('change', () => {
      ordemSeccoes[nome] = sel.value;
      try { localStorage.setItem(CHAVE_ORDEM, JSON.stringify(ordemSeccoes)); } catch { /* */ }
      sel.blur();
      carregar();
    });
  }
  const aTratar = (e) => e.estado === 'pendente' || e.estado === 'pagamento_enviado' || porEnviar(e) || e.prazoUltrapassado;

  let aDesenhar = false;
  async function carregar() {
    // Não redesenha enquanto alguém está a escrever num campo de um cartão
    const ativo = document.activeElement;
    if (ativo && ativo.closest && ativo.closest('[data-cartoes]') && ['INPUT', 'SELECT', 'TEXTAREA'].includes(ativo.tagName)) return;
    if (aDesenhar) return;
    aDesenhar = true;
    try {
      let dados;
      try {
        dados = await api('api/admin/encomendas');
      } catch (e) {
        if (e.status === 401) { guardarToken(''); mostrarPainel(false); erroEntrar(e.message); }
        return;
      }
      mostrarPainel(true);
      if (!notifVerificadas) { notifVerificadas = true; verNotificacoes(); }

      const pendentes = dados.encomendas.filter((e) => e.estado === 'pendente' || e.estado === 'pagamento_enviado');
      const chaves = new Set(pendentes.map((e) => e.id + e.estado));
      const novas = conhecidas ? pendentes.filter((e) => !conhecidas.has(e.id + e.estado)) : [];
      if (novas.length) { document.title = `(${pendentes.length}) Novo pedido! · ${tituloOriginal}`; apitar(); notificarNoEcra(novas); }
      conhecidas = chaves;

      const hoje = dados.hoje;
      const mostrarFechadas = $('mostrar-fechadas').checked;
      const recente = (e) => e.recusadaPeloCliente && Date.now() - Date.parse(e.atualizadaEm || 0) < 2 * 3600 * 1000;
      const visiveis = dados.encomendas.filter((e) => mostrarFechadas || !FECHADOS.includes(e.estado) || recente(e));
      const grupos = { tratar: [], hoje: [], proximos: [] };
      for (const e of visiveis) {
        if (aTratar(e)) grupos.tratar.push(e);
        else if (e.dataLevantamento > hoje) grupos.proximos.push(e);
        else grupos.hoje.push(e); // hoje, ou dias anteriores ainda por fechar
      }

      const ordem = ['pendente', 'pagamento_enviado', 'aguarda_pagamento', 'confirmada', 'em_preparacao', 'pronta', 'levantada', 'recusada', 'cancelada'];
      const contagem = {};
      for (const e of dados.encomendas) contagem[e.estado] = (contagem[e.estado] || 0) + 1;
      const nPorEnviar = dados.encomendas.filter(porEnviar).length;
      $('resumo').replaceChildren(...ordem.filter((k) => contagem[k]).map((k) => el('span', {}, `${NOMES[k]}: ${contagem[k]}`)),
        nPorEnviar ? el('span', { class: 'resumo-por-enviar' }, `✉ Mensagens por enviar: ${nPorEnviar}`) : null);

      const VAZIO = { tratar: 'Nada para tratar neste momento.', hoje: 'Sem pedidos para hoje.', proximos: 'Sem pedidos para os próximos dias.' };
      for (const sec of document.querySelectorAll('.seccao-pedidos')) {
        const nome = sec.dataset.seccao;
        const lista = grupos[nome].slice().sort(ORDENAR[ordemSeccoes[nome]] || ORDENAR.entrega);
        const cartoes = await Promise.all(lista.map(cartao));
        sec.querySelector('[data-contagem]').textContent = lista.length ? `(${lista.length})` : '';
        sec.classList.toggle('com-pedidos', lista.length > 0);
        sec.querySelector('[data-cartoes]').replaceChildren(...(cartoes.length ? cartoes : [el('p', { class: 'vazio-lista' }, VAZIO[nome])]));
      }
      $('atualizado').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`;
    } finally { aDesenhar = false; }
  }

  const porEnviar = (e) => COM_MENSAGEM.includes(e.estado) && e.mensagem && ((e.mensagens || []).slice(-1)[0] || {}).estado !== 'enviada';

  async function cartao(e) {
    const dia = e.dataLevantamento.split('-').reverse().slice(0, 2).join('/');
    const corpo = [
      el('header', {},
        el('span', { class: 'hora' }, e.horaLevantamento, el('small', { class: 'dia' }, ` ${dia}`)),
        el('span', { class: `etapa ${e.estado}` }, e.recusadaPeloCliente ? 'Cliente recusou' : NOMES[e.estado])),
      porEnviar(e) ? el('div', { class: 'selo-por-enviar' }, '✉ Mensagem por enviar ao cliente') : null,
      e.prazoUltrapassado ? el('div', { class: 'selo-prazo' }, `⏰ O prazo de pagamento terminou às ${new Date(e.prazoPagamentoAte).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}: ligue ao cliente ou cancele para libertar a hora`) : null,
      e.horaPedida && e.horaPedida !== e.horaLevantamento ? el('div', { class: 'hora-pedida' }, `Pediu as ${e.horaPedida}`) : null,
      el('div', {}, el('strong', {}, `N.º ${e.numero}`), ` · ${e.nome} · `,
        e.telefone ? el('a', { href: `tel:${e.telefone.replace(/\s/g, '')}` }, e.telefone) : el('a', { href: `mailto:${e.email}` }, e.email),
        el('span', { class: 'nota' }, ` (${CANAL[e.contacto] || 'WhatsApp'}${e.idioma && e.idioma !== 'pt' ? ` · ${IDIOMA_NOME[e.idioma] || e.idioma}` : ''})`)),
      el('ul', {}, ...e.itens.map((i) => el('li', {}, `${i.quantidade} × ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`))),
      e.observacoes ? el('p', { class: 'obs' }, `Obs.: ${e.observacoes}`) : null,
      el('div', {}, 'Total: ', el('strong', {}, euro.format(e.total)), e.taxaEmbalagem ? ` (inclui embalagem ${euro.format(e.taxaEmbalagem)})` : ''),
    ];

    if (e.estado === 'pendente') corpo.push(await blocoAceitar(e));
    if (e.estado === 'pagamento_enviado') {
      let horas = [];
      try { horas = await horasDe(e.dataLevantamento); } catch { /* */ }
      if (!horas.includes(e.horaLevantamento)) horas = [e.horaLevantamento, ...horas];
      const selHora = el('select', {}, ...horas.map((h) => el('option', { value: h, selected: h === e.horaLevantamento }, h)));
      corpo.push(el('div', { class: 'bloco' },
        el('div', {}, 'Comprovativo: ', el('strong', {}, e.comprovativo ? e.comprovativo.nomeFicheiro : '—')),
        el('label', {}, 'Hora de entrega a confirmar', selHora),
        el('div', { class: 'botoes' },
          el('button', { type: 'button', onclick: () => verComprovativo(e) }, 'Ver comprovativo'),
          el('button', { type: 'button', class: 'principal', onclick: () => acao(e.id, 'confirmar-pagamento', { hora: selHora.value }) }, 'Confirmar pagamento e hora'),
          el('button', { type: 'button', class: 'perigo', onclick: () => acao(e.id, 'rejeitar-comprovativo') }, 'Pedir novo comprovativo'))));
    }
    if (COM_MENSAGEM.includes(e.estado) && e.mensagem) corpo.push(blocoMensagem(e));

    const botoes = [];
    if (SEGUINTE[e.estado]) botoes.push(el('button', { type: 'button', class: 'principal', onclick: () => acao(e.id, 'estado', { estado: SEGUINTE[e.estado][0] }) }, SEGUINTE[e.estado][1]));
    if (['aguarda_pagamento', 'pagamento_enviado', 'confirmada', 'em_preparacao', 'pronta'].includes(e.estado)) {
      const confirmar = aCancelar.has(e.id);
      botoes.push(el('button', {
        type: 'button', class: 'perigo',
        onclick: () => {
          if (!confirmar) { aCancelar.add(e.id); carregar(); return; }
          aCancelar.delete(e.id); acao(e.id, 'estado', { estado: 'cancelada' });
        },
      }, confirmar ? 'Confirmar cancelamento' : 'Cancelar'));
    }
    if (botoes.length) corpo.push(el('div', { class: 'botoes' }, ...botoes));
    if (e.mensagens && e.mensagens.length) {
      const ESTADO_MSG = { por_enviar: 'por enviar', enviada: 'enviada', simulado: 'por enviar', a_enviar: 'por enviar', enviado: 'enviada', erro: 'por enviar' };
      corpo.push(el('details', { class: 'historico' }, el('summary', {}, `Mensagens ao cliente (${e.mensagens.length})`),
        el('ul', {}, ...e.mensagens.map((m) => el('li', {}, `${new Date(m.em).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })} [${CANAL[m.canal] || m.canal} · ${ESTADO_MSG[m.estado] || m.estado}] ${m.texto}`)))));
    }
    if (e.historico && e.historico.length) {
      corpo.push(el('details', { class: 'historico' }, el('summary', {}, 'Histórico'),
        el('ul', {}, ...e.historico.map((h) => el('li', {}, `${new Date(h.em).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}: ${h.texto}`)))));
    }
    return el('article', { class: `encomenda ${e.estado}` }, ...corpo);
  }

  async function blocoAceitar(e) {
    let horas = [];
    try { horas = await horasDe(e.dataLevantamento); } catch { /* */ }
    if (!horas.includes(e.horaPedida)) horas = [e.horaPedida, ...horas];
    const sel = el('select', {}, ...horas.map((h) => el('option', { value: h, selected: h === e.horaPedida }, h === e.horaPedida ? `${h} (pedida)` : h)));
    const msg = el('input', { type: 'text', maxlength: '300', placeholder: 'Opcional, ex.: "Às 20:00 estamos cheios"' });
    const motivo = el('input', { type: 'text', maxlength: '300', placeholder: 'Opcional, ex.: "Esgotámos o salmão"' });
    return el('div', { class: 'bloco' },
      el('label', {}, 'Hora de levantamento a confirmar', sel),
      el('label', {}, 'Nota para o cliente', msg),
      el('div', { class: 'botoes' },
        el('button', { type: 'button', class: 'principal', onclick: () => acao(e.id, 'aceitar', { hora: sel.value, mensagem: msg.value }) }, 'Aceitar e confirmar hora')),
      el('details', {}, el('summary', { class: 'nota' }, 'Recusar pedido'),
        el('label', {}, 'Motivo', motivo),
        el('div', { class: 'botoes' }, el('button', { type: 'button', class: 'perigo', onclick: () => acao(e.id, 'recusar', { motivo: motivo.value }) }, 'Recusar'))));
  }

  // Envio manual: mostra a mensagem e o botão do canal que o cliente escolheu
  function blocoMensagem(e) {
    const canal = e.contacto === 'email' ? 'email' : 'WhatsApp';
    const ultima = (e.mensagens || []).slice(-1)[0];
    const enviada = ultima && ultima.estado === 'enviada';
    const marcar = (sim) => api(`api/admin/encomendas/${e.id}/mensagem-enviada`, { method: 'POST', body: JSON.stringify({ enviada: sim }) }).then(() => carregar(), (err) => aviso(err.message));
    const copiar = el('button', { type: 'button', title: 'Copiar o texto da mensagem' }, 'Copiar');
    copiar.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(e.mensagem.texto); copiar.textContent = 'Copiada!'; } catch { copiar.textContent = 'Erro'; }
    });
    // Só o canal que o cliente escolheu
    const escolhido = e.contacto === 'email' ? 'email' : 'whatsapp';
    const ROTULO = { whatsapp: 'WhatsApp', email: 'Email' };
    const href = e.mensagem[escolhido];
    const enviar = href ? el('a', Object.assign({ href, class: 'whatsapp', title: e.mensagem.texto }, escolhido === 'whatsapp' ? { target: '_blank', rel: 'noopener' } : {}), ROTULO[escolhido]) : null;
    // Ao abrir o WhatsApp ou o email, regista que a mensagem foi enviada (sem impedir a abertura)
    if (enviar && !enviada) enviar.addEventListener('click', () => { setTimeout(() => marcar(true), 300); });
    const extra = typeof window.abrirPedidoCliente === 'function'
      ? el('button', { type: 'button', onclick: () => window.abrirPedidoCliente(e.token) }, 'Ver como o cliente (demo)') : null;
    const hora = (iso) => new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
    const estadoEnvio = enviada
      ? el('div', { class: 'envio ok' }, `✓ Mensagem enviada por ${canal} às ${hora(ultima.enviadaEm)}.`, ' ', el('button', { type: 'button', class: 'ligacao', onclick: () => marcar(false) }, 'Desfazer'))
      : el('div', { class: 'envio por-enviar' }, `Enviar mensagem ao cliente (${canal}):`);
    return el('div', { class: 'bloco' + (enviada ? '' : ' a-enviar') },
      estadoEnvio,
      el('div', { class: 'botoes' }, enviar, copiar,
        enviada ? null : el('button', { type: 'button', onclick: () => marcar(true) }, 'Já enviei'), extra));
  }

  async function acao(id, tipo, corpo = {}) {
    aviso('');
    try {
      await api(`api/admin/encomendas/${id}/${tipo}`, { method: 'POST', body: JSON.stringify(corpo) });
    } catch (e) { aviso(e.message); }
    if (document.activeElement) document.activeElement.blur();
    carregar();
  }

  async function verComprovativo(e) {
    const caixa = $('dlg-conteudo');
    caixa.replaceChildren(el('p', {}, 'A carregar…'));
    $('dlg-comprovativo').showModal();
    try {
      const c = await api(`api/admin/encomendas/${e.id}/comprovativo`);
      const bytes = Uint8Array.from(atob(c.base64), (ch) => ch.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: c.tipo }));
      caixa.replaceChildren(
        el('p', {}, `Encomenda ${e.numero} · ${euro.format(e.total)} · ${c.nomeFicheiro}`),
        c.tipo === 'application/pdf' ? el('iframe', { src: url, title: 'Comprovativo em PDF' }) : el('img', { src: url, alt: 'Comprovativo de pagamento' }),
        el('a', { href: url, target: '_blank', rel: 'noopener', class: 'nota' }, 'Abrir numa janela nova'));
    } catch (err) { caixa.replaceChildren(el('p', {}, err.message)); }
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

  // ---------- Notificações ----------
  // Push (chegam mesmo com o backoffice fechado) quando o navegador e o servidor o permitem;
  // com o backoffice aberto, também avisa por notificação do sistema quando chega algo novo.
  const DEMO = typeof window.abrirPedidoCliente === 'function';
  const temPush = !DEMO && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iosSemAtalho = /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
  let subscricaoPush = null;
  let notifVerificadas = false;

  function base64ParaBytes(b64) {
    const s = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  }
  function estadoNotificacoes(texto, ativo, possivel = true) {
    $('notif-estado').textContent = texto;
    $('notif-interruptor').checked = ativo;
    $('notif-interruptor').disabled = !possivel;
    $('notif-testar').disabled = !ativo;
  }
  async function verNotificacoes() {
    if (!('Notification' in window)) {
      return estadoNotificacoes(iosSemAtalho
        ? 'No iPhone/iPad, para receber notificações adicione o backoffice ao ecrã principal (Partilhar → Adicionar ao ecrã principal) e abra-o a partir daí.'
        : 'Este navegador não suporta notificações.', false, false);
    }
    if (Notification.permission === 'denied') return estadoNotificacoes('As notificações estão bloqueadas neste navegador. Autorize-as nas definições do site e volte a esta página.', false, false);
    if (temPush) {
      try {
        const reg = await navigator.serviceWorker.register('sw.js');
        subscricaoPush = await reg.pushManager.getSubscription();
        if (subscricaoPush && Notification.permission === 'granted') {
          await api('api/admin/notificacoes', { method: 'POST', body: JSON.stringify(subscricaoPush) });
          return estadoNotificacoes('Ativas neste dispositivo, mesmo com o backoffice fechado.', true);
        }
      } catch { /* continua sem push */ }
    }
    if (Notification.permission === 'granted' && !temPush) return estadoNotificacoes(localStorage.getItem('primesushi-notif-local') === '0' ? 'Desativadas neste dispositivo.' : 'Ativas enquanto o backoffice estiver aberto.', localStorage.getItem('primesushi-notif-local') !== '0');
    estadoNotificacoes('Desativadas neste dispositivo.', false);
  }
  async function ativarNotificacoes() {
    try {
      try { localStorage.removeItem('primesushi-notif-local'); } catch { /* */ }
      const permissao = await Notification.requestPermission();
      if (permissao !== 'granted') return verNotificacoes();
      if (temPush) {
        const reg = await navigator.serviceWorker.register('sw.js');
        await navigator.serviceWorker.ready;
        const { chave } = await api('api/admin/notificacoes/chave');
        subscricaoPush = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(chave) });
        await api('api/admin/notificacoes', { method: 'POST', body: JSON.stringify(subscricaoPush) });
      }
      await verNotificacoes();
    } catch (e) { estadoNotificacoes(`Não foi possível ativar as notificações: ${e.message}`, false); }
  }
  async function desativarNotificacoes() {
    if (subscricaoPush) {
      try { await api('api/admin/notificacoes/remover', { method: 'POST', body: JSON.stringify({ endpoint: subscricaoPush.endpoint }) }); } catch { /* */ }
      try { await subscricaoPush.unsubscribe(); } catch { /* */ }
      subscricaoPush = null;
    }
    try { localStorage.setItem('primesushi-notif-local', '0'); } catch { /* */ }
    estadoNotificacoes('Desativadas neste dispositivo.', false);
  }
  function notificarNoEcra(novas) {
    // Se há push, o aviso já chega pelo service worker
    if (subscricaoPush || !('Notification' in window) || Notification.permission !== 'granted' || !document.hidden || localStorage.getItem('primesushi-notif-local') === '0') return;
    for (const e of novas.slice(0, 3)) {
      const titulo = e.estado === 'pendente' ? `Novo pedido n.º ${e.numero}` : `Comprovativo recebido · n.º ${e.numero}`;
      try {
        const n = new Notification(titulo, { body: `${e.nome} · ${e.horaLevantamento}`, tag: e.id + e.estado, icon: 'marca/icone-192.png' });
        n.onclick = () => { window.focus(); n.close(); };
      } catch { /* alguns navegadores só permitem notificações pelo service worker */ }
    }
  }
  $('notif-interruptor').addEventListener('change', () => { if ($('notif-interruptor').checked) ativarNotificacoes(); else desativarNotificacoes(); });
  $('notif-testar').addEventListener('click', async () => {
    const b = $('notif-testar');
    try {
      if (subscricaoPush) await api('api/admin/notificacoes/teste', { method: 'POST', body: '{}' });
      else new Notification('Prime Sushi · teste', { body: 'As notificações estão a funcionar neste dispositivo.', icon: 'marca/icone-192.png' });
      b.textContent = 'Teste enviado';
    } catch (e) { b.textContent = 'Não foi possível enviar'; $('notif-estado').textContent = e.message; }
    setTimeout(() => { b.textContent = 'Enviar teste'; }, 3000);
  });

  function erroEntrar(msg) { $('erro-entrar').textContent = msg; $('erro-entrar').hidden = !msg; }

  $('entrar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erroEntrar('');
    try {
      const r = await api('api/admin/entrar', { method: 'POST', body: JSON.stringify({ utilizador: $('utilizador').value, palavraPasse: $('palavra-passe').value }) });
      guardarToken(r.token);
      $('palavra-passe').value = '';
      $('mudar-utilizador').value = r.utilizador;
      if (r.mudarPalavraPasse) mostrarMudar(true); else carregar();
    } catch (e) { erroEntrar(e.message); }
  });
  $('mudar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = (m) => { $('erro-mudar').textContent = m; $('erro-mudar').hidden = !m; };
    if ($('mudar-nova').value !== $('mudar-repetir').value) return erro('As duas novas palavras-passe não são iguais.');
    try {
      await api('api/admin/palavra-passe', { method: 'POST', body: JSON.stringify({ atual: $('mudar-atual').value, nova: $('mudar-nova').value }) });
      obrigaMudar = false;
      $('mudar').reset();
      carregar();
    } catch (e) { if (e.status === 401) { guardarToken(''); mostrarPainel(false); erroEntrar(e.message); } else erro(e.message); }
  });
  $('abrir-mudar').addEventListener('click', () => mostrarMudar(false));
  $('cancelar-mudar').addEventListener('click', () => mostrarPainel(true));
  $('sair').addEventListener('click', async () => {
    try { await api('api/admin/sair', { method: 'POST', body: '{}' }); } catch { /* */ }
    guardarToken(''); conhecidas = null; obrigaMudar = false; mostrarPainel(false);
  });
  $('mostrar-fechadas').addEventListener('change', carregar);
  $('dlg-fechar').addEventListener('click', () => $('dlg-comprovativo').close());
  window.addEventListener('focus', () => { document.title = tituloOriginal; });
  window.recarregarBackoffice = () => { carregar(); if (!$('sep-definicoes').hidden) carregarGrelha(); };

  // ---------- Horários: bloquear blocos de 15 minutos ----------
  let grelhaAtual = null;
  const hojeLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const somarDia = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

  async function carregarGrelha() {
    if (!$('grelha-data').value) $('grelha-data').value = hojeLocal();
    $('grelha-erro').hidden = true;
    try { desenharGrelha(await api(`api/admin/grelha?data=${$('grelha-data').value}`)); }
    catch (e) { $('grelha-erro').textContent = e.message; $('grelha-erro').hidden = false; }
  }

  async function bloquear(horas, sim) {
    try {
      desenharGrelha(await api('api/admin/bloqueios', { method: 'POST', body: JSON.stringify({ data: $('grelha-data').value, horas, bloquear: sim }) }));
    } catch (e) { $('grelha-erro').textContent = e.message; $('grelha-erro').hidden = false; }
  }

  function desenharGrelha(g) {
    grelhaAtual = g;
    if (g.ferias) { $('grelha').replaceChildren(el('p', { class: 'vazio-lista' }, `Dia de férias (${fmtData(g.ferias.inicio)} a ${fmtData(g.ferias.fim)}${g.ferias.motivo ? `: ${g.ferias.motivo}` : ''}). Não se aceitam pedidos.`)); return; }
    if (!g.horas.length) { $('grelha').replaceChildren(el('p', { class: 'vazio-lista' }, 'O restaurante está fechado neste dia (sem take away).')); return; }
    // Separa em períodos (almoço, jantar) quando há um intervalo entre horas
    const periodos = [];
    let anterior = null;
    for (const h of g.horas) {
      const [hh, mm] = h.hora.split(':').map(Number);
      const m = hh * 60 + mm;
      if (anterior === null || m - anterior > 15) periodos.push([]);
      periodos[periodos.length - 1].push(h);
      anterior = m;
    }
    $('grelha').replaceChildren(...periodos.map((p) => {
      const futuras = p.filter((h) => !h.passada).map((h) => h.hora);
      return el('section', { class: 'periodo' },
        el('h3', {}, `${p[0].hora} – ${p[p.length - 1].hora}`,
          futuras.length ? el('button', { type: 'button', class: 'botao-secundario', onclick: () => bloquear(futuras, true) }, 'Bloquear período') : null,
          futuras.length ? el('button', { type: 'button', class: 'botao-secundario', onclick: () => bloquear(futuras, false) }, 'Desbloquear período') : null),
        el('div', { class: 'horas' }, ...p.map((h) => {
          const cheia = !h.bloqueada && h.pedidos >= g.lotacao;
          const classe = ['bloco-hora', h.bloqueada ? 'bloqueada' : '', cheia ? 'cheia' : '', h.passada ? 'passada' : ''].join(' ').trim();
          const info = h.bloqueada ? 'Bloqueada' : cheia ? 'Lotada' : `${h.pedidos}/${g.lotacao} pedidos`;
          return el('button', {
            type: 'button', class: classe, disabled: h.passada, 'aria-pressed': String(h.bloqueada),
            'aria-label': `${h.hora}, ${info}. ${h.bloqueada ? 'Desbloquear' : 'Bloquear'}`,
            onclick: () => bloquear([h.hora], !h.bloqueada),
          }, el('strong', {}, h.hora), el('small', {}, info));
        })));
    }));
  }

  // ---------- Horário de funcionamento e férias ----------
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];
  let horarioEdit = null;
  const fmtData = (d) => d.split('-').reverse().join('/');

  async function carregarDefinicoes() {
    try { desenharDefinicoes(await api('api/admin/definicoes')); }
    catch (e) { $('ferias-erro').textContent = e.message; $('ferias-erro').hidden = false; }
  }

  function desenharDefinicoes(d) {
    horarioEdit = {};
    for (let i = 0; i < 7; i++) horarioEdit[i] = (d.horario[i] || []).map((p) => p.slice());
    desenharHorario();
    desenharFerias(d.ferias);
    if (document.activeElement !== $('mbway')) $('mbway').value = d.mbway || '';
    definicoesAtuais = d;
    desenharMensagens();
  }

  // ---------- Pagamento (MB WAY) e textos das mensagens ----------
  let definicoesAtuais = null;
  const NOMES_MENSAGENS = {
    aceite: 'Pedido aceite (hora confirmada)',
    aceite_ajustada: 'Pedido aceite com outra hora',
    comprovativo_rejeitado: 'Pedir novo comprovativo',
    recusada: 'Pedido recusado',
    confirmada: 'Pagamento recebido e hora confirmada',
    pronta: 'Pedido pronto para levantar',
  };
  function desenharMensagens() {
    const d = definicoesAtuais;
    if (!d) return;
    const idioma = $('mensagens-idioma').value;
    $('campos-mensagens').replaceChildren(...d.tiposMensagem.map((t) => {
      const area = el('textarea', { name: t, rows: '3', maxlength: '1000' });
      area.value = d.mensagens[idioma][t];
      const repor = el('button', { type: 'button', class: 'ligacao' }, 'Repor texto predefinido');
      repor.addEventListener('click', () => { area.value = d.mensagensPredefinidas[idioma][t]; });
      const proprio = d.mensagens[idioma][t] !== d.mensagensPredefinidas[idioma][t];
      return el('label', { class: 'campo-mensagem' },
        el('span', {}, NOMES_MENSAGENS[t] || t, proprio ? el('small', { class: 'etiqueta-agora' }, ' · alterado') : null), area, repor);
    }));
  }
  $('mensagens-idioma').addEventListener('change', desenharMensagens);
  $('form-mensagens').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('mensagens-erro').hidden = true; $('mensagens-ok').hidden = true;
    const textos = {};
    for (const a of $('campos-mensagens').querySelectorAll('textarea')) textos[a.name] = a.value;
    try {
      desenharDefinicoes(await api('api/admin/mensagens', { method: 'POST', body: JSON.stringify({ idioma: $('mensagens-idioma').value, textos }) }));
      $('mensagens-ok').hidden = false;
      carregar();
    } catch (e) { $('mensagens-erro').textContent = e.message; $('mensagens-erro').hidden = false; }
  });
  $('form-mbway').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('mbway-erro').hidden = true; $('mbway-ok').hidden = true;
    try {
      const d = await api('api/admin/mbway', { method: 'POST', body: JSON.stringify({ mbway: $('mbway').value }) });
      $('mbway').blur();
      desenharDefinicoes(d);
      $('mbway-ok').hidden = false;
      carregar();
    } catch (e) { $('mbway-erro').textContent = e.message; $('mbway-erro').hidden = false; }
  });

  function desenharHorario() {
    $('tabela-horario').replaceChildren(...ORDEM_DIAS.map((i) => {
      const periodos = horarioEdit[i];
      const filhos = periodos.map((p, k) => el('span', { class: 'periodo-edit' },
        el('input', { type: 'time', step: '900', value: p[0], 'aria-label': `${DIAS[i]}, início do período ${k + 1}`, onchange: (ev) => { p[0] = ev.target.value; } }),
        '–',
        el('input', { type: 'time', step: '900', value: p[1], 'aria-label': `${DIAS[i]}, fim do período ${k + 1}`, onchange: (ev) => { p[1] = ev.target.value; } }),
        el('button', { type: 'button', 'aria-label': `Remover período ${k + 1} de ${DIAS[i]}`, title: 'Remover', onclick: () => { periodos.splice(k, 1); desenharHorario(); } }, '×')));
      if (!periodos.length) filhos.push(el('span', { class: 'fechado' }, 'Fechado'));
      if (periodos.length < 3) filhos.push(el('button', { type: 'button', onclick: () => { periodos.push(periodos.length ? ['19:00', '22:30'] : ['12:00', '22:45']); desenharHorario(); } }, '+ Período'));
      return el('div', { class: 'dia-horario' }, el('strong', {}, DIAS[i]), el('div', { class: 'periodos' }, ...filhos));
    }));
  }

  function desenharFerias(lista) {
    const hoje = hojeLocal();
    $('lista-ferias').replaceChildren(...(lista.length ? lista.map((f) => {
      const ini = el('input', { type: 'date', value: f.inicio, required: true });
      const fim = el('input', { type: 'date', value: f.fim, required: true });
      const motivo = el('input', { type: 'text', value: f.motivo || '', maxlength: '120' });
      const decorrer = f.inicio <= hoje && hoje <= f.fim;
      return el('div', { class: 'linha-ferias' + (decorrer ? ' atual' : '') },
        el('label', {}, 'De ', ini), el('label', {}, 'Até ', fim), el('label', { class: 'largo' }, 'Motivo ', motivo),
        decorrer ? el('span', { class: 'etiqueta-agora' }, 'A decorrer') : null,
        el('button', { type: 'button', class: 'principal', onclick: () => guardarFerias({ id: f.id, inicio: ini.value, fim: fim.value, motivo: motivo.value }) }, 'Guardar'),
        el('button', { type: 'button', onclick: () => apagarFerias(f.id) }, 'Apagar'));
    }) : [el('p', { class: 'nota' }, 'Não há férias marcadas.')]));
  }

  async function guardarFerias(dados) {
    $('ferias-erro').hidden = true;
    try {
      const d = await api('api/admin/ferias', { method: 'POST', body: JSON.stringify(dados) });
      desenharFerias(d.ferias);
      if (!dados.id) $('form-ferias').reset();
      carregarGrelha();
    } catch (e) { $('ferias-erro').textContent = e.message; $('ferias-erro').hidden = false; }
  }
  async function apagarFerias(id) {
    try { desenharFerias((await api(`api/admin/ferias/${id}`, { method: 'DELETE' })).ferias); carregarGrelha(); }
    catch (e) { $('ferias-erro').textContent = e.message; $('ferias-erro').hidden = false; }
  }

  $('form-ferias').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    guardarFerias({ inicio: f.get('inicio'), fim: f.get('fim'), motivo: f.get('motivo') });
  });
  $('form-horario').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('horario-erro').hidden = true; $('horario-ok').hidden = true;
    try {
      desenharDefinicoes(await api('api/admin/horario', { method: 'POST', body: JSON.stringify({ horario: horarioEdit }) }));
      $('horario-ok').hidden = false;
      Object.keys(horasCache).forEach((k) => delete horasCache[k]);
      carregarGrelha();
    } catch (e) { $('horario-erro').textContent = e.message; $('horario-erro').hidden = false; }
  });

  function mostrarSeparador(nome) {
    for (const b of document.querySelectorAll('.separador')) {
      const ativo = b.dataset.sep === nome;
      b.classList.toggle('ativo', ativo);
      b.setAttribute('aria-pressed', String(ativo));
    }
    $('sep-pedidos').hidden = nome !== 'pedidos';
    $('sep-definicoes').hidden = nome !== 'definicoes';
    $('sep-historico').hidden = nome !== 'historico';
    if (nome === 'definicoes') { carregarDefinicoes(); carregarGrelha(); verNotificacoes(); } else if (nome === 'historico') carregarHistorico(); else carregar();
  }
  // ---------- Histórico ----------
  let historicoAtual = [];
  const dataPt = (d) => d.split('-').reverse().join('/');
  const quando = (iso) => new Date(iso).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  function textoItens(e) { return e.itens.map((i) => `${i.quantidade} × ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`).join(', '); }

  async function carregarHistorico() {
    if (!$('hist-de').value && !$('hist-ate').value) { $('hist-de').value = somarDia(hojeLocal(), -30); $('hist-ate').value = hojeLocal(); }
    const params = new URLSearchParams({ de: $('hist-de').value, ate: $('hist-ate').value, estado: $('hist-estado').value, q: $('hist-q').value.trim() });
    $('hist-erro').hidden = true;
    let dados;
    try { dados = await api(`api/admin/historico?${params}`); } catch (e) { $('hist-erro').textContent = e.message; $('hist-erro').hidden = false; return; }
    historicoAtual = dados.encomendas;
    const r = dados.resumo;
    $('hist-resumo').replaceChildren(
      el('span', {}, `Pedidos: ${r.total}`), el('span', {}, `Levantados: ${r.levantadas}`),
      el('span', {}, `Faturado (levantados): ${euro.format(r.faturado)}`), el('span', {}, `Recusados/cancelados: ${r.canceladas}`));
    const linhas = [];
    for (const e of historicoAtual) {
      const detalhe = el('tr', { class: 'detalhe', hidden: true }, el('td', { colspan: '6' },
        el('div', { class: 'detalhe-pedido' },
          el('div', {},
            el('p', {}, el('strong', {}, 'Contacto: '), e.telefone || e.email, ` (${CANAL[e.contacto] || 'WhatsApp'})`),
            e.horaPedida && e.horaPedida !== e.horaLevantamento ? el('p', {}, el('strong', {}, 'Hora pedida: '), e.horaPedida) : null,
            el('p', {}, el('strong', {}, 'Feito em: '), quando(e.criadaEm)),
            el('ul', {}, ...e.itens.map((i) => el('li', {}, `${i.quantidade} × ${i.nome}${i.opcao ? ` (${i.opcao})` : ''} · ${euro.format(i.precoUnitario * i.quantidade)}`))),
            e.observacoes ? el('p', { class: 'obs' }, `Obs.: ${e.observacoes}`) : null,
            e.mensagemRestaurante ? el('p', {}, el('strong', {}, 'Nota do restaurante: '), e.mensagemRestaurante) : null,
            e.comprovativo ? el('button', { type: 'button', class: 'botao-secundario', onclick: () => verComprovativo(e) }, 'Ver comprovativo') : null),
          el('div', {}, el('strong', {}, 'Histórico'),
            el('ol', { class: 'linha-tempo' }, ...(e.historico || []).map((h) => el('li', {}, el('small', {}, quando(h.em)), ' ', h.texto)))))));
      const linha = el('tr', { class: 'linha', tabindex: '0',
        onclick: () => { detalhe.hidden = !detalhe.hidden; linha.classList.toggle('aberta', !detalhe.hidden); },
        onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); linha.click(); } } },
        el('td', {}, `${dataPt(e.dataLevantamento)} ${e.horaLevantamento}`),
        el('td', {}, e.numero),
        el('td', {}, e.nome),
        el('td', { class: 'itens' }, textoItens(e)),
        el('td', { class: 'num' }, euro.format(e.total)),
        el('td', {}, el('span', { class: `etapa ${e.estado}` }, e.recusadaPeloCliente ? 'Cliente recusou' : NOMES[e.estado])));
      linhas.push(linha, detalhe);
    }
    $('hist-linhas').replaceChildren(...(linhas.length ? linhas : [el('tr', {}, el('td', { colspan: '6', class: 'vazio-lista' }, 'Sem pedidos para estes filtros.'))]));
  }

  function exportarCsv() {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const cab = ['Data', 'Hora', 'N.º', 'Nome', 'Telefone', 'Email', 'Canal', 'Pedido', 'Total', 'Estado', 'Feito em'];
    const linhas = historicoAtual.map((e) => [dataPt(e.dataLevantamento), e.horaLevantamento, e.numero, e.nome, e.telefone, e.email, CANAL[e.contacto] || '', textoItens(e), String(e.total).replace('.', ','), e.recusadaPeloCliente ? 'Cliente recusou' : NOMES[e.estado], quando(e.criadaEm)]);
    const csv = '\ufeff' + [cab, ...linhas].map((l) => l.map(esc).join(';')).join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `pedidos-${$('hist-de').value || 'inicio'}-a-${$('hist-ate').value || 'hoje'}.csv` });
    document.body.append(a); a.click(); a.remove();
  }
  $('form-historico').addEventListener('submit', (ev) => { ev.preventDefault(); carregarHistorico(); });
  for (const id of ['hist-de', 'hist-ate', 'hist-estado']) $(id).addEventListener('change', carregarHistorico);
  $('hist-csv').addEventListener('click', exportarCsv);

  for (const b of document.querySelectorAll('.separador')) b.addEventListener('click', () => mostrarSeparador(b.dataset.sep));
  $('grelha-data').addEventListener('change', carregarGrelha);
  $('grelha-anterior').addEventListener('click', () => { $('grelha-data').value = somarDia($('grelha-data').value || hojeLocal(), -1); carregarGrelha(); });
  $('grelha-seguinte').addEventListener('click', () => { $('grelha-data').value = somarDia($('grelha-data').value || hojeLocal(), 1); carregarGrelha(); });
  $('grelha-bloquear-tudo').addEventListener('click', () => grelhaAtual && bloquear(grelhaAtual.horas.filter((h) => !h.passada).map((h) => h.hora), true));
  $('grelha-desbloquear-tudo').addEventListener('click', () => grelhaAtual && bloquear(grelhaAtual.horas.filter((h) => !h.passada).map((h) => h.hora), false));

  if (token) {
    api('api/admin/sessao').then((s) => { $('mudar-utilizador').value = s.utilizador; if (s.mudarPalavraPasse) mostrarMudar(true); else carregar(); })
      .catch(() => { guardarToken(''); mostrarPainel(false); });
  }
  setInterval(() => { if (token && !obrigaMudar && $('mudar').hidden) carregar(); }, 15000);
}
