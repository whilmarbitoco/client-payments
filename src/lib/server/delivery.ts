import type { DeliveryStatus, ProjectStatus } from '$lib/types';
import { daysBetween, isAfter, isBefore, isSame } from '$lib/utils/dates';

export interface DeliveryInput {
	status: ProjectStatus;
	startDate?: string | null;
	agreedDeliveryDate?: string | null;
	actualCompletionDate?: string | null;
}

export interface DeliveryInfo {
	status: DeliveryStatus | null;
	daysRemaining: number;
	daysOverdue: number;
	daysAhead: number;
	durationDays: number | null;
	elapsedDays: number | null;
}

/**
 * Derives the delivery status from project dates and state. `today` must be a
 * `YYYY-MM-DD` string computed server-side in the application timezone.
 */
export function calculateDeliveryStatus(project: DeliveryInput, today: string): DeliveryInfo {
	const delivery = project.agreedDeliveryDate ?? null;
	if (!delivery) {
		return {
			status: null,
			daysRemaining: 0,
			daysOverdue: 0,
			daysAhead: 0,
			durationDays: null,
			elapsedDays: null
		};
	}

	const start = project.startDate ?? null;

	if (project.status === 'CANCELLED') {
		return {
			status: null,
			daysRemaining: 0,
			daysOverdue: 0,
			daysAhead: 0,
			durationDays: start ? daysBetween(start, delivery) : null,
			elapsedDays: start ? daysBetween(start, today) : null
		};
	}

	const completed = project.status === 'COMPLETED' || project.actualCompletionDate != null;
	const completion =
		project.actualCompletionDate ?? (project.status === 'COMPLETED' ? today : null);

	let status: DeliveryStatus;
	if (completed && completion) {
		if (isBefore(completion, delivery)) status = 'COMPLETED_EARLY';
		else if (isSame(completion, delivery)) status = 'COMPLETED_ON_TIME';
		else status = 'COMPLETED_LATE';
	} else if (isAfter(today, delivery)) {
		status = 'OVERDUE';
	} else if (isSame(today, delivery)) {
		status = 'DUE_TODAY';
	} else {
		status = 'ON_TRACK';
	}

	return {
		status,
		daysRemaining: daysBetween(today, delivery),
		daysOverdue: isAfter(today, delivery) ? daysBetween(delivery, today) : 0,
		daysAhead: isBefore(today, delivery) ? daysBetween(today, delivery) : 0,
		durationDays: start ? daysBetween(start, delivery) : null,
		elapsedDays: start ? daysBetween(start, today) : null
	};
}
