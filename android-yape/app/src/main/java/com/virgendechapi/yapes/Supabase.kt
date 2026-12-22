package com.virgendechapi.yapes

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class ErrorSupabase(mensaje: String, val sinInternet: Boolean = false) : Exception(mensaje)

/**
 * Habla con Supabase con la publishable key y la sesión de Especial.
 * La base de datos solo deja guardar Yapes a la cuenta Especial (RLS).
 */
class Supabase(private val sesion: Sesion) {

    /** "rosa" → rosa@usuarios.virgendechapi.invalid · si ya tiene @, se usa tal cual. */
    fun correoDe(usuario: String): String? {
        val u = usuario.trim().lowercase()
        if (u.contains('@')) return u
        return if (Regex("^[a-z0-9._]{3,30}$").matches(u)) "$u@${Config.DOMINIO_USUARIOS}" else null
    }

    fun entrar(usuario: String, clave: String) {
        val correo = correoDe(usuario) ?: throw ErrorSupabase("Escribe tu usuario: solo letras, números, punto o guion bajo.")
        if (clave.isEmpty()) throw ErrorSupabase("Escribe tu contraseña.")
        val r = pedir("POST", "/auth/v1/token?grant_type=password", JSONObject().put("email", correo).put("password", clave).toString(), token = null)
        if (r.codigo == 400 || r.codigo == 401) throw ErrorSupabase("Usuario o contraseña incorrectos.")
        if (r.codigo !in 200..299) throw ErrorSupabase("No se pudo entrar (${r.codigo}).")
        guardarTokens(JSONObject(r.cuerpo))
        val userId = JSONObject(r.cuerpo).getJSONObject("user").getString("id")

        // Solo la cuenta Especial puede usar esta app.
        val p = pedir("GET", "/rest/v1/perfiles?select=nombre,rol,activo&user_id=eq.$userId", null, sesion.accessToken)
        val fila = JSONArray(p.cuerpo.ifBlank { "[]" }).optJSONObject(0)
        if (fila == null || fila.optString("rol") != "especial" || !fila.optBoolean("activo")) {
            sesion.salir()
            throw ErrorSupabase("Esta app es solo para la cuenta Especial.")
        }
        sesion.nombre = fila.optString("nombre", "Especial")
    }

    /** Manda los Yapes. Si la misma notificación ya se mandó (misma clave), no se cuenta dos veces. */
    fun enviar(items: List<ItemCola>) {
        if (items.isEmpty()) return
        val filas = JSONArray()
        items.forEach {
            filas.put(JSONObject().put("clave", it.clave).put("nombre_yape", it.nombre).put("monto", it.monto)
                .put("texto_original", it.texto).put("recibido_en", it.recibidoEn))
        }
        val r = pedir("POST", "/rest/v1/yape_notificaciones?on_conflict=clave", filas.toString(), tokenVigente(),
            extra = mapOf("Prefer" to "resolution=ignore-duplicates,return=minimal"))
        if (r.codigo == 401) throw ErrorSupabase("Tu sesión venció. Entra otra vez.")
        if (r.codigo !in 200..299) throw ErrorSupabase("Supabase respondió ${r.codigo}: ${r.cuerpo.take(200)}")
    }

    private fun tokenVigente(): String {
        val ahora = System.currentTimeMillis()
        if (sesion.accessToken != null && sesion.venceEn - 60_000 > ahora) return sesion.accessToken!!
        val refresh = sesion.refreshToken ?: throw ErrorSupabase("Entra con tu usuario Especial.")
        val r = pedir("POST", "/auth/v1/token?grant_type=refresh_token", JSONObject().put("refresh_token", refresh).toString(), null)
        if (r.codigo == 400 || r.codigo == 401) throw ErrorSupabase("Tu sesión venció. Entra otra vez.")
        if (r.codigo !in 200..299) throw ErrorSupabase("No se pudo renovar la sesión (${r.codigo}).")
        guardarTokens(JSONObject(r.cuerpo))
        return sesion.accessToken!!
    }

    private fun guardarTokens(j: JSONObject) {
        sesion.accessToken = j.getString("access_token")
        sesion.refreshToken = j.getString("refresh_token")
        sesion.venceEn = System.currentTimeMillis() + j.optLong("expires_in", 3600) * 1000
    }

    private data class Respuesta(val codigo: Int, val cuerpo: String)

    private fun pedir(metodo: String, ruta: String, cuerpo: String?, token: String?, extra: Map<String, String> = emptyMap()): Respuesta {
        try {
            val c = URL(Config.SUPABASE_URL + ruta).openConnection() as HttpURLConnection
            c.requestMethod = metodo
            c.connectTimeout = 15_000
            c.readTimeout = 20_000
            c.setRequestProperty("apikey", Config.PUBLISHABLE_KEY)
            c.setRequestProperty("Content-Type", "application/json")
            if (token != null) c.setRequestProperty("Authorization", "Bearer $token")
            extra.forEach { (k, v) -> c.setRequestProperty(k, v) }
            if (cuerpo != null) {
                c.doOutput = true
                c.outputStream.use { it.write(cuerpo.toByteArray()) }
            }
            val codigo = c.responseCode
            val texto = (if (codigo in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            c.disconnect()
            return Respuesta(codigo, texto)
        } catch (e: IOException) {
            throw ErrorSupabase("Sin internet. Se manda cuando vuelva.", sinInternet = true)
        }
    }
}
