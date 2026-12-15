import { useLayoutEffect, useRef } from 'react';
import { useFormContext } from '../context/FormContext';
import type { Explanation } from '../types';

const TONES = {
  amber: {
    box: 'bg-amber-50 border-amber-200',
    dot: 'bg-amber-500',
    label: 'text-amber-700',
    hover: 'hover:border-amber-300',
  },
  blue: {
    box: 'bg-blue-50 border-blue-200',
    dot: 'bg-blue-500',
    label: 'text-blue-700',
    hover: 'hover:border-blue-300',
  },
};

// Explanation box whose text can be edited in place.
// `oldValue` is the original text, present only once the text has been edited.
function EditableExplanation({ label, tone, value, oldValue, onChange }: {
  label: string;
  tone: keyof typeof TONES;
  value: string;
  oldValue: string | undefined;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const styles = TONES[tone];
  const isEdited = oldValue !== undefined;
  // Empty boxes collapse to a single row; the element tree stays the same so typing keeps focus
  const isEmpty = value.length === 0;

  // Grow the textarea to fit its content, also when the window width changes
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);

  return (
    <div className={`rounded border ${
      isEmpty
        ? 'flex flex-wrap items-center gap-x-2 px-3 py-1.5 bg-white/60 border-dashed border-slate-300'
        : `p-3 ${styles.box}`
    }`}>
      <div className={`flex items-center gap-2 ${isEmpty ? 'shrink-0' : 'mb-1.5'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${isEmpty ? 'bg-slate-300' : styles.dot}`}></span>
        <span className={`text-xs font-medium uppercase tracking-wide ${isEmpty ? 'text-slate-400' : styles.label}`}>
          {label}
        </span>
        {isEdited && (
          <>
            <span className="text-xs bg-white/70 text-slate-600 px-1.5 py-0.5 rounded font-medium">
              Edited
            </span>
            <button
              onClick={() => onChange(oldValue)}
              className="ml-auto text-xs text-blue-600 hover:underline"
            >
              Revert
            </button>
          </>
        )}
      </div>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="No explanation, click to add"
        title="Click to edit"
        className={`${isEmpty ? 'flex-1 min-w-0' : 'block w-[calc(100%+0.75rem)] -mx-1.5'} resize-none overflow-hidden bg-transparent border border-transparent rounded px-1.5 py-0.5 text-slate-700 leading-relaxed focus:border-blue-400 focus:bg-white focus:outline-none transition-colors ${styles.hover}`}
      />
      {isEdited && (
        <p className="w-full mt-1.5 text-xs text-slate-500 line-clamp-2" title={oldValue}>
          Original: <span className="line-through">{oldValue || '(empty)'}</span>
        </p>
      )}
    </div>
  );
}

export function QuestionEditor() {
  const { state, updateQuestion, verifyQuestion, flagQuestion } = useFormContext();

  if (state.selectedQuestionIndex === null || !state.questions[state.selectedQuestionIndex]) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-8">
        <p className="text-slate-400 text-center">
          Select a question from the list to review
        </p>
      </div>
    );
  }

  const index = state.selectedQuestionIndex;
  const question = state.questions[index];

  const handleCorrectOptionChange = (optionNumber: number) => {
    const selectedOption = question.options.find(opt => opt.number === optionNumber);
    const old = question.correct_option_old ?? question.correct_option;
    updateQuestion(index, {
      correct_option: optionNumber,
      correct_option_old: optionNumber === old ? undefined : old,
      full_answer: selectedOption?.text || '',
    });
  };

  const updateExplanation = (optionNumber: number, update: (expl: Explanation) => Explanation) => {
    updateQuestion(index, {
      options: question.options.map(opt =>
        opt.number === optionNumber ? { ...opt, explanation: update(opt.explanation) } : opt
      ),
    });
  };

  // Edits keep the original in an "_old" field, cleared again if the text is reverted.
  // The exported "text" follows the edit when it was taken from the edited field.
  const handleFormExplanationChange = (optionNumber: number, value: string) => {
    updateExplanation(optionNumber, (expl) => {
      const prev = expl.form_explanation ?? '';
      const old = expl.form_explanation_old ?? prev;
      // An exported file fills an empty form explanation's "text" from the first response
      const autoFilled = !prev && expl.text === (expl.sheet_responses?.[0]?.text ?? '');
      return {
        ...expl,
        form_explanation: value,
        form_explanation_old: value === old ? undefined : old,
        text: expl.text === prev || autoFilled ? value : expl.text,
      };
    });
  };

  const handleSheetResponseChange = (optionNumber: number, respIdx: number, value: string) => {
    updateExplanation(optionNumber, (expl) => {
      const responses = expl.sheet_responses ?? [];
      const prev = responses[respIdx].text;
      const old = responses[respIdx].text_old ?? prev;
      return {
        ...expl,
        sheet_responses: responses.map((response, i) =>
          i === respIdx
            ? { ...response, text: value, text_old: value === old ? undefined : old }
            : response
        ),
        text: expl.text === prev && !expl.form_explanation ? value : expl.text,
      };
    });
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="bg-slate-50 px-5 py-4 border-b border-slate-200">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">
              Question {question.id}
            </h2>
            <p className="text-sm text-slate-500">Year: {question.year} | ID: {question.question_id_specific}</p>
          </div>

          <div className="flex items-center gap-2">
          <button
            onClick={() => flagQuestion(index)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              question.flagged
                ? 'bg-amber-500 text-white'
                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
            }`}
          >
            {question.flagged ? '⚠ Needs Revision' : 'Mark as Needs Revision'}
          </button>
          <button
            onClick={() => verifyQuestion(index)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              question.verified
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
            }`}
          >
            {question.verified ? '✓ Verified' : 'Mark as Verified'}
          </button>
          </div>
        </div>
      </div>

      {/* Revision reason (only when the question is marked as needing revision) */}
      {question.flagged && (
        <div className="px-5 py-4 bg-amber-50 border-b border-amber-200">
          <label className="block text-xs font-medium text-amber-700 uppercase tracking-wide mb-1.5">
            Reason for revision (optional)
          </label>
          <textarea
            value={question.revision_reason}
            onChange={(e) => updateQuestion(index, { revision_reason: e.target.value })}
            rows={3}
            placeholder="e.g. Correct option looks wrong; explanation for option 3 is incomplete..."
            className="w-full px-3 py-2 text-sm border border-amber-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>
      )}

      {/* Question Text */}
      <div className="px-5 py-4 bg-blue-50 border-b border-slate-200">
        <p className="text-slate-700 leading-relaxed">{question.full_question}</p>
      </div>

      {/* Options */}
      <div className="p-5 space-y-3">
        <h3 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">Answer Options</h3>

        {question.options.map((option, optIdx) => {
          const isCorrect = question.correct_option === option.number;
          // Every existing option gets a form explanation box, so empty ones can be filled in
          const hasFormExplanation = option.text !== null ||
            (option.explanation.form_explanation && option.explanation.form_explanation.trim().length > 0) ||
            option.explanation.form_explanation_old !== undefined;
          const hasSheetResponses = option.explanation.sheet_responses && option.explanation.sheet_responses.length > 0;

          return (
            <div
              key={optIdx}
              className={`rounded-md overflow-hidden border transition-colors ${
                isCorrect
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              {/* Option Header */}
              <div className="flex items-center gap-3 p-3">
                <input
                  type="radio"
                  name={`correct-option-${question.id}`}
                  checked={isCorrect}
                  onChange={() => handleCorrectOptionChange(option.number)}
                  className="w-4 h-4 text-emerald-500 cursor-pointer accent-emerald-500"
                  title="Set as correct answer"
                />

                <span
                  className={`font-semibold w-7 h-7 flex items-center justify-center rounded text-sm ${
                    isCorrect
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-300 text-slate-600'
                  }`}
                >
                  {option.number}
                </span>

                <span
                  className={`flex-1 ${
                    isCorrect ? 'font-medium text-emerald-800' : 'text-slate-700'
                  }`}
                >
                  {option.text || <span className="italic text-slate-400">(empty)</span>}
                </span>

                {isCorrect && (
                  <span className="text-emerald-700 text-xs bg-emerald-100 px-2 py-0.5 rounded font-medium">
                    Correct
                  </span>
                )}
              </div>

              {/* Explanations - Always visible */}
              {(hasFormExplanation || hasSheetResponses) && (
                <div className="px-3 pb-3 space-y-2">
                  {/* Form Explanation */}
                  {hasFormExplanation && (
                    <EditableExplanation
                      label="From Google Form"
                      tone="amber"
                      value={option.explanation.form_explanation ?? ''}
                      oldValue={option.explanation.form_explanation_old}
                      onChange={(value) => handleFormExplanationChange(option.number, value)}
                    />
                  )}

                  {/* Sheet Responses */}
                  {hasSheetResponses && (
                    <div className="space-y-2">
                      {option.explanation.sheet_responses!.map((response, respIdx) => (
                        <EditableExplanation
                          key={respIdx}
                          label={`Response #${response.user}`}
                          tone="blue"
                          value={response.text}
                          oldValue={response.text_old}
                          onChange={(value) => handleSheetResponseChange(option.number, respIdx, value)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Correct Answer Summary */}
      <div className="px-5 py-3 bg-emerald-50 border-t border-emerald-200">
        <div className="flex items-center gap-2">
          <span className="text-emerald-600">✓</span>
          <span className="text-sm text-emerald-800">
            <strong>Correct:</strong> Option {question.correct_option} – {question.full_answer}
          </span>
          {question.correct_option_old !== undefined && (
            <span className="text-xs text-slate-500">
              (changed from Option {question.correct_option_old})
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
