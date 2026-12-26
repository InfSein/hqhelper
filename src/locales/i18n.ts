import { createI18n } from 'vue-i18n'
import type { AvailableLocale } from '@/composables/useLocale'

const SUPPORTED_LOCALES = ['zh', 'en', 'ja'] as const

const normalizeLocale = (raw?: string | null): AvailableLocale => {
  const short = (raw || '').slice(0, 2).toLowerCase()
  return (SUPPORTED_LOCALES as readonly string[]).includes(short)
    ? (short as AvailableLocale)
    : 'zh'
}

/** 解析首屏启动语言：优先用户配置 -> localStorage.locale -> 浏览器语言 */
export const resolveInitialLocale = (): AvailableLocale => {
  try {
    const rawUserConfig = localStorage.getItem('user_config')
    if (rawUserConfig) {
      const parsed = JSON.parse(rawUserConfig) as { language_ui?: string }
      if (parsed?.language_ui) {
        return normalizeLocale(parsed.language_ui)
      }
    }
  } catch (err) {
    console.warn('[i18n] 解析本地 user_config 语言配置失败，将尝试回退:', err)
  }

  try {
    const storedLocale = localStorage.getItem('locale')
    if (storedLocale) {
      return normalizeLocale(storedLocale)
    }
  } catch (err) {
    console.warn('[i18n] 读取本地 locale 失败:', err)
  }

  return normalizeLocale(typeof navigator !== 'undefined' ? navigator.language : 'zh')
}

const localeLoaders: Record<AvailableLocale, () => Promise<{ default: Record<string, any> }>> = {
  zh: () => import('./zh.json'),
  en: () => import('./en.json'),
  ja: () => import('./ja.json'),
}

const loadedLocales = new Set<AvailableLocale>()
const loadingLocaleMap = new Map<AvailableLocale, Promise<void>>()

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const i18n = createI18n({
  legacy: false,
  globalInjection: false,
  locale: resolveInitialLocale(),
  fallbackLocale: 'zh',
  fallbackWarn: false,
  missingWarn: false,
  missing: (locale, key) => {
    // 仅当兜底语言 zh 也缺失该词条（说明 key 拼写错误或确实未定义）时在开发环境告警
    if (import.meta.env.DEV && locale === 'zh') {
      console.warn(`[i18n] 词条 '${key}' 在兜底语言 zh 中缺失`)
    }
  },
  messages: {},
})

/** 加载单个语言包，带并发去重和最多 3 次自动重试 */
const loadSingleLocale = async (targetLang: AvailableLocale): Promise<void> => {
  if (loadedLocales.has(targetLang)) return

  const pending = loadingLocaleMap.get(targetLang)
  if (pending) return pending

  const task = (async () => {
    const maxRetries = 3
    let lastError: unknown

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const mod = await localeLoaders[targetLang]()
        i18n.global.setLocaleMessage(targetLang, mod.default)
        loadedLocales.add(targetLang)
        return
      } catch (err) {
        lastError = err
        console.warn(`[i18n] 加载语言包 ${targetLang} 失败 (第 ${attempt + 1} 次):`, err)
        if (attempt < maxRetries) {
          await sleep(800 * (attempt + 1))
        }
      }
    }

    throw new Error(`[i18n] 语言包 ${targetLang} 加载失败: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
  })()

  loadingLocaleMap.set(targetLang, task)
  try {
    await task
  } finally {
    loadingLocaleMap.delete(targetLang)
  }
}

/** 按需加载指定语言包；非中文时同步并发拉取 zh 作为兜底回退，避免缺词与二次重渲染 */
export const loadLocaleMessages = async (lang: AvailableLocale): Promise<void> => {
  const targetLang = normalizeLocale(lang)
  if (targetLang === 'zh') {
    await loadSingleLocale('zh')
    return
  }
  await Promise.all([
    loadSingleLocale(targetLang),
    loadSingleLocale('zh'),
  ])
}

export default i18n