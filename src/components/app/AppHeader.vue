<script setup lang="ts">
import {
  type DropdownOption, type MenuOption,
} from 'naive-ui'
import {
  AccessAlarmsOutlined,
  ArrowBackOutlined,
  ArrowCircleLeftOutlined,
  BackpackFilled,
  CalculateOutlined,
  CasesOutlined,
  CasesRound,
  CheckroomFilled,
  CodeOutlined,
  ContactlessOutlined,
  DarkModeTwotone,
  DashboardOutlined,
  DevicesOtherOutlined,
  DevicesOutlined,
  EventNoteFilled,
  FastfoodOutlined,
  FeedbackOutlined,
  FileCopyFilled,
  FilePresentOutlined,
  HandshakeOutlined,
  HelpOutlineOutlined,
  InfoFilled,
  InfoOutlined,
  LightModeTwotone,
  MenuFilled,
  NotificationsOutlined,
  OpenInNewOutlined,
  RefreshOutlined,
  SettingsSharp,
  SettingsSuggestFilled,
  TaskAltOutlined,
  UpdateOutlined,
  UpdateSharp,
} from '@vicons/material'
import HqLogo from './HqLogo.vue'
import AccountView from './AccountView.vue'
import router from '@/router'
import { useStore } from '@/store'
import useConfig from '@/composables/useConfig'
import { useLocale } from '@/composables/useLocale'
import { useDialog } from '@/composables/useDialog'
import { useAppModals } from '@/composables/useAppModals'
import { useAnnouncements } from '@/composables/useAnnouncements'
import { useLazyMount } from '@/composables/useLazyMount'
import useUiTools from '@/composables/useUiTools'
import { useEorzeaTime } from '@/composables/useEorzeaTime'
import { useResponsive } from '@/composables/useResponsive'
import AppStatus from '@/constants/app'
import { checkAppUpdates, visitUrl } from '@/tools'

const ModalDonate = defineAsyncComponent(() => import('@/components/modals/ModalDonate.vue'))
const ModalAboutApp = defineAsyncComponent(() => import('@/components/modals/ModalAboutApp.vue'))
const ModalContactUs = defineAsyncComponent(() => import('@/components/modals/ModalContactUs.vue'))
const ModalInventory = defineAsyncComponent(() => import('@/components/modals/ModalInventory.vue'))
const ModalChangeLogs = defineAsyncComponent(() => import('@/components/modals/ModalChangeLogs.vue'))
const ModalEtTool = defineAsyncComponent(() => import('@/components/modals/ModalEtTool.vue'))

const store = useStore()
const { theme, switchTheme } = useConfig()
const { confirm, alertWarning } = useDialog()
const NAIVE_UI_MESSAGE = useMessage()
const { renderIcon, optionsRenderer } = useUiTools()
const { t, currentLocale: locale } = useLocale()
const { isMobile, viewportWidth } = useResponsive()
const { currentET } = useEorzeaTime()
const { displayCheckUpdatesModal, displayFeedbackModal, displayPreferencesModal } = useAppModals()

const showMobileNotices = ref(false)
const {
  isLoggedIn,
  isRefreshingNotices,
  activeAnnouncements,
  unreadCount,
  formatNotifyTime,
  markAllAsRead,
  handleRefreshNotices: refreshNoticesCore,
  handleDeleteMessage,
  getAnnouncementIcon,
  getAnnouncementTypeClass,
} = useAnnouncements(() => {
  showMobileNotices.value = false
})

const handleOpenMobileNotices = () => {
  showMobileNotices.value = true
  markAllAsRead()
}
const handleRefreshMobileNotices = () => refreshNoticesCore(showMobileNotices.value)

const mobileDrawerWidth = computed(() => Math.min(Math.round(viewportWidth.value * 0.84), 310))
const isChina = computed(() => locale.value === 'zh')
const useDesktopUi = computed(() => {
  return !isMobile.value || !!window.electronAPI
})
const canOpenDevTools = computed(() => {
  return !!window.electronAPI?.openDevTools && store.userConfig.enable_dev_mode
})

onMounted(() => {
  if (store.userConfig.cache_lasttime_version !== AppStatus.Version) {
    store.userConfig.cache_lasttime_version = AppStatus.Version
    store.updateUserConfig()
    // 首次访问引导未完成时不抢占式弹出更新日志，避免双弹窗重叠
    if (store.userConfig.onboarding_completed) {
      showChangeLogsModal.value = true
    }
  }
})

const versionTooltip = computed(() => {
  if (AppStatus.SupportedGameVersion.CN === AppStatus.SupportedGameVersion.GLOBAL) {
    return [
      t('common.game_data_version', AppStatus.SupportedGameVersion.CN)
    ]
  } else {
    return [
      t('common.chs_data_version', AppStatus.SupportedGameVersion.CN),
      t('common.global_data_version', AppStatus.SupportedGameVersion.GLOBAL),
    ]
  }
})

const showMenus = ref(false)
const menuDropdownVisiGroup = ref([false, false, false, false, false, false])

const showInventoryModal = ref(false)
const showAboutAppModal = ref(false)
const showContactModal = ref(false)
const showChangeLogsModal = ref(false)
const showDonateModal = ref(false)
const showEtToolModal = ref(false)

const mountedInventoryModal = useLazyMount(showInventoryModal)
const mountedAboutAppModal = useLazyMount(showAboutAppModal)
const mountedContactModal = useLazyMount(showContactModal)
const mountedChangeLogsModal = useLazyMount(showChangeLogsModal)
const mountedDonateModal = useLazyMount(showDonateModal)
const mountedEtToolModal = useLazyMount(showEtToolModal)

interface MyMenuItem {
  key: string
  icon: Component
  label: string
  hide?: boolean
  disabled?: boolean
  click?: () => void
  options?: MyMenuOption[]
}
type MyMenuOption = CommonMenuOption | MenuDivider | RouterMenuOption
interface CommonMenuOption {
  type: 'common'
  icon: Component
  label: string
  description?: string
  hide?: boolean
  disabled?: boolean
  children?: MenuOption[]
  click?: () => void
  mobileClick?: () => void
  customRenderer?: () => VNode
}
interface MenuDivider {
  type: 'divider'
  hide?: boolean
}
interface RouterMenuOption {
  type: 'router'
  icon: Component
  label: string
  /** 在默认状态下的描述 */
  description: string
  hide?: boolean
  disabled?: boolean
  /** 路由键 */
  routerKey: string
  /** 允许在新窗口中打开 */
  allowNewWindow: boolean
  /** 新窗口默认参数 */
  defaultNewWindowOption?: {
    width: number,
    height: number,
    /** 顶部偏移，仅在浏览器生效 */
    top: number,
    /** 左部偏移，仅在浏览器生效 */
    left: number
  }
}

const menuData = computed(() => {
  const data : MyMenuItem[] = [
    /* 参考资料 */
    {
      key: 'refs',
      icon: FileCopyFilled,
      label: '参考资料',
      hide: store.userConfig.language_ui !== 'zh', // 这里的内容仅限中文用户可见，不做国际化
      options: [
        {
          type: 'common',
          label: '推荐攻略',
          icon: FilePresentOutlined,
          hide: isMobile.value,
          children: buildOuterlinkGroups([
            {
              key: 'master-recipe',
              title: '手法参考',
              options: [
                { url: 'https://bbs.nga.cn/read.php?tid=40690311', label: '7.x星级配方制作攻略 by月下独翼' },
                { url: 'https://bbs.nga.cn/read.php?tid=41060177', label: '7.x秘籍配方制作攻略 by竹笙微凉_' },
              ]
            },
            {
              key: 'cosmos-explore',
              title: '宇宙探索',
              options: [
                { url: 'https://bbs.nga.cn/read.php?tid=43895399', label: '宇宙探索攻略 by 天然呆树歌' },
                { url: 'https://bbs.nga.cn/read.php?tid=45044038', label: '玻璃星任务宏&收益分析 by plas_g' },
              ]
            },
            {
              key: 'other',
              title: '其他',
              options: [
                { url: 'https://www.kdocs.cn/l/ceEcTzlFQBUy', label: '全战职开荒/毕业配装 by 孤风行' },
              ]
            },
          ]),
        },
        {
          type: 'common',
          label: '推荐工具',
          icon: CasesOutlined,
          hide: isMobile.value,
          children: buildOuterlinkOptions([
            { url: 'https://tnze.yyyy.games/#/', label: '制作模拟器 by Tnze' },
            { url: 'https://asvel.github.io/ffxiv-gearing/', label: '配装模拟器 by Asvel' },
            { url: 'https://fish.ffmomola.com/#/', label: '鱼糕 by 红豆年糕' },
            { url: 'https://cn.ff14angler.com/', label: '饥饿的猫' },
          ], 'ref-oth-tool'),
        }
      ],
    },
    /* 实用工具 */
    {
      key: 'tools',
      icon: CasesRound,
      label: t('common.appfunc.useful_tools'),
      options: [
        {
          type: 'router',
          icon: AccessAlarmsOutlined,
          label: t('common.appfunc.gather_clock'),
          description: t('appheader.menu.tooltip.gather_clock'),
          routerKey: 'gatherclock',
          allowNewWindow: true,
          defaultNewWindowOption: {
            width: 390,
            height: 730,
            top: 120,
            left: 150
          },
        },
        {
          type: 'router',
          icon: FastfoodOutlined,
          label: t('common.appfunc.cal_food_and_tinc'),
          description: t('appheader.menu.tooltip.fthelper'),
          routerKey: 'fthelper',
          allowNewWindow: true,
          defaultNewWindowOption: {
            width: 1600,
            height: 800,
            top: 120,
            left: 45
          },
        },
        {
          type: 'router',
          icon: TaskAltOutlined,
          label: t('common.appfunc.cshelper'),
          description: t('appheader.menu.tooltip.cshelper'),
          routerKey: 'cshelper',
          allowNewWindow: true,
          defaultNewWindowOption: {
            width: 1600,
            height: 800,
            top: 120,
            left: 45
          },
        },
        {
          type: 'router',
          icon: CheckroomFilled,
          label: t('common.appfunc.fchelper'),
          description: t('appheader.menu.tooltip.fchelper'),
          routerKey: 'fchelper',
          allowNewWindow: true,
          defaultNewWindowOption: {
            width: 1600,
            height: 800,
            top: 120,
            left: 45
          },
        },
        {
          type: 'router',
          icon: CodeOutlined,
          label: t('common.appfunc.macro_manage'),
          description: t('appheader.menu.tooltip.macro_manage'),
          routerKey: 'macromanage',
          allowNewWindow: false,
        },
      ]
    },
    /* 设置与更新 */
    {
      key: 'settings_and_updates',
      label: t('common.appfunc.setting_and_update'),
      icon: UpdateOutlined,
      options: [
        {
          type: 'common',
          label: t('common.appfunc.switch_theme'),
          icon: theme.value === 'light' ? DarkModeTwotone : LightModeTwotone,
          description: theme.value === 'light' ? t('appheader.menu.tooltip.theme_switch_to_dark') : t('appheader.menu.tooltip.theme_switch_to_light'),
          click: switchTheme
        },
        {
          type: 'common',
          label: t('common.appfunc.user_preference'),
          icon: SettingsSharp,
          description: t('appheader.menu.tooltip.user_preference'),
          click: () => {
            displayPreferencesModal()
          },
          mobileClick: () => {
            displayPreferencesModal({ appShowUp: true, appShowFp: true })
          }
        },
        {
          type: 'common',
          label: t('common.appfunc.func_setting'),
          icon: SettingsSuggestFilled,
          hide: true,
          mobileClick: () => {
            displayPreferencesModal({ appShowUp: false, appShowFp: true })
          }
        },
        {
          type: 'common',
          label: t('common.appfunc.ingame_inventory'),
          icon: BackpackFilled,
          description: t('appheader.menu.tooltip.ingame_inventory'),
          click: () => {
            showInventoryModal.value = true
          },
        },
        {
          type: 'common',
          label: t('common.appfunc.check_updates'),
          icon: UpdateSharp,
          description: t('appheader.menu.tooltip.check_updates'),
          click: handleCheckUpdates
        },
        {
          type: 'common',
          label: t('common.appfunc.changelog'),
          icon: EventNoteFilled,
          description: t('appheader.menu.tooltip.changelog'),
          click: () => {
            showChangeLogsModal.value = true
          }
        },
        {
          type: 'common',
          label: t('common.appfunc.devtool'),
          icon: DevicesOtherOutlined,
          description: t('appheader.menu.tooltip.devtool'),
          hide: !canOpenDevTools.value,
          click: () => {
            window.electronAPI!.openDevTools()
          }
        },
      ],
    },
    /* 关于 */
    {
      key: 'about',
      label: t('common.appfunc.about'),
      icon: InfoFilled,
      options: [
        {
          type: 'common',
          label: '常见问题',
          icon: HelpOutlineOutlined,
          description: '也有不常见的。',
          hide: store.userConfig.language_ui !== 'zh',
          click: () => {
            visitUrl('https://docs.qq.com/doc/DY3pPZmRGRHpubEFi')
          }
        },
        {
          type: 'common',
          label: t('common.appfunc.contact_us'),
          icon: ContactlessOutlined,
          description: t('appheader.menu.tooltip.contact_us'),
          click: () => {
            showContactModal.value = true
          }
        },
        {
          type: 'common',
          label: t('common.appfunc.send_feedback'),
          icon: FeedbackOutlined,
          description: t('appheader.menu.tooltip.send_feedback'),
          click: () => {
            if (!store.cloudConfig.nbb_account_token) {
              alertWarning(t('feedback.message.login_required'))
              return
            }
            displayFeedbackModal()
          }
        },
        {
          type: 'common',
          label: t('common.appfunc.donate_us'),
          icon: HandshakeOutlined,
          description: t('appheader.menu.tooltip.donate_us'),
          click: () => {
            showDonateModal.value = true
          }
        },
        {
          type: 'common',
          label: t('common.appfunc.about_app'),
          icon: InfoOutlined,
          description: t('appheader.menu.tooltip.about_app'),
          click: () => {
            showAboutAppModal.value = true
          }
        },
        {
          type: 'divider',
          hide: !!window.electronAPI || isMobile.value,
        },
        {
          type: 'common',
          icon: DevicesOutlined,
          label: t('common.appfunc.download_client'),
          hide: !!window.electronAPI || !!window.androidAPI,
          description: t('appheader.menu.tooltip.download_client'),
          click: () => {
            const params = [
              `lang=${store.userConfig.language_ui}`,
              `theme=${theme.value}`,
            ].join('&')
            window.open(`https://download.hqhelper.com?${params}`, '_blank')
          }
        },
      ],
    },
  ]
  return data
})

const desktopMenuData = computed(() => {
  return menuData.value.map(menuitem => {
    return {
      key: menuitem.key,
      icon: menuitem.icon,
      label: menuitem.label,
      hide: menuitem.hide,
      disabled: menuitem.disabled,
      click: menuitem.click,
      options: menuitem.options?.map((option, optionIndex) => {
        const builtOption = buildMenuOption(option)
        builtOption.key = `${menuitem.key}-${optionIndex}`
        return builtOption
      })
    }
  })
})
interface MobileMenuEntry {
  key: string
  icon: Component
  label: string
  hide?: boolean
  disabled?: boolean
  active?: boolean
  click?: () => void
}

const mobileMenuGroups = computed(() => {
  const groups: { key: string; title: string; items: MobileMenuEntry[] }[] = []
  menuData.value.forEach(group => {
    if (group.hide || group.key === 'refs') return
    const items: MobileMenuEntry[] = []
    group.options?.forEach((option, idx) => {
      if (option.type === 'divider' || option.hide) return
      if (option.type === 'common') {
        // 主题切换已置于移动端抽屉顶部快捷按钮，避免重复占据列表
        if (option.click === switchTheme) return
        items.push({
          key: `${group.key}-${idx}`,
          icon: option.icon,
          label: option.label,
          disabled: option.disabled,
          click: option.mobileClick ?? option.click,
        })
      } else if (option.type === 'router') {
        const { currentlyOnPage, redirectToPage } = resolveRouterMenuOption(option)
        items.push({
          key: `${group.key}-${idx}`,
          icon: option.icon,
          label: option.label,
          disabled: option.disabled,
          active: currentlyOnPage,
          click: currentlyOnPage ? () => { showMenus.value = false } : redirectToPage,
        })
      }
    })
    if (items.length) {
      groups.push({
        key: group.key,
        title: group.label,
        items,
      })
    }
  })
  return groups
})

const mobileRefLinks = computed(() => {
  if (store.userConfig.language_ui !== 'zh') return []
  return [
    { label: '7.x星级配方制作攻略', url: 'https://bbs.nga.cn/read.php?tid=40690311' },
    { label: '7.x秘籍配方制作攻略', url: 'https://bbs.nga.cn/read.php?tid=41060177' },
    { label: '宇宙探索攻略', url: 'https://bbs.nga.cn/read.php?tid=43895399' },
    { label: '制作模拟器 by Tnze', url: 'https://tnze.yyyy.games/#/' },
    { label: '配装模拟器 by Asvel', url: 'https://asvel.github.io/ffxiv-gearing/' },
    { label: '鱼糕 by 红豆年糕', url: 'https://fish.ffmomola.com/#/' },
  ]
})

const mobileRouteTitle = computed(() => {
  const path = router.currentRoute.value.path
  if (path === '/hqwb') return t('common.appfunc.hqwb')
  if (path === '/workflow') return t('common.appfunc.workflow_calc')
  if (path === '/gatherclock') return t('common.appfunc.gather_clock')
  if (path === '/fthelper') return t('common.appfunc.cal_food_and_tinc')
  if (path === '/cshelper') return t('common.appfunc.cshelper')
  if (path === '/fchelper') return t('common.appfunc.fchelper')
  if (path === '/macromanage') return t('common.appfunc.macro_manage')
  if (path === '/workflow_process') return t('workflow.text.craft_process')
  if (path.startsWith('/patch/')) return `${t('patch_guide.title')} ${router.currentRoute.value.params.ver ?? ''}`
  return isFoolsDay.value ? 'NqHelper' : 'HqHelper'
})

const buildMenuOption = (menuOption : MyMenuOption) : DropdownOption => {
  if (menuOption.type === 'divider') {
    return { type: 'divider', hide: menuOption.hide }
  } else if (menuOption.type === 'router') {
    const { customRenderer } = resolveRouterMenuOption(menuOption)
    return {
      type: 'render',
      hide: menuOption.hide,
      render: customRenderer,
    }
  } else {
    return {
      icon: renderIcon(menuOption.icon),
      label: menuOption.label,
      description: menuOption.description,
      hide: menuOption.hide,
      disabled: menuOption.disabled,
      children: menuOption.children,
      props: {
        class: 'select-none',
      },
      click: menuOption.click,
      customRenderer: menuOption.customRenderer
    }
  }
}
const buildOuterlinkOptions = (
  options: {
    url: string, label: string, description?: string
  }[],
  key: string,
  icon?: Component
) => {
  return options.map((option, index) => {
    return {
      key: `${key}-${index}`,
      icon: renderIcon(icon ?? OpenInNewOutlined),
      label: option.label,
      props: {
        class: 'select-none',
      },
      click: () => {
        visitUrl(option.url)
      },
      description: option.description ?? option.url
    }
  })
}
const buildOuterlinkGroups = (
  groups: {
    title: string
    options: {
      url: string, label: string, description?: string
    }[],
    key: string,
    icon?: Component
  }[]
) => {
  const renderGroupTitle = (title: string, groupIndex: number) => {
    return () => h(
      'div',
      {
        class: 'select-none',
        style: {
          padding: groupIndex ? '0 0.8em' : '0.2em 0.8em 0',
        }
      },
      [
        h('p', { class: 'font-bold' }, title),
      ]
    )
  }

  return groups.map((group, groupIndex) => {
    return [
      {
        key: group.key + '_title',
        type: 'render',
        render: renderGroupTitle(group.title, groupIndex)
      },
      ...group.options.map((option, optionIndex) => {
        return {
          key: `${group.key}-${optionIndex}`,
          icon: renderIcon(group.icon ?? OpenInNewOutlined),
          label: option.label,
          props: {
            style: 'margin: 0 1em; user-select: none;'
          },
          click: () => {
            visitUrl(option.url)
          },
          description: option.description ?? option.url,
        }
      }),
    ]
  }).flat()
}
const resolveRouterMenuOption = (menuOption: RouterMenuOption) => {
  const routerUrl = `/${menuOption.routerKey}`
  const pageUrl = document.location.origin + document.location.pathname + `#/${menuOption.routerKey}?mode=overlay`
  const currentlyOnPage = router.currentRoute.value.path === routerUrl
  const buttonGroupTooltip = currentlyOnPage ? t('appheader.menu.tooltip.already_in_page', menuOption.label) : menuOption.description
  const redirectToPage = () => {
    router.push(routerUrl)
    hideMenuDropdowns()
  }
  const openSubWindow = () => {
    const width = menuOption.defaultNewWindowOption?.width ?? 800
    const height = menuOption.defaultNewWindowOption?.height ?? 600
    const top = menuOption.defaultNewWindowOption?.top ?? 100
    const left = menuOption.defaultNewWindowOption?.left ?? 100
    if (window.electronAPI?.createNewWindow) {
      window.electronAPI.createNewWindow(
        menuOption.routerKey,
        pageUrl,
        width,
        height,
        menuOption.label
      )
    } else {
      window.open(
        pageUrl,
        menuOption.label,
        `height=${height}, width=${width}, top=${top}, left=${left}`
      )
    }
    hideMenuDropdowns()
  }
  const customRenderer = () => {
    return h(
      NTooltip,
      {
        keepAliveOnHover: false,
        placement: 'right',
        style: {
          width: 'max-content',
          display: isMobile.value ? 'none' : 'inherit',
        }
      },
      {
        trigger: () => h(
          'div',
          {
            class: 'w-full flex items-center gap-0.5',
            style: `
              padding: 0 4px;
            `,
          },
          [
            h(
              NButton,
              {
                quaternary: true,
                size: 'small',
                disabled: currentlyOnPage || menuOption.disabled,
                class: 'appheader-menu-button select-none',
                style: menuOption.allowNewWindow ? 'flex: 1;' : 'width: 100%;',
                onClick: redirectToPage,
              },
              {
                default: () => h(
                  'div',
                  { class: 'button-content' },
                  [
                    h(
                      'div',
                      { class: 'button-icon' },
                      [
                        h(NIcon, { size: 14 }, {
                          default: () => h(menuOption.icon)
                        })
                      ]
                    ),
                    menuOption.label
                  ]
                )
              }
            ),
            menuOption.allowNewWindow ? h(
              NButton,
              {
                quaternary: true,
                type: 'primary',
                size: 'small',
                disabled: currentlyOnPage || menuOption.disabled,
                class: 'n-square-button',
                title: t('appheader.menu.tooltip.open_in_new_window', menuOption.label),
                onClick: openSubWindow,
              },
              {
                default: () => h(NIcon, { size: 14 }, {
                  default: () => h(OpenInNewOutlined)
                })
              }
            ) : undefined,
          ].filter(item => !!item)
        ),
        default: () => h('span', buttonGroupTooltip)
      }
    )
  }
  return {
    currentlyOnPage,
    buttonGroupTooltip,
    redirectToPage,
    openSubWindow,
    customRenderer,
  }
}

// const showFestivalEgg = computed(() => {
//   const now = new Date()
//   const date = now.getDate()
//   return (now.getMonth() === 11) && ((date === 24 && now.getHours() >= 18) || date === 25)
// })
const isFoolsDay = computed(() => {
  const now = new Date()
  return now.getMonth() === 3 && now.getDate() === 1
})

const canRouteBack = computed(() => {
  return router.currentRoute.value.path !== '/'
})
const handleRouteBack = () => {
  router.push('/')
}

const handleDesktopMenuOptionSelect = (key: string, option: any) => {
  if (option?.click) {
    option.click()
  } else {
    console.log('[开发提示] 未分配点击事件', key, option)
  }
}
const defaultClickEvent = () => {}
const hideMenuDropdowns = () => {
  menuDropdownVisiGroup.value = menuDropdownVisiGroup.value.map(() => false)
}

const openModal = (click?: (() => void)) => {
  // close menus first
  showMenus.value = false
  // show modal by inject
  click?.()
}

const handleCheckUpdates = async () => {
  if (window.electronAPI?.clientVersion) {
    displayCheckUpdatesModal()
  } else if (window.androidAPI?.checkUpdate) {
    window.androidAPI.checkUpdate()
  } else {
    try {
      const checkUpdateResponse = await checkAppUpdates()
      if (checkUpdateResponse.success) {
        const versionContent = checkUpdateResponse.data!
        const currentVersion = AppStatus.Version
        if (currentVersion !== versionContent.hqhelper) {
          if (await confirm(t('update.message.ask_update_new_webversion', { v: versionContent.hqhelper }))) {
            const cacheKeys = await caches.keys()
            for (const name of cacheKeys) {
              await caches.delete(name)
            }
            location.reload()    
          }
        } else {
          NAIVE_UI_MESSAGE.success(t('update.message.already_latest'))
        }
      } else {
        NAIVE_UI_MESSAGE.error(checkUpdateResponse.message)
      }
    } catch (err) {
      NAIVE_UI_MESSAGE.error(t('update.message.check_update_failed'))
      NAIVE_UI_MESSAGE.error(String(err))
    }
  }
}

const isHomePage = computed(() => router.currentRoute.value.path === '/')
const currentHomePage = computed(() => {
  if (!isHomePage.value) return ''
  return store.userConfig.default_homepage || 'hqwb'
})
const handleSwitchHomePage = (target: 'hqwb' | 'workflow') => {
  store.userConfig.default_homepage = target
  store.updateUserConfig()
  if (!isHomePage.value) {
    router.push('/')
  }
}
</script>

<template>
  <div class="app-header">
    <div class="router-back-container" v-if="useDesktopUi">
      <n-popover trigger="hover" :keep-alive-on-hover="false" style="max-width: 300px;">
        <template #trigger>
          <n-button text style="font-size: 35px" :disabled="!canRouteBack" @click="handleRouteBack">
            <n-icon>
              <ArrowCircleLeftOutlined />
            </n-icon>
          </n-button>
        </template>
        <div class="flex flex-col">
          <p>{{ t('appheader.tooltip.back_to_index') }}</p>
          <p v-if="!canRouteBack">{{ t('appheader.tooltip.already_in_index') }}</p>
        </div>
      </n-popover>
    </div>
    <div class="header-content">
      <div class="app-info">
        <!-- 移动端二级页面：左侧直接提供返回键与当前页面名称 -->
        <template v-if="!useDesktopUi && canRouteBack">
          <n-button
            quaternary
            circle
            class="mobile-header-icon-btn shrink-0"
            :aria-label="t('appheader.tooltip.back_to_index')"
            @click="handleRouteBack"
          >
            <template #icon>
              <n-icon :size="20"><ArrowBackOutlined /></n-icon>
            </template>
          </n-button>
          <span class="mobile-route-title truncate">{{ mobileRouteTitle }}</span>
        </template>
        <!-- 桌面端或移动端首页：品牌 Logo + 名称 + 版本号 -->
        <template v-else>
          <HqLogo :size="isMobile ? 22 : 15" :nq="isFoolsDay" class="shrink-0" />
          <p class="app-name shrink-0">{{ isFoolsDay ? 'NqHelper' : 'HqHelper' }}</p>

          <n-popover :trigger="isMobile ? 'click' : 'hover'" :keep-alive-on-hover="isMobile" style="max-width: 260px;">
            <template #trigger>
              <button
                v-if="!useDesktopUi"
                type="button"
                class="mobile-version-pill"
              >
                {{ AppStatus.BetaVersion ? `Beta${AppStatus.BetaVersion}` : AppStatus.Version }}
              </button>
              <p v-else>{{ AppStatus.BetaVersion ? ` Beta${AppStatus.BetaVersion}` : AppStatus.Version }}</p>
            </template>
            <div class="flex flex-col">
              <p v-for="(tt, ttIndex) in versionTooltip" :key="`version-tooltip-${ttIndex}`">{{ tt }}</p>
            </div>
          </n-popover>
        </template>

        <!-- 桌面端 ET 时钟（带悬停提示） -->
        <template v-if="useDesktopUi">
          <n-divider vertical></n-divider>

          <n-popover trigger="hover" :keep-alive-on-hover="false">
            <template #trigger>
              <p class="cursor-pointer" @click="showEtToolModal = true">
                <span v-if="isChina"><i class="xiv eorzea-time-chs"></i></span>
                <span v-else><i class="xiv eorzea-time"></i></span>
                <span class="time-text">{{ currentET.gameTime }}</span>
              </p>
            </template>
            <div class="flex flex-col items-center justify-center">
              <p class="text-center">{{ t('game.eorzea_time') }}</p>
            </div>
          </n-popover>
        </template>

        <!-- 移动端右侧操作组：ET 胶囊按钮 + 通知中心铃铛 + 抽屉菜单 -->
        <div class="tail-contents" v-if="!useDesktopUi">
          <n-button
            quaternary
            size="small"
            class="mobile-et-btn"
            @click="showEtToolModal = true"
          >
            <span v-if="isChina"><i class="xiv eorzea-time-chs"></i></span>
            <span v-else><i class="xiv eorzea-time"></i></span>
            <span class="ml-1 font-medium">{{ currentET.gameTime }}</span>
          </n-button>
          <n-button
            quaternary
            circle
            class="mobile-header-icon-btn"
            :aria-label="t('announcement.title.notification_center')"
            @click="handleOpenMobileNotices"
          >
            <template #icon>
              <n-badge dot :show="unreadCount > 0" :offset="[-1, 1]">
                <n-icon :size="20"><NotificationsOutlined /></n-icon>
              </n-badge>
            </template>
          </n-button>
          <n-button
            secondary
            class="mobile-header-icon-btn menu-button"
            aria-label="Menu"
            @click="showMenus = !showMenus"
          >
            <template #icon>
              <n-icon :size="20"><menu-filled /></n-icon>
            </template>
          </n-button>
        </div>
      </div>
      <n-divider v-if="useDesktopUi" style="margin: -1px 0 3px;" />
      <div class="app-menu" v-if="useDesktopUi">
        <div class="homepage-switcher">
          <div
            :class="['homepage-switcher-item', { active: currentHomePage === 'workflow' }]"
            @click="handleSwitchHomePage('workflow')"
          >
            <n-icon :component="CalculateOutlined" />
            <span>{{ t('common.appfunc.workflow_calc') }}</span>
          </div>
          <div
            :class="['homepage-switcher-item', { active: currentHomePage === 'hqwb' }]"
            @click="handleSwitchHomePage('hqwb')"
          >
            <n-icon :component="DashboardOutlined" />
            <span>{{ t('common.appfunc.hqwb') }}</span>
          </div>
        </div>
        <n-dropdown
          size="small"
          placement="bottom-start"
          v-for="(item, itemIndex) in desktopMenuData"
          :key="'desktop-menu-' + itemIndex"
          v-model:show="menuDropdownVisiGroup[itemIndex]"
          :options="item.options?.filter(o => !o.hide)"
          :render-option="optionsRenderer"
          :trigger="item.options?.length ? 'hover' : 'manual'"
          @select="handleDesktopMenuOptionSelect"
        >
          <n-button
            size="tiny" tertiary
            v-show="!item?.hide"
            :disabled="item.disabled"
            class="select-none"
            @click="item.click ?? defaultClickEvent"
          >
            <template #icon>
              <n-icon><component :is="item.icon" /></n-icon>
            </template>
            {{ item.label }}
          </n-button>
        </n-dropdown>
      </div>
    </div>

    <!-- 移动端全高分级导航抽屉 -->
    <n-drawer
      v-model:show="showMenus"
      placement="right"
      :width="mobileDrawerWidth"
      :trap-focus="false"
      :auto-focus="false"
    >
      <n-drawer-content
        closable
        :title="isFoolsDay ? 'NqHelper' : 'HqHelper'"
        :body-content-style="{ padding: '12px 14px calc(16px + var(--safe-bottom))' }"
      >
        <div class="drawer">
          <!-- 账号信息 + 快捷主题切换 -->
          <div class="flex items-center gap-2">
            <div class="flex-1 min-w-0">
              <AccountView />
            </div>
            <n-button
              secondary
              class="shrink-0"
              style="width: 50px; height: 50px;"
              :aria-label="t('common.appfunc.switch_theme')"
              @click="switchTheme"
            >
              <template #icon>
                <n-icon :size="20">
                  <DarkModeTwotone v-if="theme === 'light'" />
                  <LightModeTwotone v-else />
                </n-icon>
              </template>
            </n-button>
          </div>

          <n-divider style="margin: 12px 0 10px;" />

          <div class="drawer-main">
            <!-- 核心主页 2 列快捷切换 -->
            <div class="grid grid-cols-2 gap-2 mb-2">
              <n-button
                :type="currentHomePage === 'workflow' ? 'primary' : 'default'"
                :secondary="currentHomePage === 'workflow'"
                class="mobile-drawer-home-btn"
                @click="openModal(() => handleSwitchHomePage('workflow'))"
              >
                <template #icon>
                  <n-icon><CalculateOutlined /></n-icon>
                </template>
                <span class="truncate">{{ t('common.appfunc.workflow_calc') }}</span>
              </n-button>
              <n-button
                :type="currentHomePage === 'hqwb' ? 'primary' : 'default'"
                :secondary="currentHomePage === 'hqwb'"
                class="mobile-drawer-home-btn"
                @click="openModal(() => handleSwitchHomePage('hqwb'))"
              >
                <template #icon>
                  <n-icon><DashboardOutlined /></n-icon>
                </template>
                <span class="truncate">{{ t('common.appfunc.hqwb') }}</span>
              </n-button>
            </div>

            <!-- 分组功能列表 -->
            <div
              v-for="group in mobileMenuGroups"
              :key="group.key"
              class="mobile-drawer-group"
            >
              <div class="mobile-drawer-group-title">{{ group.title }}</div>
              <div class="flex flex-col gap-1">
                <n-button
                  v-for="item in group.items"
                  :key="item.key"
                  :quaternary="!item.active"
                  :secondary="item.active"
                  :type="item.active ? 'primary' : 'default'"
                  :disabled="item.disabled"
                  class="mobile-drawer-row"
                  @click="openModal(item.click)"
                >
                  <template #icon>
                    <n-icon :size="18"><component :is="item.icon" /></n-icon>
                  </template>
                  <span class="truncate">{{ item.label }}</span>
                </n-button>
              </div>
            </div>

            <!-- 中文参考资料折叠组 -->
            <div v-if="mobileRefLinks.length" class="mobile-drawer-group">
              <n-collapse>
                <n-collapse-item title="参考资料 / 推荐工具" name="refs">
                  <div class="flex flex-col gap-1">
                    <n-button
                      v-for="(refItem, rIdx) in mobileRefLinks"
                      :key="rIdx"
                      quaternary
                      class="mobile-drawer-row"
                      @click="openModal(() => visitUrl(refItem.url))"
                    >
                      <template #icon>
                        <n-icon :size="16"><OpenInNewOutlined /></n-icon>
                      </template>
                      <span class="truncate text-app-xs">{{ refItem.label }}</span>
                    </n-button>
                  </div>
                </n-collapse-item>
              </n-collapse>
            </div>

            <!-- 底部版本信息 -->
            <div class="mt-auto pt-3 text-center text-app-2xs text-sub select-none">
              v{{ AppStatus.Version }}{{ AppStatus.BetaVersion ? ` Beta${AppStatus.BetaVersion}` : '' }} · Patch {{ AppStatus.SupportedGameVersion.CN }}
            </div>
          </div>
        </div>
      </n-drawer-content>
    </n-drawer>

    <!-- 移动端通知中心底部抽屉 -->
    <n-drawer
      v-if="!useDesktopUi"
      v-model:show="showMobileNotices"
      placement="bottom"
      height="72dvh"
      :auto-focus="false"
    >
      <n-drawer-content
        closable
        :body-content-style="{ padding: '12px 14px calc(16px + var(--safe-bottom))' }"
      >
        <template #header>
          <div class="flex items-center justify-between w-full pr-2">
            <div class="flex items-center gap-1.5 font-bold text-app-base">
              <n-icon :size="18"><NotificationsOutlined /></n-icon>
              <span>{{ t('announcement.title.notification_center') }}</span>
            </div>
            <n-button
              v-if="isLoggedIn"
              quaternary
              circle
              size="small"
              :loading="isRefreshingNotices"
              :title="t('common.refresh')"
              @click="handleRefreshMobileNotices"
            >
              <template #icon>
                <n-icon :size="18"><RefreshOutlined /></n-icon>
              </template>
            </n-button>
          </div>
        </template>

        <div v-if="activeAnnouncements.length" class="flex flex-col gap-2">
          <template v-for="(item, index) in activeAnnouncements" :key="'m-anno-' + item.id">
            <n-divider v-if="index > 0" style="margin: 4px 0;" />
            <div class="px-2 py-1.5 rounded">
              <div class="flex items-start gap-2 leading-snug">
                <n-icon :size="22" class="shrink-0" :class="getAnnouncementTypeClass(item.type)">
                  <component :is="getAnnouncementIcon(item.type)" />
                </n-icon>
                <div class="flex flex-col min-w-0 flex-1">
                  <span class="font-semibold text-app-base text-text wrap-break-word">{{ item.title }}</span>
                  <span v-if="item.notifyTime" class="text-app-2xs text-sub select-none">
                    {{ formatNotifyTime(item.notifyTime) }}
                  </span>
                </div>
              </div>
              <div class="mt-1.5 ml-7 text-app-xs text-sub leading-relaxed space-y-1">
                <p v-for="(line, idx) in item.content" :key="idx" class="m-0 wrap-break-word">
                  <br v-if="!line.trim()"><template v-else>{{ line }}</template>
                </p>
              </div>
              <div v-if="item.actions?.length || item.deletable" class="flex items-center flex-wrap gap-2 mt-2 ml-7">
                <n-button
                  v-for="(act, actIdx) in item.actions"
                  :key="actIdx"
                  secondary
                  type="info"
                  size="small"
                  @click="act.onClick"
                >
                  {{ act.label }}
                </n-button>
                <n-button
                  v-if="item.deletable"
                  secondary
                  type="error"
                  size="small"
                  @click="handleDeleteMessage(item.id)"
                >
                  {{ t('common.delete') }}
                </n-button>
              </div>
            </div>
          </template>
        </div>
        <n-empty
          v-else
          size="medium"
          :description="t('announcement.message.no_announcements')"
          class="py-10"
        />
      </n-drawer-content>
    </n-drawer>

    <ModalInventory v-if="mountedInventoryModal" v-model:show="showInventoryModal" />
    <ModalAboutApp v-if="mountedAboutAppModal" v-model:show="showAboutAppModal" />
    <ModalContactUs v-if="mountedContactModal" v-model:show="showContactModal" />
    <ModalChangeLogs v-if="mountedChangeLogsModal" v-model:show="showChangeLogsModal" />
    <ModalDonate v-if="mountedDonateModal" v-model:show="showDonateModal" />
    <ModalEtTool v-if="mountedEtToolModal" v-model:show="showEtToolModal" />
  </div>
</template>

<style scoped>
/* Electron only */
.env-electron .app-header {
  z-index: 1;
  position: relative;
  .app-info {
    width: fit-content;
  }
  button, .app-info, .app-menu {
    -webkit-app-region: no-drag;
  }
}

/* All */
.app-header {
  height: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  user-select: none;

  .router-back-container {
    height: 100%;
    display: flex;
    align-items: center;
  }

  .header-content {
    min-width: 0;
  }

  .header-content .app-info {
    display: flex;
    align-items: center;
    font-size: 15px;
    line-height: 1;
    margin: 5px 0;
    min-width: 0;

    .app-name {
      margin: 0 4px 0 4px;
      font-weight: 600;
    }
    .time-text {
      margin-left: 5px;
      font-weight: 400;
    }
    .tail-contents {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
  }
}

.mobile-route-title {
  font-size: var(--app-font-size-lg);
  font-weight: 700;
  color: var(--app-color-text);
  margin-left: 2px;
  min-width: 0;
}

.mobile-version-pill {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--app-color-text-sub);
  font-size: var(--app-font-size-xs);
  cursor: pointer;
}

.mobile-et-btn {
  min-height: 36px;
  padding: 0 8px;
  font-size: var(--app-font-size-sm);
}

.mobile-header-icon-btn {
  width: 38px;
  height: 38px;
  min-width: 38px;
  padding: 0;
}

.drawer {
  display: flex;
  flex-direction: column;
  height: 100%;

  .drawer-main {
    flex: 1;
    display: flex;
    flex-flow: column;
    justify-content: start;
    gap: 10px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
}

.mobile-drawer-home-btn {
  min-height: 42px;
  padding: 0 8px;
}

.mobile-drawer-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mobile-drawer-group-title {
  font-size: var(--app-font-size-xs);
  font-weight: 600;
  color: var(--app-color-text-sub);
  padding: 2px 8px;
  user-select: none;
}

.mobile-drawer-row {
  justify-content: flex-start;
  min-height: 42px;
  padding: 0 10px;
}

/* Desktop */
@media screen and (min-width: 768px) {
  .app-header .header-content {
    .app-info, .app-menu {
      line-height: 1;
    }
  }
  .app-menu {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .homepage-switcher {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 2px;
    background-color: var(--app-color-background-hover);
    border-radius: 4px;
    box-sizing: border-box;
    user-select: none;

    .homepage-switcher-item {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 18px;
      padding: 0 8px;
      font-size: var(--app-font-size-2xs);
      color: var(--app-color-text-sub);
      border-radius: 3px;
      cursor: pointer;
      transition: all 0.2s ease;
      white-space: nowrap;
      line-height: 1;

      &:hover {
        color: var(--app-color-text);
      }

      &.active {
        background-color: var(--app-color-background);
        color: var(--app-color-primary);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);

        span {
          font-weight: bold;
        }
      }
    }
  }
}

/* 窄桌面/平板视口（768px–980px）收紧桌面导航间距，防止与右侧 AppTopActions 重叠 */
@media screen and (min-width: 768px) and (max-width: 980px) {
  .app-menu {
    gap: 4px;
  }
  .homepage-switcher .homepage-switcher-item {
    padding: 0 5px;
  }
}

/* Mobile（基于 app-mobile 类与 767px 断点双重兜底，兼容横屏手机） */
.app-mobile .header-content,
.app-mobile .app-info {
  width: 100%;
  height: 100%;
}
.app-mobile .app-header .header-content .app-info {
  margin: 0;
}
@media screen and (max-width: 767px) {
  .app-header .header-content .app-info {
    height: 100%;
    margin: 0;
  }
  .header-content, .app-info {
    width: 100%;
  }
}
</style>