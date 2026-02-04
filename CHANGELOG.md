# Changelog

Todas as mudanças relevantes deste projeto serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/)
e este projeto segue de forma flexível o [Versionamento Semântico](https://semver.org/lang/pt-BR/).

---

## [Não Lançado]

### Adicionado
- Rate limiting da API do HubSpot usando Bottleneck
  - Limita requisições simultâneas
  - Controla a taxa de chamadas (~9 requisições/segundo)
  - Enfileira requisições quando o limite é atingido
  - Emite logs quando o limite é esgotado ou uma chamada falha
- Mecanismo de retry com backoff exponencial
  - Suporte a `429 Too Many Requests` com leitura do header `Retry-After`
  - Retry automático para erros `5xx` do servidor
  - Falha imediata para erros de cliente não recuperáveis
- Histórico de merges
  - Nova tabela `merge_history`
  - Armazena IDs primário, secundário e resultante do HubSpot
  - Índice por ID secundário para consultas rápidas
- Controle de status de empresas mescladas
  - Campo `merged_at` na tabela `companies`
  - Impede que empresas já mescladas sejam processadas novamente
- Melhorias na resposta da API de merge
  - Separação entre merges bem-sucedidos e falhas
  - Retorno de IDs com erro e mensagens associadas
- Nova dependência: `bottleneck` para rate limiting

### Alterado
- Lógica de escolha da empresa primária
  - Agora prioriza o **ID mais antigo do HubSpot**
  - Fallback usa o **`updated_at` mais antigo**
- Detecção de duplicados
  - Agora ignora empresas já marcadas como mescladas
- Responsabilidade de rate limiting
  - Removida lógica de `sleep` dos endpoints
  - Centralizada no serviço `hubspot.js`

### Segurança
- Melhorias no `.gitignore`
  - Ignora arquivos SQLite WAL e SHM
  - Exclui scripts de migração que podem conter dados sensíveis ou específicos de ambiente

---

## [0.1.0] - Lançamento Inicial
### Adicionado
- Sincronização de empresas do HubSpot para banco SQLite local
- Detecção de duplicados por CNPJ normalizado
- Lógica de merge entre empresas primária/secundária
- Endpoints REST para sincronização e mesclagem
- Logging básico com Pino
- Configuração via variáveis de ambiente
