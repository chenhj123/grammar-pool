# Grammar Pool

按艾宾浩斯遗忘曲线复习英语语法的后端接口。语法条目由学习者录入，录入时可以调用大模型生成讲解、用法、例句和易错点的草稿；条目进入复习计划后按阶梯间隔安排复习，并配有练习题、错题本、统计和邮件提醒。

## 功能

| 模块       | 内容                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------- |
| 语法条目   | 增删改查，含例句、易错点、标签、难度、来源；按分类、标签、关键词筛选；JSON / CSV 导入导出 |
| 复习调度   | 艾宾浩斯阶梯 + 四档评分；每日新卡片上限；重复提交保护                                     |
| 大模型辅助 | 录入时生成条目草稿；为条目出题；批改学习者造的句子                                        |
| 练习题     | 填空、单选由程序判分；改错、翻译由大模型判分                                              |
| 错题本     | 答错的题自动收录，可加备注、标记已掌握                                                    |
| 统计       | 总览、未来到期预测、每日复习与记住数、分类掌握情况                                        |
| 提醒       | 每天指定时间发邮件提醒待复习数量                                                          |

## 技术栈

- **框架**：NestJS 12（ESM，`NodeAdapter`），TypeScript 6 严格模式
- **数据库**：PostgreSQL 17 + Prisma ORM 7（`prisma-client` 生成器 + `@prisma/adapter-pg`）
- **校验**：Zod（请求体、查询参数、环境变量、大模型输出共用一套库）
- **认证**：`@nestjs/authentication`（scrypt 密码哈希、JWT 访问令牌、轮换式刷新令牌）
- **大模型**：`@nestjs/ai` + `@ai-sdk/openai-compatible`，通过 OpenAI 兼容接口接入 MiniMax
- **其他**：`@nestjs/mail`（邮件）、`@nestjs/schedule`（定时任务）、`@nestjs/throttler`（限流）、`@nestjs/terminus`（健康检查）、`@nestjs/swagger`（接口文档）
- **测试**：Vitest；端到端测试用 PGlite 在进程内运行真实的 PostgreSQL，不需要数据库服务器
- **代码质量**：oxlint（类型感知规则）+ Prettier + Husky + lint-staged + commitlint

## 快速开始

需要 Node.js 22 以上、pnpm 和 Docker Desktop。

```bash
pnpm install
cp .env.example .env          # 填入 AI_API_KEY；JWT_SECRET 已给一个本地值，生产环境请重新生成
pnpm setup                    # 首次安装：起数据库 → 生成 client → 应用迁移 → 写入演示数据
pnpm dev                      # 日常开发：起数据库 → 应用迁移 → watch 模式启动 API
```

日常开发只需要最后一条 `pnpm dev`：它先把 PostgreSQL 容器拉起来并**等到健康**，
再应用迁移，最后以 watch 模式启动服务，改代码自动重启。

- 接口文档（开发环境）：<http://localhost:3000/docs>
- 健康检查：<http://localhost:3000/api/v1/health/ready>
- 演示账号：`demo@example.com` / `grammar-pool-demo`

### 在 VSCode 里

| 操作          | 说明                                  |
| ------------- | ------------------------------------- |
| `Cmd+Shift+B` | 运行默认任务 `dev`，等价于 `pnpm dev` |
| `Cmd+Shift+P` | 打开命令面板搜 `Tasks` 可选其他任务   |
| `F5`          | 调试 API，断点直接生效                |

`.vscode/tasks.json` 里 `dev` 是默认的 build 任务，所以 `Cmd+Shift+B` 直接跑它。
可选任务还有 `setup`、`db:up`、`db:down`、`db:logs`、`test`。
`.vscode/launch.json` 提供 F5 的调试配置。

> VSCode 从 Dock 启动时继承的是系统的干净 PATH，`node` 可能不在里面。
> 任务和调试用的是非交互登录 shell，只读 `~/.zprofile`；把 nvm 的初始化
> 也写进 `~/.zprofile` 即可（`.zshrc` 只被交互 shell 读）。

### 端口被占用

启动时报 `Error: listen EADDRINUSE: address already in use :::3000`，说明上一次
的进程还活着：

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN   # 看是谁占着
pkill -f "grammar-pool"             # 按路径杀，父子进程一起清掉
```

`nest start --watch` 派生了两个进程：nest CLI 负责编译和监听，真正 listen 端口
的是它派生的 `node dist/main`。所以只杀 nest CLI 是不够的——应用会变成孤儿进程
继续占着 3000，下一次启动就报 EADDRINUSE。按路径 `pkill -f "grammar-pool"`
才能把两层一起清掉。

另外，应用启动失败（比如端口被占）时 watch 进程**不会退出**，它会等下一次文件
改动再重启。这时任务面板看着像"没反应"，同样用上面的 `pkill` 收掉。

## 常用命令

| 命令                                | 作用                                           |
| ----------------------------------- | ---------------------------------------------- |
| `pnpm dev`                          | 起数据库 → 应用迁移 → watch 模式启动 API       |
| `pnpm setup`                        | 首次安装：生成 client、应用迁移、写入演示数据  |
| `pnpm start:dev`                    | 开发模式运行，代码变更自动重启                 |
| `pnpm build` / `pnpm start:prod`    | 构建并以生产模式运行                           |
| `pnpm typecheck`                    | 类型检查                                       |
| `pnpm lint` / `pnpm lint:fix`       | 代码规范检查 / 自动修复                        |
| `pnpm format` / `pnpm format:check` | 格式化 / 检查格式                              |
| `pnpm test`                         | 单元测试                                       |
| `pnpm test:e2e`                     | 端到端测试（进程内 PostgreSQL，不需要 Docker） |
| `pnpm db:up` / `pnpm db:down`       | 启动 / 停止数据库容器                          |
| `pnpm db:logs`                      | 跟踪数据库日志                                 |
| `pnpm prisma:migrate`               | 开发时创建并应用迁移                           |
| `pnpm prisma:deploy`                | 应用已有迁移（发布时使用）                     |
| `pnpm prisma:seed`                  | 写入演示数据                                   |
| `pnpm prisma:studio`                | 打开 Prisma Studio 浏览数据                    |

`prisma generate` 生成的客户端在 `src/generated/prisma`，不纳入版本控制。全新检出或 CI 里先运行 `pnpm prisma:generate` 再构建。

## 环境变量

| 变量                                           | 默认值                                                   | 说明                                                                                         |
| ---------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                     | `development`                                            | `development` / `test` / `production`                                                        |
| `PORT`                                         | `3000`                                                   | 监听端口                                                                                     |
| `CORS_ORIGINS`                                 | 空                                                       | 允许跨域访问的浏览器来源，逗号分隔；默认不允许任何来源                                       |
| `DATABASE_URL`                                 | 必填                                                     | PostgreSQL 连接串                                                                            |
| `JWT_SECRET`                                   | 必填                                                     | 访问令牌签名密钥，至少 32 字节：`openssl rand -base64 32`                                    |
| `JWT_ACCESS_TTL`                               | `15m`                                                    | 访问令牌有效期                                                                               |
| `JWT_REFRESH_TTL` / `JWT_REFRESH_ABSOLUTE_TTL` | `30d` / `90d`                                            | 刷新令牌有效期 / 一个令牌家族的最长寿命                                                      |
| `AI_BASE_URL`                                  | `https://api.minimax.cn/v1`                              | OpenAI 兼容接口地址                                                                          |
| `AI_API_KEY`                                   | 空                                                       | 订阅 Key；为空时应用照常启动，AI 接口返回 503                                                |
| `AI_MODEL`                                     | `MiniMax-M4`                                             | 模型名                                                                                       |
| `AI_REASONING_EFFORT`                          | `medium`                                                 | 思考深度：`low` / `medium` / `high` / `xhigh` / `max`                                        |
| `AI_MAX_OUTPUT_TOKENS`                         | `16000`                                                  | 单次回答的 token 上限（思考 token 也计入）                                                   |
| `AI_TIMEOUT_MS`                                | `120000`                                                 | 单次尝试的超时时间                                                                           |
| `AI_RETRY_ATTEMPTS`                            | `2`                                                      | 可重试错误（限流、5xx、超时）的尝试次数                                                      |
| `AI_STRUCTURED_OUTPUTS`                        | `false`                                                  | 接口是否支持 `response_format` 的 JSON Schema                                                |
| `REVIEW_INTERVALS_MINUTES`                     | `5,30,720,1440,2880,5760,10080,21600,43200,86400,172800` | 复习阶梯（分钟）                                                                             |
| `REVIEW_MASTER_STAGE`                          | `8`                                                      | 在这一级或之后评为"记得/熟练"即视为已掌握                                                    |
| `REVIEW_DAILY_NEW_LIMIT`                       | `20`                                                     | 每天最多放出的新卡片数                                                                       |
| `APP_URL`                                      | `http://localhost:3000`                                  | 提醒邮件里"开始复习"链接的前端地址                                                           |
| `SMTP_URL`                                     | 空                                                       | SMTP 地址，如 `smtp://user:pass@smtp.example.com:587`；为空时不外发，开发环境写到 `var/mail` |
| `MAIL_FROM`                                    | `Grammar Pool <noreply@example.com>`                     | 发件人                                                                                       |

## 复习算法

每张卡片处在一级阶梯上，复习后按评分移动：

| 评分     | 含义 | 规则                      |
| -------- | ---- | ------------------------- |
| `FORGOT` | 忘了 | 回到第 0 级，5 分钟后重学 |
| `HARD`   | 模糊 | 留在当前级，间隔不变      |
| `GOOD`   | 记得 | 升 1 级                   |
| `EASY`   | 熟练 | 升 2 级                   |

- 阶梯（分钟）：5、30、12 小时、1 天、2 天、4 天、7 天、15 天、30 天、60 天、120 天。
- 间隔不足一天的卡片是"学习中"，其余是"复习中"；在第 8 级（30 天）或之后评为"记得/熟练"即"已掌握"，不再进入队列。
- 提交复习时要带上队列里看到的 `stage`，与库里不一致返回 409，避免重复提交把卡片推进两次。
- 队列先给出到期的复习卡，再给出新卡；新卡每天不超过 `REVIEW_DAILY_NEW_LIMIT` 张。
- 时间一律存 UTC，"今天"的边界按学习者的时区计算。

## 接口一览

所有接口以 `/api/v1` 为前缀，除认证和健康检查外都需要 `Authorization: Bearer <accessToken>`。

| 方法                 | 路径                                     | 说明                                                                        |
| -------------------- | ---------------------------------------- | --------------------------------------------------------------------------- |
| POST                 | `/auth/sign-up`                          | 注册，返回用户和令牌                                                        |
| POST                 | `/auth/token`                            | 登录，返回访问令牌和刷新令牌                                                |
| POST                 | `/auth/token/refresh`                    | 用刷新令牌换新令牌                                                          |
| POST                 | `/auth/token/revoke`                     | 注销当前设备                                                                |
| GET / PATCH          | `/me`                                    | 当前用户 / 修改昵称、时区                                                   |
| POST                 | `/grammar-items`                         | 新增语法条目                                                                |
| GET                  | `/grammar-items`                         | 分页列表，支持 `category`、`tag`、`keyword`、`difficulty`、`source`、`sort` |
| GET                  | `/grammar-items/facets`                  | 已有的分类和标签及数量                                                      |
| GET / PATCH / DELETE | `/grammar-items/:id`                     | 详情 / 修改 / 删除                                                          |
| GET                  | `/grammar-items/export?format=json\|csv` | 导出全部条目                                                                |
| POST                 | `/grammar-items/import`                  | 导入（multipart：`file`、`format`、`addToReview`）                          |
| POST                 | `/review/cards`                          | 把条目加入复习计划                                                          |
| GET                  | `/review/queue`                          | 当前待复习的卡片和题目（题目不含答案）                                      |
| POST                 | `/review/cards/:cardId/reviews`          | 提交复习结果                                                                |
| POST                 | `/review/cards/:cardId/reset`            | 卡片从头开始                                                                |
| DELETE               | `/review/cards/:cardId`                  | 移出复习计划                                                                |
| POST                 | `/ai/grammar-suggestions`                | 生成语法条目草稿（不保存）                                                  |
| POST                 | `/ai/exercise-suggestions`               | 为条目出题（不保存）                                                        |
| POST                 | `/ai/sentence-check`                     | 批改学习者造的句子                                                          |
| POST                 | `/exercises`                             | 保存练习题                                                                  |
| GET                  | `/exercises?grammarItemId=`              | 条目的练习题（含答案）                                                      |
| POST                 | `/exercises/:id/attempts`                | 作答，返回是否正确、解析                                                    |
| DELETE               | `/exercises/:id`                         | 删除练习题                                                                  |
| GET                  | `/mistakes`                              | 错题本，支持 `status=open\|resolved\|all`                                   |
| PATCH                | `/mistakes/:id`                          | 修改备注                                                                    |
| POST                 | `/mistakes/:id/resolve`                  | 标记已掌握                                                                  |
| DELETE               | `/mistakes/:id`                          | 删除错题                                                                    |
| GET                  | `/stats/overview`                        | 总览：待复习、连续天数、留存率、答题正确率                                  |
| GET                  | `/stats/forecast?days=30`                | 未来每天到期的卡片数                                                        |
| GET                  | `/stats/retention?days=30`               | 每天的复习数和记住数                                                        |
| GET                  | `/stats/categories`                      | 各分类的卡片状态                                                            |
| GET / PATCH          | `/notification-settings`                 | 提醒设置                                                                    |
| POST                 | `/notification-settings/test`            | 发送测试邮件                                                                |
| GET                  | `/health/live`、`/health/ready`          | 存活 / 就绪检查                                                             |

错误响应统一为 `{ statusCode, code, message, details?, path, timestamp }`，`code` 是稳定的机器可读标识。

## 大模型接入

- 使用 MiniMax 的 OpenAI 兼容接口。订阅 Key 在 [套餐管理](https://platform.minimax.cn/console/plan) 获取，它与按量计费的 API Key 不通用。
- **MiniMax 不支持 `response_format`**：实测 `json_object` 和 `json_schema` 两种模式都会被忽略，返回的仍是散文。因此 JSON Schema 由提示词给出——每次调用都把 Zod schema 渲染成 JSON Schema 写进系统提示词，模型才知道该用哪些键名。
- 模型输出用同一套 Zod schema 校验；校验不过会把错误信息告诉模型并再问一次，仍不合格返回 502。
- 每次调用都会写入 `ai_generations` 表：任务、模型、提示词版本、输入、输出、token 用量和耗时。
- 草稿不会自动入库。`POST /ai/grammar-suggestions` 的返回值可以直接作为 `POST /grammar-items` 的请求体（补上 `title`），学习者编辑后再保存。
- 提示词在 `src/modules/ai/ai.prompts.ts`，改动时递增 `PROMPT_VERSION`。`withAnswerShape()` 负责把 schema 附到提示词后面，schema 一改，提示词自动跟着改。

## 测试

```bash
pnpm test         # 单元测试：调度算法、判分规则
pnpm test:e2e     # 端到端测试：认证、语法条目、复习、练习、错题、提醒、导入导出
```

端到端测试用 PGlite 运行真实的迁移和整个应用，大模型用假模型替代，邮件用内存收件箱，不需要任何外部服务。

## 目录结构

```
src/
├── common/          # 异常、过滤器、分页、时区工具
├── config/          # 环境变量 schema
├── generated/prisma # Prisma 生成的客户端（不纳入版本控制）
├── modules/
│   ├── auth/            # 注册、登录、令牌、刷新令牌存储
│   ├── users/           # 用户
│   ├── grammar/         # 语法条目、导入导出
│   ├── review/          # 复习计划与调度（domain/ 下是纯函数）
│   ├── ai/              # 大模型调用、提示词、输出 schema
│   ├── exercises/       # 练习题与判分
│   ├── mistakes/        # 错题本
│   ├── stats/           # 统计
│   ├── notifications/   # 邮件提醒
│   └── health/          # 健康检查
├── prisma/          # PrismaService
├── app.module.ts
├── main.ts
└── setup-app.ts
prisma/
├── schema.prisma    # 数据模型
├── migrations/      # 迁移
└── seed.ts          # 演示数据
test/                # 端到端测试
```

## 已知限制

- 限流计数和定时任务都在进程内，按单实例部署设计。多实例需要给限流换共享存储，并让提醒任务只在一个实例上运行。
- 没有配置 `SMTP_URL` 时邮件不会外发：开发环境写到 `var/mail`，生产环境只记日志。
- 删除语法条目是软删除，复习历史保留；移出复习计划或删除条目会删除对应的卡片。
- 错题本每道题一条记录，同一道题再次答错会重开原记录并更新错误答案。
