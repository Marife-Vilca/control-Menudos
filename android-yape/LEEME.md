# Yapes VC — la app que lee los Yapes

Esta app va **solo en el celular de Especial** (el celular donde llegan los Yapes).
Lee las notificaciones de **Yape y de nada más** y las manda a la app de Virgen de Chapi.
Así, en Especial → Yapes, cada Yape sale con "📲 Llegó al Yape" y Especial solo toca **Confirmar**.

- Funciona solo en **Android** (iPhone no deja leer notificaciones).
- No está en Play Store: se instala con el archivo **APK**.
- Entra con el **usuario Especial**. Ningún otro usuario puede usarla.
- No guarda la contraseña, solo la sesión, cifrada en el celular.
- Si no hay internet, guarda los Yapes y los manda solos cuando vuelve.

## Antes de instalar

En Supabase → SQL Editor, corre `app/supabase/migrations/0014_yape_notificaciones.sql`
(y antes las que falten, en orden).

## Instalar (elige una forma)

**A. Con el archivo APK (lo más fácil)**
1. Pasa el archivo `android-yape/YapesVC.apk` al celular de Especial (por cable, WhatsApp o Google Drive).
2. Ábrelo en el celular. Si pregunta, deja que se puedan instalar apps de "fuentes desconocidas" para esa app (Archivos, WhatsApp o Drive).
3. Toca **Instalar**.

**B. Con Android Studio y cable**
1. Abre la carpeta `android-yape` en Android Studio.
2. Conecta el celular con el cable (con "Depuración USB" activada).
3. Dale al botón ▶ (Run).

Si cambias el código y quieres un APK nuevo: en Android Studio, *Build → Build APK(s)*.
El archivo sale en `android-yape/app/build/outputs/apk/debug/app-debug.apk`.

## Primera vez en el celular

1. Abre **Yapes VC** y entra con el usuario y la contraseña de **Especial**.
2. Toca **Dar permiso** y activa **Yapes VC** en "Acceso a notificaciones". Android avisa que la app puede leer notificaciones: la app solo mira las de Yape.
3. Toca **Abrir ahorro de batería**, busca **Yapes VC** y elige **No optimizar** (o "Sin restricciones"). Si no, el celular puede dormir la app y dejar de leer.
4. Listo: la pantalla dice **"Leyendo Yapes ✓"**. No hace falta tenerla abierta.

En la pantalla se ven los últimos 10 Yapes: ✓ = ya se mandó, ⏳ = esperando internet.

## Cómo se une cada Yape con su cliente

- La app busca el nombre del Yape en los nombres de Yape de cada cliente (Mercado → Clientes; pueden ser uno o dos). No importan tildes ni mayúsculas, y sirve aunque Yape corte el nombre.
- Luego busca un Yape por confirmar de ese cliente con el **mismo monto** (de ese día o los 2 anteriores).
- Si no sabe de quién es, sale en Especial → Yapes → **"Llegaron al celular sin venta"**: elige el cliente en "Es de…" y la app **aprende** ese nombre para la próxima.

## Importante

La forma de leer el texto de la notificación está hecha a ciegas: hay que probarla con
**una notificación real de Yape**. Si un Yape no aparece, manda una captura de la notificación
(puedes tapar nombre y monto) para ajustarla.
