import { createAlova } from "alova"
import { useRequest } from "alova/client"
import adapterFetch from "alova/fetch"
import vueHook from "alova/vue"
import type {
  HqList,
  NbbResponse,
  ResdataRegisterAndLogin,
  ResdataGetList, ResdataSetList,
  ResdataUserInfoExt, ResdataUploadAvatar,
  SubmitFeedbackPayload, ResdataSubmitFeedback, ResdataFeedbackList,
  AppendFeedbackPayload, ResdataAppendFeedback,
} from '@/types/api/nbb-cloud'
import { deepCopy } from "@/tools"
import { md5 } from "../utils/md5"
import AppStatus from "@/constants/app"
import { useStore } from "@/store"
import { fixCloudConfig, type CloudConfigModel } from "@/types/config/cloud"
import { useServerNotice } from "./useServerNotice"

export const useNbbCloud = () => {
  const store = useStore()
  const { applyUserInfoExt } = useServerNotice()

  const alovaApi = createAlova({
    baseURL: 'https://cloud.nbb.ffxiv.cn',
    statesHook: vueHook,
    requestAdapter: adapterFetch(),
    beforeRequest(method) {
      // meta传入ignoreToken为true时，将不会添加token
      if (!method.meta?.ignoreToken) {
        method.config.headers.authorization = store.cloudConfig.nbb_account_token
      }
    },
    responded: (res) => {
      if (res.status >= 400) {
        const error = new Error(res.statusText);
        (error as any).status = res.status
        throw error
      }
      return res.json()
    }
  })
  const doNbbPost = async <T = any> (
    url: string,
    data: any,
    ignoreToken = false,
  ) : Promise<NbbResponse<T>> => {
    const { send } = useRequest(() => alovaApi.Post(url, data), {
      meta: { ignoreToken },
      immediate: false,
    })

    try {
      const response = await send()
      console.log(`[NBB.Cloud] Post to ${url} succeed.\n`, response)
      return response as NbbResponse<T>
    } catch (error: any) {
      const status = error?.error?.status ?? 'Unknown'
      console.error(`[NBB.Cloud] Post to ${url} occurred an error.\n`, error)
      return {
        errno: 1,
        errmsg: error.message ?? `Error ${status}`,
        data: error,
      }
    }
  }

  const sendVerify = async (email: string) => {
    const response = await doNbbPost('/user/pycode', {email})
    return response
  }
  const sendVerifyForResetPassword = async (email: string) => {
    const response = await doNbbPost('/user/pwdcode', {email})
    return response
  }

  /**
   * 注册
   * @param nickname 昵称
   * @param loginname 登录名
   * @param code 验证码
   * @param avatar 头像ID
   */
  const register = async (
    email: string,
    nickname: string,
    loginname: string,
    password: string,
    code: string,
    avatar?: number,
  ) => {
    const encryptedPassword = md5(password)
    const response = await doNbbPost<ResdataRegisterAndLogin>(
      '/user/reg',
      {
        email, nickname, loginname,
        password: encryptedPassword,
        code, avatar,
        channel: 'hqhelper',
      },
      true
    )
    return response
  }
  const login = async (
    name: string, password: string
  ) => {
    const encryptedPassword = md5(password)
    const response = await doNbbPost<ResdataRegisterAndLogin>(
      '/user/login',
      { name, password: encryptedPassword, },
      true
    )
    return response
  }
  const updateUserInfo = async () => {
    const response = await doNbbPost<ResdataRegisterAndLogin>('/user/usrinfo', {})
    return response
  }

  const resolveUserInfo = (
    data: ResdataRegisterAndLogin,
    oldConfig?: CloudConfigModel
  ) => {
    const newCloudConfig = fixCloudConfig(deepCopy(oldConfig))
    newCloudConfig.nbb_account_avatar = Number(data.avatar || '') || 0
    newCloudConfig.nbb_account_avatar_vip = data.vipAvatar || oldConfig?.nbb_account_avatar_vip || ''
    newCloudConfig.nbb_account_uid = data.uid
    newCloudConfig.nbb_account_title = data.title || ''
    newCloudConfig.nbb_account_nickname = data.nickname
    newCloudConfig.nbb_account_loginname = data.loginname
    newCloudConfig.nbb_account_email = data.email
    newCloudConfig.nbb_account_token = data.token
    newCloudConfig.nbb_account_country = data.country
    newCloudConfig.nbb_account_datacenter = data.datacenter
    newCloudConfig.nbb_account_world = data.world
    newCloudConfig.nbb_userinfo_last_update = Date.now()
    return newCloudConfig
  }

  const resetPassword = async (
    email: string, password: string, code: string
  ) => {
    const encryptedPassword = md5(password)
    const response = await doNbbPost(
      '/user/pwdchange',
      { email, password: encryptedPassword, code },
      true
    )
    return response
  }
  const resetNickNameAndTitle = async (
    nickname: string, title: string,
  ) => {
    const response = await doNbbPost(
      '/user/upnickname',
      { nickname, title }
    )
    return response
  }
  const resetAvatar = async (avatar: number) => {
    const response = await doNbbPost(
      '/user/upavatar',
      { avatar }
    )
    return response
  }

  const generateListTitle = () => {
    return `list-${AppStatus.Version}-${Date.now()}`
  }
  const resolveListTitle = (title: string) => {
    if (!title || typeof title !== 'string') {
      return {
        uploadVersion: '',
        uploadTime: 0,
      }
    }
    const parts = title.split('-')
    const uploadTime = parts.length >= 3 ? (Number(parts[parts.length - 1]) || 0) : 0
    const uploadVersion = parts.length >= 3 ? parts.slice(1, -1).join('-') : (parts[1] || '')
    return {
      uploadVersion,
      uploadTime,
    }
  }

  const getList = async (type: HqList) => {
    const response = await doNbbPost<ResdataGetList[]>(
      '/cloud/synclist',
      { type }
    )
    return response
  }
  const getListBatch = async (types: HqList[]) => {
    const response = await doNbbPost<Record<HqList, ResdataGetList>>(
      '/cloud/batchsynclist',
      {
        types: types.join(','),
        recordType: '<number,any>'
      }
    )
    return response
  }
  const addList = async (
    type: HqList, content: string
  ) => {
    if (AppStatus.IsBeta) {
      return {
        errno: 1,
        errmsg: 'Beta version cannot upload data',
        data: {} as any,
      }
    }
    const desc = generateListTitle()
    const response = await doNbbPost<ResdataSetList>(
      '/cloud/addlist',
      { type, desc, content }
    )
    return response
  }
  const editList = async (
    id: number, content: string
  ) => {
    if (AppStatus.IsBeta) {
      return {
        errno: 1,
        errmsg: 'Beta version cannot upload data',
        data: {} as any,
      }
    }
    const desc = generateListTitle()
    const response = await doNbbPost<ResdataSetList>(
      '/cloud/uplist',
      { id, desc, content }
    )
    return response
  }

  /**
   * 向 HqHelper 扩展接口发起 POST 请求
   */
  const doHqApiPost = async <T = any>(
    path: string,
    body: FormData | Record<string, any>,
  ) : Promise<NbbResponse<T>> => {
    const token = store.cloudConfig.nbb_account_token
    if (!token) {
      return {
        errno: 1,
        errmsg: 'No token',
        data: null as any,
      }
    }
    const isFormData = body instanceof FormData
    const headers: Record<string, string> = {
      'Authorization': token,
    }
    if (!isFormData) {
      headers['Content-Type'] = 'application/json'
    }
    try {
      const response = await fetch(`https://hqhelper.com/api/nbbcloud${path}`, {
        method: 'POST',
        headers,
        body: isFormData ? body : JSON.stringify(body),
      })
      const data = await response.json()
      return data as NbbResponse<T>
    } catch (error: any) {
      return {
        errno: 1,
        errmsg: error?.message || 'Network error',
        data: null as any,
      }
    }
  }

  /**
   * 获取用户扩展信息 (HqHelper 用户组、已审核自定义头像与系统通知)
   */
  const getUserInfoExt = async () : Promise<NbbResponse<ResdataUserInfoExt>> => {
    const lang = store.userConfig.language_ui || 'zh'
    const response = await doHqApiPost<ResdataUserInfoExt>('/usrinfo_ext', { lang })
    if (!response.errno && response.data) {
      applyUserInfoExt(response.data)
    }
    return response
  }

  /**
   * 上传自定义头像
   * @param file 图片文件
   */
  const uploadAvatar = async (file: File) : Promise<NbbResponse<ResdataUploadAvatar>> => {
    const formData = new FormData()
    formData.append('avatar', file)
    return doHqApiPost<ResdataUploadAvatar>('/avatar', formData)
  }

  /**
   * 提交用户反馈
   */
  const submitFeedback = async (
    payload: SubmitFeedbackPayload
  ) : Promise<NbbResponse<ResdataSubmitFeedback>> => {
    const formData = new FormData()
    formData.append('source', 'HqHelper')
    formData.append('type', payload.type)
    formData.append('title', payload.title)
    formData.append('content', payload.content)
    if (payload.contact) {
      formData.append('contact', payload.contact)
    }
    if (payload.images?.length) {
      payload.images.forEach(file => {
        formData.append('images', file)
      })
    }
    return doHqApiPost<ResdataSubmitFeedback>('/feedback', formData)
  }

  /**
   * 分页获取个人反馈记录列表
   */
  const getFeedbackList = async (
    page = 1,
    pageSize = 10,
  ) : Promise<NbbResponse<ResdataFeedbackList>> => {
    return doHqApiPost<ResdataFeedbackList>('/feedback/list', {
      page,
      pageSize,
      source: 'HqHelper',
    })
  }

  /**
   * 追加反馈回复
   */
  const appendFeedback = async (
    payload: AppendFeedbackPayload
  ) : Promise<NbbResponse<ResdataAppendFeedback>> => {
    return doHqApiPost<ResdataAppendFeedback>('/feedback/append', payload)
  }

  /**
   * 同步更新用户扩展信息到 store 中
   * @returns 是否发生配置更新
   */
  const updateUserInfoExt = async () => {
    if (!store.cloudConfig.nbb_account_token) return false
    const response = await getUserInfoExt()
    if (!response.errno && response.data) {
      const newCloudConfig = deepCopy(store.cloudConfig)
      newCloudConfig.nbb_account_user_group = (response.data.userGroup as any) || ''
      newCloudConfig.nbb_account_avatar_vip = response.data.userAvatar || ''
      if (
        newCloudConfig.nbb_account_user_group !== store.cloudConfig.nbb_account_user_group
        || newCloudConfig.nbb_account_avatar_vip !== store.cloudConfig.nbb_account_avatar_vip
      ) {
        store.setCloudConfig(newCloudConfig)
        return true
      }
    }
    return false
  }

  return {
    /** 向邮箱发送验证码 */
    sendVerify,
    /** 向邮箱发送验证码(用于修改密码) */
    sendVerifyForResetPassword,
    /**
     * 注册
     * @param nickname 昵称
     * @param loginname 登录名
     * @param code 验证码
     * @param avatar 头像ID
     */
    register,
    /** 登录 */
    login,
    /** 刷新用户信息 */
    updateUserInfo,
    /** 获取用户扩展信息 */
    getUserInfoExt,
    /** 上传自定义头像 */
    uploadAvatar,
    /** 提交用户反馈 */
    submitFeedback,
    /** 获取个人反馈记录列表 */
    getFeedbackList,
    /** 追加反馈回复 */
    appendFeedback,
    /** 刷新用户扩展信息 */
    updateUserInfoExt,
    /** 将登录、注册、刷新用户信息获取到的data转译为cloudConfig */
    resolveUserInfo,
    /** 修改密码 */
    resetPassword,
    /** 修改昵称与称号 */
    resetNickNameAndTitle,
    /** 修改头像 */
    resetAvatar,
    /** 获取队列内容 */
    getList,
    /** 批量获取队列内容 */
    getListBatch,
    /** 新增队列 */
    addList,
    /** 编辑队列 */
    editList,
    /** 解析队列标题 */
    resolveListTitle,
  }
}

