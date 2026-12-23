import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BudgetCategory, TripItinerary } from '../types/travel.ts';

const CATEGORY_COLORS: Record<BudgetCategory, string> = {
  accommodation: '#2563EB',
  food: '#14B8A6',
  transport: '#F59E0B',
  activities: '#0EA5E9',
  misc: '#64748B',
};

function formatCurrency(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

export function BudgetPanel({ itinerary }: { itinerary: TripItinerary }) {
  const breakdown = itinerary.budgetBreakdown ?? [];
  const totalEstimated = itinerary.estimatedTotalUsd || 0;
  const targetBudget = itinerary.budgetUsd || totalEstimated;
  const delta = targetBudget - totalEstimated;
  const perTraveler = itinerary.travelers > 0 ? totalEstimated / itinerary.travelers : totalEstimated;
  const avgDailyTarget =
    itinerary.durationDays > 0 ? Math.round(targetBudget / itinerary.durationDays) : targetBudget;

  const dailyData = itinerary.days.map((day) => ({
    name: `Day ${day.dayNumber}`,
    cost: Math.round(day.estimatedDayCostUsd),
  }));

  return (
    <div className="space-y-6 py-4">
      {/* Numeric Summary Row */}
      <div className="grid grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Estimated Total</p>
          <p className="mt-0.5 text-2xl font-display font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {formatCurrency(totalEstimated)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Target Budget</p>
          <p className="mt-0.5 text-2xl font-display font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {formatCurrency(targetBudget)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Per Traveler</p>
          <p className="mt-0.5 text-base font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums">
            {formatCurrency(perTraveler)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {delta >= 0 ? 'Remaining Buffer' : 'Over Target'}
          </p>
          <p
            className={`mt-0.5 text-base font-semibold font-mono tabular-nums ${
              delta >= 0 ? 'text-[#0D9488]' : 'text-[#DC2626]'
            }`}
          >
            {delta >= 0 ? `+${formatCurrency(delta)}` : formatCurrency(delta)}
          </p>
        </div>
      </div>

      {/* Category Donut Chart */}
      <div>
        <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white mb-3">
          Cost by Category
        </h3>
        <div className="h-[210px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={breakdown}
                dataKey="amountUsd"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={82}
                paddingAngle={2}
                stroke="none"
              >
                {breakdown.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={CATEGORY_COLORS[entry.category] ?? '#64748B'}
                  />
                ))}
              </Pie>
              <Tooltip
                formatter={(val) => [formatCurrency(Number(val)), 'Estimated']}
                contentStyle={{
                  backgroundColor: '#0F172A',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#F8FAFC',
                  fontSize: '12px',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800/80">
          {breakdown.map((item) => (
            <div key={item.category} className="flex items-center justify-between py-2 text-sm">
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: CATEGORY_COLORS[item.category] ?? '#64748B' }}
                />
                <span>{item.label}</span>
              </div>
              <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  {Math.round(item.percentage)}%
                </span>
                <span className="font-semibold text-slate-900 dark:text-white w-16 text-right">
                  {formatCurrency(item.amountUsd)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Daily Spend Bar Chart */}
      {dailyData.length > 0 && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white mb-1">
            Daily Spend Estimate
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Dashed line shows daily target average ({formatCurrency(avgDailyTarget)}/day)
          </p>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94A3B8" opacity={0.25} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(val) => [formatCurrency(Number(val)), 'Day Total']}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine y={avgDailyTarget} stroke="#F59E0B" strokeDasharray="4 4" />
                <Bar dataKey="cost" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
