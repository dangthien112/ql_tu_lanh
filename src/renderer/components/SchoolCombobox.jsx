import { useState, useRef, useEffect } from 'react';
import { Search, Check, X } from 'lucide-react';

/**
 * SchoolCombobox - Ô nhập tìm kiếm điểm trường với gợi ý và tạo mới nhanh
 * Props: value (selected school id), onChange, options (list of schools), loading, onCreateNew
 */
export default function SchoolCombobox({
  value,
  onChange,
  options = [],
  loading = false,
  onCreateNew,
  placeholder = 'Chọn điểm trường...',
}) {
  const [inputValue, setInputValue] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [filtered, setFiltered] = useState([]);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);

  // Convert school.name to searchable format (remove accents for Vietnamese search)
  const normalize = (str) => {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  };

  useEffect(() => {
    // Set input display value from selected option
    const selected = options.find((o) => String(o.id) === String(value));
    if (selected) setInputValue(selected.name);
  }, [value, options]);

  useEffect(() => {
    // Filter options when input changes
    if (!String(inputValue || '').trim()) {
      setFiltered([]);
      return;
    }
    const keyword = normalize(inputValue);
    const matches = (options || []).filter((o) => normalize(o?.name).includes(keyword)).filter(Boolean);
    setFiltered(matches.slice(0, 10)); // Limit to 10 options
  }, [inputValue, options]);

  useEffect(() => {
    // Click outside to close dropdown
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (school) => {
    if (school.id === value) return;
    onChange(school.id);
    setInputValue(school.name);
    setShowDropdown(false);
  };

  const handleCreateNew = () => {
    if (!onCreateNew || !String(inputValue || '').trim()) return;
    const newSchool = onCreateNew(String(inputValue || '').trim());
    newSchool.then((result) => {
      if (result?.ok) {
        const name = String(inputValue || '').trim();
        setInputValue(name);
        onChange(result.id);
        setShowDropdown(false);
      }
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setShowDropdown(false);
    }
  };

  const selectedSchool = options.find((o) => String(o.id) === String(value));

  // Check if input value doesn't match any existing school
  const inputMatchesExisting = filtered.length > 0;
  const showCreateOption = String(inputValue || '').trim() && !inputMatchesExisting && !loading && onCreateNew;

  return (
    <div ref={dropdownRef} className="relative" style={{ zIndex: 999 }}>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          placeholder={placeholder}
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => setShowDropdown(true)}
          onKeyDown={handleKeyDown}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 pr-10"
          disabled={loading}
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-slate-300 border-t-blue-500 rounded-full animate-spin" />
        )}
        {!loading && selectedSchool && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-green-600">
            <Check className="w-4 h-4" />
          </div>
        )}
      </div>

      {showDropdown && (
        <div className="absolute z-10 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto mt-1">
          {showCreateOption && (
            <div className="p-2 border-b border-slate-100 bg-yellow-50 rounded-t-lg">
              <button
                onClick={handleCreateNew}
                className="w-full text-left px-3 py-2 text-sm text-yellow-800 hover:bg-yellow-100 rounded"
              >
                + Tạo điểm trường mới: "{inputValue}"
              </button>
            </div>
          )}

          {filtered.length > 0 ? (
            <ul className="max-h-48 overflow-y-auto">
              {filtered.map((school) => (
                <li
                  key={school.id}
                  onClick={() => handleSelect(school)}
                  className={`px-3 py-2 cursor-pointer hover:bg-slate-100 ${
                    String(school.id) === String(value) ? 'bg-blue-50 font-medium' : ''
                  }`}
                >
                  {school.name}
                </li>
              ))}
            </ul>
          ) : inputValue.trim() ? (
            <div className="p-3 text-center text-slate-500 text-sm">
              Không tìm thấy điểm trường phù hợp
            </div>
          ) : null}

          {!filtered.length && !inputValue.trim() && (
            <div className="p-3 text-center text-slate-500 text-sm">
              Nhập tên để tìm kiếm
            </div>
          )}
        </div>
      )}
    </div>
  );
}