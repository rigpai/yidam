import type { GraphNode } from './graph.ts'

/** Match visible fields independently. Edge targets and relationships are context only. */
export function filterNodes(nodes: GraphNode[], pattern: RegExp | null) {
  const total = `${nodes.length} ${nodes.length === 1 ? 'node' : 'nodes'}`
  if (!pattern) return { rows: nodes, message: total }

  const rows = nodes.filter(({ node, label, class: kind }) =>
    [node, label, kind].some((field) => field && pattern.test(field)),
  )
  const message = rows.length ? `${rows.length} of ${total}` : `No matches in ${total}.`
  return { rows, message }
}
