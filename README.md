# 垃圾分类小助手

街道用的垃圾分类查询站，纯静态页面，用 [Parcel](https://parceljs.org/) 打包：

- `src/index.html`：物品查询，匹配在 Web Worker（`src/workers/search.worker.js`）里跑；
- `src/item.html?id=<编号>`：物品详情，“怎么投放”按需加载 `src/pages/tips.js`；
- `src/schedule.html`：小区收运时间，“看一周安排”按需加载 `src/pages/week-table.js`。

## 命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 本地开发服务器（默认 http://localhost:1234），改了源码自动刷新 |
| `npm run build` | 生产构建，产物在 `dist/` |
| `npm run size` | 发布体积报告，见下文 |
| `npm test` | 单元测试（`node --test`） |

## 发布

`npm run build` 之后，把 `dist/` 整个目录同步到静态托管的站点根目录。构建脚本（`scripts/build.mjs`）保证：

- 打包在临时目录里完成，与 `dist/` 隔离。即使这个检出目录刚跑过 `npm run dev`，开发版脚本（热更新客户端、`localhost` 地址）也不会混进发布产物；
- `dist/` 里没有 `.map` 文件，脚本和样式里的 `sourceMappingURL` 注释也会被剥掉，源码原文不会随站点泄露。映射保存在发布目录之外的 `.build-maps/`（已 gitignore），仅供 `npm run size` 使用；
- `dist/` 只保留本次和上一次发布页面会加载的页面、脚本、样式和 Worker，更早发布遗留的文件会被自动清掉；
- 上一次发布要用的文件如果已被人从 `dist/` 删掉，构建会以非零状态退出并列出缺失文件，不会交出残缺的 `dist/`。

## 体积报告

街道的公共电脑和不少老人的手机网络都慢，每次发布前看一眼首屏要下多少字节、是哪些源码撑起来的：

```sh
npm run size                 # 文本
npm run size -- --json       # JSON
npm run size -- --dist <目录> --maps <映射目录>
```

它读构建目录里的每个页面：页面直接引用的脚本和样式算首屏，importmap 里的脚本（按需加载的模块和 Worker）单独列出；
映射默认从发布目录之外的 `.build-maps/` 读取，按生成代码里每一段映射到的 `src/` 源文件累计 UTF-8 字节，
首屏字节数与 `dist/` 里对应文件的实际大小一致；没有映射的部分记在 `<unmapped>`，找不到映射文件的整份记在 `<no map>`。
