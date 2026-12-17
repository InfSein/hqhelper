export type SpotlightTourPlacement = "top" | "bottom" | "left" | "right" | "auto"

export interface SpotlightTourStep {
  /** 步骤唯一标识 */
  key: string
  /** 获取高亮目标元素的函数或 CSS 选择器 */
  target: string | (() => HTMLElement | null)
  /** 步骤标题（可选） */
  title?: string
  /** 步骤引导正文，支持 \n 分行 */
  description: string
  /** 气泡首选弹出方向，空间不足时自动翻转 */
  placement?: SpotlightTourPlacement
  /** 高亮区域四周内边距（px，默认 6） */
  padding?: number
  /** 高亮区域圆角半径（px，默认 8） */
  radius?: number
  /** 是否允许点击穿透到高亮目标区域 */
  allowTargetClick?: boolean
  /** 交互引导补充提示（如提示用户点击高亮按钮） */
  actionHint?: string
  /** 是否跳过当前步骤（例如窄屏堆叠布局下隐藏的控件） */
  skip?: () => boolean
  /** 进入该步骤前的异步准备逻辑（切换布局、切换标签页、滚动入视口等） */
  beforeEnter?: () => void | Promise<void>
}
