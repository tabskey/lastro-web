# lastro-web

Front-end do Lastro: React 19 + Vite + TypeScript + Tailwind v4. Consome as APIs de clientes/autenticação, propostas e cartões por meio de um proxy same-origin.

## Requisitos

- Node 24+ e npm
- As três APIs rodando localmente (customers, proposals, cards), por exemplo via `docker compose` do repositório `lastro`

## Como rodar

```bash
npm ci
npm run dev
```

Abra **http://localhost:5173** (use `localhost`, não o IP): o cookie de refresh é `Secure` e só é aceito em `localhost` ou HTTPS.

## Proxy do Vite

Tudo em `/api/*` é encaminhado pelo Vite, mantendo a mesma origem (cookies passam sem alteração). Caminhos `/api/...` desconhecidos caem no catch-all `/api` (último da lista), que devolve o 404 real do backend em vez do `index.html` do SPA.

| Rota                  | API       | Padrão                  | Variável de ambiente |
|-----------------------|-----------|-------------------------|----------------------|
| `/api/v1/clientes`    | customers | `http://localhost:5171` | `CUSTOMERS_API_URL`  |
| `/api/v1/auth`        | customers | `http://localhost:5171` | `CUSTOMERS_API_URL`  |
| `/api/v1/propostas`   | proposals | `http://localhost:5172` | `PROPOSALS_API_URL`  |
| `/api/v1/cartoes`     | cards     | `http://localhost:5175` | `CARDS_API_URL`      |
| `/api` (demais caminhos)| customers | `http://localhost:5171` | `CUSTOMERS_API_URL`  |

As variáveis são lidas só pelo servidor de desenvolvimento (via `.env.local` ou ambiente) e não vão para o bundle. O mapa de rotas está em `proxy.config.ts`.

## Scripts

| Script               | O que faz                          |
|----------------------|------------------------------------|
| `npm run dev`        | servidor de desenvolvimento (5173) |
| `npm run build`      | `tsc -b` + build de produção       |
| `npm run preview`    | serve o build                      |
| `npm run lint`       | ESLint, sem warnings               |
| `npm run test`       | Vitest (uma execução)              |
| `npm run test:watch` | Vitest em modo watch               |

## Cliente HTTP

`apiFetch` (`src/api/http.ts`) envia o token só em memória; num 401 tenta `/auth/refresh` uma única vez (single-flight: chamadas concorrentes compartilham a mesma requisição, porque o servidor rotaciona o refresh token) e, se falhar, avisa que a sessão expirou.

## CI e cobertura

O GitHub Actions (`.github/workflows/ci.yml`) roda lint, type check, testes com cobertura, build e `docker build` da imagem nginx. O Vitest falha se linhas, funções, branches ou statements ficarem abaixo de **80%** (`npm run test -- --coverage`; relatório em `coverage/`). `src/main.tsx` e arquivos de configuração ficam fora da medição.

## Docker

```
docker build -t lastro-web .
docker run --rm -p 8080:8080 lastro-web
```

O nginx serve o build e encaminha `/api/*` com as mesmas rotas de `proxy.config.ts`. Roda como usuário não-root na porta 8080.

| Variável | Padrão |
| --- | --- |
| `CUSTOMERS_UPSTREAM` | `customers:8080` |
| `PROPOSALS_UPSTREAM` | `proposals:8080` |
| `CARDS_UPSTREAM` | `cards:8080` |

Os valores são `host:port`. O nginx resolve os nomes na inicialização, então os backends precisam ser resolvíveis quando o contêiner sobe.

CSP: `script-src 'self'` não permite scripts inline. O bootstrap do tema fica em `public/theme-init.js`; não adicione `<script>` inline ao `index.html`.

A integração com o compose fica no repositório `lastro`.
