# ReservaUPTC — Análisis y diseño orientado a objetos (modelo 4+1 vistas)

**Curso:** Electiva II (60) – 8108277 · **Actividad:** Proyecto final · **Periodo:** II-2026

![Modelo 4+1 de ReservaUPTC](modelo-4+1.svg)

---

## 1. Contexto y dominio del problema

En la universidad, las salas de estudio, laboratorios y auditorios se reservan por correo, en
planillas físicas o hablando directamente con la secretaría. Esto provoca:

- **Cruces de horario:** dos grupos llegan al mismo espacio a la misma hora.
- **Falta de visibilidad:** el estudiante no sabe qué espacios están libres sin preguntar.
- **Aprobaciones lentas:** los espacios especiales (laboratorios, auditorio) requieren visto bueno
  y no hay trazabilidad de quién aprobó o por qué se rechazó.
- **Sin datos de uso:** la administración no sabe qué espacios se usan más.

**ReservaUPTC** es una aplicación web en la nube que permite a la comunidad universitaria consultar
la disponibilidad de los espacios por franjas horarias y reservarlos, y a la administración
gestionar los espacios, aprobar/rechazar solicitudes y consultar estadísticas de uso.

### Actores

| Actor | Descripción |
|---|---|
| **Usuario** (estudiante/docente) | Se registra, consulta espacios y disponibilidad, crea y cancela sus reservas. |
| **Administrador** | Gestiona el catálogo de espacios, aprueba/rechaza solicitudes, cancela cualquier reserva y consulta estadísticas. |
| **Sistema (reloj)** | Determina qué franjas ya pasaron (zona horaria America/Bogota). |

### Reglas de negocio

| ID | Regla |
|---|---|
| RN-01 | El sistema debe permitir reservas solo entre las 06:00 y las 22:00, en bloques de 1 hora. |
| RN-02 | El sistema debe limitar la duración de cada reserva a un máximo de 4 horas. |
| RN-03 | El sistema debe rechazar reservas en fechas u horas pasadas o con más de 60 días de anticipación. |
| RN-04 | El sistema debe impedir que dos reservas activas (PENDIENTE o APROBADA) del mismo espacio se solapen en horario. |
| RN-05 | El sistema debe rechazar las reservas cuyo número de asistentes supere la capacidad del espacio. |
| RN-06 | El sistema debe crear la reserva en estado PENDIENTE si el espacio requiere aprobación, y en estado APROBADA si no la requiere. |
| RN-07 | El sistema debe limitar a 5 las reservas activas a futuro de cada usuario (sin límite para el administrador). |
| RN-08 | El sistema debe permitir cancelar una reserva solo a su dueño o a un administrador, y únicamente antes de que inicie. |
| RN-09 | El sistema debe exigir un motivo de al menos 5 caracteres al rechazar una reserva. |
| RN-10 | El sistema debe desactivar los espacios en lugar de eliminarlos (borrado lógico), para conservar el historial. |

---

## 2. Requisitos funcionales

| ID | Requisito | Actor | Endpoint |
|---|---|---|---|
| RF-01 | El sistema debe permitir que un usuario se registre con nombre, correo y contraseña. | Usuario | `POST /api/auth/register` |
| RF-02 | El sistema debe permitir a los usuarios iniciar sesión con correo y contraseña y entregarles un token de acceso. | Todos | `POST /api/auth/login` |
| RF-03 | El sistema debe permitir al usuario autenticado consultar los datos de su perfil. | Todos | `GET /api/auth/me` |
| RF-04 | El sistema debe listar los espacios activos y permitir filtrarlos por texto, tipo y capacidad mínima. | Todos | `GET /api/espacios` |
| RF-05 | El sistema debe mostrar la disponibilidad de un espacio en una fecha, por franjas de una hora. | Todos | `GET /api/espacios/:id/disponibilidad?fecha=` |
| RF-06 | El sistema debe permitir al usuario crear una reserva indicando espacio, fecha, hora de inicio y fin, asistentes y motivo. | Usuario | `POST /api/reservas` |
| RF-07 | El sistema debe permitir al usuario consultar sus reservas próximas y su historial. | Usuario | `GET /api/reservas/mias` |
| RF-08 | El sistema debe permitir cancelar una reserva activa a su dueño o a un administrador. | Usuario / Admin | `PATCH /api/reservas/:id/cancelar` |
| RF-09 | El sistema debe permitir al administrador crear, editar y desactivar espacios. | Admin | `POST/PUT/DELETE /api/espacios[/:id]` |
| RF-10 | El sistema debe permitir al administrador listar todas las reservas y filtrarlas por estado, fecha o espacio. | Admin | `GET /api/reservas` |
| RF-11 | El sistema debe permitir al administrador aprobar o rechazar, indicando un motivo, las reservas pendientes. | Admin | `PATCH /api/reservas/:id/aprobar` · `/rechazar` |
| RF-12 | El sistema debe mostrar al administrador estadísticas de uso: reservas por estado y horas reservadas por espacio. | Admin | `GET /api/reservas/estadisticas` |

---

## 3. Requisitos de calidad (atributos no funcionales)

Cada variable se enuncia como un requisito ("El sistema debe…"). El detalle de cada escenario de calidad (fuente, estímulo, respuesta y medida) está en `docs/Requisitos_ReservaUPTC.pdf`.

| ID | Atributo | Requisito | Cómo se cumple |
|---|---|---|---|
| RC-01 | **Seguridad – Autenticación** | El sistema debe exigir un token de acceso (JWT) válido en todas las rutas de la API, excepto registro, inicio de sesión y estado del servicio. | Middleware `autenticar` con **JWT** (HS256, expira en 8 h). Sin token o con token inválido responde **401**. |
| RC-02 | **Seguridad – Autorización** | El sistema debe restringir las funciones de administración a los usuarios con rol ADMIN. | Middleware `autorizar(ROLES.ADMIN)`; un usuario normal recibe **403**. |
| RC-03 | **Seguridad – Credenciales** | El sistema debe almacenar las contraseñas cifradas mediante un hash y nunca exponerlas en sus respuestas. | Hash **bcrypt** (10 rondas); `Usuario.toJSON()` excluye el hash; secretos solo en variables de entorno. |
| RC-04 | **Seguridad – Ataques** | El sistema debe limitar los intentos de inicio de sesión y protegerse contra inyección SQL y XSS. | `express-rate-limit` (20 intentos / 15 min → **429**), SQL parametrizado, escape de HTML en la GUI y cabeceras `helmet`. |
| RC-05 | **Integridad de datos** | El sistema debe impedir que existan dos reservas activas solapadas para el mismo espacio, incluso ante peticiones simultáneas. | Validación en `ReservaService` + restricción `EXCLUDE USING gist` en PostgreSQL + restricciones `CHECK`; responde **409**. |
| RC-06 | **Disponibilidad** | El sistema debe estar desplegado en la nube e informar el estado del servicio y de la base de datos. | `GET /api/health` (200 / 503); funciones serverless en Vercel y PostgreSQL administrado en Neon. |
| RC-07 | **Usabilidad** | El sistema debe permitir que un usuario nuevo realice una reserva sin capacitación previa, desde computador o celular. | Franjas por colores, selección de horas con clics, mensajes de error en español y diseño adaptable. |
| RC-08 | **Mantenibilidad** | El sistema debe estar organizado en capas, de forma que un cambio en una regla de negocio afecte a un solo módulo. | Capas rutas → servicios → dominio → repositorios; reglas centralizadas en `REGLAS`; inyección de dependencias. |
| RC-09 | **Testeabilidad** | El sistema debe contar con pruebas automatizadas que verifiquen sus requisitos funcionales y de seguridad. | 28 pruebas (`npm test`) con `node:test`, `supertest`, BD en memoria (`pg-mem`) y reloj fijo. |
| RC-10 | **Rendimiento** | El sistema debe responder las consultas de disponibilidad en menos de 300 ms. | Índices `(espacio_id, fecha)` y `(usuario_id)`; pool de conexiones; GUI servida por CDN. |
| RC-11 | **Portabilidad** | El sistema debe poder desplegarse en otro proveedor de nube sin modificar su lógica de negocio. | Variables de entorno; `vercel.json` (función `api/index.js`) y alternativa `render.yaml` (servidor `src/server.js`). |

---

## 4. Vista de escenarios (+1) — Casos de uso

```mermaid
flowchart LR
    U([Usuario])
    A([Administrador])
    subgraph Sistema ReservaUPTC
        CU1((CU-01 Registrarse))
        CU2((CU-02 Iniciar sesión))
        CU3((CU-03 Consultar espacios))
        CU4((CU-04 Ver disponibilidad))
        CU5((CU-05 Reservar espacio))
        CU6((CU-06 Consultar mis reservas))
        CU7((CU-07 Cancelar reserva))
        CU8((CU-08 Gestionar espacios))
        CU9((CU-09 Aprobar / rechazar))
        CU10((CU-10 Ver estadísticas))
    end
    U --- CU1 & CU2 & CU3 & CU4 & CU5 & CU6 & CU7
    A --- CU2 & CU7 & CU8 & CU9 & CU10
    CU5 -. include .-> CU4
    A -. hereda .-> U
```

### CU-05 Reservar espacio (escenario principal)

| Campo | Descripción |
|---|---|
| **Actor** | Usuario autenticado |
| **Precondición** | Sesión iniciada (token JWT vigente). |
| **Flujo básico** | 1. El usuario filtra el catálogo y elige un espacio. 2. Selecciona una fecha. 3. El sistema muestra las franjas de 06:00 a 22:00 con su estado. 4. El usuario elige hora de inicio y fin, número de asistentes y motivo. 5. El sistema valida RN-01…RN-07. 6. El sistema guarda la reserva como APROBADA o PENDIENTE (RN-06) y confirma. |
| **Flujos alternos** | 5a. Datos inválidos → 400 con la lista de reglas violadas. 5b. Horario ocupado → 409 y se recarga la disponibilidad. 5c. Límite de reservas activas → 409. |
| **Postcondición** | La franja aparece ocupada/pendiente para todos los usuarios. |

### CU-09 Aprobar / rechazar solicitud

1. El administrador abre *Solicitudes* (filtro PENDIENTE por defecto, con contador en el menú).
2. Pulsa **Aprobar** → la reserva pasa a APROBADA.
3. O pulsa **Rechazar**, escribe el motivo (RN-09) → la reserva pasa a RECHAZADA y libera el horario.
4. El usuario ve el nuevo estado y la observación en *Mis reservas*.

### Escenarios de validación de la GUI (para la sustentación)

1. Iniciar sesión como **estudiante** → reservar *Sala de Estudio A-101* hoy/mañana → queda **APROBADA**.
2. Intentar reservar una franja solapada → la GUI la muestra ocupada / la API responde 409.
3. Reservar *Laboratorio de Redes* → queda **PENDIENTE**.
4. Iniciar sesión como **administrador** → *Solicitudes* → aprobar / rechazar con motivo.
5. Volver como estudiante → ver el estado y cancelar una reserva → la franja se libera.
6. Admin → *Gestión de espacios* → crear/editar/desactivar; *Estadísticas* → ver ocupación.
7. Llamar la API sin token (`curl …/api/espacios`) → **401** (requisito de autenticación).

---

## 5. Vista lógica

### 5.1 Diagrama de clases

```mermaid
classDiagram
    direction LR
    class Usuario {
        +id: int
        +nombre: string
        +email: string
        -passwordHash: string
        +rol: ROLES
        +esAdmin() bool
        +validarRegistro(datos)$
        +toJSON() object
    }
    class Espacio {
        +id: int
        +nombre: string
        +tipo: TipoEspacio
        +capacidad: int
        +ubicacion: string
        +recursos: string[]
        +requiereAprobacion: bool
        +activo: bool
        +puedeAlbergar(n) bool
        +estadoInicialReserva() ESTADOS
        +validar(datos)$
    }
    class Reserva {
        +id: int
        +fecha: date
        +horaInicio: int
        +horaFin: int
        +asistentes: int
        +motivo: string
        +estado: ESTADOS
        +observacion: string
        +duracion: int
        +crear(datos, usuarioId, espacio, ahora)$
        +seSolapaCon(otra) bool
        +estaActiva() bool
        +yaInicio(ahora) bool
        +aprobar(obs)
        +rechazar(obs)
        +cancelar(usuario, ahora)
        -transicion(desde, hacia)
    }
    class AuthService {
        +registrar(datos, rol) Usuario
        +login(credenciales) token
        +emitirToken(usuario) string
        +verificarToken(token) Usuario
    }
    class EspacioService {
        +listar(filtros) Espacio[]
        +obtener(id) Espacio
        +crear(datos) Espacio
        +actualizar(id, datos) Espacio
        +desactivar(id) Espacio
        +disponibilidad(id, fecha) Franja[]
    }
    class ReservaService {
        +crear(usuario, datos) Reserva
        +misReservas(usuario) Reserva[]
        +listar(filtros) Reserva[]
        +cancelar(id, usuario) Reserva
        +aprobar(id, obs) Reserva
        +rechazar(id, obs) Reserva
        +estadisticas() object
    }
    class UsuarioRepository
    class EspacioRepository
    class ReservaRepository
    class Reloj {
        +ahora() fecha_hora
    }
    class Database {
        +query(sql, params)
        +one(sql, params)
    }
    class DomainError
    class ValidationError
    class ConflictError
    class NotFoundError
    class AuthenticationError
    class AuthorizationError

    Usuario "1" --> "0..*" Reserva : realiza
    Espacio "1" --> "0..*" Reserva : se reserva en
    AuthService --> UsuarioRepository
    EspacioService --> EspacioRepository
    EspacioService --> ReservaRepository
    EspacioService --> Reloj
    ReservaService --> ReservaRepository
    ReservaService --> EspacioRepository
    ReservaService --> Reloj
    ReservaService ..> Reserva : crea
    UsuarioRepository --> Database
    EspacioRepository --> Database
    ReservaRepository --> Database
    DomainError <|-- ValidationError
    DomainError <|-- ConflictError
    DomainError <|-- NotFoundError
    DomainError <|-- AuthenticationError
    DomainError <|-- AuthorizationError
```

### 5.2 Diagrama de estados de `Reserva`

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE : crear() [espacio requiere aprobación]
    [*] --> APROBADA : crear() [espacio sin aprobación]
    PENDIENTE --> APROBADA : aprobar() / admin
    PENDIENTE --> RECHAZADA : rechazar(motivo) / admin
    PENDIENTE --> CANCELADA : cancelar() / dueño o admin, antes de iniciar
    APROBADA --> CANCELADA : cancelar() / dueño o admin, antes de iniciar
    RECHAZADA --> [*]
    CANCELADA --> [*]
```

### 5.3 Modelo de datos (entidad–relación)

```mermaid
erDiagram
    USUARIOS ||--o{ RESERVAS : realiza
    ESPACIOS ||--o{ RESERVAS : recibe
    USUARIOS {
        serial id PK
        varchar nombre
        varchar email UK
        varchar password_hash
        varchar rol "ADMIN | USUARIO"
        timestamp creado_en
    }
    ESPACIOS {
        serial id PK
        varchar nombre UK
        varchar tipo "SALA | LABORATORIO | AUDITORIO"
        int capacidad "> 0"
        varchar ubicacion
        text recursos
        boolean requiere_aprobacion
        boolean activo
        timestamp creado_en
    }
    RESERVAS {
        serial id PK
        int usuario_id FK
        int espacio_id FK
        date fecha
        int hora_inicio "6..21"
        int hora_fin "7..22"
        int asistentes
        varchar motivo
        varchar estado
        varchar observacion
        timestamp creado_en
    }
```

Restricción clave: `EXCLUDE USING gist (espacio_id WITH =, fecha WITH =, int4range(hora_inicio, hora_fin) WITH &&) WHERE estado IN ('PENDIENTE','APROBADA')`.

---

## 6. Vista de procesos

### 6.1 Secuencia — Crear reserva

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant GUI as GUI (navegador)
    participant MW as Middleware autenticar
    participant C as reservaRoutes
    participant S as ReservaService
    participant D as Reserva (dominio)
    participant R as ReservaRepository
    participant DB as PostgreSQL

    U->>GUI: Elige espacio, fecha y franjas
    GUI->>MW: POST /api/reservas (Bearer JWT)
    MW->>MW: jwt.verify(token)
    MW->>C: req.usuario
    C->>S: crear(usuario, datos)
    S->>R: espacioRepo.buscarPorId()
    S->>D: Reserva.crear(datos, espacio, ahora)
    D-->>S: reserva válida (estado inicial) / ValidationError
    S->>R: contarActivasFuturasDeUsuario()
    S->>R: activasDeEspacioEnFecha()
    S->>D: seSolapaCon(otra) para cada una
    alt hay solapamiento
        S-->>GUI: 409 ConflictError
    else libre
        S->>R: crear(reserva)
        R->>DB: INSERT … (restricción EXCLUDE)
        DB-->>R: fila
        R-->>S: Reserva
        S-->>GUI: 201 Reserva (APROBADA / PENDIENTE)
    end
    GUI-->>U: Toast de confirmación
```

### 6.2 Secuencia — Autenticación y acceso a ruta protegida

```mermaid
sequenceDiagram
    actor U as Usuario
    participant GUI
    participant API as /api/auth
    participant AS as AuthService
    participant DB as PostgreSQL
    U->>GUI: correo + contraseña
    GUI->>API: POST /login (limitador 20/15min)
    API->>AS: login()
    AS->>DB: SELECT usuario por email
    AS->>AS: bcrypt.compare()
    AS-->>GUI: { token JWT, usuario }
    GUI->>GUI: guarda token en localStorage
    GUI->>API: GET /api/espacios (Authorization: Bearer)
    Note over GUI,API: Si el token expira → 401 → la GUI cierra sesión
```

### 6.3 Concurrencia

- Node.js atiende las peticiones con un *event loop* no bloqueante; las operaciones de E/S
  (BD, bcrypt) son asíncronas.
- Un **pool** de hasta 10 conexiones a PostgreSQL atiende peticiones en paralelo.
- La condición de carrera "dos reservas simultáneas del mismo horario" la resuelve la BD con la
  restricción de exclusión; el servicio traduce el error `23P01` a **409 Conflict**.

---

## 7. Vista de desarrollo

### 7.1 Capas y paquetes

```mermaid
flowchart TB
    subgraph Cliente["public/ — GUI (HTML + CSS + JS vanilla, módulos ES)"]
        app[app.js — vistas y enrutador hash]
        ui[ui.js — modales, toasts, formato]
        apijs[api.js — cliente REST + token]
    end
    subgraph Servidor["src/ — API REST (Node.js + Express 5)"]
        routes[routes/ — controladores REST]
        mw[middleware/ — auth JWT, roles, errores]
        services[services/ — casos de uso]
        domain[domain/ — entidades y reglas]
        repos[repositories/ — acceso a datos]
        db[db/ — Database, esquema, migración, semilla]
    end
    app --> ui & apijs
    apijs -- HTTPS / JSON --> routes
    routes --> mw
    routes --> services
    services --> domain
    services --> repos
    repos --> domain
    repos --> db
```

Regla de dependencias: cada capa solo conoce a la de abajo; **el dominio no depende de Express ni
de la base de datos**.

### 7.2 Estructura del repositorio

```
├── src/
│   ├── bootstrap.js         # inicialización: BD, migración, semilla, app
│   ├── server.js            # servidor tradicional (local / Render)
│   ├── app.js               # raíz de composición (inyección de dependencias)
│   ├── config.js            # configuración por variables de entorno
│   ├── domain/              # Usuario, Espacio, Reserva, errores
│   ├── services/            # AuthService, EspacioService, ReservaService, Reloj
│   ├── repositories/        # UsuarioRepository, EspacioRepository, ReservaRepository
│   ├── routes/              # authRoutes, espacioRoutes, reservaRoutes
│   ├── middleware/          # auth (JWT + roles), errores
│   └── db/                  # Database, schema.sql, constraints.sql, migrate, seed
├── api/index.js             # función serverless de Vercel
├── public/                  # GUI (index.html, css/, js/)
├── tests/                   # pruebas unitarias y de integración
├── docs/                    # este documento
├── vercel.json              # configuración de despliegue en Vercel
└── render.yaml              # alternativa de despliegue en Render
```

### 7.3 Patrones de diseño aplicados

| Patrón | Dónde | Para qué |
|---|---|---|
| **Arquitectura en capas** | `routes → services → domain/repositories → db` | Separar responsabilidades. |
| **Repository** | `*Repository` | Aislar el SQL; el dominio no conoce la BD. |
| **Service Layer** | `*Service` | Un método por caso de uso. |
| **Domain Model** (modelo rico) | `Reserva`, `Espacio`, `Usuario` | Las reglas viven en las entidades. |
| **Factory Method** | `Reserva.crear()`, `Espacio.validar()` | Solo se crean objetos válidos. |
| **State** (máquina de estados) | `Reserva.aprobar/rechazar/cancelar` | Transiciones controladas. |
| **Inyección de dependencias / Composition Root** | `crearApp()` | Sustituir BD y reloj en las pruebas. |
| **Chain of Responsibility** | middlewares de Express | Autenticación → autorización → controlador → manejador de errores. |
| **Strategy** (reloj) | `Reloj` / `RelojFijo` | Tiempo real vs. tiempo controlado. |

### 7.4 Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | HTML5, CSS3, JavaScript (ES Modules), sin frameworks |
| Backend | Node.js 22, Express 5 |
| Seguridad | jsonwebtoken (JWT), bcryptjs, helmet, express-rate-limit |
| Persistencia | PostgreSQL 16 (driver `pg`) |
| Pruebas | `node:test`, supertest, pg-mem |
| Nube | Vercel (CDN + Functions) + Neon (PostgreSQL serverless) |

---

## 8. Vista física (despliegue)

```mermaid
flowchart LR
    subgraph Cliente
        B[Navegador web<br/>PC o móvil]
    end
    subgraph Vercel["Vercel (nube)"]
        CDN[CDN Edge<br/>archivos estáticos GUI<br/>public/]
        FN[Vercel Function Node 22<br/>api/index.js → Express<br/>API REST /api/*]
    end
    subgraph Neon["Neon (nube)"]
        DBX[(PostgreSQL serverless<br/>BD reservauptc)]
    end
    B -- HTTPS 443 --> CDN
    B -- HTTPS 443 / JSON + JWT --> FN
    FN -- TLS 5432<br/>pool pg máx. 3 conexiones --> DBX
```

| Nodo | Detalle |
|---|---|
| Navegador | Descarga la GUI (HTML/CSS/JS) desde la CDN de Vercel; consume la API vía HTTPS con token JWT. |
| Vercel CDN | Sirve `public/` (`outputDirectory` en `vercel.json`) desde la red global; TLS automático. |
| Vercel Function | `api/index.js` envuelve la app Express. En el arranque en frío conecta la BD, ejecuta la migración idempotente y la semilla; las peticiones siguientes reutilizan la instancia. `vercel.json` redirige `/api/*` a la función. |
| Neon PostgreSQL | BD administrada creada desde el Marketplace de Vercel; inyecta `DATABASE_URL` en el proyecto. Conexión cifrada (`sslmode=require`). |
| Variables de entorno | `DATABASE_URL` (Neon), `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`. |

**Alternativa equivalente:** `render.yaml` despliega el mismo código como servidor tradicional
(`src/server.js`) con PostgreSQL de Render. Esto evidencia la portabilidad (RC-11): la lógica no
cambia, solo el punto de entrada.
