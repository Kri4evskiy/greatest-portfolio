-- DropIndex
DROP INDEX "AuthSession_expiresAt_idx";

-- CreateIndex
CREATE INDEX "User_emailVerifiedAt_createdAt_idx" ON "User"("emailVerifiedAt", "createdAt");

-- CreateIndex
CREATE INDEX "AuthSession_expiresAt_revokedAt_idx" ON "AuthSession"("expiresAt", "revokedAt");

-- CreateIndex
CREATE INDEX "AuthSession_revokedAt_idx" ON "AuthSession"("revokedAt");

-- CreateIndex
CREATE INDEX "AuthToken_expiresAt_idx" ON "AuthToken"("expiresAt");

-- CreateIndex
CREATE INDEX "AuthToken_consumedAt_idx" ON "AuthToken"("consumedAt");

-- CreateIndex
CREATE INDEX "SystemEventLog_createdAt_id_idx" ON "SystemEventLog"("createdAt" DESC, "id" DESC);
