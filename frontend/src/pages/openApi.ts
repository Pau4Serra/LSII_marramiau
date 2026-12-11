import { getEnv } from '../utils/Env';

const string = { type: 'string' };
const uuid = { type: 'string', format: 'uuid' };
const session = [{ session: [] }];
const parameter = (name: string, schema: { type: string; format?: string } = uuid) => ({
  name,
  in: 'path',
  required: true,
  schema,
});
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const array = (items: object) => ({ type: 'array', items });
const json = (schema: object) => ({ 'application/json': { schema } });
const payload = (schema: object) => ({ required: true, content: json(schema) });
const response = (description: string, schema?: object) => ({
  description,
  ...(schema && { content: json(schema) }),
});
const comment = payload({
  type: 'object',
  required: ['content'],
  properties: { content: { ...string, minLength: 1, maxLength: 1000 } },
});
const createdComment = { 201: response('Comentari creat', ref('Comment')), 400: response('Contingut invàlid') };
const likeResponse = { 200: response('Estat actualitzat', ref('CommentLike')), 404: response('Comentari no trobat') };
const mediaResponses = {
  200: {
    description: 'Fitxer multimèdia (només en mode local)',
    content: {
      'video/mp4': { schema: { type: 'string', format: 'binary' } },
      'image/webp': { schema: { type: 'string', format: 'binary' } },
    },
  },
  206: response('Contingut parcial per a una petició Range'),
  404: response('Fitxer no trobat o mode local desactivat'),
  416: response('Rang no satisfactori'),
};
const localMedia = (name: string, schema: object, description: string) => ({
  parameters: [{ name, in: 'path', required: true, description, schema }],
  get: {
    tags: ['Multimèdia'],
    summary: 'Descarrega un fitxer local',
    parameters: [{ name: 'Range', in: 'header', schema: string, example: 'bytes=0-1023' }],
    responses: mediaResponses,
  },
  head: {
    tags: ['Multimèdia'],
    summary: 'Consulta les capçaleres del fitxer local',
    responses: { 200: response('Capçaleres del fitxer'), 404: response('Fitxer no trobat o mode local desactivat') },
  },
});

export function getOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'ProTube API',
      version: '0.0.2',
      description:
        'Referència de l’API HTTP. Les operacions amb cadenat fan servir la sessió iniciada amb Google a ProTube.',
    },
    servers: [{ url: getEnv().API_BASE_URL.replace(/\/api$/, '') || '/' }],
    paths: {
      '/api/startup/status': {
        get: {
          tags: ['Estat'],
          summary: 'Consulta si ha finalitzat la preparació del catàleg',
          description: 'Resposta sense memòria cau. ready és false mentre s’importa el catàleg inicial.',
          responses: { 200: response('Estat d’arrencada', ref('StartupStatus')) },
        },
      },
      '/api/categories': {
        get: {
          tags: ['Categories'],
          summary: 'Llista els codis i noms visibles de totes les categories',
          responses: { 200: response('Catàleg de categories', array(ref('CategoryOption'))) },
        },
      },
      '/api/auth/login': {
        post: {
          tags: ['Sessió'],
          summary: 'Inicia el login amb Google al navegador',
          description:
            'Demana només openid, profile i email. No requereix permisos de YouTube ni consulta dades del canal de YouTube. Els comptes nous comencen amb un canal de ProTube basat en nom i cognoms i 0 subscriptors.',
          responses: { 302: response('Redirecció OAuth2') },
        },
      },
      '/oauth2/authorization/google': {
        get: {
          tags: ['Sessió'],
          summary: 'Inicia el flux OAuth2 de Google',
          responses: { 302: response('Redirecció al proveïdor Google') },
        },
      },
      '/login/oauth2/code/google': {
        get: {
          tags: ['Sessió'],
          summary: 'Callback OAuth2 gestionat per Spring Security',
          description:
            'Google crida aquesta ruta amb code i state; no s’ha d’invocar manualment. Crea o actualitza la identitat de Google sense consultar YouTube i conserva el canal i els subscriptors ja guardats.',
          parameters: ['code', 'state', 'error'].map((name) => ({ name, in: 'query', schema: string })),
          responses: { 302: response('Redirecció després del login o d’un error OAuth2') },
        },
      },
      '/media/{filename}': localMedia(
        'filename',
        { ...string, pattern: '^.*\\.(mp4|webp)$' },
        'Nom del fitxer original acabat en .mp4 o .webp. No es publiquen fitxers JSON.'
      ),
      '/media/{id}/video.mp4': localMedia('id', uuid, 'UUID del vídeo pujat.'),
      '/media/{id}/thumbnail.webp': localMedia('id', uuid, 'UUID del vídeo pujat.'),
      '/api/auth/logout': {
        post: {
          tags: ['Sessió'],
          summary: 'Tanca la sessió de ProTube',
          security: session,
          responses: { 204: response('Sessió invalidada i cookie JSESSIONID eliminada') },
        },
      },
      '/api/users/me': {
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta el perfil de la sessió actual',
          description:
            'Inclou channelName i subscribers guardats a ProTube. El login no sincronitza dades de YouTube: els comptes nous comencen a 0 i els existents conserven el seu recompte.',
          security: session,
          responses: { 200: response('Perfil', ref('User')) },
        },
      },
      '/api/users/me/liked-videos': {
        get: {
          tags: ['Usuaris'],
          summary: 'Llista els vídeos agradats per l’usuari actual',
          security: session,
          responses: { 200: response('Vídeos agradats', array(ref('Video'))) },
        },
      },
      '/api/users/me/videos': {
        get: {
          tags: ['Usuaris'],
          summary: 'Llista els vídeos propis de l’usuari autenticat',
          description:
            'Retorna vídeos actius i disponibles en el mode local o OCI actual. El propietari s’identifica per la sessió Google, independentment del nom del canal i del filtre públic.',
          security: session,
          responses: {
            200: response('Vídeos propis', array(ref('Video'))),
            302: response('Sense sessió: redirecció al login OAuth2'),
          },
        },
      },
      '/api/users/me/history': {
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta l’historial de visualitzacions de la sessió actual',
          description:
            'Una entrada per vídeo, ordenada per l’última visualització. Només vídeos actius disponibles en el mode actual.',
          security: session,
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 100000, default: 0 } },
            { name: 'size', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 } },
          ],
          responses: {
            200: response('Historial paginat', ref('WatchHistory')),
            302: response('Sense sessió: redirecció al login OAuth2'),
            400: response('Pàgina o mida invàlides'),
          },
        },
      },
      '/api/users/me/video-analytics/{videoId}/views': {
        parameters: [parameter('videoId')],
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta les visualitzacions diàries d’un vídeo propi',
          description:
            'Rang d’1 a 366 dies: from inclòs, to exclòs. Dies sense visualitzacions retornen zero. No reconstrueix l’històric anterior a trackingStartedAt.',
          security: session,
          parameters: [
            { name: 'from', in: 'query', required: true, schema: { ...string, format: 'date' } },
            { name: 'to', in: 'query', required: true, schema: { ...string, format: 'date' } },
            {
              name: 'timezone',
              in: 'query',
              schema: { ...string, default: 'Europe/Madrid' },
              description: 'Zona horària IANA o UTC.',
            },
          ],
          responses: {
            200: response('Visualitzacions diàries', ref('VideoViews')),
            302: response('Sense sessió: redirecció al login OAuth2'),
            400: response('Dates o zona horària invàlides'),
            404: response('Vídeo propi no trobat'),
          },
        },
      },
      '/api/users/me/video-analytics/{videoId}/likes': {
        parameters: [parameter('videoId')],
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta els likes diaris d’un vídeo propi',
          description:
            'Rang d’1 a 366 dies: from inclòs, to exclòs. Agrupa per la zona horària indicada, respectant els canvis d’hora, i retorna tots els dies ordenats amb zero quan no hi ha likes. Només compta registres amb createdAt conegut: els likes antics sense data i els totals importats no es reparteixen per dies. La suma pot ser inferior a likeCount. També disponible per a vídeos propis eliminats lògicament.',
          security: session,
          parameters: [
            { name: 'from', in: 'query', required: true, schema: { ...string, format: 'date' } },
            { name: 'to', in: 'query', required: true, schema: { ...string, format: 'date' } },
            {
              name: 'timezone',
              in: 'query',
              schema: { ...string, default: 'Europe/Madrid' },
              description: 'Zona horària IANA o UTC.',
            },
          ],
          responses: {
            200: response('Likes diaris', ref('VideoLikes')),
            302: response('Sense sessió: redirecció al login OAuth2'),
            400: response('Dates o zona horària invàlides'),
            404: response('Vídeo propi no trobat'),
          },
        },
      },
      '/api/users/me/video-analytics': {
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta l’analítica dels vídeos de l’usuari actual',
          security: session,
          responses: { 200: response('Analítica', array(ref('VideoAnalytics'))) },
        },
      },
      '/api/users/{channelId}/subscription': {
        parameters: [parameter('channelId')],
        get: {
          tags: ['Subscripcions'],
          summary: 'Consulta el recompte i la subscripció de l’usuari actual',
          description:
            'El total suma la base importada i les subscripcions locals actives. Sense sessió, subscribedByCurrentUser és false.',
          security: [],
          responses: {
            200: response('Estat actual', ref('Subscription')),
            400: response('UUID invàlid'),
            404: response('Canal no trobat o eliminat'),
          },
        },
        put: {
          tags: ['Subscripcions'],
          summary: 'Subscriu l’usuari actual al canal',
          security: session,
          description: 'Idempotent. La identitat prové de la sessió; no admet subscripcions al canal propi.',
          responses: {
            200: response('Estat actualitzat', ref('Subscription')),
            400: response('Canal propi o UUID invàlid'),
            401: response('Cal una sessió activa'),
            404: response('Canal no trobat o eliminat'),
          },
        },
        delete: {
          tags: ['Subscripcions'],
          summary: 'Cancel·la la subscripció al canal',
          security: session,
          description: 'Idempotent: cancel·lar una subscripció inexistent no modifica el recompte.',
          responses: {
            200: response('Estat actualitzat', ref('Subscription')),
            400: response('Canal propi o UUID invàlid'),
            401: response('Cal una sessió activa'),
            404: response('Canal no trobat o eliminat'),
          },
        },
      },
      '/api/users/me/subscriptions': {
        get: {
          tags: ['Subscripcions'],
          summary: 'Llista els canals que segueix l’usuari actual',
          security: session,
          description:
            'Només dades públiques de canals actius. Ordenats per data de subscripció descendent, amb UUID com a desempat.',
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } },
            { name: 'size', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
          ],
          responses: {
            200: response('Canals seguits', ref('Subscriptions')),
            400: response('Paginació invàlida'),
            401: response('Cal una sessió activa'),
          },
        },
      },
      '/api/users/{userId}': {
        parameters: [parameter('userId')],
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta el perfil públic d’un usuari per UUID',
          description:
            'Retorna el nom del canal, imatge i nombre de subscriptors, sense dades personals i sense requerir sessió. El recompte suma la base importada dels JSON i les subscripcions locals actives, sense sincronització amb YouTube durant el login.',
          security: [],
          responses: {
            200: response('Perfil públic', ref('PublicUser')),
            400: response('UUID invàlid'),
            404: response('Usuari no trobat'),
          },
        },
        patch: {
          tags: ['Usuaris'],
          summary: 'Actualitza el perfil',
          security: session,
          description:
            'Només el propietari autenticat pot actualitzar nom, cognoms i nom del canal. La propietat es verifica amb la sessió Google, no amb dades enviades al cos. El recompte de subscriptors no és editable des del client.',
          requestBody: payload(ref('UpdateUser')),
          responses: {
            200: response('Perfil actualitzat', ref('User')),
            302: response('Sense sessió: redirecció al login OAuth2'),
            400: response('Dades de perfil o UUID invàlids'),
            403: response('El perfil pertany a un altre usuari'),
            404: response('Usuari no trobat'),
          },
        },
      },
      '/api/users/{userId}/videos': {
        parameters: [parameter('userId')],
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta els vídeos d’un usuari per UUID',
          description:
            'Consulta pública, sense requerir sessió, dels vídeos del canal amb estat ACTIVE i disponibles en el mode local o OCI actual. Un usuari existent sense vídeos retorna una llista buida.',
          security: [],
          responses: {
            200: response('Vídeos del canal', array(ref('Video'))),
            400: response('UUID invàlid'),
            404: response('Usuari no trobat'),
          },
        },
      },
      '/api/users/{userId}/darkMode': {
        parameters: [parameter('userId')],
        patch: {
          tags: ['Usuaris'],
          summary: 'Alterna el mode fosc del perfil',
          description: 'Només el propietari autenticat pot modificar aquesta preferència.',
          security: session,
          responses: {
            200: response('Preferència actualitzada'),
            302: response('Sense sessió: redirecció al login OAuth2'),
            400: response('UUID invàlid'),
            403: response('El perfil pertany a un altre usuari'),
            404: response('Usuari no trobat'),
          },
        },
      },
      '/api/videos': {
        get: {
          tags: ['Vídeos'],
          summary: 'Llista els vídeos actius',
          description:
            'Només retorna vídeos disponibles en el mode local o OCI actual. Sense coincidències retorna una llista buida.',
          parameters: [
            {
              name: 'category',
              in: 'query',
              required: false,
              schema: ref('Category'),
              example: 'MUSIC',
              description: 'Codi exacte de categoria. Ometre’l retorna totes les categories.',
            },
          ],
          responses: { 200: response('Vídeos', array(ref('Video'))), 400: response('Categoria invàlida') },
        },
      },
      '/api/videos/{videoId}': {
        get: {
          tags: ['Vídeos'],
          summary: 'Consulta un vídeo actiu',
          parameters: [parameter('videoId')],
          responses: { 200: response('Vídeo', ref('Video')), 404: response('Vídeo no trobat') },
        },
        patch: {
          tags: ['Vídeos'],
          summary: 'Elimina un vídeo',
          description: 'Marca el vídeo com a REMOVED i deixa de publicar-lo.',
          parameters: [parameter('videoId')],
          security: session,
          responses: {
            200: {
              description: 'Vídeo eliminat',
              content: { 'text/plain': { schema: string, example: 'Video deleted successfully' } },
            },
            401: response('Cal iniciar sessió'),
            404: response('Vídeo no trobat'),
          },
        },
      },
      '/api/videos/{videoId}/views': {
        parameters: [parameter('videoId')],
        post: {
          tags: ['Vídeos'],
          summary: 'Registra una visualització d’un vídeo actiu',
          description:
            'playbackId identifica una reproducció. Repetir-lo per al mateix vídeo no incrementa el comptador. Amb sessió s’afegeix a l’historial. Sense cos es manté el comportament antic: una visualització nova i resposta 204.',
          requestBody: { required: false, content: json(ref('RecordView')) },
          responses: {
            200: response('Resultat de la reproducció identificada', ref('RecordViewResult')),
            204: response('Visualització registrada sense cos de petició'),
            400: response('playbackId absent o UUID invàlid'),
            404: response('Vídeo actiu disponible o usuari no trobat'),
          },
        },
      },
      '/api/videos/{videoId}/like': {
        parameters: [parameter('videoId')],
        get: {
          tags: ['Vídeos'],
          summary: 'Consulta el recompte i l’estat del m’agrada',
          responses: { 200: response('Estat del m’agrada', ref('VideoLike')), 404: response('Vídeo no trobat') },
        },
        put: {
          tags: ['Vídeos'],
          summary: 'Marca un vídeo amb un m’agrada',
          security: session,
          responses: {
            200: response('Estat actualitzat', ref('VideoLike')),
            401: response('Cal iniciar sessió'),
            404: response('Vídeo o usuari no trobat'),
          },
        },
        delete: {
          tags: ['Vídeos'],
          summary: 'Retira el m’agrada d’un vídeo',
          security: session,
          responses: {
            200: response('Estat actualitzat', ref('VideoLike')),
            401: response('Cal iniciar sessió'),
            404: response('Vídeo o usuari no trobat'),
          },
        },
      },
      '/api/videos/{videoId}/thumbnail': {
        parameters: [parameter('videoId')],
        patch: {
          tags: ['Vídeos'],
          summary: 'Substitueix la thumbnail d’un vídeo propi',
          description:
            'Només el propietari d’un vídeo actiu disponible pot substituir la imatge. Envia una part thumbnail WEBP no buida. Substitueix únicament la imatge en el mode d’emmagatzematge actual; conserva el vídeo, les metadades i la URL de la thumbnail.',
          security: session,
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['thumbnail'],
                  properties: { thumbnail: { type: 'string', format: 'binary' } },
                },
                encoding: { thumbnail: { contentType: 'image/webp' } },
              },
            },
          },
          responses: {
            200: response('Vídeo amb la thumbnail substituïda', ref('Video')),
            302: response('Sense sessió: redirecció al login OAuth2'),
            400: response('Part thumbnail absent o buida'),
            403: response('Només el propietari pot editar el vídeo'),
            404: response('Vídeo actiu disponible o fitxers locals no trobats'),
            415: response('Cal multipart/form-data amb una imatge WEBP'),
            500: response('No s’ha pogut substituir la thumbnail local'),
            502: response('Error o resposta invàlida del servei OCI'),
            503: response('Emmagatzematge desactivat o clau OCI no configurada'),
          },
        },
      },
      '/api/videos/{videoId}/metadata': {
        parameters: [parameter('videoId')],
        patch: {
          tags: ['Vídeos'],
          summary: 'Edita les metadades d’un vídeo propi',
          description:
            'Només el propietari pot editar un vídeo actiu. categories substitueix la llista; [] elimina totes les categories, i ometre el camp o enviar null conserva les actuals. Els canvis s’apliquen als filtres de les consultes posteriors.',
          security: session,
          requestBody: payload(ref('UpdateVideoMetadata')),
          responses: {
            200: response('Vídeo actualitzat', ref('Video')),
            400: response('Metadades invàlides'),
            302: response('Sense sessió: redirecció al login OAuth2'),
            403: response('Només el propietari pot editar el vídeo'),
            404: response('Vídeo actiu no trobat'),
          },
        },
      },
      '/api/videos/by-tags': {
        get: {
          tags: ['Vídeos'],
          summary: 'Cerca vídeos que tinguin alguna de les etiquetes indicades',
          description:
            'Coincidència exacta d’etiqueta sense distingir majúscules i ignorant espais als extrems. Retorna vídeos actius disponibles sense duplicats.',
          parameters: [
            {
              name: 'tags',
              in: 'query',
              required: true,
              style: 'form',
              explode: true,
              schema: { ...array({ ...string, minLength: 1, maxLength: 100, pattern: '\\S' }), minItems: 1 },
              example: ['Blow', 'Pop'],
            },
          ],
          responses: {
            200: response('Coincidències', array(ref('Video'))),
            400: response('Cal almenys una etiqueta vàlida'),
          },
        },
      },
      '/api/videos/search/{query}': {
        parameters: [parameter('query', string)],
        get: {
          tags: ['Vídeos'],
          summary: 'Cerca vídeos actius pel títol',
          description:
            'La cerca ignora majúscules i minúscules i es combina amb el filtre de categoria. Només retorna vídeos disponibles en el mode local o OCI actual.',
          parameters: [
            {
              name: 'category',
              in: 'query',
              required: false,
              schema: ref('Category'),
              example: 'MUSIC',
              description: 'Codi exacte de categoria, combinat amb la cerca pel títol (AND).',
            },
          ],
          responses: { 200: response('Coincidències', array(ref('Video'))), 400: response('Categoria invàlida') },
        },
      },
      '/api/videos/upload': {
        post: {
          tags: ['Vídeos'],
          summary: 'Puja un vídeo i les seves metadades',
          description:
            'Assigna categories dins metadata.meta.categories amb els codis del catàleg /api/categories. La resposta retorna les categories persistides i sense duplicats.',
          security: session,
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['metadata', 'file', 'thumbnail'],
                  properties: {
                    metadata: ref('VideoMetadata'),
                    file: { type: 'string', format: 'binary' },
                    thumbnail: { type: 'string', format: 'binary' },
                  },
                },
                encoding: {
                  metadata: { contentType: 'application/json' },
                  file: { contentType: 'video/mp4' },
                  thumbnail: { contentType: 'image/webp' },
                },
              },
            },
          },
          responses: {
            201: response('Vídeo creat', ref('Video')),
            400: response('Metadades o categories invàlides, o fitxers buits'),
            302: response('Sense sessió: redirecció al login OAuth2'),
            404: response('Usuari no trobat'),
            415: response('Cal un vídeo MP4 i una miniatura WEBP'),
          },
        },
      },
      '/api/videos/{videoId}/comments': {
        parameters: [parameter('videoId')],
        get: {
          tags: ['Comentaris'],
          summary: 'Llista els comentaris i les seves respostes',
          responses: { 200: response('Comentaris', array(ref('Comment'))), 404: response('Vídeo no trobat') },
        },
        post: {
          tags: ['Comentaris'],
          summary: 'Publica un comentari al vídeo',
          security: session,
          requestBody: comment,
          responses: { ...createdComment, 404: response('Vídeo o usuari no trobat') },
        },
      },
      '/api/comments/{commentId}/replies': {
        parameters: [parameter('commentId')],
        post: {
          tags: ['Comentaris'],
          summary: 'Respon a un comentari principal',
          security: session,
          requestBody: comment,
          responses: {
            ...createdComment,
            404: response('Comentari o usuari no trobat'),
            422: response('El comentari ja és una resposta'),
          },
        },
      },
      '/api/comments/{commentId}/like': {
        parameters: [parameter('commentId')],
        put: {
          tags: ['Comentaris'],
          summary: 'Marca un comentari amb un m’agrada',
          security: session,
          responses: likeResponse,
        },
        delete: {
          tags: ['Comentaris'],
          summary: 'Retira el m’agrada d’un comentari',
          security: session,
          responses: likeResponse,
        },
      },
      '/api/hello': {
        get: {
          tags: ['Proves'],
          summary: 'Retorna el missatge de prova del backend',
          security: session,
          responses: { 200: response('Missatge de text') },
        },
      },
    },
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'JSESSIONID' } },
      schemas: {
        StartupStatus: {
          type: 'object',
          properties: { ready: { type: 'boolean' } },
        },
        RecordView: {
          type: 'object',
          required: ['playbackId'],
          properties: { playbackId: uuid },
        },
        RecordViewResult: {
          type: 'object',
          properties: { recorded: { type: 'boolean' }, viewsCount: { type: 'integer', format: 'int64' } },
        },
        WatchHistory: {
          type: 'object',
          properties: { items: array(ref('WatchHistoryEntry')), hasMore: { type: 'boolean' } },
        },
        WatchHistoryEntry: {
          type: 'object',
          properties: { video: ref('Video'), lastViewedAt: { ...string, format: 'date-time' } },
        },
        VideoViews: {
          type: 'object',
          properties: {
            videoId: uuid,
            trackingStartedAt: { ...string, format: 'date-time', nullable: true },
            timezone: string,
            points: array(ref('DailyViews')),
          },
        },
        DailyViews: {
          type: 'object',
          properties: { date: { ...string, format: 'date' }, views: { type: 'integer', format: 'int64' } },
        },
        VideoLikes: {
          type: 'object',
          required: ['videoId', 'timezone', 'points'],
          properties: {
            videoId: uuid,
            timezone: string,
            points: array(ref('DailyLikes')),
          },
          example: {
            videoId: '56ad337b-291a-4522-a8b8-773655c73bf6',
            timezone: 'Europe/Madrid',
            points: [
              { date: '2026-12-01', likes: 3 },
              { date: '2026-12-02', likes: 0 },
            ],
          },
        },
        DailyLikes: {
          type: 'object',
          required: ['date', 'likes'],
          properties: { date: { ...string, format: 'date' }, likes: { type: 'integer', format: 'int64', minimum: 0 } },
        },
        CategoryOption: {
          type: 'object',
          properties: { code: ref('Category'), label: string },
          example: { code: 'FILM_AND_ANIMATION', label: 'Film & Animation' },
        },
        User: {
          type: 'object',
          required: ['id', 'channelName', 'subscribers'],
          properties: {
            id: uuid,
            googleSubject: string,
            email: string,
            name: { ...string, nullable: true },
            lastname: { ...string, nullable: true },
            channelName: string,
            subscribers: { type: 'integer', format: 'int64', minimum: 0, default: 0 },
            pictureUrl: { ...string, nullable: true },
            dark_mode: { type: 'boolean' },
          },
        },
        UpdateUser: {
          type: 'object',
          properties: {
            name: { ...string, maxLength: 255 },
            lastname: { ...string, maxLength: 255 },
            channelName: { ...string, maxLength: 255, pattern: '\\S' },
          },
        },
        Subscription: {
          type: 'object',
          required: ['subscribers', 'subscribedByCurrentUser'],
          properties: {
            subscribers: { type: 'integer', format: 'int64', minimum: 0 },
            subscribedByCurrentUser: { type: 'boolean' },
          },
        },
        Subscriptions: {
          type: 'object',
          required: ['channels', 'page', 'size', 'totalElements', 'totalPages'],
          properties: {
            channels: array(ref('PublicUser')),
            page: { type: 'integer', minimum: 0 },
            size: { type: 'integer', minimum: 1, maximum: 100 },
            totalElements: { type: 'integer', format: 'int64', minimum: 0 },
            totalPages: { type: 'integer', minimum: 0 },
          },
        },
        PublicUser: {
          type: 'object',
          required: ['id', 'channelName', 'subscribers'],
          properties: {
            id: uuid,
            channelName: string,
            pictureUrl: { ...string, nullable: true },
            subscribers: { type: 'integer', format: 'int64', minimum: 0, default: 0 },
          },
        },
        Video: {
          type: 'object',
          properties: {
            id: uuid,
            title: string,
            duration: { type: 'integer' },
            description: string,
            thumbnail: string,
            channelId: uuid,
            channelName: string,
            viewsCount: { type: 'integer' },
            likeCount: { type: 'integer' },
            categories: array(ref('Category')),
            uploadDate: { ...string, format: 'date-time' },
            videoUrl: string,
            tags: array(string),
          },
        },
        Category: {
          type: 'string',
          enum: [
            'MUSIC',
            'SPORTS',
            'GAMING',
            'NEWS',
            'EDUCATION',
            'ENTERTAINMENT',
            'TECHNOLOGY',
            'TRAVEL',
            'FOOD',
            'FASHION',
            'COMEDY',
            'FILM_AND_ANIMATION',
            'HOWTO_AND_STYLE',
            'PEOPLE_AND_BLOGS',
            'SCIENCE_AND_TECHNOLOGY',
            'OTHER',
          ],
        },
        UpdateVideoMetadata: {
          type: 'object',
          description: 'Els camps omesos conserven el valor actual.',
          properties: {
            title: { ...string, maxLength: 255, pattern: '\\S' },
            description: { ...string, maxLength: 10000 },
            categories: {
              ...array(ref('Category')),
              maxItems: 16,
              nullable: true,
              description: 'Substitueix les categories. [] les elimina; null o camp omès les conserva.',
              example: ['EDUCATION', 'MUSIC'],
            },
            tags: { ...array({ ...string, minLength: 1, maxLength: 100, pattern: '\\S' }), maxItems: 50 },
          },
        },
        VideoLike: {
          type: 'object',
          properties: { likeCount: { type: 'integer' }, likedByCurrentUser: { type: 'boolean' } },
        },
        VideoAnalytics: {
          type: 'object',
          properties: {
            id: uuid,
            title: string,
            thumbnail: string,
            uploadDate: { ...string, format: 'date-time' },
            status: { type: 'string', enum: ['PENDING', 'ACTIVE', 'REMOVED'] },
            viewsCount: { type: 'integer', format: 'int64' },
            likeCount: { type: 'integer' },
            commentCount: { type: 'integer', format: 'int64' },
          },
        },
        VideoMetadata: {
          type: 'object',
          required: ['title', 'duration', 'meta'],
          properties: {
            title: { ...string, minLength: 1, pattern: '\\S' },
            duration: { type: 'integer', minimum: 1, description: 'Durada en segons' },
            meta: {
              type: 'object',
              properties: {
                description: string,
                categories: {
                  ...array(string),
                  nullable: true,
                  example: ['MUSIC', 'FILM_AND_ANIMATION'],
                  description:
                    'Codis del catàleg /api/categories. També s’accepten noms antics com Music o Film & Animation sense distingir majúscules. Les categories desconegudes, buides o els elements nuls retornen 400 abans d’escriure fitxers. Les duplicades s’eliminen; ometre la llista, null o [] permet vídeos sense categoria.',
                },
                tags: array(string),
                view_count: { type: 'integer', format: 'int64' },
                like_count: { type: 'integer' },
                channel: string,
                channel_follower_count: { type: 'integer' },
              },
            },
          },
        },
        Comment: {
          type: 'object',
          properties: {
            id: uuid,
            author: { type: 'object', properties: { userId: uuid, name: string, pictureUrl: string } },
            content: string,
            createdAt: { ...string, format: 'date-time' },
            replies: array(ref('Comment')),
            likeCount: { type: 'integer' },
            likedByCurrentUser: { type: 'boolean' },
          },
        },
        CommentLike: {
          type: 'object',
          properties: {
            commentId: uuid,
            likeCount: { type: 'integer' },
            likedByCurrentUser: { type: 'boolean' },
          },
        },
      },
    },
  };
}
