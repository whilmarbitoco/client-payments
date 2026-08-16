import {
	and,
	count,
	countDistinct,
	desc,
	eq,
	gte,
	ilike,
	isNotNull,
	isNull,
	max,
	or,
	sum
} from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { db } from '$lib/server/db';
import {
	account,
	activityEvents,
	clients,
	files,
	projects,
	session,
	user
} from '$lib/server/db/schema';
import { calculateProjectFinancials } from '$lib/finance';
import { deleteFile } from '$lib/server/storage';

/**
 * Decides who may reach the operator console.
 *
 * The allowlist lives in the environment rather than the database on purpose:
 * nothing writable can grant privilege, so an attacker who can write rows still
 * cannot make themselves an admin. Changing the list means changing a deploy
 * variable.
 *
 * Read through `$env/dynamic/private` so the production image can still be
 * built without configuration, the same way `$lib/server/auth` does.
 *
 * An unset or empty `ADMIN_EMAILS` means no admin exists anywhere — the console
 * is a 404 for every account, which is the right default for a deployment that
 * has not deliberately named an operator.
 */
export function isAdminEmail(email: string | undefined | null): boolean {
	if (!email) return false;
	const allowed = (env.ADMIN_EMAILS ?? '')
		.split(',')
		.map((entry) => entry.trim().toLowerCase())
		.filter(Boolean);
	if (allowed.length === 0) return false;
	return allowed.includes(email.trim().toLowerCase());
}

// ------------------------------- Aggregates --------------------------------

/**
 * Everything the console reports about one account. Deliberately aggregate
 * only: no client names, project names or individual amounts. The operator
 * needs to know how the instance is doing, not what anyone's book says.
 */
export interface AccountStats {
	clients: number;
	projects: number;
	activeProjects: number;
	payments: number;
	trackedValueCents: number;
	collectedCents: number;
	outstandingCents: number;
	files: number;
	storageBytes: number;
	lastActivityAt: Date | null;
}

export interface AccountRow {
	id: string;
	name: string;
	email: string;
	providers: string[];
	createdAt: Date;
	suspendedAt: Date | null;
	stats: AccountStats;
}

export interface InstanceOverview {
	accounts: { total: number; active: number; suspended: number; newLast30Days: number };
	totals: AccountStats;
	recentSignups: Array<{
		id: string;
		name: string;
		email: string;
		createdAt: Date;
		suspendedAt: Date | null;
	}>;
}

function emptyStats(): AccountStats {
	return {
		clients: 0,
		projects: 0,
		activeProjects: 0,
		payments: 0,
		trackedValueCents: 0,
		collectedCents: 0,
		outstandingCents: 0,
		files: 0,
		storageBytes: 0,
		lastActivityAt: null
	};
}

/**
 * Folds every project in the instance into per-account totals.
 *
 * The money is deliberately computed in TypeScript rather than SQL. A project's
 * total depends on percentage adjustments applied against its own subtotal, and
 * `calculateProjectFinancials` is the one tested implementation of that rule —
 * a second copy in SQL would drift from it. The cost is bounded: this is a
 * fixed number of queries for the whole instance, not one per account.
 */
async function collectStats(): Promise<Map<string, AccountStats>> {
	const stats = new Map<string, AccountStats>();
	const forUser = (userId: string): AccountStats => {
		const existing = stats.get(userId);
		if (existing) return existing;
		const created = emptyStats();
		stats.set(userId, created);
		return created;
	};

	const projectRows = await db.query.projects.findMany({
		with: {
			client: { columns: { userId: true } },
			items: true,
			adjustments: true,
			payments: true
		}
	});

	for (const row of projectRows) {
		const entry = forUser(row.client.userId);
		entry.projects += 1;
		if (row.status === 'ACTIVE' || row.status === 'ON_HOLD') entry.activeProjects += 1;
		entry.payments += row.payments.length;

		// Cancelled projects are excluded from value the same way the user's own
		// dashboard excludes them, so the two never disagree.
		if (row.status === 'CANCELLED') continue;
		const financials = calculateProjectFinancials(row.items, row.adjustments, row.payments);
		entry.trackedValueCents += financials.totalCents;
		entry.collectedCents += financials.netPaidCents;
		entry.outstandingCents += financials.outstandingCents;
	}

	const clientCounts = await db
		.select({ userId: clients.userId, total: countDistinct(clients.id) })
		.from(clients)
		.groupBy(clients.userId);
	for (const row of clientCounts) forUser(row.userId).clients = Number(row.total);

	const storage = await db
		.select({
			userId: clients.userId,
			total: countDistinct(files.id),
			bytes: sum(files.sizeBytes)
		})
		.from(files)
		.innerJoin(projects, eq(files.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.groupBy(clients.userId);
	for (const row of storage) {
		const entry = forUser(row.userId);
		entry.files = Number(row.total);
		entry.storageBytes = Number(row.bytes ?? 0);
	}

	const activity = await db
		.select({ userId: clients.userId, last: max(activityEvents.createdAt) })
		.from(activityEvents)
		.innerJoin(projects, eq(activityEvents.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.groupBy(clients.userId);
	for (const row of activity) forUser(row.userId).lastActivityAt = row.last ?? null;

	return stats;
}

async function providersByUser(): Promise<Map<string, string[]>> {
	const rows = await db
		.selectDistinct({ userId: account.userId, providerId: account.providerId })
		.from(account);
	const map = new Map<string, string[]>();
	for (const row of rows) {
		const list = map.get(row.userId) ?? [];
		list.push(row.providerId);
		map.set(row.userId, list);
	}
	for (const list of map.values()) list.sort();
	return map;
}

export interface AccountFilters {
	search?: string;
	status?: 'all' | 'active' | 'suspended';
}

export async function listAccounts(filters: AccountFilters = {}): Promise<AccountRow[]> {
	const search = filters.search?.trim();
	const conditions = [];
	if (search) {
		const pattern = `%${search}%`;
		conditions.push(or(ilike(user.name, pattern), ilike(user.email, pattern)));
	}
	if (filters.status === 'active') conditions.push(isNull(user.suspendedAt));
	if (filters.status === 'suspended') conditions.push(isNotNull(user.suspendedAt));

	const users = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			createdAt: user.createdAt,
			suspendedAt: user.suspendedAt
		})
		.from(user)
		.where(conditions.length ? and(...conditions) : undefined)
		.orderBy(desc(user.createdAt));

	const [stats, providers] = await Promise.all([collectStats(), providersByUser()]);

	return users.map((row) => ({
		...row,
		providers: providers.get(row.id) ?? [],
		stats: stats.get(row.id) ?? emptyStats()
	}));
}

export async function getAccount(userId: string): Promise<AccountRow | null> {
	const rows = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			createdAt: user.createdAt,
			suspendedAt: user.suspendedAt
		})
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	const found = rows[0];
	if (!found) return null;

	const [stats, providers] = await Promise.all([collectStats(), providersByUser()]);
	return {
		...found,
		providers: providers.get(found.id) ?? [],
		stats: stats.get(found.id) ?? emptyStats()
	};
}

export async function getInstanceOverview(): Promise<InstanceOverview> {
	const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

	/*
	 * Three plain counts rather than one query with `filter (where …)` clauses.
	 * The single-query version is tidier SQL but Drizzle could not map its
	 * result, and the user table is small enough that this costs nothing.
	 */
	const [[totalRow], [suspendedRow], [recentRow]] = await Promise.all([
		db.select({ value: count() }).from(user),
		db.select({ value: count() }).from(user).where(isNotNull(user.suspendedAt)),
		db.select({ value: count() }).from(user).where(gte(user.createdAt, thirtyDaysAgo))
	]);

	const recentSignups = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			createdAt: user.createdAt,
			suspendedAt: user.suspendedAt
		})
		.from(user)
		.orderBy(desc(user.createdAt))
		.limit(10);

	const stats = await collectStats();
	const totals = emptyStats();
	for (const entry of stats.values()) {
		totals.clients += entry.clients;
		totals.projects += entry.projects;
		totals.activeProjects += entry.activeProjects;
		totals.payments += entry.payments;
		totals.trackedValueCents += entry.trackedValueCents;
		totals.collectedCents += entry.collectedCents;
		totals.outstandingCents += entry.outstandingCents;
		totals.files += entry.files;
		totals.storageBytes += entry.storageBytes;
	}

	const total = Number(totalRow?.value ?? 0);
	const suspended = Number(suspendedRow?.value ?? 0);

	return {
		accounts: {
			total,
			active: total - suspended,
			suspended,
			newLast30Days: Number(recentRow?.value ?? 0)
		},
		totals,
		recentSignups
	};
}

// ------------------------------- Suspension --------------------------------

export type SuspendResult = 'ok' | 'not_found' | 'email_mismatch' | 'is_admin' | 'already';

/**
 * Suspends an account and cuts it off immediately.
 *
 * `expectedEmail` is what the operator typed into the confirmation. The check
 * lives here rather than in the browser so it still holds with JavaScript
 * disabled — the typed value in the modal only enables the button.
 */
export async function suspendUser(userId: string, expectedEmail: string): Promise<SuspendResult> {
	const rows = await db
		.select({ id: user.id, email: user.email, suspendedAt: user.suspendedAt })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	const target = rows[0];
	if (!target) return 'not_found';
	if (target.suspendedAt) return 'already';
	if (expectedEmail.trim().toLowerCase() !== target.email.toLowerCase()) return 'email_mismatch';

	// Suspending an operator would lock the console against its own keeper, and
	// the allowlist lives outside the database so the app could not undo it.
	if (isAdminEmail(target.email)) return 'is_admin';

	await db.transaction(async (tx) => {
		await tx.update(user).set({ suspendedAt: new Date() }).where(eq(user.id, userId));
		// Ends open sessions now rather than at the suspended user's next request.
		await tx.delete(session).where(eq(session.userId, userId));
	});

	return 'ok';
}

export async function reinstateUser(userId: string): Promise<'ok' | 'not_found'> {
	const rows = await db.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
	if (!rows[0]) return 'not_found';
	await db.update(user).set({ suspendedAt: null }).where(eq(user.id, userId));
	return 'ok';
}

// -------------------------------- Deletion ---------------------------------

export type DeleteAccountResult = 'ok' | 'not_found' | 'email_mismatch' | 'is_admin';

/**
 * Permanently deletes an account and everything it owns.
 *
 * The database does most of the work: every table hangs off `user` by a
 * cascading foreign key, so removing the row takes clients, projects, payments,
 * files, notes, activity, sessions and OAuth links with it. What does not
 * cascade is the file *blobs* in object storage — those are keyed outside the
 * database — so their keys are gathered first and purged after the row is gone.
 *
 * Irreversible, so it is guarded the same way suspension is: `expectedEmail` is
 * what the operator typed, re-checked here rather than trusted to the browser,
 * and an operator account cannot be deleted at all.
 */
export async function deleteAccount(
	userId: string,
	expectedEmail: string
): Promise<DeleteAccountResult> {
	const rows = await db
		.select({ id: user.id, email: user.email })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	const target = rows[0];
	if (!target) return 'not_found';
	if (expectedEmail.trim().toLowerCase() !== target.email.toLowerCase()) return 'email_mismatch';

	// Deleting an operator would let the console erase its own keeper, and the
	// allowlist lives outside the database, so this must never be possible.
	if (isAdminEmail(target.email)) return 'is_admin';

	// Read the storage keys while the file rows still exist; the cascade is about
	// to remove them.
	const fileRows = await db
		.select({ key: files.storageKey })
		.from(files)
		.innerJoin(projects, eq(files.projectId, projects.id))
		.innerJoin(clients, eq(projects.clientId, clients.id))
		.where(eq(clients.userId, userId));

	await db.delete(user).where(eq(user.id, userId));

	// Best-effort, and deliberately after the row is gone: the database is the
	// source of truth, so a storage hiccup here must not leave a half-deleted
	// account behind. A leftover object is harmless; a resurrected account is not.
	for (const { key } of fileRows) {
		try {
			await deleteFile(key);
		} catch {
			// Already gone, or storage is unreachable. The account is deleted either way.
		}
	}

	return 'ok';
}
