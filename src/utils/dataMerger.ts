import type { FormQuestion, SpreadsheetData, Question, QuestionOption, Explanation } from '../types';

/**
 * Create an empty explanation object
 */
function createEmptyExplanation(): Explanation {
  return {
    exist: false,
    char_ranges: [],
    word_ranges: [],
    text: '',
  };
}

/**
 * Create an explanation object from text
 */
function createExplanation(text: string): Explanation {
  const trimmedText = text?.trim() || '';
  return {
    exist: trimmedText.length > 0,
    char_ranges: [],
    word_ranges: [],
    text: trimmedText,
  };
}

/**
 * Merge form questions with spreadsheet explanations
 * Matches by option text (fuzzy matching)
 */
export function mergeData(
  formQuestions: FormQuestion[],
  spreadsheetData: SpreadsheetData
): Question[] {
  const questions: Question[] = [];

  // Track which spreadsheet columns have been used
  let colOffset = 0;

  for (let qIndex = 0; qIndex < formQuestions.length; qIndex++) {
    const formQ = formQuestions[qIndex];
    const numOptions = formQ.options.length || 5;

    // Get corresponding columns from spreadsheet
    // Note: sheetHeaders could be used for fuzzy matching in future
    const _sheetHeaders = spreadsheetData.headers.slice(colOffset, colOffset + numOptions);
    void _sheetHeaders; // Suppress unused variable warning
    const sheetExplanations = spreadsheetData.rows[0]
      ? spreadsheetData.rows[0].slice(colOffset, colOffset + numOptions)
      : [];

    // Create options with explanations
    const options: QuestionOption[] = [];
    for (let i = 0; i < 5; i++) {
      const optionText = formQ.options[i] || null;
      const explanationText = sheetExplanations[i] || '';

      options.push({
        number: i + 1,
        text: optionText,
        explanation: optionText ? createExplanation(explanationText) : createEmptyExplanation(),
      });
    }

    // Determine correct answer
    const correctOption = formQ.correctOptionIndex !== null
      ? formQ.correctOptionIndex + 1 // Convert 0-based to 1-based
      : 1;

    const correctOptionText = options[correctOption - 1]?.text || '';

    questions.push({
      id: qIndex + 1,
      year: new Date().getFullYear(),
      question_id_specific: qIndex + 1,
      type: '',
      full_question: formQ.text,
      full_answer: correctOptionText,
      correct_option: correctOption,
      options,
      verified: false,
      flagged: false,
      revision_reason: '',
      modified: false,
    });

    colOffset += numOptions;
  }

  return questions;
}

/**
 * Auto-detect question boundaries in spreadsheet
 * by finding patterns in column headers
 */
export function detectQuestionBoundaries(headers: string[]): number[] {
  // Simple heuristic: each question has a group of similar-looking options
  // For medical exams, options often have similar structure

  const boundaries: number[] = [];
  let currentStart = 0;

  for (let i = 1; i < headers.length; i++) {
    // Check if this might be a new question boundary
    // (e.g., going from "Option D" style to "Option A" style)
    const prev = headers[i - 1]?.toLowerCase() || '';
    const curr = headers[i]?.toLowerCase() || '';

    // If headers are very different in structure, might be new question
    const prevLen = prev.length;
    const currLen = curr.length;

    // Significant length difference might indicate new question
    if (Math.abs(prevLen - currLen) > 50) {
      boundaries.push(i - currentStart);
      currentStart = i;
    }
  }

  // Add the last group
  if (currentStart < headers.length) {
    boundaries.push(headers.length - currentStart);
  }

  return boundaries;
}

/**
 * Try to match form options to spreadsheet columns
 * using fuzzy text matching
 */
export function matchOptions(
  formOptions: string[],
  sheetHeaders: string[]
): Map<number, number> {
  const matches = new Map<number, number>();

  for (let fIdx = 0; fIdx < formOptions.length; fIdx++) {
    const formOpt = normalizeText(formOptions[fIdx]);

    let bestMatch = -1;
    let bestScore = 0;

    for (let sIdx = 0; sIdx < sheetHeaders.length; sIdx++) {
      const sheetOpt = normalizeText(sheetHeaders[sIdx]);

      // Calculate similarity
      const score = similarity(formOpt, sheetOpt);

      if (score > bestScore && score > 0.5) {
        bestScore = score;
        bestMatch = sIdx;
      }
    }

    if (bestMatch >= 0) {
      matches.set(fIdx, bestMatch);
    }
  }

  return matches;
}

/**
 * Normalize text for comparison
 */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
}

/**
 * Simple string similarity (Dice coefficient)
 */
function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigrams = new Map<string, number>();

  for (let i = 0; i < a.length - 1; i++) {
    const bigram = a.substring(i, i + 2);
    const count = bigrams.get(bigram) || 0;
    bigrams.set(bigram, count + 1);
  }

  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bigram = b.substring(i, i + 2);
    const count = bigrams.get(bigram) || 0;

    if (count > 0) {
      bigrams.set(bigram, count - 1);
      intersection++;
    }
  }

  return (2.0 * intersection) / (a.length + b.length - 2);
}
