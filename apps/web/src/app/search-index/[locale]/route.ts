import { DEFAULT_LOCALE, KB_ACCESS_COOKIE_NAME, SupportedLocaleEnum } from '@repo/shared-schemas'
import { type NextRequest, NextResponse } from 'next/server'
import { getAllKnowledgeTags, getKnowledgeSearchIndex } from '@/entities/knowledge-content'
import { verifyEdgeJwtHs256 } from '@/shared/lib/edge-jwt'

export async function GET(request: NextRequest, context: { params: Promise<{ locale: string }> }) {
  const { locale } = await context.params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE

  const accessToken = request.cookies.get(KB_ACCESS_COOKIE_NAME)?.value
  const isAuthenticated = await verifyEdgeJwtHs256(accessToken)
  const rawItems = getKnowledgeSearchIndex(resolvedLocale)
  const items = isAuthenticated
    ? rawItems
    : rawItems.map((item) => ({
        ...item,
        summary: '',
        headings: [],
      }))

  return NextResponse.json(
    {
      items,
      topTags: getAllKnowledgeTags(resolvedLocale),
    },
    {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    },
  )
}
