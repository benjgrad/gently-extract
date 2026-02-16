// src/index.ts — Server startup. Imports config and pool. NOT imported by tests.
import { config } from './config';
import { pool } from './db/pool';
import { app } from './app';

// Make pool available to routes via app.locals
app.locals.pool = pool;

const port = config.port;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
