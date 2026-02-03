# Simple Companies Sync

Projeto enxuto e didático para **sincronizar empresas** da HubSpot e **mesclar duplicadas por CNPJ**.  
Ideal como exemplo público de migração/limpeza de base.

## Visão Geral

Este projeto:
- Lê empresas da HubSpot (`/crm/v3/objects/companies`).
- Extrai a propriedade de CNPJ (ex: `cnpj_c`).
- Normaliza o CNPJ (apenas dígitos).
- Armazena em um SQLite local para análise rápida.
- Mescla duplicados no HubSpot com `merge` de empresas.

Sem múltiplas contas, sem complexidade extra. Um token, um fluxo.

## Requisitos

- Node.js 18+ (recomendado)
- Token de Private App da HubSpot com permissões para:
  - `crm.objects.companies.read`
  - `crm.objects.companies.write`

## Configuração

1. Copie o `.env.example` para `.env`
2. Preencha as variáveis

Exemplo:

```bash
PORT=3001
HUBSPOT_TOKEN=seu_token_aqui
HUBSPOT_BASE_URL=https://api.hubapi.com
HUBSPOT_COMPANY_CNPJ_PROPERTY=cnpj_c
SQLITE_PATH=./data.sqlite
RATE_LIMIT_DELAY_MS=220
```

## Instalação

```bash
npm install
```

## Testes

```bash
npm test
```

## Rodando o serviço

```bash
npm start
```

## Endpoints

**Health**
- `GET /health`
  - Retorna `{ status: "ok" }`

**Sincronização**
- `POST /sync/companies`
  - Sincroniza empresas do HubSpot para o SQLite local.
  - Body opcional:
    - `limit` (default: 100)
    - `maxPages` (default: 10)

Exemplo:

```bash
curl -X POST http://localhost:3001/sync/companies \
  -H "Content-Type: application/json" \
  -d '{"limit": 100, "maxPages": 5}'
```

**Mesclar duplicados**
- `POST /sync/companies/merge-duplicates`
  - Mescla duplicados usando `cnpj_digits`.
  - Query params:
    - `dry_run` (default: true)
    - `limit` (default: 50)

Exemplo:

```bash
curl -X POST "http://localhost:3001/sync/companies/merge-duplicates?dry_run=true&limit=20"
```

## Fluxo recomendado

1. Rode `POST /sync/companies` para popular o banco local.
2. Rode `POST /sync/companies/merge-duplicates?dry_run=true` para validar.
3. Quando estiver seguro, execute `dry_run=false`.

## Estrutura do Projeto

- `src/index.js`  
  Inicializa o servidor e registra as rotas.

- `src/routes/sync.js`  
  Rotas de sync e merge de duplicados.

- `src/services/hubspot.js`  
  Cliente simples da API da HubSpot.

- `src/db/database.js`  
  Persistência local em SQLite (sem ORM).

- `src/utils/cnpj.js`  
  Normalização de CNPJ.

## Lógica de Merge

Para cada CNPJ duplicado:
- Escolhe o **primary** pelo `hubspot_id` numérico mais alto.
- Mescla os demais usando a API do HubSpot.
- `dry_run=true` simula tudo sem executar o merge.

## Boas Práticas Adotadas

- Config centralizada com validação mínima.
- Separação clara por camadas (routes, services, db, utils).
- Comentários estratégicos para facilitar manutenção.
- Logs estruturados (`pino`).
- Controle simples de rate limit.

## Limitações Intencionais

- Não há fila nem execução paralela.
- Sem múltiplas contas (por design).
- SQLite local (fácil de rodar e demonstrar).

## Próximos Passos (opcional)

- Relatório exportável em CSV.
- Métricas de execução e auditoria.
- Pipeline de validação mais forte de CNPJ.

---

Se quiser, posso adicionar testes e uma etapa de CI simples para deixar o repositório ainda mais profissional.
