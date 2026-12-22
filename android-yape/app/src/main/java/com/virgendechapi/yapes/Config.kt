package com.virgendechapi.yapes

/** Datos públicos del proyecto Supabase (los mismos que usa la app web). */
object Config {
    const val SUPABASE_URL = "https://yukjuikmyaclonlbddsk.supabase.co"

    /** Publishable key (sb_publishable_…): es pública. Nunca va aquí la clave secreta. */
    const val PUBLISHABLE_KEY = "sb_publishable_70j1FIJIpPtJ19EMSP5tSw_W3jcMzoZ"

    /** Igual que DOMINIO_USUARIOS en la app web: "rosa" → rosa@usuarios.virgendechapi.invalid */
    const val DOMINIO_USUARIOS = "usuarios.virgendechapi.invalid"

    /**
     * Paquete de la app Yape en Android. Solo se leen notificaciones de este paquete
     * (o de otro cuyo nombre lleve "yape", por si el BCP lo cambia). Todo lo demás se ignora.
     */
    const val PAQUETE_YAPE = "com.bcp.innovacxion.yapeapp"

    fun esYape(paquete: String): Boolean =
        paquete == PAQUETE_YAPE || paquete.lowercase().contains("yape")
}
