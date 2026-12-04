# Historial de visualitzacions i analítiques

Les noves visualitzacions es desen a `video_view`, amb instant del servidor en UTC,
vídeo i usuari opcional. Les anònimes tenen `user_id = null` i compten igualment
al total i a les visites diàries del vídeo. No s'assignen a un compte si més tard
la persona inicia sessió. Les analítiques només retornen dades agregades, sense
identitats dels espectadors.

La migració Flyway V8 conserva `video.view_count` i crea el registre buit. No
reconstrueix visites antigues, incloses les dels vídeos precarregats i canals
ficticis. Les reproduccions noves d'aquests vídeos sí que poden formar part de
l'historial d'un espectador autenticat. `view_tracking_started_at` indica l'inici
de la recollida per vídeo: la migració per als existents i la creació per als nous.
No s'ofereix cap analítica pública dels canals del catàleg.

## Registrar una visualització

`POST /api/videos/{videoId}/views`

Endpoint públic amb sessió OIDC opcional. El client ha d'enviar les credencials
de sessió si vol registrar l'historial personal (`withCredentials: true` en Axios
quan frontend i backend tenen orígens diferents).

```json
{"playbackId":"56ad337b-291a-4522-a8b8-773655c73bf6"}
```

Resposta `200`:

```json
{"recorded":true,"viewsCount":123}
```

El reproductor genera un UUID per visita, envia la petició en començar a
reproduir-se i conserva l'UUID per a tots els reintents d'aquella visita. Pausar i
reprendre no ha d'enviar una visita nova. Tornar a obrir el vídeo genera un altre
UUID. L'autoplay i les visites del mateix creador també compten.

Un reintent torna `recorded: false` i el total actual. Bloqueig de la fila del
vídeo, clau única `(video_id, playback_id)` i transacció mantenen el registre i el
comptador consistents, també amb peticions concurrents. Això deduplica reintents;
no compta espectadors únics ni impedeix generar visites amb UUID nous.

Per compatibilitat amb el frontend existent, una petició sense cos continua
retornant `204`, però també crea el registre. Sense `playbackId` el servidor no
pot deduplicar reintents de xarxa d'aquest client antic. Un cos present però
invàlid (`{}`, UUID invàlid o nul) retorna `400`. Un vídeo inexistent, inactiu o
no disponible al mode de mitjans actual retorna `404`.

## Historial privat

`GET /api/users/me/history?page=0&size=20`

Requereix sessió. `page` va de 0 a 100000 i `size` d'1 a 50.

```json
{
  "items": [
    {"video": {"id":"...","title":"..."}, "lastViewedAt":"2026-12-04T10:00:00Z"}
  ],
  "hasMore": false
}
```

`video` té els mateixos camps que `PublicVideoResponseDTO`. Cada vídeo apareix
una sola vegada, ordenat per última visualització descendent i UUID descendent
en cas d'empat. L'agrupació i el filtre d'actius/disponibles es fan abans de
paginar. A → B → A mostra A i després B, tot conservant tres esdeveniments.
La paginació és per número de pàgina; noves visualitzacions entre peticions poden
desplaçar entrades. El consumidor ha de deduplicar per ID o reiniciar la llista.

## Visites diàries del vídeo propi

`GET /api/users/me/video-analytics/{videoId}/views?from=2026-12-01&to=2026-12-05&timezone=Europe/Madrid`

Requereix sessió i propietat del vídeo. Conserva l'accés a les dades dels vídeos
propis eliminats lògicament. Un ID aliè o inexistent retorna `404`.

`from` és inclusiva i `to` exclusiva, totes dues dates ISO. L'interval ha de tenir
entre 1 i 366 dies. `timezone` és una zona horària IANA o `UTC`, per defecte
`Europe/Madrid`. L'agrupació respecta el canvi d'hora i retorna zeros als dies
sense visites. Paràmetres invàlids retornen `400`.

```json
{
  "videoId":"...",
  "trackingStartedAt":"2026-12-01T10:00:00Z",
  "timezone":"Europe/Madrid",
  "points":[
    {"date":"2026-12-01","views":3},
    {"date":"2026-12-02","views":0},
    {"date":"2026-12-03","views":1},
    {"date":"2026-12-04","views":0}
  ]
}
```

El gràfic ha d'indicar que abans de `trackingStartedAt` no es disposa de dades
temporals; els zeros d'aquell període no demostren absència de visites.
`GET /api/users/me/video-analytics` conserva el resum existent de totals, likes
i comentaris. El total històric pot superar la suma de les visites registrades.

## Validació i integració pendent del frontend

Les proves d'integració cobreixen anònims/autenticats, historial privat paginat,
dies buits, canvi d'hora, propietat, esborrat lògic, concurrència i rollback. La
prova de migració utilitza H2 en mode PostgreSQL; s'ha de validar també sobre
PostgreSQL abans del desplegament.

Aquesta entrega només modifica el backend. La pantalla d'historial, els gràfics,
l'enviament de `playbackId`/credencials i el contracte Swagger mantingut a
`frontend/src/pages/openApi.ts` queden per a la integració del frontend.

Verificació d'aquesta entrega: `mvn -o clean verify -Pcoverage`, 127 proves
passades i 2 omeses perquè Windows no permet crear symlinks. Cobertura global:
97,96% de línies i 81,91% de branques; els tres serveis nous tenen 100% de línies.

El test `frontend/src/pages/openApi.test.ts` que compara les rutes dels
controladors amb Swagger falla fins a actualitzar la documentació del frontend:
hi falten els dos GET nous i també `/api/startup/status`, que ja existia abans
d'aquesta entrega. Els altres tres tests d'aquest fitxer passen. No s'ha modificat
cap fitxer del frontend per mantenir l'abast acordat.
