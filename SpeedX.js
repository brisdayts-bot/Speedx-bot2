// ============================================
// SPEEDX BOT - WhatsApp Multi-Device Bot
// Uses Pairing Code (No QR Code needed!)
// ============================================

const { makeWASocket, useMultiFileAuthState, DisconnectReason, downloadMediaMessage } = require('@whiskeysockets/baileys');
const Pino = require('pino');
const fs = require('fs');
const axios = require('axios');
const ytdl = require('ytdl-core');
const moment = require('moment');

// ============================================
// CONFIGURATION - CHANGE THIS!
// ============================================
const CONFIG = {
    PREFIX: '.',
    BOT_NAME: 'SpeedX',
    OWNER_NUMBER: '237651707126@s.whatsapp.net', // ✅ YOUR NUMBER
    OWNER_NAME: 'SpeedX Owner',
    AUTO_VIEW_STATUS: true,
    AUTO_LIKE_STATUS: true,
    AUTO_RECOVER: true,
    SESSION_FILE: './auth'
};

// ============================================
// GLOBAL VARIABLES
// ============================================
let allowedUsers = new Set();
let messageCache = new Map();
let waitingForPairing = new Map(); // Store pairing requests
let sock = null;

// Bot settings (can be toggled)
let autoViewEnabled = CONFIG.AUTO_VIEW_STATUS;
let autoLikeEnabled = CONFIG.AUTO_LIKE_STATUS;
let autoRecoverEnabled = CONFIG.AUTO_RECOVER;
let botStartTime = Date.now();

// Load allowed users
if (fs.existsSync('./allowed.json')) {
    try {
        allowedUsers = new Set(JSON.parse(fs.readFileSync('./allowed.json')));
    } catch(e) {}
}

function isAllowed(userJid) {
    if (userJid === CONFIG.OWNER_NUMBER) return true;
    return allowedUsers.has(userJid);
}

function saveAllowedUsers() {
    fs.writeFileSync('./allowed.json', JSON.stringify(Array.from(allowedUsers)));
}

function formatUptime() {
    const uptime = Date.now() - botStartTime;
    const seconds = Math.floor(uptime / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    if (days > 0) return `${days}d ${hours % 24}h`;
    if (hours > 0) return `${hours}h ${minutes % 60}m`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
}

// ============================================
// COMMAND HANDLER
// ============================================

async function handleCommand(sock, msg, command, args, context) {
    const from = msg.key.remoteJid;
    const isGroup = from.endsWith('@g.us');
    const sender = isGroup ? msg.key.participant : from;
    const isOwner = sender === CONFIG.OWNER_NUMBER;

    // ------------------- MENU -------------------
    if (command === 'menu') {
        const menu = `╭───❒ *${CONFIG.BOT_NAME} MENU* ❒───
│
├─❒ *📱 GENERAL*
│  • ${CONFIG.PREFIX}menu - Show this menu
│  • ${CONFIG.PREFIX}ping - Check bot status
│  • ${CONFIG.PREFIX}owner - Contact owner
│  • ${CONFIG.PREFIX}runtime - Bot uptime
│
├─❒ *👁️ STATUS*
│  • ${CONFIG.PREFIX}autoview on/off - Auto view status
│  • ${CONFIG.PREFIX}autolike on/off - Auto like status
│  • ${CONFIG.PREFIX}vv - View once message saver
│
├─❒ *🛡️ RECOVERY*
│  • ${CONFIG.PREFIX}antidelete on/off - Auto recover deleted
│  • ${CONFIG.PREFIX}recover - Show last 10 cached messages
│
├─❒ *📥 DOWNLOAD*
│  • ${CONFIG.PREFIX}yt <url> - YouTube video
│  • ${CONFIG.PREFIX}tt <url> - TikTok video
│  • ${CONFIG.PREFIX}fb <url> - Facebook video
│
├─❒ *🎨 UTILITIES*
│  • ${CONFIG.PREFIX}sticker - Make sticker (reply to image/video)
│  • ${CONFIG.PREFIX}weather <city> - Weather info
│  • ${CONFIG.PREFIX}calc <expression> - Calculator
│  • ${CONFIG.PREFIX}google <query> - Google search
│  • ${CONFIG.PREFIX}shorten <url> - Shorten URL
│
├─❒ *👑 OWNER ONLY*
│  • ${CONFIG.PREFIX}adduser @user - Allow user to use bot
│  • ${CONFIG.PREFIX}removeuser @user - Remove user
│  • ${CONFIG.PREFIX}listusers - Show allowed users
│  • ${CONFIG.PREFIX}shutdown - Turn off bot
│  • ${CONFIG.PREFIX}broadcast <text> - Broadcast to all users
│
├─❒ *👥 GROUP ADMIN*
│  • ${CONFIG.PREFIX}promote @user - Make admin
│  • ${CONFIG.PREFIX}demote @user - Remove admin
│  • ${CONFIG.PREFIX}kick @user - Remove from group
│  • ${CONFIG.PREFIX}add <number> - Add user to group
│  • ${CONFIG.PREFIX}group open/close - Group settings
│
╰───❒ *Version: 2.0 | Pairing Code Ready* ❒───

⚡ *Powered by ${CONFIG.BOT_NAME}*`;
        await sock.sendMessage(from, { text: menu });
    }

    // ------------------- PING -------------------
    else if (command === 'ping') {
        const start = Date.now();
        await sock.sendMessage(from, { text: '🏓 Pinging...' });
        const ping = Date.now() - start;
        await sock.sendMessage(from, { text: `🏓 *Pong!*\n⏱️ Latency: ${ping}ms\n🤖 Bot: Online\n⚡ SpeedX Active` });
    }

    // ------------------- OWNER -------------------
    else if (command === 'owner') {
        await sock.sendMessage(from, { text: `👑 *Owner*\nNumber: ${CONFIG.OWNER_NUMBER.split('@')[0]}\nName: ${CONFIG.OWNER_NAME}` });
    }

    // ------------------- RUNTIME -------------------
    else if (command === 'runtime') {
        await sock.sendMessage(from, { text: `⏰ *Bot Uptime*\n${formatUptime()}` });
    }

    // ------------------- AUTOVIEW -------------------
    else if (command === 'autoview') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        if (args[0] === 'on') { autoViewEnabled = true; await sock.sendMessage(from, { text: '✅ Auto view ENABLED' }); }
        else if (args[0] === 'off') { autoViewEnabled = false; await sock.sendMessage(from, { text: '❌ Auto view DISABLED' }); }
        else await sock.sendMessage(from, { text: `Auto view is ${autoViewEnabled ? 'ON' : 'OFF'}\nUse .autoview on/off` });
    }

    // ------------------- AUTOLIKE -------------------
    else if (command === 'autolike') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        if (args[0] === 'on') { autoLikeEnabled = true; await sock.sendMessage(from, { text: '✅ Auto like ENABLED' }); }
        else if (args[0] === 'off') { autoLikeEnabled = false; await sock.sendMessage(from, { text: '❌ Auto like DISABLED' }); }
        else await sock.sendMessage(from, { text: `Auto like is ${autoLikeEnabled ? 'ON' : 'OFF'}\nUse .autolike on/off` });
    }

    // ------------------- ANTIDELETE -------------------
    else if (command === 'antidelete') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        if (args[0] === 'on') { autoRecoverEnabled = true; await sock.sendMessage(from, { text: '✅ Anti-delete ENABLED' }); }
        else if (args[0] === 'off') { autoRecoverEnabled = false; await sock.sendMessage(from, { text: '❌ Anti-delete DISABLED' }); }
        else await sock.sendMessage(from, { text: `Anti-delete is ${autoRecoverEnabled ? 'ON' : 'OFF'}\nUse .antidelete on/off` });
    }

    // ------------------- RECOVER -------------------
    else if (command === 'recover') {
        if (!autoRecoverEnabled) return await sock.sendMessage(from, { text: '❌ Anti-delete is disabled!' });
        const lastMsgs = Array.from(messageCache.values()).slice(-10);
        if (lastMsgs.length === 0) return await sock.sendMessage(from, { text: '📭 No cached messages' });
        let text = '📎 *Last 10 Messages*\n\n';
        lastMsgs.forEach((m, i) => {
            let content = m.content?.conversation || m.content?.extendedTextMessage?.text || '[Media]';
            text += `${i+1}. ${m.from.split('@')[0]}: ${content.substring(0, 40)}${content.length>40?'...':''}\n`;
        });
        await sock.sendMessage(from, { text });
    }

    // ------------------- YOUTUBE DOWNLOAD -------------------
    else if (command === 'yt') {
        if (!args[0]) return await sock.sendMessage(from, { text: '❌ Provide a YouTube URL\nExample: .yt https://youtu.be/...' });
        const url = args[0];
        if (!ytdl.validateURL(url)) return await sock.sendMessage(from, { text: '❌ Invalid YouTube URL' });
        await sock.sendMessage(from, { text: '📥 Fetching video info...' });
        try {
            const info = await ytdl.getInfo(url);
            const title = info.videoDetails.title;
            const duration = info.videoDetails.lengthSeconds;
            await sock.sendMessage(from, { text: `🎬 *${title}*\n⏱️ ${Math.floor(duration/60)}:${duration%60}\n\nReply with quality:\n1. 360p\n2. 720p\n3. 1080p` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed to fetch video' }); }
    }

    // ------------------- WEATHER -------------------
    else if (command === 'weather') {
        if (!args[0]) return await sock.sendMessage(from, { text: '❌ Provide city name\nExample: .weather London' });
        const city = args.join(' ');
        try {
            const res = await axios.get(`https://wttr.in/${city}?format=%C+%t+%w+%h`);
            await sock.sendMessage(from, { text: `🌤️ *Weather in ${city}*\n${res.data}` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Could not fetch weather' }); }
    }

    // ------------------- CALCULATOR -------------------
    else if (command === 'calc') {
        if (!args[0]) return await sock.sendMessage(from, { text: '❌ Provide expression\nExample: .calc 2+2' });
        try {
            const expr = args.join(' ');
            const result = new Function('return ' + expr)();
            await sock.sendMessage(from, { text: `🧮 *Calculator*\n${expr} = ${result}` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Invalid expression' }); }
    }

    // ------------------- GOOGLE SEARCH -------------------
    else if (command === 'google') {
        if (!args[0]) return await sock.sendMessage(from, { text: '❌ Provide search query\nExample: .google whatsapp' });
        const query = args.join(' ');
        await sock.sendMessage(from, { text: `🔍 *Google Search*\nhttps://www.google.com/search?q=${encodeURIComponent(query)}` });
    }

    // ------------------- SHORTEN URL -------------------
    else if (command === 'shorten') {
        if (!args[0]) return await sock.sendMessage(from, { text: '❌ Provide URL\nExample: .shorten https://example.com' });
        const url = args[0];
        try {
            const res = await axios.get(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`);
            await sock.sendMessage(from, { text: `🔗 *Shortened URL*\n${res.data}` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed to shorten' }); }
    }

    // ------------------- STICKER -------------------
    else if (command === 'sticker') {
        const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (!quoted) return await sock.sendMessage(from, { text: '❌ Reply to an image or video with .sticker' });
        let mediaMsg = quoted.imageMessage || quoted.videoMessage;
        if (!mediaMsg) return await sock.sendMessage(from, { text: '❌ Reply to image/video' });
        await sock.sendMessage(from, { text: '🎨 Making sticker...' });
        try {
            const media = await downloadMediaMessage({ message: { [mediaMsg.type]: mediaMsg } }, 'buffer', {}, {});
            await sock.sendMessage(from, { sticker: media, mimetype: 'image/webp' });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed to make sticker' }); }
    }

    // ------------------- ADD USER -------------------
    else if (command === 'adduser') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
        if (!mentioned || mentioned.length === 0) return await sock.sendMessage(from, { text: '❌ Mention user to add' });
        const user = mentioned[0];
        allowedUsers.add(user);
        saveAllowedUsers();
        await sock.sendMessage(from, { text: `✅ Added ${user.split('@')[0]}` });
    }

    // ------------------- REMOVE USER -------------------
    else if (command === 'removeuser') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
        if (!mentioned || mentioned.length === 0) return await sock.sendMessage(from, { text: '❌ Mention user to remove' });
        const user = mentioned[0];
        allowedUsers.delete(user);
        saveAllowedUsers();
        await sock.sendMessage(from, { text: `❌ Removed ${user.split('@')[0]}` });
    }

    // ------------------- LIST USERS -------------------
    else if (command === 'listusers') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        if (allowedUsers.size === 0) return await sock.sendMessage(from, { text: '📋 No users added' });
        let list = '📋 *Allowed Users*\n';
        allowedUsers.forEach(u => list += `• ${u.split('@')[0]}\n`);
        await sock.sendMessage(from, { text: list });
    }

    // ------------------- SHUTDOWN -------------------
    else if (command === 'shutdown') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        await sock.sendMessage(from, { text: '🔄 Shutting down...' });
        process.exit(0);
    }

    // ------------------- BROADCAST -------------------
    else if (command === 'broadcast') {
        if (!isOwner) return await sock.sendMessage(from, { text: '❌ Owner only' });
        if (!args.length) return await sock.sendMessage(from, { text: '❌ Provide message' });
        const msgText = args.join(' ');
        await sock.sendMessage(from, { text: '📢 Broadcasting...' });
        let sent = 0;
        for (const user of allowedUsers) {
            try {
                await sock.sendMessage(user, { text: `📢 *Broadcast from Owner*\n\n${msgText}` });
                sent++;
                await new Promise(r => setTimeout(r, 500));
            } catch(e) {}
        }
        await sock.sendMessage(from, { text: `✅ Broadcast sent to ${sent} users` });
    }

    // ------------------- GROUP: PROMOTE -------------------
    else if (command === 'promote') {
        if (!isGroup) return await sock.sendMessage(from, { text: '❌ Group only' });
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
        if (!mentioned) return await sock.sendMessage(from, { text: '❌ Mention user' });
        try {
            await sock.groupParticipantsUpdate(from, mentioned, 'promote');
            await sock.sendMessage(from, { text: `✅ Promoted ${mentioned[0].split('@')[0]}` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed' }); }
    }

    // ------------------- GROUP: DEMOTE -------------------
    else if (command === 'demote') {
        if (!isGroup) return await sock.sendMessage(from, { text: '❌ Group only' });
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
        if (!mentioned) return await sock.sendMessage(from, { text: '❌ Mention user' });
        try {
            await sock.groupParticipantsUpdate(from, mentioned, 'demote');
            await sock.sendMessage(from, { text: `❌ Demoted ${mentioned[0].split('@')[0]}` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed' }); }
    }

    // ------------------- GROUP: KICK -------------------
    else if (command === 'kick') {
        if (!isGroup) return await sock.sendMessage(from, { text: '❌ Group only' });
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
        if (!mentioned) return await sock.sendMessage(from, { text: '❌ Mention user' });
        try {
            await sock.groupParticipantsUpdate(from, mentioned, 'remove');
            await sock.sendMessage(from, { text: `👢 Kicked ${mentioned[0].split('@')[0]}` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed' }); }
    }

    // ------------------- GROUP: ADD -------------------
    else if (command === 'add') {
        if (!isGroup) return await sock.sendMessage(from, { text: '❌ Group only' });
        if (!args[0]) return await sock.sendMessage(from, { text: '❌ Provide number\nExample: .add 1234567890' });
        const number = args[0].replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        try {
            await sock.groupParticipantsUpdate(from, [number], 'add');
            await sock.sendMessage(from, { text: `✅ Added ${args[0]}` });
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed' }); }
    }

    // ------------------- GROUP: OPEN/CLOSE -------------------
    else if (command === 'group') {
        if (!isGroup) return await sock.sendMessage(from, { text: '❌ Group only' });
        if (!args[0]) return await sock.sendMessage(from, { text: 'Usage: .group open/close' });
        try {
            if (args[0] === 'open') {
                await sock.groupSettingUpdate(from, 'unlocked');
                await sock.sendMessage(from, { text: '🔓 Group is now OPEN' });
            } else if (args[0] === 'close') {
                await sock.groupSettingUpdate(from, 'locked');
                await sock.sendMessage(from, { text: '🔒 Group is now CLOSED' });
            }
        } catch(e) { await sock.sendMessage(from, { text: '❌ Failed' }); }
    }

    // ------------------- VIEW ONCE SAVER (vv) -------------------
    else if (command === 'vv') {
        const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        if (!quoted) return await sock.sendMessage(from, { text: '❌ Reply to a view-once message with .vv' });
        // Check if it's a view-once message
        const viewOnceMsg = quoted.viewOnceMessageV2 || quoted.viewOnceMessage;
        if (!viewOnceMsg) return await sock.sendMessage(from, { text: '❌ That is not a view-once message' });
        try {
            // Extract the actual media
            const mediaMsg = viewOnceMsg.message?.imageMessage || viewOnceMsg.message?.videoMessage;
            if (!mediaMsg) return await sock.sendMessage(from, { text: '❌ Could not extract media' });
            const buffer = await downloadMediaMessage({ message: { [mediaMsg.type]: mediaMsg } }, 'buffer', {}, {});
            if (mediaMsg.type === 'imageMessage') {
                await sock.sendMessage(from, { image: buffer, caption: '📸 View-once image saved!' });
            } else if (mediaMsg.type === 'videoMessage') {
                await sock.sendMessage(from, { video: buffer, caption: '🎥 View-once video saved!' });
            }
        } catch(e) {
            await sock.sendMessage(from, { text: '❌ Failed to save view-once message' });
        }
    }
}

// ============================================
// PAIRING CODE FUNCTION
// ============================================

async function startBotWithPairingCode() {
    console.log('🚀 Starting SpeedX Bot with Pairing Code...');
    
    // Create auth folder if not exists
    if (!fs.existsSync('./auth')) fs.mkdirSync('./auth');
    
    const { state, saveCreds } = await useMultiFileAuthState(CONFIG.SESSION_FILE);
    
    sock = makeWASocket({
        auth: state,
        logger: Pino({ level: 'silent' }),
        printQRInTerminal: false, // We'll use pairing code instead
        browser: ['SpeedX Bot', 'Chrome', '1.0']
    });
    
    // Handle pairing code
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr && !sock.authState.creds.registered) {
            console.log('QR code generated, but we will use pairing code instead.');
        }
        
        if (connection === 'open') {
            console.log(`\n✅ ${CONFIG.BOT_NAME} is ONLINE!`);
            console.log(`👑 Owner: ${CONFIG.OWNER_NUMBER.split('@')[0]}`);
            console.log(`⚡ Bot ready! Send .menu to test.\n`);
        }
        
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) {
                console.log('🔄 Reconnecting in 5 seconds...');
                setTimeout(startBotWithPairingCode, 5000);
            } else {
                console.log('❌ Bot logged out. Please restart and get a new pairing code.');
            }
        }
        
        sock.ev.on('creds.update', saveCreds);
    });
    
    // Ask for phone number to generate pairing code
    console.log('\n📱 To connect your bot, you need to provide a phone number.');
    console.log('This number will be used to generate an 8-digit pairing code.');
    console.log('⚠️ Make sure this number is NOT already linked to WhatsApp Web.\n');
    
    // For Render, we can't read from stdin easily. So we'll use a different approach:
    // Generate pairing code using the owner's number directly.
    // We'll extract the number from CONFIG.OWNER_NUMBER
    const ownerNumberRaw = CONFIG.OWNER_NUMBER.split('@')[0];
    console.log(`📞 Using owner number: ${ownerNumberRaw}`);
    console.log('⏳ Requesting pairing code...');
    
    // Request pairing code
    const code = await sock.requestPairingCode(ownerNumberRaw);
    console.log(`\n🔐 YOUR 8-DIGIT PAIRING CODE: ${code}\n`);
    console.log('📱 How to use:');
    console.log('1. Open WhatsApp on your phone');
    console.log('2. Go to Settings → Linked Devices → Link a Device');
    console.log('3. Tap "Link with phone number" (or "Pair with code")');
    console.log(`4. Enter this code: ${code}`);
    console.log('5. Wait a few seconds, bot will connect automatically!\n');
    
    // Also save code to a file for Render logs
    fs.writeFileSync('./pairing-code.txt', `Your pairing code: ${code}\nUse it within 5 minutes.`);
    console.log('💾 Pairing code also saved to pairing-code.txt');
}

// ============================================
// MESSAGE HANDLERS (after connection)
// ============================================

async function setupMessageHandlers(sock) {
    // Handle incoming messages
    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        
        const from = msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const sender = isGroup ? msg.key.participant : from;
        
        // Store message for recovery
        if (autoRecoverEnabled && msg.message) {
            messageCache.set(msg.key.id, {
                id: msg.key.id,
                from: sender,
                content: msg.message,
                timestamp: Date.now()
            });
            if (messageCache.size > 500) {
                const oldest = Array.from(messageCache.keys())[0];
                messageCache.delete(oldest);
            }
        }
        
        // Handle commands
        const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text;
        if (text && text.startsWith(CONFIG.PREFIX)) {
            const args = text.slice(CONFIG.PREFIX.length).trim().split(/ +/);
            const command = args.shift().toLowerCase();
            
            const publicCommands = ['menu', 'ping', 'owner'];
            if (!publicCommands.includes(command) && !isAllowed(sender)) {
                await sock.sendMessage(from, { text: `❌ Access Denied!\nContact owner: ${CONFIG.OWNER_NUMBER.split('@')[0]}` });
                return;
            }
            
            await handleCommand(sock, msg, command, args, { isGroup, sender, isOwner: sender === CONFIG.OWNER_NUMBER });
        }
    });
    
    // Handle deleted messages
    sock.ev.on('messages.update', async (updates) => {
        for (const update of updates) {
            if (update.update.messageStubType === 0 && update.update.messageStubParameters && autoRecoverEnabled) {
                const deletedId = update.key.id;
                const cached = messageCache.get(deletedId);
                if (cached) {
                    let content = cached.content?.conversation || cached.content?.extendedTextMessage?.text || '[Media]';
                    await sock.sendMessage(update.key.remoteJid, {
                        text: `📎 *Message Recovered*\n👤 ${cached.from.split('@')[0]}\n💬 ${content}\n⏰ ${moment(cached.timestamp).format('HH:mm:ss')}`
                    });
                }
            }
        }
    });
    
    // Handle status updates (auto view & like)
    sock.ev.on('messages.upsert', async ({ messages }) => {
        for (const msg of messages) {
            if (msg.key.remoteJid === 'status@broadcast') {
                if (autoViewEnabled) {
                    await sock.readMessages([msg.key]);
                    console.log('👁️ Viewed a status');
                }
                if (autoLikeEnabled) {
                    await sock.sendMessage(msg.key.remoteJid, {
                        react: { text: '🔥', key: msg.key }
                    });
                }
            }
        }
    });
}

// ============================================
// START BOT
// ============================================

console.log(`
╔═══════════════════════════════════════╗
║     🚀 SPEEDX WHATSAPP BOT v2.0      ║
║     Pairing Code Version             ║
║     Owner: 237651707126              ║
╚═══════════════════════════════════════╝
`);

// Start the bot with pairing code
startBotWithPairingCode().then(async (sockInstance) => {
    // After pairing, set up handlers
    if (sockInstance) {
        await setupMessageHandlers(sockInstance);
    }
}).catch(err => {
    console.error('Failed to start:', err);
});
