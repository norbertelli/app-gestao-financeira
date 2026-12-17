import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

if (!global._postgresPool) {
  global._postgresPool = new Pool({
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: 10,
    connectionTimeoutMillis: 15000,
  });

  global._postgresPool.on('error', (err) => {
    console.error('Unexpected idle PostgreSQL client error:', err);
  });
}

export const pool = global._postgresPool;
export const db = drizzle(pool, { schema });
