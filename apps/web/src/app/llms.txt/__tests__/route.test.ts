// @vitest-environment node
import { DEFAULT_LOCALE, getTechRadarItems, THIS_PROJECT_PUBLIC_GUIDES } from '@repo/shared-schemas'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LAB_REGISTRY } from '@/entities/interactive-lab/lab-registry'
import { getCvDocumentsCollection } from '@/entities/workfolio-profile/cv-file'
import { GET as getLlmsFull } from '../../llms-full.txt/route'
import { GET as getLlmsIndex } from '../route'

const SITE_URL = 'https://greatest-workfolio.vercel.app'
const FILE_LIST_BULLET_REGEX = /^- \[[^\]]+\]\((?:https?:\/\/|mailto:)[^)]+\)(?:: .+)?$/
const MARKDOWN_LINK_URL_REGEX = /\[[^\]]+\]\(([^)]+)\)/g

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('/llms.txt & /llms-full.txt discovery routes', () => {
  it('serves /llms.txt as markdown with H1, blockquote, Base URL, and no localhost leaks', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE_URL)

    const response = getLlmsIndex()
    const body = await response.text()
    const lines = body.split(/\r?\n/)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8')
    expect(lines[0]).toMatch(/^# .+/)
    expect(lines.filter((line) => /^# /.test(line))).toHaveLength(1)
    expect(lines[2]).toMatch(/^> .+/)
    expect(lines[4]).toBe(`Base URL: ${SITE_URL}/`)
    expect(body).not.toContain('localhost')
  })

  it('strictly conforms /llms.txt H2 sections to llmstxt.org single-link file-list syntax', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE_URL)

    const body = await getLlmsIndex().text()
    const sections = body.split(/^## /m).slice(1)
    const sectionTitles = sections.map((section) => section.split(/\r?\n/, 1)[0]?.trim() ?? '')

    expect(sectionTitles).toContain('Optional')
    expect(body).toContain(
      `[Complete Engineering Dossier & ${getTechRadarItems(DEFAULT_LOCALE).length} ADRs (llms-full.txt)](${SITE_URL}/llms-full.txt)`,
    )

    for (const section of sections) {
      const contentLines = section
        .split(/\r?\n/)
        .slice(1)
        .filter((line) => line.trim().length > 0)

      expect(contentLines.length).toBeGreaterThan(0)
      for (const line of contentLines) {
        expect(line).not.toMatch(/^###/)
        expect(line).not.toContain(' | ')
        expect(line).toMatch(FILE_LIST_BULLET_REGEX)
      }
    }
  })

  it('never leaks protected 307 trap URLs or /api/ai/config as clickable links in /llms.txt', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE_URL)

    const body = await getLlmsIndex().text()
    const linkUrls = Array.from(body.matchAll(MARKDOWN_LINK_URL_REGEX), (match) => match[1] ?? '')
    const cvDocs = getCvDocumentsCollection().variants.filter((doc) => doc.exists)
    const expectedPdfUrls = cvDocs.map((doc) => `${SITE_URL}/cv/${encodeURIComponent(doc.fileName)}`)

    expect(linkUrls.length).toBeGreaterThan(0)
    for (const url of linkUrls) {
      expect(url).not.toMatch(/\/(?:knowledge-base|lab|system-status)(?:\/|$|\?|#)/)
      expect(url).not.toContain('/api/ai/config')
    }

    const linkedPdfUrls = linkUrls.filter((url) => url.endsWith('.pdf'))
    expect(linkedPdfUrls).toEqual(expectedPdfUrls)
  })

  it('serves /llms-full.txt with complete ADRs, labs, public guides, education, stack separation, and capabilities shape', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE_URL)

    const response = getLlmsFull()
    const body = await response.text()
    const techRadar = getTechRadarItems(DEFAULT_LOCALE)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8')
    expect(body).not.toContain('localhost')
    expect(body).toContain(`[Compact Index (/llms.txt)](${SITE_URL}/llms.txt)`)
    expect(body).toContain('## Education & Engineering Courses')
    expect(body).toContain("This Workfolio Project's Own Stack")
    expect(body).toContain('aiAssistant: true')
    expect(body).toContain('oauthProviders')

    for (const adr of techRadar) {
      expect(body).toContain(`#${String(adr.adrNumber).padStart(2, '0')} ${adr.name}`)
    }
    for (const lab of LAB_REGISTRY) {
      expect(body).toContain(`/lab/${lab.slug}`)
    }
    for (const guide of THIS_PROJECT_PUBLIC_GUIDES) {
      expect(body).toContain(guide.routePath)
    }
  })
})
