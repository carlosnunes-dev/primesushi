# Prime Sushi · Encomendas take away

Site para os clientes do Prime Sushi (Albufeira) encomendarem take away: escolhem os pratos do menu, o dia e a hora de levantamento, deixam o nome e o telemóvel e recebem um número de encomenda. O pagamento é feito no restaurante, no levantamento.

O restaurante acompanha as encomendas numa página própria (`/admin.html`), protegida por palavra-passe, onde pode marcar cada encomenda como *em preparação*, *pronta*, *levantada* ou *cancelada*. A página atualiza sozinha a cada 20 segundos e dá um aviso sonoro quando chega uma encomenda nova.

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
| `DATA_FILE` | Ficheiro onde as encomendas são guardadas | `data/encomendas.json` |

## O que se configura

- **`config/menu.json`**: categorias, pratos, preços, descrições, etiquetas (`vegan`, `vegetariano`, `picante`) e opções obrigatórias (por exemplo gyoza a vapor ou frita, acompanhamento do bentō, sabor do mochi). O menu foi transcrito das fotos do menu publicado em 18/07/2025.
- **`config/restaurante.json`**: morada, telefone, email, Instagram, horário de take away por dia da semana, dias fechados (`"diasFechados": ["2026-12-25"]`), tempo mínimo de preparação, intervalo entre horas de levantamento, número máximo de encomendas por intervalo e taxa de embalagem por encomenda.

> ⚠️ Morada, telefone, email e horário estão com **marcadores a confirmar**. Têm de ser substituídos pelos dados reais antes de o site ir para o ar.

Depois de alterar um ficheiro de configuração, reinicie o servidor.

## Notas

- As encomendas ficam num ficheiro JSON. Chega para o volume de um restaurante; se for preciso mais, pode passar-se para uma base de dados.
- Não há pagamento online nem envio de SMS/email de confirmação nesta versão.
