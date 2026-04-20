const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

app.use(express.static(path.join(__dirname, 'public')));

const messages = [];
const MAX_MESSAGES = 100;

const adjectives = ['快乐的', '忧郁的', '热情的', '安静的', '神秘的', '活泼的', '稳重的', '可爱的'];
const nouns = ['熊猫', '猫咪', '程序员', '旅行家', '梦想家', '探险家', '艺术家', '科学家'];
const userColors = ['#FF6B6B', '#4ECDC4', '#FFD166', '#06D6A0', '#118AB2', '#EF476F'];

function generateRandomName() {
    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
    const noun = nouns[Math.floor(Math.random() * nouns.length)];
    return adj + noun;
}

function generateRandomColor() {
    return userColors[Math.floor(Math.random() * userColors.length)];
}

function generateMessageId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

function sanitizeInput(text) {
    return text.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW = 5000;
const MAX_MESSAGES_PER_WINDOW = 3;

function checkRateLimit(socketId) {
    const now = Date.now();
    if (!rateLimitMap.has(socketId)) {
        rateLimitMap.set(socketId, { count: 1, firstTime: now });
        return true;
    }
    
    const userData = rateLimitMap.get(socketId);
    if (now - userData.firstTime > RATE_LIMIT_WINDOW) {
        rateLimitMap.set(socketId, { count: 1, firstTime: now });
        return true;
    }
    
    if (userData.count >= MAX_MESSAGES_PER_WINDOW) {
        return false;
    }
    
    userData.count++;
    return true;
}

io.on('connection', (socket) => {
    console.log('用户连接:', socket.id);

    const user = {
        name: generateRandomName(),
        color: generateRandomColor()
    };

    socket.emit('init', {
        messages: messages,
        user: user
    });

    socket.broadcast.emit('userJoined', { user: user });

    socket.on('sendMessage', (data) => {
        if (!checkRateLimit(socket.id)) {
            socket.emit('rateLimitError', { message: '发送太频繁，请稍后再试' });
            return;
        }

        const text = (data.text || '').trim();
        
        if (!text) {
            socket.emit('sendError', { message: '消息不能为空' });
            return;
        }

        if (text.length > 200) {
            socket.emit('sendError', { message: '消息不能超过200字' });
            return;
        }

        const message = {
            id: generateMessageId(),
            text: sanitizeInput(text),
            user: user,
            timestamp: Date.now(),
            likes: 0,
            likedBy: []
        };

        messages.unshift(message);
        
        if (messages.length > MAX_MESSAGES) {
            messages.pop();
        }

        io.emit('newMessage', message);
    });

    socket.on('likeMessage', (data) => {
        const messageId = data.messageId;
        const message = messages.find(m => m.id === messageId);
        
        if (message && !message.likedBy.includes(socket.id)) {
            message.likes++;
            message.likedBy.push(socket.id);
            io.emit('messageLiked', { messageId: messageId, likes: message.likes });
        }
    });

    socket.on('disconnect', () => {
        console.log('用户断开:', socket.id);
        rateLimitMap.delete(socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
});
