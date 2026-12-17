import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error.message || 'Đã xảy ra lỗi không xác định.' };
  }

  componentDidCatch(error, errorInfo) {
    // Ghi log lỗi nếu cần, nhưng không can thiệp vào DevTools logic ở đây
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    if (import.meta.env.DEV) {
      // Logic mở DevTools chỉ chạy trong môi trường development
      // Giả định window.api có thể được expose từ preload
      if (window.api && window.api.openDevTools) {
        window.api.openDevTools();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '20px', textAlign: 'center', color: 'red' }}>
          <h2 className="text-xl">Đã xảy ra lỗi</h2>
          <p>{this.state.errorMessage}</p>
          <button
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="mt-4 bg-blue-500 text-white px-4 py-2 rounded"
          >
            Tải lại
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}