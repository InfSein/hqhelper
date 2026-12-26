import { shallowRef, readonly } from 'vue'
import EorzeaTime from '@/utils/game.et'

const ET_MINUTE_MS = (175 * 1000) / 60 // 约 2916.67ms
const currentET = shallowRef<EorzeaTime>(new EorzeaTime())
let timerStarted = false
let nextTickTimer: ReturnType<typeof setTimeout> | null = null

const syncAndScheduleNext = () => {
  if (nextTickTimer !== null) {
    clearTimeout(nextTickTimer)
    nextTickTimer = null
  }
  const nowMs = Date.now()
  const newET = new EorzeaTime(new Date(nowMs))
  if (newET.timeStamp !== currentET.value.timeStamp) {
    currentET.value = newET
  }
  // 计算下一个艾欧泽亚分钟边界的精确毫秒延迟，消除 200ms 高频空转轮询
  const nextMinuteStartMs = Math.ceil((newET.timeStamp + 1) * ET_MINUTE_MS)
  const delay = Math.max(50, nextMinuteStartMs - nowMs + 10)
  nextTickTimer = setTimeout(syncAndScheduleNext, delay)
}

export function useEorzeaTime() {
  if (!timerStarted) {
    timerStarted = true
    syncAndScheduleNext()
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          syncAndScheduleNext()
        }
      })
    }
  }

  return {
    currentET: readonly(currentET),
  }
}

export default useEorzeaTime
