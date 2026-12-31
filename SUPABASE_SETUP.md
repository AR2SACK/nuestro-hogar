# Nuestro Hogar 2.5 — activar el hogar privado

> ESTADO INICIAL: **NO ACTIVADO**. Los archivos GitHub solo contienen una integración preparada. Hasta que el propietario cree su proyecto Supabase, aplique las políticas RLS y configure la conexión, la aplicación continúa funcionando en modo local. No hay servidor ni PIN que estén protegiendo remotamente los datos todavía.

## 1. Preparar un proyecto de Supabase

1. Crear un proyecto en [Supabase](https://supabase.com/dashboard) bajo la cuenta del propietario.
2. Si vinculaste el proyecto a GitHub Integration con *Deploy to production*, comprobar que se aplicó [la migración SQL](supabase/migrations/20261230000000_init_private_household.sql). Si no existe integración de despliegue, ejecutar una sola vez [el SQL equivalente](supabase/nuestro-hogar.sql) desde SQL Editor. No realizar ambas operaciones.
3. En Authentication → URL Configuration, configurar:
   - **Site URL:** `https://ar2sack.github.io/nuestro-hogar/`
   - **Redirect URL:** `https://ar2sack.github.io/nuestro-hogar/**`
4. En Authentication → Email Templates, configurar **Magic Link / OTP** para que el correo contenga el código `{{ .Token }}` y no solo un enlace. Si se utiliza el registro confirmado por correo, adaptar también **Confirm sign up**; ver documentación oficial. Los códigos temporales no son un PIN permanente.
5. Invitar al propietario desde Authentication → Users → Invite user. Los usuarios no se crean automáticamente desde la aplicación: `shouldCreateUser: false`.

## 2. Dar acceso a personas concretas

Desde Authentication → Users, copiar el ID UUID del usuario invitado (no necesitas compartirlo públicamente). En SQL Editor:

```sql
-- Crear el hogar; guardar el UUID devuelto.
insert into public.nh_households(title)
values ('Nuestro Hogar')
returning id;

-- Dar acceso al propietario. Reemplazar los UUID indicados.
insert into public.nh_members(household_id,user_id,role)
values ('<HOUSEHOLD_UUID>','<OWNER_AUTH_UID>','owner');
```

Invitar al segundo integrante en Authentication → Users y, cuando tenga un UUID, ejecutar:

```sql
insert into public.nh_members(household_id,user_id,role)
values ('<HOUSEHOLD_UUID>','<SECOND_AUTH_UID>','member');
```

Solo los UUID agregados podrán consultar los documentos. Una sesión de otro correo, aunque sea válida, **no** implica autorización para este hogar. Si algún día se revoca un acceso:

```sql
delete from public.nh_members
where household_id='<HOUSEHOLD_UUID>'
  and user_id='<AUTH_UID_TO_REVOKE>';
```

En esta primera versión, propietario y miembro autorizado pueden consultar y modificar ambos documentos. No se ha implementado todavía una interfaz de invitaciones ni roles de solo lectura.

## 3. Conectar GitHub Pages

Editar exclusivamente `cloud-config.js`:

```js
window.NH_CLOUD_CONFIG = Object.freeze({
  url: 'https://TU-PROYECTO.supabase.co',
  publishableKey: 'sb_publishable_TU_CLAVE_PUBLICA',
  householdId: '<HOUSEHOLD_UUID>'
});
```

La URL del proyecto, la **publishable key** (o la clave anon heredada) y el UUID del hogar son datos publicables; no confieren permisos por sí solos. **Nunca incorporar a GitHub ni al JavaScript una clave `service_role`, `sb_secret_`, contraseña de base de datos ni JWT de usuario.**

El script bloqueará la interfaz mientras valide la sesión y pertenencia al hogar. No desactives RLS. Antes de ingresar datos reales, comprueba las políticas ejecutándolas en el proyecto. No consideres segura la app si alguien puede consultar `nh_documents` con una credencial anónima.

## 4. Importar los datos iniciales sin perder información

1. Desde el navegador que contiene el presupuesto e inversiones correctos, usar antes la opción **Mis datos → Descargar respaldo JSON**.
2. Activar la conexión y entrar con el correo del propietario y su código temporal.
3. Seguir la pantalla **1. Descargar respaldo local** y **2. Subir mis datos a la nube privada**.
4. En el otro dispositivo, ingresar con el correo autorizado, descargar primero su propio respaldo local y después elegir **Utilizar los datos compartidos**.
5. Verificar que las posiciones, unidades, plataformas, valoraciones y presupuestos coincidan en ambos dispositivos.

La primera carga no borra automáticamente los datos de origen. Los documentos `budget` y `tracking` se sincronizan de forma independiente, con revisión atómica para impedir sobrescrituras silenciosas. Ante conflictos de edición se suspende el envío: descargar el respaldo JSON y comparar antes de reemplazar una versión.

## 5. Pruebas de privacidad obligatorias

- [ ] El sitio en modo privado bloquea la interfaz sin iniciar sesión.
- [ ] Un correo no invitado no puede obtener acceso.
- [ ] Un usuario autenticado pero no incorporado a `nh_members` no puede consultar `nh_documents`.
- [ ] Sin token de usuario, una petición REST a `nh_documents` no revela filas (RLS).
- [ ] Se puede sincronizar un cambio del presupuesto y una operación de inversiones desde dos dispositivos autorizados.
- [ ] El respaldo local se puede descargar e importar sin cambiar importes históricos.
- [ ] Al cerrar sesión se oculta la interfaz y se retiran los documentos locales compartidos de este navegador.

Para actualizaciones casi instantáneas, habilitar `nh_documents` en la publicación `supabase_realtime`; de lo contrario la app vuelve a consultar cada 30 segundos mientras esté visible, además de consultar al volver a la pestaña.

## Límites y seguridad

- La protección de los datos **en servidor** se aplica mediante Supabase Auth y políticas RLS. El código HTML de GitHub Pages es público; los datos no deben publicarse en archivos ni convertirse en variables globales.
- La aplicación usa caché local en el navegador mientras la sesión está activa. En equipos compartidos, cerrar sesión y proteger el sistema operativo. Los respaldos JSON descargados deben tratarse como archivos confidenciales.
- No es cifrado de extremo a extremo. Los datos son legibles para los servicios de base de datos y administradores autorizados.
- La sincronización exige Internet; si hay conflicto o falla el envío, se conserva la copia local hasta que el usuario resuelva el problema.
- Un PIN de seis dígitos fijo, implementado solo en JavaScript, **no** ofrece control de acceso seguro. La primera versión usa un código temporal de correo, comprobado por el servidor.
- No se ha probado aún una conexión con un proyecto Supabase real; se debe validar el flujo de autenticación, permisos, carga inicial y sincronización antes de poner datos reales.

## GitHub Integration — migraciones automáticas

El repositorio ahora contiene `supabase/config.toml` y `supabase/migrations/20261230000000_init_private_household.sql`. Según la [documentación de GitHub Integration](https://supabase.com/docs/guides/deployment/branching/github-integration), Supabase detecta y aplica migraciones nuevas en `supabase/migrations` **únicamente cuando el proyecto ya está vinculado a este repositorio y la opción Deploy to production está activada** para la rama principal. Que GitHub esté conectado como método para iniciar sesión en Supabase **no significa necesariamente** que esta integración de despliegue esté activada.

**No ejecutes también el SQL del archivo `supabase/nuestro-hogar.sql` manualmente si la migración ya se aplicó con éxito.** Puedes verificarlo desde Supabase Dashboard → Database → Migrations y después comprobar las tablas `public.nh_households`, `public.nh_members`, `public.nh_documents` y sus políticas RLS.

Para que la web tenga un hogar real seguirán siendo necesarios, una vez aplicada la migración: (1) crear el registro del hogar, (2) invitar y autorizar a los usuarios por su UUID, (3) configurar Email OTP y Redirect URLs y (4) añadir la **URL y la publishable key** del proyecto junto con el **UUID del hogar** en `cloud-config.js`. Son datos publicables; nunca uses service_role ni claves secretas. No hay forma segura de deducir estos identificadores por el nombre del repositorio.

## Verificación tras vincular GitHub al proyecto

Si ya está seleccionado el repositorio `AR2SACK/nuestro-hogar`, el directorio `.`, la rama `main` y la opción **Deploy to production**, pulsa **Save changes**. El siguiente commit en la rama principal inicia el proceso de despliegue. Confirma en el proyecto de Supabase que figure la migración `20261230000000_init_private_household` como aplicada. Si se muestra error de migración, revisa el registro del despliegue antes de intentar ejecutar el mismo SQL desde SQL Editor.

Este proyecto almacena únicamente el esquema en GitHub, nunca credenciales privadas de la base. La página seguirá en modo local hasta completar después la autorización de usuarios y el archivo `cloud-config.js`.

## Alta guiada del primer propietario

Después de comprobar RLS en **Database → Policies**:

1. En **Authentication → URL Configuration**, configura Site URL y Redirect URLs exactamente como se indican arriba.
2. En el plan Free con el SMTP predeterminado, las plantillas de correo pueden ser de solo lectura. El acceso usa el **Magic Link estándar**, sin necesidad de cambiar la plantilla ni contratar SMTP. El cliente llama a `signInWithOtp` con `shouldCreateUser: false` y el enlace inicia sesión automáticamente.
3. En **Authentication → Users → Add user → Send invitation**, invita la dirección de correo del propietario. No se debe pegar la contraseña en GitHub ni compartirla con terceros.
4. Cuando el usuario aparezca en la lista, abre el SQL Editor y ejecuta **una copia privada** de `supabase/manual-setup/01-register-owner.sql` sustituyendo el marcador del correo solo dentro del SQL Editor. La consulta es idempotente para ese propietario: si ya tiene un hogar propio, no crea otro.
5. Ejecuta la consulta de verificación comentada al final del archivo para obtener el `household_id`. Es un identificador público, no una contraseña.
6. En **Project Settings → API Keys**, copia únicamente la **Publishable key** y la **Project URL** (en este proyecto: `https://umpuuhpiabmdclygoumr.supabase.co`). La contraseña de Postgres y la `secret key/service_role` jamás deben figurar en `cloud-config.js`.
7. Una vez que estén confirmados el propietario, la clave pública y el UUID del hogar, rellena `cloud-config.js` **en un solo commit**: completar solo la URL bloquea temporalmente la aplicación, pues exige los tres valores para mostrar el acceso privado.

**Importante:** no activar la conexión con datos financieros reales hasta realizar las pruebas de rechazo para un usuario no autorizado y de sincronización desde dos dispositivos. En esta primera versión, los usuarios autorizados son editores de ambos documentos.

## Recuperar un enlace de invitación caducado

Un enlace de invitación/OTP es de un solo uso y tiene una caducidad; la URL puede devolver `error_code=otp_expired`. Con la versión `cloud-sync.js?v=2.5.1`, al visitar el sitio la pantalla de acceso ofrece otra vez el formulario de correo incluso cuando Supabase devuelve `Auth session missing!`. No se borran ni sobreescriben los datos locales por este error.

Para iniciar sesión, abre la página normal `https://ar2sack.github.io/nuestro-hogar/` (sin parámetros `error`), introduce **el correo autorizado** y solicita un enlace nuevo. El sistema ahora utiliza el **Magic Link predeterminado**. No es necesario cambiar la plantilla ni configurar SMTP personalizado para iniciar sesión mediante el enlace. Si la invitación inicial no se aceptó y el correo no llega o el usuario está pendiente, vuelve a invitarlo desde **Authentication → Users**. No compartas aquí el código temporal ni enlaces de invitación activos.

## Magic Link (v2.5.2) — plan Free

Desde junio de 2026, los proyectos nuevos del plan gratuito de Supabase que utilizan su SMTP predeterminado no pueden editar las plantillas de autenticación sin configurar un proveedor SMTP propio. **No es necesario hacerlo para Nuestro Hogar**: la app usa el enlace de acceso predeterminado. El formulario pide el correo autorizado, envía un enlace de un solo uso y el SDK de Supabase recupera la sesión al abrirlo. El formulario para introducir código numérico ya no se muestra.

Usa el enlace más reciente, sin compartirlo, desde el dispositivo donde quieres consultar los datos. Si la redirección envía al sitio equivocado, comprueba Authentication → URL Configuration (Site URL y Redirect URLs). No añadas enlaces de invitación ni JWT en archivos públicos, consultas o capturas.
