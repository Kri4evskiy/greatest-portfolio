import { createHash } from 'node:crypto'
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req, UseGuards } from '@nestjs/common'
import { ROLES, type SessionProfile } from '@repo/shared-schemas'
import type { Request } from 'express'
import { Public } from '../../common/decorators/public.decorator.js'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { Roles } from '../auth/decorators/roles.decorator.js'
import { JwtRolesGuard } from '../auth/guards/jwt-roles.guard.js'
import {
  type ArticleMeta,
  type ArticleReactionBody,
  ArticleReactionBodySchema,
  ArticleReactionInputSchema,
  type KnowledgeCategory,
  type PaginatedArticleMetricsQuery,
  PaginatedArticleMetricsQuerySchema,
  type PaginatedArticleMetricsResponse,
  type TrendingArticlesQuery,
  TrendingArticlesQuerySchema,
  type TrendingArticlesResponse,
} from './dto/knowledge.dto.js'
import { KnowledgeService } from './knowledge.service.js'

const ArticleSlugPipe = new ZodValidationPipe(ArticleReactionInputSchema.shape.slug)
const ArticleReactionBodyPipe = new ZodValidationPipe(ArticleReactionBodySchema)
const PaginatedMetricsQueryPipe = new ZodValidationPipe(PaginatedArticleMetricsQuerySchema)
const TrendingArticlesQueryPipe = new ZodValidationPipe(TrendingArticlesQuerySchema)

@Controller('knowledge')
@UseGuards(JwtRolesGuard)
export class KnowledgeController {
  constructor(
    @Inject(KnowledgeService)
    private readonly knowledgeService: KnowledgeService,
  ) {}

  @Get('metrics')
  @Public()
  async getMetrics(): Promise<ArticleMeta[]> {
    return this.knowledgeService.getAllMetrics()
  }

  @Get('metrics/paginated')
  @Public()
  async getPaginatedMetrics(
    @Query(PaginatedMetricsQueryPipe) query: PaginatedArticleMetricsQuery,
  ): Promise<PaginatedArticleMetricsResponse> {
    return this.knowledgeService.getPaginatedMetrics(query)
  }

  @Get('trending')
  @Public()
  async getTrendingArticles(
    @Query(TrendingArticlesQueryPipe) query: TrendingArticlesQuery,
  ): Promise<TrendingArticlesResponse> {
    return this.knowledgeService.getTrendingArticles(query.limit)
  }

  @Post(':slug/view')
  @Roles(ROLES.USER, ROLES.ADMIN)
  @HttpCode(HttpStatus.OK)
  async incrementView(
    @Param('slug', ArticleSlugPipe) slug: string,
    @Body(ArticleReactionBodyPipe) body: ArticleReactionBody,
    @Req() req: Request & { sessionProfile?: SessionProfile },
  ): Promise<ArticleMeta> {
    const category: KnowledgeCategory = body.category
    const fallbackIpHash = createHash('sha256')
      .update(req.ip || req.socket.remoteAddress || 'anonymous')
      .digest('hex')
      .slice(0, 16)
    const viewerKey = req.sessionProfile?.id ?? `ip:${fallbackIpHash}`
    return this.knowledgeService.recordView(slug, category, req.sessionProfile, viewerKey)
  }

  @Post(':slug/helpful')
  @Roles(ROLES.USER, ROLES.ADMIN)
  @HttpCode(HttpStatus.OK)
  async incrementHelpful(
    @Param('slug', ArticleSlugPipe) slug: string,
    @Body(ArticleReactionBodyPipe) body: ArticleReactionBody,
    @Req() req: Request & { sessionProfile?: SessionProfile },
  ): Promise<ArticleMeta> {
    const category: KnowledgeCategory = body.category
    return this.knowledgeService.recordHelpful(slug, category, req.sessionProfile)
  }
}
