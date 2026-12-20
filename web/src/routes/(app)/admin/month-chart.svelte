<script lang="ts">
	import { BarChart } from 'layerchart';
	import * as Chart from '#lib/components/ui/chart/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	interface Series {
		label: string;
		values: number[];
	}

	/**
	 * Columns per month, two series side by side (blue, then yellow; `--chart-1/2`). Hovering a month shows its
	 * numbers; a table only screen readers see says the same.
	 */
	let { title, months, series }: { title: string; months: string[]; series: [Series, Series] } =
		$props();

	const KEYS = ['first', 'second'] as const;
	const COLORS = ['var(--chart-1)', 'var(--chart-2)'];

	const config = $derived({
		first: { label: series[0].label, color: COLORS[0] },
		second: { label: series[1].label, color: COLORS[1] }
	} satisfies Chart.ChartConfig);
	const rows = $derived(
		months.map((month, i) => ({ month, first: series[0].values[i], second: series[1].values[i] }))
	);

	const monthName = (key: string, month: 'short' | 'long') =>
		new Intl.DateTimeFormat(getLocale(), { month, timeZone: 'UTC' }).format(
			new Date(`${key}-15T12:00:00Z`)
		);
	const shortMonth = (key: string) => monthName(key, 'short').replace('.', '');
	const fullMonth = (key: string) => `${monthName(key, 'long')} ${key.slice(0, 4)}`;
</script>

<figure class="flex min-w-0 flex-col gap-4">
	<figcaption class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
		<h3 class="font-heading text-lg font-bold">{title}</h3>
		<ul class="flex flex-wrap gap-x-4 text-[15px]">
			{#each series as s, i (s.label)}
				<li class="flex items-center gap-1.5">
					<span class="size-3 rounded-[3px]" style:background={COLORS[i]} aria-hidden="true"
					></span>{s.label}
				</li>
			{/each}
		</ul>
	</figcaption>

	<!-- The picture; the table below says the same in words. -->
	<div aria-hidden="true">
		<Chart.Container {config} class="aspect-auto h-52 w-full">
			<BarChart
				data={rows}
				x="month"
				series={KEYS.map((key) => ({ key, label: config[key].label, color: config[key].color }))}
				seriesLayout="group"
				bandPadding={0.25}
				groupPadding={0.1}
				axis
				grid={{ x: false, y: true }}
				rule={false}
				props={{
					bars: { stroke: 'none', strokeWidth: 0, rounded: 'edge', radius: 4 },
					highlight: { area: { fill: 'var(--muted)', fillOpacity: 0.6 } },
					xAxis: { format: shortMonth },
					yAxis: { format: (v: number) => (Number.isInteger(v) ? String(v) : '') }
				}}
			>
				{#snippet tooltip()}
					<Chart.Tooltip indicator="line" labelFormatter={(month: string) => fullMonth(month)} />
				{/snippet}
			</BarChart>
		</Chart.Container>
	</div>

	<!-- Not shown: the same numbers for screen readers. -->
	<!-- On a wrapper: a table takes the height of its rows and would make the page longer. -->
	<div class="sr-only">
		<table>
			<caption>{title}</caption>
			<thead class="text-muted-foreground">
				<tr>
					<th class="py-1.5 font-semibold">{m.chart_month()}</th>
					{#each series as s (s.label)}
						<th class="py-1.5 text-right font-semibold">{s.label}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each months as month, i (month)}
					<tr class="border-t">
						<th scope="row" class="py-1.5 font-normal">{fullMonth(month)}</th>
						{#each series as s (s.label)}
							<td class="py-1.5 text-right tabular-nums">{s.values[i]}</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</figure>
