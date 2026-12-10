import Papa from 'papaparse';
import type { SpreadsheetData } from '../types';

/**
 * Fetch and parse Google Sheets data via CSV export URL
 */
export async function fetchGoogleSheetData(sheetUrl: string): Promise<SpreadsheetData> {
  // Convert Google Sheets URL to CSV export URL
  const csvUrl = convertToCSVUrl(sheetUrl);

  try {
    const response = await fetch(csvUrl);

    if (!response.ok) {
      throw new Error(`Failed to fetch spreadsheet: ${response.status} ${response.statusText}`);
    }

    const csvText = await response.text();
    return parseCSV(csvText);
  } catch (error) {
    throw new Error(`Failed to fetch Google Sheet: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Convert Google Sheets edit URL to CSV export URL
 * Input: https://docs.google.com/spreadsheets/d/{ID}/edit?gid={GID}#gid={GID}
 * Output: https://docs.google.com/spreadsheets/d/{ID}/export?format=csv&gid={GID}
 */
export function convertToCSVUrl(url: string): string {
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) {
    throw new Error('Invalid Google Sheets URL');
  }

  const sheetId = match[1];

  // Extract gid if present
  const gidMatch = url.match(/gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : '0';

  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

/**
 * Parse CSV text into SpreadsheetData
 */
export function parseCSV(csvText: string): SpreadsheetData {
  const result = Papa.parse<string[]>(csvText, {
    header: false,
    skipEmptyLines: true,
  });

  if (result.errors.length > 0) {
    console.warn('CSV parsing warnings:', result.errors);
  }

  const data = result.data;

  if (data.length === 0) {
    return { headers: [], rows: [] };
  }

  // First row is headers (option texts)
  const headers = data[0];

  // Remaining rows are explanations
  const rows = data.slice(1);

  return { headers, rows };
}

/**
 * Parse spreadsheet data from file upload
 */
export function parseSpreadsheetFile(file: File): Promise<SpreadsheetData> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: false,
      skipEmptyLines: true,
      complete: (result) => {
        const data = result.data as string[][];

        if (data.length === 0) {
          resolve({ headers: [], rows: [] });
          return;
        }

        resolve({
          headers: data[0],
          rows: data.slice(1),
        });
      },
      error: (error) => {
        reject(new Error(`Failed to parse CSV file: ${error.message}`));
      },
    });
  });
}

/**
 * Group spreadsheet columns by question
 * Each question has optionsPerQuestion consecutive columns
 */
export function groupColumnsByQuestion(
  data: SpreadsheetData,
  optionsPerQuestion: number[]
): Array<{
  headers: string[];
  explanations: string[];
}> {
  const groups: Array<{ headers: string[]; explanations: string[] }> = [];

  let colIndex = 0;
  for (const numOptions of optionsPerQuestion) {
    const headers = data.headers.slice(colIndex, colIndex + numOptions);
    const explanations = data.rows[0]
      ? data.rows[0].slice(colIndex, colIndex + numOptions)
      : new Array(numOptions).fill('');

    groups.push({ headers, explanations });
    colIndex += numOptions;
  }

  return groups;
}
