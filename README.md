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
- `misiones/data.js`: banco de 80 misiones y tipo de protección propuesto (infiltración / protegida / bonificación), editable por partida desde el panel del Game Master.
- `misiones/app.js`: lógica (misiones, acusaciones, créditos, Black Market, cajas, eventos, resultados).
- Las partidas se guardan en `games/SM-<código>`; el celular del Game Master dirige la partida.
