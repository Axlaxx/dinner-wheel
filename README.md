# 今晚吃什么 · 转盘

一个「今晚吃什么」的决策小工具。支持分组管理、权重设置、两种玩法（转盘 / 开卡包），数据保存在本地 SQLite。

## 功能

- **转盘模式**：按权重随机抽取，支持 `1-9` 倍权重、抽中后自动移除选项、历史记录
- **开卡包模式**：把分组选项生成稀有度卡包（COMMON → SECRET RARE），逐个翻开
- **分组管理**：最多 12 个分组，每组最多 24 个选项，可给选项加口味标签和备注
- **数据持久化**：配置、历史记录、主题都保存在服务端 SQLite，多设备访问同一份数据
- **主题**：浅色 / 深色，跟随本地存储记忆
- **音效与特效**：Sakuga 风格动画，可静音

## 环境要求

- Node.js **≥ 22.5**（使用内置 `node:sqlite`，无需额外数据库服务）
- npm

## 快速开始

```bash
npm install

# 开发模式（Vite HMR，默认 http://127.0.0.1:6767）
npm run dev

# 生产模式
npm run build
npm start
```

## 脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Express + Vite 中间件，端口 `6767` |
| `npm run build` | Vite 构建到 `dist/` |
| `npm start` | 托管 `dist/` 静态文件，端口 `6767` |

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `6767` | 服务端口（仅监听 `127.0.0.1`） |
| `DINNER_WHEEL_DB` | `server/data.sqlite` | SQLite 数据库路径 |

## 数据

- 数据文件 `server/data.sqlite`（连同 WAL 文件）已被 `.gitignore` 忽略，不会提交到仓库
- 默认选项：火锅、烧烤、日料、麻辣烫、炸鸡汉堡、兰州拉面、煲仔饭、轻食沙拉

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查 |
| `GET` | `/api/state` | 获取全部分组、历史记录、设置 |
| `PUT` | `/api/state` | 整体保存分组、历史记录、设置 |

## 技术栈

React 19 · Vite 8 · Tailwind CSS 4 · Radix UI · Express 5 · Three.js · Motion

## 目录结构

```
server/index.js       Express 服务 + SQLite
src/App.jsx           应用主页面
src/components/       转盘、配置面板、开卡包、历史记录等
src/lib/              加权随机、数据请求、卡面生成
public/pack/          开卡包引擎（独立页面资源）
public/sakuga-vfx/    动效脚本
```