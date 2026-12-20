# 打工人大乱斗 · 只读运营后台

## 本机预览

使用带 node:sqlite 的 Node.js 24。解压预览包到独立可写目录，Windows 双击 start.cmd，macOS 或 Linux 在解压目录运行下面的命令。包里有构建好的前端和 ws，不需要安装依赖。请保留终端。

    node server/admin/preview.js

- GAME 是本机游戏地址。在两个独立浏览器中分别打开，第一位选择好友开黑、1v1、创建房间，第二位输入房号加入。双方准备，房主开局。
- ADMIN 是单独的本机管理员登录页。在第三个独立窗口（例如无痕窗口）打开，粘贴终端中 KEY 后的 64 位临时凭证。请勿把凭证或终端截图发给玩家。仅使用可信本机，不要将后台端口代理到公网。
- 实时房间每 2 秒刷新一次。观察等待、人数变化、对局中和已结算。可让一方开启托管，另一方正常交接。结束后复制结算页的对局 ID，到历史战报中点击记录或按完整 ID 查询。战报详情展示参战席位、剩余心态和已公开打出的牌。
- 退出后台会注销该会话。停止服务用 Ctrl+C。再次在同一目录启动，地址与密钥会重新生成，旧会话失效，历史战报仍在。进行中的房间不跨进程恢复。预览只写启动目录下的 .ops-preview/test.sqlite，不内置样例数据。设置了 HEX_DB、HEX_ORIGIN 或 NODE_ENV=production 时拒绝启动。

## 对接和边界

保留 jinx-admin.zip 中 public/admin.html 的导航、标题和刷新结构，以及 admin.css 的侧栏、色彩、卡片和小屏布局。原「房间与战报」拆成实时、历史两项。旧站点的账号、operators、catalog、news、inbox、activity 和 counters 等数据没有被读取、删除或迁移。旧后台的站点功能不随预览分发。此处不管理 Steam 或 TapTap 的发行状态，不接入 PR #8，也不按昵称归并玩家。

原 aliyun.mjs 只能从 /health 取总数，再选取最近 20 条快照。现在从同一联机进程取房间投影，真实在线参战人数排除离线席位、补位 AI 和观战者，在线托管仍计入本人。暂时无人和房间已关闭有区别。未取得受信任客户端版本和渠道，两项显示未知。公开 /health 仅保留 ok 和服务版本，不再返回房间、数据库记录计数。若有依赖计数的外部监控，需改用有权限的查询。

游戏继续写原 matches(id, updated, snapshot) 表，不新增表或列。新快照额外记录服务端开局时间 startedAt 和首次结算时间 endedAt，均为毫秒。原表 updated 只用于排序，不作为结算时间。时长为结束减开始，缺失时显示未知。旧战报不回填。未结算包含正在进行或中断的对局。阵营按实际模式解释，BOSS、团队、个人获胜和平局分别处理。快照异常或对局 ID 不一致时明确标记。前端只在云端结算展示同一个比赛 ID。教学和本地对战没有服务端记录。

管理员监听器单独绑定 127.0.0.1。只有登录页与登录样式可匿名访问。服务端校验管理凭证，签发独立的一小时随机 HttpOnly 会话，所有后台资源和数据接口都校验会话。凭证不放在 URL，也不使用房号、席位密钥、游戏账号、SteamID 或客户端提供的角色。不要在共享浏览器登录。管理员查询使用独立只读 SQLite 连接和限定字段，拒绝修改操作。没有原始快照、数据库文件、手牌、私聊、自由文本日志、账号 ID 或重连密钥下载接口。

- GET /admin/api/rooms　当前进程的房间
- GET /admin/api/matches?page=0　按更新时间倒序，每页 20 条
- GET /admin/api/match?id=...　精确匹配原始对局 ID
- POST /admin/login 及 /admin/logout 只用于建立与注销管理员会话

## 仓库开发和回退

在仓库根目录执行 npm ci 和 npm ci --prefix server，再执行 npm run build、npm run preview:ops。测试命令为 npm test、npm run test:e2e、npm run test:cloud 和 npm run test:ops。浏览器验证需 Playwright Chromium 和 Firefox，可设 CHROMIUM_PATH。单独的 npm run cloud 不开后台。仓库另有可选本机入口 node server/admin/run.js，可从 HEX_ADMIN_KEY_FILE 指向的私有文件读取独立随机管理凭证（32 个随机字节的小写十六进制表示，保存在仓库和网页目录之外）。该入口与游戏同进程启动，不能另外启动一份来观察别的进程。本轮不部署外网，不提供多管理员目录或跨服汇总。

回退只需停止预览。回退源码时可切回 35cc809 对应程序和前端，原战报结构兼容，无需回滚建表或删除旧库。测试库含昵称，请勿提交或分享。
