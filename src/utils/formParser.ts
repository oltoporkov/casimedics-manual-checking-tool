import type { FormQuestion } from '../types';

/**
 * Parse Google Form data from JSON input
 * User can paste form data in a structured format
 */
export function parseFormJSON(jsonString: string): FormQuestion[] {
  try {
    const data = JSON.parse(jsonString);

    if (Array.isArray(data)) {
      return data.map((item, index) => ({
        index,
        text: item.text || item.question || '',
        options: item.options || [],
        correctOptionIndex: item.correctIndex ?? item.correct ?? null,
      }));
    }

    throw new Error('Invalid format: expected array of questions');
  } catch (error) {
    throw new Error(`Failed to parse form JSON: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Parse form data from manual input format:
 *
 * Q1: Question text here
 * 1. Option A
 * 2. Option B *
 * 3. Option C
 *
 * (Asterisk marks correct answer)
 */
export function parseFormText(text: string): FormQuestion[] {
  const questions: FormQuestion[] = [];
  const blocks = text.split(/\n\s*\n/).filter(block => block.trim());

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i].trim();
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);

    if (lines.length === 0) continue;

    // First line is the question text (may start with Q1:, 1., etc.)
    let questionText = lines[0];
    questionText = questionText.replace(/^(Q\d+[:.]?\s*|\d+[.:]\s*)/, '');

    const options: string[] = [];
    let correctIndex: number | null = null;

    // Parse options (lines starting with 1., 2., A., B., etc.)
    for (let j = 1; j < lines.length; j++) {
      const line = lines[j];
      const match = line.match(/^(\d+|[A-Ea-e])[.)]\s*(.+)/);

      if (match) {
        let optionText = match[2];

        // Check for correct answer marker
        if (optionText.includes('*') || optionText.includes('←') || optionText.toLowerCase().includes('correct')) {
          correctIndex = options.length;
          optionText = optionText.replace(/\s*[\*←].*$/, '').trim();
        }

        options.push(optionText);
      }
    }

    questions.push({
      index: i,
      text: questionText,
      options,
      correctOptionIndex: correctIndex,
    });
  }

  return questions;
}

/**
 * Create form questions from structured data
 * This allows direct input of question data
 */
export function createFormQuestions(questionsData: Array<{
  text: string;
  options: string[];
  correctIndex?: number;
}>): FormQuestion[] {
  return questionsData.map((q, index) => ({
    index,
    text: q.text,
    options: q.options,
    correctOptionIndex: q.correctIndex ?? null,
  }));
}
