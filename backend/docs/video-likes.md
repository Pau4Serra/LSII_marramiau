# Data i ordre dels vídeos agradats

Cada nou `VideoLike` desa `createdAt` amb l'instant UTC del servidor en persistir
el registre. La data no canvia en repetir un `PUT /api/videos/{videoId}/like`
quan el vídeo ja té el m'agrada d'aquell usuari. Treure'l amb `DELETE` i tornar-lo
a posar crea un registre amb una data nova.

`GET /api/users/me/liked-videos` conserva el seu contracte: una llista de
`PublicVideoResponseDTO`, limitada als vídeos actius i disponibles del compte
autenticat. Ara els ordena pel moment del m'agrada, del més recent al més antic,
amb UUID de vídeo descendent per desempatar. La data de pujada no determina
l'ordre. El perfil pot mostrar directament l'ordre de la resposta existent.

La migració Flyway V10 afegeix `video_like.created_at` i un índex per usuari i data.
Els m'agrada anteriors no tenien data coneguda: es conserven amb data nul·la i
apareixen al final, sense inventar quan es van donar. Els totals importats del
catàleg no es converteixen en registres de m'agrada ni es modifiquen.

## Likes diaris d'un vídeo propi

`GET /api/users/me/video-analytics/{videoId}/likes?from=2026-12-01&to=2026-12-05&timezone=Europe/Madrid`

Requereix sessió OIDC i propietat del vídeo. Un vídeo aliè o inexistent retorna
`404`; sense sessió es redirigeix al login (`302`). També es poden consultar els
vídeos propis pendents o eliminats lògicament.

`from` és inclusiva i `to` exclusiva, totes dues dates ISO. L'interval ha de tenir
entre 1 i 366 dies. `timezone` és una zona horària IANA o `UTC`, per defecte
`Europe/Madrid`. L'agrupació respecta el canvi d'hora i retorna tots els dies
ordenats, amb zero als dies sense likes. Paràmetres invàlids retornen `400`.

```json
{
  "videoId": "56ad337b-291a-4522-a8b8-773655c73bf6",
  "timezone": "Europe/Madrid",
  "points": [
    {"date": "2026-12-01", "likes": 3},
    {"date": "2026-12-02", "likes": 0},
    {"date": "2026-12-03", "likes": 1},
    {"date": "2026-12-04", "likes": 0}
  ]
}
```

Només es compten likes amb `created_at` conegut dins l'interval. Els likes antics
sense data i els totals importats no es poden repartir per dies, i per això la
suma dels punts pot ser inferior al total `likeCount`. Els zeros indiquen absència
de registres datats, no garanteixen absència de likes històrics.

La consulta retorna únicament recomptes agregats, sense identitats d'usuaris.
La migració V11 afegeix un índex `(video_id, created_at)` per a aquesta consulta.
No canvia el comportament de posar o treure likes ni els DTOs existents.

Swagger (`frontend/src/pages/openApi.ts`) documenta el nou endpoint i els DTOs
`VideoLikes` i `DailyLikes`. La pantalla d'analítiques encara no el consumeix.
