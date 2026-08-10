import { env } from '$env/dynamic/private';
import { todayString } from '$lib/utils/dates';

/** Default application timezone, configurable via APP_TIMEZONE. */
export function appTimeZone(): string {
	return env.APP_TIMEZONE || 'Asia/Manila';
}

/** Today's `YYYY-MM-DD` in the application timezone. */
export function getToday(): string {
	return todayString(new Date(), appTimeZone());
}
