import { EmptyState, Spinner } from './common';

/** DataTable sederhana: kolom, data, loading, empty, aksi */
export function DataTable({ columns, data = [], loading, emptyTitle, emptyDesc, rowKey = 'id', actions, onRowClick }) {
  if (loading) return <Spinner />;
  if (!data.length) return <EmptyState title={emptyTitle} desc={emptyDesc} />;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>{columns.map((c) => <th key={c.key} style={c.width ? { width: c.width } : undefined}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row[rowKey] ?? JSON.stringify(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}
                style={onRowClick ? { cursor: 'pointer' } : undefined}>
              {columns.map((c) => {
                const val = c.render ? c.render(row) : row[c.key] ?? '—';
                const title = !c.render && val !== '—' && (typeof val === 'string' || typeof val === 'number') ? String(val) : undefined;
                return <td key={c.key} title={title}>{val}</td>;
              })}
              {actions && <td className="td-actions">{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TableToolbar({ children }) {
  return <div className="table-toolbar">{children}</div>;
}