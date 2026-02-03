const express = require('express');
const pino = require('pino');
const { env } = require('./config/env');
const { createTables } = require('./db/database');
const syncRoutes = require('./routes/sync');
const healthRoutes = require('./routes/health');

const logger = pino({ name: 'api' });

const app = express();
// JSON payloads com tamanho padrão do Express são suficientes para este caso de uso.
app.use(express.json());

// Garante que o schema local exista antes de aceitar requests.
createTables();

// Rotas públicas básicas.
app.use('/health', healthRoutes);
app.use('/sync', syncRoutes);

// Handler centralizado para evitar vazamento de detalhes internos.
app.use((err, req, res, next) => {
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(env.port, () => {
  logger.info({ port: env.port }, 'Server started');
});
