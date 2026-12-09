import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="card placeholder-card">
      <h2>Страница не найдена</h2>
      <p className="muted">Проверьте адрес или вернитесь в каталог.</p>
      <Link to="/">Перейти в каталог</Link>
    </div>
  );
}
