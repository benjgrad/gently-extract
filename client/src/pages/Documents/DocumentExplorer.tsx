import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfidenceBar } from '@/components/shared/ConfidenceBar';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { useFetch } from '@/hooks/useFetch';
import { usePagination } from '@/hooks/usePagination';
import { useDebounce } from '@/hooks/useDebounce';
import type { DocumentSummary, DocumentType } from '@/types/api';

type SearchMode = 'browse' | 'keyword' | 'semantic';
type SortKey = 'created_at' | 'classification_confidence' | 'word_count';

export default function DocumentExplorer() {
  const navigate = useNavigate();
  const [searchMode, setSearchMode] = useState<SearchMode>('browse');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 300);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [sourceFilter, setSourceFilter] = useState<string>('all');

  const { data: schemas } = useFetch<DocumentType[]>('/api/schemas');
  const { data: statsData } = useFetch<{ counts: Record<string, number>; total: number }>('/api/documents/stats');
  const { data: sourcesData } = useFetch<{ sources: { source: string; count: number }[] }>('/api/documents/sources');
  const pagination = usePagination(50);

  // Document data
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchResults, setSearchResults] = useState<DocumentSummary[] | null>(null);

  // Upload state
  const [uploadText, setUploadText] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUpload, setShowUpload] = useState(false);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        limit: String(pagination.limit),
        offset: String(pagination.offset),
      });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (sourceFilter !== 'all') params.set('source', sourceFilter);
      if (typeFilter !== 'all') params.set('type', typeFilter);

      const res = await fetch(`/api/documents?${params}`);
      const data = await res.json();
      setDocuments(data.documents ?? []);
      setTotal(data.total ?? 0);
      pagination.setTotal(data.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [pagination.limit, pagination.offset, statusFilter, sourceFilter, typeFilter]);

  useEffect(() => {
    if (searchMode === 'browse') {
      fetchDocuments();
      setSearchResults(null);
    }
  }, [fetchDocuments, searchMode]);

  // Search effect
  useEffect(() => {
    if (searchMode === 'browse' || !debouncedQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const doSearch = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(debouncedQuery)}&mode=${searchMode}&limit=50`
        );
        const data = await res.json();
        setSearchResults(data.results ?? []);
        setTotal(data.total ?? 0);
      } finally {
        setLoading(false);
      }
    };
    doSearch();
  }, [debouncedQuery, searchMode]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    try {
      if (uploadFile) {
        const formData = new FormData();
        formData.append('file', uploadFile);
        await fetch('/api/documents/upload', { method: 'POST', body: formData });
      } else if (uploadText.trim()) {
        await fetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: uploadText.trim() }),
        });
      }
      setUploadText('');
      setUploadFile(null);
      setShowUpload(false);
      fetchDocuments();
    } finally {
      setUploading(false);
    }
  };

  // Sort displayed docs
  const displayDocs = searchResults ?? documents;

  const sortedDocs = [...displayDocs].sort((a, b) => {
    const aVal = a[sortKey as keyof typeof a];
    const bVal = b[sortKey as keyof typeof b];
    if (aVal == null && bVal == null) return 0;
    if (aVal == null) return 1;
    if (bVal == null) return -1;
    const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    return sortDir === 'desc' ? -cmp : cmp;
  });

  const getTypeName = (typeId: string | null) => {
    if (!typeId || !schemas) return '—';
    return schemas.find((s) => s.id === typeId)?.name ?? '—';
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const sortIndicator = (key: SortKey) =>
    sortKey === key ? (sortDir === 'desc' ? ' ↓' : ' ↑') : '';

  const docCounts = statsData?.counts;
  const docStatuses = ['pending', 'processing', 'classified', 'extracted', 'failed'] as const;

  return (
    <div>
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Documents</h1>
          <p className="mt-1 text-muted-foreground">
            Search, filter, and explore extracted documents.
          </p>
        </div>
        <Button onClick={() => setShowUpload(!showUpload)}>
          {showUpload ? 'Cancel' : '+ Upload'}
        </Button>
      </div>

      {/* Document status counts */}
      {docCounts && (
        <div className="mt-4 flex items-center gap-3">
          <span className="text-xs font-medium text-muted-foreground">
            {statsData.total} documents:
          </span>
          {docStatuses.map((s) => {
            const count = docCounts[s] ?? 0;
            if (count === 0) return null;
            return (
              <div key={s} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <StatusBadge status={s} />
                <span className="tabular-nums">{count}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload form */}
      {showUpload && (
        <Card className="mt-4">
          <CardContent className="pt-6">
            <form onSubmit={handleUpload} className="space-y-3">
              <div className="flex gap-4">
                <div className="flex-1">
                  <textarea
                    className="w-full rounded-md border border-input p-2 text-sm"
                    rows={3}
                    placeholder="Paste document text..."
                    value={uploadText}
                    onChange={(e) => setUploadText(e.target.value)}
                  />
                </div>
                <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-input px-6">
                  <label className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                    {uploadFile ? uploadFile.name : 'Choose file'}
                    <input
                      type="file"
                      className="hidden"
                      accept=".txt,.pdf,.docx,.png,.jpg,.jpeg"
                      onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              </div>
              <Button type="submit" size="sm" disabled={uploading || (!uploadText.trim() && !uploadFile)}>
                {uploading ? 'Uploading...' : 'Submit'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Search & filters */}
      <div className="mt-6 space-y-3">
        <div className="flex gap-3">
          <Tabs value={searchMode} onValueChange={(v) => setSearchMode(v as SearchMode)} className="w-auto">
            <TabsList>
              <TabsTrigger value="browse">Browse</TabsTrigger>
              <TabsTrigger value="keyword">Keyword</TabsTrigger>
              <TabsTrigger value="semantic">Semantic</TabsTrigger>
            </TabsList>
          </Tabs>

          {searchMode !== 'browse' && (
            <Input
              className="flex-1"
              placeholder={searchMode === 'keyword' ? 'Search by keyword...' : 'Search by meaning...'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
        </div>

        <div className="flex gap-3">
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); pagination.resetPage(); }}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="processing">Processing</SelectItem>
              <SelectItem value="classified">Classified</SelectItem>
              <SelectItem value="extracted">Extracted</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); pagination.resetPage(); }}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Document type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {schemas?.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sourceFilter} onValueChange={(v) => { setSourceFilter(v); pagination.resetPage(); }}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Data source" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {sourcesData?.sources?.map((s) => (
                <SelectItem key={s.source} value={s.source}>
                  {s.source} ({s.count})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Results table */}
      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading...</p>
      ) : sortedDocs.length === 0 ? (
        <EmptyState
          title="No documents found"
          description={searchMode !== 'browse' ? 'Try adjusting your search query.' : 'Upload a document to get started.'}
        />
      ) : (
        <>
          <Table className="mt-4">
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('classification_confidence')}>
                  Confidence{sortIndicator('classification_confidence')}
                </TableHead>
                <TableHead className="cursor-pointer select-none text-right" onClick={() => toggleSort('word_count')}>
                  Words{sortIndicator('word_count')}
                </TableHead>
                <TableHead className="cursor-pointer select-none text-right" onClick={() => toggleSort('created_at')}>
                  Date{sortIndicator('created_at')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedDocs.map((doc) => {
                const docId = 'document_id' in doc ? (doc as { document_id: string }).document_id : doc.id;
                return (
                  <TableRow
                    key={doc.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/documents/${docId}`)}
                  >
                    <TableCell className="max-w-[200px] truncate font-mono text-xs">
                      {doc.source_filename || doc.id.slice(0, 8) + '...'}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={doc.status} />
                    </TableCell>
                    <TableCell className="text-sm">
                      {getTypeName(doc.document_type_id)}
                    </TableCell>
                    <TableCell>
                      <ConfidenceBar value={doc.classification_confidence} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-sm">
                      {doc.word_count?.toLocaleString() ?? '—'}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {searchMode === 'browse' && (
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              onPageChange={pagination.setPage}
              total={total}
            />
          )}
        </>
      )}
    </div>
  );
}
