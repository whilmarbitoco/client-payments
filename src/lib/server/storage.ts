import { env } from '$env/dynamic/private';
import {
	S3Client,
	PutObjectCommand,
	GetObjectCommand,
	DeleteObjectCommand
} from '@aws-sdk/client-s3';

let client: S3Client | null = null;

function bucket(): string {
	if (!env.S3_BUCKET) throw new Error('S3_BUCKET is not configured');
	return env.S3_BUCKET;
}

function s3(): S3Client {
	if (client) return client;
	const endpoint = env.S3_ENDPOINT;
	client = new S3Client({
		region: env.S3_REGION || 'us-east-1',
		endpoint: endpoint || undefined,
		forcePathStyle: Boolean(endpoint),
		credentials: {
			accessKeyId: env.S3_ACCESS_KEY_ID || 'minioadmin',
			secretAccessKey: env.S3_SECRET_ACCESS_KEY || 'minioadmin'
		}
	});
	return client;
}

export interface StoredFile {
	body: Buffer;
	contentType: string;
}

export async function uploadFile(options: {
	key: string;
	body: Buffer;
	contentType: string;
}): Promise<void> {
	await s3().send(
		new PutObjectCommand({
			Bucket: bucket(),
			Key: options.key,
			Body: options.body,
			ContentType: options.contentType
		})
	);
}

export async function getFile(key: string): Promise<StoredFile | null> {
	try {
		const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
		if (!res.Body) return null;
		const buffer = Buffer.from(await res.Body.transformToByteArray());
		return { body: buffer, contentType: res.ContentType ?? 'application/octet-stream' };
	} catch (error) {
		if (isNoSuchKeyError(error)) return null;
		throw error;
	}
}

export async function deleteFile(key: string): Promise<void> {
	await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

function isNoSuchKeyError(error: unknown): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		'$metadata' in error &&
		(error as { name?: string }).name === 'NoSuchKey'
	);
}

/** Builds a storage key from a project id and file id. */
export function storageKey(projectId: string, fileId: string): string {
	return `${projectId}/${fileId}`;
}
