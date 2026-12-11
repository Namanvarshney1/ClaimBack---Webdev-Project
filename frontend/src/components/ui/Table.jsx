import { EmptyState, LoadingState } from './States';

export function Table({
  columns = [],
  rows = [],
  keyField = 'id',
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'There are no items matching the current criteria.',
  className = '',
}) {
  if (loading) {
    return (
      <div className={`bg-surface-card border border-outline rounded-md p-gutter-lg ${className}`}>
        <LoadingState label="Loading records..." />
      </div>
    );
  }

  if (!rows || rows.length === 0) {
    return (
      <div className={`bg-surface-card border border-outline rounded-md p-gutter-lg ${className}`}>
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  return (
    <div className={`bg-surface-card border border-outline rounded-md overflow-hidden ${className}`}>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-sidebar border-b border-outline">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-muted whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-subtle">
            {rows.map((row, idx) => (
              <tr
                key={row[keyField] ?? idx}
                className="hover:bg-surface-elevated/50 transition-colors duration-state-change"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-gutter-md py-gutter-md font-body text-body-sm text-on-surface ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
