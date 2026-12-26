import { compressString, decompressString, deepCopy } from '@/tools'
import {
  FUNC_CONFIG_CACHE_KEYS,
  fixFuncConfig,
  type FuncConfigModel,
} from '@/types/config/func'
import {
  LEGACY_USER_CONFIG_WORKSTATE_KEYS,
  USER_CONFIG_WORKSTATE_KEYS,
  fixUserConfig,
  type UserConfigModel,
} from '@/types/config/user'

const baseFontFamily = '-apple-system, Helvetica Neue, Segoe UI, Microsoft Yahei, 微软雅黑, Arial, Helvetica, sans-serif'

/**
 * 组装全局字体栈
 * @param enFont 英文字体选项
 * @param customFont 用户自定义字体
 */
export const buildAppFontFamily = (
  enFont: UserConfigModel['custom_en_font'],
  customFont?: string
) => {
  let fontFamily = baseFontFamily
  const trimmedCustomFont = customFont?.trim()
  if (trimmedCustomFont) {
    fontFamily = `${trimmedCustomFont}, ${fontFamily}`
  }
  // 未选择自定义时，将预设英文字体置于自定义字体与系统回退字体之前
  if (enFont === 'lato') {
    fontFamily = `Lato, ${fontFamily}`
  } else if (enFont !== 'custom') {
    fontFamily = `'Google Sans', ${fontFamily}`
  }
  return `FFXIV, ${fontFamily}`
}

interface Preferences {
  u: UserConfigModel
  f: FuncConfigModel
}

export const exportPreferences = (userConfig: UserConfigModel, funcConfig: FuncConfigModel) => {
  // 删除各页面工作状态、本地凭据与缓存项目，减轻导出字符体积并避免污染导入端
  const u = deepCopy(userConfig) as Record<string, any>
  for (const key of USER_CONFIG_WORKSTATE_KEYS) delete u[key]
  for (const key of LEGACY_USER_CONFIG_WORKSTATE_KEYS) delete u[key]
  delete u.tpd_ws_token
  delete u.inventory_ws_token_encoded

  const f = deepCopy(funcConfig) as Record<string, any>
  for (const key of FUNC_CONFIG_CACHE_KEYS) {
    f[key] = {}
  }
  f.inventory_data = {}

  const o: Preferences = { u: u as UserConfigModel, f: f as FuncConfigModel }
  return compressString(JSON.stringify(o))
}

export const importPreferences = (str: string) => {
  const o = JSON.parse(decompressString(str)) as Preferences
  const rawU = (o.u && typeof o.u === 'object') ? deepCopy(o.u) as Record<string, any> : {}
  for (const key of USER_CONFIG_WORKSTATE_KEYS) delete rawU[key]
  for (const key of LEGACY_USER_CONFIG_WORKSTATE_KEYS) delete rawU[key]
  delete rawU.tpd_ws_token
  delete rawU.inventory_ws_token_encoded

  return {
    u: fixUserConfig(rawU as UserConfigModel),
    f: fixFuncConfig(o.f),
  }
}