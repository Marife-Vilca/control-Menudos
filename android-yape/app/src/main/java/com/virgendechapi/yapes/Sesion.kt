package com.virgendechapi.yapes

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/** La sesión de Especial, guardada cifrada en el celular. No se guarda la contraseña. */
class Sesion(context: Context) {
    private val prefs: SharedPreferences = EncryptedSharedPreferences.create(
        context,
        "sesion_cifrada",
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    var accessToken: String?
        get() = prefs.getString("access", null)
        set(v) = prefs.edit().putString("access", v).apply()
    var refreshToken: String?
        get() = prefs.getString("refresh", null)
        set(v) = prefs.edit().putString("refresh", v).apply()
    /** Hasta cuándo sirve el access token (milisegundos). */
    var venceEn: Long
        get() = prefs.getLong("vence", 0)
        set(v) = prefs.edit().putLong("vence", v).apply()
    var nombre: String?
        get() = prefs.getString("nombre", null)
        set(v) = prefs.edit().putString("nombre", v).apply()

    val activa: Boolean get() = refreshToken != null

    fun salir() = prefs.edit().clear().apply()
}
