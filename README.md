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

`npm run build` 之后，把 `dist/` 整个目录同步到静态托管的站点根目录。

## 体积报告

街道的公共电脑和不少老人的手机网络都慢，每次发布前看一眼首屏要下多少字节、是哪些源码撑起来的：

```sh
npm run size                 # 文本
npm run size -- --json       # JSON
npm run size -- --dist <目录>
```

它读构建目录里的每个页面：页面直接引用的脚本和样式算首屏，importmap 里的脚本（按需加载的模块和 Worker）单独列出；
再按每个脚本的 source map 把字节归到 `src/` 下的源文件。
