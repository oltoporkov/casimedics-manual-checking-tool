import { saveAs } from 'file-saver';
import type { Question } from '../types';

export interface EditStats {
  explanationsTotal: number;
  explanationsEdited: number;
  answersTotal: number;
  answersChanged: number;
  questionsWithEdits: number;
}

interface ExplanationEdit {
  option: number;
  source: 'form_explanation' | 'sheet_response';
  user?: number;
  old: string;
  new: string;
}

interface QuestionEdits {
  id: number;
  year: number;
  question_id_specific: number;
  answer?: {
    old: { option: number; text: string | null };
    new: { option: number; text: string | null };
  };
  explanations: ExplanationEdit[];
}

/**
 * Collect the edited explanations and changed answer of a question
 */
function getQuestionEdits(question: Question): QuestionEdits {
  const explanations: ExplanationEdit[] = [];

  for (const opt of question.options) {
    const expl = opt.explanation;
    if (expl.form_explanation_old !== undefined) {
      explanations.push({
        option: opt.number,
        source: 'form_explanation',
        old: expl.form_explanation_old,
        new: expl.form_explanation ?? '',
      });
    }
    for (const response of expl.sheet_responses ?? []) {
      if (response.text_old !== undefined) {
        explanations.push({
          option: opt.number,
          source: 'sheet_response',
          user: response.user,
          old: response.text_old,
          new: response.text,
        });
      }
    }
  }

  const optionText = (num: number) => question.options.find(o => o.number === num)?.text ?? null;

  return {
    id: question.id,
    year: question.year,
    question_id_specific: question.question_id_specific,
    ...(question.correct_option_old !== undefined && {
      answer: {
        old: { option: question.correct_option_old, text: optionText(question.correct_option_old) },
        new: { option: question.correct_option, text: optionText(question.correct_option) },
      },
    }),
    explanations,
  };
}

/**
 * Count explanations (form explanations and sheet responses) and answers, and how many were edited
 */
export function getEditStats(questions: Question[]): EditStats {
  const stats: EditStats = {
    explanationsTotal: 0,
    explanationsEdited: 0,
    answersTotal: questions.length,
    answersChanged: 0,
    questionsWithEdits: 0,
  };

  for (const question of questions) {
    for (const opt of question.options) {
      const expl = opt.explanation;
      if (expl.form_explanation?.trim() || expl.form_explanation_old !== undefined) {
        stats.explanationsTotal++;
      }
      stats.explanationsTotal += expl.sheet_responses?.length ?? 0;
    }

    const edits = getQuestionEdits(question);
    stats.explanationsEdited += edits.explanations.length;
    if (edits.answer) stats.answersChanged++;
    if (edits.answer || edits.explanations.length > 0) stats.questionsWithEdits++;
  }

  return stats;
}

/**
 * Build the edits report: summary counts plus every change with its old and new value
 */
export function buildEditsReport(questions: Question[], sourceFile: string | null) {
  const stats = getEditStats(questions);

  return {
    source_file: sourceFile,
    generated_at: new Date().toISOString(),
    summary: {
      questions: questions.length,
      questions_with_edits: stats.questionsWithEdits,
      explanations_total: stats.explanationsTotal,
      explanations_edited: stats.explanationsEdited,
      answers_total: stats.answersTotal,
      answers_changed: stats.answersChanged,
    },
    edits: questions
      .map(getQuestionEdits)
      .filter(edits => edits.answer || edits.explanations.length > 0),
  };
}

export function getEditsReportFilename(importedFilename: string | null): string {
  if (importedFilename) {
    return `${importedFilename}_edits_report.json`;
  }
  return `questions_${new Date().toISOString().slice(0, 10)}_edits_report.json`;
}

/**
 * Save the edits report as a local JSON file
 */
export function exportEditsReport(questions: Question[], importedFilename: string | null): void {
  const report = buildEditsReport(questions, importedFilename);
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
  saveAs(blob, getEditsReportFilename(importedFilename));
}
