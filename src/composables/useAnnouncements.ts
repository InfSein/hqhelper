import { computed, ref } from 'vue'
import IconInfo from '@/assets/icons/info.svg'
import IconSuccess from '@/assets/icons/success.svg'
import IconWarning from '@/assets/icons/warning.svg'
import IconError from '@/assets/icons/error.svg'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useDialog } from '@/composables/useDialog'
import { useAppModals } from '@/composables/useAppModals'
import { useNbbCloud } from '@/composables/useNbbCloud'
import { useServerNotice } from '@/composables/useServerNotice'
import { otherSocialInfo } from '@/constants'
import { formatTimestamp, visitUrl } from '@/tools'

enum AnnouncementId {
  dawntrailEnd = 1,
  evercoldBeta = 3,
}

export interface AnnouncementItem {
  id: number
  type?: "info" | "success" | "warning" | "error"
  category?: string
  title: string
  content: string[]
  notifyTime?: string
  deletable?: boolean
  feedbackId?: number
  actions?: {
    label: string
    onClick: () => void
  }[]
}

export function useAnnouncements(onOpenFeedbackDetail?: () => void) {
  const store = useStore()
  const { t } = useLocale()
  const { confirm } = useDialog()
  const { displayFeedbackHistoryModal } = useAppModals()
  const { updateUserInfoExt } = useNbbCloud()
  const { serverMessages } = useServerNotice()
  const NAIVE_UI_MESSAGE = useMessage()

  const isLoggedIn = computed(() => !!store.cloudConfig.nbb_account_token)
  const isRefreshingNotices = ref(false)

  const localAnnouncements = computed((): AnnouncementItem[] => {
    return [
      {
        id: AnnouncementId.evercoldBeta,
        type: 'info',
        title: t('announcement.a_1.title.title'),
        content: [
          t('announcement.a_1.content.content_1'),
          t('announcement.a_1.content.content_2'),
          t('announcement.a_1.content.content_3'),
          t('announcement.a_1.content.content_4'),
          '内测群：1063205108',
        ],
        actions: [
          { label: t('announcement.action.feedback_qquery'), onClick: () => visitUrl(otherSocialInfo.qqQueryUrlBeta) },
        ],
      },
    ]
  })

  const serverAnnouncements = computed((): AnnouncementItem[] => {
    return serverMessages.value.map(msg => {
      const actions: NonNullable<AnnouncementItem['actions']> = []
      if (msg.category === 'feedback_reply' || msg.feedbackId) {
        actions.push({
          label: t('feedback.action.view_detail'),
          onClick: () => {
            onOpenFeedbackDetail?.()
            displayFeedbackHistoryModal(msg.feedbackId)
          },
        })
      }
      const contentStr = (msg.content || '').trim()
      return {
        id: msg.id,
        type: msg.type || 'info',
        category: msg.category,
        title: msg.title,
        content: contentStr ? contentStr.split(/\r?\n/) : [],
        notifyTime: msg.notifyTime,
        deletable: !!msg.deletable,
        feedbackId: msg.feedbackId,
        actions: actions.length ? actions : undefined,
      }
    })
  })

  const announcements = computed((): AnnouncementItem[] => {
    const sortedServer = [...serverAnnouncements.value].sort((a, b) => {
      const timeA = a.notifyTime ? Date.parse(a.notifyTime) : 0
      const timeB = b.notifyTime ? Date.parse(b.notifyTime) : 0
      if (timeA !== timeB) {
        return timeB - timeA
      }
      return b.id - a.id
    })
    return [
      ...sortedServer,
      ...localAnnouncements.value,
    ]
  })

  const activeAnnouncements = computed(() => {
    return announcements.value.filter(
      announcement => !store.mainCache.ignore_announcements.includes(announcement.id)
    )
  })

  const unreadCount = computed(() => {
    const readList = store.mainCache.read_announcements || []
    return activeAnnouncements.value.filter(
      announcement => !readList.includes(announcement.id)
    ).length
  })

  const formatNotifyTime = (iso?: string) => {
    if (!iso) return ''
    const ts = Date.parse(iso)
    if (Number.isNaN(ts)) return iso
    return formatTimestamp(ts)
  }

  const markAllAsRead = () => {
    if (!activeAnnouncements.value.length) return
    if (!store.mainCache.read_announcements) {
      store.mainCache.read_announcements = []
    }
    let updated = false
    activeAnnouncements.value.forEach(a => {
      if (!store.mainCache.read_announcements.includes(a.id)) {
        store.mainCache.read_announcements.push(a.id)
        updated = true
      }
    })
    if (updated) {
      store.updateMainCache()
    }
  }

  const handleRefreshNotices = async (markReadAfter = false) => {
    if (!isLoggedIn.value || isRefreshingNotices.value) return
    isRefreshingNotices.value = true
    try {
      await updateUserInfoExt()
      if (markReadAfter) {
        markAllAsRead()
      }
    } finally {
      isRefreshingNotices.value = false
    }
  }

  const handleDeleteMessage = (id: number) => {
    if (!store.mainCache.ignore_announcements.includes(id)) {
      store.mainCache.ignore_announcements.push(id)
      store.updateMainCache()
    }
  }

  const getAnnouncementIcon = (type?: AnnouncementItem['type']) => {
    switch (type) {
      case 'success':
        return IconSuccess
      case 'warning':
        return IconWarning
      case 'error':
        return IconError
      case 'info':
      default:
        return IconInfo
    }
  }

  const getAnnouncementTypeClass = (type?: AnnouncementItem['type']) => {
    switch (type) {
      case 'success':
        return 'text-primary'
      case 'warning':
        return 'text-warning'
      case 'error':
        return 'text-error'
      case 'info':
      default:
        return 'text-info'
    }
  }

  const handleIgnoreAnnouncement = async (aid: number) => {
    if (
      !(await confirm(
        t('announcement.message.ignore_confirm') + '\n' + t('common.message.operation_irreversible')
      ))
    ) {
      return
    }
    if (!store.mainCache.ignore_announcements.includes(aid)) {
      store.mainCache.ignore_announcements.push(aid)
      store.updateMainCache()
    }
    NAIVE_UI_MESSAGE.success(t('announcement.message.ignored'))
  }

  const handleIgnoreAll = async () => {
    if (
      !(await confirm(
        t('announcement.message.ignore_confirm') + '\n' + t('common.message.operation_irreversible')
      ))
    ) {
      return
    }
    activeAnnouncements.value.forEach(a => {
      if (!store.mainCache.ignore_announcements.includes(a.id)) {
        store.mainCache.ignore_announcements.push(a.id)
      }
    })
    store.updateMainCache()
    NAIVE_UI_MESSAGE.success(t('announcement.message.ignored'))
  }

  return {
    isLoggedIn,
    isRefreshingNotices,
    activeAnnouncements,
    unreadCount,
    formatNotifyTime,
    markAllAsRead,
    handleRefreshNotices,
    handleDeleteMessage,
    getAnnouncementIcon,
    getAnnouncementTypeClass,
    handleIgnoreAnnouncement,
    handleIgnoreAll,
  }
}
