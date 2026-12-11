'use strict';
{
  const { t } = window.I18N;
  const euro = () => I18N.euro();
  const PASSOS = ['p1', 'p2', 'p3', 'p4'];
  let pedidoAtual = null;
  let confirmarCancelar = false;
  // Nomes dos pratos traduzidos (o menu traz as traduções)
  const pratos = new Map();
  fetch('api/menu').then((r) => r.json()).then((m) => {
    I18N.traduzirMenu(m);
    for (const c of m.categorias) for (const p of c.pratos) pratos.set(p.id, p);
    if (pedidoAtual) desenhar(pedidoAtual);
  }).catch(() => {});
  const nomeItem = (i) => `${pratos.has(i.id) ? I18N.prato(pratos.get(i.id)).nome : i.nome}${i.opcao ? ` (${I18N.opcao(i.opcao)})` : ''}`;
  const $ = (id) => document.getElementById(id);

  const tokenAtual = () => {
    const m = location.hash.match(/^#pedido-([A-Za-z0-9-]+)$/);
    if (m) return m[1];
    return new URLSearchParams(location.search).get('t') || '';
  };

  const formatarDia = (d) => { const [, mm, dd] = d.split('-'); return `${dd}/${mm}`; };

  async function pedir(url, opcoes = {}) {
    const r = await fetch(url, { ...opcoes, headers: { 'Content-Type': 'application/json' } });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((corpo.erros || [corpo.erro || t('erroGeral')]).map(I18N.erro).join(' '));
    return corpo;
  }

  function passoDe(estado) {
    return { pendente: 0, aguarda_pagamento: 1, pagamento_enviado: 2, confirmada: 3, em_preparacao: 3, pronta: 4, levantada: 4 }[estado] ?? 0;
  }

  function estadoHtml(p) {
    const caixa = $('ped-estado');
    caixa.className = 'cartao-estado';
    const dia = formatarDia(p.dataLevantamento);
    const linhas = [];
    const hora = (titulo) => {
      const h = document.createElement('p');
      if (p.horaAjustada) { const s = document.createElement('span'); s.className = 'riscado'; s.textContent = p.horaPedida; h.append(s); }
      const b = document.createElement('span'); b.className = 'hora-grande'; b.textContent = `${p.horaLevantamento}`; h.append(b, ` · ${dia}`);
      return [titulo, h];
    };
    const t2 = (txt) => { const e = document.createElement('p'); e.textContent = txt; return e; };
    const h3 = (txt) => { const e = document.createElement('h3'); e.textContent = txt; return e; };
    switch (p.estado) {
      case 'pendente':
        linhas.push(h3(t('aguardaTitulo')), t2(t('aguardaTexto', { dia, hora: p.horaPedida, canal: p.contacto === 'email' ? t('email') : 'WhatsApp' })));
        break;
      case 'aguarda_pagamento':
        linhas.push(...hora(h3(p.horaAjustada ? t('novaHora') : t('horaConfirmada'))));
        if (p.horaAjustada) linhas.push(t2(t('naoFoiPossivel', { hora: p.horaPedida })));
        if (p.comprovativoRejeitado) linhas.push(t2(t('comprovativoRejeitado')));
        break;
      case 'pagamento_enviado':
        linhas.push(...hora(h3(t('comprovativoRecebido'))), t2(t('aVerificar')));
        break;
      case 'confirmada': case 'em_preparacao':
        caixa.classList.add('bom');
        linhas.push(...hora(h3(p.estado === 'confirmada' ? t('confirmada') : t('emPreparacao'))), t2(t('pagamentoConfirmado')));
        break;
      case 'pronta':
        caixa.classList.add('bom');
        linhas.push(...hora(h3(t('pronta'))), t2(t('podeVir')));
        break;
      case 'levantada':
        caixa.classList.add('bom');
        linhas.push(h3(t('levantada')), t2(t('obrigado')));
        break;
      case 'recusada':
        caixa.classList.add('mau');
        linhas.push(h3(t('recusada')), t2(p.motivoRecusa || t('recusadaTexto')));
        break;
      case 'cancelada':
        caixa.classList.add('mau');
        linhas.push(h3(t('cancelada')));
        break;
    }
    if (p.mensagemRestaurante && ['aguarda_pagamento', 'pagamento_enviado'].includes(p.estado)) linhas.push(t2(t('mensagemRestaurante', { texto: p.mensagemRestaurante })));
    caixa.replaceChildren(...linhas);
  }

  function desenhar(p) {
    pedidoAtual = p;
    if (!document.getElementById('vista-pedido') || !document.getElementById('vista-pedido').hidden) document.title = t('tituloPedido');
    $('ped-carregar').hidden = true;
    $('ped').hidden = false;
    $('ped-numero').textContent = p.numero;
    const atual = passoDe(p.estado);
    const terminado = ['recusada', 'cancelada'].includes(p.estado);
    $('ped-passos').replaceChildren(...PASSOS.map((nome, i) => {
      const li = document.createElement('li');
      li.textContent = t(nome);
      if (!terminado && (i < atual || (i === 3 && atual === 4))) li.className = 'feito';
      else if (!terminado && i === atual) li.className = 'atual';
      return li;
    }));
    estadoHtml(p);
    $('ped-pagar').hidden = p.estado !== 'aguarda_pagamento';
    // Só MB WAY: valor e número em destaque
    const instr = $('ped-instrucoes');
    const partes = t(p.pagamento.mbway ? 'pagueMbway' : 'pagueMbwaySem').split(/(\{valor\}|\{mbway\})/);
    instr.replaceChildren(...partes.map((x) => {
      if (x === '{valor}' || x === '{mbway}') { const b = document.createElement('strong'); b.textContent = x === '{valor}' ? euro().format(p.total) : p.pagamento.mbway; return b; }
      return x;
    }));
    $('ped-prazo').textContent = p.pagamento.prazoMinutos ? t('prazo', { min: p.pagamento.prazoMinutos }) : '';
    $('ped-itens').replaceChildren(...p.itens.map((i) => { const li = document.createElement('li'); li.textContent = `${i.quantidade} × ${nomeItem(i)} · ${euro().format(i.precoUnitario * i.quantidade)}`; return li; }));
    $('ped-total').textContent = euro().format(p.total);
    if (!confirmarCancelar) $('ped-cancelar').textContent = t('recusar');
  }

  async function carregar() {
    const token = tokenAtual();
    if (!token) return;
    try {
      desenhar(await pedir(`api/pedido/${encodeURIComponent(token)}`));
      $('ped-erro').hidden = true;
    } catch (e) {
      $('ped-carregar').hidden = true;
      $('ped-erro').textContent = e.message;
      $('ped-erro').hidden = false;
    }
  }

  const lerFicheiro = (f) => new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => falha(new Error(t('erroLer')));
    r.readAsDataURL(f);
  });

  $('ped-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = $('ped-ficheiro').files[0];
    const erro = $('ped-form-erro');
    erro.hidden = true;
    if (!f) { erro.textContent = t('erroFicheiro'); erro.hidden = false; return; }
    if (f.size > 5 * 1024 * 1024) { erro.textContent = t('erroGrande'); erro.hidden = false; return; }
    const botao = $('ped-enviar');
    botao.disabled = true; botao.textContent = t('aEnviar');
    try {
      const base64 = await lerFicheiro(f);
      desenhar(await pedir(`api/pedido/${encodeURIComponent(tokenAtual())}/comprovativo`, { method: 'POST', body: JSON.stringify({ nomeFicheiro: f.name, tipo: f.type || 'application/octet-stream', base64 }) }));
      $('ped-form').reset();
    } catch (e) { erro.textContent = e.message; erro.hidden = false; }
    finally { botao.disabled = false; botao.textContent = t('enviarComprovativo'); }
  });

  $('ped-cancelar').addEventListener('click', async () => {
    const b = $('ped-cancelar');
    if (!confirmarCancelar) { confirmarCancelar = true; b.textContent = t('temCerteza'); return; }
    try { desenhar(await pedir(`api/pedido/${encodeURIComponent(tokenAtual())}/cancelar`, { method: 'POST', body: '{}' })); }
    catch (e) { $('ped-form-erro').textContent = e.message; $('ped-form-erro').hidden = false; }
  });

  fetch('api/info').then((r) => r.json()).then((info) => {
    document.querySelectorAll('#vista-pedido-conteudo [data-info]').forEach((n) => { n.textContent = info[n.dataset.info] || ''; });
    document.querySelectorAll('#vista-pedido-conteudo [data-tel]').forEach((a) => {
      const n = info[a.dataset.tel];
      if (!n) { a.hidden = true; return; }
      a.textContent = n;
      a.href = 'tel:' + n.replace(/[^\d+]/g, '');
    });
  }).catch(() => {});

  window.addEventListener('hashchange', () => { confirmarCancelar = false; $('ped-cancelar').textContent = t('recusar'); carregar(); });
  document.addEventListener('idioma', () => { if (pedidoAtual) desenhar(pedidoAtual); });
  carregar();
  setInterval(() => { if (tokenAtual() && !document.hidden) carregar(); }, 20000);
}
