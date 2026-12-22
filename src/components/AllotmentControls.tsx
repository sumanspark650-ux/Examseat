import React from 'react';
import { Sparkles, ShieldCheck, Shuffle, RefreshCw, Cpu, GitFork, Users, Repeat, ArrowDownNarrowWide } from 'lucide-react';
import { AllotmentSettings, AllotmentStrategy } from '../types';

interface AllotmentControlsProps {
  settings: AllotmentSettings;
  setSettings: React.Dispatch<React.SetStateAction<AllotmentSettings>>;
  onGenerate: (customSettings?: AllotmentSettings) => void;
  isGenerating: boolean;
  canGenerate: boolean;
  totalStudents: number;
  totalCapacity: number;
}

export const AllotmentControls: React.FC<AllotmentControlsProps> = ({
  settings,
  setSettings,
  onGenerate,
  isGenerating,
  canGenerate,
  totalStudents,
  totalCapacity
}) => {
  const handleSelectDeskSideBySideDept = () => {
    const updatedSettings: AllotmentSettings = {
      ...settings,
      strategy: 'desk_side_by_side_dept',
      disallowSameDeptOnSameDesk: true,
      disallowSameDeptAdjacentHorizontal: false,
      disallowSameDeptAdjacentVertical: false,
      disallowSameSubjectAdjacent: false
    };
    setSettings(updatedSettings);
    if (canGenerate) {
      onGenerate(updatedSettings);
    }
  };

  const handleSelectZigzagTwoDeptDeskCol = () => {
    const updatedSettings: AllotmentSettings = {
      ...settings,
      strategy: 'zigzag_two_dept_desk_col',
      disallowSameDeptOnSameDesk: true,
      disallowSameDeptAdjacentHorizontal: true,
      disallowSameDeptAdjacentVertical: true,
      disallowSameSubjectAdjacent: false
    };
    setSettings(updatedSettings);
    if (canGenerate) {
      onGenerate(updatedSettings);
    }
  };

  const handleSelectSameDeptOneByOneCol = () => {
    const updatedSettings: AllotmentSettings = {
      ...settings,
      strategy: 'same_dept_one_by_one_col',
      disallowSameDeptOnSameDesk: true,
      disallowSameDeptAdjacentHorizontal: false,
      disallowSameDeptAdjacentVertical: false,
      disallowSameSubjectAdjacent: false
    };
    setSettings(updatedSettings);
    if (canGenerate) {
      onGenerate(updatedSettings);
    }
  };

  const strategies: Array<{ id: AllotmentStrategy; title: string; desc: string; icon: any }> = [
    {
      id: 'interleaved_departments',
      title: 'Checkerboard Interleaving (Recommended)',
      desc: 'Alternates candidates from distinct departments across rows & columns to eliminate peer cheating.',
      icon: ShieldCheck
    },
    {
      id: 'snake_zigzag',
      title: 'Snake / Zigzag Traversal',
      desc: 'Traverses benches in alternating serpentine order while isolating branch neighbors.',
      icon: GitFork
    },
    {
      id: 'randomized_fair',
      title: 'Randomized Anti-Cheat Order',
      desc: 'Randomizes roll sequence while strictly keeping department spacing boundaries.',
      icon: Shuffle
    },
    {
      id: 'desk_side_by_side_dept',
      title: 'Desk One Side One Dept & Other Side Other Dept (Column)',
      desc: 'Seats one Department / Branch on one side of each desk (Seat A) and another Department / Branch on the other side (Seat B) one by one down each column.',
      icon: Users
    },
    {
      id: 'zigzag_two_dept_desk_col',
      title: 'Zigzag Two Dept in One Desk (Column)',
      desc: 'Zigzags two Department / Branch students in each desk (alternating Seat A & Seat B) one by one down each column.',
      icon: Repeat
    },
    {
      id: 'same_dept_one_by_one_col',
      title: 'One Dept One Side Desk & Other Dept Other Side (Column-Wise)',
      desc: 'One Department student seats on one side of the desk (Seat A) and another Department student seats on the other side (Seat B) one by one column-wise.',
      icon: ArrowDownNarrowWide
    }
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            Seating Arrangement Engine
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
            Select an allocation strategy for {totalStudents} candidates across {totalCapacity} usable seats.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onGenerate()}
          disabled={!canGenerate || isGenerating}
          id="btn-generate-allotment-main"
          className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            !canGenerate
              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
              : isGenerating
              ? 'bg-blue-500 text-white cursor-wait'
              : 'bg-blue-600 hover:bg-blue-700 text-white'
          }`}
        >
          {isGenerating ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Generating Plan...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Generate Seating Plan</span>
            </>
          )}
        </button>
      </div>

      {/* Strategy Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 items-stretch">
        {strategies.map(s => {
          const isSelected = settings.strategy === s.id;
          const Icon = s.icon;
          return (
            <button
              key={s.id}
              type="button"
              id={`strategy-card-${s.id}`}
              onClick={() => {
                if (s.id === 'desk_side_by_side_dept') {
                  handleSelectDeskSideBySideDept();
                } else if (s.id === 'zigzag_two_dept_desk_col') {
                  handleSelectZigzagTwoDeptDeskCol();
                } else if (s.id === 'same_dept_one_by_one_col') {
                  handleSelectSameDeptOneByOneCol();
                } else {
                  const updatedSettings: AllotmentSettings = {
                    ...settings,
                    strategy: s.id,
                    disallowSameDeptAdjacentHorizontal: true,
                    disallowSameDeptOnSameDesk: true,
                    disallowSameSubjectAdjacent: true,
                    disallowSameDeptAdjacentVertical: true
                  };
                  setSettings(updatedSettings);
                  if (canGenerate) {
                    onGenerate(updatedSettings);
                  }
                }
              }}
              className={`p-4 rounded-xl text-left border transition-colors cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'bg-blue-50/70 border-blue-600'
                  : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className={`p-2 rounded-lg ${isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  {isSelected && (
                    <span className="text-[11px] font-semibold text-blue-700">
                      Selected
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900 mb-1 leading-snug">
                  {s.title}
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {s.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Constraints & Rule Toggles */}
      <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer">
          <input
            type="checkbox"
            id="checkbox-rule-same-desk"
            checked={settings.disallowSameDeptOnSameDesk}
            onChange={e => setSettings(prev => ({ ...prev, disallowSameDeptOnSameDesk: e.target.checked }))}
            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
          />
          <div className="text-xs">
            <span className="font-semibold text-slate-800 block">Diff Branch on Same Desk</span>
            <span className="text-[11px] text-slate-500">Bench mates must differ</span>
          </div>
        </label>

        <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer">
          <input
            type="checkbox"
            id="checkbox-rule-same-horizontal"
            checked={settings.disallowSameDeptAdjacentHorizontal}
            onChange={e => setSettings(prev => ({ ...prev, disallowSameDeptAdjacentHorizontal: e.target.checked }))}
            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
          />
          <div className="text-xs">
            <span className="font-semibold text-slate-800 block">Isolate Horizontal Neighbors</span>
            <span className="text-[11px] text-slate-500">No same branch left/right</span>
          </div>
        </label>

        <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer">
          <input
            type="checkbox"
            id="checkbox-rule-same-vertical"
            checked={settings.disallowSameDeptAdjacentVertical}
            onChange={e => setSettings(prev => ({ ...prev, disallowSameDeptAdjacentVertical: e.target.checked }))}
            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
          />
          <div className="text-xs">
            <span className="font-semibold text-slate-800 block">Isolate Front-Back Rows</span>
            <span className="text-[11px] text-slate-500">No same branch behind</span>
          </div>
        </label>

        <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer">
          <input
            type="checkbox"
            id="checkbox-rule-same-subject"
            checked={settings.disallowSameSubjectAdjacent}
            onChange={e => setSettings(prev => ({ ...prev, disallowSameSubjectAdjacent: e.target.checked }))}
            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
          />
          <div className="text-xs">
            <span className="font-semibold text-slate-800 block">Subject Code Isolation</span>
            <span className="text-[11px] text-slate-500">Different question papers</span>
          </div>
        </label>
      </div>

      {/* Exam Details Bar */}
      <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Examination Title</label>
          <input
            type="text"
            id="input-exam-title"
            value={settings.examTitle}
            onChange={e => setSettings(prev => ({ ...prev, examTitle: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. End Semester Examinations May 2026"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Exam Date</label>
          <input
            type="date"
            id="input-exam-date"
            value={settings.examDate}
            onChange={e => setSettings(prev => ({ ...prev, examDate: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Session / Timing</label>
          <input
            type="text"
            id="input-exam-time"
            value={settings.examTime}
            onChange={e => setSettings(prev => ({ ...prev, examTime: e.target.value }))}
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. 09:30 AM - 12:30 PM (Morning)"
          />
        </div>
      </div>
    </div>
  );
};
