import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from './AuthContext';

const PermContext = createContext(null);

const ACTION_FIELD = {
  view: 'can_view',
  add: 'can_add',
  edit: 'can_edit',
  delete: 'can_delete',
  print: 'can_print',
};

/** Menyediakan hak akses per menu untuk role user login (default: semua diizinkan). */
export function PermProvider({ children }) {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);

  const refresh = useCallback(() => {
    if (!user) { setRows([]); return; }
    api.get('/api/access/my')
      .then((r) => setRows(Array.isArray(r?.data) ? r.data : []))
      .catch(() => setRows([]));
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const perm = useCallback((menuKey, action = 'view') => {
    const row = rows.find((r) => r.menu_key === menuKey);
    if (!row) return true; // belum dikonfigurasi → izinkan
    const field = ACTION_FIELD[action] || 'can_view';
    return row[field] !== false;
  }, [rows]);

  return <PermContext.Provider value={{ rows, perm, refresh }}>{children}</PermContext.Provider>;
}

export function usePerm() {
  return useContext(PermContext) || { rows: [], perm: () => true, refresh: () => {} };
}
