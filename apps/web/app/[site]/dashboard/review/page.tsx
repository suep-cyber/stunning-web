'use client';

import { useEffect, useState, type ElementType } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../../../lib/api';
import { useAuthStore } from '../../../../store/authStore';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle, CheckCircle, XCircle, ChevronRight,
  FileText, User as UserIcon, Calendar, MessageSquare, Eye,
  Loader2, RefreshCw
} from 'lucide-react';
import StatusBadge from '../../../../components/ui/StatusBadge';
import { cn } from '../../../../lib/utils';
import { isEditorial } from '../../../../lib/roles';

interface Article {
  id: string;
  title: string;
  status: string;
  slug?: string;
  category?: { name: string };
  author?: { name: string; role?: string };
  createdAt: string;
  updatedAt: string;
  wordCount?: number;
  readingTimeMin?: number;
  blocks?: unknown[];
}

type ReviewTab = 'review' | 'published' | 'archived';

const EMPTY_STATES: Record<ReviewTab, { icon: ElementType; msg: string }> = {
  review: { icon: AlertCircle, msg: 'Tidak ada artikel dalam antrian review' },
  published: { icon: CheckCircle, msg: 'Belum ada artikel terbit dari daftar ini' },
  archived: { icon: XCircle, msg: 'Belum ada artikel diarsipkan' },
};

export default function ReviewQueuePage() {
  const { site } = useParams() as { site: string };
  const { user } = useAuthStore();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ReviewTab>('review');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/articles', { params: { site, limit: 100 } });
      setArticles(data.data.articles || data.data.items || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [site]);

  const tabArticles = articles.filter((a) => a.status === activeTab);

  const tabs = [
    { key: 'review' as const, label: 'Antrian Review', color: 'text-violet-500' },
    { key: 'published' as const, label: 'Terbit', color: 'text-emerald-500' },
    { key: 'archived' as const, label: 'Arsip', color: 'text-gray-500' },
  ];

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setActionLoading(key);
    try {
      await fn();
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: { message?: string } } } };
      alert(err.response?.data?.error?.message || 'Gagal memproses artikel');
    } finally {
      setActionLoading(null);
    }
  };

  /** Kembalikan ke penulis untuk perbaikan */
  const handleRequestRevision = (articleId: string) =>
    runAction(articleId + 'draft', () =>
      api.patch(`/articles/${articleId}`, { status: 'draft' })
    );

  /** Tolak / simpan sebagai arsip */
  const handleArchive = (articleId: string) =>
    runAction(articleId + 'archived', () =>
      api.patch(`/articles/${articleId}`, { status: 'archived' })
    );

  /** Terbitkan (hanya owner/admin/editor di API) */
  const handlePublish = (articleId: string) =>
    runAction(articleId + 'publish', () => api.post(`/articles/${articleId}/publish`));

  const wordCount = (a: Article) =>
    a.wordCount || (Array.isArray(a.blocks) ? a.blocks.length * 80 : 0);

  if (!user || !isEditorial(user.role)) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center space-y-3">
          <AlertCircle size={40} className="text-red-400 mx-auto" />
          <p className="text-sm font-bold text-gray-400 uppercase tracking-widest">Akses Terbatas</p>
          <p className="text-xs text-gray-300">Halaman ini untuk tim editorial (owner, admin, editor).</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <AlertCircle size={14} className="text-violet-500" />
            <span className="text-[10px] font-black text-violet-500 uppercase tracking-widest">Meja Editor</span>
          </div>
          <h1 className="text-2xl font-black text-brand-black dark:text-white tracking-tight">Antrian Review</h1>
          <p className="text-xs text-gray-400 mt-1">
            Alur: draft → kirim review → editorial terbitkan atau arsip / minta revisi.
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-gray-100 dark:bg-white/5 rounded-lg text-[10px] font-black uppercase tracking-widest text-gray-500 hover:bg-gray-200 dark:hover:bg-white/10 transition-all"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="dash-card p-4">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            {
              label: 'Draft',
              color: 'bg-amber-100 text-amber-700',
              count: articles.filter((a) => a.status === 'draft').length,
            },
            { label: '→', color: 'text-gray-300', count: null },
            {
              label: 'Review',
              color: 'bg-violet-100 text-violet-700',
              count: articles.filter((a) => a.status === 'review').length,
            },
            { label: '→', color: 'text-gray-300', count: null },
            {
              label: 'Terbit',
              color: 'bg-green-100 text-green-700',
              count: articles.filter((a) => a.status === 'published').length,
            },
            { label: '→', color: 'text-gray-300', count: null },
            {
              label: 'Arsip',
              color: 'bg-gray-100 text-gray-700',
              count: articles.filter((a) => a.status === 'archived').length,
            },
          ].map((step, i) =>
            step.label === '→' ? (
              <ChevronRight key={i} size={16} className="text-gray-300 flex-shrink-0" />
            ) : (
              <div
                key={i}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-full flex-shrink-0',
                  step.color
                )}
              >
                <span className="text-[10px] font-black uppercase tracking-widest">{step.label}</span>
                {step.count !== null && (
                  <span className="text-[9px] font-black opacity-70">({step.count})</span>
                )}
              </div>
            )
          )}
        </div>
      </div>

      <div className="border-b border-gray-100 dark:border-white/5">
        <div className="flex gap-6 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const count = articles.filter((a) => a.status === tab.key).length;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'flex items-center gap-2 pb-3 text-xs font-black uppercase tracking-widest border-b-2 transition-all whitespace-nowrap',
                  activeTab === tab.key
                    ? `border-brand-red ${tab.color}`
                    : 'border-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
                )}
              >
                {tab.label}
                {count > 0 && (
                  <span
                    className={cn(
                      'text-[9px] font-black px-1.5 py-0.5 rounded-full',
                      activeTab === tab.key
                        ? 'bg-brand-red text-white'
                        : 'bg-gray-100 dark:bg-white/5 text-gray-400'
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={24} className="animate-spin text-brand-red" />
        </div>
      ) : tabArticles.length === 0 ? (
        <div className="dash-card p-16 flex flex-col items-center gap-4 text-gray-300 dark:text-white/10">
          {(() => {
            const E = EMPTY_STATES[activeTab];
            return <E.icon size={44} strokeWidth={1} />;
          })()}
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400">{EMPTY_STATES[activeTab].msg}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {tabArticles.map((article, i) => (
              <motion.div
                key={article.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ delay: i * 0.05 }}
                className="dash-card p-5"
              >
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <StatusBadge status={article.status} />
                      {article.category?.name && (
                        <span className="text-[9px] font-black uppercase tracking-widest text-brand-red px-2 py-0.5 bg-brand-red/5 rounded">
                          {article.category.name}
                        </span>
                      )}
                      {wordCount(article) > 0 && (
                        <span className="text-[9px] text-gray-400 font-medium">
                          ≈ {wordCount(article).toLocaleString()} kata
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-brand-black dark:text-white leading-snug mb-2">
                      {article.title}
                    </h3>
                    <div className="flex items-center gap-4 text-[10px] text-gray-400 flex-wrap">
                      <span className="flex items-center gap-1">
                        <UserIcon size={11} /> {article.author?.name || 'Redaksi'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar size={11} />
                        {new Date(article.updatedAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 md:flex-col md:items-end">
                    <Link
                      href={`/${site}/dashboard/articles/${article.id}`}
                      className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 dark:bg-white/5 text-[10px] font-black uppercase tracking-widest rounded-lg hover:bg-gray-200 dark:hover:bg-white/10 transition-all text-gray-600 dark:text-gray-300"
                    >
                      <Eye size={12} /> Baca
                    </Link>
                    {activeTab === 'review' && (
                      <>
                        <button
                          onClick={() => handleRequestRevision(article.id)}
                          disabled={!!actionLoading}
                          className="flex items-center gap-1.5 px-3 py-2 bg-orange-50 dark:bg-orange-900/20 text-orange-600 text-[10px] font-black uppercase tracking-widest rounded-lg hover:bg-orange-100 transition-all disabled:opacity-50"
                        >
                          {actionLoading === article.id + 'draft' ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <MessageSquare size={12} />
                          )}
                          Minta revisi
                        </button>
                        <button
                          onClick={() => handleArchive(article.id)}
                          disabled={!!actionLoading}
                          className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 text-[10px] font-black uppercase tracking-widest rounded-lg hover:bg-gray-200 transition-all disabled:opacity-50"
                        >
                          {actionLoading === article.id + 'archived' ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <XCircle size={12} />
                          )}
                          Arsipkan
                        </button>
                        <button
                          onClick={() => handlePublish(article.id)}
                          disabled={!!actionLoading}
                          className="flex items-center gap-1.5 px-3 py-2 bg-brand-red text-white text-[10px] font-black uppercase tracking-widest rounded-lg hover:bg-red-700 transition-all disabled:opacity-50 shadow-sm"
                        >
                          {actionLoading === article.id + 'publish' ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <CheckCircle size={12} />
                          )}
                          Terbitkan
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
