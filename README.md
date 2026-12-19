# 海克斯打工人大乱斗

[在线游戏](https://hasakiyoy.github.io/hex-worker-brawl/) · 四套基础牌组，共 412 张牌。支持 AI 对战、多人房间、观战、托管和本机复盘。

## 本地开发

使用 Node.js 22.12 或更高版本。克隆仓库后在项目根目录运行以下命令。

```sh
npm ci
npm run dev
```

打开终端显示的本地地址。项目使用原生 ES 模块，直接双击 HTML 时浏览器可能拦截模块请求。无需构建也可以运行 `python3 -m http.server 8080 --bind 127.0.0.1`，然后打开 [本地游戏](http://127.0.0.1:8080/)。

## 新手与开黑

- 「一键入职」直接开始三轮本地 AI 对战。按顺序体验出牌、同名合成和同回合「准点下班 → 去健身」。提示可折叠，交接和托管始终可用。短局结束比较剩余心态，退出恢复之前的大厅选择。
- 「好友开黑」使用原房间入口。房主选对战模式，每名玩家独立选择身份、牌组和职场安排。身份可以重复，职业天赋仍由角色决定。改选后重新准备。房主开局时统一抽取随机身份，下一局可重新选择。
- 职场默认自由抽牌，可选救火、协作或准点下班。流派提供四张起手及偶数轮的定向摸牌。三套场景是浏览器标签页偏好，不参与结算。
- 同房玩家应使用同一版本。旧版客户端没有准备按钮，无法在新版房间完成准备。原 PeerJS、ICE 配置和同源 BroadcastChannel 通道不变。

## 修改入口

| 需要改什么 | 文件 |
| --- | --- |
| 页面结构、弹窗与按钮 | `index.html` |
| 初始化、界面事件与消息分发 | `src/main.js` |
| 游戏、界面及房间的会话状态 | `src/session.js` |
| 职场、健身、娱乐、饮食牌组 | `src/data/office.js`、`fitness.js`、`leisure.js`、`food.js` |
| 主题规则、角色、海克斯与随机效果 | `src/data/decks.js`、`roles.js`、`augments.js`、`effects.js` |
| 伤害、出牌、升星、洗牌和回合 | `src/game/combat.js`、`actions.js`、`cards.js`、`hand.js`、`turns.js` |
| AI 与托管决策 | `src/game/bots.js` |
| 大厅、战场、图鉴、复盘与公屏 | `src/ui/` |
| 房间、消息、身份验证和重连 | `src/network/` |
| 身份、职场安排与连招 | `src/data/identities.js`、`src/data/day.js`、`src/game/day.js` |
| 教学短局与行动顺序 | `src/game/training.js`、`src/ui/flow.js` |
| 触摸操作与场景 | `src/ui/mobile.js`、`src/ui/scenes.js`、`assets/scenery.webp` |
| 音效 | `src/audio.js` |
| 页面样式和响应式布局 | `styles/`，按 HTML 中的引用顺序加载 |

### 新增主题卡

健身、娱乐和饮食牌组采用相同的行格式。下面的例子表示一张 2 费攻击牌，普通版造成 5 点伤害，升星后造成 8 点伤害，最后的 `true` 表示支持主题奖励。

```js
['🥊', '组合拳', 2, { dmg: [5, 8] }, true]
```

在相应牌组末尾追加，确保已有牌的序号不变。效果说明由 `src/data/decks.js` 生成。新增效果时同步检查 `src/game/combat.js` 的结算与 `tests/game.test.js` 的预期张数。职场牌保留原有命名 ID 和扩展规则。

## 验证与构建

| 命令 | 用途 |
| --- | --- |
| `npm test` | 逐张执行四套牌的普通版和升星版，并验证负面状态、弃换和洗牌 |
| `npx playwright install chromium` | 首次运行浏览器测试前安装 Chromium，也可用环境变量 `CHROMIUM_PATH` 指向已有浏览器 |
| `npm run test:e2e` | 自动启动本地服务，测试手机图鉴、AI、历史记录、同浏览器多标签联机与模拟重连 |
| `npm run build` | 生成带相对路径的生产文件到 `dist/` |
| `npm run preview` | 预览生产构建 |
| `npm run format` | 用 Prettier 统一排版 |

GitHub Pages 使用仓库根目录的静态入口。发布时一并保留 `index.html`、`src/`、`styles/`、`assets/` 和 `.nojekyll`。其他静态主机也可直接部署 `dist/` 的全部内容。

跨设备联网沿用从 unpkg 加载的 PeerJS 1.5.4。浏览器测试会阻止 CDN 请求，使用 BroadcastChannel 验证同源多页面通信。测试其他本地服务时可设置 `TEST_URL`，地址末尾保留斜杠。
