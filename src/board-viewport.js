import { createElement as h, Fragment, useLayoutEffect } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

function BoardViewport({ viewport, zoomOutput, camera, marquee, grid }) {
  const x = Math.round(camera.x);
  const y = Math.round(camera.y);
  const zoom = camera.zoom;
  useLayoutEffect(() => {
    const period = grid * zoom;
    const wrap = (value) => ((value % period) + period) % period;
    viewport.style.setProperty('--grid-screen', period + 'px');
    viewport.style.setProperty('--grid-x', wrap(x) + 'px');
    viewport.style.setProperty('--grid-y', wrap(y) + 'px');
    viewport.classList.toggle('is-zoomed-out', zoom < .5);
  }, [viewport, grid, zoom, x, y]);

  return h(Fragment, null,
    h('p', { id: 'canvas-keyboard-help', className: 'visually-hidden' },
      'Usa le frecce per spostare la vista e Tab per raggiungere nodi e collegamenti. Su un nodo, usa le frecce per spostarlo e Invio per aprire i dettagli. Per collegare due nodi, attiva Collega e selezionali in sequenza.'),
    h('div', {
      id: 'board-canvas', className: 'board-canvas',
      style: { zoom: String(zoom), transform: 'translate(' + x / zoom + 'px,' + y / zoom + 'px)' },
    },
    h('svg', { id: 'board-edges', 'aria-label': 'Collegamenti', xmlns: 'http://www.w3.org/2000/svg' }),
    h('div', { id: 'board-nodes', role: 'group', 'aria-label': 'Nodi' })),
    h('div', { id: 'board-selection-box', className: 'selection-box', 'aria-hidden': true, hidden: !marquee, style: marquee }),
    h('div', { id: 'board-empty', className: 'board-empty' }),
    createPortal(Math.round(zoom * 100) + '%', zoomOutput));
}

export function mountBoardViewport(viewport, zoomOutput, grid) {
  const root = createRoot(viewport);
  zoomOutput.replaceChildren();
  let camera = { x: 0, y: 0, zoom: 1 };
  let marquee;
  const render = () => flushSync(() =>
    root.render(h(BoardViewport, { viewport, zoomOutput, camera, marquee, grid })));
  render();
  return {
    applyCamera(next) {
      if (camera.x === next.x && camera.y === next.y && camera.zoom === next.zoom) return;
      camera = { ...next };
      render();
    },
    setMarquee(next) {
      if (!next && !marquee) return;
      marquee = next;
      render();
    },
  };
}
