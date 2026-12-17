import { useRef, useState } from 'react';

export function FeedbackLink() {
  return <a className="feedback-link" href="?feedback" target="_blank" rel="noopener noreferrer">
    Invia feedback<span className="visually-hidden"> (bozza in una nuova scheda)</span>
  </a>;
}

export function Feedback() {
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  const preview = useRef(null);

  function review(event) {
    event.preventDefault();
    const { kind, title, message } = event.currentTarget.elements;
    if (!title.value.trim() || !message.value.trim()) {
      setStatus('Scrivi un titolo e un messaggio.');
      (!title.value.trim() ? title : message).focus();
      return;
    }
    setDraft('[Cashflow · ' + kind.value + '] ' + title.value.trim() + '\n\n' + message.value.trim());
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setStatus('Bozza copiata. Nessun invio effettuato.');
    } catch {
      preview.current?.select();
      setStatus('Copia automatica non disponibile. Copia il testo selezionato manualmente.');
    }
  }

  return <main>
    <p>Cashflow Studio</p>
    <h1>Prepara il feedback</h1>
    <p>L’invio è disattivato. Puoi copiare la bozza prima di chiudere questa scheda.
      Evita dati personali e importi reali. La board resta privata.</p>
    <form autoComplete="off" onSubmit={review} onChange={() => { setDraft(''); setStatus(''); }}>
      <label>Tipo<select name="kind"><option>Bug</option><option>Idea</option></select></label>
      <label>Titolo<input name="title" required maxLength={120} /></label>
      <label>Messaggio<textarea name="message" required maxLength={2000} rows={5} /></label>
      <button type="submit">Controlla bozza</button>
    </form>
    {draft && <>
      <label>Anteprima<textarea autoFocus ref={preview} readOnly value={draft} rows={6} /></label>
      <button type="button" onClick={copy}>Conferma e copia</button>
    </>}
    <p role="status">{status}</p>
  </main>;
}
