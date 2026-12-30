import './assets/main.css'
import i18n, { loadLocaleMessages, resolveInitialLocale } from './locales/i18n'
import { initGameData } from './assets/data/loader'

const bootstrap = async () => {
  const initialLocale = resolveInitialLocale()
  i18n.global.locale.value = initialLocale

  const loadingDataText = window.__loaderTexts?.loadingData
  window.__updateLoaderProgress?.(15, loadingDataText)

  // 并发加载核心游戏数据分片与当前界面语言包，完成后再导入路由与根组件
  await Promise.all([
    initGameData((loaded, total) => {
      const pct = 15 + Math.round((loaded / Math.max(1, total)) * 70)
      window.__updateLoaderProgress?.(pct, loadingDataText)
    }),
    loadLocaleMessages(initialLocale),
  ])

  window.__updateLoaderProgress?.(90)

  const [
    { default: App },
    { default: router },
    { configure },
  ] = await Promise.all([
    import('./App.vue'),
    import('./router'),
    import('vue-gtag'),
  ])

  const pinia = createPinia()
  const app = createApp(App)
  app.use(router)
  app.use(pinia)
  app.use(i18n)
  app.mount('#app')

  configure({
    tagId: 'G-HN6TTQZL20',
    pageTracker: {
      router,
    },
  })
}

bootstrap().catch((err) => {
  console.error('应用启动失败:', err)
  const msg = err instanceof Error ? (err.stack || err.message) : String(err)
  window.__loaderErrors = window.__loaderErrors || []
  window.__loaderErrors.push(msg)
  window.__showLoaderError?.()
})
