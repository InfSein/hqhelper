import {
  XivJobs
} from '@/assets/data'
import { deepCopy } from '@/tools'

export const gearSlots = [
  "mainHand", "offHand",
  "headAttire", "bodyAttire", "handsAttire", "legsAttire", "feetAttire",
  "earrings", "necklace", "wrist", "rings"
] as const
export type GearSlot = typeof gearSlots[number]

export const attireAffixes = [
  "fending",
  "healing",
  "maiming", "striking", "scouting", "aiming", "casting",
  "gathering", "crafting",
] as const
export type AttireAffix = typeof attireAffixes[number]

export const accessoryAffixes = [
  "fending",
  "healing",
  "slaying", "aiming", "casting",
  "gathering", "crafting",
] as const
export type AccessoryAffix = typeof accessoryAffixes[number]

export interface GearSelections {
  mainHand: Record<number, number>;
  offHand: Record<number, number>;

  headAttire: Record<AttireAffix, number>;
  bodyAttire: Record<AttireAffix, number>;
  handsAttire: Record<AttireAffix, number>;
  legsAttire: Record<AttireAffix, number>;
  feetAttire: Record<AttireAffix, number>;

  earrings: Record<AccessoryAffix, number>;
  necklace: Record<AccessoryAffix, number>;
  wrist: Record<AccessoryAffix, number>;
  rings: Record<AccessoryAffix, number>;
}

export const defaultGearSelections : GearSelections = {
  mainHand: {},
  offHand: {},

  headAttire: {} as Record<AttireAffix, number>,
  bodyAttire: {} as Record<AttireAffix, number>,
  handsAttire: {} as Record<AttireAffix, number>,
  legsAttire: {} as Record<AttireAffix, number>,
  feetAttire: {} as Record<AttireAffix, number>,

  earrings: {} as Record<AccessoryAffix, number>,
  necklace: {} as Record<AccessoryAffix, number>,
  wrist: {} as Record<AccessoryAffix, number>,
  rings: {} as Record<AccessoryAffix, number>,
}

const normalizeGearCount = (value: unknown): number => {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return 0
  return Math.floor(num)
}

export const fixGearSelections = (gears?: GearSelections) => {
  const source = gears ?? deepCopy(defaultGearSelections)
  const result = deepCopy(defaultGearSelections)

  const XivJobIds = Object.keys(XivJobs).map(jobId => parseInt(jobId))
  XivJobIds.forEach(jobId => {
    result.mainHand[jobId] = normalizeGearCount(source?.mainHand?.[jobId])
    result.offHand[jobId] = normalizeGearCount(source?.offHand?.[jobId])
  })
  attireAffixes.forEach(affix => {
    result.headAttire[affix] = normalizeGearCount(source?.headAttire?.[affix])
    result.bodyAttire[affix] = normalizeGearCount(source?.bodyAttire?.[affix])
    result.handsAttire[affix] = normalizeGearCount(source?.handsAttire?.[affix])
    result.legsAttire[affix] = normalizeGearCount(source?.legsAttire?.[affix])
    result.feetAttire[affix] = normalizeGearCount(source?.feetAttire?.[affix])
  })
  accessoryAffixes.forEach(affix => {
    result.earrings[affix] = normalizeGearCount(source?.earrings?.[affix])
    result.necklace[affix] = normalizeGearCount(source?.necklace?.[affix])
    result.wrist[affix] = normalizeGearCount(source?.wrist?.[affix])
    result.rings[affix] = normalizeGearCount(source?.rings?.[affix])
  })
  return result
}
