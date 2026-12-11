# Base de datos de LocalPulse

`supabase start`, `supabase db reset` y `supabase test db` desde la raíz. Las
migraciones precargan 15 colonias de la Ciudad de México y ocho servicios;
conservan inactivas las cinco zonas ficticias anteriores y no crean reportes
de ejemplo. Véase `tests/rest_security.py` para
las pruebas directas con una clave pública y sesiones anónimas reales.

Los centros se calcularon a partir del [Catálogo de Colonias del Atlas de
Riesgos de la CDMX (SGIRPC)](https://serviciosatlas.sgirpc.cdmx.gob.mx/arcgis/rest/services/Hosted/Catalogo_Colonias_CDMX/FeatureServer/0)
y se redondearon a tres decimales. Los radios fijos de 500 a 800 m son
ilustrativos: no representan límites oficiales ni ubicaciones de incidentes.

En Supabase alojado, aplica las migraciones con `supabase db push`, habilita
el inicio de sesión anónimo en Auth, confirma sus límites y verifica que
Data API exponga solo `public`, nunca `private` ni `auth`.

| API | Acceso | Respuesta |
| --- | --- | --- |
| `zones`, `services` | Público, solo lectura | Catálogos activos. Los IDs son cadenas; el ID del servicio coincide con su slug. La geometría es ilustrativa, no una ubicación de falla. |
| `get_zone_status()` | Público | Filas `{ zone_id, service_id, reporter_count, status }`; cada par activo, con estado `none`, `isolated` o `multiple`. |
| `get_dashboard()` | Público | Objeto `{ total_active_contributions, monitored_zones_count, zones_with_multiple_count, per_service_counts: [{ service_id, reporter_count }] }`. Una contribución no equivale a una persona única. |
| `submit_report(p_zone_id, p_service_id)` | Sesión anónima | Objeto `{ status: "accepted" \| "already_active" }`; no se prolonga la vigencia de un duplicado. |
| `get_my_active_reports()` | Sesión anónima | Solo pares activos propios: `{ zone_id, service_id }[]`. |
| `resolve_report(p_zone_id, p_service_id)` | Sesión anónima | Objeto `{ resolved: boolean }`; devuelve `true` solo si resolvió un reporte propio y vigente. Las llamadas repetidas no alteran los datos. |
| `zone_updates` | Público, solo lectura | Suscríbete a `UPDATE` en Realtime. Campos: `zone_id`, `service_id` y `revision`. Vuelve a consultar los agregados; mantén el polling para caducidad y reconexión. |

Solo se aceptan IDs de catálogo activos. Cada sesión puede activar hasta
10 reportes en 10 minutos (HTTP 429 al exceder el límite); duplicados vigentes
no se descuentan. Cron elimina cada minuto las marcas de activación que
ya salieron de esa ventana, incluso si la sesión no vuelve a enviar.
El límite no impide abuso mediante nuevas identidades.
CAPTCHA no está configurado. La caducidad es automática en las consultas;
la eliminación programada de reportes y cuentas no está habilitada. Mantén
una fila de `zone_updates` por par si amplías los catálogos.

Los recuentos de 1 y la hora de los eventos pueden permitir inferencias;
no son confirmaciones de fallas ni garantizan anonimato absoluto.
