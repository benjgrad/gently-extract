import { useState, useMemo } from 'react';

interface UsePaginationResult {
  page: number;
  offset: number;
  limit: number;
  totalPages: number;
  setPage: (page: number) => void;
  nextPage: () => void;
  prevPage: () => void;
  setTotal: (total: number) => void;
  resetPage: () => void;
}

export function usePagination(pageSize: number = 20): UsePaginationResult {
  const [page, setPageRaw] = useState(1);
  const [total, setTotal] = useState(0);

  const totalPages = useMemo(() => Math.max(1, Math.ceil(total / pageSize)), [total, pageSize]);

  const setPage = (p: number) => {
    setPageRaw(Math.max(1, Math.min(p, totalPages)));
  };

  const nextPage = () => setPage(page + 1);
  const prevPage = () => setPage(page - 1);
  const resetPage = () => setPageRaw(1);

  const offset = (page - 1) * pageSize;

  return { page, offset, limit: pageSize, totalPages, setPage, nextPage, prevPage, setTotal, resetPage };
}
