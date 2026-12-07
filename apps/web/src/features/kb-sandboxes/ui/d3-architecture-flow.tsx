'use client'

import { DEFAULT_LOCALE, type SupportedLocale, SupportedLocaleEnum } from '@repo/shared-schemas'
import { Badge } from '@repo/ui'
import { select } from 'd3'
import { Network } from 'lucide-react'
import { useLocale } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

type ArchNodeId = 'client-idb' | 'nextjs-edge' | 'nestjs-api' | 'prisma-neon' | 'telemetry-ms'

interface ArchNode {
  id: ArchNodeId
  label: string
  sub: string
  x: number
  y: number
  description: Record<SupportedLocale, string>
}

const DEFAULT_ARCH_NODE: ArchNode = {
  id: 'nextjs-edge',
  label: 'Next.js 16 Edge',
  sub: 'Proxy + SSG MDX',
  x: 235,
  y: 120,
  description: {
    en: 'Edge Proxy verifies the HS256 HttpOnly kb_access_token cookie via Web Crypto in <5ms before serving protected Knowledge Base routes.',
    uk: 'Edge Proxy перевіряє HS256 HttpOnly куку kb_access_token через Web Crypto за <5 мс перед віддачею захищених маршрутів Бази Знань.',
    ru: 'Edge Proxy проверяет HS256 HttpOnly куку kb_access_token через Web Crypto за <5 мс до отдачи защищённых маршрутов Базы Знаний.',
  },
}

const ARCH_NODES: readonly ArchNode[] = [
  {
    id: 'client-idb',
    label: 'Browser Client',
    sub: 'RHF + IndexedDB Cache',
    x: 80,
    y: 120,
    description: {
      en: 'Client core: React Hook Form + Zod validate Auth forms, while TanStack Query v5 persists allowlisted KB metrics to IndexedDB (idb-keyval, 24h TTL).',
      uk: 'Клієнтське ядро: React Hook Form + Zod валідують форми Auth, а TanStack Query v5 зберігає allowlist метрик БЗ в IndexedDB (idb-keyval, TTL 24h).',
      ru: 'Клиентское ядро: React Hook Form + Zod валидируют формы Auth, а TanStack Query v5 сохраняет allowlist метрик БЗ в IndexedDB (idb-keyval, TTL 24h).',
    },
  },
  DEFAULT_ARCH_NODE,
  {
    id: 'nestjs-api',
    label: 'NestJS 12 API',
    sub: 'Native ESM + JwtGuard',
    x: 390,
    y: 120,
    description: {
      en: 'Modular Native ESM backend (port 4000): issues HttpOnly JWT cookies, enforces GUEST/USER/ADMIN roles, and validates DTOs via shared @repo/shared-schemas.',
      uk: 'Модульний бекенд на нативному ESM (порт 4000): випускає HttpOnly JWT куки, перевіряє ролі GUEST/USER/ADMIN і валідує DTO через єдиний пакет @repo/shared-schemas.',
      ru: 'Модульный бэкенд на нативном ESM (порт 4000): выпускает HttpOnly JWT куки, проверяет роли GUEST/USER/ADMIN и валидирует DTO через единый пакет @repo/shared-schemas.',
    },
  },
  {
    id: 'prisma-neon',
    label: 'Prisma + Neon DB',
    sub: 'PostgreSQL Serverless',
    x: 555,
    y: 65,
    description: {
      en: 'Persistent PostgreSQL storage: User, AuthSession, ArticleMetrics (atomic upsert increment), and SystemEventLog with bounded in-memory fallback.',
      uk: 'Персистентне сховище PostgreSQL: таблиці User, AuthSession, ArticleMetrics (атомарний upsert increment) і SystemEventLog з обмеженим in-memory fallback.',
      ru: 'Персистентное хранилище PostgreSQL: таблицы User, AuthSession, ArticleMetrics (атомарный upsert increment) и SystemEventLog с ограниченным in-memory fallback.',
    },
  },
  {
    id: 'telemetry-ms',
    label: 'Telemetry MS',
    sub: 'TCP :4001 + @Sse Stream',
    x: 555,
    y: 175,
    description: {
      en: 'Isolated @nestjs/microservices worker (Transport.TCP) enriches telemetry events and streams them back to clients over a single shared RxJS @Sse("/api/telemetry/stream") connection.',
      uk: 'Ізольований мікросервіс @nestjs/microservices (Transport.TCP) збагачує події телеметрії та стрімить їх у браузер через RxJS @Sse("/api/telemetry/stream").',
      ru: 'Изолированный микросервис @nestjs/microservices (Transport.TCP) обогащает события телеметрии и стримит их в браузер через RxJS @Sse("/api/telemetry/stream").',
    },
  },
]

const ARCH_LINKS: ReadonlyArray<{ source: ArchNodeId; target: ArchNodeId; label: string }> = [
  { source: 'client-idb', target: 'nextjs-edge', label: 'Cookie / RSC' },
  { source: 'nextjs-edge', target: 'nestjs-api', label: '/api/*' },
  { source: 'nestjs-api', target: 'prisma-neon', label: 'Prisma Upsert' },
  { source: 'nestjs-api', target: 'telemetry-ms', label: 'TCP Event' },
  { source: 'telemetry-ms', target: 'client-idb', label: 'SSE Push' },
]

const UI_COPY: Record<
  SupportedLocale,
  {
    title: string
    activeNodeLabel: string
    graphAriaLabel: string
    selectNodePrefix: string
  }
> = {
  en: {
    title: 'D3.js Interactive Monorepo Data-Flow (Select any architecture node)',
    activeNodeLabel: 'Active Node',
    graphAriaLabel: 'Monorepo Architecture Flow Graph',
    selectNodePrefix: 'Inspect architecture node',
  },
  uk: {
    title: 'D3.js Інтерактивний Data-Flow монорепозиторію (Оберіть будь-який вузол)',
    activeNodeLabel: 'Активний вузол',
    graphAriaLabel: 'Граф архітектури монорепозиторію',
    selectNodePrefix: 'Переглянути вузол архітектури',
  },
  ru: {
    title: 'D3.js Интерактивный Data-Flow монорепозитория (Выберите любой узел)',
    activeNodeLabel: 'Активный узел',
    graphAriaLabel: 'Граф архитектуры монорепозитория',
    selectNodePrefix: 'Посмотреть узел архитектуры',
  },
}

export function ArchitectureFlowD3() {
  const rawLocale = useLocale()
  const parsedLocale = SupportedLocaleEnum.safeParse(rawLocale)
  const locale: SupportedLocale = parsedLocale.success ? parsedLocale.data : DEFAULT_LOCALE
  const copy = UI_COPY[locale]

  const svgRef = useRef<SVGSVGElement | null>(null)
  const [activeNodeId, setActiveNodeId] = useState<ArchNodeId>(DEFAULT_ARCH_NODE.id)

  const selectedNode = ARCH_NODES.find((n) => n.id === activeNodeId) ?? DEFAULT_ARCH_NODE

  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl) return

    const svg = select(svgEl)
    svg.selectAll('*').remove()

    const nodeMap = new Map(ARCH_NODES.map((n) => [n.id, n]))

    // Draw edges once per mount/locale
    const linkGroup = svg.append('g')
    for (const link of ARCH_LINKS) {
      const s = nodeMap.get(link.source)
      const t = nodeMap.get(link.target)
      if (!s || !t) continue

      const isLoopback = link.source === 'telemetry-ms' && link.target === 'client-idb'
      const pathData = isLoopback
        ? `M ${s.x} ${s.y + 22} C ${s.x - 120} 245, ${t.x + 120} 245, ${t.x} ${t.y + 22}`
        : `M ${s.x + 48} ${s.y} L ${t.x - 48} ${t.y}`

      linkGroup
        .append('path')
        .attr('d', pathData)
        .attr('fill', 'none')
        .attr('stroke', isLoopback ? 'hsl(var(--chart-1))' : 'hsl(var(--muted-foreground))')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', isLoopback ? '4,4' : 'none')
    }

    // Draw keyboard-accessible nodes once so Enter/Space selection updates never destroy focus
    const nodeGroup = svg
      .append('g')
      .selectAll<SVGGElement, ArchNode>('g.arch-node')
      .data(ARCH_NODES)
      .enter()
      .append('g')
      .attr(
        'class',
        'arch-node cursor-pointer outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
      )
      .attr('transform', (d) => `translate(${d.x}, ${d.y})`)
      .attr('role', 'button')
      .attr('tabindex', '0')
      .attr('aria-label', (d) => `${copy.selectNodePrefix}: ${d.label}`)
      .on('click', (_event, d) => {
        setActiveNodeId(d.id)
      })
      .on('keydown', (event: KeyboardEvent, d) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          setActiveNodeId(d.id)
        }
      })

    nodeGroup
      .append('rect')
      .attr('class', 'node-box')
      .attr('x', -55)
      .attr('y', -26)
      .attr('width', 110)
      .attr('height', 52)
      .attr('rx', 8)

    nodeGroup
      .append('text')
      .attr('class', 'node-title')
      .attr('dy', -4)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'monospace')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .text((d) => d.label)

    nodeGroup
      .append('text')
      .attr('class', 'node-sub')
      .attr('dy', 12)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'monospace')
      .attr('font-size', '8.5px')
      .text((d) => d.sub)

    return () => {
      svg.selectAll('*').remove()
    }
  }, [copy.selectNodePrefix])

  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl) return

    const svg = select(svgEl)
    const nodeGroup = svg.selectAll<SVGGElement, ArchNode>('g.arch-node')
    nodeGroup.attr('aria-pressed', (d) => (d.id === selectedNode.id ? 'true' : 'false'))
    nodeGroup
      .select<SVGRectElement>('rect.node-box')
      .attr('fill', (d) => (d.id === selectedNode.id ? 'hsl(var(--primary))' : 'hsl(var(--muted))'))
      .attr('stroke', (d) => (d.id === selectedNode.id ? 'hsl(var(--chart-1))' : 'hsl(var(--border))'))
      .attr('stroke-width', (d) => (d.id === selectedNode.id ? 2.5 : 1.5))
    nodeGroup
      .select<SVGTextElement>('text.node-title')
      .attr('fill', (d) => (d.id === selectedNode.id ? 'hsl(var(--primary-foreground))' : 'hsl(var(--foreground))'))
    nodeGroup
      .select<SVGTextElement>('text.node-sub')
      .attr('fill', (d) =>
        d.id === selectedNode.id ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))',
      )
  }, [selectedNode.id])

  return (
    <div className="my-6 min-h-[420px] rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-primary" />
          <h4 className="font-semibold text-sm">{copy.title}</h4>
        </div>
        <Badge variant="outline" className="font-mono text-[10px]">
          {copy.activeNodeLabel}: {selectedNode.label}
        </Badge>
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox="0 0 650 250"
          className="h-auto w-full min-w-[540px]"
          role="img"
          aria-label={copy.graphAriaLabel}
        />
      </div>

      <div className="mt-2 rounded-lg border border-border/80 bg-muted/40 p-3 text-xs">
        <div className="font-mono font-semibold text-foreground">
          {selectedNode.label} ({selectedNode.sub})
        </div>
        <p className="mt-1 text-muted-foreground leading-relaxed">{selectedNode.description[locale]}</p>
      </div>
    </div>
  )
}
