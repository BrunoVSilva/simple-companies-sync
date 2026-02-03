const axios = require('axios');
const pino = require('pino');
const { env } = require('../config/env');

const logger = pino({ name: 'hubspot' });

// Cliente HTTP simples, com timeout e autenticação padrão para o token do HubSpot.
const client = axios.create({
  baseURL: env.hubspotBaseUrl,
  timeout: 10000,
  headers: {
    Authorization: `Bearer ${env.hubspotToken}`,
    'Content-Type': 'application/json',
  },
});

const listCompanies = async ({ limit, after }) => {
  // Listagem paginada simples usando "after".
  const params = new URLSearchParams({
    limit: String(limit),
    archived: 'false',
    properties: env.cnpjProperty,
  });

  if (after) {
    params.set('after', String(after));
  }

  const response = await client.get(`/crm/v3/objects/companies?${params.toString()}`);
  return response.data;
};

const mergeCompanies = async ({ primaryId, secondaryId }) => {
  const payload = {
    primaryObjectId: primaryId,
    objectIdToMerge: secondaryId,
  };

  logger.info({ primaryId, secondaryId }, 'Merging companies');
  const response = await client.post('/crm/v3/objects/companies/merge', payload);
  return response.data;
};

module.exports = {
  listCompanies,
  mergeCompanies,
};
