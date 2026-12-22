package com.virgendechapi.yapes

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

/** Manda a Supabase los Yapes pendientes. Si falla, Android lo reintenta solo cuando haya internet. */
class EnviarWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val sesion = Sesion(applicationContext)
        if (!sesion.activa) return@withContext Result.success() // sin sesión: espera a que Especial entre
        val pendientes = Cola.pendientes(applicationContext)
        if (pendientes.isEmpty()) return@withContext Result.success()
        try {
            Supabase(sesion).enviar(pendientes)
            Cola.marcarEnviados(applicationContext, pendientes.map { it.clave }.toSet())
            Result.success()
        } catch (e: ErrorSupabase) {
            if (runAttemptCount < 20) Result.retry() else Result.failure()
        }
    }

    companion object {
        fun programar(context: Context) {
            val pedido = OneTimeWorkRequestBuilder<EnviarWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("enviar_yapes", ExistingWorkPolicy.APPEND_OR_REPLACE, pedido)
        }
    }
}
