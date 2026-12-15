import { useFormContext } from '../context/FormContext';

export function QuestionList() {
  const { state, selectQuestion } = useFormContext();

  if (state.questions.length === 0) {
    return null;
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
      <h2 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">
        Questions
      </h2>

      <div className="space-y-1.5 max-h-[400px] overflow-y-auto">
        {state.questions.map((question, index) => {
          const isSelected = state.selectedQuestionIndex === index;
          const hasExplanations = question.options.some(
            o => (o.explanation.form_explanation && o.explanation.form_explanation.trim()) ||
                 (o.explanation.sheet_responses && o.explanation.sheet_responses.length > 0)
          );

          return (
            <button
              key={index}
              onClick={() => selectQuestion(index)}
              className={`w-full text-left p-2.5 rounded-md transition-colors ${
                isSelected
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-semibold ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                    Q{index + 1}
                  </span>
                  <span className={`text-xs ${isSelected ? 'text-slate-400' : 'text-slate-400'}`}>
                    ID: {question.id}
                  </span>
                </div>

                {question.flagged ? (
                  <span
                    title={question.revision_reason || 'Needs revision'}
                    className={`w-4 h-4 rounded flex items-center justify-center text-xs ${
                      isSelected ? 'bg-amber-400 text-white' : 'bg-amber-100 text-amber-600'
                    }`}>
                    !
                  </span>
                ) : question.verified ? (
                  <span className={`w-4 h-4 rounded flex items-center justify-center text-xs ${
                    isSelected ? 'bg-emerald-400 text-white' : 'bg-emerald-100 text-emerald-600'
                  }`}>
                    ✓
                  </span>
                ) : (
                  <span className={`w-4 h-4 rounded flex items-center justify-center text-xs ${
                    isSelected ? 'bg-slate-600 text-slate-400' : 'bg-slate-200 text-slate-400'
                  }`}>
                    ○
                  </span>
                )}
              </div>

              <p className={`text-xs line-clamp-2 leading-relaxed ${
                isSelected ? 'text-slate-300' : 'text-slate-600'
              }`}>
                {question.full_question.substring(0, 80)}
                {question.full_question.length > 80 ? '...' : ''}
              </p>

              <div className="flex items-center gap-2 mt-1.5">
                <span className={`text-xs ${isSelected ? 'text-slate-400' : 'text-slate-400'}`}>
                  {question.year}
                </span>
                {hasExplanations && (
                  <span className={`text-xs px-1.5 py-0.5 rounded ${
                    isSelected ? 'bg-slate-700 text-slate-300' : 'bg-blue-50 text-blue-600'
                  }`}>
                    has explanations
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
