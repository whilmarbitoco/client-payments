import { loadEnvFile } from 'node:process';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { and, eq } from 'drizzle-orm';
import {
	clients,
	projects,
	projectItems,
	adjustments,
	paymentSchedules,
	payments,
	milestones,
	activityEvents,
	user as userTable
} from '../src/lib/server/db/schema';
import * as schema from '../src/lib/server/db/schema';

loadEnvFile();

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

const sql = postgres(DATABASE_URL, { max: 1 });
const db = drizzle(sql, { schema });

/*
 * A Better Auth instance of its own, deliberately separate from the app's.
 *
 * The app is Google-only now, so it has no way to create an account from a
 * script. This keeps the email path enabled purely to insert the demo user with
 * a correctly shaped credential row. The password it sets can no longer be used
 * to sign in — the app exposes no password endpoint — so the demo account is
 * reached by tests through a minted session cookie, and by a human by linking
 * Google to it.
 */
const auth = betterAuth({
	baseURL: process.env.ORIGIN ?? 'http://localhost:5173',
	secret: process.env.BETTER_AUTH_SECRET ?? 'dev-secret',
	database: drizzleAdapter(db, { provider: 'pg' }),
	emailAndPassword: { enabled: true }
});

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'password123';

async function ensureUser() {
	const existing = await db
		.select()
		.from(userTable)
		.where(eq(userTable.email, DEMO_EMAIL))
		.limit(1);
	if (existing.length > 0) return existing[0];
	await auth.api.signUpEmail({
		body: { email: DEMO_EMAIL, password: DEMO_PASSWORD, name: 'Demo Owner' }
	});
	const created = await db.select().from(userTable).where(eq(userTable.email, DEMO_EMAIL)).limit(1);
	return created[0];
}

async function seed() {
	console.log('Seeding database...');

	const demoUser = await ensureUser();
	console.log(`User ready: ${demoUser.email}`);

	await db
		.delete(clients)
		.where(and(eq(clients.userId, demoUser.id), eq(clients.name, 'John Doe')));

	// --- Client 1: John Doe / Website Development --------------------------
	const [john] = await db
		.insert(clients)
		.values({
			userId: demoUser.id,
			name: 'John Doe',
			email: 'john@example.com',
			phone: '+63 917 000 0000'
		})
		.returning();

	const [site] = await db
		.insert(projects)
		.values({
			clientId: john.id,
			name: 'Website Development',
			description: 'Marketing website with CMS, hosting setup, and domain registration.',
			startDate: '2026-07-01',
			agreedDeliveryDate: '2026-08-15',
			status: 'ACTIVE'
		})
		.returning();

	await db.insert(projectItems).values([
		{
			projectId: site.id,
			name: 'App Development',
			description: 'Custom website build',
			quantity: 1,
			unitPriceCents: 3_000_000,
			totalCents: 3_000_000,
			sortOrder: 0
		},
		{
			projectId: site.id,
			name: 'Hosting',
			description: '1 year hosting',
			quantity: 1,
			unitPriceCents: 1_000_000,
			totalCents: 1_000_000,
			sortOrder: 1
		},
		{
			projectId: site.id,
			name: 'Domain',
			description: 'Domain registration',
			quantity: 1,
			unitPriceCents: 500_000,
			totalCents: 500_000,
			sortOrder: 2
		}
	]);

	await db.insert(adjustments).values([
		{
			projectId: site.id,
			label: 'Rush fee',
			type: 'RUSH_FEE',
			calcType: 'PERCENTAGE',
			valueBps: 200,
			sortOrder: 0
		},
		{
			projectId: site.id,
			label: 'Discount',
			type: 'DISCOUNT',
			calcType: 'PERCENTAGE',
			valueBps: 1000,
			sortOrder: 1
		}
	]);

	await db.insert(paymentSchedules).values([
		{
			projectId: site.id,
			name: 'Down Payment',
			expectedAmountCents: 2_000_000,
			dueDate: '2026-07-10',
			sortOrder: 0
		},
		{
			projectId: site.id,
			name: 'Development Milestone',
			expectedAmountCents: 1_000_000,
			dueDate: '2026-07-30',
			sortOrder: 1
		},
		{
			projectId: site.id,
			name: 'Final Payment',
			expectedAmountCents: 1_140_000,
			dueDate: '2026-08-15',
			sortOrder: 2
		}
	]);

	await db.insert(milestones).values([
		{
			projectId: site.id,
			name: 'Planning',
			description: 'Scope and requirements',
			startDate: '2026-07-01',
			dueDate: '2026-07-08',
			status: 'COMPLETED',
			completedAt: new Date('2026-07-08T00:00:00Z'),
			sortOrder: 0
		},
		{
			projectId: site.id,
			name: 'UI/UX',
			description: 'Design and wireframes',
			startDate: '2026-07-08',
			dueDate: '2026-07-20',
			status: 'COMPLETED',
			completedAt: new Date('2026-07-20T00:00:00Z'),
			sortOrder: 1
		},
		{
			projectId: site.id,
			name: 'Development',
			description: 'Frontend and backend build',
			startDate: '2026-07-20',
			dueDate: '2026-08-05',
			status: 'IN_PROGRESS',
			sortOrder: 2
		},
		{
			projectId: site.id,
			name: 'Deployment',
			description: 'Launch and handover',
			startDate: '2026-08-05',
			dueDate: '2026-08-15',
			status: 'PENDING',
			sortOrder: 3
		}
	]);

	await db.insert(payments).values({
		projectId: site.id,
		paymentDate: '2026-07-26',
		amountCents: 2_500_000,
		method: 'GCASH',
		type: 'DOWN_PAYMENT',
		reference: '2928',
		description: 'Down payment',
		payerName: 'John Doe',
		visiblePublicly: true,
		showPayer: true,
		showReference: true,
		showProof: false
	});

	await db.insert(activityEvents).values([
		{
			projectId: site.id,
			eventType: 'PROJECT_CREATED',
			description: 'Project created',
			visibility: 'PUBLIC',
			createdAt: new Date('2026-07-01T00:00:00Z')
		},
		{
			projectId: site.id,
			eventType: 'MILESTONE_COMPLETED',
			description: 'Planning milestone completed',
			visibility: 'PUBLIC',
			createdAt: new Date('2026-07-08T00:00:00Z')
		},
		{
			projectId: site.id,
			eventType: 'MILESTONE_COMPLETED',
			description: 'UI/UX milestone completed',
			visibility: 'PUBLIC',
			createdAt: new Date('2026-07-20T00:00:00Z')
		},
		{
			projectId: site.id,
			eventType: 'PAYMENT_CREATED',
			description: '₱25,000.00 payment received',
			visibility: 'PUBLIC',
			createdAt: new Date('2026-07-26T00:00:00Z')
		}
	]);

	// --- Client 2: Maria Santos / Mobile App (completed) -------------------
	await db
		.delete(clients)
		.where(and(eq(clients.userId, demoUser.id), eq(clients.name, 'Maria Santos')));

	const [maria] = await db
		.insert(clients)
		.values({ userId: demoUser.id, name: 'Maria Santos', email: 'maria@example.com' })
		.returning();

	const [app] = await db
		.insert(projects)
		.values({
			clientId: maria.id,
			name: 'Mobile Application',
			description: 'Fitness tracking mobile app.',
			startDate: '2026-05-01',
			agreedDeliveryDate: '2026-07-01',
			actualCompletionDate: '2026-06-25',
			status: 'COMPLETED'
		})
		.returning();

	await db.insert(projectItems).values([
		{
			projectId: app.id,
			name: 'App Development',
			quantity: 1,
			unitPriceCents: 6_000_000,
			totalCents: 6_000_000,
			sortOrder: 0
		}
	]);

	await db.insert(payments).values({
		projectId: app.id,
		paymentDate: '2026-06-10',
		amountCents: 6_000_000,
		method: 'BANK_TRANSFER',
		type: 'FULL_PAYMENT',
		reference: 'MT-88213',
		payerName: 'Maria Santos'
	});

	await db.insert(activityEvents).values([
		{
			projectId: app.id,
			eventType: 'PROJECT_CREATED',
			description: 'Project created',
			visibility: 'PUBLIC',
			createdAt: new Date('2026-05-01T00:00:00Z')
		},
		{
			projectId: app.id,
			eventType: 'PROJECT_COMPLETED',
			description: 'Project completed',
			visibility: 'PUBLIC',
			createdAt: new Date('2026-06-25T00:00:00Z')
		},
		{
			projectId: app.id,
			eventType: 'PAYMENT_CREATED',
			description: '₱60,000.00 payment received',
			visibility: 'INTERNAL',
			createdAt: new Date('2026-06-10T00:00:00Z')
		}
	]);

	console.log('Seed complete.');
	console.log(`Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

seed()
	.catch((error) => {
		console.error(error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await sql.end();
	});
