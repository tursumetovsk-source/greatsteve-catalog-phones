import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, MessageCircle, Phone, Send, X } from 'lucide-react';
import './WebsiteChat.css';

type Answer = { text: string; link?: string; handoff?: boolean; offers?: { title: string; href: string; installment?: string }[] };
type Turn = { question: string; answer: Answer };

const prompts = [
  'Сколько стоит замена аккумулятора?',
  'Какие телефоны есть в наличии?',
  'Где вы находитесь?',
  'Как работает трейд-ин?',
];

export default function WebsiteChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const receipt = useRef<{ fields: string; id: string } | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [callback, setCallback] = useState(false);
  const [phone, setPhone] = useState('');
  const [callbackQuestion, setCallbackQuestion] = useState('');
  const [callbackSent, setCallbackSent] = useState(false);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      dialog.current.querySelector('button')?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (log.current && open) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns, pending]);

  async function ask(text: string) {
    const entry = text.trim();
    if (!entry || pending) return;
    setPending(true);
    setError('');
    setQuestion(entry);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions: [...turns.slice(-3).map(turn => turn.question), entry], path: location.pathname }),
        signal: AbortSignal.timeout(22000),
      });
      const result = await response.json();
      if (!response.ok || typeof result.text !== 'string') throw new Error(result.error);
      setTurns(current => [...current, { question: entry, answer: result }]);
      setQuestion('');
    } catch (failure) {
      const rejected = failure instanceof Error && failure.message === 'Слишком много сообщений. Попробуйте через минуту.';
      setError(rejected ? failure.message : 'Чат временно недоступен. Попробуйте снова или оставьте вопрос менеджеру.');
    } finally {
      setPending(false);
    }
  }

  function openCallback() {
    setError('');
    setCallbackQuestion([...turns.slice(-3).map(turn => turn.question), question].filter(Boolean).join('\n'));
    setCallbackSent(false);
    setCallback(true);
  }

  async function sendCallback(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const digits = phone.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7');
    if (!/^7\d{10}$/.test(digits)) {
      setError('Укажите номер в формате +7 (___) ___ __ __.');
      return;
    }
    const text = callbackQuestion.trim();
    if (!text) { setError('Напишите, что уточнить у менеджера.'); return; }
    const fields = { phone: '+' + digits, question: text };
    const token = JSON.stringify(fields);
    if (receipt.current?.fields !== token) receipt.current = { fields: token, id: crypto.randomUUID() };
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: receipt.current.id, ...fields }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok || !(await response.json()).ok) throw new Error('Not saved');
      setCallbackSent(true);
    } catch {
      setError('Заявку не удалось сохранить. Попробуйте снова.');
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog className="website-chat" ref={dialog} aria-labelledby="website-chat-title" onClose={onClose}>
      <div className="website-chat-surface">
        <header className="website-chat-header">
          <span className="website-chat-mark"><MessageCircle aria-hidden="true" size={21} /></span>
          <div>
            <h2 id="website-chat-title">Чат GreatSteve</h2>
            <p>ИИ-консультант</p>
          </div>
          <button className="website-chat-icon" type="button" aria-label="Закрыть чат" onClick={() => dialog.current?.close()}><X aria-hidden="true" size={21} /></button>
        </header>
        {callback ? (
          callbackSent ? (
            <div className="website-chat-callback" role="status">
              <strong>Заявка принята</strong>
              <p>Менеджер свяжется с вами по указанному номеру.</p>
              <button type="button" className="website-chat-text" onClick={() => setCallback(false)}>Вернуться в чат</button>
            </div>
          ) : (
            <form className="website-chat-callback" onSubmit={sendCallback}>
              <label>Ваш номер
                <input type="tel" placeholder="+7 (___) ___ __ __" value={phone} onChange={event => setPhone(event.target.value)} autoComplete="tel" required />
              </label>
              <label>Вопрос менеджеру
                <textarea rows={3} maxLength={1900} value={callbackQuestion} onChange={event => setCallbackQuestion(event.target.value)} required />
              </label>
              <p>Передадим номер и вопрос сотруднику GreatSteve для обратной связи.</p>
              {error && <p className="website-chat-error" role="alert">{error}</p>}
              <div className="website-chat-actions">
                <button className="website-chat-text" type="button" onClick={() => { setCallback(false); setError(''); }} disabled={pending}>Назад</button>
                <button className="website-chat-primary" type="submit" disabled={pending}>{pending ? 'Отправляем…' : 'Отправить'}</button>
              </div>
            </form>
          )
        ) : (
          <>
            <div className="website-chat-log" ref={log} role="log" aria-label="Сообщения">
              <p className="website-chat-answer">Здравствуйте! Подскажу цену ремонта или найду телефон в наличии. Напишите модель и что хотите узнать.</p>
              {!turns.length && !pending && (
                <div className="website-chat-prompts">
                  {prompts.map(prompt => <button type="button" key={prompt} onClick={() => void ask(prompt)}>{prompt}</button>)}
                </div>
              )}
              {turns.map(({ question: sent, answer }, index) => (
                <div className="website-chat-turn" key={index}>
                  <p className="website-chat-question">{sent}</p>
                  <div className="website-chat-answer">
                    <p>{answer.text}</p>
                    {answer.link && <a href={answer.link}>Подробнее <ArrowUpRight size={14} aria-hidden="true" /></a>}
                    {answer.offers?.length ? (
                      <ul className="website-chat-offers" aria-label="Объявления из Telegram">
                        {answer.offers.map(offer => (
                          <li key={offer.href}>
                            <a href={offer.href} target="_blank" rel="noopener noreferrer">
                              <span>
                                {offer.title}
                                {offer.installment && <span className="website-chat-installment">{offer.installment}</span>}
                              </span>
                              <ArrowUpRight size={15} aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {answer.handoff && index === turns.length - 1 && (
                      <button type="button" className="website-chat-text" onClick={openCallback}>Оставить вопрос менеджеру</button>
                    )}
                  </div>
                </div>
              ))}
              {pending && <p className="website-chat-answer" role="status">Уточняю…</p>}
            </div>
            <footer className="website-chat-footer">
              {error && <p className="website-chat-error" role="alert">{error}</p>}
              <form className="website-chat-compose" onSubmit={event => { event.preventDefault(); void ask(question); }}>
                <textarea rows={1} aria-label="Вопрос в чат" placeholder="Напишите вопрос" maxLength={450}
                  value={question} onChange={event => setQuestion(event.target.value)} disabled={pending}
                  onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void ask(question); } }} />
                <button className="website-chat-primary" type="submit" aria-label="Отправить вопрос" disabled={pending || !question.trim()}><Send aria-hidden="true" size={19} /></button>
              </form>
              <button type="button" className="website-chat-text website-chat-manager" onClick={openCallback} disabled={pending}><Phone size={15} aria-hidden="true" /> Задать вопрос менеджеру</button>
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}
