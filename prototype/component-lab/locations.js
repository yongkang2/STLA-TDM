// IDs refer to the zero-based frozen inventory. Suffixes distinguish instances
// of shared implementations. Only controls with a visual choice are included.
import baseline from './baseline.json'
import zh from '../../web/src/i18n/zh-CN.json'

const pages = {
  '试验登记': `151 link 试验名称 低温冷启动验证
152 link 试验日期 2026-12-18
153 clip 附件数量 3
155 more 登记操作
138 main
137 filter 有效性筛选 全部
132 sort 列标题 试验日期
133 menu
134 menu
135 menu
136 risk
147 prev 上一页
147b next 下一页
147c page 页码 2
149 link
150 main
144 text
140 close 关闭提醒`,
  '登记详情': `111 tabs 详情与附件 详情/附件·3/记录历史
109 text
110 risk
105 close 关闭抽屉
113 link 复制车架号 复制
114 tabs 有效性选择 待判定/有效/无效
115 main 保存判定 保存有效性`,
  '顶部与侧栏': `24 lang 切换语言 EN
15 rail 收起侧栏
15b rail 展开侧栏
63 plus 新建项目
21 gear 设置
16 nav 概览
69 nav 项目
67 nav 项目名称 EVA·热管理验证
20 nav 账户菜单 林远
18 menu
19 menu
64 menu
65 risk
22 rail 窄窗口导航
28 close 关闭导航
26 link`,
  '项目与编辑': `83 more 项目操作
81 menu
82 risk
73 main 新建项目 创建
73b main 编辑项目 保存
74 text 取消新建 取消
74b text 取消编辑 取消
75 close 关闭项目弹窗
79 page 项目图标 ◇
93 text
94 risk
96 danger 确认移入回收站 移入回收站
97 text 二次确认取消 取消
98 close 关闭回收弹窗`,
  '新建与修改登记': `131 main 新建登记保存 保存
131b main 编辑登记保存 保存
130 text
129 link
126 close 清除执行人
106 text
107 danger
105b close 关闭表单`,
  '项目文件': `221 main
214 text
216 plus 新建文件夹
217 pen 重命名文件夹
218 nav 文件夹树 标定数据
195 link 根目录 项目文件
199 more 折叠路径
197 menu 中间目录 试验文档
198 link 上级目录 电池包
200 link 当前目录 标定数据
211 sort 列标题 文件名
236 link 文件名 热管理数据.csv
238 more 文件操作
212 menu
213 menu
234 menu
235 menu
239 text 批量下载 下载
240 text 批量移动 移动
241 link
231 prev 上一页
231b next 下一页
231c page 页码 2
227 text 读取失败 重试
228 text 清单失败 重试`,
  '文件夹与移动': `203 main 确认移动 移动
204 text 取消移动 取消
205 close 关闭移动弹窗
207 nav 目标目录 电池试验
209 text
210 link
73c main 新建文件夹 创建
73d main 重命名文件夹 保存
74c text 取消文件夹操作 取消
75c close 关闭文件夹弹窗`,
  '附件与上传': `317 text
318 text
324 text
325 text
326 text 批量下载 下载所选项（3）
329 text 重新选择文件 重新选择
329b text 重新选择文件夹 重新选择
311 text
312 text
312b text 展开文件 展开文件
313 text 移动附件 移动
314 link
35 link 操作提示 知道了`,
  '概览与日历': `171 main
172 nav 项目卡片 EVA·热管理验证
169 link 动态条目 新增试验登记
170 link
170b link 展开动态 查看全部
163 text 日历年月 2026年12月
164 text
165 prev 上一个月
166 next 下一个月
167 page 选择月份 12月
167b page 选择年份 2026
159 page 日历日期 18
161 text`,
  '搜索': `246 close 清空输入
247 link 清空最近搜索 清除
248 menu 搜索建议 低温验证
254 link 清除结果 清除搜索结果
255 tabs 结果类型 全部/登记/文件
256 link 试验结果 低温冷启动验证
258 link 打开所属登记 打开登记
259 link 所属文件夹 热管理
250 prev 上一页
250b next 下一页
249 page 页码 2
252 text`,
  '设置与共享盘': `268 nav 共享盘
268b nav 通知
268c nav 使用提示
268d nav 这台电脑
268e nav 回收站
267 close 关闭设置
262 text
263 link 复制路径 复制
264 text
265 text
269 main
334 link 复制目录 复制
335 text
336 text 检查连接 重新检查
337 text
333 main 连接共享盘 连接`,
  '团队管理': `289 tabs 成员与申请 成员与设备/加入申请
283 nav 成员展开 林远
284 text 编辑成员 编辑
285 risk
286 filter 成员筛选 全部
291 search 搜索成员
293 close 清除搜索
295 risk
296 main
298 main 批准申请 批准
298b danger 拒绝申请 拒绝
298c main 编辑成员 保存
298d danger 移除成员 移除
298e danger 撤销绑定 撤销
299 text 取消决定 取消
300 close 关闭弹窗
307 link 更多选项 展开
308 risk
287 text`,
  '登录与加入': `51 lang 切换语言 EN
48 eye 显示密码
48b eye 隐藏密码
56 main 注册提交 注册
57 text 切换到登录 登录
56b main 登录提交 登录
57b text 切换到注册 注册
59 text
13 link 返回概览 概览
14 text
271 link 复制设备码 复制
273 main
274 main
275 text 重新检查 刷新状态
276 text
277 link 更改目录
279 main 确认创建 创建团队
280 text 取消创建 取消
281 close 关闭弹窗`,
  '回收与恢复': `86 text 恢复项目 恢复
89 text
177 link 展开备份 备份详情
183 text
181 main 确认使用 确定
182 text 取消使用 取消
188 text
186 main 确认恢复 恢复
187 text 取消恢复 取消
190 text
194 risk
192 danger 确认重置 重新开始
193 text 取消重置 取消
41 link 复制错误信息 复制
46 link 撤销提示 撤销`,
}

export const sites = Object.entries(pages).flatMap(([page, rows]) => rows.split('\n').map(row => {
  const [id, type, title, sample] = row.split(' ')
  const [file, line, , , key] = baseline[parseInt(id, 10)]
  const name = title || zh[key]
  if (!name) throw Error(row)
  return { id, page, type, name, label: sample || name, source: file + ':' + line }
}))
export const featured = '151 111 24 83 63 21 15 153 138 130 131'.split(' ')
