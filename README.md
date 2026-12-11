# LocalPulse

Monitor comunitario de interrupciones de servicios locales en tiempo real, con reportes anónimos y visualización geográfica.

Proyecto desarrollado durante **Supabase Builder Day x Claude — CDMX 2026**.

## Stack

React · TypeScript · Supabase · OpenStreetMap · Material 3 Expressive · PWA

## Estado

Base inicial del proyecto: interfaz sin datos y contratos compartidos. Esta versión aún no se conecta a Supabase ni recibe reportes. La instalación como PWA está pendiente de los iconos y de su verificación.

## Desarrollo local

Requiere Node.js 22.12 o posterior y npm.

```sh
npm install
cp .env.example .env
npm run dev
```

En PowerShell, usa `Copy-Item .env.example .env`. Para conectar la aplicación cuando se integre Supabase, configura solo la URL del proyecto y la clave pública (anon o publicable). Nunca uses una clave `service_role` ni secreta.

```sh
npm run typecheck
npm run build
```