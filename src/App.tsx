import { FormProvider, useFormContext } from './context/FormContext';
import { DataImport } from './components/DataImport';
import { QuestionList } from './components/QuestionList';
import { QuestionEditor } from './components/QuestionEditor';
import { ExportPanel } from './components/ExportPanel';
import { EditsSummary } from './components/EditsSummary';

function ProgressBar() {
  const { state } = useFormContext();

  if (state.questions.length === 0) return null;

  const total = state.questions.length;
  const verified = state.questions.filter(q => q.verified).length;
  // "Needs revision" also counts as checked: the reviewer has looked at the question
  const needsRevision = state.questions.filter(q => q.flagged && !q.verified).length;
  const done = verified + needsRevision;
  const percentage = Math.round((done / total) * 100);
  const verifiedWidth = (verified / total) * 100;
  const revisionWidth = (needsRevision / total) * 100;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-slate-600">Progress</span>
        <span className="text-sm font-semibold text-slate-700">{done} / {total}</span>
      </div>
      <div className="h-2 bg-slate-100 rounded overflow-hidden flex">
        <div
          className="h-full bg-emerald-500 transition-all duration-500 ease-out"
          style={{ width: `${verifiedWidth}%` }}
        />
        <div
          className="h-full bg-amber-400 transition-all duration-500 ease-out"
          style={{ width: `${revisionWidth}%` }}
        />
      </div>
      <div className="flex justify-between mt-1.5">
        <span className="text-xs text-slate-500">
          {percentage}% checked
          <span className="text-emerald-600"> · {verified} verified</span>
          <span className="text-amber-600"> · {needsRevision} need revision</span>
        </span>
        {done === total && total > 0 && (
          <span className="text-xs text-emerald-600 font-medium">
            All checked
          </span>
        )}
      </div>
    </div>
  );
}

function AppContent() {
  const { state, reset } = useFormContext();

  const hasQuestions = state.questions.length > 0;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-slate-800 flex items-center justify-center text-white font-bold text-sm">
              Q
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-800">
                Question Verification
              </h1>
            </div>
          </div>

          {hasQuestions && (
            <button
              onClick={reset}
              className="px-3 py-1.5 text-sm text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
            >
              ← Start Over
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-4">
        {!hasQuestions ? (
          <div className="max-w-xl mx-auto">
            <DataImport />
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-6">
            {/* Left Sidebar */}
            <div className="col-span-3 space-y-4">
              <ProgressBar />
              <QuestionList />
              <EditsSummary />
              <ExportPanel />
            </div>

            {/* Main Content */}
            <div className="col-span-9">
              <QuestionEditor />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function App() {
  return (
    <FormProvider>
      <AppContent />
    </FormProvider>
  );
}

export default App;
