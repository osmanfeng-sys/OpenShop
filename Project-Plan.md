# OpenShop 项目架构与状态报告

> 生成日期：2026-07-30
> 基于 [github.com/AJFrio/OpenShop](https://github.com/AJFrio/OpenShop) 开源项目分析
> 你的部署：https://yuanfangselect.ccwu.cc

---

## 一、项目定位

**OpenShop** 是一个开源的、完全基于 **Cloudflare 边缘网络** 的无服务器电商平台。许可证：**AGPL-3.0**。

| 你的站点 | URL | 状态 |
|----------|-----|------|
| 前端商店 | https://yuanfangselect.ccwu.cc/ | ✅ 运行中 |
| 管理后台 | https://yuanfangselect.ccwu.cc/admin | ✅ 运行中 |
| API 健康检查 | https://yuanfangselect.ccwu.cc/api/health | ✅ 运行中 |

---

## 二、技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 前端框架 | React | 19.1.1 |
| 构建工具 | Vite | 7.1.2 |
| 样式 | Tailwind CSS | 4.1.13 |
| UI 组件库 | ShadCN/UI（自定义组件） | — |
| Worker 框架 | Hono | 4.9.6 |
| 数据库 | Cloudflare KV | — |
| 文件存储 | Cloudflare R2 | ✅ 已绑定 `openshop-media` |
| 支付 | Stripe SDK | 🟡 未配置密钥 |
| 页面编辑 | @puckeditor/core | 0.21.2 |
| 图表 | Recharts | 3.2.0 |
| 图标 | Lucide React | 0.543.0 |
| 路由（前端） | React Router DOM | 7.8.2 |
| 测试 | Vitest | 2.1.8 |
| 部署工具 | Wrangler CLI | 4.42.2 |
| Worker 打包 | esbuild | 0.24.0 |
| 运行时 | Cloudflare Workers（nodejs_compat） | — |

---

## 三、架构全景

```
Browser (React SPA)
       │
       ▼ HTTPS /api/*
┌──────────────────────────────────────────────────────────────┐
│                   Cloudflare Worker (Hono)                    │
│                                                              │
│  Middleware Layer                                             │
│  ┌──────────┬───────────┬──────────┬─────────┬────────────┐  │
│  │   CORS   │   Auth    │ Security │  Error  │ Validation │  │
│  │          │ (Token)   │ Headers  │ Handler │ + Limit    │  │
│  └──────────┴───────────┴──────────┴─────────┴────────────┘  │
│                                                              │
│  Routes Layer                                                 │
│  ┌─────────────────────┐  ┌──────────────────────────────┐   │
│  │  Public API          │  │  Admin API                   │   │
│  │  /api/products       │  │  /api/admin/products        │   │
│  │  /api/collections    │  │  /api/admin/collections     │   │
│  │  /api/checkout       │  │  /api/admin/analytics       │   │
│  │  /api/store-settings │  │  /api/admin/media           │   │
│  │  /api/images         │  │  /api/admin/settings        │   │
│  │  /api/storefront/*   │  │  /api/admin/ai              │   │
│  │  /api/image-proxy    │  │  /api/admin/storage         │   │
│  └─────────────────────┘  └──────────────────────────────┘   │
│                                                              │
│  Services Layer（业务逻辑层）                                   │
│  ┌──────────┬────────────┬──────────┬───────────┬─────────┐  │
│  │ Product  │ Collection │  Stripe  │Analytics  │  Media  │  │
│  ├──────────┼────────────┼──────────┼───────────┼─────────┤  │
│  │  Theme   │ StoreSett  │ R2Service│PageContent│PdtStripe│  │
│  └──────────┴────────────┴──────────┴───────────┴─────────┘  │
│                                                              │
│  Foundation Layer（基础库层）                                    │
│  ┌──────┬──────┬───────┬────────┬──────┬───────────┬──────┐  │
│  │ KV   │ Auth │ Utils │ Config │ Env  │Constants  │Crypto│  │
│  └──────┴──────┴───────┴────────┴──────┴───────────┴──────┘  │
└──────────────────────┬───────────────────────────┬───────────┘
                       │                           │
             ┌─────────▼─────────┐       ┌────────▼────────┐
             │ Cloudflare KV     │       │   Stripe API     │
             │ （主数据库）        │       │  （支付处理）     │
             │                   │       │                 │
             │ Cloudflare R2     │       │  Google Gemini   │
             │ （文件/媒体存储）   │       │  （AI 图片生成）  │
             │                   │       │                 │
             │ Google Drive      │       │  （可选集成）     │
             │ （可选媒体源）     │       │                 │
             └───────────────────┘       └─────────────────┘
```

### 代码分层规则（CI 自动验证）

依赖流 **严格单向向下**，由 `scripts/harness/validate-architecture.mjs` 强制执行：

```
┌────────────────────────────────────────────────────┐
│  UI 层：src/pages/, src/components/, src/contexts/ │
│       可导入：api/, lib/, utils/, config/           │
├────────────────────────────────────────────────────┤
│  Client API 层：src/api/                           │
│       可导入：lib/, utils/, config/                 │
├────────────────────────────────────────────────────┤
│  HTTP 层：src/routes/, src/middleware/, worker.js  │
│       可导入：services/, lib/, utils/, config/      │
├────────────────────────────────────────────────────┤
│  领域层：src/services/                              │
│       可导入：lib/, utils/, config/                  │
├────────────────────────────────────────────────────┤
│  基础层：src/lib/, src/utils/, src/config/          │
│       禁止导入 services, routes, UI                 │
└────────────────────────────────────────────────────┘
```

---

## 四、请求流程

```
用户访问 https://yuanfangselect.ccwu.cc/
  └── Worker 接收请求
        ├── 非 /api/* 路径 → ASSETS 绑定响应（SPA 静态文件）
        │     └── 前端 React 应用加载，执行客户端路由
        │           ├── / → Storefront 首页
        │           ├── /products/:id → 产品详情页
        │           ├── /collections/:id → 收藏集页
        │           ├── /about → 关于页
        │           ├── /success → 下单成功页
        │           └── /admin/* → 管理后台 SPA
        │
        └── /api/* 路径 → Hono 路由处理
              ├── 公开 API（无需认证）
              │     ├── 产品/收藏集读取
              │     ├── 结账会话创建
              │     ├── 图片获取
              │     └── 页面内容读取
              │
              └── 管理 API（需 X-Admin-Token 头）
                    ├── 产品/收藏集 CRUD
                    ├── 分析面板
                    ├── 媒体库管理
                    └── 设置/AI 功能
```

---

## 五、数据模型（Cloudflare KV）

### 键模式

| 键模式 | 值类型 | 说明 |
|--------|--------|------|
| `products:all` | `string[]` | 所有产品 ID 索引列表 |
| `product:{id}` | `ProductDocument` | 产品实体 |
| `collections:all` | `string[]` | 所有收藏集 ID 索引列表 |
| `collection:{id}` | `CollectionDocument` | 收藏集实体 |
| `collection:products:{collectionId}` | `string[]` | 收藏集-产品关联索引 |
| `media:all` | `string[]` | 所有媒体 ID 索引列表 |
| `media:{id}` | `MediaDocument` | 媒体元数据 |
| `storefront:page:{slug}` | `PuckDocument` | Puck 页面构建器内容 |
| `store:settings` | `SettingsDocument` | 店铺配置 |
| `admin_token:{hashedToken}` | `timestamp` | 管理员会话（24h TTL） |
| `analytics:{period}` | `AnalyticsCache` | 分析数据缓存（5min TTL） |
| `order_fulfillment:{sessionId}` | `{fulfilled: bool}` | 订单发货状态 |

### 核心实体结构

**产品 (Product)**
```json
{
  "id": "prod_xxx",
  "name": "产品名称",
  "description": "产品描述",
  "price": 25.00,
  "currency": "usd",
  "images": ["https://...image1.jpg"],
  "stripePriceId": "price_xxx",
  "stripeProductId": "prod_xxx",
  "collectionId": "coll_xxx",
  "archived": false
}
```

**收藏集 (Collection)**
```json
{
  "id": "coll_xxx",
  "name": "收藏集名称",
  "description": "描述",
  "heroImage": "https://...banner.jpg"
}
```

**店铺设置 (Store Settings)**
```json
{
  "logoType": "text|image",
  "logoText": "OpenShop",
  "logoImageUrl": "https://...logo.png",
  "storeName": "远方精选",
  "storeDescription": "店铺描述"
}
```

---

## 六、认证与安全

### 管理员认证流程

```
1. 用户访问 /admin → React 渲染 AdminLogin 组件
2. 用户输入密码 → POST /api/admin/login {password}
3. Worker:
   ├── 比较密码是否等于 env.ADMIN_PASSWORD
   ├── 生成随机 token → hash 后存入 KV（24h TTL）
   └── 返回原始 token
4. 浏览器存 token 到 localStorage
5. 后续所有 /api/admin/* 请求自动附加 X-Admin-Token 头
6. 中间件从 KV 验证 token → 有效则放行，无效则 401
```

### 安全边界

| 安全措施 | 状态 |
|----------|------|
| 密钥仅存在于 Worker env，浏览器不可访问 | ✅ |
| CSP 安全策略头 | ✅ |
| X-Frame-Options: DENY | ✅ |
| HSTS 强制 HTTPS | ✅ |
| CORS 限制 | ✅ |
| 管理后台无公开链接（需知道 /admin） | ✅ |
| Token 24h 自动过期 | ✅ |
| 输入验证中间件 | ✅ |
| Cloudflare 内置 DDoS/WAF 保护 | ✅ |

---

## 七、你的部署配置（从 wrangler.toml 分析）

### 当前配置

| 配置项 | 值 | 状态 |
|--------|-----|------|
| Worker 名称 | `your-store-name-production` | ⚠️ 默认名称，建议改名 |
| 自定义域名 | `yuanfangselect.ccwu.cc/*` | ✅ 已绑定 |
| KV 绑定 | `YOUR_STORE_KV` (ID: `15a76448...`) | ✅ 已创建 |
| R2 存储桶 | `openshop-media` (绑定: `IMAGES`) | ✅ 已创建 |
| 存储提供程序 | `R2` | ✅ 已配置 |
| 站点 URL | `https://yuanfangselect.ccwu.cc` | ✅ 已配置 |
| 管理员密码 | `421312` | ⚠️ 明文存于 toml |
| Stripe 密钥 | 空字符串 `""` | ❌ 未配置，支付不可用 |
| Gemini API 密钥 | 已填写 | 🟡 未验证功能 |
| Google OAuth | 已填写 Client ID/Secret | 🟡 未验证功能 |
| 可观测性 | 已启用 (head_sampling_rate: 1) | ✅ |

### 路由配置

```toml
routes = [
  { pattern = "yuanfangselect.ccwu.cc/*", zone_name = "yuanfangselect.ccwu.cc" }
]
```

### ⚠️ 安全问题

**`wrangler.toml` 中明文存储了以下敏感信息：**
- 管理员密码 `421312`
- Google OAuth Client Secret
- Gemini API 密钥

**建议：** 使用 `wrangler secret put <KEY_NAME>` 将这些值设为环境密钥，然后从 `wrangler.toml` 的 `[vars]` 中移除。

---

## 八、功能完成度状态

| 功能模块 | 状态 | 说明 |
|----------|------|------|
| **产品管理** | ✅ 完成 | 完整 CRUD，多图片支持，变体管理 |
| **收藏集** | ✅ 完成 | 带横幅图，产品关联 |
| **购物车** | ✅ 完成 | localStorage 持久化，桌面侧边栏/手机全屏响应式 |
| **管理后台** | ✅ 完成 | Token 认证，24h 过期，功能完整 |
| **媒体库** | ✅ 完成 | R2 + Google Drive 双存储支持 |
| **页面构建器** | ✅ 完成 | 基于 @puckeditor/core，拖拽编辑首页/关于页 |
| **R2 文件存储** | ✅ 完成 | `openshop-media` 绑定正常工作 |
| **分析面板** | 🟡 部分可用 | 需要 Stripe 数据才显示内容 |
| **Stripe 支付** | ❌ 未激活 | `STRIPE_SECRET_KEY` 为空，无法结账 |
| **AI 图片生成** | 🟡 已配置密钥 | Gemini 密钥存在但功能未验证 |
| **Google Drive** | 🟡 已配置密钥 | OAuth 凭据存在但未验证功能 |
| **订单发货** | 🟡 待验证 | 功能代码存在，需要 Stripe 数据驱动 |
| **多站点部署** | ✅ 架构支持 | 通过 `toml/*.toml` + 独立 Worker 实现 |

---

## 九、项目目录结构（完整）

```
G:\AI\Project\OpenShop-main/
│
├── src/                              # 源代码
│   ├── worker.js                     # Cloudflare Worker 入口
│   ├── App.jsx                       # React 路由定义
│   ├── main.jsx                      # React 挂载点
│   ├── index.css                     # 全局样式
│   │
│   ├── routes/                       # API 路由
│   │   ├── index.js                  # 统一路由注册
│   │   ├── public/                   # 公开 API（8 个文件）
│   │   │   ├── products.js           # GET /api/products, /:id
│   │   │   ├── collections.js        # GET /api/collections, /:id, /:id/products
│   │   │   ├── checkout.js           # POST /api/create-checkout-session
│   │   │   ├── storefront.js         # GET /api/storefront/*
│   │   │   ├── storeSettings.js      # GET /api/store-settings
│   │   │   ├── images.js             # GET /api/images/:key
│   │   │   ├── imageProxy.js         # GET /api/image-proxy?src=
│   │   │   └── pages.js              # GET /api/storefront/pages/:slug
│   │   └── admin/                    # 管理 API（8 个文件）
│   │       ├── auth.js               # POST /api/admin/login
│   │       ├── products.js           # CRUD /api/admin/products
│   │       ├── collections.js        # CRUD /api/admin/collections
│   │       ├── analytics.js          # GET 分析数据 + 订单管理
│   │       ├── settings.js           # 主题 + 店铺设置
│   │       ├── media.js              # CRUD /api/admin/media
│   │       ├── storage.js            # 存储提供程序管理
│   │       └── ai.js                 # POST /api/admin/ai/generate-image
│   │
│   ├── services/                     # 业务逻辑层（10 个文件）
│   │   ├── ProductService.js         # 产品业务逻辑
│   │   ├── ProductStripeService.js   # 产品-Stripe 同步
│   │   ├── CollectionService.js      # 收藏集逻辑
│   │   ├── StripeService.js          # Stripe API 调用
│   │   ├── AnalyticsService.js       # 收入聚合 + 订单管理
│   │   ├── StoreSettingsService.js   # 店铺配置管理
│   │   ├── ThemeService.js           # 主题管理
│   │   ├── MediaService.js           # 媒体库元数据
│   │   ├── R2Service.js              # R2 文件上传/读取
│   │   └── PageContentService.js     # Puck 页面内容管理
│   │
│   ├── middleware/                    # Hono 中间件（6 个文件）
│   │   ├── auth.js                   # X-Admin-Token 验证
│   │   ├── cors.js                   # CORS 处理
│   │   ├── errorHandler.js           # 统一错误处理 + asyncHandler
│   │   ├── securityHeaders.js        # CSP, HSTS, X-Frame-Options
│   │   ├── validation.js             # 输入验证
│   │   └── productLimit.js           # 产品数量限制
│   │
│   ├── components/                   # React 组件
│   │   ├── ui/                       # 基础 UI 组件（7 个文件）
│   │   │   ├── alert-dialog.jsx, button.jsx, card.jsx
│   │   │   ├── input.jsx, select.jsx, switch.jsx, textarea.jsx
│   │   ├── admin/                    # 管理面板组件（12 个文件）
│   │   │   ├── AdminLogin.jsx, ProductWorkspace.jsx
│   │   │   ├── CollectionForm.jsx, StoreSettingsEditor.jsx
│   │   │   ├── PuckPageEditor.jsx, AnalyticsCards.jsx
│   │   │   ├── AnalyticsCharts.jsx, MediaPickerModal.jsx
│   │   │   ├── AddMediaModal.jsx, ExistingMediaModal.jsx
│   │   │   ├── VariantImageSelector.jsx, ImageUrlField.jsx
│   │   │   └── store-settings/themeFormState.js
│   │   └── storefront/               # 店面组件（8 个文件）
│   │       ├── Navbar.jsx, Footer.jsx, Hero.jsx
│   │       ├── ProductCard.jsx, Cart.jsx, Carousel.jsx
│   │       └── page-builder/
│   │           ├── config.jsx, PageBuilderBlocks.jsx, PageRenderer.jsx
│   │
│   ├── pages/                        # 页面组件
│   │   ├── storefront/               # 店面页面（5 个文件）
│   │   │   ├── Storefront.jsx        # 首页
│   │   │   ├── CollectionPage.jsx    # 收藏集页
│   │   │   ├── ProductPage.jsx       # 产品详情
│   │   │   ├── About.jsx             # 关于页
│   │   │   └── Success.jsx           # 购买成功页
│   │   └── admin/                    # 管理页面（7 个文件）
│   │       ├── AdminDashboard.jsx    # 管理外壳
│   │       ├── AdminLayout.jsx       # 管理布局
│   │       ├── DashboardPage.jsx     # 分析面板
│   │       ├── ProductsPage.jsx      # 产品管理
│   │       ├── CollectionsPage.jsx   # 收藏集管理
│   │       ├── FulfillmentPage.jsx   # 订单发货
│   │       ├── StoreSettingsPage.jsx # 店铺设置
│   │       └── MediaLibraryPage.jsx  # 媒体库
│   │
│   ├── api/                          # 浏览器端 API 客户端（7 个文件）
│   │   ├── client.js                 # 基础 APIClient（拦截器）
│   │   ├── endpoints.js              # 所有 API 端点定义
│   │   ├── admin.js                  # 管理 API 方法
│   │   ├── storefront.js             # 店面 API 方法
│   │   ├── products.js, collections.js, index.js
│   │
│   ├── contexts/                     # React Context（2 个文件）
│   │   ├── CartContext.jsx           # 购物车状态 + localStorage
│   │   └── StorefrontThemeContext.jsx # 主题上下文
│   │
│   ├── lib/                          # 核心库（7 个文件）
│   │   ├── kv.js                     # KVManager 类（所有 KV 操作封装）
│   │   ├── stripe.js                 # Stripe 前端辅助
│   │   ├── auth.js                   # 浏览器端 Token 管理
│   │   ├── theme.js                  # 主题辅助函数
│   │   ├── adminTheme.js             # 管理主题辅助
│   │   ├── utils.js                  # 工具函数（cn, normalizeImageUrl 等）
│   │   └── pageContent.js            # 页面内容辅助
│   │
│   ├── utils/                        # Worker 端工具（4 个文件）
│   │   ├── kv.js                     # KV namespace 发现
│   │   ├── errors.js                 # 错误类
│   │   ├── crypto.js                 # 加密辅助（hashToken, generateSessionToken）
│   │   └── validation.js             # 验证辅助
│   │
│   ├── config/                       # 配置常量（3 个文件）
│   │   ├── env.js                    # 环境变量验证
│   │   ├── constants.js              # KV 键前缀, CORS, TTL, 国家列表
│   │   └── index.js                  # 重导出
│   │
│   └── styles/                       # 主题 CSS
│       ├── storefront-theme.css
│       └── admin-theme.css
│
├── docs/                             # 文档目录（23 个 .md 文件）
│   ├── ARCHITECTURE.md               # 完整架构
│   ├── API.md, SECURITY.md, STRIPE.md
│   ├── CONFIGURATION.md, DEPLOYMENT.md
│   ├── FRONTEND.md, DESIGN.md, RELIABILITY.md
│   ├── TESTING.md, TROUBLESHOOTING.md
│   ├── PERFORMANCE.md, CUSTOMIZATION.md
│   ├── AI_MEDIA.md, HARNESS.md
│   ├── QUALITY_SCORE.md, PRODUCT_SENSE.md, PLANS.md
│   ├── design-docs/                  # 设计文档
│   ├── exec-plans/                   # 执行计划
│   ├── generated/kv-data-model.md    # KV 数据模型（事实来源）
│   ├── product-specs/                # 产品规格
│   └── references/                   # 参考文档
│
├── scripts/                          # 部署与构建脚本
│   ├── setup.js                      # 交互式设置向导
│   ├── deploy.js                     # 多站点部署
│   ├── delete.js                     # 站点删除
│   ├── list-sites.js                 # 列出所有站点
│   ├── build-worker.js               # esbuild Worker 打包
│   ├── generate-asset-manifest.js    # 资源清单生成
│   └── harness/                      # 文档与架构验证器
│       ├── run.mjs                   # 验证运行器
│       ├── validate-docs.mjs         # 文档结构验证
│       └── validate-architecture.mjs # 导入层验证
│
├── tests/                            # 测试套件（Vitest）
│   ├── harness/                      # 架构层验证测试
│   ├── integration/                  # 集成测试
│   ├── unit/services/                # 服务单元测试
│   ├── services/                     # 性能测试
│   └── utils/                        # 测试辅助
│
├── .github/workflows/                # CI/CD 流水线
│   ├── build.yml                     # 构建 + Release 发布（push 到 main/master）
│   ├── harness.yml                   # 代码质量检查（PR 时）
│   └── test.yml                      # 自动测试（PR 时）
│
├── public/                           # 静态资源
│   ├── logo.png, logo.svg, skinnylogo.png, cart.png
│
├── benchmarks/                       # 性能基准测试
├── toml/                             # 多站点配置文件目录
├── dist/                             # 构建输出
│
├── wrangler.toml                     # Cloudflare Worker 配置
├── vite.config.js                    # Vite 构建配置
├── vitest.config.js                  # Vitest 测试配置
├── eslint.config.js                  # ESLint 配置
├── package.json                      # Node.js 依赖
├── env.example                       # 环境变量示例
├── LICENSE                           # AGPL-3.0 许可证
├── AGENTS.md                         # AI 代理导航
├── ARCHITECTURE.md                   # 架构概览（根目录）
├── DEVELOPMENT.md                    # 开发指南
├── verify_media_modal.py             # 媒体验证脚本
└── verification.png                  # 验证截图
```

---

## 十、API 端点完整列表

### 公开 API（无需认证）

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/health` | 健康检查 |
| `GET` | `/api/products` | 获取所有产品 |
| `GET` | `/api/products/:id` | 获取单个产品 |
| `GET` | `/api/collections` | 获取所有收藏集 |
| `GET` | `/api/collections/:id` | 获取单个收藏集 |
| `GET` | `/api/collections/:id/products` | 获取收藏集中的产品 |
| `GET` | `/api/store-settings` | 获取店铺配置 |
| `GET` | `/api/contact-email` | 获取联系邮箱 |
| `GET` | `/api/storefront/pages/:slug` | 获取 Puck 页面内容 |
| `POST` | `/api/create-checkout-session` | 创建单品结账会话 |
| `POST` | `/api/create-cart-checkout-session` | 创建购物车结账会话 |
| `GET` | `/api/checkout-session/:sessionId` | 获取结账会话详情 |
| `GET` | `/api/image-proxy?src=` | Google Drive 图片代理 |
| `GET` | `/api/images/:key` | 获取 R2 存储的图片 |

### 管理 API（需 X-Admin-Token 头）

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/admin/login` | 管理员登录 |
| `GET` | `/api/admin/products` | 获取所有产品（含已归档） |
| `GET` | `/api/admin/products/:id` | 获取单个产品 |
| `POST` | `/api/admin/products` | 创建产品 |
| `PUT` | `/api/admin/products/:id` | 更新产品 |
| `DELETE` | `/api/admin/products/:id` | 删除产品 |
| `GET` | `/api/admin/collections` | 获取所有收藏集 |
| `GET` | `/api/admin/collections/:id` | 获取单个收藏集 |
| `POST` | `/api/admin/collections` | 创建收藏集 |
| `PUT` | `/api/admin/collections/:id` | 更新收藏集 |
| `DELETE` | `/api/admin/collections/:id` | 删除收藏集 |
| `GET` | `/api/admin/analytics?period=` | 收入分析数据 |
| `GET` | `/api/admin/analytics/orders` | 订单列表（支持分页） |
| `POST` | `/api/admin/analytics/orders/:id/fulfill` | 标记订单已发货 |
| `GET` | `/api/admin/media` | 获取所有媒体 |
| `POST` | `/api/admin/media` | 创建媒体记录 |
| `DELETE` | `/api/admin/media/:id` | 删除媒体记录 |
| `POST` | `/api/admin/ai/generate-image` | Gemini AI 生成图片 |
| `PUT` | `/api/admin/store-settings` | 更新店铺设置 |
| `PUT` | `/api/admin/storefront/theme` | 更新主题 |
| `PUT` | `/api/admin/storefront/pages/:slug` | 发布 Puck 页面 |
| `GET` | `/api/admin/drive/status` | Google Drive 连接状态 |
| `GET` | `/api/admin/drive/oauth/start` | Drive OAuth 开始 |
| `GET` | `/api/admin/drive/oauth/callback` | Drive OAuth 回调 |
| `POST` | `/api/admin/drive/upload` | 上传到 Google Drive |
| `POST` | `/api/admin/drive/copy` | 从 Drive 复制文件 |
| `GET` | `/api/admin/storage/status` | 存储提供程序状态 |

---

## 十一、部署架构

### 单站点部署流程

```
npm run setup
   → 交互式输入：项目名称、Cloudflare Token、Account ID、Stripe 密钥、管理员密码
   → 自动创建 KV namespace + R2 bucket + Worker
   → 生成 wrangler.toml + 保存到 toml/<site>.toml
   → 部署 Worker

npm run deploy [site-name]
   → 加载 toml/<site>.toml → 复制为 wrangler.toml
   → 应用 .env 环境变量
   → npm run build（Vite 构建前端）
   → wrangler deploy（部署 Worker + 静态资源）
```

### 多站点架构

```
同一份代码库 → 多个 wrangler.toml 配置
                    ↓
           ┌────────┼────────┐
           ▼        ▼        ▼
    Worker A    Worker B    Worker C
    KV A        KV B        KV C
    R2 A        R2 B        R2 C
    Subdoamin   Subdomain   Subdomain
```

每个站点完全隔离：独立 Worker、独立 KV namespace、独立 R2 bucket、独立子域名。

### CI/CD 流水线（build.yml）

```
push 到 main/master 时:
  1. Checkout 代码
  2. Setup Node.js 20
  3. npm install
  4. npm run build（Vite 构建 React 前端）
  5. 生成 assets-manifest.json
  6. wrangler deploy --dry-run 构建 Worker 包
  7. 修复 node: 导入 → dist/worker.bundle.js
  8. git add -f dist/ → commit "Build: Update assets" [skip ci]
  9. 创建/更新 GitHub Release "latest"
  10. 上传构建产物（Artifacts）
```

---

## 十二、当前问题与修复建议

### 🔴 关键问题（影响运营）

| 问题 | 影响 | 建议修复 |
|------|------|----------|
| **Stripe 密钥为空** | 无法收款，结账流程中断 | 设置 `wrangler secret put STRIPE_SECRET_KEY` 填入有效密钥 |
| **密码明文存储** | 任何人拿到 wrangler.toml 即可登录管理后台 | 运行 `wrangler secret put ADMIN_PASSWORD` 然后从 toml 移除 |
| **Google 凭据明文** | OAuth Client Secret 泄露风险 | 同样迁移到 `wrangler secret` |

### 🟡 建议改进

| 改进项 | 说明 |
|--------|------|
| **重命名 Worker** | `your-store-name-production` → `yuanfangselect` |
| **清空 dummy 密钥** | 当前 `STRIPE_SECRET_KEY = ""` 可能影响依赖它的服务初始化 |
| **Git 初始化** | 初始化 Git 仓库，关联到你的 GitHub，启用 CI/CD |
| **设置 Stripe Webhook** | 如果需要接收支付事件回调，需配置 webhook 端点 |
| **验证 AI 图片生成** | Gemini API 密钥可能已过期，需要验证 |

### ✅ 已验证正常

| 项目 | 状态 |
|------|------|
| 自定义域名 HTTPS | ✅ |
| 前端 SPA 加载 | ✅ |
| 管理后台访问 | ✅ |
| R2 媒体存储 | ✅ |
| KV 数据读写 | ✅ |
| 管理认证 | ✅ |
| 产品/收藏集 CRUD | ✅ |

---

## 十三、代码质量评价

| 维度 | 评分 | 说明 |
|------|------|------|
| 架构设计 | ⭐⭐⭐⭐⭐ | 清晰的分层架构，单向依赖流，自动化验证 |
| 文档完整性 | ⭐⭐⭐⭐⭐ | 30+ 文档，AGENTS.md 入口，生成的数据模型 |
| 安全性设计 | ⭐⭐⭐⭐ | Token 认证、CSP、HSTS，但密钥管理需改进 |
| 测试覆盖 | ⭐⭐⭐ | 有 Vitest 测试套件，但部分领域覆盖不足 |
| 工程能力验证 | ⭐⭐⭐⭐⭐ | 架构/文档自动验证 CI |
| 前端 UI | ⭐⭐⭐⭐ | ShadCN + Tailwind，响应式，现代 |
| 部署灵活性 | ⭐⭐⭐⭐⭐ | 多站点支持，一键部署 |
| 密钥管理 | ⭐⭐ | 当前 wrangler.toml 明文存储凭据 |

---

## 十四、关键文件速查

| 文件路径 | 说明 |
|----------|------|
| `src/worker.js` | Worker 入口，全局中间件注册 |
| `src/routes/index.js` | 所有 API 路由统一注册 |
| `src/lib/kv.js` | KV 数据操作核心类（所有键模式定义于此） |
| `src/middleware/auth.js` | 管理员 Token 验证中间件 |
| `src/services/ProductService.js` | 产品业务逻辑 |
| `src/services/StripeService.js` | Stripe 支付业务逻辑 |
| `src/services/AnalyticsService.js` | 分析与订单管理 |
| `src/services/R2Service.js` | R2 文件存储 |
| `wrangler.toml` | Cloudflare Worker 配置（你的部署配置） |
| `vite.config.js` | 前端构建配置 |
| `scripts/deploy.js` | 多站点部署脚本 |
| `scripts/setup.js` | 初始化设置向导 |
| `.github/workflows/build.yml` | CI/CD 自动构建流水线 |
| `docs/ARCHITECTURE.md` | 完整架构文档 |
| `docs/generated/kv-data-model.md` | KV 数据模型定义（事实来源） |
