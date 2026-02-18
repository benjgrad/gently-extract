import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from '@/components/layout/Layout';

const LandingPage = lazy(() => import('@/pages/Landing/LandingPage'));
const SchemaList = lazy(() => import('@/pages/Schemas/SchemaList'));
const SchemaDetail = lazy(() => import('@/pages/Schemas/SchemaDetail'));
const DocumentExplorer = lazy(() => import('@/pages/Documents/DocumentExplorer'));
const DocumentDetail = lazy(() => import('@/pages/Documents/DocumentDetail'));
const ReviewQueue = lazy(() => import('@/pages/Review/ReviewQueue'));

function Loading() {
  return <div className="py-12 text-center text-sm text-muted-foreground">Loading...</div>;
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/schemas" element={<SchemaList />} />
          <Route path="/schemas/:id" element={<SchemaDetail />} />
          <Route path="/documents" element={<DocumentExplorer />} />
          <Route path="/documents/:id" element={<DocumentDetail />} />
          <Route path="/review" element={<ReviewQueue />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
