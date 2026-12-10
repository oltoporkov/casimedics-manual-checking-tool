#!/usr/bin/env node

/**
 * CLI Tool to fetch Google Form + Google Sheet responses and generate JSON
 *
 * Usage:
 *   node cli/generate.mjs --form <form-url> --sheet <sheet-url> --output <dir>
 */

import https from 'https';
import fs from 'fs';
import path from 'path';

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  let formUrl = '';
  let responsesFile = '';
  let outputDir = './output';
  let questionsFilename = 'questions_with_responses.json';
  let responsesFilename = 'parsed_responses.json';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--form' || args[i] === '-f') {
      formUrl = args[++i];
    } else if (args[i] === '--responses' || args[i] === '-r') {
      responsesFile = args[++i];
    } else if (args[i] === '--output' || args[i] === '-o') {
      outputDir = args[++i];
    } else if (args[i] === '--questions-file') {
      questionsFilename = args[++i];
    } else if (args[i] === '--responses-file') {
      responsesFilename = args[++i];
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: node cli/generate.mjs [options]

Options:
  -f, --form <url>              Google Form URL (required)
  -r, --responses <file>        CSV file with responses (downloaded from Google Forms)
  -o, --output <dir>            Output directory (default: ./output)
      --questions-file <name>   Questions output filename (default: questions_with_responses.json)
      --responses-file <name>   Responses output filename (default: parsed_responses.json)
  -h, --help                    Show this help message

Example:
  node cli/generate.mjs \\
    --form "https://docs.google.com/forms/d/xxx/edit" \\
    --responses "./responses/form_responses.csv" \\
    --output ./output \\
    --questions-file "my_questions.json" \\
    --responses-file "my_responses.json"
      `);
      process.exit(0);
    }
  }

  if (!formUrl) {
    console.error('Error: --form URL is required');
    console.error('Run with --help for usage information');
    process.exit(1);
  }

  return { formUrl, responsesFile, outputDir, questionsFilename, responsesFilename };
}

// Fetch URL content with redirect following
function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/91.0',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    }, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302 || response.statusCode === 307) {
        const redirectUrl = response.headers.location;
        if (redirectUrl) {
          fetchUrl(redirectUrl).then(resolve).catch(reject);
          return;
        }
      }

      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode}`));
        return;
      }

      let data = '';
      response.setEncoding('utf8');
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

// Convert Unicode bold digits to regular digits
function convertBoldDigits(str) {
  return str.replace(/[\u{1D7CE}-\u{1D7D7}]/gu, (c) => String(c.codePointAt(0) - 0x1D7CE));
}

// Parse Google Form HTML
function parseGoogleFormHtml(html) {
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

  if (!jsonString) throw new Error('Could not find form data');

  const cleanJson = jsonString
    .replace(/;?\s*$/, '')
    .replace(/\\x([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

  const data = JSON.parse(cleanJson);
  const formItems = findFormItems(data);
  if (!formItems.length) throw new Error('No items found');

  return groupIntoQuestions(formItems);
}

function findFormItems(data) {
  if (!Array.isArray(data) || data.length < 2) return [];
  if (Array.isArray(data[1]) && Array.isArray(data[1][1])) {
    return data[1][1].filter(item =>
      Array.isArray(item) && item.length > 1 && typeof item[1] === 'string' && item[1].length > 3
    );
  }
  return [];
}

function groupIntoQuestions(items) {
  const questions = [];
  let currentQuestion = null;

  const questionIdPattern = /^[\u{1D7CE}-\u{1D7D7}_]+\.\s*/u;
  const optionPattern = /^OPCIÓN\s*(\d+)/i;

  for (const item of items) {
    const text = String(item[1] || '').trim();

    if (questionIdPattern.test(text)) {
      if (currentQuestion && currentQuestion.options.length > 0) {
        questions.push(currentQuestion);
      }

      const idMatch = text.match(/[\u{1D7CE}-\u{1D7D7}]+_[\u{1D7CE}-\u{1D7D7}]+_[\u{1D7CE}-\u{1D7D7}]+/u);
      let qId = 0, qYear = 0, qSpecific = 0;
      if (idMatch) {
        const idStr = convertBoldDigits(idMatch[0]);
        const parts = idStr.split('_');
        if (parts.length >= 3) {
          qId = parseInt(parts[0]) || 0;
          qYear = parseInt(parts[1]) || 0;
          qSpecific = parseInt(parts[2]) || 0;
        }
      }

      currentQuestion = {
        id: qId || questions.length + 1,
        year: qYear || new Date().getFullYear(),
        question_id_specific: qSpecific || questions.length + 1,
        text: text.replace(questionIdPattern, '').trim(),
        options: [],
        correctOptionIndex: null,
      };
    } else if (optionPattern.test(text) && currentQuestion) {
      const optMatch = text.match(optionPattern);
      const optionNum = parseInt(optMatch[1]);
      const isCorrect = /\(La opción correcta!?\)/i.test(text);

      let content = text.replace(/^OPCIÓN\s*\d+\s*(\(La opción correcta!?\))?\s*/i, '').trim();
      let optionText = '', explanation = '';

      const explMatch = content.match(/EXPLICACIÓN:\s*/i);
      if (explMatch) {
        const idx = content.indexOf(explMatch[0]);
        optionText = content.substring(0, idx).trim();
        explanation = content.substring(idx + explMatch[0].length).trim();
      } else {
        optionText = content;
      }

      optionText = optionText.replace(/\.\s*$/, '').trim();
      if (optionText.toLowerCase() === 'null') optionText = '';

      currentQuestion.options.push({
        number: optionNum,
        text: optionText,
        explanation: explanation,
        isCorrect: isCorrect,
      });

      if (isCorrect) {
        currentQuestion.correctOptionIndex = currentQuestion.options.length - 1;
      }
    }
  }

  if (currentQuestion && currentQuestion.options.length > 0) {
    questions.push(currentQuestion);
  }

  return questions;
}

// Parse CSV with proper handling of multi-line quoted cells
function parseCSV(csvText) {
  const rows = [];
  let currentRow = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        // Escaped quote
        currentCell += '"';
        i++;
      } else {
        // Toggle quote state
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      // End of cell
      currentRow.push(currentCell);
      currentCell = '';
    } else if ((char === '\n' || (char === '\r' && nextChar === '\n')) && !inQuotes) {
      // End of row (handle both \n and \r\n)
      currentRow.push(currentCell);
      if (currentRow.length > 0 && currentRow.some(c => c.trim())) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      if (char === '\r') i++; // Skip \n after \r
    } else if (char === '\r' && !inQuotes) {
      // End of row (just \r)
      currentRow.push(currentCell);
      if (currentRow.length > 0 && currentRow.some(c => c.trim())) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += char;
    }
  }

  // Don't forget the last cell/row
  if (currentCell || currentRow.length > 0) {
    currentRow.push(currentCell);
    if (currentRow.some(c => c.trim())) {
      rows.push(currentRow);
    }
  }

  return { headers: rows[0] || [], rows: rows.slice(1) };
}

// Convert to CSV URL
function toCSVUrl(url) {
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) throw new Error('Invalid Sheets URL');
  const gidMatch = url.match(/gid=(\d+)/);
  return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv&gid=${gidMatch?.[1] || '0'}`;
}

// Parse sheet column headers to extract option info
// Format: "OPCIÓN X\n[option text]\n\nEXPLICACIÓN:" or "OPCIÓN X (La opción correcta!)\n[option text]\n\nEXPLICACIÓN:"
function parseSheetColumns(headers) {
  const columns = [];
  for (let i = 1; i < headers.length; i++) { // Skip timestamp column
    const header = headers[i];
    // Handle both regular options and those marked as correct
    const match = header.match(/OPCIÓN\s*(\d+)(?:\s*\([^)]*\))?\s*\n([^\n]+)/i);
    if (match) {
      columns.push({
        colIndex: i,
        optionNumber: parseInt(match[1]),
        optionText: match[2].trim().replace(/\.$/, ''), // Remove trailing period for matching
      });
    }
  }
  return columns;
}

// Normalize text for comparison
function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[.\s]+$/, '')  // Remove trailing periods and spaces
    .replace(/\s+/g, ' ')    // Normalize whitespace
    .replace(/­/g, '')       // Remove soft hyphens
    .trim();
}

// Match sheet columns to form questions/options by text similarity
function matchColumnsToQuestions(columns, questions) {
  const mapping = []; // Array of { questionIdx, optionIdx, colIndex }
  const usedOptions = new Set(); // Track which form options have been matched

  for (const col of columns) {
    let bestMatch = null;
    let bestScore = 0;

    const colText = normalizeText(col.optionText);

    for (let qIdx = 0; qIdx < questions.length; qIdx++) {
      const q = questions[qIdx];
      for (let optIdx = 0; optIdx < q.options.length; optIdx++) {
        const opt = q.options[optIdx];
        if (!opt?.text) continue;

        const optKey = `${qIdx}-${optIdx}`;
        if (usedOptions.has(optKey)) continue; // Skip already matched options

        const optText = normalizeText(opt.text);

        // Exact match
        if (colText === optText) {
          bestMatch = { qIdx, optIdx };
          bestScore = 1;
          break;
        }

        // Check if one contains the other (for truncated text)
        if (colText.includes(optText) || optText.includes(colText)) {
          const score = Math.min(colText.length, optText.length) / Math.max(colText.length, optText.length);
          if (score > bestScore) {
            bestScore = score;
            bestMatch = { qIdx, optIdx };
          }
        }

        // Check first N characters match (for long text with minor differences)
        const minLen = Math.min(colText.length, optText.length, 50);
        if (minLen >= 20 && colText.substring(0, minLen) === optText.substring(0, minLen)) {
          const score = 0.9;
          if (score > bestScore) {
            bestScore = score;
            bestMatch = { qIdx, optIdx };
          }
        }
      }
      if (bestScore === 1) break;
    }

    if (bestMatch && bestScore >= 0.7) {
      const optKey = `${bestMatch.qIdx}-${bestMatch.optIdx}`;
      usedOptions.add(optKey);
      mapping.push({
        questionIdx: bestMatch.qIdx,
        optionIdx: bestMatch.optIdx,
        colIndex: col.colIndex,
        optionNumber: col.optionNumber,
      });
    }
  }

  return mapping;
}

// Convert questions to JSON with sheet responses
function convertToJSON(questions, sheetData) {
  // Parse sheet column structure
  let columnMapping = [];
  if (sheetData && sheetData.headers.length > 1) {
    const columns = parseSheetColumns(sheetData.headers);
    columnMapping = matchColumnsToQuestions(columns, questions);
    console.log(`   Matched ${columnMapping.length} sheet columns to form options`);
  }

  return questions.map((q, qIdx) => {
    const options = {
      "1": q.options[0]?.text || null,
      "2": q.options[1]?.text || null,
      "3": q.options[2]?.text || null,
      "4": q.options[3]?.text || null,
      "5": q.options[4]?.text || null,
    };

    // Build explanations with both form and sheet responses
    const explanations = {};
    q.options.forEach((opt, idx) => {
      const optNum = String(idx + 1);

      // Explanation from form
      const formExplanation = opt.explanation || '';

      // Find matching column for this question's option
      const colMatch = columnMapping.find(m => m.questionIdx === qIdx && m.optionIdx === idx);

      // Collect all user responses for this option from sheet
      const sheetResponses = [];
      if (colMatch && sheetData && sheetData.rows) {
        sheetData.rows.forEach((row, rowIdx) => {
          const cellValue = row[colMatch.colIndex]?.trim(); // colIndex matches header index
          if (cellValue && cellValue.length > 0 && cellValue.toLowerCase() !== 'null') {
            sheetResponses.push({
              user: rowIdx + 1,
              text: cellValue
            });
          }
        });
      }

      explanations[optNum] = {
        exist: formExplanation.length > 0 || sheetResponses.length > 0,
        char_ranges: [],
        word_ranges: [],
        text: formExplanation, // Default to form explanation
        form_explanation: formExplanation,
        sheet_responses: sheetResponses, // All user responses from sheet
      };
    });

    const correctOption = q.correctOptionIndex !== null ? q.correctOptionIndex + 1 : 1;

    return {
      id: q.id,
      year: q.year,
      question_id_specific: q.question_id_specific,
      full_question: q.text,
      full_answer: q.options[correctOption - 1]?.text || '',
      type: '',
      options,
      correct_option: correctOption,
      explanations,
    };
  });
}

// Main
async function main() {
  const { formUrl, responsesFile, outputDir, questionsFilename, responsesFilename } = parseArgs();

  console.log('Google Forms Verification Tool - CLI');
  console.log('=====================================\n');

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  try {
    // 1. Fetch Form
    console.log('1. Fetching Google Form...');
    const formViewUrl = formUrl.replace('/edit', '/viewform').split('?')[0];
    const formHtml = await fetchUrl(formViewUrl);
    const formQuestions = parseGoogleFormHtml(formHtml);
    console.log(`   Found ${formQuestions.length} questions\n`);

    // 2. Load responses from CSV file
    let responsesData = null;
    if (responsesFile) {
      console.log('2. Loading responses from CSV file...');
      if (!fs.existsSync(responsesFile)) {
        throw new Error(`Responses file not found: ${responsesFile}`);
      }
      const csvText = fs.readFileSync(responsesFile, 'utf-8');
      responsesData = parseCSV(csvText);
      console.log(`   Found ${responsesData.rows.length} user responses, ${responsesData.headers.length} columns\n`);
    } else {
      console.log('2. No responses file provided, skipping...\n');
    }

    // 3. Convert to JSON with both sources
    console.log('3. Merging form data with responses...');
    const jsonQuestions = convertToJSON(formQuestions, responsesData);
    console.log(`   Generated ${jsonQuestions.length} questions\n`);

    // 4. Write output
    console.log('4. Writing output files...');

    const combinedFilepath = path.join(outputDir, questionsFilename);
    fs.writeFileSync(combinedFilepath, JSON.stringify(jsonQuestions, null, 2), 'utf-8');
    console.log(`   - ${combinedFilepath}`);

    // Also write parsed responses separately for reference
    if (responsesData) {
      const responsesFilepath = path.join(outputDir, responsesFilename);
      fs.writeFileSync(responsesFilepath, JSON.stringify(responsesData, null, 2), 'utf-8');
      console.log(`   - ${responsesFilepath}`);
    }

    console.log('\nDone! Open http://localhost:5173 to verify and edit explanations.');

  } catch (error) {
    console.error('\nError:', error.message);
    process.exit(1);
  }
}

main();
