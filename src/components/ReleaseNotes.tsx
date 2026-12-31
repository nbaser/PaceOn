import { useEffect, useRef } from 'react';
import { C, Panel, buttonStyle, fmtDate, primaryButtonStyle } from './ui';
import { RELEASES, type Release } from '../config/releaseNotes';

function Notes({ release }: { release: Release }) {
  return (
    <>
      <p style={{ margin: '0 0 14px', fontSize: 13.5, color: C.ink, lineHeight: 1.5 }}>{release.summary}</p>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 12 }}>
        {release.items.map(([title, text]) => (
          <li key={title} style={{ paddingLeft: 12, borderLeft: `2px solid ${C.accent}`, fontSize: 13, lineHeight: 1.5 }}>
            <div style={{ fontWeight: 700, color: C.ink }}>{title}</div>
            <div style={{ color: C.sub }}>{text}</div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Seite „Das ist neu“ mit den Release Notes aller Versionen. */
export function ReleaseNotesPage() {
  return (
    <>
      {RELEASES.map((r) => (
        <Panel key={r.version} title={`Version ${r.version}`} right={<span style={{ fontSize: 12.5, color: C.sub }}>{fmtDate(r.date)}</span>}>
          <Notes release={r} />
        </Panel>
      ))}
    </>
  );
}

/** Einmaliges Fenster nach einem Update. */
export function UpdateDialog({ releases, onClose, onShowAll }: { releases: Release[]; onClose: () => void; onShowAll: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="update-title" onClose={onClose}>
      <h2 id="update-title" style={{ margin: '0 0 14px', fontSize: 20, fontWeight: 800 }}>
        PaceOn wurde aktualisiert
      </h2>
      <div className="dialog-body">
        {releases.map((r) => (
          <section key={r.version} style={{ marginBottom: 18 }}>
            <div style={{ marginBottom: 6, fontSize: 12.5, fontWeight: 700, color: C.accentText }}>Version {r.version}</div>
            <Notes release={r} />
          </section>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
        <button type="button" onClick={() => ref.current?.close()} style={primaryButtonStyle}>
          Alles klar
        </button>
        <button type="button" onClick={onShowAll} style={buttonStyle}>
          Alle Versionen
        </button>
      </div>
    </dialog>
  );
}
