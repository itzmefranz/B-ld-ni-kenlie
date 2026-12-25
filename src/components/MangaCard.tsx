import { Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { coverUrl, displayTitle, getCoverFileName, type Manga } from '../api';

interface Props {
  manga: Manga;
}

export default function MangaCard({ manga }: Props) {
  const attrs = manga.attributes;
  const cover = coverUrl(manga.id, getCoverFileName(manga));
  const title = displayTitle(attrs);

  return (
    <Link className="manga-card" to={`/title/${manga.id}`}>
      <div className="poster">
        {cover ? (
          <img src={cover} alt={`${title} cover`} loading="lazy" />
        ) : (
          <div className="poster-fallback">{title}</div>
        )}
        <span className={`status-pill status-${attrs.status || 'unknown'}`}>
          {attrs.status || 'unknown'}
        </span>
        <div className="poster-shade" />
      </div>
      <div className="card-info">
        <h3 title={title}>{title}</h3>
        <div className="card-meta">
          {attrs.year && (
            <span>
              <Calendar size={12} /> {attrs.year}
            </span>
          )}
          {attrs.originalLanguage && <span>{attrs.originalLanguage.toUpperCase()}</span>}
          {attrs.publicationDemographic && <span className="capitalize">{attrs.publicationDemographic}</span>}
        </div>
      </div>
    </Link>
  );
}
