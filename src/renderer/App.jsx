import { useState } from 'react';
import FridgeTab from './tabs/FridgeTab';
import SchoolTab from './tabs/SchoolTab';
import StatsTab from './tabs/StatsTab';
import SettingsModal from './components/SettingsModal';
import { Snowflake, ChevronRight, Settings, Check, X } from 'lucide-react';

const TABS = [
  { id: 'fridge', label: 'Tủ lạnh', icon: Snowflake },
  { id: 'school', label: 'Điểm trường', icon: Settings },
  { id: 'stats', label: 'Thống kê', icon: ChevronRight },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('fridge');
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-300 shadow-sm">
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between">
          {/* Logo + Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white">
              <Snowflake className="w-6 h-6" strokeWidth={2} />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Quản lý Tủ lạnh</h1>
          </div>

          {/* Nút cài đặt */}
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-sm font-medium transition-colors"
          >
            <span>Cài đặt</span>
            <Settings className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-6">
        {/* Tabs Navigation */}
        <div className="max-w-[1400px] mx-auto mb-6">
          <div className="flex items-center gap-1 bg-white p-1 border border-slate-300 rounded-lg shadow-sm">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                    activeTab === tab.id
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={1.5} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div className="max-w-[1400px] mx-auto">
          {activeTab === 'fridge' && <FridgeTab />}
          {activeTab === 'school' && <SchoolTab />}
          {activeTab === 'stats' && <StatsTab />}
        </div>
      </main>

      {/* Settings Modal Placeholder */}
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
