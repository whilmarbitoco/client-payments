import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { clients } from '$lib/server/db/schema';
import { enrichProject, type EnrichedProject } from '$lib/server/projects';
import { listRecentPayments, type PaymentListRow } from '$lib/server/payments';
import { calculateScheduleStatuses } from '$lib/server/schedule';
import { getToday } from '$lib/server/time';
import type { ScheduleStatus } from '$lib/types';

export interface DashboardProject extends EnrichedProject {
	clientName: string;
}

export interface UpcomingPayment {
	projectId: string;
	projectName: string;
	clientName: string;
	name: string;
	dueDate: string | null;
	expectedCents: number;
	allocatedCents: number;
	status: ScheduleStatus;
}

export interface DashboardActivity {
	id: string;
	projectId: string;
	projectName: string;
	eventType: string;
	description: string;
	createdAt: Date;
}

export interface DashboardData {
	totals: {
		totalValueCents: number;
		collectedCents: number;
		outstandingCents: number;
		activeProjects: number;
		overdueProjects: number;
		totalProjects: number;
		totalClients: number;
	};
	upcomingDeliveries: DashboardProject[];
	upcomingPayments: UpcomingPayment[];
	overdueProjects: DashboardProject[];
	recentPayments: PaymentListRow[];
	recentActivity: DashboardActivity[];
	/** Age of the oldest past-due schedule entry across every project. */
	oldestOverdueDays: number;
	hasProjects: boolean;
	today: string;
}

/**
 * Builds the dashboard from the same derivation layer the project pages use, so
 * a headline figure can never disagree with the page it links to.
 */
export async function getDashboard(userId: string): Promise<DashboardData> {
	const today = getToday();

	const rows = await db.query.projects.findMany({
		where: (p) =>
			inArray(
				p.clientId,
				db.select({ id: clients.id }).from(clients).where(eq(clients.userId, userId))
			),
		with: {
			client: { columns: { id: true, name: true } },
			items: true,
			adjustments: true,
			payments: true,
			milestones: true,
			schedules: true
		}
	});

	const enriched: DashboardProject[] = rows.map((row) => ({
		...enrichProject(row, today),
		clientName: row.client.name
	}));

	let totalValueCents = 0;
	let collectedCents = 0;
	let outstandingCents = 0;
	let activeProjects = 0;

	for (const project of enriched) {
		if (project.status === 'CANCELLED') continue;
		totalValueCents += project.financials.totalCents;
		collectedCents += project.financials.netPaidCents;
		outstandingCents += project.financials.outstandingCents;
		if (project.status === 'ACTIVE' || project.status === 'ON_HOLD') activeProjects += 1;
	}

	const overdue = enriched
		.filter((p) => p.delivery.status === 'OVERDUE')
		.sort((a, b) => (a.agreedDeliveryDate ?? '').localeCompare(b.agreedDeliveryDate ?? ''));

	const upcomingDeliveries = enriched
		.filter((p) => p.delivery.status === 'ON_TRACK' || p.delivery.status === 'DUE_TODAY')
		.sort((a, b) => (a.agreedDeliveryDate ?? '').localeCompare(b.agreedDeliveryDate ?? ''))
		.slice(0, 5);

	const upcomingPayments: UpcomingPayment[] = [];
	for (const row of rows) {
		if (row.status === 'CANCELLED' || row.status === 'DRAFT') continue;
		const statuses = calculateScheduleStatuses(row.schedules, row.payments, today);
		const byId = new Map(statuses.map((s) => [s.scheduleId, s]));
		for (const schedule of row.schedules) {
			const info = byId.get(schedule.id);
			if (!info || info.status === 'PAID' || info.status === 'CANCELLED') continue;
			upcomingPayments.push({
				projectId: row.id,
				projectName: row.name,
				clientName: row.client.name,
				name: schedule.name,
				dueDate: schedule.dueDate,
				expectedCents: schedule.expectedAmountCents,
				allocatedCents: info.allocatedCents,
				status: info.status
			});
		}
	}
	upcomingPayments.sort((a, b) => {
		if (a.status === 'OVERDUE' && b.status !== 'OVERDUE') return -1;
		if (b.status === 'OVERDUE' && a.status !== 'OVERDUE') return 1;
		return (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31');
	});

	const projectIds = rows.map((r) => r.id);
	const projectNames = new Map(rows.map((r) => [r.id, r.name]));

	const [recentPayments, activity, clientCount] = await Promise.all([
		listRecentPayments(userId, 5),
		projectIds.length > 0
			? db.query.activityEvents.findMany({
					where: (e) => inArray(e.projectId, projectIds),
					orderBy: (e) => [desc(e.createdAt)],
					limit: 5
				})
			: Promise.resolve([]),
		db.select({ id: clients.id }).from(clients).where(eq(clients.userId, userId))
	]);

	return {
		totals: {
			totalValueCents,
			collectedCents,
			outstandingCents,
			activeProjects,
			overdueProjects: overdue.length,
			totalProjects: enriched.length,
			totalClients: clientCount.length
		},
		upcomingDeliveries,
		upcomingPayments: upcomingPayments.slice(0, 5),
		overdueProjects: overdue.slice(0, 5),
		recentPayments,
		oldestOverdueDays: enriched.reduce(
			(worst, project) => Math.max(worst, project.collection.daysOverdue),
			0
		),
		recentActivity: activity.map((event) => ({
			id: event.id,
			projectId: event.projectId,
			projectName: projectNames.get(event.projectId) ?? 'Project',
			eventType: event.eventType,
			description: event.description,
			createdAt: event.createdAt
		})),
		hasProjects: enriched.length > 0,
		today
	};
}
