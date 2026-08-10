import {
	calculateProjectFinancials,
	type AdjustmentLike,
	type ItemLike,
	type AdjustmentLine
} from '$lib/server/finance';
import { calculateDeliveryStatus, type DeliveryInfo } from '$lib/server/delivery';
import { calculateProjectProgress } from '$lib/server/progress';
import type {
	MilestoneStatus,
	PaymentMethod,
	PaymentRecordStatus,
	PaymentStatus,
	PaymentType,
	ProjectStatus
} from '$lib/types';

export interface PublicProjectInput {
	project: {
		name: string;
		description: string | null;
		status: ProjectStatus;
		startDate: string | null;
		agreedDeliveryDate: string | null;
		actualCompletionDate: string | null;
		updatedAt: Date | string;
	};
	items: ItemLike[];
	adjustments: AdjustmentLike[];
	payments: PublicPaymentInput[];
	milestones: PublicMilestoneInput[];
	activityEvents: {
		eventType: string;
		description: string;
		visibility: string;
		createdAt: Date | string;
	}[];
	filesByPayment: Map<string, boolean>;
	clientName?: string;
	today: string;
}

export interface PublicPaymentInput {
	id: string;
	paymentDate: string;
	amountCents: number;
	method: PaymentMethod;
	type: PaymentType;
	status: PaymentRecordStatus;
	reference: string | null;
	payerName: string | null;
	visiblePublicly: boolean;
	showPayer: boolean;
	showReference: boolean;
	showProof: boolean;
}

export interface PublicMilestoneInput {
	name: string;
	status: MilestoneStatus;
	dueDate: string | null;
	completedAt: Date | string | null;
}

export interface PublicPayment {
	id: string;
	paymentDate: string;
	amountCents: number;
	method: PaymentMethod;
	type: PaymentType;
	reference: string | null;
	payerName: string | null;
	proofAvailable: boolean;
}

export interface PublicTimelineEvent {
	eventType: string;
	description: string;
	createdAt: Date | string;
}

export interface PublicProject {
	name: string;
	description: string | null;
	status: ProjectStatus;
	clientName?: string;
	progress: number | null;
	delivery: DeliveryInfo;
	deliveryDate: string | null;
	financials: {
		subtotalCents: number;
		adjustments: AdjustmentLine[];
		totalCents: number;
		paidInCents: number;
		refundedCents: number;
		netPaidCents: number;
		remainingCents: number;
		outstandingCents: number;
		paymentPercentage: number;
		paymentStatus: PaymentStatus;
	};
	milestones: PublicMilestoneInput[];
	payments: PublicPayment[];
	timeline: PublicTimelineEvent[];
	updatedAt: Date | string;
}

export function isPubliclyAccessible(project: {
	publicEnabled: boolean;
	publicToken: string | null;
	status: ProjectStatus;
}): boolean {
	if (!project.publicEnabled || !project.publicToken) return false;
	if (project.status === 'DRAFT' || project.status === 'CANCELLED') return false;
	return true;
}

/**
 * Builds a strictly public representation of a project. Private fields are never
 * copied here, so schema changes cannot accidentally leak data.
 */
export function serializePublicProject(input: PublicProjectInput): PublicProject {
	const { project, items, adjustments, payments, milestones, activityEvents } = input;

	const financials = calculateProjectFinancials(items, adjustments, payments);
	const delivery = calculateDeliveryStatus(project, input.today);
	const progress = calculateProjectProgress(milestones);

	const publicPayments: PublicPayment[] = payments
		.filter((p) => p.status === 'ACTIVE' && p.visiblePublicly)
		.map((p) => ({
			id: p.id,
			paymentDate: p.paymentDate,
			amountCents: p.amountCents,
			method: p.method,
			type: p.type,
			reference: p.showReference ? p.reference : null,
			payerName: p.showPayer ? p.payerName : null,
			proofAvailable: p.showProof && Boolean(input.filesByPayment.get(p.id))
		}));

	return {
		name: project.name,
		description: project.description,
		status: project.status,
		clientName: input.clientName,
		progress: progress.percent,
		delivery,
		deliveryDate: project.agreedDeliveryDate,
		financials: {
			subtotalCents: financials.subtotalCents,
			adjustments: financials.adjustments,
			totalCents: financials.totalCents,
			paidInCents: financials.paidInCents,
			refundedCents: financials.refundedCents,
			netPaidCents: financials.netPaidCents,
			remainingCents: financials.remainingCents,
			outstandingCents: financials.outstandingCents,
			paymentPercentage: financials.paymentPercentage,
			paymentStatus: financials.paymentStatus
		},
		// Mapped field by field: milestone rows carry internal descriptions and
		// database ids that must never reach the client-facing page.
		milestones: milestones.map((milestone) => ({
			name: milestone.name,
			status: milestone.status,
			dueDate: milestone.dueDate,
			completedAt: milestone.completedAt
		})),
		payments: publicPayments,
		timeline: activityEvents
			.filter((e) => e.visibility === 'PUBLIC')
			.map((e) => ({
				eventType: e.eventType,
				description: e.description,
				createdAt: e.createdAt
			})),
		updatedAt: project.updatedAt
	};
}
