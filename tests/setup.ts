import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

// Integration tests need the same DATABASE_URL the app uses.
if (existsSync('.env')) loadEnvFile('.env');
