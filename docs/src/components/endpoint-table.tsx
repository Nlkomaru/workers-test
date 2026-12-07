import { results } from "@/lib/results";
import { gitConfig } from "@/lib/shared";
import { stickyCell } from "./results-chart";

// 本番の multi-lang Worker。docs と同じ Worker が /lang/<variant>/* を各言語の wasm に振り分ける
const LIVE_ORIGIN = "https://multi-lang.nikomaru.workers.dev";
const REPO_TREE = `https://github.com/${gitConfig.user}/${gitConfig.repo}/tree/${gitConfig.branch}/langs`;

const endpoints = [
    { label: "/hello", path: "/hello" },
    { label: "/dice", path: "/dice" },
    { label: "/dice?sides=20", path: "/dice?sides=20" },
    { label: "/time", path: "/time" },
];

/** variant ごとのソース (GitHub) と本番エンドポイントへのリンク表 */
export function EndpointTable() {
    const variants = results.map((r) => r.variant);
    return (
        <div className="overflow-x-auto">
            <table className="text-sm">
                <thead>
                    <tr>
                        <th className={`whitespace-nowrap ${stickyCell}`}>variant</th>
                        <th className="whitespace-nowrap">ソース</th>
                        {endpoints.map((e) => (
                            <th key={e.path} className="whitespace-nowrap">
                                {e.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {variants.map((v) => (
                        <tr key={v}>
                            <td className={`whitespace-nowrap font-mono ${stickyCell}`}>{v}</td>
                            <td className="whitespace-nowrap">
                                <a href={`${REPO_TREE}/${v}`} target="_blank" rel="noreferrer">
                                    langs/{v}
                                </a>
                            </td>
                            {endpoints.map((e) => (
                                <td key={e.path} className="whitespace-nowrap font-mono">
                                    <a href={`${LIVE_ORIGIN}/lang/${v}${e.path}`} target="_blank" rel="noreferrer">
                                        {e.label}
                                    </a>
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
