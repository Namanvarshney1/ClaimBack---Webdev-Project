import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';

const PRESET_OPTIONS = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today (UTC)' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'previous_month', label: 'Previous Month' },
  { value: 'custom', label: 'Custom Range' },
];

export function DateRangeFilter({
  preset,
  fromDate,
  toDate,
  onPresetChange,
  onFromDateChange,
  onToDateChange,
  onApply,
  onReset,
}) {
  return (
    <div className="bg-surface-card border border-outline rounded-md p-gutter-md">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-end">
        <Select
          id="analytics-date-preset"
          label="Date Range (UTC)"
          value={preset}
          onChange={(e) => onPresetChange(e.target.value)}
          options={PRESET_OPTIONS}
        />

        {preset === 'custom' && (
          <>
            <Input
              id="analytics-from-date"
              label="From Date"
              type="date"
              value={fromDate}
              onChange={(e) => onFromDateChange(e.target.value)}
            />
            <Input
              id="analytics-to-date"
              label="To Date"
              type="date"
              value={toDate}
              onChange={(e) => onToDateChange(e.target.value)}
            />
          </>
        )}

        <div className="flex flex-wrap gap-gutter-xs">
          {preset === 'custom' && (
            <Button variant="primary" size="sm" onClick={onApply}>
              Apply Range
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onReset}>
            Reset
          </Button>
        </div>
      </div>
    </div>
  );
}
