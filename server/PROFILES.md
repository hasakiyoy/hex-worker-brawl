# 打工人大乱斗 · V0.11 玩家档案本机验收

## 运行预览

请使用 Node.js 24 和两个独立浏览器。测试在同一台电脑进行。解压试玩包到可写文件夹，Windows 双击 `start.cmd`，其他系统在解压目录运行 `node server/profile-preview.js`。包内已包含构建产物和 ws 依赖，不用安装 npm 包。端口默认 3000，冲突时可以设置 HEX_PORT。

1. 终端输出 READY 和两条临时链接。Chrome 打开 TEST A，Firefox 或 Edge 打开 TEST B。请分别复制整条 http 链接，包括井号之后的部分。不要用同一个浏览器的两个普通标签页，它们共享 Cookie。
2. 点击大厅「我的档案 / My Profile」，查看自己的固定 ID，修改昵称。点「换头像」可以使用 6 款角色头像，或选择不超过 5 MB 的 PNG、JPG、WebP。图片在本机居中裁剪，仅传入 96×96 像素的 RGB 缩略图。头像显示于本人大厅和档案，不替换对战角色。昵称允许重复，最多 10 个 UTF-16 单元。切换语言不会改名。做完测试请退出登录，已在房间时先离开房间。
3. A 选择职场、救火流、1v1 并建房，B 输入房号加入，双方准备后开始。A 在自己回合亲手打「接下急单」再打「集中救火」，清掉至少 2 件待办。完成对局后，双方回大厅查看各自战绩，A 可佩戴「救火队长」。可以在完成连招后切换为 AI 托管来打完本局。托管代打的牌不会解锁称号。
4. 退出两个账号，在另一个浏览器打开 A 的链接，核对 ID、昵称、称号和战绩。关闭服务再从同一个文件夹重启，用终端中新生成的链接重登。旧链接和会话都失效，档案保留。
5. 不带井号的首页供游客试玩。游客称号和复盘继续保存在本机，旧数据不迁移。登录后本机复盘仅在本页内存中保留，档案内「历史战绩」每页显示 10 场，可继续加载，展开查看结束时间和对局 ID。只有服务器完成结算的参战席位记档，包括普通云端 AI 局。旁观、未完成对局、本地入职教学均不记入。掉线后原席位由 AI 接管，若对局正常结束胜负仍归开局账号。房间关闭或服务重启不会恢复未完成对局。

链接是本次进程有效的测试凭据，可反复登录对应档案。仅在可信本机使用，不要转发、截图或设置公网反向代理。退出登录注销当前会话，不作废本次运行的测试链接。会话 8 小时过期。预览仅监听 127.0.0.1。测试数据库默认在启动目录的 profile-preview.sqlite，另存可指定 HEX_PREVIEW_DB。请勿指向真实数据库。

## 从 Git 工程运行

在仓库根目录执行以下命令。浏览器测试需已安装 Playwright 的 Chromium 和 Firefox，可设 CHROMIUM_PATH 指向本机 Chromium。

```sh
npm ci
npm ci --prefix server
npm run build
npm run build:profiles
npm test
npm run test:e2e
npm run test:cloud
npm run test:profiles
npm run preview:profiles
```

正式构建 dist 和测试构建 dist-profile-test 相互独立。只有专用入口 profile-preview.js 校验测试标记后开启测试模式。生产环境或设置 HEX_ORIGIN、HEX_DB 时该入口拒绝启动。普通 server/app.js 不加载测试提供方，手工设置测试开关也无法开启登录。不要把测试构建、测试脚本或 SQLite 文件部署到公网。GitHub Pages 仅支持游客功能。

## 数据与接口

- 首次启动会创建缺失的表和索引。原 matches(id, updated, snapshot) 结构保留，不回填历史。players 以服务端 UUID 为主键，(provider, subject) 唯一，另存 nickname、avatar 和 worn。将来在可信服务端验证 Steam 票据后将 SteamID 作为十进制字符串交给 forVerifiedIdentity，不能把客户端提交的 SteamID 直接传入。Steam 和 TapTap 通过 server/providers.js 注入各自的服务端验票函数，以平台名和已验证的字符串 ID 区分，同名或同一串 ID 均不自动归并。两种正式适配器当前都关闭，没有注册、密码或邮箱。
- player_results 用 (player, match_id) 联合主键保存完成时间、模式、轮数、胜负和实际解锁的称号键。新增 role 和 duration_ms。PR #8 的旧库按列幂等升级，早期缺失数据为 NULL，不从昵称或旧快照推断归属。称号从全部结算记录取并集，超过十局仍保留。终局快照和各席位记录在同一事务写入。重复结算不更新既有玩家记录。房间广播不含账号 ID、登录凭据或私人战绩。
- POST /api/test-login 仅在本机测试模式验证随机链接。GET /api/me、PATCH /api/me、POST /api/logout 校验 HttpOnly 会话和同一登录生成的 X-Profile-Session，GET /api/me/matches?before=游标 按本人结算记录继续加载。修改一次只接受 nickname、avatar 或 worn 其中一项。没有按他人 ID 查询、客户端提交胜负或发放称号的接口。WS 接回还要匹配原房间凭据和原账号。会话只驻留内存。

## 统计口径

- 时间从服务端开局到首次结算，按现实经过的毫秒累加，包含断线托管和被淘汰后等待本局结束的时间。显示时取整到秒。重复刷新不会延长时间，相互重叠的不同对局按局分别累计。
- 按对局实际角色记录场次。胜率为胜场除以所有已结算场次，包含平局，未使用显示横线。没有角色或计时的旧记录只参与有依据的统计。隐藏称号、手牌和私人头像不会写入公开对局摘要。
- 本机预览默认使用临时测试链接，生产入口不会提供测试票据或测试登录。正式平台接入前，线上用户仍可使用原游客功能。

## 备份和回退

测试前先停服并保留上一版程序。对已有数据库，在工程根目录使用下面的命令，把源文件和目标文件换成实际路径。目标必须不存在。脚本通过 SQLite VACUUM INTO 建一致副本并运行 integrity_check，显示 OK 才可用作回退。备份含昵称及记录，请限制访问。全新空库可跳过首次备份。

```sh
node server/profile-backup.js profile-preview.sqlite before-profiles.sqlite
```

仅回退程序时，停服并切回 5f56d722672d36d27cd0bd7c1c410bced81d0d6f 的原程序、原构建及原数据库路径。旧程序只读写 matches，新表可保留。若还需还原数据，先停服并另外备份当前库，再将已校验的旧备份复制到一个全新文件名，使用 HEX_DB 指定它启动旧版。不要混用旧 WAL、SHM 文件或覆盖运行中的库。恢复到备份时点会丢失其后的新增战报及档案变更。原版可用 node server/reports.js 检查历史记录，再用 /health 和游客房验证服务。仅停用本机预览时直接关闭终端即可。
