export const MIME = {
  pdf: 'application/pdf',
  jpeg: 'image/jpeg',
  png: 'image/png',
  ics: 'text/calendar;charset=utf-8',
} as const;

const REVOKE_DELAY_MS = 1000;

/** Saves a blob through a temporary link, freeing the object URL once the download starts. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
