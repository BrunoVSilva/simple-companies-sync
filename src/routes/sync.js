const express = require('express');
const pino = require('pino');
const { env } = require('../config/env');
const hubspot = require('../services/hubspot');
const { normalizeCnpj } = require('../utils/cnpj');
const {
  getSyncState,
  setSyncState,
  upsertCompany,
  listDuplicateCnpjs,
  getCompaniesByIds,
  recordMerge,
  markCompaniesMerged,
} = require('../db/database');
const { pickPrimaryCompany } = require('../services/mergeLogic');

const logger = pino({ name: 'sync' });
const router = express.Router();

let isSyncing = false;

// Sincroniza empresas da HubSpot para o SQLite local.
router.post('/companies', async (req, res) => {
  if (isSyncing) {
    return res.status(409).json({ error: 'Sync already in progress.' });
  }

  const limit = Number.parseInt(req.body?.limit, 10) || 100;
  const maxPages = Number.parseInt(req.body?.maxPages, 10) || 10;
  const runId = new Date().toISOString();

  isSyncing = true;
  logger.info({ runId, limit, maxPages }, 'Starting companies sync');

  try {
    let after = getSyncState('last_company_id');
    let pages = 0;
    let total = 0;

    while (pages < maxPages) {
      const data = await hubspot.listCompanies({ limit, after });
      const companies = data.results || [];

      if (companies.length === 0) {
        break;
      }

      companies.forEach((company) => {
        const cnpjRaw = company.properties?.[env.cnpjProperty] || null;
        const now = new Date().toISOString();
        upsertCompany({
          hubspot_id: company.id,
          cnpj_raw: cnpjRaw,
          cnpj_digits: normalizeCnpj(cnpjRaw),
          created_at: now,
          updated_at: now,
        });
      });

      total += companies.length;
      pages += 1;

      const lastId = companies[companies.length - 1]?.id;
      if (!lastId || lastId === after) {
        break;
      }

      after = lastId;
      setSyncState('last_company_id', after);

      if (!data.paging?.next?.after) {
        break;
      }

      // Rate limiting agora é gerenciado pelo Bottleneck em hubspot.js
    }

    return res.json({ message: 'Sync completed.', total, pages, last_after: after });
  } catch (error) {
    logger.error({ err: error }, 'Error syncing companies');
    return res.status(500).json({ error: 'Failed to sync companies.' });
  } finally {
    isSyncing = false;
  }
});

// Mescla empresas duplicadas por CNPJ.
// `dry_run=true` permite validar o que seria mesclado sem executar no HubSpot.
router.post('/companies/merge-duplicates', async (req, res) => {
  const dryRun = String(req.query?.dry_run || 'true') === 'true';
  const limit = Number.parseInt(req.query?.limit, 10) || 50;

  const duplicates = listDuplicateCnpjs();
  const batch = duplicates.slice(0, limit);

  const results = [];

  for (const duplicate of batch) {
    const ids = duplicate.hubspot_ids.split(',');
    const companies = getCompaniesByIds(ids);

    if (companies.length < 2) {
      continue;
    }

    const primary = pickPrimaryCompany(companies);
    const secondaryIds = companies
      .filter((company) => company.hubspot_id !== primary.hubspot_id)
      .map((company) => company.hubspot_id);

    const mergedIds = [];
    const failedIds = [];

    if (!dryRun) {
      for (const secondaryId of secondaryIds) {
        try {
          const mergeResult = await hubspot.mergeCompanies({
            primaryId: primary.hubspot_id,
            secondaryId,
          });

          // Captura o novo ID retornado pelo HubSpot (se disponível)
          const newId = mergeResult?.id || null;

          // Registra o merge no histórico
          recordMerge({
            cnpjDigits: duplicate.cnpj_digits,
            primaryId: primary.hubspot_id,
            secondaryId,
            newId,
          });

          mergedIds.push(secondaryId);
          // Rate limiting agora é gerenciado pelo Bottleneck em hubspot.js
        } catch (error) {
          logger.error(
            { err: error, primaryId: primary.hubspot_id, secondaryId },
            'Failed to merge company'
          );
          failedIds.push({ id: secondaryId, error: error.message });
        }
      }

      // Marca todas as empresas envolvidas como merged (primária + secundárias bem-sucedidas)
      if (mergedIds.length > 0) {
        const allMergedIds = [primary.hubspot_id, ...mergedIds];
        markCompaniesMerged(allMergedIds);
      }
    }

    results.push({
      cnpj_digits: duplicate.cnpj_digits,
      primary_id: primary.hubspot_id,
      merged_ids: dryRun ? secondaryIds : mergedIds,
      failed_ids: dryRun ? [] : failedIds,
      dry_run: dryRun,
    });
  }

  return res.json({ processed: results.length, results });
});

module.exports = router;
