import { useCallback, useEffect, useRef, useState } from 'react';
import useChat, { GENERAL_ROOM, supportRoom } from '../hooks/useChat';
import { useRealtime, useSocketEvent } from '../realtime/context';

const STATUS_LABELS = {
  connecting: 'подключение…',
  connected: 'онлайн',
  reconnecting: 'переподключение…',
  offline: 'офлайн'
};

const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const formatTime = value => timeFormat.format(new Date(value));

const shortText = (text, max = 40) => (text.length > max ? `${text.slice(0, max)}…` : text);

function useSupportDialogs(enabled) {
  const { socket, status } = useRealtime();
  const [dialogs, setDialogs] = useState([]);

  const refresh = useCallback(() => {
    if (!enabled || !socket.connected) return;
    socket.timeout(5000).emit('support:dialogs', {}, (err, response) => {
      if (!err && response.dialogs) setDialogs(response.dialogs);
    });
  }, [enabled, socket]);

  useEffect(() => {
    if (status === 'connected') refresh();
  }, [status, refresh]);

  useSocketEvent('support:activity', refresh);
  useSocketEvent('presence:joined', refresh);
  useSocketEvent('presence:left', refresh);
  useSocketEvent('chat:message', message => {
    if (message.room.startsWith('support:')) refresh();
  });

  return dialogs;
}

export default function SupportChat({ notify }) {
  const { status, online, user } = useRealtime();
  const isAdmin = user.role === 'admin';
  const { room, setRoom, messages, isJoined, persisted, joinError, typingUsers, send, notifyTyping } = useChat();
  const dialogs = useSupportDialogs(isAdmin);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const listRef = useRef(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, typingUsers.length]);

  useSocketEvent('support:activity', message => {
    notify('info', `Сообщение в поддержку от ${message.author.email}: «${shortText(message.text)}»`);
  });

  useSocketEvent('support:reply', message => {
    notify('info', `Ответ поддержки: «${shortText(message.text)}»`);
  });

  const handleSubmit = async e => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    setError(null);
    const response = await send(value);
    if (response.error) {
      setText(value);
      setError(response.error);
    }
  };

  const handleChange = e => {
    setText(e.target.value);
    setError(null);
    notifyTyping();
  };

  const roomOptions = isAdmin
    ? [
      { value: GENERAL_ROOM, label: 'Общий чат' },
      ...dialogs.map(d => ({
        value: d.room,
        label: `${d.online ? '● ' : ''}Поддержка: ${d.email ?? `пользователь #${d.userId}`}`
      }))
    ]
    : [
      { value: supportRoom(user.id), label: 'Поддержка магазина' },
      { value: GENERAL_ROOM, label: 'Общий чат' }
    ];

  if (!roomOptions.some(o => o.value === room)) roomOptions.push({ value: room, label: room });

  const typingText = typingUsers.length === 0
    ? ''
    : typingUsers.length === 1
      ? `${typingUsers[0]} печатает…`
      : `${typingUsers.length} человека печатают…`;

  return (
    <div className="card chat">
      <div className="list-header">
        <h2>Чат</h2>
        <span className={`conn conn-${status}`} aria-live="polite">{STATUS_LABELS[status]}</span>
      </div>

      <select value={room} onChange={e => setRoom(e.target.value)} aria-label="Комната чата">
        {roomOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>

      <ul className="chat-messages" ref={listRef} aria-live="polite">
        {!isJoined && status === 'connected' && <li className="chat-system">Загрузка истории…</li>}
        {isJoined && messages.length === 0 && (
          <li className="chat-system">
            {room === GENERAL_ROOM ? 'Сообщений пока нет' : 'Задайте вопрос о заказе или товаре — администратор ответит здесь'}
          </li>
        )}
        {messages.map(m => (m.system ? (
          <li key={m.id} className="chat-system">{m.text}</li>
        ) : (
          <li key={m.id} className={`chat-message ${m.author.userId === user.id ? 'own' : ''} ${m.pending ? 'pending' : ''}`}>
            <span className="chat-meta">
              {m.author.userId === user.id ? 'Вы' : m.author.email}
              {m.author.role === 'admin' && <span className="badge">админ</span>}
              <span>{formatTime(m.createdAt)}</span>
              {m.author.userId === user.id && <span title={m.pending ? 'Отправляется' : 'Доставлено'}>{m.pending ? '…' : '✓'}</span>}
            </span>
            <span className="chat-text">{m.text}</span>
          </li>
        )))}
      </ul>

      <p className="chat-typing" aria-live="polite">{typingText}</p>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          value={text}
          onChange={handleChange}
          placeholder={status === 'connected' ? 'Сообщение…' : 'Нет соединения'}
          maxLength={1000}
          disabled={status !== 'connected' || !isJoined}
          aria-label="Текст сообщения"
        />
        <button type="submit" className="btn btn-primary" disabled={status !== 'connected' || !isJoined || !text.trim()}>
          Отправить
        </button>
      </form>
      <p className="error" role="alert">{error || joinError}</p>
      {isJoined && !persisted && <p className="muted">MongoDB недоступна: история не сохраняется</p>}

      <details className="online">
        <summary>В сети: {online.length}</summary>
        <ul>
          {online.map(u => (
            <li key={u.id}>
              {u.email}{u.id === user.id ? ' (вы)' : ''}
              {u.role === 'admin' && <span className="badge">админ</span>}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
