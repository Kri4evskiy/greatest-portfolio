/**
 * Atomic 6-key Redis Lua quota guard for live AI chat requests.
 *
 * KEYS[1] = burst              (ai:quota:burst:<actorKey>)
 * KEYS[2] = guest IP daily     (ai:quota:guest:ip:<ipHash>:<YYYY-MM-DD>)
 * KEYS[3] = guest Cookie daily (ai:quota:guest:cid:<cookieIdHash>:<YYYY-MM-DD> or KEYS[2])
 * KEYS[4] = user daily         (ai:quota:user:<userId>:<YYYY-MM-DD> or KEYS[2])
 * KEYS[5] = IP umbrella daily  (ai:quota:ip-all:<ipHash>:<YYYY-MM-DD>)
 * KEYS[6] = global daily       (ai:quota:global:<YYYY-MM-DD>)
 *
 * ARGV[1..10] = roleMode, burstLimit, burstTtl, guestLimit(3), userLimit(10|50),
 *               ipUmbrella(25), dailyTtl(90000), globalLimit(180), consumeGlobal(0|1), hasDistinctCookie(0|1)
 *
 * Note: Daily limits are evaluated BEFORE burst so a Guest sending a 4th message within 60s
 * immediately receives `GUEST_DAILY_LIMIT_REACHED` (opening the login +7 upsell card)
 * rather than a misleading "wait 60s" burst error.
 */
export const AI_QUOTA_CONSUME_LUA_SCRIPT = `
local roleMode = ARGV[1]
local burstLimit = tonumber(ARGV[2])
local burstTtl = tonumber(ARGV[3])
local guestDailyLimit = tonumber(ARGV[4])
local userDailyLimit = tonumber(ARGV[5])
local ipUmbrellaLimit = tonumber(ARGV[6])
local dailyTtl = tonumber(ARGV[7])
local globalLimit = tonumber(ARGV[8])
local consumeGlobal = tonumber(ARGV[9])
local hasDistinctCookie = tonumber(ARGV[10])

local guestIpCount = tonumber(redis.call('GET', KEYS[2]) or '0')
local guestCookieCount = hasDistinctCookie == 1 and tonumber(redis.call('GET', KEYS[3]) or '0') or 0
local effectiveGuestCount = math.max(guestIpCount, guestCookieCount)
local userCount = tonumber(redis.call('GET', KEYS[4]) or '0')
local ipAllCount = tonumber(redis.call('GET', KEYS[5]) or '0')

if roleMode == 'GUEST' then
  if effectiveGuestCount >= guestDailyLimit then
    return {0, 'GUEST_DAILY_LIMIT_REACHED', 0, guestDailyLimit, math.max(redis.call('TTL', KEYS[2]), redis.call('TTL', KEYS[3]), 60)}
  end
elseif roleMode == 'USER' then
  local effectiveUsed = userCount + math.min(effectiveGuestCount, guestDailyLimit)
  if effectiveUsed >= userDailyLimit then
    return {0, 'USER_DAILY_LIMIT_REACHED', 0, userDailyLimit, math.max(redis.call('TTL', KEYS[4]), 60)}
  end
  if ipAllCount >= ipUmbrellaLimit then
    return {0, 'IP_DAILY_UMBRELLA_EXCEEDED', 0, ipUmbrellaLimit, math.max(redis.call('TTL', KEYS[5]), 60)}
  end
else
  if userCount >= userDailyLimit then
    return {0, 'USER_DAILY_LIMIT_REACHED', 0, userDailyLimit, math.max(redis.call('TTL', KEYS[4]), 60)}
  end
end

local burstCount = tonumber(redis.call('GET', KEYS[1]) or '0')
if burstCount >= burstLimit then
  return {0, 'BURST_EXCEEDED', 0, burstLimit, math.max(redis.call('TTL', KEYS[1]), 1)}
end

local globalCount = tonumber(redis.call('GET', KEYS[6]) or '0')
if consumeGlobal == 1 and globalCount >= globalLimit then
  return {0, 'GLOBAL_CIRCUIT_OPEN', 0, globalLimit, math.max(redis.call('TTL', KEYS[6]), 300)}
end

local newBurst = redis.call('INCR', KEYS[1])
if newBurst == 1 then redis.call('EXPIRE', KEYS[1], burstTtl) end

local newIpAll = redis.call('INCR', KEYS[5])
if newIpAll == 1 then redis.call('EXPIRE', KEYS[5], dailyTtl) end

local remainingToday = 0
if roleMode == 'GUEST' then
  local newGuestIp = redis.call('INCR', KEYS[2])
  if newGuestIp == 1 then redis.call('EXPIRE', KEYS[2], dailyTtl) end
  local newGuestCookie = newGuestIp
  if hasDistinctCookie == 1 then
    newGuestCookie = redis.call('INCR', KEYS[3])
    if newGuestCookie == 1 then redis.call('EXPIRE', KEYS[3], dailyTtl) end
  end
  remainingToday = math.max(guestDailyLimit - math.max(newGuestIp, newGuestCookie), 0)
elseif roleMode == 'USER' then
  local newUser = redis.call('INCR', KEYS[4])
  if newUser == 1 then redis.call('EXPIRE', KEYS[4], dailyTtl) end
  remainingToday = math.max(userDailyLimit - (newUser + math.min(effectiveGuestCount, guestDailyLimit)), 0)
else
  local newAdmin = redis.call('INCR', KEYS[4])
  if newAdmin == 1 then redis.call('EXPIRE', KEYS[4], dailyTtl) end
  remainingToday = math.max(userDailyLimit - newAdmin, 0)
end

local newGlobal = globalCount
if consumeGlobal == 1 then
  newGlobal = redis.call('INCR', KEYS[6])
  if newGlobal == 1 then redis.call('EXPIRE', KEYS[6], dailyTtl) end
end

return {1, 'ALLOWED', remainingToday, newGlobal, globalLimit}
`.trim()

/**
 * Atomic 1-key burst limiter for Tier 0 Curated Starters (10 req/min).
 * Never decrements daily guest/user/global quotas.
 */
export const AI_CURATED_BURST_LUA_SCRIPT = `
local limit = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
if current >= limit then
  return {0, math.max(redis.call('TTL', KEYS[1]), 1)}
end
local nextVal = redis.call('INCR', KEYS[1])
if nextVal == 1 then redis.call('EXPIRE', KEYS[1], ttl) end
return {1, 0}
`.trim()
