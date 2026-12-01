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
      '/api/auth/login': {
        post: {
          tags: ['Sessió'],
          summary: 'Inicia el login amb Google al navegador',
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
          description: 'Google crida aquesta ruta amb code i state; no s’ha d’invocar manualment.',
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
      '/api/users/me/video-analytics': {
        get: {
          tags: ['Usuaris'],
          summary: 'Consulta l’analítica dels vídeos de l’usuari actual',
          security: session,
          responses: { 200: response('Analítica', array(ref('VideoAnalytics'))) },
        },
      },
      '/api/users/{userId}': {
        parameters: [parameter('userId')],
        patch: {
          tags: ['Usuaris'],
          summary: 'Actualitza el perfil',
          security: session,
          requestBody: payload(ref('User')),
          responses: { 200: response('Perfil actualitzat', ref('User')) },
        },
      },
      '/api/users/{userId}/darkMode': {
        parameters: [parameter('userId')],
        patch: {
          tags: ['Usuaris'],
          summary: 'Alterna el mode fosc del perfil',
          security: session,
          responses: { 200: response('Preferència actualitzada') },
        },
      },
      '/api/videos': {
        get: {
          tags: ['Vídeos'],
          summary: 'Llista els vídeos actius',
          responses: { 200: response('Vídeos', array(ref('Video'))) },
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
          responses: { 204: response('Visualització registrada'), 404: response('Vídeo actiu no trobat') },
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
      '/api/videos/{videoId}/metadata': {
        parameters: [parameter('videoId')],
        patch: {
          tags: ['Vídeos'],
          summary: 'Edita les metadades d’un vídeo propi',
          security: session,
          requestBody: payload(ref('UpdateVideoMetadata')),
          responses: {
            200: response('Vídeo actualitzat', ref('Video')),
            400: response('Metadades invàlides'),
            403: response('Només el propietari pot editar el vídeo'),
            404: response('Vídeo actiu no trobat'),
          },
        },
      },
      '/api/videos/search/{query}': {
        parameters: [parameter('query', string)],
        get: {
          tags: ['Vídeos'],
          summary: 'Cerca vídeos actius pel títol',
          responses: { 200: response('Coincidències', array(ref('Video'))) },
        },
      },
      '/api/videos/upload': {
        post: {
          tags: ['Vídeos'],
          summary: 'Puja un vídeo i les seves metadades',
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
            400: response('Metadades invàlides o fitxers buits'),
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
        User: {
          type: 'object',
          properties: {
            id: uuid,
            googleSubject: string,
            email: string,
            name: string,
            lastname: string,
            pictureUrl: string,
            dark_mode: { type: 'boolean' },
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
            categories: { ...array(ref('Category')), maxItems: 16 },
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
                  description:
                    'Noms de metadades com Music o Film & Animation; els desconeguts es converteixen en OTHER.',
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
