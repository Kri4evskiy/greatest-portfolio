import type { Connection, Edge, Node } from '@xyflow/react'

export interface ArchNodeData extends Record<string, unknown> {
  label: string
  role: string
  articlePath?: string
}

export type ArchNode = Node<ArchNodeData>
export type ArchEdge = Edge
export type XyflowPresetId = 'monorepo' | 'edge-auth' | 'flow-basics'

export interface XyflowPreset {
  readonly id: XyflowPresetId
  readonly nodes: readonly ArchNode[]
  readonly edges: readonly ArchEdge[]
}

export const XYFLOW_PRESETS: Readonly<Record<XyflowPresetId, XyflowPreset>> = {
  monorepo: {
    id: 'monorepo',
    nodes: [
      {
        id: 'browser',
        position: { x: 20, y: 120 },
        data: {
          label: 'Browser (React 19)',
          role: 'Client Islands · TanStack Query',
          articlePath: 'this-project/frontend-architecture/rsc-locale-slicing-client-islands',
        },
      },
      {
        id: 'web',
        position: { x: 250, y: 120 },
        data: {
          label: 'Next.js 16 (apps/web)',
          role: 'RSC · Edge Proxy · Zero-Eval MDX',
          articlePath: 'this-project/monorepo-docker/pnpm-turborepo-tsconfig-biome',
        },
      },
      {
        id: 'api',
        position: { x: 500, y: 120 },
        data: {
          label: 'NestJS 12 (apps/api)',
          role: 'REST · SSE · Zod Validation',
          articlePath: 'this-project/backend-architecture/nestjs-12-esm-prisma-7-sse-graceful-architecture',
        },
      },
      {
        id: 'postgres',
        position: { x: 750, y: 40 },
        data: {
          label: 'Neon Postgres 18',
          role: 'Prisma 7 · Auth & Metrics',
          articlePath: 'databases-sql/indexing/database-indexing-deep-dive',
        },
      },
      {
        id: 'redis',
        position: { x: 750, y: 200 },
        data: {
          label: 'Upstash Redis EU',
          role: 'Lua Rate Limit · Cache · ZSET',
          articlePath: 'this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation',
        },
      },
    ],
    edges: [
      { id: 'e-browser-web', source: 'browser', target: 'web', animated: true, label: 'HTTPS' },
      { id: 'e-web-api', source: 'web', target: 'api', animated: true, label: '/api/*' },
      { id: 'e-api-pg', source: 'api', target: 'postgres', label: 'Prisma Pool' },
      { id: 'e-api-redis', source: 'api', target: 'redis', label: 'TLS rediss://' },
    ],
  },
  'edge-auth': {
    id: 'edge-auth',
    nodes: [
      {
        id: 'request',
        position: { x: 20, y: 120 },
        data: {
          label: 'Incoming Request',
          role: '/lab/* or /knowledge-base/*',
        },
      },
      {
        id: 'proxy',
        position: { x: 250, y: 120 },
        data: {
          label: 'Edge Proxy (proxy.ts)',
          role: 'Web Crypto HS256 JWT Verify',
          articlePath: 'this-project/frontend-architecture/edge-web-crypto-jwt-proxy',
        },
      },
      {
        id: 'protected-rsc',
        position: { x: 520, y: 40 },
        data: {
          label: 'Protected RSC Route',
          role: 'Valid 15m Access Cookie',
          articlePath: 'this-project/security/production-security-hardening-csp-helmet-throttler',
        },
      },
      {
        id: 'silent-refresh',
        position: { x: 520, y: 200 },
        data: {
          label: 'Silent Refresh Bounce',
          role: '7d Rotating Refresh · Reuse Guard',
          articlePath: 'this-project/security/production-auth-scrypt-dual-token-otp',
        },
      },
    ],
    edges: [
      { id: 'e-req-proxy', source: 'request', target: 'proxy', animated: true },
      { id: 'e-proxy-rsc', source: 'proxy', target: 'protected-rsc', label: 'Valid JWT' },
      { id: 'e-proxy-refresh', source: 'proxy', target: 'silent-refresh', label: 'Expired + Marker' },
    ],
  },
  'flow-basics': {
    id: 'flow-basics',
    nodes: [
      {
        id: 'source',
        position: { x: 40, y: 110 },
        data: {
          label: 'State Source',
          role: 'Controlled vs Uncontrolled',
          articlePath: 'technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide',
        },
      },
      {
        id: 'pipeline',
        position: { x: 300, y: 110 },
        data: {
          label: 'Change Pipeline',
          role: 'onNodesChange / useReactFlow()',
          articlePath: 'technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide',
        },
      },
      {
        id: 'renderer',
        position: { x: 560, y: 110 },
        data: {
          label: 'DOM + SVG Viewport',
          role: '60 FPS Transform Layer',
          articlePath: 'technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide',
        },
      },
    ],
    edges: [
      { id: 'e-src-pipe', source: 'source', target: 'pipeline', animated: true },
      { id: 'e-pipe-render', source: 'pipeline', target: 'renderer', animated: true },
    ],
  },
}

export function clonePresetGraph(presetId: XyflowPresetId): { nodes: ArchNode[]; edges: ArchEdge[] } {
  const preset = XYFLOW_PRESETS[presetId]
  return {
    nodes: preset.nodes.map((node) => ({
      ...node,
      position: { ...node.position },
      data: { ...node.data },
    })),
    edges: preset.edges.map((edge) => ({ ...edge })),
  }
}

/**
 * Checks whether connecting `connection.source -> connection.target` would introduce a cycle in the DAG.
 * Runs BFS from `target` along existing outgoing edges to see if `source` is reachable.
 */
export function wouldCreateCycle(
  edges: readonly ArchEdge[],
  connection: Pick<Connection, 'source' | 'target'>,
): boolean {
  const { source, target } = connection
  if (!source || !target) {
    return false
  }
  if (source === target) {
    return true
  }

  const visited = new Set<string>([target])
  const queue: string[] = [target]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) {
      continue
    }
    for (const edge of edges) {
      if (edge.source !== current) {
        continue
      }
      if (edge.target === source) {
        return true
      }
      if (!visited.has(edge.target)) {
        visited.add(edge.target)
        queue.push(edge.target)
      }
    }
  }

  return false
}
