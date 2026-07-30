# OpenShop

> 基于 Cloudflare Workers + React 的无服务器电商平台

## 项目路径

`G:\AI\Project\OpenShop-main`

## ⚠️ 记忆文件存储规则（硬性要求）

本项目不使用项目目录下的 `memory/` 文件夹。所有记忆文件必须通过 junction 存入 `G:\Program Files\memory\`，C 盘不存储任何数据。

- Junction 映射：`C:\Users\osman\.claude\projects\C--Windows-System32\memory` → `G:\Program Files\memory`
- 文件命名带项目前缀（如 `openshop-*`）以区分不同项目
- 每次写入记忆文件请遵循此规则

## 部署站点

- 前端商店：https://yuanfangselect.ccwu.cc/
- 管理后台：https://yuanfangselect.ccwu.cc/admin
- 部署方式：Cloudflare Workers（wrangler）

## 常用命令

```bash
npm run dev       # 本地开发
npm run build     # 构建前端
npm run deploy    # 部署
```
