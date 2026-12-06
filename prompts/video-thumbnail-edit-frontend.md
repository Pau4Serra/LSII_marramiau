# Change a video's thumbnail from "Edit video details" (frontend)

**Approved on:** YYYY-MM-DD
**Approved by:** <team members / PR link>
**Used for:** Reviewing the existing thumbnail replacement endpoint and letting the owner pick a new thumbnail inside the "Edit video details" dialog (profile page and video page).

## Prompt

Original prompt (as written by the user):

> okay, ahora quiero implementar la manera de cambiar de thumbnail en el panel de edit video details, el endpoint en teoria ya existe, revisa si funciona como debe y implementalo dentro de edit video details

## Refined prompt

_Later reformulation of the original prompt, written to make the context explicit._

- **Backend review first:** check `PATCH /api/videos/{videoId}/thumbnail` (multipart part `thumbnail`) for validation, owner permissions, storage and response, run its tests, and report any problem. Do not change the backend.
- **Dialog:** in `EditVideoDialog` (`VideoManageDialogs.tsx`), below Title and Description, show the current thumbnail with a "Change thumbnail" button that opens a WEBP-only file picker, a preview of the chosen image, a "Keep current thumbnail" option and a clear error for non-WEBP files. Nothing is uploaded until the user presses Save.
- **Save flow:** on the profile page and the video page, save the metadata first (`PATCH /videos/{id}/metadata`), then, only if a new image was chosen, upload it to `PATCH /videos/{id}/thumbnail`. If the metadata fails, do not upload the image. If only the thumbnail fails, keep the saved details, keep the dialog open with the chosen image and show an error so the user can retry.
- **Cache:** the thumbnail URL does not change when it is replaced, so add a `?v=<timestamp>` parameter to the URL kept in state so the card and the player poster show the new image at once.
- **Stack/conventions:** React 19 + TypeScript, axios, Jest + Testing Library with `jest.mock('axios')`, all UI text in English, code comments in Catalan. Keep the full suite and `tsc -b` green.

## Output

AI-generated (Claude), reviewed before committing.

| File | Change |
| --- | --- |
| `frontend/src/utils/videoThumbnail.ts` | New helper: `updateVideoThumbnail` (multipart PATCH), `withCacheBuster`, `resolveMediaUrl`, `THUMBNAIL_TYPE` |
| `frontend/src/components/VideoManageDialogs.tsx` / `.css` | Thumbnail section in "Edit video details"; `onSave` now receives `{ title, description, thumbnail }` |
| `frontend/src/pages/ProfilePage.tsx`, `frontend/src/pages/VideoPage.tsx` | Upload the new thumbnail after the metadata and refresh the card / player poster |
| Tests | New `VideoManageDialogs.test.tsx` and `utils/__tests__/videoThumbnail.test.ts`; new cases in `ProfilePage` and `VideoPage` tests |

## Notes

- Backend review: owner check (401/403/404), empty part (400), non-WEBP (415), atomic local replacement, `Cache-Control: no-store` on local thumbnails and the OCI path all work; 33 related backend tests pass.
- The backend trusts the `Content-Type` sent by the client and does not check the file's bytes, same as the upload endpoint.
- Only WEBP is accepted, like the upload page. Converting PNG/JPG to WEBP in the browser would be a possible follow-up.
