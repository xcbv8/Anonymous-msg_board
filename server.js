const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');

// 加载配置
const configPath = path.join(__dirname, 'config.json');
let config = {};
const defaultConfig = {
    server: { port: 3109, maxFileSize: 5242880, messageLimit: 1000, cleanupInterval: 3600000 },
    security: { adminPassword: '123456', rateLimit: { windowMs: 60000, maxRequests: 30 }, sensitiveWords: [] },
    features: { imageUpload: true, emojiSupport: true, searchEnabled: true, exportEnabled: true, archiveEnabled: true },
    i18n: { defaultLanguage: 'zh', supportedLanguages: ['zh', 'en'] }
};

if (fs.existsSync(configPath)) {
    try {
        config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (e) {
        console.log('config.json 解析失败，使用默认配置');
        config = defaultConfig;
    }
} else {
    console.log('config.json 不存在，使用默认配置');
    config = defaultConfig;
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

// 数据存储路径
const dataDir = path.join(__dirname, 'data');
const messagesFile = path.join(dataDir, 'messages.json');
const settingsFile = path.join(dataDir, 'settings.json');
const topicsFile = path.join(dataDir, 'topics.json');

// 内存中的数据
let messages = [];
let settings = {};
let topics = [];

// 加载数据
function loadData() {
    if (fs.existsSync(messagesFile)) {
        try {
            messages = JSON.parse(fs.readFileSync(messagesFile, 'utf8'));
            console.log(`已加载 ${messages.length} 条消息`);
        } catch (e) {
            console.error('读取messages.json失败:', e);
            messages = [];
        }
    }
    
    if (fs.existsSync(settingsFile)) {
        try {
            settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
        } catch (e) {
            console.error('读取settings.json失败:', e);
            settings = {};
        }
    }

    if (fs.existsSync(topicsFile)) {
        try {
            topics = JSON.parse(fs.readFileSync(topicsFile, 'utf8'));
            console.log(`已加载 ${topics.length} 个话题`);
        } catch (e) {
            console.error('读取topics.json失败:', e);
            topics = [];
        }
    }
}

// 保存数据
function saveData() {
    fs.writeFile(messagesFile, JSON.stringify(messages, null, 2), (err) => {
        if (err) console.error('保存消息失败:', err);
    });
    fs.writeFile(settingsFile, JSON.stringify(settings, null, 2), (err) => {
        if (err) console.error('保存设置失败:', err);
    });
    fs.writeFile(topicsFile, JSON.stringify(topics, null, 2), (err) => {
        if (err) console.error('保存话题失败:', err);
    });
}

loadData();

// 定时保存 (每5分钟)
setInterval(saveData, 5 * 60 * 1000);

// 中间件配置
app.use(helmet({
    contentSecurityPolicy: false, // 允许内联脚本
}));
app.use(cors());
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 频率限制
const apiLimiter = rateLimit({
    windowMs: config.security.rateLimit.windowMs || 60000,
    max: config.security.rateLimit.maxRequests || 30,
    message: { error: '请求太频繁，请稍后再试' }
});
app.use('/api/', apiLimiter);

// 图片上传配置
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, 'uploads/'));
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: config.server.maxFileSize || 5242880 }, // 默认 5MB
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (mimetype && extname) {
            return cb(null, true);
        }
        cb(new Error('只允许上传图片文件!'));
    }
});

// 工具函数：生成ID
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// 工具函数：防XSS
function sanitize(text) {
    if (!text) return '';
    return text.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 敏感词过滤
function filterSensitiveWords(text) {
    if (!text) return '';
    let filteredText = text;
    const words = config.security.sensitiveWords || [];
    words.forEach(word => {
        const regex = new RegExp(word, 'gi');
        filteredText = filteredText.replace(regex, '***');
    });
    return filteredText;
}

// 验证管理员中间件
function verifyAdmin(req, res, next) {
    const password = req.headers['x-admin-password'];
    if (password === config.security.adminPassword) {
        next();
    } else {
        res.status(401).json({ error: '管理员密码错误' });
    }
}

// RESTful API

// 获取消息列表
app.get('/api/messages', (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const startIndex = (page - 1) * limit;
    const endIndex = page * limit;
    const topic = req.query.topic || '__general__';

    let visibleMessages = messages.filter(m => !m.isHidden && !m.isArchived);
    if (topic !== '__all__') {
        visibleMessages = visibleMessages.filter(m => (m.topic || '__general__') === topic);
    }
    
    const results = visibleMessages.slice(startIndex, endIndex);
    res.json({
        total: visibleMessages.length,
        page,
        limit,
        data: results
    });
});

// 搜索消息
app.get('/api/search', (req, res) => {
    const { q, type, tags, user, startTime, endTime, topic } = req.query;
    let results = messages.filter(m => !m.isHidden && !m.isArchived);

    if (topic && topic !== '__all__') {
        results = results.filter(m => (m.topic || '__general__') === topic);
    }
    if (q) {
        const lowerQ = q.toLowerCase();
        results = results.filter(m => m.content && m.content.toLowerCase().includes(lowerQ));
    }
    if (type) {
        results = results.filter(m => m.type === type);
    }
    if (tags) {
        const tagArray = tags.split(',');
        results = results.filter(m => m.tags && m.tags.some(t => tagArray.includes(t)));
    }
    if (user) {
        results = results.filter(m => m.user.name === user || m.user.id === user);
    }
    if (startTime) {
        results = results.filter(m => m.timestamp >= parseInt(startTime));
    }
    if (endTime) {
        results = results.filter(m => m.timestamp <= parseInt(endTime));
    }

    res.json({ data: results });
});

// 获取统计信息
app.get('/api/stats', (req, res) => {
    const stats = {
        totalMessages: messages.length,
        activeUsers: io.engine.clientsCount,
        textMessages: messages.filter(m => m.type === 'text').length,
        imageMessages: messages.filter(m => m.type === 'image').length,
        archivedMessages: messages.filter(m => m.isArchived).length
    };
    res.json(stats);
});

// 导出消息
app.get('/api/export', verifyAdmin, (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=messages_export.json');
    res.send(JSON.stringify(messages, null, 2));
});

// 上传图片
app.post('/api/upload', upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: '没有上传文件' });
    }
    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ url: imageUrl });
});

// 删除消息 (管理员)
app.delete('/api/messages/:id', verifyAdmin, (req, res) => {
    const id = req.params.id;
    const index = messages.findIndex(m => m.id === id);
    if (index !== -1) {
        const msg = messages[index];
        msg.isHidden = true; // 软删除
        saveData();
        io.emit('messageDeleted', id);
        res.json({ success: true });
    } else {
        res.status(404).json({ error: '消息未找到' });
    }
});

// 清空所有消息
app.post('/api/clearAll', verifyAdmin, (req, res) => {
    messages = [];
    saveData();
    io.emit('messagesCleared');
    res.json({ success: true, message: '所有消息已清空' });
});

// 话题相关 API

// 获取所有话题
app.get('/api/topics', (req, res) => {
    res.json({ data: topics });
});

// 创建话题
app.post('/api/topics', (req, res) => {
    const { name, description, creator, creatorId } = req.body;
    if (!name || !name.trim()) {
        return res.status(400).json({ error: '话题名称不能为空' });
    }
    if (topics.find(t => t.name.toLowerCase() === name.trim().toLowerCase())) {
        return res.status(409).json({ error: '话题已存在' });
    }
    const topic = {
        id: generateId(),
        name: name.trim(),
        description: description || '',
        creator: creator || '匿名用户',
        creatorId: creatorId || '',
        createdAt: Date.now(),
        messageCount: 0,
        color: '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0')
    };
    topics.push(topic);
    io.emit('topicsUpdate', topics);
    res.json({ success: true, topic });
});

// 删除话题 (管理员)
app.delete('/api/topics/:id', verifyAdmin, (req, res) => {
    const topicIndex = topics.findIndex(t => t.id === req.params.id);
    if (topicIndex === -1) {
        return res.status(404).json({ error: '话题不存在' });
    }
    const removedTopic = topics.splice(topicIndex, 1)[0];
    messages.forEach(m => {
        if (m.topic === removedTopic.name) {
            m.isHidden = true;
        }
    });
    io.emit('topicsUpdate', topics);
    res.json({ success: true });
});

// Socket.io 实时通信
io.on('connection', (socket) => {
    // 广播在线人数
    io.emit('statsUpdate', { activeUsers: io.engine.clientsCount });

    // 加入话题房间
    socket.on('joinTopic', (topicName) => {
        socket.join(topicName || '__general__');
    });

    // 发送消息到指定话题
    socket.on('sendMessage', (data) => {
        let content = data.content || '';
        const topicName = data.topic || '__general__';
        if (data.type === 'text') {
            content = sanitize(content);
            content = filterSensitiveWords(content);
            if (content.length > 500) {
                socket.emit('error', { message: '消息内容过长' });
                return;
            }
        }

        const message = {
            id: generateId(),
            type: data.type || 'text', // 'text' 或 'image'
            content: content,
            topic: topicName,
            user: {
                id: data.user?.id || socket.id,
                name: sanitize(data.user?.name) || '匿名用户',
                color: data.user?.color || '#667eea',
                avatar: data.user?.avatar || '👤'
            },
            timestamp: Date.now(),
            likes: 0,
            likedBy: [],
            tags: data.tags || [],
            isArchived: false,
            isHidden: false
        };

        messages.unshift(message);

        // 更新话题消息数
        const topicObj = topics.find(t => t.name === topicName);
        if (topicObj) {
            topicObj.messageCount++;
        }
        
        // 限制最大消息数，超过则归档
        if (messages.length > (config.server.messageLimit || 1000)) {
            const oldMsg = messages.pop();
            oldMsg.isArchived = true;
            messages.push(oldMsg); // 移到末尾或存入另一个数组，这里简单处理
        }

        // 只广播到当前话题房间
        io.to(topicName).emit('newMessage', message);
    });

    socket.on('likeMessage', (messageId) => {
        const msg = messages.find(m => m.id === messageId);
        if (msg && !msg.likedBy.includes(socket.id)) {
            msg.likes++;
            msg.likedBy.push(socket.id);
            io.emit('messageLiked', { id: messageId, likes: msg.likes });
        }
    });

    socket.on('disconnect', () => {
        io.emit('statsUpdate', { activeUsers: io.engine.clientsCount });
    });
});

// 错误处理
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: err.message || '服务器内部错误' });
});

// 优雅退出时保存数据
process.on('SIGINT', () => {
    console.log('正在保存数据并退出...');
    saveData();
    process.exit(0);
});
process.on('SIGTERM', () => {
    console.log('正在保存数据并退出...');
    saveData();
    process.exit(0);
});

const PORT = config.server.port || process.env.PORT || 3000;

// 获取本机IP地址
function getLocalIP() {
    const os = require('os');
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
}
server.listen(PORT, '0.0.0.0', () => {
    const localIP = getLocalIP();
    console.log(`服务器运行在 http://localhost:${PORT}`);
    console.log(`局域网访问: http://${localIP}:${PORT}`);
});