import React from 'react';
import { Users, Building2, Grid3X3, Search, Download, GraduationCap, LogOut, Send } from 'lucide-react';
import { AllotmentSettings } from '../types';
import { SmartStudentLogo } from './SmartStudentLogo';

interface HeaderProps {
  activeTab: 'students' | 'rooms' | 'allotment' | 'lookup';
  setActiveTab: (tab: 'students' | 'rooms' | 'allotment' | 'lookup') => void;
  studentsCount: number;
  roomsCount: number;
  totalRoomCapacity: number;
  allocatedCount: number;
  settings: AllotmentSettings;
  setSettings: React.Dispatch<React.SetStateAction<AllotmentSettings>>;
  onOpenExportModal: () => void;
  onLoadSampleData: () => void;
  userEmail?: string | null;
  onSwitchToStudentPortal?: () => void;
  onSignOut?: () => void;
  onPublishAllotment?: () => void;
  isPublishing?: boolean;
  publishedCount?: number | null;
}

interface TabItem {
  id: 'students' | 'rooms' | 'allotment' | 'lookup';
  label: string;
  icon: React.ElementType;
  count?: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  studentsCount,
  roomsCount,
  totalRoomCapacity,
  allocatedCount,
  onOpenExportModal,
  userEmail,
  onSwitchToStudentPortal,
  onSignOut,
  onPublishAllotment,
  isPublishing = false,
  publishedCount = null,
}) => {
  const tabs: TabItem[] = [
    { id: 'students', label: 'Students', icon: Users, count: studentsCount },
    { id: 'rooms', label: 'Exam Rooms', icon: Building2, count: roomsCount },
    { id: 'allotment', label: 'Seating Map', icon: Grid3X3, count: allocatedCount > 0 ? allocatedCount : undefined },
    { id: 'lookup', label: 'Hall Locator', icon: Search },
  ];

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
      {/* Primary Top Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <SmartStudentLogo className="w-9 h-9 shrink-0" />
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-lg font-bold text-slate-900 tracking-tight whitespace-nowrap shrink-0">
              ExamSeat
            </h1>
            <span className="hidden md:inline text-slate-300" aria-hidden="true">/</span>
            <span className="hidden md:inline text-xs font-medium text-slate-500 truncate">
              Admin{userEmail ? ` · ${userEmail}` : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {allocatedCount > 0 && onPublishAllotment && (
            <button
              type="button"
              onClick={onPublishAllotment}
              disabled={isPublishing}
              id="btn-publish-allotment"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-wait rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Publish seating plan to Student Portal"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {isPublishing
                  ? 'Publishing...'
                  : publishedCount !== null
                  ? `Republish (${publishedCount})`
                  : 'Publish Plan'}
              </span>
            </button>
          )}
          {allocatedCount > 0 && (
            <button
              type="button"
              onClick={onOpenExportModal}
              id="btn-export-pdf-excel"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
          )}
          {onSwitchToStudentPortal && (
            <button
              type="button"
              id="btn-preview-student-portal"
              onClick={onSwitchToStudentPortal}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Student View</span>
            </button>
          )}
          {onSignOut && (
            <button
              type="button"
              id="btn-admin-signout"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs Row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-100 flex items-center justify-between gap-4 overflow-x-auto scrollbar-none">
        <nav className="flex items-center gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                id={`nav-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b-2 ${
                  isActive
                    ? 'border-blue-600 text-blue-700 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isActive ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet Unboxed Summary */}
        <div className="hidden lg:flex items-center gap-2.5 text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
          <span>
            Students <strong className="text-slate-800 font-semibold">{studentsCount}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Capacity <strong className="text-slate-800 font-semibold">{totalRoomCapacity}</strong>
          </span>
          {allocatedCount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                Seated <strong className="text-emerald-700 font-semibold">{allocatedCount}</strong>
              </span>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
