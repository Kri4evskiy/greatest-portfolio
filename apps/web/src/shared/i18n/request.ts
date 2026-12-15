import { DEFAULT_LOCALE, type SupportedLocale, SupportedLocaleEnum } from '@repo/shared-schemas'
import * as rootParams from 'next/root-params'
import { getRequestConfig } from 'next-intl/server'
import { loadLocaleMessages } from './load-messages'

export default getRequestConfig(async () => {
  const paramValue = await rootParams.locale()
  const parsed = SupportedLocaleEnum.safeParse(paramValue)
  const locale: SupportedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE

  const messages = await loadLocaleMessages(locale)

  return {
    locale,
    messages,
  }
})
