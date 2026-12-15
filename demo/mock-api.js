// Versão de demonstração: simula a API do servidor no browser.
// Usa as mesmas regras do servidor (lib/encomendas.js) e guarda as encomendas em localStorage.
(() => {
  const SENHA = 'demo';
  const CHAVE = 'primesushi-demo-v2';
  let memoria = [];
  const armazem = {
    ler() { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return JSON.parse(JSON.stringify(memoria)); } },
    gravar(l) {
      try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch (e) { if (e && e.name === 'QuotaExceededError') throw e; }
      memoria = l;
    },
  };
  const CHAVE_BLOQ = 'primesushi-demo-bloqueios';
  let memBloq = {};
  const bloqueios = {
    ler() { try { return JSON.parse(localStorage.getItem(CHAVE_BLOQ)) || {}; } catch { return memBloq; } },
    gravar(b) { memBloq = b; try { localStorage.setItem(CHAVE_BLOQ, JSON.stringify(b)); } catch { /* */ } },
  };
  const CHAVE_DEF = 'primesushi-demo-definicoes';
  let memDef = {};
  const definicoes = {
    ler() { try { return JSON.parse(localStorage.getItem(CHAVE_DEF)) || {}; } catch { return memDef; } },
    gravar(d) { memDef = d; try { localStorage.setItem(CHAVE_DEF, JSON.stringify(d)); } catch { /* */ } },
  };
  const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const enc = window.Encomendas.criar({ restaurante: window.__RESTAURANTE__, menu: window.__MENU__, armazem, bloqueios, definicoes, novoId, linkPedido: (e) => window.linkPedido(e.token, true) });
  const link = (e) => window.linkPedido(e.token, true);
  const comMensagem = (e) => Object.assign({}, e, { mensagem: enc.mensagemCliente(e), linkPedido: link(e) });

  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

  function rota(metodo, p, q, b, senha) {
    let m;
    if (p === '/api/info') return [200, enc.infoPublica()];
    if (p === '/api/menu') return [200, window.__MENU__];
    if (p === '/api/horarios') return [200, { dias: enc.diasDisponiveis() }];
    if (p === '/api/encomendas' && metodo === 'POST') { const e = enc.novaEncomenda(b); return [201, Object.assign(enc.pedidoDoCliente(e.token), { token: e.token })]; }
    if ((m = p.match(/^\/api\/pedido\/([^/]+)$/))) return [200, enc.pedidoDoCliente(m[1])];
    if ((m = p.match(/^\/api\/pedido\/([^/]+)\/comprovativo$/))) return [200, enc.enviarComprovativo(m[1], b)];
    if ((m = p.match(/^\/api\/pedido\/([^/]+)\/cancelar$/))) return [200, enc.cancelarPeloCliente(m[1])];
    if (p.startsWith('/api/admin/')) {
      // Na demonstração: utilizador "admin", palavra-passe "demo" (sem obrigar a mudar)
      if (p === '/api/admin/entrar') {
        if (String(b.utilizador || '').trim().toLowerCase() !== 'admin' || b.palavraPasse !== SENHA) return [401, { erro: 'Utilizador ou palavra-passe incorretos. Na demonstração: admin / demo.' }];
        return [200, { token: 'demo-token', utilizador: 'admin', mudarPalavraPasse: false }];
      }
      if (senha !== 'demo-token') return [401, { erro: 'Sessão terminada. Entre de novo.' }];
      if (p === '/api/admin/sessao') return [200, { utilizador: 'admin', mudarPalavraPasse: false }];
      if (p === '/api/admin/sair') return [200, { ok: true }];
      if (p === '/api/admin/palavra-passe') return [400, { erro: 'Na demonstração não é possível mudar a palavra-passe.' }];
      if (p === '/api/admin/encomendas') { const r = enc.listar(q.get('data') || ''); r.encomendas = r.encomendas.map(comMensagem); return [200, r]; }
      if (p === '/api/admin/historico') return [200, enc.historico({ de: q.get('de'), ate: q.get('ate'), estado: q.get('estado') || '', q: q.get('q') || '' })];
      if (p === '/api/admin/definicoes') return [200, enc.lerDefinicoes()];
      if (p === '/api/admin/mbway') return [200, enc.guardarMbway(b.mbway)];
      if (p === '/api/admin/mensagens') return [200, enc.guardarMensagens(b)];
      if (p === '/api/admin/horario') return [200, enc.definirHorario(b.horario)];
      if (p === '/api/admin/ferias' && metodo === 'POST') return [200, enc.guardarFerias(b)];
      if ((m = p.match(/^\/api\/admin\/ferias\/([^/]+)$/)) && metodo === 'DELETE') return [200, enc.apagarFerias(m[1])];
      if (p === '/api/admin/grelha') return [200, enc.grelhaDia(q.get('data') || '')];
      if (p === '/api/admin/bloqueios') return [200, enc.definirBloqueio(b)];
      if (p === '/api/admin/horas') return [200, { horas: enc.horasDoDia(q.get('data') || '') }];
      if ((m = p.match(/^\/api\/admin\/encomendas\/([^/]+)\/comprovativo$/))) {
        const c = enc.comprovativo(m[1]);
        return [200, { nomeFicheiro: c.nomeFicheiro, tipo: c.tipo, base64: c.base64 }];
      }
      if ((m = p.match(/^\/api\/admin\/encomendas\/([^/]+)\/([a-z-]+)$/))) {
        const fn = { aceitar: () => enc.aceitar(m[1], b), recusar: () => enc.recusar(m[1], b), 'confirmar-pagamento': () => enc.confirmarPagamento(m[1], b), 'rejeitar-comprovativo': () => enc.pedirNovoComprovativo(m[1]), 'mensagem-enviada': () => enc.marcarMensagemEnviada(m[1], b.enviada !== false), estado: () => enc.mudarEstado(m[1], b.estado) }[m[2]];
        if (fn) return [200, comMensagem(fn())];
      }
    }
    return [404, { erro: 'Não encontrado' }];
  }

  window.fetch = async (url, op = {}) => {
    const u = new URL(url, 'https://demo.local');
    try {
      const [status, corpo] = rota((op.method || 'GET').toUpperCase(), u.pathname, u.searchParams, op.body ? JSON.parse(op.body) : {}, (op.headers || {})['x-admin-token']);
      return resp(status, corpo);
    } catch (e) {
      if (e instanceof window.Encomendas.ErroPedido) return resp(e.status, { erros: e.erros, erro: e.erros.join(' ') });
      if (e && e.name === 'QuotaExceededError') return resp(400, { erros: ['Na demonstração, o comprovativo tem de ser mais pequeno.'] });
      console.error(e);
      return resp(500, { erros: ['Ocorreu um erro na demonstração.'] });
    }
  };
})();
