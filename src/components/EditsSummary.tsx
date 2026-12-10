import { useState } from 'react';
import { useFormContext } from '../context/FormContext';
import { buildEditsReport, exportEditsReport, getEditStats, getEditsReportFilename } from '../utils/editsReport';
import { uploadToDrive, withTimestamp } from '../utils/driveUploader';

// Filled bar on a lighter track of the same hue
function Meter({ label, value, total, fill, track }: {
  label: string;
  value: number;
  total: number;
  fill: string;
  track: string;
}) {
  const percentage = total > 0 ? Math.round((value / total) * 100) : 0;

  return (
    <div title={`${label}: ${value} of ${total} (${percentage}%)`}>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-xs text-slate-600">{label}</span>
        <span className="text-xs font-semibold text-slate-700">
          {value} <span className="font-normal text-slate-400">/ {total}</span>
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={value}
        className={`h-2 rounded overflow-hidden ${track}`}
      >
        <div
          className={`h-full rounded transition-all duration-500 ease-out ${fill}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export function EditsSummary() {
  const { state } = useFormContext();
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'success' | 'error'>('idle');

  if (state.questions.length === 0) {
    return null;
  }

  const stats = getEditStats(state.questions);

  const handleSaveLocal = () => {
    exportEditsReport(state.questions, state.importedFilename);
  };

  const handleSaveToDrive = async () => {
    setIsUploading(true);
    setUploadStatus('idle');

    try {
      const report = buildEditsReport(state.questions, state.importedFilename);
      await uploadToDrive(withTimestamp(getEditsReportFilename(state.importedFilename)), JSON.stringify(report, null, 2));
      setUploadStatus('success');
    } catch (error) {
      console.error('Upload error:', error);
      setUploadStatus('error');
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadStatus('idle'), 3000);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
      <h2 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">
        Edits
      </h2>

      <div className="space-y-3 mb-3">
        <Meter
          label="Explanations edited"
          value={stats.explanationsEdited}
          total={stats.explanationsTotal}
          fill="bg-amber-500"
          track="bg-amber-100"
        />
        <Meter
          label="Answers changed"
          value={stats.answersChanged}
          total={stats.answersTotal}
          fill="bg-indigo-500"
          track="bg-indigo-100"
        />
      </div>

      <p className="text-xs text-slate-500 mb-3">
        Edits in {stats.questionsWithEdits} of {state.questions.length} questions
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={handleSaveLocal}
          className="px-2 py-1.5 bg-slate-700 text-white rounded-md text-xs font-medium hover:bg-slate-800 transition-colors"
          title={`Save ${getEditsReportFilename(state.importedFilename)}`}
        >
          Save Report
        </button>
        <button
          onClick={handleSaveToDrive}
          disabled={isUploading}
          className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors ${
            uploadStatus === 'success'
              ? 'bg-green-500 text-white'
              : uploadStatus === 'error'
              ? 'bg-red-500 text-white'
              : 'bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed'
          }`}
          title="Save the report to Google Drive (filename ends with the upload date and time)"
        >
          {isUploading
            ? 'Uploading...'
            : uploadStatus === 'success'
            ? '✓ Saved'
            : uploadStatus === 'error'
            ? '✗ Failed'
            : 'Report to Drive'}
        </button>
      </div>
    </div>
  );
}
