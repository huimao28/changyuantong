import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  BookOpen,
  Compass,
  Globe,
  GraduationCap,
  HelpCircle,
  Library,
  Search,
  UserCog,
} from 'lucide-react-native'
import type { ServiceApp } from './apps'

export const LIBRARY_LOGIN_KEY = 'hgt.library.login.v1'

/** 常德学院超星图书馆门户（wfwfid = 204428） */
export const LIBRARY_PORTAL_URL = 'https://cdxylib2.mh.chaoxing.com'

export const LIBRARY_LOGIN_URL = 'https://passport2.chaoxing.com/login?fid=204428&refer=https%3A%2F%2Fcdxylib2.mh.chaoxing.com'

export const LIBRARY_LIBSP_BRIDGE_URL = LIBRARY_PORTAL_URL

export const LIBRARY_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'

export const LIBRARY_APPS: ServiceApp[] = [
  {
    id: 'library-home',
    name: '常院图书馆',
    desc: '馆藏门户 · 数字资源导航',
    url: LIBRARY_PORTAL_URL,
    icon: Library,
    color: '#2F5D50',
    bg: '#E3ECE6',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-bind',
    name: '超星账号',
    desc: '超星账号与常德学院单位绑定',
    url: 'https://i.chaoxing.com/base',
    icon: UserCog,
    color: '#4f46e5',
    bg: '#eef2ff',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-course',
    name: '超星课程网',
    desc: '常德学院网络教学与课程超市',
    url: 'https://cdxywljxpt.mh.chaoxing.com/',
    icon: BookOpen,
    color: '#0d9488',
    bg: '#ccfbf1',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-guide',
    name: '读者手册',
    desc: '开馆时间 · 一卡通入馆 · 借阅规则',
    url: 'https://www.changdecollege.cn/info/1011/10021.htm',
    icon: HelpCircle,
    color: '#64748b',
    bg: '#f1f5f9',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-discover',
    name: '超星发现',
    desc: '中外文期刊与图书统一检索',
    url: 'https://ss.zhizhen.com/',
    icon: Search,
    color: '#0284c7',
    bg: '#e0f2fe',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-duxiu',
    name: '读秀学术搜索',
    desc: '中文图书与文献传递',
    url: 'https://www.duxiu.com/',
    icon: Compass,
    color: '#ea580c',
    bg: '#ffedd5',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-wanfang',
    name: '万方数据',
    desc: '期刊论文与万方医学网',
    url: 'https://www.wanfangdata.com.cn/',
    icon: Globe,
    color: '#2563eb',
    bg: '#dbeafe',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
  {
    id: 'library-cqvip-kaoyan',
    name: '维普考研',
    desc: '考研与学科学习资源',
    url: 'https://xuexi.cqvip.com/',
    icon: GraduationCap,
    color: '#059669',
    bg: '#d1fae5',
    category: '图书馆',
    requiresLogin: false,
    source: 'mobile',
  },
]

export async function readLibraryLogin(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(LIBRARY_LOGIN_KEY)) === '1'
  } catch {
    return false
  }
}

export async function saveLibraryLogin(logged: boolean): Promise<void> {
  try {
    if (logged) await AsyncStorage.setItem(LIBRARY_LOGIN_KEY, '1')
    else await AsyncStorage.removeItem(LIBRARY_LOGIN_KEY)
  } catch {
    /* 登录态写入失败不影响当前会话 */
  }
}
