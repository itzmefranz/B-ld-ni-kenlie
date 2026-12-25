import { Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Manga } from '../api';

interface Props {
  manga: Manga;
}

export default function MangaCard({ manga }: Props) {
  return (
    <Link className="manga-card" to={`/title/${encodeURIComponent(manga.id)}`}>
      <div className="poster">
        {manga.coverUrl ? (
          <img src={manga.coverUrl} alt={`${manga.title} cover`} loading="lazy" />
        ) : (
          <div className="poster-fallback">{manga.title}</div>
        )}
        <span className={`status-pill status-${manga.status}`}>{manga.status}</span>
        <div className="poster-shade" />
      </div>
      <div className="card-info">
        <h3 title={manga.title}>{manga.title}</h3>
        <div className="card-meta">
          {manga.latestChapter ? (
            <span className="latest-badge">
              <Calendar size={12} /> {manga.latestChapter}
            </span>
          ) : (
            manga.genres.slice(0, 2).map((g) => <span key={g}>{g}</span>)
          )}
          {manga.chapterCount > 0 && <span>{manga.chapterCount} ch</span>}
        </div>
      </div>
    </Link>
  );
}
