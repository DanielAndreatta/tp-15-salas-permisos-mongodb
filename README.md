# Reserva de Salas — TP 15 (Propiedad, Privacidad, CSRF, Rate Limit y Cabeceras)

Aplicación web y API REST construida con **Node.js**, **Express**, **MongoDB**, **Mongoose** y **EJS** para la gestión de reservas de salas, extendida en el TP 15 con control de acceso basado en propiedad (`propietario`), lectura privada de la cuenta creadora mediante `populate`, protección CSRF ligada a la sesión, limitación de intentos de inicio de sesión y cabeceras HTTP de seguridad con `helmet`.

## Instalación y puesta en marcha

### 1. Instalar dependencias

```bash
npm install
npm install helmet@8.3.0 express-rate-limit@8.7.5
```

### 2. Variables de entorno

Configurá las variables necesarias en tu entorno o archivo de configuración local (sin subir credenciales ni secretos reales al repositorio):

* **`MONGODB_URI`:** Cadena de conexión a MongoDB apuntando a la base **`reservas_salas_u15`** (por ejemplo, `mongodb://127.0.0.1:27017/reservas_salas_u15`).
* **`PORT`:** Puerto HTTP en el que escucha el servidor (si aplica en tu configuración local).
* **Secreto de sesión:** Clave usada para firmar las cookies de sesión en la configuración de sesiones (`config/sesion.js`).

### 3. Ejecución y verificaciones

```bash
npm run start:local
npm run check
npm audit
```

## Base de datos (`reservas_salas_u15`) y modelo `Reserva`

El proyecto opera sobre la base de datos **`reservas_salas_u15`** y la colección `reservas`:

* **`propietario`:** Campo `ObjectId` con `ref: "Usuario"`, `required: true` e `immutable: true`. Se asigna automáticamente desde la sesión del usuario autenticado (`req.session.usuario.id`) al crear una reserva y no se acepta ni sobrescribe desde el cuerpo enviado por el cliente.
* **Campos de negocio:** `estudiante`, `email`, `sala` (`"Sala Norte"`, `"Sala Sur"`, `"Sala Multimedia"`), `fecha`, `turno` (`"Mañana"`, `"Tarde"`, `"Noche"`), `personas` (entero entre `1` y `6`) y `estado` (`"pendiente"` por defecto o `"confirmada"`).

## Reglas de propiedad y manejo de permisos

La validación de propiedad se centraliza en `comprobarPropiedad(id, usuarioId)` dentro de `src/servicios/reservas-mongo.js`:

1. Valida el formato del `id` de la reserva y de `usuarioId`.
2. Si no hay sesión o el identificador de usuario no es válido, lanza un error con `estadoPermiso = 401` (*"Iniciá sesión para continuar."*).
3. Si la reserva no existe, lanza un error con `estadoPermiso = 404` (*"El registro no existe."*).
4. Si `documento.propietario` no coincide con `usuarioId`, lanza un error con `estadoPermiso = 403` (*"Solo la cuenta creadora puede realizar esta acción."*).

### Operaciones protegidas

* **Cambios parciales (`PATCH /api/reservas/:id`, `GET /reservas/:id/estado`, `POST /reservas/:id/estado`):** Verifican propiedad en el servicio y filtran por `{ _id: id, propietario: usuarioId }`.
* **Reemplazo completo (`PUT /api/reservas/:id`, `GET /reservas/:id/editar`, `POST /reservas/:id/editar`):** Verifican propiedad, conservan `propietario: usuarioId` en el documento de reemplazo y filtran por `{ _id: id, propietario: usuarioId }`.
* **Eliminación (`DELETE /api/reservas/:id`, `GET /reservas/:id/eliminar`, `POST /reservas/:id/eliminar`):** Verifican propiedad y eliminan únicamente si coinciden `_id` y `propietario`.

El middleware centralizado `src/middleware/errores.js` captura los errores con `estadoPermiso` (`401`, `403`, `404`) y responde en JSON para rutas `/api/` o renderiza la vista correspondiente con el código de estado HTTP en la web.

## Privacidad en el listado y lectura privada del autor (`populate`)

* **Catálogo / listado general (`GET /reservas`, `GET /api/reservas`, `GET /api/reservas/consulta`):** No expone hashes de contraseña ni publica correos de cuentas de usuario en las tarjetas del listado.
* **Acciones en el detalle (`views/reservas/detalle.ejs`):** Los enlaces de gestión (ver cuenta creadora, editar, cambiar estado y eliminar) solo se muestran cuando `usuario && usuario.id === reserva.propietario`.
* **Lectura privada del autor (`GET /reservas/:id/autor` y `GET /api/reservas/:id/autor`):** Requieren sesión (`exigirSesion`), validan `comprobarPropiedad(id, usuarioId)` y consultan:

```javascript
const documento = await Reserva.findOne({
  _id: id,
  propietario: usuarioId,
})
  .populate("propietario", "email")
  .lean();
```

Solo se proyecta `email` (y el `_id` de la cuenta), devolviendo `{ autor: { id, email } }` en la API o renderizando `views/reservas/autor.ejs` en la web, sin exponer `claveHash`.

## Protección CSRF ligada a la sesión

Implementada en `src/middleware/csrf.js` y montada en `src/app.js` tras la sesión y `compartirUsuario`:

* Genera un token aleatorio de 32 bytes en hexadecimal (`req.session.csrfToken`) y lo expone en `res.locals.csrfToken`.
* Permite los métodos seguros `GET`, `HEAD` y `OPTIONS`.
* Para métodos de escritura (`POST`, `PUT`, `PATCH`, `DELETE`), compara el token recibido mediante `crypto.timingSafeEqual`:
  * **Sitio web:** Lee `req.body._csrf` (enviado mediante `<input type="hidden" name="_csrf" value="<%= csrfToken %>">` en los formularios `POST`) y elimina `req.body._csrf` tras validarlo para no alterar los validadores del recurso.
  * **API (`/api/...`):** Lee el encabezado `X-CSRF-Token`. El cliente puede obtener el token vigente de la sesión consultando `GET /api/auth/csrf`.
* Si el token falta, no tiene formato válido o no coincide, responde `403`.
* Al iniciar o cerrar sesión (cuando cambia o se destruye la sesión), se debe obtener o usar el token correspondiente a la sesión activa.

## Límite de intentos de login y cabeceras con `helmet`

* **Rate limit en login (`src/middleware/limite-ingreso.js`):** Configurado con `express-rate-limit@8.7.5` y aplicado en `POST /auth/login` y `POST /api/auth/login`. Ante un exceso de intentos en la ventana definida, responde con estado `429` (JSON en `/api/` y vista de login en web).
* **Cabeceras de seguridad (`helmet@8.3.0`):** Montado en `src/app.js` para añadir cabeceras defensivas estándar en las respuestas HTTP.

## Matriz de pruebas

Para verificar todos los requisitos del TP 15, utilizá **dos cuentas distintas** (Cuenta A: creadora/dueña y Cuenta B: no dueña) y al menos **4 reservas** (2 por cuenta), más una reserva descartable para probar eliminación.

### 1. Propiedad, permisos y `populate`

| Caso | Actor / Sesión | Solicitud | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| Lectura pública del listado | Sin sesión / Cualquier cuenta | `GET /reservas` y `GET /api/reservas` | `200`, sin exponer `claveHash` ni emails de cuentas | [ ] |
| Detalle como propietario | Cuenta A (dueña) | `GET /reservas/:idA` | `200`, muestra enlaces de editar, estado, eliminar y ver autor | [ ] |
| Detalle como otra cuenta | Cuenta B (no dueña) | `GET /reservas/:idA` | `200`, oculta acciones de gestión y enlace de autor | [ ] |
| Ver autor (dueño) | Cuenta A (dueña) | `GET /api/reservas/:idA/autor` | `200`, `{ autor: { id, email } }` sin `claveHash` | [ ] |
| Ver autor (no dueño) | Cuenta B (no dueña) | `GET /api/reservas/:idA/autor` | `403`, acceso denegado | [ ] |
| Ver autor (sin sesión) | Sin sesión | `GET /api/reservas/:idA/autor` | `401`, requiere iniciar sesión | [ ] |
| Cambio parcial (no dueño) | Cuenta B (no dueña) | `PATCH /api/reservas/:idA` | `403`, datos sin modificar | [ ] |
| Reemplazo completo (no dueño) | Cuenta B (no dueña) | `PUT /api/reservas/:idA` | `403`, datos sin modificar | [ ] |
| Eliminación (no dueño) | Cuenta B (no dueña) | `DELETE /api/reservas/:idA` | `403`, reserva sigue existiendo | [ ] |
| Reemplazo completo (dueño) | Cuenta A (dueña) | `PUT /api/reservas/:idA` | `200`, actualiza campos y conserva `propietario` | [ ] |
| Eliminación (dueño) | Cuenta A (dueña) | `DELETE /api/reservas/:idDescartable` | `204`, reserva eliminada | [ ] |
| Reserva inexistente | Cuenta A | `PATCH /api/reservas/:idInexistente` | `404`, recurso no encontrado | [ ] |

### 2. Protección CSRF (Web y API)

| Caso | Canal | Acción | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| Obtener token CSRF | API | `GET /api/auth/csrf` | `200`, devuelve `{ csrfToken }` | [ ] |
| Escritura sin token | API | `POST / PUT / PATCH / DELETE` sin `X-CSRF-Token` | `403`, solicitud rechazada | [ ] |
| Escritura con token válido | API | `POST / PUT / PATCH / DELETE` con `X-CSRF-Token` vigente | `200` / `201` / `204` | [ ] |
| Formulario sin `_csrf` | Web | Quitar `<input type="hidden" name="_csrf">` en DevTools y enviar `POST` | `403`, cambios no guardados | [ ] |
| Formulario con `_csrf` válido | Web | Enviar formulario normal de login/edición/estado | Operación exitosa (`303` / `200`) | [ ] |

### 3. Rate Limiting y Cabeceras (`helmet`)

| Caso | Solicitud | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- |
| Exceso de intentos de login (API) | Enviar `POST /api/auth/login` superando el límite de la ventana | `429`, mensaje JSON de demasiados intentos | [ ] |
| Exceso de intentos de login (Web) | Enviar `POST /auth/login` superando el límite de la ventana | `429`, renderiza vista de login con error | [ ] |
| Cabeceras HTTP de seguridad | `GET /` o `GET /api/reservas` | Incluye cabeceras de `helmet` (ej. `X-Content-Type-Options: nosniff`) | [ ] |

## Auditoría de dependencias (`npm audit`)

Antes de la entrega, ejecutá `npm audit` en el directorio del proyecto para verificar el estado de los paquetes instalados:

* Registrá en esta sección si `npm audit` reporta **0 vulnerabilidades** o si aparece algún hallazgo en dependencias transitivas, indicando su nivel de severidad y si corresponde a entorno de desarrollo o producción.
* Evitá ejecutar `npm audit fix --force` sin revisar compatibilidad de versiones con Express, Mongoose y las dependencias requeridas por el TP.