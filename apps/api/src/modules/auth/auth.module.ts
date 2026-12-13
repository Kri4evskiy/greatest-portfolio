import { Global, Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { KB_ACCESS_TOKEN_TTL_SECONDS } from '@repo/shared-schemas'
import { appConfig } from '../../config/app.config.js'
import { AuthController } from './auth.controller.js'
import { AuthService } from './auth.service.js'
import { JwtRolesGuard } from './guards/jwt-roles.guard.js'
import { GitHubOAuthService } from './oauth/github-oauth.service.js'
import { GoogleOAuthService } from './oauth/google-oauth.service.js'
import { OAuthController } from './oauth/oauth.controller.js'
import { UsersOnboardingController } from './users-onboarding.controller.js'

@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: appConfig.jwtSecret,
      signOptions: {
        algorithm: 'HS256',
        expiresIn: KB_ACCESS_TOKEN_TTL_SECONDS,
      },
      verifyOptions: {
        algorithms: ['HS256'],
      },
    }),
  ],
  controllers: [AuthController, OAuthController, UsersOnboardingController],
  providers: [AuthService, GoogleOAuthService, GitHubOAuthService, JwtRolesGuard],
  exports: [AuthService, JwtRolesGuard],
})
export class AuthModule {}
