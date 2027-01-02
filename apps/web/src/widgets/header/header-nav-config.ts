import { APP_ROUTES, type AppStaticRoute } from '@/shared/routes/app-routes'

export type HeaderRouteLabelKey =
  | 'routes.overviewProfileTitle'
  | 'routes.overviewArchitectureTitle'
  | 'routes.knowledgeBase'
  | 'routes.knowledgeBaseCompact'
  | 'routes.cv'
  | 'routes.liveStatus'
  | 'routes.lab'

export type HeaderRouteHintKey = 'routes.overviewProfileHint' | 'routes.overviewArchitectureHint'

export interface OverviewRouteConfig {
  readonly href: AppStaticRoute
  readonly titleKey: HeaderRouteLabelKey
  readonly hintKey: HeaderRouteHintKey
}

export interface PrimaryNavRouteConfig {
  readonly href: AppStaticRoute
  readonly labelKey: HeaderRouteLabelKey
  readonly compactLabelKey?: HeaderRouteLabelKey
  readonly matchPrefix?: boolean
  readonly protectedRoute?: boolean
  readonly liveDot?: boolean
}

export const HEADER_OVERVIEW_ROUTES: readonly OverviewRouteConfig[] = [
  {
    href: APP_ROUTES.home,
    titleKey: 'routes.overviewProfileTitle',
    hintKey: 'routes.overviewProfileHint',
  },
  {
    href: APP_ROUTES.architecture,
    titleKey: 'routes.overviewArchitectureTitle',
    hintKey: 'routes.overviewArchitectureHint',
  },
] as const

export const HEADER_PRIMARY_ROUTES: readonly PrimaryNavRouteConfig[] = [
  {
    href: APP_ROUTES.cv,
    labelKey: 'routes.cv',
  },
  {
    href: APP_ROUTES.knowledgeBase,
    labelKey: 'routes.knowledgeBase',
    compactLabelKey: 'routes.knowledgeBaseCompact',
    matchPrefix: true,
    protectedRoute: true,
  },
  {
    href: APP_ROUTES.lab,
    labelKey: 'routes.lab',
    matchPrefix: true,
    protectedRoute: true,
  },
  {
    href: APP_ROUTES.systemStatus,
    labelKey: 'routes.liveStatus',
    matchPrefix: true,
    protectedRoute: true,
    liveDot: true,
  },
] as const

export const MOBILE_NAV_ROUTES: readonly PrimaryNavRouteConfig[] = [
  {
    href: APP_ROUTES.home,
    labelKey: 'routes.overviewProfileTitle',
  },
  {
    href: APP_ROUTES.architecture,
    labelKey: 'routes.overviewArchitectureTitle',
  },
  {
    href: APP_ROUTES.cv,
    labelKey: 'routes.cv',
  },
  ...HEADER_PRIMARY_ROUTES.filter((item) => item.protectedRoute),
] as const
