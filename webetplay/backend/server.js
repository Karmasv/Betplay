require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuración
app.use(cors({
    origin: ['https://betplay-mu.vercel.app', 'http://localhost:8080'],
    credentials: true
}));
app.use(express.json());

// ==================== RUTAS ====================

// 1. Página principal
app.get('/', (req, res) => {
    res.json({ 
        status: '✅ FUNCIONANDO',
        app: 'Backend Liga BetPlay',
        version: '1.0.0',
        timestamp: new Date().toISOString()
    });
});

// 2. Health check
app.get('/health', (req, res) => {
    res.json({ 
        healthy: true,
        environment: process.env.NODE_ENV || 'development'
    });
});

// 3. Login con Discord
app.get('/auth/discord', (req, res) => {
    const clientId = process.env.DISCORD_CLIENT_ID;
    const redirectUri = encodeURIComponent(process.env.DISCORD_REDIRECT_URI);
    
    const discordUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=identify`;
    
    console.log('🔗 Redirigiendo a Discord:', discordUrl);
    res.redirect(discordUrl);
});

// 4. Callback de Discord
app.get('/auth/discord/callback', async (req, res) => {
    try {
        console.log('📥 Callback recibido de Discord');
        
        const { code, error } = req.query;
        
        if (error) {
            console.error('Error de Discord:', error);
            return res.redirect(`https://betplay-mu.vercel.app/admin_panel.html?error=${error}`);
        }
        
        if (!code) {
            return res.redirect('https://betplay-mu.vercel.app/admin_panel.html?error=no_code');
        }
        
        // 1. Obtener token de acceso
        const tokenResponse = await axios.post(
            'https://discord.com/api/oauth2/token',
            new URLSearchParams({
                client_id: process.env.DISCORD_CLIENT_ID,
                client_secret: process.env.DISCORD_CLIENT_SECRET,
                grant_type: 'authorization_code',
                code: code,
                redirect_uri: process.env.DISCORD_REDIRECT_URI,
                scope: 'identify'
            }),
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            }
        );
        
        const accessToken = tokenResponse.data.access_token;
        
        if (!accessToken) {
            console.error('No se obtuvo access token');
            return res.redirect('https://betplay-mu.vercel.app/admin_panel.html?error=no_token');
        }
        
        // 2. Obtener información del usuario
        const userResponse = await axios.get('https://discord.com/api/users/@me', {
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });
        
        const user = userResponse.data;
        console.log('👤 Usuario de Discord:', user.username);
        
        // 3. Verificar si es administrador (AGREGA TU ID AQUÍ)
        const ADMINS = ['795019534636810291']; // TU ID DE DISCORD
        
        if (!ADMINS.includes(user.id)) {
            console.log('❌ Usuario no autorizado:', user.id);
            return res.redirect('https://betplay-mu.vercel.app/admin_panel.html?error=not_authorized');
        }
        
        // 4. Preparar datos del usuario
        const userData = {
            id: user.id,
            username: user.username,
            discriminator: user.discriminator,
            avatar: user.avatar 
                ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png`
                : `https://cdn.discordapp.com/embed/avatars/${user.discriminator % 5}.png`
        };
        
        // 5. Redirigir al frontend
        const encodedUser = encodeURIComponent(JSON.stringify(userData));
        const redirectUrl = `https://betplay-mu.vercel.app/admin_panel.html?auth=success&user=${encodedUser}`;
        
        console.log('✅ Autenticación exitosa. Redirigiendo...');
        res.redirect(redirectUrl);
        
    } catch (error) {
        console.error('🔥 Error en callback:', error.message);
        res.redirect('https://betplay-mu.vercel.app/admin_panel.html?error=auth_failed');
    }
});

// 5. API de prueba
app.get('/api/test', (req, res) => {
    res.json({
        message: 'API funcionando',
        config: {
            hasDiscordConfig: !!process.env.DISCORD_CLIENT_ID,
            node: process.version,
            environment: process.env.NODE_ENV
        }
    });
});

// ==================== INICIAR SERVIDOR ====================
app.listen(PORT, () => {
    console.log(`
    ⚽  BACKEND LIGA BETPLAY
    🚀  URL: http://localhost:${PORT}
    📅  ${new Date().toLocaleString()}
    `);
});