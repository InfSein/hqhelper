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

const KNOWN_ITEM_KEYS = new Set([
  'id', 'name', 'desc', 'icon', 'ilv', 'elv', 'uc', 'sc', 'so',
  'jobs', 'hqable', 'tradable', 'collectable', 'rarity', 'p',
  'rids', 'bpm', 'apm', 'aa',
])

const KNOWN_RECIPE_KEYS = new Set([
  'id', 'num', 'clv', 'star', 'target', 'rlv', 'job', 'yields',
  'sp', 'qsable', 'hqable', 'thresholds', 'srb', 'materials', 'crystals',
])

interface RawItemEntry {
  id: number
  name: string[]
  desc?: unknown[]
  icon: number
  ilv: number
  elv: number
  uc: number
  sc: number
  so: number
  jobs: number
  hqable: boolean
  tradable: boolean
  collectable: boolean
  rarity: number
  p: string
  rids: number[]
  bpm: number[][]
  apm: unknown[][]
  aa?: number[]
  [key: string]: unknown
}

interface RawRecipeEntry {
  id: number
  num: number
  clv: number
  star: number
  target: number
  rlv: number
  job: number
  yields: number
  sp: number[]
  qsable: boolean
  hqable: boolean
  thresholds: number[]
  srb: number
  materials: number[]
  crystals: number[]
  [key: string]: unknown
}

interface ShardDescriptor {
  id: string
  key: 'items' | 'recipes' | 'aux'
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
  mtimesKey: string
  coreHash: string
  descHash: string
  coreShards: ShardDescriptor[]
  descShards: Record<DescLang, DescDescriptor>
  shardSourceById: Map<string, string>
}

/**
 * 将数据序列化为 `export default JSON.parse("...")` 形式的 ES Module：
 * V8 解析 JSON.parse 字符串比解析同等大小的 JS 对象/数组字面量快约 1.5~2 倍，
 * 且无需修改任何源 JSON 解包文件。
 */
const toFastJsonModuleSource = (obj: unknown): string => {
  const rawJson = JSON.stringify(obj)
  const quoted = JSON.stringify(rawJson)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `export default JSON.parse(${quoted})\n`
}

/** 将单条物品编码为紧凑元组，剥离重复属性名与默认值，并无损保留未来可能新增的未知字段 */
const encodeCompactItem = (id: number, entry: RawItemEntry): unknown[] => {
  const flags = (entry.hqable ? 1 : 0)
    | (entry.tradable ? 2 : 0)
    | (entry.collectable ? 4 : 0)

  let extra: Record<string, unknown> | undefined
  for (const k in entry) {
    if (!KNOWN_ITEM_KEYS.has(k)) {
      extra ??= {}
      extra[k] = entry[k]
    }
  }

  const tuple: unknown[] = [
    id,
    entry.name,
    entry.icon,
    entry.ilv,
    entry.elv ?? 0,
    entry.uc,
    entry.sc,
    entry.so,
    entry.jobs,
    flags,
    entry.rarity,
    entry.p || '',
    entry.rids?.length ? entry.rids : 0,
    entry.bpm?.length ? entry.bpm : 0,
    entry.apm?.length ? entry.apm : 0,
  ]

  if (entry.aa?.length || extra) {
    tuple.push(entry.aa?.length ? entry.aa : 0)
  }
  if (extra) {
    tuple.push(extra)
  }

  // 裁掉尾部的 0 占位，进一步缩减体积
  while (tuple.length > 12 && tuple[tuple.length - 1] === 0) {
    tuple.pop()
  }
  return tuple
}

/** 将单条配方编码为紧凑元组，无损保留未知字段 */
const encodeCompactRecipe = (id: number, entry: RawRecipeEntry): unknown[] => {
  const flags = (entry.qsable ? 1 : 0) | (entry.hqable ? 2 : 0)

  let extra: Record<string, unknown> | undefined
  for (const k in entry) {
    if (!KNOWN_RECIPE_KEYS.has(k)) {
      extra ??= {}
      extra[k] = entry[k]
    }
  }

  const tuple: unknown[] = [
    id,
    entry.num,
    entry.clv,
    entry.star,
    entry.target,
    entry.rlv,
    entry.job,
    entry.yields,
    entry.sp,
    flags,
    entry.thresholds,
    entry.srb,
    entry.materials,
    entry.crystals,
  ]
  if (extra) {
    tuple.push(extra)
  }
  return tuple
}

/** 按顺序均匀切分数组 */
const splitArrayEvenly = <T>(arr: T[], shardCount: number): T[][] => {
  const chunkSize = Math.ceil(arr.length / shardCount)
  const shards: T[][] = []
  for (let i = 0; i < shardCount; i++) {
    const start = i * chunkSize
    const end = Math.min(start + chunkSize, arr.length)
    shards.push(arr.slice(start, end))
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
 * 构建期自动切分与紧凑编码大体积游戏数据的 Vite 插件。
 * - 绝不修改任何源 JSON 解包文件（便于上游维护与更新）；
 * - 构建/开发期自动将 items.json 与 recipes.json 压缩为紧凑元组 + JSON.parse 分片；
 * - 将 gil-shops / gathering-items / trade-map 迁出首屏入口包，纳入并行异步数据分片；
 * - 将 items 中的 desc 剥离为按语言按需加载的独立分片。
 */
export function splitGameDataPlugin(): Plugin {
  let rootDir = process.cwd()
  let assetsDir = 'assets'
  let isBuild = false
  let cached: PreparedData | null = null

  const getPreparedData = (): PreparedData => {
    const itemsPath = path.resolve(rootDir, 'src/assets/data/unpacks/items.json')
    const recipesPath = path.resolve(rootDir, 'src/assets/data/unpacks/recipes.json')
    const gatheringPath = path.resolve(rootDir, 'src/assets/data/unpacks/gathering-items.json')
    const tradeMapPath = path.resolve(rootDir, 'src/assets/data/unpacks/trade-map.json')
    const gilShopsPath = path.resolve(rootDir, 'src/assets/data/unpacks/gil-shops.json')

    const mtimesKey = [
      fs.statSync(itemsPath).mtimeMs,
      fs.statSync(recipesPath).mtimeMs,
      fs.statSync(gatheringPath).mtimeMs,
      fs.statSync(tradeMapPath).mtimeMs,
      fs.statSync(gilShopsPath).mtimeMs,
    ].join(':')

    if (cached && cached.mtimesKey === mtimesKey) {
      return cached
    }

    const rawItems = JSON.parse(fs.readFileSync(itemsPath, 'utf8')) as Record<string, RawItemEntry>
    const rawRecipes = JSON.parse(fs.readFileSync(recipesPath, 'utf8')) as Record<string, RawRecipeEntry>
    const rawGathering = JSON.parse(fs.readFileSync(gatheringPath, 'utf8')) as Record<string, unknown>
    const rawTradeMap = JSON.parse(fs.readFileSync(tradeMapPath, 'utf8')) as Record<string, unknown>
    const rawGilShops = JSON.parse(fs.readFileSync(gilShopsPath, 'utf8')) as Record<string, unknown>

    // 剥离 desc 并编码为紧凑物品元组数组
    const compactItems: unknown[][] = []
    const descMaps: Record<DescLang, Record<string, string>> = {
      ja: {},
      en: {},
      zh: {},
    }

    for (const [idStr, entry] of Object.entries(rawItems)) {
      const id = Number(idStr)
      compactItems.push(encodeCompactItem(id, entry))

      const desc = entry.desc
      if (Array.isArray(desc)) {
        DESC_LANGS.forEach((lang, idx) => {
          const text = desc[idx]
          if (typeof text === 'string' && text.length > 0) {
            descMaps[lang][idStr] = text
          }
        })
      }
    }

    // 编码为紧凑配方元组数组
    const compactRecipes: unknown[][] = []
    for (const [idStr, entry] of Object.entries(rawRecipes)) {
      compactRecipes.push(encodeCompactRecipe(Number(idStr), entry))
    }

    const itemBuckets = splitArrayEvenly(compactItems, ITEMS_SHARD_COUNT)
    const recipeBuckets = splitArrayEvenly(compactRecipes, RECIPES_SHARD_COUNT)

    const itemSources = itemBuckets.map(toFastJsonModuleSource)
    const recipeSources = recipeBuckets.map(toFastJsonModuleSource)
    const auxSource = toFastJsonModuleSource({
      gathering: rawGathering,
      tradeMap: rawTradeMap,
      gilShops: rawGilShops,
    })
    const descSources: Record<DescLang, string> = {
      ja: toFastJsonModuleSource(descMaps.ja),
      en: toFastJsonModuleSource(descMaps.en),
      zh: toFastJsonModuleSource(descMaps.zh),
    }

    const coreHash = computeShortHash([...itemSources, ...recipeSources, auxSource], ':core-v2')
    const descHash = computeShortHash([descSources.ja, descSources.en, descSources.zh], ':desc-v2')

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

    {
      const id = 'aux-0'
      const fileName = `data-aux.${coreHash}.js`
      shardSourceById.set(id, auxSource)
      coreShards.push({ id, key: 'aux', index: 0, fileName, source: auxSource })
    }

    const descShards = {} as Record<DescLang, DescDescriptor>
    for (const lang of DESC_LANGS) {
      const id = `desc-${lang}`
      const fileName = `data-desc-${lang}.${descHash}.js`
      const source = descSources[lang]
      shardSourceById.set(id, source)
      descShards[lang] = { id, lang, fileName, source }
    }

    cached = {
      mtimesKey,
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
