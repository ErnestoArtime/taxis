# Base de datos del piloto de Taxi

La web de pasajeros pertenece a una sola agencia. Un despliegue del frontend
no reemplaza las funciones RPC, las reglas de acceso ni los datos de Postgres.
Una entrega estática correcta no es una migración de base de datos.

La validación usa dos agencias y cuentas inventadas (pasajero, operador y
conductor). Las reservas se crean mediante el RPC que invoca el formulario,
nunca con pedidos reales. La misma clave debe devolver la misma reserva.
Las comprobaciones se ejecutan como `authenticated`, no como propietario:
el propietario de las tablas puede omitir RLS. Un fallo detiene la prueba.

La base temporal se llama `taxi_acceptance`. Nunca ejecute fixtures, seeds de
demostración ni inicializadores sobre el volumen de una agencia. El despliegue
normal de la web no necesita credenciales administrativas ni acceso a Postgres.

## Aplicación y recuperación

Los SQL históricos de julio no son el punto de arranque completo para una nueva
instancia. Restaure la **base privada de referencia** de la agencia en un entorno
aislado y vacío, con las funciones y tablas de Supabase Auth disponibles. No
publique el esquema operativo completo ni copias con datos en este repositorio.
Si falta la base privada, pare; no publique la web asumiendo que el backend está listo.

Antes de aplicar `20261210060000_api_role_privileges.sql`, exporte los permisos
actuales con `psql -XAt -v ON_ERROR_STOP=1 -f supabase/ops/export_api_acl_rollback.sql`
hacia un archivo privado. La migración es una transacción corta: conserva los
permisos normales de las pantallas y quita únicamente permisos de mantenimiento a
los roles de la API. Aplíquela como propietario de las tablas (`postgres`).
Para revertir, ejecute el SQL exacto guardado, no un `GRANT ALL`. No exponga
credenciales en los comandos. El despliegue estático no ejecuta estas migraciones.

Para tablas futuras **propiedad de otro rol** (por ejemplo `supabase_admin`),
sus privilegios por defecto son independientes. Pase el ajuste al propietario;
no otorgue privilegios administrativos al operador de despliegue por ese motivo.

Ejecute primero en una restauración privada desechable que no contenga personas
reales. Con la política nueva aplicada: `psql -X -v ON_ERROR_STOP=1 -d taxi_acceptance
-f supabase/tests/01_rls_isolation.sql`. La suite se revierte al terminar y usa
dos agencias, un perfil nuevo, solicitudes con clave de reintento y una
asignación que el chofer actualiza y el pasajero ve. Esta prueba de contrato
de PostgreSQL no prueba envío de correos, GPS de un teléfono ni notificaciones.
