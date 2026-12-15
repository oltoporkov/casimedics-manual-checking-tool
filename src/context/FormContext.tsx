import { createContext, useContext, useReducer, type ReactNode, type Dispatch } from 'react';
import type { AppState, AppAction, Question, FormQuestion, SpreadsheetData } from '../types';

const initialState: AppState = {
  questions: [],
  selectedQuestionIndex: null,
  formData: null,
  spreadsheetData: null,
  importStatus: 'idle',
  errorMessage: null,
  importedFilename: null,
};

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_FORM_DATA':
      return {
        ...state,
        formData: action.payload,
        importStatus: 'success',
      };

    case 'SET_SPREADSHEET_DATA':
      return {
        ...state,
        spreadsheetData: action.payload,
        importStatus: 'success',
      };

    case 'SET_QUESTIONS':
      return {
        ...state,
        questions: action.payload,
        selectedQuestionIndex: action.payload.length > 0 ? 0 : null,
        importStatus: 'success',
      };

    case 'SELECT_QUESTION':
      return {
        ...state,
        selectedQuestionIndex: action.payload,
      };

    case 'UPDATE_QUESTION': {
      const { index, question } = action.payload;
      const newQuestions = [...state.questions];

      if (index >= 0 && index < newQuestions.length) {
        newQuestions[index] = {
          ...newQuestions[index],
          ...question,
          modified: true,
        };
      }

      return {
        ...state,
        questions: newQuestions,
      };
    }

    case 'VERIFY_QUESTION': {
      const index = action.payload;
      const newQuestions = [...state.questions];

      if (index >= 0 && index < newQuestions.length) {
        newQuestions[index] = {
          ...newQuestions[index],
          verified: !newQuestions[index].verified,
          // Verifying a question clears its revision mark
          flagged: newQuestions[index].verified ? newQuestions[index].flagged : false,
        };
      }

      return {
        ...state,
        questions: newQuestions,
      };
    }

    case 'FLAG_QUESTION': {
      const index = action.payload;
      const newQuestions = [...state.questions];

      if (index >= 0 && index < newQuestions.length) {
        newQuestions[index] = {
          ...newQuestions[index],
          flagged: !newQuestions[index].flagged,
          // A question that needs revision can't also be verified
          verified: newQuestions[index].flagged ? newQuestions[index].verified : false,
        };
      }

      return {
        ...state,
        questions: newQuestions,
      };
    }

    case 'SET_IMPORT_STATUS':
      return {
        ...state,
        importStatus: action.payload,
        errorMessage: action.payload === 'error' ? state.errorMessage : null,
      };

    case 'SET_ERROR':
      return {
        ...state,
        errorMessage: action.payload,
        importStatus: action.payload ? 'error' : state.importStatus,
      };

    case 'SET_IMPORTED_FILENAME':
      return {
        ...state,
        importedFilename: action.payload,
      };

    case 'RESET':
      return initialState;

    default:
      return state;
  }
}

interface FormContextValue {
  state: AppState;
  dispatch: Dispatch<AppAction>;

  // Helper functions
  setFormData: (data: FormQuestion[]) => void;
  setSpreadsheetData: (data: SpreadsheetData) => void;
  setQuestions: (questions: Question[]) => void;
  selectQuestion: (index: number | null) => void;
  updateQuestion: (index: number, updates: Partial<Question>) => void;
  verifyQuestion: (index: number) => void;
  flagQuestion: (index: number) => void;
  setError: (message: string | null) => void;
  setImportedFilename: (filename: string | null) => void;
  reset: () => void;
}

const FormContext = createContext<FormContextValue | null>(null);

export function FormProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  const value: FormContextValue = {
    state,
    dispatch,

    setFormData: (data) => dispatch({ type: 'SET_FORM_DATA', payload: data }),
    setSpreadsheetData: (data) => dispatch({ type: 'SET_SPREADSHEET_DATA', payload: data }),
    setQuestions: (questions) => dispatch({ type: 'SET_QUESTIONS', payload: questions }),
    selectQuestion: (index) => dispatch({ type: 'SELECT_QUESTION', payload: index }),
    updateQuestion: (index, updates) => dispatch({ type: 'UPDATE_QUESTION', payload: { index, question: updates } }),
    verifyQuestion: (index) => dispatch({ type: 'VERIFY_QUESTION', payload: index }),
    flagQuestion: (index) => dispatch({ type: 'FLAG_QUESTION', payload: index }),
    setError: (message) => dispatch({ type: 'SET_ERROR', payload: message }),
    setImportedFilename: (filename) => dispatch({ type: 'SET_IMPORTED_FILENAME', payload: filename }),
    reset: () => dispatch({ type: 'RESET' }),
  };

  return (
    <FormContext.Provider value={value}>
      {children}
    </FormContext.Provider>
  );
}

export function useFormContext(): FormContextValue {
  const context = useContext(FormContext);

  if (!context) {
    throw new Error('useFormContext must be used within a FormProvider');
  }

  return context;
}
