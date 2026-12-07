import { useState } from "react";

import { results as defaultResults, type Variant } from "@/lib/results";

// 数値の書式は固定ロケールにする (プリレンダー時の Node とブラウザで表記がずれるとハイドレーションが失敗する)
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

const MISSING = "—";

export function formatBytes(bytes: number) {
    if (bytes < 1000) return `${integer.format(bytes)} B`;
    if (bytes < 1_000_000) return `${compact.format(bytes / 1000)} kB`;
    return `${decimal.format(bytes / 1_000_000)} MB`;
}

const formatSeconds = (s: number) => `${decimal.format(s)} s`;
const formatMs = (ms: number) => `${decimal.format(ms)} ms`;

// ---- 横棒グラフ (系列は 1 つなので凡例は置かず、見出しが何を表すかを示す) ----

type Row = { key: string; label: string; value: number };

type Scale = { position: (v: number) => number; ticks: number[] };

function logScale(values: number[]): Scale {
    // 最小値の 1 桁下から始め、最小の棒にも長さが残るようにする
    const lo = 10 ** (Math.floor(Math.log10(Math.min(...values))) - 1);
    const hi = 10 ** Math.ceil(Math.log10(Math.max(...values)));
    const span = Math.log10(hi) - Math.log10(lo);
    const ticks: number[] = [];
    for (let t = lo; t <= hi; t *= 10) ticks.push(t);
    return { position: (v) => (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / span, ticks };
}

function linearScale(values: number[]): Scale {
    const max = Math.max(...values);
    if (max <= 0) return { position: () => 0, ticks: [0] };
    // 目盛りは 1・2・5 × 10^n の切りのよい間隔で 4〜5 本にする
    const raw = max / 4;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? magnitude * 10;
    const hi = Math.ceil(max / step) * step;
    const ticks: number[] = [];
    for (let t = 0; t <= hi + step / 2; t += step) ticks.push(t);
    return { position: (v) => v / hi, ticks };
}

function BarChart({
    rows,
    format,
    log = false,
    label,
}: {
    rows: Row[];
    format: (v: number) => string;
    log?: boolean;
    label: string;
}) {
    const [active, setActive] = useState<string | null>(null);

    if (rows.length === 0) {
        return (
            <p className="rounded-md border border-dashed p-4 text-sm text-fd-muted-foreground">
                計測結果にこの指標はまだありません。
            </p>
        );
    }

    const sorted = [...rows].sort((a, b) => a.value - b.value);
    const scale = log ? logScale(sorted.map((r) => r.value)) : linearScale(sorted.map((r) => r.value));

    return (
        <figure className="not-prose my-4" aria-label={label}>
            <div className="grid grid-cols-[8rem_1fr_5.5rem] items-center gap-x-3 text-sm">
                {sorted.map((row) => {
                    const width = Math.max(scale.position(row.value) * 100, 0.5);
                    const isActive = active === row.key;
                    return (
                        <div key={row.key} className="contents">
                            <span className="truncate py-1 text-right font-mono text-xs">{row.label}</span>
                            <div
                                className="relative h-7 outline-none"
                                tabIndex={0}
                                role="img"
                                aria-label={`${row.label}: ${format(row.value)}`}
                                onPointerEnter={() => setActive(row.key)}
                                onPointerLeave={() => setActive(null)}
                                onFocus={() => setActive(row.key)}
                                onBlur={() => setActive(null)}
                            >
                                {/* 目盛り線 (棒より奥に描く) */}
                                {scale.ticks.map((t) => (
                                    <span
                                        key={t}
                                        aria-hidden
                                        className="absolute inset-y-0 w-px"
                                        style={{
                                            left: `${scale.position(t) * 100}%`,
                                            backgroundColor: "var(--color-fd-border)",
                                        }}
                                    />
                                ))}
                                <span
                                    aria-hidden
                                    className="absolute top-1/2 left-0 h-4 -translate-y-1/2 rounded-r-[4px] transition-colors"
                                    style={{
                                        width: `${width}%`,
                                        backgroundColor: isActive
                                            ? "var(--mpc-colors-color-palette-10)"
                                            : "var(--mpc-colors-color-palette-9)",
                                    }}
                                />
                                {isActive && (
                                    <span
                                        role="tooltip"
                                        className="absolute bottom-full z-10 mb-1 -translate-x-1/2 rounded-md border bg-fd-popover px-2 py-1 text-xs whitespace-nowrap shadow-sm"
                                        style={{ left: `${Math.min(Math.max(width, 10), 90)}%` }}
                                    >
                                        <strong className="tabular-nums">{format(row.value)}</strong>{" "}
                                        <span className="text-fd-muted-foreground">{row.label}</span>
                                    </span>
                                )}
                            </div>
                            <span className="py-1 text-right text-xs tabular-nums">{format(row.value)}</span>
                        </div>
                    );
                })}
                {/* 軸の目盛りラベル */}
                <span />
                <div className="relative h-5 text-[0.7rem] text-fd-muted-foreground tabular-nums" aria-hidden>
                    {scale.ticks.map((t, i) => (
                        <span
                            key={t}
                            className={`absolute top-0.5 whitespace-nowrap ${
                                i === 0 ? "" : i === scale.ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"
                            }`}
                            style={{ left: `${scale.position(t) * 100}%` }}
                        >
                            {format(t)}
                        </span>
                    ))}
                </div>
                <span />
            </div>
        </figure>
    );
}

// ---- MDX から使うコンポーネント ----

export function SizeChart({ results = defaultResults }: { results?: Variant[] }) {
    const [log, setLog] = useState(true);
    const rows = results.map((r) => ({ key: r.variant, label: r.variant, value: r.totalGzip }));

    return (
        <div className="not-prose">
            <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-fd-muted-foreground">
                    gzip 後の合計サイズ ({log ? "対数軸" : "線形軸"}、小さい順)
                </span>
                <div className="flex rounded-md border p-0.5" role="group" aria-label="軸のスケール">
                    {(
                        [
                            [true, "対数"],
                            [false, "線形"],
                        ] as const
                    ).map(([value, text]) => (
                        <button
                            key={text}
                            type="button"
                            aria-pressed={log === value}
                            onClick={() => setLog(value)}
                            className="rounded px-2 py-0.5 text-xs aria-pressed:bg-fd-accent aria-pressed:font-bold"
                        >
                            {text}
                        </button>
                    ))}
                </div>
            </div>
            <BarChart rows={rows} format={formatBytes} log={log} label="gzip 後の合計サイズ" />
        </div>
    );
}

function rowsOf(results: Variant[], pick: (r: Variant) => number | undefined): Row[] {
    return results.flatMap((r) => {
        const value = pick(r);
        return value === undefined || !Number.isFinite(value) ? [] : [{ key: r.variant, label: r.variant, value }];
    });
}

// 単位の違う指標を 1 つの軸に載せないよう、指標ごとに別のグラフにする
export function TimingCharts({ results = defaultResults }: { results?: Variant[] }) {
    const charts = [
        {
            title: "コンパイル時間 (クリーンビルド)",
            rows: rowsOf(results, (r) => r.compile?.seconds),
            format: formatSeconds,
        },
        { title: "初回リクエストのレイテンシ", rows: rowsOf(results, (r) => r.latency?.firstMs), format: formatMs },
        { title: "レイテンシ p50", rows: rowsOf(results, (r) => r.latency?.p50Ms), format: formatMs },
    ];

    return (
        <div className="not-prose grid gap-6">
            {charts.map((chart) => (
                <section key={chart.title}>
                    <h3 className="text-sm font-bold">{chart.title}</h3>
                    <BarChart rows={chart.rows} format={chart.format} label={chart.title} />
                </section>
            ))}
        </div>
    );
}

// ---- 全指標の表 ----

type Column = {
    key: string;
    label: string;
    value: (r: Variant) => number | string | undefined;
    format?: (v: number) => string;
    numeric?: boolean;
};

const columns: Column[] = [
    { key: "variant", label: "variant", value: (r) => r.variant },
    { key: "totalGzip", label: "gzip 合計", value: (r) => r.totalGzip, format: formatBytes, numeric: true },
    { key: "totalRaw", label: "raw 合計", value: (r) => r.totalRaw, format: formatBytes, numeric: true },
    { key: "wasmRaw", label: "wasm raw", value: (r) => r.wasmRaw, format: formatBytes, numeric: true },
    { key: "jsRaw", label: "js raw", value: (r) => r.jsRaw, format: formatBytes, numeric: true },
    { key: "cloc", label: "コード行数", value: (r) => r.cloc?.code, format: integer.format, numeric: true },
    { key: "compile", label: "コンパイル", value: (r) => r.compile?.seconds, format: formatSeconds, numeric: true },
    { key: "first", label: "初回", value: (r) => r.latency?.firstMs, format: formatMs, numeric: true },
    { key: "p50", label: "p50", value: (r) => r.latency?.p50Ms, format: formatMs, numeric: true },
    { key: "p95", label: "p95", value: (r) => r.latency?.p95Ms, format: formatMs, numeric: true },
    { key: "check", label: "check", value: (r) => r.check },
    { key: "measuredAt", label: "計測日時 (UTC)", value: (r) => r.measuredAt },
];

// 横スクロールしても variant 名の列だけは左端に残す (背景を塗らないと後ろの列が透けて見える)
export const stickyCell = "sticky left-0 z-10 bg-fd-background";

function display(column: Column, value: number | string | undefined) {
    if (value === undefined || value === null) return MISSING;
    if (column.key === "measuredAt" && typeof value === "string") {
        return value.replace("T", " ").replace(/:\d\d(\.\d+)?Z$/, "");
    }
    if (typeof value === "number") return column.format ? column.format(value) : integer.format(value);
    return value;
}

export function ResultsTable({ results = defaultResults }: { results?: Variant[] }) {
    const [sort, setSort] = useState<{ key: string; desc: boolean }>({ key: "totalGzip", desc: false });
    const column = columns.find((c) => c.key === sort.key) ?? columns[1];

    const rows = [...results].sort((a, b) => {
        const va = column.value(a);
        const vb = column.value(b);
        // 値のない行は昇順・降順のどちらでも末尾に置く
        if (va === undefined || vb === undefined) return va === undefined ? (vb === undefined ? 0 : 1) : -1;
        const order = va < vb ? -1 : va > vb ? 1 : 0;
        return sort.desc ? -order : order;
    });

    return (
        <div className="overflow-x-auto">
            <table className="text-sm">
                <thead>
                    <tr>
                        {columns.map((c) => {
                            const isSorted = c.key === sort.key;
                            return (
                                <th
                                    key={c.key}
                                    aria-sort={isSorted ? (sort.desc ? "descending" : "ascending") : "none"}
                                    className={`whitespace-nowrap ${c.numeric ? "text-right" : ""} ${
                                        c.key === "variant" ? stickyCell : ""
                                    }`}
                                >
                                    <button
                                        type="button"
                                        className="inline-flex items-center gap-1 font-bold"
                                        onClick={() => setSort({ key: c.key, desc: isSorted ? !sort.desc : false })}
                                    >
                                        {c.label}
                                        <span aria-hidden className="text-fd-muted-foreground">
                                            {isSorted ? (sort.desc ? "▼" : "▲") : "↕"}
                                        </span>
                                    </button>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.variant}>
                            {columns.map((c) => (
                                <td
                                    key={c.key}
                                    className={`whitespace-nowrap ${c.numeric ? "text-right tabular-nums" : ""} ${
                                        c.key === "variant" ? `font-mono ${stickyCell}` : ""
                                    }`}
                                >
                                    {display(c, c.value(r))}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
