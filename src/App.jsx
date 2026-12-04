import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import MouseTracker from './components/MouseTracker';
import Navbar from './components/Navbar';

const HomePage = lazy(() => import('./pages/HomePage'));
const SharePage = lazy(() => import('./pages/SharePage'));

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-xs border-2 border-black bg-white p-6 box-shadow-hard">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="filesink" className="h-9 w-9 border border-black" />
          <div>
            <p className="font-display text-base font-bold uppercase tracking-[0.14em] text-black">
              FILESINK
            </p>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-500">
              PREPARING WORKSPACE
            </p>
          </div>
        </div>
        <div className="mt-5 h-2 w-full overflow-hidden border border-black bg-zinc-100">
          <div className="animate-filesink-bar h-full w-2/5 bg-black" />
        </div>
      </div>
    </div>
  );
}

function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex flex-1 flex-col">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/share" element={<SharePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <MouseTracker />
      <Suspense fallback={<PageFallback />}>
        <AppLayout />
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
