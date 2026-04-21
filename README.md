# 匿名实时聊天室

一个功能完整的匿名实时聊天室，支持多话题、实时消息、Emoji、图片上传等功能。

## 功能特性

### 核心功能
- **实时聊天** - 基于 Socket.io 的实时消息推送
- **多话题支持** - 创建和切换不同的话题房间
- **消息类型** - 支持文本、Emoji、图片消息
- **点赞功能** - 给消息点赞

### 用户功能
- **匿名身份** - 随机生成有趣的中文昵称和 Emoji 头像
- **自定义身份** - 可自定义昵称、头像、颜色
- **语言切换** - 支持中文/英文双语
- **主题切换** - 支持亮色/暗色主题

### 管理功能
- **管理员后台** - 查看统计数据、清空消息
- **话题管理** - 删除话题
- **消息管理** - 删除消息

### 其他功能
- **消息搜索** - 搜索历史消息
- **消息存档** - 查看历史消息，支持日期筛选
- **消息导出** - 导出为 JSON 格式
- **数据持久化** - 消息保存在 JSON 文件中

## 技术栈

- **后端**: Node.js + Express + Socket.io
- **前端**: Vanilla JavaScript + CSS3 + Font Awesome
- **存储**: JSON 文件存储

## 项目结构

```
anonymous-msg-board/
├── server.js           # 后端服务入口
├── package.json         # 项目配置
├── config.json          # 配置文件
├── public/
│   ├── index.html       # 主页面（聊天室）
│   ├── archive.html    # 消息存档页面
│   └── admin.html      # 管理后台页面
├── data/
│   ├── messages.json   # 消息数据
│   ├── settings.json   # 用户设置
│   └── topics.json     # 话题数据
└── uploads/           # 上传的图片
```

## 快速开始

### 安装依赖

```bash
npm install
```

### 启动服务

```bash
# 默认端口 3109
npm start

# 或指定端口
node server.js --port 3000
```

### 访问

- 本地: http://localhost:3109
- 局域网: http://192.168.x.x:3109

## 配置说明

配置文件 `config.json`:

```json
{
  "server": {
    "port": 3109,
    "maxFileSize": 5242880,
    "messageLimit": 1000
  },
  "security": {
    "adminPassword": "123456",
    "rateLimit": {
      "windowMs": 60000,
      "maxRequests": 30
    }
  },
  "features": {
    "imageUpload": true,
    "emojiSupport": true,
    "searchEnabled": true,
    "exportEnabled": true,
    "archiveEnabled": true
  },
  "i18n": {
    "defaultLanguage": "zh",
    "supportedLanguages": ["zh", "en"]
  }
}
```

## API 接口

### 消息

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/messages` | 获取消息列表 |
| GET | `/api/search` | 搜索消息 |
| GET | `/api/stats` | 获取统计数据 |
| DELETE | `/api/messages/:id` | 删除消息（需管理员） |
| POST | `/api/clearAll` | 清空所有消息（需管理员） |

### 话题

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/topics` | 获取话题列表 |
| POST | `/api/topics` | 创建话题 |
| DELETE | `/api/topics/:id` | 删除话题（需管理员） |

### 其他

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/export` | 导出消息（需管理员） |
| POST | `/api/upload` | 上传图片 |

## Socket.io 事件

### 客户端发送

| 事件 | 说明 |
|------|------|
| `joinTopic` | 加入话题房间 |
| `sendMessage` | 发送消息 |
| `likeMessage` | 点赞消息 |

### 服务端推送

| 事件 | 说明 |
|------|------|
| `newMessage` | 新消息推送 |
| `topicsUpdate` | 话题更新 |
| `messageDeleted` | 消息被删除 |
| `messagesCleared` | 消息被清空 |

## 部署

### 本地部署

```bash
# 使用 PM2 守护进程
npm install -g pm2
pm2 start server.js --name "chat-room"
pm2 save
pm2 startup
```

### 云平台部署

支持部署到以下平台：

- **Glitch.com** - 完全免费，需手动上传项目
- **Render.com** - 免费版会休眠
- **Railway.app** - 按量计费
- **VPS/云服务器** - 阿里云、腾讯云、AWS 等

### Docker 部署

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3109
CMD ["node", "server.js"]
```

```bash
docker build -t chat-room .
docker run -d -p 3109:3109 chat-room
```

## 页面说明

### index.html - 聊天室

主要聊天界面，包含：
- 话题列表（可创建、切换）
- 消息列表（实时更新）
- 消息输入框（支持文本、Emoji、图片）
- 用户信息面板
- 设置面板

### archive.html - 消息存档

历史消息查看页面，支持：
- 按日期筛选
- 按话题筛选
- 查看消息详情

### admin.html - 管理后台

管理员功能页面：
- 查看统计数据
- 清空消息
- 导出数据

## 注意事项

1. 管理员密码默认为 `123456`，可在 `config.json` 中修改
2. 免费平台部署时，消息数据在容器重启后会丢失
3. 上传的图片存储在 `uploads` 目录，重启后也会丢失

## 许可证

MIT License
