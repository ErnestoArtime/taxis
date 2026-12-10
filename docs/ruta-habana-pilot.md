# Taxi Cliente · piloto Rutas Habana

El piloto vive en `/plan`. Solo se ofrece a la agencia indicada por
`/assets/ruta-habana-pilot.json` (por defecto, ninguna: `{"agency":null}`).
No hay consultas de direcciones hasta que el usuario activa mapa y sugerencias.
Las direcciones se siguen pudiendo indicar manualmente.

Publicar únicamente el frontal de Cliente. Incluir
`deploy/nginx/ruta-habana-pilot.inc` dentro del bloque `server` vigente.
El nombre Docker `rutas-cuba-web-1` debe resolver desde Cliente en la red
interna autorizada. Solo se conectan las cuatro rutas GET necesarias, sin
reenviar cookies ni autorización y sin registro de consultas en ese proxy.
No hacer público el puerto del servicio ni copiar geodatos o claves.
Para activar el piloto, usar `{"agency":"habana"}` en el artefacto publicado.
Este ajuste limita la interfaz a esa agencia; no es un control de acceso a
las operaciones cartográficas públicas. Mantener las cuotas del servidor Rutas.

Los puntos de mapa y la ruta son **solo de vista previa**. El borrador de Taxi
conserva las direcciones, no los pines ni el tiempo o distancia de Valhalla.
No cambia la tarifa, el flujo de reserva, la base de datos, la app Chofer ni
Administración. El estilo del mapa usa las teselas públicas de OpenStreetMap
que Taxi ya usa para cartografía; requiere conexión. No es ETA con tráfico.

Pruebas unitarias: `node --test apps/customer/test/*.test.mjs` (Node 22+ con
soporte para tipos TypeScript, o Node 24). Antes de liberar: verificar una esquina
y un lugar en La Habana, un trazo vial y su invalidación al editar, fallo
de ruta con texto manual, y ausencia del piloto al cambiar de agencia. No crear
viajes de prueba en producción. Para apagarlo publicar `{"agency":null}` sin caché.
Si falla Nginx o cambia alguna ruta existente, restaurar el frontal y la
configuración de la versión anterior; no migrar ni reiniciar servicios de datos.
