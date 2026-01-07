require('dotenv').config();
const express = require('express');
const session = require('express-session');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const path = require('path');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:8080';

// Middleware
app.use(cors({
    origin: FRONTEND_URL,
    credentials: true
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

app.use(session({
    secret: process.env.SESSION_SECRET || 'liga-haxball-secret-key-2025',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// IDs de administradores autorizados
const AUTHORIZED_ADMINS = [
    '795019534636810291',
    '1241394837349994567'
];

function requireAdmin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: 'No autenticado' });
    }
    
    if (!AUTHORIZED_ADMINS.includes(req.session.user.id)) {
        return res.status(403).json({ error: 'No autorizado' });
    }
    
    next();
}

// ==================== RUTAS ====================

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/admin_panel.html'));
});

// Ruta para iniciar login con Discord
app.get('/auth/discord', (req, res) => {
    const clientId = process.env.DISCORD_CLIENT_ID;
    const redirectUri = encodeURIComponent(process.env.DISCORD_REDIRECT_URI);
    const scope = encodeURIComponent('identify email');
    
    const discordAuthUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}`;
    
    res.redirect(discordAuthUrl);
});

// Ruta de callback después de Discord
app.get('/auth/discord/callback', async (req, res) => {
    try {
        const { code } = req.query;
        
        if (!code) {
            return res.redirect(`${FRONTEND_URL}/admin?error=no_code`);
        }
        
        const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                client_id: process.env.DISCORD_CLIENT_ID,
                client_secret: process.env.DISCORD_CLIENT_SECRET,
                grant_type: 'authorization_code',
                code: code,
                redirect_uri: process.env.DISCORD_REDIRECT_URI
            })
        });
        
        const tokenData = await tokenResponse.json();
        
        const userResponse = await fetch('https://discord.com/api/users/@me', {
            headers: {
                'Authorization': `Bearer ${tokenData.access_token}`
            }
        });
        
        const user = await userResponse.json();
        
        if (!AUTHORIZED_ADMINS.includes(user.id)) {
            return res.redirect(`${FRONTEND_URL}/admin?error=not_authorized`);
        }
        
        req.session.user = {
            id: user.id,
            username: user.username,
            discriminator: user.discriminator,
            avatar: user.avatar ? 
                `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : 
                `https://cdn.discordapp.com/embed/avatars/${user.discriminator % 5}.png`,
            email: user.email
        };
        
        res.redirect(`${FRONTEND_URL}/admin`);
        
    } catch (error) {
        console.error('Error en callback de Discord:', error);
        res.redirect(`${FRONTEND_URL}/admin?error=auth_failed`);
    }
});

// API
app.get('/api/auth/check', (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ authenticated: false });
    }
    
    if (!AUTHORIZED_ADMINS.includes(req.session.user.id)) {
        return res.status(403).json({ authenticated: false, error: 'Not authorized' });
    }
    
    res.json({
        authenticated: true,
        user: req.session.user
    });
});

app.post('/api/auth/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.post('/api/config/supabase', requireAdmin, async (req, res) => {
    try {
        const { url, key } = req.body;
        
        if (!url || !key) {
            return res.status(400).json({ error: 'URL y clave requeridas' });
        }
        
        const supabase = createClient(url, key);
        const { error } = await supabase.from('_dummy').select('*').limit(1);
        
        if (error && !error.message.includes('relation "_dummy" does not exist')) {
            throw error;
        }
        
        req.session.supabaseConfig = {
            url: url,
            key: key.substring(0, 8) + '...' + key.substring(key.length - 4)
        };
        
        res.json({
            success: true,
            message: 'Configuración guardada y verificada',
            config: req.session.supabaseConfig
        });
        
    } catch (error) {
        console.error('Error configurando Supabase:', error);
        res.status(500).json({ error: 'Error al verificar credenciales de Supabase' });
    }
});

app.get('/api/config/supabase', requireAdmin, (req, res) => {
    res.json({
        config: req.session.supabaseConfig || null
    });
});

// Datos de ejemplo
app.get('/api/liga/tabla-d1', (req, res) => {
    res.json([
        { pos: 1, equipo: "Atlético Nacional", pj: 10, pg: 8, pe: 1, pp: 1, gf: 25, gc: 8, dg: 17, pts: 25 },
        { pos: 2, equipo: "Millonarios", pj: 10, pg: 7, pe: 2, pp: 1, gf: 22, gc: 10, dg: 12, pts: 23 },
        { pos: 3, equipo: "América de Cali", pj: 10, pg: 6, pe: 3, pp: 1, gf: 20, gc: 12, dg: 8, pts: 21 },
        { pos: 4, equipo: "Junior", pj: 10, pg: 5, pe: 4, pp: 1, gf: 18, gc: 11, dg: 7, pts: 19 },
        { pos: 5, equipo: "Santa Fe", pj: 10, pg: 5, pe: 3, pp: 2, gf: 16, gc: 10, dg: 6, pts: 18 }
    ]);
});

app.get('/api/liga/tabla-d2', (req, res) => {
    res.json([
        { pos: 1, equipo: "Deportivo Cali", pj: 10, pg: 7, pe: 2, pp: 1, gf: 21, gc: 9, dg: 12, pts: 23 },
        { pos: 2, equipo: "Medellín", pj: 10, pg: 6, pe: 3, pp: 1, gf: 19, gc: 11, dg: 8, pts: 21 },
        { pos: 3, equipo: "Tolima", pj: 10, pg: 5, pe: 4, pp: 1, gf: 17, gc: 12, dg: 5, pts: 19 },
        { pos: 4, equipo: "Once Caldas", pj: 10, pg: 4, pe: 5, pp: 1, gf: 15, gc: 13, dg: 2, pts: 17 },
        { pos: 5, equipo: "Pasto", pj: 10, pg: 3, pe: 6, pp: 1, gf: 12, gc: 14, dg: -2, pts: 15 }
    ]);
});

app.listen(PORT, () => {
    console.log(`🚀 Servidor backend corriendo en http://localhost:${PORT}`);
    console.log(`🌐 Frontend disponible en ${FRONTEND_URL}`);
    console.log(`🔐 Discord OAuth2 configurado`);
    console.log(`👑 Admins autorizados: ${AUTHORIZED_ADMINS.join(', ')}`);
});
