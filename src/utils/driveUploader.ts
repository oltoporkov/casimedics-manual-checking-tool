// Hardcoded Google Apps Script URL for Google Drive export
const GOOGLE_DRIVE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyhW19Wt8HJKhW22vCPVZcNDw2g2RAfljWLy5LKLpF0LJIRMTi00mmQIpTW_CGg09SsYQ/exec';

/**
 * Append the local date and time to a filename, e.g. "file.json" -> "file_2026-10-30_15-42-07.json",
 * so uploads never replace an earlier file
 */
export function withTimestamp(filename: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    + `_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  return filename.replace(/(\.json)?$/i, `_${stamp}$1`);
}

/**
 * Upload a file to Google Drive via the Apps Script endpoint
 */
export async function uploadToDrive(filename: string, content: string): Promise<void> {
  // With no-cors, the response can't be read, so success is assumed if the request is sent
  await fetch(GOOGLE_DRIVE_SCRIPT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ filename, content }),
  });
}
