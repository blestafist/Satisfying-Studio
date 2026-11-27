import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { uiText, useLang } from './i18n';

export function Sheet({ id, title, open, close, children }: {
  id: string; title: string; open: boolean; close: () => void; children: ReactNode;
}) {
  const lang = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, [open]);

  return <dialog id={id} className="sheet" ref={ref} aria-labelledby={`${id}-title`}
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <header className="sheet-head"><h2 id={`${id}-title`}>{title}</h2>
      <button className="icon-button subtle" type="button" aria-label={uiText[lang].close} onClick={close}><Icon name="close" /></button>
    </header>
    {children}
  </dialog>;
}
