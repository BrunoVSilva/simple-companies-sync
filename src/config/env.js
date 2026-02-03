const dotenv = require('dotenv');

// Carrega variáveis do .env sem sobrepor as existentes.
dotenv.config();

// Mantemos a exigência mínima para evitar iniciar o servidor sem credenciais.
const required = ['HUBSPOT_TOKEN'];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  throw new Error(`Missing required env vars: ${missing.join(', ')}`);
}

const env = {
  // Porta do serviço HTTP
  port: parseInt(process.env.PORT, 10) || 3001,
  // Token de acesso privado do HubSpot (Private App)
  hubspotToken: process.env.HUBSPOT_TOKEN,
  // Base URL da API, caso precise apontar para outro ambiente.
  hubspotBaseUrl: process.env.HUBSPOT_BASE_URL || 'https://api.hubapi.com',
  // Propriedade customizada de CNPJ na empresa.
  cnpjProperty: process.env.HUBSPOT_COMPANY_CNPJ_PROPERTY || 'cnpj_c',
  // Caminho do SQLite local.
  sqlitePath: process.env.SQLITE_PATH || './data.sqlite',
  // Pausa entre chamadas para respeitar rate limits.
  rateLimitDelayMs: parseInt(process.env.RATE_LIMIT_DELAY_MS, 10) || 220,
};

module.exports = { env };
