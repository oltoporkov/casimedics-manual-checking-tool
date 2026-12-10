#!/usr/bin/env npx ts-node

/**
 * CLI Tool to fetch Google Form + Google Sheet and generate JSON
 *
 * Usage:
 *   npx ts-node cli/fetch-and-generate.ts --form <form-url> --sheet <sheet-url> --output <dir>
 */

import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';

interface FormQuestion {
  index: number;
  text: string;
  options: string[];
  correctOptionIndex: number | null;
}

interface QuestionJSON {
  id: number;
  year: number;
  question_id_specific: number;
  full_question: string;
  full_answer: string;
  type: string;
  options: {
    "1": string | null;
    "2": string | null;
    "3": string | null;
    "4": string | null;
    "5": string | null;
  };
  correct_option: number;
  explanations: {
    [key: string]: {
      exist: boolean;
      char_ranges: number[][];
      word_ranges: number[][];
      text: string;
    };
  };
}

// Parse command line arguments
function parseArgs(): { formUrl: string; sheetUrl: string; outputDir: string; year: number } {
  const args = process.argv.slice(2);
  let formUrl = '';
  let sheetUrl = '';
  let outputDir = './output';
  let year = new Date().getFullYear();

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--form' || args[i] === '-f') {
      formUrl = args[++i];
    } else if (args[i] === '--sheet' || args[i] === '-s') {
      sheetUrl = args[++i];
    } else if (args[i] === '--output' || args[i] === '-o') {
      outputDir = args[++i];
    } else if (args[i] === '--year' || args[i] === '-y') {
      year = parseInt(args[++i], 10);
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: npx ts-node cli/fetch-and-generate.ts [options]

Options:
  -f, --form <url>     Google Form URL (required)
  -s, --sheet <url>    Google Sheet URL with explanations (required)
  -o, --output <dir>   Output directory (default: ./output)
  -y, --year <year>    Year for metadata (default: current year)
  -h, --help           Show this help message

Example:
  npx ts-node cli/fetch-and-generate.ts \\
    --form "https://docs.google.com/forms/d/1UfwUFo3-cOoUPgD0NZIKZntfXX2Gn9Ye-OiIYZNDQUI/edit" \\
    --sheet "https://docs.google.com/spreadsheets/d/1dUBwwvgxZeSw15ghv_jpBS5ITL80yuvY45f3xAEycNM/edit?gid=861421229"
      `);
      process.exit(0);
    }
  }

  if (!formUrl || !sheetUrl) {
    console.error('Error: Both --form and --sheet URLs are required');
    console.error('Run with --help for usage information');
    process.exit(1);
  }

  return { formUrl, sheetUrl, outputDir, year };
}

// Fetch URL content
function fetchUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; FormFetcher/1.0)',
        'Accept': 'text/html,application/xhtml+xml,*/*',
      },
    }, (response) => {
      // Handle redirects
      if (response.statusCode === 301 || response.statusCode === 302 || response.statusCode === 307) {
        const redirectUrl = response.headers.location;
        if (redirectUrl) {
          fetchUrl(redirectUrl).then(resolve).catch(reject);
          return;
        }
      }

      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
        return;
      }

      let data = '';
      response.on('data', chunk => data += chunk);
      response.on('end', () => resolve(data));
    });

    request.on('error', reject);
    request.setTimeout(30000, () => {
      request.destroy();
      reject(new Error('Request timeout'));
    });
  });
}

// Parse Google Form HTML to extract questions
function parseGoogleFormHtml(html: string): FormQuestion[] {
  // Google Forms embed data in FB_PUBLIC_LOAD_DATA_
  const patterns = [
    /FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/,
    /var\s+FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);/,
  ];

  let jsonString = '';
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) {
      jsonString = match[1];
      break;
    }
  }

  if (!jsonString) {
    throw new Error('Could not find form data in page. Make sure the form is publicly accessible.');
  }

  // Clean and parse JSON
  const cleanJson = jsonString
    .replace(/;?\s*$/, '')
    .replace(/\\x([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

  const data = JSON.parse(cleanJson);

  // Find form items in data[1][1]
  const formItems = findFormItems(data);

  if (!formItems || formItems.length === 0) {
    throw new Error('No questions found in form data');
  }

  return formItems.map((item, index) => parseFormItem(item, index));
}

function findFormItems(data: unknown[]): unknown[][] {
  if (!Array.isArray(data) || data.length < 2) return [];

  // Questions are usually in data[1][1]
  if (Array.isArray(data[1]) && Array.isArray((data[1] as unknown[])[1])) {
    const items = (data[1] as unknown[])[1] as unknown[][];
    return items.filter((item): item is unknown[] =>
      Array.isArray(item) &&
      item.length > 4 &&
      typeof item[1] === 'string' &&
      (item[1] as string).length > 10 // Has meaningful question text
    );
  }

  return [];
}

function parseFormItem(item: unknown[], index: number): FormQuestion {
  const questionText = String(item[1] || '');
  const optionsData = item[4] as unknown[][];

  let options: string[] = [];
  let correctIndex: number | null = null;

  if (Array.isArray(optionsData) && optionsData.length > 0) {
    const optionsList = optionsData[0];
    if (Array.isArray(optionsList)) {
      options = optionsList
        .filter((opt): opt is unknown[] => Array.isArray(opt) && opt.length > 0)
        .map(opt => String(opt[0] || ''));

      // Find correct answer if marked
      optionsList.forEach((opt, idx) => {
        if (Array.isArray(opt) && opt.length > 4 && opt[4] === 1) {
          correctIndex = idx;
        }
      });
    }
  }

  return { index, text: questionText, options, correctOptionIndex: correctIndex };
}

// Convert Google Sheets URL to CSV export URL
function convertToCSVUrl(url: string): string {
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) throw new Error('Invalid Google Sheets URL');

  const sheetId = match[1];
  const gidMatch = url.match(/gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : '0';

  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

// Parse CSV string
function parseCSV(csvText: string): { headers: string[]; rows: string[][] } {
  const lines = csvText.split('\n').filter(line => line.trim());

  const parseRow = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current);
    return result;
  };

  const headers = parseRow(lines[0]);
  const rows = lines.slice(1).map(parseRow);

  return { headers, rows };
}

// Merge form questions with spreadsheet explanations
function mergeData(
  formQuestions: FormQuestion[],
  spreadsheetData: { headers: string[]; rows: string[][] },
  year: number
): QuestionJSON[] {
  const results: QuestionJSON[] = [];
  let colOffset = 0;

  for (let qIndex = 0; qIndex < formQuestions.length; qIndex++) {
    const formQ = formQuestions[qIndex];
    const numOptions = formQ.options.length || 5;

    const sheetExplanations = spreadsheetData.rows[0]
      ? spreadsheetData.rows[0].slice(colOffset, colOffset + numOptions)
      : [];

    // Build options object
    const options: QuestionJSON['options'] = {
      "1": formQ.options[0] || null,
      "2": formQ.options[1] || null,
      "3": formQ.options[2] || null,
      "4": formQ.options[3] || null,
      "5": formQ.options[4] || null,
    };

    // Build explanations object
    const explanations: QuestionJSON['explanations'] = {};
    for (let i = 0; i < 5; i++) {
      if (formQ.options[i]) {
        const expText = sheetExplanations[i]?.trim() || '';
        explanations[String(i + 1)] = {
          exist: expText.length > 0,
          char_ranges: [],
          word_ranges: [],
          text: expText,
        };
      }
    }

    const correctOption = formQ.correctOptionIndex !== null
      ? formQ.correctOptionIndex + 1
      : 1;

    results.push({
      id: qIndex + 1,
      year,
      question_id_specific: qIndex + 1,
      full_question: formQ.text,
      full_answer: formQ.options[correctOption - 1] || '',
      type: '',
      options,
      correct_option: correctOption,
      explanations,
    });

    colOffset += numOptions;
  }

  return results;
}

// Main function
async function main() {
  const { formUrl, sheetUrl, outputDir, year } = parseArgs();

  console.log('Google Forms Verification Tool - CLI');
  console.log('=====================================\n');

  // Create output directory
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  try {
    // Step 1: Fetch Google Form
    console.log('1. Fetching Google Form...');
    const formViewUrl = formUrl.replace('/edit', '/viewform').split('?')[0];
    console.log(`   URL: ${formViewUrl}`);

    const formHtml = await fetchUrl(formViewUrl);
    const formQuestions = parseGoogleFormHtml(formHtml);
    console.log(`   Found ${formQuestions.length} questions\n`);

    // Step 2: Fetch Google Sheet
    console.log('2. Fetching Google Sheet...');
    const csvUrl = convertToCSVUrl(sheetUrl);
    console.log(`   URL: ${csvUrl}`);

    const csvData = await fetchUrl(csvUrl);
    const spreadsheetData = parseCSV(csvData);
    console.log(`   Found ${spreadsheetData.headers.length} columns, ${spreadsheetData.rows.length} row(s)\n`);

    // Step 3: Merge data
    console.log('3. Merging data...');
    const questions = mergeData(formQuestions, spreadsheetData, year);
    console.log(`   Generated ${questions.length} question objects\n`);

    // Step 4: Write output files
    console.log('4. Writing output files...');

    // Write individual files
    for (const q of questions) {
      const filename = path.join(outputDir, `question_${q.id}_${q.year}.json`);
      fs.writeFileSync(filename, JSON.stringify(q, null, 2), 'utf-8');
      console.log(`   - ${filename}`);
    }

    // Write combined file
    const combinedFilename = path.join(outputDir, 'all_questions.json');
    fs.writeFileSync(combinedFilename, JSON.stringify(questions, null, 2), 'utf-8');
    console.log(`   - ${combinedFilename}`);

    console.log('\nDone! Check the output directory for JSON files.');

  } catch (error) {
    console.error('\nError:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

main();
