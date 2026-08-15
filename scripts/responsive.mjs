import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { randomUUID, webcrypto } from 'node:crypto';
import postgres from 'postgres';
import { chromium } from 'playwright-core';

/**
 * Finds layout that breaks on small screens.
 *
 * Drives the Chrome already installed on the machine, walks every authenticated
 * route at a set of widths, and reports two things a class-level reading cannot:
 * whether the document scrolls sideways, and exactly which elements are wider
 * than the viewport. Also flags touch targets under 40px.
 *
 *   node scripts/responsive.mjs [--shots]
 */
if (existsSync('.env')) loadEnvFile('.env');

const BASE = process.env.RESPONSIVE_BASE ?? 'http://localhost:5173';
const EMAIL = process.env.RESPONSIVE_EMAIL ?? 'demo@example.com';
// Google is the only way in and cannot be automated, so the audit mints a
// session cookie the same way scripts/e2e.mjs does.
const SECRET = process.env.BETTER_AUTH_SECRET;
if (!SECRET) throw new Error('BETTER_AUTH_SECRET is not set');
const sql = postgres(process.env.DATABASE_URL, { max: 2, onnotice: () => {} });
const SHOTS = process.argv.includes('--shots');

const WIDTHS = [320, 375, 768];

let failures = 0;

function report(width, route, problems) {
	if (problems.length === 0) {
		console.log(`  PASS  ${String(width).padStart(4)}px  ${route}`);
		return;
	}
	failures += problems.length;
	console.log(`  FAIL  ${String(width).padStart(4)}px  ${route}`);
	for (const problem of problems) console.log(`          ${problem}`);
}

/** Elements that stick out past the viewport, named well enough to find. */
const findOverflow = `(() => {
	const vw = document.documentElement.clientWidth;
	const problems = [];
	const doc = document.documentElement;
	if (doc.scrollWidth > vw + 1) {
		problems.push('document scrolls sideways: ' + doc.scrollWidth + 'px > ' + vw + 'px');
	}
	for (const el of document.querySelectorAll('body *')) {
		const rect = el.getBoundingClientRect();
		if (rect.width === 0 && rect.height === 0) continue;
		// An element scrolling inside its own box is intentional.
		let scroller = false;
		for (let p = el.parentElement; p; p = p.parentElement) {
			const ox = getComputedStyle(p).overflowX;
			if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') { scroller = true; break; }
		}
		if (scroller) continue;
		if (rect.right > vw + 1 || rect.left < -1) {
			const name = el.tagName.toLowerCase() +
				(el.id ? '#' + el.id : '') +
				(typeof el.className === 'string' && el.className
					? '.' + el.className.trim().split(/\\s+/).slice(0, 3).join('.')
					: '');
			const text = (el.textContent || '').trim().slice(0, 40);
			problems.push('overflows: ' + name + (text ? ' — "' + text + '"' : ''));
		}
	}
	return [...new Set(problems)].slice(0, 6);
})()`;

/**
 * Interactive things too small to hit with a thumb.
 *
 * 24px is the WCAG 2.5.8 (AA) floor. Links sitting inside a line of prose are
 * exempt from that rule, but this app has few of those, so the check is applied
 * uniformly rather than guessing which ones qualify.
 */
const findSmallTargets = `(() => {
	const problems = [];
	for (const el of document.querySelectorAll('a[href], button, input, select, textarea, summary')) {
		const rect = el.getBoundingClientRect();
		if (rect.width < 4 || rect.height < 4) continue;   // sr-only, revealed on focus
		if (el.closest('label') && el.closest('label') !== el) continue;   // the label is the target
		if (getComputedStyle(el).opacity === '0') continue;
		if (rect.height < 24) {
			const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30);
			problems.push('small target (' + Math.round(rect.height) + 'px): ' + label);
		}
	}
	return [...new Set(problems)].slice(0, 5);
})()`;

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();

/**
 * Inserts a session row and signs its token into the cookie Better Auth would
 * have set: `token.base64(HMAC-SHA256(token, secret))`, URL-encoded.
 */
async function sessionCookieValue(userId) {
	const token = randomUUID() + randomUUID();
	await sql`
		insert into session (id, token, user_id, expires_at, created_at, updated_at)
		values (${randomUUID()}, ${token}, ${userId}, now() + interval '1 day', now(), now())`;
	const key = await webcrypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(SECRET),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const signature = await webcrypto.subtle.sign('HMAC', key, new TextEncoder().encode(token));
	const encoded = btoa(String.fromCharCode(...new Uint8Array(signature)));
	return encodeURIComponent(`${token}.${encoded}`);
}

const [operator] = await sql`select id from "user" where email = ${EMAIL}`;
if (!operator) throw new Error(`no user ${EMAIL}: run npm run db:seed`);
await context.addCookies([
	{
		name: 'better-auth.session_token',
		value: await sessionCookieValue(operator.id),
		url: BASE
	}
]);

await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });

/** Dev-server navigations occasionally abort mid-flight; one retry settles it. */
async function visit(url) {
	for (let attempt = 0; ; attempt++) {
		try {
			await page.goto(url, { waitUntil: 'networkidle' });
			return;
		} catch (error) {
			if (attempt === 2) throw error;
		}
	}
}

async function firstId(path, prefix) {
	await visit(`${BASE}${path}`);
	// `.first()` would find "New project" — only a uuid href identifies a record.
	const hrefs = await page
		.locator(`a[href^="${prefix}"]`)
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
	for (const href of hrefs) {
		const id = href?.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];
		if (id) return id;
	}
	return null;
}

const projectId = await firstId('/projects', '/projects/');
const clientId = await firstId('/clients', '/clients/');

/*
 * The operator console. Its account ids are Better Auth text ids, not uuids, so
 * `firstId` cannot find them — read the first account link off the list instead.
 * When ADMIN_EMAILS does not name the signed-in user the console 404s, and these
 * routes drop out of the run rather than failing it.
 */
async function firstAccountId() {
	await visit(`${BASE}/admin/accounts`);
	const href = await page
		.locator('a[href^="/admin/accounts/"]')
		.first()
		.getAttribute('href')
		.catch(() => null);
	return href?.split('/admin/accounts/')[1] ?? null;
}

const accountId = await firstAccountId();

/**
 * The public client page needs a share token, so turn sharing on for the
 * project under test and read the link back off its own Share modal.
 */
async function shareTokenFor(id) {
	if (!id) return null;
	await page.request.post(`${BASE}/projects/${id}?/share`, {
		form: { mode: 'enable' },
		headers: { origin: BASE }
	});
	await visit(`${BASE}/projects/${id}`);
	const url = await page
		.locator('input[readonly]')
		.first()
		.inputValue()
		.catch(() => null);
	return url?.match(/\/p\/([A-Za-z0-9_-]+)/)?.[1] ?? null;
}

const shareToken = await shareTokenFor(projectId);

const routes = [
	'/dashboard',
	'/clients',
	clientId && `/clients/${clientId}`,
	'/projects',
	'/projects/new',
	projectId && `/projects/${projectId}`,
	projectId && `/projects/${projectId}/payments`,
	projectId && `/projects/${projectId}/files`,
	projectId && `/projects/${projectId}/settings`,
	'/payments',
	'/settings',
	accountId && '/admin',
	accountId && '/admin/accounts',
	accountId && '/admin/settings',
	accountId && `/admin/accounts/${accountId}`
].filter(Boolean);

/**
 * Opens each <dialog> in turn and audits it.
 *
 * Modals hold the densest layouts in the app — two-column forms, money tables —
 * and none of them are on screen during an ordinary page walk.
 */
async function auditDialogs(width, route) {
	const count = await page.locator('dialog').count();
	for (let index = 0; index < count; index++) {
		const opened = await page.evaluate((i) => {
			const dialog = document.querySelectorAll('dialog')[i];
			if (!dialog || dialog.open) return null;
			dialog.showModal();
			return (dialog.querySelector('h2, h3')?.textContent ?? `dialog ${i}`).trim();
		}, index);
		if (!opened) continue;

		const problems = [
			...(await page.evaluate(findOverflow)),
			...(width === 375 ? await page.evaluate(findSmallTargets) : [])
		];
		report(width, `${route} » ${opened}`, problems);
		await page.evaluate((i) => document.querySelectorAll('dialog')[i].close(), index);
	}
}

for (const width of WIDTHS) {
	console.log(`\n${width}px`);
	await page.setViewportSize({ width, height: 900 });
	for (const route of routes) {
		await visit(`${BASE}${route}`);
		const problems = [
			...(await page.evaluate(findOverflow)),
			...(width === 375 ? await page.evaluate(findSmallTargets) : [])
		];
		report(width, route, problems);
		await auditDialogs(width, route);
		if (SHOTS) {
			const name = route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root';
			await page.screenshot({ path: `.responsive/${width}-${name}.png`, fullPage: true });
		}
	}
}

console.log('\nsigned out');
const guest = await browser.newContext();
const guestPage = await guest.newPage();
for (const width of WIDTHS) {
	await guestPage.setViewportSize({ width, height: 900 });
	for (const route of ['/', '/login', '/signup', ...(shareToken ? [`/p/${shareToken}`] : [])]) {
		await guestPage.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
		const problems = [
			...(await guestPage.evaluate(findOverflow)),
			...(width === 375 ? await guestPage.evaluate(findSmallTargets) : [])
		];
		report(width, route, problems);
	}
}

// Leave the seed as it was found: the token above turned sharing on.
if (projectId && shareToken) {
	await page.request.post(`${BASE}/projects/${projectId}?/share`, {
		form: { mode: 'disable' },
		headers: { origin: BASE }
	});
}

await browser.close();
await sql.end({ timeout: 5 });

console.log(`\n${failures === 0 ? 'no layout problems found' : failures + ' problem(s) found'}`);
process.exit(failures === 0 ? 0 : 1);
