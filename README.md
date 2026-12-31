# 大族智慧排版

飞书多维表格自定义插件「大族智慧排版」源码仓库。

## 项目简介

将飞书多维表格中的记录按模板排版，支持在线编辑模板、打印、下载 PDF、导出图片压缩包，以及企业模板共享、模板审核、管理员后台与使用数据中控台。

## 主要功能

- 在线排版模板编辑（文本、表格、字段绑定、图片、二维码、条码等）
- 按当前行 / 选中行 / 整个视图批量排版
- 打印、下载 PDF、导出图片压缩包
- 模板库：内置模板、场景模板、我的模板、企业模板
- 企业模板：上传分类、管理员审核、全员共享、上传者/高级管理员可删除
- 管理员后台：使用人数、打开/打印/导出次数、模板审核统计、管理员管理

## 技术栈

- 前端：React 18 + Vite 5 + `@lark-base-open/js-sdk`
- 云端：腾讯云 CloudBase 云函数（Node.js）+ 文档型数据库
- 可选签名服务：Node.js + Express + Playwright

## 目录结构

```text
.
├─ src/                     # 前端源码
│  ├─ components/           # 页面与组件
│  ├─ lib/                  # 模板、PDF、飞书 SDK、接口封装
│  ├─ data/                 # 品牌与演示数据
│  └─ styles.css            # 样式
├─ cloudfunctions/
│  ├─ team-templates/       # 企业模板 / 审核 / 管理员 / 统计云函数
│  └─ feishu-profile/       # 历史身份云函数（当前版本已不再依赖）
├─ server/index.mjs         # 可选签名 / 自动化服务
├─ public/                  # 静态资源
├─ docs/                    # 部署方案等文档
├─ index.html
├─ vite.config.js
├─ .env.example             # 环境变量示例
└─ package.json
```

## 本地开发

环境要求：Node.js 18+

```bash
npm install
npm run dev
```

浏览器访问终端提示的本地地址即可调试。飞书内调试时也可以使用自定义插件地址指向本地或静态托管地址。

## 构建

```bash
npm run build       # 输出 dist/（用于飞书开放平台插件上架发布）
npm run build:single # 输出单文件 dist-single/index.html
```

前端构建产物按飞书开放平台插件上架流程上传发布，由飞书托管，不需要额外部署静态服务器。

## 环境变量

复制 `.env.example` 为 `.env` 并按需填写：

| 变量 | 说明 |
|---|---|
| `VITE_TEAM_TEMPLATES_API` | 企业模板云函数完整地址，例如 `https://<域名>/team-templates` |
| `VITE_API_BASE` | 可选签名服务地址，不启用签名协作可不填 |
| `FEISHU_ALLOWED_TENANTS` | 允许上传企业模板的飞书租户 ID，逗号分隔 |
| `TEAM_TEMPLATE_ADMIN_KEY` | 云函数管理员口令，正式环境务必使用强口令 |
| `TEAM_TEMPLATE_SUPER_ADMIN` | 高级管理员 open_id，逗号分隔 |

正式环境请勿提交 `.env`、密钥或任何真实凭证。

## 云函数部署

`cloudfunctions/team-templates/` 部署在腾讯云 CloudBase，提供 HTTP 访问服务。环境变量与部署步骤详见 [docs/部署方案.md](docs/部署方案.md)。

当前企业模板、上传分享、审核、管理员和使用统计依赖该云函数与 CloudBase 文档型数据库；如果纯用飞书、不部署云函数，则只能使用本地排版、打印、PDF 与压缩包导出功能。

## 插件发布

1. 执行 `npm run build` 生成 `dist/`
2. 在飞书开放平台插件应用上传新版本构建产物
3. 提交审核，通过后在飞书多维表格「插件市场」更新

## 可选签名服务

`server/index.mjs` 为可选的签名协作 / 自动化服务，当前界面入口已隐藏，不部署不影响现有功能：

```bash
npm run server
```

## 相关文档

- 部署方案：[docs/部署方案.md](docs/部署方案.md)
