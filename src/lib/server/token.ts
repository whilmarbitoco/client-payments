import { randomBytes } from 'node:crypto';

/** Generates a high-entropy public token (~144 bits) for public project links. */
export function generatePublicToken(): string {
	return randomBytes(18).toString('base64url');
}
