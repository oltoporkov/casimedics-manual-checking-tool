import { useState } from 'react';
import { useFormContext } from '../context/FormContext';
import { exportQuestionsAsArray, questionsToExportFormat } from '../utils/jsonExporter';
import { uploadToDrive, withTimestamp } from '../utils/driveUploader';

export function ExportPanel() {
  const { state } = useFormContext();
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'success' | 'error'>('idle');

  if (state.questions.length === 0) {
    return null;
  }

  const verifiedCount = state.questions.filter(q => q.verified).length;
  const revisionCount = state.questions.filter(q => q.flagged).length;
  const totalCount = state.questions.length;

  // Generate export filename based on imported filename
  const getExportFilename = () => {
    if (state.importedFilename) {
      return `${state.importedFilename}_verified.json`;
    }
    return `verified_questions_${new Date().toISOString().slice(0, 10)}.json`;
  };

  const getExportAllFilename = () => {
    return state.importedFilename
      ? `${state.importedFilename}_all.json`
      : 'questions_export.json';
  };

  const handleExportAll = () => {
    exportQuestionsAsArray(state.questions, getExportAllFilename());
  };

  const handleExportVerified = () => {
    const verifiedQuestions = state.questions.filter(q => q.verified);
    if (verifiedQuestions.length > 0) {
      exportQuestionsAsArray(verifiedQuestions, getExportFilename());
    }
  };

  // Uploads all questions; each question carries its "verified" flag
  const handleExportToDrive = async () => {
    setIsUploading(true);
    setUploadStatus('idle');

    try {
      const exportData = questionsToExportFormat(state.questions);
      await uploadToDrive(withTimestamp(getExportAllFilename()), JSON.stringify(exportData, null, 2));

      setUploadStatus('success');
      setTimeout(() => setUploadStatus('idle'), 3000);
    } catch (error) {
      console.error('Upload error:', error);
      setUploadStatus('error');
      setTimeout(() => setUploadStatus('idle'), 3000);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
      <h2 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">
        Export
      </h2>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-slate-50 rounded-md p-2.5 text-center">
          <p className="text-xl font-bold text-slate-700">{totalCount}</p>
          <p className="text-xs text-slate-500">Total</p>
        </div>
        <div className="bg-emerald-50 rounded-md p-2.5 text-center">
          <p className="text-xl font-bold text-emerald-600">{verifiedCount}</p>
          <p className="text-xs text-emerald-600">Verified</p>
        </div>
        <div className="bg-amber-50 rounded-md p-2.5 text-center">
          <p className="text-xl font-bold text-amber-600">{revisionCount}</p>
          <p className="text-xs text-amber-600">Revision</p>
        </div>
      </div>

      {/* Export filename preview */}
      {state.importedFilename && (
        <div className="mb-3 text-xs text-slate-500">
          Export as: <span className="font-medium text-slate-700">{getExportFilename()}</span>
        </div>
      )}

      {/* Export Buttons */}
      <div className="space-y-2">
        <button
          onClick={handleExportVerified}
          disabled={verifiedCount === 0}
          className="w-full px-3 py-2 bg-emerald-500 text-white rounded-md text-sm font-medium hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Export Verified ({verifiedCount})
        </button>

        <button
          onClick={handleExportAll}
          className="w-full px-3 py-2 bg-slate-700 text-white rounded-md text-sm font-medium hover:bg-slate-800 transition-colors"
        >
          Export All
        </button>

        {/* Google Drive Export */}
        <button
          onClick={handleExportToDrive}
          disabled={isUploading}
          title={`Save all ${totalCount} questions to Google Drive (filename ends with the upload date and time)`}
          className={`w-full px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            uploadStatus === 'success'
              ? 'bg-green-500 text-white'
              : uploadStatus === 'error'
              ? 'bg-red-500 text-white'
              : 'bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed'
          }`}
        >
          {isUploading ? (
            <>
              <span className="animate-spin">⟳</span>
              Uploading...
            </>
          ) : uploadStatus === 'success' ? (
            <>✓ Saved to Google Drive</>
          ) : uploadStatus === 'error' ? (
            <>✗ Upload Failed</>
          ) : (
            <>
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" fill="none"/>
              </svg>
              Save to Google Drive
            </>
          )}
        </button>
      </div>
    </div>
  );
}
