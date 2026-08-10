import type { MilestoneStatus, ProjectProgress } from '$lib/types';

export interface MilestoneLike {
	status: MilestoneStatus;
}

export interface ProjectProgressInfo {
	percent: ProjectProgress;
	completed: number;
	total: number;
}

/**
 * Project progress is derived from completed milestones. When the project has no
 * milestones, progress is `null` ("Not configured") rather than 0%.
 */
export function calculateProjectProgress(milestones: MilestoneLike[]): ProjectProgressInfo {
	const total = milestones.length;
	const completed = milestones.filter((m) => m.status === 'COMPLETED').length;
	const percent: ProjectProgress = total === 0 ? null : Math.round((completed / total) * 100);
	return { percent, completed, total };
}
