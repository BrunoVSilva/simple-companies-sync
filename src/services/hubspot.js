const axios = require('axios');
const Bottleneck = require('bottleneck');
const pino = require('pino');
const { env } = require('../config/env');

const logger = pino({ name: 'hubspot' });

/**
 * Bottleneck - Rate Limiter
 * 
 * HubSpot API Limits (Private Apps):
 * - 100 requests per 10 seconds (burst)
 * - 150.000 requests per day
 * 
 * Configuração conservadora para evitar 429 (Too Many Requests):
 * - maxConcurrent: Limita requisições simultâneas (evita burst excessivo)
 * - minTime: Intervalo mínimo entre requisições (~9 req/s = 90 em 10s)
 * - reservoir: "Tanque" de requisições disponíveis no período
 * - reservoirRefreshAmount: Quantas requisições são repostas
 * - reservoirRefreshInterval: Período de reposição em ms
 */
const limiter = new Bottleneck({
  maxConcurrent: 5,           // Máximo de 5 chamadas simultâneas
  minTime: 110,               // ~110ms entre chamadas = ~9 req/s (margem de segurança)
  reservoir: 90,              // 90 requisições disponíveis por ciclo
  reservoirRefreshAmount: 90, // Repõe 90 requisições
  reservoirRefreshInterval: 10 * 1000, // A cada 10 segundos
});

// Eventos do limiter para observabilidade
limiter.on('failed', (error, jobInfo) => {
  logger.warn({ jobId: jobInfo.options.id, error: error.message }, 'Job failed in limiter');
});

limiter.on('depleted', () => {
  logger.warn('Rate limiter reservoir depleted, requests will be queued');
});

/**
 * Retry com Exponential Backoff
 * 
 * Estratégia de retry para erros recuperáveis:
 * - HTTP 429 (Rate Limited): Aguarda o tempo indicado no header Retry-After
 * - HTTP 5xx (Server Error): Retry com backoff exponencial (2^attempt segundos)
 * - Outros erros: Não faz retry (erro do cliente, dados inválidos, etc.)
 * 
 * @param {Function} fn - Função assíncrona a ser executada
 * @param {number} maxRetries - Número máximo de tentativas (padrão: 3)
 * @returns {Promise<any>} - Resultado da função ou throw no último erro
 */
async function withRetry(fn, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const status = error.response?.status;
      const isLastAttempt = attempt === maxRetries;

      // HTTP 429 - Rate Limited pelo HubSpot
      // O header Retry-After indica quantos segundos aguardar
      if (status === 429) {
        const retryAfter = parseInt(error.response.headers['retry-after'] || '1', 10);
        logger.warn(
          { attempt, retryAfter, maxRetries },
          'Rate limited by HubSpot, waiting before retry'
        );
        await sleep(retryAfter * 1000);
        continue;
      }

      // HTTP 5xx - Erro no servidor HubSpot (instabilidade temporária)
      // Backoff exponencial: 2s, 4s, 8s...
      if (status >= 500 && !isLastAttempt) {
        const delay = Math.pow(2, attempt) * 1000;
        logger.warn(
          { attempt, delay, status, maxRetries },
          'HubSpot server error, retrying with backoff'
        );
        await sleep(delay);
        continue;
      }

      // Erro não recuperável ou última tentativa - propaga o erro
      logger.error(
        { attempt, status, message: error.message },
        'Request failed, not retrying'
      );
      throw error;
    }
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Cliente HTTP com timeout e autenticação
const client = axios.create({
  baseURL: env.hubspotBaseUrl,
  timeout: 10000,
  headers: {
    Authorization: `Bearer ${env.hubspotToken}`,
    'Content-Type': 'application/json',
  },
});

/**
 * Lista empresas do HubSpot com paginação
 * 
 * Usa limiter.schedule() para enfileirar a requisição no rate limiter.
 * O Bottleneck garante que não ultrapassemos os limites da API.
 * 
 * @param {Object} params
 * @param {number} params.limit - Quantidade de registros por página (max 100)
 * @param {string} params.after - Cursor para paginação (ID do último registro)
 * @returns {Promise<Object>} - { results: Company[], paging: { next: { after } } }
 */
const listCompanies = async ({ limit, after }) => {
  const params = new URLSearchParams({
    limit: String(limit),
    archived: 'false',
    properties: env.cnpjProperty,
  });

  if (after) {
    params.set('after', String(after));
  }

  // schedule() enfileira a requisição respeitando os limites configurados
  // withRetry() adiciona resiliência contra erros temporários
  return limiter.schedule(() =>
    withRetry(async () => {
      const response = await client.get(`/crm/v3/objects/companies?${params.toString()}`);
      return response.data;
    })
  );
};

/**
 * Mescla duas empresas no HubSpot
 * 
 * A empresa secundária (objectIdToMerge) é absorvida pela primária (primaryObjectId).
 * Após o merge:
 * - A empresa secundária é deletada
 * - Um novo registro é criado com novo ID
 * - Associações e propriedades são combinadas (regras do HubSpot)
 * 
 * @param {Object} params
 * @param {string} params.primaryId - ID da empresa que será mantida
 * @param {string} params.secondaryId - ID da empresa que será absorvida
 * @returns {Promise<Object>} - Dados da empresa resultante do merge (com novo ID)
 */
const mergeCompanies = async ({ primaryId, secondaryId }) => {
  const payload = {
    primaryObjectId: primaryId,
    objectIdToMerge: secondaryId,
  };

  logger.info({ primaryId, secondaryId }, 'Merging companies');

  return limiter.schedule(() =>
    withRetry(async () => {
      const response = await client.post('/crm/v3/objects/companies/merge', payload);
      return response.data;
    })
  );
};

module.exports = {
  listCompanies,
  mergeCompanies,
};
