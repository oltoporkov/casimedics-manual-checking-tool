import { saveAs } from 'file-saver';
import type { Question, QuestionJSON } from '../types';

/**
 * Convert internal Question format to required JSON schema
 */
export function questionToJSON(question: Question): QuestionJSON {
  // Build options object with keys "1" through "5"
  const options: QuestionJSON['options'] = {
    "1": question.options[0]?.text ?? null,
    "2": question.options[1]?.text ?? null,
    "3": question.options[2]?.text ?? null,
    "4": question.options[3]?.text ?? null,
    "5": question.options[4]?.text ?? null,
  };

  // Build explanations object - always include all 5 options
  const explanations: QuestionJSON['explanations'] = {};

  for (let i = 0; i < 5; i++) {
    const opt = question.options[i];
    const formExpl = opt?.explanation?.form_explanation ?? '';
    const sheetResponses = opt?.explanation?.sheet_responses ?? [];

    // Auto-select best available explanation text:
    // Priority: form_explanation > first sheet_response > empty
    let bestText = opt?.explanation?.text ?? '';
    if (!bestText && formExpl) {
      bestText = formExpl;
    }
    if (!bestText && sheetResponses.length > 0) {
      bestText = sheetResponses[0].text;
    }

    const hasExplanation = bestText.trim().length > 0;
    const formExplOld = opt?.explanation?.form_explanation_old;
    const exportedResponses = sheetResponses.map(r => ({ ...r, edited: r.text_old !== undefined }));

    explanations[String(i + 1)] = {
      exist: hasExplanation,
      char_ranges: opt?.explanation?.char_ranges ?? [],
      word_ranges: opt?.explanation?.word_ranges ?? [],
      text: bestText,
      edited: formExplOld !== undefined || exportedResponses.some(r => r.edited),
      // Include source data for re-import capability.
      // Edited texts keep their original under an "_old" key.
      form_explanation: formExpl,
      form_explanation_old: formExplOld,
      sheet_responses: exportedResponses,
    };
  }

  return {
    id: question.id,
    year: question.year,
    question_id_specific: question.question_id_specific,
    full_question: question.full_question,
    full_answer: question.full_answer,
    type: question.type,
    options,
    correct_option: question.correct_option,
    correct_option_old: question.correct_option_old,
    verified: question.verified,
    needs_revision: question.flagged,
    revision_reason: question.flagged && question.revision_reason.trim()
      ? question.revision_reason.trim()
      : undefined,
    explanations,
  };
}

/**
 * Validate question JSON against required schema
 */
export function validateQuestionJSON(json: QuestionJSON): string[] {
  const errors: string[] = [];

  if (typeof json.id !== 'number') {
    errors.push('id must be a number');
  }
  if (typeof json.year !== 'number') {
    errors.push('year must be a number');
  }
  if (typeof json.question_id_specific !== 'number') {
    errors.push('question_id_specific must be a number');
  }
  if (typeof json.full_question !== 'string' || !json.full_question) {
    errors.push('full_question must be a non-empty string');
  }
  if (typeof json.full_answer !== 'string') {
    errors.push('full_answer must be a string');
  }
  if (typeof json.type !== 'string') {
    errors.push('type must be a string');
  }
  if (typeof json.correct_option !== 'number' || json.correct_option < 1 || json.correct_option > 5) {
    errors.push('correct_option must be a number between 1 and 5');
  }

  // Validate options
  const optionKeys = ['1', '2', '3', '4', '5'];
  for (const key of optionKeys) {
    if (!(key in json.options)) {
      errors.push(`options must contain key "${key}"`);
    } else {
      const val = json.options[key as keyof typeof json.options];
      if (val !== null && typeof val !== 'string') {
        errors.push(`options["${key}"] must be string or null`);
      }
    }
  }

  // Validate explanations structure
  if (typeof json.explanations !== 'object') {
    errors.push('explanations must be an object');
  } else {
    for (const [key, exp] of Object.entries(json.explanations)) {
      if (typeof exp.exist !== 'boolean') {
        errors.push(`explanations["${key}"].exist must be boolean`);
      }
      if (!Array.isArray(exp.char_ranges)) {
        errors.push(`explanations["${key}"].char_ranges must be array`);
      }
      if (!Array.isArray(exp.word_ranges)) {
        errors.push(`explanations["${key}"].word_ranges must be array`);
      }
      if (typeof exp.text !== 'string') {
        errors.push(`explanations["${key}"].text must be string`);
      }
    }
  }

  return errors;
}

/**
 * Export single question as JSON file
 */
export function exportQuestionJSON(question: Question, filename?: string): void {
  const json = questionToJSON(question);
  const errors = validateQuestionJSON(json);

  if (errors.length > 0) {
    console.warn('Validation warnings:', errors);
  }

  const jsonString = JSON.stringify(json, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });

  const defaultFilename = `question_${question.id}_${question.year}.json`;
  saveAs(blob, filename || defaultFilename);
}

/**
 * Export all questions as JSON files (one per question)
 */
export function exportAllQuestionsJSON(questions: Question[]): void {
  for (const question of questions) {
    exportQuestionJSON(question);
  }
}

/**
 * Get JSON string preview for a question
 */
export function getJSONPreview(question: Question): string {
  const json = questionToJSON(question);
  return JSON.stringify(json, null, 2);
}

/**
 * Convert questions to export format (array of QuestionJSON)
 */
export function questionsToExportFormat(questions: Question[]): QuestionJSON[] {
  return questions.map(questionToJSON);
}

/**
 * Export all questions as a single JSON array file
 */
export function exportQuestionsAsArray(questions: Question[], filename?: string): void {
  const jsonArray = questionsToExportFormat(questions);
  const jsonString = JSON.stringify(jsonArray, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });

  saveAs(blob, filename || 'questions_export.json');
}
