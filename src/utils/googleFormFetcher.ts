import type { FormQuestion } from '../types';

/**
 * Convert Google Forms edit URL to viewform URL
 */
export function convertToViewFormUrl(url: string): string {
  // Extract form ID
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) {
    throw new Error('Invalid Google Forms URL');
  }

  const formId = match[1];
  return `https://docs.google.com/forms/d/e/${formId}/viewform`;
}

/**
 * Fetch and parse Google Form structure from URL
 * Google Forms embed their data as JSON in the page
 */
export async function fetchGoogleFormData(formUrl: string): Promise<FormQuestion[]> {
  // Try different URL formats
  const urls = [
    formUrl,
    formUrl.replace('/edit', '/viewform'),
    formUrl.replace('/edit?', '/viewform?'),
  ];

  let html = '';
  let fetchError: Error | null = null;

  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        html = await response.text();
        break;
      }
    } catch (error) {
      fetchError = error instanceof Error ? error : new Error('Unknown error');
    }
  }

  if (!html) {
    throw fetchError || new Error('Failed to fetch Google Form');
  }

  return parseGoogleFormHtml(html);
}

/**
 * Parse Google Form HTML to extract questions
 * Google Forms embed form data as FB_PUBLIC_LOAD_DATA_ variable
 */
export function parseGoogleFormHtml(html: string): FormQuestion[] {
  // Google Forms embed data in a script tag as FB_PUBLIC_LOAD_DATA_
  const dataMatch = html.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);?\s*<\/script>/);

  if (!dataMatch) {
    // Try alternative pattern
    const altMatch = html.match(/var\s+FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);/);
    if (!altMatch) {
      throw new Error('Could not find form data in page. Make sure the form is publicly accessible.');
    }
    return parseFormDataArray(altMatch[1]);
  }

  return parseFormDataArray(dataMatch[1]);
}

/**
 * Parse the FB_PUBLIC_LOAD_DATA_ array to extract questions
 */
function parseFormDataArray(jsonString: string): FormQuestion[] {
  try {
    // The data is a nested array structure
    // Clean up the JSON string (remove trailing semicolons, fix escaping)
    const cleanJson = jsonString
      .replace(/;?\s*$/, '')
      .replace(/\\x([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

    const data = JSON.parse(cleanJson);

    // Navigate the structure to find questions
    // Structure: data[1][1] contains form items
    const formItems = findFormItems(data);

    if (!formItems || formItems.length === 0) {
      throw new Error('No questions found in form data');
    }

    return formItems.map((item: unknown[], index: number) => parseFormItem(item, index));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('Failed to parse form data JSON');
    }
    throw error;
  }
}

/**
 * Find form items in the nested data structure
 */
function findFormItems(data: unknown[]): unknown[][] {
  // Google Forms data structure varies, but questions are usually in data[1][1]
  // Each question item has structure: [questionId, questionText, description, questionType, ...]

  if (!Array.isArray(data) || data.length < 2) {
    return [];
  }

  // Try data[1][1] first (most common location)
  if (Array.isArray(data[1]) && Array.isArray(data[1][1])) {
    const items = data[1][1] as unknown[][];
    // Filter to only include actual question items (they have specific structure)
    return items.filter((item): item is unknown[] =>
      Array.isArray(item) &&
      item.length > 4 &&
      typeof item[1] === 'string' // Question text
    );
  }

  // Fallback: search recursively for question-like structures
  return findQuestionsRecursively(data);
}

/**
 * Recursively search for question structures
 */
function findQuestionsRecursively(data: unknown, depth = 0): unknown[][] {
  if (depth > 10 || !Array.isArray(data)) return [];

  const questions: unknown[][] = [];

  for (const item of data) {
    if (Array.isArray(item)) {
      // Check if this looks like a question (has text and options)
      if (
        item.length > 4 &&
        typeof item[1] === 'string' &&
        item[1].length > 5 && // Has meaningful text
        Array.isArray(item[4]) // Has options array
      ) {
        questions.push(item);
      } else {
        // Recurse into nested arrays
        questions.push(...findQuestionsRecursively(item, depth + 1));
      }
    }
  }

  return questions;
}

/**
 * Parse a single form item into FormQuestion
 */
function parseFormItem(item: unknown[], index: number): FormQuestion {
  // Structure: [id, questionText, description, questionType, optionsData, ...]
  const questionText = String(item[1] || '');
  // questionType: 2 = multiple choice, 3 = dropdown, 4 = checkboxes
  const optionsData = item[4] as unknown[][];

  let options: string[] = [];
  let correctIndex: number | null = null;

  // Extract options based on question type
  // Type 2 = multiple choice, Type 3 = dropdown, Type 4 = checkboxes
  if (Array.isArray(optionsData) && optionsData.length > 0) {
    const optionsList = optionsData[0];
    if (Array.isArray(optionsList)) {
      options = optionsList
        .filter((opt): opt is unknown[] => Array.isArray(opt) && opt.length > 0)
        .map(opt => String(opt[0] || ''));

      // Try to find correct answer (if form has answer key)
      // Correct answer might be in item[4][0][x][4] or similar
      optionsList.forEach((opt, idx) => {
        if (Array.isArray(opt) && opt.length > 4 && opt[4] === 1) {
          correctIndex = idx;
        }
      });
    }
  }

  return {
    index,
    text: questionText,
    options,
    correctOptionIndex: correctIndex,
  };
}

/**
 * Validate if a URL is a Google Forms URL
 */
export function isGoogleFormUrl(url: string): boolean {
  return /docs\.google\.com\/forms\/d\//.test(url);
}
