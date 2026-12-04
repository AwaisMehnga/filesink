import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import githubIcon from '../assets/github.svg';

const GITHUB_REPO_URL = 'https://github.com/awaismehnga/filesink';

export default function Navbar() {
  const location = useLocation();
  const isSharePage = location.pathname.startsWith('/share');

  return (
    <header className="sticky top-0 z-50 border-b border-black bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="group flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center border border-black bg-black text-xs font-bold uppercase tracking-[0.2em] text-white transition-colors group-hover:bg-white group-hover:text-black">
            FS
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-zinc-500">
              DIRECT TRANSFER
            </p>
            <p className="font-display truncate text-base font-bold uppercase tracking-[0.14em] text-black">
              FILESINK
            </p>
          </div>
        </Link>

        {!isSharePage && (
          <nav className="hidden items-center gap-6 text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-600 md:flex">
            <a href="#features" className="transition-colors hover:text-black">
              Features
            </a>
            <a href="#sandbox" className="transition-colors hover:text-black">
              3D View
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-black">
              How It Works
            </a>
            <a href="#privacy" className="transition-colors hover:text-black">
              Topology
            </a>
          </nav>
        )}

        <div className="flex items-center gap-2">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Open GitHub repository"
            className="inline-flex h-10 w-10 items-center justify-center border border-black bg-white text-black transition-colors hover:bg-zinc-100"
          >
            <img src={githubIcon} alt="GitHub" className="h-4.5 w-4.5" />
          </a>

          {isSharePage ? (
            <Link
              to="/"
              className="inline-flex h-10 items-center gap-2 border border-black bg-white px-4 text-xs font-bold uppercase tracking-[0.18em] text-black transition-colors hover:bg-black hover:text-white"
            >
              <ArrowLeft size={14} />
              <span>HOME</span>
            </Link>
          ) : (
            <Link
              to="/share"
              className="inline-flex h-10 items-center gap-2 border border-black bg-black px-4 text-xs font-bold uppercase tracking-[0.18em] text-white transition-colors hover:bg-white hover:text-black"
            >
              <span>SHARE</span>
              <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
