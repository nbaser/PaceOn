// Ohne diese Zusage darf der Browser die Daten bei knappem Speicher löschen.

/** Bittet um dauerhaften Speicher. Liefert true, false oder null (nicht unterstützt). */
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return null;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return null;
  }
}
