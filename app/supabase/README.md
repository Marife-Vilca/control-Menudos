# Base de datos (Supabase)

Las migraciones están en `migrations/` y se ejecutan en orden, una por una, en el **SQL Editor** de Supabase:

1. `0001_perfiles_camal.sql`: perfiles y roles, proveedores (con historial de precios), trabajadores, tarifas, días de camal, menudos, jornadas, gastos y órdenes de pago.
2. `0002_clientes_productos_stock.sql`: clientes y sus nombres de Yape, productos, precios especiales, stock diario y ajustes, pedidos de WhatsApp.
3. `0003_ventas_yapes.sql`: ventas, líneas, descuentos, Yapes y pagos de clientes.
4. `0004_mercado_caja_gastos.sql`: proveedores y compras del mercado, gastos y caja diaria.
5. `0005_admin_canastas_auditoria.sql`: canastas y registro de movimientos (auditoría).
6. `0006_permisos.sql`: permisos de las tablas para usuarias con sesión (nadie sin sesión ve nada).
7. `0007_perfiles_usuario.sql`: nombre de usuario para entrar sin correo.
8. `0008_ajustes_camal.sql`: jornada y gastos por fecha, cobro de ventas del camal y los 9 productos iniciales.
9. `0009_mercado.sql`: Mercado edita productos y precios, clientes con forma de pago y pasaje, compras con líneas, pagos a proveedores, atajos y costo del camal.
10. `0010_especial.sql`: pago parcial de órdenes, Yapes que se crean solos y revisión de pagos a proveedores del mercado.
11. `0011_admin.sql`: Movimientos también guarda lo que se crea (no solo cambios y borrados).
12. `0012_funcion_usuarios.sql`: permiso para que la función admin-usuarios pueda leer los perfiles.
13. `0013_cobros_camal.sql`: los clientes del camal pueden pagar por partes; Especial anota lo que llega y el resto queda como deuda.
14. `0014_yape_notificaciones.sql`: los Yapes que manda la app Android del celular de Especial; se unen solos con su cliente y su venta.
15. `0015_admin_asigna_yapes.sql`: Admin también puede decir de quién es un Yape del celular.
16. `0016_mercados.sql`: la lista de mercados donde se entrega (agregar, editar, desactivar) y el mercado de cada cliente.

Reglas:
- Seguridad por rol (RLS): camal, mercado, especial y admin. El admin ve todo.
- Solo Especial puede marcar órdenes como pagadas, confirmar Yapes, redondear deudas, revisar compras del mercado y recibir la caja.
- En la app solo va la **publishable key** (`sb_publishable_…`). La secret key no va nunca en el código.

Después de crear cada usuaria en Authentication → Users, dale su rol:

```sql
insert into public.perfiles (user_id, nombre, rol)
values ('<id de la usuaria>', 'Nombre', 'camal');
```

## Función `admin-usuarios`

Crea usuarias, cambia rol, activa/desactiva y cambia contraseñas. Solo responde a una admin activa.
La clave secreta la pone Supabase dentro de la función; no está en el código.

Para publicarla (desde la carpeta `app`):

```powershell
npx supabase login
npx supabase functions deploy admin-usuarios --project-ref yukjuikmyaclonlbddsk --no-verify-jwt
```
