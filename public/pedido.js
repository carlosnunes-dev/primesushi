'use strict';
{
  const euro = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
  const PASSOS = ['Pedido enviado', 'Aceite pelo restaurante', 'Pagamento confirmado', 'Pronto a levantar'];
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
    if (!r.ok) throw new Error((corpo.erros || [corpo.erro || 'Ocorreu um erro.']).join(' '));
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
    const t = (txt) => { const e = document.createElement('p'); e.textContent = txt; return e; };
    const h3 = (txt) => { const e = document.createElement('h3'); e.textContent = txt; return e; };
    switch (p.estado) {
      case 'pendente':
        linhas.push(h3('A aguardar confirmação do restaurante'), t(`Pediu para levantar a ${dia} às ${p.horaPedida}. Vai receber uma mensagem por ${({ whatsapp: 'WhatsApp', sms: 'SMS', email: 'email' })[p.contacto] || 'SMS'} quando o restaurante confirmar a hora, com o link desta página. Também pode guardar esta página para voltar quando quiser.`));
        break;
      case 'aguarda_pagamento':
        linhas.push(...hora(h3(p.horaAjustada ? 'O restaurante propôs uma nova hora' : 'Hora confirmada')));
        if (p.horaAjustada) linhas.push(t(`Não foi possível às ${p.horaPedida}. Se esta hora lhe servir, confirme fazendo o pagamento.`));
        if (p.comprovativoRejeitado) linhas.push(t('O restaurante não conseguiu validar o comprovativo anterior. Envie-o de novo, por favor.'));
        break;
      case 'pagamento_enviado':
        linhas.push(...hora(h3('Comprovativo recebido')), t('O restaurante está a verificar o pagamento. Vai receber a confirmação final em breve.'));
        break;
      case 'confirmada': case 'em_preparacao':
        caixa.classList.add('bom');
        linhas.push(...hora(h3(p.estado === 'confirmada' ? 'Encomenda confirmada' : 'Em preparação')), t('Pagamento confirmado. Indique o número do pedido quando chegar.'));
        break;
      case 'pronta':
        caixa.classList.add('bom');
        linhas.push(...hora(h3('A sua encomenda está pronta!')), t('Pode vir levantá-la.'));
        break;
      case 'levantada':
        caixa.classList.add('bom');
        linhas.push(h3('Encomenda levantada'), t('Obrigado e bom apetite!'));
        break;
      case 'recusada':
        caixa.classList.add('mau');
        linhas.push(h3('Pedido não aceite'), t(p.motivoRecusa || 'Lamentamos, mas o restaurante não consegue aceitar este pedido.'));
        break;
      case 'cancelada':
        caixa.classList.add('mau');
        linhas.push(h3('Pedido cancelado'));
        break;
    }
    if (p.mensagemRestaurante && ['aguarda_pagamento', 'pagamento_enviado'].includes(p.estado)) linhas.push(t(`Mensagem do restaurante: ${p.mensagemRestaurante}`));
    caixa.replaceChildren(...linhas);
  }

  function desenhar(p) {
    $('ped-carregar').hidden = true;
    $('ped').hidden = false;
    $('ped-numero').textContent = p.numero;
    const atual = passoDe(p.estado);
    const terminado = ['recusada', 'cancelada'].includes(p.estado);
    $('ped-passos').replaceChildren(...PASSOS.map((nome, i) => {
      const li = document.createElement('li');
      li.textContent = nome;
      if (!terminado && (i < atual || (i === 3 && atual === 4))) li.className = 'feito';
      else if (!terminado && i === atual) li.className = 'atual';
      return li;
    }));
    estadoHtml(p);
    $('ped-pagar').hidden = p.estado !== 'aguarda_pagamento';
    $('ped-valor').textContent = euro.format(p.total);
    $('ped-mbway').textContent = p.pagamento.mbway || '';
    $('ped-iban').textContent = p.pagamento.iban || '';
    $('ped-titular').textContent = p.pagamento.titular || '';
    $('ped-prazo').textContent = p.pagamento.prazoMinutos ? `Se não recebermos o comprovativo em ${p.pagamento.prazoMinutos} minutos, a hora pode deixar de estar reservada.` : '';
    $('ped-itens').replaceChildren(...p.itens.map((i) => { const li = document.createElement('li'); li.textContent = `${i.quantidade} × ${i.nome}${i.opcao ? ` (${i.opcao})` : ''} · ${euro.format(i.precoUnitario * i.quantidade)}`; return li; }));
    $('ped-total').textContent = euro.format(p.total);
  }

  async function carregar() {
    const token = tokenAtual();
    if (!token) return;
    try {
      desenhar(await pedir(`api/pedido/${encodeURIComponent(token)}`));
      $('ped-erro').hidden = true;
    } catch (e) {
      $('ped-carregar').hidden = true;
      $('ped-erro').textContent = e.message === 'Encomenda não encontrada.' ? 'Não encontrámos este pedido. Confirme o link que recebeu.' : e.message;
      $('ped-erro').hidden = false;
    }
  }

  const lerFicheiro = (f) => new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => falha(new Error('Não foi possível ler o ficheiro.'));
    r.readAsDataURL(f);
  });

  $('ped-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = $('ped-ficheiro').files[0];
    const erro = $('ped-form-erro');
    erro.hidden = true;
    if (!f) { erro.textContent = 'Escolha o ficheiro do comprovativo.'; erro.hidden = false; return; }
    if (f.size > 5 * 1024 * 1024) { erro.textContent = 'O ficheiro é demasiado grande (máximo 5 MB).'; erro.hidden = false; return; }
    const botao = $('ped-enviar');
    botao.disabled = true; botao.textContent = 'A enviar…';
    try {
      const base64 = await lerFicheiro(f);
      desenhar(await pedir(`api/pedido/${encodeURIComponent(tokenAtual())}/comprovativo`, { method: 'POST', body: JSON.stringify({ nomeFicheiro: f.name, tipo: f.type || 'application/octet-stream', base64 }) }));
      $('ped-form').reset();
    } catch (e) { erro.textContent = e.message; erro.hidden = false; }
    finally { botao.disabled = false; botao.textContent = 'Enviar comprovativo'; }
  });

  let confirmarCancelar = false;
  $('ped-cancelar').addEventListener('click', async () => {
    const b = $('ped-cancelar');
    if (!confirmarCancelar) { confirmarCancelar = true; b.textContent = 'Tem a certeza? Carregue de novo para cancelar o pedido.'; return; }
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

  window.addEventListener('hashchange', () => { confirmarCancelar = false; $('ped-cancelar').textContent = 'Não me serve, recusar e cancelar o pedido'; carregar(); });
  carregar();
  setInterval(() => { if (tokenAtual() && !document.hidden) carregar(); }, 20000);
}
