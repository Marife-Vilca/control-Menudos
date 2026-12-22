package com.virgendechapi.yapes

/** Lo que se saca de una notificación de Yape. */
data class YapeLeido(val nombre: String, val monto: Double)

/**
 * Lee el nombre y el monto de una notificación de Yape.
 * Es tolerante: acepta "Juan Pérez te envió un pago por S/ 50.00",
 * "Juan Pérez te yapeó S/ 50", "Recibiste S/ 50.00 de Juan Pérez", etc.
 * Si la notificación no es de un pago recibido (por ejemplo "Yapeaste" o una promoción), devuelve null.
 */
object LectorYape {
    private val MONTO = Regex("""S/\.?\s*([0-9][0-9.,]*)""", RegexOption.IGNORE_CASE)
    /** Lo que viene justo antes de "te envió", "te yapeó", etc. es el nombre. */
    private val VERBO = Regex("""\s+te\s+(?:ha\s+)?(?:envi[oó]|enviado|yape[oó]|pag[oó]|transfiri[oó])""", RegexOption.IGNORE_CASE)
    private val NOMBRE_DESPUES = Regex(
        """(?:recibiste|te\s+lleg[oó]|recibido).*?\bde\s+([^.!\n]{2,80}?)(?:\s+por\b|\s+con\b|[.!\n]|$)""",
        RegexOption.IGNORE_CASE,
    )
    private val ES_SALIDA = Regex("""\b(yapeaste|enviaste|pagaste|transferiste)\b""", RegexOption.IGNORE_CASE)
    private val ES_ENTRADA = Regex("""te\s+(?:ha\s+)?(?:envi|yape|pag|transfiri)|recibiste|te\s+lleg""", RegexOption.IGNORE_CASE)

    fun leer(titulo: String?, texto: String?): YapeLeido? {
        val todo = listOfNotNull(titulo, texto).joinToString(". ").replace(Regex("""\s+"""), " ").trim()
        if (todo.isEmpty() || ES_SALIDA.containsMatchIn(todo) || !ES_ENTRADA.containsMatchIn(todo)) return null
        val monto = MONTO.find(todo)?.groupValues?.get(1)?.let(::numero) ?: return null
        if (monto <= 0) return null
        val nombre = (nombreAntes(todo) ?: NOMBRE_DESPUES.find(todo)?.groupValues?.get(1))
            ?.let(::limpiarNombre)
            ?.takeIf { it.length >= 2 }
            ?: return null
        return YapeLeido(nombre, monto)
    }

    /** Toma el texto antes del verbo y se queda con el último tramo después de "!" o ":". */
    private fun nombreAntes(todo: String): String? {
        val m = VERBO.find(todo) ?: return null
        val antes = todo.substring(0, m.range.first)
        val tramo = antes.split('!', ':').last().trim()
        // "Confirmación de Pago. Rosa" → "Rosa" (solo si lo de antes del punto es un título conocido)
        val sinTitulo = tramo.replace(Regex("""^(?:confirmaci[oó]n de pago|pago recibido|yape)\.?\s+""", RegexOption.IGNORE_CASE), "")
        return sinTitulo.takeIf { it.length in 2..80 }
    }

    /** "1,250.50" → 1250.5 · "50" → 50 · "50,5" → 50.5 */
    fun numero(t: String): Double? {
        val s = t.trimEnd('.', ',')
        val limpio = when {
            s.contains('.') && s.contains(',') -> s.replace(",", "")
            s.contains(',') -> if (Regex(""",\d{1,2}$""").containsMatchIn(s)) s.replace(',', '.') else s.replace(",", "")
            else -> s
        }
        return limpio.toDoubleOrNull()
    }

    private fun limpiarNombre(n: String): String =
        n.replace(Regex("""^(?:yape!?|¡?yape\s*!?|confirmaci[oó]n de pago|pago recibido)\s*[:!-]?\s*""", RegexOption.IGNORE_CASE), "")
            .trim().trim('-', ':', '¡', '!').trim()
}
