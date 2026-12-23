import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { loadLocaleMessages } from '@/locales/i18n'

export type AvailableLocale = "zh" | "en" | "ja"

const DEFAULT_INTERPOLATION_KEYS = [
  // 为了兼容旧数据默认插值
  'content', 'contents', 'control_val', 'count', 'craftsmanship_val',
  'dataname', 'date', 'days', 'err', 'errmsg', 'error', 'f', 'gen',
  'hours', 'id', 'il', 'ilv', 'index', 'job', 'key', 'lang', 'limit',
  'maxlen', 'minute', 'minutes', 'name', 'num', 'option', 'patch', 'platform', 'pos',
  'second', 'setting', 'stage', 'tool', 'v', 'val', 'ver',
]

// 复用单个同步插值字典，避免每次单参 t(key, val) 分配 37 项数组与 Object.fromEntries
const sharedScalarInterpolationArgs: Record<string, any> = {}
for (let i = 0; i < DEFAULT_INTERPOLATION_KEYS.length; i++) {
  sharedScalarInterpolationArgs[DEFAULT_INTERPOLATION_KEYS[i]] = undefined
}

export function useLocale() {
  const { locale, t: rawT } = useI18n()

  // 当前语言
  const currentLocale = computed(() => locale.value as AvailableLocale)

  // 切换语言（先确保目标语言包加载完成再切换）
  const setLocale = async (lang: AvailableLocale) => {
    try {
      await loadLocaleMessages(lang)
    } catch (err) {
      console.error(`[i18n] 切换语言至 ${lang} 失败:`, err)
      return
    }
    if (currentLocale.value !== lang) {
      locale.value = lang
      localStorage.setItem('locale', lang)
    }
  }

  // 增强版 t 函数（单次查词，避免重复触发翻译与告警）
  const t = (message: string, args?: any): string => {
    let result: unknown

    if (args !== null && typeof args === 'object') {
      result = rawT(message, args)
    } else if (args !== undefined) {
      for (let i = 0; i < DEFAULT_INTERPOLATION_KEYS.length; i++) {
        sharedScalarInterpolationArgs[DEFAULT_INTERPOLATION_KEYS[i]] = args
      }
      result = rawT(message, sharedScalarInterpolationArgs)
    } else {
      result = rawT(message)
    }

    if (typeof result !== 'string') {
      console.warn(`[i18n] '${message}' resolved to a non-string`)
      return message
    }

    if (result === 'DONT_SHOW') return ''

    return result
  }

  return {
    /** 增强版 t 函数 */
    t,
    /** 原始 t 函数 */
    rawT,
    /** 当前语言 */
    currentLocale,
    /** 切换语言 */
    setLocale,
  }
}

export default useLocale
