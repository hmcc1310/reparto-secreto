# Reparto Secreto

Página para repartir cartas de roles ocultos (dos habitaciones y una bomba) a los celulares de los jugadores.

- `index.html`: toda la página. La configuración de Firebase está al inicio del archivo.
- Se publica con GitHub Pages desde la rama `main` (carpeta raíz): https://hmcc1310.github.io/reparto-secreto/ . El archivo `.nojekyll` hace que GitHub publique los archivos tal cual. (`netlify.toml` queda de la publicación anterior en Netlify.)
- Datos en Firebase Firestore (proyecto `r1b-94a8f`): colecciones `games`, `games/{código}/players` y `templates`.

## Probar sin gente (simulador)
En la sala del anfitrión, sección «🤖 Simulador»: «Agregar bots» crea jugadores de prueba. «Jugar como» abre una pestaña con la pantalla de ese bot (`?code=XXXX&as=<id>`). El «Piloto automático» hace que los bots elijan rehenes, acepten el liderazgo y respondan el final.

## Secret Missions (`misiones/`)
Segundo juego: https://hmcc1310.github.io/reparto-secreto/misiones/
- `misiones/index.html`: estilos, conexión a Firebase y utilidades compartidas.
- `misiones/data.js`: banco V3 de 329 misiones (165 individuales, 84 cooperativas, 80 especiales) y bancos V4 de Activity Cards (11), Master Cards (17) y Moose Rules (30). Conserva las 80 misiones antiguas solo para mostrar historiales.
- `misiones/core.js`: constantes, configuración editable por partida (`g.cfg`), módulos y presets, catálogo de la tienda y reglas de visibilidad de las Moose Rules.
- `misiones/engine.js`: lo que corre en el celular del Game Master (director cada segundo, invitaciones a cooperativas, validaciones, poderes, reglas, títulos, actividades, pausa global y fin de partida).
- `misiones/ui.js`: pantallas del jugador, panel del Game Master (Solicitudes, Partida, Módulos, Ajustes) y resultados.

Simulador: en Partida → Simulador se agregan bots y, con «Bots automáticos», juegan solos (reportan, aceptan cooperativas, acusan, compran, consultan y reportan reglas) mientras el panel del Game Master esté abierto. La guía «Cómo se juega» aparece en el inicio, en la sala de espera y en el expediente.

Sin servidor: la visibilidad limitada de las reglas se respeta en pantalla y los enfriamientos de cada jugador se guardan en Firestore (sobreviven a recargar), pero el texto de la regla sí llega al celular.
- Las partidas se guardan en `games/SM-<código>`; el celular del Game Master dirige la partida.
