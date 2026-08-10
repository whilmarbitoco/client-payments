import type { RequestEvent } from '@sveltejs/kit';

const COOKIE_NAME = 'flash';

/**
 * Minimal flash-message support for redirect-after-form-action flows. The
 * message is stored in a short-lived cookie and surfaced as a toast on the next
 * page load.
 */
export function setFlashMessage(event: RequestEvent, message: string): void {
	event.cookies.set(COOKIE_NAME, message, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: process.env.NODE_ENV === 'production',
		maxAge: 30
	});
}

export function getFlashMessage(event: RequestEvent): string | null {
	const message = event.cookies.get(COOKIE_NAME);
	if (message) {
		event.cookies.delete(COOKIE_NAME, { path: '/' });
	}
	return message ?? null;
}
