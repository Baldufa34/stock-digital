# Stock Digital · Voxflows

SaaS de inventario y reservas para comercios con ventas presenciales y pedidos recibidos por mensajes de Instagram o WhatsApp. Una sola aplicación y base de datos sirven a varios negocios. Cada negocio empieza sin productos, pedidos ni movimientos. No existe un modo de demostración en producción.

## Puesta en marcha

### 1. Supabase

Crea un proyecto dedicado a Stock Digital. En Authentication, habilita el acceso por correo y contraseña y **mantén activada la confirmación de correo**. Configura el envío fiable de correos (SMTP propio para producción) y las protecciones de alta, inicio de sesión y recuperación disponibles en tu proveedor.

En Authentication → Users, crea tu usuario de Voxflows con un correo confirmado y copia su UUID. Este UUID será el administrador de la plataforma, con capacidad de dar de alta y suspender negocios. Nunca uses un correo o un UUID de otra persona sin autorización.

En Authentication → URL Configuration, configura la URL de producción del sitio como Site URL. Autoriza las URL de retorno de confirmación y recuperación del propio dominio. Las invitaciones usan /?invite=TOKEN, así que incluye esa ruta con el comodín de query admitido por Supabase, por ejemplo https://tu-dominio.vercel.app/**. No autorices dominios ajenos.

### 2. Vercel

Importa el repositorio stock-digital, con la raíz del proyecto en la carpeta principal. Se incluye vercel.json con el comando npm run build y el directorio dist. Usa Node.js 24. Debe desplegarse también la función api/stock.js.

En Settings → Environment Variables, configura:

| Variable de servidor | Contenido |
| --- | --- |
| SUPABASE_URL | Project URL de Supabase (HTTPS) |
| SUPABASE_PUBLIC_KEY | Publishable key o la antigua anon key. Nunca la secret/service_role key. |
| DATABASE_URL | URI privada PostgreSQL del proyecto (preferiblemente del pooler con cifrado, usando el rol que pueda crear y administrar el esquema privado). |
| PLATFORM_ADMIN_ID | UUID del usuario administrador creado en Authentication. |

No uses prefijo VITE_ para estas variables. No guardes DATABASE_URL en Git ni la compartas por chat. Las credenciales de base de datos solo se utilizan en el servidor. La API devuelve al navegador únicamente la URL y la clave pública de autenticación.

Despliega de nuevo tras añadir las cuatro variables. El primer acceso autenticado crea las tablas privadas si no existen. En local puedes copiar .env.example como .env.local y ejecutar npm ci y npm run dev.

Si falta configuración, se muestra una pantalla de servicio en configuración. No se crea un almacén local ni se insertan datos ficticios.

### 3. Dar de alta un cliente

1. Inicia sesión con tu usuario administrador.
2. En **Administrar negocios**, introduce el nombre comercial y correo del propietario y pulsa **Crear negocio**.
3. Copia el enlace privado y envíaselo a esa persona. Tiene siete días para registrarse o iniciar sesión con ese correo confirmado y aceptar la invitación.
4. Su espacio de trabajo empieza vacío. En Ajustes puede definir el nombre, subir su logotipo e invitar a empleados con su propio correo.
5. Cada empleado tiene una cuenta individual. Puede gestionar inventario y pedidos de los negocios que le han asignado. Solo el propietario puede cambiar los ajustes y gestionar el equipo.
6. Si un cliente deja de contratar el servicio, usa Suspender desde tu panel. El acceso al inventario y las confirmaciones de reservas de ese negocio quedan bloqueados. Reactivar conserva la información.

Una cuenta puede pertenecer a varias tiendas y elegir entre ellas. El administrador de Voxflows controla los accesos sin recibir automáticamente permiso para consultar inventarios privados. No hay cobros automáticos. Controla las altas y bajas según los pagos acordados con cada cliente.

## Uso diario

La cifra que importa al responder a un mensaje es **disponible = físico − reservado**. Cada código identifica una variante (modelo, talla y color) de una tienda. El mismo código puede existir en negocios diferentes con un stock independiente.

1. Haz un recuento inicial por variante. Escanea un código de cada variante y completa la ficha. Si un proveedor reutiliza códigos entre tallas, asigna etiquetas internas distintas. También puedes escribir un código manual.
2. Registra cada venta de mostrador, entrada, devolución y merma. El escaneo por sí solo no modifica cantidades. Al abrir el producto, la aplicación comprueba el stock actual. Si existen reservas confirmadas, aparece un aviso con la cantidad apartada, la libre y los pedidos asociados. No permite vender ni retirar más unidades de las que quedan libres, aunque otra reserva se confirme durante la venta. Separa físicamente las unidades apartadas. Si no se puede verificar el inventario por falta de conexión, la operación de venta queda bloqueada.
3. Al recibir un mensaje, crea una reserva manual desde Pedidos o genera un enlace privado para que el comprador confirme. El enlace pendiente caduca en 24 horas y no aparta las prendas hasta su confirmación. Si falta una unidad, ninguna línea del pedido queda reservada.
4. Al entregar un pedido, pulsa Entregar pedido una sola vez. Si se cancela, se liberan las unidades. Las reservas confirmadas siguen activas hasta entregarlas o cancelarlas.
5. Revisa Alertas y Movimientos. La exportación CSV contiene el inventario de la tienda elegida.

La aplicación no lee mensajes ni se conecta automáticamente a Instagram, WhatsApp o TPV. El personal crea el pedido; el comprador puede confirmar el enlace sin cuenta ni pago. No prometas disponibilidad si el panel avisa de pérdida de conexión. La cámara requiere HTTPS y permiso del navegador.

## Seguridad y arquitectura

- Supabase Auth valida el usuario en el servidor con getUser(accessToken), incluyendo el correo confirmado. El administrador se identifica por UUID configurado en servidor. No hay contraseña global de tienda.
- El esquema stock_private contiene tenants, members, invites y order_links. Se activa RLS sin políticas de acceso desde clientes y se revocan permisos de anon y authenticated. La conexión de aplicación usa un rol de servidor propietario de las tablas; el control de acceso de esa conexión se realiza en la API con comprobaciones de pertenencia, roles y estado de cada tienda.
- La invitación de propietario o empleado requiere el token de invitación y el correo confirmado correspondiente. Los tokens son aleatorios, de un solo uso, caducan y pueden revocarse. Los empleados no pueden asignarse roles ni acceder a otros inventarios.
- El servidor nunca confía en un identificador de tienda enviado por el navegador sin comprobar los permisos. Cada lectura o escritura pasa por ese control. Las reservas por enlace obtienen su tienda mediante el token almacenado en el servidor.
- La escritura utiliza una transacción PostgreSQL con bloqueo de fila y comprobación de revisión. Dos confirmaciones simultáneas de la última unidad no pueden reservarla dos veces. El panel sincroniza cada cinco segundos y al recuperar el foco.
- Las asociaciones de empleados se pueden revocar sin eliminar el historial. Los nuevos movimientos internos guardan el correo del usuario que los registró. Los enlaces deben compartirse en privado.
- La versión anterior utilizaba stock_private.store y STOCK_KEY. Si existiera un inventario real de esa versión, se conserva su tabla, pero no se importa automáticamente a ninguna tienda. Asigna y migra los datos expresamente antes de retirar ese almacén. Elimina STOCK_KEY del entorno tras la transición.
- Este diseño guarda un JSONB por tienda, adecuado para comercios pequeños durante el piloto. Antes de operar a gran escala, considera tablas relacionales con paginación, límites por negocio y auditoría más completa. Configura copias de seguridad de PostgreSQL, recuperación probada, vigilancia de errores y limitación de solicitudes de la API. El CSV no sustituye una copia restaurable.

## Pruebas

```sh
npm ci
npm test
npm run build
```

Las pruebas del motor, configuración y autenticación se ejecutan sin base externa. La prueba de integración multinegocio usa TEST_DATABASE_URL con una base PostgreSQL **desechable y separada**; nunca usa los datos de producción.

```sh
TEST_DATABASE_URL='postgresql://...' npm test
```

Antes de incorporar el primer cliente, confirma el envío real de emails de Supabase, la recuperación de contraseña, el acceso de dos negocios diferentes, la revocación de un empleado, la suspensión y reactivación, el lector de códigos con un móvil físico, los enlaces de confirmación y una copia de seguridad. Prueba las dos reservas simultáneas de la misma unidad. El recuento inicial debe verificarse físicamente.


### Escáner móvil y eliminación

En el panel, **Conectar móvil** genera un QR privado y temporal (20 minutos). Abre el QR con la cámara del teléfono, conecta y escanea una etiqueta. El código queda pendiente en el ordenador; **Abrir producto** comprueba el inventario antes de abrir la variante. El teléfono no recibe datos de productos ni modifica el stock. No hace falta que ambos dispositivos estén en la misma red; ambos requieren Internet y HTTPS para la cámara.

Solo el propietario puede eliminar una variante desde Ajustar stock > Eliminar producto. Se bloquea la eliminación mientras haya reservas o enlaces activos; se conservan los movimientos y los pedidos históricos.

En un despliegue existente con STOCK_DB_MIGRATED=true, aplicar previamente `server/scanner-migration.sql` como administrador de la base de datos. La tabla permanece en el esquema privado y solo el rol de servidor tiene acceso.

### Precios y venta múltiple

Cada variante tiene un precio de venta en euros opcional. Los importes se almacenan como céntimos enteros y los productos antiguos conservan su stock; su precio queda sin especificar hasta que se edite. En **Nueva venta**, escanea sucesivamente los códigos con la cámara local o conecta el móvil para añadir los códigos automáticamente. También se puede buscar por nombre o introducir un código manual. El carrito permite cambiar las cantidades y calcula el total; únicamente descuenta unidades al confirmar. Valida todas las líneas en una misma transacción, respeta las reservas y conserva los importes de cada movimiento. Un pedido conserva el precio conocido al crearse. No se procesan pagos electrónicos.
