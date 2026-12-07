import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { getOpenApiSpec } from './openApi';

const javaRoot = resolve(process.cwd(), '../backend/src/main/java/com/tecnocampus/LS2/protube_back');
const spec = getOpenApiSpec();
const paths = spec.paths as Record<string, Record<string, unknown>>;
const verbs = ['get', 'post', 'put', 'patch', 'delete', 'head'];

it('documents every controller operation without obsolete API routes', () => {
  const expected: string[] = [];
  for (const file of readdirSync(resolve(javaRoot, 'controller')).filter((name) => name.endsWith('.java'))) {
    const source = readFileSync(resolve(javaRoot, 'controller', file), 'utf8');
    const base = source.match(/@RequestMapping\("([^"]*)"\)/)?.[1] ?? '';
    for (const mapping of source.matchAll(/@(Get|Post|Put|Patch|Delete)Mapping\b(?:\s*\(([^)]*)\))?/g)) {
      const suffix = mapping[2]?.match(/"([^"]*)"/)?.[1] ?? '';
      expected.push(`${mapping[1].toLowerCase()} ${base}${suffix}`);
    }
  }
  // Logout is supplied by the security filter rather than a controller.
  const security = readFileSync(resolve(javaRoot, 'security/SecurityConfig.java'), 'utf8');
  expected.push(`post ${security.match(/\.logoutUrl\("([^"]+)"\)/)![1]}`);
  const documented = Object.entries(paths).flatMap(([path, item]) =>
    path.startsWith('/api/') ? verbs.filter((verb) => verb in item).map((verb) => `${verb} ${path}`) : []
  );
  expect(documented.sort()).toEqual(expected.sort());
});

it('keeps response schemas aligned with the backend DTO fields', () => {
  for (const [schema, dto] of Object.entries({
    User: 'User',
    Video: 'PublicVideo',
    VideoLike: 'VideoLike',
    VideoAnalytics: 'VideoAnalytics',
    Comment: 'Comment',
    CommentLike: 'CommentLike',
    CategoryOption: 'Category',
    StartupStatus: 'StartupStatus',
    RecordViewResult: 'RecordView',
    WatchHistory: 'WatchHistory',
    WatchHistoryEntry: 'WatchHistoryEntry',
    VideoViews: 'VideoViews',
    DailyViews: 'DailyViews',
    VideoLikes: 'VideoLikes',
    DailyLikes: 'DailyLikes',
  })) {
    const source = readFileSync(resolve(javaRoot, `model/dto/ResponseDTO/${dto}ResponseDTO.java`), 'utf8').replace(
      /\/\/[^\n]*/g,
      ''
    );
    const fields = source
      .match(/public record \w+\s*\(([\s\S]*?)\)\s*\{/)![1]
      .split(',')
      .map((field) => field.trim().split(/\s+/).pop());
    const schemas = spec.components.schemas as Record<string, { properties?: object }>;
    expect(Object.keys(schemas[schema].properties!).sort()).toEqual(fields.sort());
  }
});

it('documents thumbnail replacement as a protected WEBP multipart operation', () => {
  const operation = spec.paths['/api/videos/{videoId}/thumbnail'].patch;
  expect(operation.security).toEqual([{ session: [] }]);
  const multipart = operation.requestBody.content['multipart/form-data'];
  expect(multipart.schema.required).toEqual(['thumbnail']);
  expect(multipart.schema.properties.thumbnail).toEqual({ type: 'string', format: 'binary' });
  expect(multipart.encoding.thumbnail.contentType).toBe('image/webp');
  expect(Object.keys(operation.responses)).toEqual(
    expect.arrayContaining(['200', '302', '400', '403', '404', '415', '500', '502', '503'])
  );
});

it('documents idempotent view recording and the legacy response', () => {
  const operation = spec.paths['/api/videos/{videoId}/views'].post;
  expect(operation.requestBody.required).toBe(false);
  expect(operation.requestBody.content['application/json'].schema).toEqual({ $ref: '#/components/schemas/RecordView' });
  expect(spec.components.schemas.RecordView.required).toEqual(['playbackId']);
  expect(operation.responses).toHaveProperty('200');
  expect(operation.responses).toHaveProperty('204');
});

it('documents category filters using the backend enum', () => {
  const source = readFileSync(resolve(javaRoot, 'model/CategoryCode.java'), 'utf8');
  const codes = [...source.matchAll(/^\s+([A-Z_]+)\("/gm)].map((match) => match[1]);
  expect(spec.components.schemas.Category.enum).toEqual(codes);
  for (const path of ['/api/videos', '/api/videos/search/{query}']) {
    const operation = paths[path].get as { parameters: unknown[] };
    expect(operation.parameters).toContainEqual(
      expect.objectContaining({
        name: 'category',
        in: 'query',
        required: false,
        schema: { $ref: '#/components/schemas/Category' },
      })
    );
  }
});

it('resolves every schema reference and defines every path parameter', () => {
  const schemas = spec.components.schemas;
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (key === '$ref') expect(schemas).toHaveProperty(String(child).replace('#/components/schemas/', ''));
      else visit(child);
    }
  };
  visit(spec);
  for (const [path, item] of Object.entries(paths)) {
    for (const verb of verbs.filter((method) => method in item)) {
      const operation = item[verb] as { parameters?: { name: string; in: string; required?: boolean }[] };
      const parameters = [...((item.parameters as typeof operation.parameters) ?? []), ...(operation.parameters ?? [])];
      for (const match of path.matchAll(/\{(\w+)\}/g)) {
        expect(parameters).toContainEqual(expect.objectContaining({ name: match[1], in: 'path', required: true }));
      }
    }
  }
});
