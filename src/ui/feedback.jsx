import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { useEffect, useId, useRef, useState } from 'react';

import { TapButton } from './press.jsx';

export function FeedbackLink() {
  const panelId = useId();
  const headingId = useId();
  const trigger = useRef(null);
  const panel = useRef(null);
  const title = useRef(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const anchor = trigger.current;
    const popup = panel.current;
    let active = true;
    const cleanup = autoUpdate(anchor, popup, async () => {
      if (!popup.matches(':popover-open')) return;
      if (!anchor.getClientRects().length || getComputedStyle(anchor).visibility !== 'visible') {
        popup.hidePopover();
        return;
      }
      const { x, y } = await computePosition(anchor, popup, {
        placement: 'bottom-end', strategy: 'fixed', middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
      });
      if (active) Object.assign(popup.style, { left: x + 'px', top: y + 'px' });
    });
    title.current?.focus({ preventScroll: true });
    return () => { active = false; cleanup(); };
  }, [open]);

  function close() {
    panel.current.hidePopover();
    trigger.current.focus({ preventScroll: true });
  }

  return <>
    <TapButton ref={trigger} type="button" className="icon-button feedback-link"
      aria-label="Invia feedback" title="Invia feedback"
      aria-haspopup="dialog" aria-controls={panelId} aria-expanded={open} popoverTarget={panelId}>
      <span className="cf-icon cf-icon-message-circle" aria-hidden="true" />
    </TapButton>
    <section ref={panel} id={panelId} className="anchored-popover feedback-popover" popover="auto"
      role="dialog" aria-labelledby={headingId}
      onToggle={event => setOpen(event.currentTarget.matches(':popover-open'))}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}>
      <div className="dialog-heading">
        <h2 id={headingId} tabIndex={-1} ref={title}>Feedback</h2>
        <TapButton type="button" className="icon-button" aria-label="Chiudi feedback" onClick={close}>
          <span className="cf-icon cf-icon-xmark" aria-hidden="true" />
        </TapButton>
      </div>
      <Feedback />
    </section>
  </>;
}

function Feedback() {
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

  useEffect(() => { if (draft) preview.current?.focus({ preventScroll: true }); }, [draft]);

  return <>
    <p>{active ? 'Confermando invii solo tipo, titolo e messaggio al Triage di Cashflow Studio su Linear.'
        : 'Per ora puoi copiare la bozza, non inviarla.'}
      Non includere dati personali o importi reali.</p>
    <form autoComplete="off" onSubmit={review} onChange={() => { setDraft(''); setStatus(''); }}>
      <fieldset disabled={phase !== 'edit'}>
      <label>Tipo<select name="kind"><option>Bug</option><option>Idea</option></select></label>
      <label>Titolo<input name="title" required maxLength={120} /></label>
      <label>Messaggio<textarea name="message" required maxLength={2000} rows={3} /></label>
      <button type="submit">Controlla bozza</button>
      </fieldset>
    </form>
    {draft && <>
      <label>Anteprima<textarea ref={preview} readOnly value={'[Cashflow · ' + draft.data.kind + '] ' + draft.data.title + '\n\n' + draft.data.message} rows={3} /></label>
      <button type="button" disabled={phase !== 'edit'} onClick={active ? send : copy}>
        {active ? 'Conferma e invia' : 'Conferma e copia'}
      </button>
    </>}
    <p role="status">{status}</p>
  </>;
}
