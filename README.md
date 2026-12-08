# Prime Sushi · Encomendas take away

Site para os clientes do Prime Sushi (Albufeira) pedirem take away, com um backoffice para o restaurante gerir os pedidos.

## Como funciona

1. **O cliente faz o pedido** no site: escolhe os pratos, o dia e a hora de levantamento, e deixa o nome e o telemóvel. Recebe logo um **SMS com um link** para acompanhar o pedido, sem criar conta.
2. **O restaurante aceita ou recusa** no backoffice (`/admin.html`). Ao aceitar, confirma a hora pedida ou propõe outra, e pode juntar uma nota.
3. **O cliente recebe um SMS** com a hora e o link. Na página do pedido escolhe: **paga** (MB WAY ou transferência) e **envia o comprovativo**, ou **recusa** e cancela o pedido.
4. **O restaurante verifica o comprovativo**, confirma o pagamento e a hora de entrega (pode ainda ajustá-la). O cliente recebe o SMS de confirmação.
5. No separador **Horários** do backoffice, o restaurante altera o horário de funcionamento, marca períodos de férias (que desaparecem sozinhos depois de passarem) e bloqueia blocos de 15 minutos (um a um, por período ou o dia todo). Os clientes só veem as horas livres. A lotação por bloco define-se em `encomendasPorIntervalo`.
6. No backoffice, a encomenda passa por *em preparação*, *pronta* (com SMS ao cliente) e *levantada*.

Cada SMS leva o link do pedido. O backoffice também tem botões para reenviar a mensagem por WhatsApp (abre o WhatsApp com o texto pronto) e mostra o histórico de cada encomenda e os SMS enviados.

## Como pôr a correr

Requer Node.js 18 ou mais recente.

```bash
npm install
ADMIN_PASSWORD="uma-palavra-passe-forte" npm start
```

O site fica em `http://localhost:3000` e a área do restaurante em `http://localhost:3000/admin.html`.

Variáveis de ambiente:

| Variável | Para que serve | Por omissão |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Palavra-passe da área do restaurante. Sem ela, a área fica desativada. | (nenhuma) |
| `PORT` | Porta do servidor | `3000` |
| `DATA_FILE` | Ficheiro onde as encomendas são guardadas (os comprovativos ficam na pasta `comprovativos` ao lado) | `data/encomendas.json` |
| `PUBLIC_URL` | Endereço público do site, usado nos links dos SMS | `http://localhost:PORT` |
| `SMS_PROVIDER` | `twilio` para enviar SMS reais. Sem isto, os SMS ficam só registados no backoffice (modo simulado). | (simulado) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Credenciais e remetente da conta Twilio | |

## O que se configura

- **`config/menu.json`**: categorias, pratos, preços, descrições, etiquetas (`vegan`, `vegetariano`, `picante`) e opções obrigatórias (por exemplo gyoza a vapor ou frita, acompanhamento do bentō, sabor do mochi). O menu foi transcrito das fotos do menu publicado em 18/07/2025.
- **`config/restaurante.json`**: dados de pagamento (MB WAY, IBAN, titular, prazo), morada, telefone, email, Instagram, horário de take away por dia da semana, dias fechados (`"diasFechados": ["2026-12-25"]`), tempo mínimo de preparação, intervalo entre horas de levantamento, número máximo de encomendas por intervalo e taxa de embalagem por encomenda.

> ⚠️ Morada, telefone, email e horário estão com **marcadores a confirmar**. Têm de ser substituídos pelos dados reais antes de o site ir para o ar.

Depois de alterar um ficheiro de configuração, reinicie o servidor.

## Notificações do backoffice

No backoffice, o botão "Ativar notificações" regista o dispositivo para notificações push (Web Push): pedido novo, comprovativo recebido e pedido cancelado pelo cliente. Chegam mesmo com o backoffice fechado (Chrome/Edge/Firefox no computador e Android; no iPhone/iPad é preciso adicionar o backoffice ao ecrã principal, iOS 16.4 ou mais recente). As chaves VAPID são criadas sozinhas em `data/vapid.json` (ou definidas em `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`); os dispositivos ficam em `data/notificacoes.json`. Precisa de HTTPS.

## Notas

- As encomendas ficam num ficheiro JSON. Chega para o volume de um restaurante; se for preciso mais, pode passar-se para uma base de dados.
- O pagamento é feito por MB WAY ou transferência, fora do site, e validado à mão pelo comprovativo.
- As regras dos pedidos estão em `lib/encomendas.js`, usadas tanto pelo servidor como pela demonstração.

## Demonstração sem servidor

`node demo/build.js` gera `demo/index.html`: o site, a página do pedido e o backoffice numa só página, com os dados guardados no browser e SMS simulados. A palavra-passe do backoffice na demonstração é `demo`.

As fotografias dos pratos (`public/img/`) não estão no repositório: são ilustrativas e vêm de sites de terceiros. `demo/importar_fotos.py` volta a gerá-las a partir da pasta original.
