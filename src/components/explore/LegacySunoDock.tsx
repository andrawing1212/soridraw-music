import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import type { Session } from './sunoSession';
import { SunoEmbedPlayer } from './ExploreSunoPlayer';
import './legacySunoPlayer.css';

export default function LegacySunoDock({session,close,badge}:{session:Session;close:()=>void;badge:ReactNode}) {
  const {pathname}=useLocation();
  const host=useRef<HTMLDivElement>(null);
  // Stay in one body portal. Only geometry changes when a lazy route or split pane mounts.
  useLayoutEffect(() => {
    if (!host.current) return;
    const dock = host.current;
    const footer = document.querySelector<HTMLElement>('.soridraw-app-footer');
    function avoidFooter() {
      const inset = footer ? Math.max(0, innerHeight - footer.getBoundingClientRect().top) : 0;
      dock.style.setProperty('--footer-inset', inset + 'px');
    }
    avoidFooter();
    let action: HTMLElement | null = null;
    let pane: HTMLElement | null = null;
    let divider: HTMLElement | null = null;
    function measure() {
      const box = pane?.getBoundingClientRect();
      const split = box && box.width > 0 && pane?.getAttribute('aria-hidden') !== 'true';
      // A folded result pane has no usable rectangle. Reserve a separate
      // bottom row below the builder without moving the iframe to another host.
      const folded = pane?.getAttribute('aria-hidden') === 'true';
      const builder = folded ? document.getElementById('soridraw-studio-builder-pane') : null;
      const area = split ? box : builder?.getBoundingClientRect();
      const hit = split && divider?.getBoundingClientRect();
      const left = area?.width ? Math.max(0, area.left,
        hit && hit.width && hit.left < area.right && hit.right > area.left ? hit.right : 0) : 0;
      dock.style.setProperty('--pane-left', left + 'px');
      dock.style.setProperty('--pane-right', Math.max(0, area?.width ? innerWidth - area.right : 0) + 'px');
      if (builder && area) document.body.style.setProperty('--suno-builder-top', Math.max(0, area.top) + 'px');
      else document.body.style.removeProperty('--suno-builder-top');
      const bar = action?.getBoundingClientRect();
      const obstructs = bar && bar.height && bar.right > (split ? box.left : 0)
        && bar.left < (split ? box.right : innerWidth) && bar.bottom > innerHeight - 240;
      document.body.style.setProperty('--suno-action', obstructs ? Math.max(0, innerHeight - bar.top) + 'px' : '0px');
    }
    const size = new ResizeObserver(measure);
    const layout = new ResizeObserver(avoidFooter);
    layout.observe(document.body);
    if (footer) {
      layout.observe(footer);
      window.addEventListener('scroll', avoidFooter, { passive: true });
    }
    function bind() {
      const next = document.querySelector<HTMLElement>('#soridraw-studio-result-pane');
      const control = document.querySelector<HTMLElement>(
        'body > .soridraw-studio-action-collapsed, body > [data-soridraw-placement="floating"] .soridraw-studio-action-panel'
      );
      const handle = document.querySelector<HTMLElement>('body > .soridraw-studio-splitter');
      if (pane === next && action === control && divider === handle) return;
      divider = handle;
      action = control;
      size.disconnect();
      if (action) size.observe(action);
      if (divider) size.observe(divider);
      pane = next;
      if (pane) {
        size.observe(pane);
        if (pane.parentElement) size.observe(pane.parentElement);
      }
      measure();
    }
    bind();
    measure();
    const observer = new MutationObserver(records => {
      if (records.some(record => record.target === pane && record.type === 'attributes')) measure();
      bind();
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-hidden', 'data-soridraw-placement'] });
    window.addEventListener('resize', measure);
    return () => {
      document.body.style.removeProperty('--suno-action');
      document.body.style.removeProperty('--suno-builder-top');
      layout.disconnect();
      window.removeEventListener('scroll', avoidFooter);
      observer.disconnect();
      size.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [pathname]);

  return createPortal(<div ref={host} className="suno-legacy-dock" data-selection-keep="true"
    onKeyDown={event=>{if(event.key==='Escape')event.stopPropagation()}}>
    <SunoEmbedPlayer legacy request={session} close={close} badge={badge}/>
  </div>,document.body);
}
