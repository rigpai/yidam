import assert from 'node:assert/strict'
import test from 'node:test'
import { dirname } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { filterNodes } from '../src/lib/filter.ts'
import { statusRows } from '../src/lib/status.ts'

const nodes = [
  { node: 'flow/low.yml', label: 'Low FLOW', class: 'Flow', links: [{ target: 'other' }] },
  { node: 'gauge/a.b.yml', label: 'A.B and a.b', class: 'station' },
  { node: 'axb.yml' },
]

// Load the same JSX as Browse, including the design bundle outside this package.
const server = await createServer({
  root: dirname(import.meta.dirname),
  configFile: false,
  oxc: { jsx: { runtime: 'automatic' } },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  resolve: { dedupe: ['react', 'react-dom'] },
})
const { NodeResults } = await server.ssrLoadModule('/src/islands/NodeTable.jsx')
  .finally(() => server.close())

function results(query, corpus = nodes) {
  return renderToStaticMarkup(createElement(NodeResults, { nodes: corpus, query, onClear: () => {} }))
}

test('filtering keeps the original records and matches each visible field independently', () => {
  const { rows } = filterNodes(nodes, /flow/iu)
  assert.deepEqual(rows, [nodes[0]])
  assert.equal(rows[0], nodes[0])
  assert.match(results('station'), /gauge\/a\.b\.yml/)
  assert.doesNotMatch(results('other'), /<table/)
  assert.doesNotMatch(results('yml low'), /<table/)
})

test('Browse marks all matching fields, keeping punctuation and original case', () => {
  const marks = query => [...results(query).matchAll(/<mark class="ds-match">([^<]+)<\/mark>/g)]
    .map(match => match[1])
  assert.deepEqual(marks('  FlOw '), ['FLOW', 'flow', 'Flow'])
  assert.doesNotMatch(results('a.b'), /axb\.yml/)
  assert.deepEqual(marks('a.b'), ['A.B', 'a.b', 'a.b'])
  assert.deepEqual(marks('   '), [])
  assert.match(results('[('), /No matches in 3 nodes\./)
})

test('only a filtered empty list offers recovery beside the count', () => {
  const empty = results('unmatched'.repeat(100))
  assert.match(empty, /No matches in 3 nodes\./)
  assert.doesNotMatch(empty, /unmatched|<table/)
  assert.equal(empty.match(/Clear filter/g)?.length, 1)
  assert.doesNotMatch(results('', []), /Clear filter/)
  assert.match(results('flow'), /1 of 3 nodes/)
  assert.doesNotMatch(results('flow'), /Clear filter/)
  assert.match(results('', nodes.slice(0, 1)), />1 node</)
  const cleared = results('   ')
  assert.match(cleared, />3 nodes</)
  assert.equal(cleared.match(/<tr>/g)?.length, nodes.length + 1)
})

test('standing counts preserve zero, distinguish missing counts and keep unknown report fields', () => {
  const { counts, groups } = statusRows({
    format_version: '1', yidam: {}, claims_verified: 0, claims_open: 7, edge_claims_open: 2, extra: true,
  })
  assert.deepEqual(counts, [
    { standing: 'verified', text: 0, edges: undefined },
    { standing: 'open', text: 7, edges: 2 },
  ])
  assert.deepEqual(groups, [{ title: 'Corpus', rows: [['extra', true]] }])
  assert.deepEqual(statusRows({ nodes: 0 }).counts, [])
})

test('status groups each remaining field once and keeps older reports readable', () => {
  const { counts, groups } = statusRows({
    nodes: 8, active_phases: 2, computed_files: 0, extra: 'new', index_present: false, claims_open: 3,
  })
  assert.deepEqual(counts, [{ standing: 'open', text: 3, edges: undefined }])
  assert.deepEqual(groups, [
    { title: 'Corpus', rows: [['nodes', 8], ['extra', 'new']] },
    { title: 'Work', rows: [['active_phases', 2]] },
    { title: 'Index and calculations', rows: [['computed_files', 0], ['index_present', false]] },
  ])
  assert.deepEqual(statusRows({ claims_open: 0 }).groups, [])
})
