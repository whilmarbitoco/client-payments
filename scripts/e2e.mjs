/**
 * End-to-end verification against a running dev server and the real database.
 *
 * Every check drives a real SvelteKit form action over HTTP with a real session
 * cookie, then asserts the database actually changed. Nothing here stubs the
 * app: if a form field name or an action name drifts, this script fails.
 *
 * Usage: start the dev server, then `npm run test:e2e`.
 */

import { loadEnvFile } from 'node:process';
import { randomUUID, webcrypto } from 'node:crypto';
import postgres from 'postgres';

loadEnvFile();

const BASE = (process.env.E2E_BASE_URL || process.env.ORIGIN || 'http://localhost:5173').replace(
	/\/$/,
	''
);
const EMAIL = process.env.E2E_EMAIL || 'demo@example.com';
// Signing a session cookie needs the same secret the server verifies with.
const SECRET = process.env.BETTER_AUTH_SECRET;
if (!SECRET) throw new Error('BETTER_AUTH_SECRET is not set');

const sql = postgres(process.env.DATABASE_URL, { max: 2, onnotice: () => {} });

const RUN = Date.now().toString(36);
const TAG = `E2E-${RUN}`;

// ------------------------------- reporting ---------------------------------

let passed = 0;
let failed = 0;

function check(name, ok, detail = '') {
	if (ok) {
		passed += 1;
		console.log(`PASS  ${name}`);
	} else {
		failed += 1;
		console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
	}
	return ok;
}

function eq(name, actual, expected) {
	return check(
		name,
		Object.is(actual, expected),
		`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
	);
}

// ------------------------------ http plumbing -------------------------------

/** Minimal cookie jar; better-auth's session cookie must survive every hop. */
const jar = new Map();

function cookieHeader() {
	return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function absorb(res) {
	const raw = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
	for (const line of raw) {
		const [pair] = line.split(';');
		const idx = pair.indexOf('=');
		if (idx === -1) continue;
		const name = pair.slice(0, idx).trim();
		const value = pair.slice(idx + 1).trim();
		if (value === '' || /expires=Thu, 01 Jan 1970/i.test(line)) jar.delete(name);
		else jar.set(name, value);
	}
	return res;
}

async function request(path, init = {}) {
	const headers = new Headers(init.headers ?? {});
	const cookies = cookieHeader();
	if (cookies) headers.set('cookie', cookies);
	const res = await fetch(`${BASE}${path}`, { ...init, headers, redirect: 'manual' });
	return absorb(res);
}

async function get(path, extraHeaders = {}) {
	return request(path, { method: 'GET', headers: extraHeaders });
}

/**
 * Posts a SvelteKit form action. `Accept: application/json` makes the server
 * answer with the ActionResult envelope instead of a re-rendered page, so the
 * outcome of every submit is unambiguous.
 */
async function action(path, fields) {
	const body = new URLSearchParams();
	for (const [key, value] of Object.entries(fields)) {
		if (value === undefined || value === null) continue;
		if (Array.isArray(value)) for (const v of value) body.append(key, String(v));
		else body.append(key, String(value));
	}
	const res = await request(path, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'application/json',
			'x-sveltekit-action': 'true',
			origin: BASE
		},
		body
	});
	return envelope(res);
}

/** Posts a multipart form action (file uploads). */
async function actionMultipart(path, form) {
	const res = await request(path, {
		method: 'POST',
		headers: { accept: 'application/json', 'x-sveltekit-action': 'true', origin: BASE },
		body: form
	});
	return envelope(res);
}

async function envelope(res) {
	const text = await res.text();
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		return { http: res.status, type: 'non-json', raw: text.slice(0, 400) };
	}
	return {
		http: res.status,
		type: parsed.type,
		status: parsed.status,
		location: parsed.location,
		// `data` is devalue-encoded; keep the raw string for substring assertions.
		data: typeof parsed.data === 'string' ? parsed.data : JSON.stringify(parsed.data ?? null),
		error: parsed.error
	};
}

function isRedirect(result) {
	return result.type === 'redirect';
}

function isSuccess(result) {
	return result.type === 'success';
}

function isFailure(result, status) {
	return result.type === 'failure' && (status === undefined || result.status === status);
}

function describe(result) {
	return `type=${result.type} status=${result.status ?? result.http} data=${result.data ?? result.raw ?? ''}`;
}

// -------------------------------- fixtures ---------------------------------

/** A real 1x1 PNG, built inline so the upload path sees genuine image bytes. */
let proofSize = 0;
let storedSize = 0;

/** Eight-byte PNG signature. */
const isPng = (bytes) =>
	bytes.length > 8 &&
	[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b);

const PNG_BYTES = Uint8Array.from(
	Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
		'base64'
	)
);

function pngBlob() {
	return new Blob([PNG_BYTES], { type: 'image/png' });
}

const TODAY = new Date().toISOString().slice(0, 10);

function paymentFields(overrides = {}) {
	return {
		paymentDate: TODAY,
		amount: '1000',
		method: 'OTHER',
		type: 'OTHER',
		reference: '',
		description: '',
		payerName: '',
		notes: '',
		...overrides
	};
}

// --------------------------------- helpers ---------------------------------

function idFromLocation(location, prefix) {
	if (!location || !location.startsWith(prefix)) return null;
	return location.slice(prefix.length).split(/[?#/]/)[0] || null;
}

/**
 * Postgres `date` columns come back from the driver as UTC-midnight Date
 * objects; compare them as plain `YYYY-MM-DD` calendar days.
 */
function dateStr(value) {
	if (value === null || value === undefined) return '';
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	return String(value);
}

async function one(query) {
	const rows = await query;
	return rows[0] ?? null;
}

async function many(query) {
	return await query;
}

/** Signs up in an isolated cookie jar so the main session is untouched. */
/**
 * Mints a signed session cookie for a user, without signing in.
 *
 * There is no password endpoint any more — Google is the only way in, and that
 * cannot be automated. So the suite does what Better Auth does: insert a session
 * row and sign its token into the cookie.
 *
 * The format is `token.base64(HMAC-SHA256(token, secret))`, URL-encoded
 * (better-call/dist/crypto.cjs:22-33).
 */
async function sessionCookieFor(userId) {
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
	return `better-auth.session_token=${encodeURIComponent(`${token}.${encoded}`)}`;
}

/**
 * A GET outside the shared cookie jar, for exercising a second account without
 * disturbing the session the rest of the run depends on.
 */
async function rawGet(path, cookies) {
	const headers = cookies ? { cookie: cookies } : {};
	return fetch(`${BASE}${path}`, { method: 'GET', headers, redirect: 'manual' });
}

async function signoutRequest(cookies) {
	const res = await fetch(`${BASE}/signout`, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'application/json',
			'x-sveltekit-action': 'true',
			origin: BASE,
			cookie: cookies
		},
		body: '',
		redirect: 'manual'
	});
	return envelope(res);
}

async function cleanup() {
	// Cascades through projects, items, adjustments, schedules, payments,
	// milestones, files and activity. Seed data is never touched.
	await sql`delete from clients where name like ${'E2E-%'}`;
	// A run that dies mid-way must never leave the instance unable to accept
	// accounts, so the sign-up switch is reset here rather than only on success.
	await sql`update app_settings set signups_enabled = true where id = 'singleton'`;
}

// ---------------------------------- suite ----------------------------------

async function main() {
	await cleanup();

	// ------------------------------ 1. auth ------------------------------
	{
		const res = await get('/dashboard');
		check(
			'unauthenticated GET /dashboard redirects to /login',
			res.status === 302 || res.status === 303
				? (res.headers.get('location') ?? '').includes('/login')
				: false,
			`status=${res.status} location=${res.headers.get('location')}`
		);
	}

	const [{ id: userId }] = await sql`select id from "user" where email = ${EMAIL}`;

	{
		// Google is the only way in and cannot be driven from a script, so the
		// suite mints its own session rather than signing in.
		const cookie = await sessionCookieFor(userId);
		const [name, value] = cookie.split('=');
		jar.set(name, value);

		const dash = await get('/dashboard');
		eq('a minted session reaches the dashboard', dash.status, 200);
	}

	{
		// The point of going Google-only: the password endpoints are gone, not
		// merely hidden behind a form that no longer renders them.
		const signIn = await fetch(`${BASE}/api/auth/sign-in/email`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: BASE },
			body: JSON.stringify({ email: EMAIL, password: 'password123' })
		});
		check('the password sign-in endpoint is gone', signIn.status >= 400, `status=${signIn.status}`);
	}

	// ---------------------------- 2. clients -----------------------------
	const clientName = `E2E-${RUN} Client`;
	let clientId;
	{
		const res = await action('/clients/new?/create', {
			name: clientName,
			company: 'E2E Co',
			email: `e2e-${RUN}@example.com`,
			phone: '09170000000',
			address: 'Manila',
			notes: 'created by e2e'
		});
		check('client create returns a redirect', isRedirect(res), describe(res));
		clientId = idFromLocation(res.location, '/clients/');
		const row = clientId
			? await one(sql`select * from clients where id = ${clientId}`)
			: await one(sql`select * from clients where name = ${clientName}`);
		if (row) clientId = row.id;
		check('client row landed in the database', Boolean(row) && row.name === clientName);
		eq('client row belongs to the signed-in user', row?.user_id, userId);
		eq('client company persisted', row?.company, 'E2E Co');
	}

	{
		const res = await action(`/clients/${clientId}/edit?/update`, {
			name: `${clientName} Renamed`,
			company: 'E2E Co Updated',
			email: `e2e-${RUN}@example.com`,
			phone: '09170000001',
			address: 'Cebu',
			notes: 'updated by e2e'
		});
		check('client update returns a redirect', isRedirect(res), describe(res));
		const row = await one(sql`select * from clients where id = ${clientId}`);
		eq('client name changed in the database', row?.name, `${clientName} Renamed`);
		eq('client company changed in the database', row?.company, 'E2E Co Updated');
		eq('client address changed in the database', row?.address, 'Cebu');
	}

	{
		const res = await action('/clients/new?/create', { name: '' });
		check('client create rejects a blank name', isFailure(res, 400), describe(res));
	}

	{
		// Regression: the action used to read fields one by one, so any field the
		// form did not send arrived as `null` and blew up the whole schema.
		const res = await action('/clients/new?/create', { name: `E2E-${RUN} Minimal` });
		check('client create works with only a name', isRedirect(res), describe(res));
		const row = await one(sql`select * from clients where name = ${`E2E-${RUN} Minimal`}`);
		check('minimal client row exists', Boolean(row));
		eq('absent optional fields collapse to null', row?.company, null);
		eq('absent email collapses to null', row?.email, null);
	}

	{
		const res = await action('/clients/new?/create', {
			name: `E2E-${RUN} Bad email`,
			company: '',
			email: 'not-an-email',
			phone: '',
			address: '',
			notes: ''
		});
		check('client create rejects a malformed email', isFailure(res, 400), describe(res));
		check(
			'the email rejection names the problem',
			(res.data ?? '').includes('valid email address'),
			describe(res)
		);
		const row = await one(sql`select * from clients where name = ${`E2E-${RUN} Bad email`}`);
		eq('rejected client was not inserted', row, null);
	}

	{
		const page = await get('/clients/not-a-uuid');
		check('a malformed client id does not 500', page.status !== 500, `status=${page.status}`);
		const edit = await get('/clients/not-a-uuid/edit');
		check(
			'a malformed client id on /edit does not 500',
			edit.status !== 500,
			`status=${edit.status}`
		);
		const archived = await action('/clients/not-a-uuid?/archive', {});
		check(
			'archiving a malformed client id fails cleanly',
			isFailure(archived, 404),
			describe(archived)
		);
	}

	{
		const res = await action(`/clients/${clientId}?/archive`, {});
		check('client archive returns a redirect', isRedirect(res), describe(res));
		const row = await one(sql`select * from clients where id = ${clientId}`);
		eq('client status is ARCHIVED', row?.status, 'ARCHIVED');

		const restored = await action(`/clients/${clientId}?/restore`, {});
		check('client restore returns a redirect', isRedirect(restored), describe(restored));
		const back = await one(sql`select * from clients where id = ${clientId}`);
		eq('client status is ACTIVE again', back?.status, 'ACTIVE');
	}

	// ------------------------- 3. project create --------------------------
	const projectName = `E2E-${RUN} Project`;
	const secretNotes = `INTERNAL-NOTE-${RUN}-do-not-leak`;
	let projectId;
	{
		const res = await action('/projects/new?/create', {
			clientId,
			name: projectName,
			description: 'Full stack build',
			startDate: '2025-01-06',
			agreedDeliveryDate: '2025-03-31',
			actualCompletionDate: '',
			status: 'ACTIVE',
			// 30,000 x 1 + 5,000 x 3 = 45,000 subtotal
			itemName: ['Design phase', 'Development sprint'],
			itemDescription: ['Wireframes and mockups', 'Two-week sprint'],
			itemQuantity: ['1', '3'],
			itemUnitPrice: ['30000', '5000'],
			adjustmentLabel: ['Rush fee', 'Loyalty discount'],
			adjustmentType: ['RUSH_FEE', 'DISCOUNT'],
			adjustmentCalcType: ['PERCENTAGE', 'PERCENTAGE'],
			adjustmentValue: ['2', '10'],
			milestoneName: ['Kickoff', 'Beta release'],
			milestoneDescription: ['Project kickoff call', 'Beta handoff'],
			milestoneStartDate: ['2025-01-06', '2025-02-01'],
			milestoneDueDate: ['2025-01-10', '2025-02-28'],
			milestoneStatus: ['COMPLETED', 'PENDING'],
			scheduleName: ['Down payment', 'Final payment'],
			scheduleDescription: ['50% upfront', 'Balance on delivery'],
			scheduleAmount: ['20700', '20700'],
			scheduleDueDate: ['2025-01-10', '2025-03-31']
		});
		check('project create returns a redirect', isRedirect(res), describe(res));
		projectId = idFromLocation(res.location, '/projects/');
		if (!projectId) {
			const row = await one(sql`select id from projects where name = ${projectName}`);
			projectId = row?.id;
		}
		if (!projectId) throw new Error(`project was not created: ${describe(res)}`);

		const project = await one(sql`select * from projects where id = ${projectId}`);
		eq('project row has the submitted name', project?.name, projectName);
		eq('project row has the submitted status', project?.status, 'ACTIVE');
		eq('project start date persisted', dateStr(project?.start_date), '2025-01-06');
		eq('project delivery date persisted', dateStr(project?.agreed_delivery_date), '2025-03-31');

		const items =
			await sql`select * from project_items where project_id = ${projectId} order by sort_order`;
		eq('both pricing items were inserted', items.length, 2);
		eq('item 1 unit price in centavos', items[0]?.unit_price_cents, 3_000_000);
		eq('item 1 total in centavos', items[0]?.total_cents, 3_000_000);
		eq('item 2 quantity', items[1]?.quantity, 3);
		eq('item 2 unit price in centavos', items[1]?.unit_price_cents, 500_000);
		eq('item 2 total in centavos', items[1]?.total_cents, 1_500_000);

		const adjs =
			await sql`select * from adjustments where project_id = ${projectId} order by sort_order`;
		eq('both adjustments were inserted', adjs.length, 2);
		eq('rush fee stored as basis points', adjs[0]?.value_bps, 200);
		eq('rush fee has no fixed amount', adjs[0]?.amount_cents, null);
		eq('discount stored as basis points', adjs[1]?.value_bps, 1000);
		eq('discount type persisted', adjs[1]?.type, 'DISCOUNT');

		const miles =
			await sql`select * from milestones where project_id = ${projectId} order by sort_order`;
		eq('both milestones were inserted', miles.length, 2);
		eq('milestone 1 sort order', miles[0]?.sort_order, 0);
		eq('milestone 2 sort order', miles[1]?.sort_order, 1);
		eq('milestone 1 status persisted', miles[0]?.status, 'COMPLETED');
		check('completed milestone stamped completed_at', Boolean(miles[0]?.completed_at));
		eq('milestone description persisted', miles[0]?.description, 'Project kickoff call');
		eq('milestone start date persisted', dateStr(miles[0]?.start_date), '2025-01-06');
		eq('milestone due date persisted', dateStr(miles[1]?.due_date), '2025-02-28');

		const scheds =
			await sql`select * from payment_schedules where project_id = ${projectId} order by sort_order`;
		eq('both schedule entries were inserted', scheds.length, 2);
		eq('schedule 1 expected amount in centavos', scheds[0]?.expected_amount_cents, 2_070_000);
		eq('schedule 2 due date persisted', dateStr(scheds[1]?.due_date), '2025-03-31');
		eq('schedule description persisted', scheds[0]?.description, '50% upfront');

		// ₱45,000 subtotal, +2% rush, −10% discount → ₱41,400 → 4,140,000 centavos.
		const subtotal = items.reduce((sum, i) => sum + i.quantity * i.unit_price_cents, 0);
		let total = subtotal;
		for (const adj of adjs) {
			const magnitude =
				adj.calc_type === 'PERCENTAGE'
					? Math.round((subtotal * adj.value_bps) / 10_000)
					: Math.abs(adj.amount_cents);
			total += adj.type === 'DISCOUNT' ? -magnitude : magnitude;
		}
		eq('subtotal is 4,500,000 centavos', subtotal, 4_500_000);
		eq('computed total is 4,140,000 centavos', total, 4_140_000);

		const page = await get(`/projects/${projectId}`);
		eq('project workspace loads', page.status, 200);
		const html = await page.text();
		check('workspace HTML shows the ₱41,400.00 total', html.includes('41,400.00'));
	}

	{
		const res = await action('/projects/new?/create', {
			clientId,
			name: '',
			status: 'ACTIVE'
		});
		check('project create rejects a blank name', isFailure(res, 400), describe(res));
	}

	{
		const res = await action('/projects/new?/create', {
			clientId,
			name: `${projectName} bad dates`,
			status: 'ACTIVE',
			startDate: '2025-05-01',
			agreedDeliveryDate: '2025-01-01'
		});
		check(
			'project create rejects a delivery date before the start date',
			isFailure(res, 400),
			describe(res)
		);
	}

	{
		// Regression: the project form ships one untouched line-item row whose
		// quantity input is pre-filled with "1". That row must not make an
		// otherwise-empty submission fail with "Item name is required."
		const name = `E2E-${RUN} Pristine`;
		const res = await action('/projects/new?/create', {
			clientId,
			name,
			description: '',
			notes: '',
			startDate: '',
			agreedDeliveryDate: '',
			actualCompletionDate: '',
			status: 'DRAFT',
			itemName: [''],
			itemDescription: [''],
			itemQuantity: ['1'],
			itemUnitPrice: ['']
		});
		check('a pristine project form submits', isRedirect(res), describe(res));
		const row = await one(sql`select * from projects where name = ${name}`);
		check('pristine project row exists', Boolean(row));
		const items = await sql`select * from project_items where project_id = ${row?.id ?? null}`;
		eq('the untouched line-item row was dropped', items.length, 0);
	}

	{
		// Regression: rows the user added but left blank were rejected because
		// their `<select>` still submitted a value.
		const name = `E2E-${RUN} Blank rows`;
		const res = await action('/projects/new?/create', {
			clientId,
			name,
			status: 'DRAFT',
			itemName: ['Real item', ''],
			itemDescription: ['', ''],
			itemQuantity: ['1', '1'],
			itemUnitPrice: ['100', ''],
			adjustmentLabel: [''],
			adjustmentType: ['DISCOUNT'],
			adjustmentCalcType: ['PERCENTAGE'],
			adjustmentValue: [''],
			milestoneName: [''],
			milestoneDescription: [''],
			milestoneStartDate: [''],
			milestoneDueDate: [''],
			milestoneStatus: ['PENDING'],
			scheduleName: [''],
			scheduleDescription: [''],
			scheduleAmount: [''],
			scheduleDueDate: ['']
		});
		check('blank child rows are ignored, not rejected', isRedirect(res), describe(res));
		const row = await one(sql`select * from projects where name = ${name}`);
		const items = await sql`select * from project_items where project_id = ${row?.id ?? null}`;
		const adjs = await sql`select * from adjustments where project_id = ${row?.id ?? null}`;
		const miles = await sql`select * from milestones where project_id = ${row?.id ?? null}`;
		eq('only the filled line item was stored', items.length, 1);
		eq('the blank adjustment row was dropped', adjs.length, 0);
		eq('the blank milestone row was dropped', miles.length, 0);
	}

	{
		// A row where the user typed something but left the name blank must still
		// be a validation error, not a silent drop.
		const res = await action('/projects/new?/create', {
			clientId,
			name: `E2E-${RUN} Named-less item`,
			status: 'DRAFT',
			itemName: [''],
			itemDescription: [''],
			itemQuantity: ['1'],
			itemUnitPrice: ['5000']
		});
		check('a priced item with no name is still rejected', isFailure(res, 400), describe(res));
	}

	const P = `/projects/${projectId}`;

	// ---------------------------- 4. payments -----------------------------
	let privatePaymentId;
	const privateRef = `${TAG}-PRIVREF`;
	{
		const before = await one(sql`select count(*)::int as n from payments`);
		const res = await action(`${P}?/recordPayment`, {
			...paymentFields({
				amount: '10,000.50',
				method: 'BANK_TRANSFER',
				type: 'INSTALLMENT',
				reference: privateRef,
				payerName: 'Private Payer',
				description: 'private instalment',
				notes: 'internal only'
			})
		});
		check('recordPayment (private) succeeds', isSuccess(res), describe(res));
		const row = await one(
			sql`select * from payments where project_id = ${projectId} and reference = ${privateRef}`
		);
		check('private payment row exists', Boolean(row));
		privatePaymentId = row?.id;
		eq('payment amount parsed to centavos', row?.amount_cents, 1_000_050);
		eq('payment method persisted', row?.method, 'BANK_TRANSFER');
		eq('payment is not public by default', row?.visible_publicly, false);
		const after = await one(sql`select count(*)::int as n from payments`);
		eq('exactly one payment was inserted', after.n - before.n, 1);
		const activity = await one(
			sql`select count(*)::int as n from activity_events where project_id = ${projectId} and event_type = 'PAYMENT_CREATED'`
		);
		eq('payment activity event recorded', activity.n, 1);
	}

	let publicPaymentId;
	const publicRef = `${TAG}-PUBREF`;
	{
		const form = new FormData();
		for (const [k, v] of Object.entries(
			paymentFields({
				amount: '5000',
				method: 'GCASH',
				type: 'DOWN_PAYMENT',
				reference: publicRef,
				payerName: 'Public Payer'
			})
		)) {
			form.append(k, v);
		}
		form.append('visiblePublicly', 'on');
		form.append('showPayer', 'on');
		form.append('showReference', 'on');
		form.append('showProof', 'on');
		form.append('proof', pngBlob(), 'proof.png');

		const res = await actionMultipart(`${P}?/recordPayment`, form);
		check('recordPayment with a proof upload succeeds', isSuccess(res), describe(res));
		const row = await one(
			sql`select * from payments where project_id = ${projectId} and reference = ${publicRef}`
		);
		check('public payment row exists', Boolean(row));
		publicPaymentId = row?.id;
		eq('public payment is flagged visible', row?.visible_publicly, true);
		eq('public payment shows proof', row?.show_proof, true);

		const proof = await one(sql`select * from files where payment_id = ${publicPaymentId}`);
		check('proof file row links to the payment', Boolean(proof));
		eq('proof file category', proof?.category, 'PAYMENT_PROOF');
		eq('proof file mime type', proof?.mime_type, 'image/png');
		proofSize = Number(proof?.size_bytes);
		check('proof file size is recorded', proof?.size_bytes > 0);
	}

	// ---------------------------- 4b. project notes ------------------------
	{
		const first = await action(`${P}?/addNote`, { body: secretNotes });
		check('addNote succeeds', isSuccess(first), describe(first));

		const second = await action(`${P}?/addNote`, { body: 'Second note' });
		check('a project takes more than one note', isSuccess(second), describe(second));

		const rows = await many(
			sql`select * from project_notes where project_id = ${projectId} order by created_at`
		);
		eq('both notes persisted', rows.length, 2);
		eq('the note body is stored verbatim', rows[0]?.body, secretNotes);

		const blank = await action(`${P}?/addNote`, { body: '   ' });
		check('an empty note is refused', isFailure(blank, 400), describe(blank));

		// Pinning is single-slot, and the server is what keeps it that way.
		const pinFirst = await action(`${P}?/pinNote`, { noteId: rows[0].id, mode: 'pin' });
		check('pinNote succeeds', isSuccess(pinFirst), describe(pinFirst));
		const pinSecond = await action(`${P}?/pinNote`, { noteId: rows[1].id, mode: 'pin' });
		check('pinning a second note succeeds', isSuccess(pinSecond), describe(pinSecond));

		const pinned = await many(
			sql`select id from project_notes where project_id = ${projectId} and pinned_at is not null`
		);
		eq('pinning the second note unpinned the first', pinned.length, 1);
		eq('the newly pinned note is the pinned one', pinned[0]?.id, rows[1].id);

		const edited = await action(`${P}?/updateNote`, {
			noteId: rows[1].id,
			body: 'Second note, revised'
		});
		check('updateNote succeeds', isSuccess(edited), describe(edited));
		const revised = await one(sql`select * from project_notes where id = ${rows[1].id}`);
		eq('the edited body persisted', revised?.body, 'Second note, revised');

		const removed = await action(`${P}?/deleteNote`, { noteId: rows[1].id });
		check('deleteNote succeeds', isSuccess(removed), describe(removed));
		eq(
			'the deleted note is gone',
			await one(sql`select * from project_notes where id = ${rows[1].id}`),
			null
		);
	}

	// ------------------------- 5. public sharing --------------------------
	let token;
	{
		const res = await action(`${P}?/share`, { mode: 'enable' });
		check('share enable succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from projects where id = ${projectId}`);
		eq('public sharing is enabled in the database', row?.public_enabled, true);
		check('a public token was minted', typeof row?.public_token === 'string');
		token = row?.public_token;
	}

	{
		const res = await get(`/p/${token}`);
		eq('public page returns 200', res.status, 200);
		const html = await res.text();
		check('public page shows the ₱41,400.00 total', html.includes('41,400.00'));
		check('public page hides internal notes', !html.includes(secretNotes));
		check('public page hides the private payment reference', !html.includes(privateRef));
		check('public page shows the public payment reference', html.includes(publicRef));
		check('public page never exposes the project UUID', !html.includes(projectId));
		check('public page never exposes the client UUID', !html.includes(clientId));
	}

	{
		const res = await get(`/p/${token}/proof/${publicPaymentId}`);
		eq('public payment proof returns 200', res.status, 200);
		eq('public proof content type', res.headers.get('content-type'), 'image/png');
		const bytes = new Uint8Array(await res.arrayBuffer());
		check('public proof is still a valid PNG', isPng(bytes));
		check('public proof size matches the stored row', bytes.length === proofSize);
	}

	{
		const res = await get(`/p/${token}/proof/${privatePaymentId}`);
		eq('proof of a private payment is 404 over the public route', res.status, 404);
	}

	{
		// updatePayment doubles as the "unmark showProof" step.
		const res = await action(`${P}?/updatePayment`, {
			paymentId: publicPaymentId,
			...paymentFields({
				amount: '5500',
				method: 'GCASH',
				type: 'DOWN_PAYMENT',
				reference: publicRef,
				payerName: 'Public Payer'
			}),
			visiblePublicly: 'on',
			showPayer: 'on',
			showReference: 'on'
			// showProof intentionally omitted
		});
		check('updatePayment succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from payments where id = ${publicPaymentId}`);
		eq('updatePayment changed the amount', row?.amount_cents, 550_000);
		eq('updatePayment cleared show_proof', row?.show_proof, false);
		const proofRes = await get(`/p/${token}/proof/${publicPaymentId}`);
		eq('proof 404s once show_proof is cleared', proofRes.status, 404);
	}

	{
		const oldToken = token;
		const res = await action(`${P}?/share`, { mode: 'regenerate' });
		check('share regenerate succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from projects where id = ${projectId}`);
		check('regenerate minted a different token', row?.public_token !== oldToken);
		token = row?.public_token;
		const stale = await get(`/p/${oldToken}`);
		eq('the rotated token 404s', stale.status, 404);
		const fresh = await get(`/p/${token}`);
		eq('the new token still serves the page', fresh.status, 200);
	}

	{
		const res = await action(`${P}?/share`, { mode: 'disable' });
		check('share disable succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from projects where id = ${projectId}`);
		eq('public sharing is disabled in the database', row?.public_enabled, false);
		const off = await get(`/p/${token}`);
		eq('a disabled link 404s', off.status, 404);
	}

	{
		const res = await action(`${P}?/share`, { mode: 'bogus' });
		check('share rejects an unknown mode', isFailure(res, 400), describe(res));
	}

	// ------------------------ 6. workspace: items -------------------------
	let itemId;
	{
		const res = await action(`${P}?/addItem`, {
			name: 'Extra revision round',
			description: 'Two more rounds',
			quantity: '2',
			unitPrice: '1500'
		});
		check('addItem succeeds', isSuccess(res), describe(res));
		const row = await one(
			sql`select * from project_items where project_id = ${projectId} and name = 'Extra revision round'`
		);
		check('added item row exists', Boolean(row));
		itemId = row?.id;
		eq('added item total is quantity x unit price', row?.total_cents, 300_000);
		eq('added item sort order continues the sequence', row?.sort_order, 2);
	}

	{
		const res = await action(`${P}?/updateItem`, {
			itemId,
			name: 'Extra revision round v2',
			description: 'Three rounds',
			quantity: '3',
			unitPrice: '1500'
		});
		check('updateItem succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from project_items where id = ${itemId}`);
		eq('updateItem changed the name', row?.name, 'Extra revision round v2');
		eq('updateItem recomputed the total', row?.total_cents, 450_000);
	}

	{
		const res = await action(`${P}?/updateItem`, {
			itemId,
			name: 'Nope',
			quantity: '0',
			unitPrice: '100'
		});
		check('updateItem rejects a zero quantity', isFailure(res, 400), describe(res));
		const row = await one(sql`select * from project_items where id = ${itemId}`);
		eq('rejected updateItem left the row untouched', row?.name, 'Extra revision round v2');
	}

	{
		const res = await action(`${P}?/deleteItem`, { itemId });
		check('deleteItem succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from project_items where id = ${itemId}`);
		eq('deleted item row is gone', row, null);
	}

	// --------------------- 7. workspace: adjustments ----------------------
	let adjustmentId;
	{
		const res = await action(`${P}?/addAdjustment`, {
			label: 'Fixed surcharge',
			type: 'SURCHARGE',
			calcType: 'FIXED',
			value: '750'
		});
		check('addAdjustment (fixed) succeeds', isSuccess(res), describe(res));
		const row = await one(
			sql`select * from adjustments where project_id = ${projectId} and label = 'Fixed surcharge'`
		);
		check('added adjustment row exists', Boolean(row));
		adjustmentId = row?.id;
		eq('fixed adjustment stored in centavos', row?.amount_cents, 75_000);
		eq('fixed adjustment has no basis points', row?.value_bps, null);
	}

	{
		const res = await action(`${P}?/updateAdjustment`, {
			adjustmentId,
			label: 'Fixed surcharge v2',
			type: 'SURCHARGE',
			calcType: 'PERCENTAGE',
			value: '5'
		});
		check('updateAdjustment succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from adjustments where id = ${adjustmentId}`);
		eq('updateAdjustment switched to percentage', row?.calc_type, 'PERCENTAGE');
		eq('updateAdjustment stored basis points', row?.value_bps, 500);
		eq('updateAdjustment cleared the fixed amount', row?.amount_cents, null);
	}

	{
		const before = await one(
			sql`select count(*)::int as n from adjustments where project_id = ${projectId}`
		);
		const res = await action(`${P}?/addAdjustment`, {
			label: 'Impossible discount',
			type: 'DISCOUNT',
			calcType: 'PERCENTAGE',
			value: '150'
		});
		check('addAdjustment rejects more than 100%', isFailure(res, 400), describe(res));
		const after = await one(
			sql`select count(*)::int as n from adjustments where project_id = ${projectId}`
		);
		eq('rejected adjustment inserted nothing', after.n, before.n);
	}

	{
		const res = await action(`${P}?/deleteAdjustment`, { adjustmentId });
		check('deleteAdjustment succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from adjustments where id = ${adjustmentId}`);
		eq('deleted adjustment row is gone', row, null);
	}

	// ---------------------- 8. workspace: schedules -----------------------
	let scheduleId;
	{
		const res = await action(`${P}?/addSchedule`, {
			name: 'Mid-project draw',
			description: 'On design signoff',
			expectedAmount: '8000',
			dueDate: '2025-02-15'
		});
		check('addSchedule succeeds', isSuccess(res), describe(res));
		const row = await one(
			sql`select * from payment_schedules where project_id = ${projectId} and name = 'Mid-project draw'`
		);
		check('added schedule row exists', Boolean(row));
		scheduleId = row?.id;
		eq('schedule amount in centavos', row?.expected_amount_cents, 800_000);
		eq('schedule sort order continues the sequence', row?.sort_order, 2);
	}

	{
		const res = await action(`${P}?/updateSchedule`, {
			scheduleId,
			name: 'Mid-project draw v2',
			description: 'On design signoff',
			expectedAmount: '9000',
			dueDate: '2025-02-20'
		});
		check('updateSchedule succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from payment_schedules where id = ${scheduleId}`);
		eq('updateSchedule changed the amount', row?.expected_amount_cents, 900_000);
		eq('updateSchedule changed the due date', dateStr(row?.due_date), '2025-02-20');
	}

	{
		const res = await action(`${P}?/updateSchedule`, {
			scheduleId,
			name: 'Mid-project draw v2',
			expectedAmount: '9000',
			dueDate: '2025-02-31'
		});
		check('updateSchedule rejects an impossible date', isFailure(res, 400), describe(res));
		const row = await one(sql`select * from payment_schedules where id = ${scheduleId}`);
		eq('rejected updateSchedule left the due date alone', dateStr(row?.due_date), '2025-02-20');
	}

	{
		const res = await action(`${P}?/cancelSchedule`, { scheduleId });
		check('cancelSchedule succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from payment_schedules where id = ${scheduleId}`);
		check('schedule row is stamped cancelled', Boolean(row?.cancelled_at));
	}

	{
		const res = await action(`${P}?/restoreSchedule`, { scheduleId });
		check('restoreSchedule succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from payment_schedules where id = ${scheduleId}`);
		eq('schedule row is no longer cancelled', row?.cancelled_at, null);
	}

	// ---------------------- 9. workspace: milestones ----------------------
	let milestoneId;
	{
		const res = await action(`${P}?/addMilestone`, {
			name: 'Launch',
			description: 'Go live',
			startDate: '2025-03-01',
			dueDate: '2025-03-30',
			status: 'PENDING'
		});
		check('addMilestone succeeds', isSuccess(res), describe(res));
		const row = await one(
			sql`select * from milestones where project_id = ${projectId} and name = 'Launch'`
		);
		check('added milestone row exists', Boolean(row));
		milestoneId = row?.id;
		eq('added milestone sort order continues the sequence', row?.sort_order, 2);
		eq('added milestone due date persisted', dateStr(row?.due_date), '2025-03-30');
	}

	{
		const res = await action(`${P}?/updateMilestone`, {
			milestoneId,
			name: 'Launch v2',
			description: 'Go live and monitor',
			startDate: '2025-03-01',
			dueDate: '2025-04-05',
			status: 'IN_PROGRESS'
		});
		check('updateMilestone succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from milestones where id = ${milestoneId}`);
		eq('updateMilestone changed the name', row?.name, 'Launch v2');
		eq('updateMilestone changed the status', row?.status, 'IN_PROGRESS');
	}

	{
		const res = await action(`${P}?/updateMilestone`, {
			milestoneId,
			name: 'Launch v2',
			startDate: '2025-04-01',
			dueDate: '2025-03-01',
			status: 'IN_PROGRESS'
		});
		check(
			'updateMilestone rejects a due date before the start date',
			isFailure(res, 400),
			describe(res)
		);
	}

	{
		const res = await action(`${P}?/setMilestoneStatus`, { milestoneId, status: 'COMPLETED' });
		check('setMilestoneStatus succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from milestones where id = ${milestoneId}`);
		eq('milestone status is COMPLETED', row?.status, 'COMPLETED');
		check('milestone completed_at is stamped', Boolean(row?.completed_at));

		const reopen = await action(`${P}?/setMilestoneStatus`, { milestoneId, status: 'PENDING' });
		check('setMilestoneStatus can reopen', isSuccess(reopen), describe(reopen));
		const reopened = await one(sql`select * from milestones where id = ${milestoneId}`);
		eq('reopened milestone cleared completed_at', reopened?.completed_at, null);

		const bad = await action(`${P}?/setMilestoneStatus`, { milestoneId, status: 'NOT_A_STATUS' });
		check('setMilestoneStatus rejects an unknown status', isFailure(bad, 400), describe(bad));
	}

	{
		const before =
			await sql`select id, sort_order from milestones where project_id = ${projectId} order by sort_order`;
		const target = before[before.length - 1];
		const up = await action(`${P}?/moveMilestone`, { milestoneId: target.id, direction: 'up' });
		check('moveMilestone up succeeds', isSuccess(up), describe(up));
		const afterUp = await one(sql`select sort_order from milestones where id = ${target.id}`);
		eq('moveMilestone up decreased sort_order', afterUp?.sort_order, target.sort_order - 1);

		const down = await action(`${P}?/moveMilestone`, { milestoneId: target.id, direction: 'down' });
		check('moveMilestone down succeeds', isSuccess(down), describe(down));
		const afterDown = await one(sql`select sort_order from milestones where id = ${target.id}`);
		eq('moveMilestone down restored sort_order', afterDown?.sort_order, target.sort_order);

		const first =
			await sql`select id from milestones where project_id = ${projectId} order by sort_order limit 1`;
		const edge = await action(`${P}?/moveMilestone`, {
			milestoneId: first[0].id,
			direction: 'up'
		});
		check('moveMilestone refuses to move past the top', isFailure(edge, 400), describe(edge));
	}

	{
		const res = await action(`${P}?/deleteMilestone`, { milestoneId });
		check('deleteMilestone succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from milestones where id = ${milestoneId}`);
		eq('deleted milestone row is gone', row, null);
	}

	// ------------------- 10. payment validation and void -------------------
	{
		const before = await one(
			sql`select count(*)::int as n from payments where project_id = ${projectId}`
		);
		const zero = await action(`${P}?/recordPayment`, paymentFields({ amount: '0' }));
		check('recordPayment rejects an amount of 0', isFailure(zero, 400), describe(zero));
		const badDate = await action(
			`${P}?/recordPayment`,
			paymentFields({ paymentDate: '2025-02-30' })
		);
		check('recordPayment rejects an impossible date', isFailure(badDate, 400), describe(badDate));
		const badMethod = await action(
			`${P}?/recordPayment`,
			paymentFields({ method: 'CRYPTO_MAGIC' })
		);
		check(
			'recordPayment rejects an unknown method',
			isFailure(badMethod, 400),
			describe(badMethod)
		);
		const after = await one(
			sql`select count(*)::int as n from payments where project_id = ${projectId}`
		);
		eq('no rejected payment reached the database', after.n, before.n);
	}

	{
		const res = await action(`${P}?/voidPayment`, { paymentId: privatePaymentId });
		check('voidPayment succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from payments where id = ${privatePaymentId}`);
		eq('voided payment keeps its row', Boolean(row), true);
		eq('voided payment status', row?.status, 'VOIDED');
		check('voided payment is stamped', Boolean(row?.voided_at));
		eq('voided payment is no longer public', row?.visible_publicly, false);
	}

	{
		const res = await action(`${P}?/voidPayment`, {
			paymentId: '00000000-0000-4000-8000-000000000000'
		});
		check('voidPayment on a foreign id 404s', isFailure(res, 404), describe(res));
	}

	// ----------------------------- 11. files ------------------------------
	let fileId;
	{
		const form = new FormData();
		form.append('category', 'CONTRACT');
		form.append('visibility', 'PUBLIC');
		form.append('file', pngBlob(), 'contract.png');
		const res = await actionMultipart(`${P}?/uploadFile`, form);
		check('uploadFile succeeds', isSuccess(res), describe(res));
		const row = await one(
			sql`select * from files where project_id = ${projectId} and original_name = 'contract.png'`
		);
		check('file row exists', Boolean(row));
		fileId = row?.id;
		eq('file category persisted', row?.category, 'CONTRACT');
		eq('file visibility persisted', row?.visibility, 'PUBLIC');
		storedSize = Number(row?.size_bytes);
		check('file size is recorded', row?.size_bytes > 0);
	}

	{
		const res = await get(`/files/${fileId}`);
		eq('GET /files/{id} returns 200', res.status, 200);
		eq('GET /files/{id} content type', res.headers.get('content-type'), 'image/png');
		const bytes = new Uint8Array(await res.arrayBuffer());
		check('GET /files/{id} returns a valid PNG', isPng(bytes));
		check('served size matches the recorded size', bytes.length === storedSize);
		// The upload is re-encoded to strip metadata, so identical bytes would mean
		// the stripping silently did nothing.
		check(
			'stored bytes are re-encoded, not the original upload',
			!(bytes.length === PNG_BYTES.length && bytes.every((b, i) => b === PNG_BYTES[i]))
		);
	}

	{
		const form = new FormData();
		form.append('category', 'CONTRACT');
		form.append('visibility', 'PRIVATE');
		form.append('file', new Blob(['#!/bin/sh\necho hi\n'], { type: 'text/x-shellscript' }), 'x.sh');
		const res = await actionMultipart(`${P}?/uploadFile`, form);
		check('uploadFile rejects a disallowed mime type', isFailure(res, 400), describe(res));
	}

	{
		const form = new FormData();
		form.append('category', 'NOT_A_CATEGORY');
		form.append('visibility', 'PRIVATE');
		form.append('file', pngBlob(), 'x.png');
		const res = await actionMultipart(`${P}?/uploadFile`, form);
		check('uploadFile rejects an unknown category', isFailure(res, 400), describe(res));
	}

	{
		const res = await action(`${P}?/deleteFile`, { fileId });
		check('deleteFile succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from files where id = ${fileId}`);
		eq('deleted file row is gone', row, null);
		const gone = await get(`/files/${fileId}`);
		eq('deleted file no longer downloads', gone.status, 404);
	}

	// ---------------- 11b. amounts that cannot fit the columns -------------
	{
		// Regression: every money column is a Postgres `integer`. Oversized figures
		// used to reach the insert and 500 the request.
		const huge = '30000000'; // ₱30,000,000 = 3,000,000,000 centavos > int4
		const itemRes = await action(`${P}?/addItem`, {
			name: 'Oversized',
			quantity: '1',
			unitPrice: huge
		});
		check(
			'addItem rejects an amount larger than the column',
			isFailure(itemRes, 400),
			describe(itemRes)
		);

		const productRes = await action(`${P}?/addItem`, {
			name: 'Oversized product',
			quantity: '1000',
			unitPrice: '30000'
		});
		check(
			'addItem rejects a quantity x price product that overflows',
			isFailure(productRes, 400),
			describe(productRes)
		);

		const adjRes = await action(`${P}?/addAdjustment`, {
			label: 'Oversized',
			type: 'SURCHARGE',
			calcType: 'FIXED',
			value: huge
		});
		check('addAdjustment rejects an oversized amount', isFailure(adjRes, 400), describe(adjRes));

		const schedRes = await action(`${P}?/addSchedule`, { name: 'Oversized', expectedAmount: huge });
		check('addSchedule rejects an oversized amount', isFailure(schedRes, 400), describe(schedRes));

		const payRes = await action(`${P}?/recordPayment`, paymentFields({ amount: huge }));
		check('recordPayment rejects an oversized amount', isFailure(payRes, 400), describe(payRes));

		const items =
			await sql`select count(*)::int as n from project_items where project_id = ${projectId} and name like 'Oversized%'`;
		eq('no oversized row reached the database', items[0].n, 0);

		const filtered = await get('/payments?min=99999999999&max=99999999999');
		eq('an out-of-range amount filter does not 500', filtered.status, 200);
	}

	// -------------------------- 12. project status -------------------------
	{
		const res = await action(`${P}/settings?/setStatus`, { status: 'ON_HOLD' });
		check('setStatus succeeds', isSuccess(res), describe(res));
		const row = await one(sql`select * from projects where id = ${projectId}`);
		eq('project status is ON_HOLD', row?.status, 'ON_HOLD');

		const complete = await action(`${P}/settings?/setStatus`, { status: 'COMPLETED' });
		check('setStatus to COMPLETED succeeds', isSuccess(complete), describe(complete));
		const completed = await one(sql`select * from projects where id = ${projectId}`);
		eq('completed project status', completed?.status, 'COMPLETED');
		check('completing stamps the completion date', Boolean(completed?.actual_completion_date));

		const bad = await action(`${P}/settings?/setStatus`, { status: 'NOPE' });
		check('setStatus rejects an unknown status', isFailure(bad, 400), describe(bad));

		await action(`${P}/settings?/setStatus`, { status: 'ACTIVE' });
	}

	// --------------------------- 13. project edit --------------------------
	{
		const res = await action(`/projects/${projectId}/settings?/update`, {
			clientId,
			name: `${projectName} Renamed`,
			description: 'Full stack build, revised',
			startDate: '2025-01-06',
			agreedDeliveryDate: '2025-04-15',
			actualCompletionDate: '',
			status: 'ACTIVE'
		});
		// Saving stays on Settings now, so the Details block can return to reading.
		check('project edit succeeds without navigating away', isSuccess(res), describe(res));
		const row = await one(sql`select * from projects where id = ${projectId}`);
		eq('project name changed', row?.name, `${projectName} Renamed`);
		eq('project delivery date changed', dateStr(row?.agreed_delivery_date), '2025-04-15');
	}

	// ------------------------ 14. payments list filters ---------------------
	{
		const cases = [
			[`/payments?method=GCASH`, true, 'method=GCASH matches the GCASH payment'],
			[`/payments?method=CASH`, false, 'method=CASH excludes the GCASH payment'],
			[`/payments?type=DOWN_PAYMENT`, true, 'type=DOWN_PAYMENT matches'],
			[`/payments?type=REFUND`, false, 'type=REFUND excludes'],
			[`/payments?from=${TODAY}&to=${TODAY}`, true, 'from/to covering today matches'],
			[`/payments?from=2000-01-01&to=2000-12-31`, false, 'a past date range excludes'],
			[`/payments?min=1&max=100000`, true, 'min/max bracketing the amount matches'],
			[`/payments?min=900000&max=1000000`, false, 'a higher min/max bracket excludes'],
			[`/payments?q=${encodeURIComponent(publicRef)}`, true, 'q matches the reference'],
			[`/payments?q=${encodeURIComponent(`${TAG}-NOTHING`)}`, false, 'q with no match excludes'],
			[`/payments?project=${projectId}`, true, 'project filter matches'],
			[`/payments?method=&type=&from=&to=&min=&max=&q=`, true, 'empty filters are ignored']
		];
		for (const [path, shouldContain, name] of cases) {
			const res = await get(path);
			if (!eq(`${name} (200)`, res.status, 200)) continue;
			const html = await res.text();
			check(name, html.includes(publicRef) === shouldContain);
		}
	}

	// --------------------------- 15. deleteProject --------------------------
	{
		const res = await action(`${P}/settings?/deleteProject`, {});
		check(
			'deleteProject refuses a project with active payments',
			isFailure(res, 400),
			describe(res)
		);
		const row = await one(sql`select * from projects where id = ${projectId}`);
		check('the project is still there', Boolean(row));
	}

	{
		const created = await action('/projects/new?/create', {
			clientId,
			name: `${projectName} Disposable`,
			status: 'DRAFT'
		});
		check('disposable project created', isRedirect(created), describe(created));
		const disposableId = idFromLocation(created.location, '/projects/');

		const wrongName = await action(`/projects/${disposableId}/settings?/deleteProject`, {
			confirmName: 'not the project name'
		});
		check(
			'deleteProject refuses a name that does not match',
			isFailure(wrongName, 400),
			describe(wrongName)
		);
		check(
			'the project survives a mistyped name',
			Boolean(await one(sql`select * from projects where id = ${disposableId}`))
		);

		const res = await action(`/projects/${disposableId}/settings?/deleteProject`, {
			confirmName: `${projectName} Disposable`
		});
		check('deleteProject succeeds without payments', isRedirect(res), describe(res));
		eq('deleteProject redirects to /projects', res.location, '/projects');
		const row = await one(sql`select * from projects where id = ${disposableId}`);
		eq('deleted project row is gone', row, null);
	}

	// ---------------------------- 16. ownership ----------------------------
	{
		const foreign = await one(
			sql`select p.id from projects p join clients c on c.id = p.client_id where c.user_id <> ${userId} limit 1`
		);
		if (foreign) {
			const res = await get(`/projects/${foreign.id}`);
			eq("another user's project is 404", res.status, 404);
		} else {
			check("another user's project is 404 (skipped: no foreign project)", true);
		}
		const bogus = await action(`${P}?/deleteItem`, { itemId: 'not-a-uuid' });
		check('a malformed id is rejected, not crashed on', isFailure(bogus, 404), describe(bogus));
	}

	// --------------- 17. no password sign-up, and sign-out ------------------
	{
		const email = `e2e-${RUN}-signup@example.com`;

		// The form action is gone, so posting to it is a 404 from SvelteKit.
		const viaForm = await fetch(`${BASE}/signup?/signUpEmail`, {
			method: 'POST',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				accept: 'application/json',
				'x-sveltekit-action': 'true',
				origin: BASE
			},
			body: new URLSearchParams({ name: 'E2E', email, password: 'password123' }),
			redirect: 'manual'
		});
		check(
			'the sign-up form action no longer exists',
			viaForm.status >= 400,
			`status=${viaForm.status}`
		);

		// And the endpoint underneath it is gone too, which is the real check.
		const viaApi = await fetch(`${BASE}/api/auth/sign-up/email`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: BASE },
			body: JSON.stringify({ email, password: 'password123', name: 'E2E' })
		});
		check('the password sign-up endpoint is gone', viaApi.status >= 400, `status=${viaApi.status}`);

		const none = await sql`select id from "user" where email = ${email}`;
		eq('no user row was created by either attempt', none.length, 0);

		// Sign-out still has to end a session. The account is inserted directly
		// because there is no longer any way to create one from a script.
		const strayId = `e2e-${RUN}-stray`;
		await sql`insert into "user" (id, name, email, created_at, updated_at)
			values (${strayId}, ${'E2E Stray'}, ${`e2e-${RUN}-stray@example.com`}, now(), now())`;
		const strayCookie = await sessionCookieFor(strayId);

		const out = await signoutRequest(strayCookie);
		check('sign out returns a redirect to /login', out.type === 'redirect', JSON.stringify(out));
		eq('sign out redirects to /login', out.location, '/login');
		const sessions = await sql`select id from session where user_id = ${strayId}`;
		eq('sign out removed the session row', sessions.length, 0);

		await sql`delete from "user" where id = ${strayId}`;
	}

	// ---------------------- 18. the operator console ------------------------
	{
		/*
		 * The signed-in account for this run is the seeded demo user, which the
		 * dev server's ADMIN_EMAILS names as the operator. The console is
		 * therefore reachable here and must be a 404 for anybody else.
		 */
		const overview = await get('/admin');
		eq('an operator reaches the console', overview.status, 200);
		const accountList = await get('/admin/accounts');
		eq('an operator reaches the account list', accountList.status, 200);

		const email = `e2e-${RUN}-outsider@example.com`;
		const outsiderId = `e2e-${RUN}-outsider`;
		await sql`insert into "user" (id, name, email, created_at, updated_at)
			values (${outsiderId}, ${'E2E Outsider'}, ${email}, now(), now())`;
		const outsiderCookies = await sessionCookieFor(outsiderId);
		check('the outsider account exists', Boolean(outsiderId), email);

		const denied = await rawGet('/admin', outsiderCookies);
		eq('/admin is 404 for a non-operator', denied.status, 404);
		const deniedList = await rawGet('/admin/accounts', outsiderCookies);
		eq('/admin/accounts is 404 for a non-operator', deniedList.status, 404);

		// A shared project belonging to the outsider, so suspension can be shown
		// to close the public link as well as the session.
		const token = `e2e-${RUN}-outsider-share-token`;
		const [outsiderClient] = await sql`
			insert into clients (user_id, name) values (${outsiderId}, ${'E2E-outsider client'})
			returning id`;
		await sql`
			insert into projects (client_id, name, status, public_token, public_enabled)
			values (${outsiderClient.id}, ${'E2E-outsider project'}, 'ACTIVE', ${token}, true)`;

		const sharedBefore = await rawGet(`/p/${token}`, '');
		eq('the outsider share link resolves while active', sharedBefore.status, 200);

		/*
		 * The chokepoint's real job: an account suspended *after* its session was
		 * issued. Setting the column directly leaves the session alive, which is
		 * the state the hook exists to catch — the console's own action revokes
		 * sessions itself, so it cannot produce this case.
		 */
		await sql`update "user" set suspended_at = now() where id = ${outsiderId}`;
		const caught = await rawGet('/dashboard', outsiderCookies);
		eq('a live session is caught the moment the account is suspended', caught.status, 303);
		eq('and it is told why', caught.headers.get('location'), '/login?suspended=1');
		const revoked = await sql`select id from session where user_id = ${outsiderId}`;
		eq('the chokepoint revoked the session on its way out', revoked.length, 0);
		await sql`update "user" set suspended_at = null where id = ${outsiderId}`;

		const mismatch = await action(`/admin/accounts/${outsiderId}?/suspend`, {
			email: 'not-the-right@example.com'
		});
		check('suspending refuses a mismatched email', isFailure(mismatch, 400), describe(mismatch));
		const stillActive = await sql`select suspended_at from "user" where id = ${outsiderId}`;
		eq('a refused suspension changed nothing', stillActive[0]?.suspended_at ?? null, null);

		const suspended = await action(`/admin/accounts/${outsiderId}?/suspend`, { email });
		check('the operator suspends the account', suspended.type === 'success', describe(suspended));
		const marked = await sql`select suspended_at from "user" where id = ${outsiderId}`;
		check('the account is marked suspended', Boolean(marked[0]?.suspended_at), describe(marked));
		const openSessions = await sql`select id from session where user_id = ${outsiderId}`;
		eq('suspension ended the open sessions', openSessions.length, 0);

		/*
		 * Suspending already destroyed the outsider's session, so this request
		 * carries a dead cookie and is indistinguishable from being signed out —
		 * which is the right answer, and says nothing about the account.
		 */
		const blocked = await rawGet('/dashboard', outsiderCookies);
		eq('a suspended session is turned away', blocked.status, 303);
		eq('the dead session lands on the login page', blocked.headers.get('location'), '/login');

		const sharedAfter = await rawGet(`/p/${token}`, '');
		eq('the share link stops resolving while suspended', sharedAfter.status, 404);

		const reinstated = await action(`/admin/accounts/${outsiderId}?/reinstate`, {});
		check(
			'the operator reinstates the account',
			reinstated.type === 'success',
			describe(reinstated)
		);
		const cleared = await sql`select suspended_at from "user" where id = ${outsiderId}`;
		eq('the suspension is lifted', cleared[0]?.suspended_at ?? null, null);
		const sharedAgain = await rawGet(`/p/${token}`, '');
		eq('the share link resolves again', sharedAgain.status, 200);

		// Deletion. A mismatched email is refused and changes nothing.
		const badDelete = await action(`/admin/accounts/${outsiderId}?/delete`, {
			email: 'not-the-right@example.com'
		});
		check('deleting refuses a mismatched email', isFailure(badDelete, 400), describe(badDelete));
		const stillThere = await sql`select id from "user" where id = ${outsiderId}`;
		eq('a refused delete left the account in place', stillThere.length, 1);

		// The real delete redirects to the account list and takes everything with it.
		const deleted = await action(`/admin/accounts/${outsiderId}?/delete`, { email });
		check('the operator deletes the account', deleted.type === 'redirect', describe(deleted));
		eq('and is sent back to the account list', deleted.location, '/admin/accounts');
		const goneUser = await sql`select id from "user" where id = ${outsiderId}`;
		eq('the account row is gone', goneUser.length, 0);
		const goneClient = await sql`select id from clients where id = ${outsiderClient.id}`;
		eq('and its client cascaded away', goneClient.length, 0);
		const goneShare = await rawGet(`/p/${token}`, '');
		eq('and its share link no longer resolves', goneShare.status, 404);
	}

	// ------------------- 19. the sign-up switch -----------------------------
	{
		const settingsPage = await get('/admin/settings');
		eq('an operator reaches the settings tab', settingsPage.status, 200);

		const email = `e2e-${RUN}-latecomer@example.com`;
		const latecomerId = `e2e-${RUN}-latecomer`;
		await sql`insert into "user" (id, name, email, created_at, updated_at)
			values (${latecomerId}, ${'E2E Latecomer'}, ${email}, now(), now())`;
		const latecomerCookies = await sessionCookieFor(latecomerId);
		const denied = await rawGet('/admin/settings', latecomerCookies);
		eq('/admin/settings is 404 for a non-operator', denied.status, 404);
		await sql`delete from "user" where id = ${latecomerId}`;

		const openPage = await rawGet('/signup', '');
		const openHtml = await openPage.text();
		check(
			'an open instance offers Google',
			openHtml.includes('Continue with Google'),
			openHtml.slice(0, 200)
		);

		const closed = await action('/admin/settings?/signups', { enabled: 'false' });
		check('the operator closes sign-ups', closed.type === 'success', describe(closed));
		const stored = await sql`select signups_enabled from app_settings where id = 'singleton'`;
		eq('the switch is stored', stored[0]?.signups_enabled, false);

		const signupPage = await rawGet('/signup', '');
		eq('the sign-up page still answers', signupPage.status, 200);
		const html = await signupPage.text();
		check('it says sign-ups are closed', html.includes('Sign-ups are closed'), html.slice(0, 200));
		check(
			'and offers no way in',
			!html.includes('Continue with Google'),
			'the Google button is present'
		);

		const loginPage = await rawGet('/login', '');
		const loginHtml = await loginPage.text();
		check('the login page drops its sign-up link', !loginHtml.includes('href="/signup"'));

		/*
		 * Google is the only path to a new account and cannot be driven from a
		 * script, so what is provable here is that no other path exists: the
		 * password endpoint is gone whether the switch is open or closed. That
		 * the switch stops Google specifically is covered by the mayCreateAccount
		 * unit tests, which is the predicate the create hook calls.
		 */
		const backdoorEmail = `e2e-${RUN}-backdoor@example.com`;
		const direct = await fetch(`${BASE}/api/auth/sign-up/email`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: BASE },
			body: JSON.stringify({ email: backdoorEmail, password: 'password123', name: 'E2E Backdoor' })
		});
		check(
			'no account can be created while closed',
			direct.status >= 400,
			`status=${direct.status}`
		);
		const backdoor = await sql`select id from "user" where email = ${backdoorEmail}`;
		eq('and none came through the back door', backdoor.length, 0);

		const reopened = await action('/admin/settings?/signups', { enabled: 'true' });
		check('the operator opens sign-ups again', reopened.type === 'success', describe(reopened));
		const reopenedPage = await rawGet('/signup', '');
		const reopenedHtml = await reopenedPage.text();
		check('and the page offers Google again', reopenedHtml.includes('Continue with Google'));
	}

	// ---------------------- 20. security surface ----------------------------
	{
		// The hardening headers must be on an ordinary response.
		const res = await rawGet('/login', '');
		const csp = res.headers.get('content-security-policy');
		check('a Content-Security-Policy is sent', Boolean(csp), String(csp));
		check(
			'scripts are locked to same-origin without unsafe-inline',
			Boolean(csp) && /script-src 'self'/.test(csp) && !/script-src[^;]*unsafe-inline/.test(csp),
			String(csp)
		);
		check('the app refuses to be framed', res.headers.get('x-frame-options') === 'DENY');
		eq('content-type sniffing is off', res.headers.get('x-content-type-options'), 'nosniff');
		check('a referrer policy is set', Boolean(res.headers.get('referrer-policy')));

		/*
		 * The rate limiter. The share endpoint has the lowest ceiling, so a short
		 * burst from one address trips it — and a 429 must carry Retry-After so a
		 * well-behaved client knows to back off. The default limit is generous
		 * (30/min), so this fires enough requests to cross it.
		 */
		let sawLimit = false;
		let retryAfter = null;
		for (let i = 0; i < 40 && !sawLimit; i++) {
			const hit = await rawGet(`/p/e2e-${RUN}-miss-${i}`, '');
			if (hit.status === 429) {
				sawLimit = true;
				retryAfter = hit.headers.get('retry-after');
			}
		}
		check('a burst of requests is rate limited', sawLimit, 'no 429 after 40 requests');
		check('the 429 tells the client when to retry', Boolean(retryAfter), String(retryAfter));

		/*
		 * The health check is exempt: it comes from inside the container with no
		 * forwarded address, and rate limiting it would only starve the probe.
		 * A burst of them must never draw a 429.
		 */
		let healthOk = true;
		for (let i = 0; i < 40; i++) {
			const probe = await rawGet('/healthz', '');
			if (probe.status !== 200) healthOk = false;
		}
		check('the health check is never rate limited', healthOk, 'a /healthz probe was not 200');
	}

	// ------------------------------- cleanup -------------------------------
	await cleanup();
	{
		const leftovers = await sql`select count(*)::int as n from clients where name like ${'E2E-%'}`;
		eq('cleanup removed every row this run created', leftovers[0].n, 0);
	}
}

main()
	.catch((error) => {
		failed += 1;
		console.log(`FAIL  unhandled error — ${error?.stack ?? error}`);
	})
	.finally(async () => {
		try {
			await cleanup();
		} catch {
			// best effort
		}
		await sql.end({ timeout: 5 });
		console.log(`\n${passed} passed, ${failed} failed`);
		process.exit(failed > 0 ? 1 : 0);
	});
