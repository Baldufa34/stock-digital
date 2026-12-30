# Stock Digital

Inventario para una tienda que vende en el mostrador y recibe pedidos por mensajes de Instagram y WhatsApp. Interfaz en español diseñada en MagicPath. Los productos de las capturas son de demostración.

![Panel de inventario](docs/inventario.png)

[Ver el panel en móvil](docs/movil.png)

## Cómo evitar vender la última prenda dos veces

La cifra que importa al responder a un mensaje es **disponible = físico − reservado**. Si quedan dos camisetas M y una está apartada, solo puedes vender una. Si la clienta recoge su reserva, queda una camiseta libre y ninguna reservada.

| Operación con una prenda | Físico | Reservado | Disponible |
| --- | ---: | ---: | ---: |
| Entrada o devolución apta para vender | +1 | 0 | +1 |
| Venta directa o retirada | −1 | 0 | −1 |
| Crear un enlace pendiente | 0 | 0 | 0 |
| Reservar al recibir un mensaje o confirmar el enlace | 0 | +1 | −1 |
| Cancelar la reserva | 0 | −1 | +1 |
| Entregar la reserva | −1 | −1 | 0 |

## Primer uso en tienda

1. En **Ajustes**, pon el nombre de la tienda. Haz un recuento inicial por modelo, talla y color. Escanea un código de cada variante y completa la ficha. El código identifica la variante una vez registrada. Si el proveedor reutiliza códigos entre tallas, asigna etiquetas internas distintas. También puedes escribir un código manual.
2. En cada venta de mostrador, escanea, comprueba la talla y el color y pulsa **Registrar venta**. Para una reposición o devolución, usa **Entrada**. Para una merma, usa **Retirada** y escribe el motivo. El escaneo por sí solo nunca modifica cantidades.
3. Al recibir un mensaje, abre **Pedidos → Nuevo pedido**, elige el canal y usa una referencia breve como P125. Añade las prendas. Si ya hay acuerdo, reserva en ese momento y separa físicamente la mercancía.
4. Si necesitas confirmación, activa **Crear enlace de confirmación** y comparte el enlace en privado por WhatsApp o cópialo en el chat de Instagram. El enlace pendiente caduca en 24 horas. Hasta que se confirme, otra persona puede comprar la prenda. Al confirmar se valida el pedido entero. Si falta una unidad, ninguna línea queda reservada.
5. Comprueba el estado en **Pedidos**. Las reservas confirmadas siguen activas hasta que el personal las entregue o cancele. Revisa las pendientes al cerrar la tienda. Para completar una reserva utiliza **Entregar pedido** una sola vez. No registres además una venta en el escáner.
6. Revisa **Alertas** y contrasta el recuento con **Movimientos**. El mínimo de reposición se configura por variante. La exportación CSV es una instantánea del inventario completo.

La aplicación no lee mensajes privados, no envía respuestas automáticas y no se conecta a una caja o TPV. El personal inicia el pedido. La clienta puede confirmar la selección sin clave ni pago. No prometas disponibilidad si el panel avisa de que se ha perdido la conexión.

## Probar la demo

Con Node.js 24 y npm, ejecuta desde la raíz

```sh
npm ci
npm test
npm run dev
```

Abre la dirección local de Vite. Con ambas variables ausentes o vacías aparecen datos ficticios guardados solo en ese navegador. Prueba el código **8437000000013** o restablece los datos en Ajustes. Los enlaces públicos solo funcionan en modo compartido. La demo y sus cambios no se migran a la tienda.

## Activar la tienda compartida

1. Prepara una base PostgreSQL exclusiva de la tienda. En Supabase puedes usar la cadena de conexión PostgreSQL del pooler. Utiliza una conexión cifrada acorde al proveedor y un rol con permiso para crear el esquema privado. No expongas el esquema stock_private a las API públicas.
2. Importa este repositorio en Vercel con la raíz del proyecto en la carpeta principal. Se incluye vercel.json con el comando npm run build y el directorio dist. Debe desplegarse también la función api/stock.js. Servir únicamente dist como alojamiento estático no habilita la API.
3. Configura las dos variables siguientes en el entorno de producción del servidor y despliega de nuevo. Para desarrollo local con datos de prueba, copia .env.example como .env.local y reinicia Vite. Usa una base separada para las pruebas.

| Variable | Contenido |
| --- | --- |
| DATABASE_URL | URI privada de PostgreSQL, incluida la contraseña. No es la URL pública de Supabase. |
| STOCK_KEY | Clave aleatoria de acceso del personal de al menos 32 caracteres. Puedes generarla con `openssl rand -hex 32`. |

No uses el prefijo VITE_ para estas variables. No guardes secretos en Git ni los envíes a compradores. Si solo existe una variable, se bloquea el acceso para evitar trabajar en modo demo por error.

4. Entra por HTTPS, autoriza la cámara y comprueba que aparece **Tienda conectada**. El primer acceso inicializa el almacén vacío. Abre otro dispositivo con la misma clave y verifica una reserva de prueba antes del recuento real.

## Prueba piloto y límites

- Ensaya primero con diez variantes, entre ellas dos tallas del mismo modelo. Prueba una etiqueta real con cada móvil, una venta, una devolución y una cancelación. Comparte dos enlaces para la última unidad en dos navegadores. Solo una confirmación debe prosperar. Entrégala y comprueba que el recuento queda a cero.
- Durante una semana, compara el recuento físico al cierre con el panel y anota las discrepancias y los pedidos aceptados sin existencias. Si se omiten ventas del mostrador, conviene integrar el TPV antes de ampliar el uso.
- Hay una clave compartida por tienda guardada en la sesión de la pestaña. Cierra sesión en terminales compartidos. Rota la clave y vuelve a desplegar si cambia el personal. Configura límites de solicitudes en el alojamiento. No hay cuentas individuales ni auditoría por empleado.
- Cualquier persona con el enlace puede consultar esa selección y confirmarla mientras esté vigente. El resumen no revela la referencia interna ni el recuento. Evita datos personales en notas y referencias.
- El panel consulta cambios cada cinco segundos y al recuperar el foco. La API bloquea la fila de la tienda dentro de una transacción PostgreSQL, verifica la revisión y recalcula la disponibilidad. Ante un conflicto, revisa el estado actualizado antes de repetir. No hay ventas sin conexión.
- El almacén usa una fila JSONB con historial para un piloto de una tienda pequeña. Configura copias de seguridad de PostgreSQL. El CSV no sustituye una copia restaurable. Antes de escalar, separa movimientos, productos y pedidos en tablas con paginación en el servidor.
