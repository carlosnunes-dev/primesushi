// Gera demo/index.html: o site e a área do restaurante numa única página, sem servidor.
// Uso: node demo/build.js
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const corpo = (html) => html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[^>]*><\/script>/g, '');

const restaurante = JSON.parse(ler('config/restaurante.json'));
delete restaurante._nota; delete restaurante.horario._nota;
const menu = JSON.parse(ler('config/menu.json'));

const site = corpo(ler('public/index.html'));
const pedido = corpo(ler('public/pedido.html')).replace('href="index.html"', 'href="#encomendar"');
const admin = corpo(ler('public/admin.html')).replace(/<header class="topo">[\s\S]*?<\/header>/, '');
const adminJs = ler('public/admin.js')
  .replace(/window\.confirm\([^)]*\)/g, 'true')
  .replace(/window\.alert\(/g, 'console.warn(');
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

const html = `<!DOCTYPE html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prime Sushi · Demonstração take away</title>
<meta name="claude:search" content="Demonstração de um site de encomendas take away de um restaurante de sushi. O cliente escolhe pratos do menu, o dia e a hora de levantamento e recebe um número de encomenda; uma segunda vista simula o painel do restaurante para gerir as encomendas. Tons preto, dourado e creme.">
<style>
${ler('public/styles.css')}
${ler('public/admin.css')}
${ler('public/pedido.css')}
.faixa-demo { background: #fff3cd; color: #5c4400; font-size: .9rem; padding: 8px 16px; text-align: center; }
.faixa-demo a { color: #5c4400; font-weight: 700; margin-left: 6px; }
#vista-restaurante .topo-conteudo h1 { font-size: 1.3rem; }
</style>
</head>
<body>
<div class="faixa-demo">Versão de demonstração: as encomendas ficam guardadas só neste browser.
  <a href="#encomendar">Site do cliente</a> · <a href="#restaurante">Backoffice</a> (utilizador admin, palavra-passe demo)</div>
<div id="vista-site">${site}</div>
<div id="vista-pedido" hidden>${pedido}</div>
<div id="vista-restaurante" hidden>
  <header class="topo"><div class="contentor topo-conteudo"><div><h1 class="logo"><img src="marca/logo-prime.png" alt="Prime Sushi &amp; Cocktail Bar" width="807" height="303"></h1><p class="subtitulo">Backoffice · encomendas take away</p></div>
  <div class="topo-acoes"><button type="button" id="abrir-mudar" class="botao-carrinho" hidden>Palavra-passe</button>
  <button type="button" id="sair" class="botao-carrinho" hidden>Sair</button></div></div></header>
  ${admin}
</div>
<script>
window.__RESTAURANTE__ = ${json(restaurante)};
window.__MENU__ = ${json(Object.assign({}, menu, { traducoes: JSON.parse(ler('config/menu-traducoes.json')) }))};
window.linkPedido = (token, absoluto) => (absoluto ? location.href.split('#')[0] : '') + '#pedido-' + token;
window.abrirPedidoCliente = (token) => { location.hash = 'pedido-' + token; };
${ler('lib/encomendas.js')}
${ler('demo/mock-api.js')}
${ler('public/i18n.js')}
{
${ler('public/app.js')}
}
${adminJs}
${ler('public/pedido.js')}
{
  let anterior = null;
  const mostrar = () => {
    const v = location.hash === '#restaurante' ? 'restaurante' : location.hash.startsWith('#pedido-') ? 'pedido' : 'site';
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    if (v === anterior) return;
    anterior = v;
    for (const n of ['site', 'pedido', 'restaurante']) document.getElementById('vista-' + n).hidden = n !== v;
    if (v === 'restaurante' && window.recarregarBackoffice) window.recarregarBackoffice();
    if (v === 'site' && window.recarregarHorarios) window.recarregarHorarios();
    window.scrollTo(0, 0);
  };
  window.addEventListener('hashchange', mostrar);
  mostrar();
}
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('demo/index.html gerado,', Math.round(html.length / 1024), 'KB');

// Política de privacidade (página à parte, com os estilos e scripts embutidos)
const priv = ler('public/privacidade.html')
  .replace('<link rel="stylesheet" href="styles.css">', `<style>\n${ler('public/styles.css')}\n</style>`)
  .replace('<link rel="stylesheet" href="pedido.css">', `<style>\n${ler('public/pedido.css')}\n</style>`)
  .replace('<script src="i18n.js"></script>', `<script>\n${ler('public/i18n.js')}\n</script>`)
  .replace('<script src="privacidade.js"></script>', `<script>\n${ler('public/privacidade.js')}\n</script>`);
fs.writeFileSync(path.join(__dirname, 'privacidade.html'), priv);
console.log('demo/privacidade.html gerado');
