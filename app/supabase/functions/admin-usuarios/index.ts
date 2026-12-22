// Edge Function: admin-usuarios
// Crea y administra cuentas. Solo la puede usar una admin activa.
// La clave secreta (service role) la pone Supabase en el entorno de la función:
// nunca va en la app ni en el repositorio.
import { createClient } from 'npm:@supabase/supabase-js@2';

// Debe coincidir con DOMINIO_USUARIOS en src/app/core/usuario.ts
const DOMINIO = 'usuarios.virgendechapi.invalid';
const PATRON_USUARIO = /^[a-z0-9._]{3,30}$/;
const ROLES = ['camal', 'mercado', 'especial', 'admin'];
const BAN_PERMANENTE = '876000h'; // ~100 años

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function responder(status: number, cuerpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

const error = (status: number, mensaje: string) => responder(status, { error: mensaje });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return error(405, 'Método no permitido.');

  const url = Deno.env.get('SUPABASE_URL');
  const secreta = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !secreta) return error(500, 'La función no está configurada.');

  const admin = createClient(url, secreta, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. ¿Quién llama? Se valida su sesión con Supabase Auth.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return error(401, 'Inicia sesión de nuevo.');
  const { data: quien, error: errQuien } = await admin.auth.getUser(token);
  if (errQuien || !quien.user) return error(401, 'Tu sesión venció. Inicia sesión de nuevo.');

  // 2. ¿Es admin activa?
  const { data: yo, error: errYo } = await admin
    .from('perfiles')
    .select('rol, activo')
    .eq('user_id', quien.user.id)
    .maybeSingle();
  if (errYo) {
    // Suele ser que falta el permiso de la migración 0012 (service_role sobre perfiles).
    console.error('admin-usuarios: no pude leer perfiles:', errYo.message);
    return error(500, 'La función no puede leer los perfiles. Corre la migración 0012_funcion_usuarios.sql en Supabase.');
  }
  if (!yo) {
    console.error('admin-usuarios: sin perfil para', quien.user.id);
    return error(403, 'Tu cuenta no tiene perfil. Revisa la tabla perfiles en Supabase.');
  }
  if (yo.rol !== 'admin' || !yo.activo) {
    console.error('admin-usuarios: no es admin activa:', yo.rol, yo.activo);
    return error(403, 'Solo la administradora puede hacer esto.');
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return error(400, 'Datos inválidos.');
  }

  const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  switch (body.accion) {
    case 'crear': {
      const nombre = texto(body.nombre);
      const usuario = texto(body.usuario).toLowerCase();
      const clave = typeof body.clave === 'string' ? body.clave : '';
      const rol = texto(body.rol);
      if (!nombre) return error(400, 'Escribe el nombre.');
      if (!PATRON_USUARIO.test(usuario)) return error(400, 'Usuario inválido: de 3 a 30 letras o números, sin espacios.');
      if (clave.length < 6) return error(400, 'La contraseña debe tener al menos 6 caracteres.');
      if (!ROLES.includes(rol)) return error(400, 'Rol inválido.');

      const { data: existe } = await admin.from('perfiles').select('user_id').eq('usuario', usuario).maybeSingle();
      if (existe) return error(409, `Ya existe alguien con el usuario "${usuario}".`);

      const { data: creado, error: errCrear } = await admin.auth.admin.createUser({
        email: `${usuario}@${DOMINIO}`,
        password: clave,
        email_confirm: true,
        user_metadata: { nombre },
      });
      if (errCrear || !creado.user) {
        const msg = errCrear?.message ?? '';
        if (/already|registered|exists/i.test(msg)) return error(409, `Ya existe alguien con el usuario "${usuario}".`);
        if (/password/i.test(msg)) return error(400, 'La contraseña es muy débil. Usa una más larga.');
        return error(500, `No se pudo crear la cuenta: ${msg}`);
      }

      const { error: errPerfil } = await admin
        .from('perfiles')
        .insert({ user_id: creado.user.id, nombre, rol, usuario, activo: true });
      if (errPerfil) {
        await admin.auth.admin.deleteUser(creado.user.id); // no dejar cuentas sin perfil
        return error(500, 'No se pudo guardar el perfil. Inténtalo otra vez.');
      }
      return responder(200, { ok: true, user_id: creado.user.id });
    }

    case 'actualizar': {
      const userId = texto(body.user_id);
      if (!userId) return error(400, 'Falta el usuario.');
      const cambios: Record<string, unknown> = {};
      if (body.nombre !== undefined) {
        const nombre = texto(body.nombre);
        if (!nombre) return error(400, 'Escribe el nombre.');
        cambios.nombre = nombre;
      }
      if (body.rol !== undefined) {
        if (!ROLES.includes(texto(body.rol))) return error(400, 'Rol inválido.');
        cambios.rol = texto(body.rol);
      }
      if (body.activo !== undefined) {
        if (typeof body.activo !== 'boolean') return error(400, 'Dato inválido.');
        cambios.activo = body.activo;
      }
      if (Object.keys(cambios).length === 0) return error(400, 'No hay nada que cambiar.');

      // Para no quedarse fuera: la admin no se puede quitar su propio acceso.
      if (userId === quien.user.id && (cambios.activo === false || (cambios.rol && cambios.rol !== 'admin'))) {
        return error(400, 'No puedes quitarte tu propio acceso de admin.');
      }

      const { data: fila, error: errUpd } = await admin
        .from('perfiles')
        .update(cambios)
        .eq('user_id', userId)
        .select('user_id')
        .maybeSingle();
      if (errUpd) return error(500, 'No se pudo guardar el cambio.');
      if (!fila) return error(404, 'No encontré a esa persona.');

      if (typeof cambios.activo === 'boolean') {
        const { error: errBan } = await admin.auth.admin.updateUserById(userId, {
          ban_duration: cambios.activo ? 'none' : BAN_PERMANENTE,
        });
        if (errBan) return error(500, 'Se guardó el estado, pero no se pudo bloquear o desbloquear la cuenta.');
      }
      return responder(200, { ok: true });
    }

    case 'clave': {
      const userId = texto(body.user_id);
      const clave = typeof body.clave === 'string' ? body.clave : '';
      if (!userId) return error(400, 'Falta el usuario.');
      if (clave.length < 6) return error(400, 'La contraseña debe tener al menos 6 caracteres.');
      const { error: errClave } = await admin.auth.admin.updateUserById(userId, { password: clave });
      if (errClave) return error(500, 'No se pudo cambiar la contraseña.');
      return responder(200, { ok: true });
    }

    default:
      return error(400, 'Acción desconocida.');
  }
});
