'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../../lib/api';
import { useParams } from 'next/navigation';
import { useAuthStore } from '../../../../store/authStore';
import { Loader2, Shield, User as UserIcon, MoreVertical } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { normalizeRole, roleLabel, isEditorial } from '../../../../lib/roles';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const { user: currentUser } = useAuthStore();
  const { site } = useParams() as { site: string };

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const { data } = await api.get('/users', { params: { site } });
      const payload = data.data;
      const list = Array.isArray(payload) ? payload : payload?.items ?? [];
      setUsers(list);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Gagal mengambil data pengguna');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleRoleChange = async (userId: string, newRole: string) => {
    setUpdatingId(userId);
    try {
      await api.put(`/users/${userId}/role`, { role: newRole });
      // Refresh the list to reflect changes
      await fetchUsers();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Gagal mengubah role');
    } finally {
      setUpdatingId(null);
    }
  };

  const getRoleBadge = (role: string) => {
    const r = normalizeRole(role) ?? 'viewer';
    const label = roleLabel(role);
    const styles: Record<string, string> = {
      owner: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400',
      admin: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-400',
      editor: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-400',
      author: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400',
      viewer: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400',
    };
    const cls = styles[r] ?? styles.viewer;
    return (
      <span
        className={cn(
          'px-2 py-1 text-[9px] font-bold uppercase tracking-wider rounded-sm w-max inline-flex items-center gap-1',
          cls
        )}
      >
        {r === 'owner' && <Shield size={10} />}
        {label}
      </span>
    );
  };

  if (!currentUser || !isEditorial(currentUser.role)) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center space-y-2 p-6">
        <Shield className="text-gray-300" size={36} />
        <p className="text-sm font-bold text-gray-500">Akses ditolak</p>
        <p className="text-xs text-gray-400 max-w-md">Pengaturan tim hanya untuk owner, admin, atau editor.</p>
      </div>
    );
  }

  if (isLoading && users.length === 0) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="animate-spin text-brand-red" size={32} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-serif font-black tracking-tight mb-2">Tim Redaksi & Pengguna</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Kelola peran (role) dari setiap akun yang terdaftar di sistem.</p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 text-brand-red text-sm font-bold rounded-sm">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-white/5 rounded-sm overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-black/20 text-[10px] uppercase font-bold tracking-widest text-gray-500 border-b border-gray-100 dark:border-white/5">
              <tr>
                <th className="px-6 py-4">Nama & Email</th>
                <th className="px-6 py-4">Role Saat Ini</th>
                <th className="px-6 py-4">Bergabung Sejak</th>
                <th className="px-6 py-4 text-right">Aksi (Ubah Role)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/50 dark:hover:bg-white/5 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand-red/10 text-brand-red flex items-center justify-center font-serif font-bold italic shrink-0">
                        {u.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-bold text-brand-black dark:text-white">{u.name}</span>
                        <span className="text-[11px] text-gray-500">{u.email}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {getRoleBadge(u.role)}
                  </td>
                  <td className="px-6 py-4 text-gray-500 dark:text-gray-400 text-xs">
                    {new Date(u.createdAt).toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </td>
                  <td className="px-6 py-4 text-right">
                    {u.id === currentUser?.id ? (
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Akun Anda</span>
                    ) : (
                      <div className="flex justify-end items-center gap-2">
                        {updatingId === u.id && <Loader2 size={14} className="animate-spin text-brand-red" />}
                        <select
                          className="bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 text-xs text-brand-black dark:text-white rounded-sm px-2 py-1.5 focus:outline-none focus:border-brand-red cursor-pointer disabled:opacity-50"
                          value={u.role}
                          disabled={updatingId === u.id}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        >
                          <option value="viewer">Pembaca</option>
                          <option value="author">Jurnalis</option>
                          <option value="editor">Editor</option>
                          <option value="admin">Admin</option>
                          {(normalizeRole(currentUser?.role) === 'owner' ||
                            currentUser?.role === 'superadmin') && (
                            <option value="owner">Pemilik</option>
                          )}
                          <option value="reader">Pembaca (legacy)</option>
                          <option value="journalist">Jurnalis (legacy)</option>
                          <option value="pimred">Pimred (legacy)</option>
                          {currentUser?.role === 'superadmin' && (
                            <option value="superadmin">Superadmin (legacy)</option>
                          )}
                        </select>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {users.length === 0 && !isLoading && (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-gray-500">
                    <UserIcon size={32} className="mx-auto mb-3 opacity-20" />
                    Belum ada data pengguna.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
