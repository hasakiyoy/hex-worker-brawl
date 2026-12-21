# 云端联机 · 本地验收

在仓库根目录使用 Node.js 22.13+ 或 24 LTS。前端仍可单独构建。运行整套服务时还需要安装 server 子目录中锁定的 ws 依赖。

```sh
npm ci
npm ci --prefix server
npm run build
npm run cloud
```

用两个独立浏览器打开 http://127.0.0.1:3000/ 。一个创建房间，另一个输入房号参战。好友房等人不限时。等好友入座，房主点「开始对局」，大家再各自选角并点「确认选择」。选角限时 120 秒，全员确认或超时进入 3 秒开场。组队局补齐对应人数，自由乱斗的好友房至少补到两人，单人 AI 乱斗沿用所选总人数。选角开始后新加入的玩家进入观战席。教学仍在本地运行。

## 数据边界

- Node 服务只提供构建后的页面、资源、/health 和同源 /ws。单独运行 Vite 或静态托管保留原来的 PeerJS 路径，测试云端请使用 Node 提供的页面。没有改线上配置。
- 共享 src/game 和 src/data。每个房间独立保存游戏对象、AI 定时器、私有海克斯候选与聊天限流。服务端按连接绑定席位，核对对局、操作者、托管代次、出牌回合及目标，由规则引擎核对手牌与费用。客户端只提交意图。
- 活着的参战者只收到自己手牌的明细，旁观和淘汰视角只见数量。选中的海克斯、打出的牌和弃掉的牌属于公开事件。小队继续使用每个接收者单独加密的副本，按实际阵营路由，旁观者不接收。
- 原标签页的 sessionStorage 保存随机席位凭据。刷新或掉线后自动尝试恢复，服务端发现连接关闭后保留 5 秒，超时由 AI 代打，回来后可点「收回托管」。主动退出会注销凭据。服务器每 15 秒探活，网络黑洞的检测时间另计。大厅掉线超过 5 秒释放席位。空房最多保留约 10 分钟。服务进程重启后战报保留，进行中的房间不能续打。
- 默认端口 3000，可用 HEX_PORT 指定。只监听 127.0.0.1。为未来反向代理预留 HEX_ORIGIN，可设为完整 HTTPS 来源，代理须保留 Host、Origin 和 WebSocket 升级头。当前是单进程内存房间，最多 16 个房间和每房 24 条席位或观战记录。未接入生产登录或跨实例同步。

## 战报

在对局状态变化后，用 matches(id, updated, snapshot) 表保存最新公开快照和完整事件列表。默认数据库是启动目录下的 matches.sqlite，HEX_DB 可另行指定。保留旧版表结构。预览请使用独立空库。历史数据可能包含昵称，需要按私有数据保管。新快照不保存手牌内容、聊天、私有候选或重连密钥。游戏内历史记录沿用原本的浏览器本机存储。服务器战报可在服务器本地读取，不开放公共下载。

```sh
node server/reports.js
node server/reports.js "从上条命令复制的对局ID"
```

## 好友房弃补试行

在本机运行 `HEX_FRIEND_TRIAL=1 npm run cloud`。PowerShell 可先运行 `$env:HEX_FRIEND_TRIAL="1"`，再运行 `npm run cloud`。服务只对本地非生产配置下的好友房启用新规则，设置了 HEX_ORIGIN 的服务、随机匹配和普通 AI 沿用原弃补规则。静态开发服可用 `?friendTrial` 体验本机规则，联机验收使用 Node 服务。

服务端按座位验证手牌 UID、当前费用序号和托管代次，每次成功才递增。海克斯刷新按玩家、轮次和每格次数 slotRevision 校验，每格首次免费、第二次 1 金。确认时校验整组选项版本 revision。同步后的状态包含当前价格和候选，断线接回后仍按该状态继续。

## 自动验收

```sh
npm test
npx playwright install chromium firefox
npm run test:e2e -- --workers=2
npm run test:cloud
node server/feedback-browser.js
FULL_TIMEOUT=1 node server/feedback-browser.js
```

运行前先构建。云端测试会另起随机本机端口和临时 SQLite。协议测试检查无效操作、跨房间 AI、隐藏手牌及进程退出后读取。浏览器测试直接使用 Chromium 和 Firefox 操作生产构建，检查真实消息、观战、短断网、AI 接管、结算和再开。可用 CHROMIUM_PATH 指定已有 Chromium。部分 Linux 发行版不带 node:sqlite，服务可回退到 Python 3 的 sqlite3，HEX_PYTHON_DB=1 可强制测试这条路径。

[游戏运营后台 · 本机只读预览及数据边界](admin/README.md)

## 玩家档案

[账号测试、数据表、备份与回退](PROFILES.md)。本机测试预览使用独立入口和独立数据库，常规启动不启用测试登录。
