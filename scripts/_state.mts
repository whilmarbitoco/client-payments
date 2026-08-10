import { loadEnvFile } from 'node:process';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../src/lib/server/db/schema';

loadEnvFile();
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const db = drizzle(sql, { schema });
const rows = await db
	.select({ name: schema.clients.name, status: schema.clients.status })
	.from(schema.clients)
	.where(schema.clients.name.like('Test Client%'));
console.log(JSON.stringify(rows));
process.exit(0);
