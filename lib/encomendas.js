// Regras das encomendas, partilhadas pelo servidor (Node) e pela demonstração (browser).
// Não acede a ficheiros nem à rede: recebe um "armazem" com ler() e gravar(lista).
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Encomendas = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Ciclo de vida de uma encomenda
  const ESTADOS = {
    pendente: 'A aguardar aceitação',
    aguarda_pagamento: 'A aguardar pagamento',
    pagamento_enviado: 'Comprovativo enviado',
    confirmada: 'Confirmada',
    em_preparacao: 'Em preparação',
    pronta: 'Pronta',
    levantada: 'Levantada',
    recusada: 'Recusada',
    cancelada: 'Cancelada',
  };
  // Estados que ocupam lugar no horário
  const OCUPAM = ['pendente', 'aguarda_pagamento', 'pagamento_enviado', 'confirmada', 'em_preparacao', 'pronta'];
  const FECHADOS = ['levantada', 'recusada', 'cancelada'];
  // Mudanças simples que o restaurante pode fazer no backoffice
  const TRANSICOES = {
    confirmada: ['em_preparacao', 'cancelada'],
    em_preparacao: ['pronta', 'cancelada'],
    pronta: ['levantada', 'cancelada'],
    aguarda_pagamento: ['cancelada'],
    pagamento_enviado: ['cancelada'],
    levantada: ['pronta'],
    cancelada: [],
    recusada: [],
  };
  const TIPOS_COMPROVATIVO = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];
  const MAX_COMPROVATIVO = 5 * 1024 * 1024; // 5 MB

  class ErroPedido extends Error {
    constructor(status, erros) {
      super(Array.isArray(erros) ? erros.join(' ') : erros);
      this.status = status;
      this.erros = Array.isArray(erros) ? erros : [erros];
    }
  }

  function memoriaBloqueios() { let b = {}; return { ler: () => b, gravar: (x) => { b = x; } }; }

  function criar({ restaurante, menu, armazem, bloqueios = memoriaBloqueios(), definicoes = memoriaBloqueios(), agora = () => new Date(), novoId, linkPedido = (e) => '#pedido-' + e.token, enviarSms = null, enviarWhatsapp = null, enviarEmail = null }) {
    const CANAIS = { sms: enviarSms, whatsapp: enviarWhatsapp, email: enviarEmail };
    const pratos = new Map();
    for (const c of menu.categorias) for (const p of c.pratos) pratos.set(p.id, p);

    // ---------- Datas na hora de Lisboa ----------
    function agoraLocal() {
      const v = {};
      for (const p of new Intl.DateTimeFormat('en-CA', {
        timeZone: restaurante.fusoHorario, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(agora())) v[p.type] = p.value;
      return { data: `${v.year}-${v.month}-${v.day}`, minutos: Number(v.hour) * 60 + Number(v.minute) };
    }
    const somarDias = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    const diaSemana = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
    const paraMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
    const paraHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

    // Horas em que o restaurante faz take away num dia (ignora lotação)
    // ---------- Horário e férias (editáveis no backoffice; por omissão, config/restaurante.json) ----------
    const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
    const DATA = /^\d{4}-\d{2}-\d{2}$/;
    function horarioAtual() {
      const d = definicoes.ler();
      if (d.horario) return d.horario;
      const h = {};
      for (let i = 0; i < 7; i++) h[i] = restaurante.horario[String(i)] || [];
      return h;
    }
    // Só férias que ainda não terminaram; as que já passaram desaparecem
    function feriasAtuais() {
      const hoje = agoraLocal().data;
      return (definicoes.ler().ferias || []).filter((f) => f.fim >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
    }
    const emFerias = (data) => feriasAtuais().find((f) => f.inicio <= data && data <= f.fim);

    function infoPublica() {
      const { _nota, horario, ...r } = restaurante;
      return Object.assign(r, { horario: horarioAtual(), ferias: feriasAtuais().map(({ inicio, fim, motivo }) => ({ inicio, fim, motivo })) });
    }

    function gravarDefinicoes(fn) {
      const d = Object.assign({}, definicoes.ler());
      fn(d);
      const hoje = agoraLocal().data;
      d.ferias = (d.ferias || []).filter((f) => f.fim >= hoje);
      definicoes.gravar(d);
      return { horario: horarioAtual(), ferias: feriasAtuais() };
    }
    const lerDefinicoes = () => ({ horario: horarioAtual(), ferias: feriasAtuais() });

    function definirHorario(novo) {
      const h = {};
      for (let i = 0; i < 7; i++) {
        const periodos = Array.isArray(novo && novo[i]) ? novo[i] : [];
        h[i] = [];
        for (const p of periodos.slice(0, 3)) {
          const [ini, fim] = Array.isArray(p) ? p : [];
          if (!HORA.test(ini || '') || !HORA.test(fim || '')) throw new ErroPedido(400, 'Indique as horas no formato HH:MM.');
          if (paraMin(fim) <= paraMin(ini)) throw new ErroPedido(400, `Num período, a hora de fim tem de ser depois da de início (${ini}–${fim}).`);
          h[i].push([ini, fim]);
        }
        h[i].sort((a, b) => a[0].localeCompare(b[0]));
        for (let k = 1; k < h[i].length; k++) if (paraMin(h[i][k][0]) <= paraMin(h[i][k - 1][1])) throw new ErroPedido(400, 'Os períodos de um mesmo dia não se podem sobrepor.');
      }
      return gravarDefinicoes((d) => { d.horario = h; });
    }

    function validarFerias({ inicio, fim, motivo }) {
      if (!DATA.test(String(inicio)) || !DATA.test(String(fim))) throw new ErroPedido(400, 'Indique a data de início e a data de fim.');
      if (fim < inicio) throw new ErroPedido(400, 'A data de fim tem de ser igual ou posterior à de início.');
      if (fim < agoraLocal().data) throw new ErroPedido(400, 'Esse período já passou.');
      return { inicio, fim, motivo: limpar(motivo, 120) };
    }
    function guardarFerias(dados) {
      const f = validarFerias(dados || {});
      return gravarDefinicoes((d) => {
        d.ferias = (d.ferias || []).slice();
        const i = d.ferias.findIndex((x) => x.id === dados.id);
        if (i >= 0) d.ferias[i] = Object.assign({ id: dados.id }, f);
        else d.ferias.push(Object.assign({ id: novoId() }, f));
      });
    }
    function apagarFerias(id) {
      return gravarDefinicoes((d) => { d.ferias = (d.ferias || []).filter((x) => x.id !== id); });
    }

    function horasDoDia(data) {
      if ((restaurante.diasFechados || []).includes(data) || emFerias(data)) return [];
      const out = [];
      for (const [i, f] of horarioAtual()[diaSemana(data)] || []) {
        for (let m = paraMin(i); m <= paraMin(f); m += restaurante.intervaloMinutos) out.push(paraHora(m));
      }
      return out;
    }

    function horariosDisponiveis(data, lista = armazem.ler()) {
      const a = agoraLocal();
      if (data < a.data || data > somarDias(a.data, restaurante.diasAntecedenciaMaxima)) return [];
      const minimo = data === a.data ? a.minutos + restaurante.minutosPreparacaoMinima : -1;
      const ocup = {};
      for (const e of lista) if (e.dataLevantamento === data && OCUPAM.includes(e.estado)) ocup[e.horaLevantamento] = (ocup[e.horaLevantamento] || 0) + 1;
      const bloqueadas = new Set(bloqueios.ler()[data] || []);
      return horasDoDia(data).filter((h) => paraMin(h) >= minimo && !bloqueadas.has(h) && (ocup[h] || 0) < restaurante.encomendasPorIntervalo);
    }

    // ---------- Bloqueio de horários (backoffice) ----------
    function grelhaDia(data) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new ErroPedido(400, 'Data inválida.');
      const a = agoraLocal();
      const bloqueadas = new Set(bloqueios.ler()[data] || []);
      const ocup = {};
      for (const e of armazem.ler()) if (e.dataLevantamento === data && OCUPAM.includes(e.estado)) ocup[e.horaLevantamento] = (ocup[e.horaLevantamento] || 0) + 1;
      return {
        data,
        ferias: emFerias(data) || null,
        lotacao: restaurante.encomendasPorIntervalo,
        horas: horasDoDia(data).map((hora) => ({
          hora,
          bloqueada: bloqueadas.has(hora),
          pedidos: ocup[hora] || 0,
          passada: data < a.data || (data === a.data && paraMin(hora) < a.minutos),
        })),
      };
    }

    function definirBloqueio({ data, horas, bloquear }) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data))) throw new ErroPedido(400, 'Data inválida.');
      const validas = new Set(horasDoDia(data));
      const todos = Object.assign({}, bloqueios.ler());
      const atual = new Set(todos[data] || []);
      for (const h of Array.isArray(horas) ? horas : []) {
        if (!validas.has(h)) continue;
        if (bloquear) atual.add(h); else atual.delete(h);
      }
      if (atual.size) todos[data] = [...atual].sort(); else delete todos[data];
      // Esquece bloqueios de dias que já passaram
      const hoje = agoraLocal().data;
      for (const d of Object.keys(todos)) if (d < hoje) delete todos[d];
      bloqueios.gravar(todos);
      return grelhaDia(data);
    }

    function diasDisponiveis() {
      const lista = armazem.ler();
      const a = agoraLocal();
      const dias = [];
      for (let i = 0; i <= restaurante.diasAntecedenciaMaxima; i++) {
        const data = somarDias(a.data, i);
        const horas = horariosDisponiveis(data, lista);
        if (horas.length) dias.push({ data, horas });
      }
      return dias;
    }

    // ---------- Utilitários ----------
    const limpar = (t, max) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
    const agoraIso = () => agora().toISOString();
    function registar(e, texto) { (e.historico = e.historico || []).push({ em: agoraIso(), texto }); }
    function obter(lista, campo, valor) {
      const e = lista.find((x) => x[campo] === valor);
      if (!e) throw new ErroPedido(404, 'Encomenda não encontrada.');
      return e;
    }
    function alterar(campo, valor, fn, avisar = true) {
      const lista = armazem.ler();
      const e = obter(lista, campo, valor);
      fn(e, lista);
      e.atualizadaEm = agoraIso();
      const msg = avisar ? juntarMensagem(e) : null;
      armazem.gravar(lista);
      if (msg) despachar(e, msg);
      return e;
    }

    // Regista a mensagem automática na encomenda, no canal escolhido pelo cliente.
    // O envio real é feito pela função do canal (enviarSms / enviarWhatsapp / enviarEmail), se existir.
    function juntarMensagem(e) {
      const texto = mensagemCliente(e).texto;
      const canal = CANAIS.hasOwnProperty(e.contacto) ? e.contacto : 'sms';
      const m = { em: agoraIso(), canal, para: canal === 'email' ? e.email : e.telefone, texto, estado: CANAIS[canal] ? 'a_enviar' : 'simulado' };
      (e.mensagens = e.mensagens || []).push(m);
      return m;
    }
    function despachar(e, m) {
      const enviar = CANAIS[m.canal];
      if (!enviar) return;
      const indice = e.mensagens.length - 1;
      const assunto = `${restaurante.nome}: pedido n.º ${e.numero}`;
      Promise.resolve()
        .then(() => enviar(m.canal === 'email' ? e.email : '+' + telefoneInternacional(e.telefone), m.texto, assunto))
        .then(() => 'enviado', (err) => { console.error(`Falha no envio (${m.canal}):`, err && err.message); return 'erro'; })
        .then((estado) => {
          const lista = armazem.ler();
          const x = lista.find((y) => y.id === e.id);
          if (x && x.mensagens && x.mensagens[indice]) { x.mensagens[indice].estado = estado; armazem.gravar(lista); }
        });
    }

    // Telefone em formato internacional, só dígitos (para WhatsApp e SMS)
    function telefoneInternacional(tel) {
      let d = String(tel).replace(/[^\d+]/g, '');
      if (d.startsWith('+')) return d.slice(1);
      if (d.startsWith('00')) return d.slice(2);
      if (d.length === 9) return '351' + d; // número português sem indicativo
      return d;
    }

    // Versão da encomenda que o cliente pode ver (sem dados internos)
    function vistaCliente(e) {
      return {
        numero: e.numero, estado: e.estado, estadoTexto: ESTADOS[e.estado], nome: e.nome,
        itens: e.itens, total: e.total, taxaEmbalagem: e.taxaEmbalagem,
        dataLevantamento: e.dataLevantamento, horaLevantamento: e.horaLevantamento,
        horaPedida: e.horaPedida, horaAjustada: e.horaLevantamento !== e.horaPedida,
        mensagemRestaurante: e.mensagemRestaurante || '', motivoRecusa: e.motivoRecusa || '',
        contacto: e.contacto, comprovativoEnviado: Boolean(e.comprovativo), comprovativoRejeitado: Boolean(e.comprovativoRejeitado), recusadaPeloCliente: Boolean(e.recusadaPeloCliente), pagamento: restaurante.pagamento || {},
      };
    }

    // ---------- Cliente ----------
    function novaEncomenda(body) {
      const erros = [];
      const itens = [];
      if (!Array.isArray(body.itens) || !body.itens.length) erros.push('O carrinho está vazio.');
      else for (const it of body.itens.slice(0, 100)) {
        const p = pratos.get(it && it.id);
        const qtd = Number(it && it.quantidade);
        if (!p) { erros.push('Há um prato no carrinho que já não existe no menu.'); continue; }
        if (!Number.isInteger(qtd) || qtd < 1 || qtd > 50) { erros.push(`Quantidade inválida para "${p.nome}".`); continue; }
        let opcao;
        if (p.opcoes) {
          opcao = it.opcao;
          if (!p.opcoes.valores.includes(opcao)) { erros.push(`Escolha ${p.opcoes.nome.toLowerCase()} para "${p.nome}".`); continue; }
        }
        itens.push(Object.assign({ id: p.id, nome: p.nome }, opcao ? { opcao } : {}, { precoUnitario: p.preco, quantidade: qtd }));
      }
      const dados = {
        nome: limpar(body.nome, 80), telefone: limpar(body.telefone, 25), email: limpar(body.email, 120),
        observacoes: limpar(body.observacoes, 500), contacto: ['whatsapp', 'sms', 'email'].includes(body.contacto) ? body.contacto : 'whatsapp',
        dataLevantamento: limpar(body.dataLevantamento, 10), horaLevantamento: limpar(body.horaLevantamento, 5),
      };
      if (dados.nome.length < 2) erros.push('Indique o seu nome.');
      if (dados.contacto === 'email') {
        dados.telefone = '';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) erros.push('Indique um email válido.');
      } else {
        dados.email = '';
        if (!/^\+?[0-9 ]{9,20}$/.test(dados.telefone)) erros.push('Indique um número de telemóvel válido.');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.dataLevantamento) || !/^\d{2}:\d{2}$/.test(dados.horaLevantamento)) erros.push('Escolha o dia e a hora de levantamento.');
      if (erros.length) throw new ErroPedido(400, erros);

      const lista = armazem.ler();
      if (!horariosDisponiveis(dados.dataLevantamento, lista).includes(dados.horaLevantamento)) {
        throw new ErroPedido(409, 'Essa hora de levantamento já não está disponível. Escolha outra, por favor.');
      }
      const taxaEmbalagem = Number(restaurante.taxaEmbalagemPorEncomenda) || 0;
      const subtotal = itens.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0);
      const hoje = agoraLocal().data.replace(/-/g, '').slice(2);
      const e = Object.assign({
        id: novoId(), token: novoId() + novoId().slice(0, 8),
        numero: `${hoje}-${String(lista.filter((x) => x.numero.startsWith(hoje)).length + 1).padStart(3, '0')}`,
        criadaEm: agoraIso(), estado: 'pendente', taxaEmbalagem,
        total: Math.round((subtotal + taxaEmbalagem) * 100) / 100, itens,
      }, dados, { horaPedida: dados.horaLevantamento });
      registar(e, 'Pedido feito pelo cliente.');
      const msg = juntarMensagem(e);
      lista.push(e);
      armazem.gravar(lista);
      despachar(e, msg);
      return e;
    }

    function pedidoDoCliente(token) {
      return vistaCliente(obter(armazem.ler(), 'token', String(token || '')));
    }

    function enviarComprovativo(token, { nomeFicheiro, tipo, base64 }) {
      tipo = String(tipo || '');
      base64 = String(base64 || '');
      if (!TIPOS_COMPROVATIVO.includes(tipo)) throw new ErroPedido(400, 'O comprovativo tem de ser uma imagem (JPG, PNG, WEBP, HEIC) ou um PDF.');
      const tamanho = Math.floor(base64.length * 3 / 4);
      if (!tamanho) throw new ErroPedido(400, 'Escolha o ficheiro do comprovativo.');
      if (tamanho > MAX_COMPROVATIVO) throw new ErroPedido(400, 'O ficheiro é demasiado grande (máximo 5 MB).');
      return vistaCliente(alterar('token', String(token || ''), (e) => {
        if (!['aguarda_pagamento', 'pagamento_enviado'].includes(e.estado)) {
          throw new ErroPedido(409, 'Esta encomenda já não está à espera de pagamento.');
        }
        e.comprovativo = { nomeFicheiro: limpar(nomeFicheiro, 120) || 'comprovativo', tipo, tamanho, base64, enviadoEm: agoraIso() };
        e.estado = 'pagamento_enviado';
        e.comprovativoRejeitado = false;
        registar(e, 'Cliente enviou o comprovativo de pagamento.');
      }, false));
    }

    function cancelarPeloCliente(token) {
      return vistaCliente(alterar('token', String(token || ''), (e) => {
        if (!['pendente', 'aguarda_pagamento'].includes(e.estado)) throw new ErroPedido(409, 'Esta encomenda já não pode ser cancelada aqui. Contacte o restaurante.');
        e.recusadaPeloCliente = e.estado === 'aguarda_pagamento';
        e.estado = 'cancelada';
        registar(e, e.recusadaPeloCliente ? 'O cliente recusou a hora proposta e cancelou o pedido.' : 'Cancelada pelo cliente.');
      }));
    }

    // ---------- Backoffice ----------
    function listar(data) {
      const hoje = agoraLocal().data;
      return {
        hoje,
        encomendas: armazem.ler()
          .filter((e) => (data ? e.dataLevantamento === data : e.dataLevantamento >= hoje || !FECHADOS.includes(e.estado)))
          .sort((a, b) => (a.dataLevantamento + a.horaLevantamento).localeCompare(b.dataLevantamento + b.horaLevantamento))
          .map((e) => Object.assign({}, e, { comprovativo: e.comprovativo ? { nomeFicheiro: e.comprovativo.nomeFicheiro, tipo: e.comprovativo.tipo, enviadoEm: e.comprovativo.enviadoEm } : null })),
      };
    }

    // Registo de todos os pedidos (nada é apagado): filtros por datas, estado e texto
    function historico({ de, ate, estado, q } = {}) {
      const data = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
      de = data(de); ate = data(ate);
      estado = Object.prototype.hasOwnProperty.call(ESTADOS, estado) ? estado : '';
      const termo = String(q || '').trim().toLowerCase().slice(0, 60);
      const digitos = termo.replace(/\D/g, '');
      const encomendas = armazem.ler()
        .filter((e) => (!de || e.dataLevantamento >= de) && (!ate || e.dataLevantamento <= ate))
        .filter((e) => !estado || e.estado === estado)
        .filter((e) => {
          if (!termo) return true;
          const texto = [e.numero, e.nome, e.email, ...(e.itens || []).map((i) => i.nome)].join(' ').toLowerCase();
          return texto.includes(termo) || (digitos.length >= 3 && String(e.telefone || '').replace(/\D/g, '').includes(digitos));
        })
        .sort((a, b) => (b.dataLevantamento + b.horaLevantamento).localeCompare(a.dataLevantamento + a.horaLevantamento))
        .map((e) => Object.assign({}, e, { token: undefined, comprovativo: e.comprovativo ? { nomeFicheiro: e.comprovativo.nomeFicheiro, tipo: e.comprovativo.tipo, enviadoEm: e.comprovativo.enviadoEm } : null }));
      const levantadas = encomendas.filter((e) => e.estado === 'levantada');
      return {
        encomendas,
        resumo: {
          total: encomendas.length,
          levantadas: levantadas.length,
          faturado: Math.round(levantadas.reduce((s, e) => s + (e.total || 0), 0) * 100) / 100,
          canceladas: encomendas.filter((e) => e.estado === 'recusada' || e.estado === 'cancelada').length,
        },
      };
    }

    function comprovativo(id) {
      const e = obter(armazem.ler(), 'id', id);
      if (!e.comprovativo) throw new ErroPedido(404, 'Esta encomenda ainda não tem comprovativo.');
      return e.comprovativo;
    }

    function aceitar(id, { hora, mensagem }) {
      return alterar('id', id, (e, lista) => {
        if (e.estado !== 'pendente') throw new ErroPedido(409, 'Só é possível aceitar pedidos que estão à espera de aceitação.');
        hora = limpar(hora, 5) || e.horaLevantamento;
        if (!horasDoDia(e.dataLevantamento).includes(hora) && hora !== e.horaPedida) {
          throw new ErroPedido(400, 'Escolha uma hora dentro do horário de take away.');
        }
        e.horaLevantamento = hora;
        e.mensagemRestaurante = limpar(mensagem, 300);
        e.estado = 'aguarda_pagamento';
        e.aceiteEm = agoraIso();
        registar(e, hora === e.horaPedida ? `Aceite para as ${hora}.` : `Aceite com hora ajustada: ${e.horaPedida} → ${hora}.`);
      });
    }

    function recusar(id, { motivo }) {
      return alterar('id', id, (e) => {
        if (e.estado !== 'pendente') throw new ErroPedido(409, 'Só é possível recusar pedidos que estão à espera de aceitação.');
        e.estado = 'recusada';
        e.motivoRecusa = limpar(motivo, 300);
        registar(e, 'Recusada pelo restaurante.' + (e.motivoRecusa ? ` Motivo: ${e.motivoRecusa}` : ''));
      });
    }

    function confirmarPagamento(id, { hora } = {}) {
      return alterar('id', id, (e) => {
        if (e.estado !== 'pagamento_enviado') throw new ErroPedido(409, 'Esta encomenda não tem um comprovativo à espera de verificação.');
        hora = limpar(hora, 5);
        if (hora && hora !== e.horaLevantamento) {
          if (!horasDoDia(e.dataLevantamento).includes(hora)) throw new ErroPedido(400, 'Escolha uma hora dentro do horário de take away.');
          registar(e, `Hora de entrega alterada na confirmação: ${e.horaLevantamento} → ${hora}.`);
          e.horaLevantamento = hora;
        }
        e.estado = 'confirmada';
        registar(e, `Pagamento confirmado. Entrega confirmada para as ${e.horaLevantamento}.`);
      });
    }

    function pedirNovoComprovativo(id) {
      return alterar('id', id, (e) => {
        if (e.estado !== 'pagamento_enviado') throw new ErroPedido(409, 'Esta encomenda não tem comprovativo para rejeitar.');
        e.estado = 'aguarda_pagamento';
        e.comprovativoRejeitado = true;
        registar(e, 'Comprovativo rejeitado: pedido novo comprovativo ao cliente.');
      });
    }

    function mudarEstado(id, estado) {
      return alterar('id', id, (e) => {
        if (!(TRANSICOES[e.estado] || []).includes(estado)) throw new ErroPedido(409, `Não é possível passar de "${ESTADOS[e.estado]}" para "${ESTADOS[estado] || estado}".`);
        e.estado = estado;
        registar(e, `Estado: ${ESTADOS[estado]}.`);
      }, ['pronta', 'cancelada'].includes(estado));
    }

    // Texto da mensagem para o cliente, conforme o estado, e ligações para WhatsApp / SMS
    function mensagemCliente(e, link = linkPedido(e)) {
      const nome = restaurante.nome;
      const dia = e.dataLevantamento.split('-').reverse().slice(0, 2).join('/');
      const valor = `${e.total.toFixed(2).replace('.', ',')} €`;
      const acompanhar = ` Acompanhe o pedido aqui: ${link}`;
      let texto;
      if (e.estado === 'pendente') {
        texto = `${nome}: recebemos o seu pedido n.º ${e.numero} para ${dia} às ${e.horaPedida}. Vamos confirmar a hora em breve.` + acompanhar;
      } else if (e.estado === 'aguarda_pagamento' && e.comprovativoRejeitado) {
        texto = `${nome}: não conseguimos validar o comprovativo do pedido n.º ${e.numero}. Envie-o de novo aqui: ${link}`;
      } else if (e.estado === 'aguarda_pagamento') {
        texto = `${nome}: o seu pedido n.º ${e.numero} foi aceite. ` +
          (e.horaLevantamento !== e.horaPedida
            ? `Não temos disponibilidade às ${e.horaPedida}; propomos ${dia} às ${e.horaLevantamento}. `
            : `Hora confirmada: ${dia} às ${e.horaLevantamento}. `) +
          (e.mensagemRestaurante ? e.mensagemRestaurante + ' ' : '') +
          `Para confirmar, pague ${valor} e envie o comprovativo, ou recuse, aqui: ${link}`;
      } else if (e.estado === 'recusada') {
        texto = `${nome}: lamentamos, mas não conseguimos aceitar o pedido n.º ${e.numero}.` + (e.motivoRecusa ? ` ${e.motivoRecusa}` : '') + acompanhar;
      } else if (e.estado === 'confirmada') {
        texto = `${nome}: pagamento recebido! O pedido n.º ${e.numero} está confirmado para ${dia} às ${e.horaLevantamento}.` + acompanhar;
      } else if (e.estado === 'pronta') {
        texto = `${nome}: o seu pedido n.º ${e.numero} está pronto para levantar.` + acompanhar;
      } else if (e.estado === 'cancelada') {
        texto = `${nome}: o pedido n.º ${e.numero} foi cancelado.` + acompanhar;
      } else {
        texto = `${nome}: pedido n.º ${e.numero} — ${ESTADOS[e.estado]}.` + acompanhar;
      }
      const tel = e.telefone ? telefoneInternacional(e.telefone) : '';
      return {
        texto,
        whatsapp: tel ? `https://wa.me/${tel}?text=${encodeURIComponent(texto)}` : '',
        sms: tel ? `sms:+${tel}?body=${encodeURIComponent(texto)}` : '',
        email: e.email ? `mailto:${e.email}?subject=${encodeURIComponent(`${nome}: pedido n.º ${e.numero}`)}&body=${encodeURIComponent(texto)}` : '',
      };
    }

    return {
      ESTADOS, ErroPedido, diasDisponiveis, novaEncomenda, pedidoDoCliente, enviarComprovativo, cancelarPeloCliente,
      listar, historico, comprovativo, aceitar, recusar, confirmarPagamento, pedirNovoComprovativo, mudarEstado,
      mensagemCliente, horasDoDia, agoraLocal, grelhaDia, definirBloqueio,
      infoPublica, lerDefinicoes, definirHorario, guardarFerias, apagarFerias,
    };
  }

  return { criar, ESTADOS, ErroPedido };
});
