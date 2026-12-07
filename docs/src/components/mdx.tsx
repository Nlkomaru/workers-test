import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";

import { EndpointTable } from "./endpoint-table";
import { Mermaid } from "./mdx/mermaid";
import { ResultsTable, SizeChart, TimingCharts } from "./results-chart";

export function getMDXComponents(components?: MDXComponents) {
    return {
        ...defaultMdxComponents,
        Mermaid,
        EndpointTable,
        SizeChart,
        TimingCharts,
        ResultsTable,
        ...components,
    } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
    type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
