import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { BookOpen, Globe } from 'lucide-react';
import { useEffect } from 'react';
import Home from './pages/Home';
import TitlePage from './pages/TitlePage';
import Reader from './pages/Reader';

export default function App() {
  const location = useLocation();
  const isReader = location.pathname.startsWith('/read/');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (isReader) {
    return (
      <Routes>
        <Route path="/read/:id/:chapter" element={<Reader />} />
        <Route path="*" element={<Home />} />
      </Routes>
    );
  }

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="container nav-inner">
          <Link className="logo" to="/">
            <span className="logo-mark">
              <BookOpen size={19} />
            </span>
            <span className="logo-text">Manga<span>Verse</span></span>
          </Link>
          <nav className="nav-links">
            <Link to="/">Discover</Link>
            <Link to="/?sort=latest">Latest</Link>
            <Link to="/?sort=rating">Top Rated</Link>
          </nav>
          <a
            className="nav-source"
            href="https://mangakatana.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Globe size={15} /> Free Manga · MangaKatana
          </a>
        </div>
      </header>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/title/:id" element={<TitlePage />} />
        <Route path="*" element={<Home />} />
      </Routes>

      <footer className="footer container">
        <span>MangaVerse · Browse thousands of titles</span>
        <span>Free English manga via MangaKatana</span>
      </footer>
    </div>
  );
}
