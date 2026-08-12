import { and, asc, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { db } from '$lib/server/db';
import {
	activityEvents,
	adjustments,
	clients,
	files,
	milestones,
	paymentSchedules,
	projectItems,
	projectNotes,
	projects
} from '$lib/server/db/schema';
import { createActivity } from '$lib/server/activity';
import { calculateDeliveryStatus, type DeliveryInfo } from '$lib/server/delivery';
import { calculateProjectFinancials, type ProjectFinancials } from '$lib/server/finance';
import { calculateProjectProgress, type MilestoneLike } from '$lib/server/progress';
import { calculateScheduleStatuses, type ScheduleStatusInfo } from '$lib/server/schedule';
import { calculateCollection, type CollectionInfo } from '$lib/server/collection';
import { generatePublicToken } from '$lib/server/token';
import { getToday } from '$lib/server/time';
import { isUuid, ownedClient } from '$lib/server/ownership';
import { formatDate } from '$lib/utils/dates';
import type { payments } from '$lib/server/db/schema';
import type { DeliveryStatus, PaymentStatus, ProjectStatus } from '$lib/types';
import type { ProjectCreateValues, ProjectFormValues } from '$lib/validation/projects';

type ProjectRow = typeof projects.$inferSelect;
type ProjectItemRow = typeof projectItems.$inferSelect;
type AdjustmentRow = typeof adjustments.$inferSelect;
type PaymentRow = typeof payments.$inferSelect;
type ScheduleRow = typeof paymentSchedules.$inferSelect;
type MilestoneRow = typeof milestones.$inferSelect;
type FileRow = typeof files.$inferSelect;
type ActivityRow = typeof activityEvents.$inferSelect;
type NoteRow = typeof projectNotes.$inferSelect;
type ClientRow = typeof clients.$inferSelect;

/**
 * A project row with its financial/delivery/progress data attached.
 * All derived values are computed server-side; nothing here is stored.
 */
export interface EnrichedProject extends ProjectRow {
	financials: ProjectFinancials;
	delivery: DeliveryInfo;
	progress: { percent: number | null; completed: number; total: number };
	/** How late the money is — see `$lib/server/collection`. */
	collection: CollectionInfo;
}

/**
 * A project row as loaded with its related records. Callers pass the result of a
 * `db.query.projects.findFirst({ with: { items, adjustments, payments, milestones } })`.
 */
export interface ProjectRowWithData extends ProjectRow {
	items?: ProjectItemRow[];
	adjustments?: AdjustmentRow[];
	payments?: PaymentRow[];
	milestones?: MilestoneLike[];
	schedules?: ScheduleRow[];
}

/**
 * Enriches a project row with server-derived financials, delivery status, and
 * progress. Uses the exact DB row types so derived values can never drift from
 * the underlying records.
 */
export function enrichProject(row: ProjectRowWithData, today: string): EnrichedProject {
	const financials = calculateProjectFinancials(
		row.items ?? [],
		row.adjustments ?? [],
		row.payments ?? []
	);
	const delivery = calculateDeliveryStatus(row, today);
	const progress = calculateProjectProgress(row.milestones ?? []);
	const collection = calculateCollection({
		payments: row.payments ?? [],
		schedules: row.schedules ?? [],
		outstandingCents: financials.outstandingCents,
		startDate: row.startDate,
		today
	});

	return { ...row, financials, delivery, progress, collection };
}

/**
 * The origin public share links are built from. Behind a reverse proxy the
 * request origin is the internal one, so the configured value wins.
 */
export function publicOrigin(requestOrigin: string): string {
	return env.PUBLIC_ORIGIN || env.ORIGIN || requestOrigin;
}

// --------------------------------- Queries ---------------------------------

/** Subquery of the client ids owned by a user; the basis of every access check. */
function ownedClientIds(userId: string) {
	return db.select({ id: clients.id }).from(clients).where(eq(clients.userId, userId));
}

export interface ProjectListFilters {
	search?: string;
	clientId?: string;
	status?: ProjectStatus;
	deliveryStatus?: DeliveryStatus;
	paymentStatus?: PaymentStatus;
	page?: number;
	pageSize?: number;
}

export interface ProjectListItem extends EnrichedProject {
	client: Pick<ClientRow, 'id' | 'name' | 'company'>;
}

export interface ProjectListResult {
	projects: ProjectListItem[];
	total: number;
	page: number;
	pageSize: number;
	pageCount: number;
}

/**
 * Lists a user's projects. Database-backed filters run in SQL; filters over
 * derived values (delivery/payment status) are applied after enrichment because
 * those values are intentionally not stored.
 */
export async function listProjects(
	userId: string,
	filters: ProjectListFilters = {}
): Promise<ProjectListResult> {
	const { search, clientId, status, deliveryStatus, paymentStatus } = filters;
	const page = Math.max(1, filters.page ?? 1);
	const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 25));

	const rows = await db.query.projects.findMany({
		where: (p) =>
			and(
				inArray(p.clientId, ownedClientIds(userId)),
				clientId && isUuid(clientId) ? eq(p.clientId, clientId) : undefined,
				status ? eq(p.status, status) : undefined,
				search ? or(ilike(p.name, `%${search}%`), ilike(p.description, `%${search}%`)) : undefined
			),
		orderBy: (p) => [desc(p.createdAt)],
		with: {
			client: { columns: { id: true, name: true, company: true } },
			items: true,
			adjustments: true,
			payments: true,
			milestones: true,
			// Needed for the collection urgency signal, not for the totals.
			schedules: true
		}
	});

	const today = getToday();
	let enriched: ProjectListItem[] = rows.map((row) => ({
		...enrichProject(row, today),
		client: row.client
	}));

	if (deliveryStatus) enriched = enriched.filter((p) => p.delivery.status === deliveryStatus);
	if (paymentStatus)
		enriched = enriched.filter((p) => p.financials.paymentStatus === paymentStatus);

	const total = enriched.length;
	const pageCount = Math.max(1, Math.ceil(total / pageSize));
	const current = Math.min(page, pageCount);
	const start = (current - 1) * pageSize;

	return {
		projects: enriched.slice(start, start + pageSize),
		total,
		page: current,
		pageSize,
		pageCount
	};
}

export interface ProjectDetail {
	project: EnrichedProject;
	client: ClientRow;
	items: ProjectItemRow[];
	adjustments: AdjustmentRow[];
	schedules: (ScheduleRow & ScheduleStatusInfo)[];
	payments: (PaymentRow & { proof: FileRow | null })[];
	milestones: MilestoneRow[];
	files: FileRow[];
	notes: NoteRow[];
	activity: ActivityRow[];
	publicUrl: string | null;
	today: string;
}

/** Loads the full project workspace, or null when the user does not own it. */
export async function getProjectDetail(
	userId: string,
	projectId: string | undefined,
	origin: string
): Promise<ProjectDetail | null> {
	if (!isUuid(projectId)) return null;

	const row = await db.query.projects.findFirst({
		where: (p) => eq(p.id, projectId),
		with: {
			client: true,
			items: { orderBy: (i) => [asc(i.sortOrder), asc(i.createdAt)] },
			adjustments: { orderBy: (a) => [asc(a.sortOrder), asc(a.createdAt)] },
			schedules: { orderBy: (s) => [asc(s.sortOrder), asc(s.dueDate)] },
			payments: { orderBy: (p) => [desc(p.paymentDate), desc(p.createdAt)] },
			milestones: { orderBy: (m) => [asc(m.sortOrder), asc(m.createdAt)] },
			files: { orderBy: (f) => [desc(f.createdAt)] },
			// Pinned first, then newest.
			notes: { orderBy: (n) => [desc(n.pinnedAt), desc(n.createdAt)] },
			activityEvents: { orderBy: (e) => [desc(e.createdAt)], limit: 100 }
		}
	});

	if (!row || row.client.userId !== userId) return null;

	const today = getToday();
	const scheduleStatuses = calculateScheduleStatuses(row.schedules, row.payments, today);
	const statusById = new Map(scheduleStatuses.map((s) => [s.scheduleId, s]));

	const proofByPayment = new Map<string, FileRow>();
	for (const file of row.files) {
		if (file.paymentId && !proofByPayment.has(file.paymentId)) {
			proofByPayment.set(file.paymentId, file);
		}
	}

	return {
		project: enrichProject(row, today),
		client: row.client,
		items: row.items,
		adjustments: row.adjustments,
		schedules: row.schedules.map((s) => ({
			...s,
			...(statusById.get(s.id) ?? {
				scheduleId: s.id,
				allocatedCents: 0,
				status: 'PENDING' as const
			})
		})),
		payments: row.payments.map((p) => ({ ...p, proof: proofByPayment.get(p.id) ?? null })),
		milestones: row.milestones,
		files: row.files,
		notes: row.notes,
		activity: row.activityEvents,
		publicUrl:
			row.publicEnabled && row.publicToken
				? `${origin.replace(/\/$/, '')}/p/${row.publicToken}`
				: null,
		today
	};
}

/** Lightweight project options for pickers and filters. */
export async function listProjectOptions(userId: string) {
	return db
		.select({
			id: projects.id,
			name: projects.name,
			clientName: clients.name
		})
		.from(projects)
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(eq(clients.userId, userId))
		.orderBy(asc(clients.name), asc(projects.name));
}

// -------------------------------- Mutations --------------------------------

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Creates a project together with its pricing items, adjustments, milestones and
 * payment schedule in one transaction, then records the opening activity event.
 */
export async function createProject(
	userId: string,
	values: ProjectCreateValues
): Promise<string | null> {
	const clientId = await ownedClient(userId, values.project.clientId);
	if (!clientId) return null;

	return db.transaction(async (tx) => {
		const [project] = await tx
			.insert(projects)
			.values({
				clientId,
				name: values.project.name,
				description: values.project.description,
				startDate: values.project.startDate,
				agreedDeliveryDate: values.project.agreedDeliveryDate,
				actualCompletionDate: values.project.actualCompletionDate,
				status: values.project.status
			})
			.returning();

		if (values.items.length > 0) {
			await tx.insert(projectItems).values(
				values.items.map((item, index) => ({
					projectId: project.id,
					name: item.name,
					description: item.description,
					quantity: item.quantity,
					unitPriceCents: item.unitPrice,
					totalCents: item.quantity * item.unitPrice,
					sortOrder: index
				}))
			);
		}

		if (values.adjustments.length > 0) {
			await tx.insert(adjustments).values(
				values.adjustments.map((adjustment, index) => ({
					projectId: project.id,
					label: adjustment.label,
					type: adjustment.type,
					calcType: adjustment.calcType,
					valueBps: adjustment.valueBps,
					amountCents: adjustment.amountCents,
					sortOrder: index
				}))
			);
		}

		if (values.milestones.length > 0) {
			await tx.insert(milestones).values(
				values.milestones.map((milestone, index) => ({
					projectId: project.id,
					name: milestone.name,
					description: milestone.description,
					startDate: milestone.startDate,
					dueDate: milestone.dueDate,
					status: milestone.status,
					completedAt: milestone.status === 'COMPLETED' ? new Date() : null,
					sortOrder: index
				}))
			);
		}

		if (values.schedules.length > 0) {
			await tx.insert(paymentSchedules).values(
				values.schedules.map((schedule, index) => ({
					projectId: project.id,
					name: schedule.name,
					description: schedule.description,
					expectedAmountCents: schedule.expectedAmount,
					dueDate: schedule.dueDate,
					sortOrder: index
				}))
			);
		}

		await createActivity(tx, {
			projectId: project.id,
			eventType: 'PROJECT_CREATED',
			description: 'Project created',
			visibility: 'PUBLIC'
		});

		return project.id;
	});
}

/**
 * Updates a project header and records an activity event for each meaningful
 * change; status transitions and delivery-date moves are audited separately.
 */
export async function updateProject(
	userId: string,
	projectId: string,
	values: ProjectFormValues
): Promise<boolean> {
	if (!isUuid(projectId)) return false;

	const existing = await db.query.projects.findFirst({
		where: (p) => eq(p.id, projectId),
		with: { client: { columns: { userId: true } } }
	});
	if (!existing || existing.client.userId !== userId) return false;

	// Re-parenting a project must stay inside the same account.
	const clientId = await ownedClient(userId, values.clientId);
	if (!clientId) return false;

	await db.transaction(async (tx) => {
		await tx
			.update(projects)
			.set({
				clientId,
				name: values.name,
				description: values.description,
				startDate: values.startDate,
				agreedDeliveryDate: values.agreedDeliveryDate,
				actualCompletionDate: values.actualCompletionDate,
				status: values.status,
				updatedAt: new Date()
			})
			.where(eq(projects.id, projectId));

		await createActivity(tx, {
			projectId,
			eventType: 'PROJECT_UPDATED',
			description: 'Project details updated'
		});

		if (existing.agreedDeliveryDate !== values.agreedDeliveryDate) {
			await createActivity(tx, {
				projectId,
				eventType: 'DELIVERY_DATE_CHANGED',
				description: `Delivery date changed to ${formatDate(values.agreedDeliveryDate)}`,
				visibility: 'PUBLIC',
				metadata: { from: existing.agreedDeliveryDate, to: values.agreedDeliveryDate }
			});
		}

		if (existing.status !== values.status) {
			await recordStatusChange(tx, projectId, values.status);
		}
	});

	return true;
}

const STATUS_EVENTS = {
	COMPLETED: {
		eventType: 'PROJECT_COMPLETED',
		description: 'Project completed',
		visibility: 'PUBLIC'
	},
	ON_HOLD: {
		eventType: 'PROJECT_PAUSED',
		description: 'Project put on hold',
		visibility: 'INTERNAL'
	},
	ACTIVE: {
		eventType: 'PROJECT_RESUMED',
		description: 'Project is active',
		visibility: 'PUBLIC'
	},
	CANCELLED: {
		eventType: 'PROJECT_CANCELLED',
		description: 'Project cancelled',
		visibility: 'INTERNAL'
	},
	DRAFT: {
		eventType: 'PROJECT_STATUS_CHANGED',
		description: 'Project moved back to draft',
		visibility: 'INTERNAL'
	}
} as const;

async function recordStatusChange(tx: Tx, projectId: string, status: ProjectStatus): Promise<void> {
	const entry = STATUS_EVENTS[status];
	await createActivity(tx, {
		projectId,
		eventType: entry.eventType,
		description: entry.description,
		visibility: entry.visibility,
		metadata: { status }
	});
}

/** Changes only the project status; completing it stamps the completion date. */
export async function setProjectStatus(
	userId: string,
	projectId: string,
	status: ProjectStatus
): Promise<boolean> {
	if (!isUuid(projectId)) return false;
	const existing = await db.query.projects.findFirst({
		where: (p) => eq(p.id, projectId),
		with: { client: { columns: { userId: true } } }
	});
	if (!existing || existing.client.userId !== userId) return false;
	if (existing.status === status) return true;

	await db.transaction(async (tx) => {
		await tx
			.update(projects)
			.set({
				status,
				actualCompletionDate:
					status === 'COMPLETED'
						? (existing.actualCompletionDate ?? getToday())
						: existing.actualCompletionDate,
				updatedAt: new Date()
			})
			.where(eq(projects.id, projectId));
		await recordStatusChange(tx, projectId, status);
	});
	return true;
}

export type DeleteProjectResult = 'deleted' | 'not_found' | 'has_payments' | 'name_mismatch';

/**
 * Permanently deletes a project. Refused once money has been recorded against
 * it — financial history is never silently destroyed; cancel the project instead.
 */
export async function deleteProject(
	userId: string,
	projectId: string,
	/** Typed by the user to confirm. Checked here, beside the ownership check. */
	expectedName?: string
): Promise<DeleteProjectResult> {
	if (!isUuid(projectId)) return 'not_found';
	const existing = await db.query.projects.findFirst({
		where: (p) => eq(p.id, projectId),
		with: {
			client: { columns: { userId: true } },
			payments: { columns: { id: true, status: true } }
		}
	});
	if (!existing || existing.client.userId !== userId) return 'not_found';
	// Order matters: "this can never be deleted" is more useful than "you typed
	// the name wrong" when both are true.
	if (existing.payments.some((p) => p.status === 'ACTIVE')) return 'has_payments';
	if (expectedName !== undefined && expectedName.trim() !== existing.name) return 'name_mismatch';

	await db.delete(projects).where(eq(projects.id, projectId));
	return 'deleted';
}

// ----------------------------- Public sharing ------------------------------

export type SharingAction = 'enable' | 'disable' | 'regenerate';

export interface SharingResult {
	publicEnabled: boolean;
	publicToken: string | null;
}

const SHARING_EVENTS = {
	enable: { eventType: 'PUBLIC_SHARING_ENABLED', description: 'Public sharing enabled' },
	disable: { eventType: 'PUBLIC_SHARING_DISABLED', description: 'Public sharing disabled' },
	regenerate: { eventType: 'PUBLIC_SHARING_REGENERATED', description: 'Public link regenerated' }
} as const;

/**
 * Enables, disables, or rotates the public link. Regenerating always mints a new
 * high-entropy token, which immediately invalidates the previous URL.
 */
export async function updatePublicSharing(
	userId: string,
	projectId: string,
	action: SharingAction
): Promise<SharingResult | null> {
	if (!isUuid(projectId)) return null;
	const existing = await db.query.projects.findFirst({
		where: (p) => eq(p.id, projectId),
		with: { client: { columns: { userId: true } } }
	});
	if (!existing || existing.client.userId !== userId) return null;

	const next: SharingResult =
		action === 'disable'
			? { publicEnabled: false, publicToken: existing.publicToken }
			: action === 'regenerate'
				? { publicEnabled: true, publicToken: generatePublicToken() }
				: { publicEnabled: true, publicToken: existing.publicToken ?? generatePublicToken() };

	await db.transaction(async (tx) => {
		await tx
			.update(projects)
			.set({
				publicEnabled: next.publicEnabled,
				publicToken: next.publicToken,
				updatedAt: new Date()
			})
			.where(eq(projects.id, projectId));

		await createActivity(tx, { projectId, ...SHARING_EVENTS[action] });
	});

	return next;
}
