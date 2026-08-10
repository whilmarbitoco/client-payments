import { loadEnvFile } from 'node:process';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../src/lib/server/db/schema';

loadEnvFile();
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const db = drizzle(sql, { schema });
const rows = await db
	.select({ id: schema.clients.id, name: schema.clients.name })
	.from(schema.clients);
console.log(JSON.stringify(rows));
process.exit(0);
