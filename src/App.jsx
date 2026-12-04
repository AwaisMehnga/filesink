import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import MouseTracker from './components/MouseTracker';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import SharePage from './pages/SharePage';

function App() {
  return (
    <BrowserRouter>
      <MouseTracker />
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
    </BrowserRouter>
  );
}

export default App;
