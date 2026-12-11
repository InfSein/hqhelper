import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { Plugin } from 'vite'

const VIRTUAL_MANIFEST_ID = 'virtual:game-data-manifest'
const RESOLVED_MANIFEST_ID = '\0' + VIRTUAL_MANIFEST_ID
const VIRTUAL_DEV_SHARD_PREFIX = 'virtual:game-data-dev/'
const RESOLVED_DEV_SHARD_PREFIX = '\0' + VIRTUAL_DEV_SHARD_PREFIX

const ITEMS_SHARD_COUNT = 4
const RECIPES_SHARD_COUNT = 2
const DESC_LANGS = ['ja', 'en', 'zh'] as const
type DescLang = (typeof DESC_LANGS)[number]

interface RawItemEntry {
  desc?: unknown[]
  [key: string]: unknown
}

interface ShardDescriptor {
  id: string
  key: 'items' | 'recipes'
  index: number
  fileName: string
  source: string
}

interface DescDescriptor {
  id: string
  lang: DescLang
  fileName: string
  source: string
}

interface PreparedData {
  itemsMtimeMs: number
  recipesMtimeMs: number
  coreHash: string
  descHash: string
  coreShards: ShardDescriptor[]
  descShards: Record<DescLang, DescDescriptor>
  shardSourceById: Map<string, string>
}

/** 将任意 JSON 对象序列化为独立的 ES Module 源码，并转义行分隔符避免语法报错 */
const toEsModuleSource = (obj: unknown): string => {
  const json = JSON.stringify(obj)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `export default ${json}\n`
}

/** 按键顺序均匀切分记录对象 */
const splitRecordEvenly = <T>(record: Record<string, T>, shardCount: number): Record<string, T>[] => {
  const keys = Object.keys(record)
  const chunkSize = Math.ceil(keys.length / shardCount)
  const shards: Record<string, T>[] = []

  for (let i = 0; i < shardCount; i++) {
    const start = i * chunkSize
    const end = Math.min(start + chunkSize, keys.length)
    const shard: Record<string, T> = {}
    for (let j = start; j < end; j++) {
      const k = keys[j]
      shard[k] = record[k]
    }
    shards.push(shard)
  }

  return shards
}

/** 计算短内容哈希，仅由数据内容决定 */
const computeShortHash = (chunks: string[], salt: string): string => {
  const hash = crypto.createHash('sha256')
  for (const chunk of chunks) {
    hash.update(chunk)
  }
  hash.update(salt)
  return hash.digest('hex').slice(0, 12)
}

/**
 * 构建期自动切分大体积游戏数据（items.json / recipes.json）的 Vite 插件。
 * - 不修改任何源 JSON 文件；
 * - 打包时自动将 items 中的 desc 剥离为按语言按需加载的分片；
 * - 核心数据切分为 4 个 items 分片 + 2 个 recipes 分片，以 asset 方式直接输出避免进入 modulepreload。
 */
export function splitGameDataPlugin(): Plugin {
  let rootDir = process.cwd()
  let assetsDir = 'assets'
  let isBuild = false
  let cached: PreparedData | null = null

  const getPreparedData = (): PreparedData => {
    const itemsPath = path.resolve(rootDir, 'src/assets/data/unpacks/items.json')
    const recipesPath = path.resolve(rootDir, 'src/assets/data/unpacks/recipes.json')

    const itemsStat = fs.statSync(itemsPath)
    const recipesStat = fs.statSync(recipesPath)

    if (
      cached &&
      cached.itemsMtimeMs === itemsStat.mtimeMs &&
      cached.recipesMtimeMs === recipesStat.mtimeMs
    ) {
      return cached
    }

    const rawItems = JSON.parse(fs.readFileSync(itemsPath, 'utf8')) as Record<string, RawItemEntry>
    const rawRecipes = JSON.parse(fs.readFileSync(recipesPath, 'utf8')) as Record<string, unknown>

    // 剥离 desc 字段，按语言提取非空描述映射表
    const itemsCore: Record<string, Omit<RawItemEntry, 'desc'>> = {}
    const descMaps: Record<DescLang, Record<string, string>> = {
      ja: {},
      en: {},
      zh: {},
    }

    for (const [id, entry] of Object.entries(rawItems)) {
      const { desc, ...rest } = entry
      itemsCore[id] = rest

      if (Array.isArray(desc)) {
        DESC_LANGS.forEach((lang, idx) => {
          const text = desc[idx]
          if (typeof text === 'string' && text.length > 0) {
            descMaps[lang][id] = text
          }
        })
      }
    }

    const itemCoreBuckets = splitRecordEvenly(itemsCore, ITEMS_SHARD_COUNT)
    const recipeBuckets = splitRecordEvenly(rawRecipes, RECIPES_SHARD_COUNT)

    const itemSources = itemCoreBuckets.map(toEsModuleSource)
    const recipeSources = recipeBuckets.map(toEsModuleSource)
    const descSources: Record<DescLang, string> = {
      ja: toEsModuleSource(descMaps.ja),
      en: toEsModuleSource(descMaps.en),
      zh: toEsModuleSource(descMaps.zh),
    }

    const coreHash = computeShortHash([...itemSources, ...recipeSources], ':core-v1')
    const descHash = computeShortHash([descSources.ja, descSources.en, descSources.zh], ':desc-v1')

    const shardSourceById = new Map<string, string>()
    const coreShards: ShardDescriptor[] = []

    itemSources.forEach((source, index) => {
      const id = `items-${index}`
      const fileName = `data-items-${index}.${coreHash}.js`
      shardSourceById.set(id, source)
      coreShards.push({ id, key: 'items', index, fileName, source })
    })

    recipeSources.forEach((source, index) => {
      const id = `recipes-${index}`
      const fileName = `data-recipes-${index}.${coreHash}.js`
      shardSourceById.set(id, source)
      coreShards.push({ id, key: 'recipes', index, fileName, source })
    })

    const descShards = {} as Record<DescLang, DescDescriptor>
    for (const lang of DESC_LANGS) {
      const id = `desc-${lang}`
      const fileName = `data-desc-${lang}.${descHash}.js`
      const source = descSources[lang]
      shardSourceById.set(id, source)
      descShards[lang] = { id, lang, fileName, source }
    }

    cached = {
      itemsMtimeMs: itemsStat.mtimeMs,
      recipesMtimeMs: recipesStat.mtimeMs,
      coreHash,
      descHash,
      coreShards,
      descShards,
      shardSourceById,
    }
    return cached
  }

  return {
    name: 'hqhelper-split-game-data',

    configResolved(resolvedConfig) {
      rootDir = resolvedConfig.root
      assetsDir = resolvedConfig.build.assetsDir || 'assets'
      isBuild = resolvedConfig.command === 'build'
    },

    buildStart() {
      if (isBuild) {
        cached = null
      }
    },

    resolveId(id) {
      if (id === VIRTUAL_MANIFEST_ID) {
        return RESOLVED_MANIFEST_ID
      }
      if (id.startsWith(VIRTUAL_DEV_SHARD_PREFIX)) {
        return '\0' + id
      }
      return null
    },

    load(id) {
      if (id === RESOLVED_MANIFEST_ID) {
        const data = getPreparedData()

        const coreListStr = data.coreShards
          .map(shard => {
            const devLoaderProp = isBuild
              ? ''
              : `,\n    devLoad: () => import('${VIRTUAL_DEV_SHARD_PREFIX}${shard.id}')`
            return `  {\n    key: '${shard.key}',\n    index: ${shard.index},\n    fileName: '${shard.fileName}'${devLoaderProp},\n  }`
          })
          .join(',\n')

        const descEntriesStr = DESC_LANGS
          .map(lang => {
            const desc = data.descShards[lang]
            const devLoaderProp = isBuild
              ? ''
              : `,\n    devLoad: () => import('${VIRTUAL_DEV_SHARD_PREFIX}${desc.id}')`
            return `  ${lang}: {\n    fileName: '${desc.fileName}'${devLoaderProp},\n  }`
          })
          .join(',\n')

        return [
          `export const isDev = ${!isBuild}`,
          `export const coreHash = '${data.coreHash}'`,
          `export const descHash = '${data.descHash}'`,
          `export const coreShards = [\n${coreListStr},\n]`,
          `export const descLoaders = {\n${descEntriesStr},\n}`,
          '',
        ].join('\n')
      }

      if (id.startsWith(RESOLVED_DEV_SHARD_PREFIX)) {
        const shardId = id.slice(RESOLVED_DEV_SHARD_PREFIX.length)
        const data = getPreparedData()
        const source = data.shardSourceById.get(shardId)
        if (!source) {
          throw new Error(`[split-game-data] 未找到开发分片: ${shardId}`)
        }
        return source
      }

      return null
    },

    generateBundle() {
      if (!isBuild) return
      const data = getPreparedData()

      for (const shard of data.coreShards) {
        this.emitFile({
          type: 'asset',
          fileName: `${assetsDir}/${shard.fileName}`,
          source: shard.source,
        })
      }

      for (const lang of DESC_LANGS) {
        const desc = data.descShards[lang]
        this.emitFile({
          type: 'asset',
          fileName: `${assetsDir}/${desc.fileName}`,
          source: desc.source,
        })
      }
    },
  }
}
