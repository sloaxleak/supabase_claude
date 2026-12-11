update public.zones
set is_active = false
where id in ('horizonte', 'arboleda', 'mirador', 'alameda', 'valle-norte');

with new_zones as (
  insert into public.zones (id, name, latitude, longitude, radius_meters)
  values
    ('agricola-oriental', 'Agrícola Oriental (Iztacalco)', 19.395, -99.071, 800),
    ('anzures', 'Anzures (Miguel Hidalgo)', 19.431, -99.178, 500),
    ('claveria', 'Clavería (Azcapotzalco)', 19.466, -99.182, 550),
    ('contadero', 'Contadero (Cuajimalpa de Morelos)', 19.344, -99.298, 800),
    ('del-carmen', 'Del Carmen (Coyoacán)', 19.354, -99.164, 800),
    ('del-valle-centro', 'Del Valle Centro (Benito Juárez)', 19.384, -99.167, 750),
    ('jardin-balbuena', 'Jardín Balbuena (Venustiano Carranza)', 19.416, -99.107, 800),
    ('juan-escutia', 'Juan Escutia (Iztapalapa)', 19.391, -99.042, 700),
    ('la-nopalera', 'La Nopalera (Tláhuac)', 19.298, -99.053, 500),
    ('lindavista-norte', 'Lindavista Norte (Gustavo A. Madero)', 19.496, -99.127, 650),
    ('roma-norte', 'Roma Norte (Cuauhtémoc)', 19.418, -99.163, 800),
    ('san-angel', 'San Ángel (Álvaro Obregón)', 19.346, -99.193, 550),
    ('san-jeronimo-lidice', 'San Jerónimo Lídice (La Magdalena Contreras)', 19.327, -99.224, 800),
    ('san-lorenzo-la-cebada', 'San Lorenzo La Cebada (Xochimilco)', 19.281, -99.121, 600),
    ('toriello-guerra', 'Toriello Guerra (Tlalpan)', 19.295, -99.162, 550)
  returning id
)
insert into public.zone_updates (zone_id, service_id)
select z.id, s.id
from new_zones z cross join public.services s;
