// リポジトリ直下の results/<variant>.json (scripts/ の計測結果) の型と読み込み
// ビルド時に import.meta.glob で埋め込むため、静的サイトでも追加の fetch は発生しない

export type ResultFile = {
    file: string;
    kind: "wasm" | "js" | "other";
    raw: number;
    gzip: number;
};

export type ClocCount = { files: number; blank: number; comment: number; code: number };

export type Result = {
    lang: string;
    measuredAt: string;
    files: ResultFile[];
    wasmRaw: number;
    jsRaw: number;
    totalRaw: number;
    totalGzip: number;
    cloc?: ClocCount & { languages: Record<string, ClocCount> };
    compile?: { seconds: number };
    latency?: { firstMs: number; p50Ms: number; p95Ms: number; meanMs: number; samples: number };
    check?: "ok" | "failed";
};

export type Variant = Result & {
    // ファイル名 (拡張子なし)。lang が同じ別構成 (rust と rust-minimal など) を区別する
    variant: string;
};

export function toVariants(modules: Record<string, Result>): Variant[] {
    return Object.entries(modules)
        .map(([path, result]) => ({ ...result, variant: path.replace(/^.*\//, "").replace(/\.json$/, "") }))
        .sort((a, b) => (a.variant < b.variant ? -1 : a.variant > b.variant ? 1 : 0));
}

// vite.config.ts の server.fs.allow で docs/ の外にある results/ の読み込みを許可している
export const results: Variant[] = toVariants(
    import.meta.glob<Result>("../../../results/*.json", { eager: true, import: "default" }),
);
