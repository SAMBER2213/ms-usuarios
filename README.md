# ms-usuarios

**Bounded Context:** Identidad y Acceso

## Responsabilidades

- Cuentas de usuario, roles (Residente, Técnico, Administrador) y sesiones.
- Emite el token JWT al iniciar sesión.
- Guarda las contraseñas cifradas con `bcrypt` y nunca las devuelve (RNF-03).
- Un usuario inactivo no inicia sesión; desactivar no borra el registro (RNF-17).

## Datos

Base de datos lógica: `usuarios_db` (MongoDB Atlas, ADR-0006). Colecciones:

- `usuarios`: nombre, correo (único), contrasena_hash, rol, activo

El detalle de campos e índices está en la sección «Modelado de datos» de [Event Storming](https://github.com/SAMBER2213/GESTION-DE-INCIDENCIAS-Y-MANTENIMIENTO/blob/main/docs/EventStorming/event-storming.md).

## Operaciones

Contratos funcionales en [queries-actions.md](https://github.com/SAMBER2213/GESTION-DE-INCIDENCIAS-Y-MANTENIMIENTO/blob/main/docs/queries-actions.md). Los endpoints son internos: solo `api-bff` los llama.

| Operación | Endpoint interno |
|-----------|------------------|
| A-01 Iniciar sesión | `POST /usuarios/login` |
| A-03 Crear usuario | `POST /usuarios` |
| A-04 Editar usuario y asignar rol | `PUT /usuarios/{usuario_id}` |
| A-05 Desactivar usuario | `PATCH /usuarios/{usuario_id}/desactivar` |
| Q-15 Listar usuarios | `GET /usuarios` |

A-02 Cerrar sesión no tiene endpoint: el token no tiene estado y el cliente lo descarta (H-11).

## Dependencias

No llama a ningún otro servicio.

## Variables de entorno

- `PORT`
- `MONGODB_URI` (de `usuarios_db`)
- `JWT_SECRET` (firma el token; tiene un valor solo para desarrollo)
- `JWT_EXPIRA` (por defecto `8h`)
- `CLAVE_INTERNA` (opcional)

Cada servicio publica un `.env.example` y los archivos `.env` se excluyen con `.gitignore` (RNF-06).

## Tecnología definida (ADR-0012)

- **Lenguaje y framework:** Node.js + Express.
- **Responsabilidad que justifica el stack:** Cuentas, roles y autenticación.
- **Librerías:** express, mongoose, bcryptjs, jsonwebtoken.
- **Base lógica:** MongoDB, base lógica propia del servicio; Mongoose para Node.js o Motor/Pydantic para Python.
- **Arranque en Docker/Render:** `node server.js`.

## Cómo ejecutarlo

Con Docker, desde esta carpeta (levanta el servicio y su base de datos MongoDB):

```
docker compose up -d --build
```

El servicio queda en http://localhost:5001. Verifica con `/ping`, `/health` y `/usuarios`.

Usuarios de ejemplo (contraseña de desarrollo `Demo1234`, se cargan solo si la base está vacía): `ana@ejemplo.com` y `carlos@ejemplo.com` (Residente), `luis@ejemplo.com` y `sofia@ejemplo.com` (Tecnico), `marta@ejemplo.com` (Administrador). Si tiene datos de una versión anterior, bórrelos con `docker compose down -v`.

Pruebas automáticas (no necesitan MongoDB):

```
npm install
npm test
```

## Contrato OpenAPI

Los endpoints de este servicio están definidos en [`openapi.yaml`](openapi.yaml). Cada operación indica en `x-estado` si ya está `implementado`, si es un `esqueleto` o si está `planificado`.

