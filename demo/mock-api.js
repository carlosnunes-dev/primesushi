// Versão de demonstração: simula a API do servidor no browser, com as encomendas guardadas em localStorage.
(() => {
  const R = window.__RESTAURANTE__;
  const M = window.__MENU__;
  const SENHA = 'demo';
  const CHAVE = 'primesushi-demo-encomendas';
  const pratos = new Map();
  for (const c of M.categorias) for (const p of c.pratos) pratos.set(p.id, p);

  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; } };
  const gravar = (l) => { try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch { /* sem armazenamento */ } };

  function agora() {
    const v = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: R.fusoHorario, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((p) => [p.type, p.value]));
    return { data: `${v.year}-${v.month}-${v.day}`, minutos: +v.hour * 60 + +v.minute };
  }
  const somar = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const min = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const hora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const ATIVOS = ['nova', 'em_preparacao', 'pronta'];

  function horas(data, encs) {
    const a = agora();
    if (data < a.data || data > somar(a.data, R.diasAntecedenciaMaxima) || (R.diasFechados || []).includes(data)) return [];
    const per = R.horario[String(new Date(data + 'T12:00:00Z').getUTCDay())] || [];
    const limite = data === a.data ? a.minutos + R.minutosPreparacaoMinima : -1;
    const oc = {};
    for (const e of encs) if (e.dataLevantamento === data && ATIVOS.includes(e.estado)) oc[e.horaLevantamento] = (oc[e.horaLevantamento] || 0) + 1;
    const out = [];
    for (const [i, f] of per) for (let m = min(i); m <= min(f); m += R.intervaloMinutos) {
      if (m >= limite && (oc[hora(m)] || 0) < R.encomendasPorIntervalo) out.push(hora(m));
    }
    return out;
  }

  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

  function criar(b) {
    const erros = [];
    const itens = [];
    for (const it of b.itens || []) {
      const p = pratos.get(it.id);
      if (!p) continue;
      if (p.opcoes && !p.opcoes.valores.includes(it.opcao)) { erros.push(`Escolha ${p.opcoes.nome.toLowerCase()} para "${p.nome}".`); continue; }
      itens.push({ id: p.id, nome: p.nome, ...(p.opcoes ? { opcao: it.opcao } : {}), precoUnitario: p.preco, quantidade: it.quantidade });
    }
    if (!itens.length) erros.push('O carrinho está vazio.');
    if (!b.nome || b.nome.trim().length < 2) erros.push('Indique o seu nome.');
    if (!/^\+?[0-9 ]{9,20}$/.test((b.telefone || '').trim())) erros.push('Indique um número de telefone válido.');
    if (erros.length) return resp(400, { erros });
    const encs = ler();
    if (!horas(b.dataLevantamento, encs).includes(b.horaLevantamento)) return resp(409, { erros: ['Essa hora de levantamento já não está disponível. Escolha outra, por favor.'] });
    const taxa = Number(R.taxaEmbalagemPorEncomenda) || 0;
    const total = Math.round((itens.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0) + taxa) * 100) / 100;
    const hoje = agora().data.replace(/-/g, '').slice(2);
    const nova = {
      id: String(Date.now()) + Math.random().toString(36).slice(2, 7),
      numero: `${hoje}-${String(encs.filter((e) => e.numero.startsWith(hoje)).length + 1).padStart(3, '0')}`,
      criadaEm: new Date().toISOString(), estado: 'nova', taxaEmbalagem: taxa, total, itens,
      nome: b.nome.trim(), telefone: b.telefone.trim(), email: (b.email || '').trim(), observacoes: (b.observacoes || '').trim(),
      dataLevantamento: b.dataLevantamento, horaLevantamento: b.horaLevantamento,
    };
    encs.push(nova);
    gravar(encs);
    return resp(201, nova);
  }

  window.fetch = async (url, op = {}) => {
    const u = new URL(url, 'https://demo.local');
    const metodo = (op.method || 'GET').toUpperCase();
    const corpo = op.body ? JSON.parse(op.body) : {};
    const p = u.pathname;
    if (p === '/api/info') return resp(200, R);
    if (p === '/api/menu') return resp(200, M);
    if (p === '/api/horarios') {
      const encs = ler(); const a = agora(); const dias = [];
      for (let i = 0; i <= R.diasAntecedenciaMaxima; i++) { const d = somar(a.data, i); const h = horas(d, encs); if (h.length) dias.push({ data: d, horas: h }); }
      return resp(200, { dias });
    }
    if (p === '/api/encomendas' && metodo === 'POST') return criar(corpo);
    if (p.startsWith('/api/admin/')) {
      if ((op.headers || {})['x-admin-password'] !== SENHA) return resp(401, { erro: 'Palavra-passe incorreta. Na demonstração é "demo".' });
      const hoje = agora().data;
      if (metodo === 'GET') {
        const data = u.searchParams.get('data');
        const l = ler().filter((e) => (data ? e.dataLevantamento === data : e.dataLevantamento >= hoje))
          .sort((a, b) => (a.dataLevantamento + a.horaLevantamento).localeCompare(b.dataLevantamento + b.horaLevantamento));
        return resp(200, { encomendas: l, hoje });
      }
      const id = p.split('/').pop();
      const l = ler(); const e = l.find((x) => x.id === id);
      if (!e) return resp(404, { erro: 'Encomenda não encontrada.' });
      e.estado = corpo.estado; gravar(l);
      return resp(200, e);
    }
    return resp(404, { erro: 'Não encontrado' });
  };
})();
