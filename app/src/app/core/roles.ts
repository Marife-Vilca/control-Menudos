export type Rol = 'camal' | 'mercado' | 'especial' | 'admin';

export interface RolInfo {
  id: Rol;
  nombre: string;
  descripcion: string;
  color: string;
}

export const ROLES: readonly RolInfo[] = [
  { id: 'camal', nombre: 'Camal', descripcion: 'Recojo y pesaje', color: '#2F6BDB' },
  { id: 'mercado', nombre: 'Mercado', descripcion: 'Ventas del puesto', color: '#7A56E0' },
  { id: 'especial', nombre: 'Especial', descripcion: 'Pedidos especiales', color: '#14866D' },
  { id: 'admin', nombre: 'Admin', descripcion: 'Cuentas y reportes', color: '#C2553D' },
];

export function esRol(valor: unknown): valor is Rol {
  return ROLES.some((r) => r.id === valor);
}

const ACCESOS: Record<Rol, readonly Rol[]> = {
  camal: ['mercado'],
  mercado: [],
  especial: [],
  admin: ['camal', 'mercado', 'especial'],
};

export function otrasSecciones(rol: Rol): readonly Rol[] {
  return ACCESOS[rol];
}

export function puedeEntrar(rol: Rol | null, seccion: Rol): boolean {
  return !!rol && (rol === seccion || ACCESOS[rol].includes(seccion));
}
