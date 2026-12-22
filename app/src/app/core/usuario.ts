/**
 * Las usuarias entran con un "usuario" (rosa, camal1...), no con correo.
 * Supabase necesita un correo, así que por dentro se usa uno interno
 * en un dominio que no puede recibir correos (.invalid está reservado).
 * Debe coincidir con DOMINIO en supabase/functions/admin-usuarios/index.ts.
 */
export const DOMINIO_USUARIOS = 'usuarios.virgendechapi.invalid';

/** 3 a 30 caracteres: letras minúsculas, números, punto o guion bajo. */
export const PATRON_USUARIO = /^[a-z0-9._]{3,30}$/;

export function normalizarUsuario(valor: string): string {
  return valor.trim().toLowerCase();
}

/**
 * Convierte lo escrito en el login en el correo para Supabase.
 * Si tiene "@" se usa tal cual (cuenta creada con correo real, como la admin).
 * Devuelve null si el usuario no es válido.
 */
export function usuarioAEmail(valor: string): string | null {
  const limpio = normalizarUsuario(valor);
  if (limpio.includes('@')) return limpio;
  return PATRON_USUARIO.test(limpio) ? `${limpio}@${DOMINIO_USUARIOS}` : null;
}
