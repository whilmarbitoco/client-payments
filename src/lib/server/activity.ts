import { activityEvents } from '$lib/server/db/schema';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type { ActivityVisibility } from '$lib/types';
import type * as schema from '$lib/server/db/schema';

/**
 * Accepts either the root database handle or an open transaction, so activity
 * always lands in the same transaction as the mutation it describes.
 */
type Db = Pick<PostgresJsDatabase<typeof schema>, 'insert'>;

export const ACTIVITY_EVENTS = {
	PROJECT_CREATED: 'PROJECT_CREATED',
	PROJECT_UPDATED: 'PROJECT_UPDATED',
	PROJECT_COMPLETED: 'PROJECT_COMPLETED',
	PROJECT_PAUSED: 'PROJECT_PAUSED',
	PROJECT_RESUMED: 'PROJECT_RESUMED',
	PROJECT_CANCELLED: 'PROJECT_CANCELLED',
	PROJECT_STATUS_CHANGED: 'PROJECT_STATUS_CHANGED',
	DELIVERY_DATE_CHANGED: 'DELIVERY_DATE_CHANGED',
	MILESTONE_CREATED: 'MILESTONE_CREATED',
	MILESTONE_UPDATED: 'MILESTONE_UPDATED',
	MILESTONE_COMPLETED: 'MILESTONE_COMPLETED',
	MILESTONE_REOPENED: 'MILESTONE_REOPENED',
	PAYMENT_CREATED: 'PAYMENT_CREATED',
	PAYMENT_UPDATED: 'PAYMENT_UPDATED',
	PAYMENT_VOIDED: 'PAYMENT_VOIDED',
	PAYMENT_PROOF_UPLOADED: 'PAYMENT_PROOF_UPLOADED',
	SCHEDULE_CREATED: 'SCHEDULE_CREATED',
	SCHEDULE_UPDATED: 'SCHEDULE_UPDATED',
	SCHEDULE_CANCELLED: 'SCHEDULE_CANCELLED',
	FILE_UPLOADED: 'FILE_UPLOADED',
	NOTE_ADDED: 'NOTE_ADDED',
	NOTE_UPDATED: 'NOTE_UPDATED',
	NOTE_DELETED: 'NOTE_DELETED',
	ITEM_UPDATED: 'ITEM_UPDATED',
	ADJUSTMENT_UPDATED: 'ADJUSTMENT_UPDATED',
	PUBLIC_SHARING_ENABLED: 'PUBLIC_SHARING_ENABLED',
	PUBLIC_SHARING_DISABLED: 'PUBLIC_SHARING_DISABLED',
	PUBLIC_SHARING_REGENERATED: 'PUBLIC_SHARING_REGENERATED'
} as const;

export type ActivityEventType = keyof typeof ACTIVITY_EVENTS;

interface CreateActivityInput {
	projectId: string;
	eventType: ActivityEventType;
	description: string;
	visibility?: ActivityVisibility;
	metadata?: Record<string, unknown>;
}

/**
 * Records an activity event. Always call inside the same transaction as the
 * mutation it describes so the audit trail stays consistent.
 */
export async function createActivity(tx: Db, input: CreateActivityInput): Promise<void> {
	await tx.insert(activityEvents).values({
		projectId: input.projectId,
		eventType: input.eventType,
		description: input.description,
		visibility: input.visibility ?? 'INTERNAL',
		metadata: input.metadata ?? {}
	});
}
