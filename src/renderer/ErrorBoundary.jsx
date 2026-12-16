import { useState, useEffect } from 'react';

export default function ErrorBoundary({ children }) {
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (hasError) {
      if (window.electron) {
        window.electron.mainWindow.webContents.openDevTools();
      }
    }
  }, [hasError]);

  if (hasError) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'red' }}>
        <h2>Đã xảy ra lỗi</h2>
        <p>{errorMessage}</p>
        <button
          onClick={() => {
            setHasError(false);
            setErrorMessage('');
          }}
          className="mt-4 bg-blue-500 text-white px-4 py-2 rounded"
        >
          Tải lại
        </button>
      </div>
    );
  }

  return <>{children}</>;
}