// Link that opens a title of the user's own library in the installed Plex app. The rebuilt Plex apps
// (2026) ignore the older plex://preplay, plex://play and plex://server forms and only show their
// home screen; this one opens the details page. "unmatched" is part of the path Plex expects, also
// for matched titles, and the metadata key must be URL-encoded. Shows need the "tv" segment and the
// key of the show, not of an episode. Works on iPhone (tried 2026-12-27) and,
// as reported at https://forums.plex.tv/t/944608, with Plex for Android 2026.20.0. The link
// carries no token.
export function plexAppUrl(machineId, ratingKey, isShow = false) {
  if (!machineId || !ratingKey) return null;
  const key = encodeURIComponent(`/library/metadata/${ratingKey}`);
  return `plex://libraries/${machineId}/unmatched/${isShow ? 'tv/' : ''}${key}`;
}
