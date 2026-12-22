# Prime Sushi · Encomendas take away

Site para os clientes do Prime Sushi (Albufeira) pedirem take away, com um backoffice para o restaurante gerir os pedidos.

## Como funciona

1. **O cliente faz o pedido** no site: escolhe os pratos, o dia e a hora de levantamento, e deixa o nome e o telemóvel. Fica logo com o link para acompanhar o pedido, sem criar conta, e escolhe por onde quer receber as mensagens (WhatsApp ou email).
2. **O restaurante aceita ou recusa** no backoffice (`/admin.html`). Ao aceitar, confirma a hora pedida ou propõe outra, e pode juntar uma nota.
3. **O restaurante envia ao cliente a mensagem** com a hora e o link (pelo canal que o cliente escolheu). Na página do pedido escolhe: **paga** por MB WAY e **envia o comprovativo**, ou **recusa** e cancela o pedido.
4. **O restaurante verifica o comprovativo**, confirma o pagamento e a hora de entrega (pode ainda ajustá-la). O restaurante envia a mensagem de confirmação.
5. No separador **Definições** do backoffice, o restaurante liga as notificações, indica o n.º de MB WAY, edita os textos das mensagens (em português, inglês, espanhol e francês), altera o horário de funcionamento, marca períodos de férias (que desaparecem sozinhos depois de passarem) e bloqueia blocos de 15 minutos (um a um, por período ou o dia todo). Os clientes só veem as horas livres. A lotação por bloco define-se em `encomendasPorIntervalo`.
6. No backoffice, a encomenda passa por *em preparação*, *pronta* (com mensagem ao cliente) e *levantada*.

**As mensagens são enviadas à mão** (não há envio automático). Sempre que há uma mensagem para o cliente, o backoffice mostra-a com o botão do canal que o cliente escolheu (abre o WhatsApp ou o email com o texto pronto) e marca-a como enviada; os pedidos com mensagem por enviar ficam assinalados. Cada mensagem leva o link do pedido.

## Como pôr a correr

Requer Node.js 18 ou mais recente.

```bash
npm install
node scripts/utilizador.js admin < /dev/null   # cria o utilizador e mostra uma palavra-passe temporária
npm start
```

O backoffice usa utilizadores com palavra-passe própria (guardada só como hash em `data/utilizadores.json`). Uma palavra-passe criada ou reposta com `scripts/utilizador.js` é temporária: tem de ser mudada no primeiro acesso. Para repor a palavra-passe de alguém, volte a correr o script com o nome desse utilizador.

O site fica em `http://localhost:3000` e a área do restaurante em `http://localhost:3000/admin.html`.

Variáveis de ambiente:

| Variável | Para que serve | Por omissão |
| --- | --- | --- |
| `PORT` | Porta do servidor | `3000` |
| `DATA_FILE` | Ficheiro onde as encomendas são guardadas (os comprovativos ficam na pasta `comprovativos` ao lado) | `data/encomendas.json` |
| `PUBLIC_URL` | Endereço público do site, usado nos links das mensagens | `http://localhost:PORT` |

## O que se configura

- **`config/menu.json`**: categorias, pratos, preços, descrições, etiquetas (`vegan`, `vegetariano`, `picante`), alergénios (`alergenios`: lista com `gluten`, `crustaceos`, `ovos`, `peixe`, `amendoim`, `soja`, `leite`, `frutos_casca_rija`, `aipo`, `mostarda`, `sesamo`, `sulfitos`, `tremoco`, `moluscos`) e opções obrigatórias (por exemplo gyoza a vapor ou frita, acompanhamento do bentō, sabor do mochi). O menu foi transcrito das fotos do menu publicado em 18/07/2025.
- **`config/restaurante.json`**: prazo de pagamento (o n.º de MB WAY define-se no backoffice), morada, telefone, email, Instagram, horário de take away por dia da semana, dias fechados (`"diasFechados": ["2026-12-25"]`), tempo mínimo de preparação, intervalo entre horas de levantamento, número máximo de encomendas por intervalo, taxa de embalagem por encomenda e `diasGuardarDadosPessoais` (ver Proteção de dados).

Depois de alterar um ficheiro de configuração, reinicie o servidor.

## Idiomas

O site do cliente está em português, inglês, espanhol e francês (bandeiras no topo; por omissão usa o idioma do sistema, ou português). Textos da interface em `public/i18n.js`; traduções do menu em `config/menu-traducoes.json`. O pedido guarda o idioma e as mensagens ao cliente seguem-no.

## Notificações do backoffice

No backoffice, o botão "Ativar notificações" regista o dispositivo para notificações push (Web Push): pedido novo, comprovativo recebido e pedido cancelado pelo cliente. Chegam mesmo com o backoffice fechado (Chrome/Edge/Firefox no computador e Android; no iPhone/iPad é preciso adicionar o backoffice ao ecrã principal, iOS 16.4 ou mais recente). As chaves VAPID são criadas sozinhas em `data/vapid.json` (ou definidas em `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`); os dispositivos ficam em `data/notificacoes.json`. Precisa de HTTPS.

## Google e partilhas

- A página inicial leva os dados do restaurante para o Google (schema.org `Restaurant`: nome, morada, telefone, horário de take away, redes sociais), gerados pelo servidor a partir das definições atuais.
- Imagem de pré-visualização para WhatsApp/Facebook em `public/marca/partilha.jpg` (1200×630) e etiquetas Open Graph em `index.html`.
- `public/robots.txt` (esconde backoffice, páginas de pedido e API) e `public/sitemap.xml`.

## Fotos

As fotos dos pratos ficam em `public/fotos/` em JPG. Depois de juntar ou trocar fotos, corra `python3 scripts/fotos-webp.py`: cria a versão WebP (cerca de 1/3 mais leve), que o servidor envia aos navegadores que a aceitam. O `npm test` falha se faltar alguma WebP.

## Proteção de dados

- Política de privacidade em `public/privacidade.html` (PT/EN/ES/FR), com ligação no rodapé, junto ao botão de enviar e na página do pedido.
- Uma vez por dia o servidor apaga os dados pessoais (nome, contactos, observações, textos das mensagens e comprovativo) dos pedidos fechados com levantamento há mais de `diasGuardarDadosPessoais` dias (365 por omissão; 0 desliga). Ficam os pratos, valores e datas, para o histórico.

## Notas

- As encomendas ficam num ficheiro JSON. Chega para o volume de um restaurante; se for preciso mais, pode passar-se para uma base de dados.
- O pagamento é feito por MB WAY, fora do site, e validado à mão pelo comprovativo. Se o cliente não pagar dentro do prazo (contado a partir da mensagem enviada), o pedido aparece em "Pedidos a tratar" com o aviso de prazo ultrapassado.
- Contra pedidos falsos: no máximo 6 pedidos por hora por IP, 3 pedidos por aceitar por contacto e um campo invisível que só os robôs preenchem.
- Testes às regras dos pedidos: `npm test`.
- As regras dos pedidos estão em `lib/encomendas.js`, usadas tanto pelo servidor como pela demonstração.

## Demonstração sem servidor

`node demo/build.js` gera `demo/index.html`: o site, a página do pedido e o backoffice numa só página, com os dados guardados no browser. A palavra-passe do backoffice na demonstração é `demo`.

As fotografias dos pratos estão em `public/fotos/` (fotografias do restaurante, até 1200 px). No `config/menu.json`, cada prato com foto tem `imagem`; os pratos com opções podem ter `imagensOpcoes` (foto por opção). Pratos sem `imagem` aparecem sem fotografia.

## Servidor

O site está em https://primesushi.pt, num VPS com Apache à frente (modelo em `deploy/apache.conf`) e o serviço systemd `primesushi` (`deploy/primesushi.service`) em `/opt/primesushi`, com o `.env` na mesma pasta (modelo em `deploy/env.exemplo`). Para atualizar:

```bash
cd /opt/primesushi
git pull                      # ou git fetch + git merge --ff-only do ramo com as alterações
npm ci --omit=dev             # só se mudaram as dependências
systemctl restart primesushi
```

## Cópia de segurança diária

`scripts/copia-diaria.js` corre todos os dias às 23:50 (hora de Lisboa), com o timer `deploy/primesushi-copia.timer`. Se nesse dia houve pedidos (feitos, alterados ou para levantar), cria `data/copias/primesushi-AAAA-MM-DD.tar.gz` com os pedidos, comprovativos, definições e bloqueios. Os utilizadores e as chaves ficam de fora. As cópias ficam guardadas 60 dias. O script envia por email para `COPIA_EMAIL` um resumo, o CSV dos pedidos do dia e o arquivo. Usa SMTP se `SMTP_HOST` estiver definido; senão, usa o sendmail do servidor. Para testar sem pedidos: `node scripts/copia-diaria.js --forcar`.

Instalação no servidor:

```bash
cp deploy/primesushi-copia.service deploy/primesushi-copia.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now primesushi-copia.timer
```
