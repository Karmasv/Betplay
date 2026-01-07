// Archivo para manejar la conexión a Supabase
const { createClient } = require('@supabase/supabase-js');

let supabaseClient = null;

module.exports = {
    initSupabase: function(url, key) {
        if (!url || !key) {
            throw new Error('URL y clave de Supabase son requeridas');
        }
        
        supabaseClient = createClient(url, key);
        return supabaseClient;
    },
    
    getSupabase: function() {
        if (!supabaseClient) {
            throw new Error('Supabase no ha sido inicializado. Llama a initSupabase primero.');
        }
        return supabaseClient;
    },
    
    // Función para verificar conexión
    testConnection: async function() {
        try {
            const client = this.getSupabase();
            const { error } = await client.from('_dummy').select('*').limit(1);
            
            // Si no hay error o es el error esperado de tabla inexistente
            if (!error || error.message.includes('relation "_dummy" does not exist')) {
                return { success: true, message: 'Conexión exitosa a Supabase' };
            }
            
            return { success: false, error: error.message };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }
};
