// Where a song can be heard. The app opens a search there, in a page of its
// own: it plays nothing itself, and it is told nothing back.

export const SERVICES = {
  tidal: { name: 'Tidal', search: 'https://listen.tidal.com/search?q=' },
  spotify: { name: 'Spotify', search: 'https://open.spotify.com/search/' },
  apple: { name: 'Apple Music', search: 'https://music.apple.com/search?term=' },
  youtube: { name: 'YouTube', search: 'https://www.youtube.com/results?search_query=' },
} as const;
export type ServiceId = keyof typeof SERVICES;

/** The address of a search for a song. */
export const searchAt = (service: ServiceId, title: string, artist: string): string =>
  SERVICES[service].search + encodeURIComponent(`${title} ${artist}`.trim());
