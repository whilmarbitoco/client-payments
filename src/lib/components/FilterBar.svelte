<script lang="ts">
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { activeFilterCount, buildQueryUrl } from '$lib/utils/query';
	import { formatDate } from '$lib/utils/dates';
	import { formatMoney } from '$lib/utils/money';
	import { parseMoneyToCents } from '$lib/utils/money';

	export interface FilterOption {
		value: string;
		label: string;
	}

	export type FilterField =
		| {
				kind: 'select';
				key: string;
				label: string;
				anyLabel: string;
				options: FilterOption[];
		  }
		| {
				kind: 'range';
				keys: [string, string];
				label: string;
				input: 'date' | 'amount';
		  };

	let {
		action,
		values,
		fields,
		search,
		panelLabel = 'Filters'
	}: {
		/** The list path — used as the form action and the base for every URL. */
		action: string;
		/** The page's normalised filters, i.e. what is actually applied. */
		values: Record<string, string>;
		fields: FilterField[];
		search?: { key?: string; label: string; placeholder: string; chip?: boolean };
		panelLabel?: string;
	} = $props();

	const searchKey = $derived(search?.key ?? 'q');

	/**
	 * The panel edits a draft. Applying navigates; closing without applying
	 * discards, so a half-made change never lingers into the next open.
	 */
	let draft = $state(untrack(() => ({ ...values })));
	$effect(() => {
		draft = { ...values };
	});

	let open = $state(false);
	let summaryEl = $state<HTMLElement>();
	let panelEl = $state<HTMLElement>();

	const uid = $props.id();

	const filterKeys = $derived(
		fields.flatMap((field) => (field.kind === 'select' ? [field.key] : field.keys))
	);
	const activeCount = $derived(activeFilterCount(values, filterKeys));

	/** Chips read the applied values, never the draft — they must not promise
	 * a filter that has not been navigated to yet. */
	const chips = $derived.by(() => {
		const list: { key: string; label: string; href: string }[] = [];

		if (search?.chip !== false && values[searchKey]) {
			list.push({
				key: searchKey,
				label: `Search: "${values[searchKey]}"`,
				href: clearedHref({ [searchKey]: '' })
			});
		}

		for (const field of fields) {
			if (field.kind === 'select') {
				const value = values[field.key];
				if (!value) continue;
				// A value with no matching option (a bookmarked URL, a deleted client)
				// still gets a chip, or the list is narrowed with no way to widen it.
				const option = field.options.find((o) => o.value === value);
				list.push({
					key: field.key,
					label: `${field.label}: ${option?.label ?? 'Unknown'}`,
					href: clearedHref({ [field.key]: '' })
				});
				continue;
			}

			const [fromKey, toKey] = field.keys;
			const from = values[fromKey];
			const to = values[toKey];
			if (!from && !to) continue;
			list.push({
				key: fromKey,
				label: `${field.label}: ${rangeText(field.input, from, to)}`,
				href: clearedHref({ [fromKey]: '', [toKey]: '' })
			});
		}

		return list;
	});

	function clearedHref(overrides: Record<string, string>): string {
		return buildQueryUrl(action, page.url.searchParams, { ...overrides, page: '' });
	}

	function money(raw: string): string {
		const cents = parseMoneyToCents(raw);
		return cents === null ? raw : formatMoney(cents);
	}

	function rangeText(input: 'date' | 'amount', from: string, to: string): string {
		const show = (v: string) => (input === 'date' ? formatDate(v) : money(v));
		if (from && to) return `${show(from)} – ${show(to)}`;
		if (from) return `from ${show(from)}`;
		return `up to ${show(to)}`;
	}

	/** Everything the form should carry, with `page` deliberately absent so any
	 * change returns to the first page. */
	function draftHref(): string {
		const overrides: Record<string, string> = { page: '' };
		for (const key of [searchKey, ...filterKeys]) overrides[key] = draft[key] ?? '';
		return buildQueryUrl(action, page.url.searchParams, overrides);
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		open = false;
		summaryEl?.focus();
		void gotoDraft();
	}

	async function gotoDraft() {
		const { goto } = await import('$app/navigation');
		await goto(draftHref(), { keepFocus: true, noScroll: true });
	}

	function onToggle(event: Event) {
		open = (event.currentTarget as HTMLDetailsElement).open;
		if (open) {
			// Land the caret on the first control rather than the panel edge.
			queueMicrotask(() => panelEl?.querySelector<HTMLElement>('select, input')?.focus());
		} else {
			draft = { ...values };
		}
	}

	function onWindowClick(event: MouseEvent) {
		if (!open) return;
		const target = event.target as Node;
		if (panelEl?.contains(target) || summaryEl?.contains(target)) return;
		open = false;
	}
</script>

<svelte:window
	onclick={onWindowClick}
	onkeydown={(e) => {
		if (e.key === 'Escape' && open) {
			open = false;
			summaryEl?.focus();
		}
	}}
/>

<!--
	A real GET form: without JavaScript the search submits, the panel's Apply
	submits, and every chip is a plain link whose href already encodes its own
	removal. Closed <details> content is display:none, and display:none controls
	still submit, so the panel's state never changes what gets sent.
-->
<form method="GET" {action} onsubmit={submit} class="flex flex-wrap items-center gap-2">
	<div class="min-w-56 flex-1">
		<label for={`${uid}-search`} class="sr-only">{search?.label ?? 'Search'}</label>
		<input
			id={`${uid}-search`}
			name={searchKey}
			type="search"
			bind:value={draft[searchKey]}
			placeholder={search?.placeholder ?? 'Search…'}
			class="field"
		/>
	</div>

	<details bind:open class="relative w-full md:w-auto" ontoggle={onToggle}>
		<summary
			bind:this={summaryEl}
			class="btn-quiet cursor-pointer list-none select-none"
			aria-label={activeCount > 0 ? `${panelLabel}, ${activeCount} active` : panelLabel}
		>
			{panelLabel}
			{#if activeCount > 0}
				<span class="num rounded bg-blue-600 px-1.5 text-[11px] font-semibold text-white">
					{activeCount}
				</span>
			{/if}
			<span aria-hidden="true" class="text-gray-400">▾</span>
		</summary>

		<div
			bind:this={panelEl}
			class="z-20 mt-3 w-full rounded-lg border border-gray-200 bg-white p-4 md:absolute md:right-0 md:mt-2 md:w-[min(22rem,calc(100vw-2rem))] md:shadow-lg"
		>
			<div class="space-y-3">
				{#each fields as field}
					{#if field.kind === 'select'}
						<div>
							<label
								for={`${uid}-${field.key}`}
								class="mb-1 block text-xs font-medium text-gray-700"
							>
								{field.label}
							</label>
							<select
								id={`${uid}-${field.key}`}
								name={field.key}
								bind:value={draft[field.key]}
								class="field"
							>
								<option value="">{field.anyLabel}</option>
								{#each field.options as option}
									<option value={option.value}>{option.label}</option>
								{/each}
							</select>
						</div>
					{:else}
						<div>
							<span class="mb-1 block text-xs font-medium text-gray-700">{field.label}</span>
							<div class="grid grid-cols-2 gap-2">
								{#each field.keys as key, index}
									<div>
										<label for={`${uid}-${key}`} class="sr-only">
											{field.label}
											{index === 0 ? 'from' : 'to'}
										</label>
										<input
											id={`${uid}-${key}`}
											name={key}
											type={field.input === 'date' ? 'date' : 'text'}
											inputmode={field.input === 'amount' ? 'decimal' : undefined}
											placeholder={index === 0 ? 'From' : 'To'}
											bind:value={draft[key]}
											class="field num"
										/>
									</div>
								{/each}
							</div>
						</div>
					{/if}
				{/each}
			</div>

			<div class="mt-4 flex justify-end gap-2">
				<a href={action} class="btn-quiet">Reset</a>
				<button type="submit" class="btn-primary">Apply</button>
			</div>
		</div>
	</details>

	<button type="submit" class="sr-only">Apply filters</button>
</form>

{#if chips.length > 0}
	<ul class="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
		{#each chips as chip (chip.key)}
			<li>
				<a
					href={chip.href}
					class="inline-flex items-center gap-1.5 rounded border border-gray-200 bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
				>
					{chip.label}
					<span class="sr-only">— remove this filter</span>
					<span aria-hidden="true" class="text-gray-400">✕</span>
				</a>
			</li>
		{/each}
		<li>
			<a href={action} class="text-xs font-medium text-blue-700 hover:text-blue-800">Clear all</a>
		</li>
	</ul>
{/if}
