package com.virgendechapi.yapes

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.security.MessageDigest
import java.time.Instant

/**
 * Escucha las notificaciones del celular, pero solo mira las de Yape.
 * Las de cualquier otra app se ignoran al instante: no se leen ni se guardan.
 */
class EscuchaYape : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (!Config.esYape(sbn.packageName)) return
        procesar(sbn)
    }

    /** Al conectarse (por ejemplo después de reiniciar), revisa los Yapes que siguen en la barra. */
    override fun onListenerConnected() {
        try {
            activeNotifications?.filter { Config.esYape(it.packageName) }?.forEach { procesar(it) }
        } catch (_: Exception) { }
    }

    private fun procesar(sbn: StatusBarNotification) {
        val extras = sbn.notification.extras
        val titulo = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val texto = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()
        val leido = LectorYape.leer(titulo, texto) ?: return
        val original = listOfNotNull(titulo, texto).joinToString(" · ")
        val cuando = if (sbn.notification.`when` > 0) sbn.notification.`when` else sbn.postTime
        val item = ItemCola(
            clave = sha256("${sbn.packageName}|${sbn.key}|$cuando|$original"),
            nombre = leido.nombre,
            monto = leido.monto,
            texto = original,
            recibidoEn = Instant.ofEpochMilli(cuando).toString(),
        )
        if (Cola.agregar(applicationContext, item)) EnviarWorker.programar(applicationContext)
    }

    private fun sha256(t: String): String =
        MessageDigest.getInstance("SHA-256").digest(t.toByteArray()).joinToString("") { "%02x".format(it) }
}
