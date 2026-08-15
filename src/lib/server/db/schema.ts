import { relations, sql } from 'drizzle-orm';
import {
	pgTable,
	pgEnum,
	uuid,
	text,
	integer,
	boolean,
	date,
	timestamp,
	jsonb,
	index,
	uniqueIndex,
	check
} from 'drizzle-orm/pg-core';
import { user } from './auth.schema';

// ---------------------------------- Enums ----------------------------------

export const clientStatusEnum = pgEnum('client_status', ['ACTIVE', 'ARCHIVED']);

export const projectStatusEnum = pgEnum('project_status', [
	'DRAFT',
	'ACTIVE',
	'ON_HOLD',
	'COMPLETED',
	'CANCELLED'
]);

export const paymentMethodEnum = pgEnum('payment_method', [
	'GCASH',
	'CASH',
	'BANK_TRANSFER',
	'MAYA',
	'OTHER'
]);

export const paymentTypeEnum = pgEnum('payment_type', [
	'DOWN_PAYMENT',
	'INSTALLMENT',
	'MILESTONE',
	'FULL_PAYMENT',
	'ADDITIONAL_PAYMENT',
	'REFUND',
	'OTHER'
]);

export const paymentStatusEnum = pgEnum('payment_status', ['ACTIVE', 'VOIDED']);

export const adjustmentTypeEnum = pgEnum('adjustment_type', [
	'RUSH_FEE',
	'DISCOUNT',
	'TAX',
	'SURCHARGE',
	'OTHER'
]);

export const adjustmentCalcTypeEnum = pgEnum('adjustment_calc_type', ['PERCENTAGE', 'FIXED']);

export const milestoneStatusEnum = pgEnum('milestone_status', [
	'PENDING',
	'IN_PROGRESS',
	'COMPLETED',
	'SKIPPED'
]);

export const fileCategoryEnum = pgEnum('file_category', [
	'PAYMENT_PROOF',
	'CONTRACT',
	'RECEIPT',
	'PROJECT_DOCUMENT',
	'OTHER'
]);

export const fileVisibilityEnum = pgEnum('file_visibility', ['PRIVATE', 'PUBLIC']);

export const activityVisibilityEnum = pgEnum('activity_visibility', ['INTERNAL', 'PUBLIC']);

// ---------------------------------- Tables ---------------------------------

export const clients = pgTable(
	'clients',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		company: text('company'),
		email: text('email'),
		phone: text('phone'),
		address: text('address'),
		notes: text('notes'),
		status: clientStatusEnum('status').notNull().default('ACTIVE'),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		index('clients_user_id_idx').on(table.userId),
		index('clients_name_idx').on(table.name)
	]
);

export const clientContacts = pgTable(
	'client_contacts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		clientId: uuid('client_id')
			.notNull()
			.references(() => clients.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		role: text('role'),
		email: text('email'),
		phone: text('phone'),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [index('client_contacts_client_id_idx').on(table.clientId)]
);

export const projects = pgTable(
	'projects',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		clientId: uuid('client_id')
			.notNull()
			.references(() => clients.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		notes: text('notes'),
		startDate: date('start_date'),
		agreedDeliveryDate: date('agreed_delivery_date'),
		actualCompletionDate: date('actual_completion_date'),
		status: projectStatusEnum('status').notNull().default('DRAFT'),
		publicToken: text('public_token'),
		publicEnabled: boolean('public_enabled').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		index('projects_client_id_idx').on(table.clientId),
		index('projects_status_idx').on(table.status),
		index('projects_name_idx').on(table.name),
		uniqueIndex('projects_public_token_unique').on(table.publicToken)
	]
);

export const projectItems = pgTable(
	'project_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		quantity: integer('quantity').notNull().default(1),
		unitPriceCents: integer('unit_price_cents').notNull().default(0),
		totalCents: integer('total_cents').notNull().default(0),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [index('project_items_project_id_idx').on(table.projectId)]
);

export const adjustments = pgTable(
	'adjustments',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		label: text('label').notNull(),
		type: adjustmentTypeEnum('type').notNull().default('OTHER'),
		calcType: adjustmentCalcTypeEnum('calc_type').notNull().default('FIXED'),
		valueBps: integer('value_bps'),
		amountCents: integer('amount_cents'),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [index('adjustments_project_id_idx').on(table.projectId)]
);

export const paymentSchedules = pgTable(
	'payment_schedules',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		expectedAmountCents: integer('expected_amount_cents').notNull().default(0),
		dueDate: date('due_date'),
		sortOrder: integer('sort_order').notNull().default(0),
		cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [index('payment_schedules_project_id_idx').on(table.projectId)]
);

export const payments = pgTable(
	'payments',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		paymentDate: date('payment_date').notNull(),
		amountCents: integer('amount_cents').notNull(),
		method: paymentMethodEnum('method').notNull().default('OTHER'),
		type: paymentTypeEnum('type').notNull().default('OTHER'),
		reference: text('reference'),
		description: text('description'),
		payerName: text('payer_name'),
		notes: text('notes'),
		status: paymentStatusEnum('status').notNull().default('ACTIVE'),
		voidedAt: timestamp('voided_at', { withTimezone: true }),
		visiblePublicly: boolean('visible_publicly').notNull().default(false),
		showPayer: boolean('show_payer').notNull().default(false),
		showReference: boolean('show_reference').notNull().default(false),
		showProof: boolean('show_proof').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		index('payments_project_id_idx').on(table.projectId),
		index('payments_payment_date_idx').on(table.paymentDate),
		index('payments_method_idx').on(table.method),
		index('payments_type_idx').on(table.type)
	]
);

export const milestones = pgTable(
	'milestones',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		startDate: date('start_date'),
		dueDate: date('due_date'),
		completedAt: timestamp('completed_at', { withTimezone: true }),
		status: milestoneStatusEnum('status').notNull().default('PENDING'),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [index('milestones_project_id_idx').on(table.projectId)]
);

export const files = pgTable(
	'files',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
		category: fileCategoryEnum('category').notNull().default('OTHER'),
		originalName: text('original_name').notNull(),
		mimeType: text('mime_type').notNull(),
		sizeBytes: integer('size_bytes').notNull(),
		storageKey: text('storage_key').notNull().unique(),
		visibility: fileVisibilityEnum('visibility').notNull().default('PRIVATE'),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		index('files_project_id_idx').on(table.projectId),
		index('files_payment_id_idx').on(table.paymentId)
	]
);

/**
 * Internal notes on a project. Many per project, newest first, with at most one
 * pinned — `pinnedAt` rather than a boolean so it doubles as the tiebreak and
 * matches how `cancelledAt` and `completedAt` are already modelled.
 */
export const projectNotes = pgTable(
	'project_notes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		body: text('body').notNull(),
		pinnedAt: timestamp('pinned_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [index('project_notes_project_id_idx').on(table.projectId)]
);

/**
 * Instance-wide settings owned by the operator, not by any account.
 *
 * Exactly one row, keyed by a constant. The check constraint is what makes that
 * true rather than merely intended — a second row cannot be inserted at all.
 *
 * A missing row means a fresh deployment, and `getAppSettings` reads that as
 * the defaults: an instance must never be born with its door shut.
 */
export const appSettings = pgTable(
	'app_settings',
	{
		id: text('id').primaryKey(),
		signupsEnabled: boolean('signups_enabled').notNull().default(true),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
		// The email rather than a user id: it is shown as text, and the operator
		// who flipped it may not have an account by the time anyone reads it.
		updatedByEmail: text('updated_by_email')
	},
	(table) => [check('app_settings_singleton', sql`${table.id} = 'singleton'`)]
);

export const activityEvents = pgTable(
	'activity_events',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		projectId: uuid('project_id')
			.notNull()
			.references(() => projects.id, { onDelete: 'cascade' }),
		eventType: text('event_type').notNull(),
		description: text('description').notNull(),
		visibility: activityVisibilityEnum('visibility').notNull().default('INTERNAL'),
		metadata: jsonb('metadata')
			.$type<Record<string, unknown>>()
			.default(sql`'{}'::jsonb`),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		index('activity_events_project_id_idx').on(table.projectId),
		index('activity_events_visibility_idx').on(table.visibility)
	]
);

// -------------------------------- Relations --------------------------------

export const clientsRelations = relations(clients, ({ many }) => ({
	projects: many(projects),
	contacts: many(clientContacts)
}));

export const clientContactsRelations = relations(clientContacts, ({ one }) => ({
	client: one(clients, { fields: [clientContacts.clientId], references: [clients.id] })
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
	client: one(clients, { fields: [projects.clientId], references: [clients.id] }),
	items: many(projectItems),
	adjustments: many(adjustments),
	schedules: many(paymentSchedules),
	payments: many(payments),
	milestones: many(milestones),
	files: many(files),
	notes: many(projectNotes),
	activityEvents: many(activityEvents)
}));

export const projectItemsRelations = relations(projectItems, ({ one }) => ({
	project: one(projects, { fields: [projectItems.projectId], references: [projects.id] })
}));

export const adjustmentsRelations = relations(adjustments, ({ one }) => ({
	project: one(projects, { fields: [adjustments.projectId], references: [projects.id] })
}));

export const paymentSchedulesRelations = relations(paymentSchedules, ({ one }) => ({
	project: one(projects, { fields: [paymentSchedules.projectId], references: [projects.id] })
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
	project: one(projects, { fields: [payments.projectId], references: [projects.id] })
}));

export const milestonesRelations = relations(milestones, ({ one }) => ({
	project: one(projects, { fields: [milestones.projectId], references: [projects.id] })
}));

export const filesRelations = relations(files, ({ one }) => ({
	project: one(projects, { fields: [files.projectId], references: [projects.id] }),
	payment: one(payments, { fields: [files.paymentId], references: [payments.id] })
}));

export const projectNotesRelations = relations(projectNotes, ({ one }) => ({
	project: one(projects, { fields: [projectNotes.projectId], references: [projects.id] })
}));

export const activityEventsRelations = relations(activityEvents, ({ one }) => ({
	project: one(projects, { fields: [activityEvents.projectId], references: [projects.id] })
}));

export * from './auth.schema';
