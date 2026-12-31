# 2027 元旦烟花倒计时

一个可直接部署的跨年倒计时特效网页。页面默认显示**距离下一个元旦零点的真实倒计时**；进入最后 10 秒后，数字改由烟花火花在夜空中逐个写出；零点按自定义词序绽放「2027」与祝福语，并在湖面实时倒影。

## 主要效果

- **真实倒计时**：画面中央展示 `天 : 时 : 分 : 秒`，等宽占位、数字跳动不抖动；自动跨年滚动到下一年。
- **烟花写数字**：最后 10 秒由粒子火花组成 `10 → 1`，每秒一记干净短 beep，倒计时阶段不叠炮声。
- **零点粒子祝福**：按自定义顺序逐条写出祝福词，每条配齐射烟花；海面按 12 条水平带实时翻转 bloom 光晕并加水波抖动。
- **可交互**：点击或拖动夜空任意位置即可手动发射烟花（从水面升空至点击处）；底部提供「10 秒预览」「零点预览」「写祝福」「音效」「放一发」「全屏」。
- **自定义祝福词 & 分享**：「写祝福」面板可增删、改字、上下调序（含默认的 `2027`，全部可改）；完整词序通过 `#w=` 编码进 URL，点「复制分享链接」发给别人即可原样复刻，兼容旧版 `#m=` 单句分享，并持久化到 `localStorage`。
- **实时在线人数**：零依赖 Node + SSE + 心跳，右上角显示「在线 N 人」（服务不可用时自动隐藏）。
- **访问统计后台**：`/admin` 展示总 PV / 总 UV / 今日 PV / 今日 UV / 当前在线与近 7 天明细；密钥在服务器首次启动时自动生成到 `data/admin_token`（也可通过 `ADMIN_TOKEN` 环境变量指定），统计持久化到 `data/stats.json` 且已加入 `.gitignore`，不会进入公开仓库。
- **移动端 / iPad 适配**：响应式时钟与控制栏、安全区适配，移动与桌面展示一致。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | React 19 + TypeScript + Vite 6 + Tailwind CSS 3 |
| 烟花引擎 | `public/newyear/fireworks.js`（纯 JavaScript + Canvas 2D，无依赖） |
| 音效 | Web Audio 合成报秒音 + `public/audio/*.mp3` 烟花音效 |
| 服务端 | `server.mjs`（零依赖 Node http，托管 `dist/` 与 `/api/online/*`） |

## 本地运行

需要 Node.js 18+（推荐 20 LTS）。

```bash
npm install
npm run dev        # 开发服务 http://127.0.0.1:5174
npm run build      # 构建到 dist/
npm start          # 生产服务 http://127.0.0.1:8788（含在线人数）
```

`server.mjs` 支持环境变量 `HOST`（默认 `127.0.0.1`）和 `PORT`（默认 `8788`）。

### 目录结构

```text
src/
  App.tsx                   # 页面编排：倒计时、零点序列、预览复位
  config.ts                 # 默认词序、最后倒数秒数、目标零点计算
  engine/fireworks.ts       # 底层 Canvas 引擎 adapter
  utils/sound.ts            # 每秒报秒短音与零点撞击音（Web Audio）
  hooks/useCountdown.ts     # 绝对时间戳倒计时
  hooks/useViewport.ts      # 移动端 / iPad / 横竖屏识别
  components/               # CountdownStage、ControlBar、OnlineCount 等
public/
  newyear/                  # 主烟花引擎、音频适配器、样式、MIT 协议、背景图
  audio/                    # 9 个烟花音效 mp3（Apache-2.0）
  fonts/                    # Oswald / Quicksand / Space Grotesk 字体
server.mjs                  # 静态托管 + SSE 在线人数 + PV/UV 统计与 /admin 后台
data/                       # 运行时生成：admin_token、stats.json（不入库）
```

## 部署

在线人数使用进程内存保存会话，**只能起 1 个 Node 实例**；多实例或负载均衡会导致人数不准。

**Docker Compose（推荐）**：宿主机无需安装 Node，数据卷 `./data` 持久化统计与后台密钥。

```bash
npm run build
docker compose up -d --build
```

容器仅监听 `127.0.0.1:8788`，由宿主机 Nginx 反代 HTTPS。也可不用容器，直接在宿主机运行：

```bash
npm run build
HOST=127.0.0.1 PORT=8788 node server.mjs
```

Nginx 反代示例（SSE 必须关闭缓冲，否则在线人数会延迟）：

```nginx
server {
    listen 443 ssl http2;
    server_name newyear.example.com;

    location /api/online/stream {
        proxy_pass http://127.0.0.1:8788;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
    }

    location / {
        proxy_pass http://127.0.0.1:8788;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

浏览器音频自动播放限制：用户首次点击页面或「音效开」后才会出声。

### 访问统计后台

首次启动 `server.mjs` 会在 `data/admin_token` 生成 32 位随机密钥（权限 `0600`），也可以用环境变量 `ADMIN_TOKEN` 指定。访问 `https://你的域名/admin` 输入密钥即可查看 PV / UV；登录态为 HttpOnly Cookie，24 小时有效。UV 按访客本地持久 ID 在服务端按天去重（北京时间）。

```bash
cat data/admin_token   # 查看服务器生成的后台密钥
```

## 开源致谢与授权

本项目中的第三方素材与代码遵循各自原协议，完整声明见 `src/engine/NOTICE.txt`。

| 内容 | 来源 | 协议 |
|---|---|---|
| 主烟花引擎 `public/newyear/fireworks.js` | [Yvsleyen00941/new-year-countdown](https://github.com/Yvsleyen00941/new-year-countdown) / [fireworks-wish](https://github.com/Yvsleyen00941/fireworks-wish) | MIT（全文见 `public/newyear/LICENSE`） |
| 烟花音效 `public/audio/*.mp3` | [NianBroken/Firework_Simulator](https://github.com/NianBroken/Firework_Simulator)、[zzhougy/NewYearFireworks](https://github.com/zzhougy/NewYearFireworks) | Apache-2.0（全文见 `public/NOTICE-APACHE-2.0.txt`） |

对主引擎的本地改动：中文字体栈补充 `PingFang SC` / `Microsoft YaHei`；音效接入 `window.NewYearSound`；`write()` 增加 `tag` / `yOffset` / `fontScale` / `silent` 参数；`clear(onlyTag)` 支持按标记清除；公开 API 增加 `pause(v)` 与 `resetForCountdown()`；`direct()` 修正 `call + wait` 同帧问题并透传 `yOffset` / `fontScale`；自动发射偏向画面两侧以留出中央倒计时与文字区域。

背景图 `public/newyear/bg-coast.jpg` 为本项目定制素材，水面起始高度通过 `BG_LAKE_RATIO` 与引擎实时倒影对齐。


## 当前活动与验证

当前活动固定为 **2027 元旦**，零点沿用访客本地时区；跨年后刷新不会自动跳到 2028。固定开场年份从 `src/config.ts` 传给文字引擎。

运行 `npm test` 会构建并执行加载恢复、祝福分享/存储、输入与静音、持续编排、倒计时、HTTP 异常、会话过期和统计落盘回归测试。发布包排除旧图片、旧引擎和未使用字体，原素材仍保留在源码里。

Docker 镜像只运行 Node 服务，需同时复制 `server/` 模块和构建后的 `dist/`；不用在运行容器里安装前端依赖。`data/` 持久挂载，退出时刷新累计统计。`TRUST_PROXY=1` 仅用于当前容器端口绑定到 127.0.0.1、并由可信 Nginx 设置转发头的部署；直接暴露 Node 时不要启用。

文字扩散范围避让按需求暂不调整。更多弹种、持续祝福和小羊混放保留，降画质优先作用于非文字烟花，不改变正常设备上的倒计时字形。
