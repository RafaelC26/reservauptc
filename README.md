# ReservaUPTC 🏫

Sistema web para **reservar salas de estudio, laboratorios y auditorios** universitarios.
Proyecto final de Electiva II (II-2026).

- **Usuarios:** consultan espacios, ven la disponibilidad por franjas horarias, reservan y cancelan.
- **Administradores:** gestionan espacios, aprueban/rechazan solicitudes y consultan estadísticas.
- **API REST protegida con JWT**, roles, contraseñas con bcrypt, *rate limiting* y cabeceras de seguridad.
- **Desplegado en la nube** (Vercel + Neon PostgreSQL).

📐 Análisis y diseño (modelo 4+1 vistas, requisitos funcionales y de calidad):
[`docs/ARQUITECTURA_4+1.md`](docs/ARQUITECTURA_4+1.md)

## Stack

| Capa | Tecnología |
|---|---|
| GUI | HTML + CSS + JavaScript vanilla (módulos ES) |
| API | Node.js 22 + Express 5 |
| Persistencia | PostgreSQL |
| Seguridad | JWT, bcrypt, helmet, express-rate-limit |
| Pruebas | node:test + supertest + pg-mem (28 pruebas) |
| Nube | Vercel (`vercel.json`) + Neon PostgreSQL |

## Ejecutar en local

```bash
npm install
npm run demo        # sin PostgreSQL: base de datos en memoria → http://localhost:3000
npm test            # pruebas unitarias y de integración
```

Con PostgreSQL propio: copie `.env.example` a `.env`, ajuste `DATABASE_URL` y ejecute `npm run dev`.
Las tablas se crean solas al arrancar.

### Cuentas de demostración

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@uptc.edu.co` | `Admin2026*` en local (en la nube: la que defina en `ADMIN_PASSWORD`) |
| Estudiante | `estudiante@uptc.edu.co` | `Estudiante2026*` |

## Desplegar en Vercel + Neon (≈10 minutos)

En una terminal dentro de la carpeta del proyecto:

```powershell
npx vercel@latest login                       # inicia sesión en el navegador
npx vercel@latest link --yes --project reservauptc
npx vercel@latest env add JWT_SECRET production   # pega una cadena larga y aleatoria
npx vercel@latest env add ADMIN_PASSWORD production
```

Base de datos: en [vercel.com](https://vercel.com) → proyecto **reservauptc** → **Storage** →
**Create Database** → **Neon** → crear y conectar al proyecto (agrega `DATABASE_URL` sola).

Despliegue a producción:

```powershell
npx vercel@latest --prod
```

Las tablas y los datos de ejemplo se crean en la primera petición. Verificación:
`https://reservauptc.vercel.app/api/health` → `{"estado":"ok","baseDatos":"ok"}`.

**Alternativa:** `render.yaml` despliega el mismo código en Render (New → Blueprint).

## API REST

Todas las rutas excepto `auth/login`, `auth/register` y `health` exigen la cabecera
`Authorization: Bearer <token>`.

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/api/health` | público | Estado del servicio y de la BD |
| POST | `/api/auth/register` | público | Registro → `{ token, usuario }` |
| POST | `/api/auth/login` | público | Inicio de sesión → `{ token, usuario }` |
| GET | `/api/auth/me` | autenticado | Usuario de la sesión |
| GET | `/api/espacios?texto=&tipo=&capacidadMin=` | autenticado | Catálogo de espacios |
| GET | `/api/espacios/:id` | autenticado | Detalle |
| GET | `/api/espacios/:id/disponibilidad?fecha=AAAA-MM-DD` | autenticado | Franjas 06–22 h |
| POST / PUT / DELETE | `/api/espacios[/:id]` | admin | Crear / editar / desactivar |
| POST | `/api/reservas` | autenticado | Crear reserva |
| GET | `/api/reservas/mias` | autenticado | Mis reservas |
| GET | `/api/reservas/:id` | dueño o admin | Detalle |
| PATCH | `/api/reservas/:id/cancelar` | dueño o admin | Cancelar |
| GET | `/api/reservas?estado=&fecha=&espacioId=` | admin | Todas las reservas |
| PATCH | `/api/reservas/:id/aprobar` · `/rechazar` | admin | Aprobar / rechazar (`{ observacion }`) |
| GET | `/api/reservas/estadisticas` | admin | Estadísticas de uso |

Ejemplo:

```bash
TOKEN=$(curl -s -X POST https://<su-app>.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"estudiante@uptc.edu.co","password":"Estudiante2026*"}' | jq -r .token)

curl https://<su-app>.onrender.com/api/espacios                     # → 401 sin token
curl https://<su-app>.onrender.com/api/espacios -H "Authorization: Bearer $TOKEN"
```
