import {
  createRouter,
  createWebHashHistory,
  isNavigationFailure,
  NavigationFailureType,
  type RouteRecordRaw,
} from 'vue-router'
import HomePage from '@/views/home/HomePage.vue'
import {
  notifyRouteLoadingStart,
  notifyRouteLoadingFinish,
  notifyRouteLoadingError,
} from '@/composables/useRouteLoading'

/* 
 * 增加路由页面时请注意：
    1. 路由页面中必须有 id="main-container" 的元素，否则AppHeader会无法拉出抽屉
 */

const routes : RouteRecordRaw[] = [
  { path: '/', component: HomePage },
  {
    path: '/hqwb',
    component: () => import('@/views/main/HqWorkbenchPage.vue'),
  },
  {
    path: '/workflow',
    component: () => import('@/views/workflow/WorkflowPage.vue'),
  },
  { 
    path: '/fthelper', 
    component: () => import('@/views/food-and-tinc/FoodAndTincPage.vue') 
  },
  { 
    path: '/cshelper', 
    component: () => import('@/views/collectable-submissions/CollectableSubmissionsPage.vue') 
  },
  { 
    path: '/fchelper', 
    component: () => import('@/views/fashion-clothes/FashionClothesPage.vue') 
  },
  { 
    path: '/gatherclock', 
    component: () => import('@/views/gatherclock/GatherClockPage.vue') 
  },
  { 
    path: '/share', 
    component: HomePage 
  },
  { 
    path: '/workflow_process', 
    component: () => import('@/views/workflow-process/WorkflowProcessPage.vue') 
  },
  { 
    path: '/download', 
    component: () => import('@/views/download/DownloadPage.vue') 
  },
  { 
    path: '/macromanage', 
    component: () => import('@/views/macro-manage/MacroManagePage.vue') 
  },
  { 
    path: '/patch/:ver', 
    component: () => import('@/views/patch-guide/PatchGuidePage.vue') 
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    meta: {
      keepAlive: false,
      showTabBar: false
    },
    component: () => import('@/views/error/ErrorPage404.vue')
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

let activeTargetPath: string | null = null

router.beforeEach((to, from) => {
  // 路径实际发生变化时才启动加载指示，避免仅改 query/hash 时闪烁
  if (to.path !== from.path) {
    activeTargetPath = to.path
    notifyRouteLoadingStart()
  } else if (activeTargetPath !== null) {
    // 加载目标路由中途切回当前路径时，主动结束先前的加载提示
    activeTargetPath = null
    notifyRouteLoadingFinish()
  }
})

router.afterEach((to, _from, failure) => {
  // 在当前页触发重复导航会取消加载中的异步路由且不经过 beforeEach，需先结束加载状态
  if (isNavigationFailure(failure, NavigationFailureType.duplicated)) {
    activeTargetPath = null
    notifyRouteLoadingFinish()
    return
  }
  // 被新导航取消的旧路由结束回调不应提前关闭新路由的加载状态
  if (isNavigationFailure(failure, NavigationFailureType.cancelled)) return
  if (activeTargetPath !== null && to.path !== activeTargetPath) return
  activeTargetPath = null
  notifyRouteLoadingFinish()
})

router.onError((_error, to) => {
  if (activeTargetPath !== null && to?.path && to.path !== activeTargetPath) return
  activeTargetPath = null
  notifyRouteLoadingError()
})

export default router