import './instrument.js'
import 'reflect-metadata'
import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import * as Sentry from '@sentry/nestjs'
import { configureApp } from './app.bootstrap.js'
import { AppModule } from './app.module.js'
import { appConfig } from './config/app.config.js'

async function bootstrap(): Promise<void> {
  const logger = new Logger('NestAPI')
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    rawBody: true,
  })
  configureApp(app)

  await app.listen(appConfig.port, '0.0.0.0')
  logger.log(`NestJS API running on http://localhost:${appConfig.port}/api`)
}

bootstrap().catch(async (error: unknown) => {
  console.error('[NestAPI] Fatal startup error:', error)
  if (appConfig.sentryEnabled) {
    Sentry.captureException(error)
    await Sentry.close(2_000)
  }
  process.exit(1)
})
