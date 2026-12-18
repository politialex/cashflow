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
  const [notice, setNotice] = useState(null);
  const noticeSequence = useRef(0);
  const noticeTimer = useRef(null);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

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

  function confirmSent() {
    // Don't steal focus if the user closed the popover while the request was in flight.
    if (panel.current.matches(':popover-open')) close();
    clearTimeout(noticeTimer.current);
    setNotice(++noticeSequence.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4500);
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
      <Feedback onSent={confirmSent} />
    </section>
    <div className="feedback-toast" role="status" aria-atomic="true">
      {notice !== null && <span key={notice}>
        <span className="cf-icon cf-icon-check" aria-hidden="true" />
        Feedback inviato
      </span>}
    </div>
  </>;
}

function Feedback({ onSent }) {
  const [status, setStatus] = useState('');
  const [phase, setPhase] = useState('edit');
  const current = useRef(null);
  const sending = useRef(false);
  const endpoint = document.querySelector('meta[name="feedback-endpoint"]')?.content;
  const active = endpoint?.startsWith('https://');

  async function send(event) {
    event.preventDefault();
    if (sending.current || !active) return;
    const form = event.currentTarget;
    const { kind, title, message } = form.elements;
    if (!title.value.trim() || !message.value.trim()) {
      setStatus('Scrivi un titolo e un messaggio.');
      (!title.value.trim() ? title : message).focus();
      return;
    }
    const data = { kind: kind.value, title: title.value.trim(), message: message.value.trim() };
    const fingerprint = JSON.stringify(data);
    if (current.current?.fingerprint !== fingerprint) current.current = { id: crypto.randomUUID(), fingerprint };
    sending.current = true;
    setPhase('sending');
    setStatus('Invio in corso…');
    try {
      const response = await fetch(endpoint, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': current.current.id },
        body: fingerprint,
      });
      if (response.status === 429) throw new RangeError();
      if (![200, 201].includes(response.status) || (await response.json()).confirmed !== true) throw new Error();
      form.reset();
      current.current = null;
      sending.current = false;
      setStatus('');
      setPhase('edit');
      onSent();
    } catch (error) {
      sending.current = false;
      setPhase('edit');
      setStatus(error instanceof RangeError ? 'Troppi invii recenti. Riprova più tardi.'
        : 'Invio non confermato. Riprova.');
    }
  }

  return <>
    <p>{active ? 'Non includere dati personali o importi reali.'
      : 'L’invio non è disponibile. Non verrà inviata nessuna segnalazione.'}</p>
    <form autoComplete="off" onSubmit={send} onChange={() => setStatus('')}>
      <fieldset disabled={phase !== 'edit'}>
        <label>Tipo<select name="kind"><option>Bug</option><option>Idea</option></select></label>
        <label>Titolo<input name="title" required maxLength={120} /></label>
        <label>Messaggio<textarea name="message" required maxLength={2000} rows={3} /></label>
        <button className="primary-button" type="submit" disabled={!active}>Invia feedback</button>
      </fieldset>
    </form>
    <p role="status">{status}</p>
  </>;
}
