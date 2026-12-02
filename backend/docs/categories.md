# API de categories

El catàleg és l'enum `Category`. Un vídeo pot tenir diverses categories; es
persisteixen a `video_categories`. No cal cap migració. Els DTOs de vídeo
retornen `categories` com una llista de codis, per exemple `["MUSIC"]`.

## Catàleg públic

`GET /api/categories` retorna `200` amb una llista de `{code, label}`:

```json
[
  {"code": "MUSIC", "label": "Music"},
  {"code": "SPORTS", "label": "Sports"}
]
```

L'exemple és abreujat: la resposta conté totes les categories de l'enum.
Utilitzeu `label` a la interfície i `code` a les peticions. No cal duplicar el
catàleg al consumidor.

## Filtre públic combinable amb cerca

```http
GET /api/videos?category=MUSIC
GET /api/videos/search/guitar?category=MUSIC
```

`category` és opcional i accepta un codi exacte de l'enum. Una categoria
desconeguda retorna `400`. Sense el paràmetre es conserva el comportament
anterior. La cerca pel títol ignora majúscules i minúscules; el filtre de
categoria s'hi combina amb AND.

Només es retornen vídeos `ACTIVE` disponibles en el mode d'emmagatzematge
actual (local o OCI). Si no hi ha coincidències, es retorna `200` amb `[]`.
Un vídeo amb diverses categories apareix en cadascun dels filtres corresponents.
Els vídeos sense categoria apareixen al llistat sense filtre.

## Assignació en pujar un vídeo

`POST /api/videos/upload` requereix sessió Google (`JSESSIONID`) i
`multipart/form-data` amb aquestes parts:

- `metadata`, amb tipus `application/json` i el contingut següent.
- `file`, vídeo `video/mp4` no buit.
- `thumbnail`, miniatura `image/webp` no buida.

```json
{
  "title": "Concert",
  "duration": 84,
  "meta": {
    "description": "Concert de guitarra",
    "categories": ["MUSIC", "FILM_AND_ANIMATION"],
    "tags": []
  }
}
```

La resposta és `201` amb el DTO públic del vídeo. Les categories duplicades
s'eliminen. La pujada també accepta els noms antics (`Music`, `Film & Animation`),
sense distingir majúscules, per compatibilitat. Les categories desconegudes,
buides o els elements nuls retornen `400` abans d'escriure els fitxers.
Ometre la llista o enviar `[]` permet conservar vídeos sense categoria.

El carregador de metadades importades continua convertint categories desconegudes
en `OTHER`; aquest comportament és independent de la validació de la pujada.

## Vídeos del propietari i edició de categories

`GET /api/users/me/videos` requereix sessió i retorna `200` amb els DTOs públics
dels vídeos actius i disponibles del propietari autenticat. La selecció es basa
en el subject de Google, independentment del nom del canal i del filtre públic.

```http
PATCH /api/videos/{videoId}/metadata
Content-Type: application/json
Cookie: JSESSIONID=...

{"categories": ["EDUCATION", "MUSIC"]}
```

Aquest endpoint existent substitueix la llista de categories i retorna `200`
amb el vídeo actualitzat. Els altres camps es conserven quan no s'envien.
Els canvis es reflecteixen en les consultes posteriors amb filtre.

- `{"categories": []}` elimina totes les categories.
- Ometre `categories` o enviar `null` en conserva les actuals.
- S'accepten els codis exactes de l'enum; valors desconeguts o elements nuls: `400`.
- Només el propietari pot editar: un altre usuari rep `403`.
- Vídeo inexistent o no actiu: `404`.
- Sense sessió, Spring Security redirigeix al login OAuth2 (`302`).

Les peticions autenticades des del navegador han d'enviar les cookies
(`withCredentials: true` a Axios o `credentials: 'include'` a fetch).
