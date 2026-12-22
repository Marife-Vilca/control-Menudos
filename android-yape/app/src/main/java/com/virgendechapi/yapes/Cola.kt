package com.virgendechapi.yapes

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Un Yape leído del celular, esperando para mandarse (o ya mandado). */
data class ItemCola(
    val clave: String,
    val nombre: String,
    val monto: Double,
    val texto: String,
    val recibidoEn: String,
    val enviado: Boolean = false,
)

/**
 * Cola guardada en un archivo del celular. Si no hay internet, los Yapes
 * se quedan aquí y se mandan después. Se guardan los últimos 50 para mostrarlos.
 */
object Cola {
    private const val MAXIMO = 50
    private fun archivo(c: Context) = File(c.filesDir, "cola_yapes.json")

    @Synchronized
    fun todos(c: Context): List<ItemCola> {
        val f = archivo(c)
        if (!f.exists()) return emptyList()
        return try {
            val a = JSONArray(f.readText())
            (0 until a.length()).map { i ->
                val o = a.getJSONObject(i)
                ItemCola(o.getString("clave"), o.getString("nombre"), o.getDouble("monto"), o.getString("texto"),
                    o.getString("recibidoEn"), o.optBoolean("enviado"))
            }
        } catch (e: Exception) { emptyList() }
    }

    /** Agrega un Yape. Si esa clave ya estaba, no lo repite. */
    @Synchronized
    fun agregar(c: Context, item: ItemCola): Boolean {
        val lista = todos(c)
        if (lista.any { it.clave == item.clave }) return false
        guardar(c, (listOf(item) + lista).take(MAXIMO))
        return true
    }

    @Synchronized
    fun pendientes(c: Context): List<ItemCola> = todos(c).filter { !it.enviado }

    @Synchronized
    fun marcarEnviados(c: Context, claves: Set<String>) {
        guardar(c, todos(c).map { if (it.clave in claves) it.copy(enviado = true) else it })
    }

    @Synchronized
    fun borrar(c: Context) { archivo(c).delete() }

    private fun guardar(c: Context, lista: List<ItemCola>) {
        val a = JSONArray()
        lista.forEach {
            a.put(JSONObject().put("clave", it.clave).put("nombre", it.nombre).put("monto", it.monto)
                .put("texto", it.texto).put("recibidoEn", it.recibidoEn).put("enviado", it.enviado))
        }
        val tmp = File(c.filesDir, "cola_yapes.tmp")
        tmp.writeText(a.toString())
        tmp.renameTo(archivo(c))
    }
}
