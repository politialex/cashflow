import { useRef, useState } from 'react';

import { TapButton } from './press.jsx';

export function FeedbackLink() {
  return <TapButton type="button" className="icon-button feedback-link"
    aria-label="Invia feedback" title="Invia feedback"
    onClick={event => {
      event.currentTarget.focus({ preventScroll: true });
      window.open('?feedback', '_blank', 'noopener,noreferrer');
    }}>
    <span className="cf-icon cf-icon-message-circle" aria-hidden="true" />
  </TapButton>;
}

export function Feedback() {
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  const preview = useRef(null);
  const sending = useRef(false);
  const [phase, setPhase] = useState('edit');
  const endpoint = document.querySelector('meta[name="feedback-endpoint"]')?.content;
  const active = endpoint?.startsWith('https://');

  async function send() {
    if (sending.current || !active || !draft) return;
    sending.current = true;
    setPhase('sending');
    setStatus('Invio in corso…');
    try {
      const response = await fetch(endpoint, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': draft.id },
        body: JSON.stringify(draft.data),
      });
      if (response.status === 429) throw new RangeError();
      if (![200, 201].includes(response.status) || (await response.json()).confirmed !== true) throw new Error();
      setStatus('Feedback ricevuto nel Triage di Cashflow Studio.');
      setPhase('sent');
    } catch (error) {
      sending.current = false;
      setPhase('edit');
      setStatus(error instanceof RangeError ? 'Limite raggiunto o bozza duplicata. Riprova più tardi.'
        : 'Invio non confermato. La bozza è qui. Riprova senza modificarla per verificare l’esito.');
    }
  }

  function review(event) {
    event.preventDefault();
    const { kind, title, message } = event.currentTarget.elements;
    if (!title.value.trim() || !message.value.trim()) {
      setStatus('Scrivi un titolo e un messaggio.');
      (!title.value.trim() ? title : message).focus();
      return;
    }
    if (!draft) setDraft({
      id: crypto.randomUUID(),
      data: { kind: kind.value, title: title.value.trim(), message: message.value.trim() },
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(preview.current.value);
      setStatus('Bozza copiata. Nessun invio effettuato.');
    } catch {
      preview.current?.select();
      setStatus('Copia automatica non disponibile. Copia il testo selezionato manualmente.');
    }
  }

  return <main>
    <p>Cashflow Studio</p>
    <h1>Prepara il feedback</h1>
    <p>{active ? 'Confermando invii solo tipo, titolo e messaggio al Triage di Cashflow Studio su Linear.'
        : 'L’invio è disattivato. Puoi copiare la bozza prima di chiudere questa scheda.'}
      Evita dati personali e importi reali. La board resta privata.</p>
    <form autoComplete="off" onSubmit={review} onChange={() => { setDraft(''); setStatus(''); }}>
      <fieldset disabled={phase !== 'edit'}>
      <label>Tipo<select name="kind"><option>Bug</option><option>Idea</option></select></label>
      <label>Titolo<input name="title" required maxLength={120} /></label>
      <label>Messaggio<textarea name="message" required maxLength={2000} rows={5} /></label>
      <button type="submit">Controlla bozza</button>
      </fieldset>
    </form>
    {draft && <>
      <label>Anteprima<textarea autoFocus ref={preview} readOnly value={'[Cashflow · ' + draft.data.kind + '] ' + draft.data.title + '\n\n' + draft.data.message} rows={6} /></label>
      <button type="button" disabled={phase !== 'edit'} onClick={active ? send : copy}>
        {active ? 'Conferma e invia' : 'Conferma e copia'}
      </button>
    </>}
    <p role="status">{status}</p>
  </main>;
}
