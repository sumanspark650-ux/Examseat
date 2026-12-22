import React from 'react';
import { ShieldCheck, AlertTriangle } from 'lucide-react';
import { AllotmentResult } from '../types';

interface AnalyticsPanelProps {
  result: AllotmentResult;
}

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({ result }) => {
  const { metrics, roomSummaries } = result;

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Allocation Summary
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Branch separation and room capacity overview across {roomSummaries.length} halls.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-semibold">
          {metrics.adjacentClashesCount === 0 ? (
            <>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span className="text-emerald-700">Zero adjacent branch clashes</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span className="text-amber-800 tabular-nums">
                {metrics.adjacentClashesCount} adjacent {metrics.adjacentClashesCount === 1 ? 'clash' : 'clashes'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Single-Row KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        <div className="py-3 lg:py-0 lg:pr-6">
          <div className="text-xs text-slate-500">Total Candidates</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {metrics.totalStudents}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {metrics.totalAllocated} seated · {metrics.unallocatedCount} unseated
          </div>
        </div>

        <div className="py-3 lg:py-0 lg:px-6 pl-4">
          <div className="text-xs text-slate-500">Usable Capacity</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {metrics.totalRoomCapacity}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {roomSummaries.length} examination halls
          </div>
        </div>

        <div className="py-3 lg:py-0 lg:px-6">
          <div className="text-xs text-slate-500">Overall Occupancy</div>
          <div className="text-2xl font-bold text-blue-700 font-mono tabular-nums mt-1">
            {metrics.overallOccupancy}%
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {Math.max(0, metrics.totalRoomCapacity - metrics.totalAllocated)} spare seats
          </div>
        </div>

        <div className="py-3 lg:py-0 lg:pl-6 pl-4">
          <div className="text-xs text-slate-500">Separation Score</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {metrics.fairnessScore}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Adjacent isolation rate
          </div>
        </div>
      </div>

      {/* Room Occupancy Table */}
      {roomSummaries.length > 0 && (
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <h4 className="text-xs font-semibold text-slate-700">Room Distribution</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">Exam Hall</th>
                  <th className="py-2 px-4 font-medium">Departments</th>
                  <th className="py-2 px-4 font-medium text-right">Seats Filled</th>
                  <th className="py-2 pl-4 font-medium text-right w-40">Occupancy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roomSummaries.map((room) => (
                  <tr key={room.roomId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                      {room.roomName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                      {Object.keys(room.departmentCounts).length > 0
                        ? Object.entries(room.departmentCounts)
                            .map(([dept, count]) => `${dept.split(' ')[0]} ${count}`)
                            .join(' · ')
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {room.allocatedCount} / {room.usableSeats}
                    </td>
                    <td className="py-2.5 pl-4">
                      <div className="flex items-center justify-end gap-2.5">
                        <div className="w-20 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full"
                            style={{ width: `${Math.min(100, room.occupancyPercentage)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-slate-700 w-9 text-right">
                          {room.occupancyPercentage}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Clash Warnings */}
      {metrics.clashDetails.length > 0 && (
        <div className="pt-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Adjacent Warnings ({metrics.clashDetails.length})</span>
          </div>
          <div className="max-h-36 overflow-y-auto divide-y divide-amber-100 border border-amber-200 rounded-lg bg-amber-50/50">
            {metrics.clashDetails.map((c, i) => (
              <div
                key={i}
                className="px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-900"
              >
                <span>
                  <strong>{c.roomName}</strong> · {c.seatA} and {c.seatB}
                </span>
                <span className="font-mono text-slate-700 tabular-nums">
                  {c.studentA} / {c.studentB}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
