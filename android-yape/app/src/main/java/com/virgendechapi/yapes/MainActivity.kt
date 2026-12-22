package com.virgendechapi.yapes

import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.NotificationManagerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val Morado = Color(0xFF3B2F8F)
private val MoradoOscuro = Color(0xFF1B1550)
private val Lila = Color(0xFFC9BEFF)
private val Verde = Color(0xFF0F6553)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val sesion = Sesion(applicationContext)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Morado, onPrimary = Color.White, secondary = Lila)) {
                var conSesion by remember { mutableStateOf(sesion.activa) }
                Surface(Modifier.fillMaxSize(), color = Color(0xFFF4F2FC)) {
                    if (conSesion) Principal(sesion) { sesion.salir(); Cola.borrar(applicationContext); conSesion = false }
                    else Entrar(sesion) { conSesion = true; EnviarWorker.programar(applicationContext) }
                }
            }
        }
    }

    fun permisoActivo(): Boolean =
        NotificationManagerCompat.getEnabledListenerPackages(this).contains(packageName)

    fun abrirPermiso() {
        val i = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            val detalle = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, ComponentName(this, EscuchaYape::class.java).flattenToString())
            try { startActivity(detalle); return } catch (_: Exception) { }
        }
        startActivity(i)
    }

    fun abrirBateria() {
        try { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
        catch (_: Exception) { startActivity(Intent(Settings.ACTION_SETTINGS)) }
    }
}

@Composable
private fun Entrar(sesion: Sesion, alEntrar: () -> Unit) {
    var usuario by remember { mutableStateOf("") }
    var clave by remember { mutableStateOf("") }
    var ver by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var cargando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()

    fun entrar() {
        if (cargando) return
        cargando = true; error = null
        alcance.launch {
            try {
                withContext(Dispatchers.IO) { Supabase(sesion).entrar(usuario, clave) }
                alEntrar()
            } catch (e: ErrorSupabase) { error = e.message } finally { cargando = false }
        }
    }

    Column(
        Modifier.fillMaxSize().background(Morado).verticalScroll(rememberScrollState()).padding(24.dp).systemBarsPadding(),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Spacer(Modifier.height(24.dp))
        Text("Yapes VC", color = Lila, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        Text("Iniciar sesión", color = Color.White, fontSize = 34.sp, fontWeight = FontWeight.Bold)
        Text("Entra con el usuario de Especial. Esta app solo lee los Yapes que llegan a este celular.", color = Color.White.copy(alpha = 0.8f), fontSize = 16.sp)
        CampoGrande("Usuario", usuario, { usuario = it.lowercase().replace(" ", "") }, KeyboardType.Ascii, ImeAction.Next)
        CampoGrande("Contraseña", clave, { clave = it }, KeyboardType.Password, ImeAction.Done,
            oculto = !ver, alListo = { entrar() },
            final = { TextButton(onClick = { ver = !ver }) { Text(if (ver) "Ocultar" else "Ver", color = Color.White) } })
        error?.let {
            Text(it, color = Color(0xFF8A2252), fontSize = 16.sp, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.fillMaxWidth().background(Color(0xFFFCE7F0), RoundedCornerShape(16.dp)).padding(14.dp))
        }
        Button(
            onClick = { entrar() }, enabled = !cargando,
            modifier = Modifier.fillMaxWidth().height(64.dp), shape = RoundedCornerShape(32.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Lila, contentColor = MoradoOscuro),
        ) { Text(if (cargando) "Entrando…" else "Entrar", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold) }
    }
}

@Composable
private fun CampoGrande(
    etiqueta: String, valor: String, alCambiar: (String) -> Unit, teclado: KeyboardType, accion: ImeAction,
    oculto: Boolean = false, alListo: () -> Unit = {}, final: (@Composable () -> Unit)? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(etiqueta, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        OutlinedTextField(
            value = valor, onValueChange = alCambiar, singleLine = true,
            textStyle = LocalTextStyle.current.copy(fontSize = 18.sp, color = Color.White),
            visualTransformation = if (oculto) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardOptions = KeyboardOptions(keyboardType = teclado, imeAction = accion, autoCorrectEnabled = false),
            keyboardActions = KeyboardActions(onDone = { alListo() }),
            trailingIcon = final,
            shape = RoundedCornerShape(30.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = Color(0xFF2A2170), unfocusedContainerColor = Color(0xFF2A2170),
                focusedBorderColor = Lila, unfocusedBorderColor = Color.Transparent, cursorColor = Color.White,
            ),
            modifier = Modifier.fillMaxWidth().heightIn(min = 60.dp),
        )
    }
}

@Composable
private fun Principal(sesion: Sesion, alSalir: () -> Unit) {
    val act = androidx.compose.ui.platform.LocalContext.current as MainActivity
    var permiso by remember { mutableStateOf(act.permisoActivo()) }
    var lista by remember { mutableStateOf(Cola.todos(act)) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        permiso = act.permisoActivo()
        lista = Cola.todos(act)
        EnviarWorker.programar(act)
    }
    val hora = remember { DateTimeFormatter.ofPattern("dd/MM HH:mm").withZone(ZoneId.systemDefault()) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).systemBarsPadding().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Text("Hola, ${sesion.nombre ?: "Especial"}", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = MoradoOscuro)

        if (permiso) {
            Tarjeta(Color(0xFFE1F3EE)) {
                Text("Leyendo Yapes ✓", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Verde)
                Text("Cada Yape que llegue a este celular se manda solo a la app. No hace falta abrir esta app.", fontSize = 16.sp, color = Verde)
            }
        } else {
            Tarjeta(Color(0xFFF8F1E6)) {
                Text("Falta un permiso", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF6B5430))
                Text("Para leer los Yapes, Android tiene que dejar que esta app vea las notificaciones. Solo se leen las de Yape.", fontSize = 16.sp, color = Color(0xFF6B5430))
                BotonGrande("Dar permiso") { act.abrirPermiso() }
            }
        }

        Tarjeta(Color.White) {
            Text("Para que no se duerma", fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Text("Quita el ahorro de batería para \"Yapes VC\" (elige \"No optimizar\" o \"Sin restricciones\").", fontSize = 15.sp)
            OutlinedButton(onClick = { act.abrirBateria() }, modifier = Modifier.fillMaxWidth().height(56.dp), shape = RoundedCornerShape(28.dp)) {
                Text("Abrir ahorro de batería", fontSize = 17.sp)
            }
        }

        Text("Últimos Yapes", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = MoradoOscuro)
        if (lista.isEmpty()) Text("Todavía no llegó ningún Yape.", fontSize = 16.sp, color = Color(0xFF5B6178))
        lista.take(10).forEach { y ->
            Row(
                Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(16.dp)).padding(14.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Column(Modifier.weight(1f)) {
                    Text(y.nombre, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    Text(hora.format(Instant.parse(y.recibidoEn)), fontSize = 13.sp, color = Color(0xFF5B6178))
                }
                Text("S/ %.2f".format(y.monto), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
                Text(if (y.enviado) "✓" else "⏳", fontSize = 20.sp, color = if (y.enviado) Verde else Color(0xFF6B5430))
            }
        }
        if (lista.any { !it.enviado }) Text("⏳ = esperando internet. Se manda solo.", fontSize = 14.sp, color = Color(0xFF5B6178))

        Spacer(Modifier.height(8.dp))
        OutlinedButton(onClick = alSalir, modifier = Modifier.fillMaxWidth().height(56.dp), shape = RoundedCornerShape(28.dp)) {
            Text("Salir", fontSize = 17.sp, color = Color(0xFFA12F63))
        }
    }
}

@Composable
private fun Tarjeta(fondo: Color, contenido: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().background(fondo, RoundedCornerShape(20.dp)).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp), content = contenido,
    )
}

@Composable
private fun BotonGrande(texto: String, alTocar: () -> Unit) {
    Button(onClick = alTocar, modifier = Modifier.fillMaxWidth().height(64.dp), shape = RoundedCornerShape(32.dp)) {
        Text(texto, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
    }
}
