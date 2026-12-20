import { app } from './app.js';
import { config } from './config/env.js';
import { pool } from './db/pool.js';

const server = app.listen(config.API_PORT, '127.0.0.1', () => {
  console.info(`CampusOS API listening on http://127.0.0.1:${config.API_PORT}`);
});

const shutdown = (signal: NodeJS.Signals) => {
  console.info(`Received ${signal}; shutting down the API`);

  server.close((serverError) => {
    if (serverError) {
      console.error('Failed to close the HTTP server cleanly', serverError);
      process.exitCode = 1;
    }

    void pool
      .end()
      .catch((error: unknown) => {
        console.error('Failed to close the PostgreSQL pool cleanly', error);
        process.exitCode = 1;
      });
  });
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
