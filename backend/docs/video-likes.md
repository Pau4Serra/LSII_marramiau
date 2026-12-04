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

La migració Flyway V9 afegeix `video_like.created_at` i un índex per usuari i data.
Els m'agrada anteriors no tenien data coneguda: es conserven amb data nul·la i
apareixen al final, sense inventar quan es van donar. Els totals importats del
catàleg no es converteixen en registres de m'agrada ni es modifiquen.

Aquesta entrega només modifica el backend. No afegeix endpoints ni camps als
DTOs de resposta existents.
