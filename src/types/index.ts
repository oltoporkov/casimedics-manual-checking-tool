// Core data types matching the required JSON output schema

export interface SheetResponse {
  user: number;
  text: string;
  text_old?: string; // original text, set when edited
  edited?: boolean; // written on export
}

export interface Explanation {
  exist: boolean;
  char_ranges: number[][];
  word_ranges: number[][];
  text: string;
  form_explanation?: string;
  form_explanation_old?: string; // original form explanation, set when edited
  sheet_responses?: SheetResponse[];
}

export interface QuestionOption {
  number: number; // 1-5
  text: string | null;
  explanation: Explanation;
}

export interface Question {
  // Metadata
  id: number;
  year: number;
  question_id_specific: number;
  type: string; // e.g., "Farmacología", "Neumología"

  // Content
  full_question: string;
  full_answer: string;
  correct_option: number; // 1-5
  correct_option_old?: number; // original correct option, set when changed

  // Options with explanations
  options: QuestionOption[];

  // UI state
  verified: boolean;
  flagged: boolean; // "needs revision"
  revision_reason: string;
  modified: boolean;
}

// JSON output format (matches required schema exactly)
export interface QuestionJSON {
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
  correct_option_old?: number;
  verified: boolean;
  needs_revision: boolean;
  revision_reason?: string;
  explanations: {
    [key: string]: {
      exist: boolean;
      char_ranges: number[][];
      word_ranges: number[][];
      text: string;
      edited: boolean;
      form_explanation?: string;
      form_explanation_old?: string;
      sheet_responses?: SheetResponse[];
    };
  };
}

// Google Form question as parsed from form data
export interface FormQuestion {
  index: number;
  text: string;
  options: string[];
  correctOptionIndex: number | null; // 0-based index
}

// Spreadsheet data: column headers and cell values
export interface SpreadsheetData {
  headers: string[];
  rows: string[][];
}

// Application state
export interface AppState {
  questions: Question[];
  selectedQuestionIndex: number | null;
  formData: FormQuestion[] | null;
  spreadsheetData: SpreadsheetData | null;
  importStatus: 'idle' | 'loading' | 'success' | 'error';
  errorMessage: string | null;
  importedFilename: string | null;
}

// Action types for reducer
export type AppAction =
  | { type: 'SET_FORM_DATA'; payload: FormQuestion[] }
  | { type: 'SET_SPREADSHEET_DATA'; payload: SpreadsheetData }
  | { type: 'SET_QUESTIONS'; payload: Question[] }
  | { type: 'SELECT_QUESTION'; payload: number | null }
  | { type: 'UPDATE_QUESTION'; payload: { index: number; question: Partial<Question> } }
  | { type: 'VERIFY_QUESTION'; payload: number }
  | { type: 'FLAG_QUESTION'; payload: number }
  | { type: 'SET_IMPORT_STATUS'; payload: AppState['importStatus'] }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_IMPORTED_FILENAME'; payload: string | null }
  | { type: 'RESET' };
