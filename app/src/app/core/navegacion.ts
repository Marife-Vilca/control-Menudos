import { Rol } from './roles';

export interface ItemMenu {
  ruta: string;          // relativa a la sección del rol ('' = inicio)
  texto: string;
  icono: string;
  grupo?: string;        // en el menú del celular: título de grupo (AJUSTES, CONTROL)
  insignia?: string;     // clave de un contador (ver InsigniasService)
}

export interface Tema {
  c: string; cd: string; cs: string; ct: string; cta: string; ctb: string;
  line: string; line2: string; field: string; fondo: string;
}

export interface SeccionRol {
  rol: Rol;
  nombre: string;
  tema: Tema;
  menu: ItemMenu[];
}

export const SECCIONES: Record<Rol, SeccionRol> = {
  camal: {
    rol: 'camal',
    nombre: 'Camal',
    tema: {
      c: '#2F6BDB', cd: '#1E4FB0', cs: '#EAF1FF', ct: '#F2F6FF', cta: '#DCE7FD', ctb: '#8FB1F2',
      line: '#D6E4FD', line2: '#C9DAFB', field: '#F5F8FF',
      fondo: 'linear-gradient(160deg, #E6F2FF 0%, #F1EEFF 60%, #FBF6EE 100%)',
    },
    menu: [
      { ruta: '', texto: 'Inicio', icono: 'inicio' },
      { ruta: 'registrar', texto: 'Registrar día', icono: 'mas' },
      { ruta: 'pesos', texto: 'Pesos', icono: 'pesos', insignia: 'sinPeso' },
      { ruta: 'jornada', texto: 'Jornada', icono: 'jornada' },
      { ruta: 'pagos', texto: 'Pagos', icono: 'pagos' },
      { ruta: 'reparto', texto: 'Stock y reparto', icono: 'reparto' },
      { ruta: 'ventas', texto: 'Ventas', icono: 'etiqueta' },
      { ruta: 'config', texto: 'Configuración', icono: 'config', grupo: 'AJUSTES' },
    ],
  },
  mercado: {
    rol: 'mercado',
    nombre: 'Mercado',
    tema: {
      c: '#7A56E0', cd: '#5B3FC4', cs: '#F1ECFE', ct: '#F6F2FF', cta: '#E6DDFC', ctb: '#B9A5F2',
      line: '#E1D8FB', line2: '#D3C6F7', field: '#F8F5FF',
      fondo: 'linear-gradient(160deg, #EFEAFF 0%, #F1EEFF 45%, #FBF6EE 100%)',
    },
    menu: [
      { ruta: '', texto: 'Inicio', icono: 'inicio' },
      { ruta: 'mayor', texto: 'Venta por mayor', icono: 'mayor' },
      { ruta: 'menor', texto: 'Venta por menor', icono: 'menor' },
      { ruta: 'cuentas', texto: 'Cuentas y tickets', icono: 'cuentas' },
      { ruta: 'compras', texto: 'Compras', icono: 'compras' },
      { ruta: 'gastos', texto: 'Gastos', icono: 'gastos' },
      { ruta: 'caja', texto: 'Caja', icono: 'caja' },
      { ruta: 'clientes', texto: 'Clientes', icono: 'clientes' },
      { ruta: 'productos', texto: 'Productos', icono: 'etiqueta', grupo: 'AJUSTES' },
      { ruta: 'mercados', texto: 'Mercados', icono: 'reparto', grupo: 'AJUSTES' },
    ],
  },
  especial: {
    rol: 'especial',
    nombre: 'Especial',
    tema: {
      c: '#14866D', cd: '#0D6652', cs: '#E2F4EE', ct: '#F0F9F5', cta: '#D3EFE5', ctb: '#8FD0BA',
      line: '#C7E8DC', line2: '#B5DFCF', field: '#F3FAF7',
      fondo: 'linear-gradient(160deg, #E4F5EF 0%, #EEF7F3 45%, #FBF6EE 100%)',
    },
    menu: [
      { ruta: '', texto: 'Inicio', icono: 'inicio' },
      { ruta: 'ordenes', texto: 'Órdenes de pago', icono: 'pagos' },
      { ruta: 'yapes', texto: 'Yapes', icono: 'yapes' },
      { ruta: 'deudas', texto: 'Deudas de clientes', icono: 'deudas' },
      { ruta: 'mercado', texto: 'Revisar mercado', icono: 'revisar', grupo: 'CONTROL' },
    ],
  },
  admin: {
    rol: 'admin',
    nombre: 'Admin',
    tema: {
      c: '#C2553D', cd: '#9A3F2C', cs: '#FBEAE5', ct: '#FDF4F1', cta: '#F8DCD3', ctb: '#E5A592',
      line: '#F1D3CA', line2: '#EBC3B7', field: '#FDF6F3',
      fondo: 'linear-gradient(160deg, #FCEDE8 0%, #FBF1EC 45%, #F6F1FB 100%)',
    },
    menu: [
      { ruta: '', texto: 'Inicio', icono: 'inicio' },
      { ruta: 'finanzas', texto: 'Finanzas', icono: 'finanzas' },
      { ruta: 'gastos', texto: 'Gastos', icono: 'tarjeta' },
      { ruta: 'clientes', texto: 'Clientes', icono: 'persona' },
      { ruta: 'canastas', texto: 'Canastas', icono: 'canasta' },
      { ruta: 'movimientos', texto: 'Movimientos', icono: 'reloj' },
      { ruta: 'yapes', texto: 'Yapes del celular', icono: 'yapes' },
      { ruta: 'usuarios', texto: 'Usuarios', icono: 'clientes', grupo: 'AJUSTES' },
    ],
  },
};
